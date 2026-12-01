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

  const palettes: Record<Exclude<Ch6CharKind, 'phee_pop'>, { skin: string; shirt: string; pants: string; hair: string; hat?: string }> = {
    hunter: { skin: '#d8a278', shirt: '#1e3a2f', pants: '#1c1917', hair: '#09090b' },
    mor_tham: { skin: '#c68e66', shirt: '#f8fafc', pants: '#334155', hair: '#cbd5e1' },
    villager_a: { skin: '#d29b70', shirt: '#991b1b', pants: '#1e293b', hair: '#1c1917' },
    villager_b: { skin: '#dfa97e', shirt: '#b45309', pants: '#172554', hair: '#0f172a', hat: '#d4a373' },
    villager_c: { skin: '#c98e62', shirt: '#1d4ed8', pants: '#1c1917', hair: '#334155' },
    villager_d: { skin: '#e0ad86', shirt: '#7e22ce', pants: '#18181b', hair: '#1c1917' },
  };
  const pal = palettes[kind];

  // Legs
  ctx.fillStyle = pal.pants;
  ctx.fillRect(cx - 14 + stride * 0.4, 124, 11, 52);
  ctx.fillRect(cx + 3 - stride * 0.4, 124, 11, 52);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(cx - 16 + stride * 0.4, 173, 14, 7);
  ctx.fillRect(cx + 2 - stride * 0.4, 173, 14, 7);

  // Torso
  ctx.fillStyle = pal.shirt;
  ctx.beginPath();
  ctx.roundRect(cx - 20, 74 + bob, 40, 54, 8);
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (kind === 'mor_tham') {
    // White ritual sash (ผ้าขาวม้า/สไบพาดบ่า)
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(cx - 18, 76 + bob);
    ctx.lineTo(cx + 16, 124 + bob);
    ctx.lineTo(cx + 20, 118 + bob);
    ctx.lineTo(cx - 10, 74 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Arms
  ctx.fillStyle = pal.skin;
  ctx.fillRect(cx - 26, 80 + bob, 8, 36);
  ctx.fillRect(cx + 18, 80 + bob, 8, 36);

  // Head
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.arc(cx, 52 + bob, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Hair / Straw Hat
  ctx.fillStyle = pal.hair;
  ctx.beginPath();
  ctx.arc(cx, 46 + bob, 19, Math.PI * 0.9, Math.PI * 2.1);
  ctx.fill();
  if (pal.hat) {
    ctx.fillStyle = pal.hat;
    ctx.beginPath();
    ctx.ellipse(cx, 38 + bob, 28, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 14, 24 + bob, 28, 14);
  }

  // Eyes
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(cx - 6, 52 + bob, 2.2, 0, Math.PI * 2);
  ctx.arc(cx + 6, 52 + bob, 2.2, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

export function createCh6CharacterTexture(kind: Ch6CharKind, frame = 0): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(drawCh6CharacterCanvas(kind, frame));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
