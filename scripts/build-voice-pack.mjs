import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const root = process.cwd();
const tmpDir = path.join(root, '.tmp-voice-gen');
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(root, 'src/audio/VoiceActor.ts')],
  outfile: path.join(tmpDir, 'VoiceActor.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'silent',
});

const voiceActor = await import(pathToFileURL(path.join(tmpDir, 'VoiceActor.mjs')).href);

const manifestPath = path.join(root, 'public/audio/voice_manifest.json');
const existingList = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const existingSet = new Set(existingList);
const voiceDir = path.join(root, 'public/audio/voice');
fs.mkdirSync(voiceDir, { recursive: true });

const tasks = new Map();

function addLine(speaker, role, text, portrait = 'narrator') {
  const resolved = voiceActor.resolveVoiceHashAndSpec(speaker, role, text, portrait);
  if (!resolved) return;
  const outMp3 = path.join(voiceDir, `${resolved.hash}.mp3`);
  if (fs.existsSync(outMp3) && fs.statSync(outMp3).size >= 512) return;
  if (!tasks.has(resolved.hash)) {
    tasks.set(resolved.hash, {
      hash: resolved.hash,
      spoken: resolved.spoken,
      kind: resolved.spec.kind,
      preferFemale: resolved.spec.preferFemale,
    });
  }
}

// 1. Parse dialogue objects across all 6 Chapter engines & data files (supports flexible property order & portrait before/after text)
const engineFiles = [
  'src/game/GameEngine.ts',
  'src/game/Chapter2Engine.ts',
  'src/game/Chapter3Engine.ts',
  'src/game/Chapter4Engine.ts',
  'src/game/Chapter5Engine.ts',
  'src/game/Chapter6Engine.ts',
  'src/data/storyData.ts',
  'src/data/chapter2Data.ts',
  'src/data/chapter3Data.ts',
  'src/data/chapter4Data.ts',
  'src/data/chapter5Data.ts',
];

