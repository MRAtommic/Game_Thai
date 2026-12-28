import * as THREE from 'three';
import { createLightHaloSprite } from '../Dorm3DLightPool';

export type IsaanCharPreset =
  | 'noom'
  | 'mom'
  | 'sister'
  | 'monk'
  | 'butcher'
  | 'herbal_vendor'
  | 'fish_vendor'
  | 'yai_sai'
  | 'je_tan'
  | 'drunk'
  | 'medic'
  | 'teacher'
  | 'student'
  | 'dancer'
  | 'morlam_singer'
  | 'villager'
  | 'nang_tani';

interface IsaanCharSpec {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
  sash?: string;
  apron?: string;
  mustache?: string;
  smile?: boolean;
  stern?: boolean;
  elderly?: boolean;
  headgear?: 'bun' | 'bob' | 'bald' | 'straw_hat' | 'bandana' | 'crown' | 'long_hair';
  skirt?: boolean;
  heightScale?: number;
}

const ISAAN_SPECS: Record<IsaanCharPreset, IsaanCharSpec> = {
  noom: {
    skin: '#e0af84',
    hair: '#171920',
    shirt: '#2e4c73',
    pants: '#222834',
    shoes: '#2a221c',
    sash: '#b83c2e',
  },
  mom: {
    skin: '#d8a47c',
    hair: '#2a282c',
    shirt: '#c97e68',
    pants: '#4e2638',
    shoes: '#523420',
    headgear: 'bun',
    skirt: true,
    smile: true,
    heightScale: 0.94,
  },
  sister: {
    skin: '#e5b790',
    hair: '#16161c',
    shirt: '#eef2f6',
    pants: '#1d2d52',
    shoes: '#161820',
    headgear: 'bob',
    skirt: true,
    smile: true,
    heightScale: 0.86,
  },
  monk: {
    skin: '#d49d72',
    hair: '#d49d72',
    shirt: '#c96b18',
    pants: '#b35b10',
    shoes: '#8f582c',
    headgear: 'bald',
    sash: '#e28422',
    skirt: true,
  },
  butcher: {
    skin: '#cc9268',
    hair: '#1b1a20',
    shirt: '#dce2e8',
    pants: '#2a2d36',
    shoes: '#1a1c22',
    apron: '#8d2424',
    mustache: '#242020',
    stern: true,
    heightScale: 1.04,
  },
  herbal_vendor: {
    skin: '#c48d65',
    hair: '#6e7278',
    shirt: '#2c4a38',
    pants: '#2d2620',
    shoes: '#4a3220',
    headgear: 'straw_hat',
    mustache: '#b6bac2',
    elderly: true,
  },
  fish_vendor: {
    skin: '#d6a078',
    hair: '#1d1c22',
    shirt: '#3b7a8c',
    pants: '#3a2c4a',
    shoes: '#4e3522',
    headgear: 'bun',
    apron: '#264f5c',
    skirt: true,
    smile: true,
    heightScale: 0.95,
  },
  yai_sai: {
    skin: '#b89476',
    hair: '#a6a8ad',
    shirt: '#32302d',
    pants: '#1f1d1b',
    shoes: '#241e18',
    headgear: 'bun',
    skirt: true,
    elderly: true,
    stern: true,
    heightScale: 0.89,
  },
  je_tan: {
    skin: '#dfae86',
    hair: '#221c22',
    shirt: '#c85a74',
    pants: '#3b2434',
    shoes: '#523424',
    headgear: 'bob',
    apron: '#e8c454',
    skirt: true,
    smile: true,
    heightScale: 0.95,
  },
  drunk: {
    skin: '#c48762',
    hair: '#262426',
    shirt: '#7a6f5c',
    pants: '#2e343d',
    shoes: '#36261a',
    sash: '#9c362e',
    mustache: '#363230',
  },
  medic: {
    skin: '#e2b690',
    hair: '#1a1c22',
    shirt: '#edf2f6',
    pants: '#213a54',
    shoes: '#1a1e26',
    headgear: 'bob',
    smile: true,
    heightScale: 0.96,
  },
  teacher: {
    skin: '#d8a67e',
    hair: '#222026',
    shirt: '#b69c6d',
    pants: '#5c4d34',
    shoes: '#241c14',
    headgear: 'bun',
    skirt: true,
    smile: true,
    heightScale: 0.96,
  },
  student: {
    skin: '#e2b48d',
    hair: '#17181f',
    shirt: '#f0f3f7',
    pants: '#2c221c',
    shoes: '#1c1816',
    headgear: 'bob',
    heightScale: 0.72,
  },
  dancer: {
    skin: '#e4b68f',
    hair: '#181820',
    shirt: '#d63e6c',
    pants: '#e8b638',
    shoes: '#b83248',
    headgear: 'crown',
    skirt: true,
    smile: true,
    heightScale: 0.95,
  },
  morlam_singer: {
    skin: '#e2b38c',
    hair: '#181820',
    shirt: '#c92e4e',
    pants: '#f0c442',
    shoes: '#2a1c24',
    sash: '#f2d06b',
    headgear: 'crown',
    smile: true,
    heightScale: 1.0,
  },
  villager: {
    skin: '#cf9870',
    hair: '#201f24',
    shirt: '#4c6e58',
    pants: '#2d323b',
    shoes: '#3d2a1c',
    sash: '#b84b36',
  },
  nang_tani: {
    skin: '#b7c8b8',
    hair: '#0c100e',
    shirt: '#2e6b3e',
    pants: '#1c4428',
    shoes: '#142a1b',
    sash: '#5ca864',
    headgear: 'long_hair',
    skirt: true,
    heightScale: 0.98,
  },
};

