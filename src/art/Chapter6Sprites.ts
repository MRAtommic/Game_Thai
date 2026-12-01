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
    // Crawling / lunging four-legged Phee Pop with wild hair, glowing red eyes & bloody claws
    const pounce = Math.sin((frame / 4) * Math.PI * 2) * 5;
    ctx.save();
    ctx.translate(cx, 128 + pounce);

    // Tattered dark-red sarong & hunched spine
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(-6, 4, 34, 18, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.ellipse(-10, 8, 22, 11, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Hind & front crawling limbs with sharp bloody claws
    const drawLimb = (x1: number, y1: number, x2: number, y2: number) => {
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2.2;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 + 8, y2 + 5 + k * 3);
        ctx.stroke();
      }
    };
    drawLimb(-26, 8, -36 - stride * 0.6, 44);
    drawLimb(-12, 12, -16 + stride * 0.6, 46);
    drawLimb(16, 2, 32 + stride * 0.8, 42);
    drawLimb(22, -4, 42 - stride * 0.5, 36);

    // Wild matted black hair streaming backward
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(14, -22);
    ctx.quadraticCurveTo(-24, -36, -54, -8);
    ctx.quadraticCurveTo(-30, -2, -10, 6);
    ctx.closePath();
    ctx.fill();

    // Pale ghastly head tilted forward
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath();
    ctx.arc(24, -10, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing blood-red eyes
    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(31, -13, 3.2, 0, Math.PI * 2);
    ctx.arc(22, -14, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Bloody gaping mouth & fangs
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(30, -2, 8, 5, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(26, -5, 2.5, 4);
    ctx.fillRect(32, -5, 2.5, 4);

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
