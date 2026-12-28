import * as THREE from 'three';
import { Human3DRig } from '../world/Character3DRig';

export type Dorm3DCharPreset =
  | 'player'
  | 'uncle'
  | 'tom'
  | 'vendor'
  | 'clerk'
  | 'win_moto'
  | 'noodle_chef'
  | 'police'
  | 'laundry_lady'
  | 'electrician'
  | 'student'
  | 'office_lady'
  | 'worker'
  | 'worker_yellow'
  | 'gang_maroon'
  | 'gang_denim'
  | 'gang_hoodie'
  | 'gang_plaid';

interface CharVisualSpec {
  skin: string;
  skinShade: string;
  hair: string;
  shirt: string;
  sleeve: string;
  pants: string;
  shoes: string;
  mustache?: string;
  smile?: boolean;
  stern?: boolean;
  glasses?: boolean;
  blush?: boolean;
  headgear?: 'peaked_guard' | 'peaked_police' | 'hardhat' | 'chef_cap' | 'bun' | 'bob';
  outfitStyle?: 'student_tie' | 'guard' | 'tom_jacket' | 'apron_vendor' | 'seven_clerk' | 'win_vest' | 'police' | 'noodle_apron' | 'electrician' | 'casual' | 'hoodie';
  winNumber?: string;
  backpack?: string;
}

