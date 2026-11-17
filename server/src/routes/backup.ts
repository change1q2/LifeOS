import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { getDb, saveDb, resetCache } from '../db.js';
import { authMiddleware } from '../middleware/auth.js';
import { BACKUP_VERSION, BACKUP_APP, validateBackup, type BackupSnapshot } from '@shared/backup';

const router = Router();

// 导入用内存存储：JSON 文件通常很小，不落磁盘；限 20MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype === 'application/json'
      || file.mimetype === 'text/json'
      || /\.json$/i.test(file.originalname);
    if (!ok) {
      const err = new Error('仅支持 .json 备份文件') as Error & { status: number };
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

// 自动快照目录（覆盖前留底），保留最近 N 份
const SNAPSHOT_DIR = path.join(process.cwd(), 'data', 'snapshots');
const MAX_SNAPSHOTS = 5;
fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });

async function buildSnapshot(): Promise<BackupSnapshot> {
  const db = await getDb();
  return {
    version: BACKUP_VERSION,
    app: BACKUP_APP,
    exported_at: new Date().toISOString(),
    data: { users: db.users, tables: db.tables, nextId: db.nextId },
  };
}

/** 覆盖前自动留底，返回快照文件名 */
async function createAutoSnapshot(reason: 'before-import' | 'before-rollback'): Promise<string> {
  const snapshot = await buildSnapshot();
  // 文件名带毫秒 + reason，避免同一秒多次覆盖重名
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = `${stamp}-${reason}.json`;
  fs.writeFileSync(path.join(SNAPSHOT_DIR, name), JSON.stringify(snapshot, null, 2));

  // 只保留最近 MAX_SNAPSHOTS 份（按文件名排序，时间戳前缀天然有序）
  try {
    const files = fs.readdirSync(SNAPSHOT_DIR)
      .filter(f => /^\d.*\.json$/.test(f))
      .sort();
    while (files.length > MAX_SNAPSHOTS) {
      const old = files.shift()!;
      fs.unlinkSync(path.join(SNAPSHOT_DIR, old));
    }
  } catch {
    // 清理失败不影响主流程
  }
  return name;
}

interface SnapshotInfo {
  name: string;
  exported_at: string;
  reason: string;
  size: number;
  users: number;
  records: number;
}

function listSnapshots(): SnapshotInfo[] {
  if (!fs.existsSync(SNAPSHOT_DIR)) return [];
  return fs.readdirSync(SNAPSHOT_DIR)
    .filter(f => f.endsWith('.json'))
    .map(name => {
      try {
        const raw = fs.readFileSync(path.join(SNAPSHOT_DIR, name), 'utf-8');
        const snap: BackupSnapshot = JSON.parse(raw);
        const records = snap.data?.tables
          ? Object.values(snap.data.tables).reduce((s: number, arr: any) => s + (Array.isArray(arr) ? arr.length : 0), 0)
          : 0;
        return {
          name,
          exported_at: snap.exported_at || '',
          reason: name.includes('before-import') ? '恢复前' : name.includes('before-rollback') ? '回滚前' : '手动',
          size: Buffer.byteLength(raw),
          users: Array.isArray(snap.data?.users) ? snap.data.users.length : 0,
          records,
        };
      } catch {
        return null;
      }
    })
    .filter((x): x is SnapshotInfo => x !== null)
    .sort((a, b) => b.name.localeCompare(a.name));
}

/** 校验并覆盖当前数据（import 与 rollback 共用） */
async function applySnapshot(parsed: any) {
  const errors = validateBackup(parsed);
  if (errors.length > 0) {
    const err = new Error('备份文件校验失败') as Error & { status: number; details: string[] };
    err.status = 400;
    err.details = errors;
    throw err;
  }
  const db = await getDb();
  db.users = parsed.data.users;
  db.tables = parsed.data.tables;
  db.nextId = parsed.data.nextId;
  await saveDb();
  resetCache(); // 清内存缓存，下次 getDb 重新加载（文件/Turso 双模一致）
}

