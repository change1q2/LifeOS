import { createClient, type Client } from '@libsql/client';
import { getSeedData } from '@shared/seedData';
import bcrypt from 'bcryptjs';

const TABLE_NAMES = ['learning', 'travel', 'achievements', 'mood', 'goals', 'health_habits', 'habit_records', 'health_logs', 'finance', 'social', 'insights', 'milestones', 'tasks', 'resources', 'reviews'];

interface User { id: number; username: string; email: string; phone: string; password_hash: string; created_at: string; }
interface Database { users: User[]; tables: Record<string, any[]>; nextId: Record<string, number>; }

let client: Client | null = null;
let cached: Database | null = null;
// 上次落库的快照，用于按表差异写入（只写真正变化的表）
let lastSaved: Database | null = null;

function getClient(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL_PROD || process.env.TURSO_DATABASE_URL;
    const token = process.env.TURSO_AUTH_TOKEN_PROD || process.env.TURSO_AUTH_TOKEN;
    if (!url) throw new Error('TURSO_DATABASE_URL not set');
    client = createClient({ url, authToken: token });
  }
  return client;
}

function clone(db: Database): Database {
  return JSON.parse(JSON.stringify(db));
}

// ============ DDL：按模块分表，users 与 _meta 为系统表 ============
async function ensureSchema() {
  const c = getClient();
  for (const name of TABLE_NAMES) {
    await c.execute(`
      CREATE TABLE IF NOT EXISTS ${name} (
        id INTEGER PRIMARY KEY,
        user_id INTEGER,
        data TEXT NOT NULL,
        created_at TEXT
      )
    `);
  }
  await c.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      username TEXT,
      email TEXT,
      phone TEXT,
      password_hash TEXT,
      created_at TEXT
    )
  `);
  // nextId 等元数据持久化，保证删最大 id 后不复用（避免 habit_records.habit_id / goal_id 等引用错乱）
  await c.execute(`
    CREATE TABLE IF NOT EXISTS _meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);
}

function emptyDb(): Database {
  const tables: Record<string, any[]> = {};
  const nextId: Record<string, number> = {};
  TABLE_NAMES.forEach(n => { tables[n] = []; nextId[n] = 1; });
  return { users: [], tables, nextId };
}

// ============ 读取：物理表是唯一数据源 ============
async function readTables(c: Client): Promise<Database> {
  const db = emptyDb();
  const ur = await c.execute('SELECT id, username, email, phone, password_hash, created_at FROM users ORDER BY id');
  db.users = ur.rows.map(r => ({
    id: Number(r.id), username: String(r.username ?? ''), email: String(r.email ?? ''),
    phone: String(r.phone ?? ''), password_hash: String(r.password_hash ?? ''), created_at: String(r.created_at ?? ''),
  }));
  for (const name of TABLE_NAMES) {
    const rs = await c.execute(`SELECT data FROM ${name} ORDER BY id`);
    db.tables[name] = rs.rows.map(r => {
      try { return JSON.parse(String(r.data)); } catch { return {}; }
    });
  }
  // nextId 从 _meta 读回；缺表的按各表 max(id)+1 兜底推导
  const mr = await c.execute("SELECT value FROM _meta WHERE key = 'nextId'");
  if (mr.rows.length) {
    try { db.nextId = JSON.parse(String(mr.rows[0].value)); } catch { /* 用 emptyDb 的默认值 */ }
  }
  for (const n of TABLE_NAMES) {
    const maxIdPlus1 = Math.max(0, ...db.tables[n].map((x: any) => Number(x.id) || 0)) + 1;
    // 取「已存 nextId」与「max(id)+1」的较大者：既不与现存 id 冲突，也不复用已删除的最大 id（避免 habit_id/goal_id 等引用错乱）
    db.nextId[n] = Math.max(Number(db.nextId[n]) || 1, maxIdPlus1);
  }
  return db;
}

