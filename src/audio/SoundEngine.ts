import { TimePeriod, WeatherType } from '../types';
import { AudioVolumeSettings, computeEffectiveChannelGain, getAudioVolumes } from './AudioSettings';
import { SoundPackLoader } from './SoundPackLoader';
import { bindVoiceDuckListener } from './VoiceActor';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private finalOutGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private voiceDucking = false;
  private ghostSpatialPanner: StereoPannerNode | null = null;
  private volumes: AudioVolumeSettings = getAudioVolumes();
  private pack = new SoundPackLoader();
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private stepNoiseBuf: AudioBuffer | null = null;
  private lastFootstepCtxTime = -1;
  private muted = typeof localStorage !== 'undefined' && localStorage.getItem('reuan_chan_sound_muted') === '1';
  private musicEnabled = typeof localStorage === 'undefined' || localStorage.getItem('reuan_chan_music_muted') !== '1';
  private initialized = false;
  private ayutthayaMusicTimer = 0.25;
  private ayutthayaMusicStep = 0;
  private lannaMusicTimer = 0.22;
  private lannaMusicStep = 0;
  private lannaWindBellTimer = 3.2;
  private cricketTimer = 0;
  private ruralTimer = 2.5;
  private rotHaeBeatTimer = 0;
  private rotHaeStep = 0;
  private marketChatterTimer = 0.5;
  private fairMusicTimer = 0.25;
  private fairStep = 0;
  private thaiMusicTimer = 0.2;
  private thaiMusicStep = 0;
  private schoolCrowdTimer = 0.7;
  private chaseMusicTimer = 0.15;
  private chaseMusicStep = 0;
  private howlTimer = 8;
  private pretaWailTimer = 11;
  private heartbeatTimer = 0;
  private chaseStepTimer = 0;
  private chaseStepIndex = 0;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.22;
    compressor.connect(this.ctx.destination);

    this.finalOutGain = this.ctx.createGain();
    this.finalOutGain.gain.value = this.volumes.master;
    this.finalOutGain.connect(compressor);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volumes.sfx * 0.8;
    this.masterGain.connect(this.finalOutGain);

    // Warm acoustic bus for Thai music (gentle rolloff + natural room convolution reverb)
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? this.volumes.music * 0.92 : 0;

    const musicWarmth = this.ctx.createBiquadFilter();
    musicWarmth.type = 'lowpass';
    musicWarmth.frequency.value = 2600;
    musicWarmth.Q.value = 0.5;
    this.musicGain.connect(musicWarmth);
    musicWarmth.connect(this.finalOutGain);

    const reverb = this.createRoomReverbNode(1.65, 2.8);
    if (reverb) {
      const wet = this.ctx.createGain();
      wet.gain.value = 0.28;
      musicWarmth.connect(reverb);
      reverb.connect(wet);
      wet.connect(this.finalOutGain);
    }

    this.voiceGain = this.ctx.createGain();
    this.voiceGain.gain.value = this.volumes.voice;
    this.voiceGain.connect(this.finalOutGain);

    if (typeof this.ctx.createStereoPanner === 'function') {
      this.ghostSpatialPanner = this.ctx.createStereoPanner();
      this.ghostSpatialPanner.pan.value = 0;
      this.ghostSpatialPanner.connect(this.masterGain);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('reuan-volumes-changed', (ev) => {
        const detail = (ev as CustomEvent<AudioVolumeSettings>).detail;
        this.applyVolumes(detail ?? getAudioVolumes());
      });
    }

    this.pack.attach(this.ctx, this.masterGain, this.musicGain);
    bindVoiceDuckListener((speaking) => this.setVoiceDucking(speaking));
    this.setupAmbienceLayers();
    this.initialized = true;
  }

  public setVoiceDucking(speaking: boolean): void {
    if (this.voiceDucking === speaking) return;
    this.voiceDucking = speaking;
    if (!this.ctx || !this.musicGain) return;
    const targetMusic = this.musicEnabled ? this.volumes.music * 0.92 * (speaking ? 0.56 : 1) : 0;
    this.musicGain.gain.setTargetAtTime(targetMusic, this.ctx.currentTime, 0.14);
  }

  public getVoiceBus(): { ctx: AudioContext; destination: AudioNode } | null {
    if (!this.ctx || !this.voiceGain) return null;
    return { ctx: this.ctx, destination: this.voiceGain };
  }

  public applyVolumes(next: AudioVolumeSettings = getAudioVolumes()): void {
    this.volumes = { ...next };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.finalOutGain?.gain.setTargetAtTime(this.volumes.master, now, 0.05);
    this.masterGain?.gain.setTargetAtTime(this.muted ? 0 : this.volumes.sfx * 0.8, now, 0.05);
    const duckMult = this.voiceDucking ? 0.56 : 1;
    this.musicGain?.gain.setTargetAtTime(this.musicEnabled ? this.volumes.music * 0.92 * duckMult : 0, now, 0.05);
    this.voiceGain?.gain.setTargetAtTime(computeEffectiveChannelGain(this.volumes, 'voice', false) > 0 ? this.volumes.voice : 0, now, 0.05);
  }

  /** Immediately stops all chapter-specific BGM (Lanna/Isaan/Ayutthaya/School) and ambience loops. */
  public stopChapterAudio(): void {
    this.pack.stopAllLoops();
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.rainGain?.gain.cancelScheduledValues(now);
      this.rainGain?.gain.setValueAtTime(0, now);
      this.windGain?.gain.cancelScheduledValues(now);
      this.windGain?.gain.setValueAtTime(0, now);
      this.droneGain?.gain.cancelScheduledValues(now);
      this.droneGain?.gain.setValueAtTime(0, now);
    }
    this.lannaMusicTimer = 0.22;
    this.lannaMusicStep = 0;
    this.ayutthayaMusicTimer = 0.25;
    this.ayutthayaMusicStep = 0;
    this.thaiMusicTimer = 0.2;
    this.thaiMusicStep = 0;
    this.chaseMusicTimer = 0.15;
    this.chaseMusicStep = 0;
    this.rotHaeBeatTimer = 0;
    this.fairMusicTimer = 0.25;
  }

  /** Stops any lingering regional BGM track while keeping chapter weather/ambience running. */
  public stopRegionalBgm(): void {
    this.pack.stopAllBgm(true);
  }

  /** Updates stereo 3D pan (-0.88 left .. +0.88 right) for ghost/chase cues relative to player X. */
  public setGhostSpatialPan(ghostX: number | null, playerX: number): void {
    if (!this.ctx || !this.ghostSpatialPanner) return;
    const pan = ghostX === null ? 0 : Math.max(-0.88, Math.min(0.88, (ghostX - playerX) / 14));
    this.ghostSpatialPanner.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.08);
  }

  private getGhostAudioDest(): AudioNode | null {
    return this.ghostSpatialPanner ?? this.masterGain;
  }

  private createRoomReverbNode(duration = 1.6, decay = 2.6): ConvolverNode | null {
    if (!this.ctx) return null;
    try {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * duration);
      const ir = this.ctx.createBuffer(2, len, rate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const env = Math.pow(1 - i / len, decay);
          const raw = (Math.random() * 2 - 1) * env;
          lp = lp * 0.72 + raw * 0.28; // warm timber/hall absorption
          d[i] = lp;
        }
      }
      const conv = this.ctx.createConvolver();
      conv.buffer = ir;
      return conv;
    } catch {
      return null;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('reuan_chan_sound_muted', muted ? '1' : '0');
    }
    this.applyVolumes(this.volumes);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('reuan_chan_music_muted', enabled ? '0' : '1');
    }
    this.applyVolumes(this.volumes);
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  private createNoiseBuffer(seconds = 3): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Pink-ish noise smoothing
      data[i] = (lastOut + 0.06 * white) / 1.06;
      lastOut = data[i];
    }
    return buffer;
  }

  private setupAmbienceLayers(): void {
    if (!this.ctx || !this.masterGain) return;
    const noiseBuf = this.createNoiseBuffer(4);
    if (!noiseBuf) return;
    this.stepNoiseBuf = this.createNoiseBuffer(0.14);

    // Rain loop (softened warm rain floor)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1100;
    rainFilter.Q.value = 0.5;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    // Wind loop (low Q prevents hollow whistling resonance)
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 280;
    windFilter.Q.value = 0.85;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 75;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);
    lfo.start();

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // Subtle sub-bass tension pad (pure low sine waves — no harsh triangle buzz)
    const droneOsc1 = this.ctx.createOscillator();
    const droneOsc2 = this.ctx.createOscillator();
    droneOsc1.type = 'sine';
    droneOsc2.type = 'sine';
    droneOsc1.frequency.value = 55;
    droneOsc2.frequency.value = 82.4;

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 120;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0;
    droneOsc1.connect(droneFilter);
    droneOsc2.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);
    droneOsc1.start();
    droneOsc2.start();
  }

  public updateAmbience(
    dt: number,
    weather: WeatherType,
    period: TimePeriod,
    sanity: number,
    floor: number,
    isChasing = false,
    includePretaWail = false
  ): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    const targetRain =
      weather === 'storm' ? 0.16 : weather === 'rain' ? 0.1 : 0;
    const targetWind =
      weather === 'storm' ? 0.1 : weather === 'windy' ? 0.06 : weather === 'rain' ? 0.025 : 0;

    const tension = isChasing
      ? 0.08
      : Math.max(0, (60 - sanity) / 60) * 0.055 + (floor === 3 ? 0.025 : 0);

    const usedRainPack = this.pack.updateAmbienceLoop('rain_loop', targetRain);
    const usedWindPack = this.pack.updateAmbienceLoop('wind_loop', targetWind);
    // Rural forest night insects belong only to outdoor rural scenes (not city dorm alleys)
    this.pack.updateAmbienceLoop('forest_night', includePretaWail && period === 'night' && floor === 0 ? 0.08 : 0);
    this.rainGain?.gain.setTargetAtTime(usedRainPack ? 0 : targetRain, now, 0.5);
    this.windGain?.gain.setTargetAtTime(usedWindPack ? 0 : targetWind, now, 0.5);
    this.droneGain?.gain.setTargetAtTime(Math.min(0.08, tension), now, 0.35);

    // Thrilling chase ostinato music
    if (isChasing) {
      this.chaseStepTimer -= dt;
      if (this.chaseStepTimer <= 0) {
        this.chaseStepTimer = 0.19; // ~158 BPM driving horror pulse
        this.playChasePulseStep(this.chaseStepIndex);
        this.chaseStepIndex = (this.chaseStepIndex + 1) % 8;
      }
    } else {
      this.chaseStepTimer = 0;
      this.chaseStepIndex = 0;
    }

    // Night crickets only in quiet outdoor rural chapters (avoid shrill 4.2kHz beeps in city dorm/storms)
    if (includePretaWail && (period === 'night' || period === 'evening') && floor === 0 && weather !== 'storm') {
      this.cricketTimer -= dt;
      if (this.cricketTimer <= 0) {
        this.cricketTimer = 2.8 + Math.random() * 3.5;
        this.playCricketChirp();
      }
    }

    // Occasional distant dog howl & Preta ghost wail in outdoor rural night
    if (period === 'night' && includePretaWail) {
      this.howlTimer -= dt;
      if (this.howlTimer <= 0) {
        this.howlTimer = 22 + Math.random() * 24;
        if (Math.random() < 0.5) {
          if (!this.pack.playSfx('dog_howl', 0.12, 0.05)) {
            this.playDistantHowl();
          }
        }
      }
      this.pretaWailTimer -= dt;
      if (this.pretaWailTimer <= 0) {
        this.pretaWailTimer = 18 + Math.random() * 16;
        this.playPretaWail();
      }
    }

    // Heartbeat when sanity is low or during chase
    if (sanity < 50 || isChasing) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = isChasing ? 0.48 : sanity < 25 ? 0.65 : 1.05;
        this.playHeartbeat(isChasing ? 0.32 : sanity < 25 ? 0.28 : 0.16);
      }
    }
  }

  private playChasePulseStep(step: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Dissonant minor-2nd / tritone suspense ostinato
    const notes = [220, 233.08, 311.13, 220, 207.65, 293.66, 220, 466.16];
    const freq = notes[step % notes.length];

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    if (step === 7) {
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.16);
    }

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(step % 2 === 0 ? 1100 : 1650, now);
    filter.Q.value = 3.2;

    const accent = step === 0 || step === 4 || step === 7 ? 0.11 : 0.065;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(accent, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);

    // Driving sub-bass kick on main beats
    if (step % 2 === 0) {
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(92, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.13);
      subGain.gain.setValueAtTime(step === 0 || step === 4 ? 0.24 : 0.14, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      sub.connect(subGain);
      subGain.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 0.16);
    }
  }

  private playCricketChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 4200 + Math.random() * 400;

    gain.gain.setValueAtTime(0.0001, now);
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.055;
      gain.gain.linearRampToValueAtTime(0.025, t + 0.015);
      gain.gain.linearRampToValueAtTime(0.0001, t + 0.045);
    }

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playDistantHowl(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.6);
    osc.frequency.exponentialRampToValueAtTime(240, now + 2.2);

    filter.type = 'lowpass';
    filter.frequency.value = 650;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.4);
  }

  /** Plays a thin, high-pitched trembling Thai Preta ghost wail in the distance. */
  public playPretaWail(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(610, now);
    osc.frequency.exponentialRampToValueAtTime(960, now + 0.75);
    osc.frequency.exponentialRampToValueAtTime(790, now + 1.8);
    osc.frequency.exponentialRampToValueAtTime(490, now + 3.25);

    lfo.type = 'sine';
    lfo.frequency.value = 6.8;
    lfoGain.gain.value = 22;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.value = 820;
    filter.Q.value = 2.4;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.45);
    gain.gain.setValueAtTime(0.052, now + 1.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.35);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 3.4);
    osc.stop(now + 3.4);
  }

  public playFootstep(surface: 'concrete' | 'wood' | 'wet'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Prevent rapid-fire clicking when frames catch up or micro-tapping keys
    if (this.lastFootstepCtxTime > 0 && now - this.lastFootstepCtxTime < 0.22) return;
    this.lastFootstepCtxTime = now;

    // Warm low-mid shoe sole scuff using cached buffer (avoids 2.2kHz sample click & 1.17s wet overlap)
    const nBuf = this.stepNoiseBuf;
    if (nBuf) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = nBuf;
      nSrc.playbackRate.value = 0.92 + Math.random() * 0.16;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.frequency.value = surface === 'wet' ? 760 + Math.random() * 120 : surface === 'wood' ? 360 : 450 + Math.random() * 70;
      bp.Q.value = 0.65;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0005, now);
      nGain.gain.linearRampToValueAtTime(surface === 'wet' ? 0.048 : 0.036, now + 0.012);
      nGain.gain.exponentialRampToValueAtTime(0.0005, now + (surface === 'wet' ? 0.1 : 0.075));
      nSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      nSrc.start(now);
      nSrc.stop(now + 0.12);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(surface === 'wood' ? 102 + Math.random() * 14 : 78 + Math.random() * 10, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.06);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.07);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playThunder(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('thunder', 0.85, 0.06)) return;
    const buf = this.createNoiseBuffer(2.8);
    if (!buf) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 2.4);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.7);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public playDoorCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('door_creak', 0.58, 0.04)) return;
    const now = this.ctx.currentTime;

    // 1. Crisp metallic latch click
    const latch = this.ctx.createOscillator();
    const latchGain = this.ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(1650, now);
    latch.frequency.exponentialRampToValueAtTime(340, now + 0.025);
    latchGain.gain.setValueAtTime(0.08, now);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    latch.connect(latchGain);
    latchGain.connect(this.masterGain);
    latch.start(now);
    latch.stop(now + 0.04);

    // 2. Soft wooden door frame thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(115, now + 0.28);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.39);
    thudGain.gain.setValueAtTime(0.001, now + 0.28);
    thudGain.gain.linearRampToValueAtTime(0.14, now + 0.295);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.41);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now + 0.28);
    thud.stop(now + 0.42);
  }

  public playSwitchClick(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('switch_click', 0.55, 0.04)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.03);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('pickup', 0.65, 0.03)) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + idx * 0.07);
      gain.gain.linearRampToValueAtTime(0.11, now + idx * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.24);
    });
  }

  public playClueChime(): void {
    if (!this.ctx || !this.masterGain) return;
    // Eerie Thai ranat-like minor pentatonic shimmer
    const now = this.ctx.currentTime;
    [440, 523.25, 659.25, 783.99].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = now + i * 0.085;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  public playScare(): void {
    const dest = this.getGhostAudioDest();
    if (!this.ctx || !dest) return;
    if (this.pack.playSfx('scare', 0.85, 0.04, dest)) return;
    const now = this.ctx.currentTime;
    [110, 117, 233, 466].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.75);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.85);
    });
  }

  public playHeartbeat(volume = 0.2): void {
    const dest = this.getGhostAudioDest();
    if (!this.ctx || !dest) return;
    if (this.pack.playSfx('heartbeat', Math.min(1, volume * 2.4), 0.03, dest)) return;
    const now = this.ctx.currentTime;
    [0, 0.16].forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, now + offset);
      osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.11);
      gain.gain.setValueAtTime(volume, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });
  }

  public playUIClick(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('ui_click', 0.5, 0.03)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 620;
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playSevenChime(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [659.25, 830.61].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = now + i * 0.14;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  public playGunshot(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1) Crisp supersonic gunpowder crack (white-noise transient + lowpass punch + tail echo)
    const len = Math.floor(this.ctx.sampleRate * 0.38);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = bufferDataFill(buf.getChannelData(0));
    function bufferDataFill(arr: Float32Array): Float32Array {
      for (let i = 0; i < arr.length; i++) {
        const t = i / arr.length;
        const env = i < 180 ? 1.0 : Math.pow(Math.max(0, 1 - t), 3.6);
        arr[i] = (Math.random() * 2 - 1) * env;
      }
      return arr;
    }
    void data;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(5200, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.24);

    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.85, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    src.connect(filter);
    filter.connect(crackGain);
    crackGain.connect(this.masterGain);
    src.start(now);

    // 2) Deep 9mm chamber thump + slapback street echo
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(36, now + 0.09);
    thumpGain.gain.setValueAtTime(0.65, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.13);

    // 3) Metallic mechanical slide snap
    const slide = this.ctx.createOscillator();
    const slideGain = this.ctx.createGain();
    slide.type = 'triangle';
    slide.frequency.setValueAtTime(2400, now + 0.015);
    slide.frequency.exponentialRampToValueAtTime(750, now + 0.055);
    slideGain.gain.setValueAtTime(0.14, now + 0.015);
    slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    slide.connect(slideGain);
    slideGain.connect(this.masterGain);
    slide.start(now + 0.015);
    slide.stop(now + 0.07);
  }

  public playShotgunBlast(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('shotgun_blast', 0.85, 0.05)) return;
    const now = this.ctx.currentTime;

    // 1) Heavy 12-gauge boom + wide reverberant tail
    const len = Math.floor(this.ctx.sampleRate * 0.56);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = i < 260 ? 1.0 : Math.pow(Math.max(0, 1 - t), 2.7);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, now);
    lp.frequency.exponentialRampToValueAtTime(220, now + 0.42);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.95, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    // 2) Deep chest-punch sub thump
    const thump = this.ctx.createOscillator();
    const thumpG = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(125, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    thumpG.gain.setValueAtTime(0.88, now);
    thumpG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thump.connect(thumpG);
    thumpG.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.2);

    // 3) Pump-action "chk-chk" rack at +0.26s / +0.34s
    [0.26, 0.34].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const pump = this.ctx.createOscillator();
      const pumpG = this.ctx.createGain();
      pump.type = 'triangle';
      pump.frequency.setValueAtTime(idx === 0 ? 1450 : 1850, now + offset);
      pump.frequency.exponentialRampToValueAtTime(420, now + offset + 0.04);
      pumpG.gain.setValueAtTime(0.16, now + offset);
      pumpG.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
      pump.connect(pumpG);
      pumpG.connect(this.masterGain);
      pump.start(now + offset);
      pump.stop(now + offset + 0.05);
    });
  }

  public playShotgunReload(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('shotgun_reload', 0.72, 0.04)) return;
    const now = this.ctx.currentTime;
    [0, 0.12, 0.26].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 2 ? 1750 : 980 + idx * 180, now + offset);
      osc.frequency.exponentialRampToValueAtTime(320, now + offset + 0.04);
      g.gain.setValueAtTime(0.14, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.05);
    });
  }

  public playPheePopGrowl(): void {
    const dest = this.getGhostAudioDest();
    if (!this.ctx || !dest) return;
    if (this.pack.playSfx('phee_pop_growl', 0.88, 0.06, dest)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.55);
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(215, now);
    osc2.frequency.linearRampToValueAtTime(340, now + 0.22);
    osc2.frequency.exponentialRampToValueAtTime(140, now + 0.55);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(lp);
    osc2.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.6);
    osc2.stop(now + 0.6);
  }

  public playZombieGroan(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const baseFreq = 68 + Math.random() * 24;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(baseFreq, now);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 0.85);
    osc2.frequency.setValueAtTime(baseFreq * 1.48, now);
    osc2.frequency.exponentialRampToValueAtTime(baseFreq * 0.85, now + 0.85);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.linearRampToValueAtTime(160, now + 0.85);
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.92);
    osc2.stop(now + 0.92);
  }

  public playZombieHit(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public updateIsaanAmbience(dt: number, period: TimePeriod, isOutside: boolean, isChasing: boolean): void {
    if (!this.ctx || !this.initialized) return;
    if (this.muted || !this.musicEnabled || isChasing) {
      this.pack.updateBgmLoop(null, 0);
    } else {
      this.pack.updateBgmLoop('isaan_village', isOutside ? 0.42 : 0.26);
    }
    if (!isOutside || isChasing) return;
    this.ruralTimer -= dt;
    if (this.ruralTimer > 0) return;

    const isNightOrEvening = period === 'night' || period === 'evening';
    this.ruralTimer = isNightOrEvening ? 2.4 + Math.random() * 3.0 : 3.2 + Math.random() * 4.2;

    const roll = Math.random();
    if (isNightOrEvening) {
      if (roll < 0.52) this.playIsaanCicadaBuzz();
      else if (roll < 0.85) this.playPondFrogCroak();
      else this.playBuffaloMoo();
    } else {
      if (roll < 0.42) this.playBuffaloMoo();
      else if (roll < 0.78) this.playRoosterOrChicken();
      else this.playIsaanCicadaBuzz();
    }
  }

  private playIsaanCicadaBuzz(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.value = 3400 + Math.random() * 900;
    lfo.frequency.value = 18 + Math.random() * 10;
    lfoGain.gain.value = 0.012;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.022, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.0);
    lfo.stop(now + 1.0);
  }

  private playPondFrogCroak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const base = 125 + Math.random() * 45;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.24;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.11);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 380;
      filter.Q.value = 4.0;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.032, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.19);
    }
  }

  private playBuffaloMoo(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const pitch = 95 + Math.random() * 35;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.linearRampToValueAtTime(pitch * 1.18, now + 0.35);
    osc.frequency.linearRampToValueAtTime(pitch * 0.88, now + 1.45);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.value = 2.8;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.55);
  }

  private playRoosterOrChicken(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const clucks = 3;
    for (let i = 0; i < clucks; i++) {
      const t = now + i * 0.12;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(780 - i * 40, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + 0.07);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.036, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.095);
    }
  }

  public playBicycleBell(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('bicycle_bell', 0.6, 0.03)) return;
    const now = this.ctx.currentTime;
    [0, 0.13].forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2250, t);
      osc.frequency.exponentialRampToValueAtTime(1950, t + 0.12);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playVehicleHorn(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [392, 493.88].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.24);
    });
  }

  public playPaSystemChime(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playBalloonPop(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.09);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    src.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playCameraShutter(): void {
    if (!this.ctx || !this.masterGain) return;
    if (this.pack.playSfx('camera_shutter', 0.65, 0.03)) return;
    const now = this.ctx.currentTime;
    [0, 0.055].forEach((off, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 1800 : 1200, now + off);
      osc.frequency.exponentialRampToValueAtTime(320, now + off + 0.035);
      g.gain.setValueAtTime(0.16, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.04);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + off);
      osc.stop(now + off + 0.045);
    });
  }

  public playCoinJingle(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [1318.5, 1760].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = now + i * 0.07;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playDogHowl(): void {
    const dest = this.getGhostAudioDest();
    if (!this.ctx || !dest) return;
    if (this.pack.playSfx('dog_howl', 0.55, 0.05, dest)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.linearRampToValueAtTime(420, now + 0.45);
    osc.frequency.exponentialRampToValueAtTime(195, now + 1.65);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.7);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 1.75);
  }

  public playRoosterCrow(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [
      { f1: 520, f2: 680, d: 0.14, t: 0 },
      { f1: 680, f2: 860, d: 0.16, t: 0.18 },
      { f1: 760, f2: 520, d: 0.55, t: 0.38 },
    ];
    notes.forEach((n) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1100;
      osc.frequency.setValueAtTime(n.f1, now + n.t);
      osc.frequency.linearRampToValueAtTime(n.f2, now + n.t + n.d);
      g.gain.setValueAtTime(0.001, now + n.t);
      g.gain.linearRampToValueAtTime(0.045, now + n.t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.masterGain);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  /**
   * Plays lively procedural Isaan Rot Hae (หมอลำ/ลูกทุ่งรถแห่) beat whose volume scales by distance from the truck.
   */
  public updateRotHaeMusic(dt: number, distanceToTruck: number, isOutside: boolean, isChasing: boolean): void {
    if (!this.ctx || !this.masterGain || !this.initialized || !isOutside || isChasing || this.muted) return;
    const proximity = Math.max(0, 1 - distanceToTruck / 36);
    if (proximity <= 0.02) return;

    // ~132 BPM eighth-note steps
    this.rotHaeBeatTimer -= dt;
    if (this.rotHaeBeatTimer > 0) return;
    this.rotHaeBeatTimer = 0.227;

    const now = this.ctx.currentTime;
    const step = this.rotHaeStep % 16;
    this.rotHaeStep++;
    const vol = proximity * proximity;

    // Punchy Rot Hae sub-bass kick on beats 0, 2, 4, 6...
    if (step % 2 === 0) {
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(118, now);
      kick.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      kGain.gain.setValueAtTime(0.001, now);
      kGain.gain.linearRampToValueAtTime(0.16 * vol, now + 0.01);
      kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      kick.connect(kGain);
      kGain.connect(this.masterGain);
      kick.start(now);
      kick.stop(now + 0.17);
    }

    // Crisp off-beat snare / hi-hat rattle (จังหวะสามช่า/ลำซิ่ง)
    if (step % 4 === 2) {
      const len = Math.floor(this.ctx.sampleRate * 0.06);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const arr = buf.getChannelData(0);
      for (let i = 0; i < len; i++) arr[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.07 * vol, now);
      src.connect(hp);
      hp.connect(sGain);
      sGain.connect(this.masterGain);
      src.start(now);
    }

    // Pentatonic Isaan Phin / Khaen melody riff (Am pentatonic: A4, C5, D5, E5, G5, A5)
    const phinNotes = [440, 523.25, 587.33, 659.25, 587.33, 523.25, 440, 392, 440, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440];
    const freq = phinNotes[step];
    const phin = this.ctx.createOscillator();
    const pFilter = this.ctx.createBiquadFilter();
    const pGain = this.ctx.createGain();
    phin.type = step % 3 === 0 ? 'sawtooth' : 'triangle';
    phin.frequency.setValueAtTime(freq, now);
    pFilter.type = 'bandpass';
    pFilter.frequency.value = freq * 1.8;
    pFilter.Q.value = 1.6;
    pGain.gain.setValueAtTime(0.001, now);
    pGain.gain.linearRampToValueAtTime(0.052 * vol, now + 0.015);
    pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    phin.connect(pFilter);
    pFilter.connect(pGain);
    pGain.connect(this.masterGain);
    phin.start(now);
    phin.stop(now + 0.2);
  }

  /**
   * Natural spatial market ambience: overlapping filtered vocal murmurs, pan clinks & footsteps around x = -42.
   */
  public updateIsaanMarketAmbience(dt: number, distanceToMarket: number, active: boolean): void {
    if (!this.ctx || !this.masterGain || !this.initialized || !active || this.muted) return;
    const proximity = Math.max(0, 1 - distanceToMarket / 28);
    if (proximity <= 0.02) return;

    this.marketChatterTimer -= dt;
    if (this.marketChatterTimer > 0) return;
    this.marketChatterTimer = 0.14 + Math.random() * 0.28;

    const now = this.ctx.currentTime;
    const vol = proximity * proximity;

    // Gentle overlapping human murmur formant (speech-like cadence without harsh buzz)
    const dur = 0.14 + Math.random() * 0.22;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const arr = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      lp = (lp + 0.18 * (Math.random() * 2 - 1)) / 1.18;
      arr[i] = lp * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 340 + Math.random() * 440; // varied vendor/buyer voices
    formant.Q.value = 2.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11 * vol, now);
    src.connect(formant);
    formant.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);

    // Occasional metallic ladle/wok clink or somtam mortar tap ("โป๊ก!")
    if (Math.random() < 0.24) {
      const osc = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      const isMortar = Math.random() < 0.55;
      osc.type = isMortar ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isMortar ? 420 + Math.random() * 90 : 1750 + Math.random() * 450, now);
      osc.frequency.exponentialRampToValueAtTime(isMortar ? 210 : 1400, now + 0.08);
      cGain.gain.setValueAtTime(0.045 * vol, now);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(cGain);
      cGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  /**
   * Lively spatial Temple Fair & Mor Lam Stage music (Khaen/Phin + Ramwong drum) around x = +76.
   */
  public updateTempleFairAmbience(dt: number, distanceToFair: number, active: boolean): void {
    if (!this.ctx || !this.masterGain || !this.initialized || !active || this.muted || !this.musicEnabled) return;
    const proximity = Math.max(0, 1 - distanceToFair / 32);
    if (proximity <= 0.02) return;

    this.fairMusicTimer -= dt;
    if (this.fairMusicTimer > 0) return;
    this.fairMusicTimer = 0.24; // bouncy Mor Lam / Ramwong temple fair groove

    const now = this.ctx.currentTime;
    const step = this.fairStep % 16;
    this.fairStep++;
    const vol = proximity * proximity;

    // Warm Ramwong tom drum beat
    if (step % 2 === 0) {
      const drum = this.ctx.createOscillator();
      const dg = this.ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(step % 4 === 0 ? 110 : 145, now);
      drum.frequency.exponentialRampToValueAtTime(48, now + 0.13);
      dg.gain.setValueAtTime(0.001, now);
      dg.gain.linearRampToValueAtTime(0.11 * vol, now + 0.01);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      drum.connect(dg);
      dg.connect(this.masterGain);
      drum.start(now);
      drum.stop(now + 0.16);
    }

    // Crisp Ching (ฉิ่ง) cymbal shimmer every half bar
    if (step % 4 === 2) {
      const ching = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      ching.type = 'sine';
      ching.frequency.setValueAtTime(step % 8 === 2 ? 2650 : 2250, now);
      cg.gain.setValueAtTime(0.032 * vol, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      ching.connect(cg);
      cg.connect(this.masterGain);
      ching.start(now);
      ching.stop(now + 0.13);
    }

    // Festive Khaen & Phin Isaan melody loop
    const scale = [392, 440, 523.25, 587.33, 659.25, 587.33, 523.25, 440, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 440, 392];
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(scale[step], now);
    flt.type = 'lowpass';
    flt.frequency.value = 1700;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.048 * vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /** Melodic 4-tone Thai School Bell ("ติ๊ง หน่อง ต่อง แต๊ง") */
  public playSchoolBell(): void {
    if (!this.ctx || !this.masterGain || !this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const chimes = [
      { f: 659.25, t: 0, d: 0.45 },
      { f: 523.25, t: 0.34, d: 0.45 },
      { f: 587.33, t: 0.68, d: 0.45 },
      { f: 392.0, t: 1.04, d: 0.75 },
    ];
    chimes.forEach((c) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.f, now + c.t);
      g.gain.setValueAtTime(0.001, now + c.t);
      g.gain.linearRampToValueAtTime(0.11, now + c.t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + c.t + c.d);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + c.t);
      osc.stop(now + c.t + c.d + 0.03);
    });
  }

  /** Wooden Ranat Ek (ระนาดเอก) strike for mini-game & cutscenes */
  public playRanatNote(noteIdx: number, eerie = false): void {
    if (!this.ctx || !this.masterGain || !this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const thaiScale = [392, 440, 493.88, 587.33, 659.25, 783.99];
    const baseFreq = thaiScale[((noteIdx % thaiScale.length) + thaiScale.length) % thaiScale.length];
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'triangle';
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    overtone.frequency.setValueAtTime(eerie ? baseFreq * 2.13 : baseFreq * 2.75, now);

    flt.type = 'bandpass';
    flt.frequency.value = baseFreq * 1.6;
    flt.Q.value = eerie ? 3.5 : 1.8;

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (eerie ? 0.52 : 0.32));

    osc.connect(flt);
    overtone.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.56);
    overtone.stop(now + 0.56);
  }

  /**
   * Thai Classical Music (เสียงระนาดเอก & ฆ้องวง) — graceful by day, chilling & echoing when haunted/chasing!
   */
  public updateThaiClassicalAmbience(
    dt: number,
    proximity: number,
    isHaunted: boolean,
    isChasing: boolean
  ): void {
    if (!this.ctx || !this.masterGain || !this.initialized || this.muted || !this.musicEnabled) return;
    const p = Math.max(0, Math.min(1, proximity));
    if (p <= 0.03) return;

    this.thaiMusicTimer -= dt;
    if (this.thaiMusicTimer > 0) return;
    this.thaiMusicTimer = isChasing ? 0.19 : isHaunted ? 0.34 : 0.38;

    const now = this.ctx.currentTime;
    const step = this.thaiMusicStep % 12;
    this.thaiMusicStep++;
    const vol = p * p * (isChasing ? 1.15 : 0.8);

    // Traditional Thai 5-tone melody (G4, A4, B4, D5, E5, G5) with eerie flat pitch shift if haunted
    const notes = isHaunted
      ? [392, 466.16, 392, 587.33, 554.37, 466.16, 392, 311.13, 392, 466.16, 622.25, 440]
      : [392, 440, 493.88, 587.33, 659.25, 587.33, 493.88, 440, 392, 587.33, 659.25, 783.99];
    const f = notes[step];

    const ranat = this.ctx.createOscillator();
    const rGain = this.ctx.createGain();
    ranat.type = isHaunted ? 'sawtooth' : 'triangle';
    ranat.frequency.setValueAtTime(f, now);
    if (isHaunted) ranat.frequency.linearRampToValueAtTime(f * 0.97, now + 0.25);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isHaunted ? 1150 : 2100;

    rGain.gain.setValueAtTime(0.001, now);
    rGain.gain.linearRampToValueAtTime(0.075 * vol, now + 0.01);
    rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    ranat.connect(lp);
    lp.connect(rGain);
    rGain.connect(this.masterGain);
    ranat.start(now);
    ranat.stop(now + 0.3);

    // Deep bronze Khong Wong (ฆ้องวงใหญ่) pulse on every 4th beat + Ching shimmer
    if (step % 4 === 0) {
      const gong = this.ctx.createOscillator();
      const gg = this.ctx.createGain();
      gong.type = 'sine';
      gong.frequency.setValueAtTime(isHaunted ? 155.56 : 196, now);
      gg.gain.setValueAtTime(0.001, now);
      gg.gain.linearRampToValueAtTime(0.11 * vol, now + 0.02);
      gg.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      gong.connect(gg);
      gg.connect(this.masterGain);
      gong.start(now);
      gong.stop(now + 0.75);
    }
    if (step % 2 === 1) {
      const ching = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      ching.type = 'sine';
      ching.frequency.setValueAtTime(step % 4 === 1 ? 2750 : 2300, now);
      cg.gain.setValueAtTime(0.026 * vol, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      ching.connect(cg);
      cg.connect(this.masterGain);
      ching.start(now);
      ching.stop(now + 0.16);
    }
  }

  /**
   * Authentic Ayutthaya Kingdom Thai Classical Ensemble (ปี่พาทย์-มโหรีอโยธยา):
   * Ranat Ek xylophone, breathy Khlui flute, deep Khong Wong gong, Ching cymbals & Taphon war drum.
   */
  public updateAyutthayaMusic(
    dt: number,
    mood: 'prosperous' | 'plague' | 'riot' | 'climax',
    isNight: boolean,
    inSanctuary: boolean
  ): void {
    if (!this.ctx || !this.musicGain || !this.initialized || this.muted || !this.musicEnabled) {
      this.pack.updateBgmLoop(null, 0);
      return;
    }

    if (this.pack.updateBgmLoop('ayutthaya_river', 0.45)) return;

    const isWar = mood === 'riot' || mood === 'climax';
    const isSolemn = !inSanctuary && (mood === 'plague' || isNight) && !isWar;

    this.ayutthayaMusicTimer -= dt;
    if (this.ayutthayaMusicTimer > 0) return;
    this.ayutthayaMusicTimer = isWar ? 0.24 : isSolemn ? 0.44 : 0.34;

    const now = this.ctx.currentTime;
    const step = this.ayutthayaMusicStep % 24;
    this.ayutthayaMusicStep++;
    const out = this.musicGain;

    // Traditional Thai 5-tone melody (F / G pentatonic) adapting to court peace, sorrow or war
    const peacefulNotes = [
      392, 440, 493.88, 587.33, 659.25, 587.33, 493.88, 440,
      523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440,
      392, 493.88, 587.33, 440, 392, 329.63, 293.66, 392,
    ];
    const solemnNotes = [
      293.66, 329.63, 392, 440, 392, 329.63, 261.63, 293.66,
      329.63, 392, 440, 392, 329.63, 293.66, 261.63, 220,
      261.63, 293.66, 329.63, 293.66, 261.63, 220, 196, 293.66,
    ];
    const warNotes = [
      392, 587.33, 440, 587.33, 523.25, 659.25, 587.33, 493.88,
      392, 493.88, 587.33, 783.99, 659.25, 587.33, 440, 523.25,
      440, 392, 329.63, 392, 587.33, 493.88, 440, 392,
    ];
    const freq = (isWar ? warNotes : isSolemn ? solemnNotes : peacefulNotes)[step];

    // 1) Ranat Ek (ระนาดเอก): crisp teakwood tone + resonant woody harmonic overtone
    const ranat = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const rg = this.ctx.createGain();
    ranat.type = 'triangle';
    overtone.type = 'sine';
    ranat.frequency.setValueAtTime(freq, now);
    overtone.frequency.setValueAtTime(freq * 2.75, now);
    flt.type = 'lowpass';
    flt.frequency.value = isSolemn ? 1350 : 2100;
    rg.gain.setValueAtTime(0.001, now);
    rg.gain.linearRampToValueAtTime(isWar ? 0.068 : 0.055, now + 0.01);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + (isSolemn ? 0.42 : 0.28));
    ranat.connect(flt);
    overtone.connect(flt);
    flt.connect(rg);
    rg.connect(out);
    ranat.start(now);
    overtone.start(now);
    ranat.stop(now + 0.45);
    overtone.stop(now + 0.45);

    // 2) Breathy Khlui Flute (ขลุ่ยเพียงออ) sustaining softly across every 3rd beat
    if (step % 3 === 0) {
      const khlui = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      khlui.type = 'sine';
      khlui.frequency.setValueAtTime(freq * (isSolemn ? 1 : 0.5), now);
      khlui.frequency.linearRampToValueAtTime(freq * (isSolemn ? 1.008 : 0.504), now + 0.35);
      kg.gain.setValueAtTime(0.001, now);
      kg.gain.linearRampToValueAtTime(isSolemn ? 0.048 : 0.036, now + 0.12);
      kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      khlui.connect(kg);
      kg.connect(out);
      khlui.start(now);
      khlui.stop(now + 0.88);
    }

    // 3) Khong Wong Yai (ฆ้องวงใหญ่) deep temple resonance every 6th beat
    if (step % 6 === 0) {
      const gong = this.ctx.createOscillator();
      const gg = this.ctx.createGain();
      gong.type = 'sine';
      gong.frequency.setValueAtTime(isSolemn ? freq * 0.5 : 196, now);
      gg.gain.setValueAtTime(0.001, now);
      gg.gain.linearRampToValueAtTime(0.075, now + 0.025);
      gg.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      gong.connect(gg);
      gg.connect(out);
      gong.start(now);
      gong.stop(now + 0.98);
    }

    // 4) Authentic Ching ("ชิ่ง" open shimmer / "ฉับ" dampened stroke) + Taphon Drum during war
    if (step % 2 === 0) {
      const isOpen = step % 4 === 0;
      const ching = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      ching.type = 'sine';
      ching.frequency.setValueAtTime(isOpen ? 3180 : 2420, now);
      cg.gain.setValueAtTime(isOpen ? 0.022 : 0.018, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + (isOpen ? 0.24 : 0.06));
      ching.connect(cg);
      cg.connect(out);
      ching.start(now);
      ching.stop(now + 0.26);
    }
    if (isWar && step % 2 === 0) {
      const drum = this.ctx.createOscillator();
      const dg = this.ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(step % 4 === 0 ? 96 : 128, now);
      drum.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      dg.gain.setValueAtTime(0.001, now);
      dg.gain.linearRampToValueAtTime(0.085, now + 0.01);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      drum.connect(dg);
      dg.connect(out);
      drum.start(now);
      drum.stop(now + 0.17);
    }
  }

  /** Lively daytime school campus murmur, chatter, sports whistle & basketball bounce */
  public updateSchoolCrowdAmbience(dt: number, proximity: number, active: boolean): void {
    if (!this.ctx || !this.masterGain || !this.initialized || !active || this.muted) return;
    const p = Math.max(0, Math.min(1, proximity));
    if (p <= 0.03) return;

    this.schoolCrowdTimer -= dt;
    if (this.schoolCrowdTimer > 0) return;
    this.schoolCrowdTimer = 0.14 + Math.random() * 0.25;

    const now = this.ctx.currentTime;
    const dur = 0.16 + Math.random() * 0.24;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const arr = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      lp = (lp + 0.22 * (Math.random() * 2 - 1)) / 1.22;
      arr[i] = lp * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 380 + Math.random() * 540;
    flt.Q.value = 2.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11 * p * p, now);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);

    // Basketball thud / cafeteria tray clink detail!
    if (Math.random() < 0.22) {
      const osc = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      const bball = Math.random() < 0.55;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bball ? 135 : 1950, now);
      osc.frequency.exponentialRampToValueAtTime(bball ? 52 : 1400, now + 0.09);
      bg.gain.setValueAtTime((bball ? 0.065 : 0.035) * p, now);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.connect(bg);
      bg.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }

  /** Intense Ghost Dancer Thriller Chase Score: pounding bass drum + screeching dissonant Ranat + ankle bells */
  public updateSchoolChaseMusic(dt: number, isChasing: boolean): void {
    if (!this.ctx || !this.masterGain || !this.initialized || !isChasing || this.muted || !this.musicEnabled) return;
    this.chaseMusicTimer -= dt;
    if (this.chaseMusicTimer > 0) return;
    this.chaseMusicTimer = 0.185; // ~162 BPM adrenaline pulse

    const now = this.ctx.currentTime;
    const s = this.chaseMusicStep % 16;
    this.chaseMusicStep++;

    // Heavy pounding drum hit on 0, 3, 6, 8, 12
    if (s % 2 === 0 || s === 3 || s === 11) {
      const kick = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      kick.type = 'triangle';
      kick.frequency.setValueAtTime(105, now);
      kick.frequency.exponentialRampToValueAtTime(34, now + 0.14);
      kg.gain.setValueAtTime(0.18, now);
      kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      kick.connect(kg);
      kg.connect(this.masterGain);
      kick.start(now);
      kick.stop(now + 0.17);
    }

    // Dissonant tritone frantic Ranat Ek run + metallic ankle bell rattle!
    const panicNotes = [587.33, 622.25, 830.61, 622.25, 932.33, 880, 622.25, 587.33];
    const f = panicNotes[s % panicNotes.length];
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, now);
    flt.type = 'bandpass';
    flt.frequency.value = f * 1.5;
    flt.Q.value = 3.0;
    g.gain.setValueAtTime(0.068, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    if (s % 4 === 1) {
      const bell = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(2050 + (s % 2) * 260, now);
      bg.gain.setValueAtTime(0.024, now);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      bell.connect(bg);
      bg.connect(this.masterGain);
      bell.start(now);
      bell.stop(now + 0.15);
    }
  }

  /** Metallic whoosh of swinging an Ayutthaya steel sword. */
  public playSwordSlash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    flt.type = 'bandpass';
    flt.frequency.value = 950;
    flt.Q.value = 1.6;
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Snappy bowstring twang for Ayutthaya crossbow/bow shot. */
  public playBowShot(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.12);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Weighty filtered impact thud + crisp iron ring when hitting a Phee Ha or bandit. */
  public playSwordHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(175, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    lp.type = 'lowpass';
    lp.frequency.value = 650;
    g.gain.setValueAtTime(0.002, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    thud.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.14);

    const clang = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    clang.type = 'sine';
    clang.frequency.setValueAtTime(880, now);
    clang.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    cg.gain.setValueAtTime(0.036, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    clang.connect(cg);
    cg.connect(this.masterGain);
    clang.start(now);
    clang.stop(now + 0.11);
  }

  /** Heavy flesh-tear & thump cue when the player takes damage. */
  public playHurt(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  /** Deep resonant Ayutthaya temple bell / alarm gong toll. */
  public playTempleBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.pack.playSfx('temple_bell', 0.72, 0.02)) return;
    const now = this.ctx.currentTime;
    [220, 440, 665].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.11 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 2.3);
    });
  }

  /** Cool water splash when rowing a boat or dousing an arson fire. */
  public playWaterSplash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.25);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1100;
    flt.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  /** Deep Lanna processional drum & distant gong for Khabuan Daeng (Chapter 5). */
  public playPalanquinDrum(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.pack.playSfx('palanquin_drum', 0.78, 0.05)) return;
    const now = this.ctx.currentTime;
    const drum = this.ctx.createOscillator();
    const dg = this.ctx.createGain();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(112, now);
    drum.frequency.exponentialRampToValueAtTime(42, now + 0.34);
    dg.gain.setValueAtTime(0.22, now);
    dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    drum.connect(dg);
    dg.connect(this.masterGain);
    drum.start(now);
    drum.stop(now + 0.45);

    const gong = this.ctx.createOscillator();
    const gg = this.ctx.createGain();
    gong.type = 'triangle';
    gong.frequency.setValueAtTime(294, now + 0.12);
    gg.gain.setValueAtTime(0.06, now + 0.12);
    gg.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
    gong.connect(gg);
    gg.connect(this.masterGain);
    gong.start(now + 0.12);
    gong.stop(now + 1.5);
  }

  /**
   * Authentic Northern Thai / Lanna Folk & Ceremonial Ensemble (สะล้อ ซอ ซึง & ปี่จุมล้านนา):
   * Plucked Sueng lute, bowed Salor fiddle vibrato, Pi Jum reed harmony, temple gong & Sabat Chai drum.
   */
  public updateLannaMusic(
    dt: number,
    period: TimePeriod,
    inTemple: boolean,
    inDarkroom: boolean,
    isPalanquin: boolean
  ): void {
    if (!this.ctx || !this.musicGain || !this.initialized || this.muted || !this.musicEnabled) {
      this.pack.updateBgmLoop(null, 0);
      return;
    }

    const bgmSlot = isPalanquin ? 'lanna_chase' : inTemple ? 'lanna_temple' : 'lanna_ambient';
    if (this.pack.updateBgmLoop(bgmSlot, isPalanquin ? 0.62 : 0.45)) return;

    const isNightOrDusk = period === 'night' || period === 'evening';
    this.lannaMusicTimer -= dt;
    if (this.lannaMusicTimer > 0) return;

    this.lannaMusicTimer = isPalanquin ? 0.23 : inDarkroom ? 0.48 : inTemple ? 0.45 : isNightOrDusk ? 0.4 : 0.34;
    const now = this.ctx.currentTime;
    const step = this.lannaMusicStep % 24;
    this.lannaMusicStep++;
    const out = this.musicGain;

    // Lanna pentatonic motifs (Chiang Mai folk G/D pentatonic, melancholic nocturnal F#/C# Phrygian-Lanna, Sabat Chai minor tension)
    const folkNotes = [
      392, 440, 523.25, 587.33, 659.25, 587.33, 523.25, 440,
      392, 523.25, 659.25, 783.99, 659.25, 587.33, 440, 392,
      329.63, 392, 440, 523.25, 440, 392, 329.63, 293.66,
    ];
    const mistNotes = [
      293.66, 329.63, 392, 440, 392, 349.23, 293.66, 261.63,
      293.66, 392, 440, 523.25, 440, 349.23, 329.63, 293.66,
      220, 261.63, 293.66, 329.63, 293.66, 261.63, 220, 196,
    ];
    const chaseNotes = [
      392, 466.16, 523.25, 466.16, 587.33, 622.25, 587.33, 466.16,
      392, 466.16, 622.25, 698.46, 622.25, 523.25, 466.16, 392,
      349.23, 392, 466.16, 523.25, 466.16, 392, 349.23, 311.13,
    ];
    const freq = (isPalanquin ? chaseNotes : inTemple || isNightOrDusk || inDarkroom ? mistNotes : folkNotes)[step];

    // 1) Sueng (ซึงล้านนา): crisp plucked wood-metal string + double-pick 'ซอยซึง' grace note in daytime folk
    const playSuengNote = (t: number, noteFreq: number, peak: number) => {
      if (!this.ctx) return;
      const sueng = this.ctx.createOscillator();
      const suengHarm = this.ctx.createOscillator();
      const suengFlt = this.ctx.createBiquadFilter();
      const suengGain = this.ctx.createGain();
      sueng.type = 'triangle';
      suengHarm.type = 'sine';
      sueng.frequency.setValueAtTime(noteFreq, t);
      suengHarm.frequency.setValueAtTime(noteFreq * 2, t);
      suengFlt.type = 'lowpass';
      suengFlt.frequency.setValueAtTime(isPalanquin ? 1900 : 1450, t);
      suengFlt.frequency.exponentialRampToValueAtTime(420, t + 0.34);
      suengGain.gain.setValueAtTime(0.0005, t);
      suengGain.gain.linearRampToValueAtTime(peak, t + 0.022);
      suengGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      sueng.connect(suengFlt);
      suengHarm.connect(suengFlt);
      suengFlt.connect(suengGain);
      suengGain.connect(out);
      sueng.start(t);
      suengHarm.start(t);
      sueng.stop(t + 0.36);
      suengHarm.stop(t + 0.36);
    };
    const suengPeak = inDarkroom ? 0.032 : inTemple ? 0.042 : isPalanquin ? 0.062 : 0.058;
    playSuengNote(now, freq, suengPeak);
    if (!isNightOrDusk && !inDarkroom && !inTemple && !isPalanquin && step % 2 === 1) {
      playSuengNote(now + 0.145, freq * 1.5, suengPeak * 0.45);
    }

    // 2) Salor (สะล้อ): expressive bowed fiddle with bow vibrato LFO every 3rd step
    if (step % 3 === 0) {
      const salor = this.ctx.createOscillator();
      const vibLfo = this.ctx.createOscillator();
      const vibGain = this.ctx.createGain();
      const salorFlt = this.ctx.createBiquadFilter();
      const sg = this.ctx.createGain();
      salor.type = 'triangle';
      salor.frequency.setValueAtTime(freq * 0.96, now);
      salor.frequency.linearRampToValueAtTime(freq, now + 0.16);
      vibLfo.frequency.value = 5.2;
      vibGain.gain.value = 3.5;
      vibLfo.connect(vibGain);
      vibGain.connect(salor.frequency);
      salorFlt.type = 'lowpass';
      salorFlt.frequency.value = freq * 2.1;
      salorFlt.Q.value = 1.2;
      sg.gain.setValueAtTime(0.0005, now);
      sg.gain.linearRampToValueAtTime(isPalanquin ? 0.048 : 0.036, now + 0.14);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
      salor.connect(salorFlt);
      salorFlt.connect(sg);
      sg.connect(out);
      salor.start(now);
      vibLfo.start(now);
      salor.stop(now + 0.92);
      vibLfo.stop(now + 0.92);
    }

    // 3) Pi Jum (ปี่จุม): soft warm bamboo reed drone on every 6th step
    if (step % 6 === 0) {
      const pi = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      pi.type = 'sine';
      pi.frequency.setValueAtTime(freq * 0.5, now);
      pi.frequency.linearRampToValueAtTime(freq * 0.504, now + 0.55);
      pg.gain.setValueAtTime(0.0005, now);
      pg.gain.linearRampToValueAtTime(inDarkroom ? 0.025 : 0.038, now + 0.22);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
      pi.connect(pg);
      pg.connect(out);
      pi.start(now);
      pi.stop(now + 1.4);
    }

    // 4) Temple Gong (ฆ้องไชย) in sanctuaries/night + Sabat Chai (กลองสะบัดชัย) + Sawa Cymbals during Palanquin parade
    if (step % 8 === 0 && (inTemple || isNightOrDusk || isPalanquin)) {
      const gong = this.ctx.createOscillator();
      const gg = this.ctx.createGain();
      gong.type = 'sine';
      gong.frequency.setValueAtTime(inTemple ? 196 : 146.83, now);
      gg.gain.setValueAtTime(0.001, now);
      gg.gain.linearRampToValueAtTime(inTemple ? 0.08 : 0.055, now + 0.025);
      gg.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      gong.connect(gg);
      gg.connect(out);
      gong.start(now);
      gong.stop(now + 1.5);
    }

    if (isPalanquin && (step % 2 === 0 || step % 6 === 3)) {
      const drum = this.ctx.createOscillator();
      const dg = this.ctx.createGain();
      drum.type = 'triangle';
      drum.frequency.setValueAtTime(step % 4 === 0 ? 115 : 88, now);
      drum.frequency.exponentialRampToValueAtTime(40, now + 0.16);
      dg.gain.setValueAtTime(0.001, now);
      dg.gain.linearRampToValueAtTime(0.11, now + 0.01);
      dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      drum.connect(dg);
      dg.connect(out);
      drum.start(now);
      drum.stop(now + 0.19);
    } else if (!inDarkroom && step % 4 === 2) {
      // Soft bamboo/brass ching accent (kept gentle so it never sounds shrill)
      const sawa = this.ctx.createOscillator();
      const swg = this.ctx.createGain();
      sawa.type = 'sine';
      sawa.frequency.setValueAtTime(1480, now);
      swg.gain.setValueAtTime(0.0005, now);
      swg.gain.linearRampToValueAtTime(0.008, now + 0.014);
      swg.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      sawa.connect(swg);
      swg.connect(out);
      sawa.start(now);
      sawa.stop(now + 0.26);
    }
  }

  /** Cool Chiang Mai pine wind chimes (กระดิ่งลม) & dusk crickets along Ang Kaew / Wat Chedi */
  public updateLannaAmbience(dt: number, period: TimePeriod, isOutside: boolean, nearTemple: boolean): void {
    if (!this.ctx || !this.masterGain || !this.initialized || this.muted || !isOutside) return;
    this.lannaWindBellTimer -= dt;
    if (this.lannaWindBellTimer > 0) return;

    this.lannaWindBellTimer = nearTemple ? 2.8 + Math.random() * 2.5 : 4.2 + Math.random() * 4.0;
    const now = this.ctx.currentTime;

    if (nearTemple || Math.random() < 0.6) {
      // Brass Lanna temple wind-bell harmonic cluster
      const tones = [1567.98, 2093.0, 2637.02];
      tones.forEach((f, idx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        const t = now + idx * 0.09;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f + Math.random() * 14, t);
        g.gain.setValueAtTime(0.0005, t);
        g.gain.linearRampToValueAtTime(nearTemple ? 0.022 : 0.012, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(t);
        osc.stop(t + 1.2);
      });
    } else if (period === 'night' || period === 'evening') {
      this.playIsaanCicadaBuzz();
    }
  }
}