const spRe = /speaker:\s*'([^']*)'/g;
const roleRe = /role:\s*'([^']*)'/;
const portraitRe = /portrait:\s*'([^']*)'/;
const textLiteralRe = /text:\s*'((?:\\'|[^'])+)'/;
const textTernaryRe = /text:[\s\S]{0,180}?\?\s*'((?:\\'|[^'])+)'\s*:\s*'((?:\\'|[^'])+)'/;
for (const rel of engineFiles) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8');
  for (const m of src.matchAll(spRe)) {
    const after = src.slice(m.index + m[0].length, m.index + 1200);
    const sub = m[0] + after.split(/\bspeaker:\s*'|\bchoices:\s*\[/)[0];
    const rm = sub.match(roleRe);
    if (!rm) continue;
    const pm = sub.match(portraitRe);
    const portrait = pm ? pm[1] : 'narrator';
    const tm = sub.match(textLiteralRe);
    if (tm) {
      addLine(m[1], rm[1], tm[1], portrait);
    } else {
      const tt = sub.match(textTernaryRe);
      if (tt) {
        addLine(m[1], rm[1], tt[1], portrait);
        addLine(m[1], rm[1], tt[2], portrait);
      }
    }
  }
}

// 2. Also include Chapter 6 VILLAGERS dynamic lines (Act1/Act2 + polite/press/test replies + Mor Tham lines)
const ch6Src = fs.readFileSync(path.join(root, 'src/game/Chapter6Engine.ts'), 'utf8');
const villagerBlockRe = /id:\s*'villager_[a-d]'[\s\S]*?name:\s*'([^']+)'[\s\S]*?innocentAct1:\s*\[\s*'([^']+)'\s*,\s*'([^']+)'\s*,?\s*\][\s\S]*?suspectAct1:\s*\[\s*'([^']+)'\s*,\s*'([^']+)'\s*,?\s*\][\s\S]*?innocentAct2:\s*'([^']+)'[\s\S]*?suspectAct2:\s*'([^']+)'[\s\S]*?replies:\s*\{([\s\S]*?)\n\s*\},/g;
for (const vm of ch6Src.matchAll(villagerBlockRe)) {
  const name = vm[1];
  const strings = [vm[2], vm[3], vm[4], vm[5], vm[6], vm[7]];
  for (const s of [...vm[8].matchAll(/'([^']{8,})'/g)]) {
    strings.push(s[1]);
  }
  const roles = ['ชาวบ้านบ้านดง', 'ชาวบ้านบ้านดง (ตื่นตระหนก)', `${name} (หน้าเปลี่ยนสี)`, 'ปฏิกิริยาผิดปกติ!', 'ชาวบ้านบ้านดง (ไม่มีพิรุธ)'];
  for (const text of strings) {
    for (const r of roles) {
      addLine(name, r, text);
    }
  }
  addLine(name, 'ชาวบ้านบ้านดง', `${vm[2]}\n\n${vm[3]}`);
  addLine(name, 'ชาวบ้านบ้านดง', `${vm[4]}\n\n${vm[5]}`);
}

const taskList = Array.from(tasks.values());
console.log(`Found ${taskList.length} missing voice lines to synthesize with Neural Thai TTS.`);

if (taskList.length > 0) {
  const jobsFile = path.join(tmpDir, 'jobs.json');
  fs.writeFileSync(jobsFile, JSON.stringify(taskList, null, 2), 'utf8');

  const pyScript = `
import asyncio, json, os, edge_tts

with open(${JSON.stringify(jobsFile)}, 'r', encoding='utf-8') as f:
    jobs = json.load(f)

voice_dir = ${JSON.stringify(voiceDir)}
sem = asyncio.Semaphore(1)
done_count = 0

def pick_params(job):
    female = job['preferFemale']
    kind = job['kind']
    voice = 'th-TH-PremwadeeNeural' if female else 'th-TH-NiwatNeural'
    rate = '-6%' if kind == 'ghost' else ('-5%' if kind in ('monk', 'elder') else '+3%' if kind == 'girl' else '+0%')
    pitch = '-5Hz' if kind == 'ghost' else ('-10Hz' if kind in ('monk', 'elder') else '+5Hz' if kind == 'girl' else '-2Hz' if kind == 'villain' else '+0Hz')
    return voice, rate, pitch

async def synth_one(job):
    global done_count
    out_path = os.path.join(voice_dir, job['hash'] + '.mp3')
    voice, rate, pitch = pick_params(job)
    async with sem:
        for attempt in range(3):
            try:
                await asyncio.sleep(1.8)
                comm = edge_tts.Communicate(job['spoken'], voice, rate=rate, pitch=pitch)
                await asyncio.wait_for(comm.save(out_path), timeout=30.0)
                if os.path.exists(out_path) and os.path.getsize(out_path) >= 512:
                    done_count += 1
                    if done_count % 5 == 0 or done_count == len(jobs):
                        print(f'PROGRESS {done_count}/{len(jobs)}', flush=True)
                    return job['hash']
            except Exception as e:
                if os.path.exists(out_path) and os.path.getsize(out_path) < 512:
                    os.remove(out_path)
                if attempt == 2:
                    print('FAIL', job['hash'], e, flush=True)
                    return None
                await asyncio.sleep(4.5)
        if os.path.exists(out_path) and os.path.getsize(out_path) < 512:
            os.remove(out_path)
        return None

async def main():
    res = await asyncio.gather(*[synth_one(j) for j in jobs])
    ok = [r for r in res if r]
    print('GENERATED', len(ok))

asyncio.run(main())
`;
  const pyPath = path.join(tmpDir, 'gen.py');
  fs.writeFileSync(pyPath, pyScript, 'utf8');
  execFileSync('python', [pyPath], { stdio: 'inherit' });
}

// Refresh voice_manifest.json from actual non-empty files in public/audio/voice/
const finalHashes = fs
  .readdirSync(voiceDir)
  .filter((f) => f.endsWith('.mp3') && fs.statSync(path.join(voiceDir, f)).size >= 512)
  .map((f) => f.slice(0, -4))
  .sort();
fs.writeFileSync(manifestPath, JSON.stringify(finalHashes, null, 2) + '\n', 'utf8');
console.log(`Updated voice_manifest.json -> ${finalHashes.length} total Neural Thai voice MP3 files.`);

fs.rmSync(tmpDir, { recursive: true, force: true });
