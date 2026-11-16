import { Router } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import { getDb, saveDb } from '../db.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const UPLOAD_DIR = path.join(process.cwd(), 'data', 'uploads');

// 删除记录时清理其附件文件（忽略不存在）
async function cleanupAttachments(item: any) {
  const attachments = item?.attachments;
  if (!Array.isArray(attachments)) return;
  for (const att of attachments) {
    if (!att?.stored_name) continue;
    try {
      await fs.unlink(path.join(UPLOAD_DIR, path.basename(att.stored_name)));
    } catch {
      // ENOENT 或权限问题均忽略，避免影响主记录删除
    }
  }
}

const simpleTables = ['learning', 'travel', 'achievements', 'mood', 'finance', 'social', 'insights', 'milestones', 'tasks', 'projects', 'resources', 'reviews'];

simpleTables.forEach(table => {
  router.get(`/api/${table}`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    const result = (db.tables[table] || []).filter((item: any) => item.user_id === req.userId)
      .sort((a: any, b: any) => (b.id || 0) - (a.id || 0));
    res.json(result);
  });

  router.post(`/api/${table}`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    const { id, user_id, created_at, updated_at, ...data } = req.body;
    const item = { 
      ...data, 
      id: db.nextId[table]++, 
      user_id: req.userId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    (db.tables[table] ||= []).unshift(item);
    await saveDb();
    res.json(item);
  });

  router.put(`/api/${table}/:id`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    const list = db.tables[table] || [];
    const idx = list.findIndex((item: any) => item.id === Number(req.params.id) && item.user_id === req.userId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Record not found' });
    }
    const { id, user_id, created_at, ...data } = req.body;
    list[idx] = { ...list[idx], ...data, updated_at: new Date().toISOString() };
    await saveDb();
    res.json(list[idx]);
  });

  router.delete(`/api/${table}/:id`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    const targetId = Number(req.params.id);
    const list = db.tables[table] || [];
    const target = list.find((item: any) => item.id === targetId && item.user_id === req.userId);

    // 删项目：把任务/资料/复盘中指向它的 project_id 置空，不删除关联记录
    if (table === 'projects') {
      (['tasks', 'resources', 'reviews'] as const).forEach(t => {
        (db.tables[t] || []).forEach((item: any) => {
          if (item.project_id === targetId && item.user_id === req.userId) item.project_id = null;
        });
      });
    }

    db.tables[table] = list.filter((item: any) => !(item.id === targetId && item.user_id === req.userId));
    await saveDb();

    // 删带附件的记录：清理磁盘文件（saveDb 成功后）
    if (target && (table === 'resources' || table === 'tasks')) {
      await cleanupAttachments(target);
    }

    res.json({ success: true });
  });
});

export default router;
