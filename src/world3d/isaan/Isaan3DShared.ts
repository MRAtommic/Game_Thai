import * as THREE from 'three';
import { WorldCollider3D } from '../WorldCollider3D';

/** Master spatial constants for the 259-meter 3D Isaan Village (1:1 X parity with IsaanWorld.ts). */
export const ISAAN3D_MIN_X = -119.5;
export const ISAAN3D_MAX_X = 137.0;
export const ISAAN3D_WALK_MIN_Z = -18.5;
export const ISAAN3D_WALK_MAX_Z = 10.6;

/** Road & lane Z-coordinates (positive Z is South / toward viewer in 2.5D). */
export const ISAAN3D_ROAD_Z = 6.2;
export const ISAAN3D_ROAD_WIDTH = 6.6;
export const ISAAN3D_LANE_WEST_Z = 4.65;
export const ISAAN3D_LANE_EAST_Z = 7.75;
export const ISAAN3D_WALKWAY_Z = 0.4;

/** Elevated floor heights for seamless walk-in interiors. */
export const STILT_HOUSE_FLOOR_Y = 2.35;
export const UBOSOT_FLOOR_Y = 1.1;
export const KUTI_FLOOR_Y = 1.25;
export const MIDWIFE_HUT_FLOOR_Y = 0.75;

export interface HingedDoor3D {
  id: string;
  pivot: THREE.Group;
  colliderId: string;
  isOpen: boolean;
  openAngle: number;
  currentAngle: number;
  worldX: number;
  worldY: number;
  worldZ: number;
}

export interface IsaanInteractTarget {
  id: string;
  mesh: THREE.Object3D;
}

/** Creates a crisp Thai/English signboard CanvasTexture without blur or emojis. */
export function makeThaiSignTex(
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
  border: string,
  w = 512,
  h = 160
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = subtitle ? '700 44px "Sarabun", "Noto Sans Thai", sans-serif' : '700 48px "Sarabun", "Noto Sans Thai", sans-serif';
  ctx.fillText(title, w * 0.5, subtitle ? h * 0.38 : h * 0.52);

  if (subtitle) {
    ctx.globalAlpha = 0.88;
    ctx.font = '600 26px "Sarabun", "Noto Sans Thai", sans-serif';
    ctx.fillText(subtitle, w * 0.5, h * 0.74);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Paints a traditional Thai temple wall mural (Buddhist heaven/earth narrative) for the 3D Ubosot interior. */
export function makeUbosotMuralTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#1e2736');
  bg.addColorStop(0.55, '#3b2e22');
  bg.addColorStop(1, '#2a2219');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Gold lotus border top and bottom
  ctx.fillStyle = '#c89b3c';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 244, 512, 12);
  ctx.strokeStyle = '#e5be5c';
  ctx.lineWidth = 2;
  for (let x = 16; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x - 10, 12);
    ctx.quadraticCurveTo(x, 28, x + 10, 12);
    ctx.stroke();
  }

  // Stylized temple pavilions & cloud scrolls in ochre/gold/vermilion
  for (let i = 0; i < 4; i++) {
    const px = 64 + i * 124;
    ctx.fillStyle = '#7e2a22';
    ctx.fillRect(px - 22, 118, 44, 72);
    ctx.fillStyle = '#d4a644';
    ctx.beginPath();
    ctx.moveTo(px - 34, 120);
    ctx.lineTo(px, 68);
    ctx.lineTo(px + 34, 120);
    ctx.closePath();
    ctx.fill();
    // Stylized spire
    ctx.fillRect(px - 3, 46, 6, 24);
  }
  // Golden Bodhi leaves & clouds
  ctx.strokeStyle = 'rgba(229,190,92,0.52)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 12; i++) {
    const cx = 30 + i * 42;
    const cy = 44 + (i % 2) * 18;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

