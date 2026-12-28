import * as THREE from 'three';
import { createLightHaloSprite } from '../Dorm3DLightPool';
import {
  animateIsaanHuman,
  ArticulatedIsaanRig,
  createIsaan3DHuman,
  poseIsaanHumanSeated,
} from './Isaan3DCharacters';
import {
  ISAAN3D_LANE_EAST_Z,
  ISAAN3D_LANE_WEST_Z,
  ISAAN3D_MAX_X,
  ISAAN3D_MIN_X,
} from './Isaan3DShared';

interface TrafficVehicle {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  x: number;
  z: number;
  dir: 1 | -1;
  speed: number;
  headlightHalos: THREE.Sprite[];
}

export interface Isaan3DLifeRefs {
  group: THREE.Group;
  rotHaeGroup: THREE.Group;
  rotHaeX: number;
  rotHaeDancers: ArticulatedIsaanRig[];
  vehicles: TrafficVehicle[];
  buffaloGroup: THREE.Group;
  buffaloHead: THREE.Group;
  herderRig: ArticulatedIsaanRig;
  chickens: THREE.Group[];
  fishermanRig: ArticulatedIsaanRig;
  morningMonk: ArticulatedIsaanRig;
  fireflies: THREE.Sprite[];
  fireflySeeds: { x: number; y: number; z: number; phase: number }[];
}

/**
 * Builds a positive-scale 3D vehicle facing +X (headlights at +X, taillights at -X).
 * Direction is controlled strictly via `rotation.y = dir === 1 ? 0 : Math.PI` — never negative scale!
 */
function buildIsaanVehicle(
  kind: 'songthaew' | 'pickup' | 'saleng' | 'moto',
  bodyColor: string
): { root: THREE.Group; wheels: THREE.Mesh[]; headlightHalos: THREE.Sprite[] } {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const headlightHalos: THREE.Sprite[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.25 });
  const cabGlassMat = new THREE.MeshStandardMaterial({ color: '#1b2634', roughness: 0.2, metalness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#181a1f', roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#c4cbd4', metalness: 0.6, roughness: 0.3 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#fff8d4', emissive: '#ffeb9c', emissiveIntensity: 1.8 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#ff3434', emissive: '#e61e1e', emissiveIntensity: 1.4 });

  const addWheel = (wx: number, wz: number, r = 0.36) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.22, 12), tireMat);
    w.rotation.x = Math.PI * 0.5;
    w.position.set(wx, r, wz);
    w.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, 0.24, 8), rimMat);
    w.add(hub);
    root.add(w);
    wheels.push(w);
  };

  if (kind === 'songthaew' || kind === 'pickup') {
    // Cab (+X front)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.68, 1.72), bodyMat);
    hood.position.set(1.55, 0.72, 0);
    hood.castShadow = true;
    root.add(hood);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 1.72), bodyMat);
    cab.position.set(0.45, 1.15, 0);
    cab.castShadow = true;
    root.add(cab);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 1.54), cabGlassMat);
    windshield.position.set(1.12, 1.38, 0);
    windshield.rotation.z = -0.22;
    root.add(windshield);

    // Rear bed (-X)
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.55, 1.78), bodyMat);
    bed.position.set(-1.35, 0.72, 0);
    bed.castShadow = true;
    root.add(bed);

    if (kind === 'songthaew') {
      // Songthaew canopy & two benches with 4 naturally seated passengers
      const canopyMat = new THREE.MeshStandardMaterial({ color: '#1b3e6e', roughness: 0.65 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.12, 1.84), canopyMat);
      canopy.position.set(-1.35, 2.02, 0);
      root.add(canopy);
      for (const px of [-2.45, -0.3]) {
        for (const pz of [-0.84, 0.84]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 6), rimMat);
          post.position.set(px, 1.48, pz);
          root.add(post);
        }
      }
      // 4 seated passengers facing inward across the aisle (bent knees!)
      const paxColors = ['#c9564c', '#4a7a62', '#d49a3a', '#6b528c'];
      for (let i = 0; i < 4; i++) {
        const side = i < 2 ? -1 : 1;
        const px = -1.85 + (i % 2) * 1.0;
        const pax = createIsaan3DHuman('villager', paxColors[i]);
        pax.root.position.set(px, 1.05, side * 0.62);
        pax.root.rotation.y = side < 0 ? 0 : Math.PI;
        poseIsaanHumanSeated(pax, -0.34);
        root.add(pax.root);
      }
    }

    addWheel(1.4, -0.86);
    addWheel(1.4, 0.86);
    addWheel(-1.45, -0.86);
    addWheel(-1.45, 0.86);

    for (const hz of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.26), headMat);
      hl.position.set(2.12, 0.78, hz);
      root.add(hl);
      const halo = createLightHaloSprite('#fff0b5', 1.15, 0.45);
      halo.position.set(2.26, 0.78, hz);
      root.add(halo);
      headlightHalos.push(halo);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.24), tailMat);
      tl.position.set(-2.54, 0.78, hz);
      root.add(tl);
    }
  } else {
    // Motorbike or Saleng ice-cream sidecar (front = +X)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.36), bodyMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = true;
    root.add(chassis);
    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 0.44), bodyMat);
    frontShield.position.set(0.58, 0.84, 0);
    root.add(frontShield);
    addWheel(0.68, 0, 0.28);
    addWheel(-0.68, 0, 0.28);

    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), headMat);
    hl.position.set(0.75, 0.96, 0);
    root.add(hl);
    const halo = createLightHaloSprite('#fff0b5', 0.85, 0.42);
    halo.position.set(0.88, 0.96, 0);
    root.add(halo);
    headlightHalos.push(halo);

    // Rider seated naturally on bike
    const rider = createIsaan3DHuman('villager', kind === 'saleng' ? '#3a7a8c' : '#5e4b3c');
    rider.root.position.set(-0.18, 0.82, 0);
    rider.root.rotation.y = Math.PI * 0.5;
    poseIsaanHumanSeated(rider, -0.34);
    root.add(rider.root);

    if (kind === 'saleng') {
      // Sidecar ice-cream freezer box with umbrella
      const sidecar = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.68, 0.82),
        new THREE.MeshStandardMaterial({ color: '#e6f0f5', roughness: 0.4 })
      );
      sidecar.position.set(0.05, 0.62, 0.88);
      root.add(sidecar);
      addWheel(0.05, 1.32, 0.26);
      const umb = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 0.35, 8),
        new THREE.MeshStandardMaterial({ color: '#d94258', roughness: 0.7 })
      );
      umb.position.set(0.05, 1.85, 0.88);
      root.add(umb);
    }
  }

  return { root, wheels, headlightHalos };
}

