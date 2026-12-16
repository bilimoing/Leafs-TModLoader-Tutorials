const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const prefix = 'images/tutorials/';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function imageExtension(bytes) {
  if (bytes.subarray(0, 4).equals(Buffer.from([137, 80, 78, 71]))) return '.png';
  if (bytes[0] === 255 && bytes[1] === 216) return '.jpeg';
  if (['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return '.gif';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return '.webp';
}

function createImageStore(root) {
  const base = path.resolve(root, 'wwwroot', prefix);
  const known = new Map();
  function remember(dir, parts = []) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(dir, entry.name);
      const next = [...parts, entry.name];
      if (entry.isDirectory()) remember(file, next);
      else if (entry.isFile() && !/^[a-f0-9]{24}\./i.test(entry.name)) {
        const key = digest(fs.readFileSync(file));
        if (!known.has(key)) known.set(key, prefix + next.map(encodeURIComponent).join('/'));
      }
    }
  }
  remember(base);

  return function save(title, position, bytes, extension, references = []) {
    if (!/^\.[a-z0-9]+$/i.test(extension) || !Number.isSafeInteger(position) || position < 1) throw new Error('图片扩展名或序号无效');
    const key = digest(bytes);
    if (known.has(key)) return known.get(key);
    const directories = references.flatMap(url => {
      const match = /^images\/tutorials\/([^/]+)\/\d+[^/]*$/.exec(url);
      if (!match) return [];
      const dir = decodeURIComponent(match[1]);
      return /^[\p{L}\p{N}_-]+$/u.test(dir) ? [dir] : [];
    });
    const counts = new Map();
    for (const dir of directories) counts.set(dir, (counts.get(dir) || 0) + 1);
    const slug = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'tutorial';
    const dir = path.join(base, slug);
    fs.mkdirSync(dir, { recursive: true });
    const stem = String(position).padStart(2, '0');
    let file = `${stem}${extension}`;
    for (let revision = 2; fs.existsSync(path.join(dir, file)); revision++) file = `${stem}-${revision}${extension}`;
    fs.writeFileSync(path.join(dir, file), bytes, { flag: 'wx' });
    const url = prefix + [slug, file].map(encodeURIComponent).join('/');
    known.set(key, url);
    return url;
  };
}

module.exports = { createImageStore, imageExtension };
