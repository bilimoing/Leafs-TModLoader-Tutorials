import fs from 'node:fs';
import path from 'node:path';
import images from './image-store.cjs';

const root = path.resolve(process.argv[2] || 'import/export');
if (!fs.existsSync(root)) throw Error('请先将带图片的 Markdown 导出包解压到 import/export');
const saveImage = images.createImageStore(process.cwd());
const matches = text => [...text.matchAll(/(!\[[^\]]*\]\()([^\r\n]*?)\)/g)];
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
let imported = 0;
for (const file of walk(root).filter(file => file.endsWith('.md')).sort()) {
  const target = path.join('Pages/MD', path.basename(file));
  if (!fs.existsSync(target)) continue;
  const incoming = matches(fs.readFileSync(file, 'utf8'));
  const original = fs.readFileSync(target, 'utf8');
  const existing = matches(original);
  if (!incoming.length || incoming.length !== existing.length) continue;
  const items = incoming.map(([, , url]) => {
    if (/^https?:/i.test(url.trim())) return;
    const input = path.resolve(path.dirname(file), decodeURIComponent(url.trim().replace(/^<|>$/g, '')));
    const relative = path.relative(root, input);
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative) || !fs.existsSync(input)) return;
    const bytes = fs.readFileSync(input);
    const extension = images.imageExtension(bytes);
    return extension ? { bytes, extension } : undefined;
  });
  if (items.some(item => !item)) { console.log('跳过缺少本地图片的导出文档：' + path.basename(file)); continue; }
  const references = existing.map(match => match[2]);
  const urls = items.map(({ bytes, extension }, i) => saveImage(path.basename(file, '.md'), i + 1, bytes, extension, references));
  let index = 0;
  fs.writeFileSync(target, original.replaceAll(/(!\[[^\]]*\]\()([^\r\n]*?)\)/g, (_, lead) => `${lead}${urls[index++]})`));
  imported += urls.length;
  console.log('已导入：' + path.basename(file));
}
console.log('已导入图片引用：' + imported);
if (!imported) process.exitCode = 1;
