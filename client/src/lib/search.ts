// 轻量内存搜索：大小写不敏感、空格分词 AND、支持数组字段展开、中文 includes。
// 个人系统数据量小，前端过滤零延迟，不引入后端搜索 API。

export interface SearchableField {
  key: string;
  /** 可选：从 item 取值并转换为可搜索字符串（如 tags 数组 join） */
  get?: (item: any) => string;
}

/** 从一条记录中抽取可搜索文本 */
function fieldText(item: any, field: SearchableField): string {
  if (field.get) return field.get(item) || '';
  const v = item?.[field.key];
  if (v == null) return '';
  if (Array.isArray(v)) return v.join(' ');
  return String(v);
}

/** 按查询词过滤记录。查询词按空格分词，全部命中才算匹配（AND）。 */
export function searchItems<T>(items: T[], query: string, fields: SearchableField[]): T[] {
  const q = query.trim();
  if (!q) return items;
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return items;
  return items.filter(item => {
    const haystack = fields.map(f => fieldText(item, f).toLowerCase()).join(' \u0000 ');
    return terms.every(term => haystack.includes(term));
  });
}

/** 常用字段集合，供各模块复用 */
export const TEXT_FIELDS: SearchableField[] = [
  { key: 'title' },
  { key: 'name' },
  { key: 'product_name' },
  { key: 'destination' },
  { key: 'description' },
  { key: 'summary' },
  { key: 'content' },
  { key: 'category' },
  { key: 'tags' },
  { key: 'notes' },
];
