// 备份快照契约 —— 前后端共用（前端派生、后端导出均遵循此结构）
// 注意：备份文件含 password_hash（bcrypt 哈希），请妥善保管，勿公开分享。

export const BACKUP_VERSION = 1;
export const BACKUP_APP = 'LifeOS';

export interface BackupUser {
  id: number;
  username: string;
  email: string;
  phone: string;
  password_hash: string;
  created_at: string;
}

export interface BackupData {
  users: BackupUser[];
  tables: Record<string, any[]>;
  nextId: Record<string, number>;
}

export interface BackupSnapshot {
  version: number;
  app: string;
  exported_at: string;
  data: BackupData;
}

// 校验一个未知对象是否为合法备份快照；返回错误文案数组（空数组表示通过）
export function validateBackup(input: any): string[] {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') {
    return ['备份文件不是有效的 JSON 对象'];
  }
  if (input.app !== BACKUP_APP) {
    errors.push(`应用标识不匹配（应为 ${BACKUP_APP}）`);
  }
  if (typeof input.version !== 'number' || input.version < 1 || input.version > BACKUP_VERSION) {
    errors.push(`备份版本不受支持（支持 1–${BACKUP_VERSION}）`);
  }
  if (typeof input.exported_at !== 'string' || Number.isNaN(Date.parse(input.exported_at))) {
    errors.push('导出时间缺失或格式非法');
  }
  const data = input.data;
  if (!data || typeof data !== 'object') {
    errors.push('缺少 data 字段');
    return errors;
  }
  if (!Array.isArray(data.users)) {
    errors.push('data.users 必须是数组');
  } else if (data.users.length === 0) {
    // 空账号备份恢复后无任何可登录身份，等同数据丢失（两种存储模式均适用）
    errors.push('备份中没有任何账号，拒绝恢复（可能是损坏或错误的文件）');
  } else {
    // 服务端账号用 password_hash，localStorage 模式用 password —— 二者有其一即可
    const bad = data.users.find((u: any) =>
      !u || typeof u !== 'object' ||
      typeof u.id !== 'number' || !Number.isFinite(u.id) ||
      typeof u.username !== 'string' || !u.username ||
      !(typeof u.password_hash === 'string' && u.password_hash || typeof u.password === 'string' && u.password)
    );
    if (bad) errors.push('账号数据不完整（需含 id / username / 密码字段）');
  }
  if (!data.tables || typeof data.tables !== 'object' || Array.isArray(data.tables)) {
    errors.push('data.tables 必须是对象');
  } else {
    for (const [key, val] of Object.entries(data.tables)) {
      if (!Array.isArray(val)) {
        errors.push(`表 ${key} 的数据必须是数组`);
        break;
      }
      // 记录必须是对象且带数字 id（两种模式共有）；不强制 user_id（本地模式没有）
      const bad = (val as any[]).find(r => !r || typeof r !== 'object' || typeof r.id !== 'number');
      if (bad) {
        errors.push(`表 ${key} 存在非法记录（缺少 id）`);
        break;
      }
    }
  }
  if (!data.nextId || typeof data.nextId !== 'object' || Array.isArray(data.nextId)) {
    errors.push('data.nextId 必须是对象');
  } else {
    const badId = Object.entries(data.nextId).find(([, v]) => typeof v !== 'number' || !Number.isFinite(v) || v < 1);
    if (badId) errors.push(`自增 ID ${badId[0]} 非法，拒绝恢复`);
  }
  return errors;
}
