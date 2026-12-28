import * as THREE from 'three';
import { createPbrMaterial } from '../../art/PbrTextureFactory';
import { TimePeriod } from '../../types';
import { getQualityPreset } from '../../ui/SettingsMenu';
import { PostBloomRenderer } from '../../world/PostBloom';
import { attachWebGLContextGuards, disposeObject3DTree } from '../../world/WorldPolish';
import {
  createIsaanParticleSystems,
  createNoiseDisplacedPhuphanRange,
  createPowerLinesAndGooseneckLamps,
  createVolumetricSunShafts,
  fbm2D,
  IsaanParticleSystemsRefs,
  PhuphanRangeRefs,
  VolumetricShaftsRefs,
} from '../../world/IsaanGraphicsFX';
import {
  createDynamicSkyDomeShader,
  createGroundLampPoolDecals,
  DynamicSkyDomeRefs,
  GroundLampPoolsRefs,
} from '../ShaderUpgrade3D';
import { buildIsaan3DSceneDressing } from '../SceneDressing3D';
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
  private skyDome!: DynamicSkyDomeRefs;
  private lampPools!: GroundLampPoolsRefs;
  private dressing!: { group: THREE.Group; update: (clock: number, isNight: boolean, isDusk: boolean) => void };
  private celestialGroup: THREE.Group;
  private moonMesh: THREE.Mesh;
  private moonHalo: THREE.Sprite;

  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightFill: THREE.PointLight;
  private flashlightBeam: THREE.Mesh;
  private fpFlashlightMesh: THREE.Group;
  private fpBikeBars: THREE.Group;

  private playerRig: ArticulatedIsaanRig;
  private parkedBike: Bicycle3DRig;
  private mountedBike: Bicycle3DRig;
  public krasueRig: Krasue3DRig;

  private postBloom?: PostBloomRenderer;
  private cleanupContextGuards?: () => void;
  private phuphanNorth!: PhuphanRangeRefs;
  private phuphanSouth!: PhuphanRangeRefs;
  private volumetricShafts!: VolumetricShaftsRefs;
  private particleSystems!: IsaanParticleSystemsRefs;
  private lampBulbs: THREE.MeshStandardMaterial[] = [];
  private lampCones: THREE.ShaderMaterial[] = [];
  private riceBladeMat!: THREE.ShaderMaterial;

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
    this.sunMoonLight.shadow.camera.far = 85;
    this.sunMoonLight.shadow.camera.left = -22;
    this.sunMoonLight.shadow.camera.right = 22;
    this.sunMoonLight.shadow.camera.top = 22;
    this.sunMoonLight.shadow.camera.bottom = -14;
    this.sunMoonLight.shadow.bias = -0.0012;
    this.sunMoonLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunMoonLight);
    this.scene.add(this.sunMoonLight.target);

    // Procedural 360° Dynamic Sky Dome (Rayleigh + Drifting FBM Clouds + Sun/Moon Halo + Stars)
    this.skyDome = createDynamicSkyDomeShader(215);
    this.scene.add(this.skyDome.mesh);

    this.celestialGroup = new THREE.Group();
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.6, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#fff8dc', fog: false })
    );
    this.moonHalo = createLightHaloSprite('#ffeebb', 24, 0.52);
    this.celestialGroup.add(this.moonMesh, this.moonHalo);
    this.celestialGroup.visible = false;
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

    // Flashlight SpotLight (bright long-reach LED!) + Close Fill + 1P Handheld Flashlight & 1P Bike Handlebars
    this.flashlight = new THREE.SpotLight('#fff6dc', 0, 34, Math.PI * 0.28, 0.78, 0.95);
    this.flashlight.castShadow = false;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.flashlightFill = new THREE.PointLight('#ffe8be', 0, 12.0, 1.25);
    this.scene.add(this.flashlightFill);

    const beamGeo = new THREE.ConeGeometry(0.62, 3.6, 18, 1, true);
    beamGeo.translate(0, -1.8, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.flashlightBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: '#ffe9b8',
        transparent: true,
        opacity: 0.04,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.flashlightBeam.visible = false;
    this.scene.add(this.flashlightBeam);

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
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    const applyAniso = (mat: THREE.MeshStandardMaterial) => {
      if (mat.map) mat.map.anisotropy = maxAniso;
      if (mat.normalMap) mat.normalMap.anisotropy = maxAniso;
      if (mat.roughnessMap) mat.roughnessMap.anisotropy = maxAniso;
      return mat;
    };

    const lateriteMat = applyAniso(
      createPbrMaterial('laterite_earth', 96, 8, {
        color: '#b88d68',
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughness: 0.92,
      })
    );
    const grassMat = applyAniso(
      createPbrMaterial('paddy_grass', 84, 30, {
        color: '#52783e',
        normalScale: new THREE.Vector2(0.26, 0.26),
        roughness: 0.92,
      })
    );
    const roadMat = applyAniso(
      createPbrMaterial('asphalt_wet', 54, 2, {
        roughness: 0.78,
        metalness: 0.06,
        normalScale: new THREE.Vector2(0.22, 0.22),
      })
    );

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

    // Undulating Noise-Displaced Earthen Paddy Bunds (คันนา) framing North & South borders!
    const buildBund = (zCenter: number, seed: number) => {
      const geo = new THREE.PlaneGeometry(290, 2.6, 160, 6);
      geo.rotateX(-Math.PI * 0.5);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const env = Math.max(0, 1 - Math.pow(vz / 1.3, 2));
        const n = fbm2D(vx * 0.14 + seed, vz * 0.5, 3);
        pos.setY(i, env * (0.18 + n * 0.36) - 0.05);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, lateriteMat);
      m.position.set(10, 0.0, zCenter);
      m.receiveShadow = true;
      m.castShadow = true;
      return m;
    };
    this.scene.add(buildBund(-18.8, 2.1));
    this.scene.add(buildBund(10.1, 7.4));

    // Rural 2-Lane Asphalt Highway (Z = 6.2, width = 6.6) + subtle gravel shoulders
    const road = new THREE.Mesh(new THREE.PlaneGeometry(310, ISAAN3D_ROAD_WIDTH), roadMat);
    road.rotation.x = -Math.PI * 0.5;
    road.position.set(10, 0.015, ISAAN3D_ROAD_Z);
    road.receiveShadow = true;
    this.scene.add(road);

    const shoulderMat = new THREE.MeshStandardMaterial({ color: '#786c5c', roughness: 0.96 });
    for (const sz of [ISAAN3D_ROAD_Z - ISAAN3D_ROAD_WIDTH * 0.5 - 0.25, ISAAN3D_ROAD_Z + ISAAN3D_ROAD_WIDTH * 0.5 + 0.25]) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(310, 0.55), shoulderMat);
      sh.rotation.x = -Math.PI * 0.5;
      sh.position.set(10, 0.009, sz);
      sh.receiveShadow = true;
      this.scene.add(sh);
    }

    // Dashed yellow center lane markings
    const dashMat = new THREE.MeshBasicMaterial({ color: '#e6c24a' });
    for (let dx = -125; dx <= 145; dx += 5.5) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.14), dashMat);
      dash.rotation.x = -Math.PI * 0.5;
      dash.position.set(dx, 0.025, ISAAN3D_ROAD_Z);
      this.scene.add(dash);
    }

    // 1. Noise-Displaced 360° Phuphan Mountain Ranges (North & South!)
    this.phuphanNorth = createNoiseDisplacedPhuphanRange();
    this.phuphanNorth.group.position.set(0, 0, -48);
    this.scene.add(this.phuphanNorth.group);

    this.phuphanSouth = createNoiseDisplacedPhuphanRange();
    this.phuphanSouth.group.rotation.y = Math.PI;
    this.phuphanSouth.group.position.set(20, 0, 56);
    this.scene.add(this.phuphanSouth.group);

    // 2. Procedural Gooseneck Streetlamps + Sagging Catenary Power Lines + Ground Glow Pools
    const lampSys = createPowerLinesAndGooseneckLamps();
    lampSys.group.position.z = 6.5;
    this.scene.add(lampSys.group);
    this.lampBulbs = lampSys.bulbMats;
    this.lampCones = lampSys.volumetricCones;

    const lampXs: number[] = [];
    for (let lx = -112; lx <= 102; lx += 18) lampXs.push(lx);
    this.lampPools = createGroundLampPoolDecals(lampXs, 4.2, 0.028, false);
    this.scene.add(this.lampPools.group);
    this.dressing = buildIsaan3DSceneDressing(this.scene);

    // 3. Dense Lush GPU Instanced Rice Paddies (6,000 multi-blade curved clusters — ZERO path grass!)
    this.riceBladeMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uBaseColor: { value: new THREE.Color('#1d3d1c') },
        uTipColor: { value: new THREE.Color('#6f9638') },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vH;
        varying vec3 vTint;
        void main() {
          vH = clamp(position.y, 0.0, 1.0);
          vec4 wb = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.7 + wb.x * 0.35 + wb.z * 0.3) * 0.16;
          sway += sin(uTime * 2.9 + wb.x * 0.85) * 0.05;
          vec3 p = position;
          p.x += sway * vH * vH;
          p.z += sway * 0.45 * vH * vH;
          #ifdef USE_INSTANCING_COLOR
            vTint = instanceColor;
          #else
            vTint = vec3(1.0);
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBaseColor;
        uniform vec3 uTipColor;
        varying float vH;
        varying vec3 vTint;
        void main() {
          vec3 col = mix(uBaseColor, uTipColor, pow(vH, 0.78)) * vTint;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    // 4-blade crossed leaning rice tuft cluster for lush natural volume from any angle
    const bladePos = [
      -0.18, 0, 0, 0.18, 0, 0, 0.06, 0.92, 0.04,
      0, 0, -0.18, 0, 0, 0.18, -0.05, 0.88, 0.06,
      -0.13, 0, -0.13, 0.13, 0, 0.13, 0.1, 0.76, -0.08,
      -0.13, 0, 0.13, 0.13, 0, -0.13, -0.08, 0.74, -0.1,
    ];
    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
    bladeGeo.computeVertexNormals();
    const riceCount = 6000;
    const riceInst = new THREE.InstancedMesh(bladeGeo, this.riceBladeMat, riceCount);
    riceInst.frustumCulled = false;
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    for (let i = 0; i < riceCount; i++) {
      const north = i % 2 === 0;
      const rx = -132 + ((i * 37.91) % 276);
      const rz = north ? -19.2 - ((i * 13.73) % 42) : 10.9 + ((i * 15.17) % 40);
      const patch = 0.78 + fbm2D(rx * 0.09, rz * 0.09, 2) * 0.68;
      dummy.position.set(rx, -0.04, rz);
      dummy.rotation.set(((i % 7) - 3) * 0.04, (i * 1.7) % (Math.PI * 2), ((i % 5) - 2) * 0.04);
      dummy.scale.set(patch * 1.25, patch * 1.05, patch * 1.25);
      dummy.updateMatrix();
      riceInst.setMatrixAt(i, dummy.matrix);
      const gold = fbm2D(rx * 0.07 + 4.1, rz * 0.07, 2);
      cTmp.setRGB(0.84 + gold * 0.28, 0.9 + (i % 5) * 0.03, 0.65 + gold * 0.15);
      riceInst.setColorAt(i, cTmp);
    }
    riceInst.instanceMatrix.needsUpdate = true;
    if (riceInst.instanceColor) riceInst.instanceColor.needsUpdate = true;
    this.scene.add(riceInst);

    // Instanced lush hedgerow bushes framing the North & South earthen paddy bunds (breaks flat straight line!)
    const bushGeo = new THREE.DodecahedronGeometry(0.62, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: '#2b4f26', roughness: 0.9 });
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, 220);
    for (let i = 0; i < 220; i++) {
      const north = i % 2 === 0;
      const bx = -126 + (i * 2.42);
      const bz = north ? -19.2 - (i % 3) * 0.65 : 10.6 + (i % 3) * 0.55;
      dummy.position.set(bx, 0.34, bz);
      dummy.rotation.set(i * 0.5, i * 1.1, i * 0.3);
      const sx = 0.85 + (i % 4) * 0.26;
      const sy = 0.62 + (i % 3) * 0.24;
      dummy.scale.set(sx, sy, sx * 0.85);
      dummy.updateMatrix();
      bushInst.setMatrixAt(i, dummy.matrix);
    }
    bushInst.instanceMatrix.needsUpdate = true;
    this.scene.add(bushInst);

    // 4. Volumetric Sun/Moon God Rays & GPU Particle Systems (Fireflies, Dust Motes, Embers, Mist)
    this.volumetricShafts = createVolumetricSunShafts();
    this.volumetricShafts.group.position.z = -12;
    this.scene.add(this.volumetricShafts.group);

    this.particleSystems = createIsaanParticleSystems();
    this.particleSystems.group.position.z = -2;
    this.scene.add(this.particleSystems.group);

    // Scenic background sugar palms north & south of the road
    for (let x = -112; x <= 130; x += 18) {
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

    // 1. Realistic Sky Dome Shader, Atmospheric Fog, Sun/Moon & Indoor-vs-Outdoor Contrast
    const skyMode: 'day' | 'dusk' | 'night' = isNight ? 'night' : isDusk ? 'dusk' : 'day';
    if (isNight) {
      this.skyColor.set(isLockdown ? '#070b16' : '#0c1528');
      this.scene.background = this.skyColor;
      (this.scene.fog as THREE.FogExp2).color.copy(this.skyColor);
      (this.scene.fog as THREE.FogExp2).density = isIndoors ? 0.02 : inCemetery ? 0.015 : isLockdown ? 0.012 : 0.0085;

      this.hemiLight.color.set('#6d8dc4');
      this.hemiLight.groundColor.set('#1e2630');
      this.hemiLight.intensity = isIndoors ? 0.16 : inCemetery ? 0.28 : isLockdown ? 0.36 : 0.56;
      this.sunMoonLight.color.set('#a8c8ff');
      this.sunMoonLight.intensity = isIndoors ? 0.08 : inCemetery ? 0.3 : 0.65;
    } else if (isDusk) {
      this.skyColor.set('#b86e54');
      this.scene.background = this.skyColor;
      (this.scene.fog as THREE.FogExp2).color.set('#c48466');
      (this.scene.fog as THREE.FogExp2).density = isIndoors ? 0.011 : 0.0058;
      this.hemiLight.color.set('#ffcf9e');
      this.hemiLight.groundColor.set('#4c382c');
      this.hemiLight.intensity = isIndoors ? 0.45 : 0.82;
      this.sunMoonLight.color.set('#ffad62');
      this.sunMoonLight.intensity = isIndoors ? 0.3 : 1.42;
    } else {
      this.skyColor.set('#7fb2dc');
      this.scene.background = this.skyColor;
      (this.scene.fog as THREE.FogExp2).color.set('#c8d8e6');
      (this.scene.fog as THREE.FogExp2).density = 0.0038;
      this.hemiLight.color.set('#e2f0ff');
      this.hemiLight.groundColor.set('#6b5e46');
      this.hemiLight.intensity = isIndoors ? 0.55 : 0.96;
      this.sunMoonLight.color.set('#fff3d4');
      this.sunMoonLight.intensity = isIndoors ? 0.35 : 1.38;
    }

    // Update dynamic GLSL Sky Dome & Sun/Moon shadow frustum centered smoothly on player
    this.tmpDir.set(-0.42, isNight ? 0.46 : isDusk ? 0.2 : 0.68, -0.82).normalize();
    this.skyDome.update(this.animClock, playerPos, skyMode, this.tmpDir, 0);
    this.celestialGroup.visible = false;
    this.sunMoonLight.position.set(
      playerPos.x + (isDusk ? -22 : 18),
      isNight ? 24 : isDusk ? 15 : 30,
      playerPos.z + (isDusk ? -14 : 18)
    );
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
      // Shift mounted bicycle slightly forward along facing so rider sits squarely on the saddle
      const fwdX = -Math.sin(playerYaw) * 0.16;
      const fwdZ = -Math.cos(playerYaw) * 0.16;
      this.mountedBike.root.position.set(playerPos.x + fwdX, playerPos.y, playerPos.z + fwdZ);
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
      this.flashlight.intensity = (isNight || isIndoors ? 32.0 : 4.2) * batScale;
      this.flashlightFill.position.copy(this.tmpVecA).addScaledVector(this.tmpDir, 0.9);
      this.flashlightFill.intensity = (isNight || isIndoors ? 4.5 : 0.65) * batScale;
      this.flashlightBeam.visible = !isFirstPerson && (isNight || isIndoors);
      if (this.flashlightBeam.visible) {
        this.flashlightBeam.position.copy(this.tmpVecA).addScaledVector(this.tmpDir, 0.25);
        this.flashlightBeam.lookAt(this.flashlightTarget.position);
      }
    } else {
      this.flashlight.intensity = 0;
      this.flashlightFill.intensity = 0;
      this.flashlightBeam.visible = false;
    }

    // 6. Update Hardware Light Pool
    const dayScale = isNight ? 0 : isDusk ? 0.3 : 1.0;
    this.lightPool.update(playerPos, isIndoors ? 1 : 0, this.animClock, false, dayScale);

    // 7. Update ALL 10 AAA FX Systems & Animate Zones
    this.riceBladeMat.uniforms.uTime.value = this.animClock;
    this.riceBladeMat.uniforms.uBaseColor.value.set(isNight ? '#0e2217' : isDusk ? '#263a19' : '#1d3d1c');
    this.riceBladeMat.uniforms.uTipColor.value.set(isNight ? '#2e5234' : isDusk ? '#bf8d32' : '#73983a');
    this.volumetricShafts.group.visible = !isIndoors;
    this.volumetricShafts.update(this.animClock, isNight, isDusk);
    this.particleSystems.group.visible = !isIndoors;
    this.particleSystems.update(this.animClock, isNight, isDusk);
    this.dressing.update(this.animClock, isNight, isDusk);
    this.lampPools.update(isNight ? 0.28 : isDusk ? 0.18 : 0.0);
    for (const b of this.lampBulbs) b.emissiveIntensity = isNight ? 2.6 : isDusk ? 1.9 : 0.15;
    for (const c of this.lampCones) c.uniforms.uOpacity.value = isNight ? 0.24 : isDusk ? 0.16 : 0.0;

    if (this.postBloom) {
      this.postBloom.setDynamicGrade(
        isNight
          ? { tint: isLockdown ? [0.88, 0.96, 0.95] : [0.91, 0.96, 1.06], contrast: 1.08, saturation: 0.96, vignette: 0.3, bloomStrength: 0.34, bloomThreshold: 0.84 }
          : isDusk
            ? { tint: [1.08, 0.97, 0.88], contrast: 1.06, saturation: 1.1, vignette: 0.24, bloomStrength: 0.3, bloomThreshold: 0.86 }
            : { tint: [1.02, 1.01, 0.96], contrast: 1.04, saturation: 1.06, vignette: 0.18, bloomStrength: 0.2, bloomThreshold: 0.92 }
      );
    }

    if (this.westRefs.group.visible) {
      animateWestVillage3D(this.westRefs, this.animClock, isNight, isLockdown);
    }
    if (this.centerRefs.group.visible) {
      animateCenterAndTemple3D(this.centerRefs, this.animClock, isNight, isDusk, isLockdown);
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
