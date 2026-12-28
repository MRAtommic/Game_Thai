import * as THREE from 'three';
import { createPbrMaterial } from '../art/PbrTextureFactory';
import { createUniformPropTexture } from '../art/SpriteFactory';
import {
  createBusStopSignTexture,
  createConvenienceStoreSignTexture,
  createDormSignTexture,
  createMarketAwningTexture,
  createMarketSignTexture,
  createNoodleCartSignTexture,
  createThaiAlleySignTexture,
  createThaiWindowTexture,
} from '../art/TextureFactory';
import { animateHuman3DRig } from '../world/Character3DRig';
import { mountOptionalGlbModel } from '../world/ModelAssetLoader';
import { build25DBananaClump, build25DStreetTree } from '../world/NatureModels';
import { buildRealisticCar, buildRealisticMotorcycle } from '../world/VehicleModels';
import { createStyled3DHuman } from './Dorm3DCharacters';
import { createLightHaloSprite, Dorm3DLightPool } from './Dorm3DLightPool';
import { WorldCollider3D } from './WorldCollider3D';

export interface Exterior3DRefs {
  hangingUniform: THREE.Mesh;
  spiritCandleLight: THREE.PointLight;
  fantaBottle: THREE.Mesh;
}

function tagInteract(obj: THREE.Object3D, interactId: string): void {
  obj.traverse((ch: THREE.Object3D) => {
    ch.userData.interactId = interactId;
  });
}

function addHangingWire(parent: THREE.Object3D, p1: THREE.Vector3, p2: THREE.Vector3, sag = 0.48, radius = 0.02): void {
  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  mid.y -= sag;
  const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
  const geo = new THREE.TubeGeometry(curve, 12, radius, 5, false);
  const mat = new THREE.MeshBasicMaterial({ color: '#111318' });
  parent.add(new THREE.Mesh(geo, mat));
}

/**
 * Builds the 360-degree Dormitory Front Yard & Soi 9 Street aligned to the exact 2.5D X coordinates:
 * -17.5 Parking Shed | -22.2 Win-Moto | -27.1 Side-Alley T-Junction | -34.5 Bus Stop
 * -42.0 Noodle Cart | -51.5 Walk-In 24-Seven | -61.0 Market Stall | +19.5 Basketball Court
 */
