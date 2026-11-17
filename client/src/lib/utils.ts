import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(s?: string): string {
  if (!s) return '';
  const d = new Date(s);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatDateFull(s?: string): string {
  if (!s) return '';
  const d = new Date(s);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

/** 本地时区的今天 YYYY-MM-DD（不要用 toISOString，UTC 会在凌晨 0-8 点跨日偏差） */
export function todayStr(): string {
  return localDateStr();
}

/** 本地时区的 YYYY-MM-DD（避免 UTC 导致跨日偏差） */
export function localDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 相对日期文案：今天 14:20 / 昨天 18:30 / 3天前 / 11月2日 */
export function relativeTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = localDateStr();
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yesterday = localDateStr(y);
  const datePart = localDateStr(d);
  if (datePart === today) return `今天 ${hhmm}`;
  if (datePart === yesterday) return `昨天 ${hhmm}`;
  const diffDays = Math.round((new Date(today).getTime() - new Date(datePart).getTime()) / 86400000);
  if (diffDays > 1 && diffDays < 7) return `${diffDays}天前`;
  if (diffDays < 0 && diffDays > -7) return `${-diffDays}天后`;
  return formatDate(iso);
}

/** 任务截止相对文案：今天 / 明天 / 昨天 / N天后 / N天前 / 11月2日 */
export function dueDateLabel(dateStr?: string): string {
  if (!dateStr) return '';
  const today = localDateStr();
  const t = new Date(today).getTime();
  const d = new Date(dateStr).getTime();
  if (isNaN(d)) return dateStr;
  const diff = Math.round((d - t) / 86400000);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === -1) return '昨天';
  if (diff > 1) return `${diff}天后`;
  if (diff < -1) return `${-diff}天前`;
  return formatDate(dateStr);
}

/** 获取本周一的本地日期字符串 */
export function weekStart(date: Date = new Date()): string {
  const d = new Date(date);
  const day = d.getDay(); // 0=周日
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return localDateStr(d);
}

/** 获取上周一的本地日期字符串 */
export function lastWeekStart(date: Date = new Date()): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff - 7);
  return localDateStr(d);
}

export function badgeColor(cat: string): string {
  const map: Record<string, string> = {
    '工作': 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    '学习': 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
    '生活': 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300',
    '个人成长': 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300',
    '健康': 'bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300',
    '社交': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-300',
    '职业': 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300',
    '财务': 'bg-violet-100 text-violet-700 dark:bg-violet-900 dark:text-violet-300',
    '收入': 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
    '支出': 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
    '挚友': 'bg-pink-100 text-pink-700 dark:bg-pink-900 dark:text-pink-300',
    '同事': 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    '行业人脉': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-300',
    '家人': 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
    '导师': 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300',
    '其他': 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
    '反思': 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
    '旅行': 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300',
    '阅读': 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
    '对话': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-300',
  };
  return map[cat] || 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
}
