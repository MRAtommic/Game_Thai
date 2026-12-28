import * as THREE from 'three';
import { createPbrMaterial } from '../../art/PbrTextureFactory';
import { mountOptionalGlbModel } from '../../world/ModelAssetLoader';
import {
  createAnimatedPondWaterShader,
  createExtrudedChofah,
  createLatheDragonJar,
  createLatheGoldenChedi,
  WaterShaderController,
} from '../../world/IsaanGraphicsFX';
import { Campfire3DRefs, createRealisticCampfire3D } from '../ShaderUpgrade3D';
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
  addOpenDeckRailing,
  buildHingedDoor,
  buildIsaanTree,
  HingedDoor3D,
  IsaanInteractTarget,
  KUTI_FLOOR_Y,
  makeAncestorPortraitTex,
  makeThaiSignTex,
  makeUbosotMuralTex,
  STILT_HOUSE_FLOOR_Y,
  UBOSOT_FLOOR_Y,
} from './Isaan3DShared';

export interface CenterAndTemple3DRefs {
  group: THREE.Group;
  doors: HingedDoor3D[];
  jujubeThornsMesh: THREE.Group;
  saiSinGlowRing: THREE.Mesh;
  nangTaniRig: ArticulatedIsaanRig;
  campfireLight: THREE.Sprite;
  campfire3D: Campfire3DRefs;
  centerNpcs: { rig: ArticulatedIsaanRig; phase: number }[];
  pondWaterShader: WaterShaderController;
  lotusPads: THREE.InstancedMesh;
  lotusBlooms: THREE.InstancedMesh;
}

