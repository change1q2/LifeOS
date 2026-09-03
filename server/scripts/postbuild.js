// 把 tsc 产出的 dist/server/src/* 平移到 dist/* 并修正 shared 相对路径
// tsc 将 rootDir 计算为 LifeOS 根（因为 include 含 ../shared），所以产物被放进了 dist/server/src/
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, '..', 'dist');
const nestedSrc = path.join(dist, 'server', 'src');

function walk(dir) {
  let out = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const s = fs.statSync(p);
    if (s.isDirectory()) out = out.concat(walk(p));
    else out.push(p);
  }
  return out;
}

function ensureDir(p) {
  if (!fs.existsSync(path.dirname(p))) fs.mkdirSync(path.dirname(p), { recursive: true });
}

function replaceShared(content) {
  // tsc-alias 已把 @shared 转相对路径，但嵌套目录移动后深度变化，需再修正
  // dist/server/src/xxx -> dist/xxx : 相对 shared 少了 server/src 共 2 层
  return content.replace(/(?:\.\.\/)+shared\//g, (m) => {
    const depth = m.split('../').length - 1;
    const newDepth = Math.max(0, depth - 2);
    if (newDepth === 0) return './shared/';
    return '../'.repeat(newDepth) + 'shared/';
  });
}

// ESM 要求 import 必须带扩展名。tsc-alias 将路径别名展开为相对路径时不会补 .js。
// 本函数给所有以 "./" 或 "../" 开头、不带扩展名（或指向 shared/xxx 无扩展名）
// 的 import/export specifier 补加 ".js"。
function ensureJsExt(content) {
  // 匹配 import/export 语句中的 specifier
  //   import { x } from './foo'        → './foo.js'
  //   import './foo/bar'                → './foo/bar.js'
  //   export { x } from '../baz'       → '../baz.js'
  // 仅处理：specifier 以 . 开头（相对路径）且 不含扩展名（无 "." 在最后一段，或末尾 / ）
  return content.replace(
    /((?:import|export)\s+(?:[^'"]*\s+from\s+)?)(['"])(\.[^'"]+?)(\2)/g,
    (m, prefix, q, spec, q2) => {
      // 已有扩展名：.js .mjs .cjs .json .wasm .node 结尾 → 不动
      if (/\.(?:js|mjs|cjs|jsx|ts|tsx|json|wasm|node)(?:\?|$)/.test(spec)) return m;
      // 结尾是目录（末尾有 /）—— 这种一般指向 index，我们补 /index.js
      if (spec.endsWith('/')) return `${prefix}${q}${spec}index.js${q2}`;
      return `${prefix}${q}${spec}.js${q2}`;
    }
  );
}

if (fs.existsSync(nestedSrc)) {
  const files = walk(nestedSrc);
  for (const file of files) {
    const rel = path.relative(nestedSrc, file);
    const target = path.join(dist, rel);
    ensureDir(target);
    let content = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.js')) {
      content = replaceShared(content);
      content = ensureJsExt(content);
    } else if (file.endsWith('.js.map') || file.endsWith('.d.ts')) {
      content = replaceShared(content);
    }
    fs.writeFileSync(target, content);
  }
  fs.rmSync(path.join(dist, 'server'), { recursive: true, force: true });
  console.log('[postbuild] flattened dist/ structure + ESM .js extensions fixed');
} else {
  console.log('[postbuild] nothing to flatten (nested server/src not found)');
}
