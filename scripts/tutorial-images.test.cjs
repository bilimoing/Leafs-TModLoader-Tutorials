const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repo = path.join(__dirname, '..');
const prefix = 'images/tutorials/';
const webRoot = path.join(repo, 'wwwroot');
const assetDir = path.join(webRoot, prefix);
const read = file => fs.readFileSync(path.join(repo, file), 'utf8');
const hashFilename = /^[\da-f]{24}\.[a-z]+$/i;

function listAssets(dir, relative = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = relative + entry.name;
    return entry.isDirectory() ? listAssets(path.join(dir, entry.name), name + '/') : [prefix + name];
  });
}

test('教程 Markdown、尺寸数据和导入记录中的本地图片都存在（包括大小写）', () => {
  // Compare against disk names as listed, so the test also catches casing errors on Windows.
  const assets = new Set(listAssets(assetDir));
  const missing = [];
  const check = (url, file) => {
    if (url?.startsWith(prefix) && !assets.has(decodeURIComponent(url))) missing.push(`${file}: ${url}`);
  };
  for (const name of fs.readdirSync(path.join(repo, 'Pages/MD')).filter(name => name.endsWith('.md'))) {
    const file = `Pages/MD/${name}`;
    for (const [url] of read(file).matchAll(/images\/tutorials\/[^\s)<>\]"'|]+/g)) check(url, file);
  }
  const layoutFile = 'Services/image-layout.json';
  for (const [tutorial, entries] of Object.entries(JSON.parse(read(layoutFile)))) {
    for (const { url } of entries) check(url, `${layoutFile} (${tutorial})`);
  }
  const reportFile = 'scripts/image-migration/docx-import-report.json';
  for (const { title, mapping } of JSON.parse(read(reportFile))) {
    for (const { url } of mapping) check(url, `${reportFile} (${title})`);
  }
  assert.deepEqual(missing, []);
});

test('教程图片不再使用散列文件名', () => {
  const hashed = listAssets(assetDir).filter(url => hashFilename.test(path.posix.basename(url)));
  assert.deepEqual(hashed, []);
});

test('导入按教程编号，复用相同内容且不覆盖已有图片', t => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'tutorial-images-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { createImageStore } = require('./image-migration/image-store.cjs');
  const save = createImageStore(root);
  const original = Buffer.from('original');
  const first = save('Drawing Basics', 1, original, '.png');
  assert.equal(first, 'images/tutorials/drawing-basics/01.png');
  assert.equal(save('Another Tutorial', 2, original, '.png'), first);
  const replacement = save('New Title', 1, Buffer.from('replacement'), '.png', [first]);
  assert.equal(replacement, 'images/tutorials/drawing-basics/01-2.png');
  assert.deepEqual(fs.readFileSync(path.join(root, 'wwwroot', first)), original);
  assert.equal(createImageStore(root)('Again', 3, original, '.png'), first);
});
