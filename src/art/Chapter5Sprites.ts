import * as THREE from 'three';

export type Ch5CharacterKind =
  | 'nuea'
  | 'monk_lanna'
  | 'nan_guard'
  | 'mae_ka_kad'
  | 'senior_ploy'
  | 'cmu_boy_casual'
  | 'cmu_girl_bob'
  | 'cmu_girl_ponytail'
  | 'cmu_boy_glasses'
  | 'lanna_uncle'
  | 'lanna_auntie'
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
  // Subtle neck extending cleanly behind collar (zero gap!)
  const neckG = ctx.createLinearGradient(cx - 10, cy + r * 0.6, cx + 10, cy + r * 1.85);
  neckG.addColorStop(0, skinDark);
  neckG.addColorStop(1, skinLight);
  rRect(ctx, cx - 10, cy + r * 0.7, 20, 36, 6, neckG, '#1e1b18', 2);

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
  targetCanvas?: HTMLCanvasElement,
  holdingFlashlight = false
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

    // Front arm (raised forward holding anodized flashlight when active!)
    if (holdingFlashlight) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#2b4c7e';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(150, 152 + bob);
      ctx.lineTo(170, 174 + bob);
      ctx.lineTo(188, 166 + bob);
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      // Sleek matte-black metallic flashlight body + silver bezel gripped in hand
      ctx.translate(194, 164 + bob);
      ctx.rotate(-0.08);
      rRect(ctx, -10, -6, 26, 12, 3, '#1e293b', '#090d16', 2);
      rRect(ctx, 14, -8, 7, 16, 2, '#94a3b8', '#0f172a', 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(20, -6, 3, 12);
      ctx.restore();
      ctx.fillStyle = '#e7b892';
      ctx.beginPath();
      ctx.arc(187, 166 + bob, 8.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      rRect(ctx, 148 + stride * 0.7, 144 + bob, 20, 82, 9, '#2b4c7e', '#0f172a', 2.5);
      ctx.fillStyle = '#e7b892';
      ctx.beginPath();
      ctx.arc(158 + stride * 0.7, 232 + bob, 9.5, 0, Math.PI * 2);
      ctx.fill();
    }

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
    // แม่คำปัน: Embroidered purple-gold Sinh skirt, cream traditional Lanna blouse, silver hairpin & flower bun
    rRect(ctx, 84, 362, 24, 20, 6, '#7c2d12', '#291509', 2);
    rRect(ctx, 116, 362, 24, 20, 6, '#7c2d12', '#291509', 2);
    const sinhG = ctx.createLinearGradient(74, 226, 150, 364);
    sinhG.addColorStop(0, '#701a75');
    sinhG.addColorStop(1, '#4a044e');
    rRect(ctx, 74, 228 + bob, 76, 138, 10, sinhG, '#2e022f', 3);
    rRect(ctx, 74, 330 + bob, 76, 20, 2, '#f59e0b');
    rRect(ctx, 68, 136 + bob, 88, 98, 14, '#fef3c7', '#92400e', 2.5);
    // Crisp dark apron for Kad Mua stall cooking
    rRect(ctx, 80, 174 + bob, 64, 108, 8, '#78350f', '#451a03', 2);
    rRect(ctx, 52, 146 + bob, 17, 74, 8, '#fde68a', '#92400e', 2);
    rRect(ctx, 155, 146 + bob, 17, 74, 8, '#fde68a', '#92400e', 2);
    drawShadedHead(ctx, cx, 86 + bob, 31, '#efcaa8', '#c6926a');
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(cx, 62 + bob, 33, 21, 0, Math.PI * 0.88, Math.PI * 2.12);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, 44 + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx + 12, 46 + bob, 5, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  if (kind === 'senior_ploy') {
    // พี่พลอย: Burgundy cardigan, CMU pleated skirt, messenger art folder, glasses & lush side-part bangs!
    rRect(ctx, 85, 344, 18, 24, 4, '#e2b28a');
    rRect(ctx, 121, 344, 18, 24, 4, '#e2b28a');
    rRect(ctx, 81, 364, 26, 18, 6, '#3f1d28', '#020617', 2);
    rRect(ctx, 117, 364, 26, 18, 6, '#3f1d28', '#020617', 2);
    // Hair back drape framing shoulders
    rRect(ctx, 70, 50 + bob, 84, 128, 28, '#271713');
    rRect(ctx, 78, 228 + bob, 68, 122, 10, '#1e1b4b', '#09090b', 3);
    rRect(ctx, 68, 136 + bob, 88, 98, 14, '#881337', '#4c0519', 2.5);
    rRect(ctx, 98, 138 + bob, 28, 72, 4, '#f8fafc');
    // CMU Purple-Gold History Club Lanyard + Sketchbook tucked under arm
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(92, 138 + bob);
    ctx.lineTo(112, 182 + bob);
    ctx.lineTo(132, 138 + bob);
    ctx.stroke();
    rRect(ctx, 140 + stride * 0.4, 168 + bob, 18, 52, 3, '#fde68a', '#78350f', 2);

    drawShadedHead(ctx, cx, 86 + bob, 30, '#f7d5bc', '#d4a37d');
    // Full top hair + soft parted forehead bangs + slim round glasses
    ctx.fillStyle = '#271713';
    ctx.beginPath();
    ctx.ellipse(cx, 59 + bob, 32, 20, 0, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 30, 74 + bob);
    ctx.quadraticCurveTo(cx - 8, 56 + bob, cx + 6, 71 + bob);
    ctx.quadraticCurveTo(cx + 22, 57 + bob, cx + 30, 76 + bob);
    ctx.lineTo(cx + 30, 58 + bob);
    ctx.lineTo(cx - 30, 58 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(cx - 21, 79 + bob, 17, 13);
    ctx.strokeRect(cx + 4, 79 + bob, 17, 13);
    return canvas;
  }

  if (
    kind === 'cmu_boy_casual' ||
    kind === 'cmu_girl_bob' ||
    kind === 'cmu_girl_ponytail' ||
    kind === 'cmu_boy_glasses' ||
    kind === 'lanna_uncle' ||
    kind === 'lanna_auntie'
  ) {
    const cfg = {
      cmu_boy_casual: {
        top: '#14532d',
        trim: '#052e16',
        bottom: '#1e293b',
        skirt: false,
        hair: '#18181b',
        skinL: '#eab996',
        skinD: '#c18c66',
        style: 'hoodie_boy' as const,
      },
      cmu_girl_bob: {
        top: '#f8fafc',
        trim: '#1e3a8a',
        bottom: '#1e293b',
        skirt: true,
        hair: '#3b2416',
        skinL: '#f5d2b8',
        skinD: '#cfa07b',
        style: 'bob_girl' as const,
      },
      cmu_girl_ponytail: {
        top: '#be185d',
        trim: '#831843',
        bottom: '#334155',
        skirt: false,
        hair: '#1c1917',
        skinL: '#f2cab0',
        skinD: '#c99770',
        style: 'ponytail_girl' as const,
      },
      cmu_boy_glasses: {
        top: '#0369a1',
        trim: '#0c4a6e',
        bottom: '#292524',
        skirt: false,
        hair: '#27272a',
        skinL: '#eed0b6',
        skinD: '#c49672',
        style: 'glasses_boy' as const,
      },
      lanna_uncle: {
        top: '#92400e',
        trim: '#451a03',
        bottom: '#1c1917',
        skirt: false,
        hair: '#94a3b8',
        skinL: '#d9ab84',
        skinD: '#a87650',
        style: 'uncle_hat' as const,
      },
      lanna_auntie: {
        top: '#0f766e',
        trim: '#134e4a',
        bottom: '#991b1b',
        skirt: true,
        hair: '#334155',
        skinL: '#e5b792',
        skinD: '#b9865f',
        style: 'auntie_bun' as const,
      },
    }[kind];

    if (cfg.skirt) {
      rRect(ctx, 84 + stride * 0.4, 344, 17, 22, 4, cfg.skinD);
      rRect(ctx, 123 - stride * 0.4, 344, 17, 22, 4, cfg.skinD);
      rRect(ctx, 80 + stride * 0.4, 362, 25, 20, 6, '#1c1917', '#09090b', 2);
      rRect(ctx, 119 - stride * 0.4, 362, 25, 20, 6, '#1c1917', '#09090b', 2);
      rRect(ctx, 76, 228 + bob, 72, 126, 10, cfg.bottom, cfg.trim, 2.5);
      if (kind === 'lanna_auntie') rRect(ctx, 76, 330 + bob, 72, 16, 2, '#eab308');
    } else {
      rRect(ctx, 86 + stride, 254, 24, 112, 7, cfg.bottom, '#090d16', 2.5);
      rRect(ctx, 114 - stride, 254, 24, 112, 7, cfg.bottom, '#090d16', 2.5);
      rRect(ctx, 82 + stride, 362, 31, 20, 7, '#e2e8f0', '#0f172a', 2.2);
      rRect(ctx, 110 - stride, 362, 31, 20, 7, '#e2e8f0', '#0f172a', 2.2);
    }

    // Swinging arms & expressive tops
    rRect(ctx, 56 - stride * 0.65, 146 + bob, 18, 78, 8, cfg.top, cfg.trim, 2);
    rRect(ctx, 70, 136 + bob, 84, 104 + (cfg.skirt ? -6 : 16), 14, cfg.top, cfg.trim, 2.5);
    if (cfg.style === 'bob_girl') {
      rRect(ctx, 98, 138 + bob, 28, 36, 4, '#1e3a8a'); // CMU pleated uniform tie
    } else if (cfg.style === 'uncle_hat') {
      rRect(ctx, 74, 140 + bob, 14, 92, 4, '#b91c1c', '#450a0a', 1.5); // shoulder pha kao ma cloth
    } else if (cfg.style === 'hoodie_boy') {
      rRect(ctx, 92, 196 + bob, 40, 26, 6, '#052e16'); // hoodie kangaroo pocket
    }
    rRect(ctx, 150 + stride * 0.65, 146 + bob, 18, 78, 8, cfg.top, cfg.trim, 2);

    // Unique handheld props so every walker feels alive!
    if (cfg.style === 'ponytail_girl') {
      rRect(ctx, 152 + stride * 0.65, 212 + bob, 14, 22, 3, '#f8fafc', '#78350f', 2); // iced coffee cup
      rRect(ctx, 150 + stride * 0.65, 209 + bob, 18, 5, 2, '#92400e');
    } else if (cfg.style === 'uncle_hat') {
      rRect(ctx, 148 + stride * 0.65, 208 + bob, 24, 26, 6, '#d97706', '#78350f', 2); // woven bamboo market basket
    } else if (cfg.style === 'bob_girl') {
      rRect(ctx, 52 - stride * 0.65, 198 + bob, 18, 34, 3, '#38bdf8', '#0284c7', 2); // Fine Arts sketch pad
    }

    if (cfg.style === 'bob_girl') {
      rRect(ctx, 72, 52 + bob, 80, 74, 24, cfg.hair);
    } else if (cfg.style === 'ponytail_girl') {
      ctx.fillStyle = cfg.hair;
      ctx.beginPath();
      ctx.ellipse(cx + 26, 78 + bob, 12, 32, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    drawShadedHead(ctx, cx, 86 + bob, 30, cfg.skinL, cfg.skinD);

    // Hair crowns + distinct bangs/hats covering upper forehead cleanly
    ctx.fillStyle = cfg.hair;
    ctx.beginPath();
    ctx.ellipse(cx, 60 + bob, 32, 20, 0, Math.PI * 0.88, Math.PI * 2.12);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 30, 72 + bob);
    ctx.quadraticCurveTo(cx, 54 + bob, cx + 30, 72 + bob);
    ctx.lineTo(cx + 28, 58 + bob);
    ctx.lineTo(cx - 28, 58 + bob);
    ctx.closePath();
    ctx.fill();

    if (cfg.style === 'glasses_boy') {
      // Baseball cap + dark rimmed glasses
      rRect(ctx, cx - 30, 48 + bob, 60, 18, 8, '#1e293b', '#090d16', 2);
      rRect(ctx, cx - 2, 59 + bob, 44, 7, 3, '#334155', '#090d16', 2);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(cx - 21, 79 + bob, 17, 13);
      ctx.strokeRect(cx + 4, 79 + bob, 17, 13);
    } else if (cfg.style === 'uncle_hat') {
      // Wide Lanna woven straw bamboo hat (งอบ/กุบไต)
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 48, 66 + bob);
      ctx.lineTo(cx, 34 + bob);
      ctx.lineTo(cx + 48, 66 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (cfg.style === 'auntie_bun') {
      ctx.fillStyle = cfg.hair;
      ctx.beginPath();
      ctx.arc(cx, 43 + bob, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx - 18, 42 + bob, 36, 3);
    } else if (cfg.style === 'bob_girl') {
      rRect(ctx, cx - 22, 62 + bob, 14, 6, 3, '#f43f5e'); // cute red hairclip
    }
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
  // Front forehead hair crown + traditional Lanna middle parting before bun & jade hairpin
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(cx - 31, 74 + bob);
  ctx.quadraticCurveTo(cx - 8, 56 + bob, cx, 67 + bob);
  ctx.quadraticCurveTo(cx + 8, 56 + bob, cx + 31, 74 + bob);
  ctx.lineTo(cx + 30, 52 + bob);
  ctx.lineTo(cx - 30, 52 + bob);
  ctx.closePath();
  ctx.fill();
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

export function createCh5CharacterTexture(
  kind: Ch5CharacterKind,
  frame = 0,
  holdingFlashlight = false
): THREE.CanvasTexture {
  const c = drawCh5CharacterCanvas(kind, frame, undefined, holdingFlashlight);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Side-profile seated CMU cycling sprite for Nuea (+X facing, 4-frame full circular pedaling motion). */
export function createCh5BikeRiderTexture(frame = 0): THREE.CanvasTexture {
  const w = 224;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, w, h);

  const phase = (frame % 4) * (Math.PI / 2);
  const pedalRx = Math.cos(phase) * 24;
  const pedalRy = Math.sin(phase) * 22;
  const bounce = Math.abs(Math.sin(phase)) * -4;

  // Seated hip & pedal crank coordinates matched cleanly to 3D bicycle saddle & crank
  const hipX = 82;
  const hipY = 222 + bounce;
  const crankX = 104;
  const crankY = 296;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Far leg pedaling behind bicycle frame
  const fFootX = crankX - pedalRx;
  const fFootY = crankY - pedalRy;
  const fKneeX = (hipX + fFootX) * 0.5 + 26;
  const fKneeY = (hipY + fFootY) * 0.5 - 10;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(fKneeX, fKneeY);
  ctx.lineTo(fFootX, fFootY);
  ctx.stroke();
  rRect(ctx, fFootX - 10, fFootY - 5, 24, 12, 5, '#e2e8f0', '#0f172a', 2);

  // Far arm reaching forward to handlebar grip
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(114, 148 + bounce);
  ctx.lineTo(142, 166 + bounce);
  ctx.lineTo(166, 174);
  ctx.stroke();

  // Seated torso in CMU indigo mo-hom jacket leaning forward onto handlebars
  ctx.save();
  ctx.translate(hipX + 10, hipY - 4);
  ctx.rotate(0.32);
  const jacketG = ctx.createLinearGradient(-26, -86, 28, 4);
  jacketG.addColorStop(0, '#365f9c');
  jacketG.addColorStop(1, '#1e3a5f');
  rRect(ctx, -28, -86, 56, 88, 14, jacketG, '#0f172a', 3);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(6, -84, 16, 48);
  // Satchel camera strap across torso
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-18, -82);
  ctx.lineTo(18, -16);
  ctx.stroke();
  ctx.restore();

  // Neck + Head looking forward (+X)
  rRect(ctx, 112, 110 + bounce, 18, 28, 5, '#cf9c74', '#1e1b18', 2);
  const headX = 128;
  const headY = 84 + bounce;
  const faceG = ctx.createRadialGradient(headX - 6, headY - 6, 4, headX, headY, 32);
  faceG.addColorStop(0, '#f2cab0');
  faceG.addColorStop(1, '#cf9c74');
  ctx.fillStyle = faceG;
  ctx.beginPath();
  ctx.ellipse(headX, headY, 28, 31, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 15, 10, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Hair cap
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.ellipse(headX - 2, headY - 22, 30, 18, 0, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fill();
  ctx.fillRect(headX - 30, headY - 24, 14, 22);
  // Forward eye & eyebrow
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(headX + 12, headY + 1, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(headX + 6, headY - 9);
  ctx.lineTo(headX + 19, headY - 7);
  ctx.stroke();

  // Near leg pumping on outer crank side
  const nFootX = crankX + pedalRx;
  const nFootY = crankY + pedalRy;
  const nKneeX = (hipX + nFootX) * 0.5 + 30;
  const nKneeY = (hipY + nFootY) * 0.5 - 12;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 21;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(nKneeX, nKneeY);
  ctx.lineTo(nFootX, nFootY);
  ctx.stroke();
  rRect(ctx, nFootX - 10, nFootY - 5, 26, 13, 5, '#f8fafc', '#0f172a', 2.5);

  // Near arm bent comfortably gripping handlebar
  ctx.strokeStyle = '#2b4c7e';
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.moveTo(110, 146 + bounce);
  ctx.lineTo(140, 168 + bounce);
  ctx.lineTo(168, 178);
  ctx.stroke();
  ctx.fillStyle = '#e7b892';
  ctx.beginPath();
  ctx.arc(170, 179, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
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
