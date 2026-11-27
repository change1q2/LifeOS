import { useState, useEffect, useMemo, useRef } from 'react';
import { Dialog } from './ui/Dialog';
import { Button } from './ui/Button';
import { Input, Textarea, Select, Label } from './ui/Input';
import { RatingInput } from './ui/Rating';
import { Cascader } from './ui/Cascader';
import { RichEditor } from './ui/RichEditor';
import { cn, todayStr } from '../lib/utils';
import { progressFromTime, efficiencyTag, EFFICIENCY_TAG_STYLE } from '../lib/kr-time';
import { Plus, X, ChevronDown, ChevronRight } from 'lucide-react';
import { getModuleCategories } from '../config/modules';
import { getRegionsForCategory, getCategoryRangeHint } from '../data/regions';
import { api } from '../lib/api';
import type { FieldConfig, ContentBlock, Member, Attachment } from '../types';

interface EntryFormProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  title: string;
  fields: FieldConfig[];
  initialData?: any;
  accentColor?: string;
}

// KR 节点类型（含新字段）
interface KRNode {
  title: string;
  type: '输入结果' | '输出结果' | '收获感悟';
  done: boolean;
  progress: number;
  estimated_time: number;
  actual_time: number;
  actual_result: string;
  completion_status: 'in_progress' | 'confirming' | 'done';
  children?: KRNode[];
}

// 默认 KR 节点
function defaultKR(): KRNode {
  return {
    title: '',
    type: '输出结果',
    done: false,
    progress: 0,
    estimated_time: 0,
    actual_time: 0,
    actual_result: '',
    completion_status: 'in_progress',
    children: [],
  };
}

