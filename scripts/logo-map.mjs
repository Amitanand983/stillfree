// Writes src/lib/logos.json: logo id -> URL with a short content hash (?v=...).
// Logos are cached for a year (public/_headers), so a changed file must get a new URL; the hash does that.
// Runs before every build and dev server, so the map always matches the files.
import fs from 'node:fs';
import crypto from 'node:crypto';

const DIR = 'public/logos';
const map = {};
for (const f of fs.readdirSync(DIR).sort()) {
  const m = f.match(/^(.+)\.(svg|png|webp)$/);
  if (!m) continue;
  const v = crypto.createHash('sha256').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex').slice(0, 8);
  map[m[1]] = `/logos/${f}?v=${v}`;
}
const out = JSON.stringify(map, null, 1) + '\n';
const file = 'src/lib/logos.json';
if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) fs.writeFileSync(file, out);
console.log(Object.keys(map).length, 'logos mapped');
