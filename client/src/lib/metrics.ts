// 指标计算工具（前端派生，不落库、不加后端表）
// WAD = Weekly Active Days：一周内产生"有效活动"的不同天数。
// 有效活动 = 新建/更新任意模块记录、完成任务、打卡、写复盘等。

import { localDateStr, weekStart, lastWeekStart } from './utils';

const CAPTURE_LOG_KEY = 'lifeos_capture_log';

/** 从一条记录里抽出代表"用户这天做了事"的日期（可能多个，如打卡） */
function datesFromRecord(rec: any, moduleKey: string): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    if (typeof v !== 'string' || !v) return;
    // 兼容 ISO 时间戳与 YYYY-MM-DD
    const d = new Date(v);
    if (!isNaN(d.getTime())) out.push(localDateStr(d));
  };
  // 通用时间字段
  push(rec.created_at);
  push(rec.updated_at);
  push(rec.completed_at);
  // 各模块业务日期
  switch (moduleKey) {
    case 'tasks': push(rec.due_date); break;
    case 'mood': push(rec.date); break;
    case 'insights': push(rec.date); break;
    case 'finance': push(rec.date); break;
    case 'achievements': push(rec.date); break;
    case 'travel': push(rec.start_date); push(rec.end_date); break;
    case 'learning': push(rec.start_date); push(rec.end_date); break;
    case 'goals': push(rec.deadline); break;
    case 'milestones': push(rec.completion_date); push(rec.target_date); break;
    case 'reviews': push(rec.created_at); break;
    case 'health_habits':
      // 打卡记录：records 是 'YYYY-MM-DD' 数组
      if (Array.isArray(rec.records)) rec.records.forEach((r: any) => push(typeof r === 'string' ? r : r?.date));
      break;
    case 'health_logs': push(rec.date); break;
    default: break;
  }
  return out;
}

/** 从"模块名 -> 记录数组"的映射里聚合出所有活动日期集合 */
export function collectActivityDates(dataByModule: Record<string, any[]>): Set<string> {
  const dates = new Set<string>();
  Object.entries(dataByModule).forEach(([moduleKey, rows]) => {
    if (!Array.isArray(rows)) return;
    rows.forEach(rec => datesFromRecord(rec, moduleKey).forEach(d => dates.add(d)));
  });
  return dates;
}

/** 某周的活动天数。weekOffset: 0=本周, -1=上周 */
export function computeWAD(dates: Set<string>, weekOffset = 0): number {
  const base = weekOffset === -1 ? lastWeekStart() : weekStart();
  const start = new Date(base + 'T00:00:00');
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    if (dates.has(localDateStr(d))) count++;
  }
  return count;
}

export interface CaptureLog { at: string; module: string; elapsedMs: number }

/** 记录一次捕捉耗时（从开始输入到保存） */
export function logCapture(module: string, elapsedMs: number): void {
  try {
    const raw = localStorage.getItem(CAPTURE_LOG_KEY) || '[]';
    const logs: CaptureLog[] = JSON.parse(raw);
    logs.push({ at: new Date().toISOString(), module, elapsedMs });
    // 只保留最近 200 条
    const trimmed = logs.slice(-200);
    localStorage.setItem(CAPTURE_LOG_KEY, JSON.stringify(trimmed));
  } catch {
    // 埋点失败不影响主流程
  }
}

/** 最近 N 次捕捉的平均耗时（秒），无数据返回 null */
export function avgCaptureSeconds(): number | null {
  try {
    const logs: CaptureLog[] = JSON.parse(localStorage.getItem(CAPTURE_LOG_KEY) || '[]');
    if (!logs.length) return null;
    const recent = logs.slice(-20);
    const avg = recent.reduce((s, l) => s + l.elapsedMs, 0) / recent.length;
    return Math.round(avg / 100) / 10; // 保留 1 位小数（秒）
  } catch {
    return null;
  }
}
