import * as THREE from 'three';
import { createPbrMaterial } from '../../art/PbrTextureFactory';
import { createLightHaloSprite, Dorm3DLightPool } from '../Dorm3DLightPool';
import { WorldCollider3D } from '../WorldCollider3D';
import {
  animateIsaanHuman,
  ArticulatedIsaanRig,
  createIsaan3DHuman,
  poseIsaanHumanSeated,
} from './Isaan3DCharacters';
import {
  addInteractHitbox,
  buildIsaanTree,
  IsaanInteractTarget,
  makeThaiSignTex,
} from './Isaan3DShared';

export interface WestVillage3DRefs {
  group: THREE.Group;
  hauntedSwingPivot: THREE.Group;
  rocketGroup: THREE.Group;
  rocketSmoke: THREE.Mesh;
  rocketFlame: THREE.Sprite;
  takianWisps: THREE.Sprite[];
  festivalCrowd: ArticulatedIsaanRig[];
  marketNpcs: { rig: ArticulatedIsaanRig; phase: number }[];
  drunkNpc: ArticulatedIsaanRig;
  festivalGroup: THREE.Group;
}

function buildMarketStall(
  parent: THREE.Object3D,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool,
  x: number,
  z: number,
  title: string,
  subtitle: string,
  awningColor: string,
  tableColor: string,
  propsBuilder?: (group: THREE.Group) => void
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);

  const postMat = new THREE.MeshStandardMaterial({ color: '#4c3828', roughness: 0.85 });
  const awningMat = new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.8 });
  const tableMat = new THREE.MeshStandardMaterial({ color: tableColor, roughness: 0.82 });

  // 4 solid grounded poles
  for (const px of [-1.75, 1.75]) {
    for (const pz of [-1.1, 1.1]) {
      const h = pz < 0 ? 2.85 : 2.55;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, h, 8), postMat);
      post.position.set(px, h * 0.5, pz);
      post.castShadow = true;
      g.add(post);
    }
  }

  // Slanted canopy roof resting on poles
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.1, 2.75), awningMat);
  roof.position.set(0, 2.72, 0);
  roof.rotation.x = 0.14;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Thai signboard mounted cleanly on front fascia
  const signTex = makeThaiSignTex(title, subtitle, '#fdf6e3', '#3b1d12', awningColor);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.62, 0.06),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65 })
  );
  sign.position.set(0, 2.48, 1.22);
  g.add(sign);

  // Counter table
  const table = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.88, 1.05), tableMat);
  table.position.set(0, 0.44, 0.45);
  table.castShadow = true;
  table.receiveShadow = true;
  g.add(table);

  // Hanging warm market bulb + light node
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe9b8',
    emissive: '#ffbb52',
    emissiveIntensity: 1.4,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), bulbMat);
  bulb.position.set(0, 2.24, 0.42);
  g.add(bulb);
  const halo = createLightHaloSprite('#ffd07a', 0.9, 0.36);
  halo.position.set(0, 2.24, 0.42);
  g.add(halo);

  lightPool.addNode({
    id: `stall_light_${x.toFixed(1)}`,
    x,
    y: 2.24,
    z: z + 0.42,
    color: '#ffc970',
    baseIntensity: 2.0,
    distance: 9.5,
    decay: 1.5,
    floor: 0,
    flickerSeed: Math.abs(x) * 0.13,
    corridorBreakerAffected: false,
    bulbMat,
    haloSprite: halo,
    haloBaseOpacity: 0.36,
  });

  // Grounded collider for table/back of stall (walkable in front)
  collider.addBox(`stall_${x.toFixed(1)}`, x, 0.9, z - 0.1, 3.3, 1.8, 2.1, false, true);

  propsBuilder?.(g);
  return g;
}