export interface ArticulatedIsaanRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  isSeated: boolean;
}

const faceTexCache = new Map<string, THREE.CanvasTexture>();
const torsoTexCache = new Map<string, THREE.CanvasTexture>();

function buildFaceTexture(spec: IsaanCharSpec, key: string): THREE.CanvasTexture {
  const existing = faceTexCache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = spec.skin;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheek shading
  ctx.fillStyle = 'rgba(130,68,45,0.16)';
  ctx.fillRect(0, 178, 256, 78);

  // Forehead hair fringe (unless bald monk)
  if (spec.headgear !== 'bald') {
    ctx.fillStyle = spec.hair;
    ctx.fillRect(0, 0, 256, 62);
    ctx.beginPath();
    ctx.moveTo(0, 58);
    ctx.quadraticCurveTo(64, 82, 128, 60);
    ctx.quadraticCurveTo(192, 82, 256, 58);
    ctx.lineTo(256, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Eyebrows
  ctx.fillStyle = spec.elderly ? '#6b6a6e' : '#1b1818';
  ctx.save();
  if (spec.stern) {
    ctx.fillRect(62, 102, 42, 7);
    ctx.fillRect(152, 102, 42, 7);
  } else {
    ctx.fillRect(62, 98, 42, 6);
    ctx.fillRect(152, 98, 42, 6);
  }
  ctx.restore();

  // Crisp 2.5D-style expressive eyes (no bulging primitives!)
  for (const ex of [84, 172]) {
    ctx.fillStyle = '#f8f7f3';
    ctx.beginPath();
    ctx.ellipse(ex, 126, 17, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = key === 'nang_tani' ? '#12291a' : '#1a1514';
    ctx.beginPath();
    ctx.arc(ex, 127, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 3, 123, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft nose bridge
  ctx.fillStyle = 'rgba(110,64,42,0.34)';
  ctx.fillRect(123, 134, 10, 26);

  // Mustache
  if (spec.mustache) {
    ctx.fillStyle = spec.mustache;
    ctx.beginPath();
    ctx.ellipse(128, 172, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth
  ctx.strokeStyle = '#6c342b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (spec.smile) {
    ctx.arc(128, 176, 22, 0.15 * Math.PI, 0.85 * Math.PI);
  } else if (spec.stern) {
    ctx.moveTo(106, 188);
    ctx.lineTo(150, 186);
  } else {
    ctx.moveTo(108, 184);
    ctx.quadraticCurveTo(128, 192, 148, 184);
  }
  ctx.stroke();

  // Elderly wrinkles
  if (spec.elderly) {
    ctx.strokeStyle = 'rgba(92,58,38,0.34)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(58, 152);
    ctx.lineTo(74, 166);
    ctx.moveTo(198, 152);
    ctx.lineTo(182, 166);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceTexCache.set(key, tex);
  return tex;
}

function buildTorsoTexture(spec: IsaanCharSpec, key: string): THREE.CanvasTexture {
  const existing = torsoTexCache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = spec.shirt;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric weave
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Collar / neckline
  ctx.fillStyle = spec.skin;
  ctx.beginPath();
  ctx.moveTo(96, 0);
  ctx.lineTo(128, 36);
  ctx.lineTo(160, 0);
  ctx.closePath();
  ctx.fill();

  // Traditional Isaan Pha Khao Ma diagonal sash or Monk robe fold
  if (spec.sash) {
    ctx.save();
    ctx.strokeStyle = spec.sash;
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(234, 256);
    ctx.stroke();
    // Plaid lines on Pha Khao Ma
    if (key !== 'monk') {
      ctx.strokeStyle = 'rgba(255,244,214,0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(226, 256);
      ctx.moveTo(30, 0);
      ctx.lineTo(242, 256);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Market vendor apron
  if (spec.apron) {
    ctx.fillStyle = spec.apron;
    ctx.fillRect(46, 56, 164, 200);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(72, 134, 112, 46);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  torsoTexCache.set(key, tex);
  return tex;
}

/**
 * Builds an articulated 3D Thai-Isaan human rig matching 2.5D sprites,
 * with knee & elbow joints for natural standing, walking, dancing, pedaling & seated poses.
 */
export function createIsaan3DHuman(preset: IsaanCharPreset, shirtOverride?: string): ArticulatedIsaanRig {
  const baseSpec = ISAAN_SPECS[preset];
  const spec: IsaanCharSpec = shirtOverride ? { ...baseSpec, shirt: shirtOverride } : baseSpec;
  const cacheKey = shirtOverride ? `${preset}_${shirtOverride}` : preset;

  const root = new THREE.Group();
  const hScale = spec.heightScale ?? 1.0;
  root.scale.setScalar(hScale);

  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hair, roughness: 0.78 });
  const shirtMat = new THREE.MeshStandardMaterial({ map: buildTorsoTexture(spec, cacheKey), roughness: 0.82 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: spec.shirt, roughness: 0.82 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: spec.pants, roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: spec.shoes, roughness: 0.72 });

  // Torso (hips at Y = 0.86)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirtMat);
  torso.position.set(0, 1.14, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Pelvis / Thai Pha Sin skirt hem if skirted
  if (spec.skirt) {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.58, 10), pantsMat);
    skirt.position.set(0, 0.62, 0);
    skirt.castShadow = true;
    body.add(skirt);
  } else {
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.23), pantsMat);
    hips.position.set(0, 0.84, 0);
    hips.castShadow = true;
    body.add(hips);
  }

  // Head + painted 2.5D-matched face
  const head = new THREE.Group();
  head.position.set(0, 1.46, 0);
  body.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 8), skinMat);
  neck.position.set(0, 0.03, 0);
  head.add(neck);

  const faceTex = buildFaceTexture(spec, cacheKey);
  const headMats = [
    skinMat,
    skinMat,
    spec.headgear === 'bald' ? skinMat : hairMat,
    skinMat,
    new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.66 }),
    spec.headgear === 'bald' ? skinMat : hairMat,
  ];
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.29, 0.27), headMats);
  skull.position.set(0, 0.19, 0);
  skull.castShadow = true;
  head.add(skull);

  // Headgear / Hair silhouette
  if (spec.headgear === 'bun') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), hairMat);
    bun.position.set(0, 0.26, -0.17);
    head.add(bun);
  } else if (spec.headgear === 'bob') {
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.26, 0.14), hairMat);
    backHair.position.set(0, 0.14, -0.09);
    head.add(backHair);
  } else if (spec.headgear === 'long_hair') {
    const longHair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.68, 0.12), hairMat);
    longHair.position.set(0, -0.06, -0.11);
    head.add(longHair);
  } else if (spec.headgear === 'straw_hat') {
    const hatMat = new THREE.MeshStandardMaterial({ color: '#c4a464', roughness: 0.9 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.39, 0.04, 14), hatMat);
    brim.position.set(0, 0.33, 0);
    head.add(brim);
    const dome = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 12), hatMat);
    dome.position.set(0, 0.43, 0);
    head.add(dome);
  } else if (spec.headgear === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f0c442',
      emissive: '#6e4e10',
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.3,
    });
    const tiara = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), goldMat);
    tiara.position.set(0, 0.42, 0);
    head.add(tiara);
  } else if (spec.headgear !== 'bald') {
    const hairCap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.29), hairMat);
    hairCap.position.set(0, 0.32, -0.01);
    head.add(hairCap);
  }

  // Articulated Arms (Shoulder -> Elbow)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.27, 1.37, 0);
    body.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.28, 8), sleeveMat);
    upper.position.set(0, -0.14, 0);
    upper.castShadow = true;
    shoulder.add(upper);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.28, 0);
    shoulder.add(forearm);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.26, 8), skinMat);
    lower.position.set(0, -0.13, 0);
    lower.castShadow = true;
    forearm.add(lower);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
    hand.position.set(0, -0.27, 0);
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const lArm = buildArm(-1);
  const rArm = buildArm(1);

  // Articulated Legs (Hip -> Knee -> Foot)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.82, 0);
    body.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.4, 8), pantsMat);
    thigh.position.set(0, -0.2, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.4, 0);
    hip.add(shin);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.38, 8), spec.skirt ? skinMat : pantsMat);
    calf.position.set(0, -0.19, 0);
    calf.castShadow = true;
    shin.add(calf);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.2), shoeMat);
    foot.position.set(0, -0.39, 0.045);
    foot.castShadow = true;
    shin.add(foot);

    return { hip, shin };
  };

  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  return {
    root,
    body,
    head,
    leftArm: lArm.shoulder,
    leftForearm: lArm.forearm,
    rightArm: rArm.shoulder,
    rightForearm: rArm.forearm,
    leftLeg: lLeg.hip,
    leftShin: lLeg.shin,
    rightLeg: rLeg.hip,
    rightShin: rLeg.shin,
    isSeated: false,
  };
}

