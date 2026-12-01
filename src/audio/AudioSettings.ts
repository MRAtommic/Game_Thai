export interface AudioVolumeSettings {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
  voice: number; // 0..1
}

export const AUDIO_VOLUMES_KEY = 'reuan_chan_audio_volumes_v1';

const DEFAULT_VOLUMES: AudioVolumeSettings = {
  master: 0.85,
  music: 0.8,
  sfx: 0.9,
  voice: 0.95,
};

export function clampVolume(val: number): number {
  if (!Number.isFinite(val)) return 1;
  return Math.max(0, Math.min(1, Math.round(val * 100) / 100));
}

export function getAudioVolumes(): AudioVolumeSettings {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_VOLUMES };
  try {
    const raw = localStorage.getItem(AUDIO_VOLUMES_KEY);
    if (!raw) return { ...DEFAULT_VOLUMES };
    const parsed = JSON.parse(raw) as Partial<AudioVolumeSettings>;
    return {
      master: parsed.master !== undefined ? clampVolume(parsed.master) : DEFAULT_VOLUMES.master,
      music: parsed.music !== undefined ? clampVolume(parsed.music) : DEFAULT_VOLUMES.music,
      sfx: parsed.sfx !== undefined ? clampVolume(parsed.sfx) : DEFAULT_VOLUMES.sfx,
      voice: parsed.voice !== undefined ? clampVolume(parsed.voice) : DEFAULT_VOLUMES.voice,
    };
  } catch {
    return { ...DEFAULT_VOLUMES };
  }
}

export function setAudioVolumes(next: Partial<AudioVolumeSettings>): AudioVolumeSettings {
  const cur = getAudioVolumes();
  const merged: AudioVolumeSettings = {
    master: next.master !== undefined ? clampVolume(next.master) : cur.master,
    music: next.music !== undefined ? clampVolume(next.music) : cur.music,
    sfx: next.sfx !== undefined ? clampVolume(next.sfx) : cur.sfx,
    voice: next.voice !== undefined ? clampVolume(next.voice) : cur.voice,
  };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(AUDIO_VOLUMES_KEY, JSON.stringify(merged));
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reuan-volumes-changed', { detail: merged }));
  }
  return merged;
}

export function computeEffectiveChannelGain(
  volumes: AudioVolumeSettings,
  channel: 'sfx' | 'music' | 'voice',
  muted = false
): number {
  if (muted) return 0;
  const ch = channel === 'sfx' ? volumes.sfx : channel === 'music' ? volumes.music : volumes.voice;
  return clampVolume(volumes.master * ch);
}
