import { AudioVolumeSettings, getAudioVolumes, setAudioVolumes } from '../audio/AudioSettings';
import type { SoundEngine } from '../audio/SoundEngine';
import { isVoiceMuted, setVoiceMuted } from '../audio/VoiceActor';
import { getSubtitleSize, setSubtitleSize, SubtitleSize } from './DialogueEnhancer';
import {
  getTouchControlsPref,
  isDetectiveModeEnabled,
  setDetectiveModeEnabled,
  setTouchControlsPref,
  TouchControlsPref,
} from '../game/SharedGameUtils';

const UI_TRANS_KEY = 'reuan_chan_ui_transparent';
const QUALITY_KEY = 'reuan_chan_graphics_quality';
const DIALECT_KEY = 'reuan_chan_dialect_mode';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type DialectMode = 'local' | 'standard';

export function getDialectMode(): DialectMode {
  if (typeof localStorage === 'undefined') return 'local';
  const stored = localStorage.getItem(DIALECT_KEY);
  if (stored !== 'standard' && stored !== 'local') {
    localStorage.setItem(DIALECT_KEY, 'local');
    return 'local';
  }
  return stored;
}

export function setDialectMode(mode: DialectMode): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(DIALECT_KEY, mode);
  }
  window.dispatchEvent(new CustomEvent('reuan-dialect-changed', { detail: mode }));
}

export function getGraphicsQuality(): GraphicsQuality {
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(QUALITY_KEY) : null;
  if (stored === 'low' || stored === 'medium' || stored === 'high') return stored;
  return 'medium';
}

export function setGraphicsQuality(quality: GraphicsQuality): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(QUALITY_KEY, quality);
  }
  window.dispatchEvent(new CustomEvent('reuan-quality-changed', { detail: quality }));
}

export function getQualityPreset(q: GraphicsQuality = getGraphicsQuality()): {
  quality: GraphicsQuality;
  maxDpr: number;
  shadows: boolean;
  shadowSize: number;
} {
  if (q === 'low') return { quality: 'low', maxDpr: 1.0, shadows: false, shadowSize: 512 };
  if (q === 'high') return { quality: 'high', maxDpr: 1.5, shadows: true, shadowSize: 1024 };
  return { quality: 'medium', maxDpr: 1.0, shadows: true, shadowSize: 512 };
}

function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

export function isUiTransparent(): boolean {
  const stored = localStorage.getItem(UI_TRANS_KEY);
  if (stored === '1') return true;
  if (stored === '0') return false;
  return isTouchDevice();
}

export function setUiTransparent(enabled: boolean): void {
  localStorage.setItem(UI_TRANS_KEY, enabled ? '1' : '0');
  document.body.classList.toggle('ui-transparent', enabled);
}

function markSegmented(groupId: string, activeVal: string): void {
  const grp = document.getElementById(groupId);
  if (!grp) return;
  grp.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.val === activeVal);
  });
}

/**
 * Binds the #btn-settings modal menu with tactile segmented controls
 * synchronized with existing HUD audio, voice, zoom, rules, and transparency state.
 */
