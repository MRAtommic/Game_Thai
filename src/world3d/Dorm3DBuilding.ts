import * as THREE from 'three';
import { createPbrMaterial } from '../art/PbrTextureFactory';
import {
  createNoticeBoardTexture,
  createThaiDoorTexture,
  createThaiWindowTexture,
} from '../art/TextureFactory';
import { createLightHaloSprite, Dorm3DLightPool } from './Dorm3DLightPool';
import { WorldCollider3D } from './WorldCollider3D';

export const DORM3D_FLOOR_H = 3.6;

export interface Door3DRecord {
  id: string;
  pivot: THREE.Group;
  colliderId: string;
  isOpen: boolean;
  openAngle: number;
  curAngle: number;
  targetAngle: number;
  locked?: () => boolean;
}

export interface Building3DRefs {
  doors: Map<string, Door3DRecord>;
  ceilingFan: THREE.Group;
  breakerLedMat: THREE.MeshStandardMaterial;
  breakerLever: THREE.Mesh;
  floor3GateGroup: THREE.Group;
  room304SealGroup: THREE.Group;
  rooftopBeaconMat: THREE.MeshBasicMaterial;
}

function tagInteract(obj: THREE.Object3D, interactId: string): void {
  obj.traverse((ch: THREE.Object3D) => {
    ch.userData.interactId = interactId;
  });
}

function addOpenIronRailing(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  id: string,
  x: number,
  y: number,
  z: number,
  lenX: number,
  railMat: THREE.Material
): void {
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.055, 0.055), railMat);
  topBar.position.set(x, y + 0.98, z);
  const midBar = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.035, 0.035), railMat);
  midBar.position.set(x, y + 0.52, z);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(lenX, 0.04, 0.04), railMat);
  botBar.position.set(x, y + 0.08, z);
  parent.add(topBar, midBar, botBar);

  const count = Math.max(2, Math.round(lenX / 0.45));
  for (let i = 0; i <= count; i++) {
    const px = x - lenX * 0.5 + (i / count) * lenX;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.94, 6), railMat);
    post.position.set(px, y + 0.51, z);
    parent.add(post);
  }
  collider.addBox(id, x, y + 0.52, z, lenX, 1.05, 0.14, false, true);
}

function makeSolidMesh(
  parent: THREE.Object3D,
  collider: WorldCollider3D | null,
  colliderId: string,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
  cameraBlocks = true
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  if (collider) {
    collider.addBox(colliderId, x, y, z, w, h, d, cameraBlocks, true);
  }
  return m;
}

function buildHingedDoor(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  doors: Map<string, Door3DRecord>,
  doorId: string,
  interactId: string,
  x: number,
  yBase: number,
  zWall: number,
  label: string,
  damaged = false,
  openDir: 1 | -1 = -1,
  lockedFn?: () => boolean
): THREE.Group {
  const frameMat = new THREE.MeshStandardMaterial({ color: '#2b1a10', roughness: 0.8 });
  const doorW = 1.24;
  const doorH = 2.32;

  // Left/right jambs + lintel frame
  makeSolidMesh(parent, null, `${doorId}_jl`, 0.08, doorH + 0.06, 0.24, x - doorW * 0.5 - 0.04, yBase + doorH * 0.5, zWall, frameMat);
  makeSolidMesh(parent, null, `${doorId}_jr`, 0.08, doorH + 0.06, 0.24, x + doorW * 0.5 + 0.04, yBase + doorH * 0.5, zWall, frameMat);
  makeSolidMesh(parent, null, `${doorId}_jt`, doorW + 0.16, 0.1, 0.26, x, yBase + doorH + 0.05, zWall, frameMat);

  // Hinge pivot on left jamb so leaf swings cleanly into room (-Z)
  const pivot = new THREE.Group();
  pivot.position.set(x - doorW * 0.5, yBase, zWall);
  parent.add(pivot);

  const leafTex = createThaiDoorTexture(label, damaged);
  leafTex.anisotropy = 4;
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.72 });
  const sideMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.8 });
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.06), [
    sideMat,
    sideMat,
    sideMat,
    sideMat,
    leafMat,
    leafMat,
  ]);
  leaf.position.set(doorW * 0.5, doorH * 0.5, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  pivot.add(leaf);

  // 3D brass knob on both sides
  const knobMat = new THREE.MeshStandardMaterial({ color: '#c8a248', metalness: 0.78, roughness: 0.25 });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), knobMat);
  knob.position.set(doorW - 0.14, 1.05, 0.055);
  const knobBack = knob.clone();
  knobBack.position.z = -0.055;
  pivot.add(knob, knobBack);

  tagInteract(pivot, interactId);

  const colId = `door_${doorId}`;
  collider.addBox(colId, x, yBase + doorH * 0.5, zWall, doorW, doorH, 0.18, false, true);

  doors.set(doorId, {
    id: doorId,
    pivot,
    colliderId: colId,
    isOpen: false,
    openAngle: openDir * 1.42,
    curAngle: 0,
    targetAngle: 0,
    locked: lockedFn,
  });

  return pivot;
}

function buildSegmentedRoomFrontWall(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  wallMat: THREE.Material,
  yBase: number,
  zWall: number,
  roomMinX: number,
  roomMaxX: number,
  doorX: number,
  floorIdx: number,
  tag: string
): void {
  const doorW = 1.32;
  const wallH = DORM3D_FLOOR_H;
  const leftW = doorX - doorW * 0.5 - roomMinX;
  const rightW = roomMaxX - (doorX + doorW * 0.5);

  if (leftW > 0.05) {
    makeSolidMesh(
      parent,
      collider,
      `fw_${tag}_l_${floorIdx}`,
      leftW,
      wallH,
      0.18,
      roomMinX + leftW * 0.5,
      yBase + wallH * 0.5,
      zWall,
      wallMat
    );
  }
  if (rightW > 0.05) {
    makeSolidMesh(
      parent,
      collider,
      `fw_${tag}_r_${floorIdx}`,
      rightW,
      wallH,
      0.18,
      doorX + doorW * 0.5 + rightW * 0.5,
      yBase + wallH * 0.5,
      zWall,
      wallMat
    );
  }
  // Transom wall above doorway
  const topH = wallH - 2.38;
  makeSolidMesh(
    parent,
    collider,
    `fw_${tag}_top_${floorIdx}`,
    doorW + 0.08,
    topH,
    0.18,
    doorX,
    yBase + 2.38 + topH * 0.5,
    zWall,
    wallMat
  );
}

