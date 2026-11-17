import { useMemo } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { MODULES } from '../../config/modules';

export interface TimelineEvent {
  id: string;
  date: string;
  module: string;
  moduleKey: string;
  icon: string;
  color: string;
  title: string;
  summary: string;
  itemId: number;
  status?: string;
  statusColor?: string;
  navigateTo: string;
}

// 全局时间线覆盖的模块（比 useTimelineData 多 tasks/projects/resources/reviews）
const MODULE_KEYS = [
  'tasks', 'projects', 'resources', 'reviews', 'insights', 'milestones',
  'learning', 'travel', 'achievements', 'mood', 'goals', 'finance', 'social',
];

function pickDate(e: any, key: string): string {
  const done = e.completed_at || e.completion_date;
  switch (key) {
    case 'tasks': return done || e.updated_at || e.due_date || e.created_at || '';
    case 'projects': return e.updated_at || e.start_date || e.deadline || e.created_at || '';
    case 'resources': return e.updated_at || e.created_at || '';
    case 'reviews': return e.updated_at || e.created_at || '';
    case 'learning': return e.end_date || e.start_date || e.created_at || '';
    case 'travel': return e.end_date || e.start_date || e.created_at || '';
    case 'achievements': return e.date || e.created_at || '';
    case 'mood': return e.date || e.created_at || '';
    case 'goals': return e.deadline || e.created_at || '';
    case 'finance': return e.date || e.deadline || e.created_at || '';
    case 'social': return e.last_contact || e.created_at || '';
    case 'milestones': return e.completion_date || e.target_date || e.created_at || '';
    default: return e.created_at || '';
  }
}

function pickTitle(e: any, key: string): string {
  switch (key) {
    case 'travel': return e.destination || '未命名旅行';
    case 'mood': return `心情 · ${(e.emotions || []).join('、') || e.score + '分'}`;
    case 'social': return e.product_name || e.name || '联系人';
    case 'health': return e.habit_name || e.category || '';
    default: return e.title || e.name || '未命名';
  }
}

function pickSummary(e: any, key: string): string {
  switch (key) {
    case 'tasks': return `${e.priority === 'high' ? '高优先级 · ' : ''}${e.status === 'done' ? '已完成' : e.status === 'in_progress' ? '进行中' : '待办'}${e.project_id ? ' · 关联项目' : ''}`;
    case 'projects': return `${e.status || ''}${e.members?.length ? ` · ${e.members.length} 位成员` : ''}`;
    case 'resources': return `${e.category || ''}${e.type ? ' · ' + e.type : ''}`;
    case 'reviews': return `${e.category || ''}${e.period ? ' · ' + e.period : ''}`;
    case 'learning': return `${e.category || ''} · ${e.duration_hours || 0}小时`;
    case 'achievements': return `${e.module || ''} · ${e.category || ''}`;
    case 'mood': return `心情指数 ${e.score ?? '-'} 分`;
    case 'finance': return `${e.category || ''} · ${e.current_amount || 0}元`;
    case 'insights': return `${e.source || e.category || ''}`;
    default: return e.category || e.description || '';
  }
}

function pickStatus(e: any, key: string): { status: string; statusColor: string } {
  const STATUS_COLOR: Record<string, string> = {
    done: '#10B981', completed: '#10B981', in_progress: '#F59E0B',
    active: '#0EA5E9', todo: '#9CA3AF', planning: '#9CA3AF', paused: '#9CA3AF',
  };
  if (key === 'tasks' || key === 'projects') {
    const map: Record<string, string> = {
      todo: '待办', in_progress: '进行中', done: '已完成', archived: '已归档',
      planning: '规划中', active: '进行中', paused: '已暂停', completed: '已完成', cancelled: '已取消',
    };
    return { status: map[e.status] || e.status || '', statusColor: STATUS_COLOR[e.status] || '#9CA3AF' };
  }
  if (key === 'achievements') return { status: '达成', statusColor: '#10B981' };
  if (key === 'milestones') return e.completed
    ? { status: '已完成', statusColor: '#10B981' }
    : { status: '进行中', statusColor: '#F59E0B' };
  return { status: '', statusColor: '' };
}

function extract(data: any[], key: string): TimelineEvent[] {
  const cfg = MODULES[key];
  if (!cfg || !Array.isArray(data)) return [];
  return data
    .filter(e => e && e.id !== undefined)
    .map(e => {
      const date = pickDate(e, key);
      if (!date || isNaN(new Date(date).getTime())) return null;
      const { status, statusColor } = pickStatus(e, key);
      const ev: TimelineEvent = {
        id: `${key}-${e.id}`,
        date,
        module: cfg.name,
        moduleKey: key,
        icon: cfg.icon,
        color: cfg.color,
        title: pickTitle(e, key),
        summary: pickSummary(e, key),
        itemId: e.id,
        navigateTo: `/${key}`,
      };
      if (status) { ev.status = status; ev.statusColor = statusColor; }
      return ev;
    })
    .filter((e): e is TimelineEvent => e !== null);
}

export function useGlobalTimeline() {
  const queries = MODULE_KEYS.map(key => ({
    queryKey: [key],
    queryFn: () => api.list<any>(key),
  }));
  const results = useQueries({ queries });
  const loading = results.some(r => r.isLoading);
  const error = results.find(r => r.error)?.error;

  // 聚合/排序较重（13 模块），仅在数据变化时重算，避免每次渲染重复 flatten+sort
  // React Query 的 r.data 引用在数据未变时稳定，直接以各模块 data 引用为依赖（长度恒为 13）
  const moduleData = results.map(r => r.data);
  const events: TimelineEvent[] = useMemo(
    () => moduleData
      .flatMap((data, i) => (data ? extract(data, MODULE_KEYS[i]) : []))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    moduleData
  );

  const queryClient = useQueryClient();
  const refresh = useMemo(
    () => () => MODULE_KEYS.forEach(key => queryClient.invalidateQueries({ queryKey: [key] })),
    [queryClient]
  );

  return { events, loading, error, refresh, moduleKeys: MODULE_KEYS };
}
