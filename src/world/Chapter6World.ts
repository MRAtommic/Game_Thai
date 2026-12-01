import * as THREE from 'three';
import { Ch6CharKind, createCh6CharacterTexture } from '../art/Chapter6Sprites';

export const CH6_MIN_X = -50;
export const CH6_MAX_X = 50;

export interface Ch6VillagerRenderState {
  id: 'villager_a' | 'villager_b' | 'villager_c' | 'villager_d';
  x: number;
  facing: 1 | -1;
  visible: boolean;
  moving: boolean;
  eyesRed: boolean;
}

export class Chapter6World {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private animClock = 0;

  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private dirLight!: THREE.DirectionalLight;
  private flashlight!: THREE.SpotLight;
  private flashTarget = new THREE.Object3D();
  private flashBeamMesh!: THREE.Mesh;

  private playerMesh!: THREE.Mesh;
  private shotgunGroup!: THREE.Group;
  private morThamMesh!: THREE.Mesh;
  private villagerMeshes = new Map<string, THREE.Mesh>();
  private villagerEyeLights = new Map<string, THREE.PointLight>();
  private pheePopMesh!: THREE.Mesh;
  private pheePopLight!: THREE.PointLight;

  private frames = new Map<Ch6CharKind, THREE.CanvasTexture[]>();
  private pelletMeshes: THREE.Mesh[] = [];
  private pelletMat!: THREE.MeshBasicMaterial;
  private muzzleLight!: THREE.PointLight;
  private shootFxTimer = 0;