export function buildIsaan3DWestVillage(
  scene: THREE.Scene,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool,
  targets: IsaanInteractTarget[]
): WestVillage3DRefs {
  const group = new THREE.Group();
  scene.add(group);

  const teakMat = createPbrMaterial('teak_plank', 2, 2);
  const zincMat = createPbrMaterial('zinc_rust', 2, 1);
  const stuccoMat = createPbrMaterial('stucco_shop', 2, 1);
  const thatchMat = createPbrMaterial('thatch_roof', 2, 1);

  const marketNpcs: { rig: ArticulatedIsaanRig; phase: number }[] = [];
  const festivalCrowd: ArticulatedIsaanRig[] = [];

  // 1. West Checkpoint Boom Barrier (-120.5)
  {
    const gate = new THREE.Group();
    gate.position.set(-120.5, 0, 5.6);
    group.add(gate);
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.35, 0.32),
      new THREE.MeshStandardMaterial({ color: '#d44234', roughness: 0.7 })
    );
    post.position.set(0, 0.675, -2.9);
    gate.add(post);
    const boom = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 6.2),
      new THREE.MeshStandardMaterial({ color: '#f2e8d4', roughness: 0.65 })
    );
    boom.position.set(0, 1.15, 0);
    gate.add(boom);
    collider.addBox('west_border', -120.5, 2.0, -4.0, 1.2, 4.0, 32.0, false, true);
  }

  // 2. Ban Thung Primary School (-113.5) — Walk-in open classroom + Flagpole (-109.75) + Haunted Swing (-108.35)
  {
    const sx = -113.5;
    const sz = -6.8;
    const school = new THREE.Group();
    school.position.set(sx, 0, sz);
    group.add(school);

    // Raised wooden classroom deck (walkable ramp up from front)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.45, 5.6), teakMat);
    deck.position.set(0, 0.225, 0);
    deck.receiveShadow = true;
    school.add(deck);
    collider.addPlatform(sx, sz, 8.8, 5.6, 0.45);
    collider.addRamp({
      id: 'school_steps',
      minX: sx - 2.2,
      maxX: sx + 2.2,
      minZ: sz + 2.7,
      maxZ: sz + 3.6,
      axis: 'z',
      startCoord: sz + 3.6,
      endCoord: sz + 2.7,
      startY: 0,
      endY: 0.45,
      active: true,
    });

    // Back & side walls (open front so player walks directly into classroom!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.2, 0.2), teakMat);
    backWall.position.set(0, 2.05, -2.7);
    school.add(backWall);
    collider.addBox('school_back', sx, 2.0, sz - 2.7, 8.8, 3.4, 0.3, true, true);

    for (const side of [-4.3, 4.3]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 5.6), teakMat);
      sideWall.position.set(side, 2.05, 0);
      school.add(sideWall);
      collider.addBox(`school_side_${side}`, sx + side, 2.0, sz, 0.3, 3.4, 5.6, true, true);
    }

    // Pitched tin roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 6.6), zincMat);
    roof.position.set(0, 3.85, 0.15);
    roof.rotation.x = 0.12;
    roof.castShadow = true;
    school.add(roof);

    // School Signboard
    const signTex = makeThaiSignTex('โรงเรียนบ้านทุ่งวิทยา', 'สพป. เขตชนบทอีสาน', '#1d3a5c', '#f5e4b8', '#d4a644');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.85, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 })
    );
    sign.position.set(0, 3.35, 2.95);
    school.add(sign);

    // Chalkboard inside classroom
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.35, 0.06),
      new THREE.MeshStandardMaterial({ color: '#1b3d2b', roughness: 0.9 })
    );
    board.position.set(0, 2.05, -2.56);
    school.add(board);

    // Teacher standing at front
    const teacher = createIsaan3DHuman('teacher');
    teacher.root.position.set(-2.2, 0.45, -1.6);
    teacher.root.rotation.y = 0.5;
    school.add(teacher.root);
    marketNpcs.push({ rig: teacher, phase: 0.5 });

    // 4 Desks with naturally seated students (bent knees!)
    const deskMat = new THREE.MeshStandardMaterial({ color: '#7a5230', roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const dx = -2.1 + (i % 2) * 2.8;
      const dz = i < 2 ? 0.15 : 1.55;
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.68, 0.58), deskMat);
      desk.position.set(dx, 0.45 + 0.34, dz - 0.36);
      school.add(desk);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.38, 0.34), deskMat);
      bench.position.set(dx, 0.45 + 0.19, dz + 0.16);
      school.add(bench);

      const st = createIsaan3DHuman('student');
      st.root.position.set(dx, 0.45 + 0.38, dz + 0.14);
      st.root.rotation.y = Math.PI;
      poseIsaanHumanSeated(st, -0.34);
      school.add(st.root);
      marketNpcs.push({ rig: st, phase: i * 1.1 });
    }

    addInteractHitbox(group, 'school_board', sx, 1.6, sz + 1.2, 3.2, 2.4, 2.4, targets);

    // Flagpole (-109.75)
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.08, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e6ec', roughness: 0.4, metalness: 0.4 })
    );
    pole.position.set(-109.75, 3.1, -2.5);
    group.add(pole);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.68, 0.03),
      new THREE.MeshStandardMaterial({ color: '#b82428', roughness: 0.8 })
    );
    flag.position.set(-109.18, 5.75, -2.5);
    group.add(flag);
  }

  // Haunted Swing (-108.35)
  const hauntedSwingPivot = new THREE.Group();
  {
    const swx = -108.35;
    const swz = -3.4;
    const frameMat = new THREE.MeshStandardMaterial({ color: '#58626c', metalness: 0.5, roughness: 0.6 });
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8), frameMat);
    topBar.rotation.z = Math.PI * 0.5;
    topBar.position.set(swx, 2.65, swz);
    group.add(topBar);
    for (const side of [-1.05, 1.05]) {
      const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 8), frameMat);
      legF.position.set(swx + side, 1.35, swz + 0.42);
      legF.rotation.x = -0.15;
      group.add(legF);
      const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 8), frameMat);
      legB.position.set(swx + side, 1.35, swz - 0.42);
      legB.rotation.x = 0.15;
      group.add(legB);
    }
    hauntedSwingPivot.position.set(swx, 2.65, swz);
    group.add(hauntedSwingPivot);
    const chainMat = new THREE.MeshStandardMaterial({ color: '#2b2e34', metalness: 0.6 });
    for (const cx of [-0.36, 0.36]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.85, 6), chainMat);
      chain.position.set(cx, -0.92, 0);
      hauntedSwingPivot.add(chain);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.32), teakMat);
    seat.position.set(0, -1.85, 0);
    hauntedSwingPivot.add(seat);
  }

  // 3. Village Welcome Archway (-104.5) spanning over the village road
  {
    const ax = -104.5;
    const archMat = new THREE.MeshStandardMaterial({ color: '#9c3226', roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#dfb248', metalness: 0.5, roughness: 0.35 });
    for (const az of [1.8, 10.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.55), archMat);
      col.position.set(ax, 2.6, az);
      col.castShadow = true;
      group.add(col);
      collider.addBox(`arch_col_${az}`, ax, 2.6, az, 0.65, 5.2, 0.65, true, true);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.15, 9.2), archMat);
    beam.position.set(ax, 5.1, 6.0);
    group.add(beam);
    const archTex = makeThaiSignTex('ยินดีต้อนรับ บ้านทุ่งอีสาน', 'ดินแดนหมอลำ • บุญบั้งไฟแสน', '#6e1d16', '#f7df94', '#dfb248', 768, 160);
    for (const dir of [-1, 1]) {
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(7.8, 0.95),
        new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.5 })
      );
      banner.position.set(ax + dir * 0.37, 5.1, 6.0);
      banner.rotation.y = dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      group.add(banner);
    }
    // Giant golden decorative Khaen crest atop archway
    for (let p = -3; p <= 3; p++) {
      const h = 1.8 - Math.abs(p) * 0.14;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, h, 8), goldMat);
      pipe.position.set(ax, 5.75 + h * 0.5, 6.0 + p * 0.18);
      group.add(pipe);
    }
  }

  // 4. Twin Takian Trees & 7-Color Sacred Cloth Shrine (-96.5)
  const takianWisps: THREE.Sprite[] = [];
  {
    const tx = -96.5;
    const tz = -6.2;
    const t1 = buildIsaanTree(tx - 1.1, tz, 8.4, '#1b361a', false);
    const t2 = buildIsaanTree(tx + 1.2, tz - 0.5, 7.6, '#1f3d1d', false);
    group.add(t1, t2);
    // 7-color Thai silk cloths wrapped around trunks
    const clothColors = ['#d93838', '#e68a2e', '#ebd13b', '#38a64c', '#3488c9', '#7b4cb8', '#e06da8'];
    for (let i = 0; i < clothColors.length; i++) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.4, 0.18, 12),
        new THREE.MeshStandardMaterial({ color: clothColors[i], roughness: 0.72 })
      );
      band.position.set(tx - 1.1, 1.25 + i * 0.19, tz);
      group.add(band);
    }
    // Wooden shrine beside trees
    const shrine = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.9, 0.9), teakMat);
    shrine.position.set(tx + 0.1, 1.55, tz + 1.6);
    group.add(shrine);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.2, 8), teakMat);
    post.position.set(tx + 0.1, 0.6, tz + 1.6);
    group.add(post);
    const sRoof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.75, 4), new THREE.MeshStandardMaterial({ color: '#8f2920' }));
    sRoof.position.set(tx + 0.1, 2.35, tz + 1.6);
    sRoof.rotation.y = Math.PI * 0.25;
    group.add(sRoof);

    collider.addBox('takian_shrine', tx, 1.5, tz + 0.5, 3.6, 3.0, 3.0, false, true);
    addInteractHitbox(group, 'takian_shrine', tx, 1.4, tz + 1.8, 3.2, 2.4, 2.2, targets);

    for (let w = 0; w < 3; w++) {
      const wisp = createLightHaloSprite('#74ff98', 0.65, 0.45);
      wisp.position.set(tx - 1.5 + w * 1.5, 1.4 + w * 0.4, tz + 1.4);
      group.add(wisp);
      takianWisps.push(wisp);
    }
  }

  // 5. Jae Tan Show-huay Store (-89.5) — Walk-in open storefront
  {
    const jx = -89.5;
    const jz = -5.6;
    const store = new THREE.Group();
    store.position.set(jx, 0, jz);
    group.add(store);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 4.6), stuccoMat);
    floor.position.set(0, 0.07, 0);
    floor.receiveShadow = true;
    store.add(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.2, 0.2), stuccoMat);
    back.position.set(0, 1.6, -2.2);
    store.add(back);
    collider.addBox('jetan_back', jx, 1.6, jz - 2.2, 6.4, 3.2, 0.3, true, true);
    for (const side of [-3.1, 3.1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 4.6), stuccoMat);
      sw.position.set(side, 1.6, 0);
      store.add(sw);
      collider.addBox(`jetan_s_${side}`, jx + side, 1.6, jz, 0.3, 3.2, 4.6, true, true);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.18, 5.4), zincMat);
    roof.position.set(0, 3.35, 0.25);
    roof.rotation.x = 0.12;
    store.add(roof);

    const signTex = makeThaiSignTex('ร้านเจ๊แตน โชห่วย', 'ถ่านไฟฉาย • น้ำดื่ม • ของชำ • เติมเงิน', '#225941', '#fff5d6', '#e8c454');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.82, 0.08),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 })
    );
    sign.position.set(0, 2.95, 2.45);
    store.add(sign);

    // Drink chiller & Boonterm kiosk
    const chiller = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.95, 0.8),
      new THREE.MeshStandardMaterial({ color: '#d4e8f5', emissive: '#3e6e8f', emissiveIntensity: 0.35 })
    );
    chiller.position.set(-2.1, 1.05, -1.5);
    store.add(chiller);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.92, 0.85), teakMat);
    counter.position.set(0.7, 0.46, 0.55);
    store.add(counter);
    collider.addBox('jetan_counter', jx + 0.7, 0.5, jz + 0.55, 2.8, 1.0, 0.9, false, true);

    const boonterm = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 1.55, 0.45),
      new THREE.MeshStandardMaterial({ color: '#e07b1e', roughness: 0.45 })
    );
    boonterm.position.set(3.55, 0.78, 1.9);
    store.add(boonterm);

    const jeTan = createIsaan3DHuman('je_tan');
    jeTan.root.position.set(0.7, 0.14, -0.35);
    store.add(jeTan.root);
    marketNpcs.push({ rig: jeTan, phase: 1.4 });

    lightPool.addNode({
      id: 'jetan_light',
      x: jx,
      y: 2.85,
      z: jz + 0.6,
      color: '#fff1d0',
      baseIntensity: 2.6,
      distance: 11,
      decay: 1.4,
      floor: 0,
      flickerSeed: 0.8,
      corridorBreakerAffected: false,
    });

    addInteractHitbox(group, 'je_tan_store', jx + 0.7, 1.2, jz + 1.5, 3.6, 2.2, 2.0, targets);
  }

  // 6. West Songthaew Bus Shelter (-82.0)
  {
    const bx = -82.0;
    const bz = -2.1;
    const shelter = new THREE.Group();
    shelter.position.set(bx, 0, bz);
    group.add(shelter);
    for (const px of [-1.8, 1.8]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 8), teakMat);
      p.position.set(px, 1.3, -0.7);
      shelter.add(p);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 2.1), zincMat);
    roof.position.set(0, 2.65, -0.1);
    roof.rotation.x = 0.14;
    shelter.add(roof);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 0.56), teakMat);
    bench.position.set(0, 0.225, -0.5);
    shelter.add(bench);
    const signTex = makeThaiSignTex('ท่ารถสองแถวบ้านทุ่ง', 'สาย ตลาดสด - วัดป่า - งานวัด', '#1c4f82', '#ffffff', '#e6c24a');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.55, 0.06),
      new THREE.MeshStandardMaterial({ map: signTex })
    );
    sign.position.set(0, 2.38, 0.85);
    shelter.add(sign);

    // 2 naturally seated waiters
    for (let i = 0; i < 2; i++) {
      const waiter = createIsaan3DHuman('villager', i === 0 ? '#5b7c62' : '#7a4d5c');
      waiter.root.position.set(-0.7 + i * 1.4, 0.45, -0.45);
      poseIsaanHumanSeated(waiter, -0.36);
      shelter.add(waiter.root);
      marketNpcs.push({ rig: waiter, phase: i * 1.9 });
    }
    collider.addBox('west_songthaew_bench', bx, 0.8, bz - 0.6, 3.6, 1.6, 1.0, false, true);
    addInteractHitbox(group, 'songthaew_west', bx, 1.2, bz + 0.5, 3.4, 2.2, 2.0, targets);
  }

  // 7. Drunk Villager (-71.0)
  const drunkNpc = createIsaan3DHuman('drunk');
  drunkNpc.root.position.set(-71.0, 0, -0.8);
  group.add(drunkNpc.root);
  addInteractHitbox(group, 'drunk_villager', -71.0, 1.0, -0.8, 1.8, 2.0, 1.8, targets);

  // 8. Boon Bang Fai Rocket Launch Tower (-67.5)
  const festivalGroup = new THREE.Group();
  group.add(festivalGroup);
  const rocketGroup = new THREE.Group();
  const rocketSmoke = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#d8d4cc', transparent: true, opacity: 0.45 })
  );
  const rocketFlame = createLightHaloSprite('#ff8c32', 1.8, 0.75);
  {
    const rx = -67.5;
    const rz = -9.5;
    const bambooMat = new THREE.MeshStandardMaterial({ color: '#9c8652', roughness: 0.86 });
    // Bamboo launch scaffold
    for (const px of [-1.2, 1.2]) {
      for (const pz of [-1.0, 1.0]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 9.2, 8), bambooMat);
        pole.position.set(rx + px, 4.6, rz + pz);
        festivalGroup.add(pole);
      }
    }
    for (let lv = 1; lv <= 4; lv++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 2.2), bambooMat);
      bar.position.set(rx, lv * 2.1, rz);
      festivalGroup.add(bar);
    }
    const rSignTex = makeThaiSignTex('ลานบุญบั้งไฟแสน', 'ประเพณีขอฝนบ้านทุ่งอีสาน', '#7a1f1a', '#ffe89c', '#dfb248');
    const rSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.75, 0.08),
      new THREE.MeshStandardMaterial({ map: rSignTex })
    );
    rSign.position.set(rx, 2.4, rz + 1.25);
    festivalGroup.add(rSign);

    // Rocket body
    rocketGroup.position.set(rx, 4.4, rz);
    rocketGroup.rotation.z = -0.18;
    festivalGroup.add(rocketGroup);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.18, 3.4, 10),
      new THREE.MeshStandardMaterial({ color: '#d8382e', roughness: 0.5 })
    );
    tube.position.y = 1.7;
    rocketGroup.add(tube);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 4.2, 6), bambooMat);
    tail.position.y = -2.1;
    rocketGroup.add(tail);
    rocketFlame.position.set(0, -0.1, 0);
    rocketGroup.add(rocketFlame);
    rocketSmoke.position.set(rx, 1.6, rz);
    festivalGroup.add(rocketSmoke);

    // 5 cheering spectators
    const crowdShirts = ['#c94c4c', '#3c7a89', '#d49a3a', '#6b4c8c', '#4a7c59'];
    for (let i = 0; i < 5; i++) {
      const sp = createIsaan3DHuman('villager', crowdShirts[i]);
      sp.root.position.set(rx - 3.6 + i * 1.8, 0, rz + 4.4 + (i % 2) * 0.7);
      sp.root.rotation.y = Math.PI;
      festivalGroup.add(sp.root);
      festivalCrowd.push(sp);
    }
    collider.addBox('bangfai_tower', rx, 2.0, rz, 3.0, 4.0, 2.6, false, true);
  }

  // 9. Village Fresh Market (-57.8 .. -24.5)
  // -57.8 Somtam Mae Lamyai
  buildMarketStall(group, collider, lightPool, -57.8, -4.6, 'ส้มตำแม่ลำไย', 'ตำปูปลาร้า • ไก่ย่าง • ข้าวเหนียว', '#b83c2e', '#6e472c');
  const somtamNpc = createIsaan3DHuman('villager', '#c45468');
  somtamNpc.root.position.set(-57.8, 0, -5.2);
  group.add(somtamNpc.root);
  marketNpcs.push({ rig: somtamNpc, phase: 0.2 });

  // -52.5 Yai Sai's Rustic Timber Cottage + Blood-Smelling Jar (-50.2)
  {
    const yx = -52.5;
    const yz = -7.2;
    const cottage = new THREE.Group();
    cottage.position.set(yx, 0, yz);
    group.add(cottage);
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 4.2), teakMat);
    body.position.set(0, 1.4, 0);
    body.castShadow = true;
    cottage.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 1.9, 4), thatchMat);
    roof.position.set(0, 3.7, 0);
    roof.rotation.y = Math.PI * 0.25;
    cottage.add(roof);
    collider.addBox('yaisai_house', yx, 1.5, yz, 5.4, 3.0, 4.4, true, true);

    const yaiSai = createIsaan3DHuman('yai_sai');
    yaiSai.root.position.set(yx + 0.4, 0, yz + 2.85);
    group.add(yaiSai.root);
    marketNpcs.push({ rig: yaiSai, phase: 2.2 });
    addInteractHitbox(group, 'npc_yai_sai', yx + 0.4, 1.0, yz + 2.85, 2.0, 2.2, 2.0, targets);

    // Blood-smelling earthen jar (-50.2)
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.24, 0.78, 12),
      new THREE.MeshStandardMaterial({ color: '#4a2b1c', roughness: 0.72 })
    );
    jar.position.set(-50.2, 0.39, -4.4);
    jar.castShadow = true;
    group.add(jar);
    addInteractHitbox(group, 'blood_jar', -50.2, 0.6, -4.4, 1.4, 1.4, 1.4, targets);
  }

  // -48.2 Fruit & Veg Stall
  buildMarketStall(group, collider, lightPool, -48.2, -4.6, 'ผักพื้นบ้านสดใหม่', 'ยอดแค • ผักหวาน • พริกสด', '#387a42', '#684a2d');

  // -44.0 Hia Tee Pork Butcher
  buildMarketStall(group, collider, lightPool, -44.0, -4.6, 'เขียงหมูเฮียตี๋', 'เนื้อหมูสด • เครื่องใน • เลือดสด', '#9e2626', '#7a5a42');
  const butcher = createIsaan3DHuman('butcher');
  butcher.root.position.set(-44.0, 0, -5.2);
  group.add(butcher.root);
  marketNpcs.push({ rig: butcher, phase: 0.9 });
  addInteractHitbox(group, 'npc_butcher', -44.0, 1.1, -3.7, 2.6, 2.2, 2.2, targets);

  // -40.0 Pha Khao Ma & Garlands
  buildMarketStall(group, collider, lightPool, -40.0, -4.6, 'ผ้าขาวม้า & พวงมาลัย', 'ดอกดาวเรือง • ผ้าไหมมัดหมี่', '#8c3c72', '#6e4c36');

  // -36.0 Market Archway + Pa Bua Fish/Frog Stall
  buildMarketStall(group, collider, lightPool, -36.0, -4.6, 'แผงปลาป้าบัว', 'ปลาช่อนนา • ปลาดุก • กบนา', '#2b6b7d', '#5c4b3a');
  const fishNpc = createIsaan3DHuman('fish_vendor');
  fishNpc.root.position.set(-36.0, 0, -5.2);
  group.add(fishNpc.root);
  marketNpcs.push({ rig: fishNpc, phase: 1.7 });
  addInteractHitbox(group, 'npc_fish_vendor', -36.0, 1.1, -3.7, 2.6, 2.2, 2.2, targets);

  // -32.0 Vintage Coffee & Shaved Ice
  buildMarketStall(group, collider, lightPool, -32.0, -4.6, 'กาแฟโบราณ & น้ำแข็งไส', 'โอเลี้ยง • ชาเย็น • น้ำแดง', '#8c5628', '#68482e');

  // -28.0 Ta Chom Herb & Jujube Thorns Stall
  buildMarketStall(group, collider, lightPool, -28.0, -4.6, 'แผงสมุนไพรตาชม', 'หนามพุทรา • ว่านไฟ • ยาหม้อ', '#2c5c38', '#5e4228');
  const herbalNpc = createIsaan3DHuman('herbal_vendor');
  herbalNpc.root.position.set(-28.0, 0, -5.2);
  group.add(herbalNpc.root);
  marketNpcs.push({ rig: herbalNpc, phase: 2.5 });
  addInteractHitbox(group, 'npc_herbal_vendor', -28.0, 1.1, -3.7, 2.6, 2.2, 2.2, targets);

  // -24.5 Market Songthaew Stop
  {
    const signTex = makeThaiSignTex('จุดจอดรถสองแถว ตลาดสด', 'กด [E] เพื่อขึ้นรถ', '#1d5388', '#ffffff', '#e6c24a');
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), teakMat);
    post.position.set(-24.5, 1.3, 1.8);
    group.add(post);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.55, 0.06),
      new THREE.MeshStandardMaterial({ map: signTex })
    );
    board.position.set(-24.5, 2.35, 1.8);
    group.add(board);
    addInteractHitbox(group, 'songthaew_market', -24.5, 1.2, 1.8, 2.2, 2.4, 2.0, targets);
  }

  return {
    group,
    hauntedSwingPivot,
    rocketGroup,
    rocketSmoke,
    rocketFlame,
    takianWisps,
    festivalCrowd,
    marketNpcs,
    drunkNpc,
    festivalGroup,
  };
}

