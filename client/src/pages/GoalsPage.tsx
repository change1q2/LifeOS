import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Check, Edit3, GripVertical, Eye, Target, Clock, FileText, ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../lib/hooks';
import { EntryForm } from '../components/EntryForm';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Dialog } from '../components/ui/Dialog';
import { Input } from '../components/ui/Input';
import { DetailView } from '../components/ui/DetailView';
import { CategoryIcon } from '../components/CategoryIcon';
import { MODULES } from '../config/modules';
import { formatDateFull, badgeColor, localDateStr } from '../lib/utils';
import { useCategoryManager } from '../lib/useCategoryManager';
import { normalizeKeyResult } from '@shared/schemas';
import { progressFromTime, efficiencyTag, EFFICIENCY_TAG_STYLE, allLeafKRDone } from '../lib/kr-time';

// 完成确认按钮：进行中 → 确定完成 → 已完成
const COMPLETION_BTN: Record<string, { label: string; cls: string }> = {
  in_progress: { label: '进行中', cls: 'bg-sky-100 text-sky-700 border-sky-200 hover:bg-sky-200' },
  confirming: { label: '确定完成', cls: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200' },
  done: { label: '已完成', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
};
import type { Goal } from '../types';

const config = MODULES.goals;

// ===== KR 进度/完成/有效时间 聚合工具 =====
const krProgress = (kr: any): number => {
  const k = normalizeKeyResult(kr) as any;
  if (k.children && k.children.length) {
    return Math.round(k.children.reduce((s: number, c: any) => s + krProgress(c), 0) / k.children.length);
  }
  return Number(k.progress) || 0;
};

const krDone = (kr: any): boolean => {
  const k = normalizeKeyResult(kr) as any;
  if (k.children && k.children.length) {
    return k.children.every((c: any) => krDone(c));
  }
  return Number(k.progress) === 100;
};

const krActualTime = (kr: any): number => {
  const k = normalizeKeyResult(kr) as any;
  if (k.children && k.children.length) {
    return k.children.reduce((s: number, c: any) => s + krActualTime(c), 0);
  }
  return Number(k.actual_time) || 0;
};

const krEstimatedTime = (kr: any): number => {
  const k = normalizeKeyResult(kr) as any;
  if (k.children && k.children.length) {
    return k.children.reduce((s: number, c: any) => s + krEstimatedTime(c), 0);
  }
  return Number(k.estimated_time) || 0;
};

// 目标整体进度：顶层 KR 的 krProgress 平均值
const goalPct = (krs: any[]): number => {
  if (!Array.isArray(krs) || krs.length === 0) return 0;
  return Math.round(krs.reduce((s, kr) => s + krProgress(kr), 0) / krs.length);
};

// 目标整体有效时间：汇总所有顶层 KR 的 krActualTime
const goalActualTime = (krs: any[]): number => {
  if (!Array.isArray(krs)) return 0;
  return krs.reduce((s, kr) => s + krActualTime(kr), 0);
};

// 目标整体预计时间：汇总所有顶层 KR 的 krEstimatedTime
const goalEstimatedTime = (krs: any[]): number => {
  if (!Array.isArray(krs)) return 0;
  return krs.reduce((s, kr) => s + krEstimatedTime(kr), 0);
};

// 状态实时计算：有进度→进行中，100%→已完成，完成满 7 天→已归档
const goalStatus = (goal: Goal): 'todo' | 'in_progress' | 'done' | 'archived' => {
  const pct = goalPct(goal.key_results as any[] || []);
  if (pct >= 100) {
    const doneAt = goal.completed_at || goal.updated_at;
    if (!doneAt) return 'done';
    const days = Math.floor((Date.now() - Date.parse(doneAt)) / 86400000);
    return Number.isFinite(days) && days >= 7 ? 'archived' : 'done';
  }
  return pct > 0 ? 'in_progress' : 'todo';
};

const GOAL_STATUS_LABEL: Record<string, string> = {
  todo: '待开始',
  in_progress: '进行中',
  done: '已完成',
  archived: '已归档',
};

const GOAL_STATUS_COLOR: Record<string, string> = {
  todo: 'bg-slate-100 text-slate-600',
  in_progress: 'bg-amber-100 text-amber-700',
  done: 'bg-emerald-100 text-emerald-700',
  archived: 'bg-gray-200 text-gray-600',
};

// 递归 KR 树渲染（详情/卡片通用）
function KRTreeItem({ kr, onToggle, onUpdateKR, path, accentColor }: {
  kr: any;
  onToggle: (krIndex: number, childIndex?: number, subChildIndex?: number) => void;
  onUpdateKR: (path: number[], patch: { progress?: number; actual_time?: number; estimated_time?: number; actual_result?: string; completion_status?: 'in_progress' | 'confirming' | 'done' }) => void;
  path: number[];
  accentColor: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const hasChildren = Array.isArray(kr.children) && kr.children.length > 0;
  const isLeaf = !hasChildren;
  const done = krDone(kr);
  const progress = krProgress(kr);
  const actualTime = krActualTime(kr);
  const estimatedTime = krEstimatedTime(kr);
  const type = (kr.type === '输入结果' || kr.type === '输出结果' || kr.type === '收获感悟') ? kr.type : '输出结果';

  // 叶子 KR 的原始值（父级聚合不影响输入框）
  const leafProgress = Number(kr.progress) || 0;
  const leafActualTime = Number(kr.actual_time) || 0;
  const leafEstimatedTime = Number(kr.estimated_time) || 0;

  // 时间变化：自动按 有效/预计 回填进度（允许 >100）；预计为 0 时保留手动进度
  const updateTime = (field: 'actual_time' | 'estimated_time', value: number) => {
    const nextActual = field === 'actual_time' ? value : leafActualTime;
    const nextEstimated = field === 'estimated_time' ? value : leafEstimatedTime;
    const patch: { actual_time?: number; estimated_time?: number; progress?: number } = { [field]: value };
    const auto = progressFromTime(nextActual, nextEstimated);
    if (auto !== null) patch.progress = auto;
    onUpdateKR(path, patch);
  };

  return (
    <div>
      <div className="flex items-start gap-2 text-sm">
        {hasChildren ? (
          <button
            onClick={() => setCollapsed(c => !c)}
            className="flex h-4 w-4 mt-0.5 shrink-0 items-center justify-center rounded hover:bg-muted cursor-pointer text-muted-foreground"
            title={collapsed ? '展开' : '折叠'}
          >
            {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        ) : (
          <span className="h-4 w-4 mt-0.5 shrink-0" />
        )}
        {isLeaf ? (
          <button
            onClick={() => onToggle(path[0], path[1], path[2])}
            className={`flex h-4 w-4 mt-0.5 shrink-0 items-center justify-center rounded border-2 transition-all cursor-pointer ${
              done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-muted-foreground/30'}`}
          >
            {done && <Check className="h-2.5 w-2.5" />}
          </button>
        ) : (
          <span className="h-4 w-4 mt-0.5 shrink-0" />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={done ? 'line-through text-muted-foreground' : 'text-foreground/70'}>{kr.title}</span>
            <span className="inline-block rounded-full px-1.5 py-0 text-[10px] font-medium border border-border/60 text-muted-foreground">{type}</span>
          </div>
          {/* 时间信息行：全类型都显示 有效时间 + 预计；收获感悟附加实际成果 */}
          <div className="text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2">
            {/* 有效时间 — 全类型通用 */}
            <span className="inline-flex items-center gap-1">
              <span>有效时间：</span>
              {isLeaf ? (
                <>
                  <Input
                    type="number"
                    min={0}
                    step={0.5}
                    value={leafActualTime}
                    onChange={e => updateTime('actual_time', Number(e.target.value) || 0)}
                    className="w-[80px] h-6 py-0 text-[11px] px-1"
                  />
                  <span>h</span>
                </>
              ) : (
                <span>{actualTime}h<span className="text-[10px] opacity-80 ml-0.5">（汇总）</span></span>
              )}
            </span>
            {/* 完成确认按钮：进行中 → 确定完成 → 已完成；确定完成后才显示效率标签 */}
            {isLeaf && (
              <button
                type="button"
                data-kr-complete-btn
                onClick={() => {
                  const cur = kr.completion_status || 'in_progress';
                  const next = cur === 'in_progress' ? 'confirming' : cur === 'confirming' ? 'done' : 'done';
                  onUpdateKR(path, { completion_status: next });
                }}
                className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] font-medium shrink-0 ${COMPLETION_BTN[kr.completion_status || 'in_progress'].cls}`}
              >
                {COMPLETION_BTN[kr.completion_status || 'in_progress'].label}
              </button>
            )}
            {/* 预计时间 — 全类型通用 */}
            <span className="inline-flex items-center gap-1">
              <span>预计：</span>
              {isLeaf ? (
                <>
                  <Input
                    type="number"
                    min={0}
                    step={0.5}
                    value={leafEstimatedTime}
                    onChange={e => updateTime('estimated_time', Number(e.target.value) || 0)}
                    className="w-[80px] h-6 py-0 text-[11px] px-1"
                  />
                  <span>h</span>
                </>
              ) : (
                <span>{estimatedTime}h<span className="text-[10px] opacity-80 ml-0.5">（汇总）</span></span>
              )}
            </span>
            {/* 收获感悟：额外显示实际成果 */}
            {type === '收获感悟' && (
              <span className="inline-flex items-center gap-1">
                <span>实际成果：</span>
                {isLeaf ? (
                  <Input
                    value={kr.actual_result || ''}
                    onChange={e => onUpdateKR(path, { actual_result: e.target.value })}
                    placeholder="实际成果/感悟"
                    className="w-[140px] h-6 py-0 text-[11px] px-1"
                  />
                ) : (
                  <span className="truncate max-w-[200px]" title={kr.actual_result || ''}>
                    {kr.actual_result || '—'}
                  </span>
                )}
              </span>
            )}
          </div>
          {/* 进度条：由有效/预计时间自动推进，手动仍可编辑；允许 >100 */}
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, progress)}%`, backgroundColor: accentColor }} />
            </div>
            {isLeaf ? (
              <Input
                type="number"
                min={0}
                value={leafProgress}
                onChange={e => {
                  let v = Number(e.target.value);
                  if (isNaN(v) || v < 0) v = 0;
                  onUpdateKR(path, { progress: v });
                }}
                className="w-[64px] h-6 py-0 text-[11px] px-1 text-right font-bold"
                style={{ color: accentColor }}
              />
            ) : (
              <span className="text-[11px] font-bold whitespace-nowrap" style={{ color: accentColor }}>{progress}%<span className="text-[10px] font-normal opacity-80 ml-0.5">（汇总）</span></span>
            )}
            {(() => {
              // 只有点击"确定完成"进入已完成状态后，才显示提前/延迟完成标签
              if ((kr.completion_status || 'in_progress') !== 'done') return null;
              const tag = efficiencyTag(actualTime, estimatedTime);
              return tag ? (
                <span data-efficiency-tag className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] font-medium ${EFFICIENCY_TAG_STYLE[tag]}`}>{tag}</span>
              ) : null;
            })()}
          </div>
        </div>
      </div>
      {/* 子节点：支持折叠 */}
      {hasChildren && !collapsed && path.length < 3 && (
        <div className="ml-6 border-l-2 border-border/30 pl-3 mt-1 space-y-1">
          {kr.children.map((child: any, ci: number) => (
            <KRTreeItem
              key={ci}
              kr={child}
              onToggle={onToggle}
              onUpdateKR={onUpdateKR}
              path={[...path, ci]}
              accentColor={accentColor}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function GoalsPage() {
  const { show, ToastEl } = useToast();
  const queryClient = useQueryClient();
  // 目标变更后，所有读取 goals 的页面（任务页筛选栏等）以及联动的学习成长/任务都必须失效缓存
  const invalidateLinked = () => {
    queryClient.invalidateQueries({ queryKey: ['goals'] });
    queryClient.invalidateQueries({ queryKey: ['learning'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [detailItem, setDetailItem] = useState<Goal | null>(null);

  const catMgr = useCategoryManager({
    storageKey: 'lifeos_goal_categories',
    defaults: ['事业目标', '学习目标', '健康目标', '财务目标', '人际关系', '个人成长', '生活品质', '其他目标'],
    fallbackCategory: '其他目标',
    icons: ['💼', '📚', '💪', '💰', '👥', '🌱', '🏠', '✨'],
    allIcon: '🎯',
    moduleName: 'goals',
    dialogTitle: '管理目标分类',
    sectionTitle: '目标分类',
  });

  const refresh = async () => {
    setLoading(true);
    const data = await api.list<Goal>('goals');
    setGoals(data);
    setLoading(false);
  };

  useEffect(() => { refresh(); }, []);

  // 按实时状态展示全部目标（含已完成/已归档）
  const filtered = catMgr.getFilteredData(goals);
  const catCounts = catMgr.getCategoryCounts(goals);

  const dynamicFields = config.fields.map(f => {
    if (f.key === 'category' && f.dynamicCategories) {
      return { ...f, options: catMgr.categories };
    }
    return f;
  });

  const handleAdd = (cat?: string) => {
    setEditing(null);
    if (cat) catMgr.selectCategory(cat);
    setFormOpen(true);
  };

  const createLinkedTask = async (module: string, category: string, goal: Goal): Promise<any | null> => {
    const progress = goalPct(goal.key_results || []);

    const moduleMap: Record<string, string> = {
      '学习成长': 'learning',
      '旅行日记': 'travel',
      '心情心态': 'mood',
      '健康习惯': 'health',
      '财务管理': 'finance',
      '收获感悟': 'insights',
    };

    const moduleKey = moduleMap[module];
    if (!moduleKey) return null;

    const today = localDateStr();

    const dataMap: Record<string, any> = {
      learning: {
        category,
        title: goal.title,
        source: '目标管理',
        start_date: today,
        end_date: goal.deadline || today,
        duration_hours: 0,
        progress,
        self_rating: 0,
        notes: goal.note || '',
      },
      travel: {
        category,
        destination: goal.title,
        country: '',
        province: '',
        city: '',
        district: '',
        start_date: today,
        end_date: goal.deadline || today,
        mood: 0,
        weather: '',
        highlights: '',
        reflections: goal.note || '',
      },
      mood: {
        category,
        date: today,
        score: 0,
        emotions: [],
        journal: goal.note || `目标：${goal.title}`,
      },
      health: {
        category,
        date: today,
        exercise: '',
        sleep: 0,
        water: 0,
        weight: 0,
        note: goal.note || `目标：${goal.title}`,
      },
      finance: {
        title: goal.title,
        category,
        target_amount: 0,
        current_amount: 0,
        completion: progress,
        mood: 0,
        deadline: goal.deadline || today,
        note: goal.note || '',
        date: today,
      },
      insights: {
        title: goal.title,
        category,
        source: '目标管理',
        date: today,
        content: goal.note || '',
      },
    };

    return api.create(moduleKey, dataMap[moduleKey]);
  };

  const syncLinkedTaskProgress = async (module: string, linkedId: number, progress: number) => {
    const moduleMap: Record<string, string> = {
      '学习成长': 'learning',
      '旅行日记': 'travel',
      '心情心态': 'mood',
      '健康习惯': 'health',
      '财务管理': 'finance',
      '收获感悟': 'insights',
    };

    const moduleKey = moduleMap[module];
    if (!moduleKey) return;

    const updateData: Record<string, any> = {
      learning: { progress },
      finance: { completion: progress },
    };

    if (updateData[moduleKey]) {
      await api.update(moduleKey, linkedId, updateData[moduleKey]);
    }
  };

  const handleSave = async (formData: any) => {
    try {
      const { linked_module, linked_category, ...goalData } = formData;

      let createdGoal = (editing && editing.id)
        ? await api.update<Goal>('goals', editing.id, { ...goalData, linked_module, linked_category })
        : await api.create<Goal>('goals', { ...goalData, linked_module, linked_category });

      if (editing && editing.id) {
        show('更新成功！');
      } else {
        show('目标创建成功！');
      }

      // 学习成长改由后端在目标创建时自动同步，避免前端重复创建
      if (linked_module !== '学习成长' && linked_module && linked_category && !editing && createdGoal.id) {
        try {
          const linkedRecord = await createLinkedTask(linked_module, linked_category, createdGoal);
          if (linkedRecord && linkedRecord.id) {
            await api.update('goals', createdGoal.id, { linked_id: linkedRecord.id });
            show('关联任务创建成功！');
          }
        } catch (e) {
          console.error('Failed to create linked task:', e);
        }
      }

      setFormOpen(false);
      setEditing(null);
      invalidateLinked();
      refresh();
    } catch (err) {
      show('保存失败');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这个目标？')) return;
    await api.delete('goals', id);
    show('已删除');
    invalidateLinked();
    refresh();
  };

  const toggleKR = async (goalId: number, krIndex: number, childIndex?: number, subChildIndex?: number) => {
    await api.toggleKR(goalId, krIndex, childIndex, subChildIndex);
    // 只刷新一次：用本次拉取的 data 同步 setGoals 与 linked task 进度
    try {
      const data = await api.list<Goal>('goals');
      setGoals(data);
      const goal = data.find(g => g.id === goalId);
      if (goal && goal.linked_module && goal.linked_id) {
        const progress = goalPct(goal.key_results || []);
        await syncLinkedTaskProgress(goal.linked_module, goal.linked_id, progress);
      }
    } catch (e) {
      console.error('Failed to sync linked task progress:', e);
    }
    invalidateLinked();
  };

  // 通用更新 KR 字段（progress / actual_time / estimated_time / completion_status）
  const updateKRField = async (goalId: number, path: number[], patch: { progress?: number; actual_time?: number; estimated_time?: number; completion_status?: 'in_progress' | 'confirming' | 'done' }) => {
    const [krIndex, childIndex, subChildIndex] = path;
    try {
      await api.updateKR(goalId, krIndex, patch, childIndex, subChildIndex);
    } catch (e) {
      console.error('updateKR failed:', e);
    }
    // 刷新并同步关联任务进度
    try {
      const data = await api.list<Goal>('goals');
      setGoals(data);
      const goal = data.find(g => g.id === goalId);
      if (goal && goal.linked_module && goal.linked_id) {
        const progress = goalPct(goal.key_results || []);
        await syncLinkedTaskProgress(goal.linked_module, goal.linked_id, progress);
      }
    } catch (e) {
      console.error('Failed to sync linked task progress:', e);
    }
    invalidateLinked();
  };

  return (
    <div className="animate-fadeIn">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: config.color + '20' }}>
            <Target className="w-5 h-5" style={{ color: config.color }} />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">{config.name}</h2>
            <p className="text-xs text-muted-foreground">{config.desc}</p>
          </div>
        </div>
        <Button onClick={() => handleAdd()} style={{ backgroundColor: config.color }}>
          <Plus className="h-4 w-4" /> 新增目标
        </Button>
      </div>

      {/* Goal Tree: Category Cards */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-foreground/70">{catMgr.config.sectionTitle}</h3>
          <Button variant="outline" size="sm" onClick={() => { catMgr.refreshCategories(); catMgr.setManageOpen(true); }}>
            <Edit3 className="h-3 w-3" /> 管理分类
          </Button>
        </div>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(160px,1fr))]">
          <Card
            className={`cursor-pointer transition-all duration-200 hover:shadow-md ${catMgr.selectedCategory === null ? 'ring-2 ring-offset-2' : 'opacity-60 hover:opacity-100'}`}
            style={{ '--tw-ring-color': config.color } as React.CSSProperties}
            onClick={() => catMgr.selectCategory(null)}
          >
            <div className="p-3 text-center">
              <Target className="w-8 h-8 mx-auto mb-1" style={{ color: config.color }} />
              <div className="text-xs font-bold">全部</div>
              <div className="text-[11px] text-muted-foreground">{goals.length} 条</div>
            </div>
          </Card>
          {catMgr.categories.map((cat, idx) => {
            const icon = catMgr.getCategoryIcon(idx);
            const count = catCounts[cat] || 0;
            return (
              <Card
                key={cat}
                className={`cursor-pointer transition-all duration-200 hover:shadow-md ${catMgr.selectedCategory === cat ? 'ring-2 ring-offset-2' : 'opacity-60 hover:opacity-100'}`}
                style={{ '--tw-ring-color': config.color } as React.CSSProperties}
                onClick={() => catMgr.toggleCategory(cat)}
              >
                <div className="p-3 text-center">
                  <CategoryIcon emoji={icon} className="w-8 h-8 mx-auto mb-1" style={{ color: config.color }} />
                  <div className="text-xs font-bold leading-tight">{cat}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{count} 条</div>
                </div>
              </Card>
            );
          })}
        </div>

        <Dialog
          open={catMgr.manageOpen}
          onClose={() => catMgr.setManageOpen(false)}
          title={catMgr.config.dialogTitle}
          footer={<Button onClick={() => catMgr.setManageOpen(false)}>完成</Button>}
        >
          <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
            {catMgr.categories.map((cat, idx) => (
              <div key={idx} className="flex items-center gap-2 rounded-lg border border-border/50 p-2.5">
                <GripVertical className="h-4 w-4 text-muted-foreground/40 shrink-0" />
                {catMgr.editingIndex?.index === idx ? (
                  <Input value={catMgr.editingIndex.value} onChange={e => catMgr.setEditingIndex({ ...catMgr.editingIndex!, value: e.target.value })}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); catMgr.confirmEdit(catMgr.editingIndex!.value); } if (e.key === 'Escape') catMgr.cancelEdit(); }}
                    className="flex-1 text-sm" autoFocus />
                ) : (
                  <span className="flex-1 text-sm">{cat}</span>
                )}
                <button onClick={() => catMgr.startEdit(idx)} className="text-muted-foreground hover:text-foreground p-1 rounded cursor-pointer"><Edit3 className="h-3.5 w-3.5" /></button>
                <button onClick={() => catMgr.deleteCategory(idx)} className="text-muted-foreground hover:text-destructive p-1 rounded cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <Button variant="outline" size="sm" className="w-full mt-2" onClick={catMgr.addCategory}><Plus className="h-3 w-3" /> 添加新分类</Button>
          </div>
        </Dialog>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">加载中...</div>
      ) : filtered.length === 0 ? (
        <Card className="py-20 text-center">
          <Target className="w-16 h-16 mb-3 opacity-50" style={{ color: config.color }} />
          <h3 className="text-base font-semibold text-foreground/80">
            {catMgr.selectedCategory
              ? `"${catMgr.selectedCategory}" 还没有进行中的目标`
              : (goals.length > 0 ? '🎉 所有目标都完成啦！' : '还没有目标')}
          </h3>
          <p className="text-sm text-muted-foreground mt-1">
            {catMgr.selectedCategory
              ? '这个分类下暂时没有需要推进的目标'
              : (goals.length > 0
                  ? '已完成的目标已同步到对应的模块和成就墙中'
                  : '设定一个目标，把它拆解为可执行的关键结果吧！')}
          </p>
          {catMgr.selectedCategory && (
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleAdd(catMgr.selectedCategory!)}>
              <Plus className="h-3 w-3" /> 在"{catMgr.selectedCategory}"添加
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-3.5">
          {filtered.map(g => {
            const pct = goalPct(g.key_results as any[] || []);
            const actualH = goalActualTime(g.key_results as any[] || []);
            const estH = goalEstimatedTime(g.key_results as any[] || []);
            const status = goalStatus(g);
            return (
              <Card key={g.id} className="border-l-4 p-5 group relative overflow-hidden hover:shadow-md transition-all hover:-translate-y-0.5 cursor-pointer" style={{ borderLeftColor: config.color }}>
                <div className="flex items-start justify-between">
                  <div
                    className="flex-1 cursor-pointer min-w-0"
                    onClick={() => setDetailItem(g)}
                  >
                    <div className="text-base font-bold">{g.title}</div>
                    <Badge className={`mt-1 ${badgeColor(g.category)}`}>{g.category}</Badge>
                    <Badge className={`mt-1 ml-1 ${GOAL_STATUS_COLOR[status]}`}>{GOAL_STATUS_LABEL[status]}</Badge>
                    {g.linked_module && (
                      <span className="inline-flex items-center gap-1 text-xs text-primary mt-1">
                        🔗 关联到 {g.linked_module}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={() => { setEditing(g); setFormOpen(true); }}
                      title="编辑"
                      className="text-muted-foreground/60 hover:text-primary hover:bg-primary/10 transition-all rounded p-1.5 cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(g.id)}
                      title="删除"
                      className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-all rounded p-1.5 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 text-[11px] text-muted-foreground flex items-center gap-3 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" /> 开始：{formatDateFull(g.start_date) || '未设定'}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" /> 截止：{formatDateFull(g.deadline) || '未设定'}
                  </span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, pct)}%`, backgroundColor: config.color }} />
                </div>
                <div className="mt-1.5 text-xs font-bold text-muted-foreground flex items-center gap-2 flex-wrap">
                  <span>进度：{pct}%</span>
                  <span className="font-normal opacity-80">· 有效时间：{actualH}h</span>
                  <span className="font-normal opacity-80">· 预计：{estH}h</span>
                  {(() => {
                    // 目标整体效率标签：所有叶子 KR 都确定完成后才显示
                    if (!allLeafKRDone((g.key_results as any[]) || [])) return null;
                    const tag = efficiencyTag(actualH, estH);
                    return tag ? (
                      <span data-efficiency-tag className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] font-medium ${EFFICIENCY_TAG_STYLE[tag]}`}>{tag}</span>
                    ) : null;
                  })()}
                </div>
                {(g.key_results as any[])?.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {(g.key_results as any[]).map((kr: any, i: number) => (
                      <KRTreeItem
                        key={i}
                        kr={kr}
                        onToggle={(krIndex, childIndex, subChildIndex) => toggleKR(g.id, krIndex, childIndex, subChildIndex)}
                        onUpdateKR={(path, patch) => updateKRField(g.id, path, patch)}
                        path={[i]}
                        accentColor={config.color}
                      />
                    ))}
                  </div>
                )}
                {g.note && <div className="mt-3 text-xs italic text-muted-foreground flex items-center gap-1">
                  <FileText className="w-3 h-3" /> {g.note}
                </div>}
                <div className="mt-3 flex items-center justify-end border-t border-border/50 pt-2.5">
                  <span
                    className="text-[11px] text-muted-foreground flex items-center gap-1 text-primary cursor-pointer"
                    onClick={() => setDetailItem(g)}
                  >
                    <Eye className="h-3 w-3" /> 查看详情
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <EntryForm
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSave={handleSave}
        title={`${editing ? '编辑' : '新增'}目标`}
        fields={dynamicFields}
        initialData={editing}
        accentColor={config.color}
      />

      {/* Detail View */}
      <DetailView
        open={!!detailItem}
        onClose={() => setDetailItem(null)}
        title={detailItem?.title || '目标详情'}
        data={{ ...detailItem, keyResults: detailItem?.key_results }}
        category={detailItem?.category}
        fields={config.fields}
        accentColor={config.color}
      />
      {ToastEl}
    </div>
  );
}

export default GoalsPage;