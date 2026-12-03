export type HudIconKey =
  | 'flashlight'
  | 'camera'
  | 'bike'
  | 'sprint'
  | 'shotgun'
  | 'bow'
  | 'torch'
  | 'boat'
  | 'horse'
  | 'shield'
  | 'coin'
  | 'battery'
  | 'heart'
  | 'water'
  | 'charm'
  | 'history';

const SVG_ATTRS =
  'class="hud-svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

export const HUD_SVG: Record<HudIconKey, string> = {
  flashlight: `<svg ${SVG_ATTRS}><path d="M18 6 6 18"/><path d="m15 3 6 6-3 3-6-6 3-3Z"/><path d="m6 18-3 3"/><path d="M9 12 4 7"/></svg>`,
  camera: `<svg ${SVG_ATTRS}><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"/><circle cx="12" cy="13" r="3"/></svg>`,
  bike: `<svg ${SVG_ATTRS}><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`,
  sprint: `<svg ${SVG_ATTRS}><path d="M13 4v4l3 2 3-1"/><path d="M9 12l2-3 2 2-2 4-4 3"/><path d="m14 14 2 6"/><circle cx="14" cy="4" r="1.5"/></svg>`,
  shotgun: `<svg ${SVG_ATTRS}><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><circle cx="12" cy="12" r="2"/></svg>`,
  bow: `<svg ${SVG_ATTRS}><path d="M5 19c4-4 10-4 14-14"/><path d="M19 5l-5 14"/><line x1="4" y1="4" x2="20" y2="20"/><polyline points="15 4 20 4 20 9"/></svg>`,
  torch: `<svg ${SVG_ATTRS}><path d="M12 3c2 2.5 3 4.5 3 6.5a3 3 0 1 1-6 0C9 7.5 10 5.5 12 3Z"/><path d="M10 13h4l-1 8h-2l-1-8Z"/></svg>`,
  boat: `<svg ${SVG_ATTRS}><path d="M2 17s2 2 5 2 5-2 5-2 2 2 5 2 5-2 5-2"/><path d="M4 13h16l-2 4H6l-2-4Z"/><path d="M12 4v9"/><path d="m12 5 5 5h-5"/></svg>`,
  horse: `<svg ${SVG_ATTRS}><path d="M5 20v-6l4-5 3-5 4 2 2 4-3 2v8"/><path d="M9 14h5"/></svg>`,
  shield: `<svg ${SVG_ATTRS}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>`,
  coin: `<svg ${SVG_ATTRS}><circle cx="12" cy="12" r="8"/><path d="M12 7v10"/><path d="M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/></svg>`,
  battery: `<svg ${SVG_ATTRS}><rect x="2" y="7" width="16" height="10" rx="2"/><line x1="22" y1="11" x2="22" y2="13"/><line x1="6" y1="10" x2="6" y2="14"/><line x1="10" y1="10" x2="10" y2="14"/></svg>`,
  heart: `<svg ${SVG_ATTRS}><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
  water: `<svg ${SVG_ATTRS}><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
  charm: `<svg ${SVG_ATTRS}><polygon points="12 2 14.9 8.6 22 9.3 16.6 14 18.2 21 12 17.3 5.8 21 7.4 14 2 9.3 9.1 8.6 12 2"/></svg>`,
  history: `<svg ${SVG_ATTRS}><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>`,
};

export function setTouchButtonIcon(
  el: HTMLElement | null | undefined,
  icon: HudIconKey,
  label?: string,
  active?: boolean
): void {
  if (!el) return;
  el.innerHTML = label ? `${HUD_SVG[icon]}<span>${label}</span>` : HUD_SVG[icon];
  if (active !== undefined) {
    el.classList.toggle('active', active);
  }
}

export function hudStat(icon: HudIconKey, text: string): string {
  return `<span class="hud-stat">${HUD_SVG[icon]}<span>${text}</span></span>`;
}
