import * as THREE from 'three';
import { RoomId } from '../types';
import {
  createBathroomTileTexture,
  createCalendarTexture,
  createCrackedMirrorTexture,
  createLightConeTexture,
  createRugTexture,
  createThaiDoorTexture,
  createThaiTileFloorTexture,
  createThaiWallTexture,
  createThaiWindowTexture,
} from '../art/TextureFactory';

export type DormAddBoxFn = (
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  color: string,
  x: number,
  y: number,
  z: number,
  roughness?: number
) => THREE.Mesh;

export type DormMakeLitCharFn = (
  tex: THREE.Texture,
  w: number,
  h: number,
  emissive?: string
) => THREE.Mesh;

export interface DormRoomLightRef {
  room: RoomId;
  light: THREE.PointLight;
  baseIntensity: number;
}

/**
 * Builds the 6 interior room groups (storage, room202, bathroom2, room204, room304, seven24)
 * for DormWorld and registers their lights and room groups.
 */
export function buildDormRoomInteriors(
  scene: THREE.Scene,
  roomGroups: Partial<Record<RoomId, THREE.Group>>,
  roomLights: DormRoomLightRef[],
  clerkTex: THREE.Texture,
  addBox: DormAddBoxFn,
  makeLitCharacter: DormMakeLitCharFn
): void {
  const wallTex12 = createThaiWallTexture(false);
  const wallTex3 = createThaiWallTexture(true);
  const bathWallTex = createBathroomTileTexture();
  const tileTex = createThaiTileFloorTexture();
  const winDark = createThaiWindowTexture(false);
  const winLit = createThaiWindowTexture(true);
  const calNormal = createCalendarTexture(false);
  const calOct = createCalendarTexture(true);
  const mirrorTex = createCrackedMirrorTexture(false);
  const bloodMirrorTex = createCrackedMirrorTexture(true);

  const createShell = (
    room: RoomId,
    darkStyle: boolean,
    lightColor: string,
    rgbStr: string,
    lightIntensity: number,
    hasWindow: boolean,
    winX = 0.5,
    winLitFlag = false,
    customWallTex?: THREE.Texture
  ): THREE.Group => {
    const g = new THREE.Group();
    g.visible = false;
    scene.add(g);
    roomGroups[room] = g;

    // Floor with patterned tiles
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(12.4, 0.28, 4.6),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.65, metalness: 0.06 })
    );
    floor.position.set(0, -0.14, 0.3);
    floor.receiveShadow = true;
    g.add(floor);

    // Ceiling + Top Molding
    addBox(g, 12.6, 0.24, 4.8, '#20242b', 0, 4.12, 0.3);
    addBox(g, 12.2, 0.1, 0.14, '#2f353d', 0, 3.96, -1.44);

    // Back Wall + Baseboard Molding + Side Walls
    const bw = new THREE.Mesh(
      new THREE.PlaneGeometry(12.6, 4.3),
      new THREE.MeshStandardMaterial({
        map: customWallTex ?? (darkStyle ? wallTex3 : wallTex12),
        roughness: 0.9,
      })
    );
    bw.position.set(0, 2.05, -1.5);
    bw.receiveShadow = true;
    g.add(bw);
    addBox(g, 12.2, 0.12, 0.08, '#24292e', 0, 0.06, -1.46);

    addBox(g, 0.45, 4.3, 4.8, darkStyle ? '#22262b' : '#313734', -6.1, 2.05, 0.3);
    addBox(g, 0.45, 4.3, 4.8, darkStyle ? '#22262b' : '#313734', 6.1, 2.05, 0.3);

    // Exit Door on left (-4.6) + light switch + doormat
    const door = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 2.52),
      new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('ออก'), roughness: 0.78 })
    );
    door.position.set(-4.6, 1.26, -1.42);
    g.add(door);
    addBox(g, 0.12, 0.18, 0.04, '#cbd5e1', -3.68, 1.32, -1.46); // light switch
    addBox(g, 1.2, 0.03, 0.65, '#473629', -4.6, 0.015, -0.95); // doormat

    if (hasWindow) {
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 1.38),
        new THREE.MeshStandardMaterial({
          map: winLitFlag ? winLit : winDark,
          roughness: 0.45,
          emissive: winLitFlag ? '#2b1b08' : '#101d30',
          emissiveIntensity: 0.5,
        })
      );
      win.position.set(winX, 2.05, -1.42);
      g.add(win);
      addBox(g, 1.94, 0.1, 0.24, '#363b42', winX, 1.32, -1.36);
      addBox(g, 1.98, 0.08, 0.28, '#2c3138', winX, 2.78, -1.34);
      // Curtain rod + flanking cloth curtains
      addBox(g, 2.35, 0.04, 0.06, '#64748b', winX, 2.9, -1.34);
      const curtainCol = darkStyle ? '#374151' : '#574c41';
      addBox(g, 0.32, 1.65, 0.08, curtainCol, winX - 0.95, 2.05, -1.32);
      addBox(g, 0.32, 1.65, 0.08, curtainCol, winX + 0.95, 2.05, -1.32);
    }

    // Ceiling Fluorescent Light + Soft Volumetric Cone
    addBox(g, 1.4, 0.08, 0.22, '#2b303a', 0, 3.92, -0.2);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.06, 0.12),
      new THREE.MeshBasicMaterial({ color: lightColor })
    );
    bulb.position.set(0, 3.86, -0.2);
    g.add(bulb);

    const cone = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({
        map: createLightConeTexture(rgbStr),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.24,
      })
    );
    cone.position.set(0, 2.0, -0.2);
    g.add(cone);

    const light = new THREE.PointLight(lightColor, lightIntensity, 14, 1.1);
    light.position.set(0, 3.6, 1.65);
    g.add(light);
    roomLights.push({ room, light, baseIntensity: lightIntensity });

    return g;
  };

  // 1. Storage Room (ห้องเก็บของ ชั้น 1)
  const storage = createShell('storage', true, '#ffdfa8', '255, 220, 165', 1.85, false);
  // 3-tier industrial rack on right (x = 2.8)
  [0.55, 1.3, 2.05].forEach((sy) => {
    addBox(storage, 2.6, 0.07, 0.9, '#593b24', 2.8, sy, -0.9);
  });
  [-1.22, 0, 1.22].forEach((dx) => {
    addBox(storage, 0.09, 2.35, 0.9, '#3d2716', 2.8 + dx, 1.18, -0.9);
  });
  // Detailed supply boxes, blue/white water jugs, paint cans
  addBox(storage, 0.72, 0.48, 0.62, '#8c6b45', 2.15, 0.83, -0.9);
  addBox(storage, 0.56, 0.42, 0.55, '#a17c50', 3.45, 0.8, -0.9);
  addBox(storage, 0.42, 0.48, 0.42, '#2563eb', 2.25, 1.58, -0.88); // blue jug
  addBox(storage, 0.65, 0.48, 0.55, '#7a5c3a', 3.35, 1.58, -0.9);
  addBox(storage, 0.45, 0.38, 0.45, '#b91c1c', 2.55, 2.28, -0.9); // red toolbox
  // Wooden crates, red mop bucket, broom & dustpan in center
  addBox(storage, 1.15, 0.62, 0.88, '#4f3825', -0.4, 0.31, -0.95);
  addBox(storage, 0.75, 0.42, 0.65, '#66482f', -0.25, 0.83, -0.95);
  addBox(storage, 0.44, 0.36, 0.44, '#991b1b', -1.85, 0.18, -0.85); // mop bucket
  addBox(storage, 0.05, 1.75, 0.05, '#755336', -2.35, 0.88, -1.2); // broomstick
  // Wall pegboard/checklist
  addBox(storage, 0.8, 1.0, 0.04, '#cbd5e1', -2.6, 1.85, -1.46);

  // 2. Room 202 (ห้องพระเอก ชั้น 2)
  const r202 = createShell('room202', false, '#ffe6ba', '255, 226, 180', 2.1, true, 0.4, true);
  // Tall wooden wardrobe with louver vent & brass handles (x = -2.4)
  addBox(r202, 1.35, 2.45, 0.82, '#4f311e', -2.4, 1.22, -1.0);
  addBox(r202, 0.04, 1.9, 0.04, '#2e1b0f', -2.4, 1.25, -0.58);
  addBox(r202, 0.06, 0.18, 0.05, '#d4af37', -2.52, 1.25, -0.56);
  addBox(r202, 0.06, 0.18, 0.05, '#d4af37', -2.28, 1.25, -0.56);
  // Woven patterned rug beside bed
  const rug202 = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.45),
    new THREE.MeshStandardMaterial({ map: createRugTexture('#4f3626', '#c89e4c'), roughness: 0.9 })
  );
  rug202.rotation.x = -Math.PI / 2;
  rug202.position.set(1.3, 0.015, 0.25);
  r202.add(rug202);
  // Study desk + glowing warm desk lamp + laptop + mug + tucked chair (x = -0.6)
  addBox(r202, 1.45, 0.08, 0.82, '#694329', -0.6, 0.76, -0.96);
  [-1.25, 0.05].forEach((lx) => addBox(r202, 0.08, 0.74, 0.72, '#472c1b', lx, 0.37, -0.96));
  addBox(r202, 0.14, 0.34, 0.14, '#d4af37', -1.02, 0.97, -1.02); // lamp stand
  addBox(r202, 0.32, 0.22, 0.32, '#f59e0b', -1.02, 1.18, -1.02); // lamp shade
  const deskLamp = new THREE.PointLight('#ffbe5e', 1.4, 4.2, 1.5);
  deskLamp.position.set(-1.02, 1.12, -0.78);
  r202.add(deskLamp);
  roomLights.push({ room: 'room202', light: deskLamp, baseIntensity: 1.4 });
  addBox(r202, 0.42, 0.04, 0.3, '#cbd5e1', -0.45, 0.82, -0.92); // notebook/laptop
  addBox(r202, 0.48, 0.46, 0.48, '#3b2416', -0.45, 0.46, -0.45); // chair
  // Calendar + Thai wall fan
  const cal202 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.74), new THREE.MeshStandardMaterial({ map: calNormal }));
  cal202.position.set(-1.3, 2.25, -1.46);
  r202.add(cal202);
  // Single Bed with headboard, sheet, folded blanket, two pillows (x = 2.9)
  addBox(r202, 0.12, 1.05, 1.32, '#3d2618', 1.65, 0.52, -0.78); // headboard
  addBox(r202, 2.45, 0.38, 1.28, '#4a3121', 2.9, 0.19, -0.78);
  addBox(r202, 2.32, 0.24, 1.18, '#dbeafe', 2.92, 0.48, -0.78);
  addBox(r202, 1.5, 0.26, 1.2, '#1e3a5f', 3.3, 0.5, -0.78); // navy blanket
  addBox(r202, 0.52, 0.14, 0.82, '#f8fafc', 2.02, 0.65, -0.78); // pillow

  // 3. Bathroom Floor 2 (ห้องน้ำรวม ชั้น 2 — with Thai ceramic wall tiles!)
  const bath = createShell('bathroom2', false, '#a5f3fc', '130, 230, 255', 1.75, true, 0.4, false, bathWallTex);
  // Double porcelain sink counter + chrome faucets + soap & cup (x = -1.5)
  addBox(bath, 1.65, 0.18, 0.68, '#d1d5db', -1.5, 0.92, -1.12);
  addBox(bath, 0.22, 0.84, 0.35, '#9ca3af', -2.1, 0.42, -1.15);
  addBox(bath, 0.22, 0.84, 0.35, '#9ca3af', -0.9, 0.42, -1.15);
  [-1.85, -1.15].forEach((fx) => {
    addBox(bath, 0.06, 0.18, 0.12, '#cbd5e1', fx, 1.1, -1.32); // faucet
  });
  addBox(bath, 0.1, 0.16, 0.1, '#10b981', -1.5, 1.09, -1.18); // soap bottle
  const mirror = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.15),
    new THREE.MeshStandardMaterial({ map: mirrorTex, metalness: 0.45, roughness: 0.25 })
  );
  mirror.position.set(-1.5, 1.82, -1.44);
  bath.add(mirror);
  // Towel rack + hanging damp towel
  addBox(bath, 0.7, 0.04, 0.08, '#94a3b8', -2.8, 1.45, -1.42);
  addBox(bath, 0.48, 0.72, 0.05, '#cbd5e1', -2.8, 1.1, -1.38);
  // Metal floor drain grate + Thai water bucket & dipper (x = -0.2)
  addBox(bath, 0.45, 0.03, 0.45, '#1e293b', -0.2, 0.02, -0.55);
  const bucket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.19, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 })
  );
  bucket.position.set(0.65, 0.21, -1.05);
  bath.add(bucket);
  // Two detailed toilet stall partitions + doors + brass latches
  [2.0, 3.8].forEach((tx) => {
    addBox(bath, 1.5, 2.35, 0.08, '#3b5759', tx, 1.18, -0.75);
    addBox(bath, 0.08, 2.35, 1.15, '#2d4547', tx - 0.75, 1.18, -1.1);
    addBox(bath, 0.14, 0.05, 0.04, '#d4af37', tx - 0.5, 1.15, -0.69); // latch
  });

  // 4. Room 204 (ห้องพี่ต้อม ชั้น 2)
  const r204 = createShell('room204', true, '#ffd4a3', '255, 212, 160', 1.6, true, 0.6, false);
  // Wardrobe + hanging maroon shop jacket (x = -2.4)
  addBox(r204, 1.32, 2.42, 0.82, '#382216', -2.4, 1.21, -1.0);
  addBox(r204, 0.52, 0.85, 0.08, '#5a2128', -1.55, 1.65, -1.4); // shop jacket on hook
  // Messy desk + glowing monitor + beer bottles + chair (x = 0.2)
  addBox(r204, 1.55, 0.78, 0.85, '#472c1b', 0.2, 0.39, -0.95);
  addBox(r204, 0.62, 0.42, 0.06, '#0f172a', 0.15, 1.05, -1.12); // monitor
  addBox(r204, 0.56, 0.36, 0.04, '#38bdf8', 0.15, 1.05, -1.08); // screen glow
  [0.65, 0.8].forEach((bx) => {
    addBox(r204, 0.09, 0.24, 0.09, '#15803d', bx, 0.9, -0.88);
  });
  addBox(r204, 0.5, 0.5, 0.5, '#1e293b', 0.25, 0.25, -0.35);
  // Unmade dark bed + hidden metal lockbox underneath (x = 3.1)
  addBox(r204, 2.45, 0.45, 1.25, '#2b1d15', 3.1, 0.28, -0.75);
  addBox(r204, 2.3, 0.24, 1.15, '#334155', 3.1, 0.58, -0.75);
  addBox(r204, 1.35, 0.26, 1.18, '#1e293b', 3.4, 0.6, -0.75);
  addBox(r204, 0.62, 0.22, 0.48, '#475569', 2.85, 0.11, -0.32); // hidden metal box!
  addBox(r204, 0.12, 0.14, 0.06, '#d4af37', 2.85, 0.12, -0.07); // lock

  // 5. Room 304 (ห้องพริม ชั้น 3 — จุดเกิดเหตุ!)
  const r304 = createShell('room304', true, '#b5d6ff', '165, 205, 255', 1.25, true, -1.6, false);
  // October 14 wall calendar circled in red!
  const cal304 = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.78),
    new THREE.MeshStandardMaterial({ map: calOct })
  );
  cal304.position.set(0.1, 2.15, -1.46);
  r304.add(cal304);
  // Faded floral floor rug + scattered fallen books/photos
  const rug304 = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 1.4),
    new THREE.MeshStandardMaterial({ map: createRugTexture('#4c2b36', '#c4969e'), roughness: 0.92 })
  );
  rug304.rotation.x = -Math.PI / 2;
  rug304.position.set(1.5, 0.015, 0.2);
  r304.add(rug304);
  addBox(r304, 0.34, 0.05, 0.44, '#3b82f6', -1.2, 0.03, -0.35);
  addBox(r304, 0.32, 0.05, 0.42, '#cbd5e1', -0.95, 0.05, -0.15);
  // Overturned wooden chair (x = -0.3)
  const chair = addBox(r304, 0.55, 0.55, 0.55, '#472d1d', -0.3, 0.28, -0.55);
  chair.rotation.z = 1.15;
  // Detailed Vanity dressing table + cracked bloody mirror + perfume + RED DIARY (x = 1.4)
  addBox(r304, 1.45, 0.78, 0.74, '#3d2419', 1.4, 0.39, -1.02);
  const vanityMirror = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 1.15),
    new THREE.MeshStandardMaterial({ map: bloodMirrorTex, metalness: 0.45, roughness: 0.22 })
  );
  vanityMirror.position.set(1.4, 1.42, -1.36);
  r304.add(vanityMirror);
  addBox(r304, 0.1, 0.2, 0.1, '#f472b6', 0.95, 0.88, -0.98); // perfume bottle
  addBox(r304, 0.32, 0.06, 0.4, '#991b1b', 1.65, 0.82, -0.92); // glowing red diary!
  const diaryGlow = new THREE.PointLight('#ef4444', 0.6, 2.5, 1.5);
  diaryGlow.position.set(1.65, 1.05, -0.75);
  r304.add(diaryGlow);
  roomLights.push({ room: 'room304', light: diaryGlow, baseIntensity: 0.6 });
  // Dusty bed with pink-grey blanket & fallen pillow (x = 3.6)
  addBox(r304, 0.12, 1.05, 1.26, '#332118', 2.48, 0.52, -0.78);
  addBox(r304, 2.25, 0.38, 1.22, '#332118', 3.6, 0.19, -0.78);
  addBox(r304, 2.15, 0.24, 1.12, '#94a3b8', 3.6, 0.48, -0.78);
  addBox(r304, 1.4, 0.26, 1.14, '#5e3c47', 3.9, 0.5, -0.78);
  addBox(r304, 0.48, 0.14, 0.68, '#cbd5e1', 2.65, 0.08, 0.1); // fallen pillow on floor

  // 6. 24-Seven Convenience Store Interior ('seven24') — Clean crisp Thai convenience store
  const seven = createShell('seven24', false, '#e2e8f0', '225, 240, 255', 1.15, false);
  addBox(seven, 12.2, 3.9, 0.08, '#dce5ef', 0, 2.0, -1.49, 0.72);
  addBox(seven, 0.1, 3.9, 4.8, '#d5dfe9', -5.9, 2.0, 0.6, 0.72);
  addBox(seven, 0.1, 3.9, 4.8, '#d5dfe9', 5.9, 2.0, 0.6, 0.72);
  addBox(seven, 12.0, 0.08, 4.8, '#cbd5e1', 0, 3.96, 0.6, 0.72);
  addBox(seven, 12.0, 0.04, 4.8, '#cbd5e1', 0, 0.02, 0.6, 0.55);
  [-2.6, 2.6].forEach((lx) => {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.08, 0.55),
      new THREE.MeshBasicMaterial({ color: '#e2e8f0' })
    );
    panel.position.set(lx, 3.88, 0.5);
    seven.add(panel);
    const ledPt = new THREE.PointLight('#eef6ff', 0.95, 13, 1.2);
    ledPt.position.set(lx, 3.45, 1.75);
    seven.add(ledPt);
    roomLights.push({ room: 'seven24', light: ledPt, baseIntensity: 0.95 });
  });
  addBox(seven, 12.0, 0.2, 0.05, '#f97316', 0, 3.42, -1.43);
  addBox(seven, 12.0, 0.18, 0.05, '#16a34a', 0, 3.22, -1.43);
  addBox(seven, 12.0, 0.14, 0.05, '#ef4444', 0, 3.05, -1.43);

  const rackX = -2.95;
  addBox(seven, 0.96, 1.58, 0.04, '#475569', rackX, 0.82, -1.38, 0.65);
  [-3.43, -2.47].forEach((rx) => addBox(seven, 0.05, 1.58, 0.56, '#cbd5e1', rx, 0.82, -1.12, 0.4));
  [0.32, 0.78, 1.24, 1.58].forEach((sy, si) => {
    addBox(seven, 0.94, 0.04, 0.54, '#f8fafc', rackX, sy, -1.12, 0.35);
    if (si < 3) addBox(seven, 0.94, 0.04, 0.03, si % 2 === 0 ? '#16a34a' : '#f97316', rackX, sy, -0.84);
  });
  [-3.22, -2.95, -2.68].forEach((sx, si) => {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.25, 0.09),
      new THREE.MeshStandardMaterial({ color: ['#ef4444', '#facc15', '#22c55e'][si], roughness: 0.35 })
    );
    bag.position.set(sx, 1.4, -1.04);
    bag.rotation.x = -0.18;
    seven.add(bag);
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.065, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: ['#f97316', '#dc2626', '#fde047'][si], roughness: 0.3 })
    );
    cup.position.set(sx, 0.88, -1.02);
    seven.add(cup);
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.015, 12),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 })
    );
    lid.position.set(sx, 0.96, -1.02);
    seven.add(lid);
    addBox(seven, 0.19, 0.26, 0.14, ['#ec4899', '#3b82f6', '#eab308'][si], sx, 0.48, -1.04, 0.4);
  });

  const addShelfBottle = (bx: number, by: number, bz: number, bodyCol: string, labelCol: string, tall = false) => {
    const h = tall ? 0.26 : 0.2;
    const r = tall ? 0.052 : 0.048;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, 10),
      new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.2, metalness: 0.08 })
    );
    body.position.set(bx, by + h / 2, bz);
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.42, r * 0.92, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.2 })
    );
    neck.position.set(bx, by + h + 0.03, bz);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.46, r * 0.46, 0.025, 10),
      new THREE.MeshStandardMaterial({ color: labelCol, roughness: 0.3 })
    );
    cap.position.set(bx, by + h + 0.07, bz);
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(r + 0.003, r + 0.003, h * 0.48, 10),
      new THREE.MeshStandardMaterial({ color: labelCol, roughness: 0.35 })
    );
    label.position.set(bx, by + h * 0.52, bz);
    seven.add(body, neck, cap, label);
  };

  addBox(seven, 2.18, 2.45, 0.06, '#e0f2fe', -1.2, 1.24, -1.42, 0.25);
  [-2.27, -0.13].forEach((cx) => addBox(seven, 0.08, 2.45, 0.68, '#334155', cx, 1.24, -1.1, 0.4));
  addBox(seven, 2.22, 0.22, 0.72, '#0f172a', -1.2, 2.38, -1.08, 0.35);
  addBox(seven, 2.18, 0.14, 0.68, '#1e293b', -1.2, 0.08, -1.1, 0.5);
  addBox(seven, 0.07, 2.15, 0.08, '#1e293b', -1.2, 1.2, -0.76, 0.35);
  [-1.34, -1.06].forEach((hx) => addBox(seven, 0.025, 0.55, 0.05, '#cbd5e1', hx, 1.22, -0.7, 0.2));
  const coolerLight = new THREE.PointLight('#bae6fd', 0.85, 4.5, 1.2);
  coolerLight.position.set(-1.2, 2.1, -0.95);
  seven.add(coolerLight);
  roomLights.push({ room: 'seven24', light: coolerLight, baseIntensity: 0.85 });
  [0.52, 1.08, 1.62].forEach((sy, si) => {
    addBox(seven, 2.06, 0.03, 0.54, '#cbd5e1', -1.2, sy, -1.12, 0.3);
    const bodyPalette = ['#38bdf8', '#dc2626', '#22c55e', '#f59e0b', '#7c3aed', '#ec4899'];
    const labelPalette = ['#ffffff', '#fef08a', '#dcfce7', '#ffedd5', '#ede9fe', '#fce7f3'];
    [-2.02, -1.72, -1.44, -0.96, -0.68, -0.4].forEach((bx, bi) => {
      const cIdx = (bi + si) % bodyPalette.length;
      addShelfBottle(bx, sy + 0.02, -0.98, bodyPalette[cIdx], labelPalette[cIdx], si === 2);
      addShelfBottle(bx + 0.06, sy + 0.02, -1.2, bodyPalette[(cIdx + 2) % 6], '#ffffff', false);
    });
  });
  const chGlass = new THREE.Mesh(
    new THREE.BoxGeometry(2.12, 2.1, 0.03),
    new THREE.MeshStandardMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.22, roughness: 0.08, depthWrite: false })
  );
  chGlass.position.set(-1.2, 1.2, -0.74);
  seven.add(chGlass);

  addBox(seven, 1.65, 2.45, 0.06, '#fef3c7', 0.85, 1.24, -1.42, 0.35);
  [0.05, 1.65].forEach((cx) => addBox(seven, 0.08, 2.45, 0.68, '#334155', cx, 1.24, -1.1, 0.4));
  addBox(seven, 1.68, 0.22, 0.72, '#1e293b', 0.85, 2.38, -1.08, 0.4);
  addBox(seven, 1.65, 0.14, 0.68, '#1e293b', 0.85, 0.08, -1.1, 0.5);
  [0.52, 1.08, 1.62].forEach((sy, si) => {
    addBox(seven, 1.54, 0.03, 0.54, '#cbd5e1', 0.85, sy, -1.12, 0.3);
    if (si >= 1) {
      [0.32, 0.58, 0.85, 1.12, 1.38].forEach((lx, li) => {
        addShelfBottle(lx, sy + 0.02, -1.0, li % 2 === 0 ? '#14532d' : '#78350f', '#facc15', true);
        addShelfBottle(lx + 0.05, sy + 0.02, -1.22, '#0f172a', '#cbd5e1', true);
      });
    } else {
      [0.45, 0.85, 1.25].forEach((bx, bi) => {
        addBox(seven, 0.28, 0.08, 0.24, '#18181b', bx, sy + 0.06, -1.02, 0.4);
        addBox(seven, 0.24, 0.05, 0.2, ['#facc15', '#fb923c', '#ef4444'][bi], bx, sy + 0.11, -1.02, 0.4);
      });
    }
  });
  const cabGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 2.1, 0.03),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', transparent: true, opacity: 0.2, roughness: 0.08, depthWrite: false })
  );
  cabGlass.position.set(0.85, 1.2, -0.74);
  seven.add(cabGlass);

  addBox(seven, 2.7, 1.02, 0.9, '#ffffff', 3.25, 0.51, -0.65);
  addBox(seven, 2.75, 0.12, 0.96, '#16a34a', 3.25, 1.04, -0.65);
  addBox(seven, 0.48, 0.08, 0.4, '#cbd5e1', 2.25, 1.14, -0.58, 0.3);
  addBox(seven, 0.48, 0.06, 0.4, '#dc2626', 2.25, 1.58, -0.58, 0.4);
  const bunGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.4, 0.36),
    new THREE.MeshStandardMaterial({ color: '#fef9c3', transparent: true, opacity: 0.28, roughness: 0.08, depthWrite: false })
  );
  bunGlass.position.set(2.25, 1.38, -0.58);
  seven.add(bunGlass);
  [2.16, 2.34].forEach((bx) => {
    [1.24, 1.42].forEach((by) => {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.7 }));
      bun.scale.set(1.1, 0.78, 1.1);
      bun.position.set(bx, by, -0.58);
      seven.add(bun);
    });
  });
  addBox(seven, 0.52, 0.42, 0.35, '#0f172a', 2.95, 1.28, -0.58);
  addBox(seven, 0.46, 0.32, 0.05, '#38bdf8', 2.95, 1.28, -0.4);
  addBox(seven, 0.54, 0.52, 0.42, '#cbd5e1', 4.18, 1.34, -0.72, 0.3);
  [4.04, 4.32].forEach((sx, si) => {
    const dome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.26, 12),
      new THREE.MeshStandardMaterial({ color: si === 0 ? '#ef4444' : '#38bdf8', roughness: 0.15, transparent: true, opacity: 0.85 })
    );
    dome.position.set(sx, 1.72, -0.72);
    seven.add(dome);
  });
  const storeClerk = makeLitCharacter(clerkTex, 1.48, 2.2);
  storeClerk.position.set(3.4, 1.02, -1.05);
  seven.add(storeClerk);
}
