import { storageApi } from './storage';
import { BACKUP_VERSION, BACKUP_APP, validateBackup, type BackupSnapshot } from '@shared/backup';

// localStorage 扁平数据（StoredData）↔ 标准备份快照 的转换表
const BACKUP_TABLES = ['learning','travel','achievements','mood','goals','health_habits','habit_records','health_logs','finance','social','insights','milestones','tasks','resources','reviews'];

// ============ 服务器地址配置 ============
const SERVER_URL_KEY = 'lifeos_server_url';
// 构建期可通过 VITE_DEFAULT_MOBILE_SERVER 覆盖默认服务器（本地模拟时指向本机后端）
const BUILD_SERVER = (import.meta as any).env?.VITE_DEFAULT_MOBILE_SERVER as string | undefined;
const DEFAULT_MOBILE_SERVER = BUILD_SERVER || 'http://119.28.189.98:8080';

function isMobileEnv(): boolean {
  if (typeof window === 'undefined') return false;
  // Capacitor 环境 (APK)
  if ((window as any).Capacitor) return true;
  // 移动端 UA
  if (navigator.userAgent && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return true;
  return false;
}

// 移动端首次启动自动嵌入默认服务器地址
if (isMobileEnv() && !localStorage.getItem(SERVER_URL_KEY)) {
  localStorage.setItem(SERVER_URL_KEY, DEFAULT_MOBILE_SERVER);
}

export function getServerUrl(): string {
  return localStorage.getItem(SERVER_URL_KEY) || '';
}

export function setServerUrl(url: string): void {
  if (url) {
    url = url.replace(/\/+$/, '');
    localStorage.setItem(SERVER_URL_KEY, url);
  } else {
    localStorage.removeItem(SERVER_URL_KEY);
  }
  resetMode();
}

export function clearServerUrl(): void {
  localStorage.removeItem(SERVER_URL_KEY);
  resetMode();
}

function getBase(): string {
  const serverUrl = getServerUrl();
  return serverUrl ? `${serverUrl}/api` : '/api';
}

export async function testConnection(url: string): Promise<{ ok: boolean; message: string }> {
  const cleanUrl = url.replace(/\/+$/, '');
  const testUrl = `${cleanUrl}/api/auth/me`;
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(testUrl, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    // 401 表示服务器在运行(只是没带 token),200 也是正常
    if (res.status === 401 || res.ok) {
      return { ok: true, message: `服务器连接成功 (${cleanUrl})` };
    }
    return { ok: false, message: `服务器响应异常 (HTTP ${res.status})` };
  } catch (e: any) {
    const msg = e.name === 'AbortError' ? '连接超时(5秒)' : (e.message || '网络错误');
    return { ok: false, message: `无法连接: ${msg}` };
  }
}

let _useApi: boolean | null = null;

function getToken(): string | null {
  return localStorage.getItem('lifeos_token');
}

async function detectBackend(): Promise<boolean> {
  const token = getToken();
  try {
    const base = getBase();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${base}/auth/me`, {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (res.ok) return true;
    if (res.status === 401) {
      // 带 token 却 401 = token 失效(换浏览器/后端密钥轮换),清掉它;
      // 能收到 401 本身证明后端在跑 → 视为可用,绝不降级种子数据。
      // 跳转登录页交给 withFallback 的 401 分支统一处理。
      if (token) clearSession();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function ensureMode(): Promise<boolean> {
  if (_useApi === null) {
    _useApi = await detectBackend();
    const serverUrl = getServerUrl();
    if (!_useApi) {
      console.log(`🔄 LifeOS: Backend unavailable${serverUrl ? ` at ${serverUrl}` : ''}, using localStorage mode`);
    } else {
      console.log(`✅ LifeOS: Backend connected${serverUrl ? ` at ${serverUrl}` : ' (same origin)'}, using API mode`);
    }
  }
  return _useApi;
}

export function resetMode() {
  _useApi = null;
}

// 会话失效统一处理:清掉凭证 + 整页跳登录页
// 用 location.assign 而非 react-router navigate,强制重建 AuthProvider 内存态,否则会用旧的 user state 跳回业务页
function clearSession(): void {
  localStorage.removeItem('lifeos_token');
  localStorage.removeItem('lifeos_user');
  resetMode();
}

function redirectToLogin(): void {
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}

export function getMode(): 'api' | 'local' | 'unknown' {
  if (_useApi === true) return 'api';
  if (_useApi === false) return 'local';
  return 'unknown';
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${getBase()}${url}`, {
    headers,
    ...options,
  });

  // 读取原始文本,避免非 JSON 响应(HTML/空)导致 JSON parse 崩溃
  const text = await res.text();
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    // 尝试从错误响应里提取 message 字段
    let msg = `API Error: ${res.status}`;
    if (text && contentType.includes('application/json')) {
      try {
        const data = JSON.parse(text);
        if (data && data.message) msg = data.message;
        else if (data && data.error) msg = data.error;
      } catch {
        // ignore
      }
    }
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  // 204 No Content
  if (res.status === 204 || !text) {
    return undefined as unknown as T;
  }

  // 非 JSON 响应直接抛错
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected response (${contentType || 'unknown'}): ${text.slice(0, 80)}`);
  }

  try {
    return JSON.parse(text) as T;
  } catch (e: any) {
    throw new Error(`Invalid JSON response: ${text.slice(0, 80)}`);
  }
}

async function withFallback<T>(apiFn: () => Promise<T>, storageFn: () => T): Promise<T> {
  if (!(await ensureMode())) return storageFn();
  try {
    return await apiFn();
  } catch (e) {
    const status = (e as Error & { status?: number }).status;
    // 401 = 未认证(凭证失效),不是"后端故障"。降级到种子数据只会显示假数据,
    // 正确做法是清会话重新登录。
    if (status === 401) {
      clearSession();
      redirectToLogin();
      throw e;
    }
    // 其余(网络错误/5xx/HTML)才是真正的后端不可用,降级到 localStorage
    console.warn('⚠️ LifeOS: API call failed, falling back to localStorage:', (e as Error).message);
    _useApi = false;
    return storageFn();
  }
}

// ============ 本地存储认证(后端不可用时使用) ============
const LOCAL_USERS_KEY = 'lifeos_local_users';

interface LocalUser {
  id: number;
  username: string;
  email: string;
  phone: string;
  password: string;
}

function getLocalUsers(): LocalUser[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalUsers(users: LocalUser[]): void {
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
}

function ensureDefaultAdmin(): void {
  const users = getLocalUsers();
  if (!users.find(u => u.username === 'admin')) {
    users.push({
      id: 1,
      username: 'admin',
      email: 'admin@lifeos.com',
      phone: '',
      password: 'admin123',
    });
    saveLocalUsers(users);
  }
}

ensureDefaultAdmin();

function generateLocalToken(userId: number): string {
  // 简单本地 token: base64 编码的 "local-{userId}-{timestamp}"
  return 'local.' + btoa(`${userId}.${Date.now()}`);
}

function localLogin(identifier: string, password: string) {
  const users = getLocalUsers();
  const user = users.find(u =>
    (u.username === identifier || u.email === identifier || u.phone === identifier) &&
    u.password === password
  );
  if (!user) {
    throw new Error('账号或密码错误');
  }
  return {
    success: true,
    token: generateLocalToken(user.id),
    id: user.id,
    username: user.username,
    email: user.email,
    phone: user.phone,
  };
}

function localRegister(username: string, email: string, phone: string, password: string) {
  const users = getLocalUsers();
  if (users.find(u => u.username === username)) {
    throw new Error('账号已存在');
  }
  if (email && users.find(u => u.email === email)) {
    throw new Error('邮箱已被注册');
  }
  const newUser: LocalUser = {
    id: Math.max(0, ...users.map(u => u.id)) + 1,
    username: username || email || phone,
    email: email || `${username || 'user'}@local`,
    phone: phone || '',
    password,
  };
  users.push(newUser);
  saveLocalUsers(users);
  return { success: true, id: newUser.id, username: newUser.username };
}

function localResetPassword(identifier: string, newPassword: string) {
  const users = getLocalUsers();
  const user = users.find(u =>
    u.username === identifier || u.email === identifier || u.phone === identifier
  );
  if (!user) {
    throw new Error('账号不存在');
  }
  user.password = newPassword;
  saveLocalUsers(users);
  return { success: true };
}

export const api = {
  register: async (username: string, email: string, phone: string, password: string) => {
    return withFallback(
      () => request('/auth/register', { method: 'POST', body: JSON.stringify({ username, email, phone, password }) }),
      () => localRegister(username, email, phone, password)
    );
  },

  login: async (identifier: string, password: string) => {
    return withFallback(
      () => request<{ token: string; id: number; email: string; username: string }>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ identifier, password }) }
      ),
      () => localLogin(identifier, password)
    );
  },

  resetPassword: async (identifier: string, newPassword: string) => {
    return withFallback(
      () => request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ identifier, newPassword }) }),
      () => localResetPassword(identifier, newPassword)
    );
  },

  logout: async () => {
    if (_useApi === false) return { success: true };
    try {
      return await request('/auth/logout', { method: 'POST' });
    } catch {
      return { success: true };
    }
  },

  me: async () => {
    if (_useApi === false) throw new Error('No backend');
    return request('/auth/me');
  },

  list: async <T>(module: string): Promise<T[]> => {
    return withFallback(
      () => request<T[]>(`/${module}`),
      () => storageApi.list(module) as T[]
    );
  },

  create: async <T>(module: string, data: any): Promise<T> => {
    return withFallback(
      () => request<T>(`/${module}`, { method: 'POST', body: JSON.stringify(data) }),
      () => storageApi.create(module, data) as T
    );
  },

  update: async <T>(module: string, id: number, data: any): Promise<T> => {
    return withFallback(
      () => request<T>(`/${module}/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      () => storageApi.update(module, id, data) as T
    );
  },

  delete: async (module: string, id: number): Promise<{ success: boolean }> => {
    return withFallback(
      () => request<{ success: boolean }>(`/${module}/${id}`, { method: 'DELETE' }),
      () => storageApi.delete(module, id)
    );
  },

  toggleKR: async (id: number, krIndex: number, childIndex?: number, subChildIndex?: number): Promise<any> => {
    return withFallback(
      () => request(`/goals/${id}/toggle-kr`, { method: 'PATCH', body: JSON.stringify({ krIndex, childIndex, subChildIndex }) }),
      () => storageApi.toggleKR(id, krIndex, childIndex, subChildIndex)
    );
  },

  updateKR: async (id: number, krIndex: number, patch: any, childIndex?: number, subChildIndex?: number): Promise<any> => {
    return withFallback(
      () => request(`/goals/${id}/krs/${krIndex}`, { method: 'PATCH', body: JSON.stringify({ krIndex, childIndex, subChildIndex, patch }) }),
      () => storageApi.updateKR(id, krIndex, patch, childIndex, subChildIndex)
    );
  },

  listHabits: async <T>(): Promise<T[]> => {
    return withFallback(
      () => request<T[]>(`/health/habits`),
      () => storageApi.listHabits() as T[]
    );
  },

  createHabit: async <T>(data: any): Promise<T> => {
    return withFallback(
      () => request<T>(`/health/habits`, { method: 'POST', body: JSON.stringify(data) }),
      () => storageApi.createHabit(data) as T
    );
  },

  deleteHabit: async (id: number): Promise<{ success: boolean }> => {
    return withFallback(
      () => request<{ success: boolean }>(`/health/habits/${id}`, { method: 'DELETE' }),
      () => storageApi.deleteHabit(id)
    );
  },

  toggleHabit: async (id: number, date: string): Promise<{ done: boolean }> => {
    return withFallback(
      () => request<{ done: boolean }>(`/health/habits/${id}/toggle`, { method: 'POST', body: JSON.stringify({ date }) }),
      () => storageApi.toggleHabit(id, date)
    );
  },

  listLogs: async <T>(): Promise<T[]> => {
    return withFallback(
      () => request<T[]>(`/health/logs`),
      () => storageApi.listLogs() as T[]
    );
  },

  createLog: async <T>(data: any): Promise<T> => {
    return withFallback(
      () => request<T>(`/health/logs`, { method: 'POST', body: JSON.stringify(data) }),
      () => storageApi.createLog(data) as T
    );
  },

  deleteLog: async (id: number): Promise<{ success: boolean }> => {
    return withFallback(
      () => request<{ success: boolean }>(`/health/logs/${id}`, { method: 'DELETE' }),
      () => storageApi.deleteLog(id)
    );
  },

  // 文件上传（不走 request()，不能设 Content-Type，浏览器自动加 multipart boundary）
  uploadFile: async (file: File): Promise<{ name: string; stored_name: string; url: string; size: number; mime: string; uploaded_at: string }> => {
    if (await ensureMode() === false) {
      throw new Error('本地模式不支持文件上传，请连接服务器后重试');
    }
    const fd = new FormData();
    fd.append('file', file);
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${getBase()}/uploads`, { method: 'POST', headers, body: fd });
    const text = await res.text();
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok) {
      let msg = `上传失败: ${res.status}`;
      if (text && contentType.includes('application/json')) {
        try { const d = JSON.parse(text); msg = d.error || d.message || msg; } catch {}
      }
      throw new Error(msg);
    }
    return JSON.parse(text);
  },

  // 带鉴权下载文件为 Blob（图片标签/普通 a 标签带不了 token）
  fetchFile: async (url: string): Promise<Blob> => {
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const fullUrl = url.startsWith('http') ? url : `${getBase().replace(/\/api$/, '')}${url}`;
    const res = await fetch(fullUrl, { headers });
    if (!res.ok) throw new Error(`下载失败: ${res.status}`);
    return res.blob();
  },

  // ============ 备份与恢复（T4） ============
  // 导出全量备份并触发浏览器下载；两种模式统一产出 BackupSnapshot 格式
  downloadBackup: async (): Promise<void> => {
    let snapshot: BackupSnapshot;
    const mode = await ensureMode();
    if (mode) {
      // API 模式：后端导出（含 users / nextId）
      const token = getToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${getBase()}/backup/export`, { headers });
      if (!res.ok) throw new Error(`导出失败: ${res.status}`);
      snapshot = await res.json();
    } else {
      // 本地模式：把扁平 StoredData 包装成快照
      const store: any = storageApi.exportAll();
      const tables: Record<string, any[]> = {};
      const nextId: Record<string, number> = {};
      BACKUP_TABLES.forEach(t => {
        const rows = Array.isArray(store[t]) ? store[t] : [];
        tables[t] = rows;
        nextId[t] = rows.reduce((m: number, r: any) => Math.max(m, Number(r?.id || 0)), 0) + 1;
      });
      let users: any[] = [];
      try { users = JSON.parse(localStorage.getItem('lifeos_local_users') || '[]'); } catch {}
      snapshot = {
        version: BACKUP_VERSION,
        app: BACKUP_APP,
        exported_at: new Date().toISOString(),
        data: { users, tables, nextId },
      };
    }
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // 从备份文件恢复；两种模式都支持。返回摘要用于提示
  uploadBackup: async (file: File): Promise<{ message: string; summary?: any }> => {
    const mode = await ensureMode();
    if (mode) {
      const fd = new FormData();
      fd.append('file', file);
      const token = getToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${getBase()}/backup/import`, { method: 'POST', headers, body: fd });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch {}
      if (!res.ok) {
        const details = Array.isArray(data?.details) ? `：${data.details.join('；')}` : '';
        throw new Error((data?.error || `恢复失败: ${res.status}`) + details);
      }
      resetMode();
      return { message: data.message || '恢复成功', summary: data.summary };
    } else {
      // 本地模式：解析 → 校验 → 摊平回 StoredData → importAll
      const text = await file.text();
      let snapshot: any;
      try { snapshot = JSON.parse(text); } catch { throw new Error('备份文件不是合法 JSON'); }
      const errors = validateBackup(snapshot);
      if (errors.length) throw new Error('备份校验失败：' + errors.join('；'));
      const flat: any = {};
      BACKUP_TABLES.forEach(t => { flat[t] = snapshot.data.tables[t] || []; });
      storageApi.importAll(flat as any);
      if (Array.isArray(snapshot.data.users)) {
        localStorage.setItem('lifeos_local_users', JSON.stringify(snapshot.data.users));
      }
      resetMode();
      const count = BACKUP_TABLES.reduce((s, t) => s + (flat[t]?.length || 0), 0);
      return { message: '恢复成功', summary: { records: count, exported_at: snapshot.exported_at } };
    }
  },

  // ============ 自动快照（服务端模式） ============
  // 列出覆盖/回滚前自动留底的快照
  listSnapshots: async (): Promise<Array<{ name: string; exported_at: string; reason: string; size: number; users: number; records: number }>> => {
    if (await ensureMode() === false) return [];
    return request('/backup/snapshots');
  },

  // 回滚到指定快照
  rollbackSnapshot: async (name: string): Promise<{ message: string; summary?: any }> => {
    if (await ensureMode() === false) throw new Error('本地模式不支持自动快照');
    const data = await request<{ message: string; summary?: any }>('/backup/rollback', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
    resetMode();
    return data;
  },

  // 下载某个快照文件
  downloadSnapshot: async (name: string): Promise<void> => {
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${getBase()}/backup/snapshots/${encodeURIComponent(name)}`, { headers });
    if (!res.ok) throw new Error(`下载快照失败: ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  deleteSnapshot: async (name: string): Promise<void> => {
    if (await ensureMode() === false) return;
    await request(`/backup/snapshots/${encodeURIComponent(name)}`, { method: 'DELETE' });
  },

  exportAll: () => storageApi.exportAll(),
  importAll: (data: any) => { storageApi.importAll(data); resetMode(); },
  resetData: () => { storageApi.reset(); resetMode(); },
};
