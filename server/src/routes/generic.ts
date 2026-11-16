import { Router } from 'express';
import { getDb, saveDb } from '../db.js';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const simpleTables = ['learning', 'travel', 'achievements', 'mood', 'finance', 'social', 'insights', 'milestones', 'tasks', 'projects', 'resources', 'reviews'];

simpleTables.forEach(table => {
  router.get(`/api/${table}`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    const result = (db.tables[table] || []).filter((item: any) => item.user_id === req.userId)
      .sort((a: any, b: any) => (b.id || 0) - (a.id || 0));
    res.json(result);
  });

  router.post(`/api/${table}`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    const { id, user_id, created_at, updated_at, ...data } = req.body;
    const item = { 
      ...data, 
      id: db.nextId[table]++, 
      user_id: req.userId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    (db.tables[table] ||= []).unshift(item);
    await saveDb();
    res.json(item);
  });

  router.put(`/api/${table}/:id`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    const list = db.tables[table] || [];
    const idx = list.findIndex((item: any) => item.id === Number(req.params.id) && item.user_id === req.userId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Record not found' });
    }
    const { id, user_id, created_at, ...data } = req.body;
    list[idx] = { ...list[idx], ...data, updated_at: new Date().toISOString() };
    await saveDb();
    res.json(list[idx]);
  });

  router.delete(`/api/${table}/:id`, authMiddleware, async (req: AuthenticatedRequest, res) => {
    const db = await getDb();
    db.tables[table] = (db.tables[table] || []).filter((item: any) => !(item.id === Number(req.params.id) && item.user_id === req.userId));
    await saveDb();
    res.json({ success: true });
  });
});

export default router;
