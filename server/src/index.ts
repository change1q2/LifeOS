import express, { static as serveStatic } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApp, attachErrorHandlers } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = createApp();

const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
app.use(serveStatic(clientDist));

app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

attachErrorHandlers(app);

const PORT = process.env.PORT || 3001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 LifeOS Server running at http://localhost:${PORT}`);
  console.log(`📊 API endpoints at http://localhost:${PORT}/api`);
});
