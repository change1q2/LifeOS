import { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { SIDEBAR_ITEMS, PINNED_SIDEBAR_KEYS } from '../config/modules';
import { cn } from '../lib/utils';
import { useAuth } from './AuthProvider';
import { LogOut, Sprout, Menu, X } from 'lucide-react';

const STORAGE_KEY = 'lifeos_sidebar_order';

function SortableItem({ item, pinned = false }: { item: typeof SIDEBAR_ITEMS[0]; pinned?: boolean }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.key, disabled: pinned });

  const style = {
    transform: pinned ? undefined : CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(pinned ? {} : attributes)}
      {...(pinned ? {} : listeners)}
      className={cn(
        'group relative flex items-center gap-2.5 rounded-md px-3.5 py-2.5 my-0.5 text-[13.5px] font-medium transition-all',
        pinned ? 'cursor-default' : 'cursor-grab active:cursor-grabbing',
        isDragging && 'opacity-50 shadow-lg shadow-indigo-500/25 scale-[1.02] z-50'
      )}
    >
      <NavLink
        to={item.key === 'today' ? '/' : `/${item.key}`}
        end={item.key === 'today'}
        className={({ isActive }) =>
          cn(
            'flex items-center gap-2.5 w-full',
            isActive
              ? 'text-white'
              : 'text-slate-400 hover:text-slate-200'
          )
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-indigo-400" />
            )}
            <span className="text-lg">{item.icon}</span>
            <span>{item.name}</span>
          </>
        )}
      </NavLink>
    </div>
  );
}

// 固定项始终置顶，并按 PINNED_SIDEBAR_KEYS 的顺序排列
const PINNED_ITEMS = PINNED_SIDEBAR_KEYS
  .map((key) => SIDEBAR_ITEMS.find((item) => item.key === key))
  .filter((item): item is typeof SIDEBAR_ITEMS[0] => Boolean(item));
const PINNED_KEY_SET = new Set(PINNED_SIDEBAR_KEYS);
// 可拖拽项：初始顺序沿用 SIDEBAR_ITEMS 中除固定项以外的相对顺序
const DEFAULT_SORTABLE_ITEMS = SIDEBAR_ITEMS.filter((item) => !PINNED_KEY_SET.has(item.key));

export function Sidebar({ mobileOpen, onMobileClose }: { mobileOpen?: boolean; onMobileClose?: () => void }) {
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const [items, setItems] = useState(DEFAULT_SORTABLE_ITEMS);

  useEffect(() => {
    const savedOrder = localStorage.getItem(STORAGE_KEY);
    if (savedOrder) {
      try {
        const order = JSON.parse(savedOrder) as string[];
        const orderedItems = [...DEFAULT_SORTABLE_ITEMS].sort((a, b) => {
          const indexA = order.indexOf(a.key);
          const indexB = order.indexOf(b.key);
          return (indexA < 0 ? 999 : indexA) - (indexB < 0 ? 999 : indexB);
        });
        setItems(orderedItems);
      } catch {
        setItems(DEFAULT_SORTABLE_ITEMS);
      }
    } else {
      setItems(DEFAULT_SORTABLE_ITEMS);
    }
  }, []);

  useEffect(() => {
    const order = items.map((item) => item.key);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  }, [items]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor)
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      setItems((items) => {
        const oldIndex = items.findIndex((item) => item.key === active.id);
        const newIndex = items.findIndex((item) => item.key === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
    if (onMobileClose) onMobileClose();
  };

  return (
    <>
      {mobileOpen && (
        <button
          onClick={onMobileClose}
          aria-label="关闭菜单"
          className="fixed top-4 right-4 z-50 p-2 rounded-lg bg-white shadow-lg md:hidden"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      <aside className={cn(
        'flex flex-shrink-0 flex-col bg-gradient-to-b from-slate-800 via-slate-800 to-slate-900 shadow-[4px_0_20px_-5px_rgba(0,0,0,0.3)]',
        'w-60 lg:w-60 xl:w-60',
        mobileOpen ? 'fixed inset-y-0 left-0 z-40 w-72' : 'hidden md:flex'
      )}>
        <div className="border-b border-white/8 px-5 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-teal-500 shadow-lg shadow-cyan-500/20">
              <Sprout className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-base font-bold text-white tracking-wide">LifeOS</div>
              <div className="text-[11px] text-slate-400">人生系统</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3">
          {/* 固定置顶项：总览仪表盘 / 今日工作台 / 任务管理 / 目标管理 */}
          <div className="flex flex-col gap-0">
            {PINNED_ITEMS.map((item) => (
              <SortableItem key={item.key} item={item} pinned />
            ))}
          </div>
          {/* 分隔线：区分固定区与可自定义排序区 */}
          {items.length > 0 && <div className="my-2 mx-3 border-t border-white/8" />}
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <div className="flex flex-col gap-0">
              {items.map((item) => (
                <SortableItem key={item.key} item={item} />
              ))}
            </div>
          </DndContext>
        </nav>

        <div className="border-t border-white/8 px-3 py-3">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-[13.5px] font-medium text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-all hover:shadow-md"
          >
            <LogOut className="w-4 h-4 flex-shrink-0" />
            <span>退出登录</span>
          </button>
          <div className="mt-2 text-[11px] text-slate-500 text-center">
            {user?.email && <span className="text-slate-400">{user.email}</span>}
          </div>
          <div className="text-[11px] text-slate-500 text-center">
            LifeOS v2.0 · Full Stack
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={onMobileClose}
        />
      )}
    </>
  );
}

export function MobileMenuButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="p-2 rounded-lg bg-white shadow-lg md:hidden fixed top-4 left-4 z-50"
    >
      <Menu className="w-5 h-5" />
    </button>
  );
}