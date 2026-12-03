export type SubtitleSize = 'small' | 'medium' | 'large';

export interface DialogueHistoryItem {
  speaker: string;
  role: string;
  text: string;
  choiceTaken?: string;
  timestamp: string;
}

const SUBTITLE_SIZE_KEY = 'reuan_chan_subtitle_size_v1';
const MAX_HISTORY_ITEMS = 80;

const historyLog: DialogueHistoryItem[] = [];
let enhancedBound = false;
let highlightedChoiceIdx = -1;
let observer: MutationObserver | null = null;

export function getSubtitleSize(): SubtitleSize {
  if (typeof localStorage === 'undefined') return 'medium';
  const val = localStorage.getItem(SUBTITLE_SIZE_KEY);
  if (val === 'small' || val === 'large' || val === 'medium') return val;
  return 'medium';
}

export function setSubtitleSize(size: SubtitleSize): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SUBTITLE_SIZE_KEY, size);
  }
  if (typeof document !== 'undefined') {
    document.body.classList.remove('sub-small', 'sub-medium', 'sub-large');
    document.body.classList.add(`sub-${size}`);
  }
}

export function recordDialogueEntry(speaker: string, role: string, text: string, choiceTaken?: string): void {
  const cleanText = text.trim();
  if (!cleanText) return;
  const last = historyLog[historyLog.length - 1];
  if (last && last.speaker === speaker && last.text === cleanText && !choiceTaken) return;
  const now = new Date();
  const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  historyLog.push({ speaker, role, text: cleanText, choiceTaken, timestamp });
  if (historyLog.length > MAX_HISTORY_ITEMS) {
    historyLog.splice(0, historyLog.length - MAX_HISTORY_ITEMS);
  }
}

export function getDialogueHistory(): DialogueHistoryItem[] {
  return [...historyLog];
}

export function clearDialogueHistory(): void {
  historyLog.length = 0;
}

function decorateChoiceButtons(): HTMLButtonElement[] {
  const container = document.getElementById('dialogue-choices');
  if (!container) return [];
  const btns = Array.from(container.querySelectorAll<HTMLButtonElement>('.choice-btn'));
  if (btns.length === 0) {
    highlightedChoiceIdx = -1;
    return [];
  }

  btns.forEach((btn, idx) => {
    if (!btn.dataset.choiceNumbered) {
      btn.dataset.choiceNumbered = '1';
      const raw = (btn.textContent ?? '').replace(/^>\s*/, '').trim();
      btn.textContent = `[${idx + 1}] ${raw}`;
      btn.addEventListener('click', () => {
        const spk = document.getElementById('dialogue-speaker')?.textContent ?? 'ผู้เล่น';
        recordDialogueEntry(spk, 'เลือกคำตอบ', raw, raw);
      });
    }
    btn.classList.toggle('is-key-selected', idx === highlightedChoiceIdx);
  });

  if (highlightedChoiceIdx < 0 || highlightedChoiceIdx >= btns.length) {
    highlightedChoiceIdx = 0;
    btns[0]?.classList.add('is-key-selected');
  }
  return btns;
}

export function openDialogueHistoryModal(): void {
  const overlay = document.getElementById('dialogue-history-overlay');
  const body = document.getElementById('dialogue-history-body');
  if (!overlay || !body) return;
  const items = getDialogueHistory();
  if (items.length === 0) {
    body.innerHTML = '<p class="history-empty">ยังไม่มีประวัติบทสนทนาในรอบนี้</p>';
  } else {
    body.innerHTML = items
      .slice()
      .reverse()
      .map(
        (it) => `<div class="history-entry${it.choiceTaken ? ' is-choice' : ''}">
          <div class="history-meta"><strong>${escapeHtml(it.speaker)}</strong> <span>${escapeHtml(it.role)}</span><time>${it.timestamp}</time></div>
          <p>${escapeHtml(it.text)}</p>
        </div>`
      )
      .join('');
  }
  overlay.classList.remove('hidden');
}

export function closeDialogueHistoryModal(): void {
  document.getElementById('dialogue-history-overlay')?.classList.add('hidden');
}

