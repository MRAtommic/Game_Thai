import * as THREE from 'three';
import { drawCh2CharacterCanvas } from '../art/Chapter2Sprites';
import { drawCh3CharacterCanvas } from '../art/Chapter3Sprites';
import { drawCh4CharacterCanvas } from '../art/Chapter4Sprites';
import { drawCh5CharacterCanvas } from '../art/Chapter5Sprites';
import { drawCh6CharacterCanvas } from '../art/Chapter6Sprites';
import { drawCharacterCanvas } from '../art/SpriteFactory';
import { SoundEngine } from '../audio/SoundEngine';
import { createNorthernPalanquinAssembly } from '../world/NorthernPalanquin';
import { iconLabel } from './HudIcons';

let cached3DPalanquinFrames: HTMLCanvasElement[] | null = null;

function get3DPalanquinFrames(): HTMLCanvasElement[] {
  if (cached3DPalanquinFrames) return cached3DPalanquinFrames;
  try {
    const w = 260;
    const h = 320;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);
    camera.position.set(0.45, 2.45, 5.95);
    camera.lookAt(0, 1.95, 0);

    scene.add(new THREE.AmbientLight('#94a3b8', 0.9));
    const dir = new THREE.DirectionalLight('#e2e8f0', 1.1);
    dir.position.set(2, 5, 4);
    scene.add(dir);

    const pal = createNorthernPalanquinAssembly();
    pal.glow.intensity = 4.2;
    scene.add(pal.group);

    const frames: HTMLCanvasElement[] = [];
    for (let f = 0; f < 4; f++) {
      const phase = (f / 4) * Math.PI * 2;
      pal.cabin.rotation.z = Math.sin(phase) * 0.035;
      pal.bearers.forEach((b) => {
        const s = Math.sin(phase + b.phase) * 0.36;
        b.legL.rotation.z = s;
        b.legR.rotation.z = -s;
      });
      pal.lanterns.forEach((l, idx) => {
        l.rotation.z = Math.sin(phase + idx) * 0.18;
      });
      renderer.render(scene, camera);
      const snap = document.createElement('canvas');
      snap.width = w;
      snap.height = h;
      snap.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
      frames.push(snap);
    }
    try {
      renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {}
    renderer.dispose();
    cached3DPalanquinFrames = frames;
    return frames;
  } catch {
    return [drawCh5CharacterCanvas('palanquin_ghost', 0)];
  }
}

interface GhostEntry {
  id: string;
  chapter: string;
  name: string;
  note: string;
  drawFrame: (frame: number) => HTMLCanvasElement;
}

function renderCh4ToCanvas(kind: 'phee_ha', frame: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 180;
  const ctx = c.getContext('2d')!;
  drawCh4CharacterCanvas(ctx, kind, frame, 160, 180);
  return c;
}

const GHOST_ENTRIES: GhostEntry[] = [
  {
    id: 'prim_chase',
    chapter: 'บทที่ 1',
    name: 'ผีพริม (ห้อง 304)',
    note: 'โหมดไล่ล่า — กรงเล็บเลือด เขี้ยว และดวงตาสีแดง',
    drawFrame: (f) => drawCharacterCanvas('prim_chase', f),
  },
  {
    id: 'krasue',
    chapter: 'บทที่ 2',
    name: 'ผีกระสือ (อีสาน)',
    note: 'หัวขาดเห็นกระดูกคอ ปอด-ซี่โครง หัวใจเรืองแสง ลำไส้หยดเลือด',
    drawFrame: (f) => drawCh2CharacterCanvas('krasue', f),
  },
  {
    id: 'dancer_chase',
    chapter: 'บทที่ 3',
    name: 'ผีนางรำ (ห้องดนตรี)',
    note: 'ชุดสไบทองเปื้อนเลือด พร้อมกรงเล็บดำพุ่งไล่ล่า',
    drawFrame: (f) => drawCh3CharacterCanvas('dancer_chase', f),
  },
  {
    id: 'phee_ha',
    chapter: 'บทที่ 4',
    name: 'ผีห่าอโยธยา',
    note: 'ผู้ติดเชื้อโรคห่าสมัยอโยธยา — แผลเลือดและดวงตาเรืองแสง',
    drawFrame: (f) => renderCh4ToCanvas('phee_ha', f),
  },
  {
    id: 'palanquin_ghost',
    chapter: 'บทที่ 5',
    name: 'ขบวนเสลี่ยงผีแดง (3D)',
    note: 'เสลี่ยงปราสาทล้านนา 3 มิติ บ่าวหัวขาด 4 ตน โคมผีแดง 4 มุม และเจ้านางด้านใน',
    drawFrame: (f) => {
      const frames = get3DPalanquinFrames();
      return frames[f % frames.length];
    },
  },
  {
    id: 'jao_nang',
    chapter: 'บทที่ 5',
    name: 'ผีเจ้านางบัวคำ',
    note: 'วิญญาณเจ้านางในเสลี่ยง — ตากลวงน้ำตาเลือดและปิ่นหยก',
    drawFrame: (f) => drawCh5CharacterCanvas('jao_nang', f),
  },
  {
    id: 'phee_pop',
    chapter: 'บทที่ 6',
    name: 'ผีปอบป่าช้าบ้านดง',
    note: 'แฝงตัวในหมู่บ้าน ตาวาวแดงเมื่อไฟฉายส่อง กลายร่างวิ่งสี่ขาไล่ขย้ำยามค่ำ',
    drawFrame: (f) => drawCh6CharacterCanvas('phee_pop', f),
  },
];