export function buildIsaan3DCenterAndTemple(
  scene: THREE.Scene,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool,
  targets: IsaanInteractTarget[]
): CenterAndTemple3DRefs {
  const group = new THREE.Group();
  scene.add(group);

  const doors: HingedDoor3D[] = [];
  const centerNpcs: { rig: ArticulatedIsaanRig; phase: number }[] = [];

  const teakMat = createPbrMaterial('teak_plank', 2, 2, { normalScale: new THREE.Vector2(0.28, 0.28), roughness: 0.78 });
  const darkWoodMat = createPbrMaterial('wood_dark', 2, 2, { normalScale: new THREE.Vector2(0.28, 0.28), roughness: 0.82 });
  const zincMat = createPbrMaterial('zinc_rust', 2, 1);
  const thatchMat = createPbrMaterial('thatch_roof', 2, 1);
  const stuccoMat = createPbrMaterial('temple_stucco', 2, 2);
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e5b842',
    emissive: '#593d08',
    emissiveIntensity: 0.25,
    metalness: 0.72,
    roughness: 0.26,
  });
  const roofRedMat = new THREE.MeshStandardMaterial({ color: '#8f251b', roughness: 0.62 });

  // 1. Nang Tani Banana Clump (-20.5)
  const nangTaniRig = createIsaan3DHuman('nang_tani');
  {
    const bx = -20.5;
    const bz = -6.0;
    for (let i = 0; i < 4; i++) {
      const palm = buildIsaanTree(bx + (i - 1.5) * 0.85, bz + (i % 2) * 0.7, 3.6 + (i % 2) * 0.5, '#2b5e24', true);
      group.add(palm);
    }
    nangTaniRig.root.position.set(bx, 0, bz + 1.4);
    nangTaniRig.root.visible = false;
    group.add(nangTaniRig.root);
    addInteractHitbox(group, 'banana_clump', bx, 1.2, bz + 1.2, 2.6, 2.4, 2.2, targets);
  }

  // 2. Rice-Field Hut (-16.8) + Seated Khaen Player + Scarecrow (-14.8) + Rice Granary (-11.4) + PA Tower (-8.6)
  {
    const hx = -16.8;
    const hz = -6.2;
    const hut = new THREE.Group();
    hut.position.set(hx, 0, hz);
    group.add(hut);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.6), teakMat);
    plat.position.set(0, 0.85, 0);
    hut.add(plat);
    for (const px of [-1.45, 1.45]) {
      for (const pz of [-1.15, 1.15]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.8, 8), darkWoodMat);
        post.position.set(px, 1.4, pz);
        hut.add(post);
      }
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.7, 1.25, 4), thatchMat);
    roof.position.set(0, 3.25, 0);
    roof.rotation.y = Math.PI * 0.25;
    hut.add(roof);

    const khaenPlayer = createIsaan3DHuman('villager', '#4b5e78');
    khaenPlayer.root.position.set(0, 0.92, 0.35);
    poseIsaanHumanSeated(khaenPlayer, -0.36);
    hut.add(khaenPlayer.root);
    centerNpcs.push({ rig: khaenPlayer, phase: 0.6 });
    collider.addBox('rice_hut', hx, 1.2, hz, 3.3, 2.4, 2.7, false, true);

    // Scarecrow (-14.8)
    const sc = new THREE.Group();
    sc.position.set(-14.8, 0, -5.8);
    group.add(sc);
    const scPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 6), darkWoodMat);
    scPost.position.y = 0.95;
    sc.add(scPost);
    const scArm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 6), darkWoodMat);
    scArm.rotation.z = Math.PI * 0.5;
    scArm.position.y = 1.45;
    sc.add(scArm);
    const scHat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 8), thatchMat);
    scHat.position.y = 1.92;
    sc.add(scHat);

    // Elevated Wooden Rice Granary (-11.4)
    const gx = -11.4;
    const gz = -7.2;
    for (const px of [-1.6, 1.6]) {
      for (const pz of [-1.2, 1.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.8, 8), darkWoodMat);
        post.position.set(gx + px, 0.9, gz + pz);
        group.add(post);
      }
    }
    const barn = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.3, 2.9), teakMat);
    barn.position.set(gx, 2.85, gz);
    barn.castShadow = true;
    group.add(barn);
    const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.5, 4), zincMat);
    barnRoof.position.set(gx, 4.75, gz);
    barnRoof.rotation.y = Math.PI * 0.25;
    group.add(barnRoof);
    collider.addBox('granary', gx, 1.5, gz, 4.0, 3.0, 3.1, true, true);

    // Village PA Loudspeaker Tower (-8.6)
    const paPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 7.6, 8),
      new THREE.MeshStandardMaterial({ color: '#6b727a', roughness: 0.7 })
    );
    paPole.position.set(-8.6, 3.8, -3.5);
    group.add(paPole);
    for (const dir of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.45, 10),
        new THREE.MeshStandardMaterial({ color: '#d8dde2', roughness: 0.5 })
      );
      horn.position.set(-8.6 + dir * 0.26, 7.2, -3.5);
      horn.rotation.z = dir * -Math.PI * 0.45;
      group.add(horn);
    }
  }

  // 3. GRAND THAI-ISAAN TEAK STILT HOUSE (-6.2 .. +6.2) — SEAMLESS 2-LEVEL WALK-IN!
  const jujubeThornsMesh = new THREE.Group();
  const campfireLight = createLightHaloSprite('#ff8c38', 1.4, 0.55);
  const campfire3D = createRealisticCampfire3D(-2.4, 0, -3.5);
  {
    const hx = 0.0;
    const hz = -7.2;
    const hw = 9.4;
    const hd = 6.2;
    const floorY = STILT_HOUSE_FLOOR_Y; // 2.35m

    // 12 Solid Teak Stilt Pillars supporting upper house
    for (const px of [-4.4, -1.5, 1.5, 4.4]) {
      for (const pz of [-2.8, 0, 2.8]) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, floorY, 10), darkWoodMat);
        stilt.position.set(hx + px, floorY * 0.5, hz + pz);
        stilt.castShadow = true;
        stilt.receiveShadow = true;
        group.add(stilt);
        collider.addBox(`stilt_post_${px}_${pz}`, hx + px, floorY * 0.5, hz + pz, 0.36, floorY, 0.36, false, true);
      }
    }

    // Under-stilt living space: Bamboo bed, campfire, Dragon jars (+3.65, +4.45 hiding spot)
    const bambooBed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 1.3), teakMat);
    bambooBed.position.set(-1.8, 0.24, -6.2);
    bambooBed.castShadow = true;
    group.add(bambooBed);
    collider.addBox('under_stilt_bed', -1.8, 0.4, -6.2, 2.2, 0.8, 1.3, false, true);

    // Realistic Procedural 3D Stone-Ring Campfire Pit + GLSL Flames & Rising Sparks!
    group.add(campfire3D.group);
    campfireLight.position.set(-2.4, 0.62, -3.5);
    group.add(campfireLight);
    lightPool.addNode({
      id: 'home_campfire',
      x: -2.4,
      y: 0.75,
      z: -3.5,
      color: '#ff8a36',
      baseIntensity: 2.5,
      distance: 10,
      decay: 1.45,
      floor: 0,
      flickerSeed: 3.2,
      corridorBreakerAffected: false,
      haloSprite: campfireLight,
      haloBaseOpacity: 0.55,
    });

    // Two Lathe-turned Glazed Dragon Jars (+3.65, +4.45) — Hiding Spot!
    for (const jx of [3.65, 4.45]) {
      const jar = createLatheDragonJar(1.08, '#6e2a14');
      jar.position.set(jx, 0, -4.4);
      group.add(jar);
    }
    addInteractHitbox(group, 'hide_dragon_jars', 4.05, 0.8, -4.4, 1.9, 1.6, 1.5, targets);

    // Upper floor teak deck (main room + open front veranda Z = -4.2 .. -2.2)
    const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.18, hd + 1.9), teakMat);
    upperFloor.position.set(hx, floorY - 0.09, hz + 0.95);
    upperFloor.receiveShadow = true;
    upperFloor.castShadow = true;
    group.add(upperFloor);
    collider.addPlatform(hx, hz + 0.95, hw, hd + 1.9, floorY);

    // FIXED Walkable Front-Veranda Wooden Staircase on East Side (X = 5.55)
    // Climbs straight north from ground (Z = +0.55, Y = 0) up to open landing (Z = -2.25, Y = 2.35)
    // Landing sits FLUSH beside open front veranda (Z = -4.2 .. -2.2) with ZERO wall blocking entry!
    const stairX = 5.55;
    const stairSteps = 10;
    const stairStartZ = 0.55;
    const stairEndZ = -2.25;
    for (let s = 0; s < stairSteps; s++) {
      const t = (s + 0.5) / stairSteps;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 0.34), teakMat);
      step.position.set(stairX, t * floorY, THREE.MathUtils.lerp(stairStartZ, stairEndZ, t));
      step.castShadow = true;
      step.receiveShadow = true;
      group.add(step);
    }
    // Sloped stair stringers & handrails on left/right sides ONLY (bottom & top completely OPEN!)
    for (const side of [-0.84, 0.84]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 3.65), darkWoodMat);
      stringer.position.set(stairX + side, floorY * 0.5, (stairStartZ + stairEndZ) * 0.5);
      stringer.rotation.x = 0.7;
      group.add(stringer);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.65), teakMat);
      rail.position.set(stairX + side, floorY * 0.5 + 0.85, (stairStartZ + stairEndZ) * 0.5);
      rail.rotation.x = 0.7;
      group.add(rail);
    }

    // Open upper landing connecting top of stairs flush into the front veranda (X = 4.65 .. 6.45, Z = -4.25 .. -2.2)
    const landing = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.18, 2.05), teakMat);
    landing.position.set(stairX, floorY - 0.09, -3.22);
    landing.castShadow = true;
    landing.receiveShadow = true;
    group.add(landing);
    collider.addPlatform(stairX, -3.22, 1.8, 2.05, floorY);

    collider.addRamp({
      id: 'stilt_house_stairs',
      minX: stairX - 0.88,
      maxX: stairX + 0.88,
      minZ: stairEndZ - 0.25,
      maxZ: stairStartZ + 0.3,
      axis: 'z',
      startCoord: stairStartZ,
      endCoord: stairEndZ,
      startY: 0,
      endY: floorY,
      active: true,
    });
    // Outer stair guardrails span ONLY along the sloped stairs (Z = -2.25 .. +0.55) so landing->veranda is 100% OPEN!
    collider.addBox('stilt_stair_rail_e', stairX + 0.92, floorY * 0.6, -0.85, 0.16, floorY + 1.0, 2.8, false, true);
    collider.addBox('stilt_stair_rail_w', stairX - 0.92, floorY * 0.6, -0.85, 0.16, floorY + 1.0, 2.8, false, true);

    // Open Veranda Railings (Ledge-Drop Guard around exposed edges ONLY — East veranda entrance OPEN!)
    addOpenDeckRailing(group, collider, 'stilt_rail_front', -4.7, -2.2, 4.7, -2.2, floorY);
    addOpenDeckRailing(group, collider, 'stilt_rail_west', -4.7, -4.2, -4.7, -2.2, floorY);
    addOpenDeckRailing(group, collider, 'stilt_rail_east_landing', stairX + 0.86, -4.2, stairX + 0.86, -2.2, floorY);
    addOpenDeckRailing(group, collider, 'stilt_rail_north_landing', 4.7, -4.2, stairX + 0.86, -4.2, floorY);

    // Upper House Walls (Walk-in enclosed interior Z = -10.3 to -4.1, Doorway at X = 1.6, Z = -4.1)
    const wallH = 3.0;
    const wallY = floorY + wallH * 0.5;
    // Back wall
    const bWall = new THREE.Mesh(new THREE.BoxGeometry(hw, wallH, 0.18), teakMat);
    bWall.position.set(hx, wallY, hz - 3.0);
    group.add(bWall);
    collider.addBox('stilt_wall_back', hx, wallY, hz - 3.0, hw, wallH, 0.28, true, true);
    // West wall (with haunted side window cutout!)
    const wWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH, hd), teakMat);
    wWall.position.set(hx - hw * 0.5, wallY, hz);
    group.add(wWall);
    collider.addBox('stilt_wall_west', hx - hw * 0.5, wallY, hz, 0.28, wallH, hd, true, true);
    // East wall
    const eWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH, hd), teakMat);
    eWall.position.set(hx + hw * 0.5, wallY, hz);
    group.add(eWall);
    collider.addBox('stilt_wall_east', hx + hw * 0.5, wallY, hz, 0.28, wallH, hd, true, true);
    // Front wall split around doorway (door X = 1.0 .. 2.3)
    const fWallL = new THREE.Mesh(new THREE.BoxGeometry(5.7, wallH, 0.18), teakMat);
    fWallL.position.set(-1.85, wallY, hz + 3.0);
    group.add(fWallL);
    collider.addBox('stilt_wall_fl', -1.85, wallY, hz + 3.0, 5.7, wallH, 0.28, true, true);
    const fWallR = new THREE.Mesh(new THREE.BoxGeometry(2.4, wallH, 0.18), teakMat);
    fWallR.position.set(3.5, wallY, hz + 3.0);
    group.add(fWallR);
    collider.addBox('stilt_wall_fr', 3.5, wallY, hz + 3.0, 2.4, wallH, 0.28, true, true);

    // Hinged Front Door into Upper Teak House!
    buildHingedDoor(group, collider, targets, doors, {
      id: 'door_stilt_house',
      hingeX: 1.0,
      baseY: floorY,
      hingeZ: hz + 3.0,
      width: 1.3,
      height: 2.25,
      color: '#4e2e18',
      openAngle: -Math.PI * 0.58,
    });

    // Pitched Thai gable roof over upper house
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(hw + 1.2, 0.16, 4.6), zincMat);
    roofL.position.set(hx, floorY + wallH + 0.95, hz - 1.5);
    roofL.rotation.x = -0.38;
    group.add(roofL);
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(hw + 1.2, 0.16, 5.4), zincMat);
    roofR.position.set(hx, floorY + wallH + 0.78, hz + 2.2);
    roofR.rotation.x = 0.36;
    group.add(roofR);

    // --- Rich Interior Furnishings (Grandma Portrait, Buddha Shelf, CRT TV, Khantoke, Mosquito-Net Bed, Window) ---
    // Grandma Boonma sepia portrait on back wall
    const portrait = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.85, 0.04),
      new THREE.MeshStandardMaterial({ map: makeAncestorPortraitTex(0), roughness: 0.6 })
    );
    portrait.position.set(-0.6, floorY + 1.85, hz - 2.86);
    group.add(portrait);
    addInteractHitbox(group, 'grandma_portrait', -0.6, floorY + 1.6, hz - 2.5, 1.4, 1.6, 1.2, targets);

    // Buddha Shelf
    const buddhaShelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.45), darkWoodMat);
    buddhaShelf.position.set(1.6, floorY + 1.95, hz - 2.68);
    group.add(buddhaShelf);
    const smallBuddha = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 8), goldMat);
    smallBuddha.position.set(1.6, floorY + 2.2, hz - 2.68);
    group.add(smallBuddha);

    // CRT TV on stand
    const tvStand = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.65, 0.55), darkWoodMat);
    tvStand.position.set(3.4, floorY + 0.325, hz - 2.4);
    group.add(tvStand);
    const tvBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.5, 0.48),
      new THREE.MeshStandardMaterial({ color: '#26292e', roughness: 0.6 })
    );
    tvBox.position.set(3.4, floorY + 0.9, hz - 2.4);
    group.add(tvBox);
    const tvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.36),
      new THREE.MeshBasicMaterial({ color: '#8ca6b8' })
    );
    tvScreen.position.set(3.4, floorY + 0.9, hz - 2.15);
    group.add(tvScreen);

    // Khantoke & Kratib Sticky Rice Tray on floor mat
    const khantoke = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.36, 0.24, 12), teakMat);
    khantoke.position.set(-0.4, floorY + 0.12, hz + 0.2);
    group.add(khantoke);
    const kratib = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.11, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: '#c49d56', roughness: 0.85 })
    );
    kratib.position.set(-0.4, floorY + 0.33, hz + 0.2);
    group.add(kratib);

    // Mosquito-net sleeping mat (interactable sleep/rest spot!)
    const bedMat = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.12, 1.35),
      new THREE.MeshStandardMaterial({ color: '#4c7091', roughness: 0.88 })
    );
    bedMat.position.set(-3.2, floorY + 0.06, hz - 1.7);
    group.add(bedMat);
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 1.55, 1.4),
      new THREE.MeshStandardMaterial({ color: '#f0f4f8', transparent: true, opacity: 0.24, side: THREE.DoubleSide })
    );
    net.position.set(-3.2, floorY + 0.88, hz - 1.7);
    group.add(net);
    addInteractHitbox(group, 'stilt_house_bed', -3.2, floorY + 0.8, hz - 1.7, 2.0, 1.6, 1.6, targets);

    // Haunted Side Window + Jujube Thorns Mesh (toggled visible when player installs thorns!)
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.15, 1.35),
      new THREE.MeshStandardMaterial({ color: '#2b1b10', roughness: 0.8 })
    );
    winFrame.position.set(hx - hw * 0.5 + 0.12, floorY + 1.45, hz + 0.6);
    group.add(winFrame);
    jujubeThornsMesh.position.set(hx - hw * 0.5 + 0.2, floorY + 1.45, hz + 0.6);
    const thornMat = new THREE.MeshStandardMaterial({ color: '#423624', roughness: 0.92 });
    for (let t = 0; t < 7; t++) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.2, 5), thornMat);
      branch.rotation.x = -0.5 + t * 0.18;
      branch.position.set(0, -0.3 + (t % 3) * 0.28, -0.35 + t * 0.11);
      jujubeThornsMesh.add(branch);
    }
    jujubeThornsMesh.visible = false;
    group.add(jujubeThornsMesh);
    addInteractHitbox(group, 'haunted_window', hx - hw * 0.5 + 0.5, floorY + 1.4, hz + 0.6, 1.2, 1.6, 1.6, targets);

    // Warm dim interior tungsten bulb (purposefully moody at night!)
    lightPool.addNode({
      id: 'stilt_interior_bulb',
      x: hx,
      y: floorY + 2.65,
      z: hz - 0.3,
      color: '#ffbe6b',
      baseIntensity: 1.45,
      distance: 9.5,
      decay: 1.6,
      floor: 1,
      flickerSeed: 4.4,
      corridorBreakerAffected: false,
    });

    // Mom & Sister 3D NPCs inside upper house
    const mom = createIsaan3DHuman('mom');
    mom.root.position.set(-1.3, floorY, hz + 0.3);
    mom.root.rotation.y = 0.7;
    group.add(mom.root);
    centerNpcs.push({ rig: mom, phase: 0.3 });
    addInteractHitbox(group, 'npc_mom', -1.3, floorY + 1.0, hz + 0.3, 1.6, 2.0, 1.6, targets);

    const sister = createIsaan3DHuman('sister');
    sister.root.position.set(2.5, floorY, hz - 0.8);
    sister.root.rotation.y = -0.5;
    group.add(sister.root);
    centerNpcs.push({ rig: sister, phase: 1.5 });
    addInteractHitbox(group, 'npc_sister', 2.5, floorY + 1.0, hz - 0.8, 1.6, 2.0, 1.6, targets);
  }

  // 4. E-taen Farm Cart (+8.0), Chicken Coop (+10.2), Paddy Spirit Shrine (+17.5)
  {
    // E-taen cart
    const cart = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 1.45), teakMat);
    cart.position.set(8.0, 0.65, -4.4);
    cart.castShadow = true;
    group.add(cart);
    collider.addBox('etaen_cart', 8.0, 0.8, -4.4, 2.5, 1.6, 1.6, false, true);

    // Chicken coop (+10.2)
    const coop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2, 1.6), thatchMat);
    coop.position.set(10.2, 1.2, -5.2);
    group.add(coop);
    collider.addBox('chicken_coop', 10.2, 1.0, -5.2, 2.2, 2.0, 1.7, false, true);

    // Paddy Spirit Shrine (+17.5) — optional GLB with guaranteed 3D fallback
    const shrineHolder = new THREE.Group();
    shrineHolder.position.set(17.5, 0, -4.2);
    group.add(shrineHolder);
    const fallbackPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.35, 8), teakMat);
    fallbackPost.position.y = 0.675;
    const fallbackHouse = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.76, 0.78), teakMat);
    fallbackHouse.position.y = 1.68;
    const fallbackRoof = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.65, 4), roofRedMat);
    fallbackRoof.position.y = 2.35;
    fallbackRoof.rotation.y = Math.PI * 0.25;
    const fallbackGroup = new THREE.Group();
    fallbackGroup.add(fallbackPost, fallbackHouse, fallbackRoof);
    shrineHolder.add(fallbackGroup);

    void mountOptionalGlbModel('./models/thai_spirit_shrine.glb', shrineHolder, {
      scale: 1.45,
      hideFallbackOnLoad: fallbackGroup,
    });
    collider.addBox('paddy_shrine', 17.5, 1.2, -4.2, 1.2, 2.4, 1.2, false, true);
    addInteractHitbox(group, 'paddy_shrine', 17.5, 1.2, -4.2, 2.0, 2.2, 2.0, targets);
  }

  // 5. Village Pond (+18.2 .. +25.0) — Custom GLSL Animated Water Shader + Instanced Lotus & Bamboo!
  const pondWaterShader = createAnimatedPondWaterShader(21.6, -6.2, 8.2, 11.0);
  let lotusPads!: THREE.InstancedMesh;
  let lotusBlooms!: THREE.InstancedMesh;
  {
    group.add(pondWaterShader.mesh);

    // GPU Instanced Lotus Pads (36) & Pink Lotus Blossoms (12) bobbing gently on the pond
    const padGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.03, 10, 1, false, 0, Math.PI * 1.86);
    const padMat = new THREE.MeshStandardMaterial({ color: '#2b6b36', roughness: 0.72 });
    const bloomGeo = new THREE.ConeGeometry(0.11, 0.16, 7);
    const bloomMat = new THREE.MeshStandardMaterial({
      color: '#e87aa2',
      emissive: '#6e1d3b',
      emissiveIntensity: 0.2,
      roughness: 0.58,
    });
    lotusPads = new THREE.InstancedMesh(padGeo, padMat, 36);
    lotusBlooms = new THREE.InstancedMesh(bloomGeo, bloomMat, 12);
    const dummy = new THREE.Object3D();
    let bi = 0;
    for (let i = 0; i < 36; i++) {
      const lx = 18.2 + ((i * 1.73) % 6.8);
      const lz = -1.6 - ((i * 2.11) % 8.8);
      dummy.position.set(lx, 0.09, lz);
      dummy.rotation.set(0, i * 1.1, 0);
      const sc = 0.68 + (i % 4) * 0.2;
      dummy.scale.set(sc, 1, sc);
      dummy.updateMatrix();
      lotusPads.setMatrixAt(i, dummy.matrix);
      if (i % 3 === 0 && bi < 12) {
        dummy.position.set(lx, 0.165, lz);
        dummy.rotation.set(Math.PI, i * 0.8, 0);
        dummy.scale.setScalar(0.85 + (i % 3) * 0.18);
        dummy.updateMatrix();
        lotusBlooms.setMatrixAt(bi++, dummy.matrix);
      }
    }
    lotusPads.instanceMatrix.needsUpdate = true;
    lotusBlooms.instanceMatrix.needsUpdate = true;
    group.add(lotusPads, lotusBlooms);

    // GPU Instanced Swaying Bamboo Culms flanking the pond edge (x = 24.4..25.8, z = -10.8..-4.2)
    const bambooGeo = new THREE.CylinderGeometry(0.05, 0.08, 6.0, 6);
    bambooGeo.translate(0, 3.0, 0);
    const bambooMat = new THREE.MeshStandardMaterial({ color: '#3b5c14', roughness: 0.78 });
    const bambooInst = new THREE.InstancedMesh(bambooGeo, bambooMat, 42);
    for (let i = 0; i < 42; i++) {
      dummy.position.set(24.35 + ((i * 0.37) % 1.5), 0, -10.6 + ((i * 0.91) % 6.4));
      dummy.rotation.set(((i % 5) - 2) * 0.04, i * 0.7, ((i % 3) - 1) * 0.05);
      const sy = 0.72 + (i % 4) * 0.16;
      dummy.scale.set(0.9, sy, 0.9);
      dummy.updateMatrix();
      bambooInst.setMatrixAt(i, dummy.matrix);
    }
    bambooInst.instanceMatrix.needsUpdate = true;
    group.add(bambooInst);

    // Wooden Fishing Pier (+20.4) with safety guardrails
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 3.8), teakMat);
    pier.position.set(20.4, 0.25, -2.5);
    group.add(pier);
    collider.addPlatform(20.4, -2.5, 2.1, 3.8, 0.25);
    addOpenDeckRailing(group, collider, 'pier_rail_w', 19.38, -4.35, 19.38, -1.2, 0.25, 0.82);
    addOpenDeckRailing(group, collider, 'pier_rail_e', 21.42, -4.35, 21.42, -1.2, 0.25, 0.82);
    addOpenDeckRailing(group, collider, 'pier_rail_n', 19.38, -4.35, 21.42, -4.35, 0.25, 0.82);
    addInteractHitbox(group, 'fishing_pier', 20.4, 1.0, -3.5, 2.2, 2.0, 2.0, targets);

    // Wooden Footbridge (+23.2) & Bamboo Clump Hiding Spot (+23.5)
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 3.4), teakMat);
    bridge.position.set(23.2, 0.22, -1.8);
    group.add(bridge);
    collider.addPlatform(23.2, -1.8, 1.9, 3.4, 0.22);
    // Keep player from walking directly into deep pond water
    collider.addBox('pond_water_guard', 21.6, 0.8, -8.0, 8.2, 1.8, 6.8, false, true);

    const bambooHide = buildIsaanTree(24.3, -2.4, 4.6, '#2a5a2c', true);
    group.add(bambooHide);
    addInteractHitbox(group, 'hide_bamboo', 24.3, 1.1, -2.4, 2.0, 2.2, 1.8, targets);
  }

  // 6. WAT PA BAN THUNG TEMPLE COMPOUND (+26.5 .. +58.6)
  const saiSinGlowRing = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.05, 32),
    new THREE.MeshBasicMaterial({
      color: '#fff2c2',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    })
  );
  {
    // Naga Mondop Gate Archway (+26.5)
    for (const gz of [-2.4, 1.4]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 0.55), stuccoMat);
      col.position.set(26.5, 2.2, gz);
      col.castShadow = true;
      group.add(col);
      collider.addBox(`temple_gate_col_${gz}`, 26.5, 2.2, gz, 0.65, 4.4, 0.65, true, true);
    }
    const gateRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.9, 4), roofRedMat);
    gateRoof.position.set(26.5, 5.25, -0.5);
    gateRoof.rotation.y = Math.PI * 0.25;
    group.add(gateRoof);
    const tSignTex = makeThaiSignTex('วัดป่าบ้านทุ่ง', 'เขตอภัยทาน • วัดประจำหมู่บ้าน', '#7d2018', '#f5dd8e', '#e5b842');
    const tSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.72, 3.2),
      new THREE.MeshStandardMaterial({ map: tSignTex })
    );
    tSign.position.set(26.5, 4.15, -0.5);
    group.add(tSign);

    // Sacred Sai Sin White Thread Circle (+31.8) — Safe Zone against Krasue!
    saiSinGlowRing.rotation.x = -Math.PI * 0.5;
    saiSinGlowRing.position.set(31.8, 0.04, -1.2);
    group.add(saiSinGlowRing);
    const stakeMat = new THREE.MeshStandardMaterial({ color: '#c4ab72', roughness: 0.85 });
    const threadMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = 31.8 + Math.cos(a) * 1.95;
      const sz = -1.2 + Math.sin(a) * 1.95;
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.05, 6), stakeMat);
      stake.position.set(sx, 0.525, sz);
      group.add(stake);
    }
    const threadLoop = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.018, 6, 32), threadMat);
    threadLoop.rotation.x = Math.PI * 0.5;
    threadLoop.position.set(31.8, 0.92, -1.2);
    group.add(threadLoop);
    addInteractHitbox(group, 'sai_sin_circle', 31.8, 0.9, -1.2, 3.4, 1.8, 3.4, targets);

    // Golden Sri Lanka Bell Chedi (+34.4) — Sculpted LatheGeometry!
    const cx = 34.4;
    const cz = -9.6;
    const cBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.2, 3.6), stuccoMat);
    cBase.position.set(cx, 0.6, cz);
    group.add(cBase);
    const latheChedi = createLatheGoldenChedi();
    latheChedi.position.set(cx, 1.2, cz);
    latheChedi.scale.setScalar(1.38);
    group.add(latheChedi);
    collider.addBox('temple_chedi', cx, 2.0, cz, 3.8, 4.0, 3.8, true, true);

    // GRAND UBOSOT (+40.5, UBOSOT_FLOOR_Y = 1.1m) — SEAMLESS WALK-IN INTERIOR!
    const ux = 40.5;
    const uz = -8.6;
    const uw = 8.4;
    const ud = 8.0;
    const uY = UBOSOT_FLOOR_Y;

    const uBase = new THREE.Mesh(new THREE.BoxGeometry(uw + 0.6, uY, ud + 0.8), stuccoMat);
    uBase.position.set(ux, uY * 0.5, uz);
    uBase.receiveShadow = true;
    group.add(uBase);
    collider.addPlatform(ux, uz, uw + 0.6, ud + 0.8, uY);

    // Naga Front Steps leading up to Ubosot entrance (Z = -2.2 -> -4.2)
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.5) / 5;
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.42), stuccoMat);
      step.position.set(ux, t * uY, THREE.MathUtils.lerp(-2.2, -4.2, t));
      group.add(step);
    }
    collider.addRamp({
      id: 'ubosot_stairs',
      minX: ux - 1.35,
      maxX: ux + 1.35,
      minZ: -4.4,
      maxZ: -2.1,
      axis: 'z',
      startCoord: -2.1,
      endCoord: -4.4,
      startY: 0,
      endY: uY,
      active: true,
    });
    // Naga side balustrades (prevent falling off steps)
    for (const side of [-1.42, 1.42]) {
      const nagaBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 2.5), goldMat);
      nagaBody.position.set(ux + side, uY * 0.5 + 0.35, -3.25);
      nagaBody.rotation.x = 0.44;
      group.add(nagaBody);
      collider.addBox(`ubosot_naga_${side}`, ux + side, uY * 0.6, -3.25, 0.32, 1.6, 2.5, false, true);
    }

    // Ubosot Walls with Painted Murals inside!
    const uWallH = 4.4;
    const uWallY = uY + uWallH * 0.5;
    const muralMat = new THREE.MeshStandardMaterial({ map: makeUbosotMuralTex(), roughness: 0.78 });
    const uBack = new THREE.Mesh(new THREE.BoxGeometry(uw, uWallH, 0.28), [stuccoMat, stuccoMat, stuccoMat, stuccoMat, muralMat, stuccoMat]);
    uBack.position.set(ux, uWallY, uz - ud * 0.5);
    group.add(uBack);
    collider.addBox('ubosot_back', ux, uWallY, uz - ud * 0.5, uw, uWallH, 0.38, true, true);

    for (const side of [-1, 1]) {
      const uSide = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, uWallH, ud),
        side < 0 ? [muralMat, stuccoMat, stuccoMat, stuccoMat, stuccoMat, stuccoMat] : [stuccoMat, muralMat, stuccoMat, stuccoMat, stuccoMat, stuccoMat]
      );
      uSide.position.set(ux + side * uw * 0.5, uWallY, uz);
      group.add(uSide);
      collider.addBox(`ubosot_side_${side}`, ux + side * uw * 0.5, uWallY, uz, 0.38, uWallH, ud, true, true);
    }

    // Front wall with wide double doorway (X = ux - 1.0 .. ux + 1.0)
    for (const side of [-1, 1]) {
      const fw = new THREE.Mesh(new THREE.BoxGeometry(3.2, uWallH, 0.28), stuccoMat);
      fw.position.set(ux + side * 2.6, uWallY, uz + ud * 0.5);
      group.add(fw);
      collider.addBox(`ubosot_front_${side}`, ux + side * 2.6, uWallY, uz + ud * 0.5, 3.2, uWallH, 0.38, true, true);
    }

    buildHingedDoor(group, collider, targets, doors, {
      id: 'door_ubosot_main',
      hingeX: ux - 1.0,
      baseY: uY,
      hingeZ: uz + ud * 0.5,
      width: 2.0,
      height: 2.9,
      color: '#7a1f18',
      openAngle: -Math.PI * 0.62,
    });

    // Tiered Thai Temple Roof
    const uRoof1 = new THREE.Mesh(new THREE.BoxGeometry(uw + 1.6, 0.24, ud + 1.8), roofRedMat);
    uRoof1.position.set(ux, uY + uWallH + 0.15, uz);
    group.add(uRoof1);
    const uRoofTop = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.8, 4), roofRedMat);
    uRoofTop.position.set(ux, uY + uWallH + 1.6, uz);
    uRoofTop.rotation.y = Math.PI * 0.25;
    group.add(uRoofTop);
    const ubosotChofah = createExtrudedChofah(1.25);
    ubosotChofah.position.set(ux, uY + uWallH + 3.25, uz);
    group.add(ubosotChofah);

    // Glowing Golden Phra Prathan Altar inside Ubosot
    const altarBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.05, 1.5), goldMat);
    altarBase.position.set(ux, uY + 0.525, uz - 2.6);
    group.add(altarBase);
    const buddhaBody = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.75, 10), goldMat);
    buddhaBody.position.set(ux, uY + 1.9, uz - 2.6);
    group.add(buddhaBody);
    const buddhaHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), goldMat);
    buddhaHead.position.set(ux, uY + 2.85, uz - 2.6);
    group.add(buddhaHead);
    const altarHalo = createLightHaloSprite('#ffd97a', 2.4, 0.42);
    altarHalo.position.set(ux, uY + 2.2, uz - 2.2);
    group.add(altarHalo);

    lightPool.addNode({
      id: 'ubosot_altar_light',
      x: ux,
      y: uY + 2.6,
      z: uz - 1.5,
      color: '#ffd074',
      baseIntensity: 2.4,
      distance: 11.5,
      decay: 1.5,
      floor: 1,
      flickerSeed: 1.1,
      corridorBreakerAffected: false,
      haloSprite: altarHalo,
      haloBaseOpacity: 0.42,
    });

    // Lai Rod Nam Scripture Cabinet & Prayer Rug
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.85, 0.72),
      new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.5, metalness: 0.25 })
    );
    cabinet.position.set(ux - 2.9, uY + 0.925, uz - 2.4);
    group.add(cabinet);
    addInteractHitbox(group, 'ubosot_altar', ux, uY + 1.4, uz - 1.8, 3.0, 2.6, 2.2, targets);
    addInteractHitbox(group, 'ubosot_cabinet', ux - 2.9, uY + 1.2, uz - 2.2, 1.6, 2.0, 1.4, targets);

    // Bell Tower (+47.8)
    const btx = 47.8;
    const btz = -7.6;
    const btBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.4, 2.2), stuccoMat);
    btBase.position.set(btx, 2.2, btz);
    group.add(btBase);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.75, 10), goldMat);
    bell.position.set(btx, 5.1, btz);
    group.add(bell);
    const btRoof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.4, 4), roofRedMat);
    btRoof.position.set(btx, 6.2, btz);
    btRoof.rotation.y = Math.PI * 0.25;
    group.add(btRoof);
    collider.addBox('bell_tower', btx, 2.2, btz, 2.4, 4.4, 2.4, true, true);

    // LUANG PHI'S WOODEN KUTI (+54.5, KUTI_FLOOR_Y = 1.25m) — SEAMLESS WALK-IN INTERIOR!
    const kx = 54.5;
    const kz = -7.2;
    const kw = 5.4;
    const kd = 4.6;
    const kY = KUTI_FLOOR_Y;

    const kFloor = new THREE.Mesh(new THREE.BoxGeometry(kw, 0.16, kd + 1.4), teakMat);
    kFloor.position.set(kx, kY - 0.08, kz + 0.7);
    group.add(kFloor);
    collider.addPlatform(kx, kz + 0.7, kw, kd + 1.4, kY);
    for (const px of [-2.4, 2.4]) {
      for (const pz of [-2.1, 2.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, kY, 8), darkWoodMat);
        post.position.set(kx + px, kY * 0.5, kz + pz);
        group.add(post);
      }
    }

    // Kuti front steps (Z = -2.6 -> -4.1)
    for (let s = 0; s < 5; s++) {
      const t = (s + 0.5) / 5;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 0.34), teakMat);
      step.position.set(kx, t * kY, THREE.MathUtils.lerp(-2.6, -4.1, t));
      group.add(step);
    }
    collider.addRamp({
      id: 'kuti_stairs',
      minX: kx - 0.85,
      maxX: kx + 0.85,
      minZ: -4.2,
      maxZ: -2.5,
      axis: 'z',
      startCoord: -2.5,
      endCoord: -4.2,
      startY: 0,
      endY: kY,
      active: true,
    });
    addOpenDeckRailing(group, collider, 'kuti_rail_l', kx - 2.65, kz + 2.9, kx - 0.9, kz + 2.9, kY, 0.85);
    addOpenDeckRailing(group, collider, 'kuti_rail_r', kx + 0.9, kz + 2.9, kx + 2.65, kz + 2.9, kY, 0.85);

    const kWallH = 2.8;
    const kWallY = kY + kWallH * 0.5;
    const kBack = new THREE.Mesh(new THREE.BoxGeometry(kw, kWallH, 0.18), teakMat);
    kBack.position.set(kx, kWallY, kz - kd * 0.5);
    group.add(kBack);
    collider.addBox('kuti_back', kx, kWallY, kz - kd * 0.5, kw, kWallH, 0.28, true, true);
    for (const side of [-1, 1]) {
      const ks = new THREE.Mesh(new THREE.BoxGeometry(0.18, kWallH, kd), teakMat);
      ks.position.set(kx + side * kw * 0.5, kWallY, kz);
      group.add(ks);
      collider.addBox(`kuti_s_${side}`, kx + side * kw * 0.5, kWallY, kz, 0.28, kWallH, kd, true, true);
    }
    for (const side of [-1, 1]) {
      const kf = new THREE.Mesh(new THREE.BoxGeometry(2.05, kWallH, 0.18), teakMat);
      kf.position.set(kx + side * 1.67, kWallY, kz + kd * 0.5);
      group.add(kf);
      collider.addBox(`kuti_f_${side}`, kx + side * 1.67, kWallY, kz + kd * 0.5, 2.05, kWallH, 0.28, true, true);
    }
    buildHingedDoor(group, collider, targets, doors, {
      id: 'door_kuti',
      hingeX: kx - 0.65,
      baseY: kY,
      hingeZ: kz + kd * 0.5,
      width: 1.3,
      height: 2.2,
      color: '#52341c',
      openAngle: -Math.PI * 0.58,
    });
    const kRoof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.8, 4), roofRedMat);
    kRoof.position.set(kx, kY + kWallH + 0.85, kz + 0.2);
    kRoof.rotation.y = Math.PI * 0.25;
    group.add(kRoof);

    // Luang Phi 3D NPC inside Kuti
    const monk = createIsaan3DHuman('monk');
    monk.root.position.set(kx, kY, kz - 0.6);
    group.add(monk.root);
    centerNpcs.push({ rig: monk, phase: 1.2 });
    addInteractHitbox(group, 'npc_monk', kx, kY + 1.0, kz - 0.6, 2.2, 2.2, 2.2, targets);

    lightPool.addNode({
      id: 'kuti_lamp',
      x: kx,
      y: kY + 2.4,
      z: kz,
      color: '#ffca72',
      baseIntensity: 1.8,
      distance: 9.5,
      decay: 1.5,
      floor: 1,
      flickerSeed: 2.3,
      corridorBreakerAffected: false,
    });
  }

  return {
    group,
    doors,
    jujubeThornsMesh,
    saiSinGlowRing,
    nangTaniRig,
    campfireLight,
    campfire3D,
    centerNpcs,
    pondWaterShader,
    lotusPads,
    lotusBlooms,
  };
}

