import { useEffect, useRef, useState } from 'react';
import { Download, Upload, ShieldAlert, Database, Info, CheckCircle2, History, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { useToast } from '../lib/hooks';
import { api, getMode } from '../lib/api';

interface Snapshot {
  name: string;
  exported_at: string;
  reason: string;
  size: number;
  users: number;
  records: number;
}

export function BackupPage() {
  const { show, ToastEl } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [lastResult, setLastResult] = useState<string>('');
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [rollbackTarget, setRollbackTarget] = useState<Snapshot | null>(null);
  // getMode() 首次渲染可能是 unknown（后端尚未探测），用 state 驱动，探测后刷新
  const [isApiMode, setIsApiMode] = useState(false);
  const modeLabel = getMode() === 'local' ? '本地存储模式' : '服务器模式';

  const loadSnapshots = async () => {
    try {
      // listSnapshots 内部会触发 ensureMode() 完成后端探测
      const list = await api.listSnapshots();
      setSnapshots(list);
      setIsApiMode(getMode() === 'api');
    } catch {
      setIsApiMode(getMode() === 'api');
    }
  };

  useEffect(() => { loadSnapshots(); }, []);

  const handleExport = async () => {
    setBusy(true);
    try {
      await api.downloadBackup();
      show('备份文件已开始下载 ✓');
    } catch (e) {
      show('导出失败：' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (!pendingFile) return;
    setBusy(true);
    try {
      const res = await api.uploadBackup(pendingFile);
      const s = res.summary;
      const detail = s ? `（${s.users != null ? s.users + ' 个账号、' : ''}${s.records ?? '?'} 条记录）` : '';
      setLastResult(`${res.message}${detail}`);
      show('恢复成功，页面数据已刷新 ✓');
      setPendingFile(null);
      loadSnapshots();
    } catch (e) {
      show('恢复失败：' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async () => {
    if (!rollbackTarget) return;
    setBusy(true);
    try {
      const res = await api.rollbackSnapshot(rollbackTarget.name);
      setLastResult(`${res.message}（已回到 ${new Date(rollbackTarget.exported_at).toLocaleString()} 的状态）`);
      show('回滚成功，页面数据已刷新 ✓');
      setRollbackTarget(null);
      loadSnapshots();
    } catch (e) {
      show('回滚失败：' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSnapshot = async (name: string) => {
    try {
      await api.deleteSnapshot(name);
      setSnapshots(prev => prev.filter(s => s.name !== name));
      show('快照已删除');
    } catch (e) {
      show('删除失败：' + (e as Error).message);
    }
  };

  return (
    <div className="animate-fadeIn mx-auto max-w-3xl space-y-5">
      {/* Header */}
      <div className="mb-2">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-xl">
            <Database className="h-5 w-5 text-emerald-500" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">数据备份与恢复</h2>
            <p className="text-[13px] text-muted-foreground">导出完整快照，或在需要时从备份恢复全部数据</p>
          </div>
        </div>
      </div>

      {lastResult && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{lastResult}</span>
        </div>
      )}

      {/* 导出 */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
            <Download className="h-4 w-4 text-blue-500" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold">导出备份</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              下载一个包含全部模块记录、账号与自增 ID 的 JSON 文件，可用于迁移设备或长期存档。当前为<b>{modeLabel}</b>。
            </p>
            <div className="mt-3">
              <Button onClick={handleExport} disabled={busy}>
                <Download className="mr-1.5 h-4 w-4" />下载备份文件
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* 导入 */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10">
            <Upload className="h-4 w-4 text-amber-500" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold">从备份恢复</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              选择一个此前导出的 <code className="rounded bg-muted px-1 py-0.5 text-[12px]">.json</code> 备份文件。恢复会用备份内容<b>完全覆盖</b>当前数据。
            </p>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={e => { setPendingFile(e.target.files?.[0] || null); }}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Upload className="mr-1.5 h-4 w-4" />选择备份文件
              </Button>
              {pendingFile && <span className="text-[13px] text-muted-foreground">已选择：{pendingFile.name}</span>}
            </div>
          </div>
        </div>
      </Card>

      {/* 自动快照（仅服务器模式） */}
      {isApiMode && (
        <Card className="p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/10">
              <History className="h-4 w-4 text-violet-500" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold">自动快照</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                每次「从备份恢复」或「回滚」前，系统会自动保存当前数据快照（最多保留 5 份）。误操作可一键回到操作前。
              </p>

              {snapshots.length === 0 ? (
                <p className="mt-3 text-[13px] text-muted-foreground">暂无自动快照。</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {snapshots.map(s => (
                    <div key={s.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border px-3 py-2 text-[13px]">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">
                          {s.reason}
                          <span className="ml-2 font-normal text-muted-foreground">
                            {s.exported_at ? new Date(s.exported_at).toLocaleString() : '—'}
                          </span>
                        </div>
                        <div className="text-[12px] text-muted-foreground">
                          {s.users} 个账号 · {s.records} 条记录 · {(s.size / 1024).toFixed(1)} KB
                        </div>
                      </div>
                      <button
                        className="inline-flex items-center gap-1 text-primary hover:underline disabled:opacity-50"
                        onClick={() => setRollbackTarget(s)}
                        disabled={busy}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />回滚
                      </button>
                      <button
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-destructive"
                        onClick={() => api.downloadSnapshot(s.name).catch(e => show('下载失败：' + e.message))}
                        title="下载此快照"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-destructive"
                        onClick={() => handleDeleteSnapshot(s.name)}
                        title="删除此快照"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* 提示 */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="space-y-2 text-[13px] leading-relaxed text-muted-foreground">
            <p>· 备份文件包含账号的<b>密码哈希</b>，虽非明文，仍请妥善保管，勿上传到公开网络。</p>
            <p>· {isApiMode ? '恢复前系统会自动创建快照，可在上方「自动快照」中一键回退；也可手动导出额外留存。' : '恢复前建议先导出一份当前数据，以便需要时回退。'}</p>
            <p>· 仅在确认文件来源可靠时才执行恢复，非法或损坏的文件会被拒绝。</p>
          </div>
        </div>
      </Card>

      {/* 危险操作确认弹窗 */}
      <Dialog
        open={!!pendingFile}
        onClose={() => setPendingFile(null)}
        title="确认恢复数据？"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPendingFile(null)} disabled={busy}>取消</Button>
            <Button variant="destructive" onClick={handleImport} disabled={busy}>
              {busy ? '恢复中…' : '确认覆盖恢复'}
            </Button>
          </div>
        }
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <p className="text-sm leading-relaxed text-foreground/90">
            即将用 <b>{pendingFile?.name}</b> 覆盖当前全部数据。此操作不可撤销，建议先导出当前备份。确认继续？
          </p>
        </div>
      </Dialog>

      {/* 回滚确认弹窗 */}
      <Dialog
        open={!!rollbackTarget}
        onClose={() => setRollbackTarget(null)}
        title="确认回滚到此快照？"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRollbackTarget(null)} disabled={busy}>取消</Button>
            <Button variant="destructive" onClick={handleRollback} disabled={busy}>
              {busy ? '回滚中…' : '确认回滚'}
            </Button>
          </div>
        }
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <p className="text-sm leading-relaxed text-foreground/90">
            即将把全部数据恢复到 <b>{rollbackTarget ? new Date(rollbackTarget.exported_at).toLocaleString() : ''}</b> 的快照状态（{rollbackTarget?.records ?? 0} 条记录）。当前状态会先自动存为新快照，可再次回退。确认继续？
          </p>
        </div>
      </Dialog>

      {ToastEl}
    </div>
  );
}
