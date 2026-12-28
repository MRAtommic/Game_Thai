import * as THREE from 'three';
import { getQualityPreset } from '../ui/SettingsMenu';
import { TimePeriod, WeatherType } from '../types';
import { animateHuman3DRig, Human3DRig } from '../world/Character3DRig';
import { PostBloomRenderer } from '../world/PostBloom';
import { attachWebGLContextGuards, disposeObject3DTree } from '../world/WorldPolish';
import { buildDorm3DBuilding, Building3DRefs, DORM3D_FLOOR_H } from './Dorm3DBuilding';
import {
  animatePrim3DRig,
  create3DPlayerRig,
  create3DPrimRig,
  create3DTomRig,
  create3DUncleRig,
  Player3DRig,
  Prim3DRig,
} from './Dorm3DCharacters';
import { buildDorm3DDistrict, District3DRefs } from './Dorm3DDistrict';
import {
  createDorm3DInstancedFoliage,
  createDorm3DLampsAndPowerLines,
  createDorm3DNoiseHorizon,
  createDorm3DVolumetricsAndParticles,
  Dorm3DAtmosphereRefs,
  Dorm3DLampFXRefs,
} from './Dorm3DFX';
import { buildDorm3DExterior, Exterior3DRefs } from './Dorm3DExterior';
import { animateDorm3DLife, buildDorm3DLife, Dorm3DLifeRefs } from './Dorm3DLife';
import { createLightHaloSprite, Dorm3DLightPool } from './Dorm3DLightPool';
import { buildDorm3DRooms, Rooms3DRefs } from './Dorm3DRooms';
import { WorldCollider3D } from './WorldCollider3D';

export class Dorm3DWorld {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public collider: WorldCollider3D;

  private lightPool: Dorm3DLightPool;
  private building: Building3DRefs;
  private rooms: Rooms3DRefs;
  private exterior: Exterior3DRefs;
  private district: District3DRefs;
  private life: Dorm3DLifeRefs;
  private lampFX: Dorm3DLampFXRefs;
  private atmosphereFX: Dorm3DAtmosphereRefs;

  private hemiLight: THREE.HemisphereLight;
  private sunMoonLight: THREE.DirectionalLight;
  private lightningLight: THREE.DirectionalLight;
  private skyDomeMat: THREE.MeshBasicMaterial;
  private skyDomeMesh: THREE.Mesh;
  private moonGroup: THREE.Group;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashlightFill: THREE.PointLight;
  private flashlightBeam: THREE.Mesh;

  private playerRig: Player3DRig;
  private uncleRig: Human3DRig;
  private tomRig: Human3DRig;
  private primRig: Prim3DRig;

  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainCount = 520;

  private postBloom?: PostBloomRenderer;
  private cleanupContextGuards?: () => void;
  private thunderCb?: () => void;

  private animClock = 0;
  private lightningTimer = 8;
  private lightningDecay = 0;
  private raycaster = new THREE.Raycaster();
  private skyColor = new THREE.Color('#080c18');
  private sunColor = new THREE.Color('#9ab4ff');
  private tmpColor = new THREE.Color();
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1222');
    this.scene.fog = new THREE.FogExp2('#0c1222', 0.011);

    this.camera = new THREE.PerspectiveCamera(
      68,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.08,
      180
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

    this.postBloom = new PostBloomRenderer(this.renderer, this.scene, this.camera, 0.16, 0.3, 0.95, 'ch1');
    this.cleanupContextGuards = attachWebGLContextGuards(canvas, () => {
      this.applyGraphicsQuality();
      this.renderer.compile(this.scene, this.camera);
    });
    window.addEventListener('reuan-quality-changed', this.applyGraphicsQuality);

    this.hemiLight = new THREE.HemisphereLight('#7894c4', '#262c38', 0.58);
    this.scene.add(this.hemiLight);

    this.sunMoonLight = new THREE.DirectionalLight('#9ab4ff', 0.55);
    this.sunMoonLight.position.set(14, 24, 22);
    this.sunMoonLight.castShadow = qp.shadows;
    this.sunMoonLight.shadow.mapSize.set(qp.shadowSize, qp.shadowSize);
    this.sunMoonLight.shadow.camera.near = 2;
    this.sunMoonLight.shadow.camera.far = 65;
    this.sunMoonLight.shadow.camera.left = -24;
    this.sunMoonLight.shadow.camera.right = 24;
    this.sunMoonLight.shadow.camera.top = 24;
    this.sunMoonLight.shadow.camera.bottom = -8;
    this.sunMoonLight.shadow.bias = -0.0018;
    this.sunMoonLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunMoonLight);
    this.scene.add(this.sunMoonLight.target);

