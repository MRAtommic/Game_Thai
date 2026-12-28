import * as THREE from 'three';
import { PostBloomRenderer } from './PostBloom';
import { FixedLightPool, HorizontalBandCuller, PooledLightSource } from './FixedLightPool';
import { apply2DBillboardMotion, disposeObject3DTree, setBillboardFacingUV } from './WorldPolish';
import { Ch5CharacterKind, createCh5BikeRiderTexture, createCh5CharacterTexture } from '../art/Chapter5Sprites';
import { Ch5RoomId } from '../data/chapter5Data';
import { TimePeriod, WeatherType } from '../types';
import { getQualityPreset } from '../ui/SettingsMenu';
import {
  buildNorthernBikeMesh,
  buildNorthernInteriors,
  buildNorthernLandmarks,
  createChiangMaiRedTruck,
  getNorthernSurfaceY,
  NorthernLandmarkHandles,
} from './NorthernArchitecture';
import { createNorthernPalanquinAssembly } from './NorthernPalanquin';

export const CH5_MIN_X = -116.0;
export const CH5_MAX_X = 208.0;

function makeGlowHaloTexture(innerColor: string, outerRgba: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, outerRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radially feathered volumetric flashlight cone (smooth pixel falloff across every width). */
function makeFeatheredBeamTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const cy = h * 0.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tx = x / (w - 1);
      // Cone half-width expands smoothly from flashlight bezel tip (5px) to wide spread (56px)
      const halfSpan = 5 + tx * 51;
      const dy = Math.abs(y - cy) / halfSpan;
      if (dy >= 1) continue;

      const edgeSoft = Math.pow(Math.cos(dy * Math.PI * 0.5), 1.65);
      const lengthFade = Math.pow(1 - tx, 1.85) * Math.min(1, tx * 16 + 0.15);
      const alpha = Math.max(0, Math.min(1, edgeSoft * lengthFade * 0.42));

      const idx = (y * w + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 244;
      img.data[idx + 2] = 196;
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function makeSkyGradientCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  return [c, c.getContext('2d')!];
}

export class NorthernWorld {
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;

  private outdoorGroup = new THREE.Group();
  private roomGroups = new Map<Exclude<Ch5RoomId, 'outside'>, THREE.Group>();
  private landmarks!: NorthernLandmarkHandles;

  private playerMesh!: THREE.Mesh;
  private playerDepthMat!: THREE.MeshDepthMaterial;
  private playerShadow!: THREE.Mesh;
  private ridingBikeGroup!: THREE.Group;
  private bikeWheels: THREE.Group[] = [];
  private bikeCrank!: THREE.Group;
  private bikeRiderFrames: THREE.CanvasTexture[] = [];
  private nueaFlashFrames: THREE.CanvasTexture[] = [];
  private flashlightBeam!: THREE.Mesh;
  private flashlightLensGlow!: THREE.Sprite;

  private palanquinGroup = new THREE.Group();
  private palanquinCabin = new THREE.Group();
  private palanquinBearers: Array<{ legL: THREE.Mesh; legR: THREE.Mesh; phase: number }> = [];
  private palanquinLanterns: THREE.Mesh[] = [];
  private palanquinGlow!: THREE.PointLight;
  private jaoNangMesh!: THREE.Mesh;
  private npcMeshes = new Map<string, { mesh: THREE.Mesh; kind: Ch5CharacterKind }>();
  private ambientWalkers: Array<{
    mesh: THREE.Mesh;
    depthMat: THREE.MeshDepthMaterial;
    kind: Ch5CharacterKind;
    minX: number;
    maxX: number;
    x: number;
    dir: 1 | -1;
    speed: number;
    z: number;
    curfewHide: boolean;
    phase: number;
  }> = [];
  private charFrames = new Map<Ch5CharacterKind, THREE.CanvasTexture[]>();

  private flashlight!: THREE.SpotLight;
  private flashTarget = new THREE.Object3D();
  private playerFillLight!: THREE.PointLight;
  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private horrorBanners: THREE.Mesh[] = [];
  private shrineLightPool!: FixedLightPool;
  private extLightPool!: FixedLightPool;
  private roomLightPool!: FixedLightPool;
  private roomLightSources = new Map<Exclude<Ch5RoomId, 'outside'>, PooledLightSource[]>();
  private extCuller = new HorizontalBandCuller();
  private spiritWisps: Array<{ sprite: THREE.Sprite; baseX: number; baseY: number; phase: number }> = [];
  private sunLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;

  private skyCanvas!: HTMLCanvasElement;
  private skyCtx!: CanvasRenderingContext2D;
  private skyTex!: THREE.CanvasTexture;
  private skyBackdrop!: THREE.Mesh;
  private lastSkyPeriod = '';

  private sunMesh!: THREE.Mesh;
  private moonMesh!: THREE.Mesh;
  private celestialHalo!: THREE.Sprite;
  private cloudGroup = new THREE.Group();
  private starsPoints!: THREE.Points;
  private fireflyPoints!: THREE.Points;
  private rainPoints!: THREE.Points;
  private fogMistGroup = new THREE.Group();

  private rothDaengMesh!: THREE.Group;
  private rothDaengX = -52;
  private rothDaengDir = 1;

  private zoomMode: 'ใกล้' | 'พอดี' | 'กว้าง' =
    (localStorage.getItem('reuan_chan_cam_zoom') as 'ใกล้' | 'พอดี' | 'กว้าง') || 'พอดี';
  private zoomFactor = 1.0;
  private isTouch = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  private smoothCamX = -104;
  private animClock = 0;

  private onZoomHandler = (e: Event) => {
    const z = (e as CustomEvent).detail;
    if (z === 'ใกล้' || z === 'พอดี' || z === 'กว้าง') this.zoomMode = z;
  };
  private onQualityHandler = () => this.applyQuality();
  private onContextLostHandler = (e: Event) => {
    e.preventDefault();
  };
  private onContextRestoredHandler = () => {
    this.applyQuality();
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {}
  };
  private onResizeHandler = () => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.postBloom?.resize(w, h);
    this.applyQuality();
  };

  constructor(private canvas: HTMLCanvasElement) {
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 260);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.postBloom = new PostBloomRenderer(this.renderer, this.scene, this.camera, 0.34, 0.42, 0.95, 'ch5');
    this.shrineLightPool = new FixedLightPool(this.scene, 3);
    this.extLightPool = new FixedLightPool(this.scene, this.isTouch ? 5 : 7);
    this.roomLightPool = new FixedLightPool(this.scene, 3);

    this.scene.background = new THREE.Color(0x090f1e);
    this.scene.fog = new THREE.FogExp2(0x0d1528, 0.011);

    this.buildLightsAndSky();
    this.loadCharacterTextures();
    this.buildWorldContents();
    this.buildAtmosphereParticles();
    this.enableShadowsGlobally();

    this.scene.add(this.outdoorGroup);
    // Pool all static outdoor & room PointLights so mobile GPUs never exceed uniform limits or recompile shaders mid-game
    this.extLightPool.captureFromContainer(this.outdoorGroup, new Set([this.palanquinGlow]));
    this.roomGroups.forEach((grp, roomId) => {
      const harvested: PooledLightSource[] = [];
      const toRemove: THREE.PointLight[] = [];
      grp.updateMatrixWorld(true);
      grp.traverse((obj) => {
        if ((obj as THREE.PointLight).isPointLight) {
          const pl = obj as THREE.PointLight;
          const pos = new THREE.Vector3();
          pl.getWorldPosition(pos);
          harvested.push({
            x: pos.x,
            y: pos.y,
            z: pos.z,
            color: pl.color.clone(),
            intensity: pl.intensity,
            distance: pl.distance || 14,
            decay: pl.decay || 1.2,
          });
          toRemove.push(pl);
        }
      });
      for (const pl of toRemove) pl.removeFromParent();
      this.roomLightSources.set(roomId, harvested);
    });
    this.extCuller.captureStaticContainer(
      this.outdoorGroup,
      new Set<THREE.Object3D>([
        this.skyBackdrop,
        this.sunMesh,
        this.moonMesh,
        this.celestialHalo,
        this.cloudGroup,
        this.fogMistGroup,
        this.palanquinGroup,
        this.jaoNangMesh,
        this.rothDaengMesh,
        this.landmarks.doiRange.group,
        this.landmarks.instancedFoliage.group,
        this.landmarks.volumetricShafts.group,
        this.landmarks.particles.group,
        this.landmarks.angKaewWater.mesh,
        ...this.spiritWisps.map((w) => w.sprite),
        ...this.ambientWalkers.map((w) => w.mesh),
      ]),
      32
    );
    this.extCuller.update(-104, 42, true);
    this.applyQuality();
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {}

    this.canvas.addEventListener('webglcontextlost', this.onContextLostHandler);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestoredHandler);
    window.addEventListener('resize', this.onResizeHandler);
    window.addEventListener('reuan-zoom-changed', this.onZoomHandler);
    window.addEventListener('reuan-quality-changed', this.onQualityHandler);
  }

  private applyQuality(): void {
    const preset = getQualityPreset();
    const dpr = Math.min(window.devicePixelRatio || 1, preset.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = preset.shadows;
    if (preset.shadows) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
    } else {
      this.sunLight.castShadow = false;
    }
  }

  private loadCharacterTextures(): void {
    const kinds: Ch5CharacterKind[] = [
      'nuea',
      'monk_lanna',
      'nan_guard',
      'mae_ka_kad',
      'senior_ploy',
      'cmu_boy_casual',
      'cmu_girl_bob',
      'cmu_girl_ponytail',
      'cmu_boy_glasses',
      'lanna_uncle',
      'lanna_auntie',
      'palanquin_ghost',
      'jao_nang',
    ];
    kinds.forEach((k) => {
      this.charFrames.set(k, [0, 1, 2, 3].map((f) => createCh5CharacterTexture(k, f)));
    });
    this.nueaFlashFrames = [0, 1, 2, 3].map((f) => createCh5CharacterTexture('nuea', f, true));
    this.bikeRiderFrames = [0, 1, 2, 3].map((f) => createCh5BikeRiderTexture(f));
  }

  private buildLightsAndSky(): void {
    this.ambientLight = new THREE.AmbientLight(0xdbeafe, 0.45);
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.68);
    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.65);
    this.sunLight.position.set(-80, 24, 18);
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -16;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 85;
    this.sunLight.shadow.bias = -0.0005;

    this.fillLight = new THREE.DirectionalLight(0x60a5fa, 0.42);
    this.fillLight.position.set(-20, 12, -18);

    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight, this.sunLight.target, this.fillLight);

    // Wide dramatic SpotLight illuminating real architectural reliefs, trees, pillars & ghosts
    this.flashlight = new THREE.SpotLight(0xfff4d2, 0, 32, Math.PI / 4.2, 0.72, 1.05);
    this.flashlight.position.set(0, 1.4, 1.6);
    this.scene.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    this.playerFillLight = new THREE.PointLight(0xfde68a, 0.55, 8.5);
    this.scene.add(this.playerFillLight);

    // Volumetric gradient sky backdrop
    [this.skyCanvas, this.skyCtx] = makeSkyGradientCanvas();
    this.skyTex = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(580, 140),
      new THREE.MeshBasicMaterial({ map: this.skyTex, depthWrite: false })
    );
    this.skyBackdrop.position.set(48, 30, -48);
    this.scene.add(this.skyBackdrop);
    this.paintSkyGradient('#020617', '#0f172a', '#1e293b');

    // Sun & Moon + Volumetric Corona Halo
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.3, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    this.celestialHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowHaloTexture('rgba(254, 249, 195, 0.85)', 'rgba(251, 191, 36, 0.25)'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.celestialHalo.scale.set(16, 16, 1);
    this.scene.add(this.sunMesh, this.moonMesh, this.celestialHalo);

    // Sculpted 3D Dodecahedron Highland Clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 18; i++) {
      const grp = new THREE.Group();
      const baseX = -125 + i * 16;
      for (let b = 0; b < 3; b++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9 + b * 0.42, 1), cloudMat);
        puff.position.set(b * 2.0 - 1.9, b === 1 ? 0.55 : 0, 0);
        puff.scale.set(1.55, 0.62, 0.72);
        grp.add(puff);
      }
      grp.position.set(baseX, 17.5 + (i % 3) * 2.3, -34);
      this.cloudGroup.add(grp);
    }
    this.scene.add(this.cloudGroup);

    // Stars
    const starPos = new Float32Array(380 * 3);
    for (let i = 0; i < 380; i++) {
      starPos[i * 3] = -150 + Math.random() * 310;
      starPos[i * 3 + 1] = 11 + Math.random() * 28;
      starPos[i * 3 + 2] = -40 - Math.random() * 7;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starsPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.26, transparent: true, opacity: 0.82 })
    );
    this.scene.add(this.starsPoints);
  }

  private paintSkyGradient(topHex: string, midHex: string, horizonHex: string): void {
    const grad = this.skyCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, topHex);
    grad.addColorStop(0.55, midHex);
    grad.addColorStop(1, horizonHex);
    this.skyCtx.fillStyle = grad;
    this.skyCtx.fillRect(0, 0, 4, 256);
    this.skyTex.needsUpdate = true;
  }

  private createLitCharMesh(kind: Ch5CharacterKind, width: number, height: number): { mesh: THREE.Mesh; depthMat: THREE.MeshDepthMaterial } {
    const tex = this.charFrames.get(kind)![0];
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.42,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.42,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = depthMat;
    return { mesh, depthMat };
  }

  private buildWorldContents(): void {
    this.landmarks = buildNorthernLandmarks(this.outdoorGroup);
    this.buildNorthernHorrorProps();
    this.roomGroups = buildNorthernInteriors();
    this.roomGroups.forEach((grp) => {
      grp.visible = false;
      this.scene.add(grp);
    });

    // Dynamic roaming Chiang Mai Red Songthaew along left avenue
    this.rothDaengMesh = this.buildRoamingSongthaew();
    this.rothDaengMesh.position.set(this.rothDaengX, 0, 1.35);
    this.outdoorGroup.add(this.rothDaengMesh);

    // Lit, shadow-casting player character mesh planted flush onto the ground (shoes at bottom pixel!)
    const pBuild = this.createLitCharMesh('nuea', 1.48, 2.52);
    this.playerMesh = pBuild.mesh;
    this.playerDepthMat = pBuild.depthMat;
    this.playerMesh.receiveShadow = false;
    this.playerMesh.frustumCulled = false;
    this.playerMesh.position.set(-104, 1.24, 0.05);

    this.playerShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.48, depthWrite: false })
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.scale.set(1.25, 0.68, 1);
    this.playerShadow.position.set(-104, 0.025, 0.05);

    // Realistic feathered volumetric beam plane + handheld warm lens halo (ZERO plastic cone edges)
    this.flashlightBeam = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 3.6),
      new THREE.MeshBasicMaterial({
        map: makeFeatheredBeamTexture(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    this.flashlightBeam.visible = false;

    this.flashlightLensGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: makeGlowHaloTexture('rgba(255, 250, 220, 0.92)', 'rgba(253, 224, 71, 0.25)'),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.flashlightLensGlow.scale.set(0.65, 0.65, 1);
    this.flashlightLensGlow.visible = false;

    this.scene.add(this.playerMesh, this.flashlightBeam, this.flashlightLensGlow, this.playerShadow);

    const riderBike = buildNorthernBikeMesh();
    this.ridingBikeGroup = riderBike.group;
    this.bikeWheels = riderBike.wheels;
    this.bikeCrank = riderBike.crank;
    this.ridingBikeGroup.visible = false;
    this.outdoorGroup.add(this.ridingBikeGroup);

    // Core story NPCs as lit 2.5D shadow-casting meshes anchored firmly to ground
    const addNpc = (id: string, kind: Ch5CharacterKind, x: number, z: number) => {
      const { mesh } = this.createLitCharMesh(kind, 1.48, 2.52);
      mesh.position.set(x, 1.24 + getNorthernSurfaceY(x), z);
      this.npcMeshes.set(id, { mesh, kind });
      this.outdoorGroup.add(mesh);
    };
    addNpc('mae_ka', 'mae_ka_kad', -84, -1.8);
    addNpc('ploy', 'senior_ploy', -60, -1.5);
    addNpc('nan', 'nan_guard', 38, -1.7);
    addNpc('monk', 'monk_lanna', 117, -1.8);
    addNpc('monk_watpa', 'monk_lanna', 191, -1.8);

    // Living Campus & Market Crowd (11 CMU students & Kad Mua villagers strolling around!)
    const walkerDefs: Array<{
      kind: Ch5CharacterKind;
      minX: number;
      maxX: number;
      x: number;
      dir: 1 | -1;
      speed: number;
      z: number;
      curfewHide: boolean;
    }> = [
      { kind: 'cmu_boy_casual', minX: -108, maxX: -94, x: -100, dir: 1, speed: 1.35, z: -2.15, curfewHide: false },
      { kind: 'cmu_girl_ponytail', minX: -92, maxX: -76, x: -87, dir: 1, speed: 1.15, z: -2.35, curfewHide: false },
      { kind: 'lanna_auntie', minX: -91, maxX: -77, x: -80, dir: -1, speed: 0.9, z: -2.05, curfewHide: false },
      { kind: 'lanna_uncle', minX: -88, maxX: -74, x: -78, dir: -1, speed: 0.0, z: -2.4, curfewHide: false }, // standing market shopper
      { kind: 'cmu_boy_glasses', minX: -66, maxX: -48, x: -55, dir: -1, speed: 1.25, z: -2.2, curfewHide: false }, // outside Doi Coffee
      { kind: 'cmu_girl_bob', minX: -64, maxX: -40, x: -49, dir: 1, speed: 1.5, z: -2.45, curfewHide: true },
      { kind: 'cmu_boy_casual', minX: -46, maxX: -24, x: -33, dir: -1, speed: 1.2, z: -2.25, curfewHide: true },
      { kind: 'cmu_girl_ponytail', minX: -17, maxX: -2, x: -11, dir: 1, speed: 1.1, z: -0.4, curfewHide: true }, // Ang Kaew stroller
      { kind: 'cmu_boy_glasses', minX: 14, maxX: 33, x: 24, dir: -1, speed: 1.3, z: -0.35, curfewHide: true }, // East pier student
      { kind: 'cmu_girl_bob', minX: -4, maxX: 12, x: 3, dir: 1, speed: 1.0, z: -0.5, curfewHide: true }, // Red Bridge dusk walker
      { kind: 'lanna_uncle', minX: 39, maxX: 55, x: 44, dir: 1, speed: 0.95, z: -2.2, curfewHide: true },
      { kind: 'cmu_boy_casual', minX: 138, maxX: 170, x: 150, dir: 1, speed: 1.05, z: -1.35, curfewHide: true },
      { kind: 'lanna_auntie', minX: 181, maxX: 199, x: 188, dir: -1, speed: 0.8, z: -1.45, curfewHide: true },
    ];
    walkerDefs.forEach((wd, idx) => {
      const built = this.createLitCharMesh(wd.kind, 1.42, 2.42);
      built.mesh.position.set(wd.x, 1.2, wd.z);
      this.outdoorGroup.add(built.mesh);
      this.ambientWalkers.push({
        ...built,
        ...wd,
        phase: idx * 0.9,
      });
    });

    // 3D Haunted Red Palanquin Procession Assembly (ขบวนเสลี่ยงผีล้านนา 3 มิติ + บ่าวหัวขาด 4 ตน)
    this.buildDetailed3DPalanquin();

    // Lady Kamonthip apparition
    this.jaoNangMesh = this.createLitCharMesh('jao_nang', 1.52, 2.58).mesh;
    this.jaoNangMesh.position.set(128, 1.32, -1.3);
    this.jaoNangMesh.visible = false;
    this.outdoorGroup.add(this.jaoNangMesh);
  }

  private buildDetailed3DPalanquin(): void {
    const built = createNorthernPalanquinAssembly();
    this.palanquinGroup = built.group;
    this.palanquinCabin = built.cabin;
    this.palanquinBearers = built.bearers;
    this.palanquinLanterns = built.lanterns;
    this.palanquinGlow = built.glow;
    // Keep palanquinGlow directly on scene so toggling palanquin visibility never forces shader recompilation
    this.palanquinGlow.removeFromParent();
    this.scene.add(this.palanquinGlow);
    this.palanquinGroup.position.set(6, 0, -0.55);
    this.palanquinGroup.visible = false;
    this.outdoorGroup.add(this.palanquinGroup);
  }

  private buildNorthernHorrorProps(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#1f1612', roughness: 0.95 });
    const boneMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75 });
    const bloodMat = new THREE.MeshStandardMaterial({ color: '#450a0a', roughness: 0.5 });

    // 1. Haunted Lanna Tung funeral banners (ตุงผี / ตุงไส้หมู) swaying along the execution path
    const bannerXs = [-14, 2, 18, 66, 98, 122];
    bannerXs.forEach((bx, idx) => {
      const sy = getNorthernSurfaceY(bx);
      const bz = idx % 2 === 0 ? -3.1 : -2.6;
      const g = new THREE.Group();
      g.position.set(bx, sy, bz);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 3.6, 6), woodMat);
      pole.position.y = 1.8;
      pole.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.06;
      g.add(pole);

      const clothMat = new THREE.MeshStandardMaterial({
        color: idx % 2 === 0 ? '#cbd5e1' : '#7f1d1d',
        roughness: 0.9,
        side: THREE.DoubleSide,
      });
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 2.2), clothMat);
      cloth.position.set(0.14, 2.35, 0);
      g.add(cloth);
      this.horrorBanners.push(cloth);

      this.outdoorGroup.add(g);
    });

    // 2. Weathered roadside spirit shrines & old execution posts (ศาลเพียงตา / เสาหลักประหาร)
    const shrineXs = [-4, 15, 72, 114];
    shrineXs.forEach((sx, idx) => {
      const sy = getNorthernSurfaceY(sx);
      const g = new THREE.Group();
      g.position.set(sx, sy, -2.9);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.35, 6), woodMat);
      post.position.y = 0.67;
      g.add(post);

      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.45), woodMat);
      tray.position.y = 1.35;
      g.add(tray);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.35, 4), woodMat);
      roof.position.y = 1.78;
      roof.rotation.y = Math.PI / 4;
      g.add(roof);

      // Dried bloodstain & weathered skull/offering
      const stain = new THREE.Mesh(new THREE.CircleGeometry(0.24, 10), bloodMat);
      stain.rotation.x = -Math.PI / 2;
      stain.position.set(0, 0.02, 0.25);
      g.add(stain);

      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), boneMat);
      skull.position.set(0.12, 1.46, 0.05);
      g.add(skull);

      const candle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6),
        new THREE.MeshBasicMaterial({ color: '#fca5a5' })
      );
      candle.position.set(-0.1, 1.46, 0.06);
      g.add(candle);

      this.shrineLightPool.addSource({
        x: g.position.x - 0.1,
        y: g.position.y + 1.6,
        z: g.position.z + 0.25,
        color: idx % 2 === 0 ? 0xdc2626 : 0xf97316,
        intensity: 1.1,
        distance: 7,
        decay: 1.4,
        flickerPhase: idx * 2.3,
      });

      this.outdoorGroup.add(g);
    });

    // 3. Eerie night will-o'-the-wisp spirit orbs (ดวงไฟผี) drifting in pine woods
    const wispTex = makeGlowHaloTexture('rgba(163, 230, 53, 0.72)', 'rgba(220, 38, 38, 0.12)');
    [-18, -2, 12, 34, 68, 94, 126, 152].forEach((wx, i) => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: wispTex, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      const wy = getNorthernSurfaceY(wx) + 1.4 + (i % 3) * 0.6;
      sp.position.set(wx, wy, -4.8 - (i % 2) * 1.4);
      sp.scale.set(0.95, 0.95, 1);
      sp.visible = false;
      this.outdoorGroup.add(sp);
      this.spiritWisps.push({ sprite: sp, baseX: wx, baseY: wy, phase: i * 1.3 });
    });
  }

  private buildRoamingSongthaew(): THREE.Group {
    const g = createChiangMaiRedTruck(undefined, true);
    g.scale.setScalar(0.92);
    return g;
  }

  private buildAtmosphereParticles(): void {
    // Tropical Rain streaks
    const rainPos = new Float32Array(380 * 3);
    for (let i = 0; i < 380; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 44;
      rainPos[i * 3 + 1] = Math.random() * 14;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainPoints = new THREE.Points(
      rGeo,
      new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.12, transparent: true, opacity: 0.65 })
    );
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Warm Golden Fireflies around Ang Kaew, Forest & Mountain Wat Pa
    const ffCount = 150;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      const fx = -112 + Math.random() * 320;
      ffPos[i * 3] = fx;
      ffPos[i * 3 + 1] = 0.4 + getNorthernSurfaceY(fx) + Math.random() * 3.4;
      ffPos[i * 3 + 2] = -7 + Math.random() * 8.5;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this.fireflyPoints = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({
        color: 0xfef08a,
        size: 0.18,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      })
    );
    this.outdoorGroup.add(this.fireflyPoints);

    // Soft feathered night mist over Ang Kaew & Koom moat
    const mistTex = makeGlowHaloTexture('rgba(219, 234, 254, 0.20)', 'rgba(148, 163, 184, 0.06)');
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.44, depthWrite: false })
      );
      m.scale.set(9.5, 2.2, 1);
      m.position.set(-22 + i * 5.6, 0.85, -2.0 + (i % 2) * 1.4);
      this.fogMistGroup.add(m);
    }
    this.outdoorGroup.add(this.fogMistGroup);
  }

  private enableShadowsGlobally(): void {
    const enableSubtree = (root: THREE.Object3D, isInterior = false) => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (
            obj === this.playerMesh ||
            obj === this.jaoNangMesh ||
            obj.customDepthMaterial
          ) {
            return;
          }
          const isTransparent = Array.isArray(obj.material)
            ? obj.material.some((m) => m.transparent)
            : Boolean((obj.material as THREE.Material)?.transparent);
          const isFlat =
            obj.geometry instanceof THREE.PlaneGeometry ||
            obj.geometry instanceof THREE.CircleGeometry;
          const isCeilingCap = isInterior && obj.position.y >= 4.88;
          obj.castShadow = !isFlat && !isTransparent && !isCeilingCap;
          obj.receiveShadow = !isTransparent;
        }
      });
    };
    enableSubtree(this.outdoorGroup, false);
    this.roomGroups.forEach((g) => enableSubtree(g, true));
    this.skyBackdrop.castShadow = false;
    this.flashlightBeam.castShadow = false;
  }

  public setZoomFactor(factor: number): void {
    this.zoomFactor = Math.max(0.7, Math.min(1.6, factor));
  }

  private surfaceHeightAt(x: number): number {
    return getNorthernSurfaceY(x);
  }

  public getTimePeriod(gameMinutes: number): TimePeriod {
    const h = (gameMinutes % 1440) / 60;
    if (h >= 5 && h < 7.5) return 'dawn';
    if (h >= 7.5 && h < 11.5) return 'morning';
    if (h >= 11.5 && h < 16.5) return 'noon';
    if (h >= 16.5 && h < 19.2) return 'evening';
    return 'night';
  }

  public update(
    dt: number,
    playerX: number,
    facing: 1 | -1,
    moving: boolean,
    flashlightOn: boolean,
    gameMinutes: number,
    weather: WeatherType,
    currentRoom: Ch5RoomId,
    showPalanquin: boolean,
    palanquinX: number,
    showJaoNang: boolean,
    hideBikeProp: boolean,
    isRidingBike = false
  ): void {
    this.animClock += dt;

    // Room visibility (playerMesh remains permanently attached to scene)
    const isOut = currentRoom === 'outside';
    this.outdoorGroup.visible = isOut;
    this.roomGroups.forEach((g, id) => {
      g.visible = id === currentRoom;
    });
    if (isOut) {
      for (const l of this.roomLightPool.lights) l.intensity = 0;
      this.extLightPool.update(playerX, 1, this.animClock, 42, 0.08);
    } else {
      this.extLightPool.update(playerX, 0, this.animClock, 42, 0);
      const rLights = this.roomLightSources.get(currentRoom as Exclude<Ch5RoomId, 'outside'>) ?? [];
      for (let i = 0; i < this.roomLightPool.lights.length; i++) {
        const slot = this.roomLightPool.lights[i];
        const src = rLights[i];
        if (!src) {
          slot.intensity = 0;
          continue;
        }
        slot.position.set(src.x, src.y, src.z);
        slot.color.copy(src.color as THREE.Color);
        slot.distance = src.distance;
        slot.decay = src.decay;
        slot.intensity = src.intensity;
      }
    }

    // Surface elevation so player & bicycle walk/ride seamlessly onto Ang Kaew pier & arched Red Bridge
    const surfaceY = isOut ? this.surfaceHeightAt(playerX) : 0;
    const riding = isRidingBike && isOut;

    this.ridingBikeGroup.visible = riding;
    this.ridingBikeGroup.position.set(playerX, 0.01 + surfaceY, 0.41);
    this.ridingBikeGroup.scale.x = facing;
    if (riding && moving) {
      this.bikeWheels.forEach((w) => {
        w.rotation.z -= 11.5 * dt;
      });
      this.bikeCrank.rotation.z -= 10.0 * dt;
    }

    // Lit player character animation (standing walk, raised flashlight pose OR seated pedaling pose!)
    const frame = moving ? Math.abs(Math.floor(this.animClock * (riding ? 10 : 7.5))) % 4 : 0;
    const tex = riding
      ? this.bikeRiderFrames[frame]
      : flashlightOn
        ? this.nueaFlashFrames[frame]
        : this.charFrames.get('nuea')![frame];
    const pMat = this.playerMesh.material as THREE.MeshStandardMaterial;
    if (tex && pMat.map !== tex) {
      pMat.map = tex;
      this.playerDepthMat.map = tex;
    }
    this.playerMesh.visible = true;
    this.playerMesh.scale.x = 1;
    // Flip UV horizontally instead of negative scale.x so front normal always faces +Z toward lights
    const uv = this.playerMesh.geometry.attributes.uv as THREE.BufferAttribute;
    if (facing > 0) {
      uv.setXY(0, 0, 1);
      uv.setXY(1, 1, 1);
      uv.setXY(2, 0, 0);
      uv.setXY(3, 1, 0);
    } else {
      uv.setXY(0, 1, 1);
      uv.setXY(1, 0, 1);
      uv.setXY(2, 1, 0);
      uv.setXY(3, 0, 0);
    }
    uv.needsUpdate = true;
    this.playerMesh.position.set(playerX, (riding ? 1.32 : 1.24) + surfaceY, 0.05);
    apply2DBillboardMotion(this.playerMesh, dt, this.animClock, moving, facing, 1.0, riding);
    this.playerShadow.visible = true;
    this.playerShadow.position.set(playerX, 0.025 + surfaceY, 0.05);
    this.playerShadow.scale.set(riding ? 1.75 : 1.25, 0.68, 1);

    this.npcMeshes.forEach(({ mesh }) => {
      setBillboardFacingUV(mesh, playerX >= mesh.position.x ? 1 : -1);
    });

    // Update living strolling students & market villagers (Ang Kaew clears out eerily after night curfew!)
    const isNightCurfew = this.getTimePeriod(gameMinutes) === 'night';
    this.ambientWalkers.forEach((w) => {
      const visible = isOut && !(isNightCurfew && w.curfewHide);
      w.mesh.visible = visible;
      if (!visible) return;
      if (w.speed > 0) {
        w.x += w.dir * w.speed * dt;
        if (w.x >= w.maxX) {
          w.x = w.maxX;
          w.dir = -1;
        } else if (w.x <= w.minX) {
          w.x = w.minX;
          w.dir = 1;
        }
      }
      const wFrame = w.speed > 0 ? Math.floor((this.animClock + w.phase) * 6.5) % 4 : 0;
      const wTex = this.charFrames.get(w.kind)![wFrame];
      const wMat = w.mesh.material as THREE.MeshStandardMaterial;
      if (wMat.map !== wTex) {
        wMat.map = wTex;
        w.depthMat.map = wTex;
      }
      const wy = this.surfaceHeightAt(w.x);
      setBillboardFacingUV(w.mesh, w.dir);
      w.mesh.position.set(w.x, 1.19 + wy, w.z);
    });

    // Roaming Red Songthaew + Ang Kaew shimmer + swaying lanterns + candle flickers
    this.rothDaengX += this.rothDaengDir * 5.0 * dt;
    if (this.rothDaengX > -24) this.rothDaengDir = -1;
    else if (this.rothDaengX < -95) this.rothDaengDir = 1;
    this.rothDaengMesh.position.x = this.rothDaengX;
    this.rothDaengMesh.rotation.y = this.rothDaengDir > 0 ? 0 : Math.PI;
    this.landmarks.bikeGroup.visible = !hideBikeProp;

    const windFactor = weather === 'storm' ? 2.8 : weather === 'windy' ? 2.1 : weather === 'rain' ? 1.5 : 1.0;
    this.landmarks.waterTex.offset.x = (this.animClock * 0.025 * windFactor) % 1;
    const periodFX = this.getTimePeriod(gameMinutes);
    this.landmarks.angKaewWater?.update(this.animClock, periodFX);
    this.landmarks.instancedFoliage?.update(this.animClock);
    this.landmarks.volumetricShafts?.update(this.animClock, periodFX);
    this.landmarks.particles?.update(this.animClock, periodFX);

    const lampEmit = periodFX === 'night' ? 2.6 : periodFX === 'evening' || periodFX === 'dawn' ? 1.7 : 0.15;
    const coneAlpha = periodFX === 'night' ? 0.24 : periodFX === 'evening' || periodFX === 'dawn' ? 0.14 : 0.0;
    for (const b of this.landmarks.lampBulbs) b.emissiveIntensity = lampEmit;
    for (const c of this.landmarks.lampCones) c.uniforms.uOpacity.value = coneAlpha;

    // Dynamic Cinema Bloom + Color Grading tuned for Chiang Mai Lanna Highland mood!
    if (this.postBloom) {
      if (periodFX === 'night') {
        this.postBloom.setDynamicGrade({
          tint: [0.88, 0.96, 1.08],
          contrast: 1.09,
          saturation: 1.0,
          vignette: 0.38,
          bloomStrength: 0.42,
          bloomThreshold: 0.78,
        });
      } else if (periodFX === 'evening' || periodFX === 'dawn') {
        this.postBloom.setDynamicGrade({
          tint: [1.08, 0.96, 0.9],
          contrast: 1.06,
          saturation: 1.12,
          vignette: 0.3,
          bloomStrength: 0.36,
          bloomThreshold: 0.82,
        });
      } else {
        this.postBloom.setDynamicGrade({
          tint: [0.98, 1.01, 1.04],
          contrast: 1.04,
          saturation: 1.06,
          vignette: 0.22,
          bloomStrength: 0.22,
          bloomThreshold: 0.9,
        });
      }
    }
    this.landmarks.swayingLanterns.forEach((l, idx) => {
      l.rotation.z = Math.sin(this.animClock * 1.9 * windFactor + idx * 0.8) * (0.075 * Math.min(2.1, windFactor));
    });
    this.landmarks.candleFlames.forEach((f, idx) => {
      const s = 0.88 + Math.sin(this.animClock * 11 + idx * 2.1) * 0.18;
      f.scale.set(1, s, 1);
    });
    this.landmarks.doiChediGlow.intensity = 1.3 + Math.sin(this.animClock * 2.4) * 0.25;

    // Red Palanquin Ghost Procession (3D Detailed Lanna Funeral Litter)
    this.palanquinGroup.visible = isOut && showPalanquin;
    if (this.palanquinGroup.visible) {
      const surfY = getNorthernSurfaceY(palanquinX);
      this.palanquinGroup.position.x = palanquinX;
      this.palanquinGroup.position.y = surfY + Math.sin(this.animClock * 4.5) * 0.04;
      const dirSign = palanquinX > playerX ? -1 : 1;
      this.palanquinGroup.scale.x = dirSign;
      this.palanquinCabin.rotation.z = Math.sin(this.animClock * 4.2) * 0.035;
      this.palanquinBearers.forEach((b) => {
        const s = Math.sin(this.animClock * 8.5 + b.phase) * 0.36;
        b.legL.rotation.z = s;
        b.legR.rotation.z = -s;
      });
      this.palanquinLanterns.forEach((l, idx) => {
        l.rotation.z = Math.sin(this.animClock * 5.2 + idx) * 0.18;
      });
      this.palanquinGlow.position.set(palanquinX, surfY + 2.2, 0.85);
      this.palanquinGlow.intensity = 4.2 + Math.sin(this.animClock * 9.5) * 1.4;
    } else {
      this.palanquinGlow.intensity = 0;
    }

    this.jaoNangMesh.visible = isOut && showJaoNang;
    if (this.jaoNangMesh.visible) {
      this.jaoNangMesh.position.y = 1.32 + Math.sin(this.animClock * 2.6) * 0.08;
    }

    // Drifting highland mist over Ang Kaew (thicker at dawn/morning & rain/storm!)
    const periodNow = this.getTimePeriod(gameMinutes);
    this.horrorBanners.forEach((b, idx) => {
      b.rotation.z = Math.sin(this.animClock * 2.4 + idx) * 0.14;
      b.rotation.y = Math.sin(this.animClock * 1.7 + idx) * 0.18;
    });
    const isDarkHorror = isOut && (periodNow === 'night' || periodNow === 'evening' || showPalanquin);
    this.shrineLightPool.update(playerX, isDarkHorror ? 1.0 : 0, this.animClock, 34, 0.35);
    this.spiritWisps.forEach((w) => {
      w.sprite.visible = isOut && periodNow === 'night';
      if (w.sprite.visible) {
        w.sprite.position.x = w.baseX + Math.sin(this.animClock * 0.7 + w.phase) * 1.4;
        w.sprite.position.y = w.baseY + Math.sin(this.animClock * 1.6 + w.phase) * 0.45;
      }
    });
    const mistOpacity =
      !isOut
        ? 0
        : weather === 'rain' || weather === 'storm'
          ? 0.56
          : periodNow === 'dawn' || periodNow === 'morning'
            ? 0.52
            : periodNow === 'night'
              ? 0.44
              : 0.24;
    this.fogMistGroup.children.forEach((m, idx) => {
      m.position.x = -24 + ((idx * 5.2 + this.animClock * (weather === 'windy' || weather === 'storm' ? 1.15 : 0.55)) % 66);
      const sp = m as THREE.Sprite;
      if (sp.material) sp.material.opacity = mistOpacity;
    });
    // Fireflies only in the deep Wat Pa forest sanctuary (not on city campus/market!)
    this.fireflyPoints.visible = isOut && playerX > 125 && weather !== 'storm' && (periodNow === 'night' || periodNow === 'evening');
    if (this.fireflyPoints.visible) {
      const arr = (this.fireflyPoints.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += Math.sin(this.animClock * 2.5 + i) * dt * 0.28;
      }
      this.fireflyPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Dynamic Sky Gradient, Sunlight Shadows & Atmospheric Fog across Dawn / Morning / Noon / Evening / Night + Weather
    const h = (gameMinutes % 1440) / 60;
    const period = this.getTimePeriod(gameMinutes);
    const isRainy = weather === 'rain' || weather === 'storm';
    const skyKey = `${isOut ? period : 'interior'}_${isRainy ? weather : 'clear'}`;
    let fogHex = 0x5b8ec9;
    let ambInt = 0.55;
    let sunInt = 1.65;
    let fogDensity = 0.0085;

    if (!isOut) {
      fogHex = 0x090d16;
      ambInt = 0.58;
      sunInt = 0.52;
      fogDensity = 0.0055;
      this.sunLight.color.setHex(0xfffbeb);
      if (this.lastSkyPeriod !== skyKey) this.paintSkyGradient('#020617', '#090d16', '#0f172a');
    } else if (period === 'night') {
      fogHex = weather === 'storm' ? 0x050914 : 0x090f1f;
      ambInt = this.isTouch ? 0.42 : 0.34;
      sunInt = 0.68;
      fogDensity = isRainy ? 0.019 : 0.015;
      this.sunLight.color.setHex(0x93c5fd);
      this.hemiLight.color.setHex(0x64748b);
      if (this.lastSkyPeriod !== skyKey) {
        this.paintSkyGradient(
          isRainy ? '#020617' : '#020617',
          isRainy ? '#0f172a' : '#0a1428',
          isRainy ? '#1e293b' : '#162440'
        );
      }
    } else if (period === 'evening') {
      fogHex = isRainy ? 0x475569 : 0x7c3a44;
      ambInt = isRainy ? 0.44 : 0.56;
      sunInt = isRainy ? 0.85 : 1.38;
      fogDensity = isRainy ? 0.0145 : 0.01;
      this.sunLight.color.setHex(isRainy ? 0xcbd5e1 : 0xfb923c);
      this.hemiLight.color.setHex(isRainy ? 0x94a3b8 : 0xfdba74);
      if (this.lastSkyPeriod !== skyKey) {
        this.paintSkyGradient(
          isRainy ? '#1e293b' : '#1e1b4b',
          isRainy ? '#475569' : '#9a3412',
          isRainy ? '#64748b' : '#fb923c'
        );
      }
    } else if (period === 'dawn') {
      fogHex = isRainy ? 0x4b5563 : 0x8b6e9e;
      ambInt = 0.56;
      sunInt = isRainy ? 0.78 : 1.15;
      fogDensity = isRainy ? 0.015 : 0.0125;
      this.sunLight.color.setHex(0xfdba74);
      this.hemiLight.color.setHex(0xe9d5ff);
      if (this.lastSkyPeriod !== skyKey) {
        this.paintSkyGradient(
          isRainy ? '#1e293b' : '#1e293b',
          isRainy ? '#475569' : '#7e3f6e',
          isRainy ? '#94a3b8' : '#fbbf24'
        );
      }
    } else if (period === 'morning') {
      fogHex = isRainy ? 0x64748b : 0x7dd3fc;
      ambInt = isRainy ? 0.52 : 0.64;
      sunInt = isRainy ? 0.92 : 1.55;
      fogDensity = isRainy ? 0.013 : 0.0105;
      this.sunLight.color.setHex(isRainy ? 0xe2e8f0 : 0xfef3c7);
      this.hemiLight.color.setHex(isRainy ? 0x94a3b8 : 0xbae6fd);
      if (this.lastSkyPeriod !== skyKey) {
        this.paintSkyGradient(
          isRainy ? '#334155' : '#0284c7',
          isRainy ? '#475569' : '#38bdf8',
          isRainy ? '#94a3b8' : '#e0f2fe'
        );
      }
    } else {
      // Noon (กลางวันแดดใสเมืองเหนือ)
      fogHex = isRainy ? 0x64748b : 0x93c5fd;
      ambInt = isRainy ? 0.54 : 0.68;
      sunInt = isRainy ? 1.05 : 1.85;
      fogDensity = isRainy ? 0.013 : 0.0075;
      this.sunLight.color.setHex(isRainy ? 0xe2e8f0 : 0xffffff);
      this.hemiLight.color.setHex(isRainy ? 0x94a3b8 : 0xdbeafe);
      if (this.lastSkyPeriod !== skyKey) {
        this.paintSkyGradient(
          isRainy ? '#334155' : '#1d4ed8',
          isRainy ? '#64748b' : '#60a5fa',
          isRainy ? '#94a3b8' : '#dbeafe'
        );
      }
    }
    this.lastSkyPeriod = skyKey;

    if (weather === 'storm' && isOut && Math.random() < dt * 0.45) {
      sunInt += 1.4; // atmospheric lightning glint during highland storms
    }
    (this.scene.fog as THREE.FogExp2).color.setHex(fogHex);
    (this.scene.fog as THREE.FogExp2).density = fogDensity;
    this.ambientLight.intensity = ambInt;
    this.sunLight.intensity = sunInt;

    // Track directional key shadow camera with playerX (dynamic midday vs sunset solar angle!)
    const sunShift = period === 'dawn' ? -18 : period === 'morning' ? -8 : period === 'noon' ? 4 : 20;
    const sunHeight = period === 'noon' ? 30 : period === 'morning' ? 24 : 18;
    this.sunLight.position.set(playerX + sunShift, sunHeight + surfaceY, 18);
    this.sunLight.target.position.set(playerX, surfaceY, -2);
    this.sunLight.target.updateMatrixWorld();

    // Celestial Orb + Halo + Drifting Clouds
    this.skyBackdrop.visible = isOut;
    this.skyBackdrop.position.x = this.smoothCamX;
    this.skyBackdrop.position.y = 30 + surfaceY * 0.65;
    this.sunMesh.visible = isOut && !isRainy && h >= 5.5 && h <= 18.6;
    this.moonMesh.visible = isOut && !isRainy && (h > 18.6 || h < 5.5);
    this.celestialHalo.visible = isOut && !isRainy;
    this.starsPoints.visible = isOut && !isRainy && period === 'night';
    this.cloudGroup.visible = isOut;
    const cloudSpeed = weather === 'storm' ? 1.35 : weather === 'windy' ? 0.95 : 0.45;
    this.cloudGroup.children.forEach((c, idx) => {
      c.position.x = -125 + ((idx * 20 + this.animClock * cloudSpeed) % 380);
    });

    if (this.sunMesh.visible) {
      const ang = ((h - 5.5) / 13.1) * Math.PI;
      this.sunMesh.position.set(this.smoothCamX - Math.cos(ang) * 28, 7 + Math.sin(ang) * 20, -44);
      (this.sunMesh.material as THREE.MeshBasicMaterial).color.setHex(
        period === 'evening' ? 0xf97316 : period === 'dawn' ? 0xfdba74 : 0xfef08a
      );
      this.celestialHalo.position.copy(this.sunMesh.position);
      this.celestialHalo.scale.set(period === 'evening' ? 22 : 18, period === 'evening' ? 22 : 18, 1);
    } else if (this.moonMesh.visible) {
      this.moonMesh.position.set(this.smoothCamX - 10, 21, -44);
      this.celestialHalo.position.copy(this.moonMesh.position);
      this.celestialHalo.scale.set(13, 13, 1);
    }

    // Slanted Northern Highland Rain & Storm Particles
    this.rainPoints.visible = isOut && isRainy;
    if (this.rainPoints.visible) {
      this.rainPoints.position.x = playerX;
      const arr = (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      const fallSpeed = weather === 'storm' ? 21 : 15;
      const driftSpeed = weather === 'storm' ? -4.2 : -1.6;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += dt * driftSpeed;
        arr[i + 1] -= dt * fallSpeed;
        if (arr[i] < -22) arr[i] += 44;
        if (arr[i + 1] < 0) arr[i + 1] = 14;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Realistic SpotLight + Soft Radially Feathered Volumetric Beam starting directly at flashlight bezel tip!
    const bezelX = playerX + facing * (riding ? 0.56 : 0.67);
    const bezelY = (riding ? 0.96 : 1.42) + surfaceY;
    this.flashlight.position.set(bezelX, bezelY + 0.05, 0.85);
    this.flashTarget.position.set(playerX + facing * 10.2, surfaceY + 0.45, -2.6);
    this.flashlight.intensity = flashlightOn ? 28.0 : 0;

    this.flashlightBeam.visible = flashlightOn;
    this.flashlightLensGlow.visible = flashlightOn;
    if (flashlightOn) {
      this.flashlightBeam.position.set(bezelX + facing * 4.35, bezelY - 0.14, 0.48);
      this.flashlightBeam.scale.x = facing > 0 ? 1 : -1;
      this.flashlightBeam.rotation.z = facing > 0 ? -0.055 : 0.055;
      this.flashlightLensGlow.scale.set(0.28, 0.28, 1);
      this.flashlightLensGlow.position.set(bezelX + facing * 0.04, bezelY, 0.49);
    }
    this.playerFillLight.position.set(playerX, 2.1 + surfaceY, 2.3);
    this.playerFillLight.intensity = flashlightOn ? 5.2 : 1.05;

    // Level architectural camera follow (prevents walls/pillars from tilting forward)
    this.smoothCamX += (playerX - this.smoothCamX) * Math.min(1, dt * 8);
    const baseZ = this.zoomMode === 'ใกล้' ? 10.6 : this.zoomMode === 'กว้าง' ? 16.8 : 13.8;
    const zDist = baseZ / this.zoomFactor;
    const camY = (this.zoomMode === 'ใกล้' ? 2.15 : this.zoomMode === 'กว้าง' ? 2.75 : 2.38) + surfaceY * 0.96;
    const interiorY = 2.28;
    this.camera.position.set(this.smoothCamX, isOut ? camY : interiorY, isOut ? zDist : 9.0 / this.zoomFactor);
    this.camera.lookAt(this.smoothCamX, (isOut ? camY : interiorY) - 0.12, -0.5);
    if (isOut) {
      this.extCuller.update(this.smoothCamX, 42);
    }

    (this.postBloom ? this.postBloom.render() : this.renderer.render(this.scene, this.camera));
  }

  private postBloom?: PostBloomRenderer;

  public destroy(): void {
    this.canvas.removeEventListener('webglcontextlost', this.onContextLostHandler);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestoredHandler);
    window.removeEventListener('resize', this.onResizeHandler);
    window.removeEventListener('reuan-zoom-changed', this.onZoomHandler);
    window.removeEventListener('reuan-quality-changed', this.onQualityHandler);
    this.charFrames.forEach((arr) => arr.forEach((t) => t.dispose()));
    this.nueaFlashFrames.forEach((t) => t.dispose());
    this.bikeRiderFrames.forEach((t) => t.dispose());
    this.skyTex.dispose();
    disposeObject3DTree(this.scene);
    this.postBloom?.dispose();
    this.renderer.dispose();
  }
}
