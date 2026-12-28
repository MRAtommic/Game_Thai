import * as THREE from 'three';
import { createPbrMaterial } from '../../art/PbrTextureFactory';
import { TimePeriod } from '../../types';
import { getQualityPreset } from '../../ui/SettingsMenu';
import { PostBloomRenderer } from '../../world/PostBloom';
import { attachWebGLContextGuards, disposeObject3DTree } from '../../world/WorldPolish';
import { createLightHaloSprite, Dorm3DLightPool } from '../Dorm3DLightPool';
import { WorldCollider3D } from '../WorldCollider3D';
import {
  animate3DKrasue,
  animateIsaanHuman,
  ArticulatedIsaanRig,
  Bicycle3DRig,
  create3DBicycleRig,
  create3DKrasueRig,
  createIsaan3DHuman,
  Krasue3DRig,
} from './Isaan3DCharacters';
import {
  animateCenterAndTemple3D,
  buildIsaan3DCenterAndTemple,
  CenterAndTemple3DRefs,
} from './Isaan3DCenterAndTemple';
import {
  animateEastFairAndCemetery3D,
  buildIsaan3DEastFairAndCemetery,
  EastFairAndCemetery3DRefs,
} from './Isaan3DEastFairAndCemetery';
import {
  animateIsaan3DLifeAndTraffic,
  buildIsaan3DLifeAndTraffic,
  Isaan3DLifeRefs,
} from './Isaan3DLifeAndTraffic';
import {
  addInteractHitbox,
  buildIsaanTree,
  HingedDoor3D,
  ISAAN3D_ROAD_WIDTH,
  ISAAN3D_ROAD_Z,
  ISAAN3D_WALK_MAX_Z,
  ISAAN3D_WALK_MIN_Z,
  IsaanInteractTarget,
} from './Isaan3DShared';
import {
  animateWestVillage3D,
  buildIsaan3DWestVillage,
  WestVillage3DRefs,
} from './Isaan3DWestVillage';

export type IsaanVillageMood = 'festive' | 'uneasy' | 'lockdown';

export class Isaan3DWorld {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public collider: WorldCollider3D;

  public readonly interactTargets: IsaanInteractTarget[] = [];
  public readonly doors: HingedDoor3D[] = [];

  private lightPool: Dorm3DLightPool;
  private westRefs: WestVillage3DRefs;
  private centerRefs: CenterAndTemple3DRefs;
  private eastRefs: EastFairAndCemetery3DRefs;
  private lifeRefs: Isaan3DLifeRefs;

  private hemiLight: THREE.HemisphereLight;
  private sunMoonLight: THREE.DirectionalLight;
  private skyDomeMat: THREE.MeshBasicMaterial;
  private skyDomeMesh: THREE.Mesh;
  private celestialGroup: THREE.Group;
  private moonMesh: THREE.Mesh;
  private moonHalo: THREE.Sprite;

  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightFill: THREE.PointLight;
  private fpFlashlightMesh: THREE.Group;
  private fpBikeBars: THREE.Group;

  private playerRig: ArticulatedIsaanRig;
  private parkedBike: Bicycle3DRig;
  private mountedBike: Bicycle3DRig;
  public krasueRig: Krasue3DRig;

  private postBloom?: PostBloomRenderer;
  private cleanupContextGuards?: () => void;

  private animClock = 0;
  private raycaster = new THREE.Raycaster();
  private skyColor = new THREE.Color('#1a2840');
  private tmpColor = new THREE.Color();
  private tmpVecA = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8bb6d8');
    this.scene.fog = new THREE.FogExp2('#8bb6d8', 0.0055);

    this.camera = new THREE.PerspectiveCamera(
      68,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.08,
      240
    );