const CHAR_SPECS: Record<Dorm3DCharPreset, CharVisualSpec> = {
  player: {
    skin: '#e6b892',
    skinShade: '#cc9970',
    hair: '#171922',
    shirt: '#eef1f6',
    sleeve: '#dde3ee',
    pants: '#1c2434',
    shoes: '#0f1219',
    outfitStyle: 'student_tie',
  },
  uncle: {
    skin: '#c9936c',
    skinShade: '#ab7650',
    hair: '#3a3f47',
    shirt: '#5a7696',
    sleeve: '#587494',
    pants: '#182236',
    shoes: '#0d1016',
    mustache: '#d8dce3',
    headgear: 'peaked_guard',
    outfitStyle: 'guard',
  },
  tom: {
    skin: '#daab85',
    skinShade: '#bf8c65',
    hair: '#141318',
    shirt: '#5a2128',
    sleeve: '#4d1c22',
    pants: '#1c1e26',
    shoes: '#241e1a',
    stern: true,
    outfitStyle: 'tom_jacket',
  },
  vendor: {
    skin: '#dba982',
    skinShade: '#be8a63',
    hair: '#1b1a20',
    shirt: '#c8687a',
    sleeve: '#bc5e70',
    pants: '#2b2d36',
    shoes: '#5a3a22',
    smile: true,
    blush: true,
    headgear: 'bun',
    outfitStyle: 'apron_vendor',
  },
  clerk: {
    skin: '#e2b38c',
    skinShade: '#c6936c',
    hair: '#14171f',
    shirt: '#eef2f6',
    sleeve: '#e2e8f0',
    pants: '#1e293b',
    shoes: '#111318',
    smile: true,
    outfitStyle: 'seven_clerk',
  },
  win_moto: {
    skin: '#c9936c',
    skinShade: '#aa7450',
    hair: '#14171f',
    shirt: '#d96b1e',
    sleeve: '#262b36',
    pants: '#1e293b',
    shoes: '#111318',
    smile: true,
    outfitStyle: 'win_vest',
    winNumber: '09',
  },
  noodle_chef: {
    skin: '#d9a47c',
    skinShade: '#bc8760',
    hair: '#181a20',
    shirt: '#f1f5f9',
    sleeve: '#e2e8f0',
    pants: '#334155',
    shoes: '#1e242e',
    smile: true,
    headgear: 'chef_cap',
    outfitStyle: 'noodle_apron',
  },
  police: {
    skin: '#c9936c',
    skinShade: '#a97450',
    hair: '#14171f',
    shirt: '#6d5b44',
    sleeve: '#65543e',
    pants: '#443728',
    shoes: '#111318',
    mustache: '#26201c',
    stern: true,
    headgear: 'peaked_police',
    outfitStyle: 'police',
  },
  laundry_lady: {
    skin: '#d8a57f',
    skinShade: '#bc8962',
    hair: '#221e20',
    shirt: '#be4b7a',
    sleeve: '#ae426e',
    pants: '#252b38',
    shoes: '#3a2b24',
    smile: true,
    blush: true,
    headgear: 'bun',
    outfitStyle: 'apron_vendor',
  },
  electrician: {
    skin: '#bd8860',
    skinShade: '#9e6c48',
    hair: '#14171f',
    shirt: '#284a7a',
    sleeve: '#23426e',
    pants: '#1e293b',
    shoes: '#1c1917',
    headgear: 'hardhat',
    outfitStyle: 'electrician',
  },
  student: {
    skin: '#e2b38c',
    skinShade: '#c7946c',
    hair: '#14171f',
    shirt: '#e8edf4',
    sleeve: '#dce3ee',
    pants: '#1e293b',
    shoes: '#111318',
    outfitStyle: 'student_tie',
    backpack: '#2563eb',
  },
  office_lady: {
    skin: '#e6b892',
    skinShade: '#ca9a74',
    hair: '#231c18',
    shirt: '#d6dde8',
    sleeve: '#cbd4e1',
    pants: '#1e293b',
    shoes: '#18181b',
    smile: true,
    blush: true,
    headgear: 'bob',
    outfitStyle: 'casual',
  },
  worker: {
    skin: '#c48f68',
    skinShade: '#a4724e',
    hair: '#181a20',
    shirt: '#4d6b47',
    sleeve: '#435e3e',
    pants: '#24292e',
    shoes: '#111318',
    outfitStyle: 'casual',
  },
  worker_yellow: {
    skin: '#c48f68',
    skinShade: '#a4724e',
    hair: '#181a20',
    shirt: '#b58d3d',
    sleeve: '#a37d32',
    pants: '#1e293b',
    shoes: '#111318',
    outfitStyle: 'casual',
  },
  gang_maroon: {
    skin: '#c9936c',
    skinShade: '#aa7450',
    hair: '#14171f',
    shirt: '#5a2128',
    sleeve: '#4c1b21',
    pants: '#161b26',
    shoes: '#111318',
    stern: true,
    outfitStyle: 'hoodie',
  },
  gang_denim: {
    skin: '#c9936c',
    skinShade: '#aa7450',
    hair: '#181a20',
    shirt: '#2a4a70',
    sleeve: '#233f60',
    pants: '#151b24',
    shoes: '#111318',
    stern: true,
    outfitStyle: 'casual',
  },
  gang_hoodie: {
    skin: '#c48f68',
    skinShade: '#a4724e',
    hair: '#14171f',
    shirt: '#334155',
    sleeve: '#293548',
    pants: '#111827',
    shoes: '#0f1219',
    stern: true,
    outfitStyle: 'hoodie',
  },
  gang_plaid: {
    skin: '#c9936c',
    skinShade: '#aa7450',
    hair: '#1e1918',
    shirt: '#7c2d12',
    sleeve: '#6b2610',
    pants: '#181e29',
    shoes: '#111318',
    stern: true,
    outfitStyle: 'casual',
  },
};

const faceTexCache = new Map<string, THREE.CanvasTexture>();
const torsoTexCache = new Map<string, THREE.CanvasTexture>();

