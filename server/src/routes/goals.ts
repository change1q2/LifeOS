import { Router } from 'express';
import { getDb, saveDb } from '../db.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';
import { normalizeKeyResults } from '@shared/schemas';
import { syncGoalDerived, deleteDerivedForGoal } from '../goal-sync.js';

const router = Router();

// 递归重算父节点：done / progress / actual_time / estimated_time
// 规则：
//   叶子节点(无 children)：done = (progress===100)
//   父节点(有 children)：done = children.every(c=>c.done)
//                        progress = round(avg(children.progress))
//                        actual_time = sum(children.actual_time)  — 全类型都汇总
//                        estimated_time = sum(children.estimated_time) — 全类型都汇总
function recompute(krs: any[]): void {
  for (const kr of krs) {
    if (Array.isArray(kr.children) && kr.children.length > 0) {
      // 先递归子节点
      recompute(kr.children);
      kr.done = kr.children.every((c: any) => c.done);
      kr.progress = Math.round(
        kr.children.reduce((s: number, c: any) => s + (Number(c.progress) || 0), 0) / kr.children.length
      );
      // 全类型汇总 actual_time / estimated_time（收获感悟也需要时间字段）
      kr.actual_time = kr.children.reduce((s: number, c: any) => s + (Number(c.actual_time) || 0), 0);
      kr.estimated_time = kr.children.reduce((s: number, c: any) => s + (Number(c.estimated_time) || 0), 0);
    } else {
      // 叶子节点：done 由 progress 推导
      kr.done = Number(kr.progress) === 100;
    }
  }
}

router.get('/api/goals', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const result = (db.tables.goals || []).filter((item: any) => item.user_id === req.userId)
    .sort((a: any, b: any) => (b.id || 0) - (a.id || 0))
    .map((item: any) => {
      if (item.key_results && typeof item.key_results === 'string') {
        try { item.key_results = normalizeKeyResults(JSON.parse(item.key_results)); } catch {}
      } else if (Array.isArray(item.key_results)) {
        item.key_results = normalizeKeyResults(item.key_results);
      }
      return item;
    });
  res.json(result);
});

router.post('/api/goals', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const { keyResults, id, user_id, created_at, updated_at, ...rest } = req.body;
  const normalizedKRs = normalizeKeyResults(keyResults || []);
  recompute(normalizedKRs);
  const item = {
    ...rest,
    key_results: JSON.stringify(normalizedKRs),
    id: db.nextId.goals++,
    user_id: req.userId,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  (db.tables.goals ||= []).unshift(item);
  syncGoalDerived(db, item, req.userId!);
  await saveDb();

  if (item.key_results && typeof item.key_results === 'string') {
    try { item.key_results = JSON.parse(item.key_results); } catch {}
  }
  res.json(item);
});

router.put('/api/goals/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const list = db.tables.goals || [];
  const idx = list.findIndex((item: any) => item.id === Number(req.params.id) && item.user_id === req.userId);
  if (idx === -1) {
    return res.status(404).json({ error: 'Record not found' });
  }
  const { keyResults, id, user_id, created_at, ...rest } = req.body;
  let newKeyResults: any;
  if (keyResults !== undefined) {
    newKeyResults = normalizeKeyResults(keyResults);
    recompute(newKeyResults);
    newKeyResults = JSON.stringify(newKeyResults);
  } else {
    newKeyResults = list[idx].key_results;
  }
  list[idx] = {
    ...list[idx],
    ...rest,
    key_results: newKeyResults,
    updated_at: new Date().toISOString()
  };
  syncGoalDerived(db, list[idx], req.userId!);
  await saveDb();

  if (list[idx].key_results && typeof list[idx].key_results === 'string') {
    try { list[idx].key_results = JSON.parse(list[idx].key_results); } catch {}
  }
  res.json(list[idx]);
});

router.delete('/api/goals/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const targetId = Number(req.params.id);
  db.tables.goals = (db.tables.goals || []).filter((item: any) => !(item.id === targetId && item.user_id === req.userId));
  // 删目标：级联删除自动派生的学习成长与任务；手动任务/资料/复盘仅解除关联
  deleteDerivedForGoal(db, targetId, req.userId!);
  await saveDb();
  res.json({ success: true });
});

