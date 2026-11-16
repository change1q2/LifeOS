import fs from 'fs';
import path from 'path';
import { getSeedData } from '@shared/seedData';
import bcrypt from 'bcryptjs';
import { getDbTurso, saveDbTurso, resetCachedTurso } from './db-turso.js';

const DB_PATH = path.join(process.cwd(), 'data', 'lifeos.json');
const TABLE_NAMES = ['learning', 'travel', 'achievements', 'mood', 'goals', 'health_habits', 'habit_records', 'health_logs', 'finance', 'social', 'insights', 'milestones', 'tasks', 'projects', 'resources', 'reviews'];

export interface User { id: number; username: string; email: string; phone: string; password_hash: string; created_at: string; }
export interface Database { users: User[]; tables: Record<string, any[]>; nextId: Record<string, number>; }

// ============ File mode (local dev) ============
let fileDb: Database | null = null;

function emptyDb(): Database {
  const tables: Record<string, any[]> = {};
  const nextId: Record<string, number> = {};
  TABLE_NAMES.forEach(n => { tables[n] = []; nextId[n] = 1; });
  return { users: [], tables, nextId };
}

function fileInitDb() {
  if (fs.existsSync(DB_PATH)) {
    try { fileDb = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')); }
    catch { fileInitDbReset(); }
  } else {
    fileInitDbReset();
  }
  fileEnsureSeed();
}

function fileInitDbReset() {
  fileDb = emptyDb();
  const hp = bcrypt.hashSync('admin123', 10);
  fileDb!.users.push({ id: 1, username: 'admin', email: 'admin@lifeos.com', phone: '', password_hash: hp, created_at: new Date().toISOString() });
  fileSaveDbSync();
}

function fileEnsureSeed() {
  TABLE_NAMES.forEach(n => {
    if (!fileDb!.tables[n]) fileDb!.tables[n] = [];
    if (!fileDb!.nextId[n]) fileDb!.nextId[n] = 1;
  });
  const adminUserId = fileDb!.users.find(u => u.email === 'admin@lifeos.com')?.id || 1;
  const seed = getSeedData();
  Object.entries(seed).forEach(([tbl, items]: [string, any[]]) => {
    if (!TABLE_NAMES.includes(tbl) || !Array.isArray(items)) return;
    const existing = (fileDb!.tables[tbl] as any[]).filter((x: any) => x.user_id === adminUserId);
    if (existing.length === 0) {
      items.forEach(item => {
        const id = fileDb!.nextId[tbl]++;
        fileDb!.tables[tbl].push({ ...item, id, user_id: adminUserId });
      });
    }
  });
  if (fileDb!.users.length === 0) {
    const hp = bcrypt.hashSync('admin123', 10);
    fileDb!.users.push({ id: 1, username: 'admin', email: 'admin@lifeos.com', phone: '', password_hash: hp, created_at: new Date().toISOString() });
  }
  fileSaveDbSync();
}

function fileSaveDbSync() {
  if (!fileDb) return;
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(fileDb, null, 2));
}

// ============ Mode detection ============
function useTurso(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL_PROD || process.env.TURSO_DATABASE_URL);
}

// ============ Public async API ============
export async function getDb(): Promise<Database> {
  if (useTurso()) {
    return await getDbTurso();
  }
  if (!fileDb) fileInitDb();
  return fileDb!;
}

export async function saveDb(): Promise<void> {
  if (useTurso()) {
    await saveDbTurso();
    return;
  }
  fileSaveDbSync();
}

// Export reset for completeness
export function resetCache() {
  resetCachedTurso();
  fileDb = null;
}