export function animateWestVillage3D(
  refs: WestVillage3DRefs,
  clock: number,
  isNight: boolean,
  isLockdown: boolean
): void {
  // Haunted swing sways eerily at night
  refs.hauntedSwingPivot.rotation.x = isNight
    ? Math.sin(clock * 2.4) * 0.42
    : Math.sin(clock * 0.8) * 0.05;

  // Takian wisps glow at night
  for (let i = 0; i < refs.takianWisps.length; i++) {
    const w = refs.takianWisps[i];
    w.visible = isNight;
    if (isNight) {
      w.position.y = 1.45 + Math.sin(clock * 1.9 + i * 2.1) * 0.35;
      (w.material as THREE.SpriteMaterial).opacity = 0.28 + Math.sin(clock * 3.1 + i) * 0.22;
    }
  }

  // Boon Bang Fai rocket cycle (pauses in lockdown)
  refs.festivalGroup.visible = !isLockdown;
  if (!isLockdown) {
    const cycle = clock % 14.0;
    if (cycle < 4.5) {
      // Launch ascent
      const t = cycle / 4.5;
      refs.rocketGroup.position.y = 4.4 + t * t * 38.0;
      refs.rocketGroup.position.x = -67.5 + t * t * 7.2;
      refs.rocketFlame.visible = true;
      refs.rocketSmoke.visible = true;
      refs.rocketSmoke.scale.setScalar(1.0 + t * 2.6);
      (refs.rocketSmoke.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 - t * 0.48);
    } else {
      refs.rocketGroup.position.set(-67.5, 4.4, -9.5);
      refs.rocketFlame.visible = false;
      refs.rocketSmoke.visible = false;
    }
    for (let i = 0; i < refs.festivalCrowd.length; i++) {
      animateIsaanHuman(refs.festivalCrowd[i], clock, 'dance', i * 0.7);
    }
  }

  // Drunk villager gentle sway
  animateIsaanHuman(refs.drunkNpc, clock, 'idle', 0.4);
  refs.drunkNpc.body.rotation.z = Math.sin(clock * 1.6) * 0.08;

  // Market & school NPCs
  for (const m of refs.marketNpcs) {
    animateIsaanHuman(m.rig, clock, m.rig.isSeated ? 'seated' : 'idle', m.phase);
  }
}
