// utils 日期函数回归测试
// 重点：P1 修复的 UTC 跨日 bug —— 本地日期不应被 toISOString 偏移
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { localDateStr, todayStr, weekStart, lastWeekStart, dueDateLabel, relativeTime } from '../client/src/lib/utils.ts';

describe('日期工具', () => {
  it('localDateStr 使用本地时区而非 UTC', () => {
    // 构造本地时间 2026-01-02 00:30，UTC+8 下 toISOString 会是 01-01 16:30
    const d = new Date(2026, 0, 2, 0, 30, 0);
    assert.equal(localDateStr(d), '2026-01-02', '本地零点不应被折算成前一天');
  });

  it('todayStr 等于本地今天', () => {
    assert.equal(todayStr(), localDateStr(new Date()));
  });

  it('weekStart 返回本周一（周日归属上一周）', () => {
    assert.equal(weekStart(new Date(2026, 10, 17)), '2026-11-16'); // 周二
    assert.equal(weekStart(new Date(2026, 10, 15)), '2026-11-09'); // 周日
    assert.equal(weekStart(new Date(2026, 10, 16)), '2026-11-16'); // 周一
  });

  it('lastWeekStart 返回上周一', () => {
    assert.equal(lastWeekStart(new Date(2026, 10, 17)), '2026-11-09');
  });

  it('dueDateLabel 相对文案正确', () => {
    const today = localDateStr();
    const t = new Date(today + 'T12:00:00');
    const tomorrow = new Date(t); tomorrow.setDate(t.getDate() + 1);
    const yesterday = new Date(t); yesterday.setDate(t.getDate() - 1);
    assert.equal(dueDateLabel(localDateStr(t)), '今天');
    assert.equal(dueDateLabel(localDateStr(tomorrow)), '明天');
    assert.equal(dueDateLabel(localDateStr(yesterday)), '昨天');
    assert.equal(dueDateLabel(''), '');
  });

  it('relativeTime 对非法输入返回空', () => {
    assert.equal(relativeTime(''), '');
    assert.equal(relativeTime('not-a-date'), '');
  });
});