export function bindSettingsMenu(sound?: SoundEngine, onExitToMenu?: () => void): void {
  setUiTransparent(isUiTransparent());

  const overlay = document.getElementById('settings-overlay');
  const openBtn = document.getElementById('btn-settings');
  const closeBtn = document.getElementById('settings-close');

  const btnMusic = document.getElementById('btn-music');
  const btnSound = document.getElementById('btn-sound');
  const btnVoice = document.getElementById('btn-voice');
  const btnZoom = document.getElementById('btn-zoom');
  const btnRules = document.getElementById('btn-rules');
  const setRulesBtn = document.getElementById('set-rules');
  const setControlsBtn = document.getElementById('set-controls');
  const setQuickSaveRow = document.getElementById('set-quick-save-row');
  const setQuickSaveBtn = document.getElementById('set-quick-save');
  const setMainMenuRow = document.getElementById('set-main-menu-row');
  const setMainMenuBtn = document.getElementById('set-main-menu');

  const getMusicOn = (): boolean =>
    sound ? sound.isMusicEnabled() : localStorage.getItem('reuan_chan_music_muted') !== '1';
  const applyMusicOn = (on: boolean) => {
    sound?.init();
    if (sound) sound.setMusicEnabled(on);
    else localStorage.setItem('reuan_chan_music_muted', on ? '0' : '1');
    const span = btnMusic?.querySelector('span');
    if (span) span.textContent = on ? 'ดนตรี: เปิด' : 'ดนตรี: ปิด';
    btnMusic?.classList.toggle('muted', !on);
    markSegmented('seg-music', on ? 'on' : 'off');
  };

  const getSoundOn = (): boolean => {
    if (localStorage.getItem('reuan_chan_sound_muted') === '1') return false;
    return !(btnSound?.querySelector('span')?.textContent ?? '').includes('ปิด');
  };
  const getZoomName = (): string =>
    (btnZoom?.querySelector('span')?.textContent ?? 'ระยะ: พอดี').replace('ระยะ:', '').trim() || 'พอดี';

  const bindSlider = (id: string, valId: string, channel: keyof AudioVolumeSettings) => {
    const input = document.getElementById(id) as HTMLInputElement | null;
    const label = document.getElementById(valId);
    if (!input) return;
    input.addEventListener('input', () => {
      const num = Math.max(0, Math.min(100, Number(input.value) || 0));
      if (label) label.textContent = `${num}%`;
      const updated = setAudioVolumes({ [channel]: num / 100 });
      sound?.applyVolumes(updated);
    });
  };
  bindSlider('vol-master', 'vol-master-val', 'master');
  bindSlider('vol-music', 'vol-music-val', 'music');
  bindSlider('vol-sfx', 'vol-sfx-val', 'sfx');
  bindSlider('vol-voice', 'vol-voice-val', 'voice');

  const syncStates = () => {
    markSegmented('seg-quality', getGraphicsQuality());
    markSegmented('seg-ui-trans', document.body.classList.contains('ui-transparent') ? '1' : '0');
    markSegmented('seg-touch-ui', getTouchControlsPref());
    markSegmented('seg-subtitle', getSubtitleSize());
    markSegmented('seg-dialect', getDialectMode());
    markSegmented('seg-detective', isDetectiveModeEnabled() ? '1' : '0');
    const vols = getAudioVolumes();
    (['master', 'music', 'sfx', 'voice'] as const).forEach((ch) => {
      const pct = Math.round(vols[ch] * 100);
      const inp = document.getElementById(`vol-${ch}`) as HTMLInputElement | null;
      const lbl = document.getElementById(`vol-${ch}-val`);
      if (inp) inp.value = String(pct);
      if (lbl) lbl.textContent = `${pct}%`;
    });
    const musicOn = getMusicOn();
    markSegmented('seg-music', musicOn ? 'on' : 'off');
    const mSpan = btnMusic?.querySelector('span');
    if (mSpan) mSpan.textContent = musicOn ? 'ดนตรี: เปิด' : 'ดนตรี: ปิด';
    btnMusic?.classList.toggle('muted', !musicOn);
    markSegmented('seg-sound', getSoundOn() ? 'on' : 'off');
    markSegmented('seg-voice', isVoiceMuted() ? 'off' : 'on');
    markSegmented('seg-zoom', getZoomName());
    const onTitle = !document.getElementById('title-screen')?.classList.contains('hidden');
    setMainMenuRow?.classList.toggle('hidden', onTitle);
    setQuickSaveRow?.classList.toggle('hidden', onTitle);
  };

  const openModal = () => {
    syncStates();
    overlay?.classList.remove('hidden');
  };

  const closeModal = () => {
    overlay?.classList.add('hidden');
  };

  openBtn?.addEventListener('click', openModal);
  closeBtn?.addEventListener('click', closeModal);
  setMainMenuBtn?.addEventListener('click', () => {
    closeModal();
    onExitToMenu?.();
  });
  overlay?.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay && !overlay.classList.contains('hidden')) {
      closeModal();
    }
  });

  btnMusic?.addEventListener('click', () => {
    (document.activeElement as HTMLElement | null)?.blur();
    applyMusicOn(!getMusicOn());
  });

  document.getElementById('seg-music')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    if (!btn) return;
    applyMusicOn(btn.dataset.val === 'on');
  });

  document.getElementById('seg-quality')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    const val = btn?.dataset.val;
    if (val === 'low' || val === 'medium' || val === 'high') {
      setGraphicsQuality(val);
      syncStates();
    }
  });

  document.getElementById('seg-ui-trans')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    if (!btn) return;
    setUiTransparent(btn.dataset.val === '1');
    syncStates();
  });

  document.getElementById('seg-touch-ui')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    const val = btn?.dataset.val;
    if (val === 'auto' || val === 'on' || val === 'off') {
      setTouchControlsPref(val as TouchControlsPref);
      syncStates();
    }
  });

  document.getElementById('seg-subtitle')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    const val = btn?.dataset.val;
    if (val === 'small' || val === 'medium' || val === 'large') {
      setSubtitleSize(val as SubtitleSize);
      syncStates();
    }
  });

  document.getElementById('seg-dialect')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    const val = btn?.dataset.val;
    if (val === 'local' || val === 'standard') {
      setDialectMode(val);
      syncStates();
    }
  });

  document.getElementById('seg-detective')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    if (!btn) return;
    setDetectiveModeEnabled(btn.dataset.val === '1');
    syncStates();
  });

  document.getElementById('seg-sound')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    if (!btn) return;
    const wantOn = btn.dataset.val === 'on';
    if (getSoundOn() !== wantOn) {
      const before = localStorage.getItem('reuan_chan_sound_muted');
      btnSound?.click();
      // If on title screen (no engine bound yet), update storage & label directly
      if (localStorage.getItem('reuan_chan_sound_muted') === before) {
        localStorage.setItem('reuan_chan_sound_muted', wantOn ? '0' : '1');
        const span = btnSound?.querySelector('span');
        if (span) span.textContent = wantOn ? 'เสียง: เปิด' : 'เสียง: ปิด';
        btnSound?.classList.toggle('muted', !wantOn);
      }
      setTimeout(syncStates, 0);
    }
  });

  document.getElementById('seg-voice')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    if (!btn) return;
    const wantMute = btn.dataset.val === 'off';
    if (isVoiceMuted() !== wantMute) {
      if (btnVoice) {
        btnVoice.click();
      } else {
        setVoiceMuted(wantMute);
      }
      setTimeout(syncStates, 0);
    }
  });

  document.getElementById('seg-zoom')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    const target = btn?.dataset.val;
    if (!target || !btnZoom) return;
    for (let i = 0; i < 3; i++) {
      if (getZoomName() === target) break;
      btnZoom.click();
    }
    setTimeout(syncStates, 0);
  });

  setRulesBtn?.addEventListener('click', () => {
    closeModal();
    btnRules?.click();
  });

  setControlsBtn?.addEventListener('click', () => {
    closeModal();
    openControlsGuideModal();
  });

  setQuickSaveBtn?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('reuan-quick-save'));
    closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyK' && !e.ctrlKey && !e.metaKey) {
      const titleHidden = document.getElementById('title-screen')?.classList.contains('hidden') ?? true;
      const modalOpen = !(document.getElementById('modal-backdrop')?.classList.contains('hidden') ?? true);
      if (titleHidden && !modalOpen) {
        e.preventDefault();
        openControlsGuideModal();
      }
    }
  });

  syncStates();
}

