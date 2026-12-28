import * as THREE from 'three';
import { Ch6CharKind, createCh6CharacterTexture } from '../art/Chapter6Sprites';
import { getQualityPreset } from '../ui/SettingsMenu';
import { mountOptionalGlbModel } from './ModelAssetLoader';
import { build25DBananaClump, build25DStreetTree } from './NatureModels';
import { FixedLightPool, HorizontalBandCuller, createRadialGlowTexture, createVerticalSkyTexture } from './FixedLightPool';
import { PostBloomRenderer } from './PostBloom';
import { buildBanDongNaturalFX, getNaturalPbrRoad, NaturalWorldFXPack } from './ChapterNaturalFX';
import { attachWebGLContextGuards, disposeObject3DTree, setBillboardFacingUV } from './WorldPolish';

export const CH6_MIN_X = -120;
export const CH6_MAX_X = 120;

export interface Ch6VillagerRenderState {
  id: 'villager_a' | 'villager_b' | 'villager_c' | 'villager_d';
  x: number;
  facing: 1 | -1;
  visible: boolean;
  moving: boolean;
  eyesRed: boolean;
}

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  rx = 1,
  ry = 1
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.needsUpdate = true;
  return tex;
}

function makeNormalFromCanvas(srcTex: THREE.CanvasTexture, strength = 2.4): THREE.CanvasTexture {
  const img = srcTex.image as HTMLCanvasElement;
  const w = img.width;
  const h = img.height;
  const sCtx = img.getContext('2d')!;
  const src = sCtx.getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);
  const lum = (x: number, y: number) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    const i = (cy * w + cx) * 4;
    return (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (lum(x + 1, y) - lum(x - 1, y)) * strength;
      const dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
      const len = Math.hypot(-dx, -dy, 1);
      const i = (y * w + x) * 4;
      dst.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      dst.data[i + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);
  const nTex = new THREE.CanvasTexture(out);
  nTex.wrapS = THREE.RepeatWrapping;
  nTex.wrapT = THREE.RepeatWrapping;
  nTex.repeat.copy(srcTex.repeat);
  nTex.needsUpdate = true;
  return nTex;
}

export class Chapter6World {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private postBloom!: PostBloomRenderer;
  private naturalFX?: NaturalWorldFXPack;
  private animClock = 0;

  private exteriorGroup = new THREE.Group();
  private morThamRoomGroup = new THREE.Group();

  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private flashlight!: THREE.SpotLight;
  private flashTarget = new THREE.Object3D();
  private flashBeamMesh!: THREE.Mesh;
  private moonGroup!: THREE.Group;
  private sunGroup!: THREE.Group;
  private skyBackdrop!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private daySkyTex!: THREE.CanvasTexture;
  private sunsetSkyTex!: THREE.CanvasTexture;
  private nightSkyTex!: THREE.CanvasTexture;
  private mistMat!: THREE.MeshBasicMaterial;

  private playerMesh!: THREE.Mesh;
  private playerShadow!: THREE.Mesh;
  private shotgunGroup!: THREE.Group;
  private morThamMesh!: THREE.Mesh;
  private villagerMeshes = new Map<string, THREE.Mesh>();
  private villagerEyeLight!: THREE.PointLight;
  private pheePopMesh!: THREE.Mesh;
  private pheePopShadow!: THREE.Mesh;
  private pheePopLight!: THREE.PointLight;
  private frames = new Map<Ch6CharKind, THREE.CanvasTexture[]>();

  private pelletMeshes: THREE.Mesh[] = [];
  private pelletMat!: THREE.MeshBasicMaterial;
  private muzzleLight!: THREE.PointLight;
  private shootFxTimer = 0;

  // Gunplay VFX: ejecting shell, gunsmoke, blood/holy hit sparks
  private shellMesh!: THREE.Mesh;
  private shellVel = new THREE.Vector3();
  private shellActive = false;
  private smokeMeshes: { mesh: THREE.Mesh; vx: number; vy: number; life: number }[] = [];
  private hitSparkMeshes: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

