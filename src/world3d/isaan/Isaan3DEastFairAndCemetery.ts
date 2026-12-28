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
  buildHingedDoor,
  buildIsaanTree,
  HingedDoor3D,
  IsaanInteractTarget,
  makeAncestorPortraitTex,
  makeThaiSignTex,
  MIDWIFE_HUT_FLOOR_Y,
} from './Isaan3DShared';

export interface EastFairAndCemetery3DRefs {
  group: THREE.Group;
  doors: HingedDoor3D[];
  ferrisWheelHub: THREE.Group;
  ferrisGondolas: THREE.Group[];
  fairFestiveGroup: THREE.Group;
  fairLockdownSign: THREE.Mesh;
  morlamDancers: ArticulatedIsaanRig[];
  morlamAudience: ArticulatedIsaanRig[];
  medicRig: ArticulatedIsaanRig;
  cemeteryWisps: THREE.Sprite[];
  midwifeJarGlow: THREE.Sprite;
}

export function buildIsaan3DEastFairAndCemetery(
  scene: THREE.Scene,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool,
  targets: IsaanInteractTarget[]
): EastFairAndCemetery3DRefs {
  const group = new THREE.Group();
  scene.add(group);

  const doors: HingedDoor3D[] = [];
  const ferrisGondolas: THREE.Group[] = [];
  const morlamDancers: ArticulatedIsaanRig[] = [];
  const morlamAudience: ArticulatedIsaanRig[] = [];
  const cemeteryWisps: THREE.Sprite[] = [];

  const teakMat = createPbrMaterial('teak_plank', 2, 2);
  const darkWoodMat = createPbrMaterial('wood_dark', 2, 2);
  const thatchMat = createPbrMaterial('thatch_roof', 2, 1);
  const stuccoMat = createPbrMaterial('stucco_shop', 2, 1);
  const zincMat = createPbrMaterial('zinc_rust', 2, 1);

  // 1. East Songthaew Stop (+61.4)
  {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), teakMat);
    post.position.set(61.4, 1.25, 1.8);
    group.add(post);
    const signTex = makeThaiSignTex('จุดจอดรถสองแถว งานวัด', 'กด [E] เพื่อขึ้นรถ', '#1d5388', '#ffffff', '#e6c24a');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.55, 0.06),
      new THREE.MeshStandardMaterial({ map: signTex })
    );
    sign.position.set(61.4, 2.3, 1.8);
    group.add(sign);
    addInteractHitbox(group, 'songthaew_east', 61.4, 1.2, 1.8, 2.2, 2.4, 2.0, targets);
  }

  // 2. ANNUAL TEMPLE FAIR (+65.5 .. +92.0)
  const fairFestiveGroup = new THREE.Group();
  group.add(fairFestiveGroup);

  const buildFairBooth = (x: number, title: string, sub: string, color: string) => {
    const bg = new THREE.Group();
    bg.position.set(x, 0, -5.0);
    group.add(bg);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
    for (const px of [-1.7, 1.7]) {
      for (const pz of [-1.0, 1.0]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 8), darkWoodMat);
        p.position.set(px, 1.35, pz);
        bg.add(p);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.5), mat);
    roof.position.set(0, 2.72, 0);
    roof.rotation.x = 0.12;
    bg.add(roof);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 0.95), teakMat);
    counter.position.set(0, 0.45, 0.5);
    bg.add(counter);
    const signTex = makeThaiSignTex(title, sub, '#2c182e', '#ffe994', color);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.6, 0.06),
      new THREE.MeshStandardMaterial({ map: signTex })
    );
    sign.position.set(0, 2.45, 1.15);
    bg.add(sign);
    collider.addBox(`fair_booth_${x}`, x, 0.9, -5.0, 3.4, 1.8, 2.0, false, true);

    const halo = createLightHaloSprite(color, 1.1, 0.42);
    halo.position.set(x, 2.35, -4.4);
    fairFestiveGroup.add(halo);
    lightPool.addNode({
      id: `fair_booth_l_${x}`,
      x,
      y: 2.35,
      z: -4.4,
      color,
      baseIntensity: 2.0,
      distance: 10,
      decay: 1.5,
      floor: 0,
      flickerSeed: x * 0.1,
      corridorBreakerAffected: false,
      haloSprite: halo,
      haloBaseOpacity: 0.42,
    });
  };

  buildFairBooth(65.5, 'ซุ้มปาโป่งงานวัด', '3 ดอก 20 บาท • ลุ้นตุ๊กตา', '#d94862');
  buildFairBooth(70.5, 'ซุ้มสอยดาวการกุศล', 'ทำบุญวัดป่าบ้านทุ่ง', '#368cb8');
  buildFairBooth(81.5, 'ลูกชิ้นปิ้ง & สายไหม', 'น้ำจิ้มรสเด็ด • สายไหมนุ่มๆ', '#d9882e');

  // 10-Spoke Rotating Ferris Wheel (+76.0)
  const ferrisWheelHub = new THREE.Group();
  {
    const fx = 76.0;
    const fz = -9.5;
    const steelMat = new THREE.MeshStandardMaterial({ color: '#d8e0e8', metalness: 0.55, roughness: 0.4 });
    // A-frame support legs
    for (const side of [-1.2, 1.2]) {
      for (const tilt of [-0.26, 0.26]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.6, 8), steelMat);
        leg.position.set(fx + tilt * 5.2, 3.6, fz + side);
        leg.rotation.z = tilt;
        group.add(leg);
      }
    }
    ferrisWheelHub.position.set(fx, 6.8, fz);
    group.add(ferrisWheelHub);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.12, 8, 32), steelMat);
    ferrisWheelHub.add(rim);

    const gondolaColors = ['#d94242', '#e8a832', '#3aa662', '#3886c9', '#9c48b8'];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 10.4, 6), steelMat);
      spoke.rotation.z = a;
      ferrisWheelHub.add(spoke);

      const gondola = new THREE.Group();
      gondola.position.set(Math.cos(a) * 5.2, Math.sin(a) * 5.2, 0);
      ferrisWheelHub.add(gondola);

      const basket = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.85, 1.05),
        new THREE.MeshStandardMaterial({ color: gondolaColors[i % gondolaColors.length], roughness: 0.65 })
      );
      basket.position.y = -0.55;
      gondola.add(basket);

      // Seated rider in every other gondola (natural bent-knee seating)
      if (i % 2 === 0) {
        const rider = createIsaan3DHuman('villager', gondolaColors[(i + 2) % gondolaColors.length]);
        rider.root.position.set(0, -0.52, 0);
        poseIsaanHumanSeated(rider, -0.34);
        gondola.add(rider.root);
      }
      ferrisGondolas.push(gondola);
    }

    const wheelHalo = createLightHaloSprite('#ffdf78', 3.4, 0.42);
    wheelHalo.position.set(fx, 6.8, fz + 0.6);
    fairFestiveGroup.add(wheelHalo);
    collider.addBox('ferris_base', fx, 1.5, fz, 4.4, 3.0, 3.0, false, true);
  }

  // Morlam / Ramwong Concert Stage (+87.8)
  const fairLockdownSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.1, 0.08),
    new THREE.MeshStandardMaterial({
      map: makeThaiSignTex('งดจัดงานวัดชั่วคราว', 'ประกาศเคอร์ฟิวบ้านทุ่ง • ห้ามออกนอกบ้านยามวิกาล', '#541212', '#ffdddd', '#d94242'),
    })
  );
  {
    const mx = 87.8;
    const mz = -7.2;
    const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.1, 4.8), darkWoodMat);
    stageDeck.position.set(mx, 0.55, mz);
    stageDeck.castShadow = true;
    group.add(stageDeck);
    const backdrop = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 3.6, 0.2),
      new THREE.MeshStandardMaterial({ color: '#4c1842', roughness: 0.72 })
    );
    backdrop.position.set(mx, 2.9, mz - 2.3);
    group.add(backdrop);
    const stageSignTex = makeThaiSignTex('คณะหมอลำซิ่ง เสียงอีสานบ้านทุ่ง', 'ชมฟรีตลอดคืน • รำวงย้อนยุค', '#5c144a', '#ffe878', '#e6a832', 768, 160);
    const stageBanner = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.15, 0.08),
      new THREE.MeshStandardMaterial({ map: stageSignTex })
    );
    stageBanner.position.set(mx, 4.2, mz - 2.15);
    group.add(stageBanner);

    fairLockdownSign.position.set(mx, 2.1, mz + 2.65);
    fairLockdownSign.visible = false;
    group.add(fairLockdownSign);

    // Lead Morlam singer + 4 dancers on stage
    const singer = createIsaan3DHuman('morlam_singer');
    singer.root.position.set(mx, 1.1, mz + 0.4);
    fairFestiveGroup.add(singer.root);
    morlamDancers.push(singer);
    for (let i = 0; i < 4; i++) {
      const dx = mx - 2.7 + i * 1.8;
      if (Math.abs(dx - mx) < 0.4) continue;
      const d = createIsaan3DHuman('dancer');
      d.root.position.set(dx, 1.1, mz - 0.5);
      fairFestiveGroup.add(d.root);
      morlamDancers.push(d);
    }
    // 7 cheering audience members in front of stage
    const audColors = ['#4a7496', '#b85c48', '#52805e', '#8c6b42', '#7a528c', '#c48642', '#3e6b78'];
    for (let i = 0; i < 7; i++) {
      const a = createIsaan3DHuman('villager', audColors[i]);
      a.root.position.set(mx - 3.3 + i * 1.1, 0, mz + 3.6 + (i % 2) * 0.85);
      a.root.rotation.y = Math.PI;
      fairFestiveGroup.add(a.root);
      morlamAudience.push(a);
    }

    lightPool.addNode({
      id: 'morlam_stage_light',
      x: mx,
      y: 4.2,
      z: mz + 1.2,
      color: '#ff90d4',
      baseIntensity: 2.6,
      distance: 13,
      decay: 1.45,
      floor: 0,
      flickerSeed: 0.5,
      corridorBreakerAffected: false,
    });
    collider.addBox('morlam_stage', mx, 1.6, mz, 7.9, 3.2, 4.9, true, true);
  }

  // 3. Ban Thung Health Clinic (+96.0)
  const medicRig = createIsaan3DHuman('medic');
  {
    const hx = 96.0;
    const hz = -6.0;
    const clinic = new THREE.Group();
    clinic.position.set(hx, 0, hz);
    group.add(clinic);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 4.6), stuccoMat);
    floor.position.set(0, 0.08, 0);
    clinic.add(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.2, 0.2), stuccoMat);
    back.position.set(0, 1.6, -2.2);
    clinic.add(back);
    collider.addBox('clinic_back', hx, 1.6, hz - 2.2, 6.2, 3.2, 0.3, true, true);
    for (const side of [-3.0, 3.0]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 4.6), stuccoMat);
      sw.position.set(side, 1.6, 0);
      clinic.add(sw);
      collider.addBox(`clinic_s_${side}`, hx + side, 1.6, hz, 0.3, 3.2, 4.6, true, true);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.2, 5.2), new THREE.MeshStandardMaterial({ color: '#2b6b64', roughness: 0.65 }));
    roof.position.set(0, 3.3, 0.2);
    clinic.add(roof);

    const cSignTex = makeThaiSignTex('รพ.สต. อนามัยบ้านทุ่ง', 'บริการตรวจรักษา • จ่ายยา • ปฐมพยาบาล', '#1e6e5c', '#ffffff', '#e8f5f0');
    const cSign = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.8, 0.08),
      new THREE.MeshStandardMaterial({ map: cSignTex })
    );
    cSign.position.set(0, 2.88, 2.35);
    clinic.add(cSign);

    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.8), stuccoMat);
    desk.position.set(0, 0.45, 0.65);
    clinic.add(desk);
    collider.addBox('clinic_desk', hx, 0.5, hz + 0.65, 2.6, 1.0, 0.9, false, true);

    medicRig.root.position.set(0, 0.16, -0.35);
    clinic.add(medicRig.root);
    addInteractHitbox(group, 'npc_medic', hx, 1.1, hz + 1.4, 3.2, 2.2, 2.0, targets);

    lightPool.addNode({
      id: 'clinic_light',
      x: hx,
      y: 2.8,
      z: hz + 0.6,
      color: '#e8f6ff',
      baseIntensity: 2.2,
      distance: 10,
      decay: 1.45,
      floor: 0,
      flickerSeed: 0.4,
      corridorBreakerAffected: false,
    });
  }

  // 4. THAI BONE-URN CEMETERY (+103.5 .. +125.0)
  {
    // Cemetery Archway (+103.5)
    for (const az of [-2.4, 1.4]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.8, 0.5), stuccoMat);
      col.position.set(103.5, 1.9, az);
      group.add(col);
      collider.addBox(`cem_col_${az}`, 103.5, 1.9, az, 0.6, 3.8, 0.6, true, true);
    }
    const cArchTex = makeThaiSignTex('เขตป่าช้า โกศอัฐิบ้านทุ่ง', 'ห้ามเข้าหลังตะวันตกดิน', '#242428', '#d4d8cc', '#5a625e');
    const cArch = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.78, 4.4),
      new THREE.MeshStandardMaterial({ map: cArchTex })
    );
    cArch.position.set(103.5, 3.65, -0.5);
    group.add(cArch);

    // 5 Stepped Recessed Bone-Urn Shrines (110, 113.5, 117, 120.5 [Urn #4 target], 124)
    const urnXs = [110.0, 113.5, 117.0, 120.5, 124.0];
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#7a7d78', roughness: 0.92 });
    const marigoldMat = new THREE.MeshStandardMaterial({ color: '#e6a822', roughness: 0.8 });

    for (let i = 0; i < urnXs.length; i++) {
      const ux = urnXs[i];
      const uz = -5.4;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.45, 1.35), stoneMat);
      base.position.set(ux, 0.225, uz);
      group.add(base);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.65, 0.95), stoneMat);
      pillar.position.set(ux, 1.25, uz);
      pillar.castShadow = true;
      group.add(pillar);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.85, 4), stoneMat);
      spire.position.set(ux, 2.5, uz);
      spire.rotation.y = Math.PI * 0.25;
      group.add(spire);

      // Deceased ancestor portrait + marigold garland
      const port = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.52),
        new THREE.MeshStandardMaterial({ map: makeAncestorPortraitTex(i + 1), roughness: 0.65 })
      );
      port.position.set(ux, 1.48, uz + 0.49);
      group.add(port);

      const garland = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 12), marigoldMat);
      garland.position.set(ux, 1.05, uz + 0.49);
      group.add(garland);

      collider.addBox(`urn_${i}`, ux, 1.2, uz, 1.6, 2.4, 1.4, true, true);
      if (i === 3) {
        // Urn #4 (120.5) — Key investigation target!
        addInteractHitbox(group, 'cemetery_urn_4', ux, 1.2, uz + 0.8, 1.8, 2.2, 1.6, targets);
      }

      // Eerie green wisp near cemetery urns
      const wisp = createLightHaloSprite('#68ff84', 0.8, 0.35);
      wisp.position.set(ux, 1.6, uz + 0.9);
      group.add(wisp);
      cemeteryWisps.push(wisp);
    }

    // Dense eerie cemetery grove behind urns
    for (let tx = 106; tx <= 126; tx += 4.2) {
      group.add(buildIsaanTree(tx, -10.5 - (tx % 3), 7.2, '#17281a', false));
    }
  }

  // 5. ABANDONED MIDWIFE'S HUT (+129.4, MIDWIFE_HUT_FLOOR_Y = 0.75m) — SEAMLESS WALK-IN INTERIOR!
  const midwifeJarGlow = createLightHaloSprite('#5cff78', 1.6, 0.62);
  {
    const mx = 129.4;
    const mz = -6.8;
    const mw = 5.4;
    const md = 4.8;
    const mY = MIDWIFE_HUT_FLOOR_Y;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(mw, 0.16, md + 1.0), darkWoodMat);
    floor.position.set(mx, mY - 0.08, mz + 0.5);
    group.add(floor);
    collider.addPlatform(mx, mz + 0.5, mw, md + 1.0, mY);

    // Creaky wooden steps up to door (Z = -2.8 -> -3.9)
    for (let s = 0; s < 3; s++) {
      const t = (s + 0.5) / 3;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.15, 0.36), darkWoodMat);
      step.position.set(mx, t * mY, THREE.MathUtils.lerp(-2.8, -3.9, t));
      group.add(step);
    }
    collider.addRamp({
      id: 'midwife_steps',
      minX: mx - 0.85,
      maxX: mx + 0.85,
      minZ: -4.0,
      maxZ: -2.7,
      axis: 'z',
      startCoord: -2.7,
      endCoord: -4.0,
      startY: 0,
      endY: mY,
      active: true,
    });

    const wH = 2.65;
    const wY = mY + wH * 0.5;
    const back = new THREE.Mesh(new THREE.BoxGeometry(mw, wH, 0.18), darkWoodMat);
    back.position.set(mx, wY, mz - md * 0.5);
    group.add(back);
    collider.addBox('midwife_back', mx, wY, mz - md * 0.5, mw, wH, 0.28, true, true);
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.18, wH, md), darkWoodMat);
      sw.position.set(mx + side * mw * 0.5, wY, mz);
      group.add(sw);
      collider.addBox(`midwife_s_${side}`, mx + side * mw * 0.5, wY, mz, 0.28, wH, md, true, true);
      const fw = new THREE.Mesh(new THREE.BoxGeometry(2.05, wH, 0.18), darkWoodMat);
      fw.position.set(mx + side * 1.67, wY, mz + md * 0.5);
      group.add(fw);
      collider.addBox(`midwife_f_${side}`, mx + side * 1.67, wY, mz + md * 0.5, 2.05, wH, 0.28, true, true);
    }
    buildHingedDoor(group, collider, targets, doors, {
      id: 'door_midwife_hut',
      hingeX: mx - 0.65,
      baseY: mY,
      hingeZ: mz + md * 0.5,
      width: 1.3,
      height: 2.15,
      color: '#342216',
      openAngle: -Math.PI * 0.58,
    });

    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.75, 4), thatchMat);
    roof.position.set(mx, mY + wH + 0.8, mz + 0.1);
    roof.rotation.y = Math.PI * 0.25;
    group.add(roof);

    // Interior Horror Props: Black Yantra cloths, Delivery table + bloodstain + ledger, Glowing Krasue torso jar
    const yantraMat = new THREE.MeshStandardMaterial({ color: '#141418', side: THREE.DoubleSide });
    for (let y = -1; y <= 1; y++) {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.95), yantraMat);
      cloth.position.set(mx + y * 1.2, mY + 2.05, mz - 2.25);
      group.add(cloth);
    }
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.95), darkWoodMat);
    table.position.set(mx - 1.2, mY + 0.36, mz - 1.2);
    group.add(table);
    const blood = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.55),
      new THREE.MeshStandardMaterial({ color: '#5c0e12', roughness: 0.45 })
    );
    blood.rotation.x = -Math.PI * 0.5;
    blood.position.set(mx - 1.2, mY + 0.73, mz - 1.2);
    group.add(blood);
    addInteractHitbox(group, 'midwife_ledger', mx - 1.2, mY + 1.0, mz - 1.2, 1.8, 1.6, 1.4, targets);

    // Glowing Ritual Torso Jar (Climax object!)
    const ritualJar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.34, 1.15, 14),
      new THREE.MeshStandardMaterial({
        color: '#2c3d2e',
        emissive: '#38c958',
        emissiveIntensity: 0.7,
        roughness: 0.35,
      })
    );
    ritualJar.position.set(mx + 1.5, mY + 0.58, mz - 1.4);
    group.add(ritualJar);
    midwifeJarGlow.position.set(mx + 1.5, mY + 0.95, mz - 1.4);
    group.add(midwifeJarGlow);
    addInteractHitbox(group, 'midwife_torso_jar', mx + 1.5, mY + 1.0, mz - 1.4, 1.6, 1.8, 1.6, targets);

    lightPool.addNode({
      id: 'midwife_eerie_light',
      x: mx + 1.4,
      y: mY + 1.35,
      z: mz - 1.2,
      color: '#5eff7c',
      baseIntensity: 1.9,
      distance: 8.5,
      decay: 1.65,
      floor: 1,
      flickerSeed: 5.5,
      corridorBreakerAffected: false,
      haloSprite: midwifeJarGlow,
      haloBaseOpacity: 0.62,
    });
  }

  // 6. East Checkpoint Boom Barrier (+138.5)
  {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 1.35, 0.32),
      new THREE.MeshStandardMaterial({ color: '#d44234', roughness: 0.7 })
    );
    post.position.set(138.5, 0.675, 2.7);
    group.add(post);
    const boom = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 6.2),
      new THREE.MeshStandardMaterial({ color: '#f2e8d4', roughness: 0.65 })
    );
    boom.position.set(138.5, 1.15, 5.6);
    group.add(boom);
    collider.addBox('east_border', 138.5, 2.0, -4.0, 1.2, 4.0, 32.0, false, true);
  }

  // Keep zincMat referenced cleanly (used on clinic vent trim)
  const clinicVent = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6), zincMat);
  clinicVent.position.set(98.2, 3.55, -6.5);
  group.add(clinicVent);

  return {
    group,
    doors,
    ferrisWheelHub,
    ferrisGondolas,
    fairFestiveGroup,
    fairLockdownSign,
    morlamDancers,
    morlamAudience,
    medicRig,
    cemeteryWisps,
    midwifeJarGlow,
  };
}