function addCorridorWindow(
  parent: THREE.Object3D,
  x: number,
  yBase: number,
  zWall: number,
  lit: boolean
): void {
  const frameMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.72 });
  const win = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.24),
    new THREE.MeshStandardMaterial({ map: createThaiWindowTexture(lit), roughness: 0.45 })
  );
  win.position.set(x, yBase + 1.85, zWall + 0.11);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 0.2), frameMat);
  sill.position.set(x, yBase + 1.2, zWall + 0.15);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.07, 0.28), frameMat);
  awning.position.set(x, yBase + 2.52, zWall + 0.18);
  parent.add(win, sill, awning);
}

function buildBackWallWithWindow(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  wallMat: THREE.Material,
  yBase: number,
  zBack: number,
  segMinX: number,
  segMaxX: number,
  winX: number | null,
  litWin: boolean,
  tag: string
): void {
  const wallH = DORM3D_FLOOR_H;
  if (winX === null) {
    const w = segMaxX - segMinX;
    makeSolidMesh(parent, collider, `bw_${tag}`, w, wallH, 0.22, (segMinX + segMaxX) * 0.5, yBase + wallH * 0.5, zBack, wallMat);
    return;
  }
  const winW = 1.65;
  const winBot = 1.05;
  const winTop = 2.45;
  const leftW = winX - winW * 0.5 - segMinX;
  const rightW = segMaxX - (winX + winW * 0.5);
  if (leftW > 0.05) {
    makeSolidMesh(parent, collider, `bw_${tag}_l`, leftW, wallH, 0.22, segMinX + leftW * 0.5, yBase + wallH * 0.5, zBack, wallMat);
  }
  if (rightW > 0.05) {
    makeSolidMesh(parent, collider, `bw_${tag}_r`, rightW, wallH, 0.22, winX + winW * 0.5 + rightW * 0.5, yBase + wallH * 0.5, zBack, wallMat);
  }
  makeSolidMesh(parent, collider, `bw_${tag}_b`, winW, winBot, 0.22, winX, yBase + winBot * 0.5, zBack, wallMat);
  makeSolidMesh(parent, collider, `bw_${tag}_t`, winW, wallH - winTop, 0.22, winX, yBase + winTop + (wallH - winTop) * 0.5, zBack, wallMat);

  // Window frame + sill + translucent louver glass (allows seeing night sky/rain outside!)
  const frameMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.7 });
  makeSolidMesh(parent, null, '', winW + 0.16, 0.08, 0.34, winX, yBase + winBot, zBack, frameMat, false);
  makeSolidMesh(parent, null, '', winW + 0.16, 0.08, 0.3, winX, yBase + winTop, zBack, frameMat, false);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(winW - 0.06, winTop - winBot - 0.08),
    new THREE.MeshStandardMaterial({
      map: createThaiWindowTexture(litWin),
      transparent: true,
      opacity: 0.55,
      roughness: 0.2,
      side: THREE.DoubleSide,
    })
  );
  glass.position.set(winX, yBase + (winBot + winTop) * 0.5, zBack);
  parent.add(glass);
}

function build3DStairFlight(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  fromFloor: number,
  xStart: number,
  xEnd: number,
  zCenter: number,
  widthZ: number,
  stepMat: THREE.Material,
  railMat: THREE.Material
): void {
  const yBase = fromFloor * DORM3D_FLOOR_H;
  const steps = 12;
  const totalDx = xEnd - xStart;
  const stepDx = totalDx / steps;
  const stepDy = DORM3D_FLOOR_H / steps;
  const nosingMat = new THREE.MeshStandardMaterial({ color: '#8f6f28', roughness: 0.55 });

  for (let s = 0; s < steps; s++) {
    const sx = xStart + (s + 0.5) * stepDx;
    const sy = yBase + (s + 0.5) * stepDy;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(stepDx) + 0.05, stepDy + 0.04, widthZ), stepMat);
    tread.position.set(sx, sy - 0.02, zCenter);
    tread.castShadow = true;
    tread.receiveShadow = true;
    parent.add(tread);

    const nosing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, widthZ + 0.02), nosingMat);
    nosing.position.set(sx - stepDx * 0.42, sy + stepDy * 0.5, zCenter);
    parent.add(nosing);
  }

  // Solid sloped concrete stringer underside so stairs never look like floating blocks
  const slopeLen = Math.hypot(totalDx, DORM3D_FLOOR_H);
  const slopeAngle = Math.atan2(DORM3D_FLOOR_H, totalDx);
  const stringer = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.15, 0.28, widthZ), stepMat);
  stringer.position.set((xStart + xEnd) * 0.5, yBase + DORM3D_FLOOR_H * 0.5 - 0.18, zCenter);
  stringer.rotation.z = slopeAngle;
  stringer.castShadow = true;
  stringer.receiveShadow = true;
  parent.add(stringer);

  // Smooth walkable StairRamp collider (generous overlap into both landings for easy entry/exit)
  const minX = Math.min(xStart, xEnd) - 0.45;
  const maxX = Math.max(xStart, xEnd) + 0.45;
  collider.addRamp({
    id: `stair_${fromFloor}`,
    minX,
    maxX,
    minZ: zCenter - widthZ * 0.5 - 0.14,
    maxZ: zCenter + widthZ * 0.5 + 0.14,
    axis: 'x',
    startCoord: xStart,
    endCoord: xEnd,
    startY: yBase,
    endY: yBase + DORM3D_FLOOR_H,
    active: true,
  });

  // Handrails & balusters + solid side-guard colliders along both edges so player NEVER slips off stairs!
  const railTilt = totalDx >= 0 ? slopeAngle - Math.PI * 0.5 : slopeAngle + Math.PI * 0.5;
  const flightLenX = Math.abs(totalDx);
  const flightMidX = (xStart + xEnd) * 0.5;
  [-widthZ * 0.48, widthZ * 0.48].forEach((dz, rIdx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, slopeLen + 0.22, 8), railMat);
    rail.position.set(flightMidX, yBase + DORM3D_FLOOR_H * 0.5 + 0.88, zCenter + dz);
    rail.rotation.z = railTilt;
    parent.add(rail);

    // Solid side-rail guide collider spanning the full flight height (cameraBlocks=false for smooth 3P)
    collider.addBox(
      `stair_${fromFloor}_guard_${rIdx}`,
      flightMidX,
      yBase + DORM3D_FLOOR_H * 0.5 + 0.4,
      zCenter + (dz < 0 ? -widthZ * 0.54 : widthZ * 0.54),
      flightLenX - 0.15,
      DORM3D_FLOOR_H + 1.1,
      0.16,
      false,
      true
    );
  });
}

