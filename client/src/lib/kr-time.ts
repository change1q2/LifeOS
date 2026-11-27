// 关键结果「有效时间 / 预计时间」驱动的进度与效率标签（前后端统一口径）。

export type EfficiencyTag = '延迟完成' | '提前完成' | null;

/** 由有效时间与预计时间计算进度（百分比，允许 >100）。预计时间为 0 时返回 null 表示无法计算。 */
export function progressFromTime(actualTime: number, estimatedTime: number): number | null {
  const a = Number(actualTime) || 0;
  const e = Number(estimatedTime) || 0;
  if (e <= 0) return null;
  return Math.round((a / e) * 100);
}

/** 效率标签：有效时间 > 预计时间 → 延迟完成；< → 提前完成；相等或任一为 0 → null。 */
export function efficiencyTag(actualTime: number, estimatedTime: number): EfficiencyTag {
  const a = Number(actualTime) || 0;
  const e = Number(estimatedTime) || 0;
  if (a <= 0 || e <= 0 || a === e) return null;
  return a > e ? '延迟完成' : '提前完成';
}

export const EFFICIENCY_TAG_STYLE: Record<Exclude<EfficiencyTag, null>, string> = {
  延迟完成: 'bg-rose-100 text-rose-700 border-rose-200',
  提前完成: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

/** 目标是否已完成确认：存在至少一个叶子 KR，且所有叶子 KR 都处于 done。用于决定整体效率标签是否显示。 */
export function allLeafKRDone(krs: any[]): boolean {
  let leafCount = 0;
  let doneCount = 0;
  const walk = (list: any[]) => {
    if (!Array.isArray(list)) return;
    for (const kr of list) {
      if (Array.isArray(kr?.children) && kr.children.length > 0) walk(kr.children);
      else { leafCount++; if (kr?.completion_status === 'done') doneCount++; }
    }
  };
  walk(krs);
  return leafCount > 0 && leafCount === doneCount;
}
