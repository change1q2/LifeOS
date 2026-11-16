import { createClient, type Client } from '@libsql/client';
import { getSeedData } from '@shared/seedData';
import bcrypt from 'bcryptjs';

const TABLE_NAMES = ['learning', 'travel', 'achievements', 'mood', 'goals', 'health_habits', 'habit_records', 'health_logs', 'finance', 'social', 'insights', 'milestones', 'tasks', 'projects', 'resources', 'reviews'];

interface User { id: number; username: string; email: string; phone: string; password_hash: string; created_at: string; }
interface Database { users: User[]; tables: Record<string, any[]>; nextId: Record<string, number>; }

let client: Client | null = null;
let cached: Database | null = null;

function getClient(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL_PROD || process.env.TURSO_DATABASE_URL;
    const token = process.env.TURSO_AUTH_TOKEN_PROD || process.env.TURSO_AUTH_TOKEN;
    if (!url) throw new Error('TURSO_DATABASE_URL not set');
    client = createClient({ url, authToken: token });
  }
  return client;
}

// 初始化 Turso 表（只执行一次的 DDL）
async function ensureSchema() {
  const c = getClient();
  await c.execute(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY DEFAULT 1,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK (id = 1)
    )
  `);
}

function emptyDb(): Database {
  const tables: Record<string, any[]> = {};
  const nextId: Record<string, number> = {};
  TABLE_NAMES.forEach(n => { tables[n] = []; nextId[n] = 1; });
  return { users: [], tables, nextId };
}

function withAdminAndSeed(db: Database): Database {
  // 插入默认 admin
  if (db.users.length === 0) {
    db.users.push({
      id: 1, username: 'admin', email: 'admin@lifeos.com', phone: '',
      password_hash: bcrypt.hashSync('admin123', 10),
      created_at: new Date().toISOString(),
    });
  }
  const adminId = 1;
  const seed = getSeedData();
  // 检查 seed 数据是否已经注入（通过 learning 条目数判空）
  const seeded = (db.tables['learning'] || []).filter((x: any) => x.user_id === adminId).length;
  if (seeded === 0) {
    Object.entries(seed).forEach(([tbl, items]) => {
      if (!TABLE_NAMES.includes(tbl)) return;
      if (!Array.isArray(items)) return;
      (items as any[]).forEach(item => {
        if (!db.tables[tbl]) db.tables[tbl] = [];
        if (!db.nextId[tbl]) db.nextId[tbl] = 1;
        const id = db.nextId[tbl]++;
        db.tables[tbl].push({ ...item, id, user_id: adminId });
      });
    });
  }
  return db;
}

export async function getDbTurso(): Promise<Database> {
  if (cached) return cached;
  await ensureSchema();
  const c = getClient();
  const rs = await c.execute('SELECT data FROM app_state WHERE id = 1');
  let db: Database;
  if (rs.rows.length === 0) {
    db = emptyDb();
    withAdminAndSeed(db);
    await saveDbTurso(db);
  } else {
    const raw = rs.rows[0].data as string;
    try {
      db = JSON.parse(raw);
      // 在旧 JSON 之上补齐新表/nextId 键（兼容旧版本）
      TABLE_NAMES.forEach(n => {
        if (!db.tables[n]) db.tables[n] = [];
        if (!db.nextId[n]) db.nextId[n] = Math.max(0, ...db.tables[n].map((x: any) => x.id || 0)) + 1;
      });
      withAdminAndSeed(db);
    } catch {
      db = emptyDb();
      withAdminAndSeed(db);
      await saveDbTurso(db);
    }
  }
  cached = db;
  return db;
}

export async function saveDbTurso(override?: Database): Promise<void> {
  const c = getClient();
  const data = override ?? cached;
  if (!data) return;
  const json = JSON.stringify(data);
  const now = new Date().toISOString();
  await c.execute({
    sql: 'INSERT INTO app_state (id, data, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
    args: [json, now],
  });
}

export function resetCachedTurso() {
  cached = null;
}