export function animateEastFairAndCemetery3D(
  refs: EastFairAndCemetery3DRefs,
  clock: number,
  isNight: boolean,
  isLockdown: boolean
): void {
  refs.fairFestiveGroup.visible = !isLockdown;
  refs.fairLockdownSign.visible = isLockdown;

  // Rotating 10-spoke Ferris wheel with upright hanging gondolas
  if (!isLockdown) {
    const wheelAngle = clock * 0.24;
    refs.ferrisWheelHub.rotation.z = wheelAngle;
    for (const g of refs.ferrisGondolas) {
      g.rotation.z = -wheelAngle;
    }
    for (let i = 0; i < refs.morlamDancers.length; i++) {
      animateIsaanHuman(refs.morlamDancers[i], clock, 'dance', i * 0.65);
    }
    for (let i = 0; i < refs.morlamAudience.length; i++) {
      animateIsaanHuman(refs.morlamAudience[i], clock, 'dance', i * 0.45 + 1.1);
    }
  }

  animateIsaanHuman(refs.medicRig, clock, 'idle', 0.8);

  // Cemetery wisps float at night
  for (let i = 0; i < refs.cemeteryWisps.length; i++) {
    const w = refs.cemeteryWisps[i];
    w.visible = isNight;
    if (isNight) {
      w.position.y = 1.55 + Math.sin(clock * 1.8 + i * 1.4) * 0.38;
      (w.material as THREE.SpriteMaterial).opacity = 0.26 + Math.sin(clock * 2.9 + i) * 0.22;
    }
  }

  // Midwife ritual jar eerie pulse
  (refs.midwifeJarGlow.material as THREE.SpriteMaterial).opacity =
    0.42 + Math.sin(clock * 4.5) * 0.24;
}