  private extLightPool!: FixedLightPool;
  private extCuller = new HorizontalBandCuller();
  private mistMeshes: THREE.Mesh[] = [];
  private fireflies!: THREE.Points;
  private saiSinMat!: THREE.MeshBasicMaterial;
  private saiSinFlash = 0;
  private shakeTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#161822');
    this.scene.fog = new THREE.FogExp2('#161822', 0.022);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 180);
    this.camera.position.set(0, 3.05, 10.6);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const qp = getQualityPreset();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxDpr));
    this.renderer.shadowMap.enabled = qp.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    window.addEventListener('reuan-quality-changed', this.applyQuality);
    this.cleanupContextGuards = attachWebGLContextGuards(canvas, () => {
      this.applyQuality();
      this.renderer.compile(this.scene, this.camera);
    });

    this.scene.add(this.exteriorGroup, this.morThamRoomGroup);
    this.morThamRoomGroup.visible = false;
    this.extLightPool = new FixedLightPool(this.scene, 8);
    this.naturalFX = buildBanDongNaturalFX();
    this.scene.add(this.naturalFX.group);

    this.preloadFrames();
    this.buildLights();
    const staticStart = this.scene.children.length;
    this.buildTerrainAndSky();
    this.buildVillageZone();
    this.buildMarketZone();
    this.buildUtilityPoles();
    this.buildBambooAndCemeteryZone();
    const staticEnd = this.scene.children.length;
    const staticWorldObjs = this.scene.children.slice(staticStart, staticEnd);
    this.buildMorThamInterior();
    this.buildCharacters();
    this.buildAtmosphere();
    this.extCuller.captureStaticList(
      staticWorldObjs,
      new Set([this.skyBackdrop, this.sunGroup, this.moonGroup]),
      30
    );
    this.extCuller.update(this.camera.position.x, 38, true);
    this.postBloom = new PostBloomRenderer(this.renderer, this.scene, this.camera, 0.34, 0.42, 0.95, 'ch6');
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {}
  }

  private buildMorThamInterior(): void {
    const floorMat = new THREE.MeshStandardMaterial({ color: '#452412', roughness: 0.85 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#2b180d', roughness: 0.9 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 7), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(14, 4.2, 0.2), wallMat);
    backWall.position.set(0, 2.1, -3.2);
    const altar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.0), new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 }));
    altar.position.set(3.2, 0.45, -2.2);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 8), new THREE.MeshBasicMaterial({ color: '#fde68a' }));
    candle.position.set(3.2, 1.05, -2.2);
    const lamp = new THREE.PointLight('#fbbf24', 12, 14, 1.2);
    lamp.position.set(0, 2.9, -0.5);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.65), new THREE.MeshStandardMaterial({ color: '#854d0e', roughness: 0.8 }));
    crate.position.set(-2.5, 0.28, -2.0);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 0.14), new THREE.MeshStandardMaterial({ color: '#5c2d16' }));
    door.position.set(-5.2, 1.2, -3.05);
    this.morThamRoomGroup.position.set(-200, 0, 0);
    this.morThamRoomGroup.add(floor, backWall, altar, candle, lamp, crate, door);
  }

  private makeContactShadow(r = 0.65): THREE.Mesh {
    const tex = makeCanvasTex(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      g.addColorStop(0, 'rgba(0,0,0,0.68)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2, r * 0.9),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.025;
    return m;
  }

  private buildLights(): void {
    this.ambientLight = new THREE.AmbientLight('#94a3b8', 0.72);
    this.hemiLight = new THREE.HemisphereLight('#fde68a', '#1e293b', 0.65);
    this.dirLight = new THREE.DirectionalLight('#fbbf24', 1.15);
    this.dirLight.position.set(14, 18, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.left = -16;
    this.dirLight.shadow.camera.right = 16;
    this.dirLight.shadow.camera.top = 12;
    this.dirLight.shadow.camera.bottom = -12;
    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.45);
    rimLight.position.set(-10, 12, -12);
    this.scene.add(this.ambientLight, this.hemiLight, this.dirLight, this.dirLight.target, rimLight);

    this.flashlight = new THREE.SpotLight('#fef3c7', 46, 26, Math.PI / 5.2, 0.55, 1.05);
    this.flashlight.castShadow = false;
    this.scene.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    const beamGeo = new THREE.ConeGeometry(1.7, 9.5, 18, 1, true);
    beamGeo.translate(0, -4.75, 0);
    beamGeo.rotateZ(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fef3c7',
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.flashBeamMesh = new THREE.Mesh(beamGeo, beamMat);
    this.scene.add(this.flashBeamMesh);
  }

  private buildTerrainAndSky(): void {
    const grassTex = makeCanvasTex(
      256,
      256,
      (ctx) => {
        ctx.fillStyle = '#1b311e';
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 450; i++) {
          ctx.fillStyle = i % 3 === 0 ? '#274729' : i % 3 === 1 ? '#122214' : '#2d3b22';
          ctx.fillRect((i * 53) % 256, (i * 97) % 256, 3 + (i % 4), 2 + (i % 3));
        }
      },
      26,
      8
    );

    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(268, 44),
      new THREE.MeshStandardMaterial({
        map: grassTex,
        normalMap: makeNormalFromCanvas(grassTex, 2.2),
        roughness: 0.94,
      })
    );
    grassTex.repeat.set(52, 8);
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    this.scene.add(grass);

    const dirtTex = makeCanvasTex(
      256,
      256,
      (ctx) => {
        ctx.fillStyle = '#4e3523';
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = 'rgba(30, 18, 10, 0.35)';
        ctx.fillRect(0, 56, 256, 28);
        ctx.fillRect(0, 172, 256, 28);
        for (let i = 0; i < 320; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#684832' : '#3a2618';
          ctx.fillRect((i * 41) % 256, (i * 83) % 256, 4, 3);
        }
      },
      18,
      1
    );

    dirtTex.repeat.set(38, 1);
    const dirtRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(182, 4.4),
      getNaturalPbrRoad('laterite_earth')
    );
    dirtRoad.rotation.x = -Math.PI / 2;
    dirtRoad.position.set(-34, 0.01, 0.35);
    dirtRoad.receiveShadow = true;
    this.scene.add(dirtRoad);

    const stoneTex = makeCanvasTex(
      256,
      256,
      (ctx) => {
        ctx.fillStyle = '#252b34';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#14181f';
        ctx.lineWidth = 4;
        for (let y = 0; y < 256; y += 64) {
          for (let x = 0; x < 256; x += 64) {
            ctx.fillStyle = (x + y) % 128 === 0 ? '#323a46' : '#2a313c';
            ctx.fillRect(x + 3, y + 3, 58, 58);
            ctx.strokeRect(x, y, 64, 64);
          }
        }
      },
      10,
      1
    );

    stoneTex.repeat.set(18, 1);
    const stonePath = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 3.8),
      new THREE.MeshStandardMaterial({
        map: stoneTex,
        normalMap: makeNormalFromCanvas(stoneTex, 3.2),
        roughness: 0.78,
      })
    );
    stonePath.rotation.x = -Math.PI / 2;
    stonePath.position.set(92, 0.012, 0.35);
    stonePath.receiveShadow = true;
    this.scene.add(stonePath);

    // Dark Creek animated GLSL water shader provided cleanly by ChapterNaturalFX (avoid z-fighting)
    const bridgeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(15.5, 0.18, 3.8),
      new THREE.MeshStandardMaterial({ color: '#452412', roughness: 0.88 })
    );
    bridgeDeck.position.set(19, 0.14, 0.35);
    bridgeDeck.receiveShadow = true;
    this.scene.add(bridgeDeck);
    for (let bx = 12; bx <= 26; bx += 2.8) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.16), new THREE.MeshStandardMaterial({ color: '#2b180d' }));
      post.position.set(bx, 0.55, -1.45);
      this.scene.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.09, 0.12), new THREE.MeshStandardMaterial({ color: '#3b2010' }));
    rail.position.set(19, 0.96, -1.45);
    this.scene.add(rail);

    // Gradient sky backdrop + soft moon & afternoon sun
    this.daySkyTex = createVerticalSkyTexture('#2b4c70', '#5882ad', '#a7c6dc');
    this.sunsetSkyTex = createVerticalSkyTexture('#231018', '#7c2d12', '#f59e0b');
    this.nightSkyTex = createVerticalSkyTexture('#030612', '#0b152c', '#1a2744');
    this.skyMat = new THREE.MeshBasicMaterial({ map: this.daySkyTex, fog: false, depthWrite: false });
    this.skyBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(320, 76), this.skyMat);
    this.skyBackdrop.position.set(0, 22, -52);
    this.scene.add(this.skyBackdrop);

    const sunHaloTex = createRadialGlowTexture([
      [0, 'rgba(254,249,195,0.85)'],
      [0.32, 'rgba(253,224,71,0.34)'],
      [0.68, 'rgba(251,146,60,0.08)'],
      [1, 'rgba(251,146,60,0)'],
    ]);
    this.sunGroup = new THREE.Group();
    const sunOrb = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 22),
      new THREE.MeshBasicMaterial({ color: '#fef9c3', fog: false })
    );
    const sunGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({
        map: sunHaloTex,
        transparent: true,
        opacity: 0.9,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.sunGroup.add(sunGlow, sunOrb);
    this.sunGroup.position.set(16, 13.5, -34);
    this.scene.add(this.sunGroup);

    const moonHaloTex = createRadialGlowTexture([
      [0, 'rgba(254,249,195,0.62)'],
      [0.4, 'rgba(253,230,138,0.22)'],
      [1, 'rgba(253,230,138,0)'],
    ]);
    this.moonGroup = new THREE.Group();
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 18, 18),
      new THREE.MeshBasicMaterial({ color: '#fef9c3', fog: false })
    );
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 11),
      new THREE.MeshBasicMaterial({
        map: moonHaloTex,
        transparent: true,
        opacity: 0.85,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.moonGroup.add(halo, moon);
    this.moonGroup.position.set(18, 12.5, -28);
    this.scene.add(this.moonGroup);

    // Background forested tree line spanning full 240m map
    for (let x = -124; x <= 124; x += 7.2) {
      const tree = build25DStreetTree({
        dark: x > 26,
        scale: 1.05 + (Math.abs(x * 7) % 3) * 0.25,
      });
      tree.position.set(x, 0, -9.5 - (Math.abs(x) % 3));
      this.scene.add(tree);
    }
  }

  private addStiltHouse(x: number, z: number, lanternColor = '#fbbf24'): void {
    const grp = new THREE.Group();
    const woodTex = makeCanvasTex(
      128,
      128,
      (ctx) => {
        ctx.fillStyle = '#4f2f1c';
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#2d190e';
        ctx.lineWidth = 2;
        for (let y = 0; y < 128; y += 16) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(128, y);
          ctx.stroke();
        }
      },
      2,
      2
    );
    const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#2b180d', roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.78 });

    // 6 stilts + cross-bracing
    [-2.1, 0, 2.1].forEach((px) => {
      [-1.3, 1.3].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 0.22), darkWood);
        post.position.set(px, 0.82, pz);
        post.castShadow = true;
        grp.add(post);
      });
    });

    // Porch deck + wooden stairs
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 4.1), darkWood);
    deck.position.set(0, 1.62, 0.3);
    deck.castShadow = true;
    deck.receiveShadow = true;
    grp.add(deck);
    for (let s = 0; s < 5; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.34), darkWood);
      step.position.set(-1.6, 0.22 + s * 0.3, 2.75 - s * 0.24);
      grp.add(step);
    }
    // Porch railing along the deck edge clear of the staircase landing
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.08, 0.08), darkWood);
    railTop.position.set(0.82, 2.28, 2.28);
    grp.add(railTop);
    [-0.85, 0.0, 0.85, 1.7, 2.48].forEach((rx) => {
      const baluster = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.07), darkWood);
      baluster.position.set(rx, 1.98, 2.28);
      grp.add(baluster);
    });

    // Main cabin + wooden entrance door + framed glowing windows
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.3, 3.0), wood);
    cabin.position.set(0, 2.8, -0.1);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    grp.add(cabin);

    // Cabin door aligned straight behind the wooden staircase landing
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.82, 0.09), darkWood);
    doorFrame.position.set(-1.6, 2.6, 1.41);
    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.82, 1.7, 0.06),
      new THREE.MeshStandardMaterial({ color: '#3b1f10', roughness: 0.86 })
    );
    doorPanel.position.set(-1.6, 2.57, 1.44);
    const doorHandle = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.7, roughness: 0.3 })
    );
    doorHandle.position.set(-1.3, 2.55, 1.49);
    grp.add(doorFrame, doorPanel, doorHandle);

    const winMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
    [0.15, 1.5].forEach((wx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.96, 0.08), darkWood);
      frame.position.set(wx, 2.88, 1.41);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.78), winMat);
      win.position.set(wx, 2.88, 1.46);
      grp.add(frame, win);
    });

    // Pitched Thai gable roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.75, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 4.78, -0.1);
    roof.castShadow = true;
    grp.add(roof);

    // Warm paper lantern physically hung by a dark wire cord & cap from the roof eaves
    const lanternCord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 1.72, 6),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9 })
    );
    lanternCord.position.set(0, 3.06, 1.95);
    const lanternCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.09, 0.07, 8),
      new THREE.MeshStandardMaterial({ color: '#271a12', roughness: 0.7, metalness: 0.35 })
    );
    lanternCap.position.set(0, 2.22, 1.95);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), new THREE.MeshBasicMaterial({ color: lanternColor }));
    lantern.position.set(0, 2.05, 1.95);
    grp.add(lanternCord, lanternCap, lantern);

    this.extLightPool.addSource({
      x,
      y: 2.05,
      z: z + 2.05,
      color: lanternColor,
      intensity: 6.2,
      distance: 12,
      decay: 1.35,
      flickerPhase: x * 0.4,
    });

    grp.position.set(x, 0, z);
    this.scene.add(grp);
  }

  private buildVillageZone(): void {
    // 1. Paddies & Scarecrow (-116 .. -82)
    const hayMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#452412', roughness: 0.88 });
    [-112, -104, -92].forEach((hx) => {
      const hay = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.5, 9), hayMat);
      hay.position.set(hx, 0.75, -3.6);
      hay.castShadow = true;
      this.scene.add(hay);
    });
    // Scarecrow at x = -98
    const scPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), woodMat);
    scPost.position.set(-98, 1.1, -2.5);
    const scArm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.08), woodMat);
    scArm.position.set(-98, 1.75, -2.5);
    const scHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), hayMat);
    scHead.position.set(-98, 2.15, -2.5);
    this.scene.add(scPost, scArm, scHead);
    // Farmer hut + chicken coop at x = -106
    const coop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 1.8), woodMat);
    coop.position.set(-106, 0.68, -2.6);
    const coopRoof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.9, 4), hayMat);
    coopRoof.rotation.y = Math.PI / 4;
    coopRoof.position.set(-106, 1.8, -2.6);
    this.scene.add(coop, coopRoof);

    // 2. Village Stilt Houses (-76, -58 Mor Tham House, -42)
    this.addStiltHouse(-76, -3.8, '#fb923c');
    this.addStiltHouse(-58, -3.7, '#facc15');
    this.addStiltHouse(-42, -3.9, '#fb923c');

    this.saiSinMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.88, 36), this.saiSinMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-52, 0.03, 0.3);
    this.scene.add(ring);

    // Bamboo fences & clay water jars
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#6b4f35', roughness: 0.88 });
    [-82, -66, -48, -36].forEach((fx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.09, 0.09), fenceMat);
      rail.position.set(fx, 0.72, -2.1);
      const rail2 = rail.clone();
      rail2.position.y = 0.38;
      this.scene.add(rail, rail2);
      [-1.8, 0, 1.8].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.0, 0.11), fenceMat);
        post.position.set(fx + px, 0.5, -2.1);
        this.scene.add(post);
      });
    });

    const jarMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.52 });
    [-73, -61, -45.5, -44.6].forEach((jx) => {
      const jar = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), jarMat);
      jar.scale.y = 1.22;
      jar.position.set(jx, 0.45, -1.7);
      jar.castShadow = true;
      this.scene.add(jar);
    });

    [-110, -86, -68, -50, -38].forEach((tx, i) => {
      const banana = build25DBananaClump(0.95 + (i % 2) * 0.2);
      banana.position.set(tx, 0, -4.8);
      this.scene.add(banana);
    });
  }

  private buildMarketZone(): void {
    const zincTex = makeCanvasTex(
      128,
      128,
      (ctx) => {
        ctx.fillStyle = '#4b5563';
        ctx.fillRect(0, 0, 128, 128);
        for (let x = 0; x < 128; x += 12) {
          ctx.fillStyle = 'rgba(15,23,42,0.45)';
          ctx.fillRect(x, 0, 4, 128);
        }
        ctx.fillStyle = 'rgba(124,45,18,0.24)';
        ctx.fillRect(14, 24, 38, 26);
      },
      2,
      1
    );
    const zincMat = new THREE.MeshStandardMaterial({ map: zincTex, roughness: 0.55, metalness: 0.35 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3317', roughness: 0.85 });
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2b190d', roughness: 0.9 });
    const crateMat = new THREE.MeshStandardMaterial({ color: '#854d0e', roughness: 0.82 });

    [-30, -16, -2].forEach((sx, sIdx) => {
      // Corrugated zinc roof supported by 4 real wooden posts!
      const awning = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 3.0), zincMat);
      awning.position.set(sx, 2.75, -2.55);
      awning.rotation.x = 0.18;
      awning.castShadow = true;
      this.scene.add(awning);

      [
        [-2.3, -3.7],
        [2.3, -3.7],
        [-2.3, -1.4],
        [2.3, -1.4],
      ].forEach(([px, pz]) => {
        const h = pz > -2 ? 2.55 : 2.95;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, h, 7), poleMat);
        post.position.set(sx + px, h * 0.5, pz);
        post.castShadow = true;
        this.scene.add(post);
      });

      const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.86, 1.15), woodMat);
      counter.position.set(sx, 0.43, -2.5);
      counter.castShadow = true;
      counter.receiveShadow = true;
      this.scene.add(counter);

      if (sIdx === 0) {
        // Stall 1: Butcher (เขียงหมู) - chopping block, steel hanging rail & hooked meat slab
        const block = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.2, 12), crateMat);
        block.position.set(sx - 0.6, 0.96, -2.4);
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.6, 6), poleMat);
        rail.rotation.z = Math.PI / 2;
        rail.position.set(sx, 2.52, -2.2);
        const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 6), poleMat);
        hook.position.set(sx + 0.8, 2.38, -2.2);
        const meat = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.48, 0.14), new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.45 }));
        meat.position.set(sx + 0.8, 2.04, -2.2);
        this.scene.add(block, rail, hook, meat);
      } else if (sIdx === 1) {
        // Stall 2: Grocery (ร้านชำ) - snack jars, crate & wooden bench
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.52, 0.55), crateMat);
        crate.position.set(sx - 1.5, 0.26, -1.65);
        [-0.7, 0, 0.7].forEach((jx, jIdx) => {
          const jar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8),
            new THREE.MeshStandardMaterial({ color: jIdx === 0 ? '#dc2626' : jIdx === 1 ? '#facc15' : '#22c55e', roughness: 0.25 })
          );
          jar.position.set(sx + jx, 1.0, -2.45);
          this.scene.add(jar);
        });
        this.scene.add(crate);
      } else {
        // Stall 3: Flower & Incense (ร้านดอกไม้ธูปเทียน) - marigold baskets & incense
        [-0.8, 0.7].forEach((bx) => {
          const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.24, 10), new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.85 }));
          basket.position.set(sx + bx, 0.98, -2.45);
          this.scene.add(basket);
        });
      }

      // Hanging lamp cord + shade + warm tungsten bulb
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), poleMat);
      cord.position.set(sx, 2.5, -2.05);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
      bulb.position.set(sx, 2.25, -2.05);
      this.scene.add(cord, bulb);

      this.extLightPool.addSource({
        x: sx,
        y: 2.15,
        z: -1.8,
        color: '#fbbf24',
        intensity: 5.8,
        distance: 12,
        decay: 1.35,
        flickerPhase: sx * 0.7,
      });
    });

    // Spirit Shrine at x = 8.5 (prefers sculpted .glb model with procedural fallback)
    const shrineFallback = new THREE.Group();
    const shrinePost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.5, 0.28), new THREE.MeshStandardMaterial({ color: '#d6cbb5' }));
    shrinePost.position.set(8.5, 0.75, -2.3);
    const shrineTop = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.8), new THREE.MeshStandardMaterial({ color: '#fef3c7' }));
    shrineTop.position.set(8.5, 1.85, -2.3);
    const shrineRoof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.65, 4), new THREE.MeshStandardMaterial({ color: '#991b1b' }));
    shrineRoof.rotation.y = Math.PI / 4;
    shrineRoof.position.set(8.5, 2.52, -2.3);
    shrineFallback.add(shrinePost, shrineTop, shrineRoof);
    this.extLightPool.addSource({
      x: 8.5,
      y: 2.1,
      z: -1.8,
      color: '#f59e0b',
      intensity: 3.5,
      distance: 8,
      decay: 1.4,
      flickerPhase: 2.1,
    });
    this.scene.add(shrineFallback);
    void mountOptionalGlbModel('./models/thai_spirit_shrine.glb', this.exteriorGroup, {
      position: [8.5, 0, -2.3],
      scale: 0.98,
      hideFallbackOnLoad: shrineFallback,
    });
    void mountOptionalGlbModel('./models/golden_bell_chedi.glb', this.exteriorGroup, {
      position: [75.0, 0, -3.5],
      scale: 0.9,
    });
  }

  private buildUtilityPoles(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
    const wireMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const poles = [-90, -68, -46, -24, -2, 10];

    poles.forEach((px, idx) => {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.6, 0.22), poleMat);
      pole.position.set(px, 2.8, -4.3);
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), poleMat);
      arm.position.set(px, 5.2, -4.3);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: '#fde68a' }));
      lamp.position.set(px, 4.7, -3.8);
      this.scene.add(pole, arm, lamp);

      this.extLightPool.addSource({
        x: px,
        y: 4.5,
        z: -3.5,
        color: '#fde68a',
        intensity: 4.6,
        distance: 14,
        decay: 1.3,
        flickerPhase: idx * 1.3,
      });

      if (idx < poles.length - 1) {
        const nextX = poles[idx + 1];
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(px, 5.15, -4.3),
          new THREE.Vector3((px + nextX) * 0.5, 4.35, -4.3),
          new THREE.Vector3(nextX, 5.15, -4.3)
        );
        const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.02, 4, false), wireMat);
        this.scene.add(wire);
      }
    });
  }

  private buildBambooAndCemeteryZone(): void {
    // 1. Dense Haunted Bamboo & Takian Forest (+28 .. +56)
    const bMat = new THREE.MeshStandardMaterial({ color: '#2f5233', roughness: 0.72 });
    for (let bx = 28; bx <= 56; bx += 2.6) {
      for (let k = 0; k < 3; k++) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.4, 6), bMat);
        stalk.position.set(bx + (k - 1) * 0.28, 3.2, -3.4 + (k % 2) * 0.35);
        stalk.rotation.z = (k - 1) * 0.09;
        stalk.castShadow = true;
        this.scene.add(stalk);
      }
    }
    // Giant Takian Spirit Tree with 7-color cloth at x = +45
    const takian = build25DStreetTree({ dark: true, scale: 1.55 });
    takian.position.set(45, 0, -2.9);
    this.scene.add(takian);
    ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6'].forEach((c, idx) => {
      const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.18, 10), new THREE.MeshBasicMaterial({ color: c }));
      cloth.position.set(45, 1.15 + idx * 0.2, -2.9);
      this.scene.add(cloth);
    });

    // 2. Cemetery Archway (ซุ้มประตูป่าช้า) at x = 58
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 });
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 3.9, 0.58), stoneMat);
    leftPillar.position.set(58, 1.95, -1.8);
    const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 3.9, 0.58), stoneMat);
    rightPillar.position.set(58, 1.95, 2.4);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 5.0), stoneMat);
    lintel.position.set(58, 3.95, 0.3);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.9, 4), new THREE.MeshStandardMaterial({ color: '#7f1d1d' }));
    cap.rotation.y = Math.PI / 4;
    cap.position.set(58, 4.65, 0.3);
    this.scene.add(leftPillar, rightPillar, lintel, cap);

    // 3. Staggered Cemetery Grave Mounds, Tilted Markers & Stupas (+62 .. +92)
    const dirtMat = new THREE.MeshStandardMaterial({ color: '#27221e', roughness: 0.95 });
    const markerMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    [63, 68, 72.5, 77, 81.5, 86, 90].forEach((gx, idx) => {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), dirtMat);
      mound.scale.set(1.3, 0.38, 0.85);
      mound.position.set(gx, 0.12, idx % 2 === 0 ? -2.3 : -3.5);
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.36), markerMat);
      marker.position.set(gx - 0.8, 0.52, idx % 2 === 0 ? -2.3 : -3.5);
      marker.rotation.z = Math.sin(gx) * 0.14;
      this.scene.add(mound, marker);

      if (idx % 2 === 0) {
        this.extLightPool.addSource({
          x: gx,
          y: 1.4,
          z: -1.8,
          color: '#f97316',
          intensity: 4.4,
          distance: 10,
          decay: 1.45,
          flickerPhase: idx * 1.9,
        });
      }
    });

    // 4. Old Cemetery Morgue Shed (โรงเก็บศพ) at x = 96
    const morgue = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.3, 2.6), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 }));
    morgue.position.set(96, 1.15, -2.7);
    const morgueRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.1, 4), new THREE.MeshStandardMaterial({ color: '#475569' }));
    morgueRoof.rotation.y = Math.PI / 4;
    morgueRoof.position.set(96, 2.85, -2.7);
    this.scene.add(morgue, morgueRoof);

    // 5. Detailed Grand Crematorium (เมรุเผาศพ) at x = 110
    const creamMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.82 });
    const goldRoofMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.45, metalness: 0.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.95, 4.8), creamMat);
    base.position.set(110, 0.48, -3.2);
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.24, 0.45), creamMat);
      step.position.set(110, 0.12 + st * 0.22, -0.35 - st * 0.3);
      this.scene.add(step);
    }
    const hall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.5, 3.2), creamMat);
    hall.position.set(110, 2.15, -3.2);
    [-1.9, 1.9].forEach((px) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.6, 8), creamMat);
      col.position.set(110 + px, 2.15, -1.45);
      this.scene.add(col);
    });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.7, 4), goldRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(110, 4.2, -3.2);
    const roof2 = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.1, 4), goldRoofMat);
    roof2.rotation.y = Math.PI / 4;
    roof2.position.set(110, 5.1, -3.2);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.6, 8), creamMat);
    spire.position.set(110, 6.2, -3.2);
    this.scene.add(base, hall, roof, roof2, spire);
  }

  private preloadFrames(): void {
    const kinds: Ch6CharKind[] = ['hunter', 'mor_tham', 'villager_a', 'villager_b', 'villager_c', 'villager_d', 'phee_pop'];
    kinds.forEach((k) => {
      const arr: THREE.CanvasTexture[] = [];
      for (let f = 0; f < 4; f++) arr.push(createCh6CharacterTexture(k, f));
      this.frames.set(k, arr);
    });
  }

  private makeSpriteMesh(tex: THREE.CanvasTexture, w: number, h: number): THREE.Mesh {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildCharacters(): void {
    this.playerMesh = this.makeSpriteMesh(this.frames.get('hunter')![0], 1.45, 2.18);
    this.playerMesh.receiveShadow = false;
    this.playerMesh.frustumCulled = false;
    this.playerMesh.position.set(-6, 0.94, 0.65);
    this.playerShadow = this.makeContactShadow(0.62);
    this.scene.add(this.playerMesh, this.playerShadow);

    this.shotgunGroup = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#5c2d16', roughness: 0.7 });
    const steel = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.78 });
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.06), wood);
    stock.position.set(-0.18, -0.02, 0);
    stock.rotation.z = 0.14;
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.085, 0.065), steel);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.64, 8), steel);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.36, 0.03, 0);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.065), wood);
    pump.position.set(0.28, -0.02, 0);
    this.shotgunGroup.add(stock, rec, barrel, pump);
    this.scene.add(this.shotgunGroup);

    this.pelletMat = new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.045, 0.045), this.pelletMat);
      m.visible = false;
      this.pelletMeshes.push(m);
      this.scene.add(m);
    }
    this.muzzleLight = new THREE.PointLight('#fb923c', 0, 12, 1.4);
    this.scene.add(this.muzzleLight);

    this.morThamMesh = this.makeSpriteMesh(this.frames.get('mor_tham')![0], 1.42, 2.15);
    this.morThamMesh.position.set(-52, 0.93, -0.7);
    this.scene.add(this.morThamMesh);

    (['villager_a', 'villager_b', 'villager_c', 'villager_d'] as const).forEach((vk) => {
      const vm = this.makeSpriteMesh(this.frames.get(vk)![0], 1.4, 2.12);
      vm.visible = false;
      vm.position.set(-200, 0.91, -0.65);
      this.villagerMeshes.set(vk, vm);
      this.scene.add(vm);
    });
    this.villagerEyeLight = new THREE.PointLight('#ef4444', 0, 4.5, 1.5);
    this.scene.add(this.villagerEyeLight);

    this.pheePopMesh = this.makeSpriteMesh(this.frames.get('phee_pop')![0], 1.78, 2.05);
    this.pheePopMesh.visible = false;
    this.pheePopShadow = this.makeContactShadow(0.75);
    this.pheePopShadow.visible = false;
    this.pheePopLight = new THREE.PointLight('#ef4444', 0, 9, 1.3);
    this.scene.add(this.pheePopMesh, this.pheePopShadow, this.pheePopLight);
  }

  private buildAtmosphere(): void {
    // Soft feathered low ground mist across bamboo forest & cemetery (no sharp rectangular cards)
    const mistTex = createRadialGlowTexture([
      [0, 'rgba(226,232,240,0.52)'],
      [0.45, 'rgba(148,163,184,0.20)'],
      [0.78, 'rgba(148,163,184,0.05)'],
      [1, 'rgba(148,163,184,0)'],
    ]);
    this.mistMat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    for (let i = 0; i < 14; i++) {
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.8), this.mistMat);
      mist.position.set(28 + i * 6.2, 0.52 + (i % 3) * 0.14, -1.2 + (i % 2) * 0.85);
      mist.rotation.x = -0.18;
      this.mistMeshes.push(mist);
      this.scene.add(mist);
    }

    const count = 180;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = CH6_MIN_X + Math.random() * (CH6_MAX_X - CH6_MIN_X);
      pos[i * 3 + 1] = 0.6 + Math.random() * 3.2;
      pos[i * 3 + 2] = -3.2 + Math.random() * 5.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const fireflyTex = createRadialGlowTexture(
      [
        [0, 'rgba(254,240,138,1)'],
        [0.45, 'rgba(250,204,21,0.5)'],
        [1, 'rgba(250,204,21,0)'],
      ],
      64
    );
    this.fireflies = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: fireflyTex,
        color: '#fde047',
        size: 0.24,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(this.fireflies);

    // Low organic grass tufts along outer road verge (never tall black spikes blocking the player!)
    const fgMat = new THREE.MeshStandardMaterial({ color: '#14261c', roughness: 0.96 });
    for (let fx = -118; fx <= 118; fx += 6.5) {
      const gh = 0.24 + (Math.abs(fx * 5) % 2) * 0.14;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, gh, 4), fgMat);
      blade.position.set(fx + Math.sin(fx * 2.1) * 1.4, gh * 0.5, 2.75 + (Math.abs(fx * 3) % 0.55));
      blade.rotation.z = Math.sin(fx * 1.7) * 0.25;
      this.scene.add(blade);
    }
    const rockMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.88 });
    for (let cx = -115; cx <= 115; cx += 4.5) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + (Math.abs(cx * 3) % 0.12), 0), rockMat);
      rock.position.set(cx + Math.cos(cx) * 0.9, 0.05, -1.5 + Math.sin(cx * 2.3) * 3.1);
      rock.rotation.set(cx, cx * 0.7, 0);
      this.scene.add(rock);
      if (Math.abs(cx * 7) % 3 > 1) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.025, 0.14), leafMat);
        plank.position.set(cx - 0.5, 0.018, 1.6 + Math.cos(cx * 1.9) * 0.7);
        plank.rotation.y = cx * 0.8;
        this.scene.add(plank);
      }
    }

    // Ejecting shotgun shell casing
    this.shellMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.09, 6),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 })
    );
    this.shellMesh.visible = false;
    this.scene.add(this.shellMesh);
  }

  public triggerPheePopHit(hitX: number): void {
    const sparkGeo = new THREE.SphereGeometry(0.065, 6, 6);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        sparkGeo,
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ef4444' : '#fde047', transparent: true, opacity: 1 })
      );
      m.position.set(hitX, 1.05, 0.6);
      this.scene.add(m);
      this.hitSparkMeshes.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6.5,
        vy: 1.5 + Math.random() * 4.0,
        vz: (Math.random() - 0.5) * 2.5,
        life: 0.42,
      });
    }
  }

  public triggerShotgunBlast(fromX: number, facing: 1 | -1, hitX?: number): void {
    const dist = hitX !== undefined ? Math.max(1.2, Math.abs(hitX - fromX)) : 12.5;
    const muzzleX = fromX + facing * 0.72;
    const angles = [-0.14, -0.07, 0, 0.07, 0.14];
    this.pelletMeshes.forEach((pMesh, idx) => {
      const ang = angles[idx] ?? 0;
      const pLen = dist * (0.92 + (idx % 2) * 0.08);
      pMesh.scale.set(pLen, 1, 1);
      pMesh.rotation.z = ang * facing;
      pMesh.position.set(muzzleX + facing * (pLen * 0.5), 1.18 + Math.sin(ang) * pLen * 0.35, 0.65);
      pMesh.visible = true;
    });
    this.pelletMat.opacity = 1.0;
    this.muzzleLight.position.set(muzzleX, 1.25, 0.85);
    this.muzzleLight.intensity = 14.0;
    this.shootFxTimer = 0.16;
    this.shakeTimer = 0.22;
    this.postBloom.setHorrorPulse(0.75);

    // Eject red shell casing
    this.shellMesh.position.set(fromX + facing * 0.25, 1.22, 0.78);
    this.shellMesh.visible = true;
    this.shellVel.set(-facing * 1.9, 3.4, 0.9);
    this.shellActive = true;

    // Gunsmoke puffs
    const sGeo = new THREE.SphereGeometry(0.16, 7, 7);
    for (let i = 0; i < 4; i++) {
      const sm = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.45 }));
      sm.position.set(muzzleX + facing * (0.15 + i * 0.2), 1.2 + Math.random() * 0.1, 0.75);
      this.scene.add(sm);
      this.smokeMeshes.push({ mesh: sm, vx: facing * (1.8 + i * 0.6), vy: 0.55 + Math.random() * 0.5, life: 0.45 });
    }
    if (hitX !== undefined) this.triggerPheePopHit(hitX);
  }

  public triggerSaiSinFlash(): void {
    this.saiSinFlash = 1.5;
  }

  public triggerHorrorPulse(amount = 0.8): void {
    this.postBloom.setHorrorPulse(amount);
  }

  public resize(): void {
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.postBloom.resize(window.innerWidth, window.innerHeight);
  }

  public update(
    dt: number,
    playerX: number,
    facing: 1 | -1,
    moving: boolean,
    flashlightOn: boolean,
    gameMinutes: number,
    villagers: Ch6VillagerRenderState[],
    pheePopActive: boolean,
    pheePopX: number,
    pheePopStunned: boolean,
    isHiding = false,
    pheePopAiState: 'stalk' | 'telegraph' | 'pounce' = 'stalk',
    insideRoom: 'outside' | 'mor_tham_house' = 'outside',
    cameraOverrideX?: number,
    targetFov?: number
  ): void {
    this.animClock += dt;
    const isInside = insideRoom === 'mor_tham_house';
    this.morThamRoomGroup.visible = isInside;
    const worldX = isInside ? -200 + Math.max(-5.5, Math.min(5.5, playerX)) : playerX;

    const hr = (gameMinutes % 1440) / 60;
    const isNight = hr >= 18.5 || hr < 5.5;
    const isSunset = hr >= 17.2 && hr < 18.5;

    const skyCol = isInside ? '#140c08' : isNight ? '#0a0e1a' : isSunset ? '#542010' : '#4a6b8c';
    (this.scene.background as THREE.Color).set(skyCol);
    (this.scene.fog as THREE.FogExp2).color.set(skyCol);
    (this.scene.fog as THREE.FogExp2).density = isInside ? 0.009 : isNight ? 0.022 : 0.0078;
    const wantedSkyTex = isNight ? this.nightSkyTex : isSunset ? this.sunsetSkyTex : this.daySkyTex;
    if (this.skyMat.map !== wantedSkyTex) {
      this.skyMat.map = wantedSkyTex;
      this.skyMat.needsUpdate = true;
    }
    const focusX = cameraOverrideX ?? worldX;
    this.skyBackdrop.visible = !isInside;
    this.skyBackdrop.position.x = focusX;
    this.ambientLight.intensity = isInside ? 0.65 : isNight ? 0.55 : isSunset ? 0.76 : 1.05;
    this.dirLight.intensity = isInside ? 0.3 : isNight ? 0.45 : isSunset ? 0.95 : 1.32;
    this.dirLight.color.set(isNight ? '#cbd5e1' : isSunset ? '#fb923c' : '#fef3c7');
    this.dirLight.position.set(focusX + 14, 18, 10);
    this.dirLight.target.position.set(focusX, 0, 0);
    this.sunGroup.visible = !isInside && !isNight;
    this.sunGroup.position.set(focusX + 12, isSunset ? 8.2 : 13.5, -34);
    this.moonGroup.visible = !isInside && (isNight || isSunset);
    this.moonGroup.position.x = focusX + 14;
    this.mistMat.opacity = isNight ? 0.30 : isSunset ? 0.20 : 0.11;

    this.extLightPool.update(focusX, isInside ? 0 : isNight ? 1.32 : isSunset ? 0.92 : 0.48, this.animClock, 42, 0.12);

    this.naturalFX?.update(this.animClock, isNight, isSunset, !isInside);
    this.postBloom.setDynamicGrade(
      isNight
        ? { tint: [1.04, 0.92, 0.95], contrast: 1.12, saturation: 0.94, vignette: 0.42, bloomStrength: 0.4, bloomThreshold: 0.78 }
        : isSunset
          ? { tint: [1.1, 0.94, 0.86], contrast: 1.07, saturation: 1.1, vignette: 0.34, bloomStrength: 0.34, bloomThreshold: 0.82 }
          : { tint: [1.0, 1.0, 0.96], contrast: 1.04, saturation: 1.02, vignette: 0.24, bloomStrength: 0.2, bloomThreshold: 0.9 }
    );

    if (this.saiSinFlash > 0) this.saiSinFlash = Math.max(0, this.saiSinFlash - dt);
    this.saiSinMat.opacity = Math.min(1, 0.45 + Math.sin(this.animClock * 3) * 0.12 + this.saiSinFlash * 0.4);

    this.mistMeshes.forEach((m, i) => {
      m.position.x += Math.sin(this.animClock * 0.4 + i) * dt * 0.5;
    });

    this.fireflies.visible = isNight || isSunset;
    if (this.fireflies.visible) {
      const arr = (this.fireflies.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += Math.sin(this.animClock * 2.5 + i) * dt * 0.28;
      }
      this.fireflies.geometry.attributes.position.needsUpdate = true;
    }

    const pf = moving ? Math.floor(this.animClock * 9) % 4 : 0;
    const pMat = this.playerMesh.material as THREE.MeshStandardMaterial;
    pMat.map = this.frames.get('hunter')![pf];
    pMat.opacity = isHiding ? 0.55 : 1.0;
    const breath = moving ? 1 : 1 + Math.sin(this.animClock * 2.5) * 0.014;
    this.playerMesh.position.set(worldX, isHiding ? 0.72 : 0.94, 0.65);
    this.playerMesh.scale.set(1, (isHiding ? 0.76 : 1.0) * breath, 1);
    setBillboardFacingUV(this.playerMesh, facing);
    if (this.shootFxTimer <= 0) {
      this.playerMesh.rotation.z = moving ? -facing * 0.055 : 0;
    }
    this.playerShadow.position.set(worldX, 0.025, 0.65);

    const recoil = this.shootFxTimer > 0 ? -facing * 0.14 : 0;
    this.shotgunGroup.visible = !isHiding;
    this.shotgunGroup.position.set(worldX + facing * 0.25 + recoil, 1.0, 0.78);
    this.shotgunGroup.scale.x = facing;
    this.shotgunGroup.rotation.z = this.shootFxTimer > 0 ? facing * 0.2 : 0;
    setBillboardFacingUV(this.morThamMesh, playerX >= -52 ? 1 : -1);

    if (this.shootFxTimer > 0) {
      this.shootFxTimer = Math.max(0, this.shootFxTimer - dt);
      const t = this.shootFxTimer / 0.16;
      this.pelletMat.opacity = t;
      this.muzzleLight.intensity = t * 14;
      this.playerMesh.rotation.z = facing * t * 0.08;
      if (this.shootFxTimer <= 0) {
        this.pelletMeshes.forEach((m) => (m.visible = false));
        this.playerMesh.rotation.z = 0;
      }
    }

    if (this.shellActive) {
      this.shellVel.y -= 14 * dt;
      this.shellMesh.position.addScaledVector(this.shellVel, dt);
      this.shellMesh.rotation.z += 16 * dt;
      if (this.shellMesh.position.y <= 0.03) {
        this.shellMesh.position.y = 0.03;
        this.shellActive = false;
      }
    }

    this.smokeMeshes = this.smokeMeshes.filter((s) => {
      s.life -= dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.scale.addScalar(dt * 1.8);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life * 0.9);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        return false;
      }
      return true;
    });

    this.hitSparkMeshes = this.hitSparkMeshes.filter((sp) => {
      sp.life -= dt;
      sp.vy -= 9 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, sp.life * 2.2);
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        return false;
      }
      return true;
    });

    this.flashlight.visible = flashlightOn;
    this.flashBeamMesh.visible = flashlightOn;
    this.flashlight.position.set(worldX + facing * 0.45, isHiding ? 0.92 : 1.28, 0.75);
    this.flashTarget.position.set(worldX + facing * 8.5, 0.95, 0.1);
    this.flashBeamMesh.position.set(worldX + facing * 0.55, isHiding ? 0.9 : 1.25, 0.72);
    this.flashBeamMesh.scale.x = facing;

    let redVillagerPos: { x: number } | null = null;
    villagers.forEach((v) => {
      const vm = this.villagerMeshes.get(v.id);
      if (!vm) return;
      vm.visible = !isInside && v.visible;
      if (vm.visible) {
        const vf = v.moving ? Math.floor(this.animClock * 6) % 4 : 0;
        (vm.material as THREE.MeshStandardMaterial).map = this.frames.get(v.id)![vf];
        vm.position.set(v.x, 0.91, -0.65);
        setBillboardFacingUV(vm, v.facing);
        if (v.eyesRed) redVillagerPos = { x: v.x };
      }
    });
    if (redVillagerPos) {
      this.villagerEyeLight.position.set((redVillagerPos as { x: number }).x, 1.48, -0.45);
      this.villagerEyeLight.intensity = 4.4 + Math.sin(this.animClock * 16) * 1.4;
    } else {
      this.villagerEyeLight.intensity = 0;
    }

    this.pheePopMesh.visible = !isInside && pheePopActive;
    this.pheePopShadow.visible = !isInside && pheePopActive;
    if (this.pheePopMesh.visible) {
      const zf = Math.floor(this.animClock * (pheePopAiState === 'pounce' ? 14 : 9)) % 4;
      const pm = this.pheePopMesh.material as THREE.MeshStandardMaterial;
      pm.map = this.frames.get('phee_pop')![zf];
      pm.emissive.set(pheePopStunned ? '#991b1b' : '#2a0404');
      const crouchY = pheePopAiState === 'telegraph' ? 0.78 : pheePopAiState === 'pounce' ? 1.24 : 0.98;
      this.pheePopMesh.position.set(pheePopX, crouchY, 0.55);
      this.pheePopMesh.scale.set(1, pheePopAiState === 'telegraph' ? 0.8 : 1.0, 1);
      setBillboardFacingUV(this.pheePopMesh, playerX >= pheePopX ? 1 : -1);
      this.pheePopShadow.position.set(pheePopX, 0.025, 0.55);
      this.pheePopLight.position.set(pheePopX, 1.15, 0.7);
      this.pheePopLight.intensity = pheePopAiState === 'telegraph' ? 8.5 : 5.4 + Math.sin(this.animClock * 14) * 1.6;
    } else {
      this.pheePopLight.intensity = 0;
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      sx = (Math.random() - 0.5) * 0.26;
      sy = (Math.random() - 0.5) * 0.22;
    }
    const desiredCamX = cameraOverrideX !== undefined ? cameraOverrideX : worldX + facing * 1.15;
    const desiredFov = targetFov ?? (pheePopAiState === 'telegraph' ? 38 : isHiding ? 39 : 44);
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov += (desiredFov - this.camera.fov) * Math.min(1, dt * 5);
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.x += (desiredCamX - this.camera.position.x) * Math.min(1, dt * 5);
    this.camera.lookAt(this.camera.position.x + sx, 1.45 + sy, -0.8);
    if (!isInside) {
      this.extCuller.update(this.camera.position.x, 44);
    }
    this.postBloom.render();
  }

  private applyQuality = (): void => {
    const qp = getQualityPreset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxDpr));
    this.renderer.shadowMap.enabled = qp.shadows;
  };

  private cleanupContextGuards?: () => void;

  public dispose(): void {
    this.cleanupContextGuards?.();
    window.removeEventListener('reuan-quality-changed', this.applyQuality);
    disposeObject3DTree(this.scene);
    this.postBloom.dispose();
    this.renderer.dispose();
  }
}
