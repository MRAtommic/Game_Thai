import * as THREE from 'three';
import { animateHuman3DRig, Human3DRig } from '../world/Character3DRig';
import { buildRealisticCar, buildRealisticMotorcycle } from '../world/VehicleModels';
import { createStyled3DHuman, Dorm3DCharPreset } from './Dorm3DCharacters';
import { District3DRefs } from './Dorm3DDistrict';

interface MovingVehicle3D {
  group: THREE.Group;
  wheels: THREE.Group[];
  speed: number;
  minX: number;
  maxX: number;
  baseZ: number;
  dir: 1 | -1;
  turnsAlley: boolean;
}

interface Pedestrian3D {
  rig: Human3DRig;
  x: number;
  z: number;
  speed: number;
  minX: number;
  maxX: number;
  dir: 1 | -1;
  dayOnly: boolean;
  nightOnly: boolean;
}

interface AlleyPedestrian3D {
  rig: Human3DRig;
  x: number;
  z: number;
  speed: number;
  minZ: number;
  maxZ: number;
  dir: 1 | -1;
}

export interface Dorm3DLifeRefs {
  movingVehicles: MovingVehicle3D[];
  pedestrians: Pedestrian3D[];
  alleyPedestrians: AlleyPedestrian3D[];
  vendorRig: Human3DRig;
  noodleChefRig: Human3DRig;
  noodleSeatedRigs: Human3DRig[];
  busSeatedRigs: Human3DRig[];
  workerSeatedRigs: Human3DRig[];
  gangSmoking: { rig: Human3DRig; smoke: THREE.Mesh; baseX: number; baseY: number; baseZ: number }[];
  winMotoRig: Human3DRig;
  policeRig: Human3DRig;
  laundryRig: Human3DRig;
  electricianRig: Human3DRig;
  courtNpcRigs: Human3DRig[];
}

function tagInteract(obj: THREE.Object3D, interactId: string): void {
  obj.traverse((ch: THREE.Object3D) => {
    ch.userData.interactId = interactId;
  });
}

function makeNpcRig(
  parent: THREE.Object3D,
  preset: Dorm3DCharPreset,
  x: number,
  y: number,
  z: number,
  rotY: number,
  interactId?: string
): Human3DRig {
  const rig = createStyled3DHuman(preset);
  rig.root.position.set(x, y, z);
  rig.root.rotation.y = rotY;
  if (interactId) tagInteract(rig.root, interactId);
  parent.add(rig.root);
  return rig;
}

function poseSeated(rig: Human3DRig, clock: number, seed = 0, leanForward = false): void {
  const t = clock + seed * 1.7;
  rig.body.position.y = Math.sin(t * 1.9) * 0.006;
  rig.body.rotation.z = leanForward ? -0.1 : 0.05; // lean forward at table, relax back on bench
  // Slight natural asymmetry between left & right legs + bent knees
  rig.legL.rotation.z = 1.48;
  rig.legR.rotation.z = 1.38;
  rig.legL.rotation.y = 0.06;
  rig.legR.rotation.y = -0.06;
  const knees = rig.root.userData.knees as THREE.Group[] | undefined;
  if (knees) {
    knees[0].rotation.z = -1.44;
    knees[1].rotation.z = -1.32;
  }
  // Relaxed arms with bent elbows resting on lap or table
  rig.armL.rotation.z = leanForward ? 0.45 : 0.16;
  rig.armR.rotation.z = leanForward ? 0.52 + Math.sin(t * 1.6) * 0.08 : 0.22;
  const elbows = rig.root.userData.elbows as THREE.Group[] | undefined;
  if (elbows) {
    elbows[0].rotation.z = leanForward ? 0.95 : 1.05;
    elbows[1].rotation.z = leanForward ? 1.05 + Math.sin(t * 1.6) * 0.12 : 0.92;
  }
  rig.head.rotation.y = Math.sin(t * 0.75) * 0.18;
  rig.head.rotation.z = leanForward ? -0.08 : Math.sin(t * 0.5) * 0.04;
}

/**
 * Populates the 3D Soi 9 world with all moving vehicles, walking pedestrians,
 * street vendors, seated customers, delinquent gangsters, athletes, and officers
 * matching the 2.5D Dormitory ecosystem.
 */