function updatePortraitMoodFrame(speaker: string, role: string): void {
  const wrap = document.querySelector('.dialogue-portrait-wrap');
  if (!wrap) return;
  const tag = `${speaker} ${role}`.toLowerCase();
  wrap.classList.remove('mood-ghost', 'mood-monk', 'mood-player', 'mood-suspect');
  if (/ผี|วิญญาณ|กระสือ|ปอบ|พริม|นางรำ|เสลี่ยง/.test(tag)) {
    wrap.classList.add('mood-ghost');
  } else if (/หลวง|พระ|หมอธรรม/.test(tag)) {
    wrap.classList.add('mood-monk');
  } else if (/หน้าเปลี่ยนสี|พิรุธ|ผิดปกติ|ต้อม|เสี่ย|ก้อง|สมชาย|วิไล/.test(tag)) {
    wrap.classList.add('mood-suspect');
  } else if (/ต้น|หนุ่ม|ภีม|มั่น|กล้อง|พรานเข้ม/.test(tag)) {
    wrap.classList.add('mood-player');
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Installs global dialogue enhancements across ALL 6 chapters without modifying every engine:
 * - [1]-[4] & ArrowUp/ArrowDown + Enter keyboard choice selection
 * - Automatic transcript logging into Dialogue History ([H] or button)
 * - Subtitle font scaling
 */
export function bindGlobalDialogueEnhancements(): void {
  if (typeof document === 'undefined') return;
  setSubtitleSize(getSubtitleSize());
  if (enhancedBound) return;
  enhancedBound = true;

  const dBox = document.getElementById('dialogue-box');
  const dText = document.getElementById('dialogue-text');
  const dChoices = document.getElementById('dialogue-choices');
  const histBtn = document.getElementById('btn-dialogue-history');
  const histClose = document.getElementById('dialogue-history-close');
  const histOverlay = document.getElementById('dialogue-history-overlay');

  histBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    openDialogueHistoryModal();
  });
  histClose?.addEventListener('click', closeDialogueHistoryModal);
  histOverlay?.addEventListener('click', (e) => {
    if (e.target === histOverlay) closeDialogueHistoryModal();
  });

  if (dBox && dText && dChoices) {
    observer = new MutationObserver(() => {
      if (!dBox.classList.contains('hidden')) {
        const spk = document.getElementById('dialogue-speaker')?.textContent ?? '';
        const role = document.getElementById('dialogue-role')?.textContent ?? '';
        const txt = dText.textContent ?? '';
        updatePortraitMoodFrame(spk, role);
        recordDialogueEntry(spk, role, txt);
      }
      decorateChoiceButtons();
    });
    observer.observe(dBox, { attributes: true, attributeFilter: ['class'] });
    observer.observe(dText, { childList: true, characterData: true, subtree: true });
    observer.observe(dChoices, { childList: true });
  }

  // Capture phase listener runs BEFORE per-chapter engine keydown handlers so Arrow/1-4/Enter
  // cleanly select choices or close history without accidentally skipping dialogue lines.
  window.addEventListener(
    'keydown',
    (e) => {
      if (histOverlay && !histOverlay.classList.contains('hidden')) {
        if (e.code === 'Escape' || e.code === 'KeyH') {
          e.preventDefault();
          e.stopPropagation();
          closeDialogueHistoryModal();
        }
        return;
      }

      if (e.code === 'KeyH' && document.getElementById('title-screen')?.classList.contains('hidden')) {
        const modalBackdrop = document.getElementById('modal-backdrop');
        const settingsOverlay = document.getElementById('settings-overlay');
        if (
          (!modalBackdrop || modalBackdrop.classList.contains('hidden')) &&
          (!settingsOverlay || settingsOverlay.classList.contains('hidden'))
        ) {
          e.preventDefault();
          e.stopPropagation();
          openDialogueHistoryModal();
          return;
        }
      }

      if (!dBox || dBox.classList.contains('hidden')) return;
      const btns = decorateChoiceButtons();
      if (btns.length === 0) return;

      const digitMatch = /^Digit([1-9])$/.exec(e.code) ?? /^Numpad([1-9])$/.exec(e.code);
      if (digitMatch) {
        const idx = Number(digitMatch[1]) - 1;
        if (idx >= 0 && idx < btns.length) {
          e.preventDefault();
          e.stopPropagation();
          btns[idx].click();
        }
        return;
      }

      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        e.stopPropagation();
        highlightedChoiceIdx = (highlightedChoiceIdx + 1) % btns.length;
        decorateChoiceButtons();
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        e.stopPropagation();
        highlightedChoiceIdx = (highlightedChoiceIdx - 1 + btns.length) % btns.length;
        decorateChoiceButtons();
      } else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') {
        const targetBtn = btns[highlightedChoiceIdx >= 0 ? highlightedChoiceIdx : 0];
        if (targetBtn) {
          e.preventDefault();
          e.stopPropagation();
          targetBtn.click();
        }
      }
    },
    true
  );
}
