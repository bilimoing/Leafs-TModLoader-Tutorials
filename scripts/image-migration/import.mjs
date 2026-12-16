import fs from 'node:fs';
import path from 'node:path';
import images from './image-store.cjs';

const source = process.argv[2] || 'import/images';
const manifest = JSON.parse(fs.readFileSync('scripts/image-migration/images.json', 'utf8'));
const downloads = new Map();
for (const { url, file } of manifest) {
  const input = path.join(source, file);
  if (!fs.existsSync(input)) continue;
  const bytes = fs.readFileSync(input);
  const extension = images.imageExtension(bytes);
  if (extension) downloads.set(url, { bytes, extension });
}
const saveImage = images.createImageStore(process.cwd());
const pattern = /(!\[[^\]]*\]\()([^\r\n]*?)\)/g;
let imported = 0;
for (const name of fs.readdirSync('Pages/MD').filter(name => name.endsWith('.md')).sort()) {
  const file = path.join('Pages/MD', name);
  const text = fs.readFileSync(file, 'utf8');
  const references = [...text.matchAll(pattern)].map(match => match[2]);
  let index = 0;
  const updated = text.replaceAll(pattern, (whole, lead, url) => {
    index++;
    const image = downloads.get(url);
    if (!image) return whole;
    imported++;
    return `${lead}${saveImage(path.basename(name, '.md'), index, image.bytes, image.extension, references)})`;
  });
  if (updated !== text) fs.writeFileSync(file, updated);
}
console.log('已导入图片引用：' + imported);
if (!imported) process.exitCode = 1;
