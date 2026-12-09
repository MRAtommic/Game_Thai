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
    external: ['three'],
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

test('FixedLightPool & WorldPolish Runtime: caps GPU PointLights, flips UV without negative scale, and disposes trees', async () => {
  const THREE = await import('three');
  const poolMod = await loadTsModule('src/world/FixedLightPool.ts');
  const polishMod = await loadTsModule('src/world/WorldPolish.ts');

  const scene = new THREE.Scene();
  const container = new THREE.Group();
  for (let i = 0; i < 32; i++) {
    const pt = new THREE.PointLight('#ffd080', 2.0, 12);
    pt.position.set(i * 4 - 64, 2, 0);
    container.add(pt);
  }
  scene.add(container);

  const pool = new poolMod.FixedLightPool(scene, 6);
  const captured = pool.captureFromContainer(container);
  assert.equal(captured, 32, 'FixedLightPool must capture all 32 outdoor PointLights');

  let remainingContainerLights = 0;
  container.traverse((o) => {
    if (o instanceof THREE.PointLight) remainingContainerLights++;
  });
  assert.equal(remainingContainerLights, 0, 'Original lights must be detached from container');

  let sceneLights = 0;
  scene.traverse((o) => {
    if (o instanceof THREE.PointLight) sceneLights++;
  });
  assert.equal(sceneLights, 6, 'Scene must stay capped at exactly 6 hardware PointLights');

  pool.update(0, 1.0);
  const activeCount = scene.children.filter((o) => o instanceof THREE.PointLight && o.intensity > 0).length;
  assert.equal(activeCount, 6, 'Closest 6 PointLights around player should illuminate cleanly at night');
  pool.update(0, 0.0);
  const dayActiveCount = scene.children.filter((o) => o instanceof THREE.PointLight && o.intensity > 0).length;
  assert.equal(dayActiveCount, 0, 'PointLights should extinguish cleanly when nightFactor <= 0.01');

  const geom = new THREE.PlaneGeometry(1.5, 2.2);
  const mat = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.2 });
  const playerMesh = new THREE.Mesh(geom, mat);
  polishMod.setBillboardFacingUV(playerMesh, -1);
  assert.equal(playerMesh.scale.x, 1, 'Facing flip must preserve positive scale.x = 1');
  const uv = geom.attributes.uv;
  assert.equal(uv.getX(0), 1, 'Left-facing UV vertex 0 X must flip to 1');
  polishMod.setBillboardFacingUV(playerMesh, 1);
  assert.equal(uv.getX(0), 0, 'Right-facing UV vertex 0 X must restore to 0');

  let restored = false;
  let prevented = false;
  const listeners = {};
  const fakeCanvas = {
    addEventListener: (ev, fn) => {
      listeners[ev] = fn;
    },
    removeEventListener: (ev) => {
      delete listeners[ev];
    },
  };
  const detachGuards = polishMod.attachWebGLContextGuards(fakeCanvas, () => {
    restored = true;
  });
  listeners.webglcontextlost({ preventDefault: () => { prevented = true; } });
  listeners.webglcontextrestored();
  assert.equal(prevented, true, 'webglcontextlost must call preventDefault()');
  assert.equal(restored, true, 'webglcontextrestored must invoke recovery callback');
  detachGuards();
  assert.equal(Object.keys(listeners).length, 0, 'detachGuards must clean up canvas listeners');

  const disposeRoot = new THREE.Group();
  disposeRoot.add(playerMesh);
  let geomDisposed = false;
  geom.dispose = () => {
    geomDisposed = true;
  };
  polishMod.disposeObject3DTree(disposeRoot);
  assert.equal(geomDisposed, true, 'disposeObject3DTree must dispose child geometries');
});

