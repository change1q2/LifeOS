import { Router } from 'express';
import genericRoutes from './generic.js';
import goalsRoutes from './goals.js';
import healthRoutes from './health.js';
import authRoutes from './auth.js';
import uploadsRoutes from './uploads.js';
import backupRoutes from './backup.js';

const router = Router();

router.use('/api/auth', authRoutes);
router.use(uploadsRoutes);
router.use(backupRoutes);
router.use(genericRoutes);
router.use(goalsRoutes);
router.use(healthRoutes);

export default router;