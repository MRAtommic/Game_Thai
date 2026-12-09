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
    // ขบวนเสลี่ยงผีแดง — 4-frame terrifying swaying crimson funeral litter borne by decapitated corpse retainers
    const sway = Math.sin((frame / 4) * Math.PI * 2) * 6;
    const aura = ctx.createRadialGradient(cx, 194, 16, cx, 194, 158);
    aura.addColorStop(0, 'rgba(185, 28, 28, 0.56)');
    aura.addColorStop(0.5, 'rgba(69, 10, 10, 0.32)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Spectral trailing mist wisps around the bearers' feet
    for (let i = 0; i < 6; i++) {
      const mx = 36 + i * 48 + Math.sin(frame * 1.4 + i) * 7;
      const mg = ctx.createRadialGradient(mx, 366, 4, mx, 366, 28);
      mg.addColorStop(0, 'rgba(127, 29, 29, 0.45)');
      mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, 366, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2 decapitated corpse bearers with ragged shrouds & exposed cervical bone
    [54, 266].forEach((bx, idx) => {
      const legOff = idx === 0 ? stride * 0.8 : -stride * 0.8;
      // Skeletal/ashen legs wrapped in tattered dark burial cloth
      rRect(ctx, bx - 15 + legOff, 276, 13, 96, 4, '#1a1114', '#050203');
      rRect(ctx, bx + 3 - legOff, 276, 13, 96, 4, '#24171b', '#050203');
      rRect(ctx, bx - 18 + legOff, 368, 21, 14, 4, '#3a2a2d', '#090305');
      rRect(ctx, bx + legOff * -1, 368, 21, 14, 4, '#3a2a2d', '#090305');

      // Hunched tattered burial coat with jagged hem
      const coatG = ctx.createLinearGradient(bx - 24, 150, bx + 24, 290);
      coatG.addColorStop(0, '#5c1419');
      coatG.addColorStop(0.7, '#29070d');
      coatG.addColorStop(1, 'rgba(18, 4, 7, 0.2)');
      ctx.fillStyle = coatG;
      ctx.beginPath();
      ctx.moveTo(bx - 24, 156 + sway);
      ctx.lineTo(bx + 24, 156 + sway);
      ctx.lineTo(bx + 28, 284 + sway);
      ctx.lineTo(bx + 14, 272 + sway);
      ctx.lineTo(bx + 2, 292 + sway);
      ctx.lineTo(bx - 12, 274 + sway);
      ctx.lineTo(bx - 26, 288 + sway);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f0305';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Exposed pale rib/spine hints & dark bloodstains on chest
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.moveTo(bx - 12, 184 + r * 11 + sway);
        ctx.quadraticCurveTo(bx, 189 + r * 11 + sway, bx + 12, 184 + r * 11 + sway);
        ctx.stroke();
      }

      // Jagged severed neck stump + exposed pale spine bone + dripping blood
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(bx, 152 + sway, 18, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(bx, 151 + sway, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0'; // Exposed vertebra bone
      ctx.beginPath();
      ctx.ellipse(bx, 149 + sway, 5.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Dripping crimson streaks
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(bx - 9, 154 + sway, 3, 24);
      ctx.fillRect(bx - 1, 155 + sway, 3.5, 32);
      ctx.fillRect(bx + 6, 153 + sway, 3, 19);

      // Pale corpse clawed hand gripping the carrying pole
      rRect(ctx, bx - 9, 213 + sway, 18, 22, 5, '#94a3b8', '#1e293b', 2);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      for (let f = -5; f <= 5; f += 5) {
        ctx.beginPath();
        ctx.moveTo(bx + f, 226 + sway);
        ctx.lineTo(bx + f, 236 + sway);
        ctx.stroke();
      }
    });

    // Twin cracked blood-stained teak carrying poles
    rRect(ctx, 14, 218 + sway, 292, 13, 5, '#3b1506', '#140501', 2.5);

    // Ancient rotted crimson & tarnished gold palanquin pavilion
    const boxG = ctx.createLinearGradient(88, 110, 232, 226);
    boxG.addColorStop(0, '#6b1218');
    boxG.addColorStop(0.6, '#3b0712');
    boxG.addColorStop(1, '#1c0408');
    rRect(ctx, 88, 116 + sway, 144, 108, 6, boxG, '#a16207', 3.5);

    // Tattered swaying funeral strips hanging from eaves
    [-58, -38, 38, 58].forEach((dx, i) => {
      const flutter = Math.sin(frame * 1.6 + i) * 4;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(127, 29, 29, 0.85)' : 'rgba(226, 232, 240, 0.45)';
      ctx.beginPath();
      ctx.moveTo(cx + dx - 4, 118 + sway);
      ctx.lineTo(cx + dx + 4, 118 + sway);
      ctx.lineTo(cx + dx + flutter, 154 + sway);
      ctx.closePath();
      ctx.fill();
    });

    // Two-tier Lanna gable roof with sharp tarnished gold Chofa finials
    ctx.fillStyle = '#24050a';
    ctx.beginPath();
    ctx.moveTo(64, 118 + sway);
    ctx.lineTo(160, 46 + sway);
    ctx.lineTo(256, 118 + sway);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Pitch-black interior + pale clawed hands gripping curtains + glowing crimson eyes staring out!
    rRect(ctx, 122, 130 + sway, 76, 86, 4, '#050102', '#78350f', 2);
    // Ghostly silhouette & glowing ruby eyes peering from the dark
    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(151, 160 + sway, 3.2, 0, Math.PI * 2);
    ctx.arc(169, 160 + sway, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Pale skeletal fingers clutching the frame
    ctx.fillStyle = '#cbd5e1';
    rRect(ctx, 119, 174 + sway, 10, 14, 3, '#cbd5e1', '#1e293b', 1.5);
    rRect(ctx, 191, 174 + sway, 10, 14, 3, '#cbd5e1', '#1e293b', 1.5);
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

  // 'jao_nang': Terrifying spectral apparition of Jao Nang Bua Kham — sunken hollow eyes, blood tears, tattered royal silk dissolving into mist
  const ghostAura = ctx.createRadialGradient(cx, 180 + bob, 14, cx, 195 + bob, 110);
  ghostAura.addColorStop(0, 'rgba(185, 28, 28, 0.38)');
  ghostAura.addColorStop(0.6, 'rgba(15, 23, 42, 0.22)');
  ghostAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ghostAura;
  ctx.fillRect(0, 0, w, h);

  // Tattered spectral royal skirt dissolving into jagged wisps
  const ghostBodyG = ctx.createLinearGradient(72, 130, 152, 376);
  ghostBodyG.addColorStop(0, '#6b1218');
  ghostBodyG.addColorStop(0.55, '#2b060a');
  ghostBodyG.addColorStop(1, 'rgba(15, 3, 5, 0)');
  ctx.fillStyle = ghostBodyG;
  ctx.beginPath();
  ctx.moveTo(74, 222 + bob);
  ctx.lineTo(150, 222 + bob);
  ctx.lineTo(158, 372 + bob);
  ctx.lineTo(138, 344 + bob);
  ctx.lineTo(122, 378 + bob);
  ctx.lineTo(108, 342 + bob);
  ctx.lineTo(90, 376 + bob);
  ctx.lineTo(68, 348 + bob);
  ctx.closePath();
  ctx.fill();

  // Blood-stained upper bodice & tarnished gold Sabai sash
  rRect(ctx, 70, 134 + bob, 84, 92, 12, '#5c1016', '#1a0407', 2.5);
  ctx.strokeStyle = 'rgba(202, 138, 4, 0.72)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(75, 138 + bob);
  ctx.lineTo(148, 222 + bob);
  ctx.stroke();

  // Long pale clawed arms reaching slightly forward
  ctx.fillStyle = '#94a3b8';
  rRect(ctx, 52, 148 + bob, 16, 78, 6, '#94a3b8', '#0f172a', 2);
  rRect(ctx, 156, 148 + bob, 16, 78, 6, '#94a3b8', '#0f172a', 2);

  // Wild tangled long black hair draping over shoulders
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(cx - 42, 66 + bob);
  ctx.quadraticCurveTo(cx, 32 + bob, cx + 42, 66 + bob);
  ctx.lineTo(cx + 46, 178 + bob);
  ctx.lineTo(cx + 30, 162 + bob);
  ctx.lineTo(cx - 30, 162 + bob);
  ctx.lineTo(cx - 46, 178 + bob);
  ctx.closePath();
  ctx.fill();

  // Ashen-pale corpse head with sunken eye sockets, pinpoint glowing ruby pupils & dark blood tears
  const faceG = ctx.createRadialGradient(cx, 82 + bob, 6, cx, 84 + bob, 32);
  faceG.addColorStop(0, '#cbd5e1');
  faceG.addColorStop(1, '#475569');
  ctx.fillStyle = faceG;
  ctx.beginPath();
  ctx.arc(cx, 84 + bob, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Hollow black eye sockets + blood tear streaks + glowing pinpoint eyes
  [-11, 11].forEach((ex) => {
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.ellipse(cx + ex, 82 + bob, 6.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(cx + ex - 1.5, 86 + bob, 3, 14);
    ctx.fillStyle = '#fca5a5';
    ctx.beginPath();
    ctx.arc(cx + ex, 82 + bob, 2.0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Dark parted mouth
  ctx.fillStyle = '#1a0407';
  ctx.beginPath();
  ctx.ellipse(cx, 100 + bob, 6, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Forehead hair parting + tarnished gold bun & jade hairpin
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(cx - 30, 74 + bob);
  ctx.quadraticCurveTo(cx - 8, 56 + bob, cx, 67 + bob);
  ctx.quadraticCurveTo(cx + 8, 56 + bob, cx + 30, 74 + bob);
  ctx.lineTo(cx + 28, 52 + bob);
  ctx.lineTo(cx - 28, 52 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, 44 + bob, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 4.5;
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
  ctx.fillStyle = '#12151c';
  ctx.beginPath();
  ctx.roundRect(2, 2, 44, 44, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 106, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (id) {
    case 'camera_phone':
      ctx.fillStyle = '#242936';
      ctx.strokeStyle = '#d4af6a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(14, 8, 20, 32, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0c1018';
      ctx.fillRect(16.5, 12, 15, 22);
      ctx.fillStyle = '#d4af6a';
      ctx.beginPath();
      ctx.arc(24, 21, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'inhaler':
      ctx.fillStyle = '#d4cec2';
      ctx.beginPath();
      ctx.roundRect(19, 10, 10, 28, 4);
      ctx.fill();
      ctx.fillStyle = '#5f7f67';
      ctx.fillRect(19, 17, 10, 11);
      ctx.fillStyle = '#e5c17b';
      ctx.fillRect(21, 8, 6, 4);
      break;
    case 'bicycle':
      ctx.strokeStyle = '#d4af6a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(14, 31, 6.5, 0, Math.PI * 2);
      ctx.arc(34, 31, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(14, 31);
      ctx.lineTo(22, 20);
      ctx.lineTo(31, 20);
      ctx.lineTo(24, 31);
      ctx.closePath();
      ctx.moveTo(31, 20);
      ctx.lineTo(34, 31);
      ctx.moveTo(29, 16);
      ctx.lineTo(34, 16);
      ctx.stroke();
      break;
    case 'khao_soi':
      ctx.fillStyle = '#b07b3b';
      ctx.beginPath();
      ctx.arc(24, 23, 12, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.ellipse(24, 23, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e5c17b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(16, 22);
      ctx.quadraticCurveTo(24, 16, 32, 22);
      ctx.moveTo(29, 12);
      ctx.lineTo(38, 17);
      ctx.moveTo(27, 14);
      ctx.lineTo(37, 20);
      ctx.stroke();
      break;
    case 'sai_oua':
      ctx.strokeStyle = '#a85a32';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(24, 25, 10, 0.3, Math.PI * 1.85);
      ctx.stroke();
      ctx.strokeStyle = '#d4af6a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(24, 25, 5, 0.5, Math.PI * 1.6);
      ctx.stroke();
      break;
    case 'battery_cell':
      ctx.fillStyle = '#262b34';
      ctx.strokeStyle = '#d4af6a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(16, 12, 16, 26, 2.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d4af6a';
      ctx.fillRect(20, 8, 8, 4);
      ctx.fillStyle = '#8fa88c';
      ctx.fillRect(19, 24, 10, 10);
      break;
    case 'reel_tape':
      ctx.fillStyle = '#26282e';
      ctx.strokeStyle = '#c8b896';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(9, 15, 30, 18, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111318';
      ctx.beginPath();
      ctx.arc(18, 24, 4, 0, Math.PI * 2);
      ctx.arc(30, 24, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'koom_key':
      ctx.strokeStyle = '#d4af6a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(16, 24, 6, 0, Math.PI * 2);
      ctx.moveTo(22, 24);
      ctx.lineTo(37, 24);
      ctx.moveTo(31, 24);
      ctx.lineTo(31, 30);
      ctx.moveTo(36, 24);
      ctx.lineTo(36, 29);
      ctx.stroke();
      break;
    case 'slave_ring':
      ctx.strokeStyle = '#d4af6a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(24, 26, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#9b2c2c';
      ctx.beginPath();
      ctx.moveTo(24, 11);
      ctx.lineTo(29, 16);
      ctx.lineTo(24, 20);
      ctx.lineTo(19, 16);
      ctx.closePath();
      ctx.fill();
      break;
    case 'jade_hairpin':
      ctx.strokeStyle = '#6f9c82';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(12, 36);
      ctx.lineTo(33, 15);
      ctx.stroke();
      ctx.fillStyle = '#d4af6a';
      ctx.beginPath();
      ctx.arc(34, 14, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'lanna_holy_water':
      ctx.fillStyle = '#9a7a42';
      ctx.beginPath();
      ctx.ellipse(24, 29, 10, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4af6a';
      ctx.fillRect(20, 14, 8, 7);
      ctx.fillRect(18, 12, 12, 3);
      break;
    case 'khao_tok_flowers':
      ctx.strokeStyle = '#738f6e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(24, 38);
      ctx.lineTo(24, 20);
      ctx.moveTo(24, 34);
      ctx.lineTo(17, 23);
      ctx.moveTo(24, 34);
      ctx.lineTo(31, 23);
      ctx.stroke();
      ctx.fillStyle = '#e5c17b';
      for (const [fx, fy] of [[24, 16], [17, 21], [31, 21], [21, 20], [27, 20]]) {
        ctx.beginPath();
        ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    default:
      ctx.strokeStyle = '#d4af6a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(24, 11);
      ctx.lineTo(27, 21);
      ctx.lineTo(37, 24);
      ctx.lineTo(27, 27);
      ctx.lineTo(24, 37);
      ctx.lineTo(21, 27);
      ctx.lineTo(11, 24);
      ctx.lineTo(21, 21);
      ctx.closePath();
      ctx.stroke();
      break;
  }
  return c.toDataURL();
}