function addCorridorLightFixture(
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
  const yCeil = floor * DORM3D_FLOOR_H + DORM3D_FLOOR_H - 0.18;
  const housing = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.07, 0.2),
    new THREE.MeshStandardMaterial({ color: '#272c35', roughness: 0.6, metalness: 0.4 })
  );
  housing.position.set(x, yCeil, z);
  parent.add(housing);

  const bulbMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.12), bulbMat);
  bulb.position.set(x, yCeil - 0.04, z);
  const halo = createLightHaloSprite(color, 2.0, floor === 3 ? 0.24 : 0.34);
  halo.position.set(x, yCeil - 0.1, z);
  parent.add(bulb, halo);

  lightPool.addNode({
    id,
    x,
    y: yCeil - 0.22,
    z,
    color,
    baseIntensity: intensity,
    distance: 11.5,
    decay: 1.4,
    floor,
    flickerSeed: seed,
    corridorBreakerAffected: floor >= 1,
    bulbMat,
    haloSprite: halo,
    haloBaseOpacity: floor === 3 ? 0.24 : 0.34,
  });
}

/**
 * Builds the 3D enclosed 3-story Dormitory + Rooftop with walk-in rooms, real stairs,
 * hinged doors, and PBR surfaces so the entire structure can be explored 360 degrees.
 */
