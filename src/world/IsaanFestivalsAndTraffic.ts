import * as THREE from 'three';
import { buildRealisticCar, buildRealisticMotorcycle, createVehicleWheel } from './VehicleModels';

function addPart(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  color: string,
  x: number,
  y: number,
  z: number,
  roughness = 0.78,
  metalness = 0.08
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeBannerTex(bg: string, border: string, textCol: string, line1: string, line2?: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = border;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = textCol;
  ctx.font = 'bold 20px "IBM Plex Sans Thai", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 128, line2 ? 27 : 40, 224);
  if (line2) {
    ctx.font = '14px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(line2, 128, 56, 224);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWheel(radius: number, width: number): THREE.Group {
  const wg = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 14),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 })
  );
  tire.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.02, 8),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.3 })
  );
  rim.rotation.x = Math.PI / 2;
  wg.add(tire, rim);
  return wg;
}

let villagerSeedCounter = 0;

const clothTexCache = new Map<string, THREE.CanvasTexture>();
let cachedBambooHatTex: THREE.CanvasTexture | null = null;
let cachedSpeakerFrontTex: THREE.CanvasTexture | null = null;
let cachedContactShadowTex: THREE.CanvasTexture | null = null;

function getClothShirtTex(shirtCol: string, seed: number): THREE.CanvasTexture {
  const key = `${shirtCol}_${seed % 3}`;
  const existing = clothTexCache.get(key);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = shirtCol;
  ctx.fillRect(0, 0, 64, 64);
  // Subtle cotton weave + Thai Morhom/collar/pocket fold detail
  for (let y = 0; y < 64; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(0, y, 64, 1);
  }
  if (seed % 3 === 0) {
    // Classic Thai checkered Pha Khao Ma stripe accent
    ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
    for (let x = 0; x < 64; x += 8) ctx.fillRect(x, 0, 2, 64);
  } else if (seed % 3 === 1) {
    // Collar V-neck trim
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(32, 12);
    ctx.lineTo(42, 0);
    ctx.lineTo(38, 0);
    ctx.lineTo(32, 7);
    ctx.lineTo(26, 0);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  clothTexCache.set(key, tex);
  return tex;
}

function getBambooHatTex(): THREE.CanvasTexture {
  if (cachedBambooHatTex) return cachedBambooHatTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b48a46';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? '#8c662d' : '#cfa861';
    ctx.fillRect(0, y, 128, 3);
  }
  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = 'rgba(40, 25, 10, 0.22)';
    ctx.fillRect(x, 0, 2, 128);
  }
  // Darker weathered rim edge
  ctx.fillStyle = '#5c4018';
  ctx.fillRect(0, 114, 128, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBambooHatTex = tex;
  return tex;
}

function getSpeakerFrontTex(accentGold: boolean): THREE.CanvasTexture {
  if (cachedSpeakerFrontTex && !accentGold) return cachedSpeakerFrontTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111318';
  ctx.fillRect(0, 0, 128, 256);
  // Metal corner trim
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 250);
  // Perforated speaker mesh grill texture
  ctx.fillStyle = '#1e222b';
  for (let y = 12; y < 244; y += 6) {
    for (let x = 12; x < 116; x += 6) {
      ctx.fillRect(x, y, 3, 3);
    }
  }
  // Dual 18-inch subwoofers with realistic recessed cone & dust cap
  [72, 184].forEach((cy) => {
    const outer = ctx.createRadialGradient(64, cy, 8, 64, cy, 46);
    outer.addColorStop(0, '#090a0d');
    outer.addColorStop(0.5, accentGold ? '#a16207' : '#272c38');
    outer.addColorStop(0.82, accentGold ? '#eab308' : '#181b22');
    outer.addColorStop(1, '#050608');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(64, cy, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Center dust cap
    ctx.fillStyle = '#07080a';
    ctx.beginPath();
    ctx.arc(64, cy, 14, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (!accentGold) cachedSpeakerFrontTex = tex;
  return tex;
}

function getContactShadowTex(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.58)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  cachedContactShadowTex = tex;
  return tex;
}

function attach3DFace(
  g: THREE.Group,
  headY: number,
  radius: number,
  seed: number,
  hasGlasses: boolean,
  hasStache: boolean,
  rosyCheeks: boolean
): void {
  const zFront = radius * 0.92;
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  const browMat = new THREE.MeshBasicMaterial({ color: '#18181b' });
  const browTilt = ((seed % 3) - 1) * 0.08;

  [-0.052, 0.052].forEach((ex, idx) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
    eye.position.set(ex, headY + 0.018, zFront + 0.008);
    g.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.012, 0.015), browMat);
    brow.position.set(ex, headY + 0.05, zFront + 0.004);
    brow.rotation.z = idx === 0 ? browTilt : -browTilt;
    g.add(brow);

    if (rosyCheeks) {
      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 6),
        new THREE.MeshBasicMaterial({ color: '#f472b6' })
      );
      cheek.scale.set(1.1, 0.7, 0.4);
      cheek.position.set(ex * 1.45, headY - 0.022, zFront);
      g.add(cheek);
    }

    if (hasGlasses) {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.028, 0.005, 6, 12),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3 })
      );
      rim.position.set(ex, headY + 0.018, zFront + 0.018);
      g.add(rim);
    }
  });

  if (hasGlasses) {
    addPart(g, 0.045, 0.008, 0.008, '#1e293b', 0, headY + 0.02, zFront + 0.018);
  }
  if (hasStache) {
    addPart(g, 0.068, 0.016, 0.018, '#18181b', 0, headY - 0.036, zFront + 0.01);
  }
  // Mouth (subtle smile or calm expression)
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.046, 0.012, 0.014),
    new THREE.MeshBasicMaterial({ color: rosyCheeks ? '#be123c' : '#451a03' })
  );
  mouth.position.set(0, headY - 0.055, zFront + 0.006);
  g.add(mouth);
}

function makeVillagerFigure(shirtCol: string, pantsCol: string, hatCol?: string, bottleCol?: string): THREE.Group {
  const seed = villagerSeedCounter++;
  const skins = ['#dfad82', '#cf9970', '#c48a62', '#e8bc96'];
  const skinCol = skins[seed % skins.length];
  const hairCols = ['#18181b', '#292524', '#3f2e21', '#9ca3af'];
  const hairCol = hairCols[seed % hairCols.length];
  const isFemale = seed % 3 === 1;
  const hasGlasses = seed % 5 === 2;
  const hasStache = !isFemale && seed % 4 === 3;

  const g = new THREE.Group();
  // Articulated legs pivoting cleanly from the hips (y = 0.52) with rounded shoes!
  const legGeo = new THREE.CylinderGeometry(0.068, 0.058, 0.48, 8);
  const legMat = new THREE.MeshStandardMaterial({ color: pantsCol, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
  const makeLegPivot = (lx: number, name: string) => {
    const p = new THREE.Group();
    p.position.set(lx, 0.52, 0);
    p.name = name;
    const cyl = new THREE.Mesh(legGeo, legMat);
    cyl.position.y = -0.24;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.17), shoeMat);
    shoe.position.set(0, -0.48, 0.03);
    p.add(cyl, shoe);
    g.add(p);
    return p;
  };
  makeLegPivot(-0.08, 'legL');
  makeLegPivot(0.08, 'legR');

  // Sculpted torso + textured Thai cotton shirt & waist Pha Khao Ma
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.18, 0.62, 12),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: getClothShirtTex(shirtCol, seed),
      roughness: 0.84,
    })
  );
  torso.position.set(0, 0.84, 0);
  torso.castShadow = true;
  g.add(torso);
  if (seed % 3 === 0 && shirtCol !== '#ffffff') {
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.184, 0.186, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: '#881337', roughness: 0.82 })
    );
    belt.position.set(0, 0.62, 0);
    g.add(belt);
  }
  addPart(g, 0.1, 0.12, 0.1, skinCol, 0, 1.18, 0);

  // Soft contact shadow grounded under villager's feet
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.42),
    new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, 0.015, 0);
  g.add(shadowDisc);

  // Articulated arms pivoting naturally from shoulders (y = 1.08) with rounded hands!
  const armGeo = new THREE.CylinderGeometry(0.048, 0.04, 0.44, 8);
  const armMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.7 });
  const makeArmPivot = (ax: number, name: string) => {
    const p = new THREE.Group();
    p.position.set(ax, 1.08, 0);
    p.name = name;
    const cyl = new THREE.Mesh(armGeo, armMat);
    cyl.position.y = -0.22;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), armMat);
    hand.position.y = -0.45;
    p.add(cyl, hand);
    g.add(p);
    return p;
  };
  makeArmPivot(-0.21, 'armL');
  makeArmPivot(0.21, 'armR');

  // Rounded 3D head with clean 3D eyes/brows/glasses/mouth (NO flat square plane!)
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 16, 14),
    new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.65 })
  );
  head.position.set(0, 1.35, 0);
  g.add(head);
  attach3DFace(g, 1.35, 0.155, seed, hasGlasses, hasStache, isFemale);

  // Varied hairstyles (cap, side-part, bun, pompadour)
  const hairMat = new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.85 });
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.162, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat);
  hairCap.position.set(0, 1.37, -0.01);
  g.add(hairCap);
  if (isFemale) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), hairMat);
    bun.position.set(0, 1.48, -0.12);
    g.add(bun);
  } else if (seed % 4 === 0) {
    addPart(g, 0.2, 0.07, 0.14, hairCol, 0, 1.5, 0.03);
  }

  if (hatCol) {
    const hat = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.19, 14),
      new THREE.MeshStandardMaterial({
        color: '#e5d4b3',
        map: getBambooHatTex(),
        roughness: 0.88,
      })
    );
    hat.position.set(0, 1.54, 0);
    hat.castShadow = true;
    g.add(hat);
  }
  if (bottleCol) {
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.055, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: bottleCol, roughness: 0.25 })
    );
    bottle.position.set(0.28, 0.72, 0.08);
    bottle.rotation.z = -0.35;
    g.add(bottle);
  }
  return g;
}

export interface MovingVehicle {
  group: THREE.Group;
  wheels: THREE.Group[];
  headlight?: THREE.PointLight;
  x: number;
  dir: 1 | -1;
  speed: number;
  laneZ: number;
  minX: number;
  maxX: number;
}

export interface SongthaewController {
  group: THREE.Group;
  banner: THREE.Mesh;
  wheels: THREE.Group[];
  x: number;
  dir: 1 | -1;
  stopTimer: number;
  lastStopX: number;
  stopWaiters: { group: THREE.Group; stopX: number }[];
  headlight: THREE.PointLight;
}

export interface RotHaeController {
  group: THREE.Group;
  banner: THREE.Mesh;
  wheels: THREE.Group[];
  dancers: { group: THREE.Group; offsetX: number; offsetZ: number; phase: number }[];
  discoLight: THREE.PointLight;
  ledMeshes: THREE.Mesh[];
  x: number;
  dir: 1 | -1;
}

export type VillageMood = 'festive' | 'uneasy' | 'lockdown';

export interface TempleFairController {
  ferrisWheel: THREE.Group;
  gondolas: THREE.Group[];
  bulbs: THREE.Mesh[];
  stageLights: THREE.PointLight[];
  stageDancers: THREE.Group[];
  stageAudience: THREE.Group[];
  boothVendors: THREE.Group[];
  closedSign: THREE.Mesh;
}

export interface RuralActorsController {
  drunkGroup: THREE.Group;
  drunkX: number;
  drunkDir: 1 | -1;
  shoppers: { group: THREE.Group; baseX: number; range: number; speed: number; phase: number }[];
  wisps: { mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }[];
  fireflies: { mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }[];
  campfireGroup: THREE.Group;
  campfireLight: THREE.PointLight;
  khaenPlayer: THREE.Group;
  taniSpirit: THREE.Group;
  taniLight: THREE.PointLight;
  saleng: { group: THREE.Group; wheels: THREE.Group[]; x: number; dir: 1 | -1 };
  schoolSwing: THREE.Group;
  schoolActors: THREE.Group[];
  pretaShadow: THREE.Group;
  morningMonk: { group: THREE.Group; x: number; dir: 1 | -1 };
  rocketFestival: {
    rocketGroup: THREE.Group;
    flameMesh: THREE.Mesh;
    sparkLight: THREE.PointLight;
    skyFlashLight: THREE.PointLight;
    smokePuffs: THREE.Mesh[];
    spectators: THREE.Group[];
    baseX: number;
    baseY: number;
    angle: number;
  };
}

/** Builds the slow-moving Isaan Rot Hae speaker pickup truck + crowd of dancing villagers. */
export function buildRotHaeSystem(scene: THREE.Scene): RotHaeController {
  const group = new THREE.Group();
  const wheels: THREE.Group[] = [];

  // Realistic Sculpted Red Pickup Cab + Hood + Grille + Bumper + Windshield + Spoked Wheels!
  addPart(group, 4.5, 0.24, 1.56, '#1e293b', 0, 0.36, 0, 0.5, 0.4); // chassis & bumpers
  addPart(group, 1.75, 0.62, 1.52, '#b91c1c', 1.4, 0.72, 0, 0.35, 0.3); // sculpted hood + fenders
  addPart(group, 1.05, 0.56, 1.42, '#dc2626', 1.02, 1.28, 0, 0.32, 0.25); // pickup cab roof
  addPart(group, 0.85, 0.4, 1.45, '#0f172a', 1.02, 1.26, 0, 0.12, 0.5); // side door window
  const rhWind = addPart(group, 0.38, 0.48, 1.38, '#1e293b', 1.58, 1.22, 0, 0.12, 0.5);
  rhWind.rotation.z = -0.62;
  addPart(group, 0.12, 0.32, 1.15, '#cbd5e1', 2.26, 0.72, 0, 0.25, 0.7); // chrome grille
  addPart(group, 2.75, 0.52, 1.55, '#991b1b', -0.78, 0.76, 0, 0.45, 0.3); // cargo bed sides

  [-1.35, 1.35].forEach((wx) => {
    [-0.76, 0.76].forEach((wz) => {
      const w = createVehicleWheel(0.32, 0.2);
      w.position.set(wx, 0.32, wz);
      group.add(w);
      wheels.push(w);
    });
  });

  // Giant stacked concert speakers on truck bed! (ตู้ลำโพงรถแห่)
  [-1.55, -0.75, 0.05].forEach((sx, si) => {
    const cabMat = new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 0.82, metalness: 0.18 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.35, 1.3), [
      cabMat,
      cabMat,
      cabMat,
      cabMat,
      new THREE.MeshStandardMaterial({
        map: getSpeakerFrontTex(si === 1),
        roughness: 0.55,
        metalness: 0.25,
      }),
      cabMat,
    ]);
    cab.position.set(sx, 1.62, 0);
    cab.castShadow = true;
    cab.receiveShadow = true;
    group.add(cab);
  });

  // Steel truss frame & glowing party banner
  addPart(group, 2.6, 0.12, 1.35, '#cbd5e1', -0.75, 2.42, 0, 0.35, 0.75);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 0.62),
    new THREE.MeshBasicMaterial({
      map: makeBannerTex('#7e22ce', '#facc15', '#fef08a', 'รถแห่บ้านทุ่ง ออนทัวร์', 'ลำซิ่งชวนม่วน • จังหวะสามช่า'),
      side: THREE.DoubleSide,
    })
  );
  banner.position.set(-0.75, 2.75, 0.68);
  group.add(banner);

  // Flashing disco LEDs along truss
  const ledColors = ['#f43f5e', '#facc15', '#22d3ee', '#a855f7', '#4ade80'];
  const ledMeshes: THREE.Mesh[] = [];
  ledColors.forEach((col, i) => {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshBasicMaterial({ color: col })
    );
    bulb.position.set(-1.75 + i * 0.5, 2.42, 0.72);
    group.add(bulb);
    ledMeshes.push(bulb);
  });

  const discoLight = new THREE.PointLight('#e879f9', 6.5, 14, 1.1);
  discoLight.position.set(-0.6, 2.8, 1.4);
  group.add(discoLight);

  group.position.set(-18, 0, 3.35);
  scene.add(group);

  // 6 Villagers dancing both in front of and walking slowly behind the Rot Hae (authentic weathered Thai rural palette)!
  const dancerDefs = [
    { offsetX: 2.9, offsetZ: -0.38, shirt: '#9d3b5c', pants: '#1e293b', hat: '#c29b57' },
    { offsetX: 3.7, offsetZ: 0.28, shirt: '#b8862d', pants: '#1e3a5f', hat: undefined },
    { offsetX: -2.85, offsetZ: -0.28, shirt: '#2b6b45', pants: '#171c26', hat: '#a16207' },
    { offsetX: -3.55, offsetZ: 0.32, shirt: '#2b548a', pants: '#27303f', hat: undefined },
    { offsetX: -4.25, offsetZ: -0.18, shirt: '#b54d24', pants: '#172540', hat: '#b89448' },
    { offsetX: 4.45, offsetZ: -0.1, shirt: '#6b3b7d', pants: '#18181b', hat: undefined },
  ];
  const dancers = dancerDefs.map((dd, idx) => {
    const dg = makeVillagerFigure(dd.shirt, dd.pants, dd.hat);
    dg.position.set(-18 + dd.offsetX, 0, 3.35 + dd.offsetZ);
    scene.add(dg);
    return { group: dg, offsetX: dd.offsetX, offsetZ: dd.offsetZ, phase: idx * 1.15 };
  });

  return { group, banner, wheels, dancers, discoLight, ledMeshes, x: -18, dir: 1 };
}

