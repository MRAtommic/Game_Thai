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
let voiceManifestLoading = false;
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

const FEMALE_HINTS = ['premwadee', 'kanya', 'narisa', 'achara', 'female', 'woman'];
const MALE_HINTS = ['niwat', 'pattara', 'sarawut', 'male', 'man'];

function isMaleVoice(v: SpeechSynthesisVoice | null): boolean {
  if (!v) return false;
  const n = v.name.toLowerCase();
  return MALE_HINTS.some((h) => n.includes(h));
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

  const isFem = FEMALE_HINTS.some((h) => n.includes(h));
  const isMal = MALE_HINTS.some((h) => n.includes(h));
  if (preferFemale) {
    if (isFem) score += 90;
    if (isMal) score -= 90;
  } else {
    if (isMal) score += 90;
    if (isFem) score -= 90;
  }
  return score;
}

function pickThaiVoice(preferFemale: boolean): SpeechSynthesisVoice | null {
  const voices = refreshVoices();
  const thai = voices.filter((v) => v.lang.toLowerCase().startsWith('th'));
  if (thai.length === 0) return null;
  return [...thai].sort((a, b) => scoreThaiVoice(b, preferFemale) - scoreThaiVoice(a, preferFemale))[0];
}

function classifyCharacter(speaker: string, role: string, portrait: string): VoiceSpec {
  const s = `${speaker} ${role}`.toLowerCase();
  // Keep pitch close to 1.0 (0.94 .. 1.07) so neural/OS voices stay natural and never sound metallic/robotic!
  if (
    portrait === 'prim' ||
    s.includes('ผี') ||
    s.includes('วิญญาณ') ||
    s.includes('ตะเคียน') ||
    s.includes('กระสือ') ||
    s.includes('พริม') ||
    s.includes('กระซิบ')
  ) {
    return { kind: 'ghost', preferFemale: true, basePitch: 0.93, baseRate: 0.87, volume: 0.9 };
  }
  if (s.includes('หลวงพี่') || s.includes('หลวงตา') || s.includes('พระ')) {
    return { kind: 'monk', preferFemale: false, basePitch: 0.95, baseRate: 0.91, volume: 0.94 };
  }
  if (
    s.includes('น้องแก้ว') ||
    s.includes('อีหล่า') ||
    s.includes('มินต์') ||
    s.includes('พนักงาน') ||
    s.includes('เด็กสาว')
  ) {
    return { kind: 'girl', preferFemale: true, basePitch: 1.07, baseRate: 1.03, volume: 0.94 };
  }
  if (
    portrait === 'vendor' ||
    s.includes('แม่') ||
    s.includes('ป้า') ||
    s.includes('ยาย') ||
    s.includes('พุดซ้อน') ||
    s.includes('ครูวิไล')
  ) {
    return { kind: 'mother', preferFemale: true, basePitch: 1.02, baseRate: 0.97, volume: 0.94 };
  }
  if (
    s.includes('พี่ต้อม') ||
    s.includes('เสี่ย') ||
    s.includes('ก้อง') ||
    s.includes('สมชาย') ||
    s.includes('เฮียตี๋') ||
    s.includes('เสือคำ') ||
    s.includes('โจร')
  ) {
    return { kind: 'villain', preferFemale: false, basePitch: 0.95, baseRate: 1.01, volume: 0.95 };
  }
  if (
    portrait === 'uncle' ||
    s.includes('ลุง') ||
    s.includes('ตาชม') ||
    s.includes('ขุนราม') ||
    s.includes('ช่าง') ||
    s.includes('ดาบ') ||
    s.includes('ยาม')
  ) {
    return { kind: 'elder', preferFemale: false, basePitch: 0.94, baseRate: 0.94, volume: 0.95 };
  }
  if (portrait === 'narrator' || s.includes('บันทึก') || s.includes('จารึก') || s.includes('คลิป')) {
    return { kind: 'narrator', preferFemale: false, basePitch: 0.98, baseRate: 0.96, volume: 0.9 };
  }
  return { kind: 'protagonist', preferFemale: false, basePitch: 1.0, baseRate: 1.01, volume: 0.95 };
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

function ensureVoiceManifest(): void {
  if (voiceManifest || voiceManifestLoading || typeof fetch === 'undefined') return;
  voiceManifestLoading = true;
  void fetch('./audio/voice_manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((arr) => {
      if (Array.isArray(arr)) {
        voiceManifest = new Set(arr.filter((x): x is string => typeof x === 'string'));
      }
    })
    .catch(() => {
      // Optional voice pack; fallback to Web Speech if unavailable
    })
    .finally(() => {
      voiceManifestLoading = false;
    });
}

if (typeof window !== 'undefined') {
  ensureVoiceManifest();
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
    gain.gain.value = Math.min(1, spec.volume * 1.05 * effVol);
    src.connect(gain);
    gain.connect(destination);

    if (spec.kind === 'ghost') {
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.16;
      const echoGain = ctx.createGain();
      echoGain.gain.value = 0.28 * effVol;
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

export function speakDialogueLine(
  speaker: string,
  role: string,
  text: string,
  portrait = 'narrator',
  muted = false
): void {
  stopVoiceActing();
  if (muted || voiceMuted) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  const spoken = cleanDialogueForSpeech(text);
  if (!spoken) return;

  const serial = activeSerial;
  const spec = classifyCharacter(speaker, role, portrait);
  ensureVoiceManifest();

  if (spec.kind === 'ghost') {
    playGhostEchoShimmer();
  }

  const voiceHash = fnv1a32(`${spec.kind}|${spoken}`);
  if (voiceManifest?.has(voiceHash)) {
    void playVoicePackLine(voiceHash, spec, serial).then((played) => {
      if (!played && serial === activeSerial && !voiceMuted) {
        speakWithBrowserTts(spoken, text, spec, serial);
      }
    });
    return;
  }

  speakWithBrowserTts(spoken, text, spec, serial);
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
    rate += 0.05;
  } else if (/\.\.\.|ถอนหายใจ|ขอโทษ|เสียชีวิต|หลอน/.test(text)) {
    pitch -= 0.02;
    rate -= 0.05;
  }

  // If browser has no male Thai voice (e.g. Android/Chrome female-only Google voice), lower pitch for male characters
  const isGoogleVoice = Boolean(voice && voice.name.toLowerCase().includes('google'));
  const gotMaleVoice = isMaleVoice(voice);
  if (!spec.preferFemale && !gotMaleVoice) {
    utt.pitch = spec.kind === 'elder' || spec.kind === 'monk' ? 0.78 : 0.84;
  } else if (isGoogleVoice) {
    utt.pitch = spec.kind === 'girl' ? 1.1 : 1.0;
  } else {
    utt.pitch = Math.max(0.84, Math.min(1.14, pitch));
  }
  utt.rate = Math.max(0.85, Math.min(1.1, rate));
  const scaledVol = computeEffectiveChannelGain(getAudioVolumes(), 'voice', voiceMuted);
  if (scaledVol <= 0) return;
  utt.volume = Math.max(0.05, Math.min(1, spec.volume * scaledVol));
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
