// 跨平台构建脚本：先把 TEMP/TMP 指向项目内目录，再跑 tsc -b + vite build。
// 原因：在部分 Windows 机器上，esbuild 结束时清理 %TEMP%\esbuild-* 会报
// "Access is denied"（杀毒软件/ACL 拦截删除），导致 `vite build` 失败。
// 用项目内临时目录可以稳定绕过，且不依赖机器级环境变量。
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = path.join(root, '.build-tmp');
mkdirSync(tmp, { recursive: true });

const env = { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp };

const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
const vite = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

function run(label, scriptArgs) {
  console.log(`\n▶ ${label}`);
  const res = spawnSync(process.execPath, scriptArgs, {
    cwd: root,
    env,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    console.error(`\n✗ ${label} 失败（exit ${res.status ?? 'null'}）`);
    process.exit(res.status ?? 1);
  }
}

run('tsc -b（类型检查）', [tsc, '-b']);
run('vite build（产物到 dist/）', [vite, 'build']);
console.log('\n✓ 构建完成：dist/');
