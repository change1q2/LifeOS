import { Router, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// 上传目录：与 lifeos.json 同级的 data/uploads（server 为 cwd）
const UPLOAD_DIR = path.join(process.cwd(), 'data', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// 扩展名 + MIME 双白名单
const EXT_MIME: Record<string, string[]> = {
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.ppt': ['application/vnd.ms-powerpoint'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.txt': ['text/plain'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.gif': ['image/gif'],
  '.webp': ['image/webp'],
};

const MAX_SIZE = 20 * 1024 * 1024; // 20MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedMimes = EXT_MIME[ext];
    if (!allowedMimes || !allowedMimes.includes(file.mimetype)) {
      const err = new Error('不支持的文件类型，仅允许 PDF/Word/Excel/PPT/TXT/图片') as Error & { status: number };
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

// POST /api/uploads —— 上传单个文件，返回附件元数据
router.post('/api/uploads', authMiddleware, upload.single('file'), (req: AuthenticatedRequest, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '未收到文件' });
  }
  res.json({
    name: req.file.originalname,
    stored_name: req.file.filename,
    url: `/api/uploads/${req.file.filename}`,
    size: req.file.size,
    mime: req.file.mimetype,
    uploaded_at: new Date().toISOString(),
  });
});

// GET /api/uploads/:stored_name —— 受控下载/预览（图片标签带不了 token，前端走 fetch+Blob）
router.get('/api/uploads/:stored_name', authMiddleware, (req, res) => {
  // 仅取文件名，防目录穿越
  const rawName = String(req.params.stored_name);
  const storedName = path.basename(rawName);
  if (storedName !== rawName) {
    return res.status(400).json({ error: '非法文件名' });
  }
  const filePath = path.join(UPLOAD_DIR, storedName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: '文件不存在' });
  }
  res.sendFile(filePath);
});

// multer 错误（超限等）统一转 400，交给全局错误处理器输出 JSON
router.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: '文件过大，单文件上限 20MB' });
  }
  return res.status(err?.status || 400).json({ error: err?.message || '上传失败' });
});

export default router;