/** Paints a sepia portrait of an elderly Thai woman/ancestor for Grandma Boonma & Cemetery Urns. */
export function makeAncestorPortraitTex(seed = 0): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 200;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d241c';
  ctx.fillRect(0, 0, 160, 200);
  ctx.strokeStyle = '#9a7c48';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 144, 184);

  const grad = ctx.createRadialGradient(80, 92, 14, 80, 96, 72);
  grad.addColorStop(0, '#a89476');
  grad.addColorStop(1, '#493c2d');
  ctx.fillStyle = grad;
  ctx.fillRect(14, 14, 132, 172);

  // Shoulders
  ctx.fillStyle = seed % 2 === 0 ? '#2b2420' : '#3a2d24';
  ctx.beginPath();
  ctx.ellipse(80, 176, 48, 36, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.fillStyle = '#c8b294';
  ctx.beginPath();
  ctx.ellipse(80, 88, 28, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Hair (short white/grey bun)
  ctx.fillStyle = seed === 0 ? '#c9c5bc' : '#322c28';
  ctx.beginPath();
  ctx.arc(80, 74, 30, Math.PI, Math.PI * 2);
  ctx.fill();
  // Eyes & mouth
  ctx.fillStyle = '#241c16';
  ctx.fillRect(67, 84, 7, 4);
  ctx.fillRect(86, 84, 7, 4);
  ctx.fillRect(74, 104, 12, 2.5);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Adds an interactive invisible/subtle hitbox mesh tagged with `userData.interactId`. */
export function addInteractHitbox(
  parent: THREE.Object3D,
  id: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  targets: IsaanInteractTarget[]
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.userData.interactId = id;
  parent.add(mesh);
  targets.push({ id, mesh });
  return mesh;
}

/** Builds a real swinging wooden door with collider toggle and interact hitbox. */
export function buildHingedDoor(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  targets: IsaanInteractTarget[],
  doors: HingedDoor3D[],
  opts: {
    id: string;
    hingeX: number;
    baseY: number;
    hingeZ: number;
    width: number;
    height: number;
    thickness?: number;
    color?: string;
    openAngle?: number;
    facingZ?: boolean;
  }
): HingedDoor3D {
  const thick = opts.thickness ?? 0.08;
  const pivot = new THREE.Group();
  pivot.position.set(opts.hingeX, opts.baseY, opts.hingeZ);
  parent.add(pivot);

  const doorMat = new THREE.MeshStandardMaterial({
    color: opts.color ?? '#5a3922',
    roughness: 0.78,
    metalness: 0.06,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: '#c8a454',
    roughness: 0.35,
    metalness: 0.7,
  });

  const facingZ = opts.facingZ ?? true;
  const leaf = new THREE.Mesh(
    facingZ
      ? new THREE.BoxGeometry(opts.width, opts.height, thick)
      : new THREE.BoxGeometry(thick, opts.height, opts.width),
    doorMat
  );
  leaf.position.set(
    facingZ ? opts.width * 0.5 : 0,
    opts.height * 0.5,
    facingZ ? 0 : opts.width * 0.5
  );
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  leaf.userData.interactId = opts.id;
  pivot.add(leaf);

  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), handleMat);
  handle.position.set(
    facingZ ? opts.width * 0.84 : thick * 0.7,
    opts.height * 0.48,
    facingZ ? thick * 0.7 : opts.width * 0.84
  );
  pivot.add(handle);

  const colliderId = `door_col_${opts.id}`;
  const cx = facingZ ? opts.hingeX + opts.width * 0.5 : opts.hingeX;
  const cz = facingZ ? opts.hingeZ : opts.hingeZ + opts.width * 0.5;
  collider.addBox(
    colliderId,
    cx,
    opts.baseY + opts.height * 0.5,
    cz,
    facingZ ? opts.width : thick + 0.14,
    opts.height,
    facingZ ? thick + 0.14 : opts.width,
    true,
    true
  );

  targets.push({ id: opts.id, mesh: leaf });

  const entry: HingedDoor3D = {
    id: opts.id,
    pivot,
    colliderId,
    isOpen: false,
    openAngle: opts.openAngle ?? -Math.PI * 0.58,
    currentAngle: 0,
    worldX: cx,
    worldY: opts.baseY + opts.height * 0.5,
    worldZ: cz,
  };
  doors.push(entry);
  return entry;
}

/** Creates a grounded tropical palm / rural tree without floating trunks. */
export function buildIsaanTree(
  x: number,
  z: number,
  height = 5.4,
  canopyColor = '#284a22',
  isPalm = false
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4c3828', roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.85 });

  if (isPalm) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, height, 8), trunkMat);
    trunk.position.y = height * 0.5;
    trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.42), leafMat);
      frond.position.set(Math.cos(a) * 0.85, height - 0.15, Math.sin(a) * 0.85);
      frond.rotation.y = -a;
      frond.rotation.z = -0.35;
      g.add(frond);
    }
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, height * 0.55, 8), trunkMat);
    trunk.position.y = height * 0.275;
    trunk.castShadow = true;
    g.add(trunk);

    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(height * 0.32, 1), leafMat);
    c1.position.set(0, height * 0.68, 0);
    c1.castShadow = true;
    g.add(c1);

    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(height * 0.23, 1), leafMat);
    c2.position.set(height * 0.18, height * 0.62, height * 0.12);
    g.add(c2);

    const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(height * 0.22, 1), leafMat);
    c3.position.set(-height * 0.16, height * 0.6, -height * 0.1);
    g.add(c3);
  }
  return g;
}

/** Builds open wooden/iron railings around an elevated deck so players see through AND never fall off. */
export function addOpenDeckRailing(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  idPrefix: string,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  floorY: number,
  height = 0.92,
  color = '#5c3c24'
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;
  const angle = Math.atan2(dx, dz);
  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });

  // Top & mid rails
  for (const ry of [height, height * 0.52]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, len), mat);
    rail.position.set(cx, floorY + ry, cz);
    rail.rotation.y = angle;
    rail.castShadow = true;
    parent.add(rail);
  }

  // Vertical posts every ~1.2m
  const posts = Math.max(2, Math.ceil(len / 1.2) + 1);
  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, height, 0.08), mat);
    post.position.set(x1 + dx * t, floorY + height * 0.5, z1 + dz * t);
    post.castShadow = true;
    parent.add(post);
  }

  // Axis-aligned safety barrier collider (cameraBlocks=false so 3P camera never jitters on railings)
  const w = Math.max(0.16, Math.abs(dx));
  const d = Math.max(0.16, Math.abs(dz));
  collider.addBox(idPrefix, cx, floorY + height * 0.5, cz, w, height + 0.4, d, false, true);
}