function getFaceTexture(preset: Dorm3DCharPreset, spec: CharVisualSpec): THREE.CanvasTexture {
  const cached = faceTexCache.get(preset);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Base warm skin gradient matching SpriteFactory.ts 2.5D portraits
  const bg = ctx.createLinearGradient(0, 48, 0, 224);
  bg.addColorStop(0, spec.skin);
  bg.addColorStop(1, spec.skinShade);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Back & sides hair wrap (seam at u=0/1 = back of head, face centered at cx=128)
  ctx.fillStyle = spec.hair;
  ctx.fillRect(0, 0, 256, 86);
  ctx.fillRect(0, 80, 68, 130);
  ctx.fillRect(188, 80, 68, 130);

  // Soft hairline & bangs framing the forehead (cx=128)
  ctx.beginPath();
  ctx.moveTo(64, 90);
  ctx.quadraticCurveTo(84, 72, 108, 86);
  ctx.quadraticCurveTo(128, 76, 148, 88);
  ctx.quadraticCurveTo(172, 72, 192, 92);
  ctx.lineTo(192, 58);
  ctx.lineTo(64, 58);
  ctx.closePath();
  ctx.fill();

  // Subtle cheek blush if friendly female NPC
  if (spec.blush) {
    ctx.fillStyle = 'rgba(204, 96, 102, 0.22)';
    ctx.beginPath();
    ctx.ellipse(98, 152, 12, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(158, 152, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows (bold & readable from walking distance)
  ctx.strokeStyle = spec.hair === '#3a3f47' ? '#2c3038' : spec.hair;
  ctx.lineWidth = 6.0;
  ctx.lineCap = 'round';
  const browTilt = spec.stern ? 6 : -1;
  ctx.beginPath();
  ctx.moveTo(88, 114 - browTilt * 0.4);
  ctx.lineTo(116, 114 + browTilt * 0.6);
  ctx.moveTo(168, 114 - browTilt * 0.4);
  ctx.lineTo(140, 114 + browTilt * 0.6);
  ctx.stroke();

  // Expressive 2.5D-style eyes (crisp contrast & clear catchlight)
  [102, 154].forEach((ex) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, 134, 11.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0e1118';
    ctx.beginPath();
    ctx.ellipse(ex, 134, 7.2, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(ex - 2.4, 131, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Upper lash line
    ctx.strokeStyle = '#0e1118';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(ex, 135, 11.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  });

  // Gentle nose shadow
  ctx.strokeStyle = spec.skinShade;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(128, 136);
  ctx.lineTo(126, 152);
  ctx.lineTo(132, 154);
  ctx.stroke();

  // Mustache (Uncle Chai / Police)
  if (spec.mustache) {
    ctx.fillStyle = spec.mustache;
    ctx.beginPath();
    ctx.roundRect(108, 160, 40, 10, 4);
    ctx.fill();
  }

  // Mouth
  ctx.strokeStyle = spec.blush ? '#8c3b3e' : '#5e2f24';
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  if (spec.smile) {
    ctx.arc(128, 166, 11, 0.15 * Math.PI, 0.85 * Math.PI);
  } else if (spec.stern) {
    ctx.moveTo(116, 174);
    ctx.lineTo(140, 172);
  } else {
    ctx.moveTo(118, 172);
    ctx.quadraticCurveTo(128, 176, 138, 172);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  faceTexCache.set(preset, tex);
  return tex;
}

function getTorsoTexture(preset: Dorm3DCharPreset, spec: CharVisualSpec): THREE.CanvasTexture {
  const cached = torsoTexCache.get(preset);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, spec.shirt);
  g.addColorStop(1, spec.sleeve);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric shading on sides
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 0, 40, 256);
  ctx.fillRect(216, 0, 40, 256);

  const style = spec.outfitStyle ?? 'casual';
  // Front of torso is centered at x = 128 (u = 0.5)
  if (style === 'student_tie') {
    // Collar + navy tie + brown messenger strap
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(106, 0);
    ctx.lineTo(128, 34);
    ctx.lineTo(150, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1d273b';
    ctx.beginPath();
    ctx.moveTo(123, 18);
    ctx.lineTo(133, 18);
    ctx.lineTo(136, 152);
    ctx.lineTo(128, 168);
    ctx.lineTo(120, 152);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4e3b27';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(92, 0);
    ctx.lineTo(166, 256);
    ctx.stroke();
  } else if (style === 'guard' || style === 'police') {
    // Button placket, twin chest pockets, gold/silver badge & belt
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(126, 0, 4, 220);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(86, 56, 30, 32);
    ctx.strokeRect(140, 56, 30, 32);
    ctx.fillStyle = style === 'guard' ? '#e0b84c' : '#cbd5e1';
    ctx.beginPath();
    ctx.arc(155, 68, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#181a22';
    ctx.fillRect(0, 212, 256, 26);
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(116, 214, 24, 22);
  } else if (style === 'tom_jacket') {
    // Open maroon workshop jacket over dark inner tee
    ctx.fillStyle = '#20222b';
    ctx.fillRect(104, 0, 48, 256);
    ctx.fillStyle = '#733039';
    ctx.fillRect(98, 0, 6, 256);
    ctx.fillRect(152, 0, 6, 256);
  } else if (style === 'apron_vendor') {
    // Cream Thai market apron with red waist pocket
    ctx.fillStyle = '#ece6d6';
    ctx.fillRect(84, 52, 88, 204);
    ctx.fillStyle = '#b44242';
    ctx.fillRect(84, 146, 88, 36);
    ctx.strokeStyle = '#ece6d6';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(96, 52);
    ctx.lineTo(106, 0);
    ctx.moveTo(160, 52);
    ctx.lineTo(150, 0);
    ctx.stroke();
  } else if (style === 'noodle_apron') {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(86, 48, 84, 208);
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(96, 148, 64, 34);
  } else if (style === 'seven_clerk') {
    // Iconic 24-Seven green vest + tri-color stripe
    ctx.fillStyle = '#166534';
    ctx.fillRect(66, 0, 124, 256);
    ctx.fillStyle = '#eef2f6';
    ctx.beginPath();
    ctx.moveTo(108, 0);
    ctx.lineTo(128, 48);
    ctx.lineTo(148, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d96b1e';
    ctx.fillRect(66, 170, 124, 12);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(66, 182, 124, 12);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(66, 194, 124, 10);
  } else if (style === 'win_vest') {
    // Bright Thai orange win-moto vest with white number patch
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(108, 0, 40, 256);
    ctx.fillStyle = '#e06d1a';
    ctx.fillRect(58, 0, 56, 256);
    ctx.fillRect(142, 0, 56, 256);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(148, 56, 34, 32);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(spec.winNumber ?? '09', 165, 80);
  } else if (style === 'electrician') {
    // Reflective safety strip + tool belt
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 96, 256, 16);
    ctx.fillStyle = '#292524';
    ctx.fillRect(0, 212, 256, 28);
  } else if (style === 'hoodie') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(126, 20, 4, 236);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(118, 12);
    ctx.lineTo(118, 66);
    ctx.moveTo(138, 12);
    ctx.lineTo(138, 66);
    ctx.stroke();
  } else {
    // Clean casual shirt neckline
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.arc(128, 8, 22, 0, Math.PI);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  torsoTexCache.set(preset, tex);
  return tex;
}

/**
 * Builds a clean, well-proportioned stylized 3D human matching the 2.5D illustrated
 * faces, hair, headgear, and outfits in SpriteFactory.ts (zero bulging primitive eyes/boxes).
 */
export function createStyled3DHuman(preset: Dorm3DCharPreset): Human3DRig {
  const spec = CHAR_SPECS[preset];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: spec.sleeve, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: spec.pants, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hair, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: spec.shoes, roughness: 0.6 });
  const torsoMat = new THREE.MeshStandardMaterial({ map: getTorsoTexture(preset, spec), roughness: 0.78 });
  const faceMat = new THREE.MeshStandardMaterial({ map: getFaceTexture(preset, spec), roughness: 0.62 });

  // Smooth tapered torso (u=0.5 rotated -90 deg lands cleanly on +X front!)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.165, 0.56, 18), torsoMat);
  torso.scale.set(0.82, 1.0, 1.05);
  torso.rotation.y = -Math.PI * 0.5;
  torso.position.y = 1.04;
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Rounded shoulder cap blending seamlessly into torso
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), sleeveMat);
  shoulderCap.scale.set(0.84, 0.42, 1.12);
  shoulderCap.position.y = 1.31;
  body.add(shoulderCap);

  // Pelvis / hips transition
  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.168, 14, 10), pantsMat);
  hips.scale.set(0.84, 0.55, 1.05);
  hips.position.y = 0.77;
  body.add(hips);

  if (spec.backpack) {
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.34, 0.26),
      new THREE.MeshStandardMaterial({ color: spec.backpack, roughness: 0.75 })
    );
    pack.position.set(-0.2, 1.06, 0);
    pack.castShadow = true;
    body.add(pack);
  }

  // Smooth Neck + Stylized Painted Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.13, 12), skinMat);
  neck.position.y = 1.38;
  body.add(neck);

  const head = new THREE.Group();
  head.position.y = 1.54;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.162, 24, 18), faceMat);
  cranium.scale.set(0.92, 1.06, 0.9);
  cranium.castShadow = true;
  head.add(cranium);

  // Clean sculpted hair volume & proper headgear (no cone hats!)
  if (spec.headgear === 'peaked_guard' || spec.headgear === 'peaked_police') {
    const capCol = spec.headgear === 'peaked_guard' ? '#17253d' : '#4a3c2c';
    const capMat = new THREE.MeshStandardMaterial({ color: capCol, roughness: 0.7 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.148, 0.095, 18), capMat);
    crown.position.set(0, 0.13, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.032, 18), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45 }));
    band.position.set(0, 0.088, 0);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.014, 14, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35 }));
    visor.position.set(0.08, 0.078, 0);
    visor.rotation.z = -0.14;
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10),
      new THREE.MeshStandardMaterial({ color: '#e0b84c', metalness: 0.7, roughness: 0.3 })
    );
    badge.rotation.z = Math.PI * 0.5;
    badge.position.set(0.154, 0.125, 0);
    head.add(crown, band, visor, badge);
  } else if (spec.headgear === 'hardhat') {
    const hardMat = new THREE.MeshStandardMaterial({ color: '#c48a14', roughness: 0.35, metalness: 0.15 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.174, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), hardMat);
    dome.position.y = 0.035;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.195, 0.02, 18), hardMat);
    brim.position.set(0.02, 0.045, 0);
    head.add(dome, brim);
  } else if (spec.headgear === 'chef_cap') {
    const capMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.75 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.15, 0.075, 16), capMat);
    band.position.y = 0.11;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), capMat);
    puff.scale.set(1.0, 0.65, 1.0);
    puff.position.y = 0.165;
    head.add(band, puff);
  } else {
    // Low-profile smooth hair cap hugging the crown
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.168, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), hairMat);
    hairCrown.scale.set(0.95, 1.06, 0.94);
    hairCrown.position.set(-0.012, 0.018, 0);
    hairCrown.rotation.z = 0.14;
    head.add(hairCrown);
    if (spec.headgear === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), hairMat);
      bun.position.set(-0.15, 0.11, 0);
      head.add(bun);
    } else if (spec.headgear === 'bob') {
      const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.165, 0.18, 16, 1, false, Math.PI * 0.45, Math.PI * 1.1), hairMat);
      backHair.position.set(-0.02, -0.05, 0);
      head.add(backHair);
    }
  }
  body.add(head);

  // Smooth Jointed Arms (upper arm -> elbow pivot -> forearm + hand) for natural seated & idle poses
  const makeArm = (zOff: number) => {
    const arm = new THREE.Group();
    arm.position.set(0, 1.28, zOff);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.16, 6, 10), sleeveMat);
    upper.position.y = -0.1;
    upper.castShadow = true;
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.21, 0);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.16, 6, 10), skinMat);
    fore.position.y = -0.1;
    fore.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    hand.position.y = -0.22;
    elbow.add(fore, hand);
    arm.add(upper, elbow);
    return { arm, elbow };
  };
  const leftArm = makeArm(-0.2);
  const rightArm = makeArm(0.2);
  const armL = leftArm.arm;
  const armR = rightArm.arm;
  root.userData.elbows = [leftArm.elbow, rightArm.elbow];
  const handAnchor = new THREE.Group();
  handAnchor.position.set(0.12, -0.18, 0);
  rightArm.elbow.add(handAnchor);
  body.add(armL, armR);

  // Smooth Knee-Jointed Legs (thigh -> knee pivot -> shin + shoe) so seated NPCs bend knees naturally!
  const makeLeg = (zOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.74, zOff);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 6, 12), pantsMat);
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.24, 6, 12), pantsMat);
    shin.position.y = -0.16;
    shin.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.11, 6, 10), shoeMat);
    shoe.rotation.z = Math.PI * 0.5;
    shoe.position.set(0.038, -0.33, 0);
    knee.add(shin, shoe);
    leg.add(thigh, knee);
    return { leg, knee };
  };
  const leftLeg = makeLeg(-0.088);
  const rightLeg = makeLeg(0.088);
  const legL = leftLeg.leg;
  const legR = rightLeg.leg;
  root.userData.knees = [leftLeg.knee, rightLeg.knee];
  body.add(legL, legR);

  return { root, body, head, armL, armR, legL, legR, handAnchor };
}