function summaryOf(snap: BackupSnapshot) {
  return {
    users: snap.data.users.length,
    records: Object.values(snap.data.tables).reduce(
      (sum: number, arr: any) => sum + (Array.isArray(arr) ? arr.length : 0), 0),
    exported_at: snap.exported_at,
  };
}

// GET /api/backup/export —— 导出全量数据为 JSON 文件下载
router.get('/api/backup/export', authMiddleware, async (_req, res) => {
  const snapshot = await buildSnapshot();
  const date = snapshot.exported_at.slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="lifeos-backup-${date}.json"`);
  res.send(JSON.stringify(snapshot, null, 2));
});

// GET /api/backup/snapshots —— 列出自动快照
router.get('/api/backup/snapshots', authMiddleware, (_req, res) => {
  res.json(listSnapshots());
});

// POST /api/backup/rollback —— 回滚到指定自动快照（回滚前也会留底）
router.post('/api/backup/rollback', authMiddleware, async (req, res) => {
  const rawName = String(req.body?.name || '');
  const name = path.basename(rawName);
  if (!name || name !== rawName || !/^\d.*\.json$/.test(name)) {
    return res.status(400).json({ error: '非法快照文件名' });
  }
  const filePath = path.join(SNAPSHOT_DIR, name);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '快照不存在' });
  }
  let parsed: BackupSnapshot;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return res.status(400).json({ error: '快照文件损坏' });
  }
  const errors = validateBackup(parsed);
  if (errors.length) {
    return res.status(400).json({ error: '快照校验失败', details: errors });
  }
  // 回滚前先留底当前状态，防止回滚本身误操作
  await createAutoSnapshot('before-rollback');
  await applySnapshot(parsed);
  res.json({ success: true, message: '回滚成功', summary: summaryOf(parsed) });
});

// GET /api/backup/snapshots/:name —— 下载某个快照
router.get('/api/backup/snapshots/:name', authMiddleware, (req, res) => {
  const rawName = String(req.params.name);
  const name = path.basename(rawName);
  if (!name || name !== rawName || !/^\d.*\.json$/.test(name)) {
    return res.status(400).json({ error: '非法快照文件名' });
  }
  const filePath = path.join(SNAPSHOT_DIR, name);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '快照不存在' });
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.sendFile(filePath);
});

// DELETE /api/backup/snapshots/:name —— 删除某个快照
router.delete('/api/backup/snapshots/:name', authMiddleware, (req, res) => {
  const rawName = String(req.params.name);
  const name = path.basename(rawName);
  if (!name || name !== rawName || !/^\d.*\.json$/.test(name)) {
    return res.status(400).json({ error: '非法快照文件名' });
  }
  const filePath = path.join(SNAPSHOT_DIR, name);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  res.json({ success: true });
});

// POST /api/backup/import —— 校验并全量恢复（覆盖当前数据）；覆盖前自动留底
router.post('/api/backup/import', authMiddleware, upload.single('file'), async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ error: '未收到备份文件' });
  }
  let parsed: any;
  try {
    parsed = JSON.parse(req.file.buffer.toString('utf-8'));
  } catch {
    return res.status(400).json({ error: '备份文件不是合法 JSON' });
  }

  // 先校验再留底：坏文件不污染快照列表
  const errors = validateBackup(parsed);
  if (errors.length > 0) {
    return res.status(400).json({ error: '备份文件校验失败', details: errors });
  }

  await createAutoSnapshot('before-import');
  try {
    await applySnapshot(parsed);
  } catch (e: any) {
    return next(e);
  }

  res.json({
    success: true,
    message: '恢复成功',
    summary: summaryOf(parsed),
  });
});

// multer 错误统一转 400
router.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: '备份文件过大，上限 20MB' });
  }
  if (err?.details) {
    return res.status(err.status || 400).json({ error: err.message, details: err.details });
  }
  return res.status(err?.status || 400).json({ error: err?.message || '备份操作失败' });
});

export default router;