    const qp = getQualityPreset();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxDpr));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = qp.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.postBloom = new PostBloomRenderer(this.renderer, this.scene, this.camera, 0.14, 0.28, 0.92, 'ch2');
    this.cleanupContextGuards = attachWebGLContextGuards(canvas, () => {
      this.applyGraphicsQuality();
      this.renderer.compile(this.scene, this.camera);
    });
    window.addEventListener('reuan-quality-changed', this.applyGraphicsQuality);

    this.hemiLight = new THREE.HemisphereLight('#d8ebff', '#5c523c', 0.95);
    this.scene.add(this.hemiLight);

    this.sunMoonLight = new THREE.DirectionalLight('#fff2d4', 1.25);
    this.sunMoonLight.position.set(22, 34, 24);
    this.sunMoonLight.castShadow = qp.shadows;
    this.sunMoonLight.shadow.mapSize.set(qp.shadowSize, qp.shadowSize);
    this.sunMoonLight.shadow.camera.near = 2;
    this.sunMoonLight.shadow.camera.far = 95;
    this.sunMoonLight.shadow.camera.left = -28;
    this.sunMoonLight.shadow.camera.right = 28;
    this.sunMoonLight.shadow.camera.top = 28;
    this.sunMoonLight.shadow.camera.bottom = -12;
    this.sunMoonLight.shadow.bias = -0.0018;
    this.sunMoonLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunMoonLight);
    this.scene.add(this.sunMoonLight.target);

    // 360° Sky Dome + Moon/Sun
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      color: '#6ca4d6',
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(210, 24, 16), this.skyDomeMat);
    this.scene.add(this.skyDomeMesh);

    this.celestialGroup = new THREE.Group();
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fff8dc', fog: false })
    );
    this.moonHalo = createLightHaloSprite('#ffeebb', 24, 0.55);
    this.celestialGroup.add(this.moonMesh, this.moonHalo);
    this.scene.add(this.celestialGroup);

    // World Collider & Hardware Light Pool (8 PointLights max)
    this.collider = new WorldCollider3D();
    this.lightPool = new Dorm3DLightPool(this.scene, 8);

    // Build Ground, Road, Rice Paddies, Phuphan Hills & Streetlamps
    this.buildTerrainAndSkyline();

    // Build all 3 Zones + Living Village
    this.westRefs = buildIsaan3DWestVillage(this.scene, this.collider, this.lightPool, this.interactTargets);
    this.centerRefs = buildIsaan3DCenterAndTemple(this.scene, this.collider, this.lightPool, this.interactTargets);
    this.eastRefs = buildIsaan3DEastFairAndCemetery(this.scene, this.collider, this.lightPool, this.interactTargets);
    this.lifeRefs = buildIsaan3DLifeAndTraffic(this.scene);
    this.doors.push(...this.centerRefs.doors, ...this.eastRefs.doors);

    // Player 3D Rig (Noom) + Mounted Bike (for 3P riding) + Parked Bike at (-6.5)
    this.playerRig = createIsaan3DHuman('noom');
    this.scene.add(this.playerRig.root);

    this.mountedBike = create3DBicycleRig('#2c6b52');
    this.mountedBike.root.visible = false;
    this.scene.add(this.mountedBike.root);

    this.parkedBike = create3DBicycleRig('#2c6b52');
    this.parkedBike.root.position.set(-6.5, 0, -2.6);
    this.parkedBike.root.rotation.y = Math.PI * 0.42;
    this.scene.add(this.parkedBike.root);
    addInteractHitbox(this.scene, 'parked_bicycle', -6.5, 0.85, -2.6, 1.9, 1.7, 1.5, this.interactTargets);

    // 3D Krasue Horror Boss
    this.krasueRig = create3DKrasueRig();
    this.krasueRig.root.position.set(40, 2.2, -12);
    this.krasueRig.root.visible = false;
    this.scene.add(this.krasueRig.root);

    // Flashlight SpotLight + Close Fill + 1P Handheld Flashlight & 1P Bike Handlebars
    this.flashlight = new THREE.SpotLight('#fff1d4', 0, 26, Math.PI * 0.24, 0.55, 1.35);
    this.flashlight.castShadow = false;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.flashlightFill = new THREE.PointLight('#ffe8be', 0, 6.5, 1.6);
    this.scene.add(this.flashlightFill);

    this.fpFlashlightMesh = new THREE.Group();
    const torchBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.032, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: '#1c2026', metalness: 0.6, roughness: 0.4 })
    );
    torchBody.rotation.x = Math.PI * 0.5;
    this.fpFlashlightMesh.add(torchBody);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.026, 10),
      new THREE.MeshBasicMaterial({ color: '#fff3cc' })
    );
    lens.position.z = -0.125;
    lens.rotation.y = Math.PI;
    this.fpFlashlightMesh.add(lens);
    this.fpFlashlightMesh.position.set(0.28, -0.24, -0.45);
    this.camera.add(this.fpFlashlightMesh);

    // 1P Bicycle Handlebar + Wicker Basket overlay attached to camera when riding in 1P
    this.fpBikeBars = new THREE.Group();
    const barMat = new THREE.MeshStandardMaterial({ color: '#cfd6de', metalness: 0.7, roughness: 0.25 });
    const gripMat = new THREE.MeshStandardMaterial({ color: '#1c1e24', roughness: 0.85 });
    const basketMat = new THREE.MeshStandardMaterial({ color: '#b48a54', roughness: 0.88 });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 8), barMat);
    bar.rotation.z = Math.PI * 0.5;
    this.fpBikeBars.add(bar);
    for (const sx of [-0.32, 0.32]) {
      const g = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 8), gripMat);
      g.rotation.z = Math.PI * 0.5;
      g.position.set(sx, 0, 0);
      this.fpBikeBars.add(g);
    }
    const bsk = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.24), basketMat);
    bsk.position.set(0, -0.14, -0.2);
    this.fpBikeBars.add(bsk);
    this.fpBikeBars.position.set(0, -0.34, -0.58);
    this.fpBikeBars.visible = false;
    this.camera.add(this.fpBikeBars);
    this.scene.add(this.camera);

    window.addEventListener('resize', this.onResize);
  }

  private buildTerrainAndSkyline(): void {
    const totalW = 340;
    const lateriteMat = createPbrMaterial('laterite_earth', 48, 5);
    const grassMat = createPbrMaterial('paddy_grass', 64, 24);
    const roadMat = createPbrMaterial('asphalt_wet', 44, 2);

    // Main ground platform across full walkable zone
    this.collider.addPlatform(10, -4.0, 268, 32, 0);
    // North & South world boundary walls (natural hedge/ditch edges)
    this.collider.addBox('north_bound', 10, 2.0, ISAAN3D_WALK_MIN_Z, 268, 4.0, 1.0, false, true);
    this.collider.addBox('south_bound', 10, 2.0, ISAAN3D_WALK_MAX_Z, 268, 4.0, 1.0, false, true);

    // Vast Rice Paddies North & South (360° horizon continuity)
    const paddyNorth = new THREE.Mesh(new THREE.PlaneGeometry(totalW, 130), grassMat);
    paddyNorth.rotation.x = -Math.PI * 0.5;
    paddyNorth.position.set(10, -0.04, -78);
    paddyNorth.receiveShadow = true;
    this.scene.add(paddyNorth);

    const paddySouth = new THREE.Mesh(new THREE.PlaneGeometry(totalW, 120), grassMat);
    paddySouth.rotation.x = -Math.PI * 0.5;
    paddySouth.position.set(10, -0.04, 70);
    paddySouth.receiveShadow = true;
    this.scene.add(paddySouth);

    // Village Laterite Walkway strip (Z = -18 .. +3.0)
    const walkway = new THREE.Mesh(new THREE.PlaneGeometry(290, 21.5), lateriteMat);
    walkway.rotation.x = -Math.PI * 0.5;
    walkway.position.set(10, 0.0, -7.6);
    walkway.receiveShadow = true;
    this.scene.add(walkway);

    // Rural 2-Lane Asphalt Highway (Z = 6.2, width = 6.6)
    const road = new THREE.Mesh(new THREE.PlaneGeometry(310, ISAAN3D_ROAD_WIDTH), roadMat);
    road.rotation.x = -Math.PI * 0.5;
    road.position.set(10, 0.015, ISAAN3D_ROAD_Z);
    road.receiveShadow = true;
    this.scene.add(road);

    // Dashed yellow center lane markings
    const dashMat = new THREE.MeshBasicMaterial({ color: '#e6c24a' });
    for (let dx = -125; dx <= 145; dx += 5.5) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.14), dashMat);
      dash.rotation.x = -Math.PI * 0.5;
      dash.position.set(dx, 0.025, ISAAN3D_ROAD_Z);
      this.scene.add(dash);
    }

    // Distant Phuphan Hills silhouette around North & South horizon (360° depth)
    const hillMat = new THREE.MeshStandardMaterial({ color: '#243c2c', roughness: 0.96 });
    for (let i = 0; i < 18; i++) {
      const hx = -140 + i * 18;
      const h = 11 + (i % 4) * 5.5;
      const hillN = new THREE.Mesh(new THREE.ConeGeometry(19, h, 7), hillMat);
      hillN.position.set(hx, h * 0.45, -72 - (i % 3) * 14);
      this.scene.add(hillN);

      const hillS = new THREE.Mesh(new THREE.ConeGeometry(22, h * 0.85, 7), hillMat);
      hillS.position.set(hx + 6, h * 0.4, 78 + (i % 3) * 12);
      this.scene.add(hillS);
    }

    // Sugar Palm silhouettes & Village Streetlamps every 18m along walkway edge
    const poleMat = new THREE.MeshStandardMaterial({ color: '#585c62', roughness: 0.8 });
    const bulbMatBase = new THREE.MeshStandardMaterial({
      color: '#ffefc4',
      emissive: '#ffc25e',
      emissiveIntensity: 1.5,
    });
    for (let x = -112; x <= 130; x += 18) {
      // Roadside utility lamp pole (skip deep cemetery so cemetery stays scary & dark!)
      if (x < 104) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 8), poleMat);
        pole.position.set(x, 2.7, 2.65);
        this.scene.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.15), poleMat);
        arm.position.set(x, 5.25, 3.15);
        this.scene.add(arm);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bulbMatBase.clone());
        bulb.position.set(x, 5.15, 3.65);
        this.scene.add(bulb);
        const halo = createLightHaloSprite('#ffd484', 1.65, 0.45);
        halo.position.set(x, 5.15, 3.65);
        this.scene.add(halo);

        this.lightPool.addNode({
          id: `village_lamp_${x}`,
          x,
          y: 5.05,
          z: 3.65,
          color: '#ffd078',
          baseIntensity: 2.8,
          distance: 18,
          decay: 1.35,
          floor: 0,
          flickerSeed: Math.abs(x) * 0.09,
          corridorBreakerAffected: false,
          bulbMat: bulb.material as THREE.MeshStandardMaterial,
          haloSprite: halo,
          haloBaseOpacity: 0.45,
        });
      }

      // Scenic background sugar palms north & south of the road
      this.scene.add(buildIsaanTree(x + 5, -19.5 - (Math.abs(x) % 5), 8.2, '#234a20', true));
      this.scene.add(buildIsaanTree(x - 4, 15.5 + (Math.abs(x) % 4), 7.6, '#264f22', true));
    }
  }

  public setJujubeThornsVisible(visible: boolean): void {
    this.centerRefs.jujubeThornsMesh.visible = visible;
  }

  public toggleDoor(doorId: string): boolean {
    const d = this.doors.find((item) => item.id === doorId);
    if (!d) return false;
    d.isOpen = !d.isOpen;
    this.collider.setBoxActive(d.colliderId, !d.isOpen);
    return d.isOpen;
  }

  public raycastInteract(maxDistance = 3.1): string | null {
    const offsets = [
      [0, 0],
      [0.035, 0],
      [-0.035, 0],
      [0, 0.035],
      [0, -0.035],
    ];
    const meshes = this.interactTargets.map((t) => t.mesh);
    this.raycaster.far = maxDistance;
    for (const [ox, oy] of offsets) {
      this.raycaster.setFromCamera(new THREE.Vector2(ox, oy), this.camera);
      const hits = this.raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.interactId as string | undefined;
        if (id) return id;
      }
    }
    return null;
  }

  public update(opts: {
    dt: number;
    playerPos: THREE.Vector3;
    playerYaw: number;
    isFirstPerson: boolean;
    isMoving: boolean;
    isRidingBike: boolean;
    bikeSpeed: number;
    flashlightOn: boolean;
    batteryPct: number;
    timePeriod: TimePeriod;
    mood: IsaanVillageMood;
    krasueActive: boolean;
    krasuePos: THREE.Vector3;
    krasueRecoilFlash: number;
  }): void {
    const { dt, playerPos, playerYaw, isFirstPerson, isMoving, isRidingBike, bikeSpeed, timePeriod, mood } = opts;
    this.animClock += dt;

    const isNight = timePeriod === 'night';
    const isDusk = timePeriod === 'evening' || timePeriod === 'dawn';
    const isLockdown = mood === 'lockdown';

    // Determine if player is inside one of the 4 enclosed buildings or deep cemetery
    const inStiltHouse = playerPos.y > 1.8 && playerPos.x > -5.0 && playerPos.x < 5.0 && playerPos.z < -4.0;
    const inUbosot = playerPos.y > 0.7 && playerPos.x > 36.0 && playerPos.x < 45.0 && playerPos.z < -4.5;
    const inKuti = playerPos.y > 0.8 && playerPos.x > 51.5 && playerPos.x < 57.5 && playerPos.z < -4.5;
    const inMidwifeHut = playerPos.y > 0.4 && playerPos.x > 126.5 && playerPos.x < 132.5 && playerPos.z < -4.2;
    const inCemetery = playerPos.x > 103.5;
    const isIndoors = inStiltHouse || inUbosot || inKuti || inMidwifeHut;

    // 1. Realistic Sky, Fog, Sun/Moon & Indoor-vs-Outdoor Contrast
    if (isNight) {
      this.skyColor.set(isLockdown ? '#060a14' : '#0b1426');
      this.skyDomeMat.color.copy(this.skyColor);
      this.scene.background = this.skyColor;
      (this.scene.fog as THREE.FogExp2).color.copy(this.skyColor);
      (this.scene.fog as THREE.FogExp2).density = isIndoors ? 0.022 : inCemetery ? 0.017 : isLockdown ? 0.014 : 0.0095;

      // Indoors & deep cemetery are genuinely dark at night so flashlight [F] is essential; outdoors is moonlit!
      this.hemiLight.color.set('#6482b8');
      this.hemiLight.groundColor.set('#182028');
      this.hemiLight.intensity = isIndoors ? 0.14 : inCemetery ? 0.24 : isLockdown ? 0.34 : 0.5;
      this.sunMoonLight.color.set('#a8c4ff');
      this.sunMoonLight.intensity = isIndoors ? 0.08 : inCemetery ? 0.26 : 0.56;
    } else if (isDusk) {
      this.skyColor.set('#c46e48');
      this.skyDomeMat.color.copy(this.skyColor);
      this.scene.background = this.skyColor;
      (this.scene.fog as THREE.FogExp2).color.set('#9e5d44');
      (this.scene.fog as THREE.FogExp2).density = isIndoors ? 0.012 : 0.0072;
      this.hemiLight.color.set('#ffba82');
      this.hemiLight.groundColor.set('#44342a');
      this.hemiLight.intensity = isIndoors ? 0.42 : 0.78;
      this.sunMoonLight.color.set('#ff9b52');
      this.sunMoonLight.intensity = isIndoors ? 0.3 : 1.05;
    } else {
      this.skyColor.set('#84b8e2');
      this.skyDomeMat.color.copy(this.skyColor);
      this.scene.background = this.skyColor;
      (this.scene.fog as THREE.FogExp2).color.set('#a4cce8');
      (this.scene.fog as THREE.FogExp2).density = 0.0042;
      this.hemiLight.color.set('#dceeff');
      this.hemiLight.groundColor.set('#665c42');
      this.hemiLight.intensity = isIndoors ? 0.55 : 0.96;
      this.sunMoonLight.color.set('#fff3d4');
      this.sunMoonLight.intensity = isIndoors ? 0.35 : 1.3;
    }

    // Keep sky dome, moon & shadow frustum centered on player across the 259m world!
    this.skyDomeMesh.position.set(playerPos.x, 0, playerPos.z);
    this.celestialGroup.position.set(playerPos.x - 45, isNight ? 62 : isDusk ? 26 : 78, playerPos.z - 95);
    this.sunMoonLight.position.set(playerPos.x + 22, isNight ? 28 : 36, playerPos.z + 24);
    this.sunMoonLight.target.position.set(playerPos.x, 0, playerPos.z);
    this.sunMoonLight.target.updateMatrixWorld();

    // 2. Spatial Chunk Culling for effortless 60 FPS across 259m
    this.westRefs.group.visible = playerPos.x < 45;
    this.centerRefs.group.visible = playerPos.x > -72 && playerPos.x < 110;
    this.eastRefs.group.visible = playerPos.x > 12;

    // 3. Smooth Hinged Doors
    for (const d of this.doors) {
      const targetAngle = d.isOpen ? d.openAngle : 0;
      d.currentAngle = THREE.MathUtils.lerp(d.currentAngle, targetAngle, Math.min(1, dt * 8.5));
      d.pivot.rotation.y = d.currentAngle;
    }

    // 4. Player Rig & Bicycle (1P vs 3P)
    this.parkedBike.root.visible = !isRidingBike;
    this.playerRig.root.visible = !isFirstPerson;
    this.playerRig.root.position.set(playerPos.x, playerPos.y, playerPos.z);
    this.playerRig.root.rotation.y = playerYaw + Math.PI;

    this.mountedBike.root.visible = isRidingBike && !isFirstPerson;
    this.fpBikeBars.visible = isRidingBike && isFirstPerson;
    if (isRidingBike) {
      this.mountedBike.root.position.set(playerPos.x, playerPos.y, playerPos.z);
      this.mountedBike.root.rotation.y = playerYaw + Math.PI;
      this.mountedBike.frontWheel.rotation.x += bikeSpeed * dt * 2.8;
      this.mountedBike.rearWheel.rotation.x += bikeSpeed * dt * 2.8;
      animateIsaanHuman(this.playerRig, this.animClock * (Math.abs(bikeSpeed) > 0.2 ? 1.0 : 0.1), 'pedal', 0);
      this.fpBikeBars.rotation.z = Math.sin(this.animClock * 7.5) * (Math.abs(bikeSpeed) > 0.3 ? 0.025 : 0.003);
    } else {
      animateIsaanHuman(this.playerRig, this.animClock, isMoving ? 'walk' : 'idle', 0);
    }

    // 5. Flashlight beam (intensity scales with battery!)
    const effectiveFlash = opts.flashlightOn && opts.batteryPct > 0.5;
    this.fpFlashlightMesh.visible = isFirstPerson && !isRidingBike;
    if (effectiveFlash) {
      const batScale = opts.batteryPct < 15 ? 0.45 + Math.sin(this.animClock * 24) * 0.35 : 1.0;
      this.camera.getWorldPosition(this.tmpVecA);
      this.camera.getWorldDirection(this.tmpDir);
      this.flashlight.position.copy(this.tmpVecA).addScaledVector(this.tmpDir, 0.2);
      this.flashlightTarget.position.copy(this.tmpVecA).addScaledVector(this.tmpDir, 10);
      this.flashlight.intensity = (isNight || isIndoors ? 26.0 : 3.2) * batScale;
      this.flashlightFill.position.copy(this.tmpVecA).addScaledVector(this.tmpDir, 0.9);
      this.flashlightFill.intensity = (isNight || isIndoors ? 3.2 : 0.45) * batScale;
    } else {
      this.flashlight.intensity = 0;
      this.flashlightFill.intensity = 0;
    }

    // 6. Update Hardware Light Pool
    const dayScale = isNight ? 0 : isDusk ? 0.3 : 1.0;
    this.lightPool.update(playerPos, isIndoors ? 1 : 0, this.animClock, false, dayScale);

    // 7. Animate Zones, Living Village & 3D Krasue Boss
    if (this.westRefs.group.visible) {
      animateWestVillage3D(this.westRefs, this.animClock, isNight, isLockdown);
    }
    if (this.centerRefs.group.visible) {
      animateCenterAndTemple3D(this.centerRefs, this.animClock, isNight);
    }
    if (this.eastRefs.group.visible) {
      animateEastFairAndCemetery3D(this.eastRefs, this.animClock, isNight, isLockdown);
    }
    animateIsaan3DLifeAndTraffic(this.lifeRefs, dt, this.animClock, isNight, isLockdown);

    this.krasueRig.root.visible = opts.krasueActive;
    if (opts.krasueActive) {
      this.krasueRig.root.position.copy(opts.krasuePos);
      this.krasueRig.root.lookAt(playerPos.x, opts.krasuePos.y, playerPos.z);
      animate3DKrasue(this.krasueRig, this.animClock, opts.krasueRecoilFlash);
    }

    // 8. Render with PostBloom
    if (this.postBloom) {
      this.postBloom.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    void this.tmpColor;
  }

  private applyGraphicsQuality = (): void => {
    const qp = getQualityPreset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxDpr));
    this.renderer.shadowMap.enabled = qp.shadows;
    this.sunMoonLight.castShadow = qp.shadows;
    this.sunMoonLight.shadow.mapSize.set(qp.shadowSize, qp.shadowSize);
    this.postBloom?.resize(window.innerWidth, window.innerHeight);
  };

  private onResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postBloom?.resize(w, h);
  };

  public destroy(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('reuan-quality-changed', this.applyGraphicsQuality);
    this.cleanupContextGuards?.();
    this.postBloom?.dispose();
    disposeObject3DTree(this.scene);
    this.renderer.dispose();
  }
}
