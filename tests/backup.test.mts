// 备份校验回归测试（P2）
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateBackup, BACKUP_VERSION, BACKUP_APP } from '../shared/backup.ts';

function makeSnapshot(patch: any = {}) {
  return {
    version: BACKUP_VERSION,
    app: BACKUP_APP,
    exported_at: new Date().toISOString(),
    data: {
      users: [{ id: 1, username: 'admin', password_hash: 'hash', created_at: '' }],
      tables: { tasks: [{ id: 1, user_id: 1, title: 't' }], learning: [] },
      nextId: { tasks: 2, learning: 1 },
      ...patch,
    },
  };
}

describe('备份快照校验', () => {
  it('合法快照通过', () => {
    assert.deepEqual(validateBackup(makeSnapshot()), []);
  });

  it('兼容本地模式账号（password 代替 password_hash）与无 user_id 记录', () => {
    const snap = makeSnapshot({
      users: [{ id: 1, username: 'u', password: 'p' }],
      tables: { tasks: [{ id: 1, title: 'local task' }] },
      nextId: { tasks: 2 },
    });
    assert.deepEqual(validateBackup(snap), []);
  });

  it('拒绝非对象 / 错误 app / 错误版本', () => {
    assert.ok(validateBackup(null).length > 0);
    assert.ok(validateBackup({ ...makeSnapshot(), app: 'Other' }).some(e => e.includes('应用标识')));
    assert.ok(validateBackup({ ...makeSnapshot(), version: 99 }).some(e => e.includes('版本')));
  });

  it('拒绝导出时间非法', () => {
    assert.ok(validateBackup({ ...makeSnapshot(), exported_at: 'xxx' }).some(e => e.includes('导出时间')));
  });

  it('拒绝空账号列表（恢复后无身份）', () => {
    assert.ok(validateBackup(makeSnapshot({ users: [] })).some(e => e.includes('没有任何账号')));
  });

  it('拒绝不完整账号', () => {
    assert.ok(validateBackup(makeSnapshot({ users: [{ username: 'x' }] })).some(e => e.includes('账号数据不完整')));
  });

  it('拒绝非数组的表数据', () => {
    assert.ok(validateBackup(makeSnapshot({ tables: { tasks: {} } })).some(e => e.includes('必须是数组')));
  });

  it('拒绝缺少 id 的记录', () => {
    assert.ok(validateBackup(makeSnapshot({ tables: { tasks: [{ title: 'no id' }] } })).some(e => e.includes('缺少 id')));
  });

  it('拒绝非法自增 ID', () => {
    assert.ok(validateBackup(makeSnapshot({ nextId: { tasks: 0 } })).some(e => e.includes('自增 ID')));
  });

  it('缺少 data 字段时给出错误', () => {
    const snap: any = makeSnapshot();
    delete snap.data;
    assert.ok(validateBackup(snap).some(e => e.includes('data')));
  });
});
