import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const root = process.cwd();
const tmpDir = path.join(root, '.tmp-test-build');
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir, { recursive: true });

async function loadTsModule(relPath) {
  const outName = relPath.replace(/[^a-zA-Z0-9]/g, '_') + '.mjs';
  const outFile = path.join(tmpDir, outName);
  await esbuild.build({
    entryPoints: [path.join(root, relPath)],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    logLevel: 'silent',
  });
  return import(pathToFileURL(outFile).href);
}

function installMockLocalStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  return store;
}

test('AudioSettings: clamps volumes, persists channels, and computes channel gain', async () => {
  installMockLocalStorage();
  const audioMod = await loadTsModule('src/audio/AudioSettings.ts');

  assert.equal(audioMod.clampVolume(-0.4), 0);
  assert.equal(audioMod.clampVolume(1.5), 1);
  assert.equal(audioMod.clampVolume(Number.NaN), 1);
  assert.equal(audioMod.clampVolume(0.756), 0.76);

  const updated = audioMod.setAudioVolumes({ master: 0.5, music: 0.4, sfx: 0.8, voice: 0.6 });
  assert.deepEqual(updated, { master: 0.5, music: 0.4, sfx: 0.8, voice: 0.6 });
  assert.deepEqual(audioMod.getAudioVolumes(), { master: 0.5, music: 0.4, sfx: 0.8, voice: 0.6 });

  assert.equal(audioMod.computeEffectiveChannelGain(updated, 'sfx', false), 0.4);
  assert.equal(audioMod.computeEffectiveChannelGain(updated, 'music', false), 0.2);
  assert.equal(audioMod.computeEffectiveChannelGain(updated, 'voice', false), 0.3);
  assert.equal(audioMod.computeEffectiveChannelGain(updated, 'sfx', true), 0);
});

test('NpcTrustSystem: tracks per-chapter trust/suspicion, resets cleanly, and formats badges', async () => {
  installMockLocalStorage();
  const trustMod = await loadTsModule('src/game/NpcTrustSystem.ts');

  assert.equal(trustMod.getTrustTier(4), 'trusted');
  assert.equal(trustMod.getTrustTier(0), 'neutral');
  assert.equal(trustMod.getTrustTier(-1), 'wary');
  assert.equal(trustMod.getTrustTier(-4), 'hostile');

  const rec1 = trustMod.adjustNpcRelation('ch6', 'villager_a', {
    trustDelta: -3,
    suspicionDelta: 4,
    note: 'กลัวกระเทียม',
  });
  assert.equal(rec1.trust, -3);
  assert.equal(rec1.suspicion, 4);
  assert.match(trustMod.formatRelationBadge(rec1), /น่าสงสัย/);

  // Deduplicates identical notes and bounds trust/suspicion
  const rec2 = trustMod.adjustNpcRelation('ch6', 'villager_a', {
    trustDelta: -50,
    suspicionDelta: 20,
    note: 'กลัวกระเทียม',
  });
  assert.equal(rec2.trust, -10);
  assert.equal(rec2.suspicion, 10);
  assert.equal(rec2.notes.length, 1);

  trustMod.adjustNpcRelation('ch1', 'uncle_chai', { trustDelta: 5, note: 'ซื้อกาแฟให้' });
  trustMod.resetChapterRelations('ch6');
  assert.deepEqual(trustMod.getNpcRelation('ch6', 'villager_a'), { trust: 0, suspicion: 0, notes: [] });
  assert.equal(trustMod.getNpcRelation('ch1', 'uncle_chai').trust, 5);
});

test('DialogueEnhancer: logs transcript entries, deduplicates repeats, and persists subtitle size', async () => {
  installMockLocalStorage();
  const dlgMod = await loadTsModule('src/ui/DialogueEnhancer.ts');

  dlgMod.clearDialogueHistory();
  dlgMod.recordDialogueEntry('ลุงชัย', 'ยาม', '  ระวังชั้น 3 นะไอ้หนุ่ม  ');
  dlgMod.recordDialogueEntry('ลุงชัย', 'ยาม', 'ระวังชั้น 3 นะไอ้หนุ่ม'); // duplicate ignored
  dlgMod.recordDialogueEntry('ต้น', 'นักศึกษา', 'ครับลุง', 'ครับลุง');
  const items = dlgMod.getDialogueHistory();
  assert.equal(items.length, 2);
  assert.equal(items[1].choiceTaken, 'ครับลุง');

  dlgMod.setSubtitleSize('large');
  assert.equal(dlgMod.getSubtitleSize(), 'large');
  dlgMod.clearDialogueHistory();
  assert.equal(dlgMod.getDialogueHistory().length, 0);
});