/** Builds Thai village Songthaew passenger truck + waiting passengers at the 3 bus stops. */
export function buildSongthaewSystem(scene: THREE.Scene): SongthaewController {
  const group = new THREE.Group();
  const wheels: THREE.Group[] = [];

    // Realistic Sculpted Two-Tone Thai Pickup Songthaew (hollow two-row passenger bay, dual benches, grab rails & driver!)
    addPart(group, 4.75, 0.16, 1.54, '#1e293b', -0.05, 0.28, 0, 0.55, 0.4); // steel chassis + front/rear bumpers
    addPart(group, 1.72, 0.56, 1.5, '#1d4ed8', 1.45, 0.63, 0, 0.35, 0.25); // lower blue pickup hood & doors
    addPart(group, 0.14, 0.28, 1.12, '#cbd5e1', 2.28, 0.64, 0, 0.25, 0.72); // chrome front grille
    [-0.5, 0.5].forEach((lz) => {
      const fLamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.22), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
      fLamp.position.set(2.3, 0.68, lz);
      const tLamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.22), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
      tLamp.position.set(-2.3, 0.66, lz);
      group.add(fLamp, tLamp);
    });
    // Sloped front pickup cabin with smoked windshield, side window & visible driver!
    addPart(group, 1.05, 0.56, 1.4, '#1e40af', 1.05, 1.2, 0, 0.32, 0.25);
    addPart(group, 0.85, 0.38, 1.43, '#0f172a', 1.05, 1.18, 0, 0.12, 0.5);
    const stWind = addPart(group, 0.36, 0.48, 1.36, '#1e293b', 1.62, 1.14, 0, 0.12, 0.5);
    stWind.rotation.z = -0.64;
    [-0.76, 0.76].forEach((mz) => addPart(group, 0.12, 0.14, 0.1, '#1e293b', 1.45, 1.04, mz, 0.4)); // side wing mirrors

    // Hollow Royal Navy Songthaew passenger bay (open interior so both rows of seats & passengers are clearly visible!)
    addPart(group, 2.9, 0.08, 1.52, '#334155', -0.82, 0.46, 0, 0.72, 0.2); // slatted truck bed floor
    addPart(group, 0.08, 0.52, 1.5, '#1e3a8a', 0.59, 0.72, 0, 0.42, 0.2); // front bulkhead behind cab
    [-0.72, 0.72].forEach((sz) => {
      addPart(group, 2.9, 0.48, 0.07, '#1e3a8a', -0.82, 0.7, sz, 0.42, 0.2); // left & right side walls
      addPart(group, 2.92, 0.07, 0.09, '#eab308', -0.82, 0.86, sz, 0.3); // gold route pin-stripe
    });
    // Two facing wooden passenger benches ("สองแถว") along left & right walls!
    [-0.5, 0.5].forEach((bz) => {
      addPart(group, 2.72, 0.06, 0.32, '#92400e', -0.82, 0.72, bz, 0.75);
      addPart(group, 2.72, 0.08, 0.05, '#78350f', -0.82, 0.58, bz + (bz < 0 ? 0.12 : -0.12), 0.75); // bench support leg
    });
    // Rear stainless boarding step & vertical rear entry grab handles!
    addPart(group, 0.36, 0.07, 1.38, '#cbd5e1', -2.42, 0.36, 0, 0.35, 0.65);
    [-0.66, 0.66].forEach((rz) => {
      addPart(group, 0.05, 1.15, 0.05, '#e2e8f0', -2.24, 1.44, rz, 0.22, 0.8); // rear vertical grab bars
    });
    // Slanted stainless steel canopy poles, dual overhead grab rails & arched cream-navy Songthaew roof!
    [-2.2, -0.82, 0.52].forEach((px, pi) => {
      [-0.71, 0.71].forEach((pz) => {
        const post = addPart(group, 0.055, 1.14, 0.055, '#cbd5e1', px, 1.44, pz, 0.25, 0.75);
        if (pi === 0) post.rotation.z = -0.06;
      });
    });
    [-0.26, 0.26].forEach((rz) => {
      addPart(group, 2.74, 0.038, 0.038, '#e2e8f0', -0.84, 1.84, rz, 0.25, 0.8); // dual overhead hand-rails
    });
    addPart(group, 2.98, 0.14, 1.56, '#fef3c7', -0.82, 2.04, 0, 0.45); // curved cream canopy roof
    addPart(group, 3.0, 0.08, 1.58, '#1e3a8a', -0.82, 1.94, 0, 0.45);
    addPart(group, 3.0, 0.05, 1.58, '#eab308', -0.82, 1.88, 0, 0.45);
    const cabLight = new THREE.PointLight('#fde68a', 2.6, 5.2, 1.1);
    cabLight.position.set(-0.82, 1.82, 0);
    group.add(cabLight);

    // Articulated passengers seated face-to-face on BOTH rows ("นั่งสองแถวจริงๆ")!
    const addSeatedPassenger = (
      px: number,
      zBench: number,
      faceAisleDir: 1 | -1,
      shirtCol: string,
      pantsCol: string,
      hairCol: string,
      hatCol?: string,
      holdRail = true
    ) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(px, 0.75, zBench);
      pGrp.rotation.y = faceAisleDir === 1 ? 0 : Math.PI;

      // Pelvis & slightly reclined torso
      addPart(pGrp, 0.22, 0.1, 0.18, pantsCol, 0, 0.04, 0, 0.8);
      const torso = addPart(pGrp, 0.23, 0.36, 0.17, shirtCol, 0, 0.24, -0.02, 0.78);
      torso.rotation.x = -0.06;

      // Thighs extending into the aisle + lower legs down to truck floor + shoes
      [-0.065, 0.065].forEach((lx) => {
        addPart(pGrp, 0.085, 0.09, 0.26, pantsCol, lx, 0.04, 0.13, 0.8);
        addPart(pGrp, 0.08, 0.25, 0.085, pantsCol, lx, -0.11, 0.24, 0.8);
        addPart(pGrp, 0.085, 0.05, 0.12, '#0f172a', lx, -0.23, 0.26, 0.7);
      });

      // Head, eyes, hair & optional farmer hat
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#d9a47c', roughness: 0.75 })
      );
      head.position.set(0, 0.51, -0.02);
      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.85 })
      );
      hair.position.set(0, 0.53, -0.02);
      pGrp.add(head, hair);

      [-0.036, 0.036].forEach((ex) => {
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(0.015, 6, 6),
          new THREE.MeshBasicMaterial({ color: '#111827' })
        );
        eye.position.set(ex, 0.51, 0.075);
        pGrp.add(eye);
      });

      if (hatCol) {
        const hat = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.09, 10),
          new THREE.MeshStandardMaterial({ color: hatCol, roughness: 0.85 })
        );
        hat.position.set(0, 0.62, -0.02);
        pGrp.add(hat);
      }

      // Natural arms: one resting on lap, one reaching up to hold the overhead rail (or both on lap)
      const armLap = addPart(pGrp, 0.065, 0.28, 0.065, shirtCol, -0.145, 0.21, 0.06, 0.75);
      armLap.rotation.x = -0.55;
      const armReach = addPart(
        pGrp,
        0.065,
        holdRail ? 0.38 : 0.28,
        0.065,
        shirtCol,
        0.145,
        holdRail ? 0.52 : 0.21,
        holdRail ? 0.12 : 0.06,
        0.75
      );
      armReach.rotation.x = holdRail ? 0.42 : -0.55;

      group.add(pGrp);
    };

    // Row 1 (far bench z = -0.49, facing +Z aisle): 3 passengers
    addSeatedPassenger(-1.68, -0.49, 1, '#f472b6', '#1e293b', '#111827', undefined, true);
    addSeatedPassenger(-0.82, -0.49, 1, '#eab308', '#334155', '#1c1917', '#ca8a04', false);
    addSeatedPassenger(0.06, -0.49, 1, '#38bdf8', '#1e3a8a', '#374151', undefined, true);
    // Row 2 (near bench z = +0.49, facing -Z aisle): 2 staggered passengers
    addSeatedPassenger(-1.26, 0.49, -1, '#fb923c', '#1f2937', '#111827', undefined, true);
    addSeatedPassenger(-0.36, 0.49, -1, '#a78bfa', '#312e81', '#292524', '#d97706', false);

    const signPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.44),
      new THREE.MeshBasicMaterial({
        map: makeBannerTex('#1e3a8a', '#facc15', '#ffffff', 'สองแถว บ้านทุ่ง - ตลาด - วัด'),
        side: THREE.DoubleSide,
      })
    );
    signPlane.position.set(-0.82, 2.02, 0.82);
    group.add(signPlane);

  [-1.38, 1.48].forEach((wx) => {
    [-0.75, 0.75].forEach((wz) => {
      const w = createVehicleWheel(0.3, 0.18);
      w.position.set(wx, 0.3, wz);
      group.add(w);
      wheels.push(w);
    });
  });

  const hl = new THREE.PointLight('#fef08a', 4.0, 10, 1.4);
  hl.position.set(2.3, 0.85, 0.4);
  group.add(hl);

  group.position.set(-60, 0, 4.45);
  scene.add(group);

  // Waiting passengers standing beside the 3 Songthaew stops (-82, -24.5, +61.6)
  const stopWaiters = [-80.4, -24.5, 63.1].map((sx, idx) => {
    const w = makeVillagerFigure(idx === 0 ? '#0ea5e9' : idx === 1 ? '#f43f5e' : '#eab308', '#1e293b', idx === 2 ? '#a16207' : undefined);
    w.position.set(sx, 0, 1.95);
    scene.add(w);
    return { group: w, stopX: sx };
  });

  return { group, banner: signPlane, wheels, x: -60, dir: 1, stopTimer: 0, lastStopX: 999, stopWaiters, headlight: hl };
}