export function buildIsaan3DLifeAndTraffic(scene: THREE.Scene): Isaan3DLifeRefs {
  const group = new THREE.Group();
  scene.add(group);

  // 1. Rot Hae Speaker Parade Truck + 6 Dancers (travels slowly along Eastbound lane in festive/uneasy mood)
  const rotHaeGroup = new THREE.Group();
  rotHaeGroup.position.set(-48.0, 0, ISAAN3D_LANE_EAST_Z);
  group.add(rotHaeGroup);

  const truck = buildIsaanVehicle('pickup', '#c92e3a');
  rotHaeGroup.add(truck.root);

  // Giant speaker wall on truck bed
  const spkMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.7 });
  const coneMat = new THREE.MeshStandardMaterial({ color: '#d4a644', roughness: 0.45 });
  const speakerTower = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 1.72), spkMat);
  speakerTower.position.set(-1.35, 2.05, 0);
  rotHaeGroup.add(speakerTower);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      for (const sz of [-0.88, 0.88]) {
        const woofer = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12), coneMat);
        woofer.rotation.x = Math.PI * 0.5;
        woofer.position.set(-1.95 + c * 1.15, 1.55 + r * 0.95, sz);
        rotHaeGroup.add(woofer);
      }
    }
  }
  const rotHaeDancers: ArticulatedIsaanRig[] = [];
  for (let i = 0; i < 6; i++) {
    const d = createIsaan3DHuman(i % 2 === 0 ? 'dancer' : 'villager', i % 2 === 0 ? undefined : '#e07a38');
    d.root.position.set(-3.6 - (i % 3) * 1.45, 0, i < 3 ? -1.15 : 1.15);
    d.root.rotation.y = Math.PI * 0.5;
    rotHaeGroup.add(d.root);
    rotHaeDancers.push(d);
  }

  // 2. Rural Road Traffic (Songthaew, Pickups, Motorbikes, Saleng Ice-Cream Bike)
  const vehicles: TrafficVehicle[] = [];
  const specs: { kind: 'songthaew' | 'pickup' | 'saleng' | 'moto'; color: string; x: number; dir: 1 | -1; speed: number }[] = [
    { kind: 'songthaew', color: '#24588c', x: -65, dir: 1, speed: 5.4 },
    { kind: 'pickup', color: '#8c949c', x: 35, dir: -1, speed: 6.8 },
    { kind: 'saleng', color: '#2b7a5e', x: -12, dir: 1, speed: 3.4 },
    { kind: 'moto', color: '#b82e2e', x: 88, dir: -1, speed: 6.2 },
    { kind: 'songthaew', color: '#9c2c24', x: 112, dir: -1, speed: 5.0 },
  ];
  for (const s of specs) {
    const built = buildIsaanVehicle(s.kind, s.color);
    const z = s.dir === 1 ? ISAAN3D_LANE_EAST_Z : ISAAN3D_LANE_WEST_Z;
    built.root.position.set(s.x, 0, z);
    // Positive scale + rotation.y guarantees forward-facing travel!
    built.root.rotation.y = s.dir === 1 ? 0 : Math.PI;
    group.add(built.root);
    vehicles.push({
      root: built.root,
      wheels: built.wheels,
      x: s.x,
      z,
      dir: s.dir,
      speed: s.speed,
      headlightHalos: built.headlightHalos,
    });
  }

  // 3. Water Buffalo + Herder (-14.2)
  const buffaloGroup = new THREE.Group();
  buffaloGroup.position.set(-14.2, 0, -4.4);
  group.add(buffaloGroup);
  const bufMat = new THREE.MeshStandardMaterial({ color: '#383432', roughness: 0.88 });
  const hornMat = new THREE.MeshStandardMaterial({ color: '#c4b89c', roughness: 0.6 });
  const bufBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.92, 0.85), bufMat);
  bufBody.position.set(0, 1.02, 0);
  bufBody.castShadow = true;
  buffaloGroup.add(bufBody);
  for (const lx of [-0.62, 0.62]) {
    for (const lz of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.72, 8), bufMat);
      leg.position.set(lx, 0.36, lz);
      buffaloGroup.add(leg);
    }
  }
  const buffaloHead = new THREE.Group();
  buffaloHead.position.set(0.95, 1.18, 0);
  buffaloGroup.add(buffaloHead);
  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.44), bufMat);
  buffaloHead.add(headBox);
  for (const hz of [-0.34, 0.34]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.52, 8), hornMat);
    horn.position.set(-0.08, 0.22, hz);
    horn.rotation.x = hz > 0 ? 0.65 : -0.65;
    horn.rotation.z = 0.45;
    buffaloHead.add(horn);
  }
  const herderRig = createIsaan3DHuman('herbal_vendor', '#425e4a');
  herderRig.root.position.set(-12.6, 0, -4.0);
  group.add(herderRig.root);

  // 4. Pecking Chickens near Chicken Coop (+10.2)
  const chickens: THREE.Group[] = [];
  const chickColors = ['#d9c298', '#8f4c24', '#e8e4dc', '#6b361a'];
  for (let i = 0; i < 4; i++) {
    const cg = new THREE.Group();
    const cm = new THREE.MeshStandardMaterial({ color: chickColors[i], roughness: 0.85 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), cm);
    body.position.y = 0.22;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), cm);
    head.position.set(0.14, 0.36, 0);
    cg.add(body, head);
    cg.position.set(9.2 + i * 0.75, 0, -3.5 + (i % 2) * 0.7);
    group.add(cg);
    chickens.push(cg);
  }

  // 5. Net-casting Fisherman on Village Pond Pier (+20.4)
  const fishermanRig = createIsaan3DHuman('villager', '#3b586e');
  fishermanRig.root.position.set(20.4, 0.25, -3.8);
  fishermanRig.root.rotation.y = Math.PI;
  group.add(fishermanRig.root);

  // 6. Morning Alms Monk walking along walkway during daytime
  const morningMonk = createIsaan3DHuman('monk');
  morningMonk.root.position.set(16.0, 0, 0.2);
  morningMonk.root.rotation.y = -Math.PI * 0.5;
  group.add(morningMonk.root);

  // 7. Ambient Rural Fireflies over paddies, pond & cemetery
  const fireflies: THREE.Sprite[] = [];
  const fireflySeeds: { x: number; y: number; z: number; phase: number }[] = [];
  for (let i = 0; i < 36; i++) {
    const fx = -95 + i * 6.4;
    const fy = 0.7 + (i % 5) * 0.42;
    const fz = -3.0 - (i % 4) * 2.6;
    const sp = createLightHaloSprite('#d8ff72', 0.32, 0.55);
    sp.position.set(fx, fy, fz);
    sp.visible = false; // strictly night-only — never show green blobs in daytime!
    group.add(sp);
    fireflies.push(sp);
    fireflySeeds.push({ x: fx, y: fy, z: fz, phase: i * 1.13 });
  }

  return {
    group,
    rotHaeGroup,
    rotHaeX: -48.0,
    rotHaeDancers,
    vehicles,
    buffaloGroup,
    buffaloHead,
    herderRig,
    chickens,
    fishermanRig,
    morningMonk,
    fireflies,
    fireflySeeds,
  };
}

