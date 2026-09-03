/**
 * Vercel Serverless Function entry (CommonJS).
 *
 * 生产路径：
 *   vercel build → build:vercel → cd server && npm run build
 *     (tsc 编译 → tsc-alias 解析 @shared/* 为相对路径 → postbuild 移平目录 + 补 ESM .js 扩展名)
 *   → api/index.js (本文件) 动态 import ../server/dist/app.js
 *   → createApp() 返回挂载好所有路由 + Turso 的 Express 应用
 */

let appPromise = null;

async function getApp() {
  if (appPromise) return appPromise;
  appPromise = (async () => {
    const path = require('path');
    const fs = require('fs');
    const target = path.resolve(__dirname, '..', 'server', 'dist', 'app.js');
    if (!fs.existsSync(target)) {
      throw new Error('server/dist/app.js missing — check functions.includeFiles rule in vercel.json');
    }
    const mod = await import('file://' + target.replace(/\\/g, '/'));
    if (typeof mod.createApp !== 'function') {
      throw new Error('server/dist/app.js missing createApp() export. keys=' + Object.keys(mod || {}).join(','));
    }
    const app = mod.createApp();
    if (typeof mod.attachErrorHandlers === 'function') mod.attachErrorHandlers(app);
    return app;
  })().catch((err) => {
    appPromise = null;
    console.error('[LifeOS] app bootstrap failed:', err && err.stack ? err.stack : err);
    throw err;
  });
  return appPromise;
}

async function handler(req, res) {
  try {
    const app = await getApp();
    app(req, res);
  } catch (err) {
    console.error('[LifeOS] handler top-level error:', err && err.stack ? err.stack : err);
    res.status(500).json({
      success: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

module.exports = handler;
