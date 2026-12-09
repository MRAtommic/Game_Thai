import { computeEffectiveChannelGain, getAudioVolumes } from './AudioSettings';

/**
 * Natural Thai & Isaan Voice Acting Engine
 * Prioritizes high-quality Neural/Natural OS & Browser voices (Google ไทย, Microsoft Natural, Apple Kanya),
 * keeps pitch near 1.0 to avoid robotic distortion, normalizes numbers/symbols to natural spoken Thai,
 * and adds subtle spatial resonance only for spirit encounters.
 */

export type VoiceBusProvider = () => { ctx: AudioContext; destination: AudioNode } | null;
export type VoiceDuckListener = (speaking: boolean) => void;
let sharedVoiceBusProvider: VoiceBusProvider | null = null;
let voiceDuckListener: VoiceDuckListener | null = null;

export function bindVoiceAudioBus(provider: VoiceBusProvider): void {
  sharedVoiceBusProvider = provider;
}

export function bindVoiceDuckListener(listener: VoiceDuckListener): void {
  voiceDuckListener = listener;
}

function notifyVoiceDuck(speaking: boolean): void {
  voiceDuckListener?.(speaking);
}

export type VoiceProfileKind =
  | 'protagonist'
  | 'girl'
  | 'mother'
  | 'elder'
  | 'monk'
  | 'villain'
  | 'ghost'
  | 'narrator';

interface VoiceSpec {
  kind: VoiceProfileKind;
  preferFemale: boolean;
  basePitch: number;
  baseRate: number;
  volume: number;
}

let activeSerial = 0;
let cachedVoices: SpeechSynthesisVoice[] = [];
let ghostAudioCtx: AudioContext | null = null;
let voiceManifest: Set<string> | null = null;
const voiceBuffers = new Map<string, AudioBuffer>();
let activeVoiceSource: AudioBufferSourceNode | null = null;
let activeVoiceGain: GainNode | null = null;
const VOICE_MUTE_KEY = 'reuan_chan_voice_muted';
if (typeof localStorage !== 'undefined' && localStorage.getItem(VOICE_MUTE_KEY) === null) {
  localStorage.setItem(VOICE_MUTE_KEY, '0');
}
let voiceMuted = typeof localStorage !== 'undefined' && localStorage.getItem(VOICE_MUTE_KEY) === '1';

export function isVoiceMuted(): boolean {
  return voiceMuted;
}

export function setVoiceMuted(muted: boolean): void {
  voiceMuted = muted;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(VOICE_MUTE_KEY, muted ? '1' : '0');
  }
  if (muted) stopVoiceActing();
  const btn = typeof document !== 'undefined' ? document.getElementById('btn-voice') : null;
  const span = btn?.querySelector('span');
  if (span) span.textContent = muted ? 'พากย์: ปิด' : 'พากย์: เปิด';
  btn?.classList.toggle('muted', muted);
}

export function bindVoiceToggleButton(): void {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('btn-voice');
  if (!btn || btn.dataset.boundVoice) return;
  btn.dataset.boundVoice = '1';
  setVoiceMuted(voiceMuted);
  btn.addEventListener('click', () => {
    setVoiceMuted(!voiceMuted);
  });
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) cachedVoices = list;
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    refreshVoices();
  };
}

const FEMALE_HINTS = ['premwadee', 'kanya', 'narisa', 'achara', 'female', 'woman', 'google ไทย'];
const MALE_HINTS = ['niwat', 'pattara', 'sarawut', 'male', 'man'];
const LIVING_FEMALE_KINDS: VoiceProfileKind[] = ['girl', 'mother'];
const speakerKindLock = new Map<string, VoiceProfileKind>();

function isMaleVoice(v: SpeechSynthesisVoice | null): boolean {
  if (!v) return false;
  const n = v.name.toLowerCase();
  return MALE_HINTS.some((h) => n.includes(h));
}

function isFemaleVoice(v: SpeechSynthesisVoice | null): boolean {
  if (!v) return false;
  const n = v.name.toLowerCase();
  if (isMaleVoice(v)) return false;
  return FEMALE_HINTS.some((h) => n.includes(h)) || n.includes('google');
}