export function buildDorm3DLife(scene: THREE.Scene): Dorm3DLifeRefs {
  const grp = new THREE.Group();
  scene.add(grp);

  // ================= 1. MOVING MOTORCYCLES & CARS (FULL SOI 9 + SIDE-ALLEY T-JUNCTION) =================
  const movingVehicles: MovingVehicle3D[] = [];
  [
    { x: -46, z: 16.0, speed: 6.4, dir: 1 as const, col: '#b91c1c', jacket: '#d96b1e', winVest: true, turnsAlley: true, minX: -94, maxX: -26 },
    { x: -58, z: 12.6, speed: 7.0, dir: -1 as const, col: '#1d4ed8', jacket: '#1e293b', winVest: false, turnsAlley: true, minX: -94, maxX: -26 },
    { x: -12, z: 15.8, speed: 7.8, dir: 1 as const, col: '#0f766e', jacket: '#d96b1e', winVest: true, turnsAlley: false, minX: -112, maxX: 25 },
  ].forEach((cfg) => {
    const res = buildRealisticMotorcycle({
      bodyColor: cfg.col,
      withRider: true,
      riderJacket: cfg.jacket,
      winVest: cfg.winVest,
      facing: 1,
    });
    res.group.scale.set(0.82, 0.82, 0.82);
    res.group.rotation.y = cfg.dir === 1 ? 0 : Math.PI;
    res.group.position.set(cfg.x, 0, cfg.z);
    grp.add(res.group);
    movingVehicles.push({
      group: res.group,
      wheels: res.wheels,
      speed: cfg.speed,
      minX: cfg.minX,
      maxX: cfg.maxX,
      baseZ: cfg.z,
      dir: cfg.dir,
      turnsAlley: cfg.turnsAlley,
    });
  });

  [
    { x: -35, z: 16.5, speed: 8.4, dir: 1 as const, variant: 'taxi' as const, body: '#16a34a', roof: '#c49b28', turnsAlley: false, minX: -112, maxX: 25 },
    { x: 10, z: 12.8, speed: 8.8, dir: -1 as const, variant: 'sedan' as const, body: '#475569', roof: '#64748b', turnsAlley: false, minX: -112, maxX: 25 },
  ].forEach((car) => {
    const res = buildRealisticCar({
      bodyColor: car.body,
      roofColor: car.roof,
      variant: car.variant,
      facing: 1,
    });
    res.group.scale.set(1.22, 1.22, 1.22);
    res.group.rotation.y = car.dir === 1 ? 0 : Math.PI;
    res.group.position.set(car.x, 0, car.z);
    grp.add(res.group);
    movingVehicles.push({
      group: res.group,
      wheels: res.wheels,
      speed: car.speed,
      minX: car.minX,
      maxX: car.maxX,
      baseZ: car.z,
      dir: car.dir,
      turnsAlley: car.turnsAlley,
    });
  });

  // ================= 2. WALKING PEDESTRIANS (MAIN SIDEWALK + SIDE-ALLEY) =================
  const pedestrians: Pedestrian3D[] = [
    {
      rig: makeNpcRig(grp, 'student', -34, 0, 9.6, 0),
      x: -34,
      z: 9.6,
      speed: 1.55,
      minX: -102,
      maxX: 28,
      dir: 1,
      dayOnly: true,
      nightOnly: false,
    },
    {
      rig: makeNpcRig(grp, 'office_lady', -64, 0, 9.9, Math.PI),
      x: -64,
      z: 9.9,
      speed: 1.35,
      minX: -106,
      maxX: -24,
      dir: -1,
      dayOnly: true,
      nightOnly: false,
    },
    {
      rig: makeNpcRig(grp, 'worker_yellow', -55, 0, 9.5, Math.PI),
      x: -55,
      z: 9.5,
      speed: 1.45,
      minX: -84,
      maxX: 32,
      dir: -1,
      dayOnly: false,
      nightOnly: true,
    },
  ];

  const alleyPedestrians: AlleyPedestrian3D[] = [
    {
      rig: makeNpcRig(grp, 'student', -29.8, 0, 4.0, Math.PI * 0.5),
      x: -29.8,
      z: 4.0,
      speed: 1.25,
      minZ: -10.5,
      maxZ: 8.5,
      dir: -1,
    },
    {
      rig: makeNpcRig(grp, 'office_lady', -30.1, 0, -6.5, -Math.PI * 0.5),
      x: -30.1,
      z: -6.5,
      speed: 1.1,
      minZ: -10.5,
      maxZ: 8.5,
      dir: 1,
    },
    {
      rig: makeNpcRig(grp, 'worker', -24.3, 0, 2.5, Math.PI * 0.5),
      x: -24.3,
      z: 2.5,
      speed: 1.05,
      minZ: -10.5,
      maxZ: 8.5,
      dir: -1,
    },
    {
      rig: makeNpcRig(grp, 'worker_yellow', -24.0, 0, -8.0, -Math.PI * 0.5),
      x: -24.0,
      z: -8.0,
      speed: 1.3,
      minZ: -10.5,
      maxZ: 8.5,
      dir: 1,
    },
  ];

  // ================= 3. VENDORS, SEATED CUSTOMERS, GANGSTERS, POLICE, COURT & WORKERS =================
  const winMotoRig = makeNpcRig(grp, 'win_moto', -21.2, 0, 6.65, -Math.PI * 0.5, 'win_moto_stand');
  const noodleChefRig = makeNpcRig(grp, 'noodle_chef', -42.0, 0, 6.25, -Math.PI * 0.5, 'noodle_cart');
  const vendorRig = makeNpcRig(grp, 'vendor', -61.0, 0, 5.15, -Math.PI * 0.5, 'market_vendor');
  const policeRig = makeNpcRig(grp, 'police', -101.6, 0, 7.8, -Math.PI * 0.5, 'police_kiosk');
  const laundryRig = makeNpcRig(grp, 'laundry_lady', 24.9, 0, 6.2, -Math.PI * 0.5, 'laundry_shop');
  const electricianRig = makeNpcRig(grp, 'electrician', 34.1, 0, 6.4, -Math.PI * 0.5, 'generator_shed');

  const busSeatedRigs = [
    makeNpcRig(grp, 'office_lady', -35.1, -0.22, 7.18, -Math.PI * 0.5, 'bus_stop'),
    makeNpcRig(grp, 'student', -33.9, -0.22, 7.18, -Math.PI * 0.5, 'bus_stop'),
  ];

  const noodleSeatedRigs = [
    makeNpcRig(grp, 'office_lady', -40.3, -0.26, 7.82, Math.PI * 0.5, 'noodle_cart'),
    makeNpcRig(grp, 'worker', -39.3, -0.26, 7.82, Math.PI * 0.5, 'noodle_cart'),
  ];

  const workerSeatedRigs = [
    makeNpcRig(grp, 'worker', -72.95, -0.22, 7.4, 0, 'isaan_shop'),
    makeNpcRig(grp, 'worker_yellow', -72.1, -0.22, 6.55, -Math.PI * 0.5, 'isaan_shop'),
    makeNpcRig(grp, 'gang_denim', -71.25, -0.22, 7.4, Math.PI, 'isaan_shop'),
  ];

  const gangDefs: Array<{ preset: Dorm3DCharPreset; x: number; z: number; rot: number }> = [
    { preset: 'gang_maroon', x: -84.6, z: 7.4, rot: Math.PI },
    { preset: 'gang_denim', x: -86.2, z: 6.8, rot: 0 },
    { preset: 'gang_hoodie', x: -91.2, z: 6.8, rot: 0 },
    { preset: 'gang_plaid', x: -92.6, z: 7.4, rot: Math.PI },
  ];
  const gangSmoking = gangDefs.map((gd) => {
    const rig = makeNpcRig(grp, gd.preset, gd.x, 0, gd.z, gd.rot, 'delinquent_gang');
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.36 })
    );
    const baseY = 1.44;
    smoke.position.set(gd.x, baseY, gd.z);
    grp.add(smoke);
    return { rig, smoke, baseX: gd.x, baseY, baseZ: gd.z };
  });

  const courtNpcRigs = [
    makeNpcRig(grp, 'student', 17.6, 0, 6.2, 0, 'basketball_court'),
    makeNpcRig(grp, 'worker_yellow', 21.4, 0, 6.2, Math.PI, 'basketball_court'),
  ];

  return {
    movingVehicles,
    pedestrians,
    alleyPedestrians,
    vendorRig,
    noodleChefRig,
    noodleSeatedRigs,
    busSeatedRigs,
    workerSeatedRigs,
    gangSmoking,
    winMotoRig,
    policeRig,
    laundryRig,
    electricianRig,
    courtNpcRigs,
  };
}

