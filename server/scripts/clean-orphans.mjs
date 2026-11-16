// 清理 uploads 目录中未被任何记录引用的孤儿文件。
// 用法：在 server/ 目录下执行 `node scripts/clean-orphans.mjs`
// 加 --dry 只列出不删除。
import { readdirSync, readFileSync, existsSync, unlinkSync } from 'fs';
import path from 'path';

const dry = process.argv.includes('--dry');
const dataDir = path.join(process.cwd(), 'data');
const uploadDir = path.join(dataDir, 'uploads');
const dbPath = path.join(dataDir, 'lifeos.json');

if (!existsSync(uploadDir)) {
  console.log('uploads 目录不存在，无需清理');
  process.exit(0);
}

const db = JSON.parse(readFileSync(dbPath, 'utf8'));
// 收集所有记录里被引用的 stored_name
const referenced = new Set();
Object.values(db.tables || {}).forEach((list) => {
  if (!Array.isArray(list)) return;
  list.forEach((item) => {
    if (Array.isArray(item?.attachments)) {
      item.attachments.forEach((att) => {
        if (att?.stored_name) referenced.add(att.stored_name);
      });
    }
  });
});

const files = readdirSync(uploadDir).filter(f => !f.startsWith('.'));
const orphans = files.filter(f => !referenced.has(f));
console.log(`共 ${files.length} 个文件，被引用 ${referenced.size} 个，孤儿 ${orphans.length} 个`);
orphans.forEach(f => {
  if (dry) console.log(`[dry] ${f}`);
  else {
    try { unlinkSync(path.join(uploadDir, f)); console.log(`已删除 ${f}`); }
    catch (e) { console.log(`删除失败 ${f}: ${e.message}`); }
  }
});
if (dry) console.log('（dry 模式，未实际删除）');
