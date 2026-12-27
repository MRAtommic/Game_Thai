import * as THREE from 'three';
import { createPbrMaterial } from '../art/PbrTextureFactory';
import {
  createCalendarTexture,
  createCrackedMirrorTexture,
  createRugTexture,
} from '../art/TextureFactory';
import { DORM3D_FLOOR_H } from './Dorm3DBuilding';
import { Dorm3DLightPool } from './Dorm3DLightPool';
import { WorldCollider3D } from './WorldCollider3D';

export interface Rooms3DRefs {
  storageToolsGroup: THREE.Group;
  bathStallDoors: THREE.Group[];
  bathMirrorMesh: THREE.Mesh;
  room304DiaryGroup: THREE.Group;
  room304CardGroup: THREE.Group;
  room204BoxLockMesh: THREE.Mesh;
}

function tagInteract(obj: THREE.Object3D, interactId: string): void {
  obj.traverse((ch: THREE.Object3D) => {
    ch.userData.interactId = interactId;
  });
}

function addProp(
  parent: THREE.Object3D,
  collider: WorldCollider3D | null,
  colId: string,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  interactId?: string,
  cameraBlocks = false
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  if (collider) {
    collider.addBox(colId, x, y, z, w, h, d, cameraBlocks, true);
  }
  if (interactId) tagInteract(m, interactId);
  return m;
}

function addRoomCeilingLight(
  parent: THREE.Object3D,
  lightPool: Dorm3DLightPool,
  id: string,
  floor: number,
  x: number,
  z: number,
  color: string,
  intensity: number,
  seed: number
): void {
  const yCeil = floor * DORM3D_FLOOR_H + DORM3D_FLOOR_H - 0.25;
  const fixture = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.06, 0.18),
    new THREE.MeshStandardMaterial({ color: '#242930', roughness: 0.6 })
  );
  fixture.position.set(x, yCeil, z);
  const bulbMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.1,
  });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.12), bulbMat);
  bulb.position.set(x, yCeil - 0.04, z);
  parent.add(fixture, bulb);

  lightPool.addNode({
    id,
    x,
    y: yCeil - 0.22,
    z,
    color,
    baseIntensity: intensity,
    distance: 10.5,
    decay: 1.35,
    floor,
    flickerSeed: seed,
    corridorBreakerAffected: true,
    bulbMat,
  });
}

/**
 * Builds all 5 Dormitory interior rooms IN-PLACE inside the 3D building
 * so players open hinged doors and walk seamlessly inside every room.
 */