export function mountGhostPreviewGallery(sound: SoundEngine): void {
  const btn = document.getElementById('btn-open-bestiary');
  if (!btn || btn.dataset.boundBestiary) return;
  btn.dataset.boundBestiary = '1';
  btn.addEventListener('click', () => openBestiaryModal(sound));
}

function openBestiaryModal(sound: SoundEngine): void {
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalClose = document.getElementById('modal-close');
  if (!modalBackdrop || !modalTitle || !modalBody) return;

  modalTitle.innerHTML = iconLabel('eye', 'สารานุกรมหน้าตาผีจริงจากในเกม (คลิกเพื่อซูมดูรายละเอียด)', 17);
  modalBody.innerHTML = `<div class="ghost-preview-grid" id="ghost-preview-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px"></div>`;
  modalBackdrop.classList.remove('hidden');

  const grid = document.getElementById('ghost-preview-grid')!;
  const canvases: Array<{ entry: GhostEntry; canvas: HTMLCanvasElement }> = [];

  GHOST_ENTRIES.forEach((entry) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'ghost-preview-card';
    card.innerHTML = `
      <span class="ghost-card-chap">${entry.chapter}</span>
      <canvas class="ghost-card-canvas" width="128" height="160"></canvas>
      <strong class="ghost-card-name">${entry.name}</strong>
    `;
    const c = card.querySelector('canvas')!;
    canvases.push({ entry, canvas: c });
    card.addEventListener('click', () => openGhostInspector(entry, sound));
    grid.appendChild(card);
  });

  let frame = 0;
  const drawAll = () => {
    canvases.forEach(({ entry, canvas }) => {
      const src = entry.drawFrame(frame);
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / src.width, canvas.height / src.height);
      const dw = src.width * scale;
      const dh = src.height * scale;
      ctx.drawImage(src, (canvas.width - dw) * 0.5, (canvas.height - dh) * 0.5, dw, dh);
    });
  };
  drawAll();

  const timer = window.setInterval(() => {
    if (modalBackdrop.classList.contains('hidden')) {
      window.clearInterval(timer);
      return;
    }
    frame = (frame + 1) % 4;
    drawAll();
  }, 260);

  const cleanup = () => {
    window.clearInterval(timer);
    modalBackdrop.classList.add('hidden');
  };
  modalClose?.addEventListener('click', cleanup, { once: true });
  modalBackdrop.addEventListener(
    'click',
    (e) => {
      if (e.target === modalBackdrop) cleanup();
    },
    { once: true }
  );
}

function openGhostInspector(entry: GhostEntry, sound: SoundEngine): void {
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const modalClose = document.getElementById('modal-close');
  if (!modalBackdrop || !modalTitle || !modalBody) return;

  modalTitle.textContent = `${entry.chapter} — ${entry.name}`;
  modalBody.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;gap:10px">
      <div style="background:radial-gradient(circle, rgba(127,29,29,0.28), rgba(4,6,12,0.95));border:1px solid rgba(248,113,113,0.35);border-radius:10px;padding:12px">
        <canvas id="ghost-zoom-canvas" width="260" height="320" style="display:block"></canvas>
      </div>
      <p style="margin:0;text-align:center;color:#e2e8f0;font-size:0.9rem">${entry.note}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
        <button id="ghost-test-scare" type="button" class="primary-btn">${iconLabel('volume', 'ทดลองฟังเสียงผี')}</button>
        <button id="ghost-step-frame" type="button" class="secondary-btn">${iconLabel('film', 'เปลี่ยนเฟรมถัดไป')}</button>
      </div>
    </div>
  `;
  modalBackdrop.classList.remove('hidden');

  let zFrame = 0;
  const zoomCanvas = document.getElementById('ghost-zoom-canvas') as HTMLCanvasElement | null;
  const drawZoom = () => {
    if (!zoomCanvas) return;
    const src = entry.drawFrame(zFrame);
    const ctx = zoomCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, zoomCanvas.width, zoomCanvas.height);
    const scale = Math.min(zoomCanvas.width / src.width, zoomCanvas.height / src.height);
    const dw = src.width * scale;
    const dh = src.height * scale;
    ctx.drawImage(src, (zoomCanvas.width - dw) * 0.5, (zoomCanvas.height - dh) * 0.5, dw, dh);
  };
  drawZoom();

  const timer = window.setInterval(() => {
    if (modalBackdrop.classList.contains('hidden')) {
      window.clearInterval(timer);
      return;
    }
    zFrame = (zFrame + 1) % 4;
    drawZoom();
  }, 240);

  document.getElementById('ghost-test-scare')?.addEventListener('click', () => {
    sound.init();
    sound.playScare();
  });
  document.getElementById('ghost-step-frame')?.addEventListener('click', () => {
    zFrame = (zFrame + 1) % 4;
    drawZoom();
  });

  const cleanup = () => {
    window.clearInterval(timer);
    modalBackdrop.classList.add('hidden');
  };
  modalClose?.addEventListener('click', cleanup, { once: true });
  modalBackdrop.addEventListener(
    'click',
    (e) => {
      if (e.target === modalBackdrop) cleanup();
    },
    { once: true }
  );
}
