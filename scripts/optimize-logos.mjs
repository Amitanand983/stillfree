// Shrinks files in public/logos. Run after adding logos: `npm run optimize-logos`.
// PNGs: at most 128px (logos show at 40px on the site and 64px in share images), palette-compressed.
// SVGs: cleaned with SVGO (v4 keeps the viewBox by default, so they still scale).
// A file is only replaced when the new version is smaller.
import fs from 'node:fs';
import sharp from 'sharp';
import { optimize } from 'svgo';

const DIR = 'public/logos';
let before = 0, after = 0;
for (const f of fs.readdirSync(DIR)) {
  const file = `${DIR}/${f}`;
  const old = fs.readFileSync(file);
  let out = old;
  if (f.endsWith('.png')) {
    // Already shrunk (at most 128px, palette PNG): leave it, so repeat runs don't re-compress it.
    const meta = await sharp(old).metadata();
    if (Math.max(meta.width ?? 0, meta.height ?? 0) <= 128 && meta.isPalette) { before += old.length; after += old.length; continue; }
    out = await sharp(old).resize(128, 128, { fit: 'inside', withoutEnlargement: true })
      .png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer();
  } else if (f.endsWith('.svg')) {
    out = Buffer.from(optimize(old.toString(), { multipass: true, plugins: ['preset-default'] }).data);
  }
  if (out.length >= old.length) out = old;
  else fs.writeFileSync(file, out);
  before += old.length; after += out.length;
}
console.log(`logos: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB`);
