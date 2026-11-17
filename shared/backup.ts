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
  }
  if (!data.tables || typeof data.tables !== 'object' || Array.isArray(data.tables)) {
    errors.push('data.tables 必须是对象');
  } else {
    for (const [key, val] of Object.entries(data.tables)) {
      if (!Array.isArray(val)) {
        errors.push(`表 ${key} 的数据必须是数组`);
        break;
      }
    }
  }
  if (!data.nextId || typeof data.nextId !== 'object' || Array.isArray(data.nextId)) {
    errors.push('data.nextId 必须是对象');
  }
  return errors;
}