function scoreThaiVoice(v: SpeechSynthesisVoice, preferFemale: boolean): number {
  const n = v.name.toLowerCase();
  let score = 0;
  // Strongly prefer modern neural/natural voices
  if (n.includes('natural')) score += 60;
  if (n.includes('online')) score += 20;
  if (n.includes('google')) score += 45;
  if (n.includes('premwadee') || n.includes('niwat')) score += 40;
  if (n.includes('kanya') || n.includes('narisa')) score += 35;
  if (n.includes('pattara')) score -= 18; // Prefer Niwat over legacy Pattara when both exist
  if (!v.localService) score += 15;

  const isFem = isFemaleVoice(v);
  const isMal = isMaleVoice(v);
  if (preferFemale) {
    if (isFem) score += 140;
    if (isMal) score -= 220;
  } else {
    if (isMal) score += 140;
    if (isFem) score -= 120;
  }
  return score;
}

let lockedFemaleVoice: SpeechSynthesisVoice | null = null;
let lockedMaleVoice: SpeechSynthesisVoice | null = null;

function pickThaiVoice(preferFemale: boolean): SpeechSynthesisVoice | null {
  const cached = preferFemale ? lockedFemaleVoice : lockedMaleVoice;
  const voices = refreshVoices();
  if (cached && voices.some((v) => v.name === cached.name && v.lang === cached.lang)) {
    return cached;
  }
  const thai = voices.filter((v) => v.lang.toLowerCase().startsWith('th'));
  if (thai.length === 0) return null;
  const ranked = [...thai].sort((a, b) => scoreThaiVoice(b, preferFemale) - scoreThaiVoice(a, preferFemale));
  const chosen = ranked[0];
  if (preferFemale) lockedFemaleVoice = chosen;
  else lockedMaleVoice = chosen;
  return chosen;
}

function profileForKind(kind: VoiceProfileKind): VoiceSpec {
  switch (kind) {
    case 'ghost':
      return { kind: 'ghost', preferFemale: true, basePitch: 0.94, baseRate: 0.89, volume: 0.84 };
    case 'monk':
      return { kind: 'monk', preferFemale: false, basePitch: 0.95, baseRate: 0.91, volume: 0.88 };
    case 'girl':
      return { kind: 'girl', preferFemale: true, basePitch: 1.06, baseRate: 1.02, volume: 0.88 };
    case 'mother':
      return { kind: 'mother', preferFemale: true, basePitch: 1.01, baseRate: 0.97, volume: 0.88 };
    case 'villain':
      return { kind: 'villain', preferFemale: false, basePitch: 0.95, baseRate: 1.0, volume: 0.88 };
    case 'elder':
      return { kind: 'elder', preferFemale: false, basePitch: 0.94, baseRate: 0.94, volume: 0.88 };
    case 'narrator':
      return { kind: 'narrator', preferFemale: false, basePitch: 0.98, baseRate: 0.96, volume: 0.85 };
    case 'protagonist':
    default:
      return { kind: 'protagonist', preferFemale: false, basePitch: 1.0, baseRate: 1.0, volume: 0.88 };
  }
}

