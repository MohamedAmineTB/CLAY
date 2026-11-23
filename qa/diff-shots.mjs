// Pixel-diff every *-ref.png / *-app.png pair in a folder. Usage: node qa/diff-shots.mjs qa/screenshots/home
import fs from 'node:fs';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
const dir = process.argv[2];
const rows = [];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('-ref.png'))) {
  const a = PNG.sync.read(fs.readFileSync(`${dir}/${f}`));
  const b = PNG.sync.read(fs.readFileSync(`${dir}/${f.replace('-ref', '-app')}`));
  const d = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, d.data, a.width, a.height, { threshold: 0.15 });
  fs.writeFileSync(`${dir}/${f.replace('-ref', '-diff')}`, PNG.sync.write(d));
  rows.push([f.replace('-ref.png', ''), ((100 * n) / (a.width * a.height)).toFixed(2) + '%']);
}
rows.forEach((r) => console.log(r.join('\t')));
