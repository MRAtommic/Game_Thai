import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const errors = [];

// 1. Verify all required non-optional DOM IDs in Chapter6Engine & main.ts exist in index.html
const filesToCheck = ['src/main.ts', 'src/game/Chapter6Engine.ts'];
for (const rel of filesToCheck) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  const matches = src.matchAll(/getElementById\('([^']+)'\)!/g);
  for (const m of matches) {
    const id = m[1];
    if (!html.includes(`id="${id}"`)) {
      errors.push(`[DOM] ${rel} requires #${id} with '!' but it is missing in index.html`);
    }
  }
}

// 2. Verify every audio asset listed in public/audio/manifest.json exists on disk
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/audio/manifest.json'), 'utf8'));
for (const group of ['sfx', 'ambience', 'bgm']) {
  const map = manifest[group] || {};
  for (const [key, relUrl] of Object.entries(map)) {
    const cleanPath = String(relUrl).replace(/^\.\//, '');
    const full = path.join(root, 'public', cleanPath);
    if (!fs.existsSync(full)) {
      errors.push(`[AUDIO] ${group}.${key} -> missing file ${full}`);
    }
  }
}

if (errors.length > 0) {
  console.error('Integrity check FAILED:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('Integrity check PASSED: all DOM IDs and manifest audio files verified.');