export function openControlsGuideModal(): void {
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalClose = document.getElementById('modal-close');
  if (!modalBackdrop || !modalTitle || !modalBody) return;
  modalTitle.textContent = 'คู่มือการควบคุม & คีย์ลัดในเกม (Desktop & Mobile)';
  modalBody.innerHTML = `
    <p class="modal-lead">ควบคุมตัวละครและการสืบสวนได้ครบทุกบทด้วยคีย์ลัดหรือปุ่มสัมผัสบนหน้าจอ:</p>
    <div class="controls-grid">
      <div class="control-chip"><span>เดินซ้าย / ขวา</span><span class="control-kbd">A / D หรือ ◄ ►</span></div>
      <div class="control-chip"><span>วิ่งเร่งฝีเท้า</span><span class="control-kbd">Shift</span></div>
      <div class="control-chip"><span>สำรวจ / คุย / หลบซ่อน</span><span class="control-kbd">E หรือ Space</span></div>
      <div class="control-chip"><span>เปิด–ปิดไฟฉาย</span><span class="control-kbd">F</span></div>
      <div class="control-chip"><span>ถ่ายภาพหลักฐาน / ย่อง</span><span class="control-kbd">C</span></div>
      <div class="control-chip"><span>ขึ้น / ลงบันได</span><span class="control-kbd">W / S</span></div>
      <div class="control-chip"><span>เปิดกฎประจำด่าน</span><span class="control-kbd">R</span></div>
      <div class="control-chip"><span>เปิดสมุดบันทึก &amp; อัลบั้ม</span><span class="control-kbd">N</span></div>
      <div class="control-chip"><span>เปิดแผนผังแผนที่</span><span class="control-kbd">M</span></div>
      <div class="control-chip"><span>เปิดประวัติบทสนทนา</span><span class="control-kbd">H</span></div>
      <div class="control-chip"><span>สลับไอเทมด่วน</span><span class="control-kbd">1 – 9</span></div>
      <div class="control-chip"><span>ปิดหน้าต่าง / เมนู</span><span class="control-kbd">Esc</span></div>
    </div>
    <p class="modal-muted">ทิปมือถือ: ใช้ D-Pad ซ้าย–ขวา, จีบสองนิ้วบนฉากเพื่อซูมเข้า–ออก และกดตั้งค่าเพื่อปรับคุณภาพภาพหรือบันทึกเกมด่วนได้ทันที</p>
  `;
  modalBackdrop.classList.remove('hidden');

  const closeControls = () => {
    modalBackdrop.classList.add('hidden');
    window.removeEventListener('keydown', onEsc);
  };
  const onEsc = (e: KeyboardEvent) => {
    if (e.code === 'Escape') closeControls();
  };
  modalClose?.addEventListener('click', closeControls, { once: true });
  modalBackdrop.addEventListener(
    'click',
    (e) => {
      if (e.target === modalBackdrop) closeControls();
    },
    { once: true }
  );
  window.addEventListener('keydown', onEsc);
}
