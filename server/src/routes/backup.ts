import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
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

// GET /api/backup/export —— 导出全量数据为 JSON 文件下载
router.get('/api/backup/export', authMiddleware, async (_req, res) => {
  const db = await getDb();
  const snapshot: BackupSnapshot = {
    version: BACKUP_VERSION,
    app: BACKUP_APP,
    exported_at: new Date().toISOString(),
    data: {
      users: db.users,
      tables: db.tables,
      nextId: db.nextId,
    },
  };
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="lifeos-backup-${date}.json"`);
  res.send(JSON.stringify(snapshot, null, 2));
});

// POST /api/backup/import —— 校验并全量恢复（覆盖当前数据）
router.post('/api/backup/import', authMiddleware, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '未收到备份文件' });
  }
  let parsed: any;
  try {
    parsed = JSON.parse(req.file.buffer.toString('utf-8'));
  } catch {
    return res.status(400).json({ error: '备份文件不是合法 JSON' });
  }

  const errors = validateBackup(parsed);
  if (errors.length > 0) {
    return res.status(400).json({ error: '备份文件校验失败', details: errors });
  }

  const db = await getDb();
  db.users = parsed.data.users;
  db.tables = parsed.data.tables;
  db.nextId = parsed.data.nextId;
  await saveDb();
  resetCache(); // 清内存缓存，下次 getDb 重新加载（文件/Turso 双模一致）

  res.json({
    success: true,
    message: '恢复成功',
    summary: {
      users: parsed.data.users.length,
      records: Object.values(parsed.data.tables).reduce(
        (sum: number, arr: any) => sum + (Array.isArray(arr) ? arr.length : 0), 0),
      exported_at: parsed.exported_at,
    },
  });
});

// multer 错误统一转 400
router.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: '备份文件过大，上限 20MB' });
  }
  return res.status(err?.status || 400).json({ error: err?.message || '备份操作失败' });
});

export default router;
