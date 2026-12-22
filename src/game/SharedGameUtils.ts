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

/** Return true on touchscreens or narrow mobile viewports that need on-screen controls. */
export function isTouchControlViewport(): boolean {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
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
