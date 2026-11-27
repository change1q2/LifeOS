import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Edit3, Calendar, Tag, Flag, FolderOpen, CheckCircle2, Circle, Clock, Archive, User } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useModuleData, useToast } from '../lib/hooks';
import { MODULES } from '../config/modules';
import { EntryForm } from '../components/EntryForm';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { formatDate } from '../lib/utils';
import type { Task, Goal, FieldConfig } from '../types';

// 目标没有独立颜色字段，按类别取一个稳定色，便于看板识别
const GOAL_COLORS = ['#10B981', '#8B5CF6', '#0EA5E9', '#F59E0B', '#EC4899', '#F43F5E'];
const goalColor = (g?: Goal): string => {
  if (!g) return '#10B981';
  let h = 0;
  for (const ch of (g.title || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GOAL_COLORS[h % GOAL_COLORS.length];
};
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { api } from '../lib/api';

const config = MODULES.tasks;

const STATUS_COLUMNS = [
  { key: 'todo', label: '待办', icon: Circle, color: '#64748B' },
  { key: 'in_progress', label: '进行中', icon: Clock, color: '#F59E0B' },
  { key: 'done', label: '已完成', icon: CheckCircle2, color: '#10B981' },
  { key: 'archived', label: '已归档', icon: Archive, color: '#6B7280' },
] as const;

const STATUS_KEYS: string[] = STATUS_COLUMNS.map(c => c.key);

const PRIORITY_MAP: Record<string, { label: string; color: string }> = {
  high: { label: '高', color: '#EF4444' },
  medium: { label: '中', color: '#F59E0B' },
  low: { label: '低', color: '#10B981' },
};

interface SortableTaskCardProps {
  task: Task;
  goals: Goal[];
  onEdit: (task: Task) => void;
  onDelete: (id: number) => void;
  onStatusChange: (task: Task, newStatus: Task['status']) => void;
}

function SortableTaskCard({ task, goals, onEdit, onDelete, onStatusChange }: SortableTaskCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id! });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const goal = goals.find(p => p.id === task.goal_id);
  const priority = PRIORITY_MAP[task.priority] || PRIORITY_MAP.medium;

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <Card
        className="p-3 mb-2 cursor-grab active:cursor-grabbing hover:shadow-md transition-all border-l-4"
        style={{ borderLeftColor: priority.color }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold leading-tight">{task.title}</div>
            {task.description && (
              <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{task.description}</div>
            )}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <Badge className="text-[10px]" style={{ backgroundColor: priority.color + '20', color: priority.color }}>
                <Flag className="h-2.5 w-2.5 mr-0.5" />{priority.label}
              </Badge>
              {task.derived_from_goal && (
                <Badge className="text-[10px] bg-emerald-50 text-emerald-700">🎯 目标同步</Badge>
              )}
              {goal && (
                <Badge className="text-[10px]" style={{ backgroundColor: goalColor(goal) + '20', color: goalColor(goal) }}>
                  <FolderOpen className="h-2.5 w-2.5 mr-0.5" />{goal.title}
                </Badge>
              )}
              {task.assignee && (
                <Badge className="text-[10px] bg-muted text-muted-foreground">
                  <User className="h-2.5 w-2.5 mr-0.5" />{task.assignee}
                </Badge>
              )}
              {task.due_date && (
                <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                  <Calendar className="h-2.5 w-2.5" />{formatDate(task.due_date)}{task.due_time ? ` ${task.due_time}` : ''}
                </span>
              )}
            </div>
            {task.tags && task.tags.length > 0 && (
              <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                {task.tags.map((tag, i) => (
                  <span key={i} className="text-[10px] bg-muted px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                    <Tag className="h-2 w-2" />{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-0.5 shrink-0" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => onEdit(task)}
              className="text-muted-foreground/60 hover:text-primary hover:bg-primary/10 transition-all rounded p-1 cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onDelete(task.id!)}
              className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-all rounded p-1 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {/* Quick status buttons */}
        <div className="flex gap-1 mt-2 pt-2 border-t border-border/50" onClick={e => e.stopPropagation()}>
          {STATUS_COLUMNS.filter(s => s.key !== task.status).map(s => (
            <button
              key={s.key}
              onClick={() => onStatusChange(task, s.key as Task['status'])}
              className="text-[10px] px-1.5 py-0.5 rounded bg-muted hover:bg-muted/80 transition-colors"
              style={{ color: s.color }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}

interface TaskColumnProps {
  column: typeof STATUS_COLUMNS[number];
  tasks: Task[];
  goals: Goal[];
  onEdit: (task: Task) => void;
  onDelete: (id: number) => void;
  onStatusChange: (task: Task, newStatus: Task['status']) => void;
}

function TaskColumn({ column, tasks, goals, onEdit, onDelete, onStatusChange }: TaskColumnProps) {
  // 让整列成为可放置区域：拖到空白列也能落到该状态
  const { setNodeRef, isOver } = useDroppable({ id: column.key });
  const Icon = column.icon;

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 mb-3 px-1" style={{ color: column.color }}>
        <Icon className="h-4 w-4" />
        <span className="text-sm font-bold">{column.label}</span>
        <span className="text-xs text-muted-foreground ml-auto bg-muted px-1.5 py-0.5 rounded-full">
          {tasks.length}
        </span>
      </div>
      <SortableContext items={tasks.map(t => t.id!)} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`flex-1 min-h-[200px] rounded-lg p-2 transition-colors ${
            isOver ? 'bg-primary/10 ring-2 ring-primary/40' : 'bg-muted/30'
          }`}
        >
          {tasks.map(task => (
            <SortableTaskCard
              key={task.id}
              task={task}
              goals={goals}
              onEdit={onEdit}
              onDelete={onDelete}
              onStatusChange={onStatusChange}
            />
          ))}
          {tasks.length === 0 && (
            <div className="text-center py-8 text-muted-foreground/50 text-xs">
              拖拽任务到此列
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

export function TasksPage() {
  const { data: tasks, loading, delete: deleteTask } = useModuleData<Task>('tasks');
  const { data: goals } = useModuleData<Goal>('goals');
  const { show, ToastEl } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [searchParams] = useSearchParams();

  // 支持从工作台/目标卡带参跳转：?goal=id 预筛选，?new=1 自动打开新建表单
  useEffect(() => {
    const goal = searchParams.get('goal');
    if (goal) setFilter(goal);
    if (searchParams.get('new') === '1') {
      setEditing(null);
      setFormOpen(true);
    }
  }, [searchParams]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  // 动态字段：把目标列表注入 goal_id 下拉（value 是 id 字符串，显示文案是目标标题）
  // 历史任务仍保留负责人数据，这里汇总目标成员仅用于筛选栏的负责人下拉
  const allMembers = useMemo(() => {
    const names = new Set<string>();
    goals.forEach(g => (g.members || []).forEach((m: any) => { if (m.name) names.add(m.name); }));
    return Array.from(names);
  }, [goals]);

  const dynamicFields = useMemo<FieldConfig[]>(() => {
    return config.fields.map((f): FieldConfig => {
      if (f.key === 'goal_id') {
        const available = goals;
        const optionLabels: Record<string, string> = { '': '无目标' };
        available.forEach(g => { optionLabels[String(g.id)] = g.title; });
        return {
          ...f,
          options: available.map(g => String(g.id)),
          optionLabels,
        };
      }
      return f;
    });
  }, [goals]);

  const filteredTasks = useMemo(() => {
    // 新派生/新建任务排在最上面
    let list = [...tasks].sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
    if (filter === 'unassigned') list = list.filter(t => !t.goal_id);
    else if (filter !== 'all') list = list.filter(t => t.goal_id === Number(filter));
    if (assigneeFilter !== 'all') list = list.filter(t => t.assignee === assigneeFilter);
    return list;
  }, [tasks, filter, assigneeFilter]);

  const handleAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const handleEdit = (task: Task) => {
    setEditing(task);
    setFormOpen(true);
  };

  // 统一刷新：API 写完必须让 React Query 失效，否则列表不会更新
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['goals'] });
  };

  const handleSave = async (formData: any) => {
    try {
      const data = {
        ...formData,
        description: formData.description ?? '',
        due_date: formData.due_date ?? '',
        goal_id: formData.goal_id ? Number(formData.goal_id) : null,
      };
      if (editing) {
        await api.update('tasks', editing.id!, data);
        show('任务已更新！');
      } else {
        await api.create('tasks', data);
        show('任务创建成功！🎉');
      }
      invalidate();
      setFormOpen(false);
      setEditing(null);
    } catch (e) {
      show('保存失败：' + (e as Error).message);
    }
  };

  const handleDelete = (id: number) => {
    if (!confirm('确定删除这个任务吗？')) return;
    deleteTask(id);
    show('已删除');
  };

  const handleStatusChange = async (task: Task, newStatus: Task['status']) => {
    const updates: Partial<Task> = { status: newStatus };
    if (newStatus === 'done' && !task.completed_at) {
      updates.completed_at = new Date().toISOString();
    }
    try {
      await api.update('tasks', task.id!, updates);
      invalidate();
      show(`任务已移至「${STATUS_COLUMNS.find(s => s.key === newStatus)?.label}」`);
    } catch (e) {
      show('更新失败：' + (e as Error).message);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(Number(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!over) return;

    const taskId = Number(active.id);
    const overId = over.id;

    // 目标是列本身（列 id 是状态字符串），或者另一张任务卡（取它的状态）
    let targetStatus: Task['status'] | null = null;
    if (typeof overId === 'string' && STATUS_KEYS.includes(overId)) {
      targetStatus = overId as Task['status'];
    } else {
      const overTask = tasks.find(t => t.id === Number(overId));
      if (overTask) targetStatus = overTask.status;
    }

    if (!targetStatus) return;

    const task = tasks.find(t => t.id === taskId);
    if (!task || task.status === targetStatus) return;

    await handleStatusChange(task, targetStatus);
  };

  const activeTask = activeId ? tasks.find(t => t.id === activeId) : null;

  const taskCounts = useMemo(() => {
    const counts: Record<string, number> = { all: tasks.length, unassigned: 0 };
    tasks.forEach(t => {
      if (!t.goal_id) counts.unassigned++;
    });
    return counts;
  }, [tasks]);

  return (
    <div className="animate-fadeIn">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: config.color + '20' }}>
            <CheckCircle2 className="w-5 h-5" style={{ color: config.color }} />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">{config.name}</h2>
            <p className="text-xs text-muted-foreground">{config.desc}</p>
          </div>
        </div>
        <Button onClick={handleAdd} style={{ backgroundColor: config.color }}>
          <Plus className="h-4 w-4" /> 添加任务
        </Button>
      </div>

      {/* Filter */}
      <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
            filter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'
          }`}
        >
          全部 ({taskCounts.all})
        </button>
        <button
          onClick={() => setFilter('unassigned')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
            filter === 'unassigned' ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'
          }`}
        >
          未分配 ({taskCounts.unassigned})
        </button>
        {goals.map(g => (
          <button
            key={g.id}
            onClick={() => setFilter(String(g.id))}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
              filter === String(g.id) ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'
            }`}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: goalColor(g) }} />
            {g.title}
          </button>
        ))}
        {allMembers.length > 0 && (
          <select
            value={assigneeFilter}
            onChange={e => setAssigneeFilter(e.target.value)}
            className="ml-auto px-2.5 py-1.5 rounded-full text-xs font-medium bg-muted border-none outline-none cursor-pointer"
          >
            <option value="all">全部负责人</option>
            {allMembers.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        )}
      </div>

      {/* Kanban Board */}
      {loading ? (
        <div className="text-center py-20 text-muted-foreground">加载中...</div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {STATUS_COLUMNS.map(column => (
              <TaskColumn
                key={column.key}
                column={column}
                tasks={filteredTasks.filter(t => t.status === column.key)}
                goals={goals}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onStatusChange={handleStatusChange}
              />
            ))}
          </div>
          <DragOverlay>
            {activeTask ? (
              <Card className="p-3 shadow-lg border-l-4 opacity-90 rotate-3" style={{ borderLeftColor: PRIORITY_MAP[activeTask.priority]?.color }}>
                <div className="text-sm font-semibold">{activeTask.title}</div>
              </Card>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Form Dialog */}
      <EntryForm
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSave={handleSave}
        title={`${editing ? '编辑' : '添加'}任务`}
        fields={dynamicFields}
        initialData={editing}
        accentColor={config.color}
      />

      {ToastEl}
    </div>
  );
}

export default TasksPage;
