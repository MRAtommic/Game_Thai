import * as THREE from 'three';
import { Ch5CharacterKind, createCh5CharacterTexture } from '../art/Chapter5Sprites';
import { Ch5RoomId } from '../data/chapter5Data';
import { TimePeriod, WeatherType } from '../types';
import { getQualityPreset } from '../ui/SettingsMenu';
import { build25DStreetTree } from './NatureModels';

export const CH5_MIN_X = -116.0;
export const CH5_MAX_X = 132.0;

function makeSignTexture(bg: string, border: string, textCol: string, line1: string, line2?: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 84);
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 76);
  ctx.fillStyle = textCol;
  ctx.font = 'bold 21px "IBM Plex Sans Thai", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 128, line2 ? 28 : 42);
  if (line2) {
    ctx.font = '14px "IBM Plex Sans Thai", sans-serif';
    ctx.fillText(line2, 128, 58);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class NorthernWorld {
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;

  private outdoorGroup = new THREE.Group();
  private roomGroups = new Map<Exclude<Ch5RoomId, 'outside'>, THREE.Group>();

  private playerSprite!: THREE.Sprite;
  private palanquinSprite!: THREE.Sprite;
  private palanquinGlow!: THREE.PointLight;
  private jaoNangSprite!: THREE.Sprite;
  private npcSprites = new Map<string, { sprite: THREE.Sprite; kind: Ch5CharacterKind }>();
  private charFrames = new Map<Ch5CharacterKind, THREE.CanvasTexture[]>();

  private flashlight!: THREE.SpotLight;
  private flashTarget = new THREE.Object3D();
  private playerFillLight!: THREE.PointLight;
  private ambientLight!: THREE.AmbientLight;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;

  private sunMesh!: THREE.Mesh;
  private moonMesh!: THREE.Mesh;
  private cloudGroup = new THREE.Group();
  private starsPoints!: THREE.Points;
  private rainPoints!: THREE.Points;
  private fogMistGroup = new THREE.Group();
  private rothDaengMesh!: THREE.Group;
  private rothDaengX = -75;
  private rothDaengDir = 1;
  private bikeMesh!: THREE.Group;

  private zoomMode: 'ใกล้' | 'พอดี' | 'กว้าง' =
    (localStorage.getItem('reuan_chan_camera_zoom') as 'ใกล้' | 'พอดี' | 'กว้าง') || 'พอดี';
  private zoomFactor = 1.0;
  private isTouch = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  private smoothCamX = -104;
  private animClock = 0;

  private onZoomHandler = (e: Event) => {
    const z = (e as CustomEvent).detail;
    if (z === 'ใกล้' || z === 'พอดี' || z === 'กว้าง') this.zoomMode = z;
  };
  private onQualityHandler = () => this.applyQuality();
  private onResizeHandler = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.applyQuality();
  };

  constructor(private canvas: HTMLCanvasElement) {
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 260);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.scene.background = new THREE.Color(0x0c1324);
    this.scene.fog = new THREE.FogExp2(0x101827, 0.014);

    this.buildLightsAndSky();
    this.loadCharacterTextures();
    this.buildOutdoorLannaWorld();
    this.buildInteriorRooms();
    this.buildRainAndMist();

    this.scene.add(this.outdoorGroup);
    this.applyQuality();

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
      'palanquin_ghost',
      'jao_nang',
    ];
    kinds.forEach((k) => {
      this.charFrames.set(k, [0, 1, 2, 3].map((f) => createCh5CharacterTexture(k, f)));
    });
  }

  private buildLightsAndSky(): void {
    this.ambientLight = new THREE.AmbientLight(0xcbd5e1, 0.72);
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.65);
    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.sunLight.position.set(18, 28, 16);
    this.scene.add(this.ambientLight, this.hemiLight, this.sunLight);

    this.flashlight = new THREE.SpotLight(0xfff7d6, 0, 28, Math.PI / 5.2, 0.45, 1.15);
    this.flashlight.position.set(0, 1.5, 1.0);
    this.scene.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    this.playerFillLight = new THREE.PointLight(0xfde68a, 0.55, 8.5);
    this.scene.add(this.playerFillLight);

    // Sun & Moon
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    this.scene.add(this.sunMesh, this.moonMesh);

    // Misty northern clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 16; i++) {
      const grp = new THREE.Group();
      const baseX = -115 + i * 17;
      for (let b = 0; b < 3; b++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.9 + b * 0.45, 10, 8), cloudMat);
        puff.position.set(b * 1.9 - 1.8, b === 1 ? 0.6 : 0, 0);
        puff.scale.set(1.5, 0.65, 0.75);
        grp.add(puff);
      }
      grp.position.set(baseX, 17 + (i % 3) * 2.2, -32);
      this.cloudGroup.add(grp);
    }
    this.scene.add(this.cloudGroup);

    // Stars
    const starPos = new Float32Array(320 * 3);
    for (let i = 0; i < 320; i++) {
      starPos[i * 3] = -140 + Math.random() * 290;
      starPos[i * 3 + 1] = 10 + Math.random() * 26;
      starPos[i * 3 + 2] = -36 - Math.random() * 20;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starsPoints = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.25, transparent: true, opacity: 0.75 }));
    this.scene.add(this.starsPoints);
  }

  private buildRainAndMist(): void {
    const rainPos = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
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

    // Floating night mist over Ang Kaew & Red Bridge
    const mistMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.14, depthWrite: false });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 8), mistMat);
      m.scale.set(2.5, 0.32, 1.1);
      m.position.set(-22 + i * 5.2, 0.35, -1.6 + (i % 2) * 1.4);
      this.fogMistGroup.add(m);
    }
    this.outdoorGroup.add(this.fogMistGroup);
  }

  private buildOutdoorLannaWorld(): void {
    // 1. Doi Suthep Mountain Ridge Silhouette backdrop
    const mtMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95 });
    const mtFarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.98 });
    for (let i = 0; i < 9; i++) {
      const h = 16 + (i % 3) * 6;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(28 + (i % 2) * 8, h, 6), i % 2 === 0 ? mtMat : mtFarMat);
      cone.position.set(-125 + i * 32, h * 0.45, -34 - (i % 2) * 8);
      this.outdoorGroup.add(cone);
    }
    // Tiny glowing golden chedi dot high on Doi Suthep
    const doiLight = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    doiLight.position.set(18, 16.2, -31);
    this.outdoorGroup.add(doiLight);

    // 2. Northern Soil / Forest Ground & Campus Road
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(310, 38),
      new THREE.MeshStandardMaterial({ color: 0x243b24, roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.outdoorGroup.add(ground);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(290, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(5, 0.01, 0.6);
    road.receiveShadow = true;
    this.outdoorGroup.add(road);

    // 3. Ang Kaew Reservoir (อ่างแก้ว มช. -18 to +34) & Red Bridge (สะพานแดง)
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 15),
      new THREE.MeshStandardMaterial({ color: 0x0f4c5c, roughness: 0.18, metalness: 0.42 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(8, 0.03, -8.8);
    this.outdoorGroup.add(water);

    // Stream flowing under the Red Bridge at x = 6
    const stream = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 14),
      new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.2 })
    );
    stream.rotation.x = -Math.PI / 2;
    stream.position.set(6, 0.02, 0.8);
    this.outdoorGroup.add(stream);

    // Iconic Red Bridge (สะพานแดง) spanning x = -1 .. +13
    const bridgeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 0.35, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 })
    );
    bridgeDeck.position.set(6, 0.25, 0.5);
    this.outdoorGroup.add(bridgeDeck);
    for (let rx = -0.5; rx <= 12.5; rx += 2.6) {
      const postF = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.3, 0.24), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
      postF.position.set(rx, 0.9, 2.5);
      const postB = postF.clone();
      postB.position.z = -1.5;
      this.outdoorGroup.add(postF, postB);
    }
    const railF = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.18, 0.18), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    railF.position.set(6, 1.45, 2.5);
    const railB = railF.clone();
    railB.position.z = -1.5;
    this.outdoorGroup.add(railF, railB);
    this.addSignBoard(6, 2.6, -1.7, '#7f1d1d', '#fca5a5', '#fef2f2', 'สะพานแดงอ่างแก้ว', 'เขตตำนานคืนเข้าพรรษา');

    // 4. Kad Mua Night Market & CMU Dorm Building (-112 .. -72)
    this.buildDormBuilding(-104);
    this.buildKadMuaMarket(-84);

    // 5. Clock Roundabout & Sala Tham White-Gold Pavilion (-56 .. -36)
    this.buildSalaTham(-44);

    // 6. Chiang Mai Red Songthaew (รถแดงเชียงใหม่) at -66 (plus moving twin!)
    this.rothDaengMesh = this.buildRedSongthaew();
    this.rothDaengMesh.position.set(this.rothDaengX, 0, -2.5);
    this.outdoorGroup.add(this.rothDaengMesh);
    const parkedRedTruck = this.buildRedSongthaew();
    parkedRedTruck.position.set(-70, 0, -3.5);
    this.outdoorGroup.add(parkedRedTruck);
    this.addSignBoard(-70, 2.5, -2.2, '#7f1d1d', '#fde047', '#fef3c7', 'ท่ารถแดง มช.', 'นั่งข้ามจุดได้ฟรี');

    // 7. Lanna Campus History Museum (+44) & Brick Archway ประตูโขง (+68)
    this.buildLannaMuseum(46);
    this.buildLannaArchway(70);

    // 8. Koom Palace (คุ้มหลวงเจ้านางเรือนกาแล +94) & Wat Chedi (+118) & Bodhi Burial Mound (+128)
    this.buildKoomPalace(94);
    this.buildWatChedi(118);
    this.buildBodhiMound(128);

    // 9. Northern Lanterns (โคมล้านนา) + Trees along the entire campus road
    const treeMat = [-110, -64, -30, -14, 24, 58, 79, 108];
    treeMat.forEach((tx, idx) => {
      const t = build25DStreetTree({ scale: 1 + (idx % 2) * 0.25 });
      t.position.set(tx, 0, -4.8 - (idx % 2) * 1.4);
      this.outdoorGroup.add(t);
    });

    [-92, -50, -18, 18, 52, 84, 112].forEach((lx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 8), new THREE.MeshStandardMaterial({ color: 0x3f2e21 }));
      post.position.set(lx, 1.8, -2.2);
      const lantern = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.22, 0.72, 6),
        new THREE.MeshBasicMaterial({ color: 0xfde047 })
      );
      lantern.position.set(lx, 3.25, -1.9);
      this.outdoorGroup.add(post, lantern);
    });

    // 10. Parked bicycle near dorm (-98)
    this.bikeMesh = this.buildBicycleProp();
    this.bikeMesh.position.set(-98, 0, -1.3);
    this.outdoorGroup.add(this.bikeMesh);

    // 11. Characters & Ghosts
    this.playerSprite = this.makeCharSprite('nuea', -104, 1.48);
    this.outdoorGroup.add(this.playerSprite);

    this.addNpcSprite('mae_ka', 'mae_ka_kad', -84, 1.42, -1.8);
    this.addNpcSprite('ploy', 'senior_ploy', -60, 1.42, -1.5);
    this.addNpcSprite('nan', 'nan_guard', 38, 1.44, -1.7);
    this.addNpcSprite('monk', 'monk_lanna', 117, 1.46, -1.8);

    // Red Palanquin Ghost Procession (ขบวนผีเสลี่ยง / ขบวนแดง)
    this.palanquinSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.charFrames.get('palanquin_ghost')![0], transparent: true })
    );
    this.palanquinSprite.scale.set(2.95, 2.85, 1);
    this.palanquinSprite.position.set(6, 1.55, -0.6);
    this.palanquinSprite.visible = false;
    this.palanquinGlow = new THREE.PointLight(0xef4444, 0, 14);
    this.palanquinGlow.position.set(6, 1.8, 0.5);
    this.outdoorGroup.add(this.palanquinSprite, this.palanquinGlow);

    // Jao Nang spirit silhouette for climax
    this.jaoNangSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.charFrames.get('jao_nang')![0], transparent: true })
    );
    this.jaoNangSprite.scale.set(1.75, 2.65, 1);
    this.jaoNangSprite.position.set(128, 1.45, -1.3);
    this.jaoNangSprite.visible = false;
    this.outdoorGroup.add(this.jaoNangSprite);
  }

  private addSignBoard(
    x: number,
    y: number,
    z: number,
    bg: string,
    border: string,
    textCol: string,
    l1: string,
    l2?: string
  ): void {
    const tex = makeSignTexture(bg, border, textCol, l1, l2);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.05),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    sign.position.set(x, y, z);
    this.outdoorGroup.add(sign);
  }

  private buildDormBuilding(cx: number): void {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(12, 6.2, 5.2),
      new THREE.MeshStandardMaterial({ color: 0xe2d8c5, roughness: 0.8 })
    );
    wall.position.set(cx, 3.1, -6.5);
    wall.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(8.8, 2.4, 4),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(cx, 7.3, -6.5);
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 2.6, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x451a03 })
    );
    door.position.set(cx, 1.3, -3.85);
    this.outdoorGroup.add(wall, roof, door);
    this.addSignBoard(cx, 3.2, -3.7, '#1e293b', '#e0a94c', '#fef3c7', 'หอพักนักศึกษา มช.', 'ห้อง 108 [E] เข้าพัก');
  }

  private buildKadMuaMarket(cx: number): void {
    const stall = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 2.6, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
    );
    stall.position.set(cx, 1.3, -5.2);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(8.0, 0.25, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 })
    );
    awning.rotation.x = 0.2;
    awning.position.set(cx, 2.9, -4.6);
    this.outdoorGroup.add(stall, awning);
    this.addSignBoard(cx, 3.6, -3.1, '#451a03', '#f59e0b', '#fef3c7', 'กาดหมั้วคัวแลง', 'ข้าวซอย • ไส้อั่ว • ยาดม');
  }

  private buildSalaTham(cx: number): void {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 0.7, 6.2),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
    );
    base.position.set(cx, 0.35, -6.4);
    const hall = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 4.4, 4.8),
      new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.7 })
    );
    hall.position.set(cx, 2.8, -6.4);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(8.2, 3.2, 4),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.65 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(cx, 6.5, -6.4);
    this.outdoorGroup.add(base, hall, roof);
    this.addSignBoard(cx, 3.3, -3.7, '#1e293b', '#facc15', '#fef3c7', 'ศาลาธรรม มช.', 'จุดหลบภัยศักดิ์สิทธิ์');
  }

  private buildLannaMuseum(cx: number): void {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, 4.6, 4.8),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8 })
    );
    body.position.set(cx, 2.3, -6.2);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(7.6, 2.6, 4),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.7 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(cx, 5.8, -6.2);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x291509 }));
    door.position.set(cx, 1.3, -3.75);
    this.outdoorGroup.add(body, roof, door);
    this.addSignBoard(cx, 3.2, -3.6, '#271a12', '#d97706', '#fef3c7', 'หอจดหมายเหตุล้านนา', 'กด [E] เข้าชมคลังเอกสาร');
  }

  private buildLannaArchway(cx: number): void {
    const colMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 });
    const leftP = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.6), colMat);
    leftP.position.set(cx - 2.2, 2.2, -0.4);
    const rightP = leftP.clone();
    rightP.position.x = cx + 2.2;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.8, 2.4, 4), new THREE.MeshStandardMaterial({ color: 0x5c2410 }));
    cap.rotation.y = Math.PI / 4;
    cap.position.set(cx, 5.4, -0.4);
    this.outdoorGroup.add(leftP, rightP, cap);
    this.addSignBoard(cx, 4.2, 0.55, '#450a0a', '#facc15', '#fef3c7', 'ประตูโขงคุ้มหลวง', 'เขตโบราณสถานต้องห้ามหลัง 20:00');
  }

  private buildKoomPalace(cx: number): void {
    // Authentic Lanna Koom Reuan Kalae (คุ้มเรือนกาแล) with crossed V-horns on gable!
    const stilts = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.5, 5.6), new THREE.MeshStandardMaterial({ color: 0x3b2314 }));
    stilts.position.set(cx, 0.75, -6.6);
    const body = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.0, 5.2), new THREE.MeshStandardMaterial({ color: 0x5c2d16, roughness: 0.8 }));
    body.position.set(cx, 3.5, -6.6);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.8, 3.0, 4), new THREE.MeshStandardMaterial({ color: 0x2b170b }));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(cx, 7.0, -6.6);
    // Kalae crossed wooden roof horns (กาแล)
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 });
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.9, 0.22), hornMat);
    h1.position.set(cx - 0.35, 8.3, -6.6);
    h1.rotation.z = -0.48;
    const h2 = h1.clone();
    h2.position.x = cx + 0.35;
    h2.rotation.z = 0.48;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.7, 0.25), new THREE.MeshStandardMaterial({ color: 0x7f1d1d }));
    door.position.set(cx, 2.8, -3.9);
    this.outdoorGroup.add(stilts, body, roof, h1, h2, door);
    this.addSignBoard(cx, 3.4, -3.6, '#450a0a', '#eab308', '#fef3c7', 'คุ้มหลวงเจ้านางบัวคำ', 'กด [E] ไขกุญแจเข้าคุ้มเก่า');
  }

  private buildWatChedi(cx: number): void {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.65 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.4, 6.2), whiteMat);
    base.position.set(cx, 0.7, -7.2);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, 3.6, 12), goldMat);
    bell.position.set(cx, 3.2, -7.2);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3.4, 12), goldMat);
    spire.position.set(cx, 6.6, -7.2);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 4.4), whiteMat);
    hall.position.set(cx - 4.8, 1.9, -6.4);
    const hRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.4, 4), new THREE.MeshStandardMaterial({ color: 0x991b1b }));
    hRoof.rotation.y = Math.PI / 4;
    hRoof.position.set(cx - 4.8, 5.0, -6.4);
    this.outdoorGroup.add(base, bell, spire, hall, hRoof);
    this.addSignBoard(cx - 4.8, 2.9, -3.9, '#1e293b', '#facc15', '#fef3c7', 'วัดพระธาตุเชิงดอย', 'กด [E] เข้ากราบพระครูบา');
  }

  private buildBodhiMound(cx: number): void {
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.8, 1.0, 12),
      new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.95 })
    );
    mound.position.set(cx, 0.5, -4.4);
    const tree = build25DStreetTree({ scale: 1.55 });
    tree.position.set(cx, 0.7, -5.2);
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.65, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    lantern.position.set(cx, 2.6, -4.0);
    this.outdoorGroup.add(mound, tree, lantern);
    this.addSignBoard(cx, 2.0, -2.5, '#1c1917', '#ef4444', '#fecaca', 'เนินดินต้นโพธิ์โบราณ', 'จุดฝังร่วมขบวนเสลี่ยง');
  }

  private buildRedSongthaew(): THREE.Group {
    const g = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.35, 1.85), redMat);
    body.position.set(0, 0.95, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.95, 1.75), roofMat);
    roof.position.set(-0.6, 1.95, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.05, 1.7), redMat);
    cab.position.set(1.4, 1.55, 0);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827 });
    [
      [-1.3, 0.36, 0.92],
      [1.3, 0.36, 0.92],
      [-1.3, 0.36, -0.92],
      [1.3, 0.36, -0.92],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, wy, wz);
      g.add(w);
    });
    g.add(body, roof, cab);
    return g;
  }

  private buildBicycleProp(): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.5 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
    const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 8, 16), wheelMat);
    w1.position.set(-0.55, 0.4, 0);
    const w2 = w1.clone();
    w2.position.x = 0.55;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.08), mat);
    frame.position.set(0, 0.72, 0);
    g.add(w1, w2, frame);
    return g;
  }

  private buildInteriorRooms(): void {
    const specs: Array<{ id: Exclude<Ch5RoomId, 'outside'>; wallCol: number; floorCol: number; lightCol: number; title: string }> = [
      { id: 'dorm_room', wallCol: 0x334155, floorCol: 0x5c3a21, lightCol: 0xfef3c7, title: 'หอพัก มช. ห้อง 108' },
      { id: 'lanna_museum', wallCol: 0x451a03, floorCol: 0x291509, lightCol: 0xfde68a, title: 'หอจดหมายเหตุล้านนา' },
      { id: 'koom_palace', wallCol: 0x3b0d0c, floorCol: 0x2b130a, lightCol: 0xfca5a5, title: 'คุ้มหลวงเจ้านางบัวคำ' },
      { id: 'wat_chedi', wallCol: 0x7c2d12, floorCol: 0x92400e, lightCol: 0xfef08a, title: 'พระวิหารวัดเชิงดอย' },
    ];
    specs.forEach((sp) => {
      const grp = new THREE.Group();
      grp.visible = false;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), new THREE.MeshStandardMaterial({ color: sp.floorCol, roughness: 0.85 }));
      floor.rotation.x = -Math.PI / 2;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 0.4), new THREE.MeshStandardMaterial({ color: sp.wallCol, roughness: 0.8 }));
      wall.position.set(0, 2.6, -3.5);
      const roomLight = new THREE.PointLight(sp.lightCol, 2.2, 22);
      roomLight.position.set(0, 4.0, 0.5);
      const doorSign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 0.9),
        new THREE.MeshBasicMaterial({ map: makeSignTexture('#1e293b', '#e0a94c', '#fef3c7', sp.title, 'เดินซ้ายสุดเพื่อออก') })
      );
      doorSign.position.set(-5.2, 2.4, -3.2);
      grp.add(floor, wall, roomLight, doorSign);
      this.roomGroups.set(sp.id, grp);
      this.scene.add(grp);
    });
  }

  private makeCharSprite(kind: Ch5CharacterKind, x: number, y: number): THREE.Sprite {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.charFrames.get(kind)![0], transparent: true })
    );
    sp.scale.set(1.7, 2.55, 1);
    sp.position.set(x, y, 0.4);
    return sp;
  }

  private addNpcSprite(id: string, kind: Ch5CharacterKind, x: number, y: number, z: number): void {
    const sp = this.makeCharSprite(kind, x, y);
    sp.position.z = z;
    this.npcSprites.set(id, { sprite: sp, kind });
    this.outdoorGroup.add(sp);
  }

  public setZoomFactor(factor: number): void {
    this.zoomFactor = Math.max(0.7, Math.min(1.6, factor));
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
    hideBikeProp: boolean
  ): void {
    this.animClock += dt;

    // Room visibility
    const isOut = currentRoom === 'outside';
    this.outdoorGroup.visible = isOut;
    this.roomGroups.forEach((g, id) => {
      g.visible = id === currentRoom;
      if (g.visible && !g.children.includes(this.playerSprite)) {
        g.add(this.playerSprite);
      }
    });
    if (isOut && !this.outdoorGroup.children.includes(this.playerSprite)) {
      this.outdoorGroup.add(this.playerSprite);
    }

    // Player animation
    const frame = moving ? Math.floor(this.animClock * 7.5) % 4 : 0;
    const pMat = this.playerSprite.material as THREE.SpriteMaterial;
    pMat.map = this.charFrames.get('nuea')![frame];
    this.playerSprite.scale.x = facing > 0 ? 1.7 : -1.7;
    this.playerSprite.position.set(playerX, 1.48, 0.45);

    this.npcSprites.forEach(({ sprite }) => {
      sprite.scale.x = playerX >= sprite.position.x ? 1.7 : -1.7;
    });

    // Move Red Songthaew smoothly along the campus road
    this.rothDaengX += this.rothDaengDir * 5.2 * dt;
    if (this.rothDaengX > 42) this.rothDaengDir = -1;
    else if (this.rothDaengX < -92) this.rothDaengDir = 1;
    this.rothDaengMesh.position.x = this.rothDaengX;
    this.rothDaengMesh.rotation.y = this.rothDaengDir > 0 ? 0 : Math.PI;
    this.bikeMesh.visible = !hideBikeProp;

    // Update Red Palanquin Procession (ขบวนแดง)
    this.palanquinSprite.visible = isOut && showPalanquin;
    if (this.palanquinSprite.visible) {
      const pFrame = Math.floor(this.animClock * 5) % 4;
      (this.palanquinSprite.material as THREE.SpriteMaterial).map = this.charFrames.get('palanquin_ghost')![pFrame];
      this.palanquinSprite.position.x = palanquinX;
      this.palanquinSprite.scale.x = palanquinX > playerX ? -2.95 : 2.95;
      this.palanquinGlow.position.set(palanquinX, 1.85, 0.5);
      this.palanquinGlow.intensity = 3.2 + Math.sin(this.animClock * 8) * 0.9;
    } else {
      this.palanquinGlow.intensity = 0;
    }

    this.jaoNangSprite.visible = isOut && showJaoNang;
    if (this.jaoNangSprite.visible) {
      this.jaoNangSprite.position.y = 1.45 + Math.sin(this.animClock * 2.6) * 0.1;
    }

    // Mist drift
    this.fogMistGroup.children.forEach((m, idx) => {
      m.position.x = -24 + ((idx * 5.2 + this.animClock * 0.65) % 62);
    });

    // Sky & lighting cycle
    const h = (gameMinutes % 1440) / 60;
    const period = this.getTimePeriod(gameMinutes);
    let skyHex = 0x5b8ec9;
    let ambInt = 0.85;
    let sunInt = 1.4;
    if (!isOut) {
      skyHex = 0x0b0f19;
      ambInt = 0.72;
      sunInt = 0.35;
    } else if (period === 'night') {
      skyHex = 0x090d1a;
      ambInt = this.isTouch ? 0.44 : 0.34;
      sunInt = 0.28;
    } else if (period === 'evening') {
      skyHex = 0x6b3b4e;
      ambInt = 0.65;
      sunInt = 0.95;
    } else if (period === 'dawn') {
      skyHex = 0x8b6f9b;
      ambInt = 0.62;
      sunInt = 0.85;
    }
    if (weather === 'rain' || weather === 'storm') {
      ambInt *= 0.82;
    }
    this.scene.background = new THREE.Color(skyHex);
    (this.scene.fog as THREE.FogExp2).color.setHex(skyHex);
    (this.scene.fog as THREE.FogExp2).density = isOut ? (period === 'night' ? 0.021 : 0.011) : 0.008;
    this.ambientLight.intensity = ambInt;
    this.sunLight.intensity = sunInt;

    this.sunMesh.visible = isOut && h >= 6 && h <= 18.2;
    this.moonMesh.visible = isOut && (h > 18.2 || h < 6);
    this.starsPoints.visible = isOut && period === 'night';
    this.cloudGroup.visible = isOut;
    if (this.sunMesh.visible) {
      const ang = ((h - 6) / 12) * Math.PI;
      this.sunMesh.position.set(playerX + Math.cos(ang) * 28, 8 + Math.sin(ang) * 18, -42);
    }
    if (this.moonMesh.visible) {
      this.moonMesh.position.set(playerX - 12, 20, -40);
    }

    // Rain particles
    this.rainPoints.visible = isOut && (weather === 'rain' || weather === 'storm');
    if (this.rainPoints.visible) {
      this.rainPoints.position.x = playerX;
      const arr = (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * 15;
        if (arr[i + 1] < 0) arr[i + 1] = 14;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Flashlight & fill light
    this.flashlight.position.set(playerX, 1.55, 0.85);
    this.flashTarget.position.set(playerX + facing * 8.5, 0.9, 0.3);
    this.flashlight.intensity = flashlightOn ? 5.2 : 0;
    this.playerFillLight.position.set(playerX, 2.2, 2.2);

    // Camera follow with zoom preset
    this.smoothCamX += (playerX - this.smoothCamX) * Math.min(1, dt * 8);
    const baseZ = this.zoomMode === 'ใกล้' ? 7.8 : this.zoomMode === 'กว้าง' ? 13.4 : 10.6;
    const zDist = baseZ / this.zoomFactor;
    const camY = this.zoomMode === 'ใกล้' ? 2.85 : this.zoomMode === 'กว้าง' ? 4.2 : 3.45;
    this.camera.position.set(this.smoothCamX, camY, isOut ? zDist : 8.4 / this.zoomFactor);
    this.camera.lookAt(this.smoothCamX, 1.85, -0.8);

    this.renderer.render(this.scene, this.camera);
  }

  public destroy(): void {
    window.removeEventListener('resize', this.onResizeHandler);
    window.removeEventListener('reuan-zoom-changed', this.onZoomHandler);
    window.removeEventListener('reuan-quality-changed', this.onQualityHandler);
    this.charFrames.forEach((arr) => arr.forEach((t) => t.dispose()));
    this.renderer.dispose();
  }
}
