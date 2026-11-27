import type { Database } from './db.js';

// 目标 ↔ 学习成长 ↔ 任务 的联动同步。
// 规则：
//   1. 学习成长只能由目标创建，不能独立新增；
//   2. 目标开始/截止日期同步到学习成长；
//   3. 学习成长有效时长 = 目标关键结果 actual_time 之和；
//   4. 学习成长进度 = 顶层关键结果进度平均值；
//   5. 所有目标都派生一条任务；进度 100% 已完成 / 满 7 天归档优先，其余按"区间含本日→进行中，其他→待办"判定。

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseKRs(goal: any): any[] {
  const raw = goal?.key_results;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function krProgress(kr: any): number {
  if (Array.isArray(kr?.children) && kr.children.length > 0) {
    return Math.round(kr.children.reduce((s: number, c: any) => s + krProgress(c), 0) / kr.children.length);
  }
  return Number(kr?.progress) || 0;
}

export function krActualTime(kr: any): number {
  if (Array.isArray(kr?.children) && kr.children.length > 0) {
    return kr.children.reduce((s: number, c: any) => s + krActualTime(c), 0);
  }
  return Number(kr?.actual_time) || 0;
}

export function goalProgress(krs: any[]): number {
  if (!Array.isArray(krs) || krs.length === 0) return 0;
  return Math.round(krs.reduce((s, kr) => s + krProgress(kr), 0) / krs.length);
}

export function goalActualTime(krs: any[]): number {
  if (!Array.isArray(krs)) return 0;
  return krs.reduce((s, kr) => s + krActualTime(kr), 0);
}

export function krEstimatedTime(kr: any): number {
  if (Array.isArray(kr?.children) && kr.children.length > 0) {
    return kr.children.reduce((s: number, c: any) => s + krEstimatedTime(c), 0);
  }
  return Number(kr?.estimated_time) || 0;
}

export function goalEstimatedTime(krs: any[]): number {
  if (!Array.isArray(krs)) return 0;
  return krs.reduce((s, kr) => s + krEstimatedTime(kr), 0);
}

// 目标是否已完成确认：存在叶子 KR 且所有叶子都处于 done
function allLeafKRDoneServer(krs: any[]): boolean {
  let leafCount = 0, doneCount = 0;
  const walk = (list: any[]) => {
    if (!Array.isArray(list)) return;
    for (const kr of list) {
      if (Array.isArray(kr?.children) && kr.children.length > 0) walk(kr.children);
      else { leafCount++; if (kr?.completion_status === 'done') doneCount++; }
    }
  };
  walk(krs);
  return leafCount > 0 && leafCount === doneCount;
}

function goalLearningCategory(goal: any): string {
  if (goal?.linked_module === '学习成长' && goal.linked_category) return goal.linked_category;
  return goal?.category || '其他技能学习';
}

function rangeCoversToday(goal: any, today: string): boolean {
  // 老数据没有开始时间，无法判断“区间包含本日”，不自动派生任务
  if (!goal?.start_date) return false;
  if (today < goal.start_date) return false;
  if (goal.deadline && today > goal.deadline) return false;
  return true;
}

export function statusFromProgress(progress: number, coversToday: boolean, completedAt?: string): 'todo' | 'in_progress' | 'done' | 'archived' {
  if (progress >= 100) {
    const doneAt = completedAt || new Date().toISOString();
    const days = Math.floor((Date.now() - Date.parse(doneAt)) / 86400000);
    return days >= 7 ? 'archived' : 'done';
  }
  // 新规则：目标区间包含本日 → 进行中；其余（未来或已过期）→ 待办。进度仅用于完成/归档判定。
  return coversToday ? 'in_progress' : 'todo';
}

/** 同步单条目标的学习成长 + 派生任务，返回是否有数据变化 */
export function syncGoalDerived(db: Database, goal: any, userId: number): boolean {
  const now = new Date().toISOString();
  const krs = parseKRs(goal);
  const progress = goalProgress(krs);
  const duration = goalActualTime(krs);
  const estimated = goalEstimatedTime(krs);
  let changed = false;

  // 目标自身的完成时间：实时由 KR 进度推导
  if (progress >= 100 && !goal.completed_at) {
    goal.completed_at = now;
    goal.updated_at = now;
    changed = true;
  } else if (progress < 100 && goal.completed_at) {
    delete goal.completed_at;
    goal.updated_at = now;
    changed = true;
  }

  // 学习成长：由目标创建/更新
  const learningList = (db.tables.learning ||= []);
  let learning = learningList.find((x: any) => x.user_id === userId && x.source_goal_id === goal.id);
  if (!learning) {
    learning = {
      id: db.nextId.learning++,
      user_id: userId,
      source_goal_id: goal.id,
      source: '目标管理',
      self_rating: 0,
      created_at: now,
    };
    learningList.unshift(learning);
    changed = true;
  }
  const learningPatch: Record<string, any> = {
    title: goal.title || '',
    category: goalLearningCategory(goal),
    start_date: goal.start_date || '',
    end_date: goal.deadline || '',
    duration_hours: duration,
    estimated_hours: estimated,
    progress,
    completion_confirmed: allLeafKRDoneServer(krs),
    notes: goal.note || '',
    updated_at: now,
  };
  Object.entries(learningPatch).forEach(([key, value]) => {
    if (learning[key] !== value) {
      learning[key] = value;
      changed = true;
    }
  });
  if (goal.linked_learning_id !== learning.id) {
    goal.linked_learning_id = learning.id;
    changed = true;
  }

  // 任务：所有目标都派生，状态按"区间含本日→进行中，其他→待办"实时流转（100%/归档优先）
  const taskList = (db.tables.tasks ||= []);
  let task = taskList.find((x: any) => x.user_id === userId && x.derived_from_goal === true && x.goal_id === goal.id);
  if (!task) {
    task = {
      id: db.nextId.tasks++,
      user_id: userId,
      derived_from_goal: true,
      goal_id: goal.id,
      priority: 'medium',
      tags: ['目标管理', goal.category].filter(Boolean),
      created_at: now,
    };
    taskList.unshift(task);
    changed = true;
  }
  if (task) {
    if (progress >= 100 && !task.completed_at) {
      task.completed_at = goal.completed_at || now;
      changed = true;
    } else if (progress < 100 && task.completed_at) {
      delete task.completed_at;
      changed = true;
    }
    const newStatus = statusFromProgress(progress, rangeCoversToday(goal, todayStr()), task.completed_at);
    const taskPatch: Record<string, any> = {
      title: goal.title || '',
      description: krs.map((kr: any) => kr?.title).filter(Boolean).join('；'),
      status: newStatus,
      priority: task.priority || 'medium',
      goal_id: goal.id,
      goal_start_date: goal.start_date || '',
      goal_end_date: goal.deadline || '',
      goal_progress: progress,
      due_date: goal.deadline || '',
      updated_at: now,
    };
    Object.entries(taskPatch).forEach(([key, value]) => {
      if (task[key] !== value) {
        task[key] = value;
        changed = true;
      }
    });
  }

  return changed;
}

/** 打开页面时实时重算当前用户所有目标的学习成长与派生任务 */
export function syncAllGoalDerived(db: Database, userId: number): boolean {
  let changed = false;
  const goals = (db.tables.goals || []).filter((g: any) => g.user_id === userId);
  for (const goal of goals) {
    // 新规则：所有目标都派生任务。无开始时间的老目标由 rangeCoversToday 返回 false，
    // 落到"待办"，不会误判为进行中。
    if (syncGoalDerived(db, goal, userId)) changed = true;
  }
  return changed;
}

/** 删除目标时级联删除其学习成长与派生任务，普通任务仅解除关联 */
export function deleteDerivedForGoal(db: Database, goalId: number, userId: number): void {
  db.tables.learning = (db.tables.learning || []).filter(
    (x: any) => !(x.source_goal_id === goalId && x.user_id === userId)
  );
  db.tables.tasks = (db.tables.tasks || []).filter(
    (x: any) => !(x.derived_from_goal === true && x.goal_id === goalId && x.user_id === userId)
  );
  (db.tables.tasks || []).forEach((x: any) => {
    if (x.goal_id === goalId && x.user_id === userId) x.goal_id = null;
  });
  (db.tables.resources || []).forEach((x: any) => {
    if (x.goal_id === goalId && x.user_id === userId) x.goal_id = null;
  });
  (db.tables.reviews || []).forEach((x: any) => {
    if (x.goal_id === goalId && x.user_id === userId) x.goal_id = null;
  });
}
