const LEADING_EMOJI_RE = /^(?:[\u{1F300}-\u{1FAFF}\u2600-\u27BF][\uFE0F\u200D]*\s*)+/u;
const ANY_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF][\uFE0F\u200D]*/gu;

/** Remove leading decorative pictographs so UI toasts stay crisp and consistent. */
export function stripLeadingUiEmoji(text: string): string {
  return text.replace(LEADING_EMOJI_RE, '').trimStart();
}

/** Remove all OS pictograph emojis anywhere in UI text for consistent antique-horror styling. */
export function stripAllUiEmoji(text: string): string {
  return text.replace(ANY_EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
}

const TOUCH_UI_PREF_KEY = 'reuan_chan_touch_controls_v1';
export type TouchControlsPref = 'auto' | 'on' | 'off';

let sawRuntimeTouchInput = false;
let touchWatchInstalled = false;

function ensureTouchWatchInstalled(): void {
  if (touchWatchInstalled || typeof window === 'undefined') return;
  touchWatchInstalled = true;
  const markTouch = () => {
    if (sawRuntimeTouchInput) return;
    sawRuntimeTouchInput = true;
    window.dispatchEvent(new CustomEvent('reuan-touch-controls-changed'));
  };
  window.addEventListener('touchstart', markTouch, { passive: true, capture: true });
  window.addEventListener(
    'pointerdown',
    (ev) => {
      if (ev.pointerType === 'touch') markTouch();
    },
    { passive: true, capture: true }
  );
}

export function getTouchControlsPref(): TouchControlsPref {
  try {
    const v = localStorage.getItem(TOUCH_UI_PREF_KEY);
    if (v === 'on' || v === 'off') return v;
  } catch {}
  return 'auto';
}

export function setTouchControlsPref(pref: TouchControlsPref): void {
  try {
    localStorage.setItem(TOUCH_UI_PREF_KEY, pref);
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reuan-touch-controls-changed'));
  }
}

/** Return true on touchscreens, mobile browsers, or narrow viewports that need on-screen controls. */
export function isTouchControlViewport(): boolean {
  if (typeof window === 'undefined') return false;
  ensureTouchWatchInstalled();
  const pref = getTouchControlsPref();
  if (pref === 'on') return true;
  if (pref === 'off') return false;
  if (sawRuntimeTouchInput) return true;
  const mm = typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
  const coarse = Boolean(
    mm?.('(pointer: coarse)').matches ||
      mm?.('(any-pointer: coarse)').matches ||
      mm?.('(hover: none)').matches
  );
  const mobileUa = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent || '');
  return (
    coarse ||
    mobileUa ||
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    window.innerWidth <= 960
  );
}

/** Strip PC keyboard shortcut badges (e.g. [E], [B], [W]/[S]) on touch viewports so prompts stay clean. */
export function formatInteractLabelForDevice(label: string): string {
  if (!isTouchControlViewport()) return label;
  return label
    .replace(/กด\s*\[W\]\s*ขึ้น\s*\/\s*\[S\]\s*ลงบันได/g, 'ใช้ปุ่มขึ้น / ลงบันได')
    .replace(/กด\s*\[W\]\s*/g, 'ใช้ปุ่มขึ้น ')
    .replace(/กด\s*\[S\]\s*/g, 'ใช้ปุ่มลง ')
    .replace(/กด\s*\[[A-Z0-9\s/]+\]\s*/gi, '')
    .replace(/\s*\[[A-Z0-9\s/]+\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function showSharedToast(container: HTMLElement, msg: string, horror = false, durationMs = 4000): void {
  const clean = stripAllUiEmoji(msg);
  if (!clean) return;
  const existing = Array.from(container.children).find((c) => c.textContent === clean);
  if (existing) return;
  while (container.children.length >= 3) {
    container.firstElementChild?.remove();
  }
  const el = document.createElement('div');
  el.className = `toast ${horror ? 'horror' : ''}`;
  el.textContent = clean;
  container.appendChild(el);
  setTimeout(() => el.remove(), durationMs);
}

export function formatClock24(gameMinutes: number): string {
  const m = Math.floor(gameMinutes) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const DETECTIVE_MODE_KEY = 'reuan_chan_detective_mode_v1';

/** When enabled, HUD navigation hides exact meter GPS distances so players rely on clues and notebook. */
export function isDetectiveModeEnabled(): boolean {
  try {
    return localStorage.getItem(DETECTIVE_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function safeStorageGet(storage: Pick<Storage, 'getItem'>, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(storage: Pick<Storage, 'setItem'>, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function setDetectiveModeEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(DETECTIVE_MODE_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent('reuan-detective-mode-changed', { detail: { enabled } }));
  } catch {}
}