export function animateCenterAndTemple3D(
  refs: CenterAndTemple3DRefs,
  clock: number,
  isNight: boolean,
  isDusk = false,
  isLockdown = false
): void {
  // Nang Tani appears eerily at banana clump at night
  refs.nangTaniRig.root.visible = isNight;
  if (isNight) {
    refs.nangTaniRig.root.position.y = 0.08 + Math.sin(clock * 2.0) * 0.06;
    animateIsaanHuman(refs.nangTaniRig, clock, 'idle', 2.0);
  }

  // Sai Sin holy circle subtle pulse
  (refs.saiSinGlowRing.material as THREE.MeshBasicMaterial).opacity =
    (isNight ? 0.55 : 0.26) + Math.sin(clock * 2.8) * 0.14;

  // Campfire GLSL flames, sparks & soft ambient glow flicker
  refs.campfire3D.update(clock);
  (refs.campfireLight.material as THREE.SpriteMaterial).opacity =
    (isNight ? 0.58 : isDusk ? 0.42 : 0.22) + Math.sin(clock * 9.5) * 0.1;

  // Real-time GLSL Pond Water Shader animation + gentle lotus bobbing
  refs.pondWaterShader.update(clock, isNight, isDusk, isLockdown);
  const bob = Math.sin(clock * 1.6) * 0.015;
  refs.lotusPads.position.y = bob;
  refs.lotusBlooms.position.y = bob;

  for (const n of refs.centerNpcs) {
    animateIsaanHuman(n.rig, clock, n.rig.isSeated ? 'seated' : 'idle', n.phase);
  }
}