function classifyCharacter(speaker: string, role: string, portrait: string): VoiceSpec {
  // Classify strictly on base speaker identity (ignore parenthetical action descriptions like "(จี้ถามครูวิไล)" or "(กระซิบเตือน)")
  const baseSpeaker = speaker.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const baseRole = role.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const s = baseSpeaker.toLowerCase();
  const r = baseRole.toLowerCase();

  const lockKey = `${portrait === 'player' ? 'player' : s}`;
  if (lockKey && speakerKindLock.has(lockKey)) {
    return profileForKind(speakerKindLock.get(lockKey)!);
  }

  let kind: VoiceProfileKind = 'protagonist';

  // 1. Male protagonists first (never overridden by role keywords like "ป้ายรถเมล์", "ยามวิกาล", "ประตูผี", "ครูวิไล")
  if (
    portrait === 'player' ||
    /^(ต้น|หนุ่ม|ภีม|มั่น|เหนือ|กล้อง|พรานเข้ม)\b/.test(s)
  ) {
    kind = 'protagonist';
  } else if (
    // 2. Supernatural female spirits / ghosts (must come before living characters, scoped cleanly to speaker/spirit only)
    !s.startsWith('สมุดข่อย') &&
    (/^(ผี|วิญญาณ|เงาหญิง|เงาข้างหน้าต่าง|สมุดบันทึกของพริม)/.test(s) ||
      s.includes('เจ้านาง') ||
      s.includes('ตะเคียน') ||
      s.includes('กระสือ') ||
      s.includes('ผีปอบ') ||
      s.includes('นางรำ') ||
      s.includes('แม่พริม') ||
      s === 'พริม' ||
      s.includes('ดาวประกาย'))
  ) {
    kind = 'ghost';
  } else if (
    // 3. Monks (avoid matching "พระนคร" / "พระยา" / "พระอุโบสถ" objects)
    /^(หลวงพี่|หลวงตา|พระครู|พระอาจารย์|พระภิกษุ)/.test(s)
  ) {
    kind = 'monk';
  } else if (
    // 4. Explicit narrators, objects, audio recordings, public announcements
    /^(บันทึก|จารึก|บอร์ด|แฟ้ม|โต๊ะ|สมุดข่อย|ใบเสร็จ|กล้อง|คลิปเสียง|เสียงจาก|เสียงประตู|เสียงระฆัง|เสียงก้อง|เสียงกรีด|โฆษก|รุ่งเช้า|รุ่งสาง|พิธี)/.test(
      s
    )
  ) {
    kind = s.includes('เสียงผู้หญิง') ? 'mother' : 'narrator';
  } else if (
    // 5. Explicitly named male elders, uncles, guards, practitioners
    /^(ลุง|ตาชม|ปู่|ดาบ|ขุน|หมอธรรม|หมออนามัย|น้าเขียว|แปะ|ช่าง|เฮีย|พี่เบิร์ด|พี่สมชาย|พนักงาน 24-seven|ชาวบ้านเลี้ยงไก่)/.test(
      s
    ) ||
    s.includes('ปู่หนาน') ||
    s.includes('ผู้โดยสาร')
  ) {
    kind = 'elder';
  } else if (
    // 6. Male antagonists / bosses
    /^(พี่ต้อม|เสี่ย|ไอ้ก้อง|ก้อง|ครูสมชาย|เสือคำ|พระยา|โจร|หัวหน้ากลุ่มเด็กช่าง|บ่าวไอ้มิ่ง)/.test(s) ||
    portrait === 'tom'
  ) {
    kind = 'villain';
  } else if (
    // 7. Living girls & young women (น้องแก้ว, พี่พลอย, มินต์, อีคำ, สาวโรงสี, etc.)
    s.includes('น้องแก้ว') ||
    s.includes('อีหล่า') ||
    s.includes('มินต์') ||
    s.includes('พี่พลอย') ||
    s.includes('อีคำ') ||
    s.includes('เด็กสาว') ||
    s.includes('เพื่อนร่วมชั้น') ||
    speaker.toLowerCase().includes('สาวโรงสี')
  ) {
    kind = 'girl';
  } else if (
    // 8. Mothers, aunties, elders female, female teachers & clinic nurse
    /^(แม่|ป้า|ยาย|ครูวิไล|พยาบาล|คุณหญิง|แม่หญิง)/.test(s) ||
    s.includes('พุดซ้อน') ||
    s.includes('แม่ค้า') ||
    portrait === 'vendor'
  ) {
    kind = 'mother';
  } else if (portrait === 'prim') {
    kind = 'ghost';
  } else if (portrait === 'uncle') {
    kind = 'elder';
  } else if (r.includes('ครู') && s.includes('วิไล')) {
    kind = 'mother';
  } else if (portrait === 'narrator') {
    kind = 'narrator';
  }

  if (lockKey && s.length > 0 && !s.startsWith('เสียง') && !s.startsWith('กล้อง')) {
    speakerKindLock.set(lockKey, kind);
  }
  return profileForKind(kind);
}

function cleanDialogueForSpeech(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/฿/g, ' บาท ')
    .replace(/LED/gi, 'แอลอีดี')
    .replace(/24-Seven/gi, 'ทเวนตี้โฟร์เซเว่น')
    .replace(/SD Card/gi, 'เอสดีการ์ด')
    .replace(/\.\.\./g, ', ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/["“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getVoiceAudioCtx(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!ghostAudioCtx) ghostAudioCtx = new Ctx();
    if (ghostAudioCtx.state === 'suspended') {
      void ghostAudioCtx.resume();
    }
    return ghostAudioCtx;
  } catch {
    return null;
  }
}

let voiceManifestPromise: Promise<void> | null = null;

function ensureVoiceManifest(): Promise<void> {
  if (voiceManifest) return Promise.resolve();
  if (voiceManifestPromise) return voiceManifestPromise;
  if (typeof fetch === 'undefined') return Promise.resolve();
  voiceManifestPromise = fetch('./audio/voice_manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((arr) => {
      if (Array.isArray(arr)) {
        voiceManifest = new Set(arr.filter((x): x is string => typeof x === 'string'));
      }
    })
    .catch(() => {
      // Optional voice pack; fallback to Web Speech if unavailable
    });
  return voiceManifestPromise;
}