// 一次性迁移兜底：仅当所有物理表为空、但旧版 app_state 还有数据时读取（之后永不写 app_state）
async function migrateFromLegacy(c: Client, db: Database): Promise<void> {
  const hasRows = db.users.length > 0 || TABLE_NAMES.some(n => db.tables[n].length > 0);
  if (hasRows) return;
  try {
    const rs = await c.execute('SELECT data FROM app_state WHERE id = 1');
    if (!rs.rows.length) return;
    const legacy = JSON.parse(String(rs.rows[0].data)) as Database;
    if (!legacy || !legacy.tables) return;
    db.users = Array.isArray(legacy.users) ? legacy.users : [];
    TABLE_NAMES.forEach(n => {
      db.tables[n] = Array.isArray(legacy.tables[n]) ? legacy.tables[n] : [];
      db.nextId[n] = legacy.nextId?.[n] || Math.max(0, ...db.tables[n].map((x: any) => Number(x.id) || 0)) + 1;
    });
    console.log('[db-turso] 已从旧 app_state 迁移数据到物理表');
  } catch { /* app_state 不存在或不可读，按空库处理 */ }
}

function withAdminAndSeed(db: Database): Database {
  if (db.users.length === 0) {
    db.users.push({
      id: 1, username: 'admin', email: 'admin@lifeos.com', phone: '',
      password_hash: bcrypt.hashSync('admin123', 10),
      created_at: new Date().toISOString(),
    });
  }
  const adminId = 1;
  const seeded = (db.tables['learning'] || []).filter((x: any) => x.user_id === adminId).length;
  if (seeded === 0) {
    const seed = getSeedData();
    Object.entries(seed).forEach(([tbl, items]) => {
      if (!TABLE_NAMES.includes(tbl) || !Array.isArray(items)) return;
      if (!db.tables[tbl]) db.tables[tbl] = [];
      if (!db.nextId[tbl]) db.nextId[tbl] = 1;
      (items as any[]).forEach(item => {
        const id = db.nextId[tbl]++;
        db.tables[tbl].push({ ...item, id, user_id: adminId });
      });
    });
  }
  return db;
}

// ============ 写入：单事务内按表差异落库 ============
async function writeTables(c: Client, db: Database): Promise<void> {
  const prev = lastSaved;
  const stmts: any[] = [];

  // users
  if (!prev || JSON.stringify(prev.users) !== JSON.stringify(db.users)) {
    stmts.push('DELETE FROM users');
    for (const u of db.users) {
      stmts.push({
        sql: 'INSERT INTO users (id, username, email, phone, password_hash, created_at) VALUES (?,?,?,?,?,?)',
        args: [u.id ?? null, u.username ?? null, u.email ?? null, u.phone ?? null, u.password_hash ?? null, u.created_at ?? null],
      });
    }
  }

  // 各业务表：只重写变化的表
  for (const name of TABLE_NAMES) {
    const cur = db.tables[name] || [];
    if (prev && JSON.stringify(prev.tables[name] || []) === JSON.stringify(cur)) continue;
    stmts.push(`DELETE FROM ${name}`);
    for (const row of cur) {
      stmts.push({
        sql: `INSERT INTO ${name} (id, user_id, data, created_at) VALUES (?,?,?,?)`,
        args: [row.id ?? null, row.user_id ?? null, JSON.stringify(row), row.created_at ?? null],
      });
    }
  }

  // nextId 元数据
  if (!prev || JSON.stringify(prev.nextId) !== JSON.stringify(db.nextId)) {
    stmts.push({
      sql: "INSERT INTO _meta (key, value) VALUES ('nextId', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      args: [JSON.stringify(db.nextId)],
    });
  }

  if (stmts.length) await c.batch(stmts, 'write');
  lastSaved = clone(db);
}

export async function getDbTurso(): Promise<Database> {
  if (cached) return cached;
  await ensureSchema();
  const c = getClient();
  const db = await readTables(c);
  await migrateFromLegacy(c, db);
  withAdminAndSeed(db);
  cached = db;
  // 首次加载把 seed / 迁移结果落库，建立 lastSaved 基线
  await writeTables(c, db);
  return db;
}

export async function saveDbTurso(override?: Database): Promise<void> {
  const data = override ?? cached;
  if (!data) return;
  await writeTables(getClient(), data);
}

export function resetCachedTurso() {
  cached = null;
  lastSaved = null;
}