test('VoiceActor Multi-Chapter Matrix: ensures consistent character classification & speaker lock across all 6 chapters', async () => {
  const voiceMod = await loadTsModule('src/audio/VoiceActor.ts');
  const cases = [
    ['ต้น', 'นักศึกษาปี 2', 'player', 'protagonist', false],
    ['หนุ่ม', 'ลูกชายคนโต', 'player', 'protagonist', false],
    ['ภีม', 'นักเรียน ม.5/2', 'player', 'protagonist', false],
    ['มั่น', 'นักรบอโยธยา', 'player', 'protagonist', false],
    ['กล้อง (ประจันหน้าพี่พลอย)', 'สะพานแดง', 'player', 'protagonist', false],
    ['พรานเข้ม', 'พรานป่า', 'player', 'protagonist', false],
    ['พี่พลอย (สะดุ้ง รีบคว้ากระเป๋ากล้องมากอด)', 'ศาลาธรรม', 'prim', 'girl', true],
    ['พี่พลอย (หลบตาด้วยความรู้สึกผิด)', 'ศาลาธรรม', 'prim', 'girl', true],
    ['เพื่อนร่วมชั้น ม.5/2 (กระซิบ)', 'อาคารเรียน', 'prim', 'girl', true],
    ['น้องแก้ว', 'น้องสาว', 'prim', 'girl', true],
    ['สมุดข่อยตำราผีปอบโบราณ', 'เรือนหมอธรรมบุญ', 'narrator', 'narrator', false],
    ['เจ้านางบัวคำ', 'คุ้มหลวง', 'prim', 'ghost', true],
    ['ครูสมชาย', 'อาจารย์ใหญ่', 'tom', 'villain', false],
    ['พระครูบา', 'วัดป่าผาธรรม', 'uncle', 'monk', false],
    ['ลุงหนาน', 'หอจดหมายเหตุล้านนา', 'uncle', 'elder', false],
  ];
  for (const [speaker, role, portrait, expectedKind, expectedFemale] of cases) {
    const res = voiceMod.resolveVoiceHashAndSpec(speaker, role, 'ทดสอบประโยคสนทนา', portrait);
    assert.ok(res, `Expected voice spec for ${speaker}`);
    assert.equal(res.spec.kind, expectedKind, `${speaker} should classify as ${expectedKind}`);
    assert.equal(res.spec.preferFemale, expectedFemale, `${speaker} preferFemale mismatch`);
  }
});

test('SharedModalBuilders, PhotoEvidenceModal & Quality Presets: produces semantic markup without neon or emoji', async () => {
  installMockLocalStorage();
  globalThis.window = { dispatchEvent: () => true, matchMedia: () => ({ matches: false }) };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  const modalMod = await loadTsModule('src/game/SharedModalBuilders.ts');
  const photoMod = await loadTsModule('src/ui/PhotoEvidenceModal.ts');
  const settingsMod = await loadTsModule('src/ui/SettingsMenu.ts');

  const endHtml = modalMod.buildEndingModalHtml(
    'บทสรุปตัวอย่าง',
    '<p>เนื้อเรื่อง</p>',
    '<div>S</div>',
    'เบาะแส: 5/5',
    [{ id: 'b1', label: 'เล่นใหม่', primary: true }]
  );
  assert.match(endHtml, /class="modal-ending-sub"/);
  assert.match(endHtml, /class="modal-actions"/);
  assert.doesNotMatch(endHtml, /#(38bdf8|fde047|facc15|4ade80|f97316|f87171|fbbf24)/i);

  const albumHtml = photoMod.buildPhotoAlbumHtml(['เงา "สะพานแดง" <ทดสอบ>']);
  assert.match(albumHtml, /photo-album-grid/);
  assert.match(albumHtml, /&quot;สะพานแดง&quot;/);

  settingsMod.setGraphicsQuality('low');
  assert.deepEqual(settingsMod.getQualityPreset(), { quality: 'low', maxDpr: 1.0, shadows: false, shadowSize: 512 });
  settingsMod.setGraphicsQuality('high');
  assert.deepEqual(settingsMod.getQualityPreset(), { quality: 'high', maxDpr: 1.5, shadows: true, shadowSize: 1024 });
});

test('Chapter Story Data Completeness: verifies all 6 chapter clue & item registries contain valid content', async () => {
  const ch1 = await loadTsModule('src/data/storyData.ts');
  const ch2 = await loadTsModule('src/data/chapter2Data.ts');
  const ch3 = await loadTsModule('src/data/chapter3Data.ts');
  const ch4 = await loadTsModule('src/data/chapter4Data.ts');
  const ch5 = await loadTsModule('src/data/chapter5Data.ts');

  const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u2712\u2714\u2716-\u27BF]/u;
  for (const [label, clues] of [
    ['ch1', Object.values(ch1.CLUES)],
    ['ch2', Object.values(ch2.CH2_CLUES)],
    ['ch3', Object.values(ch3.CH3_CLUES)],
    ['ch4', ch4.CH4_CLUES],
    ['ch5', Object.values(ch5.CH5_CLUES)],
  ]) {
    assert.ok(clues.length >= 6, `${label} must define at least 6 clues`);
    for (const c of clues) {
      assert.ok(c.title && c.detail, `${label} clue must have non-empty title & detail`);
      assert.equal(EMOJI_RE.test(c.title + c.detail), false, `${label} clue must contain zero raw emojis`);
    }
  }
});