if (typeof window !== 'undefined') {
  void ensureVoiceManifest();
}

function fnv1a32(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function resolveVoiceHashAndSpec(
  speaker: string,
  role: string,
  text: string,
  portrait = 'narrator'
): { hash: string; spoken: string; spec: VoiceSpec } | null {
  const spoken = cleanDialogueForSpeech(text);
  if (!spoken) return null;
  const spec = classifyCharacter(speaker, role, portrait);
  return {
    hash: fnv1a32(`${spec.kind}|${spoken}`),
    spoken,
    spec,
  };
}

function getVoiceOutputTarget(): { ctx: AudioContext; destination: AudioNode; includesBusGain: boolean } | null {
  const shared = sharedVoiceBusProvider?.();
  if (shared) {
    if (shared.ctx.state === 'suspended') {
      void shared.ctx.resume();
    }
    return { ctx: shared.ctx, destination: shared.destination, includesBusGain: true };
  }
  const fallback = getVoiceAudioCtx();
  if (!fallback) return null;
  return { ctx: fallback, destination: fallback.destination, includesBusGain: false };
}

function playGhostEchoShimmer(): void {
  const target = getVoiceOutputTarget();
  if (!target) return;
  const { ctx, destination, includesBusGain } = target;
  const effVol = includesBusGain ? 1 : computeEffectiveChannelGain(getAudioVolumes(), 'voice', voiceMuted);
  if (effVol <= 0) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(155, now + 0.85);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035 * effVol, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(now);
    osc.stop(now + 0.95);
  } catch {
    // Ignore audio context restriction before gesture
  }
}

async function playVoicePackLine(hash: string, spec: VoiceSpec, serial: number): Promise<boolean> {
  const target = getVoiceOutputTarget();
  if (!target) return false;
  const { ctx, destination, includesBusGain } = target;
  const effVol = includesBusGain ? 1 : computeEffectiveChannelGain(getAudioVolumes(), 'voice', voiceMuted);
  if (effVol <= 0) return true;
  try {
    let buf = voiceBuffers.get(hash);
    if (!buf) {
      const res = await fetch(`./audio/voice/${hash}.mp3`);
      if (!res.ok) return false;
      const arr = await res.arrayBuffer();
      buf = await ctx.decodeAudioData(arr);
      voiceBuffers.set(hash, buf);
    }
    if (serial !== activeSerial || voiceMuted) return true;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    // Level MP3 playback softly so WebAudio compressor doesn't overpower Web Speech fallback lines
    gain.gain.value = Math.min(0.8, spec.volume * 0.68 * effVol);
    src.connect(gain);
    gain.connect(destination);

    if (spec.kind === 'ghost') {
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.16;
      const echoGain = ctx.createGain();
      echoGain.gain.value = 0.2 * effVol;
      src.connect(delay);
      delay.connect(echoGain);
      echoGain.connect(destination);
    }

    activeVoiceSource = src;
    activeVoiceGain = gain;
    notifyVoiceDuck(true);
    src.onended = () => {
      if (activeVoiceSource === src) {
        activeVoiceSource = null;
        activeVoiceGain = null;
      }
      if (serial === activeSerial) {
        notifyVoiceDuck(false);
      }
    };
    src.start();
    return true;
  } catch {
    return false;
  }
}