/** Animates all vehicles, pedestrians, vendors, basketball game, laundry drums, BTS & police lights. */
export function animateDorm3DLife(
  life: Dorm3DLifeRefs,
  district: District3DRefs,
  dt: number,
  clock: number,
  gameMinutes: number
): void {
  const hour = gameMinutes / 60;
  const isDay = hour >= 6.0 && hour < 19.0;
  const isEveningNight = hour >= 16.5 || hour < 2.0;

  // 1. Dual Opposite BTS Skytrains
  district.skytrainEast.position.x += 10.5 * dt;
  if (district.skytrainEast.position.x > 65) district.skytrainEast.position.x = -145;
  district.skytrainWest.position.x -= 11.2 * dt;
  if (district.skytrainWest.position.x < -145) district.skytrainWest.position.x = 65;

  // 2. Police Beacons
  const blueOn = Math.floor(clock * 4.5) % 2 === 0;
  district.policeBlueLight.intensity = blueOn ? 2.8 : 0.25;
  district.policeRedLight.intensity = blueOn ? 0.25 : 2.8;
  (district.policeBeaconBlue.material as THREE.MeshBasicMaterial).color.set(blueOn ? '#60a5fa' : '#1e3a8a');
  (district.policeBeaconRed.material as THREE.MeshBasicMaterial).color.set(blueOn ? '#7f1d1d' : '#b91c1c');
  (district.carBeaconBlue.material as THREE.MeshBasicMaterial).color.set(blueOn ? '#60a5fa' : '#1e3a8a');
  (district.carBeaconRed.material as THREE.MeshBasicMaterial).color.set(blueOn ? '#7f1d1d' : '#b91c1c');

  // 3. Laundry Drums, Generator Rotor & Canal Ripples
  district.laundryDrums.forEach((d, idx) => {
    d.rotation.z += dt * (4.2 + idx * 0.7);
  });
  district.generatorRotor.rotation.z += dt * 7.5;
  district.canalRipples.forEach((rip, idx) => {
    const s = 0.65 + ((clock * 0.65 + idx * 0.33) % 1) * 1.4;
    rip.scale.setScalar(s);
    (rip.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.45 * (1 - ((clock * 0.65 + idx * 0.33) % 1)));
  });

  // 4. Basketball Court Shooting Loop
  const cyc = (clock % 4.4) / 4.4;
  const fromLeft = Math.floor(clock / 4.4) % 2 === 0;
  const dir = fromLeft ? 1 : -1;
  const startX = fromLeft ? 17.2 : 21.8;
  const spotX = fromLeft ? 18.4 : 20.6;
  let bx = spotX;
  let by = 0.25;
  let bz = 6.0;
  if (cyc < 0.44) {
    const t = cyc / 0.44;
    bx = startX + (spotX - startX) * t;
    by = 0.2 + Math.abs(Math.sin(t * Math.PI * 4)) * 0.8;
    bz = 6.2 - t * 0.6;
  } else if (cyc < 0.56) {
    const t = (cyc - 0.44) / 0.12;
    bx = spotX + dir * (0.2 + t * 0.2);
    by = 1.4 + t * 0.75;
    bz = 5.6 - t * 0.4;
  } else if (cyc < 0.82) {
    const s = (cyc - 0.56) / 0.26;
    bx = spotX + (19.5 - spotX) * s;
    by = 2.15 + (3.1 - 2.15) * s + Math.sin(s * Math.PI) * 1.35;
    bz = 5.2 + (4.42 - 5.2) * s;
  } else {
    const sw = (cyc - 0.82) / 0.18;
    bx = 19.5 - dir * sw * 0.8;
    by = sw < 0.55 ? 3.1 - Math.pow(sw / 0.55, 1.5) * 2.88 : 0.22 + Math.sin(((sw - 0.55) / 0.45) * Math.PI) * 0.55;
    bz = 4.42 + sw * 1.5;
  }
  district.courtBall.position.set(bx, by, bz);

  life.courtNpcRigs.forEach((npc, idx) => {
    const xPos = idx === 0 ? 17.6 + Math.sin(clock * 1.6) * 0.45 : 21.4 - Math.sin(clock * 1.6) * 0.45;
    npc.root.position.x = xPos;
    animateHuman3DRig(npc, clock, true, 1, false, 0, false);
  });

  // 5. Moving Vehicles along full Soi 9 + Side-Alley T-Junction (-27.1)
  for (const v of life.movingVehicles) {
    for (const w of v.wheels) {
      w.rotation.z -= v.speed * dt * 2.2;
    }
    if (!v.turnsAlley) {
      v.group.position.x += v.dir * v.speed * dt;
      v.group.position.z = v.baseZ;
      v.group.rotation.y = v.dir === 1 ? 0 : Math.PI;
      if (v.dir === 1 && v.group.position.x > v.maxX) v.group.position.x = v.minX;
      if (v.dir === -1 && v.group.position.x < v.minX) v.group.position.x = v.maxX;
      continue;
    }
    if (v.dir === 1) {
      if (v.group.position.x < -29.0) {
        v.group.position.x += v.speed * dt;
        v.group.position.z = v.baseZ;
        v.group.rotation.y = 0;
      } else {
        v.group.position.x = THREE.MathUtils.lerp(v.group.position.x, -26.0, Math.min(1, dt * 4.0));
        v.group.position.z -= v.speed * 0.9 * dt;
        v.group.rotation.y = THREE.MathUtils.lerp(v.group.rotation.y, Math.PI * 0.5, Math.min(1, dt * 5.0));
        if (v.group.position.z < -10.5) {
          v.group.position.set(v.minX, 0, v.baseZ);
          v.group.rotation.y = 0;
        }
      }
    } else {
      if (v.group.position.x > -29.8 && v.group.position.z < v.baseZ - 0.15) {
        v.group.position.z += v.speed * 0.85 * dt;
        if (v.group.position.z > 10.5) {
          v.group.position.x -= v.speed * 0.4 * dt;
          v.group.rotation.y = THREE.MathUtils.lerp(v.group.rotation.y, -Math.PI, Math.min(1, dt * 5.0));
        } else {
          v.group.position.x = THREE.MathUtils.lerp(v.group.position.x, -28.2, Math.min(1, dt * 5.0));
          v.group.rotation.y = -Math.PI * 0.5;
        }
      } else {
        v.group.position.x -= v.speed * dt;
        v.group.position.z = THREE.MathUtils.lerp(v.group.position.z, v.baseZ, Math.min(1, dt * 5.5));
        v.group.rotation.y = Math.PI;
        if (v.group.position.x < v.minX) {
          v.group.position.set(-28.2, 0, -10.5);
          v.group.rotation.y = -Math.PI * 0.5;
        }
      }
    }
  }

  // 6. Walking Pedestrians (Main Road + Side-Alley)
  for (const p of life.pedestrians) {
    const active = (p.dayOnly && isDay) || (p.nightOnly && isEveningNight);
    p.rig.root.visible = active;
    if (!active) continue;
    p.x += p.dir * p.speed * dt;
    if (p.x >= p.maxX) p.dir = -1;
    if (p.x <= p.minX) p.dir = 1;
    p.rig.root.position.set(p.x, 0, p.z);
    p.rig.root.rotation.y = p.dir > 0 ? 0 : Math.PI;
    animateHuman3DRig(p.rig, clock, true, 1, false, 0, false);
  }
  for (const ap of life.alleyPedestrians) {
    ap.z += ap.dir * ap.speed * dt;
    if (ap.z >= ap.maxZ) ap.dir = -1;
    if (ap.z <= ap.minZ) ap.dir = 1;
    ap.rig.root.position.set(ap.x, 0, ap.z);
    ap.rig.root.rotation.y = ap.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    animateHuman3DRig(ap.rig, clock, true, 1, false, 0, false);
  }

  // 7. Vendors, Seated Customers & Gangster Cigarette Smoke
  const noodleOpen = hour >= 17.0 || hour < 2.0;
  life.noodleChefRig.root.visible = noodleOpen;
  if (noodleOpen) animateHuman3DRig(life.noodleChefRig, clock, false, 1, false, 0, false);
  life.noodleSeatedRigs.forEach((r, idx) => {
    r.root.visible = noodleOpen;
    if (noodleOpen) poseSeated(r, clock, idx + 1, true);
  });

  const marketOpen = hour >= 5.5 && hour < 20.5;
  life.vendorRig.root.visible = marketOpen;
  if (marketOpen) animateHuman3DRig(life.vendorRig, clock, false, 1, false, 0, false);

  const isaanOpen = hour >= 16.5 || hour < 1.5;
  life.workerSeatedRigs.forEach((r, idx) => {
    r.root.visible = isaanOpen;
    if (isaanOpen) poseSeated(r, clock, idx + 4, true);
  });

  life.busSeatedRigs.forEach((r, idx) => poseSeated(r, clock, idx + 8, false));
  animateHuman3DRig(life.winMotoRig, clock, false, 1, false, 0, false);
  animateHuman3DRig(life.policeRig, clock, false, 1, false, 0, false);
  animateHuman3DRig(life.laundryRig, clock, false, 1, false, 0, false);
  animateHuman3DRig(life.electricianRig, clock, false, 1, false, 0, false);

  life.gangSmoking.forEach((g, idx) => {
    animateHuman3DRig(g.rig, clock, false, 1, false, 0, false);
    const cycSmoke = (clock * 0.75 + idx * 0.31) % 1;
    g.smoke.position.set(g.baseX + Math.sin(cycSmoke * 4 + idx) * 0.14, g.baseY + cycSmoke * 0.85, g.baseZ + 0.18);
    g.smoke.scale.setScalar(0.8 + cycSmoke * 1.6);
    (g.smoke.material as THREE.MeshBasicMaterial).opacity = (1 - cycSmoke) * 0.36;
  });
}
