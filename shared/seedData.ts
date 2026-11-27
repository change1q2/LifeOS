export interface SeedData {
  learning: any[];
  travel: any[];
  achievements: any[];
  mood: any[];
  goals: any[];
  health_habits: any[];
  habit_records: { habit_id: number; date: string }[];
  health_logs: any[];
  finance: any[];
  social: any[];
  insights: any[];
  milestones: any[];
  tasks: any[];
  resources: any[];
  reviews: any[];
  [key: string]: any[] | { habit_id: number; date: string }[];
}

function dateOffset(days: number): string {
  const t = new Date();
  t.setDate(t.getDate() - days);
  return t.toISOString().split('T')[0];
}

export function getSeedData(): SeedData {
  const d = dateOffset;
  return {
    learning: [
      { id: 1, category: '职业能力提升', title: '《原则》', source: '瑞·达利欧', start_date: d(20), end_date: d(10), duration_hours: 15, progress: 100, self_rating: 5, notes: '关于决策和人生原则的深刻思考，核心观点是"极度透明+极度真实"才能做出好决策。', created_at: d(20) },
      { id: 2, category: '职业能力提升', title: '产品经理进阶训练营', source: '极客时间', start_date: d(10), end_date: '', duration_hours: 8.5, progress: 60, self_rating: 4, notes: '系统学习产品方法论，从需求分析到产品落地全流程。', created_at: d(10) },
      { id: 3, category: '投资理财学习', title: 'SQL数据分析', source: '自学', start_date: d(5), end_date: '', duration_hours: 0, progress: 35, self_rating: 0, notes: '为数据驱动决策打基础，正在练习复杂查询。', created_at: d(5) },
    ],
    travel: [
      { id: 1, category: '亚洲旅行', destination: '京都', country: '日本', province: '京都', city: '京都', district: '东山区', start_date: d(45), end_date: d(41), mood: 5, weather: '晴', highlights: '樱花季的哲学之道，漫步在花瓣飘落的小路上，时间仿佛静止了。清水寺的夜景也很震撼。', highlights_blocks: [], reflections: '旅行最大的收获是学会了放慢脚步。在京都的古寺里坐了一下午，什么也没做，但内心前所未有的平静。原来生活不需要时刻奔跑。', created_at: d(45) },
      { id: 2, category: '国内旅行', destination: '大理', country: '中国', province: '云南', city: '大理', district: '大理市', start_date: d(80), end_date: d(75), mood: 4, weather: '多云', highlights: '洱海骑行，苍山徒步，在古城里喝茶发呆。', highlights_blocks: [], reflections: '大理让我重新思考了"生活节奏"这件事。不是所有地方都需要像大城市一样快。', created_at: d(80) },
    ],
    achievements: [
      { id: 1, title: '独立负责产品从0到1上线', module: '手动成就', category: '职业', subcategory: '产品管理', source_id: null, source_module: '', source_title: '', parent_id: null, locked: false, date: d(30), description: '从需求调研到产品上线全流程负责，上线后首周用户量突破预期。', feeling: '成就感爆棚！更加坚定了做产品的信心。原来把一件事从头做到尾的感觉这么好。', created_at: d(30) },
      { id: 2, title: '坚持跑步100天', module: '手动成就', category: '健康', subcategory: '运动', source_id: null, source_module: '', source_title: '', parent_id: null, locked: false, date: d(15), description: '连续100天每天跑步3公里以上，体重减了5公斤。', feeling: '自律带来的自由感，比任何事情都让人踏实。', created_at: d(15) },
      { id: 3, title: '读完12本书', module: '手动成就', category: '学习', subcategory: '阅读习惯', source_id: null, source_module: '', source_title: '', parent_id: null, locked: false, date: d(60), description: '半年读完12本书，涵盖产品、心理学、传记等领域。', feeling: '知识的复利效应开始显现，看问题的角度更多元了。', created_at: d(60) },
      { id: 4, title: '学习成长基础', module: '学习成长', category: '', subcategory: '', source_id: null, source_module: '', source_title: '', parent_id: null, locked: true, date: d(90), description: '学习成长模块的根节点成就', feeling: '持续学习是人生最好的投资。', created_at: d(90) },
      { id: 5, title: '旅行日记起点', module: '旅行日记', category: '', subcategory: '', source_id: null, source_module: '', source_title: '', parent_id: null, locked: true, date: d(85), description: '旅行日记模块的根节点成就', feeling: '世界那么大，去看看。', created_at: d(85) },
    ],
    mood: [
      { id: 1, date: d(0), score: 4, emotions: ['平静', '感恩', '充实'], journal: '今天完成了季度汇报，反馈不错。晚上散步时突然觉得，生活中值得感激的事情其实很多。', created_at: d(0) },
      { id: 2, date: d(1), score: 3, emotions: ['一般', '略疲惫'], journal: '加班到很晚，有些累。但想到正在做的产品有意义，也就不那么难熬了。', created_at: d(1) },
      { id: 3, date: d(2), score: 5, emotions: ['开心', '满足'], journal: '和好朋友吃了一顿火锅，聊了很多。能有人倾诉和分享，是很大的幸福。', created_at: d(2) },
      { id: 4, date: d(3), score: 2, emotions: ['焦虑', '迷茫'], journal: '对未来有些不确定感。但理性想想，这种焦虑本身也是一种动力。', created_at: d(3) },
      { id: 5, date: d(4), score: 4, emotions: ['有干劲', '乐观'], journal: '制定了一个新的学习计划，感觉找到了方向。行动是治愈焦虑的良药。', created_at: d(4) },
      { id: 6, date: d(5), score: 3, emotions: ['平静'], journal: '普通的一天，按部就班。有时候平淡也是一种幸福。', created_at: d(5) },
      { id: 7, date: d(6), score: 5, emotions: ['兴奋', '自豪'], journal: '跑步突破了个人最好成绩！身体和心态都在变好。', created_at: d(6) },
    ],
    goals: [
      { id: 1, title: '2026年读完24本书', category: '学习', deadline: '2026-12-31', key_results: [{ title: '每月读2本书', type: '输出结果', done: true, progress: 100, estimated_time: 0, actual_time: 0, actual_result: '' }, { title: '建立读书笔记体系', type: '输出结果', done: true, progress: 100, estimated_time: 0, actual_time: 0, actual_result: '' }, { title: '输出12篇读书笔记', type: '输出结果', done: false, progress: 0, estimated_time: 0, actual_time: 0, actual_result: '' }], note: '阅读是投入产出比最高的自我投资。', created_at: d(60) },
      { id: 2, title: '存款达到年度目标', category: '财务', deadline: '2026-12-31', key_results: [{ title: '月度储蓄率≥30%', type: '输出结果', done: true, progress: 100, estimated_time: 0, actual_time: 0, actual_result: '' }, { title: '建立应急基金', type: '输出结果', done: false, progress: 0, estimated_time: 0, actual_time: 0, actual_result: '' }, { title: '开始基金定投', type: '输出结果', done: true, progress: 100, estimated_time: 0, actual_time: 0, actual_result: '' }], note: '财务自由是人生自由的基础。', created_at: d(60) },
      { id: 3, title: '提升产品专业能力', category: '职业', deadline: '2026-09-30', key_results: [{ title: '完成产品训练营', type: '输出结果', done: false, progress: 0, estimated_time: 0, actual_time: 0, actual_result: '' }, { title: '独立负责一个产品模块', type: '输出结果', done: true, progress: 100, estimated_time: 0, actual_time: 0, actual_result: '' }, { title: '输出5篇产品方法论文章', type: '输出结果', done: false, progress: 0, estimated_time: 0, actual_time: 0, actual_result: '' }], note: '持续精进，做有价值的产品。', created_at: d(60) },
      { id: 4, title: 'LifeOS 2.0 升级', category: '项目转化', deadline: '2026-12-18', key_results: [{ title: '重构个人生活管理系统，增加任务管理和目标追踪功能', type: '输出结果', done: false, progress: 33, estimated_time: 0, actual_time: 0, actual_result: '' }], note: '原项目：LifeOS 2.0 升级 ｜ 原项目颜色：#8B5CF6', members: [{ name: '我', role: '负责人' }, { name: '小林', role: '设计' }], created_at: d(14) },
      { id: 5, title: '前端技能提升', category: '项目转化', deadline: '2026-11-19', key_results: [{ title: '系统学习 React、TypeScript 和现代前端工程化', type: '输出结果', done: false, progress: 50, estimated_time: 0, actual_time: 0, actual_result: '' }], note: '原项目：前端技能提升 ｜ 原项目颜色：#0EA5E9', members: [{ name: '我', role: '负责人' }], created_at: d(30) },
      { id: 6, title: '个人财务管理', category: '项目转化', deadline: '2026-08-20', key_results: [{ title: '建立完善的个人财务追踪和预算体系', type: '输出结果', done: false, progress: 0, estimated_time: 0, actual_time: 0, actual_result: '' }], note: '原项目：个人财务管理 ｜ 原项目颜色：#10B981', members: [], created_at: d(60) },
      { id: 7, title: '健康生活计划', category: '项目转化', deadline: '2026-10-19', key_results: [{ title: '建立规律的运动和饮食习惯', type: '输出结果', done: true, progress: 100, estimated_time: 0, actual_time: 0, actual_result: '' }], note: '原项目：健康生活计划 ｜ 原项目颜色：#F97316', members: [], created_at: d(90) },
    ],
    health_habits: [
      { id: 1, habit_name: '每日阅读30分钟', frequency: '每日', created_at: d(14) },
      { id: 2, habit_name: '运动30分钟', frequency: '每日', created_at: d(14) },
      { id: 3, habit_name: '早起7点前', frequency: '每日', created_at: d(14) },
    ],
    habit_records: (() => {
      const records: { habit_id: number; date: string }[] = [];
      for (let i = 0; i < 7; i++) {
        for (let h = 1; h <= 3; h++) {
          if (Math.random() > 0.3 || i < 3) records.push({ habit_id: h, date: d(i) });
        }
      }
      return records;
    })(),
    health_logs: [
      { id: 1, category: '运动', date: d(0), exercise: '跑步5公里', sleep: 7.5, water: 8, weight: 65.5, note: '状态不错，跑步时心率稳定。', created_at: d(0) },
      { id: 2, category: '睡眠', date: d(1), exercise: '瑜伽30分钟', sleep: 6.5, water: 6, weight: 65.8, note: '睡眠不太够，明天早点睡。', created_at: d(1) },
      { id: 3, category: '运动', date: d(2), exercise: '游泳40分钟', sleep: 8, water: 8, weight: 65.3, note: '睡眠充足，感觉精力充沛。', created_at: d(2) },
    ],
    finance: [
      { id: 1, title: '日本旅行基金', category: '旅行基金', target_amount: 30000, current_amount: 18000, mood: 4, completion: 60, deadline: '2026-10-01', note: '计划国庆去京都，预计机票+酒店+餐饮共需 3 万，已存 60%。', date: d(30), created_at: d(30) },
      { id: 2, title: '应急备用金', category: '应急基金', target_amount: 50000, current_amount: 32000, mood: 3, completion: 64, deadline: '2026-12-31', note: '目标储备 6 个月生活费，应对突发情况。每月固定存入 5000。', date: d(60), created_at: d(60) },
      { id: 3, title: '产品经理进阶课程', category: '学习投资', target_amount: 2000, current_amount: 2000, mood: 5, completion: 100, deadline: '2026-08-15', note: '极客时间年度会员，已经完成。物超所值，强烈推荐。', date: d(45), created_at: d(45) },
      { id: 4, title: '房屋首付储备', category: '房屋首付', target_amount: 500000, current_amount: 120000, mood: 4, completion: 24, deadline: '2028-12-31', note: '长期目标，每月定投+定期存款，稳步推进中。', date: d(90), created_at: d(90) },
      { id: 5, title: '摄影器材升级', category: '梦想基金', target_amount: 15000, current_amount: 4500, mood: 3, completion: 30, deadline: '2026-09-30', note: '一直想要的 Sony A7M4，攒到 30% 了，继续努力。', date: d(20), created_at: d(20) },
    ],
    social: [
      { id: 1, product_name: 'Notion', link: 'https://notion.so', image: '', category: '效率工具', created_at: d(30) },
      { id: 2, product_name: 'Figma', link: 'https://figma.com', image: '', category: '设计工具', created_at: d(60) },
      { id: 3, product_name: 'Linear', link: 'https://linear.app', image: '', category: '研发协作', created_at: d(20) },
    ],
    insights: [
      { id: 1, title: '焦虑的本质是对不确定性的恐惧', category: '反思', source: '反思', date: d(3), content: '发现每次焦虑都是因为想要控制无法控制的事情。真正的解法不是消除不确定性，而是提升自己应对不确定性的能力。行动本身就是最好的焦虑解药。', created_at: d(3) },
      { id: 2, title: '旅行的意义在于"停下来"', category: '旅行', source: '旅行', date: d(40), content: '在京都的时候，最大的收获不是看到了什么，而是终于"停下来"了。日常生活中我们总是在赶路，旅行给了我们一个名正言顺的理由，去享受"无所事事"的奢侈。', created_at: d(40) },
      { id: 3, title: '输出是最好的输入', category: '学习', source: '学习', date: d(12), content: '读完书后写笔记，比单纯读效果好10倍。因为输出逼迫你思考、组织、表达，这个过程本身就是深度学习。', created_at: d(12) },
    ],
    milestones: [
      { id: 1, title: '产品经理训练营毕业', category: '学习', target_date: '2026-09-30', completed: false, description: '完成极客时间产品经理进阶训练营全部课程', progress: 60, related_module: 'learning', related_id: 2, priority: 2, created_at: d(60) },
      { id: 2, title: '日本旅行出发', category: '旅行', target_date: '2026-10-01', completed: false, description: '国庆假期前往日本京都旅行', progress: 80, related_module: 'finance', related_id: 1, priority: 1, created_at: d(90) },
      { id: 3, title: '应急备用金达标', category: '财务', target_date: '2026-12-31', completed: false, description: '完成5万元应急备用金储备', progress: 64, related_module: 'finance', related_id: 2, priority: 1, created_at: d(60) },
      { id: 4, title: '年度阅读目标', category: '学习', target_date: '2026-12-31', completed: false, description: '全年读完24本书', progress: 50, related_module: 'goals', related_id: 1, priority: 2, created_at: d(60) },
      { id: 5, title: '坚持跑步365天', category: '健康', target_date: '2026-06-15', completed: true, completion_date: d(15), description: '连续跑步365天，每天3公里以上', progress: 100, related_module: 'health', priority: 3, created_at: d(380) },
      { id: 6, title: '存款突破10万', category: '财务', target_date: '2026-12-31', completed: false, description: '个人存款达到10万元', progress: 75, related_module: 'finance', priority: 1, created_at: d(90) },
    ],
    tasks: [
      { id: 1, title: '完成产品需求文档', description: '撰写 LifeOS 2.0 的产品需求文档，包括功能定义和用户故事', status: 'in_progress', priority: 'high', goal_id: 4, assignee: '我', due_date: d(0), due_time: '10:00', tags: ['文档', '产品'], created_at: d(3) },
      { id: 2, title: '设计数据库架构', description: '规划新模块的数据表结构和关联关系', status: 'done', priority: 'high', goal_id: 4, assignee: '我', due_date: d(0), due_time: '14:30', tags: ['技术', '设计'], completed_at: d(0), created_at: d(5) },
      { id: 3, title: '学习 React 19 新特性', description: '研究 React Compiler 和 Server Components', status: 'todo', priority: 'medium', goal_id: 5, assignee: '小林', due_date: d(-1), due_time: '09:00', tags: ['学习'], created_at: d(1) },
      { id: 4, title: '整理读书笔记', description: '把最近读的 3 本书的笔记整理到知识库', status: 'todo', priority: 'low', goal_id: null, due_date: d(-1), due_time: '16:00', tags: ['整理'], created_at: d(0) },
      { id: 5, title: '月度财务复盘', description: '分析上月支出，优化预算分配', status: 'in_progress', priority: 'medium', goal_id: 6, assignee: '我', due_date: d(2), due_time: '15:00', tags: ['财务', '复盘'], created_at: d(2) },
      { id: 6, title: '准备周会材料', description: '整理本周进展和下周计划', status: 'done', priority: 'medium', goal_id: 4, assignee: '小林', due_date: d(-1), tags: ['会议'], completed_at: d(-1), created_at: d(2) },
      { id: 7, title: '优化首页加载速度', description: '压缩图片资源，减少首屏请求', status: 'done', priority: 'high', goal_id: 5, assignee: '我', due_date: d(-2), tags: ['技术'], completed_at: d(-2), created_at: d(4) },
    ],
    resources: [
      { id: 1, title: '《高效能人士的七个习惯》', category: '书籍', type: '个人成长', url: 'https://book.douban.com/subject/5325610/', goal_id: 5, description: '经典自我管理书籍，介绍了积极主动、以终为始等七个习惯', rating: 5, tags: ['重要', '已读'], created_at: d(20), updated_at: d(0) },
      { id: 2, title: 'Notion 官方模板库', category: '工具', type: '效率', url: 'https://www.notion.com/templates', goal_id: 4, description: '丰富的目标管理、笔记、生活规划模板', rating: 4, tags: ['工具', '参考'], created_at: d(15), updated_at: d(-1) },
      { id: 3, title: 'React 官方文档', category: '文档', type: '技术', url: 'https://react.dev', goal_id: 5, description: '最新的 React 官方文档，包含 hooks 和并发特性', rating: 5, tags: ['参考'], created_at: d(10) },
      { id: 4, title: '一席演讲：时间的朋友', category: '视频', type: '思维', url: '', description: '关于时间管理和人生规划的精彩演讲', rating: 4, tags: ['灵感'], created_at: d(7) },
    ],
    reviews: [
      { id: 1, title: '2026年2月复盘', category: '月度复盘', period: '2026年2月', goal_id: 4, summary: '本月完成了 LifeOS 的基础架构搭建，阅读完成 2 本书，跑步 15 次', achievements: '提前完成产品原型设计；建立每日写作习惯', improvements: '睡眠质量有待提升；学习计划执行率只有 60%', next_actions: '优化作息时间；将大目标分解为每周可执行任务', created_at: d(5) },
      { id: 2, title: '目标里程碑复盘', category: '项目复盘', period: 'LifeOS 1.0', goal_id: 4, summary: '历时 3 个月完成从设计到上线的全过程', achievements: '按时交付核心功能；用户反馈积极', improvements: '测试覆盖率不足；文档更新滞后', next_actions: '建立自动化测试流程；每周更新文档', created_at: d(10) },
      { id: 3, title: '本周工作复盘', category: '周度复盘', period: '2026年第9周', goal_id: 5, summary: '专注完成核心功能开发，周末完成了家庭日', achievements: '完成 3 个主要功能模块；与家人深度沟通', improvements: '工作时长偏长，需要更好平衡', next_actions: '设定每日工作截止时间；增加午休', created_at: d(1) },
    ],
  };
}