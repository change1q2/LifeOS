import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, ChevronRight, Filter } from 'lucide-react';
import { useGlobalTimeline, type TimelineEvent } from '../lib/hooks/useGlobalTimeline';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SearchInput } from '../components/ui/SearchInput';
import { SIDEBAR_ITEMS, MODULES } from '../config/modules';
import { formatDate } from '../lib/utils';

const MONTH_LABELS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
const PAGE_SIZE = 80;

interface Grouped { years: number[]; data: Map<number, Map<number, TimelineEvent[]>> }

function groupByYearMonth(entries: TimelineEvent[]): Grouped {
  const data = new Map<number, Map<number, TimelineEvent[]>>();
  let minY = Infinity, maxY = -Infinity;
  entries.forEach(e => {
    const d = new Date(e.date);
    const y = d.getFullYear(), m = d.getMonth();
    if (!data.has(y)) data.set(y, new Map());
    const yd = data.get(y)!;
    if (!yd.has(m)) yd.set(m, []);
    yd.get(m)!.push(e);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  });
  if (entries.length === 0) { minY = maxY = new Date().getFullYear(); }
  return {
    years: Array.from({ length: maxY - minY + 1 }, (_, i) => minY + i),
    data,
  };
}

export function TimelinePage() {
  const navigate = useNavigate();
  const { events, loading, error, moduleKeys } = useGlobalTimeline();
  const [activeModule, setActiveModule] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [collapsedYears, setCollapsedYears] = useState<Set<number>>(new Set());
  const [collapsedMonths, setCollapsedMonths] = useState<Set<string>>(new Set());

  // 有数据的模块 + 计数
  const moduleCounts = useMemo(() => {
    const m: Record<string, number> = {};
    events.forEach(e => { m[e.moduleKey] = (m[e.moduleKey] || 0) + 1; });
    return m;
  }, [events]);

  const availableModules = useMemo(() => {
    return SIDEBAR_ITEMS.filter(item => moduleCounts[item.key] > 0).map(item => ({
      key: item.key, name: item.name, icon: item.icon, count: moduleCounts[item.key],
    }));
  }, [moduleCounts]);

  const filtered = useMemo(() => {
    let list = events;
    if (activeModule !== 'all') list = list.filter(e => e.moduleKey === activeModule);
    const q = query.trim().toLowerCase();
    if (q) list = list.filter(e => (e.title + e.summary + e.module).toLowerCase().includes(q));
    return list;
  }, [events, activeModule, query]);

  const visible = useMemo(() => filtered.slice(0, limit), [filtered, limit]);
  const grouped = useMemo(() => groupByYearMonth(visible), [visible]);

  const toggleYear = (y: number) => setCollapsedYears(prev => {
    const n = new Set(prev); n.has(y) ? n.delete(y) : n.add(y); return n;
  });
  const toggleMonth = (key: string) => setCollapsedMonths(prev => {
    const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n;
  });

  return (
    <div className="animate-fadeIn space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/10 text-xl">
            <Clock className="h-5 w-5 text-indigo-500" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">全局时间线</h2>
            <p className="text-[13px] text-muted-foreground">所有模块的记录，按时间汇聚成一条线索</p>
          </div>
        </div>
        <div className="w-full sm:w-64">
          <SearchInput value={query} onChange={v => { setQuery(v); setLimit(PAGE_SIZE); }} placeholder="搜索时间线…" />
        </div>
      </div>

      {/* 模块筛选 */}
      <div className="flex flex-wrap items-center gap-2">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <button
          onClick={() => { setActiveModule('all'); setLimit(PAGE_SIZE); }}
          className={`rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors ${
            activeModule === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
          }`}
        >全部 ({events.length})</button>
        {availableModules.map(m => (
          <button
            key={m.key}
            onClick={() => { setActiveModule(m.key); setLimit(PAGE_SIZE); }}
            className={`rounded-full px-3 py-1.5 text-[12px] transition-colors ${
              activeModule === m.key ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >{m.icon} {m.name} ({m.count})</button>
        ))}
      </div>

      {/* 时间线 */}
      <div className="relative">
        <div className="absolute left-4 top-0 bottom-0 w-px bg-gradient-to-b from-indigo-200 via-slate-200 to-indigo-200" />
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-indigo-600" />
          </div>
        ) : error ? (
          <Card className="p-8 text-center text-muted-foreground">加载失败，请刷新重试</Card>
        ) : filtered.length === 0 ? (
          <Card className="ml-10 p-8 text-center text-muted-foreground">这个筛选下还没有记录</Card>
        ) : (
          <div className="space-y-8">
            {grouped.years.map(year => {
              const yd = grouped.data.get(year);
              const yearCollapsed = collapsedYears.has(year);
              const yearCount = Array.from({ length: 12 }, (_, m) => yd?.get(m)?.length || 0).reduce((a, b) => a + b, 0);
              return (
                <div key={year} className="space-y-2">
                  <button onClick={() => toggleYear(year)} className="relative flex w-full items-center text-left">
                    <span className="absolute left-4 h-5 w-5 -translate-x-1/2 rounded-full border-4 border-white bg-indigo-500 shadow-sm" />
                    <span className="ml-12 flex items-center gap-2">
                      <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${yearCollapsed ? '' : 'rotate-90'}`} />
                      <span className="text-xl font-bold">{year}年</span>
                      <span className="text-[13px] font-normal text-muted-foreground">({yearCount} 件事)</span>
                    </span>
                  </button>
                  {!yearCollapsed && (
                    <div className="ml-12 space-y-3">
                      {Array.from({ length: 12 }, (_, mi) => {
                        const monthEvents = yd?.get(mi) || [];
                        if (monthEvents.length === 0) return null;
                        const mk = `${year}-${mi}`;
                        const monthCollapsed = collapsedMonths.has(mk);
                        return (
                          <div key={mi} className="space-y-2">
                            <button onClick={() => toggleMonth(mk)} className="relative flex w-full items-center justify-between text-left">
                              <span className="flex items-center gap-2">
                                <span className="absolute left-[-20px] h-2 w-2 -translate-x-1/2 rounded-full bg-indigo-400" />
                                <ChevronRight className={`h-3 w-3 text-muted-foreground transition-transform ${monthCollapsed ? '' : 'rotate-90'}`} />
                                <span className="text-[13px] font-semibold text-muted-foreground">{MONTH_LABELS[mi]}</span>
                              </span>
                              <Badge className="text-[10px]">{monthEvents.length} 件</Badge>
                            </button>
                            {!monthCollapsed && (
                              <div className="ml-4 space-y-2">
                                {monthEvents.map(e => (
                                  <Card
                                    key={e.id}
                                    onClick={() => navigate(e.navigateTo)}
                                    className="cursor-pointer border-l-2 p-3 transition-all hover:shadow-md"
                                    style={{ borderLeftColor: e.color }}
                                  >
                                    <div className="flex items-start gap-3">
                                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base" style={{ backgroundColor: `${e.color}18` }}>
                                        {e.icon}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="mb-1 flex flex-wrap items-center gap-2">
                                          <Badge className="text-[10px] font-medium" style={{ backgroundColor: `${e.color}20`, color: e.color }}>{e.module}</Badge>
                                          {e.status && <Badge className="text-[10px] font-medium" style={{ backgroundColor: `${e.statusColor}20`, color: e.statusColor }}>{e.status}</Badge>}
                                          <span className="text-[10px] text-muted-foreground">{formatDate(e.date)}</span>
                                        </div>
                                        <h4 className="truncate text-[13px] font-semibold">{e.title}</h4>
                                        {e.summary && <p className="line-clamp-1 text-[12px] text-muted-foreground">{e.summary}</p>}
                                      </div>
                                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    </div>
                                  </Card>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {filtered.length > visible.length && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setLimit(l => l + PAGE_SIZE)}>
            加载更多（还有 {filtered.length - visible.length} 条）
          </Button>
        </div>
      )}
    </div>
  );
}