/** Poses an articulated Isaan NPC naturally in a seated posture (bent knees, grounded feet, relaxed arms). */
export function poseIsaanHumanSeated(rig: ArticulatedIsaanRig, seatHeightOffset = -0.38): void {
  rig.isSeated = true;
  rig.body.position.y = seatHeightOffset;
  // Thighs forward (~82 deg) & shins bent downward (~78 deg) so feet rest naturally on floor/footrest
  rig.leftLeg.rotation.set(-1.42, 0.08, 0);
  rig.rightLeg.rotation.set(-1.42, -0.08, 0);
  rig.leftShin.rotation.set(1.36, 0, 0);
  rig.rightShin.rotation.set(1.36, 0, 0);
  // Relaxed arms resting near lap
  rig.leftArm.rotation.set(-0.36, 0, 0.08);
  rig.rightArm.rotation.set(-0.36, 0, -0.08);
  rig.leftForearm.rotation.set(-0.55, 0, 0);
  rig.rightForearm.rotation.set(-0.55, 0, 0);
}

/** Smoothly animates standing, walking, dancing, seated idle, or pedaling poses. */
export function animateIsaanHuman(
  rig: ArticulatedIsaanRig,
  clock: number,
  mode: 'idle' | 'walk' | 'dance' | 'seated' | 'pedal',
  phaseOffset = 0
): void {
  const t = clock + phaseOffset;
  if (mode === 'seated') {
    rig.head.rotation.y = Math.sin(t * 0.9) * 0.14;
    rig.head.rotation.x = Math.sin(t * 0.5) * 0.05;
    rig.body.rotation.x = 0.04 + Math.sin(t * 1.1) * 0.015;
    return;
  }
  if (mode === 'pedal') {
    rig.body.position.y = -0.06;
    rig.body.rotation.x = 0.22;
    const p = t * 9.5;
    rig.leftLeg.rotation.x = -1.15 + Math.sin(p) * 0.42;
    rig.leftShin.rotation.x = 1.12 - Math.cos(p) * 0.35;
    rig.rightLeg.rotation.x = -1.15 - Math.sin(p) * 0.42;
    rig.rightShin.rotation.x = 1.12 + Math.cos(p) * 0.35;
    rig.leftArm.rotation.set(-0.85, 0, 0.1);
    rig.rightArm.rotation.set(-0.85, 0, -0.1);
    rig.leftForearm.rotation.set(-0.28, 0, 0);
    rig.rightForearm.rotation.set(-0.28, 0, 0);
    return;
  }
  rig.body.position.y = 0;
  rig.body.rotation.x = 0;
  if (mode === 'walk') {
    const s = Math.sin(t * 6.8);
    rig.leftLeg.rotation.x = s * 0.52;
    rig.rightLeg.rotation.x = -s * 0.52;
    rig.leftShin.rotation.x = Math.max(0, -s * 0.48);
    rig.rightShin.rotation.x = Math.max(0, s * 0.48);
    rig.leftArm.rotation.x = -s * 0.44;
    rig.rightArm.rotation.x = s * 0.44;
    rig.leftForearm.rotation.x = -0.24;
    rig.rightForearm.rotation.x = -0.24;
    rig.body.position.y = Math.abs(Math.cos(t * 6.8)) * 0.035;
  } else if (mode === 'dance') {
    const beat = t * 5.4;
    rig.body.position.y = Math.abs(Math.sin(beat)) * 0.08;
    rig.body.rotation.y = Math.sin(beat * 0.5) * 0.25;
    rig.leftArm.rotation.set(-1.35 + Math.sin(beat) * 0.32, 0, 0.45);
    rig.rightArm.rotation.set(-1.35 - Math.sin(beat) * 0.32, 0, -0.45);
    rig.leftForearm.rotation.set(-0.55 + Math.cos(beat) * 0.28, 0, 0);
    rig.rightForearm.rotation.set(-0.55 - Math.cos(beat) * 0.28, 0, 0);
    rig.leftLeg.rotation.x = Math.sin(beat) * 0.22;
    rig.rightLeg.rotation.x = -Math.sin(beat) * 0.22;
    rig.leftShin.rotation.x = 0.14;
    rig.rightShin.rotation.x = 0.14;
  } else {
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    rig.leftShin.rotation.set(0, 0, 0);
    rig.rightShin.rotation.set(0, 0, 0);
    rig.leftArm.rotation.set(Math.sin(t * 1.4) * 0.05, 0, 0.06);
    rig.rightArm.rotation.set(-Math.sin(t * 1.4) * 0.05, 0, -0.06);
    rig.leftForearm.rotation.set(-0.12, 0, 0);
    rig.rightForearm.rotation.set(-0.12, 0, 0);
    rig.head.rotation.y = Math.sin(t * 0.85) * 0.15;
  }
}