export interface Player3DRig {
  human: Human3DRig;
  flashlightProp: THREE.Group;
  firstPersonArm: THREE.Group;
  fpFlashlightProp: THREE.Group;
}

export interface Prim3DRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  hairBack: THREE.Group;
  eyeLeftMat: THREE.MeshBasicMaterial;
  eyeRightMat: THREE.MeshBasicMaterial;
  screamMouth: THREE.Mesh;
  auraLight: THREE.PointLight;
}

function buildFlashlightMesh(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.024, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.7 })
  );
  body.rotation.x = Math.PI / 2;
  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.028, 0.055, 10),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.3, metalness: 0.85 })
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = 0.11;
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.03, 10),
    new THREE.MeshBasicMaterial({ color: '#fff4d2' })
  );
  lens.position.z = 0.139;
  g.add(body, bezel, lens);
  return g;
}

/** Builds the player 3D rig (3P full body + 1P viewmodel arm with 3D flashlight). */
export function create3DPlayerRig(): Player3DRig {
  const human = createStyled3DHuman('player');
  // Orient rig so +Z is forward in 3D space (Human3DRig faces +X by default)
  human.body.rotation.y = -Math.PI / 2;

  const flashlightProp = buildFlashlightMesh();
  flashlightProp.position.set(0.02, -0.02, 0.06);
  human.handAnchor.add(flashlightProp);

  // First-person subtle right forearm + hand + flashlight anchored to camera
  const firstPersonArm = new THREE.Group();
  const sleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.046, 0.22, 6, 8),
    new THREE.MeshStandardMaterial({ color: '#cfd6e2', roughness: 0.78 })
  );
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.02, 0.12);
  const hand = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#deb08a', roughness: 0.65 })
  );
  hand.position.set(0, -0.01, -0.02);
  const fpFlashlightProp = buildFlashlightMesh();
  fpFlashlightProp.scale.setScalar(0.68);
  fpFlashlightProp.rotation.y = Math.PI; // lens faces -Z (camera forward)
  fpFlashlightProp.position.set(0, 0.01, -0.06);
  firstPersonArm.add(sleeve, hand, fpFlashlightProp);

  return { human, flashlightProp, firstPersonArm, fpFlashlightProp };
}

