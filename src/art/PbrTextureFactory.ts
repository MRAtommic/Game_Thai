import * as THREE from 'three';

export type PbrSurfaceKind =
  | 'wall_dorm_12'
  | 'wall_dorm_3'
  | 'terrazzo'
  | 'bath_tile'
  | 'asphalt_wet'
  | 'concrete_dark'
  | 'wood_old'
  | 'wood_dark'
  | 'zinc_rust'
  | 'ceiling_plaster'
  | 'corridor_wall_ext'
  | 'stucco_shop'
  | 'brick_old'
  | 'laterite_earth'
  | 'paddy_grass'
  | 'teak_plank'
  | 'thatch_roof'
  | 'temple_stucco'
  | 'pond_water';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const pbrBaseCache = new Map<PbrSurfaceKind, { albedo: HTMLCanvasElement; height: Float32Array; rough: Float32Array; size: number }>();

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

function buildNormalCanvas(height: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildRoughnessCanvas(rough: Float32Array, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(rough[i] * 255)));
    d[i * 4] = v;
    d[i * 4 + 1] = v;
    d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function generateSurfaceData(kind: PbrSurfaceKind): { albedo: HTMLCanvasElement; height: Float32Array; rough: Float32Array; size: number } {
  const existing = pbrBaseCache.get(kind);
  if (existing) return existing;

  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const rand = seededRand(kind.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));

  if (kind === 'wall_dorm_12' || kind === 'wall_dorm_3' || kind === 'corridor_wall_ext') {
    const isFloor3 = kind === 'wall_dorm_3';
    const isExt = kind === 'corridor_wall_ext';
    ctx.fillStyle = isFloor3 ? '#434643' : isExt ? '#66685f' : '#85857b';
    ctx.fillRect(0, 0, size, 352);
    ctx.fillStyle = isFloor3 ? '#1c2623' : '#2a453c';
    ctx.fillRect(0, 352, size, size - 352);
    ctx.fillStyle = '#141d1a';
    ctx.fillRect(0, 348, size, 6);

    // Plaster noise & height
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = (rand() - 0.5) * 0.14;
        const idx = y * size + x;
        height[idx] = 0.5 + n;
        rough[idx] = y > 352 ? 0.72 : 0.88;
      }
    }

    // Damp water stains & mold patches
    const stainCount = isFloor3 ? 42 : 22;
    for (let i = 0; i < stainCount; i++) {
      const sx = rand() * size;
      const len = 80 + rand() * 240;
      const w = 14 + rand() * 34;
      const grad = ctx.createLinearGradient(sx, 0, sx, len);
      grad.addColorStop(0, isFloor3 ? 'rgba(10, 14, 12, 0.56)' : 'rgba(16, 20, 16, 0.34)');
      grad.addColorStop(1, 'rgba(16, 20, 16, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(sx, 0, w, len);

      const x0 = Math.max(0, Math.floor(sx));
      const x1 = Math.min(size - 1, Math.floor(sx + w));
      const y1 = Math.min(size - 1, Math.floor(len));
      for (let yy = 0; yy <= y1; yy++) {
        const wet = 1 - yy / len;
        for (let xx = x0; xx <= x1; xx++) {
          rough[yy * size + xx] = Math.max(0.28, rough[yy * size + xx] - wet * 0.38);
        }
      }
    }

    // Deep plaster cracks
    ctx.strokeStyle = isFloor3 ? 'rgba(8, 10, 9, 0.72)' : 'rgba(18, 20, 18, 0.52)';
    ctx.lineWidth = 2.2;
    for (let k = 0; k < (isFloor3 ? 10 : 5); k++) {
      let cx = 24 + rand() * (size - 48);
      let cy = 20 + rand() * (size - 120);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 10; s++) {
        const nx = cx + (rand() - 0.5) * 32;
        const ny = cy + 12 + rand() * 22;
        ctx.lineTo(nx, ny);
        const steps = 16;
        for (let t = 0; t <= steps; t++) {
          const px = Math.floor(cx + (nx - cx) * (t / steps));
          const py = Math.floor(cy + (ny - cy) * (t / steps));
          if (px >= 1 && px < size - 1 && py >= 1 && py < size - 1) {
            height[py * size + px] = 0.08;
            height[py * size + px + 1] = 0.22;
          }
        }
        cx = nx;
        cy = ny;
      }
      ctx.stroke();
    }

    // Fine speckle overlay
    for (let i = 0; i < 3500; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,240,0.05)';
      ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 3, 2 + rand() * 3);
    }
  } else if (kind === 'terrazzo') {
    ctx.fillStyle = '#4e524f';
    ctx.fillRect(0, 0, size, size);
    const tile = 128;
    for (let gy = 0; gy < size; gy += tile) {
      for (let gx = 0; gx < size; gx += tile) {
        const alt = ((gx / tile) + (gy / tile)) % 2 === 0;
        ctx.fillStyle = alt ? '#5a5e5a' : '#454947';
        ctx.fillRect(gx + 2, gy + 2, tile - 4, tile - 4);
        ctx.fillStyle = '#252826';
        ctx.fillRect(gx, gy, tile, 2);
        ctx.fillRect(gx, gy, 2, tile);
        for (let f = 0; f < 65; f++) {
          ctx.fillStyle = rand() > 0.45 ? 'rgba(225,220,200,0.16)' : 'rgba(18,20,18,0.22)';
          ctx.fillRect(gx + 4 + rand() * (tile - 8), gy + 4 + rand() * (tile - 8), 2 + rand() * 3, 2 + rand() * 3);
        }
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const isGrout = x % tile < 3 || y % tile < 3;
        const idx = y * size + x;
        height[idx] = isGrout ? 0.18 : 0.72 + (rand() - 0.5) * 0.06;
        rough[idx] = isGrout ? 0.92 : 0.42 + (rand() - 0.5) * 0.1;
      }
    }
  } else if (kind === 'bath_tile') {
    ctx.fillStyle = '#6f7f7d';
    ctx.fillRect(0, 0, size, size);
    const cell = 64;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const shade = Math.floor(rand() * 14 - 7);
        ctx.fillStyle = `rgb(${112 + shade}, ${128 + shade}, ${124 + shade})`;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }
    // Grime & mold in grout lines
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = 'rgba(28, 34, 24, 0.25)';
      ctx.beginPath();
      ctx.ellipse(rand() * size, rand() * size, 16 + rand() * 36, 10 + rand() * 24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const isGrout = x % cell < 3 || y % cell < 3;
        const idx = y * size + x;
        height[idx] = isGrout ? 0.15 : 0.8 + (rand() - 0.5) * 0.04;
        rough[idx] = isGrout ? 0.95 : 0.24 + (rand() - 0.5) * 0.08;
      }
    }
  } else if (kind === 'asphalt_wet') {
    ctx.fillStyle = '#3b424e';
    ctx.fillRect(0, 0, size, size);
    // Natural longitudinal tire-track wear & organic wet sheen (zero polka-dot circles!)
    for (let y = 0; y < size; y++) {
      const laneWear = Math.sin((y / size) * Math.PI * 4) * 0.5 + 0.5;
      const bandAlpha = 0.06 + laneWear * 0.08;
      ctx.fillStyle = `rgba(18, 24, 34, ${bandAlpha.toFixed(3)})`;
      ctx.fillRect(0, y, size, 1);
    }
    for (let i = 0; i < 4200; i++) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(rand() * size, rand() * size, 3, 3);
    }
    // Subtle tar repair cracks along asphalt
    ctx.strokeStyle = 'rgba(14, 18, 24, 0.42)';
    ctx.lineWidth = 2;
    for (let c = 0; c < 4; c++) {
      let cx = rand() * size;
      let cy = rand() * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 8; s++) {
        cx += 18 + rand() * 32;
        cy += (rand() - 0.5) * 26;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    for (let y = 0; y < size; y++) {
      const ny = (y / size) * Math.PI * 2;
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * Math.PI * 2;
        const idx = y * size + x;
        // Smooth organic dampness waves (tileable with zero circular spots)
        const wetWave =
          0.5 +
          0.25 * Math.sin(nx * 2 + Math.sin(ny * 2)) +
          0.15 * Math.cos(ny * 3 - nx) +
          0.1 * Math.sin(nx * 4 + ny * 2);
        height[idx] = 0.46 + (rand() - 0.5) * 0.22;
        rough[idx] = Math.max(0.26, Math.min(0.84, 0.78 - wetWave * 0.44 + (rand() - 0.5) * 0.08));
      }
    }
  } else if (kind === 'wood_old' || kind === 'wood_dark') {
    const dark = kind === 'wood_dark';
    ctx.fillStyle = dark ? '#362216' : '#563724';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const grain = Math.sin(x * 0.22 + Math.sin(y * 0.03) * 2.5) * 0.5 + 0.5;
        const idx = y * size + x;
        height[idx] = 0.45 + grain * 0.25 + (rand() - 0.5) * 0.06;
        rough[idx] = 0.74 + grain * 0.14;
      }
    }
    for (let x = 0; x < size; x += 4) {
      ctx.strokeStyle = dark ? 'rgba(14, 8, 4, 0.28)' : 'rgba(22, 12, 6, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (rand() - 0.5) * 6, size);
      ctx.stroke();
    }
  } else if (kind === 'zinc_rust') {
    for (let x = 0; x < size; x += 16) {
      const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
      grad.addColorStop(0, '#363c42');
      grad.addColorStop(0.5, '#68717a');
      grad.addColorStop(1, '#2a2f35');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 16, size);
    }
    for (let r = 0; r < 40; r++) {
      ctx.fillStyle = 'rgba(116, 48, 20, 0.42)';
      ctx.beginPath();
      ctx.ellipse(rand() * size, rand() * size, 12 + rand() * 30, 8 + rand() * 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        height[idx] = Math.sin((x / 16) * Math.PI * 2) * 0.35 + 0.5;
        rough[idx] = 0.52 + (rand() - 0.5) * 0.25;
      }
    }
  } else if (kind === 'stucco_shop') {
    ctx.fillStyle = '#aeb6bf';
    ctx.fillRect(0, 0, size, size);
    // Subtle Thai shophouse weathered plaster + bottom rain-splash grime
    const grime = ctx.createLinearGradient(0, size * 0.65, 0, size);
    grime.addColorStop(0, 'rgba(30, 34, 38, 0)');
    grime.addColorStop(1, 'rgba(26, 30, 34, 0.42)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, size * 0.65, size, size * 0.35);
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 3, 2 + rand() * 3);
    }
    for (let s = 0; s < 16; s++) {
      const sx = rand() * size;
      const sh = 60 + rand() * 190;
      const g = ctx.createLinearGradient(sx, 0, sx, sh);
      g.addColorStop(0, 'rgba(22, 26, 30, 0.25)');
      g.addColorStop(1, 'rgba(22, 26, 30, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx, 0, 10 + rand() * 24, sh);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        height[idx] = 0.5 + (rand() - 0.5) * 0.18;
        rough[idx] = 0.84 + (rand() - 0.5) * 0.1;
      }
    }
  } else if (kind === 'brick_old') {
    ctx.fillStyle = '#3a3430';
    ctx.fillRect(0, 0, size, size);
    const bh = 32;
    const bw = 64;
    for (let row = 0; row < size / bh; row++) {
      const offset = (row % 2) * (bw * 0.5);
      for (let col = -1; col <= size / bw + 1; col++) {
        const bx = col * bw + offset;
        const by = row * bh;
        const shade = Math.floor(rand() * 26 - 13);
        ctx.fillStyle = `rgb(${102 + shade}, ${62 + Math.floor(shade * 0.6)}, ${52 + Math.floor(shade * 0.5)})`;
        ctx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const row = Math.floor(y / bh);
        const rx = (x + (row % 2) * (bw * 0.5)) % bw;
        const ry = y % bh;
        const isMortar = rx < 3 || ry < 3;
        const idx = y * size + x;
        height[idx] = isMortar ? 0.15 : 0.72 + (rand() - 0.5) * 0.14;
        rough[idx] = isMortar ? 0.95 : 0.82 + (rand() - 0.5) * 0.1;
      }
    }
  } else if (kind === 'laterite_earth') {
    // Organic Isaan red-brown laterite village soil (multi-wave streaks, zero polka-dots)
    ctx.fillStyle = '#7e5539';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6500; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gsz = 1.5 + rand() * 3.5;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(54,32,18,0.16)' : 'rgba(168,118,76,0.14)';
      ctx.fillRect(gx, gy, gsz, gsz);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const w1 = Math.sin((x / size) * Math.PI * 6 + Math.cos((y / size) * Math.PI * 4) * 1.4);
        const w2 = Math.cos((y / size) * Math.PI * 8 + Math.sin((x / size) * Math.PI * 4) * 1.1);
        const damp = Math.max(0, w1 * 0.5 + w2 * 0.5 - 0.35);
        height[idx] = 0.48 + (rand() - 0.5) * 0.22 - damp * 0.12;
        rough[idx] = Math.max(0.45, 0.9 - damp * 0.32 + (rand() - 0.5) * 0.08);
      }
    }
  } else if (kind === 'paddy_grass') {
    // Rich rural Isaan grass & rice-paddy verge
    ctx.fillStyle = '#3d5e2b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 7500; i++) {
      const bx = rand() * size;
      const by = rand() * size;
      const bh = 4 + rand() * 10;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(92,134,54,0.28)' : 'rgba(32,52,22,0.28)';
      ctx.fillRect(bx, by, 2, bh);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        height[idx] = 0.45 + Math.sin((x / 18) * Math.PI) * 0.12 + (rand() - 0.5) * 0.24;
        rough[idx] = 0.88 + (rand() - 0.5) * 0.08;
      }
    }
  } else if (kind === 'teak_plank') {
    // Authentic Thai-Isaan weathered teak planks for stilt house & kuti
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(0, 0, size, size);
    const plankH = 64;
    for (let p = 0; p < size / plankH; p++) {
      const py = p * plankH;
      const tone = Math.floor((rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${94 + tone}, ${61 + Math.floor(tone * 0.7)}, ${37 + Math.floor(tone * 0.5)})`;
      ctx.fillRect(0, py + 2, size, plankH - 3);
      ctx.fillStyle = '#28170b';
      ctx.fillRect(0, py, size, 3);
      for (let g = 0; g < 18; g++) {
        ctx.strokeStyle = rand() > 0.5 ? 'rgba(35,18,8,0.22)' : 'rgba(154,108,68,0.14)';
        ctx.lineWidth = 1 + rand() * 1.5;
        ctx.beginPath();
        const gy = py + 5 + rand() * (plankH - 10);
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(size * 0.33, gy + (rand() - 0.5) * 6, size * 0.66, gy + (rand() - 0.5) * 6, size, gy);
        ctx.stroke();
      }
    }
    for (let y = 0; y < size; y++) {
      const py = y % plankH;
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const seam = py < 3;
        height[idx] = seam ? 0.1 : 0.62 + Math.sin((y / 6) + Math.sin(x / 35) * 1.2) * 0.12 + (rand() - 0.5) * 0.08;
        rough[idx] = seam ? 0.95 : 0.74 + (rand() - 0.5) * 0.12;
      }
    }
  } else if (kind === 'thatch_roof') {
    // Dried grass / palm thatch for rice-field huts & midwife hut
    ctx.fillStyle = '#6c5737';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6500; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(156,130,84,0.34)' : 'rgba(54,42,24,0.34)';
      ctx.fillRect(sx, sy, 2, 12 + rand() * 18);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        height[idx] = 0.45 + Math.sin((x / 5) * Math.PI) * 0.22 + (rand() - 0.5) * 0.2;
        rough[idx] = 0.94;
      }
    }
  } else if (kind === 'temple_stucco') {
    // Warm cream-white Thai Ubosot stucco plaster with subtle weather patina
    ctx.fillStyle = '#e5dcc8';
    ctx.fillRect(0, 0, size, size);
    const baseStain = ctx.createLinearGradient(0, size * 0.72, 0, size);
    baseStain.addColorStop(0, 'rgba(62,54,40,0)');
    baseStain.addColorStop(1, 'rgba(62,54,40,0.24)');
    ctx.fillStyle = baseStain;
    ctx.fillRect(0, size * 0.72, size, size * 0.28);
    for (let i = 0; i < 3800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(90,78,56,0.06)' : 'rgba(255,252,244,0.08)';
      ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 3, 2 + rand() * 3);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        height[idx] = 0.52 + (rand() - 0.5) * 0.14;
        rough[idx] = 0.78 + (rand() - 0.5) * 0.08;
      }
    }
  } else if (kind === 'pond_water') {
    // Organic rippled dark-teal village pond water
    ctx.fillStyle = '#1b4744';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const r1 = Math.sin((x / size) * Math.PI * 10 + (y / size) * Math.PI * 4);
        const r2 = Math.cos((y / size) * Math.PI * 12 - (x / size) * Math.PI * 6);
        height[idx] = 0.5 + (r1 * 0.5 + r2 * 0.5) * 0.25;
        rough[idx] = 0.14 + Math.abs(r1) * 0.08;
      }
    }
  } else {
    // concrete_dark or ceiling_plaster
    const isCeiling = kind === 'ceiling_plaster';
    ctx.fillStyle = isCeiling ? '#3a4048' : '#555c66';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 3, 2 + rand() * 3);
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        height[idx] = 0.5 + (rand() - 0.5) * 0.2;
        rough[idx] = isCeiling ? 0.92 : 0.86;
      }
    }
  }

  const out = { albedo, height, rough, size };
  pbrBaseCache.set(kind, out);
  return out;
}

export function createPbrMaterial(
  kind: PbrSurfaceKind,
  repeatX = 1,
  repeatY = 1,
  extra: Partial<THREE.MeshStandardMaterialParameters> = {}
): THREE.MeshStandardMaterial {
  const data = generateSurfaceData(kind);
  const normalCanvas = buildNormalCanvas(data.height, data.size, kind === 'terrazzo' || kind === 'bath_tile' ? 2.6 : 3.2);
  const roughCanvas = buildRoughnessCanvas(data.rough, data.size);

  const prep = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  return new THREE.MeshStandardMaterial({
    map: prep(data.albedo, true),
    normalMap: prep(normalCanvas, false),
    normalScale: new THREE.Vector2(kind === 'asphalt_wet' ? 0.32 : 0.72, kind === 'asphalt_wet' ? 0.32 : 0.72),
    roughnessMap: prep(roughCanvas, false),
    roughness: 1.0,
    metalness: kind === 'zinc_rust' ? 0.42 : 0.05,
    ...extra,
  });
}
