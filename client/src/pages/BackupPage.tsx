import { useRef, useState } from 'react';
import { Download, Upload, ShieldAlert, Database, Info, CheckCircle2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Dialog } from '../components/ui/Dialog';
import { useToast } from '../lib/hooks';
import { api, getMode } from '../lib/api';

export function BackupPage() {
  const { show, ToastEl } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [lastResult, setLastResult] = useState<string>('');

  const modeLabel = getMode() === 'local' ? '本地存储模式' : '服务器模式';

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
    } catch (e) {
      show('恢复失败：' + (e as Error).message);
    } finally {
      setBusy(false);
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

      {/* 提示 */}
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="space-y-2 text-[13px] leading-relaxed text-muted-foreground">
            <p>· 备份文件包含账号的<b>密码哈希</b>，虽非明文，仍请妥善保管，勿上传到公开网络。</p>
            <p>· 恢复前建议先导出一份当前数据，以便需要时回退。</p>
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

      {ToastEl}
    </div>
  );
}
