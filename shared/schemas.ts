import { z } from 'zod';

export const ContentBlockSchema = z.union([
  z.object({ type: z.literal('text'), value: z.string() }),
  z.object({ type: z.literal('image'), value: z.string(), caption: z.string().optional() }),
]);

export const KeyResultSchema: z.ZodType<{ title: string; type?: '输入结果' | '输出结果' | '收获感悟'; done: boolean; progress?: number; estimated_time?: number; actual_time?: number; actual_result?: string; children?: KeyResult[] }> = z.lazy(() => z.object({
  title: z.string(),
  type: z.enum(['输入结果','输出结果','收获感悟']).optional(),
  done: z.boolean(),
  progress: z.number().min(0).max(100).optional(),
  estimated_time: z.number().optional(),
  actual_time: z.number().optional(),
  actual_result: z.string().optional(),
  children: z.array(KeyResultSchema).optional(),
}));

export const LearningSchema = z.object({
  id: z.number().optional(),
  category: z.string(),
  title: z.string(),
  source: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  duration_hours: z.number(),
  progress: z.number(),
  self_rating: z.number(),
  notes: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const TravelSchema = z.object({
  id: z.number().optional(),
  destination: z.string(),
  category: z.string(),
  country: z.string(),
  province: z.string(),
  city: z.string(),
  district: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  mood: z.number(),
  weather: z.string(),
  highlights: z.string(),
  highlights_blocks: ContentBlockSchema.array().optional(),
  reflections: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const AchievementSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  module: z.string(),
  category: z.string(),
  subcategory: z.string(),
  source_id: z.number().nullable(),
  source_module: z.string(),
  source_title: z.string(),
  parent_id: z.number().nullable(),
  locked: z.boolean(),
  date: z.string(),
  description: z.string(),
  feeling: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const MoodSchema = z.object({
  id: z.number().optional(),
  date: z.string(),
  score: z.number(),
  emotions: z.string().array(),
  journal: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const GoalSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  category: z.string(),
  deadline: z.string(),
  key_results: KeyResultSchema.array(),
  note: z.string(),
  linked_module: z.string().optional(),
  linked_category: z.string().optional(),
  linked_id: z.number().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const HealthHabitSchema = z.object({
  id: z.number().optional(),
  habit_name: z.string(),
  frequency: z.string(),
  records: z.string().array().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const HealthLogSchema = z.object({
  id: z.number().optional(),
  category: z.string(),
  date: z.string(),
  exercise: z.string(),
  sleep: z.number(),
  water: z.number(),
  weight: z.number(),
  note: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const FinanceSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  category: z.string(),
  target_amount: z.number(),
  current_amount: z.number(),
  mood: z.number(),
  completion: z.number(),
  deadline: z.string(),
  note: z.string(),
  date: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const SocialSchema = z.object({
  id: z.number().optional(),
  product_name: z.string(),
  link: z.string(),
  image: z.string(),
  category: z.string().optional(),
  name: z.string().optional(),
  relationship: z.string().optional(),
  last_contact: z.string().optional(),
  notes: z.string().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const InsightSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  category: z.string(),
  source: z.string(),
  date: z.string(),
  content: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const MilestoneSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  category: z.string(),
  target_date: z.string(),
  completed: z.boolean(),
  completion_date: z.string().optional(),
  description: z.string(),
  progress: z.number(),
  related_module: z.string(),
  related_id: z.number().optional(),
  priority: z.number(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

// 轻量成员：自由文本，不接真实账号（软引用键为 name）
export const MemberSchema = z.object({
  name: z.string(),
  role: z.string().optional(),
});

// 真实文件附件：二进制存磁盘，此处仅存元数据
export const AttachmentSchema = z.object({
  name: z.string(),
  stored_name: z.string(),
  url: z.string(),
  size: z.number(),
  mime: z.string(),
  uploaded_at: z.string(),
});

export const TaskSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  description: z.string(),
  status: z.enum(['todo', 'in_progress', 'done', 'archived']),
  priority: z.enum(['low', 'medium', 'high']),
  project_id: z.number().nullable(),
  due_date: z.string(),
  due_time: z.string().optional(),  // "HH:mm"，工作台展示"今天 10:00"
  tags: z.string().array().optional(),
  assignee: z.string().optional(),              // 指派成员名（软引用 members[].name）
  attachments: z.array(AttachmentSchema).optional(),
  completed_at: z.string().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const ProjectSchema = z.object({
  id: z.number().optional(),
  name: z.string(),
  description: z.string(),
  status: z.enum(['planning', 'active', 'paused', 'completed', 'cancelled']),
  start_date: z.string(),
  deadline: z.string(),
  color: z.string().optional(),
  members: z.array(MemberSchema).optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const ResourceSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  category: z.string(),
  type: z.string(),
  url: z.string(),
  description: z.string(),
  rating: z.number(),
  tags: z.string().array().optional(),
  project_id: z.number().nullable().optional(),
  attachments: z.array(AttachmentSchema).optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const ReviewSchema = z.object({
  id: z.number().optional(),
  title: z.string(),
  category: z.string(),
  period: z.string(),
  summary: z.string(),
  achievements: z.string(),
  improvements: z.string(),
  next_actions: z.string(),
  project_id: z.number().nullable().optional(),
  resource_ids: z.array(z.number()).optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const CreateGoalSchema = GoalSchema.omit({ id: true, created_at: true, updated_at: true }).extend({
  keyResults: KeyResultSchema.array().optional(),
});

export const UpdateGoalSchema = CreateGoalSchema.partial();

export const ToggleKRParamsSchema = z.object({
  krIndex: z.number(),
  childIndex: z.number().optional(),
  subChildIndex: z.number().optional(),
});

export const CreateHabitSchema = HealthHabitSchema.omit({ id: true, records: true, created_at: true, updated_at: true }).extend({
  habitName: z.string(),
});

export const ToggleHabitParamsSchema = z.object({
  date: z.string(),
});

export const CreateLogSchema = HealthLogSchema.omit({ id: true, created_at: true, updated_at: true });

export type ContentBlock = z.infer<typeof ContentBlockSchema>;
export type KeyResult = z.infer<typeof KeyResultSchema>;
export type Member = z.infer<typeof MemberSchema>;
export type Attachment = z.infer<typeof AttachmentSchema>;
export type Learning = z.infer<typeof LearningSchema>;
export type Travel = z.infer<typeof TravelSchema>;
export type Achievement = z.infer<typeof AchievementSchema>;
export type Mood = z.infer<typeof MoodSchema>;
export type Goal = z.infer<typeof GoalSchema>;
export type HealthHabit = z.infer<typeof HealthHabitSchema>;
export type HealthLog = z.infer<typeof HealthLogSchema>;
export type Finance = z.infer<typeof FinanceSchema>;
export type Social = z.infer<typeof SocialSchema>;
export type Insight = z.infer<typeof InsightSchema>;
export type Milestone = z.infer<typeof MilestoneSchema>;
export type Task = z.infer<typeof TaskSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Resource = z.infer<typeof ResourceSchema>;
export type Review = z.infer<typeof ReviewSchema>;

export function normalizeKeyResult(kr: any): KeyResult {
  const type = kr?.type ?? '输出结果';
  const progress = typeof kr?.progress === 'number' ? kr.progress : (kr?.done ? 100 : 0);
  return {
    title: kr?.title ?? '',
    type,
    done: kr?.done ?? false,
    progress,
    estimated_time: typeof kr?.estimated_time === 'number' ? kr.estimated_time : 0,
    actual_time: typeof kr?.actual_time === 'number' ? kr.actual_time : 0,
    actual_result: kr?.actual_result ?? '',
    children: Array.isArray(kr?.children) ? kr.children.map(normalizeKeyResult) : undefined,
  } as any;
}

export function normalizeKeyResults(krs: any[]): KeyResult[] {
  return (krs || []).map(normalizeKeyResult);
}