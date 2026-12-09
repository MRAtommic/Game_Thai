import { HudIconKey, iconLabel } from '../ui/HudIcons';

export interface RuleEntry {
  number: string;
  title: string;
  desc: string;
}

export interface ClueEntry {
  title: string;
  detail: string;
}

export interface MapZoneEntry {
  title: string;
  detail?: string;
  current?: boolean;
}

export interface EndingModalAction {
  id: string;
  label: string;
  primary?: boolean;
}

export function buildRulesModalHtml(rules: RuleEntry[], introHtml = ''): string {
  const cards = rules
    .map(
      (r) =>
        `<div class="rule-card"><div class="rule-title">${r.number} ${r.title}</div><div>${r.desc}</div></div>`
    )
    .join('');
  return `${introHtml}${cards}`;
}

export function buildNotebookModalHtml(
  clues: ClueEntry[],
  emptyText: string,
  headerNoteHtml = '',
  albumHtml = '',
  photoCount = 0
): string {
  const clueHtml =
    clues.length === 0
      ? `<p class="modal-muted">${emptyText}</p>`
      : clues
          .map((c) => `<div class="clue-item"><div class="clue-title">${c.title}</div><div>${c.detail}</div></div>`)
          .join('');
  const photoSection = albumHtml
    ? `<h4 class="modal-heading-gold">อัลบั้มภาพถ่ายหลักฐาน (${photoCount})</h4>${albumHtml}`
    : '';
  return `${headerNoteHtml}${clueHtml}${photoSection}`;
}

export function buildMapModalHtml(zones: MapZoneEntry[], footerNoteHtml = ''): string {
  const rows = zones
    .map(
      (z) =>
        `<div class="map-floor${z.current ? ' current' : ''}"><strong>${z.title}</strong>${
          z.current ? ' <span class="badge">อยู่ตรงนี้</span>' : ''
        }${z.detail ? `<div class="map-floor-sub">${z.detail}</div>` : ''}</div>`
    )
    .join('');
  return `${rows}${footerNoteHtml}`;
}

export function buildEndingModalHtml(
  subtitle: string,
  narrativeHtml: string,
  rankSummaryHtml: string,
  metaLineHtml: string,
  actions: EndingModalAction[]
): string {
  const btns = actions
    .map((a) => `<button id="${a.id}" class="${a.primary ? 'primary-btn' : 'secondary-btn'}">${a.label}</button>`)
    .join('');
  return `
    <h3 class="modal-ending-sub">${subtitle}</h3>
    ${narrativeHtml}
    ${rankSummaryHtml}
    <div class="modal-ending-meta">${metaLineHtml}</div>
    <div class="modal-actions">${btns}</div>
  `;
}

export function buildSleepModalHtml(
  leadText: string,
  options: { attr: string; value: string | number; label: string; icon?: HudIconKey; primary?: boolean }[],
  saveBtnId?: string,
  saveInGrid = false
): string {
  const btns = options
    .map((o) => {
      const content = o.icon ? iconLabel(o.icon, o.label) : o.label;
      return `<button class="${o.primary ? 'primary-btn' : 'secondary-btn'}" ${o.attr}="${o.value}">${content}</button>`;
    })
    .join('');
  const saveGridBtn =
    saveBtnId && saveInGrid
      ? `<button class="secondary-btn modal-grid-span" id="${saveBtnId}">${iconLabel('save', 'บันทึกเกมตอนนี้')}</button>`
      : '';
  const saveFooterBtn =
    saveBtnId && !saveInGrid
      ? `<div class="modal-btn-full"><button id="${saveBtnId}" class="secondary-btn modal-btn-full">${iconLabel('save', 'บันทึกเกมตอนนี้')}</button></div>`
      : '';
  return `
    <p class="modal-lead">${leadText}</p>
    <div class="modal-grid-2">${btns}${saveGridBtn}</div>
    ${saveFooterBtn}
  `;
}

export function buildShopListHtml(
  leadText: string,
  items: { id?: string; attr?: string; attrVal?: string; icon?: HudIconKey; label: string; primary?: boolean }[]
): string {
  const btns = items
    .map((it) => {
      const idAttr = it.id ? ` id="${it.id}"` : '';
      const dataAttr = it.attr ? ` ${it.attr}="${it.attrVal ?? ''}"` : '';
      const content = it.icon ? iconLabel(it.icon, it.label) : it.label;
      return `<button class="${it.primary ? 'primary-btn' : 'secondary-btn'}"${idAttr}${dataAttr}>${content}</button>`;
    })
    .join('');
  return `<p class="modal-lead">${leadText}</p><div class="modal-stack">${btns}</div>`;
}
