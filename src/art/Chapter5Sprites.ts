import * as THREE from 'three';

export type Ch5CharacterKind =
  | 'nuea'
  | 'monk_lanna'
  | 'nan_guard'
  | 'mae_ka_kad'
  | 'senior_ploy'
  | 'palanquin_ghost'
  | 'jao_nang';

function rRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineW = 2.5
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineW;
    ctx.stroke();
  }
}

function drawShadedHead(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  skinLight: string,
  skinDark: string,
  eyeColor = '#111827'
): void {
  // Subtle neck & jawline shadow
  const neckG = ctx.createLinearGradient(cx - 10, cy + r * 0.6, cx + 10, cy + r * 1.45);
  neckG.addColorStop(0, skinDark);
  neckG.addColorStop(1, skinLight);
  rRect(ctx, cx - 10, cy + r * 0.72, 20, 22, 6, neckG, '#1e1b18', 2);

  // Face oval with directional lighting
  const faceG = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.25, r * 0.15, cx, cy, r * 1.08);
  faceG.addColorStop(0, skinLight);
  faceG.addColorStop(1, skinDark);
  ctx.fillStyle = faceG;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.94, r * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 15, 10, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Ears
  [-1, 1].forEach((side) => {
    ctx.fillStyle = skinDark;
    ctx.beginPath();
    ctx.ellipse(cx + side * (r * 0.92), cy + 2, 4.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Expressive eyes, eyebrows, nose shadow & subtle mouth
  ctx.fillStyle = eyeColor;
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.ellipse(cx + side * (r * 0.34), cy + 1, 3.6, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye gleam
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + side * (r * 0.34) - 1, cy - 0.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = eyeColor;

    // Eyebrows
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + side * (r * 0.16), cy - r * 0.26);
    ctx.quadraticCurveTo(cx + side * (r * 0.36), cy - r * 0.36, cx + side * (r * 0.54), cy - r * 0.22);
    ctx.stroke();
  });

  ctx.strokeStyle = 'rgba(80, 42, 24, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.42, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

export function drawCh5CharacterCanvas(
  kind: Ch5CharacterKind,
  frame = 0,
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  // High-res vertical frame where feet touch y = 382 (bottom = 384) so characters NEVER float!
  const w = kind === 'palanquin_ghost' ? 320 : 224;
  const h = 384;
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);

  const bob = frame === 1 || frame === 3 ? -5 : 0;
  const stride = frame === 1 ? 15 : frame === 3 ? -15 : 0;
  const cx = w / 2;

  if (kind === 'palanquin_ghost') {
    // ขบวนเสลี่ยงผีแดง — 4-frame eerie swaying crimson palace litter borne by headless retainers
    const sway = Math.sin((frame / 4) * Math.PI * 2) * 5;
    const aura = ctx.createRadialGradient(cx, 196, 18, cx, 196, 154);
    aura.addColorStop(0, 'rgba(220, 38, 38, 0.48)');
    aura.addColorStop(0.55, 'rgba(127, 29, 29, 0.22)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // 2 headless bearers planted firmly at ground y = 382
    [54, 266].forEach((bx, idx) => {
      const legOff = idx === 0 ? stride * 0.75 : -stride * 0.75;
      rRect(ctx, bx - 16 + legOff, 276, 15, 96, 5, '#170a0d', '#090305');
      rRect(ctx, bx + 2 - legOff, 276, 15, 96, 5, '#241016', '#090305');
      // Foot bindings touching y = 382
      rRect(ctx, bx - 19 + legOff, 368, 22, 14, 5, '#2c1519', '#090305');
      rRect(ctx, bx + legOff * -1, 368, 22, 14, 5, '#2c1519', '#090305');

      const coatG = ctx.createLinearGradient(bx - 24, 152, bx + 24, 282);
      coatG.addColorStop(0, '#7f1d1d');
      coatG.addColorStop(1, '#3b0712');
      rRect(ctx, bx - 24, 154 + sway, 48, 126, 10, coatG, '#140407', 3);

      // Severed neck stump with dripping dark crimson
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(bx, 152 + sway, 17, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx - 6, 154 + sway, 4, 20);
      ctx.fillRect(bx + 3, 154 + sway, 4, 26);

      // Gripping hand raised onto pole
      rRect(ctx, bx - 8, 214 + sway, 16, 22, 6, '#5c3c3c', '#1c0f0f');
    });

    // Twin lacquered teak carrying poles
    rRect(ctx, 18, 218 + sway, 284, 13, 5, '#451a03', '#1c0a00', 2.5);

    // Ornate Lanna crimson & gold palanquin pavilion
    const boxG = ctx.createLinearGradient(88, 110, 232, 226);
    boxG.addColorStop(0, '#991b1b');
    boxG.addColorStop(1, '#450a0a');
    rRect(ctx, 88, 116 + sway, 144, 108, 8, boxG, '#eab308', 4);

    // Two-tier Lanna gable roof with gold Chofa finials
    ctx.fillStyle = '#3b0712';
    ctx.beginPath();
    ctx.moveTo(68, 118 + sway);
    ctx.lineTo(160, 52 + sway);
    ctx.lineTo(252, 118 + sway);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Parted crimson silk curtains revealing golden crown & shadow inside
    rRect(ctx, 124, 132 + sway, 72, 84, 5, '#120306', '#ca8a04', 2);
    rRect(ctx, 138, 152 + sway, 44, 62, 8, '#7f1d1d');
    rRect(ctx, 146, 142 + sway, 28, 14, 3, '#facc15');
    return canvas;
  }

  if (kind === 'nuea') {
    // เหนือ: CMU Fine Arts freshman — shaded mo-hom indigo denim jacket, satchel camera, shoes touching y = 382!
    const legL = 86 + stride;
    const legR = 114 - stride;
    const jeanG = ctx.createLinearGradient(85, 250, 140, 368);
    jeanG.addColorStop(0, '#1e293b');
    jeanG.addColorStop(1, '#0f172a');
    rRect(ctx, legL, 254, 24, 114, 7, jeanG, '#090d16', 2.5);
    rRect(ctx, legR, 254, 24, 114, 7, jeanG, '#090d16', 2.5);
    // Sneakers anchored flush to canvas floor y = 382
    rRect(ctx, legL - 4, 362, 32, 20, 8, '#f1f5f9', '#1e293b', 2.5);
    rRect(ctx, legR - 4, 362, 32, 20, 8, '#f8fafc', '#1e293b', 2.5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(legL - 3, 376, 30, 5);
    ctx.fillRect(legR - 3, 376, 30, 5);

    // Back arm swinging opposite stride
    rRect(ctx, 56 - stride * 0.7, 144 + bob, 20, 82, 9, '#1e3a5f', '#0f172a', 2.5);
    ctx.fillStyle = '#dfa97e';
    ctx.beginPath();
    ctx.arc(66 - stride * 0.7, 232 + bob, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Shaded indigo Lanna mo-hom overshirt over white tee
    const shirtG = ctx.createLinearGradient(72, 134, 152, 260);
    shirtG.addColorStop(0, '#365f9c');
    shirtG.addColorStop(0.55, '#254473');
    shirtG.addColorStop(1, '#172b4d');
    rRect(ctx, 70, 136 + bob, 84, 122, 16, shirtG, '#0f172a', 3);
    rRect(ctx, 98, 138 + bob, 28, 66, 6, '#f8fafc');
    // Traditional pocket & collar stitches
    ctx.strokeStyle = 'rgba(191, 219, 254, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(79, 174 + bob, 18, 22);

    // Leather camera strap + mirrorless camera
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(76, 140 + bob);
    ctx.lineTo(140, 232 + bob);
    ctx.stroke();
    rRect(ctx, 114, 198 + bob, 32, 22, 5, '#0f172a', '#475569', 2);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(130, 209 + bob, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Front arm
    rRect(ctx, 148 + stride * 0.7, 144 + bob, 20, 82, 9, '#2b4c7e', '#0f172a', 2.5);
    ctx.fillStyle = '#e7b892';
    ctx.beginPath();
    ctx.arc(158 + stride * 0.7, 232 + bob, 9.5, 0, Math.PI * 2);
    ctx.fill();

    drawShadedHead(ctx, cx, 86 + bob, 32, '#f2cab0', '#cf9c74');
    // Layered textured dark hair
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(cx, 62 + bob, 34, 22, 0, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 32, 72 + bob);
    ctx.quadraticCurveTo(cx, 52 + bob, cx + 32, 72 + bob);
    ctx.fill();
    return canvas;
  }

  if (kind === 'monk_lanna') {
    // พระครูบาวัดเชิงดอย: rich saffron-ochre Lanna pleated robes + bare sandals grounded at y = 382
    rRect(ctx, 84, 362, 24, 18, 5, '#78350f', '#291509', 2);
    rRect(ctx, 116, 362, 24, 18, 5, '#78350f', '#291509', 2);
    const robeG = ctx.createLinearGradient(68, 134, 156, 368);
    robeG.addColorStop(0, '#c2410c');
    robeG.addColorStop(0.5, '#9a3412');
    robeG.addColorStop(1, '#5c1d0c');
    rRect(ctx, 68, 136 + bob, 88, 232, 16, robeG, '#2e0d05', 3);
    // Monastic draped fold sash (ห่มดองล้านนา)
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(72, 140 + bob);
    ctx.lineTo(152, 272 + bob);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(254, 215, 170, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(92, 200 + bob);
    ctx.lineTo(86, 355 + bob);
    ctx.moveTo(132, 225 + bob);
    ctx.lineTo(136, 355 + bob);
    ctx.stroke();
    drawShadedHead(ctx, cx, 84 + bob, 32, '#e2b38c', '#ba865c');
    return canvas;
  }

  if (kind === 'nan_guard') {
    // ลุงหนาน: Indigo mo-hom tunic, checkered red-black pha kao ma sash, guard boots grounded at y = 382
    rRect(ctx, 84 + stride, 256, 25, 110, 6, '#111827', '#030712', 2.5);
    rRect(ctx, 115 - stride, 256, 25, 110, 6, '#1f2937', '#030712', 2.5);
    rRect(ctx, 80 + stride, 362, 33, 20, 7, '#0f172a', '#020617', 2.5);
    rRect(ctx, 111 - stride, 362, 33, 20, 7, '#0f172a', '#020617', 2.5);

    const tunicG = ctx.createLinearGradient(68, 134, 156, 260);
    tunicG.addColorStop(0, '#1e3a8a');
    tunicG.addColorStop(1, '#0f172a');
    rRect(ctx, 68, 136 + bob, 88, 126, 14, tunicG, '#090d16', 3);
    rRect(ctx, 68, 228 + bob, 88, 24, 4, '#b91c1c', '#450a0a', 2); // Pha kao ma waist sash
    rRect(ctx, 50, 146 + bob, 18, 78, 8, '#172554', '#090d16', 2);
    rRect(ctx, 156, 146 + bob, 18, 78, 8, '#172554', '#090d16', 2);

    drawShadedHead(ctx, cx, 86 + bob, 32, '#d9ab84', '#a87650');
    // Silver salt-and-pepper hair & mustache
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(cx, 62 + bob, 34, 20, 0, Math.PI * 0.92, Math.PI * 2.08);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 12, 97 + bob);
    ctx.lineTo(cx + 12, 97 + bob);
    ctx.stroke();
    return canvas;
  }

  if (kind === 'mae_ka_kad') {
    // แม่คำปัน: Embroidered purple-gold Sinh skirt, cream traditional Lanna blouse, tied hair bun
    rRect(ctx, 84, 362, 24, 20, 6, '#7c2d12', '#291509', 2);
    rRect(ctx, 116, 362, 24, 20, 6, '#7c2d12', '#291509', 2);
    const sinhG = ctx.createLinearGradient(74, 226, 150, 364);
    sinhG.addColorStop(0, '#701a75');
    sinhG.addColorStop(1, '#4a044e');
    rRect(ctx, 74, 228 + bob, 76, 138, 10, sinhG, '#2e022f', 3);
    // Gold woven Teen Jok hem
    rRect(ctx, 74, 330 + bob, 76, 20, 2, '#f59e0b');
    rRect(ctx, 68, 136 + bob, 88, 98, 14, '#fef3c7', '#92400e', 2.5);
    rRect(ctx, 52, 146 + bob, 17, 74, 8, '#fde68a', '#92400e', 2);
    rRect(ctx, 155, 146 + bob, 17, 74, 8, '#fde68a', '#92400e', 2);
    drawShadedHead(ctx, cx, 86 + bob, 31, '#efcaa8', '#c6926a');
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(cx, 62 + bob, 32, 20, 0, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, 44 + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  if (kind === 'senior_ploy') {
    // พี่พลอย: Pleated student skirt, white blouse + cream cardigan, long straight hair, loafers at y = 382
    rRect(ctx, 85, 344, 18, 24, 4, '#e2b28a');
    rRect(ctx, 121, 344, 18, 24, 4, '#e2b28a');
    rRect(ctx, 81, 364, 26, 18, 6, '#18181b', '#020617', 2);
    rRect(ctx, 117, 364, 26, 18, 6, '#18181b', '#020617', 2);
    rRect(ctx, 78, 228 + bob, 68, 122, 10, '#18181b', '#09090b', 3);
    rRect(ctx, 70, 136 + bob, 84, 98, 14, '#fde68a', '#78350f', 2.5);
    rRect(ctx, 98, 138 + bob, 28, 72, 4, '#ffffff');
    // Hair back drape before face
    rRect(ctx, 74, 54 + bob, 76, 112, 24, '#18181b');
    drawShadedHead(ctx, cx, 86 + bob, 30, '#f7d5bc', '#d4a37d');
    return canvas;
  }

  // 'jao_nang': Spirit of Jao Nang Bua Kham — ghostly crimson & gold Lanna royal attire, glowing ruby eyes
  const ghostBodyG = ctx.createLinearGradient(72, 130, 152, 376);
  ghostBodyG.addColorStop(0, '#991b1b');
  ghostBodyG.addColorStop(0.65, '#450a0a');
  ghostBodyG.addColorStop(1, 'rgba(69, 10, 10, 0.25)');
  rRect(ctx, 74, 222 + bob, 76, 156, 10, ghostBodyG, '#7f1d1d', 2.5);
  rRect(ctx, 74, 336 + bob, 76, 16, 2, '#facc15');
  rRect(ctx, 68, 134 + bob, 88, 94, 14, '#991b1b', '#450a0a', 3);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(74, 138 + bob);
  ctx.lineTo(148, 222 + bob);
  ctx.stroke();

  rRect(ctx, 72, 50 + bob, 80, 116, 26, '#09090b');
  drawShadedHead(ctx, cx, 84 + bob, 31, '#e2e8f0', '#94a3b8', '#ef4444');
  // Hair bun + gold jade hairpin glowing above her head
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(cx, 44 + bob, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 22, 46 + bob);
  ctx.lineTo(cx + 26, 36 + bob);
  ctx.stroke();
  return canvas;
}

export function createCh5CharacterTexture(kind: Ch5CharacterKind, frame = 0): THREE.CanvasTexture {
  const c = drawCh5CharacterCanvas(kind, frame);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export function drawCh5ItemIconDataUrl(id: string): string {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141926';
  ctx.beginPath();
  ctx.roundRect(2, 2, 44, 44, 8);
  ctx.fill();

  const glyphMap: Record<string, string> = {
    camera_phone: '📷',
    inhaler: '🌿',
    bicycle: '🚲',
    khao_soi: '🍜',
    sai_oua: '🌭',
    battery_cell: '🔋',
    reel_tape: '📼',
    koom_key: '🗝️',
    slave_ring: '💍',
    jade_hairpin: '🎋',
    lanna_holy_water: '🏺',
    khao_tok_flowers: '💐',
  };
  ctx.font = '26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyphMap[id] ?? '✨', 24, 25);
  return c.toDataURL();
}