/* ============================================================================
 * 3D KRASUE HORROR BOSS RIG (Floating Head + Glowing Pulsing Organs/Entrails)
 * ============================================================================ */

export interface Krasue3DRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  heartMesh: THREE.Mesh;
  entrailSegments: THREE.Mesh[];
  hairStrands: THREE.Mesh[];
  auraLight: THREE.PointLight;
  halo: THREE.Sprite;
  organMat: THREE.MeshStandardMaterial;
}

function makeKrasueFaceTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9ea894';
  ctx.fillRect(0, 0, 256, 256);

  // Sunken dark eye sockets
  for (const ex of [82, 174]) {
    const g = ctx.createRadialGradient(ex, 118, 4, ex, 118, 34);
    g.addColorStop(0, '#0a0d0a');
    g.addColorStop(0.55, '#252e23');
    g.addColorStop(1, 'rgba(158,168,148,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, 118, 34, 0, Math.PI * 2);
    ctx.fill();

    // Glowing eerie pupils
    ctx.fillStyle = '#e8ff9c';
    ctx.beginPath();
    ctx.arc(ex, 118, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hollow nose shadow
  ctx.fillStyle = '#383d32';
  ctx.beginPath();
  ctx.moveTo(128, 132);
  ctx.lineTo(118, 162);
  ctx.lineTo(138, 162);
  ctx.closePath();
  ctx.fill();

  // Wide blood-stained grin
  ctx.fillStyle = '#4c0d10';
  ctx.beginPath();
  ctx.ellipse(128, 192, 44, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8b1418';
  ctx.fillRect(102, 202, 10, 38);
  ctx.fillRect(136, 204, 8, 44);

  // Tangled wet hairline
  ctx.fillStyle = '#0c0d10';
  ctx.fillRect(0, 0, 256, 54);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function create3DKrasueRig(): Krasue3DRig {
  const root = new THREE.Group();
  const headGroup = new THREE.Group();
  root.add(headGroup);

  const paleMat = new THREE.MeshStandardMaterial({
    color: '#9aa894',
    emissive: '#1e301c',
    emissiveIntensity: 0.45,
    roughness: 0.52,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: makeKrasueFaceTex(),
    emissive: '#22361c',
    emissiveIntensity: 0.55,
    roughness: 0.5,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#0c0e11', roughness: 0.85 });

  const skull = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.42, 0.36),
    [paleMat, paleMat, hairMat, paleMat, faceMat, hairMat]
  );
  headGroup.add(skull);

  // Streaming tangled hair strands
  const hairStrands: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const strand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.82, 0.05), hairMat);
    strand.position.set(Math.sin(a) * 0.21, -0.22, Math.cos(a) * 0.19 - 0.06);
    headGroup.add(strand);
    hairStrands.push(strand);
  }

  // Glowing pulsing organs (Heart, Lungs, Entrails)
  const organMat = new THREE.MeshStandardMaterial({
    color: '#b8282c',
    emissive: '#4cff6e',
    emissiveIntensity: 1.35,
    roughness: 0.28,
  });
  const lungMat = new THREE.MeshStandardMaterial({
    color: '#8f2430',
    emissive: '#34d85e',
    emissiveIntensity: 0.95,
    roughness: 0.34,
  });

  // Severed neck spine
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.26, 8), organMat);
  neck.position.set(0, -0.3, 0);
  headGroup.add(neck);

  // Pulsing heart
  const heartMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), organMat);
  heartMesh.position.set(0.03, -0.52, 0.06);
  headGroup.add(heartMesh);

  // Two lungs
  for (const sx of [-0.14, 0.14]) {
    const lung = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), lungMat);
    lung.scale.set(0.85, 1.35, 0.8);
    lung.position.set(sx, -0.5, -0.04);
    headGroup.add(lung);
  }

  // Trailing glowing intestine segments
  const entrailSegments: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const r = Math.max(0.025, 0.065 - i * 0.003);
    const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), i % 2 === 0 ? organMat : lungMat);
    seg.position.set(Math.sin(i * 0.8) * 0.08, -0.68 - i * 0.085, Math.cos(i * 0.7) * 0.06);
    headGroup.add(seg);
    entrailSegments.push(seg);
  }

  // Dynamic eerie green-red aura PointLight + additive glow halo
  const auraLight = new THREE.PointLight('#5cff7a', 3.4, 16, 1.5);
  auraLight.position.set(0, -0.55, 0.15);
  headGroup.add(auraLight);

  const halo = createLightHaloSprite('#68ff84', 2.4, 0.56);
  halo.position.set(0, -0.52, 0.05);
  headGroup.add(halo);

  return {
    root,
    headGroup,
    heartMesh,
    entrailSegments,
    hairStrands,
    auraLight,
    halo,
    organMat,
  };
}

