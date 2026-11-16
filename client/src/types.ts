export type {
  ContentBlock,
  KeyResult,
  Learning,
  Travel,
  Achievement,
  Mood,
  Goal,
  HealthHabit,
  HealthLog,
  Finance,
  Social,
  Insight,
  Milestone,
  Task,
  Project,
  Resource,
  Review,
  Member,
  Attachment,
} from '@shared/schemas';

// ========== Field Config ==========

export type FieldType = 'text' | 'textarea' | 'select' | 'date' | 'time' | 'number' | 'rating' | 'tags' | 'keyresults' | 'progress' | 'module-category' | 'cascader' | 'rich-content' | 'image' | 'files' | 'members';

export interface FieldConfig {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  /** 可选：把 option 的值映射为显示文案，如 { todo: '待办' } */
  optionLabels?: Record<string, string>;
  required?: boolean;
  placeholder?: string;
  dependsOn?: string; // field key this select depends on (for dynamic options)
  presetOptions?: string[]; // preset tag options (for tags field type)
  dynamicCategories?: string; // localStorage key for dynamic category options (for select field type)
}

export interface ModuleConfig {
  name: string;
  icon: string;
  color: string;
  desc: string;
  fields: FieldConfig[];
}

export const ACHIEVEMENT_MODULES = [
  { key: 'learning', name: '学习成长', icon: 'BookOpen' },
  { key: 'travel', name: '旅行日记', icon: 'Plane' },
  { key: 'goals', name: '目标管理', icon: 'Target' },
  { key: 'health', name: '健康习惯', icon: 'Dumbbell' },
  { key: 'finance', name: '财务管理', icon: 'Wallet' },
  { key: 'social', name: '其他产品', icon: 'Users' },
  { key: 'insights', name: '收获感悟', icon: 'Lightbulb' },
  { key: 'tasks', name: '任务管理', icon: 'CheckSquare' },
  { key: 'projects', name: '项目推进', icon: 'BarChart3' },
  { key: 'resources', name: '资料中心', icon: 'FolderOpen' },
  { key: 'reviews', name: '成果复盘', icon: 'RefreshCw' },
  { key: 'manual', name: '手动成就', icon: 'Trophy' },
];
