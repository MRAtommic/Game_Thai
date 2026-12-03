/**
 * Optional Real Audio Pack Loader (.mp3 / .ogg / .wav)
 * Drop real sound pack files into `public/audio/` and map them in `public/audio/manifest.json`.
 * Whenever a mapped file is present, SoundEngine plays the natural recording instead of synth fallback.
 */

export type SfxPackSlot =
  | 'footstep_concrete'
  | 'footstep_wood'
  | 'footstep_wet'
  | 'switch_click'
  | 'ui_click'
  | 'door_creak'
  | 'thunder'
  | 'scare'
  | 'heartbeat'
  | 'dog_howl'
  | 'palanquin_drum'
  | 'temple_bell'
  | 'pickup'
  | 'camera_shutter'
  | 'bicycle_bell'
  | 'shotgun_blast'
  | 'shotgun_reload'
  | 'phee_pop_growl';

export type AmbiencePackSlot = 'rain_loop' | 'wind_loop' | 'forest_night';
export type BgmPackSlot = 'lanna_ambient' | 'lanna_temple' | 'lanna_chase' | 'isaan_village' | 'school_ambience' | 'ayutthaya_river';

export interface AudioPackManifest {
  sfx?: Partial<Record<SfxPackSlot, string>>;
  ambience?: Partial<Record<AmbiencePackSlot, string>>;
  bgm?: Partial<Record<BgmPackSlot, string>>;
}

export class SoundPackLoader {
  private ctx: AudioContext | null = null;
  private sfxDest: AudioNode | null = null;
  private musicDest: AudioNode | null = null;

  private manifest: AudioPackManifest = {};
  private manifestLoaded = false;
  private buffers = new Map<string, AudioBuffer | null>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();

  private activeLoops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();
  private currentBgmUrl: string | null = null;

  public attach(ctx: AudioContext, sfxDest: AudioNode, musicDest: AudioNode): void {
    this.ctx = ctx;
    this.sfxDest = sfxDest;
    this.musicDest = musicDest;
    if (!this.manifestLoaded) {
      this.manifestLoaded = true;
      void this.fetchManifest();
    }
  }

  private async fetchManifest(): Promise<void> {
    try {
      const res = await fetch('./audio/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const json = (await res.json()) as AudioPackManifest;
      if (!json || typeof json !== 'object') return;
      this.manifest = json;
      // Preload mapped SFX and loops cleanly in background
      Object.values(json.sfx ?? {}).forEach((u) => { if (u) void this.loadBuffer(u); });
      Object.values(json.ambience ?? {}).forEach((u) => { if (u) void this.loadBuffer(u); });
      Object.values(json.bgm ?? {}).forEach((u) => { if (u) void this.loadBuffer(u); });
    } catch {
      // Optional pack manifest; stay silent if absent
    }
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx || !url) return null;
    if (this.buffers.has(url)) return this.buffers.get(url) ?? null;
    const inflight = this.loading.get(url);
    if (inflight) return inflight;

    const job = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          this.buffers.set(url, null);
          return null;
        }
        const arr = await res.arrayBuffer();
        const decoded = await this.ctx!.decodeAudioData(arr);
        this.buffers.set(url, decoded);
        return decoded;
      } catch {
        this.buffers.set(url, null);
        return null;
      } finally {
        this.loading.delete(url);
      }
    })();

    this.loading.set(url, job);
    return job;
  }

  /** Plays a real SFX sample if mapped & loaded; returns true when played (skip synth fallback). */
  public playSfx(slot: SfxPackSlot, volume = 0.85, pitchJitter = 0.04, destOverride?: AudioNode): boolean {
    const dest = destOverride ?? this.sfxDest;
    if (!this.ctx || !dest) return false;
    const url = this.manifest.sfx?.[slot];
    if (!url) return false;
    const buf = this.buffers.get(url);
    if (!buf) {
      void this.loadBuffer(url);
      return false;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (pitchJitter > 0) {
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
    }
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(dest);
    src.start();
    return true;
  }

  /** Crossfades a looping ambience track if mapped & loaded; returns true when active. */
  public updateAmbienceLoop(slot: AmbiencePackSlot, targetGain: number): boolean {
    if (!this.ctx || !this.sfxDest) return false;
    const url = this.manifest.ambience?.[slot];
    if (!url) return false;
    const buf = this.buffers.get(url);
    if (!buf) {
      void this.loadBuffer(url);
      return false;
    }
    let handle = this.activeLoops.get(`amb:${slot}`);
    if (!handle) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      // Warm lowpass filter tames harsh high-frequency hiss/cicada static in ambient loops
      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = slot === 'wind_loop' ? 620 : 1450;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(warmth);
      warmth.connect(gain);
      gain.connect(this.sfxDest);
      src.start();
      handle = { src, gain };
      this.activeLoops.set(`amb:${slot}`, handle);
    }
    handle.gain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.45);
    return true;
  }

  /** Crossfades a looping regional BGM file if mapped & loaded; returns true when playing real audio. */
  public updateBgmLoop(slot: BgmPackSlot | null, volume = 0.55): boolean {
    if (!this.ctx || !this.musicDest) return false;
    const url = slot ? this.manifest.bgm?.[slot] : undefined;
    if (!url) {
      this.currentBgmUrl = null;
      this.fadeOutOtherBgms(null);
      return false;
    }
    const buf = this.buffers.get(url);
    if (!buf) {
      void this.loadBuffer(url);
      this.currentBgmUrl = null;
      this.fadeOutOtherBgms(null);
      return false;
    }
    if (this.currentBgmUrl !== url) {
      this.currentBgmUrl = url;
    }
    const key = `bgm:${url}`;
    let handle = this.activeLoops.get(key);
    if (!handle) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.musicDest);
      src.start();
      handle = { src, gain };
      this.activeLoops.set(key, handle);
    }
    handle.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.5);
    this.fadeOutOtherBgms(key);
    return true;
  }

  private stopAndDeleteLoop(key: string): void {
    const handle = this.activeLoops.get(key);
    if (!handle) return;
    try {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        handle.gain.gain.cancelScheduledValues(now);
        handle.gain.gain.setValueAtTime(0, now);
      }
      handle.src.stop();
      handle.src.disconnect();
      handle.gain.disconnect();
    } catch {
      // Ignore if AudioBufferSourceNode already stopped
    }
    this.activeLoops.delete(key);
  }

  public stopAllBgm(immediate = true): void {
    this.currentBgmUrl = null;
    for (const k of Array.from(this.activeLoops.keys())) {
      if (k.startsWith('bgm:')) {
        if (immediate) {
          this.stopAndDeleteLoop(k);
        } else if (this.ctx) {
          const h = this.activeLoops.get(k);
          h?.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
        }
      }
    }
  }

  public stopAllLoops(): void {
    this.currentBgmUrl = null;
    for (const k of Array.from(this.activeLoops.keys())) {
      this.stopAndDeleteLoop(k);
    }
  }

  private fadeOutOtherBgms(keepKey: string | null): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [k, handle] of Array.from(this.activeLoops.entries())) {
      if (k.startsWith('bgm:') && k !== keepKey) {
        handle.gain.gain.setTargetAtTime(0, now, 0.25);
        if (keepKey === null) {
          this.stopAndDeleteLoop(k);
        }
      }
    }
  }
}