export function create3DUncleRig(): Human3DRig {
  return createStyled3DHuman('uncle');
}

export function create3DTomRig(): Human3DRig {
  return createStyled3DHuman('tom');
}

/**
 * Builds a terrifying, uncanny 3D Thai ghost rig for Prim (Room 304 spirit)
 * with crooked neck, hollow eye sockets, blood streaks, tangled hair & clawed arms.
 */
export function create3DPrimRig(): Prim3DRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const corpseMat = new THREE.MeshStandardMaterial({ color: '#9aa4b0', roughness: 0.72, metalness: 0.02 });
  const blouseMat = new THREE.MeshStandardMaterial({ color: '#9aa2ac', roughness: 0.88 });
  const bloodMat = new THREE.MeshStandardMaterial({ color: '#580a10', roughness: 0.42 });
  const skirtMat = new THREE.MeshStandardMaterial({ color: '#0d111a', roughness: 0.92, side: THREE.DoubleSide });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#07080c', roughness: 0.95, side: THREE.DoubleSide });

  // Torso (soiled student blouse + dried blood stain across collar & chest)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.56, 12), blouseMat);
  torso.scale.set(1.0, 1.0, 0.68);
  torso.position.y = 1.08;
  torso.castShadow = true;
  const chestBlood = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), bloodMat);
  chestBlood.scale.set(0.85, 1.2, 0.32);
  chestBlood.position.set(0, 1.12, 0.1);
  body.add(torso, chestBlood);

  // Tattered pleated skirt fading down toward ankles
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.32, 0.76, 14, 1, true), skirtMat);
  skirt.scale.set(1.0, 1.0, 0.78);
  skirt.position.y = 0.52;
  skirt.castShadow = true;
  body.add(skirt);

  // Bare pale feet hovering slightly
  [-0.08, 0.08].forEach((fx) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.38, 5, 8), corpseMat);
    leg.position.set(fx, 0.25, 0);
    body.add(leg);
  });

  // Bruised neck with dark rope mark
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.16, 10), corpseMat);
  neck.position.y = 1.42;
  const ropeMark = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.014, 6, 12), bloodMat);
  ropeMark.rotation.x = Math.PI / 2;
  ropeMark.position.y = 1.41;
  body.add(neck, ropeMark);

  // Gaunt skull + hollow black sockets + pinprick glowing eyes + blood tears + screaming mouth
  const head = new THREE.Group();
  head.position.set(0, 1.59, 0.02);
  head.rotation.z = 0.24; // unsettling crooked neck tilt

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), corpseMat);
  cranium.scale.set(0.88, 1.14, 0.92);
  cranium.castShadow = true;
  head.add(cranium);

  const eyeLeftMat = new THREE.MeshBasicMaterial({ color: '#e2eefc' });
  const eyeRightMat = new THREE.MeshBasicMaterial({ color: '#e2eefc' });
  [-1, 1].forEach((side) => {
    const socket = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#06070a' })
    );
    socket.scale.set(1.0, 1.25, 0.6);
    socket.position.set(side * 0.056, 0.018, 0.13);
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.013, 8, 8),
      side < 0 ? eyeLeftMat : eyeRightMat
    );
    pupil.position.set(side * 0.056, 0.018, 0.154);

    // Blood tear streak
    const tear = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.075, 0.01), bloodMat);
    tear.position.set(side * 0.056, -0.04, 0.142);
    head.add(socket, pupil, tear);
  });

  // Twisted hollow mouth (scales open wide during chase!)
  const screamMouth = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#080305' })
  );
  screamMouth.scale.set(0.85, 0.35, 0.45);
  screamMouth.position.set(0, -0.082, 0.132);
  head.add(screamMouth);

  // Tangled wet black hair curtains framing face and cascading down back
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairTop.scale.set(0.92, 1.1, 0.96);
  hairTop.position.set(0, 0.02, -0.01);
  head.add(hairTop);

  const hairBack = new THREE.Group();
  for (let i = -3; i <= 3; i++) {
    const strand = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.85 + (Math.abs(i) % 2) * 0.18, 5), hairMat);
    strand.rotation.x = Math.PI + 0.08;
    strand.position.set(i * 0.045, -0.34, -0.11);
    hairBack.add(strand);
  }
  // Messy face-covering strands
  [-0.12, 0.12].forEach((sx) => {
    const sideLock = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.55, 5), hairMat);
    sideLock.rotation.x = Math.PI;
    sideLock.position.set(sx, -0.2, 0.06);
    hairBack.add(sideLock);
  });
  const frontWisp = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.28, 4), hairMat);
  frontWisp.rotation.x = Math.PI - 0.1;
  frontWisp.position.set(-0.03, -0.02, 0.145);
  head.add(hairBack, frontWisp);

  body.add(head);

  // Elongated pale arms with dark bruised forearms & claws
  const makeGhostArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.21, 1.32, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.24, 5, 8), corpseMat);
    upper.position.y = -0.14;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.28, 5, 8), corpseMat);
    fore.position.y = -0.4;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.05), bloodMat);
    hand.position.y = -0.58;
    arm.add(upper, fore, hand);
    return arm;
  };
  const armL = makeGhostArm(-1);
  const armR = makeGhostArm(1);
  body.add(armL, armR);

  // Eerie shadow puddle beneath feet + faint horror aura light
  const shadowPuddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 16),
    new THREE.MeshBasicMaterial({ color: '#030407', transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadowPuddle.rotation.x = -Math.PI / 2;
  shadowPuddle.position.y = 0.02;
  root.add(shadowPuddle);

  const auraLight = new THREE.PointLight('#6b1822', 0, 5.5, 1.5);
  auraLight.position.set(0, 1.45, 0.35);
  root.add(auraLight);

  return { root, body, head, armL, armR, hairBack, eyeLeftMat, eyeRightMat, screamMouth, auraLight };
}

export function animatePrim3DRig(
  rig: Prim3DRig,
  clock: number,
  chasing: boolean,
  targetPos: THREE.Vector3
): void {
  const dx = targetPos.x - rig.root.position.x;
  const dz = targetPos.z - rig.root.position.z;
  if (dx * dx + dz * dz > 0.001) {
    rig.root.rotation.y = Math.atan2(dx, dz);
  }

  // Unnatural twitching neck & floating sway
  const twitch = Math.sin(clock * 23) > 0.92 ? (Math.sin(clock * 67) * 0.22) : 0;
  rig.head.rotation.z = (chasing ? -0.18 : 0.26) + twitch;
  rig.head.rotation.x = chasing ? -0.12 : 0.08 + Math.sin(clock * 2.1) * 0.04;
  rig.body.position.y = (chasing ? 0.08 : 0.05) + Math.sin(clock * (chasing ? 9.5 : 2.3)) * 0.05;

  if (chasing) {
    rig.armL.rotation.x = -1.25 + Math.sin(clock * 12) * 0.25;
    rig.armR.rotation.x = -1.25 - Math.sin(clock * 12) * 0.25;
    rig.eyeLeftMat.color.set('#ff1e1e');
    rig.eyeRightMat.color.set('#ff1e1e');
    rig.screamMouth.scale.set(1.0, 1.55, 0.5);
    rig.auraLight.color.set('#b81828');
    rig.auraLight.intensity = 2.2 + Math.sin(clock * 11) * 0.6;
  } else {
    rig.armL.rotation.x = -0.12 + Math.sin(clock * 1.9) * 0.06;
    rig.armR.rotation.x = -0.12 - Math.sin(clock * 1.9) * 0.06;
    rig.eyeLeftMat.color.set('#dce8f8');
    rig.eyeRightMat.color.set('#dce8f8');
    rig.screamMouth.scale.set(0.85, 0.35, 0.45);
    rig.auraLight.color.set('#5a7ba8');
    rig.auraLight.intensity = 0.75;
  }
}