// 完成确认按钮：进行中 → 确定完成（待二次确认）→ 已完成（此时才显示效率标签）
const COMPLETION_BTN: Record<string, { label: string; cls: string }> = {
  in_progress: { label: '进行中', cls: 'bg-sky-100 text-sky-700 border-sky-200 hover:bg-sky-200' },
  confirming: { label: '确定完成', cls: 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200' },
  done: { label: '已完成', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
};

// 递归 KR 行组件
function KRRoW({ kr, depth, onChange, onRemove }: {
  kr: KRNode;
  depth: number; // 0=KR, 1=child, 2=subChild
  onChange: (newKR: KRNode) => void;
  onRemove: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const hasChildren = Array.isArray(kr.children) && kr.children.length > 0;
  const isLeaf = !hasChildren;
  const isParent = hasChildren;

  const updateField = (field: keyof KRNode, value: any) => onChange({ ...kr, [field]: value });

  // 时间变化：自动按 有效/预计 回填进度（允许 >100）；预计为 0 时保留手动进度
  const updateTime = (field: 'actual_time' | 'estimated_time', value: number) => {
    const next = { ...kr, [field]: value } as KRNode;
    const auto = progressFromTime(next.actual_time, next.estimated_time);
    if (auto !== null) next.progress = auto;
    onChange(next);
  };

  const updateChild = (idx: number, newChild: KRNode) => {
    onChange({ ...kr, children: (kr.children || []).map((c, i) => i === idx ? newChild : c) });
  };
  const addChild = () => {
    onChange({ ...kr, children: [...(kr.children || []), defaultKR()] });
  };
  const removeChild = (idx: number) => {
    onChange({ ...kr, children: (kr.children || []).filter((_, i) => i !== idx) });
  };

  // 父节点聚合值
  const aggProgress = hasChildren
    ? Math.round((kr.children || []).reduce((s, c) => s + (Number(c.progress) || 0), 0) / (kr.children || []).length)
    : Number(kr.progress) || 0;
  const aggActualTime = hasChildren
    ? (kr.children || []).reduce((s, c) => s + (Number(c.actual_time) || 0), 0)
    : Number(kr.actual_time) || 0;
  const aggEstimatedTime = hasChildren
    ? (kr.children || []).reduce((s, c) => s + (Number(c.estimated_time) || 0), 0)
    : Number(kr.estimated_time) || 0;

  const isHarvest = kr.type === '收获感悟';
  const sizeCls = depth === 0 ? '' : depth === 1 ? 'text-sm' : 'text-xs';
  const iconSize = depth === 0 ? 'h-4 w-4' : depth === 1 ? 'h-4 w-4' : 'h-3 w-3';
  const placeholder = depth === 0 ? '关键结果' : depth === 1 ? '子结果' : '子子结果';

  return (
    <div className={`border ${depth === 0 ? 'border-border' : 'border-border/50'} rounded-lg ${depth > 0 ? 'm-1' : ''} overflow-hidden`}>
      {/* 头部行 */}
      <div className={`flex items-center gap-2 p-2 ${depth === 0 ? 'bg-muted/30' : depth === 1 ? 'bg-muted/20' : 'bg-muted/10'}`}>
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setCollapsed(c => !c)}
            className="shrink-0 rounded hover:bg-muted-foreground/10 cursor-pointer text-muted-foreground p-0.5"
            title={collapsed ? '展开子任务' : '折叠子任务'}
          >
            {collapsed ? <ChevronRight className={iconSize} /> : <ChevronDown className={iconSize} />}
          </button>
        ) : (
          <span className={`${iconSize} shrink-0`} />
        )}
        {isLeaf && (
          <input
            type="checkbox"
            checked={kr.done}
            onChange={e => {
              const newProgress = e.target.checked ? 100 : 0;
              onChange({ ...kr, done: e.target.checked, progress: newProgress });
            }}
            className={`${iconSize} rounded border-border accent-emerald-500 shrink-0`}
          />
        )}
        {!isLeaf && <span className={`${iconSize} shrink-0`} />}
        <Input
          value={kr.title}
          onChange={e => updateField('title', e.target.value)}
          placeholder={placeholder}
          className={`flex-1 ${sizeCls}`}
        />
        <Select
          value={kr.type}
          onChange={e => updateField('type', e.target.value)}
          className={`w-28 shrink-0 ${sizeCls}`}
        >
          <option value="输入结果">输入结果</option>
          <option value="输出结果">输出结果</option>
          <option value="收获感悟">收获感悟</option>
        </Select>
        {depth < 2 && (
          <button type="button" onClick={addChild} className="text-muted-foreground hover:text-primary p-1 cursor-pointer" title="添加子结果">
            <Plus className={iconSize} />
          </button>
        )}
        <button type="button" onClick={onRemove} className="text-muted-foreground hover:text-destructive p-1 cursor-pointer">
          <X className={iconSize} />
        </button>
      </div>

      {/* 类型相关字段：全类型都有 有效时间 + 预计；收获感悟额外有 实际成果 */}
      <div className="p-2 flex flex-wrap gap-2 items-center text-xs">
        {/* 有效时间 — 全类型通用 */}
        <label className="flex items-center gap-1">
          <span className="text-muted-foreground">有效时间</span>
          <Input
            type="number"
            step="0.1"
            value={isParent ? aggActualTime : (kr.actual_time ?? 0)}
            onChange={e => isLeaf && updateTime('actual_time', Number(e.target.value))}
            disabled={isParent}
            className={`w-20 ${sizeCls} ${isParent ? 'opacity-60' : ''}`}
            placeholder="小时"
          />
          <span className="text-muted-foreground">h</span>
          {isParent && <span className="text-[10px] text-muted-foreground">(汇总)</span>}
        </label>
        {/* 完成确认按钮：进行中 → 确定完成 → 已完成；确定完成后才在进度条显示效率标签 */}
        {isLeaf && (
          <button
            type="button"
            data-kr-complete-btn
            onClick={() => {
              const next = kr.completion_status === 'in_progress' ? 'confirming'
                : kr.completion_status === 'confirming' ? 'done' : 'done';
              updateField('completion_status', next);
            }}
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium shrink-0 ${COMPLETION_BTN[kr.completion_status || 'in_progress'].cls}`}
          >
            {COMPLETION_BTN[kr.completion_status || 'in_progress'].label}
          </button>
        )}
        {/* 预计时间 — 全类型通用 */}
        <label className="flex items-center gap-1">
          <span className="text-muted-foreground">预计</span>
          <Input
            type="number"
            step="0.1"
            value={isParent ? aggEstimatedTime : (kr.estimated_time ?? 0)}
            onChange={e => isLeaf && updateTime('estimated_time', Number(e.target.value))}
            disabled={isParent}
            className={`w-20 ${sizeCls} ${isParent ? 'opacity-60' : ''}`}
            placeholder="小时"
          />
          <span className="text-muted-foreground">h</span>
          {isParent && <span className="text-[10px] text-muted-foreground">(汇总)</span>}
        </label>
        {/* 收获感悟额外字段：实际成果 */}
        {isHarvest && (
          <label className="flex items-center gap-1 flex-1 min-w-[200px]">
            <span className="text-muted-foreground">实际成果</span>
            <Input
              value={kr.actual_result ?? ''}
              onChange={e => isLeaf && updateField('actual_result', e.target.value)}
              placeholder="实际成果/感悟"
              className={`flex-1 ${sizeCls} ${isParent ? 'opacity-60' : ''}`}
              disabled={isParent}
            />
          </label>
        )}
      </div>

      {/* 进度条：进度由有效/预计时间自动推进，手动仍可调整；允许 >100 */}
      <div className="px-2 pb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="range"
            min="0"
            max="200"
            value={Math.min(200, isParent ? aggProgress : (kr.progress ?? 0))}
            onChange={e => isLeaf && updateField('progress', Number(e.target.value))}
            disabled={isParent}
            className="flex-1 h-2 rounded-full appearance-none cursor-pointer accent-emerald-500"
            style={{
              background: `linear-gradient(to right, #10B981 ${Math.min(100, isParent ? aggProgress : (kr.progress ?? 0))}%, #e5e7eb ${Math.min(100, isParent ? aggProgress : (kr.progress ?? 0))}%)`,
              opacity: isParent ? 0.6 : 1,
            }}
          />
          <span className={`font-bold ${sizeCls}`} style={{ color: '#10B981' }}>
            {isParent ? aggProgress : (kr.progress ?? 0)}%
            {isParent && <span className="text-[10px] text-muted-foreground font-normal ml-1">(汇总)</span>}
          </span>
          {(() => {
            // 只有点击"确定完成"进入已完成状态后，才显示提前/延迟完成标签
            if ((kr.completion_status || 'in_progress') !== 'done') return null;
            const tag = efficiencyTag(isParent ? aggActualTime : kr.actual_time, isParent ? aggEstimatedTime : kr.estimated_time);
            return tag ? (
              <span data-efficiency-tag className={`inline-flex items-center rounded-full border px-1.5 py-0 text-[10px] font-medium ${EFFICIENCY_TAG_STYLE[tag]}`}>{tag}</span>
            ) : null;
          })()}
        </div>
      </div>

      {/* 子节点递归：支持折叠 */}
      {hasChildren && !collapsed && (
        <div className="ml-6 border-l-2 border-border/30">
          {kr.children!.map((child, ci) => (
            <KRRoW
              key={ci}
              kr={child}
              depth={depth + 1}
              onChange={newChild => updateChild(ci, newChild)}
              onRemove={() => removeChild(ci)}
            />
          ))}
        </div>
      )}
      {/* 折叠时显示子任务数量提示 */}
      {hasChildren && collapsed && (
        <div className="px-2 pb-1 text-[11px] text-muted-foreground">
          ▸ 已折叠 {kr.children!.length} 个子任务 — 点击左侧图标展开
        </div>
      )}
    </div>
  );
}

interface MemberItem { name: string; role: string }

export function EntryForm({ open, onClose, onSave, title, fields, initialData, accentColor = '#6366F1' }: EntryFormProps) {
  const [formData, setFormData] = useState<any>({});
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [keyResults, setKeyResults] = useState<KRNode[]>([]);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);

  // 字段级错误信息:{ [fieldKey]: '提示文案' }
  const [errors, setErrors] = useState<Record<string, string>>({});
  // 顶部 toast 提示
  const [toast, setToast] = useState<string | null>(null);
  // Cascader 弹层打开状态(用于禁用 footer 按钮,避免物理遮挡)
  const [cascaderOpen, setCascaderOpen] = useState(false);

  // 用于滚动到第一个错误字段
  const fieldRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Dynamic category options based on dependsOn field value
  const dynamicOptions = useMemo(() => {
    const map: Record<string, string[]> = {};
    fields.forEach(f => {
      if (f.type === 'module-category' && f.dependsOn) {
        const parentValue = formData[f.dependsOn];
        map[f.key] = parentValue ? getModuleCategories(parentValue) : [];
      }
    });
    return map;
  }, [formData, fields]);

  // 将任意 KR 对象归一化为 KRNode（填充新字段默认值）
  const normalizeKR = (kr: any): KRNode => ({
    title: kr?.title ?? '',
    type: (kr?.type === '输入结果' || kr?.type === '输出结果' || kr?.type === '收获感悟') ? kr.type : '输出结果',
    done: !!kr?.done,
    progress: typeof kr?.progress === 'number' ? kr.progress : (kr?.done ? 100 : 0),
    estimated_time: typeof kr?.estimated_time === 'number' ? kr.estimated_time : 0,
    actual_time: typeof kr?.actual_time === 'number' ? kr.actual_time : 0,
    actual_result: kr?.actual_result ?? '',
    completion_status: (kr?.completion_status === 'confirming' || kr?.completion_status === 'done') ? kr.completion_status : 'in_progress',
    children: Array.isArray(kr?.children) ? kr.children.map(normalizeKR) : [],
  });

  useEffect(() => {
    if (open) {
      const data: any = {};
      fields.forEach(f => {
        if (f.type === 'tags') {
          setTags(initialData?.[f.key] || []);
        } else if (f.type === 'keyresults') {
          // 兼容 key_results(服务端) 与 keyResults(客户端) 两种键
          const raw = initialData?.[f.key] ?? initialData?.key_results ?? [];
          setKeyResults(Array.isArray(raw) ? raw.map(normalizeKR) : []);
        } else if (f.type === 'members') {
          setMembers(Array.isArray(initialData?.[f.key]) ? initialData[f.key].map((m: any) => ({ name: m.name || '', role: m.role || '' })) : []);
        } else if (f.type === 'files') {
          setAttachments(Array.isArray(initialData?.[f.key]) ? initialData[f.key] : []);
        } else {
          data[f.key] = initialData?.[f.key] ?? (f.type === 'date' ? todayStr() : '');
        }
      });
      setFormData(data);
      setTagInput('');
      setErrors({});      // 每次打开都清空旧错误
      setToast(null);     // 同时清旧 toast
      setCascaderOpen(false); // 重置 cascader 状态
    }
  }, [open, initialData, fields]);

  // Toast 3 秒后自动消失(组件卸载或提前清空时自动清理)
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const setField = (key: string, value: any) => {
    setFormData((prev: any) => ({ ...prev, [key]: value }));
    // 用户开始输入时清掉该字段错误(性能优化:无错时直接返回原引用避免无意义重渲染)
    setErrors(prev => {
      if (!prev[key]) return prev;
      const { [key]: _omit, ...rest } = prev;
      return rest;
    });
  };

  const addTag = (key: string) => {
    const val = tagInput.trim();
    if (val) {
      setTags(prev => [...prev, val]);
      setTagInput('');
    }
  };

  const removeTag = (idx: number) => {
    setTags(prev => prev.filter((_, i) => i !== idx));
  };

  const addKR = () => {
    setKeyResults(prev => [...prev, defaultKR()]);
  };

  const updateKR = (idx: number, newKR: KRNode) => {
    setKeyResults(prev => prev.map((kr, i) => i === idx ? newKR : kr));
  };

  const removeKR = (idx: number) => {
    setKeyResults(prev => prev.filter((_, i) => i !== idx));
  };

  const addMember = () => setMembers(prev => [...prev, { name: '', role: '' }]);
  const updateMember = (idx: number, patch: Partial<MemberItem>) =>
    setMembers(prev => prev.map((m, i) => i === idx ? { ...m, ...patch } : m));
  const removeMember = (idx: number) => setMembers(prev => prev.filter((_, i) => i !== idx));

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        const att = await api.uploadFile(file);
        setAttachments(prev => [...prev, att]);
      }
      setToast('文件上传成功');
    } catch (e) {
      setToast('上传失败：' + (e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const removeAttachment = (idx: number) => setAttachments(prev => prev.filter((_, i) => i !== idx));

  const handleSave = () => {
    // 1. 收集必填错误
    const newErrors: Record<string, string> = {};
    for (const f of fields) {
      if (!f.required) continue;
      if (f.type === 'tags' && tags.length === 0) {
        newErrors[f.key] = `请填写${f.label}`;
      } else if (f.type === 'keyresults' && keyResults.length === 0) {
        newErrors[f.key] = `请填写${f.label}`;
      } else if (f.type !== 'tags' && f.type !== 'keyresults' && !formData[f.key]) {
        newErrors[f.key] = `请填写${f.label}`;
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setToast('请补全必填项后保存');
      // 滚动到第一个错误字段
      const firstKey = Object.keys(newErrors)[0];
      const el = fieldRefs.current[firstKey];
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    // 2. 校验通过,组装并提交
    const data = { ...formData };
    fields.forEach(f => {
      if (f.type === 'tags') data[f.key] = tags;
      if (f.type === 'keyresults') data[f.key] = keyResults.filter(kr => kr.title.trim());
      if (f.type === 'members') data[f.key] = members.filter(m => m.name.trim());
      if (f.type === 'files') data[f.key] = attachments;
    });
    onSave(data);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={<span style={{ color: accentColor }}>{title}</span>}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={cascaderOpen}
            className={cascaderOpen ? 'pointer-events-none opacity-50' : ''}
          >
            取消
          </Button>
          <Button
            onClick={handleSave}
            disabled={cascaderOpen}
            className={cascaderOpen ? 'pointer-events-none opacity-50' : ''}
            style={{ backgroundColor: accentColor }}
          >
            保存
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {fields.map((f) => (
          <div
            key={f.key}
            ref={el => { fieldRefs.current[f.key] = el; }}
          >
            <Label>
              {f.label}
              {f.required && <span className="text-destructive ml-1">*</span>}
            </Label>

            {f.type === 'text' && (
              <Input
                value={formData[f.key] || ''}
                onChange={e => setField(f.key, e.target.value)}
                placeholder={f.placeholder}
              />
            )}

            {f.type === 'number' && (
              <Input
                type="number"
                step="0.01"
                value={formData[f.key] || ''}
                onChange={e => setField(f.key, e.target.value)}
                placeholder={f.placeholder}
              />
            )}

            {f.type === 'textarea' && (
              <Textarea
                value={formData[f.key] || ''}
                onChange={e => setField(f.key, e.target.value)}
                placeholder={f.placeholder}
              />
            )}

            {f.type === 'select' && (
              <Select
                value={formData[f.key] || ''}
                onChange={e => {
                  setField(f.key, e.target.value);
                  // Clear dependent module-category fields when this field changes
                  fields.forEach(df => {
                    if (df.type === 'module-category' && df.dependsOn === f.key) {
                      setField(df.key, '');
                    }
                  });
                }}
              >
                <option value="">请选择...</option>
                {(f.dynamicCategories
                  ? (() => { try { const raw = localStorage.getItem(f.dynamicCategories); if (raw) return JSON.parse(raw); } catch {} return f.options || []; })()
                  : f.options)?.map((o: string) => (
                    <option key={o} value={o}>{f.optionLabels?.[o] ?? o}</option>
                  ))}
              </Select>
            )}

            {f.type === 'module-category' && (
              <Select
                value={formData[f.key] || ''}
                onChange={e => setField(f.key, e.target.value)}
                disabled={!formData[f.dependsOn || '']}
              >
                <option value="">
                  {formData[f.dependsOn || ''] ? '请选择一级分类...' : '请先选择所属模块'}
                </option>
                {(dynamicOptions[f.key] || []).map(o => <option key={o} value={o}>{o}</option>)}
              </Select>
            )}

            {f.type === 'date' && (
              <Input
                type="date"
                value={formData[f.key] || ''}
                onChange={e => setField(f.key, e.target.value)}
              />
            )}

            {f.type === 'time' && (
              <Input
                type="time"
                value={formData[f.key] || ''}
                onChange={e => setField(f.key, e.target.value)}
              />
            )}

            {f.type === 'cascader' && (
              <Cascader
                value={{
                  country: formData.country || '',
                  province: formData.province || '',
                  city: formData.city || '',
                  district: formData.district || '',
                }}
                onChange={(v) => {
                  setField('country', v.country);
                  setField('province', v.province);
                  setField('city', v.city);
                  setField('district', v.district);
                }}
                onOpenChange={setCascaderOpen}
                placeholder={f.placeholder}
                allowedRegions={f.dependsOn ? getRegionsForCategory(formData[f.dependsOn] || '') : undefined}
                rangeHint={f.dependsOn ? getCategoryRangeHint(formData[f.dependsOn] || '') : ''}
              />
            )}

            {f.type === 'rich-content' && (
              <RichEditor
                value={formData[f.key] || []}
                onChange={(blocks) => setField(f.key, blocks)}
              />
            )}

            {f.type === 'rating' && (
              <RatingInput
                value={formData[f.key] || 0}
                onChange={v => setField(f.key, v)}
              />
            )}

            {f.type === 'progress' && (
              <div className="space-y-2">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={formData[f.key] ?? 0}
                  onChange={e => setField(f.key, parseInt(e.target.value))}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-sky-500"
                  style={{
                    background: `linear-gradient(to right, #0EA5E9 ${formData[f.key] || 0}%, #e5e7eb ${formData[f.key] || 0}%)`,
                  }}
                />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>0%</span>
                  <span className="font-bold text-sm" style={{ color: '#0EA5E9' }}>{formData[f.key] ?? 0}%</span>
                  <span>100%</span>
                </div>
              </div>
            )}

            {f.type === 'tags' && (
              <div className="space-y-2">
                {/* Preset tag pills */}
                {f.presetOptions && f.presetOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {f.presetOptions.map(preset => {
                      const isSelected = tags.includes(preset);
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setTags(tags.filter(t => t !== preset));
                            } else {
                              setTags([...tags, preset]);
                            }
                          }}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-primary text-primary-foreground ring-1 ring-primary'
                              : 'bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                )}
                {/* Selected tags + custom input */}
                <div className="flex flex-wrap gap-1.5 rounded-md border border-input bg-background p-2 min-h-[40px]">
                  {tags.map((t, i) => (
                    <span key={i} className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs text-primary-foreground">
                      {t}
                      <button onClick={() => removeTag(i)} className="opacity-70 hover:opacity-100 cursor-pointer">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagInput}
                    onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(f.key); } }}
                    placeholder={tags.length === 0 ? (f.placeholder || '输入自定义标签，Enter 添加') : '自定义...'}
                    className="flex-1 min-w-[80px] border-none bg-transparent text-sm outline-none"
                  />
                </div>
              </div>
            )}

            {f.type === 'keyresults' && (
              <div className="space-y-2">
                {keyResults.map((kr, i) => (
                  <KRRoW
                    key={i}
                    kr={kr}
                    depth={0}
                    onChange={newKR => updateKR(i, newKR)}
                    onRemove={() => removeKR(i)}
                  />
                ))}
                <Button variant="outline" size="sm" onClick={addKR}>
                  <Plus className="h-3 w-3" /> 添加关键结果
                </Button>
              </div>
            )}

            {f.type === 'image' && (
              <div className="space-y-2">
                {formData[f.key] && <img src={formData[f.key]} alt="预览" className="max-h-40 rounded-md border border-border" />}
                <Input type="file" accept="image/*" onChange={async e => {
                  const file = e.target.files?.[0]; if (!file) return;
                  try { const { compressImage } = await import('../lib/images'); const b64 = await compressImage(file); setField(f.key, b64); } catch { setField(f.key, ''); }
                }} />
                <Input value={formData[f.key]?.startsWith('data:') ? '' : (formData[f.key] || '')} onChange={e => setField(f.key, e.target.value)} placeholder="或粘贴图片链接 https://..." />
                {formData[f.key] && <button type="button" onClick={() => setField(f.key, '')} className="text-xs text-destructive">移除图片</button>}
              </div>
            )}

            {f.type === 'members' && (
              <div className="space-y-2">
                {members.map((m, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      value={m.name}
                      onChange={e => updateMember(i, { name: e.target.value })}
                      placeholder="成员姓名"
                      className="flex-1"
                    />
                    <Input
                      value={m.role}
                      onChange={e => updateMember(i, { role: e.target.value })}
                      placeholder="角色，如 负责人/设计"
                      className="flex-1"
                    />
                    <button type="button" onClick={() => removeMember(i)} className="text-muted-foreground hover:text-destructive p-1 cursor-pointer" title="移除成员">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={addMember}>
                  <Plus className="h-3 w-3" /> 添加成员
                </Button>
              </div>
            )}

            {f.type === 'files' && (
              <div className="space-y-2">
                {attachments.length > 0 && (
                  <div className="space-y-1">
                    {attachments.map((att, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5 text-xs">
                        <span className="flex-1 truncate">{att.name}</span>
                        <span className="text-muted-foreground">{(att.size / 1024).toFixed(0)} KB</span>
                        <button type="button" onClick={() => removeAttachment(i)} className="text-muted-foreground hover:text-destructive cursor-pointer" title="移除附件">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-input px-3 py-2 text-xs text-muted-foreground hover:border-primary hover:text-primary cursor-pointer">
                  <Plus className="h-3.5 w-3.5" />
                  {uploading ? '上传中...' : '选择文件上传（PDF/Word/Excel/PPT/图片，≤20MB）'}
                  <input type="file" multiple className="hidden" disabled={uploading} onChange={e => { handleFiles(e.target.files); e.target.value = ''; }} />
                </label>
              </div>
            )}
            {errors[f.key] && (
              <p className="mt-1 text-xs text-destructive">{errors[f.key]}</p>
            )}
          </div>
        ))}
      </div>

      {/* 顶部 Toast(校验失败提示) */}
      {toast && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[10000] rounded-md bg-destructive px-5 py-2.5 text-sm font-semibold text-destructive-foreground shadow-lg animate-fadeIn"
        >
          {toast}
        </div>
      )}
    </Dialog>
  );
}