export function buildDorm3DExterior(
  scene: THREE.Scene,
  collider: WorldCollider3D,
  lightPool: Dorm3DLightPool
): Exterior3DRefs {
  const grp = new THREE.Group();
  scene.add(grp);

  const concreteMat = createPbrMaterial('concrete_dark', 8, 2);
  const asphaltMat = createPbrMaterial('asphalt_wet', 18, 2);
  const zincMat = createPbrMaterial('zinc_rust', 6, 2);
  const extWallMat = createPbrMaterial('corridor_wall_ext', 4, 1);
  const shopStuccoMat = createPbrMaterial('stucco_shop', 2, 1);
  const metalMat = new THREE.MeshStandardMaterial({ color: '#424a56', metalness: 0.55, roughness: 0.45 });

  // ================= 1. SIDEWALKS, COURTYARD, ROAD & SIDE-ALLEY T-JUNCTION =================
  // Dorm private yard & right sidewalk (x = -23.0 .. +26.0, z = +2.6..+10.8)
  const yardRight = new THREE.Mesh(new THREE.BoxGeometry(49.0, 0.2, 8.2), concreteMat);
  yardRight.position.set(1.5, -0.1, 6.7);
  yardRight.receiveShadow = true;
  grp.add(yardRight);
  collider.addPlatform(1.5, 6.7, 49.0, 8.2, 0);

  // West sidewalk beyond T-junction (x = -67.0 .. -31.2, z = +2.6..+10.8)
  const yardLeft = new THREE.Mesh(new THREE.BoxGeometry(35.8, 0.2, 8.2), concreteMat);
  yardLeft.position.set(-49.1, -0.1, 6.7);
  yardLeft.receiveShadow = true;
  grp.add(yardLeft);
  collider.addPlatform(-49.1, 6.7, 35.8, 8.2, 0);

  // Open Side-Street T-Junction Asphalt & Pedestrian Lanes (x = -31.2 .. -23.0, z = -12 .. +10.8)
  const alleyRoad = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.18, 23.0), asphaltMat);
  alleyRoad.position.set(-27.1, -0.12, -0.7);
  alleyRoad.receiveShadow = true;
  grp.add(alleyRoad);
  collider.addPlatform(-27.1, -0.7, 8.4, 23.0, -0.03);
  // Sidewalk strips flanking the T-junction alley
  [-30.2, -24.0].forEach((ax) => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 22.8), concreteMat);
    sw.position.set(ax, -0.1, -0.6);
    grp.add(sw);
    collider.addPlatform(ax, -0.6, 1.9, 22.8, 0);
  });
  // Side-alley shophouse return walls (-31.2 and -23.0) with upper windows & festoon string lights
  [-31.2, -23.0].forEach((wx, wIdx) => {
    const swall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.4, 20.0), shopStuccoMat);
    swall.position.set(wx, 2.2, -2.5);
    grp.add(swall);
    collider.addBox(`alley_wall_${wx}`, wx, 2.2, -2.5, 0.3, 4.4, 20.0, true, true);
    [-1.0, -5.5, -10.0].forEach((wz, wi) => {
      const aWin = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 1.1),
        new THREE.MeshBasicMaterial({ map: createThaiWindowTexture((wi + wIdx) % 2 === 0) })
      );
      aWin.rotation.y = wIdx === 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      aWin.position.set(wx + (wIdx === 0 ? 0.14 : -0.14), 3.3, wz);
      grp.add(aWin);
    });
  });
  [-1.0, -5.5, -10.0].forEach((az) => {
    addHangingWire(grp, new THREE.Vector3(-31.1, 4.1, az), new THREE.Vector3(-23.1, 4.1, az), 0.42, 0.014);
    for (let lx = -29.8; lx <= -24.2; lx += 1.4) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 6),
        new THREE.MeshBasicMaterial({ color: Math.abs(Math.floor(lx + az)) % 2 === 0 ? '#ffd580' : '#d97736' })
      );
      bulb.position.set(lx, 3.85, az);
      grp.add(bulb);
    }
  });
  lightPool.addNode({
    id: 'alley_deep_light',
    x: -27.1,
    y: 4.0,
    z: -4.0,
    color: '#ffbf69',
    baseIntensity: 2.6,
    distance: 14,
    decay: 1.2,
    floor: 0,
    flickerSeed: 3.3,
    corridorBreakerAffected: false,
  });

  // Red-white Thai curbs along z = +10.75 (broken cleanly at the T-junction -31.2..-23.0!)
  for (let kx = -66; kx < 25; kx += 1.2) {
    if (kx >= -31.4 && kx <= -23.0) continue;
    const isRed = Math.abs(Math.floor(kx / 1.2)) % 2 === 0;
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.14, 0.22),
      new THREE.MeshStandardMaterial({ color: isRed ? '#991b1b' : '#cbd5e1', roughness: 0.65 })
    );
    curb.position.set(kx + 0.6, 0.05, 10.75);
    curb.receiveShadow = true;
    grp.add(curb);
  }

  // Main Wet Thai Asphalt Road (x = -68..+26, z = +10.8..+18.8) + opposite sidewalk
  const road = new THREE.Mesh(new THREE.BoxGeometry(96, 0.18, 8.0), asphaltMat);
  road.position.set(-21, -0.12, 14.8);
  road.receiveShadow = true;
  grp.add(road);
  collider.addPlatform(-21, 14.8, 96, 8.0, -0.03);

  const yellowMat = new THREE.MeshBasicMaterial({ color: '#c49b28' });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1' });
  for (let rx = -66; rx <= 24; rx += 3.6) {
    if (rx > -31.5 && rx < -22.5) continue;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.12), yellowMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(rx, -0.025, 14.8);
    grp.add(dash);
  }
  const edgeFar = new THREE.Mesh(new THREE.PlaneGeometry(94, 0.1), whiteLineMat);
  edgeFar.rotation.x = -Math.PI * 0.5;
  edgeFar.position.set(-21, -0.024, 18.4);
  grp.add(edgeFar);

  // Zebra crosswalks at Bus Stop (-34.5) & 24-Seven (-55.5) matching 2.5D!
  [-34.5, -55.5].forEach((zx) => {
    for (let zBar = 11.8; zBar <= 17.8; zBar += 0.9) {
      const zebra = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.42), whiteLineMat);
      zebra.rotation.x = -Math.PI * 0.5;
      zebra.position.set(zx, -0.023, zBar);
      grp.add(zebra);
    }
  });

  const oppWalk = new THREE.Mesh(new THREE.BoxGeometry(96, 0.2, 4.4), concreteMat);
  oppWalk.position.set(-21, -0.1, 21.0);
  oppWalk.receiveShadow = true;
  grp.add(oppWalk);
  collider.addPlatform(-21, 21.0, 96, 4.4, 0);

  // ================= 2. 360-DEGREE BOUNDARY, OPPOSITE SHOPHOUSES & BTS SKYTRAIN =================
  const oppFence = new THREE.Mesh(new THREE.BoxGeometry(94, 2.5, 0.2), zincMat);
  oppFence.position.set(-21, 1.25, 22.0);
  oppFence.receiveShadow = true;
  grp.add(oppFence);
  collider.addBox('opp_fence', -21, 1.25, 22.0, 94, 2.5, 0.3, true, true);

  [-62, -52, -42, -32, -22, -12, -2, 8, 18].forEach((bx, idx) => {
    const h = 9.0 + (idx % 3) * 3.0;
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(8.4, h, 4.6), extWallMat);
    bldg.position.set(bx, h * 0.5, 24.8);
    grp.add(bldg);
    for (let wy = 4.2; wy < h - 1.5; wy += 2.8) {
      if ((idx + Math.floor(wy)) % 2 === 0) {
        const win = new THREE.Mesh(
          new THREE.PlaneGeometry(1.4, 1.1),
          new THREE.MeshBasicMaterial({ map: createThaiWindowTexture(idx % 3 === 0) })
        );
        win.rotation.y = Math.PI;
        win.position.set(bx - 1.2 + (idx % 2) * 2.2, wy, 22.48);
        grp.add(win);
      }
    }
  });

  // Elevated BTS Skytrain Viaduct high across the street (z = +28.5, y = 8.2)
  const viaduct = new THREE.Mesh(new THREE.BoxGeometry(108, 0.65, 3.6), concreteMat);
  viaduct.position.set(-21, 8.2, 28.5);
  grp.add(viaduct);
  for (let px = -64; px <= 24; px += 14) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.0, 1.1), concreteMat);
    pier.position.set(px, 4.0, 28.5);
    grp.add(pier);
  }

  // Rear walls & Bangkok 360 Skyline Towers (open ends so East +45 & Far-West -130 connect!)
  const rearWallRight = new THREE.Mesh(new THREE.BoxGeometry(37, 3.4, 0.3), extWallMat);
  rearWallRight.position.set(-4.5, 1.7, -12.5);
  const rearWallLeft = new THREE.Mesh(new THREE.BoxGeometry(35, 3.4, 0.3), extWallMat);
  rearWallLeft.position.set(-49, 1.7, -12.5);
  grp.add(rearWallRight, rearWallLeft);

  // Atmospheric Bangkok Skyline Towers (layered slate-blue high-rises + subtle window grids + red beacons)
  const skylineSpecs: Array<[number, number, number, number]> = [
    [-64, -30, 26, 9.0],
    [-46, -34, 34, 8.2],
    [-24, -32, 28, 8.8],
    [-4, -30, 25, 8.0],
    [14, -35, 36, 9.2],
    [40, -14, 28, 8.0],
    [-86, -24, 29, 8.5],
  ];
  const towerWinMatA = new THREE.MeshBasicMaterial({ color: '#d8b068' });
  const towerWinMatB = new THREE.MeshBasicMaterial({ color: '#7ea8cc' });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#b91c1c' });
  skylineSpecs.forEach(([tx, tz, th, tw], si) => {
    const towerMat = new THREE.MeshStandardMaterial({
      color: si % 2 === 0 ? '#182236' : '#1d2940',
      roughness: 0.9,
      metalness: 0.08,
    });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, 7.2), towerMat);
    tower.position.set(tx, th * 0.5 - 1, tz);
    // Rooftop mechanical penthouse + aviation red beacon
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(tw * 0.56, 2.2, 4.4), towerMat);
    roofCap.position.set(tx, th + 0.1, tz);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), beaconMat);
    beacon.position.set(tx, th + 1.4, tz);
    grp.add(tower, roofCap, beacon);

    // Subtle multi-column lit office/condo windows
    for (let wy = 8; wy < th - 2.5; wy += 2.6) {
      for (let wx = -tw * 0.34; wx <= tw * 0.34; wx += 1.9) {
        if ((si * 7 + Math.floor(wy * 3) + Math.floor(wx * 5)) % 3 !== 0) continue;
        const lit = new THREE.Mesh(
          new THREE.PlaneGeometry(0.95, 0.52),
          (si + Math.floor(wy)) % 2 === 0 ? towerWinMatA : towerWinMatB
        );
        lit.position.set(tx + wx, wy, tz + 3.63);
        grp.add(lit);
      }
    }
  });

  // East compound wall behind Basketball Court (+14.2 .. +24.0 at z = +2.3)
  const courtBackWall = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.6, 0.24), shopStuccoMat);
  courtBackWall.position.set(19.1, 1.8, 2.3);
  grp.add(courtBackWall);
  collider.addBox('court_back_wall', 19.1, 1.8, 2.3, 9.8, 3.6, 0.3, true, true);

  // Back Thai Shophouse 2-Story Row along z = +2.3 behind Soi 9 shops (parapet ledge + upper windows)
  const backSegR = new THREE.Mesh(new THREE.BoxGeometry(9.0, 6.4, 0.24), shopStuccoMat);
  backSegR.position.set(-18.5, 3.2, 2.3);
  const backSegL = new THREE.Mesh(new THREE.BoxGeometry(35.0, 6.4, 0.24), shopStuccoMat);
  backSegL.position.set(-48.7, 3.2, 2.3);
  const ledgeR = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.24, 0.52), concreteMat);
  ledgeR.position.set(-18.5, 6.42, 2.42);
  const ledgeL = new THREE.Mesh(new THREE.BoxGeometry(35.2, 0.24, 0.52), concreteMat);
  ledgeL.position.set(-48.7, 6.42, 2.42);
  grp.add(backSegR, backSegL, ledgeR, ledgeL);
  [-61, -54, -47, -40, -34, -19, -15].forEach((wx, wi) => {
    const upWin = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.15),
      new THREE.MeshBasicMaterial({ map: createThaiWindowTexture(wi % 2 === 0) })
    );
    upWin.position.set(wx, 4.95, 2.44);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.22), concreteMat);
    sill.position.set(wx, 4.35, 2.48);
    grp.add(upWin, sill);
  });
  collider.addBox('soi_back_r', -18.5, 2.2, 2.3, 9.0, 4.4, 0.3, true, true);
  collider.addBox('soi_back_l', -48.7, 2.2, 2.3, 35.0, 4.4, 0.3, true, true);

  // ================= 3. DORM MAIN ENTRANCE GATE, SIGN, GUARD BOOTH, SPIRIT HOUSE & CLOTHESLINE =================
  for (let gx = -3.3; gx <= -2.35; gx += 0.24) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.55, 0.04), metalMat);
    bar.position.set(gx, 1.28, 2.84);
    grp.add(bar);
  }
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.68, 1.16, 0.1), new THREE.MeshStandardMaterial({ color: '#1d120a', roughness: 0.85 }));
  signBack.position.set(-1.5, 3.05, 2.9);
  const dormSignTex = createDormSignTexture();
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.56, 1.06),
    new THREE.MeshStandardMaterial({
      map: dormSignTex,
      emissive: '#fff4d6',
      emissiveMap: dormSignTex,
      emissiveIntensity: 0.48,
      roughness: 0.65,
    })
  );
  signFace.position.set(-1.5, 3.05, 2.96);
  tagInteract(signFace, 'dorm_sign');
  tagInteract(signBack, 'dorm_sign');
  grp.add(signBack, signFace);

  // Thai Alley Sign ("ซอย 9") at x = -13.15, z = 9.4 (clear of parking shed roof!)
  const alleyPole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.75, 0.08), metalMat);
  alleyPole.position.set(-13.15, 1.38, 9.4);
  const alleySignTex = createThaiAlleySignTexture();
  const alleySign = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.54, 0.05),
    new THREE.MeshStandardMaterial({
      map: alleySignTex,
      emissive: '#ffffff',
      emissiveMap: alleySignTex,
      emissiveIntensity: 0.32,
      roughness: 0.6,
    })
  );
  alleySign.position.set(-13.15, 2.58, 9.44);
  grp.add(alleyPole, alleySign);

  // Guard Booth (ป้อมยามลุงชัย x = -8.5, z = +6.5) with textured weathered stucco
  const boothMat = createPbrMaterial('stucco_shop', 1.5, 1, { color: '#78889c' });
  const boothBack = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.65, 0.18), boothMat);
  boothBack.position.set(-8.5, 1.32, 5.4);
  const boothLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 2.2), boothMat);
  boothLeft.position.set(-9.9, 1.32, 6.5);
  const boothRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.65, 1.1), boothMat);
  boothRight.position.set(-7.1, 1.32, 5.95);
  const boothFrontLow = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.1, 0.18), boothMat);
  boothFrontLow.position.set(-8.5, 0.55, 7.55);
  const boothFrontTop = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.55, 0.18), boothMat);
  boothFrontTop.position.set(-8.5, 2.38, 7.55);
  const boothWin = new THREE.Mesh(
    new THREE.PlaneGeometry(1.65, 1.0),
    new THREE.MeshBasicMaterial({ map: createThaiWindowTexture(true), side: THREE.DoubleSide })
  );
  boothWin.position.set(-8.5, 1.62, 7.56);
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 2.9), zincMat);
  boothRoof.position.set(-8.5, 2.8, 6.5);
  boothRoof.rotation.x = 0.1;
  grp.add(boothBack, boothLeft, boothRight, boothFrontLow, boothFrontTop, boothWin, boothRoof);
  collider.addBox('guard_booth', -8.5, 1.3, 6.5, 3.05, 2.6, 2.25, true, true);

  const stool = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.44, 10),
    new THREE.MeshStandardMaterial({ color: '#1b5e91', roughness: 0.45 })
  );
  stool.position.set(-6.4, 0.22, 6.7);
  const boothDesk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.74, 0.65), new THREE.MeshStandardMaterial({ color: '#563724', roughness: 0.8 }));
  boothDesk.position.set(-8.6, 0.37, 6.95);
  const cctvBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.32), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 }));
  cctvBox.position.set(-9.1, 0.9, 6.95);
  const cctvScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), new THREE.MeshBasicMaterial({ color: '#2b5e73' }));
  cctvScreen.rotation.y = Math.PI;
  cctvScreen.position.set(-9.1, 0.92, 6.78);
  const logBook = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.26), new THREE.MeshStandardMaterial({ color: '#d8cfb8', roughness: 0.85 }));
  logBook.position.set(-8.2, 0.76, 6.95);
  grp.add(stool, boothDesk, cctvBox, cctvScreen, logBook);

  lightPool.addNode({
    id: 'booth_warm_light',
    x: -8.5,
    y: 2.3,
    z: 6.6,
    color: '#ffba5c',
    baseIntensity: 2.5,
    distance: 9.5,
    decay: 1.4,
    floor: 0,
    flickerSeed: 0.7,
    corridorBreakerAffected: false,
  });

  // Ornate Thai Spirit House (x = +6.2)
  const spiritGroup = new THREE.Group();
  spiritGroup.position.set(6.2, 0, 5.2);
  grp.add(spiritGroup);

  const fallbackShrine = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.35, 8), new THREE.MeshStandardMaterial({ color: '#d4c4a1', roughness: 0.7 }));
  ped.position.y = 0.68;
  const houseBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.7), new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.6 }));
  houseBox.position.y = 1.68;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.45, 4), new THREE.MeshStandardMaterial({ color: '#8f2424', roughness: 0.5 }));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.18;
  fallbackShrine.add(ped, houseBox, roof);
  spiritGroup.add(fallbackShrine);
  void mountOptionalGlbModel('./models/thai_spirit_shrine.glb', spiritGroup, {
    scale: 1.0,
    hideFallbackOnLoad: fallbackShrine,
  }).then(() => tagInteract(spiritGroup, 'spirit_house'));

  const garland = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.04, 8, 14),
    new THREE.MeshStandardMaterial({ color: '#c48420', roughness: 0.6 })
  );
  garland.position.set(0, 1.82, 0.36);
  spiritGroup.add(garland);
  tagInteract(spiritGroup, 'spirit_house');
  collider.addBox('spirit_house_col', 6.2, 1.1, 5.2, 1.0, 2.2, 1.0, false, true);

  const fantaBottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.045, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: '#c41c28', roughness: 0.2 })
  );
  fantaBottle.position.set(6.48, 1.54, 5.5);
  fantaBottle.visible = false;
  grp.add(fantaBottle);

  const spiritCandleLight = new THREE.PointLight('#ff8f3a', 1.4, 5.5, 1.5);
  spiritCandleLight.position.set(6.2, 1.82, 5.65);
  const candleHalo = createLightHaloSprite('#ff9f4a', 0.85, 0.52);
  candleHalo.position.set(6.2, 1.82, 5.65);
  grp.add(spiritCandleLight, candleHalo);

  // Thai Street Clutter: Potted Entrance Plants, Municipal Trash Bins, Garbage Bags & Drink Crates
  [-3.8, 0.8].forEach((px) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.38, 10), new THREE.MeshStandardMaterial({ color: '#8f472e', roughness: 0.85 }));
    pot.position.set(px, 0.19, 3.25);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: '#24452b', roughness: 0.9 }));
    bush.position.set(px, 0.52, 3.25);
    grp.add(pot, bush);
  });
  [
    { x: -12.4, z: 7.4, col: '#1d4ed8' },
    { x: -46.8, z: 8.6, col: '#15803d' },
  ].forEach((tb) => {
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.44), new THREE.MeshStandardMaterial({ color: tb.col, roughness: 0.55 }));
    bin.position.set(tb.x, 0.36, tb.z);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.48), new THREE.MeshStandardMaterial({ color: tb.col, roughness: 0.45 }));
    lid.position.set(tb.x, 0.76, tb.z);
    const bag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: '#14171d', roughness: 0.4 }));
    bag.scale.set(1.1, 0.85, 1.0);
    bag.position.set(tb.x + 0.44, 0.18, tb.z + 0.1);
    grp.add(bin, lid, bag);
  });
  // Stacked plastic soda crates beside 24-Seven
  for (let ci = 0; ci < 2; ci++) {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.32, 0.36),
      new THREE.MeshStandardMaterial({ color: ci === 0 ? '#991b1b' : '#1d4ed8', roughness: 0.65 })
    );
    crate.position.set(-47.1, 0.16 + ci * 0.32, 7.6);
    grp.add(crate);
  }

  // Banana Clumps & Street Trees
  [4.3, 7.9].forEach((bx, idx) => {
    const clump = build25DBananaClump(0.95);
    clump.position.set(bx, 0, 4.0 + idx * 0.15);
    clump.rotation.y = idx === 0 ? 0.35 : -0.45;
    grp.add(clump);
  });
  [-57.5, -45.5, -37.2, -13.5, 12.2, 22.0].forEach((tx, idx) => {
    const tree = build25DStreetTree({ scale: idx % 2 === 0 ? 1.05 : 0.94, dark: true });
    tree.position.set(tx, 0, idx % 2 === 0 ? 9.8 : 19.6);
    tree.rotation.y = idx * 0.9;
    grp.add(tree);
  });

  // Clothesline with 3D Hanging Student Uniform (x = +8.9, z = +4.8 matching 2.5D!)
  const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.3, 8), metalMat);
  poleL.position.set(8.1, 1.15, 4.8);
  const poleR = poleL.clone();
  poleR.position.set(9.7, 1.15, 4.8);
  grp.add(poleL, poleR);
  addHangingWire(grp, new THREE.Vector3(8.1, 2.15, 4.8), new THREE.Vector3(9.7, 2.15, 4.8), 0.12, 0.015);
  const hangingUniform = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 1.18),
    new THREE.MeshStandardMaterial({
      map: createUniformPropTexture(),
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.85,
    })
  );
  hangingUniform.position.set(8.9, 1.48, 4.8);
  tagInteract(hangingUniform, 'clothesline');
  grp.add(hangingUniform);

  // ================= 4. SOI 9 LANDMARKS AT EXACT 2.5D X POSITIONS =================
  // (A) x = -17.5: Parking Shed (Sedan + Motorcycle)
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.12, 4.2), zincMat);
  shedRoof.position.set(-17.5, 2.75, 5.6);
  shedRoof.rotation.x = -0.1;
  grp.add(shedRoof);
  [-20.5, -14.5].forEach((px) => {
    [3.6, 7.6].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.75, 0.1), metalMat);
      post.position.set(px, 1.38, pz);
      grp.add(post);
    });
  });

  const shedSedan = buildRealisticCar({ bodyColor: '#2b3b4e', roofColor: '#233142', variant: 'sedan', facing: 1 }).group;
  shedSedan.scale.set(1.26, 1.26, 1.26);
  shedSedan.position.set(-18.1, 0, 5.1);

  const shedBike = buildRealisticMotorcycle({ bodyColor: '#8c2222', withRider: false, facing: 1 }).group;
  shedBike.scale.set(0.74, 0.74, 0.74);
  shedBike.position.set(-15.3, 0, 6.2);
  shedBike.rotation.y = Math.PI + 0.14;

  tagInteract(shedSedan, 'parking_shed');
  tagInteract(shedBike, 'parking_shed');
  grp.add(shedSedan, shedBike);
  collider.addBox('parking_car_col', -18.1, 0.85, 5.1, 4.4, 1.7, 1.9, false, true);
  collider.addBox('parking_bike_col', -15.3, 0.55, 6.2, 1.25, 1.1, 0.65, false, true);

  lightPool.addNode({
    id: 'shed_light',
    x: -17.5,
    y: 2.55,
    z: 6.2,
    color: '#ffe0a8',
    baseIntensity: 2.2,
    distance: 10.5,
    decay: 1.3,
    floor: 0,
    flickerSeed: 4.1,
    corridorBreakerAffected: false,
  });

  // (B) x = -22.2: Win-Moto Taxi Stand (right before the T-junction!)
  const winUmbrella = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 1.6), new THREE.MeshStandardMaterial({ color: '#c24d1a', roughness: 0.65 }));
  winUmbrella.position.set(-22.2, 2.38, 6.4);
  const winPole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.38, 0.08), metalMat);
  winPole.position.set(-22.2, 1.19, 6.4);
  const winBench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.5), new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7 }));
  winBench.position.set(-22.2, 0.21, 6.3);
  const winBike = buildRealisticMotorcycle({ bodyColor: '#d96b1e', withRider: false, facing: 1 }).group;
  winBike.scale.set(0.74, 0.74, 0.74);
  winBike.rotation.y = Math.PI;
  winBike.position.set(-21.9, 0, 7.6);
  const winStandGrp = new THREE.Group();
  winStandGrp.add(winUmbrella, winPole, winBench, winBike);
  tagInteract(winStandGrp, 'win_moto_stand');
  grp.add(winStandGrp);

  // (C) x = -34.5: Thai Bus Stop Shelter (4 sturdy steel columns, bench legs, shelter tube light — zero floating roof!)
  const busGroup = new THREE.Group();
  const busRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.85), metalMat);
  busRoof.position.set(-34.5, 2.55, 7.55);
  const busFascia = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.18, 0.08), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.45 }));
  busFascia.position.set(-34.5, 2.52, 8.48);
  const busBack = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.2, 0.12), new THREE.MeshStandardMaterial({ color: '#2b3340', roughness: 0.72 }));
  busBack.position.set(-34.5, 1.38, 6.72);
  // 4 steel support columns connecting ground cleanly to roof
  [-36.05, -32.95].forEach((bx) => {
    [6.72, 8.38].forEach((bz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 2.55, 8), metalMat);
      col.position.set(bx, 1.275, bz);
      busGroup.add(col);
    });
  });
  const busBench = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.1, 0.48), new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.55 }));
  busBench.position.set(-34.5, 0.48, 7.15);
  [-35.4, -33.6].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.36), metalMat);
    leg.position.set(lx, 0.23, 7.15);
    busGroup.add(leg);
  });
  // Shelter fluorescent tube + soft glow halo
  const busTube = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.1), new THREE.MeshBasicMaterial({ color: '#e2f1ff' }));
  busTube.position.set(-34.5, 2.46, 7.55);
  const busHalo = createLightHaloSprite('#cfe8ff', 1.8, 0.32);
  busHalo.position.set(-34.5, 2.4, 7.55);
  const busPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.08), metalMat);
  busPost.position.set(-32.2, 1.3, 8.2);
  const busSignTex = createBusStopSignTexture();
  const busSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 1.1, 0.05),
    new THREE.MeshStandardMaterial({
      map: busSignTex,
      emissive: '#ffffff',
      emissiveMap: busSignTex,
      emissiveIntensity: 0.48,
      roughness: 0.55,
    })
  );
  busSign.position.set(-32.2, 2.25, 8.24);
  busGroup.add(busRoof, busFascia, busBack, busBench, busTube, busHalo, busPost, busSign);
  tagInteract(busGroup, 'bus_stop');
  grp.add(busGroup);
  collider.addBox('bus_stop_col', -34.5, 1.1, 7.0, 3.2, 2.2, 0.9, false, true);

  // (D) x = -42.0 (table -39.8): Detailed Thai Noodle Cart (wheels, umbrella pole, table legs, hanging bulb!)
  const noodleGroup = new THREE.Group();
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 0.88), new THREE.MeshStandardMaterial({ color: '#8f2424', roughness: 0.58 }));
  cartBody.position.set(-42.0, 0.64, 7.2);
  const cartTop = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.08, 0.94), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.25 }));
  cartTop.position.set(-42.0, 1.06, 7.2);
  // 2 spoked steel pushcart wheels + front kick-stand legs + side push handle
  [-42.75, -41.25].forEach((wx) => {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 16), new THREE.MeshStandardMaterial({ color: '#14171f', roughness: 0.85 }));
    tire.position.set(wx, 0.26, 7.66);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), metalMat);
    hub.rotation.x = Math.PI * 0.5;
    hub.position.set(wx, 0.26, 7.66);
    noodleGroup.add(tire, hub);
  });
  [-42.9, -41.1].forEach((lx) => {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.06), metalMat);
    stand.position.set(lx, 0.13, 6.84);
    noodleGroup.add(stand);
  });
  const pushHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.82, 8), metalMat);
  pushHandle.rotation.x = Math.PI * 0.5;
  pushHandle.position.set(-43.22, 0.98, 7.2);
  noodleGroup.add(pushHandle);

  const cartCabTop = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 0.72), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.6, roughness: 0.25 }));
  cartCabTop.position.set(-42.45, 1.78, 7.2);
  const cartGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.68, 0.68),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.24, roughness: 0.08, depthWrite: false })
  );
  cartGlass.position.set(-42.45, 1.42, 7.2);
  [-42.85, -42.65, -42.45].forEach((px) => {
    const pork = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.14), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.4 }));
    pork.position.set(px, 1.54, 7.2);
    grp.add(pork);
  });
  [-42.2, -42.0].forEach((nx) => {
    const noodleBall = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: '#d4a328', roughness: 0.65 }));
    noodleBall.position.set(nx, 1.2, 7.22);
    grp.add(noodleBall);
  });
  const soupPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.21, 0.4, 14),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.22 })
  );
  soupPot.position.set(-41.35, 1.28, 7.2);
  // Center umbrella steel pole + canopy + hanging warm bulb & halo
  const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.82, 8), metalMat);
  umbPole.position.set(-42.0, 1.96, 7.2);
  const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.68, 0.55, 8), new THREE.MeshStandardMaterial({ color: '#9e2a2b', roughness: 0.75 }));
  umbrella.position.set(-42.0, 2.86, 7.2);
  const nBulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffe29a' }));
  nBulb.position.set(-41.65, 2.38, 7.2);
  const nHalo = createLightHaloSprite('#ffd480', 1.45, 0.38);
  nHalo.position.set(-41.65, 2.38, 7.2);
  const noodleSignTex = createNoodleCartSignTexture();
  const noodleSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.64, 0.05),
    new THREE.MeshStandardMaterial({
      map: noodleSignTex,
      emissive: '#fff4d6',
      emissiveMap: noodleSignTex,
      emissiveIntensity: 0.65,
      roughness: 0.5,
    })
  );
  noodleSign.position.set(-42.0, 2.32, 7.9);
  const noodleTable = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.85), new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5 }));
  noodleTable.position.set(-39.8, 0.68, 7.2);
  [-40.32, -39.28].forEach((tx) => {
    [6.84, 7.56].forEach((tz) => {
      const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 6), metalMat);
      tLeg.position.set(tx, 0.34, tz);
      noodleGroup.add(tLeg);
    });
  });
  noodleGroup.add(cartBody, cartTop, cartCabTop, cartGlass, soupPot, umbPole, umbrella, nBulb, nHalo, noodleSign, noodleTable);
  [-40.3, -39.3].forEach((stX) => {
    const nStool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 10), new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 }));
    nStool.position.set(stX, 0.21, 7.8);
    noodleGroup.add(nStool);
  });
  tagInteract(noodleGroup, 'noodle_cart');
  grp.add(noodleGroup);
  collider.addBox('noodle_cart_col', -42.0, 0.9, 7.2, 2.3, 1.8, 1.0, false, true);
  lightPool.addNode({
    id: 'noodle_light',
    x: -42.0,
    y: 2.35,
    z: 7.7,
    color: '#ffdf8a',
    baseIntensity: 2.2,
    distance: 9.5,
    decay: 1.35,
    floor: 0,
    flickerSeed: 2.8,
    corridorBreakerAffected: false,
    haloSprite: nHalo,
    haloBaseOpacity: 0.38,
  });

  // (E) x = -51.5: Walk-In 24-Seven Convenience Store (exact 2.5D X = -51.5!)
  const sx = -51.5;
  const sWallMat = shopStuccoMat;
  const sSideMat = shopStuccoMat;
  const sFloorMat = createPbrMaterial('terrazzo', 3, 3, { color: '#dde5ef' });
  const sCeilMat = new THREE.MeshStandardMaterial({ color: '#cfd8e3', roughness: 0.65 });

  const sFloor = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.12, 6.6), sFloorMat);
  sFloor.position.set(sx, 0.04, 5.7);
  sFloor.receiveShadow = true;
  const sevenBack = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.4, 0.2), sWallMat);
  sevenBack.position.set(sx, 1.7, 2.4);
  const sevenLeft = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 6.6), sSideMat);
  sevenLeft.position.set(sx - 3.9, 1.7, 5.7);
  const sevenRight = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.4, 6.6), sSideMat);
  sevenRight.position.set(sx + 3.9, 1.7, 5.7);
  const sevenRoof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 6.8), sCeilMat);
  sevenRoof.position.set(sx, 3.42, 5.7);
  grp.add(sFloor, sevenBack, sevenLeft, sevenRight, sevenRoof);

  [-53.5, -49.5].forEach((lx) => {
    const ledPanel = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.06, 0.55),
      new THREE.MeshBasicMaterial({ color: '#eef6ff' })
    );
    ledPanel.position.set(lx, 3.28, 5.7);
    grp.add(ledPanel);
  });

  // Iconic 24-Seven tri-color interior wall stripe
  const stripeDefs: Array<[number, number, string]> = [
    [2.98, 0.16, '#c85a1c'],
    [2.82, 0.15, '#16a34a'],
    [2.68, 0.12, '#b91c1c'],
  ];
  stripeDefs.forEach(([sy, sh, scol]) => {
    const sm = new THREE.MeshStandardMaterial({ color: scol, roughness: 0.45 });
    const sb = new THREE.Mesh(new THREE.BoxGeometry(7.6, sh, 0.04), sm);
    sb.position.set(sx, sy, 2.52);
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.04, sh, 6.2), sm);
    sl.position.set(sx - 3.78, sy, 5.7);
    const sr = sl.clone();
    sr.position.x = sx + 3.78;
    grp.add(sb, sl, sr);
  });

  // Storefront Fascia positioned cleanly at z = 9.25 (IN FRONT OF sevenRoof so sign is 100% lit & unoccluded!)
  const sevenSignBack = new THREE.Mesh(new THREE.BoxGeometry(8.0, 1.05, 0.35), sWallMat);
  sevenSignBack.position.set(sx, 3.35, 9.05);
  const sevenSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.8, 0.96),
    new THREE.MeshBasicMaterial({ map: createConvenienceStoreSignTexture() })
  );
  sevenSign.position.set(sx, 3.35, 9.24);
  const sevenGlassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.24, roughness: 0.08, depthWrite: false });
  const glassL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.75, 0.05), sevenGlassMat);
  glassL.position.set(sx - 2.55, 1.42, 8.95);
  const glassR = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.75, 0.05), sevenGlassMat);
  glassR.position.set(sx + 2.55, 1.42, 8.95);
  [sx - 3.9, sx - 1.15, sx + 1.15, sx + 3.9].forEach((mx) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.1), metalMat);
    mullion.position.set(mx, 1.4, 8.95);
    grp.add(mullion);
  });
  const welcomeMat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.03, 0.55), new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.85 }));
  welcomeMat.position.set(sx, 0.11, 9.15);
  const atmBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.55, 0.48), new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35 }));
  atmBody.position.set(sx - 3.55, 0.78, 9.35);
  const atmScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshBasicMaterial({ color: '#a8d5ec' }));
  atmScreen.position.set(sx - 3.55, 1.12, 9.6);
  grp.add(sevenSignBack, sevenSign, glassL, glassR, welcomeMat, atmBody, atmScreen);

  // LEFT AISLE: 4-tier Snack & Cup Noodle Gondola Rack
  const rackGrp = new THREE.Group();
  const shelfBase = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.65, 2.8), sWallMat);
  shelfBase.position.set(sx - 3.35, 0.84, 5.8);
  rackGrp.add(shelfBase);
  [0.36, 0.78, 1.2, 1.6].forEach((ry, ri) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 2.7), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }));
    shelf.position.set(sx - 3.0, ry, 5.8);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 2.7), new THREE.MeshStandardMaterial({ color: ri % 2 === 0 ? '#16a34a' : '#d96b1e' }));
    trim.position.set(sx - 2.72, ry, 5.8);
    rackGrp.add(shelf, trim);
  });
  const snackColors = ['#b91c1c', '#d4a328', '#22c55e', '#2b6f99', '#c24d1a'];
  for (let i = 0; i < 6; i++) {
    const pz = 4.75 + i * 0.42;
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.24, 0.2),
      new THREE.MeshStandardMaterial({ color: snackColors[i % snackColors.length], roughness: 0.4 })
    );
    bag.position.set(sx - 2.9, 1.35, pz);
    bag.rotation.z = 0.16;
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.065, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: snackColors[(i + 2) % snackColors.length], roughness: 0.35 })
    );
    cup.position.set(sx - 2.9, 0.88, pz);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.015, 10), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
    lid.position.set(sx - 2.9, 0.96, pz);
    rackGrp.add(bag, cup, lid);
  }
  tagInteract(rackGrp, 'soi9_kiosk');
  grp.add(rackGrp);
  collider.addBox('seven_rack_col', sx - 3.1, 0.85, 5.8, 0.95, 1.7, 2.8, false, true);

  // BACK WALL: Chilled Beverage Cooler & Liquor/Bento Cabinet
  const addStoreBottle = (bx: number, by: number, bz: number, bodyCol: string, capCol: string, tall = false) => {
    const h = tall ? 0.24 : 0.19;
    const r = tall ? 0.048 : 0.044;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.2 }));
    body.position.set(bx, by + h * 0.5, bz);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.03, 8), new THREE.MeshStandardMaterial({ color: capCol }));
    cap.position.set(bx, by + h + 0.015, bz);
    grp.add(body, cap);
  };

  const coolerGrp = new THREE.Group();
  const coolerBack = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.4, 0.55), new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 }));
  coolerBack.position.set(sx - 1.25, 1.22, 2.8);
  const coolerInterior = new THREE.Mesh(new THREE.BoxGeometry(2.12, 2.0, 0.06), new THREE.MeshBasicMaterial({ color: '#cfe8f8' }));
  coolerInterior.position.set(sx - 1.25, 1.22, 2.58);
  coolerGrp.add(coolerBack, coolerInterior);
  const drinkCols = ['#2b6f99', '#b91c1c', '#16a34a', '#c48420', '#7c3aed'];
  [0.54, 1.08, 1.62].forEach((sy, si) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.035, 0.48), sFloorMat);
    shelf.position.set(sx - 1.25, sy, 2.85);
    coolerGrp.add(shelf);
    for (let bi = 0; bi < 6; bi++) {
      addStoreBottle(sx - 2.1 + bi * 0.34, sy + 0.02, 2.95, drinkCols[(bi + si) % drinkCols.length], '#ffffff', si === 2);
    }
  });
  const coolerGlass = new THREE.Mesh(new THREE.BoxGeometry(2.18, 2.05, 0.03), sevenGlassMat);
  coolerGlass.position.set(sx - 1.25, 1.22, 3.08);
  coolerGrp.add(coolerGlass);
  tagInteract(coolerGrp, 'soi9_kiosk');
  grp.add(coolerGrp);

  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.4, 0.55), new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 }));
  cabBack.position.set(sx + 0.95, 1.22, 2.8);
  const cabBackGlow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 0.04), new THREE.MeshBasicMaterial({ color: '#e6d8b3' }));
  cabBackGlow.position.set(sx + 0.95, 1.22, 2.58);
  grp.add(cabBack, cabBackGlow);
  [0.54, 1.08, 1.62].forEach((sy, si) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.035, 0.48), sFloorMat);
    shelf.position.set(sx + 0.95, sy, 2.85);
    grp.add(shelf);
    if (si >= 1) {
      for (let li = 0; li < 4; li++) {
        addStoreBottle(sx + 0.42 + li * 0.35, sy + 0.02, 2.92, li % 2 === 0 ? '#14532d' : '#78350f', '#c8a248', true);
      }
    } else {
      for (let bi = 0; bi < 3; bi++) {
        const tray = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.26), new THREE.MeshStandardMaterial({ color: '#18181b' }));
        tray.position.set(sx + 0.55 + bi * 0.4, sy + 0.06, 2.92);
        grp.add(tray);
      }
    }
  });
  collider.addBox('seven_coolers_col', sx - 0.15, 1.22, 2.82, 4.4, 2.4, 0.65, false, true);

  // RIGHT WING: Checkout Counter + Bun Warmer + POS + Slurpee + 3D Clerk!
  const counterGrp = new THREE.Group();
  const cX = sx + 2.85;
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.96, 2.6), new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.4 }));
  cBody.position.set(cX, 0.48, 5.8);
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.1, 2.66), new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.35 }));
  cTop.position.set(cX, 1.0, 5.8);
  const bunGlass = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.42, 0.44), sevenGlassMat);
  bunGlass.position.set(cX, 1.28, 6.75);
  const bunRoof = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.48), new THREE.MeshStandardMaterial({ color: '#b91c1c' }));
  bunRoof.position.set(cX, 1.52, 6.75);
  [6.66, 6.84].forEach((bz) => {
    [1.16, 1.32].forEach((by) => {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.7 }));
      bun.scale.set(1.1, 0.78, 1.1);
      bun.position.set(cX, by, bz);
      counterGrp.add(bun);
    });
  });
  const posBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.44), new THREE.MeshStandardMaterial({ color: '#0f172a' }));
  posBase.position.set(cX, 1.24, 5.85);
  const posScreen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.36), new THREE.MeshBasicMaterial({ color: '#2b7a9e' }));
  posScreen.position.set(cX - 0.16, 1.28, 5.85);
  const slurpBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.5), sFloorMat);
  slurpBase.position.set(cX, 1.28, 4.9);
  const dome1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 10), new THREE.MeshStandardMaterial({ color: '#b91c1c', transparent: true, opacity: 0.85 }));
  dome1.position.set(cX, 1.62, 4.78);
  const dome2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 10), new THREE.MeshStandardMaterial({ color: '#2b7a9e', transparent: true, opacity: 0.85 }));
  dome2.position.set(cX, 1.62, 5.02);

  const clerkRig = createStyled3DHuman('clerk');
  clerkRig.root.position.set(cX + 0.65, 0.08, 5.8);
  clerkRig.root.rotation.y = Math.PI;
  animateHuman3DRig(clerkRig, 0, false, 1, false, 0, false);

  counterGrp.add(cBody, cTop, bunGlass, bunRoof, posBase, posScreen, slurpBase, dome1, dome2, clerkRig.root);
  tagInteract(counterGrp, 'soi9_kiosk');
  grp.add(counterGrp);

  collider.addBox('seven_b', sx, 1.7, 2.4, 8.0, 3.4, 0.25, true, true);
  collider.addBox('seven_l', sx - 3.9, 1.7, 5.7, 0.25, 3.4, 6.6, true, true);
  collider.addBox('seven_r', sx + 3.9, 1.7, 5.7, 0.25, 3.4, 6.6, true, true);
  collider.addBox('seven_gl', sx - 2.55, 1.42, 8.95, 2.8, 2.75, 0.14, false, true);
  collider.addBox('seven_gr', sx + 2.55, 1.42, 8.95, 2.8, 2.75, 0.14, false, true);
  collider.addBox('seven_cnt', cX, 0.6, 5.8, 0.96, 1.2, 2.65, false, true);

  lightPool.addNode({
    id: 'seven_in_light',
    x: sx,
    y: 2.95,
    z: 5.8,
    color: '#eef6ff',
    baseIntensity: 3.1,
    distance: 14.0,
    decay: 1.2,
    floor: 0,
    flickerSeed: 6.2,
    corridorBreakerAffected: false,
  });

  // (F) x = -61.0: Detailed Thai Rice & Curry Stall (ข้าวแกงป้ากิม — 4 steel poles, gently sloped canopy, glass curry cabinet!)
  const mGrp = new THREE.Group();
  const awningMat = new THREE.MeshStandardMaterial({ map: createMarketAwningTexture(), roughness: 0.82, side: THREE.DoubleSide });
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.3), awningMat);
  awning.position.set(-61.0, 2.66, 5.95);
  awning.rotation.x = -Math.PI * 0.5 + 0.16; // gentle overhead roof slope, NOT a vertical wall!
  mGrp.add(awning);

  // 4 steel canopy posts + horizontal roof frame bars
  [-63.1, -58.9].forEach((px) => {
    [4.95, 6.95].forEach((pz) => {
      const hPost = pz < 6.0 ? 2.84 : 2.52;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, hPost, 8), metalMat);
      post.position.set(px, hPost * 0.5, pz);
      mGrp.add(post);
    });
  });
  const frontBar = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.05, 0.05), metalMat);
  frontBar.position.set(-61.0, 2.52, 6.95);
  mGrp.add(frontBar);

  // Hanging warm tungsten bulb + halo under canopy
  const mBulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffdf9a' }));
  mBulb.position.set(-61.0, 2.32, 5.9);
  const mHalo = createLightHaloSprite('#ffd480', 1.4, 0.36);
  mHalo.position.set(-61.0, 2.32, 5.9);
  mGrp.add(mBulb, mHalo);

  // Weathered wood & stainless-steel counter table with legs
  const mWoodMat = createPbrMaterial('wood_old', 2, 1);
  const mSteelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.68, roughness: 0.28 });
  const mCounterTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 0.96), mSteelMat);
  mCounterTop.position.set(-61.0, 0.86, 6.0);
  const mCounterApron = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.58, 0.88), mWoodMat);
  mCounterApron.position.set(-61.0, 0.54, 6.0);
  [-62.65, -59.35].forEach((lx) => {
    [5.62, 6.38].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.84, 0.08), metalMat);
      leg.position.set(lx, 0.42, lz);
      mGrp.add(leg);
    });
  });
  mGrp.add(mCounterTop, mCounterApron);

  // Glass display sneeze-guard cabinet with 6 colorful Thai curry trays + rice pot
  const mCabGlass = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.52, 0.66),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.22, roughness: 0.08, depthWrite: false })
  );
  mCabGlass.position.set(-61.45, 1.16, 6.0);
  const mCabTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 0.7), mSteelMat);
  mCabTop.position.set(-61.45, 1.44, 6.0);
  mGrp.add(mCabGlass, mCabTop);

  const curryCols = ['#4d7238', '#9e2b1c', '#d4a328', '#7a4424', '#e8dec6', '#b45309'];
  curryCols.forEach((cc, ci) => {
    const row = Math.floor(ci / 3);
    const col = ci % 3;
    const tx = -62.2 + col * 0.72;
    const tz = 5.84 + row * 0.32;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.26), mSteelMat);
    tray.position.set(tx, 0.94, tz);
    const food = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.21), new THREE.MeshStandardMaterial({ color: cc, roughness: 0.55 }));
    food.position.set(tx, 0.99, tz);
    mGrp.add(tray, food);
  });

  // Large stainless rice pot + condiment bottles on right side of counter
  const ricePot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.28, 14), mSteelMat);
  ricePot.position.set(-59.75, 1.04, 6.02);
  const riceLid = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.03, 14), mSteelMat);
  riceLid.position.set(-59.75, 1.19, 6.02);
  mGrp.add(ricePot, riceLid);

  const marketSignTex = createMarketSignTexture();
  const mSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.56, 0.05),
    new THREE.MeshStandardMaterial({
      map: marketSignTex,
      emissive: '#fff0cc',
      emissiveMap: marketSignTex,
      emissiveIntensity: 0.58,
      roughness: 0.55,
    })
  );
  mSign.position.set(-61.0, 2.34, 7.0);
  mGrp.add(mSign);
  tagInteract(mGrp, 'market_vendor');
  grp.add(mGrp);
  collider.addBox('market_col', -61.0, 0.8, 6.0, 3.6, 1.6, 1.0, false, true);
  lightPool.addNode({
    id: 'market_light',
    x: -61.0,
    y: 2.32,
    z: 6.1,
    color: '#ffca78',
    baseIntensity: 2.4,
    distance: 11.0,
    decay: 1.3,
    floor: 0,
    flickerSeed: 7.4,
    corridorBreakerAffected: false,
    haloSprite: mHalo,
    haloBaseOpacity: 0.36,
  });

  // ================= 5. STREET UTILITY POLES, TRANSFORMERS & HANGING CABLES =================
  const polesX = [-56.8, -46.4, -37.6, -31.2, -15.8, -4.8, 6.0, 17.5];
  polesX.forEach((px, pIdx) => {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.26, 6.8, 0.26), concreteMat);
    pole.position.set(px, 3.4, 10.35);
    pole.castShadow = true;
    grp.add(pole);
    collider.addBox(`pole_${pIdx}`, px, 1.5, 10.35, 0.35, 3.0, 0.35, false, true);

    if (pIdx % 2 === 1) {
      const trans = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.58, 12), metalMat);
      trans.position.set(px, 4.8, 10.05);
      grp.add(trans);
    }

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), metalMat);
    arm.position.set(px, 5.7, 11.1);
    const lampCol = pIdx % 2 === 0 ? '#ffd580' : '#dceeff';
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.4),
      new THREE.MeshBasicMaterial({ color: lampCol })
    );
    bulb.position.set(px, 5.62, 11.75);
    const halo = createLightHaloSprite(lampCol, 3.6, 0.42);
    halo.position.set(px, 5.56, 11.75);
    grp.add(arm, bulb, halo);

    lightPool.addNode({
      id: `soi_lamp_${pIdx}`,
      x: px,
      y: 5.4,
      z: 11.9,
      color: lampCol,
      baseIntensity: 4.5,
      distance: 18.0,
      decay: 1.15,
      floor: 0,
      flickerSeed: pIdx * 1.4,
      corridorBreakerAffected: false,
      haloSprite: halo,
      haloBaseOpacity: 0.42,
    });
  });

  for (let i = 0; i < polesX.length - 1; i++) {
    addHangingWire(grp, new THREE.Vector3(polesX[i], 6.2, 10.35), new THREE.Vector3(polesX[i + 1], 6.2, 10.35), 0.45, 0.022);
    addHangingWire(grp, new THREE.Vector3(polesX[i], 5.3, 10.35), new THREE.Vector3(polesX[i + 1], 5.3, 10.35), 0.65, 0.026);
  }

  return {
    hangingUniform,
    spiritCandleLight,
    fantaBottle,
  };
}
