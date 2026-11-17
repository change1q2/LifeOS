import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, Trash2, Edit3, Calendar, FolderOpen, CheckCircle2, Circle, Clock, Pause, XCircle, User, ListTodo } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useModuleData, useToast } from '../lib/hooks';
import { MODULES } from '../config/modules';
import { EntryForm } from '../components/EntryForm';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { formatDate } from '../lib/utils';
import type { Project, Task, FieldConfig } from '../types';
import { api } from '../lib/api';

const config = MODULES.projects;

const STATUS_META: Record<string, { label: string; color: string; icon: typeof Circle }> = {
  planning: { label: '规划中', color: '#64748B', icon: Circle },
  active: { label: '进行中', color: '#0EA5E9', icon: Clock },
  paused: { label: '已暂停', color: '#F59E0B', icon: Pause },
  completed: { label: '已完成', color: '#10B981', icon: CheckCircle2 },
  cancelled: { label: '已取消', color: '#6B7280', icon: XCircle },
};

export function ProjectsPage() {
  const { data: projects, loading, delete: deleteProject } = useModuleData<Project>('projects');
  const { data: tasks } = useModuleData<Task>('tasks');
  const { show, ToastEl } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditing(null);
      setFormOpen(true);
    }
  }, [searchParams]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  // 每个项目的任务统计（用于进度条）
  const taskStats = useMemo(() => {
    const map: Record<number, { total: number; done: number }> = {};
    tasks.forEach(t => {
      if (!t.project_id) return;
      if (!map[t.project_id]) map[t.project_id] = { total: 0, done: 0 };
      map[t.project_id].total++;
      if (t.status === 'done') map[t.project_id].done++;
    });
    return map;
  }, [tasks]);

  const visible = useMemo(
    () => (statusFilter === 'all' ? projects : projects.filter(p => p.status === statusFilter)),
    [projects, statusFilter]
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: projects.length };
    projects.forEach(p => { c[p.status] = (c[p.status] || 0) + 1; });
    return c;
  }, [projects]);

  const handleAdd = () => { setEditing(null); setFormOpen(true); };
  const handleEdit = (p: Project) => { setEditing(p); setFormOpen(true); };

  const handleSave = async (formData: any) => {
    try {
      const data = {
        ...formData,
        description: formData.description ?? '',
        start_date: formData.start_date ?? '',
        deadline: formData.deadline ?? '',
        color: formData.color || '#8B5CF6',
      };
      if (editing) {
        await api.update('projects', editing.id!, data);
        show('项目已更新！');
      } else {
        await api.create('projects', data);
        show('项目创建成功！🎉');
      }
      invalidate();
      setFormOpen(false);
      setEditing(null);
    } catch (e) {
      show('保存失败：' + (e as Error).message);
    }
  };

  const handleDelete = (p: Project) => {
    const linked = taskStats[p.id!]?.total || 0;
    const tip = linked > 0 ? `该项目下还有 ${linked} 个任务（不会被删除），确定删除项目吗？` : '确定删除这个项目吗？';
    if (!confirm(tip)) return;
    deleteProject(p.id!);
    show('已删除');
  };

  const fields: FieldConfig[] = config.fields;

  return (
    <div className="animate-fadeIn">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ backgroundColor: config.color + '20' }}>
            <FolderOpen className="w-5 h-5" style={{ color: config.color }} />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">{config.name}</h2>
            <p className="text-xs text-muted-foreground">{config.desc}</p>
          </div>
        </div>
        <Button onClick={handleAdd} style={{ backgroundColor: config.color }}>
          <Plus className="h-4 w-4" /> 新建项目
        </Button>
      </div>

      {/* Status filter */}
      <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setStatusFilter('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
            statusFilter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'
          }`}
        >
          全部 ({counts.all || 0})
        </button>
        {Object.entries(STATUS_META).map(([key, meta]) => (
          <button
            key={key}
            onClick={() => setStatusFilter(key)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1 ${
              statusFilter === key ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80'
            }`}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.color }} />
            {meta.label} ({counts[key] || 0})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-20 text-muted-foreground">加载中...</div>
      ) : visible.length === 0 ? (
        <Card className="p-10 text-center">
          <div className="text-4xl mb-3">📊</div>
          <div className="text-sm text-muted-foreground mb-4">还没有项目，先创建一个吧</div>
          <Button onClick={handleAdd} style={{ backgroundColor: config.color }}>
            <Plus className="h-4 w-4" /> 新建项目
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map(p => {
            const meta = STATUS_META[p.status] || STATUS_META.planning;
            const accent = p.color || config.color;
            const stats = taskStats[p.id!] || { total: 0, done: 0 };
            const percent = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
            const StatusIcon = meta.icon;
            return (
              <Card key={p.id} className="overflow-hidden flex flex-col" style={{ borderTop: `3px solid ${accent}` }}>
                <div className="p-4 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-base font-bold leading-tight truncate">{p.name}</div>
                      <Badge className="mt-1.5 text-[10px]" style={{ backgroundColor: meta.color + '20', color: meta.color }}>
                        <StatusIcon className="h-2.5 w-2.5 mr-0.5" />{meta.label}
                      </Badge>
                    </div>
                    <div className="flex gap-0.5 shrink-0">
                      <button
                        onClick={() => handleEdit(p)}
                        className="text-muted-foreground/60 hover:text-primary hover:bg-primary/10 transition-all rounded p-1 cursor-pointer"
                        title="编辑"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(p)}
                        className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-all rounded p-1 cursor-pointer"
                        title="删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {p.description && (
                    <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{p.description}</p>
                  )}

                  <div className="flex items-center gap-3 mt-3 text-[11px] text-muted-foreground flex-wrap">
                    {p.start_date && (
                      <span className="flex items-center gap-0.5">
                        <Calendar className="h-2.5 w-2.5" />开始 {formatDate(p.start_date)}
                      </span>
                    )}
                    {p.deadline && (
                      <span className="flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" />截止 {formatDate(p.deadline)}
                      </span>
                    )}
                  </div>

                  {/* Task progress */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-muted-foreground">
                        任务 {stats.done}/{stats.total}
                      </span>
                      <span className="font-bold" style={{ color: accent }}>{percent}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${percent}%`, backgroundColor: accent }}
                      />
                    </div>
                  </div>

                  {/* Members + 查看任务 */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {(p.members || []).length > 0 ? (
                        <>
                          {p.members!.slice(0, 4).map((m: any, i: number) => (
                            <span
                              key={i}
                              title={`${m.name}${m.role ? ' · ' + m.role : ''}`}
                              className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white ring-2 ring-card"
                              style={{ backgroundColor: accent }}
                            >
                              {m.name?.slice(0, 1) || '?'}
                            </span>
                          ))}
                          {p.members!.length > 4 && (
                            <span className="text-[10px] text-muted-foreground">+{p.members!.length - 4}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><User className="h-3 w-3" />暂无成员</span>
                      )}
                    </div>
                    <button
                      onClick={() => navigate(`/tasks?project=${p.id}`)}
                      className="text-[11px] font-medium px-2 py-1 rounded-md hover:bg-muted transition-colors flex items-center gap-1 cursor-pointer"
                      style={{ color: accent }}
                    >
                      <ListTodo className="h-3.5 w-3.5" />查看任务
                    </button>
                  </div>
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
        title={`${editing ? '编辑' : '新建'}项目`}
        fields={fields}
        initialData={editing}
        accentColor={config.color}
      />

      {ToastEl}
    </div>
  );
}

export default ProjectsPage;