export function buildDorm3DBuilding(
  scene: THREE.Scene,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool
): Building3DRefs {
  const grp = new THREE.Group();
  scene.add(grp);

  const wall12Mat = createPbrMaterial('wall_dorm_12', 2.2, 1);
  const wall3Mat = createPbrMaterial('wall_dorm_3', 2.2, 1);
  const extWallMat = createPbrMaterial('corridor_wall_ext', 3.5, 1);
  const tileCorridorMat = createPbrMaterial('terrazzo', 14, 1.4);
  const tileLandMat = createPbrMaterial('terrazzo', 1.2, 2.8);
  const tileRoomMat = createPbrMaterial('terrazzo', 12, 2.8);
  const ceilingMat = createPbrMaterial('ceiling_plaster', 6, 2);
  const concreteMat = createPbrMaterial('concrete_dark', 2, 1);
  const zincMat = createPbrMaterial('zinc_rust', 6, 2);
  const railMat = new THREE.MeshStandardMaterial({ color: '#1f242c', metalness: 0.65, roughness: 0.42 });

  const doors = new Map<string, Door3DRecord>();

  // ================= FLOOR 0 GROUND FACADE, PORCH & LOBBY ACCESS =================
  // Ground floor walkway + shaded front porch (x = -14..+14, z = -5.4..+2.8)
  const gFloor = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.2, 8.6), tileRoomMat);
  gFloor.position.set(0, -0.1, -1.3);
  gFloor.receiveShadow = true;
  grp.add(gFloor);
  collider.addPlatform(0, -1.3, 28.4, 8.6, 0);

  // Back & side ground enclosure walls (x = -14, +14, z = -5.4)
  makeSolidMesh(grp, collider, 'f0_back', 28.4, DORM3D_FLOOR_H, 0.24, 0, DORM3D_FLOOR_H * 0.5, -5.45, extWallMat);
  makeSolidMesh(grp, collider, 'f0_left', 0.28, DORM3D_FLOOR_H, 8.4, -14.0, DORM3D_FLOOR_H * 0.5, -1.3, extWallMat);
  makeSolidMesh(grp, collider, 'f0_right', 0.28, DORM3D_FLOOR_H, 8.4, 14.0, DORM3D_FLOOR_H * 0.5, -1.3, extWallMat);

  // Floor 0 Thai Dorm Facade Wall at z = +0.2 (x = -14..+9.0) with open Entrance Alcove (-2.7..-0.3) & Stair Access (+9.0..+14.0)
  makeSolidMesh(grp, collider, 'f0_facade_l', 11.3, DORM3D_FLOOR_H, 0.22, -8.35, DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);
  makeSolidMesh(grp, collider, 'f0_facade_r', 9.3, DORM3D_FLOOR_H, 0.22, 4.35, DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);
  makeSolidMesh(grp, collider, 'f0_portal_top', 2.6, 1.0, 0.24, -1.5, DORM3D_FLOOR_H - 0.5, 0.2, wall12Mat);
  addCorridorWindow(grp, -11.5, 0, 0.2, false);
  addCorridorWindow(grp, -5.5, 0, 0.2, true);
  addCorridorWindow(grp, 2.8, 0, 0.2, true);
  addCorridorWindow(grp, 7.0, 0, 0.2, false);

  // Front porch pillars supporting Floor 1 balcony overhang at z = +2.68
  [-13.8, -9.2, -4.4, 1.4, 6.2, 9.6, 13.8].forEach((px, idx) => {
    makeSolidMesh(grp, collider, `f0_pil_${idx}`, 0.34, DORM3D_FLOOR_H, 0.34, px, DORM3D_FLOOR_H * 0.5, 2.68, concreteMat);
  });
  // Ground porch, lobby & stairwell lights
  addCorridorLightFixture(grp, lightPool, 'f0_lobby_l', 0, -5.5, 1.5, '#ffdfab', 2.4, 1.2);
  addCorridorLightFixture(grp, lightPool, 'f0_lobby_r', 0, 5.5, 1.5, '#ffdfab', 2.3, 2.4);
  addCorridorLightFixture(grp, lightPool, 'f0_stair_l', 0, 11.5, -2.2, '#ffe5b8', 2.6, 3.1);

  // ================= FLOORS 1, 2, 3 SLABS, CORRIDORS, CEILINGS & SWITCHBACK LANDINGS =================
  // Stairwell bay occupies x = +9.6..+14.0, z = -5.4..+0.2:
  //   - Lane A (z = -0.9, width 1.9): Stairs 0->1 (x: 10.2 -> 12.8) and Stairs 2->3 (x: 10.2 -> 12.8)
  //   - Lane B (z = -3.4, width 1.9): Stairs 1->2 (x: 12.8 -> 10.2)
  //   - East Landing (x = 12.8..14.0, z = -5.4..+0.3): connects 0->1 top, 1->2 bottom, and Corridor!
  //   - West Landing (x = 9.2..10.2, z = -5.4..+0.3): connects 1->2 top, 2->3 bottom, and Corridor!
  for (let f = 1; f <= 3; f++) {
    const y = f * DORM3D_FLOOR_H;
    const wallMat = f === 3 ? wall3Mat : wall12Mat;

    // Room-side floor slab (x = -14..+9.4, z = -5.4..+0.2)
    const roomSlab = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.22, 5.8), tileRoomMat);
    roomSlab.position.set(-2.2, y - 0.11, -2.6);
    roomSlab.receiveShadow = true;
    grp.add(roomSlab);
    collider.addPlatform(-2.2, -2.6, 23.6, 5.8, y);

    // Full front corridor slab (x = -14..+14, z = +0.2..+2.85)
    const corrSlab = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.22, 2.75), tileCorridorMat);
    corrSlab.position.set(0, y - 0.11, 1.48);
    corrSlab.receiveShadow = true;
    grp.add(corrSlab);
    collider.addPlatform(0, 1.48, 28.0, 2.75, y);

    // Spacious East Stairwell Landing (x = 12.7..14.0, z = -5.4..+0.3)
    const eastLand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 5.7), tileLandMat);
    eastLand.position.set(13.35, y - 0.11, -2.55);
    eastLand.receiveShadow = true;
    grp.add(eastLand);
    collider.addPlatform(13.35, -2.55, 1.4, 5.7, y);

    // Spacious West Stairwell Landing (x = 9.0..10.3, z = -5.4..+0.3)
    const westLand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 5.7), tileLandMat);
    westLand.position.set(9.65, y - 0.11, -2.55);
    westLand.receiveShadow = true;
    grp.add(westLand);
    collider.addPlatform(9.65, -2.55, 1.4, 5.7, y);

    // Open iron stairwell guardrails (see-through bars + invisible safety collider, no giant black slabs!)
    addOpenIronRailing(grp, collider, `f${f}_mid_shaft_rail`, 11.5, y, -2.15, 2.5, railMat);
    if (f < 3) {
      addOpenIronRailing(grp, collider, `f${f}_back_shaft_rail`, 11.5, y, -4.45, 2.5, railMat);
    }

    // Floor-specific corridor/shaft edge guardrails so you can never step into a stairwell opening
    if (f === 1) {
      addOpenIronRailing(grp, collider, `f1_laneA_rail`, 11.5, y, 0.18, 2.5, railMat);
    } else if (f === 2) {
      addOpenIronRailing(grp, collider, `f2_laneA_rail`, 11.5, y, 0.18, 2.5, railMat);
    } else if (f === 3) {
      addOpenIronRailing(grp, collider, `f3_laneA_rail`, 11.5, y, 0.18, 2.5, railMat);
      // Cover Lane B unused shaft at Floor 3 level
      const f3LaneBDeck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 3.1), tileLandMat);
      f3LaneBDeck.position.set(11.5, y - 0.11, -3.85);
      f3LaneBDeck.receiveShadow = true;
      grp.add(f3LaneBDeck);
      collider.addPlatform(11.5, -3.85, 2.8, 3.1, y);
    }

    // Ceiling slab above rooms + corridor (Floor 3 ceiling is Rooftop deck)
    if (f < 3) {
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.12, 8.2), ceilingMat);
      ceil.position.set(-2.2, y + DORM3D_FLOOR_H - 0.24, -1.25);
      grp.add(ceil);
      const corrCeil = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 2.8), ceilingMat);
      corrCeil.position.set(11.8, y + DORM3D_FLOOR_H - 0.24, 1.48);
      grp.add(corrCeil);
    }

    // Exterior Left & Right End Walls + Back Stairwell Wall
    makeSolidMesh(grp, collider, `f${f}_ext_l`, 0.28, DORM3D_FLOOR_H, 8.4, -14.0, y + DORM3D_FLOOR_H * 0.5, -1.3, wallMat);
    makeSolidMesh(grp, collider, `f${f}_ext_r`, 0.28, DORM3D_FLOOR_H, 8.4, 14.0, y + DORM3D_FLOOR_H * 0.5, -1.3, wallMat);

    // Balcony front concrete parapet + iron handrail along z = +2.78
    makeSolidMesh(grp, collider, `f${f}_balc_low`, 28.0, 0.52, 0.14, 0, y + 0.26, 2.78, concreteMat, true, true, false);
    makeSolidMesh(grp, collider, `f${f}_balc_rail`, 28.0, 0.08, 0.08, 0, y + 1.02, 2.78, railMat, false, false, false);
    for (let rx = -13.5; rx <= 13.5; rx += 1.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), railMat);
      post.position.set(rx, y + 0.76, 2.78);
      grp.add(post);
    }
    [-13.8, -6.5, 0.5, 7.5, 13.8].forEach((px, pi) => {
      makeSolidMesh(grp, collider, `f${f}_col_${pi}`, 0.34, DORM3D_FLOOR_H, 0.34, px, y + DORM3D_FLOOR_H * 0.5, 2.68, concreteMat);
    });

    // Room-to-stairwell divider ONLY behind corridor (z = -5.4..+0.2 at x = +9.0), leaving x = 9.1..13.8 completely open!
    makeSolidMesh(grp, collider, `f${f}_st_div`, 0.2, DORM3D_FLOOR_H, 5.6, 9.0, y + DORM3D_FLOOR_H * 0.5, -2.6, wallMat);

    // Architectural Corridor Trim: dark skirting baseboard, overhead electrical conduit pipe & exterior AC compressors
    const trimMat = new THREE.MeshStandardMaterial({ color: '#1b2026', roughness: 0.78 });
    const conduitMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.55, roughness: 0.45 });
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.12, 0.05), trimMat);
    baseboard.position.set(-2.5, y + 0.06, 0.31);
    const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 22.8, 6), conduitMat);
    conduit.rotation.z = Math.PI * 0.5;
    conduit.position.set(-2.5, y + DORM3D_FLOOR_H - 0.34, 0.34);
    grp.add(baseboard, conduit);

    // Exterior Thai AC Outdoor Units mounted on balcony parapet edge
    const acBodyMat = new THREE.MeshStandardMaterial({ color: '#c4ccd4', roughness: 0.65 });
    const acGrilleMat = new THREE.MeshStandardMaterial({ color: '#1e242c', roughness: 0.55 });
    [-11.2, -4.4, 3.8].forEach((ax) => {
      const acBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.32), acBodyMat);
      acBox.position.set(ax, y + 0.34, 2.94);
      const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12), acGrilleMat);
      acFan.rotation.x = Math.PI * 0.5;
      acFan.position.set(ax - 0.12, y + 0.34, 3.1);
      grp.add(acBox, acFan);
    });
  }

  // ================= FLOOR 1 ROOMS & CORRIDOR PROPS (y = 3.6) =================
  const y1 = DORM3D_FLOOR_H;
  // Front wall of rooms along z = +0.2: Storage room spans x = +0.5..+5.5 (door at +2.5), solid wall elsewhere
  makeSolidMesh(grp, collider, 'f1_w_left', 14.5, DORM3D_FLOOR_H, 0.18, -6.75, y1 + DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);
  buildSegmentedRoomFrontWall(grp, collider, wall12Mat, y1, 0.2, 0.5, 5.5, 2.5, 1, 'storage');
  makeSolidMesh(grp, collider, 'f1_w_right', 3.5, DORM3D_FLOOR_H, 0.18, 7.25, y1 + DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);
  // Storage Room Side & Back Walls
  makeSolidMesh(grp, collider, 'st_side_l', 0.2, DORM3D_FLOOR_H, 5.6, 0.5, y1 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);
  makeSolidMesh(grp, collider, 'st_side_r', 0.2, DORM3D_FLOOR_H, 5.6, 5.5, y1 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);
  buildBackWallWithWindow(grp, collider, wall12Mat, y1, -5.4, -14.0, 14.0, null, false, 'f1');

  buildHingedDoor(grp, collider, doors, 'storage', 'storage_door', 2.5, y1, 0.2, 'เก็บของ', false, -1);

  // Notice board (x = -9.2, z = +0.31)
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 1.35, 0.06),
    new THREE.MeshStandardMaterial({ map: createNoticeBoardTexture(), roughness: 0.78 })
  );
  board.position.set(-9.2, y1 + 1.85, 0.33);
  tagInteract(board, 'notice_board');
  grp.add(board);

  // Mailboxes (x = -4.5, z = +0.38)
  const mbGroup = new THREE.Group();
  const mbBody = makeSolidMesh(mbGroup, collider, 'mailboxes', 2.2, 1.45, 0.34, -4.5, y1 + 1.5, 0.45, new THREE.MeshStandardMaterial({ color: '#45525e', roughness: 0.6, metalness: 0.35 }));
  for (let i = 0; i < 4; i++) {
    makeSolidMesh(mbGroup, null, '', 0.42, 0.45, 0.06, -5.22 + i * 0.48, y1 + 1.76, 0.63, new THREE.MeshStandardMaterial({ color: '#222933', roughness: 0.5 }));
    makeSolidMesh(mbGroup, null, '', 0.42, 0.45, 0.06, -5.22 + i * 0.48, y1 + 1.24, 0.63, new THREE.MeshStandardMaterial({ color: '#222933', roughness: 0.5 }));
  }
  tagInteract(mbGroup, 'mailboxes');
  tagInteract(mbBody, 'mailboxes');
  grp.add(mbGroup);

  // Electrical Breaker Panel (x = +7.5, z = +0.35)
  const breakerGroup = new THREE.Group();
  makeSolidMesh(breakerGroup, collider, 'breaker', 0.88, 1.15, 0.24, 7.5, y1 + 1.65, 0.4, new THREE.MeshStandardMaterial({ color: '#39414d', roughness: 0.5, metalness: 0.45 }));
  const breakerLedMat = new THREE.MeshStandardMaterial({ color: '#37d67a', emissive: '#37d67a', emissiveIntensity: 1.5 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), breakerLedMat);
  led.position.set(7.76, y1 + 2.02, 0.53);
  const breakerLever = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.26, 0.08),
    new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.4 })
  );
  breakerLever.position.set(7.5, y1 + 1.55, 0.55);
  breakerGroup.add(led, breakerLever);
  tagInteract(breakerGroup, 'breaker_panel');
  grp.add(breakerGroup);

  addCorridorLightFixture(grp, lightPool, 'f1_c1', 1, -8.5, 1.5, '#e8f4ff', 2.35, 2.1);
  addCorridorLightFixture(grp, lightPool, 'f1_c2', 1, -1.0, 1.5, '#e0f2ff', 2.3, 4.7);
  addCorridorLightFixture(grp, lightPool, 'f1_c3', 1, 6.5, 1.5, '#e8f4ff', 2.35, 7.3);
  addCorridorLightFixture(grp, lightPool, 'f1_stair_l', 1, 11.5, -2.2, '#ffe8c2', 2.6, 5.4);
  addCorridorWindow(grp, -12.0, y1, 0.2, false);
  addCorridorWindow(grp, -1.2, y1, 0.2, true);
  addCorridorWindow(grp, 4.4, y1, 0.2, false);

  // ================= FLOOR 2 ROOMS & STAIR GATE (y = 7.2) =================
  const y2 = DORM3D_FLOOR_H * 2;
  // Rooms on Floor 2:
  // - Room 202: x = -12.8..-6.6 (door at -9.5)
  // - Bathroom 2: x = -5.8..+0.4 (door at -2.5)
  // - Room 204: x = +1.8..+8.2 (door at +5.4)
  makeSolidMesh(grp, collider, 'f2_w_farl', 1.2, DORM3D_FLOOR_H, 0.18, -13.4, y2 + DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);
  buildSegmentedRoomFrontWall(grp, collider, wall12Mat, y2, 0.2, -12.8, -6.6, -9.5, 2, 'r202');
  makeSolidMesh(grp, collider, 'f2_w_gap1', 0.8, DORM3D_FLOOR_H, 0.18, -6.2, y2 + DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);
  buildSegmentedRoomFrontWall(grp, collider, wall12Mat, y2, 0.2, -5.8, 0.4, -2.5, 2, 'bath2');
  makeSolidMesh(grp, collider, 'f2_w_gap2', 1.4, DORM3D_FLOOR_H, 0.18, 1.1, y2 + DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);
  buildSegmentedRoomFrontWall(grp, collider, wall12Mat, y2, 0.2, 1.8, 8.2, 5.4, 2, 'r204');
  makeSolidMesh(grp, collider, 'f2_w_farr', 0.8, DORM3D_FLOOR_H, 0.18, 8.6, y2 + DORM3D_FLOOR_H * 0.5, 0.2, wall12Mat);

  // Room Partition Side Walls on Floor 2
  makeSolidMesh(grp, collider, 'r202_wl', 0.2, DORM3D_FLOOR_H, 5.6, -12.8, y2 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);
  makeSolidMesh(grp, collider, 'r202_wr', 0.2, DORM3D_FLOOR_H, 5.6, -6.6, y2 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);
  makeSolidMesh(grp, collider, 'bath2_wl', 0.2, DORM3D_FLOOR_H, 5.6, -5.8, y2 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);
  makeSolidMesh(grp, collider, 'bath2_wr', 0.2, DORM3D_FLOOR_H, 5.6, 0.4, y2 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);
  makeSolidMesh(grp, collider, 'r204_wl', 0.2, DORM3D_FLOOR_H, 5.6, 1.8, y2 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);
  makeSolidMesh(grp, collider, 'r204_wr', 0.2, DORM3D_FLOOR_H, 5.6, 8.2, y2 + DORM3D_FLOOR_H * 0.5, -2.6, wall12Mat);

  // Back wall with windows for Room 202, Bathroom 2, Room 204
  buildBackWallWithWindow(grp, collider, wall12Mat, y2, -5.4, -14.0, -6.6, -9.5, true, 'f2_r202');
  buildBackWallWithWindow(grp, collider, wall12Mat, y2, -5.4, -6.6, 0.4, -2.5, false, 'f2_bath2');
  buildBackWallWithWindow(grp, collider, wall12Mat, y2, -5.4, 0.4, 14.0, 5.4, false, 'f2_r204');

  buildHingedDoor(grp, collider, doors, 'room202', 'room_202', -9.5, y2, 0.2, '202', false, -1);
  buildHingedDoor(grp, collider, doors, 'bathroom2', 'bathroom_2', -2.5, y2, 0.2, 'ห้องน้ำ', false, -1);
  buildHingedDoor(grp, collider, doors, 'room204', 'room_204', 5.4, y2, 0.2, '204', false, -1);

  addCorridorLightFixture(grp, lightPool, 'f2_c1', 2, -9.0, 1.5, '#ffe3b3', 2.35, 3.2);
  addCorridorLightFixture(grp, lightPool, 'f2_c2', 2, -2.2, 1.5, '#b8eeff', 2.0, 6.4);
  addCorridorLightFixture(grp, lightPool, 'f2_c3', 2, 5.6, 1.5, '#ffe3b3', 2.25, 9.8);
  addCorridorLightFixture(grp, lightPool, 'f2_stair_l', 2, 11.5, -2.2, '#ffe8c2', 2.5, 8.1);
  addCorridorWindow(grp, -11.4, y2, 0.2, true);
  addCorridorWindow(grp, -7.8, y2, 0.2, false);
  addCorridorWindow(grp, 3.4, y2, 0.2, false);
  addCorridorWindow(grp, 7.1, y2, 0.2, true);

  // Floor 3 Stairwell Chain Gate blocking Lane A stairs from Floor 2 -> Floor 3 (x = 10.35, z = -0.9)
  const floor3GateGroup = new THREE.Group();
  const gateBarMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', metalness: 0.65, roughness: 0.4 });
  const chainMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.3 });
  makeSolidMesh(floor3GateGroup, null, '', 0.12, 1.8, 1.9, 10.25, y2 + 0.9, -0.9, gateBarMat, true, false);
  for (let cz = -1.7; cz <= -0.1; cz += 0.26) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 10), chainMat);
    link.rotation.y = Math.PI * 0.5;
    link.position.set(10.16, y2 + 1.15, cz);
    floor3GateGroup.add(link);
  }
  const padlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.22, 0.16),
    new THREE.MeshStandardMaterial({ color: '#c8a248', metalness: 0.78, roughness: 0.3 })
  );
  padlock.position.set(10.12, y2 + 1.05, -0.9);
  floor3GateGroup.add(padlock);
  tagInteract(floor3GateGroup, 'floor3_chain_gate');
  grp.add(floor3GateGroup);
  collider.addBox('floor3_gate_col', 10.25, y2 + 1.2, -0.9, 0.3, 2.4, 2.0, false, true);

  // ================= FLOOR 3 FORBIDDEN CORRIDOR & ROOM 304 (y = 10.8) =================
  const y3 = DORM3D_FLOOR_H * 3;
  // Rooms on Floor 3:
  // - Rooftop stairwell door at x = -11.2
  // - Room 302 locked door at x = -5.6
  // - Room 304 (x = +1.0..+7.0, door at +3.5)
  makeSolidMesh(grp, collider, 'f3_w_left', 15.0, DORM3D_FLOOR_H, 0.18, -6.5, y3 + DORM3D_FLOOR_H * 0.5, 0.2, wall3Mat);
  buildSegmentedRoomFrontWall(grp, collider, wall3Mat, y3, 0.2, 1.0, 7.0, 3.5, 3, 'r304');
  makeSolidMesh(grp, collider, 'f3_w_right', 2.0, DORM3D_FLOOR_H, 0.18, 8.0, y3 + DORM3D_FLOOR_H * 0.5, 0.2, wall3Mat);

  // Room 304 Side & Back Walls
  makeSolidMesh(grp, collider, 'r304_wl', 0.2, DORM3D_FLOOR_H, 5.6, 1.0, y3 + DORM3D_FLOOR_H * 0.5, -2.6, wall3Mat);
  makeSolidMesh(grp, collider, 'r304_wr', 0.2, DORM3D_FLOOR_H, 5.6, 7.0, y3 + DORM3D_FLOOR_H * 0.5, -2.6, wall3Mat);
  buildBackWallWithWindow(grp, collider, wall3Mat, y3, -5.4, -14.0, 1.0, -5.6, false, 'f3_left');
  buildBackWallWithWindow(grp, collider, wall3Mat, y3, -5.4, 1.0, 14.0, 3.5, false, 'f3_r304');

  // Locked Room 302 decorative door
  const door302 = new THREE.Mesh(
    new THREE.BoxGeometry(1.24, 2.32, 0.08),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('302', false), roughness: 0.8 })
  );
  door302.position.set(-5.6, y3 + 1.16, 0.28);
  grp.add(door302);

  // Rooftop Access Door on Floor 3 Left Wing (x = -11.2)
  const roofDoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.24, 2.32, 0.1),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('ดาดฟ้า', true), roughness: 0.78 })
  );
  roofDoorMesh.position.set(-11.2, y3 + 1.16, 0.29);
  tagInteract(roofDoorMesh, 'floor3_rooftop_door');
  grp.add(roofDoorMesh);

  // Room 304 Hinged Damaged Door + Holy Thread / Talisman Seal
  buildHingedDoor(grp, collider, doors, 'room304', 'room_304', 3.5, y3, 0.2, '304', true, -1);

  const room304SealGroup = new THREE.Group();
  const threadMat = new THREE.MeshStandardMaterial({ color: '#e8dec1', roughness: 0.85 });
  const talismanMat = new THREE.MeshStandardMaterial({ color: '#8f1d1d', roughness: 0.75 });
  makeSolidMesh(room304SealGroup, null, '', 1.32, 0.05, 0.05, 3.5, y3 + 1.45, 0.34, threadMat, false);
  makeSolidMesh(room304SealGroup, null, '', 1.32, 0.05, 0.05, 3.5, y3 + 1.05, 0.34, threadMat, false);
  makeSolidMesh(room304SealGroup, null, '', 0.24, 0.65, 0.04, 3.5, y3 + 1.4, 0.36, talismanMat, false);
  tagInteract(room304SealGroup, 'room_304');
  grp.add(room304SealGroup);

  // Rusty spinning ceiling fan on Floor 3 corridor (x = -4.0, z = +1.5)
  const ceilingFan = new THREE.Group();
  ceilingFan.position.set(-4.0, y3 + DORM3D_FLOOR_H - 0.35, 1.5);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), railMat);
  ceilingFan.add(rod);
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#383d47', metalness: 0.45, roughness: 0.6 });
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.03, 0.16), bladeMat);
  b1.position.y = -0.2;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 1.75), bladeMat);
  b2.position.y = -0.2;
  ceilingFan.add(b1, b2);
  grp.add(ceilingFan);

  // Floor 3 hallway scratch marks leading toward Room 304 (x = -2.2, z = +1.5)
  const scratchMat = new THREE.MeshStandardMaterial({ color: '#2b090c', roughness: 0.65 });
  const scratchSpot = new THREE.Group();
  for (let s = 0; s < 4; s++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.012, 0.035), scratchMat);
    line.position.set(-2.2, y3 + 0.012, 1.38 + s * 0.08);
    line.rotation.y = (s % 2 === 0 ? 1 : -1) * 0.04;
    scratchSpot.add(line);
  }
  tagInteract(scratchSpot, 'f3_evidence');
  grp.add(scratchSpot);

  addCorridorLightFixture(grp, lightPool, 'f3_c1', 3, -8.5, 1.5, '#c4deff', 1.25, 11.2);
  addCorridorLightFixture(grp, lightPool, 'f3_c2', 3, -1.5, 1.5, '#b0cceb', 1.15, 13.7);
  addCorridorLightFixture(grp, lightPool, 'f3_c3', 3, 4.5, 1.5, '#ffd4b0', 1.2, 16.4);
  addCorridorLightFixture(grp, lightPool, 'f3_stair_l', 3, 11.5, -2.2, '#c8daf0', 1.6, 12.6);
  addCorridorWindow(grp, -8.8, y3, 0.2, false);
  addCorridorWindow(grp, -1.8, y3, 0.2, false);
  addCorridorWindow(grp, 5.6, y3, 0.2, false);

  // ================= 3D SWITCHBACK CONCRETE STAIRCASES (Floors 0->1, 1->2, 2->3) =================
  const stairStepMat = createPbrMaterial('concrete_dark', 1, 1);
  // Lane A (z = -0.9): 0->1 rises East (10.2 -> 12.8)
  build3DStairFlight(grp, collider, 0, 10.2, 12.8, -0.9, 1.9, stairStepMat, railMat);
  // Lane B (z = -3.4): 1->2 rises West (12.8 -> 10.2)
  build3DStairFlight(grp, collider, 1, 12.8, 10.2, -3.4, 1.9, stairStepMat, railMat);
  // Lane A (z = -0.9): 2->3 rises East (10.2 -> 12.8)
  build3DStairFlight(grp, collider, 2, 10.2, 12.8, -0.9, 1.9, stairStepMat, railMat);

  // ================= ROOFTOP DECK (y = 14.4) =================
  const y4 = DORM3D_FLOOR_H * 4;
  const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.28, 8.6), concreteMat);
  roofDeck.position.set(0, y4 - 0.14, -1.3);
  roofDeck.receiveShadow = true;
  grp.add(roofDeck);
  collider.addPlatform(0, -1.3, 28.4, 8.6, y4);

  // Concrete Parapet Walls around Rooftop perimeter (x = -14..+14, z = -5.4..+2.8)
  makeSolidMesh(grp, collider, 'roof_p_back', 28.4, 1.05, 0.26, 0, y4 + 0.52, -5.45, concreteMat);
  makeSolidMesh(grp, collider, 'roof_p_front', 28.4, 1.05, 0.26, 0, y4 + 0.52, 2.75, concreteMat);
  makeSolidMesh(grp, collider, 'roof_p_left', 0.28, 1.05, 8.4, -14.0, y4 + 0.52, -1.3, concreteMat);
  makeSolidMesh(grp, collider, 'roof_p_right', 0.28, 1.05, 8.4, 14.0, y4 + 0.52, -1.3, concreteMat);

  // Rooftop Stairwell Bulkhead Exit Door on Left (-11.2, z = -1.5)
  makeSolidMesh(grp, collider, 'roof_bulkhead', 2.4, 2.6, 2.2, -11.2, y4 + 1.3, -2.8, wall3Mat);
  const roofBackDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 2.22, 0.08),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('บันไดลง', true), roughness: 0.78 })
  );
  roofBackDoor.position.set(-11.2, y4 + 1.11, -1.68);
  tagInteract(roofBackDoor, 'roof_exit');
  grp.add(roofBackDoor);

  // Giant Stainless Water Tank (x = +1.5, z = -2.2) on steel stand
  const tankStand = makeSolidMesh(grp, collider, 'roof_tank_stand', 2.1, 0.8, 2.1, 1.5, y4 + 0.4, -2.2, railMat);
  const waterTank = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 2.4, 18),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.26 })
  );
  waterTank.position.set(1.5, y4 + 2.0, -2.2);
  waterTank.castShadow = true;
  grp.add(waterTank);
  tagInteract(waterTank, 'roof_tank');
  tagInteract(tankStand, 'roof_tank');

  // Corrugated zinc shelter canopy over stairwell
  const roofCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 4.0), zincMat);
  roofCanopy.position.set(12.0, y4 + 2.7, -1.0);
  grp.add(roofCanopy);

  // Rooftop telecom antenna + blinking red aircraft warning light
  makeSolidMesh(grp, collider, 'roof_ant', 0.16, 4.8, 0.16, 7.5, y4 + 2.4, -4.4, railMat);
  const rooftopBeaconMat = new THREE.MeshBasicMaterial({ color: '#cc2222' });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), rooftopBeaconMat);
  beacon.position.set(7.5, y4 + 4.85, -4.4);
  grp.add(beacon);

  lightPool.addNode({
    id: 'roof_moon_fill',
    x: -2.0,
    y: y4 + 3.2,
    z: -0.5,
    color: '#9fc2f5',
    baseIntensity: 1.65,
    distance: 16,
    decay: 1.2,
    floor: 4,
    flickerSeed: 0.5,
    corridorBreakerAffected: false,
  });

  // Roof viewpoint interactable plaque on front parapet
  const roofViewTrigger = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.35, 0.2),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 })
  );
  roofViewTrigger.position.set(4.5, y4 + 1.05, 2.68);
  tagInteract(roofViewTrigger, 'roof_edge');
  grp.add(roofViewTrigger);

  return {
    doors,
    ceilingFan,
    breakerLedMat,
    breakerLever,
    floor3GateGroup,
    room304SealGroup,
    rooftopBeaconMat,
  };
}
