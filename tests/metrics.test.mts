// WAD 指标与捕捉耗时测试（S4）
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { collectActivityDates, computeWAD } from '../client/src/lib/metrics.ts';
import { localDateStr, weekStart, lastWeekStart } from '../client/src/lib/utils.ts';

function dayInWeek(offset: number, dayIndex: number): string {
  const base = offset === -1 ? lastWeekStart() : weekStart();
  const d = new Date(base + 'T12:00:00');
  d.setDate(d.getDate() + dayIndex);
  return localDateStr(d);
}

describe('活动日期聚合', () => {
  it('从多模块记录抽取日期，去重', () => {
    const d1 = '2026-11-10', d2 = '2026-11-11';
    const dates = collectActivityDates({
      tasks: [
        { created_at: d1 + 'T10:00:00Z', due_date: d2, user_id: 1 },
        { created_at: d1 + 'T09:00:00Z', user_id: 1 },
      ],
      mood: [{ date: d2, user_id: 1 }],
    });
    assert.deepEqual([...dates].sort(), [d1, d2]);
  });

  it('忽略非数组模块与无日期记录', () => {
    const dates = collectActivityDates({ tasks: null as any, mood: [{ user_id: 1 }], goals: [] });
    assert.equal(dates.size, 0);
  });

  it('健康打卡记录（records 数组）逐日展开', () => {
    const dates = collectActivityDates({
      health_habits: [{ records: ['2026-11-03', '2026-11-04', { date: '2026-11-05' }] }],
    });
    assert.ok(dates.has('2026-11-03') && dates.has('2026-11-04') && dates.has('2026-11-05'));
  });
});

describe('WAD 计算', () => {
  it('本周不同活动天数', () => {
    const dates = new Set([dayInWeek(0, 0), dayInWeek(0, 2), dayInWeek(0, 4), dayInWeek(0, 6)]);
    assert.equal(computeWAD(dates, 0), 4);
  });

  it('同一天多条活动只算一天', () => {
    const d = dayInWeek(0, 1);
    assert.equal(computeWAD(new Set([d, d, d]), 0), 1);
  });

  it('上周与本周分开统计', () => {
    const dates = new Set([dayInWeek(-1, 0), dayInWeek(-1, 1), dayInWeek(0, 0)]);
    assert.equal(computeWAD(dates, -1), 2);
    assert.equal(computeWAD(dates, 0), 1);
  });

  it('空集合返回 0', () => {
    assert.equal(computeWAD(new Set(), 0), 0);
  });
});
