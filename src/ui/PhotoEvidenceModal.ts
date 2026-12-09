/**
 * Renders atmospheric diegetic photographs (polaroid / red-safelight darkroom prints)
 * for photographed evidence strings across Chapters 2, 3, and 5.
 */
export function drawEvidencePhotoCanvas(caption: string, width = 280, height = 160): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;

  const isDarkroom = /ไฟแดง|ล้างฟิล์ม|เสลี่ยง|ต้นน้ำ|ตราจอง/.test(caption);
  const isPillar = /เสา|ศาลาธรรม|รอยเล็บ/.test(caption);
  const isArch = /ยันต์|ประตูโขง/.test(caption);
  const isKoom = /เจ้านาง|คุ้มหลวง|หิ้ง/.test(caption);
  const isWaterfall = /น้ำตก|ดอย|เจดีย์|วิว/.test(caption);

  // Sky / film base gradient
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  if (isDarkroom) {
    bg.addColorStop(0, '#1e0508');
    bg.addColorStop(1, '#3b090e');
  } else if (isWaterfall) {
    bg.addColorStop(0, '#0c1726');
    bg.addColorStop(1, '#1e2f3d');
  } else {
    bg.addColorStop(0, '#0b0e14');
    bg.addColorStop(1, '#1c1814');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle film grain & vignette
  for (let i = 0; i < 160; i++) {
    const gx = ((i * 73) % width);
    const gy = ((i * 41) % height);
    ctx.fillStyle = `rgba(255,245,225,${(i % 5) * 0.015})`;
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }

  if (isPillar) {
    // Whitewashed Sala Tham pillar with hidden mud claw scratches
    ctx.fillStyle = '#cfc8bc';
    ctx.fillRect(width * 0.36, 12, width * 0.28, height - 24);
    ctx.strokeStyle = '#6b1a1a';
    ctx.lineWidth = 2.4;
    for (let s = 0; s < 4; s++) {
      ctx.beginPath();
      ctx.moveTo(width * 0.42 + s * 8, 44);
      ctx.lineTo(width * 0.4 + s * 9, 98);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(107, 26, 26, 0.72)';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('ต้นน้ำ 67', width * 0.4, 118);
  } else if (isArch) {
    // Mossy Lanna arch revealing vermilion yantra characters under flash
    ctx.fillStyle = '#332b24';
    ctx.fillRect(40, 22, 34, height - 34);
    ctx.fillRect(width - 74, 22, 34, height - 34);
    ctx.fillRect(32, 16, width - 64, 28);
    ctx.strokeStyle = '#a83232';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(width * 0.41, 52, width * 0.18, 68);
    ctx.beginPath();
    ctx.moveTo(width * 0.44, 62);
    ctx.lineTo(width * 0.56, 110);
    ctx.moveTo(width * 0.56, 62);
    ctx.lineTo(width * 0.44, 110);
    ctx.stroke();
  } else if (isKoom) {
    // Spectral crimson figure beside spirit shelf
    ctx.fillStyle = '#24150e';
    ctx.fillRect(0, height - 30, width, 30);
    ctx.fillStyle = '#3b2416';
    ctx.fillRect(width * 0.6, 40, 48, 8);
    const g = ctx.createRadialGradient(width * 0.38, 72, 4, width * 0.38, 82, 46);
    g.addColorStop(0, 'rgba(185, 58, 58, 0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(width * 0.2, 24, 96, 110);
    ctx.fillStyle = 'rgba(220, 210, 190, 0.65)';
    ctx.beginPath();
    ctx.arc(width * 0.38, 62, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (isWaterfall) {
    // Doi Suthep silhouette & waterfall / chedi
    ctx.fillStyle = '#152230';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(width * 0.35, 36);
    ctx.lineTo(width * 0.72, 54);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(186, 230, 253, 0.48)';
    ctx.fillRect(width * 0.45, 56, 22, height - 56);
  } else {
    // Red bridge arch + ghostly palanquin silhouettes
    ctx.fillStyle = '#10141c';
    ctx.fillRect(0, height * 0.68, width, height * 0.32);
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, height * 0.68);
    ctx.quadraticCurveTo(width * 0.5, height * 0.5, width - 20, height * 0.68);
    ctx.stroke();
    ctx.fillStyle = isDarkroom ? 'rgba(210, 80, 80, 0.78)' : 'rgba(18, 8, 10, 0.85)';
    [0.32, 0.42, 0.58, 0.68].forEach((rx) => {
      ctx.fillRect(width * rx - 5, height * 0.46, 10, 32);
    });
    if (isDarkroom) {
      ctx.fillStyle = 'rgba(235, 205, 195, 0.72)';
      ctx.beginPath();
      ctx.arc(width * 0.2, height * 0.64, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Camera lens corner vignette
  const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.25, width * 0.5, height * 0.5, width * 0.68);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.68)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  return c;
}

export function buildPhotoAlbumHtml(photos: string[]): string {
  if (photos.length === 0) {
    return '<p style="color:#9fa6b8;font-size:0.85rem">ยังไม่มีภาพถ่ายหลักฐาน (กด [C] หรือปุ่มกล้องใกล้จุดผิดปกติ)</p>';
  }
  return `<div class="photo-album-grid">${photos
    .map(
      (caption, idx) =>
        `<div class="photo-card" data-photo-idx="${idx}">
          <canvas data-photo-caption="${caption.replace(/"/g, '&quot;')}" width="260" height="148"></canvas>
          <div style="font-size:0.82rem;line-height:1.35">${caption}</div>
        </div>`
    )
    .join('')}</div>`;
}

export function hydratePhotoAlbumCanvases(container: HTMLElement): void {
  container.querySelectorAll<HTMLCanvasElement>('canvas[data-photo-caption]').forEach((el) => {
    const caption = el.dataset.photoCaption ?? '';
    const src = drawEvidencePhotoCanvas(caption, el.width, el.height);
    const ctx = el.getContext('2d');
    if (ctx) ctx.drawImage(src, 0, 0);
  });
}