export function animate3DKrasue(rig: Krasue3DRig, clock: number, recoilFlash = 0): void {
  const pulse = 0.5 + 0.5 * Math.sin(clock * 7.2);
  rig.headGroup.position.y = Math.sin(clock * 2.6) * 0.18;
  rig.headGroup.rotation.z = Math.sin(clock * 1.9) * 0.09;

  const hs = 1.0 + pulse * 0.22;
  rig.heartMesh.scale.set(hs, hs * 1.15, hs);

  for (let i = 0; i < rig.entrailSegments.length; i++) {
    const seg = rig.entrailSegments[i];
    const lag = i * 0.45;
    seg.position.x = Math.sin(clock * 4.4 - lag) * (0.06 + i * 0.015);
    seg.position.z = Math.cos(clock * 3.6 - lag) * (0.05 + i * 0.012);
  }
  for (let i = 0; i < rig.hairStrands.length; i++) {
    const s = rig.hairStrands[i];
    s.rotation.x = 0.12 + Math.sin(clock * 3.4 + i) * 0.14;
    s.rotation.z = Math.cos(clock * 2.8 + i) * 0.1;
  }

  if (recoilFlash > 0) {
    rig.organMat.emissive.set('#fff3c4');
    rig.organMat.emissiveIntensity = 2.6;
    rig.auraLight.color.set('#fff0b5');
    rig.auraLight.intensity = 5.5;
  } else {
    rig.organMat.emissive.set(pulse > 0.55 ? '#5cff78' : '#ff3c46');
    rig.organMat.emissiveIntensity = 1.0 + pulse * 0.85;
    rig.auraLight.color.set(pulse > 0.5 ? '#5cff7a' : '#ff5258');
    rig.auraLight.intensity = 2.8 + pulse * 1.8;
  }
  (rig.halo.material as THREE.SpriteMaterial).opacity = 0.36 + pulse * 0.3;
}