  private torchLights: { light: THREE.PointLight; base: number; phase: number }[] = [];
  private mistMeshes: THREE.Mesh[] = [];
  private fireflies!: THREE.Points;
  private saiSinMat!: THREE.MeshBasicMaterial;
  private saiSinFlash = 0;
  private shakeTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#161822');
    this.scene.fog = new THREE.FogExp2('#161822', 0.028);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 140);
    this.camera.position.set(0, 3.05, 10.6);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.preloadFrames();
    this.buildLights();
    this.buildTerrainAndSky();
    this.buildVillageZone();
    this.buildMarketZone();
    this.buildBambooAndCemeteryZone();
    this.buildCharacters();
    this.buildAtmosphere();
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

  private buildLights(): void {
    this.ambientLight = new THREE.AmbientLight('#94a3b8', 0.72);
    this.hemiLight = new THREE.HemisphereLight('#fde68a', '#1e293b', 0.65);
    this.dirLight = new THREE.DirectionalLight('#fbbf24', 1.15);
    this.dirLight.position.set(12, 16, 10);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.ambientLight, this.hemiLight, this.dirLight);

    this.flashlight = new THREE.SpotLight('#fef3c7', 42, 24, Math.PI / 5.5, 0.55, 1.1);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    const beamGeo = new THREE.ConeGeometry(1.65, 9.5, 18, 1, true);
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
    // Grass base
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 36),
      new THREE.MeshStandardMaterial({ color: '#1a301d', roughness: 0.96 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Village dirt road (-55 .. +20)
    const dirtRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(76, 4.2),
      new THREE.MeshStandardMaterial({ color: '#4a3222', roughness: 0.92 })
    );
    dirtRoad.rotation.x = -Math.PI / 2;
    dirtRoad.position.set(-17, 0.01, 0.35);
    dirtRoad.receiveShadow = true;
    this.scene.add(dirtRoad);

    // Cemetery stone path (+20 .. +55)
    const stonePath = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 3.6),
      new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.88 })
    );
    stonePath.rotation.x = -Math.PI / 2;
    stonePath.position.set(38, 0.012, 0.35);
    stonePath.receiveShadow = true;
    this.scene.add(stonePath);

    // Distant mountain / tree ridge silhouettes for deep parallax
    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#0c1614', roughness: 1 });
    for (let x = -56; x <= 56; x += 9) {
      const h = 5.5 + (Math.abs(x * 13) % 5);
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(6.5, h, 5), ridgeMat);
      ridge.position.set(x, h * 0.45, -13);
      this.scene.add(ridge);
    }
  }

  private addStiltHouse(x: number, z: number, lanternColor = '#fbbf24'): void {
    const grp = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#4a2b18', roughness: 0.85 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#2b180d', roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.78 });

    // 4 stilts
    [
      [-2.1, -1.3],
      [2.1, -1.3],
      [-2.1, 1.3],
      [2.1, 1.3],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.6, 0.22), darkWood);
      post.position.set(px, 0.8, pz);
      post.castShadow = true;
      grp.add(post);
    });

    // Main cabin + glowing windows
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.3, 3.1), wood);
    cabin.position.set(0, 2.65, 0);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    grp.add(cabin);

    const winMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
    [-1.2, 1.2].forEach((wx) => {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), winMat);
      win.position.set(wx, 2.7, 1.56);
      grp.add(win);
    });

    // Pitched Thai gable roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.65, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 4.6, 0);
    roof.castShadow = true;
    grp.add(roof);

    // Warm paper lantern hanging under eaves
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshBasicMaterial({ color: lanternColor }));
    lantern.position.set(0, 1.85, 1.9);
    grp.add(lantern);

    const light = new THREE.PointLight(lanternColor, 5.5, 11, 1.4);
    light.position.set(x, 1.9, z + 2.0);
    this.scene.add(light);
    this.torchLights.push({ light, base: 5.5, phase: x * 0.4 });

    grp.position.set(x, 0, z);
    this.scene.add(grp);
  }

  private addTree(x: number, z: number, scale = 1, isBamboo = false): void {
    const grp = new THREE.Group();
    if (isBamboo) {
      const bMat = new THREE.MeshStandardMaterial({ color: '#2f5233', roughness: 0.72 });
      for (let i = 0; i < 3; i++) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.2 * scale, 6), bMat);
        stalk.position.set((i - 1) * 0.25, 3.1 * scale, (i % 2) * 0.18);
        stalk.rotation.z = (i - 1) * 0.08;
        stalk.castShadow = true;
        grp.add(stalk);
      }
    } else {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 2.8 * scale, 7),
        new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.9 })
      );
      trunk.position.y = 1.4 * scale;
      trunk.castShadow = true;
      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.45 * scale, 1),
        new THREE.MeshStandardMaterial({ color: '#14331d', roughness: 0.88 })
      );
      foliage.position.y = 3.3 * scale;
      foliage.castShadow = true;
      grp.add(trunk, foliage);
    }
    grp.position.set(x, 0, z);
    this.scene.add(grp);
  }

  private buildVillageZone(): void {
    // Mor Tham's sacred pavilion + Sai Sin ground circle at x = -40
    this.addStiltHouse(-42, -3.5, '#facc15');
    this.addStiltHouse(-28, -3.8, '#fb923c');

    this.saiSinMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.85, 36), this.saiSinMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-38, 0.03, 0.3);
    this.scene.add(ring);

    // Clay water jars & wooden fence
    const jarMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.55 });
    [-45, -44.2, -31.5].forEach((jx) => {
      const jar = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), jarMat);
      jar.scale.y = 1.2;
      jar.position.set(jx, 0.45, -1.6);
      jar.castShadow = true;
      this.scene.add(jar);
    });

    [-48, -34, -22].forEach((tx) => this.addTree(tx, -5.8, 1.15));
  }

  private buildMarketZone(): void {
    const zincMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.35 });
    const tableMat = new THREE.MeshStandardMaterial({ color: '#5c3317', roughness: 0.85 });

    [-11, -2, 7].forEach((sx) => {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 2.8), zincMat);
      awning.position.set(sx, 2.75, -2.6);
      awning.rotation.x = 0.22;
      awning.castShadow = true;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.1), tableMat);
      counter.position.set(sx, 0.42, -2.6);
      counter.castShadow = true;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
      bulb.position.set(sx, 2.45, -2.0);
      this.scene.add(awning, counter, bulb);

      const l = new THREE.PointLight('#fbbf24', 4.8, 10, 1.4);
      l.position.set(sx, 2.3, -1.8);
      this.scene.add(l);
      this.torchLights.push({ light: l, base: 4.8, phase: sx * 0.7 });
    });

    // Spirit Shrine at x = 13
    const shrinePost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.5, 0.28), new THREE.MeshStandardMaterial({ color: '#d6cbb5' }));
    shrinePost.position.set(13.5, 0.75, -2.3);
    const shrineTop = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.8), new THREE.MeshStandardMaterial({ color: '#fef3c7' }));
    shrineTop.position.set(13.5, 1.85, -2.3);
    const shrineRoof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.65, 4), new THREE.MeshStandardMaterial({ color: '#991b1b' }));
    shrineRoof.rotation.y = Math.PI / 4;
    shrineRoof.position.set(13.5, 2.52, -2.3);
    this.scene.add(shrinePost, shrineTop, shrineRoof);
  }

  private buildBambooAndCemeteryZone(): void {
    // Bamboo Grove Transition (+17 .. +28)
    for (let bx = 17.5; bx <= 27.5; bx += 2.2) {
      this.addTree(bx, -3.4 - (bx % 2), 1.05, true);
      this.addTree(bx + 0.8, 3.6 + (bx % 1.5), 0.95, true);
    }

    // Cemetery Archway (ซุ้มประตูป่าช้า) at x = 29.5
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 });
    const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.8, 0.55), stoneMat);
    leftPillar.position.set(29.5, 1.9, -1.8);
    const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.8, 0.55), stoneMat);
    rightPillar.position.set(29.5, 1.9, 2.4);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 4.9), stoneMat);
    lintel.position.set(29.5, 3.85, 0.3);
    this.scene.add(leftPillar, rightPillar, lintel);

    // Cemetery Grave Mounds & Markers (+32 .. +44)
    const dirtMat = new THREE.MeshStandardMaterial({ color: '#27221e', roughness: 0.95 });
    const markerMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
    [33.5, 37, 40.5, 43.5].forEach((gx, idx) => {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), dirtMat);
      mound.scale.set(1.3, 0.38, 0.85);
      mound.position.set(gx, 0.12, idx % 2 === 0 ? -2.3 : -3.4);
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.34), markerMat);
      marker.position.set(gx - 0.8, 0.45, idx % 2 === 0 ? -2.3 : -3.4);
      this.scene.add(mound, marker);

      // Flickering cemetery torch
      const tLight = new THREE.PointLight('#f97316', 3.4, 8, 1.6);
      tLight.position.set(gx, 1.35, -1.8);
      this.scene.add(tLight);
      this.torchLights.push({ light: tLight, base: 3.4, phase: idx * 1.9 });
    });

    // Thai Crematorium (เมรุเผาศพ) at x = 47
    const creamMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.82 });
    const goldRoofMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.45, metalness: 0.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 4.4), creamMat);
    base.position.set(47.2, 0.45, -3.2);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.5, 3.2), creamMat);
    hall.position.set(47.2, 2.15, -3.2);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.6, 4), goldRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(47.2, 4.2, -3.2);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.8, 8), creamMat);
    spire.position.set(47.2, 5.5, -3.2);
    this.scene.add(base, hall, roof, spire);
  }

  private buildCharacters(): void {
    this.playerMesh = this.makeSpriteMesh(this.frames.get('hunter')![0], 1.45, 2.18);
    this.playerMesh.position.set(-6, 1.09, 0.65);
    this.scene.add(this.playerMesh);

    // 3D Pump-Action Shotgun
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
    this.morThamMesh.position.set(-38, 1.08, -0.7);
    this.scene.add(this.morThamMesh);

    (['villager_a', 'villager_b', 'villager_c', 'villager_d'] as const).forEach((vk) => {
      const vm = this.makeSpriteMesh(this.frames.get(vk)![0], 1.4, 2.12);
      this.villagerMeshes.set(vk, vm);
      this.scene.add(vm);

      const eyeLight = new THREE.PointLight('#ef4444', 0, 4.5, 1.5);
      this.villagerEyeLights.set(vk, eyeLight);
      this.scene.add(eyeLight);
    });

    this.pheePopMesh = this.makeSpriteMesh(this.frames.get('phee_pop')![0], 1.78, 2.05);
    this.pheePopMesh.visible = false;
    this.pheePopLight = new THREE.PointLight('#ef4444', 0, 9, 1.3);
    this.scene.add(this.pheePopMesh, this.pheePopLight);
  }

  private buildAtmosphere(): void {
    const mistMat = new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.14, depthWrite: false });
    for (let i = 0; i < 8; i++) {
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2), mistMat);
      mist.position.set(16 + i * 5.2, 0.75, -0.5 + (i % 2) * 0.9);
      this.mistMeshes.push(mist);
      this.scene.add(mist);
    }

    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = CH6_MIN_X + Math.random() * (CH6_MAX_X - CH6_MIN_X);
      pos[i * 3 + 1] = 0.6 + Math.random() * 3.2;
      pos[i * 3 + 2] = -3.2 + Math.random() * 5.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.fireflies = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#fde047', size: 0.11, transparent: true, opacity: 0.75 })
    );
    this.scene.add(this.fireflies);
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
    this.shakeTimer = 0.2;
  }

  public triggerSaiSinFlash(): void {
    this.saiSinFlash = 1.5;
  }

  public resize(): void {
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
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
    pheePopStunned: boolean
  ): void {
    this.animClock += dt;
    const hr = (gameMinutes % 1440) / 60;
    const isNight = hr >= 18.5 || hr < 5.5;
    const isSunset = hr >= 17.2 && hr < 18.5;

    const skyCol = isNight ? '#090b14' : isSunset ? '#431407' : '#3b526b';
    (this.scene.background as THREE.Color).set(skyCol);
    (this.scene.fog as THREE.FogExp2).color.set(skyCol);
    (this.scene.fog as THREE.FogExp2).density = isNight ? 0.036 : 0.014;
    this.ambientLight.intensity = isNight ? 0.42 : isSunset ? 0.68 : 0.95;
    this.dirLight.intensity = isNight ? 0.35 : isSunset ? 0.95 : 1.35;
    this.dirLight.color.set(isNight ? '#94a3b8' : isSunset ? '#fb923c' : '#fef3c7');

    // Torch flicker
    this.torchLights.forEach((tl) => {
      tl.light.intensity = tl.base * (isNight ? 1.35 : 0.55) + Math.sin(this.animClock * 11 + tl.phase) * 0.65;
    });

    // Sai Sin pulse
    if (this.saiSinFlash > 0) this.saiSinFlash = Math.max(0, this.saiSinFlash - dt);
    this.saiSinMat.opacity = Math.min(1, 0.45 + Math.sin(this.animClock * 3) * 0.12 + this.saiSinFlash * 0.4);

    // Mist drift
    this.mistMeshes.forEach((m, i) => {
      m.position.x += Math.sin(this.animClock * 0.4 + i) * dt * 0.5;
    });

    // Fireflies
    this.fireflies.visible = isNight || isSunset;
    if (this.fireflies.visible) {
      const arr = (this.fireflies.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += Math.sin(this.animClock * 2.5 + i) * dt * 0.28;
      }
      this.fireflies.geometry.attributes.position.needsUpdate = true;
    }

    // Player & Shotgun
    const pf = moving ? Math.floor(this.animClock * 9) % 4 : 0;
    const pMat = this.playerMesh.material as THREE.MeshStandardMaterial;
    pMat.map = this.frames.get('hunter')![pf];
    this.playerMesh.position.set(playerX, 1.09, 0.65);
    this.playerMesh.scale.x = facing;

    const recoil = this.shootFxTimer > 0 ? -facing * 0.14 : 0;
    this.shotgunGroup.position.set(playerX + facing * 0.25 + recoil, 1.15, 0.78);
    this.shotgunGroup.scale.x = facing;
    this.shotgunGroup.rotation.z = this.shootFxTimer > 0 ? facing * 0.2 : 0;

    if (this.shootFxTimer > 0) {
      this.shootFxTimer = Math.max(0, this.shootFxTimer - dt);
      const t = this.shootFxTimer / 0.16;
      this.pelletMat.opacity = t;
      this.muzzleLight.intensity = t * 14;
      if (this.shootFxTimer <= 0) this.pelletMeshes.forEach((m) => (m.visible = false));
    }

    this.flashlight.visible = flashlightOn;
    this.flashBeamMesh.visible = flashlightOn;
    this.flashlight.position.set(playerX + facing * 0.45, 1.28, 0.75);
    this.flashTarget.position.set(playerX + facing * 8.5, 0.95, 0.1);
    this.flashBeamMesh.position.set(playerX + facing * 0.55, 1.25, 0.72);
    this.flashBeamMesh.scale.x = facing;

    // Villagers
    villagers.forEach((v) => {
      const vm = this.villagerMeshes.get(v.id);
      const el = this.villagerEyeLights.get(v.id);
      if (!vm || !el) return;
      vm.visible = v.visible;
      if (v.visible) {
        const vf = v.moving ? Math.floor(this.animClock * 6) % 4 : 0;
        (vm.material as THREE.MeshStandardMaterial).map = this.frames.get(v.id)![vf];
        vm.position.set(v.x, 1.06, -0.65);
        vm.scale.x = v.facing;
        el.position.set(v.x, 1.48, -0.45);
        el.intensity = v.eyesRed ? 3.8 + Math.sin(this.animClock * 16) * 1.2 : 0;
      } else {
        el.intensity = 0;
      }
    });

    // Phee Pop monster
    this.pheePopMesh.visible = pheePopActive;
    if (pheePopActive) {
      const zf = Math.floor(this.animClock * 10) % 4;
      const pm = this.pheePopMesh.material as THREE.MeshStandardMaterial;
      pm.map = this.frames.get('phee_pop')![zf];
      pm.emissive.set(pheePopStunned ? '#991b1b' : '#2a0404');
      this.pheePopMesh.position.set(pheePopX, 0.98, 0.55);
      this.pheePopMesh.scale.x = playerX >= pheePopX ? 1 : -1;
      this.pheePopLight.position.set(pheePopX, 1.25, 0.7);
      this.pheePopLight.intensity = 5.2 + Math.sin(this.animClock * 14) * 1.6;
    } else {
      this.pheePopLight.intensity = 0;
    }

    // Camera follow + shake
    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      sx = (Math.random() - 0.5) * 0.26;
      sy = (Math.random() - 0.5) * 0.22;
    }
    this.camera.position.x += (playerX + facing * 1.15 - this.camera.position.x) * Math.min(1, dt * 6);
    this.camera.lookAt(this.camera.position.x + sx, 1.45 + sy, -0.8);
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.renderer.dispose();
  }
}
