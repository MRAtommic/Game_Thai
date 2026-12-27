import * as THREE from 'three';
import { createPbrMaterial } from '../art/PbrTextureFactory';
import {
  createAbandonedSignTexture,
  createGeneratorSignTexture,
  createIsaanSignTexture,
  createLaundrySignTexture,
  createMarketAwningTexture,
  createMarketSignTexture,
  createNoodleCartSignTexture,
  createPoliceBoxSignTexture,
} from '../art/TextureFactory';
import { build25DStreetTree } from '../world/NatureModels';
import { buildRealisticCar, buildRealisticMotorcycle } from '../world/VehicleModels';
import { createLightHaloSprite, Dorm3DLightPool } from './Dorm3DLightPool';
import { WorldCollider3D } from './WorldCollider3D';

export interface District3DRefs {
  skytrainEast: THREE.Group;
  skytrainWest: THREE.Group;
  policeBlueLight: THREE.PointLight;
  policeRedLight: THREE.PointLight;
  policeBeaconBlue: THREE.Mesh;
  policeBeaconRed: THREE.Mesh;
  carBeaconBlue: THREE.Mesh;
  carBeaconRed: THREE.Mesh;
  laundryDrums: THREE.Group[];
  courtBall: THREE.Mesh;
  canalRipples: THREE.Mesh[];
  generatorRotor: THREE.Mesh;
}

function tagInteract(obj: THREE.Object3D, interactId: string): void {
  obj.traverse((ch: THREE.Object3D) => {
    ch.userData.interactId = interactId;
  });
}

function buildBtsTrain(stripeTop: string, stripeBot: string, dir: 1 | -1): THREE.Group {
  const train = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.28,
    roughness: 0.1,
    depthWrite: false,
  });
  [-14.7, -4.9, 4.9, 14.7].forEach((cx, ci) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.36, 1.44), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.38 }));
    body.position.set(cx, 0, 0);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(9.24, 0.16, 1.46), new THREE.MeshStandardMaterial({ color: stripeTop }));
    s1.position.set(cx, -0.34, 0);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(9.24, 0.2, 1.46), new THREE.MeshStandardMaterial({ color: stripeBot }));
    s2.position.set(cx, -0.52, 0);
    const winGlow = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.6, 1.45), new THREE.MeshBasicMaterial({ color: '#ede3b4' }));
    winGlow.position.set(cx, 0.22, 0);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.64, 1.48), glassMat);
    glass.position.set(cx, 0.22, 0);
    train.add(body, s1, s2, winGlow, glass);
    if (ci < 3) {
      const gangway = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 1.15), new THREE.MeshStandardMaterial({ color: '#0f172a' }));
      gangway.position.set(cx + 4.9, -0.02, 0);
      train.add(gangway);
    }
  });
  const headX = dir === 1 ? 19.6 : -19.6;
  const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.95), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
  headlamp.position.set(headX + dir * 0.1, -0.35, 0);
  const taillamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.95), new THREE.MeshBasicMaterial({ color: '#b91c1c' }));
  taillamp.position.set(-headX - dir * 0.1, -0.35, 0);
  train.add(headlamp, taillamp);
  return train;
}

/**
 * Builds the complete 3D East Wing (Basketball Court, 24h Laundry, Generator Shed, Compound Fence),
 * Far-West Wing (Isaan Shop, Abandoned House, Police Kiosk + Patrol Car, Canal & Bridge, Barriers),
 * Side-Alley Market Stalls, and Dual Elevated BTS Skytrains + Station.
 */