/** Builds ambient cars, motorbikes, and commuter bicycles along the village highway + parked roadside vehicles. */
export function buildTrafficAndParkedVehicles(scene: THREE.Scene): MovingVehicle[] {
        const vehicles: MovingVehicle[] = [];

        const spawnCar = (x: number, dir: 1 | -1, bodyCol: string, laneZ: number, speed: number, isPickup: boolean) => {
          const res = buildRealisticCar({
            bodyColor: bodyCol,
            variant: isPickup ? 'pickup' : 'sedan',
            facing: 1,
            withPointHeadlight: true,
          });
          res.group.position.set(x, 0, laneZ);
          res.group.scale.x = dir;
          scene.add(res.group);
          vehicles.push({ group: res.group, wheels: res.wheels, headlight: res.headlight, x, dir, speed, laneZ, minX: -108, maxX: 122 });
        };

        const spawnMotorbike = (x: number, dir: 1 | -1, bodyCol: string, jacketCol: string, laneZ: number, speed: number) => {
          const res = buildRealisticMotorcycle({
            bodyColor: bodyCol,
            withRider: true,
            riderJacket: jacketCol,
            helmetColor: '#f8fafc',
            facing: 1,
          });
          res.group.position.set(x, 0, laneZ);
          res.group.scale.x = dir;
          scene.add(res.group);
          vehicles.push({ group: res.group, wheels: res.wheels, headlight: res.headlight, x, dir, speed, laneZ, minX: -108, maxX: 122 });
        };

        const spawnVillagerBike = (x: number, dir: 1 | -1, shirtCol: string, laneZ: number, speed: number) => {
          const res = buildRealisticMotorcycle({
            bodyColor: '#0f766e',
            withRider: true,
            riderJacket: shirtCol,
            helmetColor: '#fef08a',
            facing: 1,
          });
          res.group.position.set(x, 0, laneZ);
          res.group.scale.x = dir;
          scene.add(res.group);
          vehicles.push({ group: res.group, wheels: res.wheels, headlight: res.headlight, x, dir, speed, laneZ, minX: -104, maxX: 98 });
        };

        // Moving village highway traffic spaced across clear non-overlapping Z lanes
        spawnCar(-85, 1, '#94a3b8', 3.55, 5.4, true); // silver pickup
        spawnCar(48, -1, '#0284c7', 4.85, 5.8, false); // blue sedan
        spawnMotorbike(-45, 1, '#dc2626', '#1e293b', 2.45, 6.6);
        spawnMotorbike(18, -1, '#16a34a', '#92400e', 4.2, 6.2);
        spawnMotorbike(72, -1, '#2563eb', '#be185d', 4.25, 6.8);
        spawnVillagerBike(-30, 1, '#f59e0b', 2.85, 3.2);
        spawnVillagerBike(60, -1, '#10b981', 2.9, 3.0);

        // Parked realistic motorbikes cleanly parked at the market & temple fair roadside
        [-58.8, -34.0, 27.6, 62.5].forEach((px, idx) => {
          const parked = buildRealisticMotorcycle({
            bodyColor: idx % 2 === 0 ? '#dc2626' : '#2563eb',
            withRider: false,
            facing: idx % 2 === 0 ? 1 : -1,
          }).group;
          parked.position.set(px, 0, -0.32);
          parked.rotation.y = idx % 2 === 0 ? 0.18 : -0.2;
          scene.add(parked);
        });

        return vehicles;
      }

      /** Builds the vibrant Isaan Wat Pa Temple Fair (งานวัด): rotating Ferris Wheel, connected string flags, game booths with vendors, and Morlam stage. */
      export function buildTempleFairZone(scene: THREE.Scene): TempleFairController {
        // Festive brick-stone fairground plaza flooring (+59.5 .. +94.5) blending cleanly from Temple courtyard
        addPart(scene, 35.0, 0.06, 6.2, '#574c45', 77.0, 0.03, 0.2, 0.92);

        // 1) Giant Illuminated Rotating Ferris Wheel (ชิงช้าสวรรค์งานวัด x = 76, z = -3.4)
        const wheelCenterX = 76.0;
        const wheelCenterY = 6.3;
        const wheelZ = -3.6;
        // Twin front/back A-frame support legs grounded cleanly under the 10m Ferris wheel
        [-1.9, 1.9].forEach((dx) => {
          [-0.52, 0.52].forEach((lz) => {
            const leg = addPart(scene, 0.22, 6.9, 0.22, '#475569', wheelCenterX + dx * 0.62, 3.25, wheelZ + lz, 0.5, 0.6);
            leg.rotation.z = dx > 0 ? 0.3 : -0.3;
          });
        });

        const ferrisWheel = new THREE.Group();
        ferrisWheel.position.set(wheelCenterX, wheelCenterY, wheelZ);
        const wheelR = 4.85;

        // Twin parallel steel rims (front & back) + glowing center carnival star hub!
        [-0.52, 0.52].forEach((rz) => {
          const rim = new THREE.Mesh(
            new THREE.TorusGeometry(wheelR, 0.11, 8, 36),
            new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.4, metalness: 0.5 })
          );
          rim.position.z = rz;
          const innerRing = new THREE.Mesh(
            new THREE.TorusGeometry(wheelR * 0.64, 0.065, 6, 32),
            new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.6, roughness: 0.35 })
          );
          innerRing.position.z = rz;
          ferrisWheel.add(rim, innerRing);
        });
        const hubCenter = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.56, 1.2, 14),
          new THREE.MeshStandardMaterial({ color: '#eab308', emissive: '#ca8a04', emissiveIntensity: 0.55, metalness: 0.6 })
        );
        hubCenter.rotation.x = Math.PI / 2;
        ferrisWheel.add(hubCenter);

        const gondolas: THREE.Group[] = [];
        const bulbs: THREE.Mesh[] = [];
        const gColors = ['#ef4444', '#eab308', '#22c55e', '#3b82f6', '#ec4899'];
        const riderShirts = ['#f8fafc', '#38bdf8', '#fb923c', '#f472b6', '#a3e635', '#facc15'];
        const spokesCount = 10;
        for (let i = 0; i < spokesCount; i++) {
          const ang = (i / spokesCount) * Math.PI * 2;
          [-0.52, 0.52].forEach((sz) => {
            const spoke = addPart(ferrisWheel, 0.06, wheelR * 2, 0.06, '#e2e8f0', 0, 0, sz, 0.4, 0.7);
            spoke.rotation.z = ang;
          });

          const gx = Math.cos(ang) * wheelR;
          const gy = Math.sin(ang) * wheelR;
          // Crossbar axle connecting front & back rims at each gondola pivot
          addPart(ferrisWheel, 0.08, 0.08, 1.1, '#cbd5e1', gx, gy, 0, 0.35, 0.75);

          const gon = new THREE.Group();
          gon.position.set(gx, gy, 0);
          const gonCol = gColors[i % gColors.length];

          // Full-size open-frame carnival gondola: suspension hanger rods, lower tub, side/front safety rails & canopy!
          [-0.44, 0.44].forEach((hx) => {
            addPart(gon, 0.045, 0.92, 0.045, '#e2e8f0', hx, -0.46, 0, 0.3, 0.75);
          });
          // Gondola floor & waist-high tub walls (hollow interior!)
          addPart(gon, 1.2, 0.08, 0.84, '#334155', 0, -1.04, 0, 0.6); // floor
          addPart(gon, 1.24, 0.36, 0.08, gonCol, 0, -0.84, 0.38, 0.42); // front lower wall
          addPart(gon, 1.24, 0.36, 0.08, gonCol, 0, -0.84, -0.38, 0.42); // back lower wall
          [-0.58, 0.58].forEach((wx) => addPart(gon, 0.08, 0.36, 0.84, gonCol, wx, -0.84, 0, 0.42));
          // Safety grab bar + canopy roof
          addPart(gon, 1.12, 0.04, 0.04, '#f8fafc', 0, -0.56, 0.34, 0.3, 0.6);
          addPart(gon, 1.32, 0.08, 0.92, '#fef08a', 0, -0.05, 0, 0.4);
          addPart(gon, 1.34, 0.05, 0.94, gonCol, 0, 0.02, 0, 0.4);

          // Real life-sized seated passengers inside most gondolas!
          if (i % 5 !== 4) {
            const seats = i % 2 === 0 ? [-0.26, 0.26] : [0];
            seats.forEach((sx, si) => {
              const sCol = riderShirts[(i + si) % riderShirts.length];
              // Full human-scale seated torso, legs, head & hands gripping front rail
              addPart(gon, 0.26, 0.4, 0.2, sCol, sx, -0.66, -0.08, 0.7);
              addPart(gon, 0.22, 0.12, 0.28, '#1e293b', sx, -0.84, 0.08, 0.8);
              const rHead = new THREE.Mesh(
                new THREE.SphereGeometry(0.125, 9, 8),
                new THREE.MeshStandardMaterial({ color: '#d9a47c', roughness: 0.75 })
              );
              rHead.position.set(sx, -0.36, -0.08);
              const rHair = new THREE.Mesh(
                new THREE.SphereGeometry(0.13, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
                new THREE.MeshStandardMaterial({ color: si % 2 === 0 ? '#111827' : '#3f2718', roughness: 0.85 })
              );
              rHair.position.set(sx, -0.33, -0.08);
              const arm = addPart(gon, 0.07, 0.3, 0.07, sCol, sx + 0.13, -0.56, 0.14, 0.7);
              arm.rotation.x = 0.85;
              gon.add(rHead, rHair);
            });
          }

          ferrisWheel.add(gon);
          gondolas.push(gon);

          [-0.52, 0.52].forEach((bz) => {
            const bulb = new THREE.Mesh(
              new THREE.SphereGeometry(0.12, 8, 8),
              new THREE.MeshBasicMaterial({ color: gonCol })
            );
            bulb.position.set(gx * 0.94, gy * 0.94, bz + (bz > 0 ? 0.11 : -0.11));
            ferrisWheel.add(bulb);
            bulbs.push(bulb);
          });
        }
        scene.add(ferrisWheel);

        // Grounded string-flag poles + catenary wire holding ALL triangular flags & carnival bulbs (no floating cones!)
        [62.8, 76.0, 91.2].forEach((px) => addPart(scene, 0.12, 4.95, 0.12, '#475569', px, 2.48, -1.35));
        const stringPts: THREE.Vector3[] = [];
        const flagCols = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f472b6'];
        for (let fx = 62.8; fx <= 91.2; fx += 1.42) {
          const t = (fx - 62.8) / 28.4;
          const fy = 4.78 - Math.sin(t * Math.PI) * 0.42;
          stringPts.push(new THREE.Vector3(fx, fy, -1.35));
          const flag = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 0.34, 3),
            new THREE.MeshBasicMaterial({ color: flagCols[Math.floor(fx) % flagCols.length] })
          );
          flag.rotation.z = Math.PI;
          flag.position.set(fx, fy - 0.18, -1.35);
          scene.add(flag);

          if (Math.floor(fx) % 2 === 0) {
            const b = new THREE.Mesh(
              new THREE.SphereGeometry(0.075, 6, 6),
              new THREE.MeshBasicMaterial({ color: flagCols[(Math.floor(fx) + 2) % flagCols.length] })
            );
            b.position.set(fx, fy + 0.04, -1.31);
            scene.add(b);
            bulbs.push(b);
          }
        }
        const flagCord = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stringPts), 28, 0.02, 5, false),
          new THREE.MeshBasicMaterial({ color: '#1e293b' })
        );
        scene.add(flagCord);

        // 2) Balloon Dart Booth (65.5), Star-Plucking Soidao Booth (70.5), Luk Chin & Cotton Candy Booth (81.5) — with vendors & grounded signs!
        const fairStalls = [
          { x: 65.5, sign: 'ปาลูกโป่ง งานวัด', sub: 'ปาแตก 3 ลูก รับตุ๊กตา!', bg: '#be123c', border: '#fde047', shirt: '#fb7185' },
          { x: 70.5, sign: 'สอยดาวลุ้นโชค', sub: '20 บาท ลุ้นรางวัลใหญ่', bg: '#1d4ed8', border: '#facc15', shirt: '#38bdf8' },
          { x: 81.5, sign: 'ลูกชิ้น & สายไหม', sub: 'ปิ้งร้อนๆ งานวัดป่า', bg: '#b45309', border: '#fef08a', shirt: '#fbbf24' },
        ];
        fairStalls.forEach((st, idx) => {
          [-1.4, 1.4].forEach((dx) => {
            addPart(scene, 0.1, 2.75, 0.1, '#78350f', st.x + dx, 1.38, -0.78);
            addPart(scene, 0.1, 2.9, 0.1, '#78350f', st.x + dx, 1.45, -2.15);
          });
          addPart(scene, 3.2, 0.14, 1.85, idx % 2 === 0 ? '#dc2626' : '#0284c7', st.x, 2.78, -1.45, 0.6);
          addPart(scene, 2.7, 0.78, 0.72, '#78350f', st.x, 0.39, -1.12);
          // Grounded sign fascia panel right beneath roof beam
          addPart(scene, 2.34, 0.64, 0.05, '#1e1b4b', st.x, 2.26, -0.66);
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(2.26, 0.58),
            new THREE.MeshBasicMaterial({ map: makeBannerTex(st.bg, st.border, '#ffffff', st.sign, st.sub) })
          );
          sign.position.set(st.x, 2.26, -0.62);
          scene.add(sign);

          // Friendly booth vendor behind counter + warm incandescent stall string light
          const boothVendor = makeVillagerFigure(st.shirt, '#1e293b');
          boothVendor.position.set(st.x + 0.55, 0, -1.65);
          scene.add(boothVendor);
          const boothBulb = new THREE.PointLight('#fde68a', 2.8, 8.5, 1.1);
          boothBulb.position.set(st.x, 2.35, 0.85);
          scene.add(boothBulb);

          if (idx === 0) {
            // Wall of colorful balloons on Balloon Dart booth!
            addPart(scene, 2.4, 1.3, 0.1, '#1e293b', st.x, 1.5, -2.05);
            for (let bx = -0.85; bx <= 0.85; bx += 0.42) {
              for (let by = 1.15; by <= 1.88; by += 0.36) {
                const bal = new THREE.Mesh(
                  new THREE.SphereGeometry(0.13, 8, 8),
                  new THREE.MeshStandardMaterial({ color: flagCols[Math.abs(Math.round((bx + by) * 5)) % flagCols.length] })
                );
                bal.position.set(st.x + bx, by, -1.96);
                scene.add(bal);
              }
            }
          } else if (idx === 1) {
            // Soidao tree branch with hanging golden paper prize stars!
            addPart(scene, 0.1, 1.8, 0.1, '#854d0e', st.x - 0.55, 0.9, -1.72);
            addPart(scene, 1.2, 0.08, 0.08, '#854d0e', st.x - 0.45, 1.65, -1.72);
            [-0.9, -0.6, -0.3, 0.0].forEach((ox, si) => {
              addPart(scene, 0.16, 0.16, 0.04, si % 2 === 0 ? '#facc15' : '#f472b6', st.x + ox, 1.38 + (si % 2) * 0.1, -1.68);
            });
          } else {
            // Warm grill + colorful pink/blue cotton candy cones inside crystal-clear showcase glass on counter!
            addPart(scene, 0.85, 0.16, 0.45, '#334155', st.x - 0.55, 0.86, -1.1);
            const candyGlass = new THREE.Mesh(
              new THREE.BoxGeometry(1.15, 0.46, 0.44),
              new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.24, roughness: 0.08, depthWrite: false })
            );
            candyGlass.position.set(st.x + 0.46, 1.04, -1.08);
            scene.add(candyGlass);
            ['#f472b6', '#38bdf8', '#fde047'].forEach((cc, ci) => {
              const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: cc }));
              puff.position.set(st.x + 0.15 + ci * 0.32, 1.0, -1.08);
              scene.add(puff);
            });
          }
        });

        // 3) Ramwong / Morlam Concert Stage (เวทีรำวง & หมอลำซิ่ง x = 87.8) + Lead Singer + 4 Glittering Dancers + Cheering Audience Below!
        const stgX = 87.8;
        addPart(scene, 8.2, 0.72, 2.7, '#3b2416', stgX, 0.36, -2.1); // wide raised stage deck
        addPart(scene, 8.2, 0.1, 2.74, '#facc15', stgX, 0.7, -2.1, 0.35, 0.4); // gold stage trim
        addPart(scene, 8.2, 2.8, 0.18, '#1e1b4b', stgX, 2.1, -3.35); // concert backdrop
        addPart(scene, 8.6, 0.22, 3.0, '#991b1b', stgX, 3.6, -2.1); // marquee roof
        const stageBanner = new THREE.Mesh(
          new THREE.PlaneGeometry(4.4, 0.96),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#581c87', '#facc15', '#fef08a', 'เวทีรำวง & หมอลำซิ่ง', 'งานบุญประจำปีวัดป่าบ้านทุ่ง') })
        );
        stageBanner.position.set(stgX, 2.75, -3.22);
        scene.add(stageBanner);

        // Twin outer concert speaker towers with dual circular woofer cones (well clear of dancers!)
        [-3.65, 3.65].forEach((sx) => {
          addPart(scene, 0.75, 1.75, 0.75, '#09090b', stgX + sx, 1.58, -1.9);
          [1.22, 1.95].forEach((cy) => {
            const woofer = new THREE.Mesh(
              new THREE.CylinderGeometry(0.24, 0.24, 0.06, 14),
              new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.5 })
            );
            woofer.rotation.x = Math.PI / 2;
            woofer.position.set(stgX + sx, cy, -1.5);
            scene.add(woofer);
          });
        });

        // Hanging concert disco wash bulbs along stage front canopy
        ['#f43f5e', '#facc15', '#22d3ee', '#a855f7'].forEach((col, bi) => {
          const spotBulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 8),
            new THREE.MeshBasicMaterial({ color: col })
          );
          spotBulb.position.set(stgX - 2.4 + bi * 1.6, 3.45, -0.75);
          scene.add(spotBulb);
        });

        const stageLights: THREE.PointLight[] = [
          new THREE.PointLight('#f43f5e', 5.5, 12, 1.1),
          new THREE.PointLight('#22d3ee', 5.5, 12, 1.1),
          new THREE.PointLight('#facc15', 6.5, 15, 1.0),
          new THREE.PointLight('#e879f9', 4.8, 12, 1.0),
        ];
        stageLights[0].position.set(66.5, 3.2, -0.5);
        stageLights[1].position.set(76.0, 4.4, -0.4);
        stageLights[2].position.set(87.8, 3.3, -0.8);
        stageLights[3].position.set(87.8, 2.8, -1.2);
        stageLights.forEach((l) => scene.add(l));

        const stageDancers: THREE.Group[] = [];
        const stageAudience: THREE.Group[] = [];
        const boothVendors: THREE.Group[] = [];
        [65.5, 70.5, 81.5].forEach((fx, fi) => {
          const v = makeVillagerFigure(['#fb7185', '#38bdf8', '#fbbf24'][fi], '#1e293b');
          v.position.set(fx - 0.55, 0, -1.65);
          scene.add(v);
          boothVendors.push(v);
        });

        const makeShowPerformer = (dressCol: string, plumeCol: string, isLeadSinger = false): THREE.Group => {
          const perfSeed = villagerSeedCounter++;
          const g = new THREE.Group();
          const legGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.48, 8);
          const legMat = new THREE.MeshStandardMaterial({ color: '#dfb089', roughness: 0.7 });
          [-0.07, 0.07].forEach((lx, li) => {
            const lp = new THREE.Group();
            lp.position.set(lx, 0.52, 0);
            lp.name = li === 0 ? 'legL' : 'legR';
            const lc = new THREE.Mesh(legGeo, legMat);
            lc.position.y = -0.24;
            const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.14), new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.4 }));
            shoe.position.set(0, -0.48, 0.02);
            lp.add(lc, shoe);
            g.add(lp);
          });
          // Flared sparkling sequined mini-skirt + metallic gold belt + fitted bodice
          const skirt = new THREE.Mesh(
            new THREE.ConeGeometry(0.28, 0.42, 12),
            new THREE.MeshStandardMaterial({ color: dressCol, roughness: 0.28, metalness: 0.45 })
          );
          skirt.position.set(0, 0.62, 0);
          g.add(skirt);
          addPart(g, 0.28, 0.07, 0.2, '#facc15', 0, 0.78, 0, 0.3, 0.6);
          const bodice = new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.14, 0.4, 10),
            new THREE.MeshStandardMaterial({ color: dressCol, roughness: 0.35, metalness: 0.35 })
          );
          bodice.position.set(0, 0.98, 0);
          g.add(bodice);
          const armGeo = new THREE.CylinderGeometry(0.04, 0.035, 0.42, 8);
          [-0.19, 0.19].forEach((ax, ai) => {
            const ap = new THREE.Group();
            ap.position.set(ax, 1.12, 0);
            ap.name = ai === 0 ? 'armL' : 'armR';
            const ac = new THREE.Mesh(armGeo, legMat);
            ac.position.y = -0.21;
            const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), legMat);
            hand.position.y = -0.43;
            ap.add(ac, hand);
            g.add(ap);
          });
          // Rounded head with expressive painted singer/dancer face + flowing dark hair + feathered Mor Lam crown!
          const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.145, 16, 14),
            new THREE.MeshStandardMaterial({ color: '#e8bc96', roughness: 0.6 })
          );
          head.position.set(0, 1.36, 0);
          g.add(head);
          attach3DFace(g, 1.36, 0.145, perfSeed * 2, false, false, true);
          addPart(g, 0.28, 0.36, 0.14, '#111827', 0, 1.32, -0.08);
          const hairCap = new THREE.Mesh(
            new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
            new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 })
          );
          hairCap.position.set(0, 1.38, -0.01);
          g.add(hairCap);
          const crown = new THREE.Mesh(
            new THREE.ConeGeometry(0.14, 0.3, 8),
            new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.7, roughness: 0.25 })
          );
          crown.position.set(0, 1.62, 0);
          const plume = new THREE.Mesh(
            new THREE.TorusGeometry(0.2, 0.055, 6, 12, Math.PI),
            new THREE.MeshStandardMaterial({ color: plumeCol, emissive: plumeCol, emissiveIntensity: 0.28 })
          );
          plume.position.set(0, 1.72, -0.02);
          g.add(crown, plume);

          if (isLeadSinger) {
            // Chrome mic stand + silver microphone in front of singer!
            addPart(g, 0.04, 1.25, 0.04, '#e2e8f0', 0, 0.62, 0.26, 0.25, 0.8);
            addPart(g, 0.22, 0.04, 0.22, '#334155', 0, 0.02, 0.26, 0.4, 0.6);
            const micHead = new THREE.Mesh(
              new THREE.SphereGeometry(0.065, 10, 10),
              new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.8, roughness: 0.2 })
            );
            micHead.position.set(0, 1.26, 0.26);
            g.add(micHead);
          }
          return g;
        };

        // Lead Singer centered front on stage (index 0) + 4 Glittering Female Backup Dancers evenly across stage!
        const leadSinger = makeShowPerformer('#db2777', '#fde047', true);
        leadSinger.position.set(stgX, 0.72, -1.45);
        scene.add(leadSinger);
        stageDancers.push(leadSinger);

        [
          { x: stgX - 2.35, dress: '#f43f5e', plume: '#fdf2f8' },
          { x: stgX - 1.18, dress: '#06b6d4', plume: '#fef08a' },
          { x: stgX + 1.18, dress: '#a855f7', plume: '#fbcfe8' },
          { x: stgX + 2.35, dress: '#eab308', plume: '#ffffff' },
        ].forEach((dc) => {
          const d = makeShowPerformer(dc.dress, dc.plume, false);
          d.position.set(dc.x, 0.72, -2.05);
          scene.add(d);
          stageDancers.push(d);
        });

        // Lively Cheering Villager Audience Crowd watching & swaying below the stage!
        [
          { x: stgX - 3.1, z: -0.25, shirt: '#38bdf8', glow: '#f43f5e' },
          { x: stgX - 2.1, z: 0.05, shirt: '#fbbf24', glow: '' },
          { x: stgX - 1.05, z: -0.3, shirt: '#4ade80', glow: '#22d3ee' },
          { x: stgX + 0.05, z: 0.12, shirt: '#f472b6', glow: '' },
          { x: stgX + 1.15, z: -0.25, shirt: '#c084fc', glow: '#fde047' },
          { x: stgX + 2.2, z: 0.05, shirt: '#fb7185', glow: '' },
          { x: stgX + 3.15, z: -0.22, shirt: '#2dd4bf', glow: '#f43f5e' },
        ].forEach((aud, ai) => {
          const v = makeVillagerFigure(aud.shirt, '#1e293b');
          v.rotation.y = Math.PI + (ai % 2 === 0 ? 0.14 : -0.14); // face TOWARD the Morlam stage (-Z)!
          if (aud.glow) {
            const stick = new THREE.Mesh(
              new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8),
              new THREE.MeshBasicMaterial({ color: aud.glow })
            );
            stick.position.set(0, -0.45, 0.06);
            stick.rotation.x = 0.6;
            const armR = v.getObjectByName('armR');
            if (armR) armR.add(stick);
          }
          v.position.set(aud.x, 0, aud.z);
          scene.add(v);
          stageAudience.push(v);
        });

        // Notice banner shown across stage when fair cancels during Krasue lockdown
        const closedSign = new THREE.Mesh(
          new THREE.PlaneGeometry(3.6, 0.85),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#450a0a', '#ef4444', '#fecaca', 'งดจัดงานวัดชั่วคราว', 'เตือนภัยผีกระสือ — ชาวบ้านเข้าบ้านก่อนมืด!') })
        );
        closedSign.position.set(76.0, 1.85, -0.55);
        closedSign.visible = false;
        scene.add(closedSign);

        return { ferrisWheel, gondolas, bulbs, stageLights, stageDancers, stageAudience, boothVendors, closedSign };
      }

      /** Builds School & Haunted Swing (-112), Welcome Arch (-104.5), Takian (-96.5), Show-huay Store (-89.5), Bang Fai (-67.5), PA Tower (-8.6), Granary (-11.4), Clinic (+96), Lotus Bridge, Morning Monk, Tani, and Saleng. */
      export function buildExpandedVillageLife(scene: THREE.Scene, awningMat: THREE.Material): RuralActorsController {
        // 00) Deep 2.5D Ban Thung Primary Schoolhouse, Classroom with Students & Playground (โรงเรียนบ้านทุ่งวิทยา x = -113.5)
        const schGrp = new THREE.Group();
        const schX = -113.5;
        schGrp.position.set(schX, 0, -2.4);

        // Raised school concrete veranda + front entry steps + warm tiled classroom floor
        addPart(schGrp, 6.2, 0.18, 2.5, '#cbd5e1', 0, 0.09, 0.05, 0.72);
        addPart(schGrp, 1.5, 0.1, 0.42, '#94a3b8', 0, 0.05, 1.38, 0.78);
        // Cream back wall + side walls with wooden louver windows
        addPart(schGrp, 6.0, 2.65, 0.16, '#fef3c7', 0, 1.48, -1.08, 0.85);
        [-2.92, 2.92].forEach((wx) => {
          addPart(schGrp, 0.18, 2.65, 2.24, '#f3e8c8', wx, 1.48, 0, 0.85);
          addPart(schGrp, 0.22, 0.95, 1.05, '#78350f', wx, 1.55, 0, 0.75); // wooden shutter frame
          addPart(schGrp, 0.24, 0.75, 0.85, '#92400e', wx, 1.55, 0, 0.72);
        });
        // Front veranda pillars & low waist-high classroom railing on outer bays
        [-2.88, -0.95, 0.95, 2.88].forEach((px) => {
          addPart(schGrp, 0.18, 2.7, 0.18, '#f8fafc', px, 1.5, 1.16, 0.55);
          addPart(schGrp, 0.22, 0.36, 0.22, '#1e3a8a', px, 0.36, 1.16, 0.55);
        });
        [-1.92, 1.92].forEach((rx) => {
          addPart(schGrp, 1.76, 0.55, 0.1, '#f8fafc', rx, 0.46, 1.16, 0.7);
          addPart(schGrp, 1.78, 0.08, 0.14, '#1e3a8a', rx, 0.76, 1.16, 0.55);
        });

        // Sloped Thai terracotta school roof with white fascia & ridge cap
        const schRoofFront = addPart(schGrp, 6.65, 0.1, 1.75, '#991b1b', 0, 3.12, 0.65, 0.65);
        schRoofFront.rotation.x = 0.34;
        const schRoofBack = addPart(schGrp, 6.65, 0.1, 1.75, '#991b1b', 0, 3.12, -0.65, 0.65);
        schRoofBack.rotation.x = -0.34;
        addPart(schGrp, 6.72, 0.12, 0.18, '#7f1d1d', 0, 3.42, 0, 0.6);
        addPart(schGrp, 6.5, 0.16, 0.12, '#f8fafc', 0, 2.8, 1.36, 0.55); // front fascia beam

        const schSign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.65, 0.64),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#1e3a8a', '#facc15', '#ffffff', 'โรงเรียนบ้านทุ่งวิทยา', 'กระดานดำ • ห้องเรียน • สนามเด็กเล่น') })
        );
        schSign.position.set(0, 2.86, 1.44);
        schGrp.add(schSign);

        // Interior framed green chalkboard + chalk ledge + clock above it
        addPart(schGrp, 2.5, 1.15, 0.08, '#78350f', 0.2, 1.62, -0.98, 0.75);
        addPart(schGrp, 2.32, 0.98, 0.05, '#14532d', 0.2, 1.62, -0.95, 0.85);
        addPart(schGrp, 2.36, 0.05, 0.1, '#92400e', 0.2, 1.11, -0.92, 0.75);
        // Chalkboard writing lines
        [-0.5, 0.1, 0.65].forEach((cx, ci) => {
          addPart(schGrp, 0.52, 0.035, 0.02, '#fef9c3', cx, 1.78 - ci * 0.14, -0.92, 0.3);
        });
        const schClock = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12),
          new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
        );
        schClock.rotation.x = Math.PI / 2;
        schClock.position.set(0.2, 2.42, -0.96);
        schGrp.add(schClock);

        // Interior classroom warm fluorescent light
        const schLight = new THREE.PointLight('#fef3c7', 2.4, 7.5, 1.2);
        schLight.position.set(0, 2.55, 0.15);
        schGrp.add(schLight);

        // Wooden student desks + notebooks inside the open classroom
        const deskPositions = [
          [-1.35, -0.05],
          [0.05, -0.05],
          [1.45, -0.05],
          [-0.65, 0.62],
          [0.85, 0.62],
        ];
        deskPositions.forEach(([dx, dz]) => {
          addPart(schGrp, 0.68, 0.05, 0.42, '#a16207', dx, 0.72, dz, 0.72); // desktop
          addPart(schGrp, 0.62, 0.52, 0.05, '#78350f', dx, 0.45, dz - 0.16, 0.8);
          addPart(schGrp, 0.06, 0.54, 0.36, '#78350f', dx - 0.28, 0.45, dz, 0.8);
          addPart(schGrp, 0.06, 0.54, 0.36, '#78350f', dx + 0.28, 0.45, dz, 0.8);
          addPart(schGrp, 0.24, 0.025, 0.18, '#f8fafc', dx, 0.76, dz, 0.5); // open notebook!
        });
        scene.add(schGrp);

        // School Teacher & Thai Students studying inside classroom + reading by flagpole!
        const schoolActors: THREE.Group[] = [];
        const addStudent = (wx: number, wy: number, wz: number, yaw: number, isGirl: boolean, raiseHand = false) => {
          const st = makeVillagerFigure('#f8fafc', isGirl ? '#1e3a8a' : '#78350f');
          st.scale.setScalar(0.84);
          st.position.set(wx, wy, wz);
          st.rotation.y = yaw;
          if (raiseHand) {
            const armR = st.getObjectByName('armR');
            if (armR) {
              armR.rotation.z = 2.6;
              armR.rotation.x = -0.35;
            }
          }
          scene.add(st);
          schoolActors.push(st);
        };
        // Teacher standing near the chalkboard
        const teacher = makeVillagerFigure('#f5d0a9', '#334155');
        teacher.position.set(schX - 1.9, 0.18, -2.95);
        teacher.rotation.y = 0.55;
        scene.add(teacher);
        schoolActors.push(teacher);
        // 4 Students seated/studying at desks facing the chalkboard (Math.PI = -Z)
        addStudent(schX - 1.35, 0.18, -2.22, Math.PI, false, false);
        addStudent(schX + 0.05, 0.18, -2.22, Math.PI, true, true);
        addStudent(schX + 1.45, 0.18, -2.22, Math.PI, false, false);
        addStudent(schX + 0.85, 0.18, -1.55, Math.PI, true, false);
        // 1 Student standing near the flagpole reading a book
        addStudent(schX + 3.25, 0, -0.78, -0.5, false, false);

        // Thai Flagpole (5-stripe Trairanga flag) + Swinging Playground Frame (-109.0)
        addPart(scene, 0.08, 4.7, 0.08, '#f8fafc', -109.75, 2.35, -1.25);
        addPart(scene, 0.62, 0.38, 0.03, '#dc2626', -109.42, 4.42, -1.25); // red
        addPart(scene, 0.62, 0.25, 0.035, '#f8fafc', -109.42, 4.42, -1.25); // white
        addPart(scene, 0.62, 0.13, 0.04, '#1d4ed8', -109.42, 4.42, -1.25); // navy center
        [-109.05, -107.65].forEach((sx) => addPart(scene, 0.08, 2.2, 0.08, '#dc2626', sx, 1.1, -1.55));
        addPart(scene, 1.6, 0.08, 0.08, '#facc15', -108.35, 2.2, -1.55);
        const schoolSwing = new THREE.Group();
        schoolSwing.position.set(-108.35, 2.18, -1.55);
        addPart(schoolSwing, 0.03, 1.45, 0.03, '#94a3b8', -0.26, -0.72, 0);
        addPart(schoolSwing, 0.03, 1.45, 0.03, '#94a3b8', 0.26, -0.72, 0);
        addPart(schoolSwing, 0.62, 0.06, 0.28, '#92400e', 0, -1.46, 0);
        scene.add(schoolSwing);

        // 00B) Deep 2.5D Jae Tan's Village Grocery Store + Transparent Drink Chiller + Boonterm Kiosk (x = -89.5)
        addPart(scene, 5.0, 2.7, 0.16, '#fef3c7', -89.5, 1.35, -3.25, 0.6); // deep bright cream back wall
        addPart(scene, 5.0, 0.12, 2.2, '#cbd5e1', -89.5, 0.06, -2.2, 0.4); // store terrace floor
        [-91.85, -87.15].forEach((wx) => addPart(scene, 0.28, 2.75, 2.2, '#fde68a', wx, 1.38, -2.2, 0.75));
        addPart(scene, 5.4, 0.18, 2.6, '#0369a1', -89.5, 2.8, -2.05, 0.5); // blue corrugated awning roof
        const shopSign = new THREE.Mesh(
          new THREE.PlaneGeometry(3.1, 0.72),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#0369a1', '#facc15', '#ffffff', 'ร้านเจ๊แตน โชห่วย', 'ถ่านไฟฉาย • ยาดม • น้ำแดง • บุญเติม') })
        );
        shopSign.position.set(-89.5, 2.52, -0.72);
        scene.add(shopSign);
        // Illuminated stocked snack shelves + transparent glass drink cooler visible inside the open storefront!
        addPart(scene, 2.2, 1.75, 0.42, '#78350f', -90.4, 0.92, -2.9, 0.65);
        ['#ef4444', '#facc15', '#22c55e', '#38bdf8'].forEach((pc, pi) => {
          addPart(scene, 0.34, 0.28, 0.22, pc, -91.1 + pi * 0.45, 1.45, -2.75, 0.35);
          addPart(scene, 0.34, 0.26, 0.22, pc, -91.1 + pi * 0.45, 0.95, -2.75, 0.35);
        });
        // Transparent glass village drink chiller (-88.4) showing glowing colored drinks inside
        addPart(scene, 1.25, 1.95, 0.55, '#e2e8f0', -88.4, 1.0, -2.85, 0.3);
        addPart(scene, 1.05, 1.55, 0.04, '#bae6fd', -88.4, 1.05, -2.6, 0.1);
        [-88.72, -88.4, -88.08].forEach((dx, di) => {
          addPart(scene, 0.16, 0.32, 0.16, ['#38bdf8', '#dc2626', '#22c55e'][di], dx, 1.38, -2.45, 0.3);
          addPart(scene, 0.16, 0.3, 0.16, '#f59e0b', dx, 0.85, -2.45, 0.3);
        });
        const sGlassMat = new THREE.MeshStandardMaterial({
          color: '#bae6fd',
          transparent: true,
          opacity: 0.24,
          roughness: 0.08,
          depthWrite: false,
        });
        const chillerGlass = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.03), sGlassMat);
        chillerGlass.position.set(-88.4, 1.05, -2.35);
        scene.add(chillerGlass);
        // Front hardwood counter + transparent glass sweet jar showcase!
        addPart(scene, 2.5, 0.85, 0.65, '#78350f', -89.9, 0.42, -1.25);
        const candyCase = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.38, 0.42), sGlassMat);
        candyCase.position.set(-90.1, 1.04, -1.22);
        scene.add(candyCase);
        ['#ef4444', '#22c55e', '#facc15'].forEach((jc, ji) => {
          const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10), new THREE.MeshStandardMaterial({ color: jc, roughness: 0.3 }));
          jar.position.set(-90.5 + ji * 0.4, 0.98, -1.22);
          scene.add(jar);
        });
        // Orange Boonterm top-up machine kiosk at front right of store!
        addPart(scene, 0.52, 1.55, 0.42, '#ea580c', -87.4, 0.78, -0.92, 0.4);
        addPart(scene, 0.36, 0.42, 0.06, '#7dd3fc', -87.4, 1.18, -0.7, 0.2);
        const shopVendor = makeVillagerFigure('#f472b6', '#1e293b');
        shopVendor.position.set(-89.9, 0, -1.9);
        scene.add(shopVendor);
        const inShopBulb = new THREE.PointLight('#ffffff', 3.6, 8, 1.0);
        inShopBulb.position.set(-89.5, 2.35, -1.7);
        const shopLight = new THREE.PointLight('#fde68a', 4.6, 13, 1.05);
        shopLight.position.set(-89.5, 2.5, 1.45);
        scene.add(inShopBulb, shopLight);

        // 00C) Deep 2.5D Ban Thung Health Clinic & Community Hall (อนามัยบ้านทุ่ง x = +96.0) with see-through glass reception!
        addPart(scene, 5.4, 2.9, 0.18, '#f8fafc', 96.0, 1.45, -3.35, 0.45); // clean clinical back wall
        addPart(scene, 5.4, 0.12, 2.2, '#e2e8f0', 96.0, 0.06, -2.3, 0.35);
        [93.45, 98.55].forEach((cx) => addPart(scene, 0.32, 2.9, 2.2, '#f1f5f9', cx, 1.45, -2.3, 0.55));
        addPart(scene, 5.8, 0.18, 2.7, '#0f766e', 96.0, 3.0, -2.25, 0.55);
  addPart(scene, 2.2, 0.85, 0.55, '#0f766e', 95.3, 0.44, -2.4, 0.45); // reception desk inside clinic
  addPart(scene, 0.42, 0.24, 0.3, '#f8fafc', 94.8, 0.98, -2.35, 0.3); // first-aid kit on counter
  addPart(scene, 1.45, 1.6, 0.35, '#e2e8f0', 97.4, 0.88, -2.95, 0.35); // glowing medicine cabinet inside
  [96.95, 97.4, 97.85].forEach((mx, mi) => {
    addPart(scene, 0.16, 0.28, 0.16, ['#38bdf8', '#22c55e', '#ef4444'][mi], mx, 1.32, -2.82, 0.25);
    addPart(scene, 0.16, 0.26, 0.16, '#f8fafc', mx, 0.86, -2.82, 0.3);
  });
  const medic = makeVillagerFigure('#ffffff', '#0f766e');
  medic.position.set(95.3, 0.1, -2.92);
  scene.add(medic);
        const clinicGlass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 0.03), sGlassMat);
        clinicGlass.position.set(96.0, 1.25, -1.25);
        scene.add(clinicGlass);
        // Red medical cross emblem + Clinic banner
        addPart(scene, 0.55, 0.16, 0.06, '#dc2626', 96.0, 2.55, -1.16);
        addPart(scene, 0.16, 0.55, 0.06, '#dc2626', 96.0, 2.55, -1.16);
        const clinicSign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, 0.58),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#0f766e', '#fef08a', '#ffffff', 'รพ.สต. อนามัยบ้านทุ่ง', 'สมุดเวชระเบียน • ปฐมพยาบาล') })
        );
        clinicSign.position.set(96.0, 2.02, -1.14);
        scene.add(clinicSign);
        const inClinicLight = new THREE.PointLight('#ffffff', 3.4, 8, 1.0);
        inClinicLight.position.set(96.0, 2.45, -1.85);
        const clinicLight = new THREE.PointLight('#bae6fd', 4.4, 13, 1.05);
        clinicLight.position.set(96.0, 2.55, 1.45);
        scene.add(inClinicLight, clinicLight);

        // 00D) Wooden Footbridge & Blooming Lotus Pads in Village Pond (+21.8 .. +24.8)
        addPart(scene, 2.4, 0.12, 0.95, '#78502e', 23.2, 0.36, -1.6);
        [22.1, 24.3].forEach((bx) => addPart(scene, 0.12, 0.85, 0.12, '#4f311c', bx, 0.42, -1.2));
        [
          [22.4, -2.6, '#f472b6'],
          [23.7, -3.5, '#f8fafc'],
          [24.4, -2.4, '#fb7185'],
          [21.6, -4.1, '#f472b6'],
        ].forEach(([lx, lz, lcol]) => {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 10), new THREE.MeshStandardMaterial({ color: '#15803d' }));
          pad.position.set(lx as number, 0.06, lz as number);
          const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 7), new THREE.MeshStandardMaterial({ color: lcol as string }));
          lotus.rotation.x = Math.PI;
          lotus.position.set(lx as number, 0.15, lz as number);
          scene.add(pad, lotus);
        });

        // 00E) Morning Almsgiving Monk (พระสงฆ์ออกบิณฑบาตยามเช้า 05:45 - 07:45 น.)
        const monkGrp = makeVillagerFigure('#d97706', '#b45309');
        // Black alms bowl cradled in front
        const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.4 }));
        bowl.position.set(0.22, 0.86, 0.14);
        monkGrp.add(bowl);
        monkGrp.position.set(-18, 0, 0.2);
        monkGrp.visible = false;
        scene.add(monkGrp);

        // 0A) Village Welcome Archway ("ยินดีต้อนรับสู่ บ้านทุ่งอีสาน" with giant Khaen at x = -104.5)
        [-105.6, -103.4].forEach((ax) => {
          addPart(scene, 0.28, 4.3, 0.28, '#593722', ax, 2.15, -0.8);
          for (let k = -1; k <= 1; k++) {
            addPart(scene, 0.05, 1.55 + Math.abs(k) * 0.25, 0.05, '#ca8a04', ax + k * 0.07, 2.4, -0.62);
          }
        });
        addPart(scene, 3.2, 0.22, 0.45, '#7f1d1d', -104.5, 4.3, -0.8);
        const welcomeSign = new THREE.Mesh(
          new THREE.PlaneGeometry(3.0, 0.72),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#14532d', '#eab308', '#fef08a', 'ยินดีต้อนรับ บ้านทุ่งอีสาน', 'วิถีถิ่น • ศรัทธา • บุญบั้งไฟ') })
        );
        welcomeSign.position.set(-104.5, 3.72, -0.62);
        scene.add(welcomeSign);

        // 0B) Grand Isaan Boon Bang Fai Rocket Launch Tower, Cheering Crowd & Timed Launch Cycle (x = -67.5)
        const bfX = -67.5;
        const bfZ = -2.1;
        // Raised earthen & timber festival platform + colorful festival bunting flags
        addPart(scene, 5.2, 0.24, 2.2, '#78350f', bfX, 0.12, bfZ);
        addPart(scene, 5.4, 0.08, 2.3, '#eab308', bfX, 0.25, bfZ, 0.4, 0.3);
        // 4-post tall bamboo launch gantry + climbing ladder rungs & slanted guide rail
        [-68.3, -66.7].forEach((bx) => {
          addPart(scene, 0.12, 4.8, 0.12, '#92400e', bx, 2.4, bfZ - 0.35);
          addPart(scene, 0.12, 4.8, 0.12, '#78350f', bx, 2.4, bfZ + 0.35);
        });
        for (let ry = 0.8; ry <= 4.4; ry += 0.6) {
          addPart(scene, 1.65, 0.07, 0.07, '#b45309', bfX, ry, bfZ - 0.35);
        }
        addPart(scene, 2.0, 0.1, 0.78, '#eab308', bfX, 4.65, bfZ);
        // Clear lower front signboard (NEVER blocked by the rocket!)
        addPart(scene, 2.48, 0.62, 0.06, '#450a0a', bfX, 0.68, bfZ + 1.08);
        const bfSign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.4, 0.56),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#7f1d1d', '#facc15', '#fef08a', 'ลานบุญบั้งไฟแสน', 'บ้านทุ่งอีสาน • ขึ้นสู่ฟ้า') })
        );
        bfSign.position.set(bfX, 0.68, bfZ + 1.12);
        scene.add(bfSign);

        // Ornate Bang Fai Saen Rocket Group (striped gold-red-blue Thai fuselage, Naga nose cone, bamboo tail & flame!)
        const rocketAngle = 0;
        const rocketGroup = new THREE.Group();
        rocketGroup.position.set(bfX, 2.55, bfZ + 0.12);
        rocketGroup.rotation.z = rocketAngle;
        const rBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.18, 3.2, 12),
          new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 })
        );
        rocketGroup.add(rBody);
        [-1.0, -0.35, 0.35, 1.0].forEach((ry, ri) => {
          const band = new THREE.Mesh(
            new THREE.CylinderGeometry(0.175, 0.178, 0.22, 12),
            new THREE.MeshStandardMaterial({ color: ri % 2 === 0 ? '#facc15' : '#1d4ed8', metalness: 0.45, roughness: 0.3 })
          );
          band.position.y = ry;
          rocketGroup.add(band);
        });
        const rocketCone = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.65, 12),
          new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.65, roughness: 0.25 })
        );
        rocketCone.position.y = 1.92;
        rocketGroup.add(rocketCone);
        // Long bamboo guide tail + colorful fluttering festival ribbons
        addPart(rocketGroup, 0.05, 2.6, 0.05, '#a16207', 0, -2.6, 0);
        ['#f43f5e', '#facc15', '#22d3ee'].forEach((rc, ri) => {
          addPart(rocketGroup, 0.04, 0.9, 0.02, rc, (ri - 1) * 0.06, -2.05, 0.04);
        });
        // Exhaust flame cone at rocket nozzle
        const flameMesh = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 1.15, 10),
          new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.92 })
        );
        flameMesh.rotation.x = Math.PI;
        flameMesh.position.y = -2.15;
        flameMesh.visible = false;
        rocketGroup.add(flameMesh);
        scene.add(rocketGroup);

        // Smoke puffs & dynamic ignition/sky flash lights
        const smokePuffs: THREE.Mesh[] = [];
        for (let sp = 0; sp < 7; sp++) {
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.28 + (sp % 3) * 0.1, 8, 8),
            new THREE.MeshStandardMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.65, roughness: 0.95 })
          );
          puff.visible = false;
          scene.add(puff);
          smokePuffs.push(puff);
        }
        const sparkLight = new THREE.PointLight('#fb923c', 0, 14, 1.1);
        sparkLight.position.set(bfX - 0.5, 1.2, bfZ + 0.5);
        const skyFlashLight = new THREE.PointLight('#fde047', 0, 32, 0.8);
        skyFlashLight.position.set(bfX + 2.5, 11.5, bfZ);
        scene.add(sparkLight, skyFlashLight);

        // Cheering Rocket Festival Spectators & Long-Drum Players flanking the launch pad!
        const spectatorDefs = [
          { x: bfX - 3.3, z: -0.65, shirt: '#f43f5e', pants: '#1e293b', hat: '#ca8a04', dir: 1 as const },
          { x: bfX - 2.4, z: -0.35, shirt: '#38bdf8', pants: '#0f172a', hat: undefined, dir: 1 as const },
          { x: bfX + 2.3, z: -0.4, shirt: '#eab308', pants: '#1e293b', hat: '#a16207', dir: -1 as const },
          { x: bfX + 3.2, z: -0.75, shirt: '#22c55e', pants: '#0f172a', hat: undefined, dir: -1 as const },
          { x: bfX + 4.1, z: -0.45, shirt: '#c084fc', pants: '#1e293b', hat: undefined, dir: -1 as const },
        ];
        const spectators = spectatorDefs.map((sd, idx) => {
          const sg = makeVillagerFigure(sd.shirt, sd.pants, sd.hat);
          sg.position.set(sd.x, 0, sd.z);
          sg.scale.x = sd.dir;
          if (idx === 1) {
            // Ignition torch stick held by villager near pad
            addPart(sg, 0.05, 0.85, 0.05, '#78350f', 0.24, 1.0, 0.14);
            addPart(sg, 0.12, 0.14, 0.12, '#fb923c', 0.24, 1.44, 0.14);
          }
          scene.add(sg);
          return sg;
        });

        // 0C) Village PA Loudspeaker Broadcast Tower (หอกระจายข่าวผู้ใหญ่บ้าน x = -8.6, clear of big stilt house)
        [-8.8, -8.4].forEach((tx) => addPart(scene, 0.1, 6.2, 0.1, '#64748b', tx, 3.1, -1.45, 0.5, 0.6));
        addPart(scene, 0.7, 0.12, 0.4, '#94a3b8', -8.6, 5.75, -1.45);
        [-1, 1].forEach((side) => {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 8, 1, true), new THREE.MeshStandardMaterial({ color: '#e2e8f0', side: THREE.DoubleSide }));
          horn.rotation.z = side * (Math.PI / 2.2);
          horn.position.set(-8.6 + side * 0.4, 5.95, -1.4);
          scene.add(horn);
        });
        const paSign = new THREE.Mesh(
          new THREE.PlaneGeometry(1.7, 0.46),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#1e293b', '#eab308', '#fef08a', 'หอกระจายข่าวหมู่บ้าน') })
        );
        paSign.position.set(-8.6, 2.2, -1.22);
        scene.add(paSign);

        // 0D) Detailed Elevated Isaan Wooden Rice Granary (ยุ้งฉางข้าว / เล้าข้าวอีสาน x = -11.4)
        const granaryGrp = new THREE.Group();
        granaryGrp.position.set(-11.4, 0, -2.55);
        // 6 heavy hardwood stilts + under-floor crossbeams & timber deck
        [-1.08, 0, 1.08].forEach((gx) => {
          [-0.64, 0.64].forEach((gz) => {
            addPart(granaryGrp, 0.15, 1.55, 0.15, '#3b2416', gx, 0.78, gz, 0.85);
          });
          addPart(granaryGrp, 0.12, 0.14, 1.44, '#4b2f1c', gx, 1.42, 0, 0.85);
        });
        addPart(granaryGrp, 2.55, 0.12, 1.68, '#5c3a21', 0, 1.52, 0, 0.82); // overhanging floor deck

        // Timber plank walls with vertical battens & raised front loading hatch
        addPart(granaryGrp, 2.32, 1.24, 1.38, '#784c2a', 0, 2.18, 0, 0.84);
        [-0.9, -0.45, 0, 0.45, 0.9].forEach((bx) => {
          addPart(granaryGrp, 0.06, 1.26, 1.42, '#54331b', bx, 2.18, 0, 0.85);
        });
        // Granary loading door + wooden latch + brass lock
        addPart(granaryGrp, 0.68, 0.78, 0.06, '#4a2c18', 0, 2.16, 0.7, 0.78);
        addPart(granaryGrp, 0.54, 0.64, 0.04, '#8b5a34', 0, 2.16, 0.72, 0.78);
        addPart(granaryGrp, 0.14, 0.05, 0.05, '#eab308', 0.18, 2.14, 0.75, 0.3, 0.7);

        // Sloped Thai gable roof (หลังคาจั่วอีสาน) with overhang & ridge cap
        const roofLeft = addPart(granaryGrp, 2.86, 0.08, 1.08, '#7c2d12', 0, 3.04, -0.44, 0.72);
        roofLeft.rotation.x = 0.44;
        const roofRight = addPart(granaryGrp, 2.86, 0.08, 1.08, '#7c2d12', 0, 3.04, 0.44, 0.72);
        roofRight.rotation.x = -0.44;
        addPart(granaryGrp, 2.9, 0.1, 0.14, '#9a3412', 0, 3.26, 0, 0.65); // ridge cap
        // Gable triangular end walls
        [-1.14, 1.14].forEach((gx) => {
          const gable = new THREE.Mesh(
            new THREE.ConeGeometry(0.74, 0.56, 4),
            new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.85 })
          );
          gable.rotation.y = Math.PI / 4;
          gable.scale.set(0.15, 1, 1.32);
          gable.position.set(gx, 2.95, 0);
          granaryGrp.add(gable);
        });

        // Leaning bamboo ladder up to the granary door
        const ladderGrp = new THREE.Group();
        ladderGrp.position.set(-0.52, 0, 0.96);
        ladderGrp.rotation.x = -0.34;
        [-0.18, 0.18].forEach((lx) => addPart(ladderGrp, 0.05, 1.85, 0.05, '#a16207', lx, 0.92, 0, 0.8));
        [0.32, 0.66, 1.0, 1.34, 1.66].forEach((ry) => addPart(ladderGrp, 0.4, 0.04, 0.04, '#ca8a04', 0, ry, 0, 0.8));
        granaryGrp.add(ladderGrp);

        // Woven rice sacks tucked under stilts + traditional glazed clay jar (โอ่งดินเผา)
        [
          [0.52, 0.18, 0.1],
          [0.78, 0.18, -0.08],
          [0.64, 0.42, 0.02],
        ].forEach(([sx, sy, sz]) => {
          addPart(granaryGrp, 0.44, 0.24, 0.34, '#d6b88d', sx, sy, sz, 0.92);
        });
        const clayJar = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 12, 10),
          new THREE.MeshStandardMaterial({ color: '#6d3b24', roughness: 0.55 })
        );
        clayJar.scale.set(1, 1.18, 1);
        clayJar.position.set(1.48, 0.34, 0.72);
        const jarRim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.2, 0.1, 12),
          new THREE.MeshStandardMaterial({ color: '#542c1a', roughness: 0.6 })
        );
        jarRim.position.set(1.48, 0.68, 0.72);
        granaryGrp.add(clayJar, jarRim);

        // Warm under-eave bulb on the granary
        const granaryBulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.06, 8, 8),
          new THREE.MeshBasicMaterial({ color: '#fef08a' })
        );
        granaryBulb.position.set(0, 2.72, 0.82);
        granaryGrp.add(granaryBulb);
        const granaryLight = new THREE.PointLight('#fbbf24', 1.5, 5.5, 1.3);
        granaryLight.position.set(0, 2.6, 1.05);
        granaryGrp.add(granaryLight);
        scene.add(granaryGrp);

        // 0E) Yellow Golden Shower Blossoms (ดอกคูณเหลืองอีสาน) along village roads
        [-88, -62, -23.5, 12.2, 58.2].forEach((kx) => {
          const trunk = addPart(scene, 0.18, 3.4, 0.18, '#473628', kx, 1.7, -3.1);
          void trunk;
          [[-0.35, 3.5], [0.35, 3.65], [0, 3.9]].forEach(([dx, dy]) => {
            const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.45, 7, 7), new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.22 }));
            bloom.position.set(kx + dx, dy, -2.95);
            scene.add(bloom);
          });
        });

        // 0F) Cozy Campfire & Grilled Fish Circle under Stilt House (-1.8, visible in festive nights!)
        const campfireGroup = new THREE.Group();
        const embers = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.35, 7), new THREE.MeshBasicMaterial({ color: '#f97316' }));
        embers.position.set(0, 0.18, 0);
        campfireGroup.add(embers);
        const sitA = makeVillagerFigure('#38bdf8', '#1e293b');
        sitA.position.set(-0.62, 0, -0.05);
        const sitB = makeVillagerFigure('#f472b6', '#1e293b');
        sitB.position.set(0.62, 0, -0.05);
        campfireGroup.add(sitA, sitB);
        campfireGroup.position.set(-1.8, 0, -1.05);
        scene.add(campfireGroup);
        const campfireLight = new THREE.PointLight('#fb923c', 3.4, 8, 1.2);
        campfireLight.position.set(-1.8, 0.75, -0.85);
        scene.add(campfireLight);

        // 0G) Morlam Khaen Player seated on the Cozy Rice-Field Hut (เถียงนา x = -16.8)
        const khaenPlayer = makeVillagerFigure('#1e3a8a', '#0f172a', '#a16207');
        // Twin Khaen bamboo pipes held to mouth
        addPart(khaenPlayer, 0.06, 0.95, 0.12, '#eab308', 0.26, 1.32, 0.16);
        khaenPlayer.position.set(-16.8, 1.15, -3.55);
        scene.add(khaenPlayer);

        // 0H) Mysterious Nang Tani Banana-Tree Spirit (นางตานีดงกล้วย x = -20.5) — only glows at eerie lockdown night!
        const taniSpirit = makeVillagerFigure('#16a34a', '#15803d');
        taniSpirit.position.set(-20.5, 0.25, -2.4);
        taniSpirit.visible = false;
        scene.add(taniSpirit);
        const taniLight = new THREE.PointLight('#4ade80', 0, 7, 1.3);
        taniLight.position.set(-20.5, 1.4, -2.0);
        scene.add(taniLight);

        // 0I) Sidecar Ice-Cream Saleng Motorcycle (รถซาเล้งขายไอติมกะทิ)
        const salengGrp = new THREE.Group();
        const salengWheels: THREE.Group[] = [];
        [-0.45, 0.45].forEach((wx) => {
          const w = makeWheel(0.22, 0.1);
          w.position.set(wx, 0.22, 0);
          salengGrp.add(w);
          salengWheels.push(w);
        });
        addPart(salengGrp, 0.95, 0.26, 0.24, '#0284c7', 0, 0.46, 0);
        addPart(salengGrp, 0.85, 0.48, 0.72, '#e2e8f0', 0.05, 0.56, 0.56); // ice-cream chest sidecar!
        addPart(salengGrp, 0.06, 1.2, 0.06, '#cbd5e1', 0.05, 1.25, 0.56);
        const umbrella = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.28, 8), new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.5 }));
        umbrella.position.set(0.05, 1.88, 0.56);
        salengGrp.add(umbrella);
        addPart(salengGrp, 0.3, 0.52, 0.22, '#facc15', -0.05, 0.88, 0); // driver
        salengGrp.position.set(12, 0, 3.0);
        scene.add(salengGrp);

        // 0J) Golden Fireflies twinkling over rice paddies at dusk/night!
        const fireflies: RuralActorsController['fireflies'] = [];
        [-20.2, -17.5, -14.8, -11.5, 13.0, 16.5, 19.2].forEach((fx, fi) => {
          const ff = new THREE.Mesh(
            new THREE.SphereGeometry(0.055, 6, 6),
            new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.8 })
          );
          const fy = 0.85 + (fi % 3) * 0.42;
          ff.position.set(fx, fy, -2.1 - (fi % 2) * 0.6);
          scene.add(ff);
          fireflies.push({ mesh: ff, baseX: fx, baseY: fy, phase: fi * 1.1 });
        });

        // 1) Mysterious Twin Takian Trees & 7-Color Sacred Cloth Shrine (ต้นตะเคียนคู่ x = -96.5)
        [-97.3, -95.7].forEach((tx, idx) => {
          addPart(scene, 0.75, 8.6, 0.72, '#3d2817', tx, 4.3, -2.1 - idx * 0.25, 0.95);
          const canopy = new THREE.Mesh(
            new THREE.ConeGeometry(2.5, 3.2, 7),
            new THREE.MeshStandardMaterial({ color: '#14331d', roughness: 0.9 })
          );
          canopy.position.set(tx, 8.2, -2.1 - idx * 0.25);
          scene.add(canopy);
          // 7-Color sacred Thai cloths wrapped tightly around ancient trunks!
          ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'].forEach((col, ci) => {
            addPart(scene, 0.84, 0.11, 0.8, col, tx, 1.35 + ci * 0.14, -2.1 - idx * 0.25, 0.5);
          });
        });
        // Small Takian altar table + eerie green-gold candle light
        addPart(scene, 1.6, 0.75, 0.85, '#593722', -96.5, 0.38, -1.25);
        const takianSign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, 0.65),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#14532d', '#eab308', '#fef08a', 'ศาลเจ้าแม่ตะเคียนทอง', 'ผ้าเจ็ดสี • สิ่งศักดิ์สิทธิ์ปากหมู่บ้าน') })
        );
        takianSign.position.set(-96.5, 2.75, -1.55);
        scene.add(takianSign);
        const takianLight = new THREE.PointLight('#4ade80', 3.8, 12, 1.15);
        takianLight.position.set(-96.5, 2.0, -0.5);
        scene.add(takianLight);

        // Floating ghostly wisps around Twin Takian Shrine & relocated Cemetery (+108..+124)
        const wisps: RuralActorsController['wisps'] = [];
        [-97.2, -95.4, 111.0, 116.5, 120.5, 123.5].forEach((wx, idx) => {
          const wisp = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 8),
            new THREE.MeshBasicMaterial({ color: wx < 0 ? '#fef08a' : '#bef264', transparent: true, opacity: 0.72 })
          );
          const baseY = 1.2 + (idx % 3) * 0.55;
          wisp.position.set(wx, baseY, -1.35);
          scene.add(wisp);
          wisps.push({ mesh: wisp, baseX: wx, baseY, phase: idx * 1.4 });
        });

        // 2) Rural Songthaew Bus Shelters (-82.0 Pak Soi, +61.4 Wat Pa / Temple Fair) — grounded benches & clean clearance!
        [-82.0, 61.4].forEach((sx, si) => {
          [-1.35, 1.35].forEach((dx) => {
            addPart(scene, 0.12, 2.55, 0.12, '#475569', sx + dx, 1.28, -0.85);
            addPart(scene, 0.12, 2.65, 0.12, '#475569', sx + dx, 1.32, -2.05);
          });
          addPart(scene, 3.1, 0.14, 1.6, '#1d4ed8', sx, 2.6, -1.45); // blue shelter roof
          // Grounded wooden waiting bench + legs
          addPart(scene, 2.3, 0.12, 0.5, '#92400e', sx, 0.52, -1.55);
          [-0.95, 0.95].forEach((bx) => addPart(scene, 0.14, 0.5, 0.42, '#4f311c', sx + bx, 0.25, -1.55));
          // Fascia signboard mounted flush onto front roof edge
          addPart(scene, 2.1, 0.56, 0.05, '#0f172a', sx, 2.66, -0.64);
          const stopSign = new THREE.Mesh(
            new THREE.PlaneGeometry(2.04, 0.5),
            new THREE.MeshBasicMaterial({ map: makeBannerTex('#1e3a8a', '#facc15', '#ffffff', si === 0 ? 'ท่ารถสองแถวบ้านทุ่ง' : 'ป้ายรถวัดป่า-งานวัด') })
          );
          stopSign.position.set(sx, 2.66, -0.6);
          scene.add(stopSign);
          const sl = new THREE.PointLight('#fed7aa', 3.0, 9, 1.2);
          sl.position.set(sx, 2.25, -0.75);
          scene.add(sl);
        });
        // Sleek roadside bus-stop sign pole at Market Entrance (-24.5)
        addPart(scene, 0.1, 2.5, 0.1, '#94a3b8', -24.5, 1.25, -0.75);
        const mBusSign = new THREE.Mesh(
          new THREE.PlaneGeometry(1.5, 0.48),
          new THREE.MeshBasicMaterial({ map: makeBannerTex('#1e3a8a', '#facc15', '#ffffff', 'ป้ายรถตลาดสด') })
        );
        mBusSign.position.set(-24.5, 2.35, -0.68);
        scene.add(mBusSign);

        // 3) 4 NEW Big Market Stalls expanding the fresh market (-57.8 Somtam, -48.2 Fruits/Veg, -40.0 Fabric, -32.0 Shaved Ice/Coffee)
        const extraStalls = [
          { x: -57.8, sign: 'ส้มตำครกไม้ แม่ลำไย', sub: 'ไก่ย่าง • ข้าวเหนียว • ปูปลาร้า', bg: '#9a3412', border: '#fde047', counter: '#78350f' },
          { x: -48.2, sign: 'แผงผัก-ผลไม้สด', sub: 'กล้วย • มะละกอ • พริกแห้ง', bg: '#15803d', border: '#fef08a', counter: '#593722' },
          { x: -40.0, sign: 'ผ้าขาวม้า & พวงมาลัย', sub: 'ผ้าถุงลายไทย • ดอกไม้ไหว้พระ', bg: '#86198f', border: '#facc15', counter: '#6b4226' },
          { x: -32.0, sign: 'กาแฟโบราณ & น้ำแข็งไส', sub: 'ชาเย็น • โอเลี้ยง • ขนมหวาน', bg: '#0f766e', border: '#fde68a', counter: '#475569' },
        ];
        extraStalls.forEach((st, idx) => {
          [-1.7, 1.7].forEach((dx) => {
            addPart(scene, 0.1, 2.2, 0.1, '#593722', st.x + dx, 1.1, -0.45);
            addPart(scene, 0.1, 3.0, 0.1, '#4f311c', st.x + dx, 1.5, -2.0);
          });
          const awning = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.1), awningMat);
          awning.position.set(st.x, 2.75, -1.25);
          awning.rotation.x = -1.05;
          scene.add(awning);
          addPart(scene, 3.1, 0.82, 0.82, st.counter, st.x, 0.41, -1.12);
          // Wooden backing board + shop sign mounted strictly in front of awning edge (zero clipping!)
          addPart(scene, 2.16, 0.62, 0.05, '#3b2416', st.x, 2.02, -0.25);
          const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(2.1, 0.56),
            new THREE.MeshBasicMaterial({ map: makeBannerTex(st.bg, st.border, '#ffffff', st.sign, st.sub) })
          );
          sign.position.set(st.x, 2.02, -0.21);
          scene.add(sign);
          // Vendor figure behind counter
          const vendor = makeVillagerFigure(['#fb923c', '#22c55e', '#c084fc', '#38bdf8'][idx], '#1e293b');
          vendor.position.set(st.x, 0, -1.78);
          scene.add(vendor);

          // Real recognizable Thai market merchandise on each stall counter (no plain square cubes!)
          if (idx === 0) {
            // Somtam & Grilled Chicken: Wooden Mortar & Pestle (ครกสาก), Kratib sticky rice basket, charcoal chicken grill!
            const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.28, 12), new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.8 }));
            mortar.position.set(st.x - 0.82, 0.96, -1.06);
            scene.add(mortar);
            const pestle = addPart(scene, 0.05, 0.32, 0.05, '#d97706', st.x - 0.78, 1.14, -1.06, 0.7);
            pestle.rotation.z = -0.45;
            // Kratib bamboo sticky-rice basket
            const kratib = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.2, 10), new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.85 }));
            kratib.position.set(st.x - 0.35, 0.92, -1.04);
            scene.add(kratib);
            // Charcoal grill with glowing embers + golden roasted chicken skewers!
            addPart(scene, 0.88, 0.14, 0.42, '#334155', st.x + 0.55, 0.89, -1.08, 0.7);
            addPart(scene, 0.78, 0.04, 0.34, '#ea580c', st.x + 0.55, 0.97, -1.08, 0.4);
            [-0.22, 0.0, 0.22].forEach((gx) => {
              const chick = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.45 }));
              chick.scale.set(1.4, 0.75, 0.9);
              chick.position.set(st.x + 0.55 + gx, 1.02, -1.08);
              scene.add(chick);
            });
          } else if (idx === 1) {
            // Fresh Fruits & Vegetables: Hanging yellow banana hands, green watermelons, red papaya/tomato tray!
            addPart(scene, 0.8, 0.04, 0.04, '#cbd5e1', st.x - 0.75, 1.98, -0.75);
            [-0.95, -0.58].forEach((bx) => {
              for (let b = 0; b < 4; b++) {
                const ban = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.2, 6), new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 }));
                ban.rotation.z = -0.3 + b * 0.2;
                ban.position.set(st.x + bx + b * 0.045, 1.82, -0.75);
                scene.add(ban);
              }
            });
            // Striped round watermelons + woven basket with red chilies/tomatoes + cabbages
            [-0.65, -0.32].forEach((wx) => {
              const melon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.4 }));
              melon.position.set(st.x + wx, 0.98, -1.08);
              scene.add(melon);
            });
            const vegTray = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.1, 12), new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.85 }));
            vegTray.position.set(st.x + 0.52, 0.87, -1.08);
            scene.add(vegTray);
            [[-0.1, '#ef4444'], [0.06, '#ef4444'], [0.16, '#84cc16'], [-0.02, '#f97316']].forEach(([ox, col], vi) => {
              const veg = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshStandardMaterial({ color: col as string, roughness: 0.5 }));
              veg.position.set(st.x + 0.52 + (ox as number), 0.96, -1.08 + (vi % 2) * 0.08);
              scene.add(veg);
            });
          } else if (idx === 2) {
            // Pha Khao Ma & Marigold/Jasmine Garlands: Stacked colorful cylindrical fabric bolts + hanging circular flower garlands!
            ['#dc2626', '#2563eb', '#9333ea', '#16a34a'].forEach((fc, fi) => {
              const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.75 }));
              roll.rotation.z = Math.PI / 2;
              roll.position.set(st.x - 0.6 + (fi % 2) * 0.06, 0.93 + Math.floor(fi / 2) * 0.18, -1.08);
              scene.add(roll);
            });
            // Garland display rack with marigold & white jasmine rings!
            addPart(scene, 0.95, 0.04, 0.04, '#78350f', st.x + 0.55, 1.52, -1.06);
            [-0.3, 0.0, 0.3].forEach((gx) => {
              addPart(scene, 0.05, 0.68, 0.05, '#78350f', st.x + 0.55 + gx, 1.16, -1.06);
              const garland = new THREE.Mesh(
                new THREE.TorusGeometry(0.12, 0.042, 8, 14),
                new THREE.MeshStandardMaterial({ color: gx === 0 ? '#f8fafc' : '#facc15', roughness: 0.4 })
              );
              garland.position.set(st.x + 0.55 + gx, 1.32, -1.02);
              scene.add(garland);
            });
          } else {
            // Ancient Iced Coffee & Shaved Ice: Stainless coffee boiler pots, iced orange Cha Yen cups with straws, syrup bottles & shaved-ice bowls!
            [-0.78, -0.48].forEach((px) => {
              const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.36, 12), new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.25 }));
              pot.position.set(st.x + px, 1.0, -1.12);
              scene.add(pot);
            });
            // Glasses of Cha Yen (orange Thai tea) & O-Liang (dark iced coffee) with straws!
            [[-0.08, '#f97316'], [0.18, '#292524']].forEach(([cx, col]) => {
              const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.18, 10), new THREE.MeshStandardMaterial({ color: col as string, roughness: 0.3 }));
              cup.position.set(st.x + (cx as number), 0.91, -0.96);
              scene.add(cup);
              const straw = addPart(scene, 0.015, 0.14, 0.015, '#facc15', st.x + (cx as number) + 0.02, 1.03, -0.96);
              straw.rotation.z = -0.22;
            });
            // Shaved ice cone bowl + red & green Hale's syrup bottles!
            const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.08, 0.09, 12), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
            bowl.position.set(st.x + 0.62, 0.86, -1.04);
            const iceDome = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 10), new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.35 }));
            iceDome.position.set(st.x + 0.62, 1.01, -1.04);
            scene.add(bowl, iceDome);
            [0.92, 1.08].forEach((bx, bi) => {
              const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.28, 8), new THREE.MeshStandardMaterial({ color: bi === 0 ? '#dc2626' : '#16a34a', roughness: 0.2 }));
              bot.position.set(st.x + bx, 0.96, -1.16);
              scene.add(bot);
            });
          }
        });

        // 4) Staggering Village Drunkard ("ลุงทิดขี้เมา") near Pak Soi (-77 .. -65)
        const drunkGroup = makeVillagerFigure('#64748b', '#1e293b', '#854d0e', '#15803d');
        drunkGroup.position.set(-71.0, 0, -0.35);
        scene.add(drunkGroup);

        // 11) Towering Thai Preta Ghost Silhouette (เงาเปรตตัวสูงเท่าต้นตาลหลังฉากตอนกลางคืน)
        const pretaShadow = new THREE.Group();
        const pretaMat = new THREE.MeshBasicMaterial({ color: '#030407', transparent: true, opacity: 0.78 });
        // Gaunt 4.4m long legs
        [-0.24, 0.24].forEach((lx) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 4.4, 7), pretaMat);
          leg.position.set(lx, 2.2, 0);
          pretaShadow.add(leg);
        });
        // Skinny elongated torso & rib shoulders
        const pretaTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.16, 2.25, 8), pretaMat);
        pretaTorso.position.set(0, 5.45, 0);
        pretaShadow.add(pretaTorso);
        // Long thin neck + tiny head with glowing pinhole eyes & tiny wailing mouth
        const pretaNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.0, 7), pretaMat);
        pretaNeck.position.set(0, 7.05, 0);
        const pretaHead = new THREE.Mesh(new THREE.SphereGeometry(0.21, 9, 8), pretaMat);
        pretaHead.position.set(0, 7.7, 0);
        pretaShadow.add(pretaNeck, pretaHead);
        [-0.07, 0.07].forEach((ex) => {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), new THREE.MeshBasicMaterial({ color: '#fca5a5' }));
          eye.position.set(ex, 7.73, 0.19);
          pretaShadow.add(eye);
        });
        const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.032, 8), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
        mouth.position.set(0, 7.62, 0.2);
        pretaShadow.add(mouth);
        // Long dangling arms with clawed hands
        [-0.36, 0.36].forEach((ax, ai) => {
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 3.3, 7), pretaMat);
          arm.name = ai === 0 ? 'pretaArmL' : 'pretaArmR';
          arm.position.set(ax, 4.85, 0.08);
          arm.rotation.z = ai === 0 ? 0.12 : -0.12;
          pretaShadow.add(arm);
        });
        pretaShadow.position.set(22, 0, -9.2);
        pretaShadow.visible = false;
        scene.add(pretaShadow);

        // 5) 6 Animated Market Shoppers walking back & forth along the Big Market (-57 .. -26)
        const shopperDefs = [
          { baseX: -53.5, range: 3.4, speed: 0.95, shirt: '#f43f5e', z: -0.25 },
          { baseX: -46.0, range: 4.2, speed: 1.1, shirt: '#38bdf8', z: 0.15 },
          { baseX: -39.0, range: 3.8, speed: 0.88, shirt: '#a3e635', z: -0.2 },
          { baseX: -33.5, range: 3.6, speed: 1.05, shirt: '#fbbf24', z: 0.18 },
          { baseX: -29.5, range: 2.8, speed: 0.9, shirt: '#c084fc', z: -0.15 },
          { baseX: 73.0, range: 6.5, speed: 1.05, shirt: '#f472b6', z: -0.1 }, // Temple fair visitor!
        ];
        const shoppers = shopperDefs.map((sd, idx) => {
          const sg = makeVillagerFigure(sd.shirt, '#1e293b', idx % 2 === 0 ? '#a16207' : undefined);
          // Detailed woven Thai bamboo market basket with curved handle & veggies held in hand
          const basket = new THREE.Group();
          basket.position.set(-0.25, 0.62, 0.04);
          const bBody = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.085, 0.18, 10),
            new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 })
          );
          const bRim = new THREE.Mesh(
            new THREE.TorusGeometry(0.12, 0.018, 6, 12),
            new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 })
          );
          bRim.rotation.x = Math.PI / 2;
          bRim.position.y = 0.09;
          const bHandle = new THREE.Mesh(
            new THREE.TorusGeometry(0.11, 0.015, 6, 12, Math.PI),
            new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.78 })
          );
          bHandle.rotation.y = Math.PI / 2;
          bHandle.position.y = 0.09;
          const bVeggies = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 7, 6),
            new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.75 })
          );
          bVeggies.scale.set(1.1, 0.65, 1.0);
          bVeggies.position.y = 0.09;
          basket.add(bBody, bRim, bHandle, bVeggies);
          sg.add(basket);
          sg.position.set(sd.baseX, 0, sd.z);
          scene.add(sg);
          return { group: sg, baseX: sd.baseX, range: sd.range, speed: sd.speed, phase: idx * 1.35 };
        });

        return {
          drunkGroup,
          drunkX: -71.0,
          drunkDir: 1,
          shoppers,
          wisps,
          fireflies,
          campfireGroup,
          campfireLight,
          khaenPlayer,
          taniSpirit,
          taniLight,
          saleng: { group: salengGrp, wheels: salengWheels, x: 12, dir: -1 },
          schoolSwing,
          schoolActors,
          pretaShadow,
          morningMonk: { group: monkGrp, x: -18, dir: 1 },
          rocketFestival: {
            rocketGroup,
            flameMesh,
            sparkLight,
            skyFlashLight,
            smokePuffs,
            spectators,
            baseX: bfX,
            baseY: 2.55,
            angle: rocketAngle,
          },
        };
      }

      const matOrigState = new WeakMap<THREE.Material, { opacity: number; transparent: boolean; depthWrite: boolean }>();

      function applyVehicleOcclusionFade(group: THREE.Object3D, alpha: number): void {
        group.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (!mat || !('opacity' in mat)) continue;
            let orig = matOrigState.get(mat);
            if (!orig) {
              orig = { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite };
              matOrigState.set(mat, orig);
            }
            if (alpha >= 0.99) {
              mat.opacity = orig.opacity;
              mat.transparent = orig.transparent;
              mat.depthWrite = orig.depthWrite;
            } else {
              mat.transparent = true;
              mat.opacity = Math.min(orig.opacity, alpha);
              mat.depthWrite = false;
            }
          }
        });
      }

      function computeTrafficOcclusionAlpha(vehicleX: number, playerX: number | undefined, halfSpan: number): number {
        if (playerX === undefined) return 1;
        const dist = Math.abs(vehicleX - playerX);
        if (dist >= halfSpan) return 1;
        const t = THREE.MathUtils.clamp((dist - halfSpan * 0.45) / (halfSpan * 0.55), 0, 1);
        return THREE.MathUtils.lerp(0.22, 1, t);
      }

      /** Updates all moving vehicles, Songthaew, Rot Hae, Temple Fair & Rural actors smoothly reacting to current VillageMood! */
      export function animateIsaanWorldLife(
        dt: number,
        clock: number,
        gameMinutes: number,
        isDay: boolean,
        isNight: boolean,
        mood: VillageMood,
        rotHae: RotHaeController,
        songthaew: SongthaewController,
        vehicles: MovingVehicle[],
        fair: TempleFairController,
        rural: RuralActorsController,
        playerX?: number
      ): void {
        const isFestive = mood === 'festive';
        const isLockdown = mood === 'lockdown';

        // 1) Rot Hae ONLY runs during 'festive' village life — canceled once Krasue rumors & outbreak begin!
        rotHae.group.visible = isFestive;
        rotHae.dancers.forEach((d) => {
          d.group.visible = isFestive;
        });
        rotHae.discoLight.intensity = isFestive ? 5.5 + Math.sin(clock * 14) * 2.5 : 0;
        if (isFestive) {
          const rotSpeed = 2.05;
          rotHae.x += rotHae.dir * rotSpeed * dt;
          if (rotHae.x > 91) rotHae.dir = -1;
          else if (rotHae.x < -94) rotHae.dir = 1;
          rotHae.group.position.x = rotHae.x;
          rotHae.group.scale.x = rotHae.dir;
          rotHae.banner.scale.x = rotHae.dir;
          const rotAlpha = computeTrafficOcclusionAlpha(rotHae.x, playerX, 5.2);
          applyVehicleOcclusionFade(rotHae.group, rotAlpha);
          rotHae.wheels.forEach((w) => (w.rotation.z -= 5.8 * dt));
          const beatIdx = Math.floor(clock * 4.4);
          const partyCols = ['#f43f5e', '#22d3ee', '#facc15', '#a855f7', '#4ade80'];
          rotHae.discoLight.color.set(partyCols[beatIdx % partyCols.length]);
          rotHae.ledMeshes.forEach((b, i) => {
            (b.material as THREE.MeshBasicMaterial).color.set(partyCols[(beatIdx + i) % partyCols.length]);
          });
          rotHae.dancers.forEach((d) => {
            d.group.position.x = rotHae.x + d.offsetX * rotHae.dir;
            applyVehicleOcclusionFade(d.group, computeTrafficOcclusionAlpha(d.group.position.x, playerX, 4.2));
            d.group.position.y = Math.abs(Math.sin(clock * 6.2 + d.phase)) * 0.06;
            d.group.rotation.z = Math.sin(clock * 3.8 + d.phase) * 0.03;
            d.group.rotation.y = rotHae.dir * (Math.PI / 2) + Math.sin(clock * 2.8 + d.phase) * 0.22;
            const armL = d.group.getObjectByName('armL');
            const armR = d.group.getObjectByName('armR');
            const legL = d.group.getObjectByName('legL');
            const legR = d.group.getObjectByName('legR');
            if (armL) {
              armL.rotation.z = -0.62 - Math.sin(clock * 6.4 + d.phase) * 0.32;
              armL.rotation.x = -0.45 + Math.cos(clock * 5.0 + d.phase) * 0.28;
            }
            if (armR) {
              armR.rotation.z = 0.62 + Math.cos(clock * 6.4 + d.phase) * 0.32;
              armR.rotation.x = -0.45 + Math.sin(clock * 5.0 + d.phase) * 0.28;
            }
            if (legL) legL.rotation.x = Math.sin(clock * 6.2 + d.phase) * 0.36;
            if (legR) legR.rotation.x = -Math.sin(clock * 6.2 + d.phase) * 0.36;
          });
        }

        // 2) Songthaew stops running completely in lockdown ("ไม่มีรถวิ่ง หมู่บ้านก็เงียบ")!
        songthaew.group.visible = !isLockdown;
        if (!isLockdown) {
          const stops = [-82.0, -24.5, 61.4];
          if (songthaew.stopTimer > 0) {
            songthaew.stopTimer -= dt;
          } else {
            songthaew.x += songthaew.dir * 5.2 * dt;
            if (songthaew.x > 88) {
              songthaew.dir = -1;
              songthaew.lastStopX = 999;
            } else if (songthaew.x < -98) {
              songthaew.dir = 1;
              songthaew.lastStopX = 999;
            }
            for (const sx of stops) {
              if (Math.abs(songthaew.x - sx) < 0.25 && Math.abs(songthaew.lastStopX - sx) > 3) {
                songthaew.stopTimer = 3.6;
                songthaew.lastStopX = sx;
                break;
              }
            }
            songthaew.wheels.forEach((w) => (w.rotation.z -= 12 * dt));
          }
          songthaew.group.position.x = songthaew.x;
          songthaew.group.scale.x = songthaew.dir;
          songthaew.banner.scale.x = songthaew.dir;
          songthaew.headlight.intensity = isDay ? 0.5 : 4.2;
          applyVehicleOcclusionFade(songthaew.group, computeTrafficOcclusionAlpha(songthaew.x, playerX, 4.8));
        } else {
          songthaew.headlight.intensity = 0;
        }
        songthaew.stopWaiters.forEach((w) => {
          w.group.visible = !isLockdown;
          if (!isLockdown) {
            const nearBus = Math.abs(songthaew.x - w.stopX) < 3.0 && songthaew.stopTimer > 0;
            w.group.position.z = THREE.MathUtils.lerp(w.group.position.z, nearBus ? 2.85 : 1.95, Math.min(1, dt * 4));
          }
        });

        // 3) ALL highway traffic stops completely during lockdown curfew — dead silent village!
        vehicles.forEach((v, idx) => {
          const visible = isFestive ? true : mood === 'uneasy' ? idx % 2 === 0 : false;
          v.group.visible = visible;
          if (!visible) return;
          v.x += v.dir * v.speed * dt;
          if (v.dir === 1 && v.x > 134) v.x = -126;
          else if (v.dir === -1 && v.x < -126) v.x = 134;
          v.group.position.x = v.x;
          v.wheels.forEach((w) => (w.rotation.z -= v.speed * 2.6 * dt));
          if (v.headlight) v.headlight.intensity = isDay ? 0.35 : 3.4;
          if (v.laneZ >= 3.2) {
            applyVehicleOcclusionFade(v.group, computeTrafficOcclusionAlpha(v.x, playerX, 4.2));
          }
        });

        rural.saleng.group.visible = isFestive;
        if (isFestive) {
          rural.saleng.x += rural.saleng.dir * 3.8 * dt;
          if (rural.saleng.x > 82) rural.saleng.dir = -1;
          else if (rural.saleng.x < -90) rural.saleng.dir = 1;
          rural.saleng.group.position.x = rural.saleng.x;
          rural.saleng.group.scale.x = rural.saleng.dir;
          rural.saleng.wheels.forEach((w) => (w.rotation.z -= 9.5 * dt));
        }

        // 4) Temple Fair shuts down completely in 'lockdown' — dark silent Ferris Wheel, empty stage & closed notice!
        fair.closedSign.visible = isLockdown;
        if (!isLockdown) {
          fair.ferrisWheel.rotation.z += (isFestive ? 0.28 : 0.1) * dt;
          fair.gondolas.forEach((g) => {
            g.rotation.z = -fair.ferrisWheel.rotation.z;
          });
        }
        fair.bulbs.forEach((b, i) => {
          const mat = b.material as THREE.MeshBasicMaterial;
          if (isLockdown) {
            mat.opacity = 0.12;
          } else {
            const on = Math.floor(clock * 4 + i) % 3 !== 0;
            mat.opacity = isFestive ? (on ? 1 : 0.35) : on ? 0.45 : 0.15;
          }
        });
        fair.stageLights.forEach((l, i) => {
          if (isLockdown) l.intensity = 0.25;
          else if (isFestive) l.intensity = (isDay ? 1.8 : 5.6) + Math.sin(clock * 5.2 + i * 2) * 2.0;
          else l.intensity = 1.4;
        });
        fair.stageDancers.forEach((d, idx) => {
          d.visible = isFestive;
          if (isFestive) {
            if (idx === 0) {
              // Lead Singer gently swaying behind mic stand with natural arm gestures
              d.rotation.z = Math.sin(clock * 2.8) * 0.03;
              d.rotation.y = Math.sin(clock * 2.0) * 0.14;
              d.position.y = 0.72 + Math.abs(Math.sin(clock * 4.2)) * 0.035;
              const armL = d.getObjectByName('armL');
              const armR = d.getObjectByName('armR');
              if (armL) {
                armL.rotation.z = -0.35 - Math.sin(clock * 4.2) * 0.22;
                armL.rotation.x = -0.45 + Math.cos(clock * 3.5) * 0.25;
              }
              if (armR) {
                armR.rotation.z = 0.35 + Math.cos(clock * 4.2) * 0.22;
                armR.rotation.x = -0.55;
              }
            } else {
              // 4 Backup Dancers performing graceful Ramwong choreography (natural shoulder swing!)
              d.rotation.z = Math.sin(clock * 3.5 + idx * 0.8) * 0.04;
              d.rotation.y = Math.sin(clock * 2.6 + idx * 0.6) * 0.22;
              d.position.y = 0.72 + Math.abs(Math.sin(clock * 5.6 + idx * 0.8)) * 0.06;
              const armL = d.getObjectByName('armL');
              const armR = d.getObjectByName('armR');
              if (armL) {
                armL.rotation.z = -0.85 - Math.sin(clock * 5.5 + idx) * 0.35;
                armL.rotation.x = -0.35 + Math.cos(clock * 4.5 + idx) * 0.3;
              }
              if (armR) {
                armR.rotation.z = 0.85 + Math.cos(clock * 5.5 + idx) * 0.35;
                armR.rotation.x = -0.35 + Math.sin(clock * 4.5 + idx) * 0.3;
              }
            }
          }
        });
        fair.stageAudience.forEach((a, idx) => {
          a.visible = isFestive;
          if (isFestive) {
            a.position.y = Math.abs(Math.sin(clock * 4.6 + idx * 1.1)) * 0.05;
            a.rotation.z = Math.sin(clock * 2.8 + idx) * 0.025;
            const armL = a.getObjectByName('armL');
            const armR = a.getObjectByName('armR');
            if (armL) {
              armL.rotation.z = -0.25;
              armL.rotation.x = -0.35 + Math.sin(clock * 4.8 + idx) * 0.25;
            }
            if (armR) {
              // Right hand raises glowstick toward stage!
              armR.rotation.z = 0.45;
              armR.rotation.x = -1.65 + Math.sin(clock * 5.5 + idx) * 0.45;
            }
          }
        });
        fair.boothVendors.forEach((v) => {
          v.visible = !isLockdown;
        });

        // 5) Drunkard hides home during lockdown curfew; shoppers shrink in uneasy mode & vanish in lockdown!
        rural.drunkGroup.visible = !isLockdown;
        if (!isLockdown) {
          rural.drunkX += rural.drunkDir * 0.95 * dt;
          if (rural.drunkX > -65) rural.drunkDir = -1;
          else if (rural.drunkX < -77) rural.drunkDir = 1;
          rural.drunkGroup.position.x = rural.drunkX;
          rural.drunkGroup.rotation.z = Math.sin(clock * 3.1) * 0.18;
          rural.drunkGroup.position.y = Math.abs(Math.sin(clock * 4.0)) * 0.04;
        }

        rural.shoppers.forEach((s, idx) => {
          const show = isFestive ? true : mood === 'uneasy' ? idx % 2 === 0 : false;
          s.group.visible = show;
          if (!show) return;
          const sx = s.baseX + Math.sin(clock * 0.45 * s.speed + s.phase) * s.range;
          const dir = Math.cos(clock * 0.45 * s.speed + s.phase) >= 0 ? 1 : -1;
          s.group.position.x = sx;
          s.group.scale.x = 1;
          s.group.rotation.y = dir * (Math.PI / 2);
          const stride = Math.sin(clock * 5.8 * s.speed + s.phase);
          s.group.position.y = Math.abs(stride) * 0.035;
          const legL = s.group.getObjectByName('legL');
          const legR = s.group.getObjectByName('legR');
          const armL = s.group.getObjectByName('armL');
          const armR = s.group.getObjectByName('armR');
          if (legL) legL.rotation.x = stride * 0.42;
          if (legR) legR.rotation.x = -stride * 0.42;
          if (armL) armL.rotation.x = -stride * 0.26;
          if (armR) armR.rotation.x = stride * 0.26;
        });

        // 6) Campfire circle & Khaen player active during 'festive', gone when rumors/outbreak strike!
        rural.campfireGroup.visible = isFestive;
        rural.campfireLight.intensity = isFestive ? 3.2 + Math.sin(clock * 9) * 0.6 : 0;
        rural.khaenPlayer.visible = isFestive;
        if (isFestive) {
          rural.khaenPlayer.rotation.z = Math.sin(clock * 3.2) * 0.08;
        }

        // 7) Fireflies twinkle above paddies at night; Tani banana-tree spirit appears eerily at night during uneasy/lockdown!
        rural.fireflies.forEach((ff) => {
          ff.mesh.visible = isNight || !isDay;
          if (ff.mesh.visible) {
            ff.mesh.position.x = ff.baseX + Math.sin(clock * 1.4 + ff.phase) * 0.6;
            ff.mesh.position.y = ff.baseY + Math.sin(clock * 2.1 + ff.phase) * 0.35;
            (ff.mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + (Math.sin(clock * 4.5 + ff.phase) + 1) * 0.35;
          }
        });
        const showTani = isNight && mood !== 'festive';
        rural.taniSpirit.visible = showTani;
        rural.taniLight.intensity = showTani ? 2.2 + Math.sin(clock * 4) * 0.6 : 0;

        // 8) Ghostly floating wisps around Twin Takian Shrine & Cemetery
        rural.wisps.forEach((w) => {
          w.mesh.position.x = w.baseX + Math.sin(clock * 1.1 + w.phase) * 0.45;
          w.mesh.position.y = w.baseY + Math.sin(clock * 1.9 + w.phase) * 0.35;
        });

        // 9) Haunted school swing + students studying inside classroom
        rural.schoolSwing.rotation.x =
          isNight && mood !== 'festive' ? Math.sin(clock * 2.2) * 0.28 : Math.sin(clock * 0.9) * 0.03;
        rural.schoolActors.forEach((act, idx) => {
          act.visible = !isLockdown;
          if (!isLockdown) {
            act.rotation.z = Math.sin(clock * 1.8 + idx) * 0.025;
          }
        });

        // 9B) Towering Preta ghost silhouette lurking & swaying in the night background mist
        rural.pretaShadow.visible = isNight;
        if (isNight) {
          rural.pretaShadow.position.x = 10 + Math.sin(clock * 0.085) * 44;
          rural.pretaShadow.rotation.z = Math.sin(clock * 0.9) * 0.045;
          const pArmL = rural.pretaShadow.getObjectByName('pretaArmL');
          const pArmR = rural.pretaShadow.getObjectByName('pretaArmR');
          if (pArmL) pArmL.rotation.x = Math.sin(clock * 1.4) * 0.22;
          if (pArmR) pArmR.rotation.x = -Math.sin(clock * 1.4) * 0.22;
        }

        // 10) Morning almsgiving monk (พระสงฆ์ออกบิณฑบาตช่วง 05:30 - 07:45 น.)
        const hr = gameMinutes / 60;
        const isAlmsTime = hr >= 5.5 && hr <= 7.75;
        rural.morningMonk.group.visible = isAlmsTime;
        if (isAlmsTime) {
          rural.morningMonk.x += rural.morningMonk.dir * 1.45 * dt;
          if (rural.morningMonk.x > 24) rural.morningMonk.dir = -1;
          else if (rural.morningMonk.x < -24) rural.morningMonk.dir = 1;
          rural.morningMonk.group.position.x = rural.morningMonk.x;
          rural.morningMonk.group.scale.x = rural.morningMonk.dir;
          rural.morningMonk.group.position.y = Math.abs(Math.sin(clock * 4.2)) * 0.03;
        }

        // 11) Grand Boon Bang Fai Rocket Launch Cycle & Cheering Crowd!
        const rf = rural.rocketFestival;
        const rActive = !isLockdown;
        rf.rocketGroup.visible = rActive;
        rf.spectators.forEach((sp) => {
          sp.visible = rActive;
        });
        if (rActive) {
          const cycle = clock % 10.5;
          const dxDir = -Math.sin(rf.angle);
          const dyDir = Math.cos(rf.angle);
          if (cycle < 3.2) {
            // Phase 1: Ignition hiss & smoke puffing at launch pad
            const vib = Math.sin(clock * 45) * 0.025;
            rf.rocketGroup.position.set(rf.baseX + vib, rf.baseY, -2.05);
            rf.flameMesh.visible = cycle > 2.0;
            rf.flameMesh.scale.setScalar(0.55 + Math.sin(clock * 32) * 0.15);
            rf.sparkLight.intensity = cycle > 1.5 ? 4.5 + Math.sin(clock * 28) * 1.5 : 1.2;
            rf.skyFlashLight.intensity = 0;
            rf.smokePuffs.forEach((puff, pi) => {
              puff.visible = cycle > 1.2;
              const age = ((clock * 1.8 + pi * 0.35) % 1.4);
              puff.position.set(rf.baseX - 0.55 + Math.sin(clock * 3 + pi) * 0.28, 0.9 + age * 1.35, -1.9 + (pi % 2) * 0.2);
              puff.scale.setScalar(0.5 + age * 0.95);
            });
          } else if (cycle < 6.4) {
            // Phase 2: Liftoff! Rocket blasts into the sky with bright flame & billowing smoke trail!
            const t = cycle - 3.2;
            const dist = 0.5 * 5.8 * t * t;
            const rx = rf.baseX + dxDir * dist;
            const ry = rf.baseY + dyDir * dist;
            rf.rocketGroup.visible = ry < 26;
            rf.rocketGroup.position.set(rx, ry, -2.05);
            rf.flameMesh.visible = true;
            rf.flameMesh.scale.set(1.0, 1.35 + Math.sin(clock * 40) * 0.25, 1.0);
            rf.sparkLight.position.set(rx, Math.max(1.2, ry - 1.5), -1.4);
            rf.sparkLight.intensity = Math.max(0, 7.5 - t * 1.6);
            rf.skyFlashLight.intensity = 0;
            rf.smokePuffs.forEach((puff, pi) => {
              puff.visible = true;
              const trailDist = Math.max(0, dist - 1.4 - pi * 1.25);
              puff.position.set(rf.baseX + dxDir * trailDist + Math.sin(pi * 2) * 0.25, Math.max(0.8, rf.baseY + dyDir * trailDist - 1.2), -2.0);
              puff.scale.setScalar(0.75 + (pi % 3) * 0.45);
            });
          } else if (cycle < 8.2) {
            // Phase 3: High sky burst glow & cheering spectators!
            const t = cycle - 6.4;
            rf.rocketGroup.visible = false;
            rf.flameMesh.visible = false;
            rf.sparkLight.intensity = 0;
            rf.skyFlashLight.intensity = Math.max(0, (1 - t / 1.8) * 9.5);
            rf.smokePuffs.forEach((p) => {
              p.visible = false;
            });
          } else {
            // Phase 4: Reloading fresh Bang Fai rocket onto gantry
            rf.rocketGroup.visible = true;
            rf.rocketGroup.position.set(rf.baseX, rf.baseY, -2.05);
            rf.flameMesh.visible = false;
            rf.sparkLight.intensity = 0;
            rf.skyFlashLight.intensity = 0;
            rf.smokePuffs.forEach((p) => {
              p.visible = false;
            });
          }

          // Animate spectators cheering & waving hands!
          const cheering = cycle >= 3.2 && cycle < 8.0;
          rf.spectators.forEach((sp, si) => {
            const armL = sp.getObjectByName('armL');
            const armR = sp.getObjectByName('armR');
            if (cheering) {
              sp.position.y = Math.abs(Math.sin(clock * 8.5 + si)) * 0.14;
              if (armL) armL.rotation.z = -2.4 + Math.sin(clock * 12 + si) * 0.35;
              if (armR) armR.rotation.z = 2.4 - Math.sin(clock * 12 + si) * 0.35;
            } else {
              sp.position.y = Math.abs(Math.sin(clock * 3.5 + si)) * 0.02;
              if (armL) armL.rotation.z = -0.15 + Math.sin(clock * 3 + si) * 0.12;
              if (armR) armR.rotation.z = 0.15 - Math.sin(clock * 3 + si) * 0.12;
            }
          });
        } else {
          rf.sparkLight.intensity = 0;
          rf.skyFlashLight.intensity = 0;
        }
      }