export function buildDorm3DRooms(
  scene: THREE.Scene,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool
): Rooms3DRefs {
  const grp = new THREE.Group();
  scene.add(grp);

  const woodDarkMat = createPbrMaterial('wood_dark', 1, 1);
  const woodOldMat = createPbrMaterial('wood_old', 1, 1);
  const bathWallMat = createPbrMaterial('bath_tile', 4, 2.2);
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.22 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.55, roughness: 0.45 });
  const fabricBlueMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.85 });
  const sheetLightMat = new THREE.MeshStandardMaterial({ color: '#dce6f2', roughness: 0.88 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.82 });

  // ================= 1. STORAGE ROOM (Floor 1: x = +0.5..+5.5, z = -5.4..+0.2) =================
  const y1 = DORM3D_FLOOR_H;
  addRoomCeilingLight(grp, lightPool, 'rm_storage_l', 1, 3.0, -2.5, '#ffdfa8', 1.75, 1.1);

  // 3-tier industrial rack on right side (x = +4.4, z = -3.4)
  const rackX = 4.45;
  const rackZ = -3.4;
  [0.52, 1.25, 1.98].forEach((sy) => {
    addProp(grp, null, '', 0.9, 0.06, 2.3, rackX, y1 + sy, rackZ, woodOldMat);
  });
  [-1.08, 0, 1.08].forEach((dz) => {
    addProp(grp, null, '', 0.08, 2.2, 0.88, rackX, y1 + 1.1, rackZ + dz, woodDarkMat);
  });
  collider.addBox('st_rack_col', rackX, y1 + 1.1, rackZ, 1.05, 2.2, 2.4, false, true);

  // Supply boxes, water jugs, red toolbox on rack
  addProp(grp, null, '', 0.58, 0.44, 0.65, rackX, y1 + 0.78, rackZ - 0.65, new THREE.MeshStandardMaterial({ color: '#8c6b45', roughness: 0.85 }), 'storage_shelf');
  addProp(grp, null, '', 0.42, 0.45, 0.42, rackX, y1 + 1.5, rackZ - 0.55, new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45 }), 'storage_shelf');
  addProp(grp, null, '', 0.45, 0.34, 0.55, rackX, y1 + 2.18, rackZ + 0.45, new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.45 }), 'storage_shelf');

  // Collectible wire cutter & screwdriver visible on middle rack shelf
  const storageToolsGroup = new THREE.Group();
  const cutterMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.14), chromeMat);
  cutterMesh.position.set(rackX - 0.18, y1 + 1.32, rackZ + 0.35);
  const driverMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.5 }));
  driverMesh.rotation.x = Math.PI * 0.5;
  driverMesh.position.set(rackX - 0.18, y1 + 1.32, rackZ + 0.62);
  storageToolsGroup.add(cutterMesh, driverMesh);
  tagInteract(storageToolsGroup, 'storage_shelf');
  grp.add(storageToolsGroup);

  // Wooden crates with ledger files (x = +1.7, z = -4.2)
  addProp(grp, collider, 'st_crate1', 1.1, 0.62, 0.88, 1.75, y1 + 0.31, -4.2, woodOldMat, 'storage_crate');
  addProp(grp, null, '', 0.65, 0.38, 0.56, 1.7, y1 + 0.81, -4.2, woodDarkMat, 'storage_crate');
  addProp(grp, null, '', 0.36, 0.06, 0.45, 1.82, y1 + 1.03, -4.18, new THREE.MeshStandardMaterial({ color: '#d8cfb8', roughness: 0.8 }), 'storage_crate');
  // Red mop bucket & leaning broom
  addProp(grp, collider, 'st_bucket', 0.42, 0.35, 0.42, 1.35, y1 + 0.18, -2.1, new THREE.MeshStandardMaterial({ color: '#8f2424', roughness: 0.5 }));
  const broom = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.65, 6), woodOldMat);
  broom.position.set(0.85, y1 + 0.82, -4.6);
  broom.rotation.z = -0.14;
  grp.add(broom);
  // Wall pegboard/checklist + light switch
  addProp(grp, null, '', 0.04, 0.95, 0.75, 0.64, y1 + 1.75, -1.8, new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75 }));
  addProp(grp, null, '', 0.12, 0.18, 0.04, 3.35, y1 + 1.32, 0.09, new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5 }));

  // ================= 2. ROOM 202 — PLAYER ROOM (Floor 2: x = -12.8..-6.6, z = -5.4..+0.2) =================
  const y2 = DORM3D_FLOOR_H * 2;
  addRoomCeilingLight(grp, lightPool, 'rm_202_l', 2, -9.7, -2.5, '#ffe6ba', 2.0, 2.3);

  // Tall wooden wardrobe (left corner x = -12.0, z = -4.5)
  addProp(grp, collider, 'r202_wardrobe', 1.05, 2.3, 1.4, -12.1, y2 + 1.15, -4.4, woodDarkMat);
  // Patterned floor rug
  const rug202 = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.8),
    new THREE.MeshStandardMaterial({ map: createRugTexture('#4f3626', '#c89e4c'), roughness: 0.92 })
  );
  rug202.rotation.x = -Math.PI * 0.5;
  rug202.position.set(-9.6, y2 + 0.015, -2.6);
  grp.add(rug202);

  // Study desk + warm desk lamp + laptop + chair + dorm rules sheet (x = -11.5, z = -1.7)
  addProp(grp, collider, 'r202_desk', 0.82, 0.76, 1.5, -12.2, y2 + 0.38, -1.7, woodOldMat, 'r202_desk');
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.2, 10), new THREE.MeshStandardMaterial({ color: '#c2842c', emissive: '#a66516', emissiveIntensity: 0.6 }));
  lampShade.position.set(-12.25, y2 + 1.08, -2.18);
  const laptop = addProp(grp, null, '', 0.34, 0.04, 0.44, -12.15, y2 + 0.78, -1.65, darkMetalMat, 'r202_desk');
  const rulesPaper = addProp(grp, null, '', 0.28, 0.015, 0.36, -12.1, y2 + 0.77, -1.15, sheetLightMat, 'r202_desk');
  rulesPaper.rotation.y = 0.14;
  grp.add(lampShade, laptop);
  lightPool.addNode({
    id: 'r202_desklamp',
    x: -11.9,
    y: y2 + 1.15,
    z: -2.18,
    color: '#ffbe68',
    baseIntensity: 1.25,
    distance: 4.5,
    decay: 1.5,
    floor: 2,
    flickerSeed: 3.1,
    corridorBreakerAffected: true,
  });
  addProp(grp, collider, 'r202_chair', 0.48, 0.46, 0.48, -11.4, y2 + 0.23, -1.65, woodDarkMat, 'r202_desk');

  // Calendar on wall
  const cal202 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.72),
    new THREE.MeshStandardMaterial({ map: createCalendarTexture(false), roughness: 0.8 })
  );
  cal202.rotation.y = Math.PI * 0.5;
  cal202.position.set(-12.68, y2 + 1.9, -1.7);
  grp.add(cal202);

  // Cloth curtains flanking rear window in Room 202
  const curt202Mat = new THREE.MeshStandardMaterial({ color: '#574c41', roughness: 0.9 });
  addProp(grp, null, '', 0.34, 1.65, 0.08, -10.45, y2 + 1.75, -5.22, curt202Mat);
  addProp(grp, null, '', 0.34, 1.65, 0.08, -8.55, y2 + 1.75, -5.22, curt202Mat);
  addProp(grp, null, '', 2.35, 0.04, 0.06, -9.5, y2 + 2.6, -5.22, chromeMat);

  // Single Bed against right wall (x = -7.6, z = -3.8)
  const bed202 = addProp(grp, collider, 'r202_bed', 1.28, 0.44, 2.25, -7.5, y2 + 0.22, -3.9, woodDarkMat, 'r202_bed');
  addProp(grp, null, '', 1.22, 0.18, 2.1, -7.5, y2 + 0.52, -3.9, sheetLightMat, 'r202_bed');
  addProp(grp, null, '', 1.24, 0.19, 1.38, -7.5, y2 + 0.54, -3.48, fabricBlueMat, 'r202_bed');
  addProp(grp, null, '', 0.78, 0.14, 0.46, -7.5, y2 + 0.67, -4.68, pillowMat, 'r202_bed');
  addProp(grp, null, '', 1.3, 0.98, 0.12, -7.5, y2 + 0.5, -5.06, woodDarkMat, 'r202_bed');
  tagInteract(bed202, 'r202_bed');

  // ================= 3. BATHROOM FLOOR 2 (Floor 2: x = -5.8..+0.4, z = -5.4..+0.2) =================
  addRoomCeilingLight(grp, lightPool, 'rm_bath_l', 2, -2.7, -2.5, '#a5f3fc', 1.7, 5.5);

  // Inner ceramic tile wall liners around Bathroom 2 for crisp wet tile look
  const bWallBack = new THREE.Mesh(new THREE.PlaneGeometry(6.0, DORM3D_FLOOR_H), bathWallMat);
  bWallBack.position.set(-2.7, y2 + DORM3D_FLOOR_H * 0.5, -5.27);
  const bWallLeft = new THREE.Mesh(new THREE.PlaneGeometry(5.4, DORM3D_FLOOR_H), bathWallMat);
  bWallLeft.rotation.y = Math.PI * 0.5;
  bWallLeft.position.set(-5.68, y2 + DORM3D_FLOOR_H * 0.5, -2.6);
  const bWallRight = new THREE.Mesh(new THREE.PlaneGeometry(5.4, DORM3D_FLOOR_H), bathWallMat);
  bWallRight.rotation.y = -Math.PI * 0.5;
  bWallRight.position.set(0.28, y2 + DORM3D_FLOOR_H * 0.5, -2.6);
  grp.add(bWallBack, bWallLeft, bWallRight);

  // Porcelain double sink counter along left wall (x = -5.25, z = -2.4)
  const porcelainMat = new THREE.MeshStandardMaterial({ color: '#cfd5dc', roughness: 0.28, metalness: 0.08 });
  addProp(grp, collider, 'bath_sink', 0.72, 0.88, 1.85, -5.28, y2 + 0.44, -2.4, porcelainMat, 'bath_mirror');
  [-2.9, -1.9].forEach((fz) => {
    addProp(grp, null, '', 0.14, 0.18, 0.06, -5.52, y2 + 0.98, fz, chromeMat, 'bath_mirror');
  });
  const bathMirrorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.1),
    new THREE.MeshStandardMaterial({ map: createCrackedMirrorTexture(false), metalness: 0.55, roughness: 0.18 })
  );
  bathMirrorMesh.rotation.y = Math.PI * 0.5;
  bathMirrorMesh.position.set(-5.65, y2 + 1.65, -2.4);
  tagInteract(bathMirrorMesh, 'bath_mirror');
  grp.add(bathMirrorMesh);
  // Soap bottle + towel rack & hanging damp towel
  addProp(grp, null, '', 0.09, 0.16, 0.09, -5.25, y2 + 0.96, -2.4, new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.35 }), 'bath_mirror');
  addProp(grp, null, '', 0.06, 0.04, 0.68, -5.58, y2 + 1.4, -3.9, chromeMat);
  addProp(grp, null, '', 0.04, 0.72, 0.46, -5.55, y2 + 1.05, -3.9, new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.9 }));

  // Floor drain grate in center (x = -2.8, z = -2.5)
  const drainGrate = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.03, 0.46),
    new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.45 })
  );
  drainGrate.position.set(-2.8, y2 + 0.015, -2.5);
  tagInteract(drainGrate, 'bath_drain');
  grp.add(drainGrate);

  // Blue Thai water bucket
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.19, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: '#0e6ca8', roughness: 0.4 })
  );
  bucket.position.set(-4.35, y2 + 0.21, -4.65);
  grp.add(bucket);

  // Two Toilet Stalls on right side (x = -1.2..+0.3, z = -4.8..-1.5) with complete partitions & hinged doors
  const stallMat = new THREE.MeshStandardMaterial({ color: '#395254', roughness: 0.65 });
  const bathStallDoors: THREE.Group[] = [];
  addProp(grp, collider, 'stall_front_wall', 1.55, 2.25, 0.08, -0.5, y2 + 1.12, -1.48, stallMat);
  [-3.8, -2.2].forEach((sz, si) => {
    addProp(grp, collider, `stall_div_${si}`, 1.55, 2.25, 0.08, -0.5, y2 + 1.12, sz - 0.72, stallMat);
    const sPivot = new THREE.Group();
    sPivot.position.set(-1.26, y2, sz - 0.68);
    const sDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.05, 1.32), stallMat);
    sDoor.position.set(0, 1.08, 0.66);
    sDoor.castShadow = true;
    sPivot.add(sDoor);
    tagInteract(sPivot, 'bath_stalls');
    grp.add(sPivot);
    bathStallDoors.push(sPivot);
    // Porcelain toilet inside stall
    addProp(grp, collider, `toilet_${si}`, 0.48, 0.45, 0.62, -0.1, y2 + 0.22, sz, porcelainMat, 'bath_stalls');
  });

  // ================= 4. ROOM 204 — P' TOM'S ROOM (Floor 2: x = +1.8..+8.2, z = -5.4..+0.2) =================
  addRoomCeilingLight(grp, lightPool, 'rm_204_l', 2, 5.0, -2.5, '#ffd4a3', 1.6, 7.7);

  // Wardrobe & hanging maroon workshop jacket
  addProp(grp, collider, 'r204_wardrobe', 1.05, 2.28, 1.35, 2.45, y2 + 1.14, -4.4, woodDarkMat);
  addProp(grp, null, '', 0.08, 0.88, 0.52, 2.02, y2 + 1.55, -2.8, new THREE.MeshStandardMaterial({ color: '#5a2128', roughness: 0.85 }));

  // Messy desk + glowing monitor + green beer bottles + post-it note (x = +3.5, z = -4.6)
  addProp(grp, collider, 'r204_desk', 1.65, 0.76, 0.82, 4.6, y2 + 0.38, -4.75, woodDarkMat, 'r204_desk');
  addProp(grp, null, '', 0.6, 0.42, 0.06, 4.5, y2 + 1.05, -4.92, darkMetalMat, 'r204_desk');
  addProp(grp, null, '', 0.54, 0.34, 0.03, 4.5, y2 + 1.05, -4.88, new THREE.MeshBasicMaterial({ color: '#2b6f99' }), 'r204_desk');
  [5.05, 5.2].forEach((bx) => {
    const btl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.24, 8), new THREE.MeshStandardMaterial({ color: '#146b32', roughness: 0.25 }));
    btl.position.set(bx, y2 + 0.88, -4.62);
    grp.add(btl);
  });
  addProp(grp, collider, 'r204_chair', 0.5, 0.48, 0.5, 4.55, y2 + 0.24, -4.05, darkMetalMat, 'r204_desk');

  // Unmade dark bed on right (x = +7.0, z = -3.2) + hidden metal lockbox underneath
  addProp(grp, collider, 'r204_bed', 1.25, 0.44, 2.25, 7.3, y2 + 0.22, -3.5, woodDarkMat);
  addProp(grp, null, '', 1.2, 0.18, 2.15, 7.3, y2 + 0.52, -3.5, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.88 }));
  addProp(grp, null, '', 1.22, 0.2, 1.32, 7.3, y2 + 0.54, -3.05, new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 }));

  // Metal lockbox slightly peeking out from under bed (x = +6.45, z = -2.9)
  const lockbox = addProp(grp, null, '', 0.44, 0.2, 0.56, 6.45, y2 + 0.11, -3.1, darkMetalMat, 'r204_box');
  const room204BoxLockMesh = addProp(grp, null, '', 0.08, 0.14, 0.12, 6.22, y2 + 0.12, -3.1, new THREE.MeshStandardMaterial({ color: '#c8a248', metalness: 0.78, roughness: 0.3 }), 'r204_box');
  tagInteract(lockbox, 'r204_box');

  // ================= 5. ROOM 304 — CRIME SCENE (Floor 3: x = +1.0..+7.0, z = -5.4..+0.2) =================
  const y3 = DORM3D_FLOOR_H * 3;
  addRoomCeilingLight(grp, lightPool, 'rm_304_l', 3, 4.0, -2.5, '#9abbe6', 1.05, 14.3);

  // October 14 calendar circled in red on back wall
  const cal304 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.78),
    new THREE.MeshStandardMaterial({ map: createCalendarTexture(true), roughness: 0.85 })
  );
  cal304.position.set(2.2, y3 + 1.85, -5.26);
  grp.add(cal304);

  // Faded floral floor rug
  const rug304 = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 1.7),
    new THREE.MeshStandardMaterial({ map: createRugTexture('#4c2b36', '#c4969e'), roughness: 0.94 })
  );
  rug304.rotation.x = -Math.PI * 0.5;
  rug304.position.set(4.0, y3 + 0.015, -2.6);
  grp.add(rug304);

  // Scattered club ledger papers & hidden SD card (x = +2.1, z = -2.2)
  const room304CardGroup = new THREE.Group();
  const p1 = addProp(room304CardGroup, null, '', 0.32, 0.03, 0.42, 2.05, y3 + 0.025, -2.25, new THREE.MeshStandardMaterial({ color: '#3b5998', roughness: 0.8 }), 'r304_books');
  p1.rotation.y = 0.25;
  const p2 = addProp(room304CardGroup, null, '', 0.3, 0.03, 0.4, 2.25, y3 + 0.035, -2.05, new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 }), 'r304_books');
  p2.rotation.y = -0.3;
  tagInteract(room304CardGroup, 'r304_books');
  grp.add(room304CardGroup);

  // Overturned wooden chair + floor scuff marks (x = +3.3, z = -2.8)
  const overturnedChair = new THREE.Group();
  overturnedChair.position.set(3.35, y3 + 0.28, -2.85);
  overturnedChair.rotation.z = 1.28;
  overturnedChair.rotation.y = 0.42;
  addProp(overturnedChair, null, '', 0.48, 0.06, 0.48, 0, 0, 0, woodDarkMat, 'r304_chair');
  addProp(overturnedChair, null, '', 0.48, 0.52, 0.06, 0, 0.26, -0.21, woodDarkMat, 'r304_chair');
  [
    [-0.19, -0.19],
    [0.19, -0.19],
    [-0.19, 0.19],
    [0.19, 0.19],
  ].forEach(([lx, lz]) => {
    addProp(overturnedChair, null, '', 0.05, 0.42, 0.05, lx, -0.22, lz, woodDarkMat, 'r304_chair');
  });
  tagInteract(overturnedChair, 'r304_chair');
  grp.add(overturnedChair);
  collider.addBox('r304_chair_col', 3.35, y3 + 0.26, -2.85, 0.65, 0.52, 0.65, false, true);

  // Vanity dressing table + blood-cracked mirror + perfume + GLOWING RED DIARY (x = +4.4, z = -4.8)
  addProp(grp, collider, 'r304_vanity', 1.45, 0.76, 0.7, 4.4, y3 + 0.38, -4.9, woodDarkMat, 'r304_diary');
  const vanityMirror = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 1.12),
    new THREE.MeshStandardMaterial({ map: createCrackedMirrorTexture(true), metalness: 0.45, roughness: 0.25 })
  );
  vanityMirror.position.set(4.4, y3 + 1.42, -5.24);
  tagInteract(vanityMirror, 'r304_diary');
  grp.add(vanityMirror);

  const perfume = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, 0.18, 10),
    new THREE.MeshStandardMaterial({ color: '#c45b84', roughness: 0.2, transparent: true, opacity: 0.85 })
  );
  perfume.position.set(3.92, y3 + 0.85, -4.82);
  grp.add(perfume);

  const room304DiaryGroup = new THREE.Group();
  const diaryBook = addProp(
    room304DiaryGroup,
    null,
    '',
    0.28,
    0.055,
    0.36,
    4.65,
    y3 + 0.79,
    -4.82,
    new THREE.MeshStandardMaterial({ color: '#8f1d1d', emissive: '#4d0a0a', emissiveIntensity: 0.55, roughness: 0.65 }),
    'r304_diary'
  );
  diaryBook.rotation.y = -0.18;
  grp.add(room304DiaryGroup);
  lightPool.addNode({
    id: 'r304_diary_glow',
    x: 4.65,
    y: y3 + 1.1,
    z: -4.65,
    color: '#c93434',
    baseIntensity: 0.85,
    distance: 3.6,
    decay: 1.4,
    floor: 3,
    flickerSeed: 9.1,
    corridorBreakerAffected: false,
  });

  // Dusty bed with fallen pillow on floor (x = +6.1, z = -3.4)
  addProp(grp, collider, 'r304_bed', 1.24, 0.42, 2.25, 6.2, y3 + 0.21, -3.5, woodDarkMat);
  addProp(grp, null, '', 1.18, 0.18, 2.1, 6.2, y3 + 0.5, -3.5, new THREE.MeshStandardMaterial({ color: '#838b96', roughness: 0.9 }));
  addProp(grp, null, '', 1.2, 0.19, 1.32, 6.2, y3 + 0.52, -3.05, new THREE.MeshStandardMaterial({ color: '#5c3c47', roughness: 0.92 }));
  const fallenPillow = addProp(grp, null, '', 0.46, 0.12, 0.62, 5.2, y3 + 0.06, -2.55, new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.9 }));
  fallenPillow.rotation.y = 0.55;

  // Claw scratch marks on wall near window in Room 304 (matches crime_scene_clue)
  const clawMat = new THREE.MeshStandardMaterial({ color: '#2b090c', roughness: 0.7 });
  for (let cl = 0; cl < 4; cl++) {
    addProp(grp, null, '', 0.025, 0.52, 0.02, 2.25 + cl * 0.06, y3 + 1.35, -5.26, clawMat, 'r304_chair');
  }
  const curt304Mat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.92 });
  addProp(grp, null, '', 0.32, 1.65, 0.08, 2.55, y3 + 1.75, -5.22, curt304Mat);
  addProp(grp, null, '', 0.32, 1.65, 0.08, 4.45, y3 + 1.75, -5.22, curt304Mat);

  // Ceiling fan inside Room 304 above the crime scene (matches crime_scene_clue)
  const r304FanMat = new THREE.MeshStandardMaterial({ color: '#2b3038', metalness: 0.5, roughness: 0.6 });
  addProp(grp, null, '', 0.06, 0.35, 0.06, 4.0, y3 + 3.28, -2.6, r304FanMat);
  addProp(grp, null, '', 1.5, 0.03, 0.14, 4.0, y3 + 3.12, -2.6, r304FanMat);
  addProp(grp, null, '', 0.14, 0.03, 1.5, 4.0, y3 + 3.12, -2.6, r304FanMat);

  return {
    storageToolsGroup,
    bathStallDoors,
    bathMirrorMesh,
    room304DiaryGroup,
    room304CardGroup,
    room204BoxLockMesh,
  };
}