export function buildDorm3DDistrict(
  scene: THREE.Scene,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool
): District3DRefs {
  const grp = new THREE.Group();
  scene.add(grp);

  const concreteMat = createPbrMaterial('concrete_dark', 8, 2);
  const asphaltMat = createPbrMaterial('asphalt_wet', 18, 2);
  const zincMat = createPbrMaterial('zinc_rust', 6, 2);
  const metalMat = new THREE.MeshStandardMaterial({ color: '#424a56', metalness: 0.55, roughness: 0.45 });

  // ================= 1. EXTENDED ROAD, SIDEWALKS & BOUNDARIES (x = -133 .. +46) =================
  // Far-West Sidewalk (-132 .. -67) & East Ground (+25 .. +46)
  const farWestWalk = new THREE.Mesh(new THREE.BoxGeometry(65, 0.2, 8.2), concreteMat);
  farWestWalk.position.set(-99.5, -0.1, 6.7);
  farWestWalk.receiveShadow = true;
  grp.add(farWestWalk);
  collider.addPlatform(-99.5, 6.7, 65, 8.2, 0);

  const eastGround = new THREE.Mesh(new THREE.BoxGeometry(22, 0.2, 16.0), concreteMat);
  eastGround.position.set(35.0, -0.1, 10.6);
  eastGround.receiveShadow = true;
  grp.add(eastGround);
  collider.addPlatform(35.0, 10.6, 22, 16.0, 0);

  // Extended West Road (-133 .. -68, broken across Canal -122.4..-114.6)
  const westRoad1 = new THREE.Mesh(new THREE.BoxGeometry(47.6, 0.18, 8.0), asphaltMat);
  westRoad1.position.set(-90.8, -0.12, 14.8);
  westRoad1.receiveShadow = true;
  const westRoad2 = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.18, 8.0), asphaltMat);
  westRoad2.position.set(-127.9, -0.12, 14.8);
  westRoad2.receiveShadow = true;
  grp.add(westRoad1, westRoad2);
  collider.addPlatform(-90.8, 14.8, 47.6, 8.0, -0.03);
  collider.addPlatform(-127.9, 14.8, 11.0, 8.0, -0.03);

  // Extended Opposite Sidewalk & Fence (-133 .. +46)
  const farOppWalk = new THREE.Mesh(new THREE.BoxGeometry(88, 0.2, 4.4), concreteMat);
  farOppWalk.position.set(-89, -0.1, 21.0);
  const farOppFence = new THREE.Mesh(new THREE.BoxGeometry(88, 2.5, 0.2), zincMat);
  farOppFence.position.set(-89, 1.25, 22.0);
  const eastOppWalk = new THREE.Mesh(new THREE.BoxGeometry(22, 0.2, 4.4), concreteMat);
  eastOppWalk.position.set(35, -0.1, 21.0);
  const eastOppFence = new THREE.Mesh(new THREE.BoxGeometry(22, 2.5, 0.2), zincMat);
  eastOppFence.position.set(35, 1.25, 22.0);
  grp.add(farWestWalk, farOppWalk, farOppFence, eastOppWalk, eastOppFence);
  collider.addPlatform(-89, 21.0, 88, 4.4, 0);
  collider.addPlatform(35, 21.0, 22, 4.4, 0);
  collider.addBox('opp_far_w', -89, 1.25, 22.0, 88, 2.5, 0.3, true, true);
  collider.addBox('opp_east', 35, 1.25, 22.0, 22, 2.5, 0.3, true, true);

  // Road centerline dashes & curbs for Far-West
  const yellowMat = new THREE.MeshBasicMaterial({ color: '#c49b28' });
  for (let rx = -130; rx <= -68; rx += 3.6) {
    if (rx > -122.5 && rx < -114.5) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.12), yellowMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(rx, -0.025, 14.8);
    grp.add(dash);
  }
  for (let kx = -114; kx < -66; kx += 1.2) {
    const isRed = Math.abs(Math.floor(kx / 1.2)) % 2 === 0;
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.14, 0.22),
      new THREE.MeshStandardMaterial({ color: isRed ? '#991b1b' : '#cbd5e1', roughness: 0.65 })
    );
    curb.position.set(kx + 0.6, 0.05, 10.75);
    grp.add(curb);
  }

  // Far-West back wall behind Isaan/Abandoned/Police (weathered shophouse stucco)
  const farStuccoMat = createPbrMaterial('stucco_shop', 8, 1);
  const farBackWall = new THREE.Mesh(new THREE.BoxGeometry(66, 4.4, 0.24), farStuccoMat);
  farBackWall.position.set(-99.5, 2.2, 2.3);
  const eastBackWall = new THREE.Mesh(new THREE.BoxGeometry(22, 4.4, 0.24), farStuccoMat);
  eastBackWall.position.set(35, 2.2, 2.3);
  grp.add(farBackWall, eastBackWall);
  collider.addBox('far_back_w', -99.5, 2.2, 2.3, 66, 4.4, 0.3, true, true);
  collider.addBox('east_back_w', 35, 2.2, 2.3, 22, 4.4, 0.3, true, true);

  // ================= 2. ELEVATED BTS VIADUCT, STATION ("สถานีซอย 9") & 2 TRAINS =================
  const viaductExtW = new THREE.Mesh(new THREE.BoxGeometry(74, 0.65, 4.0), concreteMat);
  viaductExtW.position.set(-102, 8.2, 28.5);
  const viaductExtE = new THREE.Mesh(new THREE.BoxGeometry(24, 0.65, 4.0), concreteMat);
  viaductExtE.position.set(36, 8.2, 28.5);
  grp.add(viaductExtW, viaductExtE);
  [-124, -108, -92, -76, 36].forEach((px) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.0, 1.1), concreteMat);
    pier.position.set(px, 4.0, 28.5);
    grp.add(pier);
  });

  // BTS Station "สถานีซอย 9" at x = -65
  const stRoof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.28, 4.8), new THREE.MeshStandardMaterial({ color: '#dbe4ee', roughness: 0.5 }));
  stRoof.position.set(-65, 11.1, 28.5);
  const stTrim = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.2, 0.16), new THREE.MeshStandardMaterial({ color: '#16a34a' }));
  stTrim.position.set(-65, 10.95, 26.1);
  grp.add(stRoof, stTrim);

  const skytrainEast = buildBtsTrain('#1d4ed8', '#b91c1c', 1);
  skytrainEast.position.set(-60, 9.35, 27.6);
  const skytrainWest = buildBtsTrain('#16a34a', '#c49b28', -1);
  skytrainWest.position.set(15, 9.35, 29.4);
  grp.add(skytrainEast, skytrainWest);

  // ================= 3. SIDE-ALLEY MARKET STALLS (-31.2..-23.0, z = -10..+2.0) =================
  const alleyAwningMat = new THREE.MeshStandardMaterial({ map: createMarketAwningTexture(), roughness: 0.85, side: THREE.DoubleSide });
  [-1.5, -6.5].forEach((az) => {
    const lAw = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.6), alleyAwningMat);
    lAw.position.set(-30.45, 2.35, az);
    lAw.rotation.x = -Math.PI * 0.5;
    lAw.rotation.y = 0.22;
    const rAw = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.6), alleyAwningMat);
    rAw.position.set(-23.75, 2.35, az);
    rAw.rotation.x = -Math.PI * 0.5;
    rAw.rotation.y = -0.22;
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), metalMat);
    lPost.position.set(-29.8, 1.1, az);
    const rPost = lPost.clone();
    rPost.position.set(-24.4, 1.1, az);
    grp.add(lAw, rAw, lPost, rPost);
  });
  // Left alley stall: water dispenser + pork grill stall; Right alley stall: noodle/fruit stall + parked blue bike
  const waterDisp = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.5, 0.65), new THREE.MeshStandardMaterial({ color: '#e2e8f0' }));
  waterDisp.position.set(-30.7, 0.75, -0.5);
  const leftStall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.86, 1.85), new THREE.MeshStandardMaterial({ color: '#8f2424' }));
  leftStall.position.set(-30.65, 0.43, -4.5);
  const alleyLSign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.45), new THREE.MeshBasicMaterial({ map: createMarketSignTexture() }));
  alleyLSign.rotation.y = Math.PI * 0.5;
  alleyLSign.position.set(-30.2, 1.95, -4.5);
  const rightStall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.86, 1.85), new THREE.MeshStandardMaterial({ color: '#b45309' }));
  rightStall.position.set(-23.55, 0.43, -6.5);
  const rSign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.45), new THREE.MeshBasicMaterial({ map: createNoodleCartSignTexture() }));
  rSign.rotation.y = -Math.PI * 0.5;
  rSign.position.set(-23.95, 1.95, -6.5);
  const alleyBike = buildRealisticMotorcycle({ bodyColor: '#2563eb', withRider: false, facing: 1 }).group;
  alleyBike.scale.set(0.74, 0.74, 0.74);
  alleyBike.rotation.y = Math.PI * 0.5;
  alleyBike.position.set(-23.7, 0, -2.5);
  grp.add(waterDisp, leftStall, alleyLSign, rightStall, rSign, alleyBike);

  // ================= 4. FAR-WEST LANDMARKS: ISAAN (-72.5), ABANDONED (-88.6), POLICE (-104.5), CANAL (-118.5) =================
  // A) Thai Isaan Restaurant (ร้านลาบ-ส้มตำ แซ่บซอย 9 at x = -72.5)
  const isaanGroup = new THREE.Group();
  const isaanRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.12, 3.6), zincMat);
  isaanRoof.position.set(-72.5, 2.8, 5.2);
  isaanRoof.rotation.x = 0.14;
  [-75.8, -69.2].forEach((ix) => {
    [3.8, 6.6].forEach((iz) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.8, 0.1), metalMat);
      p.position.set(ix, 1.4, iz);
      isaanGroup.add(p);
    });
  });
  const isaanSignTex = createIsaanSignTexture();
  const isaanSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.8, 0.05),
    new THREE.MeshStandardMaterial({
      map: isaanSignTex,
      emissive: '#fff0cc',
      emissiveMap: isaanSignTex,
      emissiveIntensity: 0.62,
      roughness: 0.5,
    })
  );
  isaanSign.position.set(-71.5, 2.52, 7.1);
  // Charcoal grill + Somtam glass cabinet + Round drinking table
  const grill = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, 0.65), new THREE.MeshStandardMaterial({ color: '#334155' }));
  grill.position.set(-75.0, 0.41, 4.6);
  const embers = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.45), new THREE.MeshStandardMaterial({ color: '#c24d1a', emissive: '#992b0c', emissiveIntensity: 0.7 }));
  embers.position.set(-75.0, 0.84, 4.6);
  const somtamCab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.85, 0.72), new THREE.MeshStandardMaterial({ color: '#334155' }));
  somtamCab.position.set(-73.5, 0.42, 4.8);
  const somtamGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.5, 0.55),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.25 })
  );
  somtamGlass.position.set(-73.5, 1.1, 4.8);
  const drinkTable = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.06, 16), new THREE.MeshStandardMaterial({ color: '#cbd5e1' }));
  drinkTable.position.set(-72.1, 0.72, 7.4);
  const drinkLeg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), metalMat);
  drinkLeg.position.set(-72.1, 0.35, 7.4);
  const iceBox = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.5), new THREE.MeshStandardMaterial({ color: '#991b1b' }));
  iceBox.position.set(-69.8, 0.28, 5.2);
  isaanGroup.add(isaanRoof, isaanSign, grill, embers, somtamCab, somtamGlass, drinkTable, drinkLeg, iceBox);
  tagInteract(isaanGroup, 'isaan_shop');
  grp.add(isaanGroup);
  collider.addBox('isaan_grill_col', -74.2, 0.6, 4.7, 3.0, 1.2, 1.0, false, true);
  collider.addBox('isaan_tbl_col', -72.1, 0.4, 7.4, 1.4, 0.8, 1.4, false, true);
  lightPool.addNode({
    id: 'isaan_light',
    x: -72.5,
    y: 2.45,
    z: 6.8,
    color: '#ffbe6b',
    baseIntensity: 2.4,
    distance: 11.5,
    decay: 1.3,
    floor: 0,
    flickerSeed: 5.1,
    corridorBreakerAffected: false,
  });

  // B) Abandoned 2-Story House & Rusted Fence (บ้านร้างท้ายซอย at x = -88.6)
  const abadGroup = new THREE.Group();
  const abadBody = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.8, 2.4), createPbrMaterial('brick_old', 2.5, 1.5, { color: '#6b6560' }));
  abadBody.position.set(-88.6, 1.9, 3.6);
  const abadLoft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 2.0), createPbrMaterial('wood_dark', 2, 1));
  abadLoft.position.set(-88.6, 4.6, 3.5);
  const abadRoof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 3.2), zincMat);
  abadRoof.position.set(-88.6, 5.8, 3.8);
  abadRoof.rotation.set(0.18, 0, -0.05);
  [-92.2, -91.0, -86.2, -85.0].forEach((fx) => {
    const fPanel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.75, 0.1), new THREE.MeshStandardMaterial({ color: '#4b382e', roughness: 0.88 }));
    fPanel.position.set(fx, 0.88, 5.2);
    abadGroup.add(fPanel);
  });
  const abadSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.78, 0.05),
    new THREE.MeshStandardMaterial({ map: createAbandonedSignTexture(), roughness: 0.75 })
  );
  abadSign.position.set(-85.4, 1.65, 5.6);
  abadSign.rotation.z = -0.06;
  const darkTree = build25DStreetTree({ dark: true, scale: 1.06 });
  darkTree.position.set(-93.4, 0, 4.2);
  abadGroup.add(abadBody, abadLoft, abadRoof, abadSign, darkTree);
  tagInteract(abadGroup, 'abandoned_house');
  grp.add(abadGroup);
  collider.addBox('abad_house_col', -88.6, 2.0, 4.2, 6.6, 4.0, 2.8, true, true);
  lightPool.addNode({
    id: 'abad_light',
    x: -88.6,
    y: 2.6,
    z: 6.2,
    color: '#648270',
    baseIntensity: 2.2,
    distance: 11.5,
    decay: 1.25,
    floor: 0,
    flickerSeed: 8.2,
    corridorBreakerAffected: false,
  });

  // C) Police Community Kiosk & Patrol Car 191 (ป้อมตำรวจซอย 9 at x = -104.5)
  const polGroup = new THREE.Group();
  const polBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.9, 2.1), createPbrMaterial('stucco_shop', 2, 1, { color: '#d8e0ea' }));
  polBody.position.set(-104.5, 1.45, 4.2);
  const polRoof = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 2.4), new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.65 }));
  polRoof.position.set(-104.5, 3.05, 4.2);
  const polSign = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.92, 0.06), new THREE.MeshBasicMaterial({ map: createPoliceBoxSignTexture() }));
  polSign.position.set(-104.5, 2.95, 5.42);
  const polGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.15), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25, metalness: 0.35 }));
  polGlass.position.set(-104.5, 1.65, 5.28);

  const policeBeaconBlue = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10), new THREE.MeshBasicMaterial({ color: '#3b82f6' }));
  policeBeaconBlue.position.set(-105.0, 3.35, 4.8);
  const policeBeaconRed = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10), new THREE.MeshBasicMaterial({ color: '#b91c1c' }));
  policeBeaconRed.position.set(-104.0, 3.35, 4.8);

  const policeBlueLight = new THREE.PointLight('#3b82f6', 2.0, 12, 1.2);
  policeBlueLight.position.set(-105.0, 3.4, 5.8);
  const policeRedLight = new THREE.PointLight('#ef4444', 2.0, 12, 1.2);
  policeRedLight.position.set(-104.0, 3.4, 5.8);

  const policeCarRes = buildRealisticCar({ bodyColor: '#7f1d1d', variant: 'police', facing: 1 });
  policeCarRes.group.scale.set(1.24, 1.24, 1.24);
  policeCarRes.group.rotation.y = Math.PI;
  policeCarRes.group.position.set(-99.3, 0, 6.2);
  polGroup.add(polBody, polRoof, polSign, polGlass, policeBeaconBlue, policeBeaconRed, policeBlueLight, policeRedLight, policeCarRes.group);
  tagInteract(polGroup, 'police_kiosk');
  grp.add(polGroup);
  collider.addBox('pol_booth_col', -104.5, 1.5, 4.2, 4.3, 3.0, 2.2, true, true);
  collider.addBox('pol_car_col', -99.3, 0.85, 6.2, 4.4, 1.7, 1.9, false, true);

  // D) Canal & Bridge (สะพานข้ามคลองซอย 9 at x = -118.5) + Dead-End Road Barriers (-130)
  const canalWater = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 26.0),
    new THREE.MeshStandardMaterial({ color: '#0c2733', roughness: 0.12, metalness: 0.72 })
  );
  canalWater.rotation.x = -Math.PI * 0.5;
  canalWater.position.set(-118.5, -0.34, 11.0);
  grp.add(canalWater);

  const canalRipples: THREE.Mesh[] = [];
  [7.0, 11.0, 15.0].forEach((rz, idx) => {
    const rip = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.38, 16),
      new THREE.MeshBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    rip.rotation.x = -Math.PI * 0.5;
    rip.position.set(-118.5 + (idx - 1) * 1.4, -0.31, rz);
    grp.add(rip);
    canalRipples.push(rip);
  });

  const bridgeGroup = new THREE.Group();
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.38, 14.0), new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 }));
  bridgeDeck.position.set(-118.5, -0.17, 12.2);
  bridgeGroup.add(bridgeDeck);
  collider.addPlatform(-118.5, 12.2, 8.2, 14.0, 0.02);
  [5.4, 18.8].forEach((bz) => {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.12, 0.1), new THREE.MeshStandardMaterial({ color: '#c49b28' }));
    topRail.position.set(-118.5, 1.05, bz);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: '#94a3b8' }));
    midRail.position.set(-118.5, 0.58, bz);
    bridgeGroup.add(topRail, midRail);
    for (let px = -122.2; px <= -114.8; px += 1.48) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), new THREE.MeshStandardMaterial({ color: '#64748b' }));
      post.position.set(px, 0.52, bz);
      bridgeGroup.add(post);
    }
  });
  tagInteract(bridgeGroup, 'canal_bridge');
  grp.add(bridgeGroup);
  collider.addBox('bridge_r1', -118.5, 0.6, 5.4, 8.1, 1.2, 0.2, false, true);
  collider.addBox('bridge_r2', -118.5, 0.6, 18.8, 8.1, 1.2, 0.2, false, true);
  lightPool.addNode({
    id: 'canal_light',
    x: -118.5,
    y: 4.2,
    z: 10.5,
    color: '#67e8f9',
    baseIntensity: 2.8,
    distance: 15.0,
    decay: 1.2,
    floor: 0,
    flickerSeed: 9.2,
    corridorBreakerAffected: false,
  });

  // West Dead-End Jersey Barriers & Fence (-130.5)
  [8.5, 12.2, 15.8].forEach((bz, bi) => {
    const jb = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.72, 2.2),
      new THREE.MeshStandardMaterial({ color: bi % 2 === 0 ? '#991b1b' : '#e2e8f0', roughness: 0.75 })
    );
    jb.position.set(-130.2, 0.36, bz);
    grp.add(jb);
  });
  collider.addBox('west_end_col', -131.5, 1.6, 11.5, 0.5, 3.4, 24.0, true, true);

  // ================= 5. EAST WING: BASKETBALL (+19.5), 24H LAUNDRY (+27.5), GENERATOR (+35.8) & FENCE (+45.2) =================
  // A) Full Basketball Court (+19.5)
  const bCourtGroup = new THREE.Group();
  const courtPad = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.04, 5.4), new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.85 }));
  courtPad.position.set(19.5, 0.02, 6.2);
  courtPad.receiveShadow = true;
  const keyArea = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.045, 2.2), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.85 }));
  keyArea.position.set(19.5, 0.024, 4.7);
  const hoopPole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.0, 0.2), metalMat);
  hoopPole.position.set(19.5, 2.0, 3.4);
  const boomArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.7), metalMat);
  boomArm.position.set(19.5, 3.55, 3.75);
  const backboard = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.15, 0.1), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }));
  backboard.position.set(19.5, 3.52, 4.05);
  const hoopRim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.038, 10, 18), new THREE.MeshStandardMaterial({ color: '#c24d1a', roughness: 0.35 }));
  hoopRim.rotation.x = Math.PI * 0.5;
  hoopRim.position.set(19.5, 3.1, 4.42);
  const hoopNet = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.46, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#f8fafc', wireframe: true }));
  hoopNet.position.set(19.5, 2.86, 4.42);
  const courtBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 14),
    new THREE.MeshStandardMaterial({ color: '#c2571a', roughness: 0.48 })
  );
  courtBall.position.set(18.2, 0.25, 6.2);
  bCourtGroup.add(courtPad, keyArea, hoopPole, boomArm, backboard, hoopRim, hoopNet, courtBall);
  tagInteract(bCourtGroup, 'basketball_court');
  grp.add(bCourtGroup);
  lightPool.addNode({
    id: 'court_light',
    x: 19.5,
    y: 4.8,
    z: 6.5,
    color: '#fff4d6',
    baseIntensity: 3.2,
    distance: 15.0,
    decay: 1.1,
    floor: 0,
    flickerSeed: 1.9,
    corridorBreakerAffected: false,
  });

  // B) 24h Coin Laundry Shop (+27.5) with Recessed Tiled Room & 4 Spinning Washers!
  const launGroup = new THREE.Group();
  const lBack = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 0.24), new THREE.MeshStandardMaterial({ color: '#e0f2fe', roughness: 0.5 }));
  lBack.position.set(27.5, 1.8, 2.6);
  const lLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 3.2), new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.6 }));
  lLeft.position.set(24.4, 1.8, 4.2);
  const lRight = lLeft.clone();
  lRight.position.x = 30.6;
  const lRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.35, 3.5), new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45 }));
  lRoof.position.set(27.5, 3.7, 4.3);
  const lSign = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.96, 0.06), new THREE.MeshBasicMaterial({ map: createLaundrySignTexture() }));
  lSign.position.set(27.5, 3.55, 6.08);
  launGroup.add(lBack, lLeft, lRight, lRoof, lSign);

  const laundryDrums: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const mx = 25.6 + i * 1.25;
    const mz = 3.25;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.32, 0.92), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.32 }));
    cab.position.set(mx, 0.72, mz);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.95), new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35 }));
    fascia.position.set(mx, 1.28, mz + 0.01);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 10, 18), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.22 }));
    bezel.position.set(mx, 0.66, mz + 0.48);
    const drumGrp = new THREE.Group();
    drumGrp.position.set(mx, 0.66, mz + 0.46);
    const soap = new THREE.Mesh(new THREE.CircleGeometry(0.25, 14), new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.55 }));
    drumGrp.add(soap);
    ['#b91c1c', '#d4a328', '#f8fafc', '#2b6f99'].forEach((cc, ci) => {
      const ang = (ci / 4) * Math.PI * 2;
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), new THREE.MeshStandardMaterial({ color: cc }));
      cloth.position.set(Math.cos(ang) * 0.12, Math.sin(ang) * 0.12, 0.01);
      drumGrp.add(cloth);
    });
    launGroup.add(cab, fascia, bezel, drumGrp);
    laundryDrums.push(drumGrp);
  }
  tagInteract(launGroup, 'laundry_shop');
  grp.add(launGroup);
  collider.addBox('laundry_col', 27.5, 1.2, 3.2, 6.2, 2.4, 1.4, true, true);
  lightPool.addNode({
    id: 'laundry_light',
    x: 27.5,
    y: 3.1,
    z: 5.2,
    color: '#bae6fd',
    baseIntensity: 2.6,
    distance: 12.0,
    decay: 1.2,
    floor: 0,
    flickerSeed: 3.9,
    corridorBreakerAffected: false,
  });

  // C) Generator Shed (+35.8) with Diesel Generator & Spinning Cooling Rotor
  const genGroup = new THREE.Group();
  const genShed = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.1, 2.2), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75 }));
  genShed.position.set(35.8, 1.55, 3.4);
  const genSign = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 0.05), new THREE.MeshBasicMaterial({ map: createGeneratorSignTexture() }));
  genSign.position.set(35.8, 2.55, 4.54);
  const genBlock = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 1.1), new THREE.MeshStandardMaterial({ color: '#c48a14', roughness: 0.45 }));
  genBlock.position.set(36.2, 0.64, 5.1);
  const generatorRotor = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.06), new THREE.MeshBasicMaterial({ color: '#111827' }));
  generatorRotor.position.set(36.2, 0.7, 5.68);
  genGroup.add(genShed, genSign, genBlock, generatorRotor);
  tagInteract(genGroup, 'generator_shed');
  grp.add(genGroup);
  collider.addBox('gen_shed_col', 35.8, 1.2, 4.2, 5.2, 2.4, 2.8, false, true);
  lightPool.addNode({
    id: 'gen_light',
    x: 35.8,
    y: 2.5,
    z: 6.2,
    color: '#ffe08a',
    baseIntensity: 2.4,
    distance: 11.5,
    decay: 1.25,
    floor: 0,
    flickerSeed: 7.1,
    corridorBreakerAffected: false,
  });

  // D) East Dead-End Compound Fence (+45.2) with See-Through Iron Pickets & Cones
  const eastFenceLow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.15, 15.0), new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 }));
  eastFenceLow.position.set(45.2, 0.58, 10.5);
  grp.add(eastFenceLow);
  for (let bz = 3.2; bz <= 17.6; bz += 0.55) {
    const picket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.2, 0.04), new THREE.MeshStandardMaterial({ color: '#1e293b' }));
    picket.position.set(45.2, 1.75, bz);
    grp.add(picket);
  }
  collider.addBox('east_end_col', 45.2, 1.6, 10.5, 0.5, 3.4, 22.0, true, true);

  // Far-West & East Utility Poles with warm volumetric light halos
  [-118.5, -104.5, -88.6, -72.5, 24.5, 34.5, 43.2].forEach((px, pi) => {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.4, 0.24), concreteMat);
    pole.position.set(px, 3.2, 10.35);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.3), metalMat);
    arm.position.set(px, 5.4, 11.0);
    const halo = createLightHaloSprite('#ffd580', 3.4, 0.4);
    halo.position.set(px, 5.32, 11.6);
    grp.add(pole, arm, halo);
    lightPool.addNode({
      id: `dist_lamp_${pi}`,
      x: px,
      y: 5.2,
      z: 11.6,
      color: '#ffd580',
      baseIntensity: 3.8,
      distance: 18.0,
      decay: 1.15,
      floor: 0,
      flickerSeed: pi * 1.1,
      corridorBreakerAffected: false,
      haloSprite: halo,
      haloBaseOpacity: 0.4,
    });
  });

  return {
    skytrainEast,
    skytrainWest,
    policeBlueLight,
    policeRedLight,
    policeBeaconBlue,
    policeBeaconRed,
    carBeaconBlue: policeCarRes.carBeaconBlue!,
    carBeaconRed: policeCarRes.carBeaconRed!,
    laundryDrums,
    courtBall,
    canalRipples,
    generatorRotor,
  };
}
