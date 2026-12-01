import * as THREE from 'three';

export type Ch6CharKind =
  | 'hunter'
  | 'mor_tham'
  | 'villager_a'
  | 'villager_b'
  | 'villager_c'
  | 'villager_d'
  | 'phee_pop';

export function drawCh6CharacterCanvas(kind: Ch6CharKind, frame = 0): HTMLCanvasElement {
  const w = 144;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const cx = w / 2;
  const bob = frame === 1 || frame === 3 ? -3 : 0;
  const stride = frame === 1 ? 8 : frame === 3 ? -8 : 0;

  if (kind === 'phee_pop') {
    const pounce = Math.sin((frame / 4) * Math.PI * 2) * 5;
    ctx.save();
    ctx.translate(cx, 134 + pounce);

    // Shadowed back limbs (depth layer)
    const drawArmLeg = (x1: number, y1: number, mx: number, my: number, x2: number, y2: number, col: string, wThick: number) => {
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = wThick + 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = col;
      ctx.lineWidth = wThick;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Long curved bloody claws
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.quadraticCurveTo(x2 + 6, y2 + 4 + k * 2, x2 + 10, y2 + 9 + k * 3);
        ctx.stroke();
      }
    };

    drawArmLeg(-22, 6, -34, 24, -38 - stride * 0.6, 44, '#3f3f46', 7);
    drawArmLeg(12, 2, 26, 20, 34 + stride * 0.7, 42, '#4b5563', 7);

    // Hunched gaunt torso with tattered Thai sarong & exposed ribs
    const bodyG = ctx.createLinearGradient(-32, -16, 24, 18);
    bodyG.addColorStop(0, '#27272a');
    bodyG.addColorStop(0.6, '#450a0a');
    bodyG.addColorStop(1, '#18181b');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-34, 6);
    ctx.quadraticCurveTo(-10, -24, 24, -8);
    ctx.quadraticCurveTo(18, 18, -22, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Tattered cloth strips hanging down
    ctx.fillStyle = '#7f1d1d';
    for (let t = -22; t <= 4; t += 9) {
      ctx.beginPath();
      ctx.moveTo(t, 12);
      ctx.lineTo(t + 4, 26 + (t % 2) * 5);
      ctx.lineTo(t + 8, 12);
      ctx.fill();
    }

    // Front articulated limbs
    drawArmLeg(-10, 10, -18, 28, -16 + stride * 0.6, 46, '#64748b', 8);
    drawArmLeg(20, -4, 34, 14, 42 - stride * 0.5, 38, '#71717a', 8);

    // Multi-layered wild matted hair streaming back
    ctx.fillStyle = '#09090b';
    for (let s = 0; s < 5; s++) {
      ctx.beginPath();
      ctx.moveTo(16, -24 + s * 4);
      ctx.quadraticCurveTo(-14 - s * 5, -42 + s * 6, -54 - s * 3, -14 + s * 7);
      ctx.quadraticCurveTo(-24, -10 + s * 4, 10, -8 + s * 3);
      ctx.fill();
    }

    // Gaunt shaded skull/face with sunken cheekbones
    const headG = ctx.createRadialGradient(28, -16, 3, 24, -10, 22);
    headG.addColorStop(0, '#cbd5e1');
    headG.addColorStop(0.65, '#64748b');
    headG.addColorStop(1, '#1e293b');
    ctx.fillStyle = headG;
    ctx.beginPath();
    ctx.ellipse(25, -11, 16, 19, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Sunken dark eye sockets + pinpoint glowing blood-red eyes
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.ellipse(31, -15, 5.2, 4.2, -0.1, 0, Math.PI * 2);
    ctx.ellipse(20, -16, 4.4, 3.8, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(32, -15, 2.2, 0, Math.PI * 2);
    ctx.arc(21, -16, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Screaming jaw, sharp fangs & dripping blood
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.ellipse(28, -1, 8.5, 6.5, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    for (let fx = 22; fx <= 33; fx += 3.5) {
      ctx.beginPath();
      ctx.moveTo(fx, -6);
      ctx.lineTo(fx + 1.5, -1);
      ctx.lineTo(fx + 3, -6);
      ctx.fill();
    }
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(26, 4, 2.5, 11);
    ctx.fillRect(32, 3, 2, 8);

    ctx.restore();
    return c;
  }

  const palettes: Record<
    Exclude<Ch6CharKind, 'phee_pop'>,
    { skin: string; shirt: string; shirtDark: string; pants: string; hair: string; hat?: string; sarong?: boolean; sash?: string }
  > = {
    hunter: { skin: '#dfa97e', shirt: '#1e3a2f', shirtDark: '#0f1f19', pants: '#1c1917', hair: '#09090b', sash: '#b45309' },
    mor_tham: { skin: '#c68e66', shirt: '#f1f5f9', shirtDark: '#cbd5e1', pants: '#334155', hair: '#cbd5e1', sash: '#eab308' },
    villager_a: { skin: '#d29b70', shirt: '#991b1b', shirtDark: '#450a0a', pants: '#1e293b', hair: '#1c1917', sarong: true },
    villager_b: { skin: '#dfa97e', shirt: '#b45309', shirtDark: '#78350f', pants: '#172554', hair: '#0f172a', hat: '#d4a373', sash: '#dc2626' },
    villager_c: { skin: '#c98e62', shirt: '#1d4ed8', shirtDark: '#1e3a8a', pants: '#1c1917', hair: '#334155' },
    villager_d: { skin: '#e0ad86', shirt: '#7e22ce', shirtDark: '#4c1d95', pants: '#18181b', hair: '#1c1917', sarong: true },
  };
  const pal = palettes[kind];

  // Legs / Sarong + Boots
  if (pal.sarong) {
    const sg = ctx.createLinearGradient(cx - 18, 124, cx + 18, 172);
    sg.addColorStop(0, pal.shirtDark);
    sg.addColorStop(1, '#09090b');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.roundRect(cx - 17, 124, 34, 48, 4);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 16, 162);
    ctx.lineTo(cx + 16, 162);
    ctx.stroke();
    ctx.fillStyle = pal.skin;
    ctx.fillRect(cx - 11 + stride * 0.3, 170, 8, 8);
    ctx.fillRect(cx + 3 - stride * 0.3, 170, 8, 8);
  } else {
    ctx.fillStyle = pal.pants;
    ctx.beginPath();
    ctx.roundRect(cx - 15 + stride * 0.4, 124, 12, 50, 4);
    ctx.roundRect(cx + 3 - stride * 0.4, 124, 12, 50, 4);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.roundRect(cx - 17 + stride * 0.4, 170, 16, 9, 3);
    ctx.roundRect(cx + 1 - stride * 0.4, 170, 16, 9, 3);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - 16 + stride * 0.4, 176, 14, 2.5);
    ctx.fillRect(cx + 2 - stride * 0.4, 176, 14, 2.5);
  }

  // Sleeves + Arms
  ctx.fillStyle = pal.shirtDark;
  ctx.beginPath();
  ctx.roundRect(cx - 27, 78 + bob, 9, 24, 4);
  ctx.roundRect(cx + 18, 78 + bob, 9, 24, 4);
  ctx.fill();
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.roundRect(cx - 26, 98 + bob, 7, 18, 3);
  ctx.roundRect(cx + 19, 98 + bob, 7, 18, 3);
  ctx.fill();

  // Shaded Torso + Collar + Belt
  const tg = ctx.createLinearGradient(cx - 20, 74 + bob, cx + 20, 128 + bob);
  tg.addColorStop(0, pal.shirt);
  tg.addColorStop(1, pal.shirtDark);
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.roundRect(cx - 20, 74 + bob, 40, 54, 9);
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Collar V-neck
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.moveTo(cx - 7, 74 + bob);
  ctx.lineTo(cx, 84 + bob);
  ctx.lineTo(cx + 7, 74 + bob);
  ctx.closePath();
  ctx.fill();

  if (kind === 'hunter') {
    // Shotgun shell bandolier across chest + tactical pockets
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 16, 78 + bob);
    ctx.lineTo(cx + 16, 118 + bob);
    ctx.stroke();
    for (let s = 0; s < 4; s++) {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(cx - 12 + s * 7.5, 83 + s * 8.5 + bob, 3.5, 6);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - 12 + s * 7.5, 88 + s * 8.5 + bob, 3.5, 2);
    }
  } else if (pal.sash) {
    ctx.fillStyle = pal.sash;
    ctx.beginPath();
    ctx.moveTo(cx - 17, 76 + bob);
    ctx.lineTo(cx + 15, 124 + bob);
    ctx.lineTo(cx + 19, 118 + bob);
    ctx.lineTo(cx - 10, 74 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Belt & brass buckle
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(cx - 19, 120 + bob, 38, 5);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(cx - 4, 119 + bob, 8, 7);

  // Neck & Radial-shaded Head
  ctx.fillStyle = '#b9835b';
  ctx.fillRect(cx - 6, 65 + bob, 12, 12);
  const hg = ctx.createRadialGradient(cx - 4, 48 + bob, 4, cx, 52 + bob, 20);
  hg.addColorStop(0, pal.skin);
  hg.addColorStop(1, '#a97450');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(cx, 52 + bob, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Layered Hair + Bangs
  ctx.fillStyle = pal.hair;
  ctx.beginPath();
  ctx.arc(cx, 46 + bob, 19, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 16, 44 + bob);
  ctx.quadraticCurveTo(cx - 6, 37 + bob, cx + 2, 44 + bob);
  ctx.quadraticCurveTo(cx + 9, 36 + bob, cx + 17, 44 + bob);
  ctx.closePath();
  ctx.fill();

  if (pal.hat) {
    ctx.fillStyle = pal.hat;
    ctx.beginPath();
    ctx.ellipse(cx, 38 + bob, 28, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 14, 24 + bob, 28, 14);
  }

  // Detailed Eyes, Eyebrows & Mouth
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 10, 46 + bob);
  ctx.lineTo(cx - 3, 47 + bob);
  ctx.moveTo(cx + 3, 47 + bob);
  ctx.lineTo(cx + 10, 46 + bob);
  ctx.stroke();

  [-6.5, 6.5].forEach((ex) => {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(cx + ex, 51 + bob, 3.2, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(cx + ex, 51 + bob, 1.7, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 4, 60 + bob);
  ctx.lineTo(cx + 4, 60 + bob);
  ctx.stroke();

  return c;
}

export function createCh6CharacterTexture(kind: Ch6CharKind, frame = 0): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(drawCh6CharacterCanvas(kind, frame));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