/* ============================================================================
 * 3D RIDEABLE VILLAGE BICYCLE RIG (Positive-scale forward +Z standard!)
 * ============================================================================ */

export interface Bicycle3DRig {
  root: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  handlebar: THREE.Group;
}

export function create3DBicycleRig(frameColor = '#2d6e54'): Bicycle3DRig {
  const root = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, metalness: 0.45, roughness: 0.42 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cfd6de', metalness: 0.78, roughness: 0.25 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.88 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.8 });
  const basketMat = new THREE.MeshStandardMaterial({ color: '#b48a54', roughness: 0.88 });

  const makeWheel = () => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 18), tireMat);
    tire.rotation.y = Math.PI * 0.5;
    tire.castShadow = true;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 6, 16), chromeMat);
    rim.rotation.y = Math.PI * 0.5;
    wg.add(rim);
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 4), chromeMat);
      spoke.rotation.x = (s / 4) * Math.PI;
      wg.add(spoke);
    }
    return wg;
  };

  // Positive +Z is forward!
  const rearWheel = makeWheel();
  rearWheel.position.set(0, 0.34, -0.56);
  root.add(rearWheel);

  const frontWheel = makeWheel();
  frontWheel.position.set(0, 0.34, 0.56);
  root.add(frontWheel);

  // Frame tubes
  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.86, 8), frameMat);
  downTube.position.set(0, 0.62, 0.04);
  downTube.rotation.x = 1.08;
  root.add(downTube);

  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.52, 8), frameMat);
  seatTube.position.set(0, 0.56, -0.18);
  seatTube.rotation.x = -0.18;
  root.add(seatTube);

  const rearStay = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 6), frameMat);
  rearStay.position.set(0, 0.5, -0.38);
  rearStay.rotation.x = 0.72;
  root.add(rearStay);

  // Saddle & rear carrier seated accurately under rider's hips
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.26), seatMat);
  saddle.position.set(0, 0.8, -0.18);
  root.add(saddle);

  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.4), chromeMat);
  rack.position.set(0, 0.68, -0.56);
  root.add(rack);

  // Steering column + handlebar + front wicker basket
  const handlebar = new THREE.Group();
  handlebar.position.set(0, 0.96, 0.44);
  root.add(handlebar);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 8), chromeMat);
  stem.position.set(0, -0.24, 0.05);
  stem.rotation.x = -0.18;
  handlebar.add(stem);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 8), chromeMat);
  bar.rotation.z = Math.PI * 0.5;
  handlebar.add(bar);

  for (const sx of [-0.28, 0.28]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.12, 8), tireMat);
    grip.rotation.z = Math.PI * 0.5;
    grip.position.set(sx, 0, 0);
    handlebar.add(grip);
  }

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), chromeMat);
  bell.position.set(0.14, 0.035, 0);
  handlebar.add(bell);

  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), basketMat);
  basket.position.set(0, -0.12, 0.18);
  basket.castShadow = true;
  handlebar.add(basket);

  return { root, frontWheel, rearWheel, handlebar };
}