test('SharedGameUtils & dialectTranslator: clock wrap and dialect toggle accuracy', async () => {
  installMockLocalStorage();
  const utils = await loadTsModule('src/game/SharedGameUtils.ts');
  const dialect = await loadTsModule('src/data/dialectTranslator.ts');

  assert.equal(utils.formatClock24(0), '00:00');
  assert.equal(utils.formatClock24(15 * 60 + 5), '15:05');
  assert.equal(utils.formatClock24(24 * 60 + 30), '00:30');

  localStorage.setItem('reuan_chan_dialect_mode', 'local');
  assert.equal(dialect.formatDialectText('บ่มีอีหยังดอก', 'isaan'), 'บ่มีอีหยังดอก');

  localStorage.setItem('reuan_chan_dialect_mode', 'standard');
  const translated = dialect.formatDialectText('แม่นบ่ เฮือนเฮา', 'isaan');
  assert.match(translated, /ใช่ไหม/);
  assert.match(translated, /บ้านเรา/);
});

test('Chapter Engines Contract: all 6 chapters wire interactive choices, audio cleanup, and trust/history reset', () => {
  const engines = [
    'src/game/GameEngine.ts',
    'src/game/Chapter2Engine.ts',
    'src/game/Chapter3Engine.ts',
    'src/game/Chapter4Engine.ts',
    'src/game/Chapter5Engine.ts',
    'src/game/Chapter6Engine.ts',
  ];
  for (const rel of engines) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(src, /extends BaseChapterEngine/, `${rel} must extend BaseChapterEngine`);
    assert.match(src, /choices:/, `${rel} must contain interactive choices`);
    assert.match(src, /resetChapterRelations\(/, `${rel} must reset chapter NPC trust relations on new game`);
    assert.match(src, /clearDialogueHistory\(/, `${rel} must clear dialogue history on new game`);
    assert.match(src, /stopChapterAudio\(/, `${rel} must stop chapter audio loops inside destroy()`);
  }
});

test('SoundPackLoader: stops and cleans up Lanna/regional BGM loops when switching chapters', async () => {
  const packMod = await loadTsModule('src/audio/SoundPackLoader.ts');
  const loader = new packMod.SoundPackLoader();
  let stoppedCount = 0;
  let disconnectedCount = 0;

  const fakeGain = () => ({
    gain: {
      value: 0,
      setTargetAtTime: () => {},
      cancelScheduledValues: () => {},
      setValueAtTime: () => {},
    },
    connect: () => {},
    disconnect: () => {
      disconnectedCount++;
    },
  });

  const fakeCtx = {
    currentTime: 10,
    createBufferSource: () => ({
      buffer: null,
      loop: false,
      connect: () => {},
      disconnect: () => {
        disconnectedCount++;
      },
      start: () => {},
      stop: () => {
        stoppedCount++;
      },
    }),
    createGain: fakeGain,
  };

  loader.manifestLoaded = true;
  loader.manifest = {
    bgm: { lanna_ambient: './audio/bgm/lanna_ambient.mp3', isaan_village: './audio/bgm/isaan_village.mp3' },
  };
  loader.buffers.set('./audio/bgm/lanna_ambient.mp3', { duration: 10 });
  loader.attach(fakeCtx, fakeGain(), fakeGain());

  assert.equal(loader.updateBgmLoop('lanna_ambient', 0.45), true);
  assert.equal(loader.activeLoops.size, 1);

  loader.stopAllBgm(true);
  assert.equal(loader.activeLoops.size, 0);
  assert.equal(stoppedCount, 1);
  assert.ok(disconnectedCount >= 1);
});

test('Ending Rank & WorldPolish Presets: computes S/A/B/C ranks and unique chapter cinema grades', async () => {
  installMockLocalStorage();
  const trustMod = await loadTsModule('src/game/NpcTrustSystem.ts');
  const polishMod = await loadTsModule('src/world/WorldPolish.ts');

  trustMod.resetChapterRelations('ch6');
  trustMod.adjustNpcRelation('ch6', 'villager_a', { trustDelta: 2, suspicionDelta: 4, note: 'หลักฐานชัด' });
  const sRank = trustMod.evaluateChapterRank({
    chapterId: 'ch6',
    endingType: 'true',
    cluesFound: 3,
    totalClues: 3,
    sanity: 90,
    correctAccusation: true,
  });
  assert.equal(sRank.grade, 'S');
  assert.ok(sRank.score >= 85);

  const cRank = trustMod.evaluateChapterRank({
    chapterId: 'ch1',
    endingType: 'bad',
    cluesFound: 1,
    totalClues: 8,
    sanity: 0,
  });
  assert.equal(cRank.grade, 'C');

  const ch2 = polishMod.getChapterGradeSpec('ch2');
  const ch5 = polishMod.getChapterGradeSpec('ch5');
  assert.notDeepEqual(ch2.tint, ch5.tint);
  assert.notEqual(ch2.moteColor, ch5.moteColor);

  const voiceMod = await loadTsModule('src/audio/VoiceActor.ts');
  const h1 = voiceMod.resolveVoiceHashAndSpec('หลวงพี่', 'วัดป่า', 'เจริญพร 100 ฿', 'uncle');
  const h2 = voiceMod.resolveVoiceHashAndSpec('ผีกระสือ', 'วิญญาณ', 'ฮิๆ...', 'prim');
  const hMaleBus = voiceMod.resolveVoiceHashAndSpec('ต้น (เพิ่งสร่างเมา)', 'ม้านั่งป้ายรถเมล์ ซอย 9', 'ทดสอบ', 'player');
  const hFemaleGirl = voiceMod.resolveVoiceHashAndSpec('อีคำ (สาวโรงสี)', 'ชาวบ้านบ้านดง', 'ทดสอบ', 'narrator');
  const hMaleElder = voiceMod.resolveVoiceHashAndSpec('เสียงปู่หนาน (เสียงกระซิบแหบพร่า)', 'บันทึกปี 2528', 'ทดสอบ', 'uncle');
  const hPloy = voiceMod.resolveVoiceHashAndSpec('พี่พลอย (รุ่นพี่ชมรม)', 'ชั้น 2 ห้องมืด', 'ฮึ... ใครน่ะ ก๊องแก๊งอยู่หน้าห้อง', 'prim');
  const hProtagCam = voiceMod.resolveVoiceHashAndSpec('กล้อง (นักศึกษาปี 2)', 'ค่ายอาสาล้านนา', 'สวัสดีครับพี่พลอย', 'player');
  assert.ok(hPloy && hPloy.spec.kind === 'girl' && hPloy.spec.preferFemale === true, 'P Ploy must strictly resolve to living female girl voice');
  assert.ok(hProtagCam && hProtagCam.spec.kind === 'protagonist' && hProtagCam.spec.preferFemale === false, 'Ch5 protagonist กล้อง must resolve to male protagonist voice');

  const voiceSrc = fs.readFileSync(path.join(root, 'src/audio/VoiceActor.ts'), 'utf8');
  assert.doesNotMatch(voiceSrc, /spec\.kind === 'girl' \? \['girl', 'narrator', 'ghost'\]/, 'Living girl voice must not fall back to ghost MP3');
  assert.ok(h1 && h1.hash.length === 8);
  assert.equal(h1.spec.kind, 'monk');
  assert.match(h1.spoken, /บาท/);
  assert.ok(h2 && h2.spec.kind === 'ghost' && h2.spec.preferFemale === true);
  assert.equal(hMaleBus?.spec.preferFemale, false);
  assert.equal(hFemaleGirl?.spec.preferFemale, true);
  assert.equal(hMaleElder?.spec.preferFemale, false);
});

test('Story Logic & Detective Mode: verifies Ch4/Ch5/Ch6 lore consistency, multi-act arcs, and detective toggle', async () => {
  installMockLocalStorage();
  globalThis.window = { dispatchEvent: () => true };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  const utils = await loadTsModule('src/game/SharedGameUtils.ts');
  assert.equal(utils.isDetectiveModeEnabled(), false);
  utils.setDetectiveModeEnabled(true);
  assert.equal(utils.isDetectiveModeEnabled(), true);
  utils.setDetectiveModeEnabled(false);
  assert.equal(utils.isDetectiveModeEnabled(), false);

  const ch6 = fs.readFileSync(path.join(root, 'src/game/Chapter6Engine.ts'), 'utf8');
  assert.doesNotMatch(ch6, /หมอธรรมเสือ/, 'Ch6 must keep Mor Tham Boon name consistent');
  assert.doesNotMatch(ch6, /hintAboutMe/, 'Ch6 must not instantly spoil the host name on clue 1');
  assert.match(ch6, /ammoLooted/, 'Ch6 must track ammoLooted separately from forensic cluesFound');
  assert.match(ch6, /performFinalSealRitual/, 'Ch6 must include final cemetery sealing ritual');

  const ch5 = fs.readFileSync(path.join(root, 'src/game/Chapter5Engine.ts'), 'utf8');
  assert.doesNotMatch(ch5, /เจ้านางคำหยาด/, 'Ch5 must consistently name Jao Nang Bua Kham');
  assert.match(ch5, /else if \(!f\.developedDarkroomFilm\)/, 'Ch5 main quest must include darkroom film developing');
  assert.match(ch5, /'darkroom_develop'/, 'Ch5 must launch dedicated darkroom_develop minigame');

  const northWorld = fs.readFileSync(path.join(root, 'src/world/NorthernWorld.ts'), 'utf8');
  assert.match(northWorld, /extLightPool\.captureFromContainer\(/, 'NorthernWorld must pool outdoor PointLights for mobile GPUs');
  assert.match(northWorld, /this\.scene\.add\(this\.playerMesh/, 'NorthernWorld must keep playerMesh attached directly to scene');
  assert.match(northWorld, /webglcontextlost/, 'NorthernWorld must handle WebGL context loss gracefully');

  assert.equal(utils.stripAllUiEmoji('📷 แชะ! เก็บภาพ 🛕'), 'แชะ! เก็บภาพ');

  const ch4 = fs.readFileSync(path.join(root, 'src/game/Chapter4Engine.ts'), 'utf8');
  assert.match(ch4, /กด \[F\] ฟันดาบเหล็กน้ำพี้/, 'Ch4 Smith tutorial must state accurate [F] sword keybind');
  assert.match(ch4, /if \(!f\.confrontedPhrayaWichai\)/, 'Ch4 main quest must wire Phraya Wichai conspiracy confrontation');
});

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