    this.lightningLight = new THREE.DirectionalLight('#cfe2ff', 0);
    this.lightningLight.position.set(-10, 22, 18);
    this.scene.add(this.lightningLight);

    // 360-degree Atmospheric Bangkok Night/Dusk Sky Dome + Glowing Moon & Halo
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 512;
    skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d')!;
    const skyGrad = sctx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0.0, '#091024');
    skyGrad.addColorStop(0.36, '#15223d');
    skyGrad.addColorStop(0.56, '#2b3650');
    skyGrad.addColorStop(0.68, '#4a3d46'); // subtle Bangkok sodium horizon glow
    skyGrad.addColorStop(0.82, '#181e2c');
    skyGrad.addColorStop(1.0, '#0c101a');
    sctx.fillStyle = skyGrad;
    sctx.fillRect(0, 0, 512, 256);
    // Faint drifting night cloud bands
    for (let ci = 0; ci < 22; ci++) {
      const cx = ((ci * 73) % 512);
      const cy = 62 + ((ci * 31) % 74);
      const cg = sctx.createRadialGradient(cx, cy, 4, cx, cy, 44 + (ci % 4) * 16);
      cg.addColorStop(0, 'rgba(170, 192, 224, 0.14)');
      cg.addColorStop(1, 'rgba(170, 192, 224, 0)');
      sctx.fillStyle = cg;
      sctx.beginPath();
      sctx.ellipse(cx, cy, 62, 16, 0, 0, Math.PI * 2);
      sctx.fill();
    }
    // Crisp subtle starfield in upper sky
    for (let si = 0; si < 90; si++) {
      const sx = (si * 97 + 19) % 512;
      const sy = 10 + ((si * 43) % 92);
      const a = 0.25 + ((si % 5) * 0.12);
      sctx.fillStyle = `rgba(235, 242, 255, ${a.toFixed(2)})`;
      sctx.fillRect(sx, sy, si % 4 === 0 ? 2 : 1.2, si % 4 === 0 ? 2 : 1.2);
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.skyDomeMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false });
    this.skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(165, 28, 18), this.skyDomeMat);
    this.scene.add(this.skyDomeMesh);

    this.moonGroup = new THREE.Group();
    const moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 16, 14),
      new THREE.MeshBasicMaterial({ color: '#f3ebd0', fog: false })
    );
    const moonHalo = createLightHaloSprite('#cfdcf5', 34, 0.42);
    moonHalo.material.fog = false;
    this.moonGroup.add(moonDisc, moonHalo);
    this.moonGroup.position.set(-48, 66, -110);
    this.scene.add(this.moonGroup);

    // Player 3D Flashlight with shadow casting & 3D volumetric cone
    this.flashlight = new THREE.SpotLight('#fff0cc', 0, 28, Math.PI / 4.4, 0.68, 1.25);
    this.flashlight.castShadow = qp.shadows;
    this.flashlight.shadow.mapSize.set(qp.quality === 'high' ? 1024 : 512, qp.quality === 'high' ? 1024 : 512);
    this.flashlight.shadow.camera.near = 0.25;
    this.flashlight.shadow.camera.far = 28;
    this.flashlight.shadow.bias = -0.001;
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightFill = new THREE.PointLight('#ffe8c2', 1.4, 8.5, 1.35);
    this.scene.add(this.flashlight, this.flashlightTarget, this.flashlightFill);
    this.flashlight.target = this.flashlightTarget;

    const beamGeo = new THREE.ConeGeometry(0.58, 3.4, 18, 1, true);
    beamGeo.translate(0, -1.7, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.flashlightBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: '#ffe9b8',
        transparent: true,
        opacity: 0.038,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.flashlightBeam.visible = false;
    this.scene.add(this.flashlightBeam);

    // Build 360-degree Dormitory Architecture, Walk-in Rooms, Exterior & LightPool
    this.collider = new WorldCollider3D();
    this.lightPool = new Dorm3DLightPool(this.scene, 8);
    this.building = buildDorm3DBuilding(this.scene, this.collider, this.lightPool);
    this.rooms = buildDorm3DRooms(this.scene, this.collider, this.lightPool);
    this.exterior = buildDorm3DExterior(this.scene, this.collider, this.lightPool);
    this.district = buildDorm3DDistrict(this.scene, this.collider, this.lightPool);
    this.life = buildDorm3DLife(this.scene);

    // Mount all 10 AAA Graphics FX Systems natively for Dorm 3D (NO fireflies, ZERO path grass!)
    this.scene.add(createDorm3DNoiseHorizon());
    this.scene.add(createDorm3DInstancedFoliage());
    this.lampFX = createDorm3DLampsAndPowerLines([
      -118.5, -104.5, -88.6, -72.5, -56.8, -46.4, -37.6, -31.2, -15.8, -4.8, 6.0, 17.5, 24.5, 34.5, 43.2,
    ]);
    this.scene.add(this.lampFX.group);
    this.atmosphereFX = createDorm3DVolumetricsAndParticles();
    this.scene.add(this.atmosphereFX.group);

    // Build 3D Player & Characters
    this.playerRig = create3DPlayerRig();
    this.scene.add(this.playerRig.human.root);
    this.scene.add(this.playerRig.firstPersonArm);

    this.uncleRig = create3DUncleRig();
    this.uncleRig.root.position.set(-7.1, 0, 7.6);
    this.uncleRig.root.rotation.y = -Math.PI * 0.5;
    this.uncleRig.root.traverse((ch: THREE.Object3D) => {
      ch.userData.interactId = 'uncle_chai';
    });
    this.scene.add(this.uncleRig.root);

    this.tomRig = create3DTomRig();
    this.tomRig.root.position.set(6.4, DORM3D_FLOOR_H * 2, 1.45);
    this.tomRig.root.rotation.y = Math.PI * 0.5;
    this.tomRig.root.traverse((ch: THREE.Object3D) => {
      ch.userData.interactId = 'room_204';
    });
    this.scene.add(this.tomRig.root);

    this.primRig = create3DPrimRig();
    this.primRig.root.visible = false;
    this.scene.add(this.primRig.root);

    // Outdoor Rain Particle System (only spawns outdoors so rain stays outside building!)
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      this.respawnRainDrop(i, Math.random() * 19);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: '#9ec2e8', transparent: true, opacity: 0 })
    );
    this.scene.add(this.rainLines);

    this.resize();
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {}
  }

  private respawnRainDrop(i: number, initialY?: number): void {
    let rx = -132 + Math.random() * 178;
    let rz = -12 + Math.random() * 36;
    // Push out of indoor dorm, 24-Seven, 24h Laundry & Police Kiosk footprints so rain only falls outdoors
    if (
      (rx > -14.2 && rx < 14.2 && rz > -5.6 && rz < 2.9) ||
      (rx > -55.8 && rx < -47.2 && rz > 2.2 && rz < 9.2) ||
      (rx > 24.0 && rx < 31.0 && rz > 2.4 && rz < 6.2) ||
      (rx > -107.0 && rx < -102.0 && rz > 2.8 && rz < 5.6)
    ) {
      rz = 10.5 + Math.random() * 11;
    }
    const ry = initialY ?? 17 + Math.random() * 3;
    const idx = i * 6;
    this.rainPositions[idx] = rx;
    this.rainPositions[idx + 1] = ry;
    this.rainPositions[idx + 2] = rz;
    this.rainPositions[idx + 3] = rx - 0.06;
    this.rainPositions[idx + 4] = ry - 0.45;
    this.rainPositions[idx + 5] = rz;
  }

  public onThunder(cb: () => void): void {
    this.thunderCb = cb;
  }

  public getTimePeriod(gameMinutes: number): TimePeriod {
    const h = gameMinutes / 60;
    if (h >= 5.5 && h < 7.5) return 'dawn';
    if (h >= 7.5 && h < 11.5) return 'morning';
    if (h >= 11.5 && h < 15.5) return 'noon';
    if (h >= 15.5 && h < 18.5) return 'evening';
    return 'night';
  }

  public toggleDoor(doorId: string): boolean {
    const rec = this.building.doors.get(doorId);
    if (!rec) return false;
    rec.isOpen = !rec.isOpen;
    rec.targetAngle = rec.isOpen ? rec.openAngle : 0;
    return rec.isOpen;
  }

  public setDoorOpen(doorId: string, open: boolean): void {
    const rec = this.building.doors.get(doorId);
    if (!rec) return;
    rec.isOpen = open;
    rec.targetAngle = open ? rec.openAngle : 0;
  }

  public isDoorOpen(doorId: string): boolean {
    return Boolean(this.building.doors.get(doorId)?.isOpen);
  }

  /**
   * Raycasts from screen center with a tight 5-point forgiveness cone so interacting
   * with doors, NPCs, and clues never requires pixel-hunting a 6px dot.
   */
  public raycastInteractable(playerPos: THREE.Vector3, maxBodyDist = 3.05): string | null {
    const camDist = this.camera.position.distanceTo(playerPos);
    const offsets: Array<[number, number]> = [
      [0, 0],
      [0.07, 0],
      [-0.07, 0],
      [0, 0.07],
      [0, -0.07],
    ];
    for (const [ox, oy] of offsets) {
      this.raycaster.setFromCamera(new THREE.Vector2(ox, oy), this.camera);
      this.raycaster.far = camDist + maxBodyDist + 1.2;

      const hits = this.raycaster.intersectObjects(this.scene.children, true);
      for (const hit of hits) {
        if (hit.object === this.playerRig.human.root || hit.object === this.playerRig.firstPersonArm || hit.object === this.skyDomeMesh) continue;
        let cur: THREE.Object3D | null = hit.object;
        let foundId: string | null = null;
        while (cur) {
          if (cur === this.playerRig.human.root || cur === this.playerRig.firstPersonArm || cur === this.skyDomeMesh) {
            foundId = null;
            break;
          }
          if (typeof cur.userData?.interactId === 'string') {
            foundId = cur.userData.interactId;
            break;
          }
          cur = cur.parent;
        }
        if (foundId) {
          const horizontalDist = Math.hypot(hit.point.x - playerPos.x, hit.point.z - playerPos.z);
          const verticalDist = Math.abs(hit.point.y - (playerPos.y + 1.0));
          if (horizontalDist <= maxBodyDist && verticalDist <= 2.4) {
            return foundId;
          }
          break;
        }
        const hitMat = (hit.object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        const isTrans = Array.isArray(hitMat) ? hitMat.some((m) => m.transparent) : Boolean(hitMat?.transparent);
        if (hit.distance > 0.35 && !isTrans) {
          break;
        }
      }
    }
    return null;
  }

  public triggerHorrorPulse(amount = 0.8): void {
    this.postBloom?.setHorrorPulse(amount);
  }

  public update(params: {
    dt: number;
    playerPos: THREE.Vector3;
    playerYaw: number;
    playerPitch: number;
    isFirstPerson: boolean;
    isMoving: boolean;
    isSprinting: boolean;
    isCrouching: boolean;
    flashlightOn: boolean;
    gameMinutes: number;
    weather: WeatherType;
    breakerTripped: boolean;
    unlockedFloor3: boolean;
    unlockedRoom304: boolean;
    offeredRedFanta: boolean;
    gotTools: boolean;
    gotCctvCard: boolean;
    gotPrimDiary: boolean;
    room204BoxUnlocked: boolean;
    showTom: boolean;
    showPrim: boolean;
    primChasing: boolean;
    primPos: THREE.Vector3;
    sanity: number;
    bathStallSlammed: boolean;
  }): void {
    const {
      dt,
      playerPos,
      playerYaw,
      playerPitch,
      isFirstPerson,
      isMoving,
      isSprinting,
      isCrouching,
      flashlightOn,
      gameMinutes,
      weather,
      breakerTripped,
      unlockedFloor3,
      unlockedRoom304,
      offeredRedFanta,
      gotTools,
      gotCctvCard,
      gotPrimDiary,
      room204BoxUnlocked,
      showTom,
      showPrim,
      primChasing,
      primPos,
      sanity,
      bathStallSlammed,
    } = params;

    this.animClock += dt;
    const playerFloor = Math.min(4, Math.max(0, Math.floor((playerPos.y + 0.5) / DORM3D_FLOOR_H)));

    // 1. Update Hinged Doors smoothly + toggle doorway colliders
    this.building.doors.forEach((rec) => {
      rec.curAngle = THREE.MathUtils.lerp(rec.curAngle, rec.targetAngle, 1 - Math.exp(-10 * dt));
      rec.pivot.rotation.y = rec.curAngle;
      this.collider.setBoxActive(rec.colliderId, Math.abs(rec.curAngle) < 0.72);
    });

    // 2. Sync Story Props & Gates
    this.building.floor3GateGroup.visible = !unlockedFloor3;
    this.collider.setBoxActive('floor3_gate_col', !unlockedFloor3);
    this.building.room304SealGroup.visible = !unlockedRoom304;
    this.exterior.fantaBottle.visible = offeredRedFanta;
    this.rooms.storageToolsGroup.visible = !gotTools;
    this.rooms.room304CardGroup.visible = !gotCctvCard;
    this.rooms.room304DiaryGroup.visible = !gotPrimDiary;
    this.rooms.room204BoxLockMesh.visible = !room204BoxUnlocked;

    this.building.breakerLedMat.color.set(breakerTripped ? '#b82525' : '#37d67a');
    this.building.breakerLedMat.emissive.set(breakerTripped ? '#b82525' : '#37d67a');
    this.building.breakerLever.rotation.x = breakerTripped ? 0.55 : -0.45;
    this.building.ceilingFan.rotation.y += dt * (breakerTripped ? 0.25 : 1.3);
    this.building.rooftopBeaconMat.color.set(Math.floor(this.animClock * 2.2) % 2 === 0 ? '#cc2222' : '#420d0d');

    // Bath stall slam animation at night
    this.rooms.bathStallDoors.forEach((d, idx) => {
      const target = bathStallSlammed && idx === 1 ? -1.1 : 0;
      d.rotation.y = THREE.MathUtils.lerp(d.rotation.y, target, 1 - Math.exp(-14 * dt));
    });

    // 3. Player Rig (1P Arm vs 3P Full Body)
    this.playerRig.human.root.visible = !isFirstPerson;
    this.playerRig.firstPersonArm.visible = isFirstPerson;
    this.playerRig.flashlightProp.visible = flashlightOn;
    this.playerRig.fpFlashlightProp.visible = true;

    if (!isFirstPerson) {
      this.playerRig.human.root.position.copy(playerPos);
      this.playerRig.human.root.rotation.y = playerYaw + Math.PI;
      animateHuman3DRig(
        this.playerRig.human,
        this.animClock * (isSprinting ? 1.35 : 1.0),
        isMoving,
        1,
        flashlightOn,
        0,
        isCrouching
      );
    } else {
      // Position 1P forearm + flashlight in bottom-right of camera view with natural walk sway
      const bobX = isMoving ? Math.cos(this.animClock * (isSprinting ? 11 : 7)) * 0.016 : Math.sin(this.animClock * 1.5) * 0.004;
      const bobY = isMoving ? Math.abs(Math.sin(this.animClock * (isSprinting ? 11 : 7))) * 0.02 : Math.cos(this.animClock * 1.5) * 0.004;
      this.camera.updateMatrixWorld();
      this.tmpVecA.set(0.24 + bobX, -0.27 - bobY, -0.4).applyMatrix4(this.camera.matrixWorld);
      this.playerRig.firstPersonArm.position.copy(this.tmpVecA);
      this.playerRig.firstPersonArm.quaternion.copy(this.camera.quaternion);
      this.playerRig.firstPersonArm.rotateX(0.05);
      this.playerRig.firstPersonArm.rotateY(-0.07);
    }

    // 4. Flashlight SpotLight, Realistic Indoor/Outdoor Eye-Adaptation Fill & 3P Volumetric Cone
    const isInsideDorm =
      (playerFloor >= 1 && playerFloor <= 3) ||
      (playerFloor === 0 && playerPos.x >= -14.2 && playerPos.x <= 14.2 && playerPos.z <= 2.6);
    const isInsideRoom = playerFloor >= 1 && playerFloor <= 3 && playerPos.z <= 0.25;
    const isDarkIndoor = isInsideDorm && (breakerTripped || playerFloor === 3);

    this.camera.getWorldDirection(this.tmpDir);
    if (flashlightOn) {
      if (isFirstPerson) {
        this.tmpVecA.set(0.18, -0.15, -0.45).applyMatrix4(this.camera.matrixWorld);
      } else {
        this.playerRig.flashlightProp.getWorldPosition(this.tmpVecA);
      }
      this.tmpVecB.copy(this.camera.position).addScaledVector(this.tmpDir, 12);
      this.flashlight.position.copy(this.tmpVecA);
      this.flashlightTarget.position.copy(this.tmpVecB);
      this.flashlight.intensity = 24.0;
      this.flashlightFill.color.set('#ffe6bc');
      this.flashlightFill.distance = 6.5;
      this.flashlightFill.position.copy(this.tmpVecA).addScaledVector(this.tmpDir, 0.75);
      this.flashlightFill.intensity = 1.45;
      // Show subtle volumetric cone only in 3P so it never clips 1P near-plane corner
      this.flashlightBeam.visible = !isFirstPerson;
      if (!isFirstPerson) {
        this.flashlightBeam.position.copy(this.tmpVecA);
        this.flashlightBeam.lookAt(this.tmpVecB);
      }
    } else {
      this.flashlight.intensity = 0;
      // Realistic dim eye-adaptation: outdoors relies on streetlights, dark dorm/blackout stays genuinely dark!
      this.flashlightFill.color.set('#8ea8cc');
      this.flashlightFill.distance = isDarkIndoor ? 3.2 : 4.5;
      this.flashlightFill.position.set(playerPos.x, playerPos.y + 1.55, playerPos.z);
      const targetFill = isDarkIndoor ? 0.16 : isInsideDorm ? 0.28 : 0.24;
      this.flashlightFill.intensity = THREE.MathUtils.lerp(this.flashlightFill.intensity, targetFill, 1 - Math.exp(-5 * dt));
      this.flashlightBeam.visible = false;
    }

    // 5. NPCs (Uncle Chai, P' Tom) & Creepy 3D Prim Ghost
    this.tomRig.root.visible = showTom;
    if (showTom) {
      const dxT = playerPos.x - this.tomRig.root.position.x;
      const dzT = playerPos.z - this.tomRig.root.position.z;
      if (dxT * dxT + dzT * dzT < 36) {
        this.tomRig.root.rotation.y = Math.atan2(dxT, dzT) - Math.PI * 0.5;
      }
      animateHuman3DRig(this.tomRig, this.animClock, false, 1, false, 0, false);
    }

    const dxU = playerPos.x - this.uncleRig.root.position.x;
    const dzU = playerPos.z - this.uncleRig.root.position.z;
    if (dxU * dxU + dzU * dzU < 36) {
      this.uncleRig.root.rotation.y = Math.atan2(dxU, dzU) - Math.PI * 0.5;
    }
    animateHuman3DRig(this.uncleRig, this.animClock, false, 1, false, 0, false);

    this.primRig.root.visible = showPrim;
    if (showPrim) {
      this.primRig.root.position.copy(primPos);
      animatePrim3DRig(this.primRig, this.animClock, primChasing, playerPos);
    } else {
      this.primRig.auraLight.intensity = 0;
    }

    // 6. Swaying uniform, spirit candle, moving traffic, NPCs & district animations
    const windPower = weather === 'storm' ? 0.22 : weather === 'windy' ? 0.15 : weather === 'rain' ? 0.08 : 0.03;
    this.exterior.hangingUniform.rotation.z = Math.sin(this.animClock * 3.3) * windPower;
    this.exterior.spiritCandleLight.intensity = 1.25 + Math.sin(this.animClock * 6.5) * 0.22;
    animateDorm3DLife(this.life, this.district, dt, this.animClock, gameMinutes);

    // 7. Time of Day Sky Dome, Moon, Fog, Shadow Frustum Tracking & 10 AAA FX Updates
    this.skyDomeMesh.position.set(playerPos.x, 0, playerPos.z);
    this.moonGroup.position.set(playerPos.x - 46, 66, playerPos.z - 105);
    this.sunMoonLight.position.set(playerPos.x + 16, 24, playerPos.z + 20);
    this.sunMoonLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
    this.sunMoonLight.target.updateMatrixWorld();

    const dayScale = this.updateTimeLighting(
      dt,
      gameMinutes,
      weather,
      playerFloor,
      isInsideDorm,
      isInsideRoom,
      breakerTripped
    );
    const isNight = dayScale < 0.28;
    const isDusk = dayScale >= 0.28 && dayScale < 0.72;
    this.moonGroup.visible = dayScale < 0.72;
    this.skyDomeMat.color.set('#ffffff').lerp(this.tmpColor.set('#9ec2e8'), dayScale * 0.65);
    this.lightPool.update(playerPos, playerFloor, this.animClock, breakerTripped, dayScale);
    this.lampFX.update(dayScale, breakerTripped);
    this.district.canalWaterShader.update(this.animClock, isNight, isDusk);
    this.atmosphereFX.update(this.animClock, isNight, isDusk);
    this.atmosphereFX.group.visible = !isInsideDorm;
    this.updateWeatherFX(dt, weather);

    // 8. Dynamic Bloom + Perceptual Color Grading (no black crush!) & Render
    if (this.postBloom) {
      if (isInsideDorm && breakerTripped) {
        this.postBloom.setDynamicGrade({
          tint: [0.88, 0.92, 1.02],
          contrast: 1.08,
          saturation: 0.76,
          vignette: 0.28,
          bloomStrength: 0.3,
          bloomThreshold: 0.86,
        });
      } else if (isInsideDorm && playerFloor === 3) {
        this.postBloom.setDynamicGrade({
          tint: [0.9, 0.96, 0.94],
          contrast: 1.09,
          saturation: 0.82,
          vignette: 0.27,
          bloomStrength: 0.32,
          bloomThreshold: 0.85,
        });
      } else if (isNight) {
        this.postBloom.setDynamicGrade({
          tint: [0.91, 0.95, 1.05],
          contrast: 1.06,
          saturation: 0.95,
          vignette: 0.24,
          bloomStrength: 0.32,
          bloomThreshold: 0.84,
        });
      } else if (isDusk) {
        this.postBloom.setDynamicGrade({
          tint: [1.06, 0.96, 0.9],
          contrast: 1.05,
          saturation: 1.06,
          vignette: 0.21,
          bloomStrength: 0.28,
          bloomThreshold: 0.88,
        });
      } else {
        this.postBloom.setDynamicGrade({
          tint: [1.01, 1.0, 0.97],
          contrast: 1.03,
          saturation: 1.04,
          vignette: 0.16,
          bloomStrength: 0.18,
          bloomThreshold: 0.92,
        });
      }
    }
    this.postBloom?.setSanityStress(Math.max(0, (65 - sanity) / 65));
    void playerPitch;
    if (this.postBloom) this.postBloom.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private updateTimeLighting(
    dt: number,
    gameMinutes: number,
    weather: WeatherType,
    playerFloor: number,
    isInsideDorm: boolean,
    isInsideRoom: boolean,
    breakerTripped: boolean
  ): number {
    const h = gameMinutes / 60;
    let dayScale = 0;
    let hemiInt = 0.54;
    let sunInt = 0.36;

    if (h >= 5.5 && h < 7.5) {
      const t = (h - 5.5) / 2;
      dayScale = t * 0.6;
      this.skyColor.set('#141e36').lerp(this.tmpColor.set('#5a5374'), t);
      hemiInt = THREE.MathUtils.lerp(0.88, 1.08, t);
      sunInt = THREE.MathUtils.lerp(0.62, 0.92, t);
      this.sunColor.set('#9ab4e8').lerp(this.tmpColor.set('#ffbe8a'), t);
    } else if (h >= 7.5 && h < 15.5) {
      dayScale = 1.0;
      this.skyColor.set('#5b7ba0');
      hemiInt = 1.22;
      sunInt = 1.28;
      this.sunColor.set('#fff5e0');
    } else if (h >= 15.5 && h < 18.5) {
      const t = (h - 15.5) / 3;
      dayScale = 1 - t;
      this.skyColor.set('#665462').lerp(this.tmpColor.set('#141e34'), t);
      hemiInt = THREE.MathUtils.lerp(1.08, 0.88, t);
      sunInt = THREE.MathUtils.lerp(1.05, 0.62, t);
      this.sunColor.set('#ffa66c').lerp(this.tmpColor.set('#9ab4e8'), t);
    } else {
      dayScale = 0;
      this.skyColor.set('#121c32');
      hemiInt = 0.88;
      sunInt = 0.62;
      this.sunColor.set('#9ab6eb');
    }

    if (weather === 'rain' || weather === 'storm') {
      this.skyColor.multiplyScalar(weather === 'storm' ? 0.78 : 0.88);
      hemiInt *= 0.92;
      sunInt *= 0.84;
    }

    // Physically grounded indoor attenuation: outdoors stays clearly lit by streetlamps & sky,
    // while inside the dorm roofs/walls block sky light for realistic horror darkness!
    let targetHemi = hemiInt;
    let targetSun = sunInt;
    if (isInsideDorm) {
      if (breakerTripped) {
        // Real blackout inside the dorm — flashlight [F] is genuinely needed!
        targetHemi = 0.08 + dayScale * 0.08;
        targetSun = 0.03 + dayScale * 0.05;
      } else if (playerFloor === 3) {
        // Forbidden Floor 3: dim, oppressive, relying on dying flickering tubes
        targetHemi = 0.14 + dayScale * 0.1;
        targetSun = 0.06 + dayScale * 0.06;
      } else {
        // Floors 1-2: realistic moody corridor/room shadows driven by ceiling tubes
        targetHemi = isInsideRoom ? 0.2 + dayScale * 0.14 : 0.28 + dayScale * 0.18;
        targetSun = isInsideRoom ? 0.06 + dayScale * 0.08 : 0.14 + dayScale * 0.14;
      }
    }

    const blend = 1 - Math.exp(-4.5 * dt);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, targetHemi, blend);
    this.sunMoonLight.intensity = THREE.MathUtils.lerp(this.sunMoonLight.intensity, targetSun, blend);
    this.sunMoonLight.color.copy(this.sunColor);

    const fogTarget =
      isInsideDorm && breakerTripped
        ? 0.048
        : playerFloor === 3
          ? 0.036
          : isInsideDorm
            ? 0.02
            : dayScale > 0.35
              ? 0.0065
              : 0.01;
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(this.skyColor);
    if (isInsideDorm) {
      fog.color.multiplyScalar(breakerTripped || playerFloor === 3 ? 0.42 : 0.68);
    }
    fog.density = THREE.MathUtils.lerp(fog.density, fogTarget, 0.08);

    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(this.skyColor);
    return dayScale;
  }

  private updateWeatherFX(dt: number, weather: WeatherType): void {
    const rainMat = this.rainLines.material as THREE.LineBasicMaterial;
    const isRaining = weather === 'rain' || weather === 'storm';
    rainMat.opacity = THREE.MathUtils.lerp(
      rainMat.opacity,
      weather === 'storm' ? 0.55 : weather === 'rain' ? 0.36 : 0,
      dt * 3
    );

    if (isRaining) {
      const speedY = weather === 'storm' ? 21 : 14;
      const slant = weather === 'storm' ? -3.2 : -1.2;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        this.rainPositions[idx] += slant * dt;
        this.rainPositions[idx + 1] -= speedY * dt;
        if (this.rainPositions[idx + 1] < 0) {
          this.respawnRainDrop(i);
        } else {
          this.rainPositions[idx + 3] = this.rainPositions[idx] - slant * 0.03;
          this.rainPositions[idx + 4] = this.rainPositions[idx + 1] - 0.5;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    if (weather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 8 + Math.random() * 12;
        this.lightningDecay = 1;
        const overlay = document.getElementById('lightning-overlay');
        overlay?.classList.add('flash');
        setTimeout(() => overlay?.classList.remove('flash'), 120);
        this.thunderCb?.();
      }
    }

    if (this.lightningDecay > 0) {
      this.lightningDecay = Math.max(0, this.lightningDecay - dt * 5);
      this.lightningLight.intensity = this.lightningDecay * 4.5;
    } else {
      this.lightningLight.intensity = 0;
    }
  }

  private applyGraphicsQuality = (): void => {
    const qp = getQualityPreset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxDpr));
    this.renderer.shadowMap.enabled = qp.shadows;
    this.sunMoonLight.castShadow = qp.shadows;
    this.flashlight.castShadow = qp.shadows;
    this.sunMoonLight.shadow.mapSize.set(qp.shadowSize, qp.shadowSize);
    this.sunMoonLight.shadow.map?.dispose();
    this.sunMoonLight.shadow.map = null;
    this.flashlight.shadow.mapSize.set(qp.quality === 'high' ? 1024 : 512, qp.quality === 'high' ? 1024 : 512);
    this.flashlight.shadow.map?.dispose();
    this.flashlight.shadow.map = null;
    this.renderer.setSize(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight));
  };

  public resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const qp = getQualityPreset();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.maxDpr));
    this.renderer.setSize(w, h);
    this.postBloom?.resize(w, h);
  }

  public dispose(): void {
    this.cleanupContextGuards?.();
    window.removeEventListener('reuan-quality-changed', this.applyGraphicsQuality);
    disposeObject3DTree(this.scene);
    this.postBloom?.dispose();
    this.renderer.dispose();
  }
}