router.patch('/api/goals/:id/toggle-kr', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const { krIndex, childIndex, subChildIndex } = req.body;
  const list = db.tables.goals || [];
  const idx = list.findIndex((item: any) => item.id === Number(req.params.id) && item.user_id === req.userId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Goal not found' });
  }

  const goal = list[idx];
  let keyResults: any[] = [];
  if (goal.key_results && typeof goal.key_results === 'string') {
    try { keyResults = JSON.parse(goal.key_results); } catch {}
  } else if (Array.isArray(goal.key_results)) {
    keyResults = goal.key_results;
  }
  keyResults = normalizeKeyResults(keyResults);

  if (!keyResults[krIndex]) {
    return res.status(404).json({ error: 'Key result not found' });
  }

  // 定位目标节点
  let node: any = null;
  if (subChildIndex !== undefined && childIndex !== undefined) {
    const child = keyResults[krIndex].children?.[childIndex];
    if (!child) return res.status(404).json({ error: 'Child key result not found' });
    node = child.children?.[subChildIndex];
    if (!node) return res.status(404).json({ error: 'Sub-child key result not found' });
  } else if (childIndex !== undefined) {
    node = keyResults[krIndex].children?.[childIndex];
    if (!node) return res.status(404).json({ error: 'Child key result not found' });
  } else {
    node = keyResults[krIndex];
  }

  // 切换：叶子节点 progress 在 0/100 之间
  node.progress = (Number(node.progress) >= 100 ? 0 : 100);
  node.done = node.progress === 100;

  // 递归重算所有父节点
  recompute(keyResults);

  goal.key_results = JSON.stringify(keyResults);
  goal.updated_at = new Date().toISOString();
  syncGoalDerived(db, goal, req.userId!);
  await saveDb();

  goal.key_results = keyResults;
  res.json(goal);
});

// 更新单个 KR 字段（支持 patch，支持子级定位）
router.patch('/api/goals/:id/krs/:krIndex', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const db = await getDb();
  const { krIndex } = req.params;
  const { childIndex, subChildIndex, patch } = req.body;
  const list = db.tables.goals || [];
  const idx = list.findIndex((item: any) => item.id === Number(req.params.id) && item.user_id === req.userId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Goal not found' });
  }

  const goal = list[idx];
  let keyResults: any[] = [];
  if (goal.key_results && typeof goal.key_results === 'string') {
    try { keyResults = JSON.parse(goal.key_results); } catch {}
  } else if (Array.isArray(goal.key_results)) {
    keyResults = goal.key_results;
  }
  keyResults = normalizeKeyResults(keyResults);

  const ki = Number(krIndex);
  if (!keyResults[ki]) {
    return res.status(404).json({ error: 'Key result not found' });
  }

  // 定位目标节点
  let node: any = null;
  if (subChildIndex !== undefined && childIndex !== undefined) {
    const child = keyResults[ki].children?.[childIndex];
    if (!child) return res.status(404).json({ error: 'Child key result not found' });
    node = child.children?.[subChildIndex];
    if (!node) return res.status(404).json({ error: 'Sub-child key result not found' });
  } else if (childIndex !== undefined) {
    node = keyResults[ki].children?.[childIndex];
    if (!node) return res.status(404).json({ error: 'Child key result not found' });
  } else {
    node = keyResults[ki];
  }

  // 应用 patch（仅对允许的字段）
  const allowedKeys = ['progress', 'actual_time', 'estimated_time', 'actual_result', 'title', 'type', 'done', 'completion_status'];
  for (const k of allowedKeys) {
    if (patch && patch[k] !== undefined) {
      node[k] = patch[k];
    }
  }
  // progress 改了就同步 done（叶子节点）
  if (patch && patch.progress !== undefined) {
    node.done = Number(node.progress) === 100;
  }

  // 递归重算所有父节点
  recompute(keyResults);

  goal.key_results = JSON.stringify(keyResults);
  goal.updated_at = new Date().toISOString();
  syncGoalDerived(db, goal, req.userId!);
  await saveDb();

  goal.key_results = keyResults;
  res.json(goal);
});

export default router;
