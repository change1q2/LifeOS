import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Edit3, GripVertical, Eye, BookOpen, Calendar, Clock, Target } from 'lucide-react';
import { useModuleData } from '../lib/hooks';
import { MODULES } from '../config/modules';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { RatingDisplay } from '../components/ui/Rating';
import { Dialog } from '../components/ui/Dialog';
import { Input } from '../components/ui/Input';
import { DetailView } from '../components/ui/DetailView';
import { CategoryIcon } from '../components/CategoryIcon';
import { formatDate, badgeColor } from '../lib/utils';
import { efficiencyTag, EFFICIENCY_TAG_STYLE } from '../lib/kr-time';
import { useCategoryManager } from '../lib/useCategoryManager';

const config = MODULES.learning;

export function LearningPage() {
  const { data, loading } = useModuleData<any>('learning');
  const navigate = useNavigate();
  const [detailItem, setDetailItem] = useState<any>(null);
  const [syncedOnly, setSyncedOnly] = useState(false);

  const catMgr = useCategoryManager({
    storageKey: 'lifeos_skill_categories',
    defaults: ['学历提升', '职业能力提升', '投资理财学习', '副业应用学习', '爱好兴趣学习', '其他技能学习'],
    fallbackCategory: '其他技能学习',
    icons: ['🎓', '💼', '📈', '🚀', '🎨', '🔧', '📖', '🧠', '🗣️', '💻', '🎵', '✍️'],
    allIcon: '📚',
    moduleName: 'learning',
    dialogTitle: '管理技能树分类',
    sectionTitle: '技能树分类',
  });

  // 最新创建的排在最上面（后端已按 id 降序，这里显式保证不受缓存顺序影响）
  const sortedData = [...data].sort((a: any, b: any) => (Number(b.id) || 0) - (Number(a.id) || 0));
  // 目标同步记录：其分类可能来自目标类别，不一定落在技能树分类里；"只看目标同步"可绕过分类筛选，保证可见
  const syncedCount = sortedData.filter((x: any) => x.source_goal_id).length;
  const filtered = syncedOnly
    ? sortedData.filter((x: any) => x.source_goal_id)
    : catMgr.getFilteredData(sortedData);
  const catCounts = catMgr.getCategoryCounts(sortedData);

  const progressColor = (pct: number) => {
    if (pct >= 80) return 'bg-emerald-500';
    if (pct >= 50) return 'bg-sky-500';
    if (pct >= 20) return 'bg-amber-500';
    return 'bg-gray-400';
  };

  return (
    <div className="animate-fadeIn">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: config.color + '20' }}>
            <BookOpen className="w-5 h-5" style={{ color: config.color }} />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">学习成长</h2>
            <p className="text-xs text-muted-foreground">由目标管理自动同步，按技能树分类查看</p>
          </div>
        </div>
        <Button onClick={() => navigate('/goals')} style={{ backgroundColor: config.color }}>
          <Plus className="h-4 w-4" /> 去目标管理创建
        </Button>
      </div>

      <div className="mb-5 rounded-lg border border-border/60 bg-primary/5 px-4 py-3 text-xs text-muted-foreground flex items-center gap-3 flex-wrap">
        <span className="flex-1 min-w-[240px]">
          学习成长不能独立创建。请在「目标管理」新增目标，系统会自动生成对应学习记录；有效时长为目标关键结果的「有效时间」之和，学习进度由有效/预计时间计算。
        </span>
        <span data-synced-count className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 font-medium text-primary whitespace-nowrap">
          <Target className="w-3 h-3" /> 已同步 {syncedCount} 条目标记录
        </span>
        <Button
          variant={syncedOnly ? 'default' : 'outline'}
          size="sm"
          data-synced-filter
          onClick={() => setSyncedOnly(v => !v)}
          className="whitespace-nowrap"
        >
          <Target className="h-3 w-3" /> {syncedOnly ? '显示全部' : '只看目标同步'}
        </Button>
      </div>

      {/* Skill Tree: Category Cards */}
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
              <BookOpen className="w-8 h-8 mx-auto mb-1" style={{ color: config.color }} />
              <div className="text-xs font-bold">全部</div>
              <div className="text-[11px] text-muted-foreground">{data.length} 条</div>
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
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-20 text-muted-foreground">加载中...</div>
      ) : filtered.length === 0 ? (
        <Card className="py-20 text-center">
          <BookOpen className="w-16 h-16 mb-3 opacity-50" style={{ color: config.color }} />
          <h3 className="text-base font-semibold text-foreground/80">
            {catMgr.selectedCategory ? `"${catMgr.selectedCategory}" 还没有学习记录` : '还没有学习记录'}
          </h3>
          <p className="text-sm text-muted-foreground mt-1">到目标管理创建目标后，这里会自动同步学习记录。</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => navigate('/goals')}>
            <Plus className="h-3 w-3" /> 前往目标管理
          </Button>
        </Card>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
          {filtered.map((item: any) => {
            const pct = item.progress || 0;
            // 只有在目标管理里点"确定完成"后，同步记录才显示提前/延迟完成标签
            const tag = item.completion_confirmed
              ? efficiencyTag(item.duration_hours || 0, item.estimated_hours || 0)
              : null;
            return (
              <Card
                key={item.id}
                className="group relative overflow-hidden border-l-4 hover:shadow-md transition-all hover:-translate-y-0.5 cursor-pointer"
                style={{ borderLeftColor: config.color }}
              >
                <div className="p-4" onClick={() => setDetailItem(item)}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1 pr-2 min-w-0">
                      {item.category && <Badge className={badgeColor(item.category)}>{item.category}</Badge>}
                      {item.source_goal_id && <Badge className="ml-1 text-[10px]">🎯 目标同步</Badge>}
                      {tag && <span data-efficiency-tag className={`ml-1 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${EFFICIENCY_TAG_STYLE[tag]}`}>{tag}</span>}
                      <div className="mt-1.5 text-sm font-bold leading-snug">{item.title}</div>
                    </div>
                  </div>

                  <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
                    {item.start_date && <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatDate(item.start_date)}</span>}
                    {item.end_date && <span>→ {formatDate(item.end_date)}</span>}
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> 有效时长 {item.duration_hours || 0}h</span>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-muted-foreground">学习进度</span>
                      <span className="font-bold" style={{ color: config.color }}>{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${progressColor(pct)}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>

                  {item.notes && (
                    <div className="mt-2.5 text-[13px] text-foreground/70 line-clamp-2 leading-relaxed">
                      {item.notes}
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-2.5">
                    <div>
                      {item.self_rating > 0 && <RatingDisplay value={item.self_rating} />}
                    </div>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1 text-primary">
                      <Eye className="h-3 w-3" /> 查看详情
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Category Management Dialog */}
      <Dialog
        open={catMgr.manageOpen}
        onClose={() => catMgr.setManageOpen(false)}
        title={catMgr.config.dialogTitle}
        footer={
          <Button onClick={() => catMgr.setManageOpen(false)}>完成</Button>
        }
      >
        <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
          {catMgr.categories.map((cat, idx) => (
            <div key={idx} className="flex items-center gap-2 rounded-lg border border-border/50 p-2.5">
              <GripVertical className="h-4 w-4 text-muted-foreground/40 shrink-0" />
              {catMgr.editingIndex?.index === idx ? (
                <Input
                  value={catMgr.editingIndex.value}
                  onChange={e => catMgr.setEditingIndex({ ...catMgr.editingIndex!, value: e.target.value })}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      catMgr.confirmEdit(catMgr.editingIndex!.value);
                    }
                    if (e.key === 'Escape') catMgr.cancelEdit();
                  }}
                  className="flex-1 text-sm"
                  autoFocus
                />
              ) : (
                <span className="flex-1 text-sm">{cat}</span>
              )}
              <button
                onClick={() => catMgr.startEdit(idx)}
                className="text-muted-foreground hover:text-foreground p-1 rounded cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => catMgr.deleteCategory(idx)}
                className="text-muted-foreground hover:text-destructive p-1 rounded cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <Button variant="outline" size="sm" className="w-full mt-2" onClick={catMgr.addCategory}>
            <Plus className="h-3 w-3" /> 添加新分类
          </Button>
        </div>
      </Dialog>

      {/* Detail View */}
      <DetailView
        open={!!detailItem}
        onClose={() => setDetailItem(null)}
        title={detailItem?.title || '学习详情'}
        data={detailItem || {}}
        category={detailItem?.category}
        fields={config.fields}
        accentColor={config.color}
      />
    </div>
  );
}