export function stopVoiceActing(): void {
  activeSerial++;
  notifyVoiceDuck(false);
  if (activeVoiceSource) {
    try {
      activeVoiceSource.stop();
    } catch {
      // Ignore if already stopped
    }
    activeVoiceSource = null;
  }
  if (activeVoiceGain) {
    try {
      activeVoiceGain.disconnect();
    } catch {
      // Ignore
    }
    activeVoiceGain = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function findSameGenderManifestHash(spec: VoiceSpec, candidates: string[]): string | null {
  if (!voiceManifest || voiceManifest.size === 0) return null;
  // Never cross-fallback living characters into ghost/monk/narrator voices (prevents jarring voice swaps e.g. พี่พลอย -> ghost)
  const allowedKinds: VoiceProfileKind[] =
    spec.kind === 'girl' || spec.kind === 'mother'
      ? [spec.kind, ...LIVING_FEMALE_KINDS.filter((k) => k !== spec.kind)]
      : spec.kind === 'ghost'
        ? ['ghost']
        : spec.kind === 'protagonist'
          ? ['protagonist']
          : spec.kind === 'monk'
            ? ['monk']
            : spec.kind === 'elder'
              ? ['elder', 'narrator']
              : spec.kind === 'villain'
                ? ['villain', 'protagonist']
                : ['narrator'];
  for (const raw of candidates) {
    if (!raw) continue;
    for (const k of allowedKinds) {
      const h = fnv1a32(`${k}|${raw}`);
      if (voiceManifest.has(h)) return h;
    }
  }
  return null;
}

export function speakDialogueLine(
  speaker: string,
  role: string,
  text: string,
  portrait = 'narrator',
  muted = false,
  rawCanonicalText?: string
): void {
  stopVoiceActing();
  if (muted || voiceMuted) return;
  if (typeof window === 'undefined') return;

  const spoken = cleanDialogueForSpeech(text);
  const rawSpoken = rawCanonicalText ? cleanDialogueForSpeech(rawCanonicalText) : '';
  if (!spoken && !rawSpoken) return;

  const serial = activeSerial;
  const spec = classifyCharacter(speaker, role, portrait);

  const runPlayback = () => {
    if (serial !== activeSerial || voiceMuted) return;
    if (spec.kind === 'ghost') {
      playGhostEchoShimmer();
    }

    const matchedHash = findSameGenderManifestHash(spec, [rawSpoken, spoken]);
    if (matchedHash) {
      void playVoicePackLine(matchedHash, spec, serial).then((played) => {
        if (!played && serial === activeSerial && !voiceMuted) {
          speakWithBrowserTts(spoken || rawSpoken, text, spec, serial);
        }
      });
      return;
    }

    if (!('speechSynthesis' in window)) return;
    if (refreshVoices().length === 0) {
      window.setTimeout(() => {
        if (serial === activeSerial && !voiceMuted) {
          speakWithBrowserTts(spoken || rawSpoken, text, spec, serial);
        }
      }, 90);
      return;
    }
    speakWithBrowserTts(spoken || rawSpoken, text, spec, serial);
  };

  if (voiceManifest) {
    runPlayback();
  } else {
    void Promise.race([
      ensureVoiceManifest(),
      new Promise<void>((res) => window.setTimeout(res, 220)),
    ]).then(runPlayback);
  }
}

function speakWithBrowserTts(spoken: string, text: string, spec: VoiceSpec, serial: number): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const voice = pickThaiVoice(spec.preferFemale);

  // Speak smoothly as a single natural utterance with subtle emotional pitch/rate shifts
  const utt = new SpeechSynthesisUtterance(spoken);
  utt.lang = 'th-TH';
  if (voice) utt.voice = voice;

  let pitch = spec.basePitch;
  let rate = spec.baseRate;
  if (/!|เฮ้ย|หา\?!|กรี๊ด|ระวัง/.test(text)) {
    pitch += 0.04;
    rate += 0.04;
  } else if (/\.\.\.|ถอนหายใจ|ขอโทษ|เสียชีวิต|หลอน/.test(text)) {
    pitch -= 0.02;
    rate -= 0.04;
  }

  const gotMaleVoice = isMaleVoice(voice);
  const gotFemaleVoice = isFemaleVoice(voice);
  if (!spec.preferFemale && !gotMaleVoice) {
    // Only female TTS available (e.g. Chrome Google ไทย): gently lower pitch for male roles
    utt.pitch = spec.kind === 'elder' || spec.kind === 'monk' ? 0.78 : 0.84;
  } else if (spec.preferFemale && gotMaleVoice) {
    // Only male SAPI voice available offline (e.g. Microsoft Pattara): gently raise pitch cleanly for female roles
    utt.pitch = spec.kind === 'girl' ? 1.28 : 1.20;
  } else if (gotFemaleVoice && spec.kind === 'girl') {
    utt.pitch = 1.08;
  } else {
    utt.pitch = Math.max(0.84, Math.min(1.14, pitch));
  }
  utt.rate = Math.max(0.86, Math.min(1.08, rate));
  const scaledVol = computeEffectiveChannelGain(getAudioVolumes(), 'voice', voiceMuted);
  if (scaledVol <= 0) return;
  utt.volume = Math.max(0.08, Math.min(1, spec.volume * 0.98 * scaledVol));
  utt.onstart = () => {
    if (serial === activeSerial) notifyVoiceDuck(true);
  };
  utt.onend = () => {
    if (serial === activeSerial) notifyVoiceDuck(false);
  };
  utt.onerror = () => {
    if (serial === activeSerial) {
      activeSerial++;
      notifyVoiceDuck(false);
    }
  };
  window.speechSynthesis.speak(utt);
}
