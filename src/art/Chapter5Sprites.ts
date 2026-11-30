import * as THREE from 'three';

export type Ch5CharacterKind =
  | 'nuea'
  | 'monk_lanna'
  | 'nan_guard'
  | 'mae_ka_kad'
  | 'senior_ploy'
  | 'palanquin_ghost'
  | 'jao_nang';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawCircle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCh5CharacterCanvas(
  kind: Ch5CharacterKind,
  frame = 0,
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  const w = kind === 'palanquin_ghost' ? 196 : 128;
  const h = 192;
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);

  const bob = frame === 1 || frame === 3 ? -3.5 : 0;
  const stride = frame === 1 ? 10 : frame === 3 ? -10 : 0;

  if (kind === 'palanquin_ghost') {
    // Khabuan Daeng — Headless Crimson Royal Palanquin Procession!
    const sway = Math.sin((frame / 4) * Math.PI * 2) * 3;
    // Crimson eerie aura behind palanquin
    const aura = ctx.createRadialGradient(98, 96, 12, 98, 96, 94);
    aura.addColorStop(0, 'rgba(220, 38, 38, 0.52)');
    aura.addColorStop(0.65, 'rgba(127, 29, 29, 0.25)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // 2 headless palanquin bearers (front & back in silhouette dark crimson livery)
    [34, 162].forEach((bx, idx) => {
      const legOff = idx === 0 ? stride * 0.6 : -stride * 0.6;
      drawRoundedRect(ctx, bx - 9 + legOff, 124, 9, 46, 3, '#1f1014');
      drawRoundedRect(ctx, bx + 1 - legOff, 124, 9, 46, 3, '#2b1218');
      drawRoundedRect(ctx, bx - 14, 72 + sway, 28, 56, 6, '#58111a');
      // Jagged severed neck stump instead of head!
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(bx, 71 + sway, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx - 4, 73 + sway, 3, 10);
      ctx.fillRect(bx + 2, 73 + sway, 2, 13);
    });

    // Long wooden carrying poles
    drawRoundedRect(ctx, 14, 104 + sway, 168, 7, 3, '#451a03');

    // Ornate Lanna crimson & gold roofed palanquin box
    drawRoundedRect(ctx, 56, 56 + sway, 84, 52, 5, '#7f1d1d');
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(58, 58 + sway, 80, 48);

    // Sweeping Lanna gable roof on palanquin
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.moveTo(46, 58 + sway);
    ctx.lineTo(98, 28 + sway);
    ctx.lineTo(150, 58 + sway);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Parted crimson curtains revealing shadowy headless noblewoman silhouette inside
    drawRoundedRect(ctx, 78, 66 + sway, 40, 38, 3, '#140608');
    drawRoundedRect(ctx, 85, 74 + sway, 26, 28, 5, '#991b1b');
    drawRoundedRect(ctx, 90, 74 + sway, 16, 8, 2, '#facc15');
    return canvas;
  }

  if (kind === 'nuea') {
    // เหนือ: CMU Fine Arts freshman (mo-hom/indigo denim overshirt + sling camera)
    drawRoundedRect(ctx, 51 + stride, 122, 13, 52, 4, '#1e293b');
    drawRoundedRect(ctx, 67 - stride, 122, 13, 52, 4, '#273549');
    drawRoundedRect(ctx, 49 + stride, 166, 17, 9, 4, '#f1f5f9');
    drawRoundedRect(ctx, 65 - stride, 166, 17, 9, 4, '#f1f5f9');

    drawRoundedRect(ctx, 35 - stride * 0.7, 72 + bob, 11, 36, 5, '#1e3a5f');
    drawCircle(ctx, 40 - stride * 0.7, 110 + bob, 5, '#e2b28a');

    drawRoundedRect(ctx, 42, 68 + bob, 44, 58, 9, '#2b4c7e');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(58, 70 + bob, 12, 24);
    // Camera strap & camera on chest
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(45, 70 + bob);
    ctx.lineTo(78, 116 + bob);
    ctx.stroke();
    drawRoundedRect(ctx, 64, 96 + bob, 16, 12, 3, '#0f172a');
    drawCircle(ctx, 72, 102 + bob, 4, '#38bdf8');

    drawRoundedRect(ctx, 82 + stride * 0.7, 72 + bob, 11, 36, 5, '#1e3a5f');
    drawCircle(ctx, 87 + stride * 0.7, 110 + bob, 5, '#e2b28a');

    // Neck & head
    drawRoundedRect(ctx, 59, 58 + bob, 10, 14, 3, '#cfa078');
    drawCircle(ctx, 64, 44 + bob, 16, '#e7b892');
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(64, 33 + bob, 17, 10, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    drawCircle(ctx, 59, 44 + bob, 2.3, '#111827');
    drawCircle(ctx, 69, 44 + bob, 2.3, '#111827');
    return canvas;
  }

  if (kind === 'monk_lanna') {
    // พระครูบาวัดเชิงดอย: deep earthy ochre Lanna monastic robes
    drawRoundedRect(ctx, 42, 66 + bob, 44, 106, 8, '#7c2d12');
    drawRoundedRect(ctx, 42, 66 + bob, 44, 38, 6, '#9a3412');
    ctx.strokeStyle = '#c2410c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(44, 68 + bob);
    ctx.lineTo(84, 128 + bob);
    ctx.stroke();
    drawRoundedRect(ctx, 58, 56 + bob, 12, 13, 3, '#c8966e');
    drawCircle(ctx, 64, 42 + bob, 16, '#d9ab84');
    drawCircle(ctx, 59, 42 + bob, 2.1, '#1c1917');
    drawCircle(ctx, 69, 42 + bob, 2.1, '#1c1917');
    return canvas;
  }

  if (kind === 'nan_guard') {
    // ลุงหนาน: Northern guard in traditional indigo mo-hom shirt + checkered pha-kao-ma waist sash
    drawRoundedRect(ctx, 50 + stride, 124, 13, 48, 4, '#111827');
    drawRoundedRect(ctx, 66 - stride, 124, 13, 48, 4, '#1f2937');
    drawRoundedRect(ctx, 41, 68 + bob, 46, 58, 8, '#1e3a8a');
    drawRoundedRect(ctx, 41, 110 + bob, 46, 12, 2, '#b91c1c');
    drawRoundedRect(ctx, 58, 58 + bob, 12, 12, 3, '#b8845c');
    drawCircle(ctx, 64, 44 + bob, 16, '#c7956d');
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath();
    ctx.ellipse(64, 33 + bob, 17, 10, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    drawCircle(ctx, 59, 44 + bob, 2.2, '#111827');
    drawCircle(ctx, 69, 44 + bob, 2.2, '#111827');
    return canvas;
  }

  if (kind === 'mae_ka_kad') {
    // แม่คำปัน: Lanna kad-mua vendor in woven Sinh skirt & white cotton blouse
    drawRoundedRect(ctx, 46, 114 + bob, 36, 56, 4, '#701a75');
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(46, 152 + bob, 36, 6);
    drawRoundedRect(ctx, 42, 68 + bob, 44, 48, 8, '#fef3c7');
    drawRoundedRect(ctx, 58, 58 + bob, 12, 12, 3, '#cf9d76');
    drawCircle(ctx, 64, 44 + bob, 15, '#e2b28a');
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(64, 34 + bob, 16, 10, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    drawCircle(ctx, 64, 24 + bob, 7, '#18181b');
    drawCircle(ctx, 59, 44 + bob, 2.1, '#111827');
    drawCircle(ctx, 69, 44 + bob, 2.1, '#111827');
    return canvas;
  }

  if (kind === 'senior_ploy') {
    // พี่พลอย: senior Fine Arts student in university skirt & blouse + cream cardigan
    drawRoundedRect(ctx, 48, 116 + bob, 32, 54, 4, '#18181b');
    drawRoundedRect(ctx, 43, 68 + bob, 42, 50, 8, '#fde68a');
    drawRoundedRect(ctx, 58, 58 + bob, 12, 12, 3, '#dfb08a');
    drawCircle(ctx, 64, 44 + bob, 15, '#f2c7a5');
    ctx.fillStyle = '#27272a';
    drawRoundedRect(ctx, 47, 29 + bob, 34, 40, 12, '#27272a');
    drawCircle(ctx, 64, 45 + bob, 13, '#f2c7a5');
    drawCircle(ctx, 59, 44 + bob, 2.1, '#111827');
    drawCircle(ctx, 69, 44 + bob, 2.1, '#111827');
    return canvas;
  }

  // 'jao_nang': Spirit of Jao Nang Bua Kham in crimson & gold Lanna royal dress
  drawRoundedRect(ctx, 44, 110 + bob, 40, 66, 4, '#7f1d1d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(44, 160 + bob, 40, 8);
  drawRoundedRect(ctx, 42, 66 + bob, 44, 46, 8, '#991b1b');
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(45, 68 + bob);
  ctx.lineTo(83, 110 + bob);
  ctx.stroke();
  drawCircle(ctx, 64, 43 + bob, 15, '#e2e8f0');
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(64, 32 + bob, 16, 10, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  drawCircle(ctx, 64, 21 + bob, 8, '#0f172a');
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(56, 22 + bob);
  ctx.lineTo(74, 18 + bob);
  ctx.stroke();
  drawCircle(ctx, 59, 43 + bob, 2.4, '#ef4444');
  drawCircle(ctx, 69, 43 + bob, 2.4, '#ef4444');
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