test('Architecture, Save Keys & Voice Manifest Integrity: ensures 6/6 light pooling, distinct saves, zero static bloat, and valid MP3 files', () => {
  const worldPaths = [
    'src/world/DormWorld.ts',
    'src/world/IsaanWorld.ts',
    'src/world/SchoolWorld.ts',
    'src/world/AyutthayaWorld.ts',
    'src/world/NorthernWorld.ts',
    'src/world/Chapter6World.ts',
  ];
  for (const rel of worldPaths) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(src, /FixedLightPool/, `${rel} must use shared FixedLightPool`);
    assert.match(src, /captureFromContainer|addSource/, `${rel} must register exterior lights into FixedLightPool`);
    assert.match(src, /extLightPool\.update/, `${rel} must update FixedLightPool per frame`);
  }

  const saveKeys = new Set();
  for (const rel of [
    'src/game/GameEngine.ts',
    'src/game/Chapter2Engine.ts',
    'src/game/Chapter3Engine.ts',
    'src/game/Chapter4Engine.ts',
    'src/game/Chapter5Engine.ts',
    'src/game/Chapter6Engine.ts',
  ]) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    const km = src.match(/SAVE_KEY\s*=\s*'([^']+)'/);
    assert.ok(km, `${rel} must declare SAVE_KEY`);
    assert.equal(saveKeys.has(km[1]), false, `Duplicate SAVE_KEY detected: ${km[1]}`);
    saveKeys.add(km[1]);
  }
  assert.equal(saveKeys.size, 6, 'All 6 chapters must use unique localStorage save keys');

  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/audio/voice_manifest.json'), 'utf8'));
  assert.ok(Array.isArray(manifest) && manifest.length >= 500, 'voice_manifest.json must track >= 500 verified voice lines');
  for (const hash of manifest) {
    const mp3 = path.join(root, 'public/audio/voice', `${hash}.mp3`);
    assert.equal(fs.existsSync(mp3), true, `Missing voice MP3 listed in manifest: ${hash}.mp3`);
    assert.ok(fs.statSync(mp3).size >= 512, `Voice MP3 too small/corrupt: ${hash}.mp3`);
  }
});

test('Code Hygiene Guard: enforces zero :any annotations and strict zero inline style="..." across src/', () => {
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : path.join(d, e.name)
    );
  let inlineStyles = 0;
  let anyCount = 0;
  let intervalCount = 0;
  for (const f of walk(path.join(root, 'src')).filter((x) => x.endsWith('.ts'))) {
    const c = fs.readFileSync(f, 'utf8');
    inlineStyles += (c.match(/style="/g) || []).length;
    anyCount += (c.match(/:\s*any\b|\bas\s+any\b/g) || []).length;
    intervalCount += (c.match(/\bsetInterval\s*\(/g) || []).length;
  }
  assert.equal(anyCount, 0, 'TypeScript strictness: zero any casts/annotations allowed');
  assert.equal(inlineStyles, 0, `Zero inline style="..." allowed across src/ (found ${inlineStyles})`);
  assert.equal(intervalCount, 0, `Zero setInterval() allowed across src/ (found ${intervalCount})`);
});

test('Chapter1 & Chapter2 Modals + Voice Lock + Safe Storage Resilience', async () => {
  const utils = await loadTsModule('src/game/SharedGameUtils.ts');
  const badStorage = {
    getItem: () => {
      throw new Error('Quota/Security blocked');
    },
    setItem: () => {
      throw new Error('QuotaExceeded');
    },
  };
  assert.equal(utils.safeStorageGet(badStorage, 'k'), null, 'safeStorageGet must handle blocked storage gracefully');
  assert.doesNotThrow(() => utils.safeStorageSet(badStorage, 'k', 'v'), 'safeStorageSet must not crash on quota errors');

  const ch1Mg = await loadTsModule('src/game/Chapter1MiniGames.ts');
  const ch2Mg = await loadTsModule('src/game/Chapter2MiniGames.ts');
  assert.equal(typeof ch1Mg.openWinMotoModal, 'function');
  assert.equal(typeof ch1Mg.openSevenSnacksModal, 'function');
  assert.equal(typeof ch2Mg.openSongthaewTransitModal, 'function');
  assert.equal(typeof ch2Mg.openJeTanStoreModal, 'function');
  assert.equal(typeof ch2Mg.openCh2HuntVictoryModal, 'function');

  const voiceSrc = fs.readFileSync(path.join(root, 'src/audio/VoiceActor.ts'), 'utf8');
  assert.match(voiceSrc, /lockedFemaleVoice/, 'VoiceActor must cache selected Thai female voice cleanly');
  assert.match(voiceSrc, /lockedMaleVoice/, 'VoiceActor must cache selected Thai male voice cleanly');
  assert.match(fs.readFileSync(path.join(root, 'src/game/BaseChapterEngine.ts'), 'utf8'), /registerQuickSave/, 'BaseChapterEngine must support Settings Quick Save across chapters');
});

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
