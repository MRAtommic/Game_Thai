import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const errors = [];

// 1. Verify all required non-optional DOM IDs across main.ts & all 6 chapter engines exist in index.html
const filesToCheck = [
  'src/main.ts',
  'src/game/BaseChapterEngine.ts',
  'src/game/Chapter1MiniGames.ts',
  'src/game/Chapter2MiniGames.ts',
  'src/game/SharedModalBuilders.ts',
  'src/game/GameEngine.ts',
  'src/game/Chapter2Engine.ts',
  'src/game/Chapter3Engine.ts',
  'src/game/Chapter4Engine.ts',
  'src/game/Chapter5Engine.ts',
  'src/game/Chapter6Engine.ts',
];
for (const rel of filesToCheck) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  const matches = src.matchAll(/getElementById\('([^']+)'\)!/g);
  for (const m of matches) {
    const id = m[1];
    if (!html.includes(`id="${id}"`) && !src.includes(`id="${id}"`)) {
      errors.push(`[DOM] ${rel} requires #${id} with '!' but it is missing in index.html and ${rel}`);
    }
  }
}

// 1b. Enforce zero raw Unicode emojis in src/ and index.html for cohesive horror UI
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u2712\u2714\u2716-\u27BF]/u;
function scanEmojiDir(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) scanEmojiDir(full);
    else if (/\.(ts|js|html|css)$/.test(ent.name)) {
      const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (EMOJI_RE.test(line)) {
          errors.push(`[UI-EMOJI] ${path.relative(root, full)}:${idx + 1} contains raw Unicode emoji`);
        }
      });
    }
  }
}
scanEmojiDir(path.join(root, 'src'));
if (EMOJI_RE.test(html)) {
  errors.push('[UI-EMOJI] index.html contains raw Unicode emoji');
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

// 2b. Verify all 6 chapter WebGL worlds guard context loss & dispose scene resources
const worldFiles = [
  'src/world/DormWorld.ts',
  'src/world/IsaanWorld.ts',
  'src/world/SchoolWorld.ts',
  'src/world/AyutthayaWorld.ts',
  'src/world/NorthernWorld.ts',
  'src/world/Chapter6World.ts',
];
for (const rel of worldFiles) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  if (!src.includes('attachWebGLContextGuards') && !src.includes('webglcontextlost')) {
    errors.push(`[WEBGL] ${rel} must guard WebGL context loss/restore`);
  }
  if (!src.includes('disposeObject3DTree')) {
    errors.push(`[WEBGL] ${rel} must call disposeObject3DTree on cleanup`);
  }
  if (!src.includes('FixedLightPool')) {
    errors.push(`[WEBGL] ${rel} must use shared FixedLightPool for mobile GPU compatibility`);
  }
  if (/playerMesh\.scale\.x\s*=\s*-?facing|playerMesh\.scale\.x\s*=.*-1/.test(src)) {
    errors.push(`[WEBGL] ${rel} must flip playerMesh via UV instead of negative scale.x`);
  }
}

// 2c. Enforce cohesive antique horror UI palette & zero interval-based minigames in chapter engines
const NEON_UI_RE = /#(38bdf8|fde047|facc15|4ade80|f97316|f87171|fbbf24)\b/i;
for (const ent of fs.readdirSync(path.join(root, 'src/game'))) {
  if (!ent.endsWith('.ts')) continue;
  const rel = path.join('src/game', ent);
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  if (NEON_UI_RE.test(src)) {
    errors.push(`[UI-PALETTE] ${rel} contains disallowed neon Tailwind color`);
  }
  if (/\bsetInterval\s*\(/.test(src)) {
    errors.push(`[PERF] ${rel} must use requestAnimationFrame/dt instead of setInterval`);
  }
}
for (const ent of fs.readdirSync(path.join(root, 'src/ui'))) {
  if (!ent.endsWith('.ts') || ent === 'CutscenePlayer.ts') continue;
  const rel = path.join('src/ui', ent);
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  if (NEON_UI_RE.test(src)) {
    errors.push(`[UI-PALETTE] ${rel} contains disallowed neon Tailwind color`);
  }
  if (/\bsetInterval\s*\(/.test(src)) {
    errors.push(`[PERF] ${rel} must use requestAnimationFrame/dt instead of setInterval`);
  }
}

// 2d. Enforce 0 inline style="" across all src/ TypeScript files
function scanInlineStyles(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) scanInlineStyles(full);
    else if (ent.name.endsWith('.ts')) {
      const c = fs.readFileSync(full, 'utf8');
      if (/style="/.test(c)) {
        errors.push(`[UI-CSS] ${path.relative(root, full)} contains inline style="..."`);
      }
    }
  }
}
scanInlineStyles(path.join(root, 'src'));

const styleCss = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
if (NEON_UI_RE.test(styleCss)) {
  errors.push('[UI-PALETTE] src/style.css contains disallowed neon Tailwind color');
}

if (errors.length > 0) {
  console.error('Integrity check FAILED:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('Integrity check PASSED: all DOM IDs and manifest audio files verified.');