export function animateIsaan3DLifeAndTraffic(
  refs: Isaan3DLifeRefs,
  dt: number,
  clock: number,
  isNight: boolean,
  isLockdown: boolean
): void {
  // Rot Hae parade (stops & hides during lockdown!)
  refs.rotHaeGroup.visible = !isLockdown;
  if (!isLockdown) {
    refs.rotHaeX += dt * 1.6;
    if (refs.rotHaeX > 96) refs.rotHaeX = -98;
    refs.rotHaeGroup.position.x = refs.rotHaeX;
    for (let i = 0; i < refs.rotHaeDancers.length; i++) {
      animateIsaanHuman(refs.rotHaeDancers[i], clock, 'dance', i * 0.7);
    }
  }

  // Rural Traffic (slower/sparser at night)
  const trafficSpeedMult = isLockdown ? 0.35 : isNight ? 0.7 : 1.0;
  for (const v of refs.vehicles) {
    const step = v.speed * trafficSpeedMult * dt;
    v.x += v.dir * step;
    if (v.x > ISAAN3D_MAX_X + 12) v.x = ISAAN3D_MIN_X - 12;
    if (v.x < ISAAN3D_MIN_X - 12) v.x = ISAAN3D_MAX_X + 12;
    v.root.position.x = v.x;
    for (const w of v.wheels) {
      w.rotation.z -= step * 2.4;
    }
    for (const h of v.headlightHalos) {
      h.visible = isNight;
    }
  }

  // Water buffalo grazing head bob + herder idle
  refs.buffaloHead.rotation.z = -0.25 + Math.sin(clock * 1.4) * 0.22;
  animateIsaanHuman(refs.herderRig, clock, 'idle', 0.4);

  // Chickens pecking
  for (let i = 0; i < refs.chickens.length; i++) {
    const c = refs.chickens[i];
    c.rotation.z = Math.max(0, Math.sin(clock * 5.2 + i * 1.7)) * 0.35;
  }

  // Fisherman casting motion
  animateIsaanHuman(refs.fishermanRig, clock, 'idle', 1.3);
  refs.fishermanRig.rightArm.rotation.x = -0.65 + Math.sin(clock * 1.8) * 0.35;

  // Morning monk visible only during day
  refs.morningMonk.root.visible = !isNight;
  if (!isNight) {
    const mx = 22.0 - ((clock * 0.9) % 44.0);
    refs.morningMonk.root.position.x = mx;
    animateIsaanHuman(refs.morningMonk, clock, 'walk', 0);
  }

  // Fireflies dance at night
  for (let i = 0; i < refs.fireflies.length; i++) {
    const sp = refs.fireflies[i];
    sp.visible = isNight;
    if (isNight) {
      const sd = refs.fireflySeeds[i];
      sp.position.set(
        sd.x + Math.sin(clock * 0.9 + sd.phase) * 0.8,
        sd.y + Math.sin(clock * 1.7 + sd.phase) * 0.35,
        sd.z + Math.cos(clock * 0.8 + sd.phase) * 0.7
      );
      (sp.material as THREE.SpriteMaterial).opacity = 0.25 + Math.max(0, Math.sin(clock * 3.8 + sd.phase)) * 0.6;
    }
  }
}
