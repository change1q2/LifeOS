import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2, Clock, Timer, ListTodo, Plus, ArrowUpRight, ArrowDownRight,
  FileText, CalendarDays, FolderOpen, Lightbulb, NotebookPen, ChevronRight,
  TrendingUp, Check, Circle, Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { SearchInput } from '../components/ui/SearchInput';
import { searchItems, TEXT_FIELDS } from '../lib/search';
import {
  localDateStr, relativeTime, dueDateLabel, weekStart, lastWeekStart, formatDateFull,
} from '../lib/utils';
import { useToast } from '../lib/hooks';
import { collectActivityDates, computeWAD, avgCaptureSeconds } from '../lib/metrics';
import type { Task, Goal, Resource, Review, Insight, Learning } from '../types';

type SearchHit = { id: number; title: string; module: string; date: string; sub?: string };

export function TodayPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { show, ToastEl } = useToast();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [learning, setLearning] = useState<Learning[]>([]);
  const [activityDates, setActivityDates] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  const load = async () => {
    try {
      const [t, p, r, rv, ins, lr, mood, ach, fin, hlog, hhabit] = await Promise.all([
        api.list<Task>('tasks'),
        api.list<Goal>('goals'),
        api.list<Resource>('resources'),
        api.list<Review>('reviews'),
        api.list<Insight>('insights'),
        api.list<Learning>('learning'),
        api.list<any>('mood'),
        api.list<any>('achievements'),
        api.list<any>('finance'),
        api.listLogs<any>(),
        api.listHabits<any>(),
      ]);
      setTasks(t); setGoals(p); setResources(r); setReviews(rv); setInsights(ins); setLearning(lr);
      // WAD：按模块映射聚合活动日期
      setActivityDates(collectActivityDates({
        tasks: t, goals: p, resources: r, reviews: rv, insights: ins, learning: lr,
        mood, achievements: ach, finance: fin, health_logs: hlog, health_habits: hhabit,
      }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const today = localDateStr();
  const ws = weekStart();
  const lws = lastWeekStart();

  const stats = useMemo(() => {
    const todayInProgress = tasks.filter(t => t.status === 'in_progress' && t.due_date && t.due_date <= today).length;
    const doneThisWeek = tasks.filter(t => t.status === 'done' && t.completed_at && localDateStr(new Date(t.completed_at)) >= ws).length;
    const doneLastWeek = tasks.filter(t => t.status === 'done' && t.completed_at && (() => {
      const ds = localDateStr(new Date(t.completed_at));
      return ds >= lws && ds < ws;
    })()).length;
    const focusThisWeek = learning.filter(l => l.start_date && l.start_date >= ws).reduce((s, l) => s + (Number(l.duration_hours) || 0), 0);
    const focusLastWeek = learning.filter(l => l.start_date && l.start_date >= lws && l.start_date < ws).reduce((s, l) => s + (Number(l.duration_hours) || 0), 0);
    const todo = tasks.filter(t => t.status === 'todo').length;
    const pct = (cur: number, prev: number) => prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null;
    return {
      todayInProgress,
      doneThisWeek, doneTrend: pct(doneThisWeek, doneLastWeek),
      focusThisWeek, focusTrend: pct(focusThisWeek, focusLastWeek),
      todo,
    };
  }, [tasks, learning, today, ws, lws]);

  // 今日待办：今天/明天到期，按日期+时间升序，最多 6 条
  const todoList = useMemo(() => {
    return tasks
      .filter(t => t.due_date && (t.due_date === today || dueDateLabel(t.due_date) === '明天'))
      .sort((a, b) => {
        const da = `${a.due_date} ${a.due_time || '99:99'}`;
        const db = `${b.due_date} ${b.due_time || '99:99'}`;
        return da.localeCompare(db);
      })
      .slice(0, 6);
  }, [tasks, today]);

  const todayTotal = tasks.filter(t => t.due_date === today).length;
  const todayDone = tasks.filter(t => t.due_date === today && t.status === 'done').length;

  // 北极星指标 WAD（周活跃天数）：本周 vs 上周 + 捕捉摩擦
  const wad = useMemo(() => ({
    thisWeek: computeWAD(activityDates, 0),
    lastWeek: computeWAD(activityDates, -1),
    captureAvg: avgCaptureSeconds(),
  }), [activityDates]);

  // 目标进度：按关键结果(KR)的平均进度计算，未完成目标按进度降序展示
  const activeGoals = useMemo(() => {
    const pctOf = (krs: any[] = []) => krs.length ? Math.round(krs.reduce((s, k) => s + (Number(k?.progress) || 0), 0) / krs.length) : 0;
    const GOAL_COLORS = ['#10B981', '#8B5CF6', '#0EA5E9', '#F59E0B', '#EC4899', '#F43F5E'];
    const colorOf = (title: string) => {
      let h = 0;
      for (const ch of title || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      return GOAL_COLORS[h % GOAL_COLORS.length];
    };
    return goals.map(g => {
      const krs = (g.key_results as any[]) || [];
      return { ...g, percent: pctOf(krs), color: colorOf(g.title) };
    }).filter(g => g.percent < 100).sort((a, b) => b.percent - a.percent);
  }, [goals]);

  // 最近更新：聚合资料/复盘/感悟/任务
  const recent = useMemo(() => {
    const items: { id: number; title: string; module: string; date: string; sub?: string }[] = [];
    resources.forEach(r => items.push({ id: r.id!, title: r.title, module: 'resources', date: r.updated_at || r.created_at || '' }));
    reviews.forEach(r => items.push({ id: r.id!, title: r.title, module: 'reviews', date: r.updated_at || r.created_at || '' }));
    insights.forEach(i => items.push({ id: i.id!, title: i.title, module: 'insights', date: i.updated_at || i.created_at || i.date || '' }));
    tasks.forEach(t => items.push({ id: t.id!, title: t.title, module: 'tasks', date: t.updated_at || t.created_at || '' }));
    return items.filter(i => i.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  }, [resources, reviews, insights, tasks]);

  // 全局搜索：跨任务/目标/资料/复盘/感悟
  const searchHits = useMemo<SearchHit[]>(() => {
    if (!query.trim()) return [];
    const groups: { items: any[]; module: string; titleKey: string }[] = [
      { items: tasks, module: 'tasks', titleKey: 'title' },
      { items: goals, module: 'goals', titleKey: 'title' },
      { items: resources, module: 'resources', titleKey: 'title' },
      { items: reviews, module: 'reviews', titleKey: 'title' },
      { items: insights, module: 'insights', titleKey: 'title' },
    ];
    const hits: SearchHit[] = [];
    groups.forEach(g => {
      searchItems(g.items, query, TEXT_FIELDS).slice(0, 4).forEach((item: any) => {
        hits.push({
          id: item.id, title: item[g.titleKey] || '未命名', module: g.module,
          date: item.updated_at || item.created_at || item.date || '',
          sub: item.category || item.description,
        });
      });
    });
    return hits.slice(0, 12);
  }, [query, tasks, goals, resources, reviews, insights]);

  const toggleTask = async (task: Task) => {
    const done = task.status !== 'done';
    try {
      await api.update('tasks', task.id!, {
        status: done ? 'done' : 'todo',
        ...(done ? { completed_at: new Date().toISOString() } : {}),
      });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      await load();
      show(done ? '任务已完成 ✓' : '已恢复为待办');
    } catch (e) {
      show('操作失败：' + (e as Error).message);
    }
  };

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';

  if (loading) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">加载中...</div>;
  }

  return (
    <div className="animate-fadeIn space-y-6">
      {/* 问候 + 搜索 */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight">{greeting}！</h2>
          <p className="text-[13px] text-muted-foreground mt-1">{formatDateFull(now.toISOString())} · 今天也按节奏推进吧</p>
        </div>
        <div className="w-full md:w-80 relative">
          <SearchInput value={query} onChange={setQuery} placeholder="搜索任务、目标、资料、复盘..." />
          {query.trim() && (
            <div className="absolute z-30 top-full mt-2 w-full rounded-lg border border-border bg-card shadow-xl overflow-hidden">
              {searchHits.length > 0 ? searchHits.map((hit, i) => (
                <button
                  key={`${hit.module}-${hit.id}-${i}`}
                  onClick={() => { navigate(`/${hit.module}`); setQuery(''); }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-muted transition-colors cursor-pointer"
                >
                  <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="flex-1 truncate">{hit.title}</span>
                  <span className="text-[10px] text-muted-foreground">{hit.module}</span>
                </button>
              )) : (
                <div className="px-3 py-4 text-center text-xs text-muted-foreground">没有找到匹配的内容</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 四指标卡 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon={ListTodo} label="今日任务" value={String(stats.todayInProgress)} sub="进行中" color="#3B82F6" onClick={() => navigate('/tasks')} />
        <StatCard icon={CheckCircle2} label="本周完成" value={String(stats.doneThisWeek)} trend={stats.doneTrend} color="#10B981" onClick={() => navigate('/tasks')} />
        <StatCard icon={Timer} label="专注时长" value={`${stats.focusThisWeek.toFixed(1)}h`} trend={stats.focusTrend} color="#8B5CF6" onClick={() => navigate('/learning')} />
        <StatCard icon={Clock} label="待办事项" value={String(stats.todo)} sub="待处理" color="#EC4899" onClick={() => navigate('/tasks')} />
      </div>

      {/* 北极星指标：周活跃天数（WAD） */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-border bg-muted/30 px-4 py-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-500" />
          <span className="text-[12px] text-muted-foreground">本周活跃</span>
          <span className="text-[15px] font-bold text-foreground">{wad.thisWeek}<span className="text-[12px] font-normal text-muted-foreground"> / 7 天</span></span>
          {wad.lastWeek > 0 && (
            <span className={`text-[11px] font-medium ${wad.thisWeek >= wad.lastWeek ? 'text-emerald-500' : 'text-orange-500'}`}>
              {wad.thisWeek >= wad.lastWeek ? '↑' : '↓'} 上周 {wad.lastWeek}
            </span>
          )}
        </div>
        <div className="h-4 w-px bg-border" />
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-muted-foreground">捕捉耗时</span>
          <span className="text-[13px] font-semibold text-foreground">{wad.captureAvg != null ? `${wad.captureAvg}s` : '暂无数据'}</span>
        </div>
        <div className="ml-auto text-[11px] text-muted-foreground" title="WAD 根据各模块历史记录日期推算；持续使用后会更准确">
          ✦ 基于记录日期推算
        </div>
      </div>

      {/* 今日待办 + 目标管理 */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* 今日待办 */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">今日待办 <span className="text-muted-foreground font-normal">({todayDone}/{todayTotal})</span></h3>
            </div>
            <button
              onClick={() => navigate('/tasks?new=1')}
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> 添加任务
            </button>
          </div>
          {todoList.length > 0 ? (
            <div className="space-y-1">
              {todoList.map(task => {
                const done = task.status === 'done';
                return (
                  <div key={task.id} className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50 transition-colors">
                    <button onClick={() => toggleTask(task)} className="shrink-0 cursor-pointer" title={done ? '恢复为待办' : '标记完成'}>
                      {done
                        ? <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        : <Circle className="h-5 w-5 text-muted-foreground/50 group-hover:text-primary transition-colors" />}
                    </button>
                    <button onClick={() => navigate(`/tasks?goal=${task.goal_id || ''}`)} className="flex-1 text-left min-w-0 cursor-pointer">
                      <div className={`text-[13px] font-medium truncate ${done ? 'line-through text-muted-foreground' : ''}`}>{task.title}</div>
                    </button>
                    <span className={`text-[11px] shrink-0 ${dueDateLabel(task.due_date) === '今天' ? 'text-orange-500' : 'text-muted-foreground'}`}>
                      {dueDateLabel(task.due_date)}{task.due_time ? ` ${task.due_time}` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyBlock text="今天没有安排任务" action="去安排今天" onClick={() => navigate('/tasks?new=1')} />
          )}
        </Card>

        {/* 目标管理 */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold">目标管理</h3>
            <button
              onClick={() => navigate('/goals?new=1')}
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> 新建目标
            </button>
          </div>
          {activeGoals.length > 0 ? (
            <div className="space-y-3">
              {activeGoals.slice(0, 5).map(g => (
                <button key={g.id} onClick={() => navigate(`/goals`)} className="w-full text-left cursor-pointer group">
                  <div className="mb-1 flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-2 font-medium truncate">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: g.color }} />
                      {g.title}
                    </span>
                    <span className="font-bold shrink-0" style={{ color: g.color }}>{g.percent}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-300" style={{ width: `${g.percent}%`, backgroundColor: g.color }} />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyBlock text="还没有进行中的目标" action="新建目标" onClick={() => navigate('/goals?new=1')} />
          )}
        </Card>
      </div>

      {/* 快捷入口 + 最近更新 */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-bold">快捷入口</h3>
          <div className="grid grid-cols-4 gap-3">
            <QuickEntry icon={NotebookPen} label="笔记" color="#EC4899" onClick={() => navigate('/insights?new=1')} />
            <QuickEntry icon={CalendarDays} label="日程" color="#3B82F6" onClick={() => navigate('/tasks?new=1')} />
            <QuickEntry icon={FolderOpen} label="文件" color="#F59E0B" onClick={() => navigate('/resources?new=1')} />
            <QuickEntry icon={Zap} label="随手记" color="#8B5CF6" onClick={() => navigate('/capture')} />
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold">最近更新</h3>
            <button onClick={() => navigate('/dashboard')} className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-primary cursor-pointer">
              查看全部 <ChevronRight className="h-3 w-3" />
            </button>
          </div>
          {recent.length > 0 ? (
            <div className="space-y-0.5">
              {recent.map((item, i) => (
                <button key={i} onClick={() => navigate(`/${item.module}`)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-muted/50 transition-colors cursor-pointer">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="flex-1 truncate text-[13px]">{item.title}</span>
                  <span className="text-[11px] text-muted-foreground shrink-0">{relativeTime(item.date)}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-muted-foreground text-sm">暂无更新记录</div>
          )}
        </Card>
      </div>

      {ToastEl}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, sub, trend, color, onClick }: {
  icon: any; label: string; value: string; sub?: string; trend?: number | null; color: string; onClick: () => void;
}) {
  return (
    <Card className="p-4 cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all" onClick={onClick}>
      <div className="flex items-start justify-between">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: color + '18' }}>
          <Icon className="h-5 w-5" style={{ color }} />
        </div>
        {trend !== undefined && trend !== null && (
          <span className={`flex items-center text-[10px] font-semibold ${trend >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
            {trend >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}{Math.abs(trend)}%
          </span>
        )}
      </div>
      <div className="mt-3 text-2xl font-extrabold tracking-tight" style={{ color }}>{value}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        {label}
        {sub && <span className="text-[10px]">· {sub}</span>}
        {trend === null && <span className="text-[10px]">· —</span>}
      </div>
    </Card>
  );
}

function QuickEntry({ icon: Icon, label, color, onClick }: { icon: any; label: string; color: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-2 cursor-pointer group">
      <div
        className="flex h-14 w-full items-center justify-center rounded-xl transition-transform group-hover:-translate-y-1 group-hover:shadow-md"
        style={{ backgroundColor: color + '15' }}
      >
        <Icon className="h-6 w-6" style={{ color }} />
      </div>
      <span className="text-xs font-medium text-foreground/80">{label}</span>
    </button>
  );
}

function EmptyBlock({ text, action, onClick }: { text: string; action: string; onClick: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <TrendingUp className="h-8 w-8 text-muted-foreground/30 mb-2" />
      <div className="text-sm text-muted-foreground">{text}</div>
      <Button variant="outline" size="sm" className="mt-3" onClick={onClick}>
        <Plus className="h-3 w-3" /> {action}
      </Button>
    </div>
  );
}

export default TodayPage;
