import * as THREE from 'three';
import {
  createMarketAwningTexture,
  createRugTexture,
  createThaiDoorTexture,
  createThaiRoadTexture,
  createThaiTileFloorTexture,
  createThaiWallTexture,
  createThaiWindowTexture,
} from '../art/TextureFactory';
import { Ch5RoomId } from '../data/chapter5Data';
import {
  addPartBox,
  makeAyutthayaBrickTex,
  makeAyutthayaRoofTex,
  makeAyutthayaSignTex,
} from './AyutthayaArchitecture';
import { build25DBananaClump, build25DStreetTree } from './NatureModels';
import {
  AngKaewWaterRefs,
  createAngKaewWaterShader,
  createExtrudedLannaKalae,
  createLatheDoiSuthepChedi,
  createNoiseDisplacedDoiSuthep,
  createNorthernInstancedFoliage,
  createNorthernLampsAndWires,
  createNorthernParticleSystems,
  createNorthernVolumetricShafts,
  DoiSuthepRangeRefs,
  getNorthernPbrMaterials,
  NorthernFoliageRefs,
  NorthernParticlesRefs,
  NorthernShaftsRefs,
} from './NorthernGraphicsFX';

export interface NorthernBikeHandle {
  group: THREE.Group;
  wheels: THREE.Group[];
  crank: THREE.Group;
}

/** Builds a detailed retro CMU bicycle facing +X with spinning spoked wheels, crankset, wicker basket & dynamo light. */
export function buildNorthernBikeMesh(): NorthernBikeHandle {
  const group = new THREE.Group();
  const wheels: THREE.Group[] = [];

  const frameMat = new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.48, roughness: 0.36 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.82, roughness: 0.22 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.8 });
  const basketMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.85 });

  [-0.58, 0.58].forEach((wx) => {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.36, 0);

    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 18), tireMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 6, 18), rimMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 8), rimMat);
    hub.rotation.x = Math.PI / 2;
    wg.add(tire, rim, hub);

    // Metallic wheel spokes rotating with the tire
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.016, 0.016), rimMat);
      spoke.rotation.z = (s * Math.PI) / 4;
      wg.add(spoke);
    }
    group.add(wg);
    wheels.push(wg);
  });

  // Classic diamond bicycle frame
  addPartBox(group, 0.62, 0.06, 0.06, frameMat, 0.08, 0.78, 0); // top tube
  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.64, 6), frameMat);
  downTube.position.set(0.18, 0.64, 0);
  downTube.rotation.z = -0.82;
  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.62, 6), frameMat);
  seatTube.position.set(-0.16, 0.66, 0);
  seatTube.rotation.z = 0.26;
  const chainStay = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.54, 6), frameMat);
  chainStay.position.set(-0.34, 0.42, 0);
  chainStay.rotation.z = Math.PI / 2 - 0.14;
  const seatStay = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.58, 6), frameMat);
  seatStay.position.set(-0.38, 0.62, 0);
  seatStay.rotation.z = -0.68;
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.84, 6), frameMat);
  fork.position.set(0.46, 0.68, 0);
  fork.rotation.z = 0.26;
  group.add(downTube, seatTube, chainStay, seatStay, fork);

  // Leather saddle + swept handlebars + woven basket + warm dynamo headlight
  addPartBox(group, 0.28, 0.08, 0.19, seatMat, -0.22, 0.96, 0);
  addPartBox(group, 0.16, 0.05, 0.48, rimMat, 0.4, 1.12, 0);
  addPartBox(group, 0.08, 0.06, 0.12, rimMat, 0.36, 1.12, 0.22); // left grip
  addPartBox(group, 0.08, 0.06, 0.12, rimMat, 0.36, 1.12, -0.22); // right grip
  addPartBox(group, 0.28, 0.22, 0.3, basketMat, 0.58, 0.92, 0);
  const headlight = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
  headlight.position.set(0.54, 0.78, 0);
  group.add(headlight);

  // Rotating center crankset & pedals
  const crank = new THREE.Group();
  crank.position.set(-0.06, 0.46, 0);
  const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), rimMat);
  gear.rotation.x = Math.PI / 2;
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.18), tireMat);
  crank.add(gear, crankArm);
  group.add(crank);

  return { group, wheels, crank };
}

export interface NorthernLandmarkHandles {
  bikeGroup: THREE.Group;
  waterTex: THREE.CanvasTexture;
  redTruckWheels: THREE.Mesh[];
  swayingLanterns: THREE.Group[];
  doiChediGlow: THREE.PointLight;
  candleFlames: THREE.Mesh[];
  doiRange: DoiSuthepRangeRefs;
  angKaewWater: AngKaewWaterRefs;
  instancedFoliage: NorthernFoliageRefs;
  volumetricShafts: NorthernShaftsRefs;
  particles: NorthernParticlesRefs;
  lampBulbs: THREE.MeshStandardMaterial[];
  lampCones: THREE.ShaderMaterial[];
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finishTex(c: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  return tex;
}

function makeGrassGroundTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#182b1e';
  ctx.fillRect(0, 0, 256, 256);
  const shades = ['#1f3624', '#122116', '#28422b', '#22311f'];
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = shades[i % shades.length];
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillRect(x, y, 4 + (i % 5), 3 + (i % 4));
  }
  ctx.strokeStyle = 'rgba(74, 124, 89, 0.25)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 140; i++) {
    const x = (i * 37) % 250;
    const y = (i * 71) % 250;
    ctx.beginPath();
    ctx.moveTo(x, y + 7);
    ctx.lineTo(x + ((i % 3) - 1) * 3, y);
    ctx.stroke();
  }
  return finishTex(c, 22, 4);
}

function makeAngKaewWaterTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#092230');
  grad.addColorStop(0.55, '#0e3646');
  grad.addColorStop(1, '#071c26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 10; y < 120; y += 14) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.sin((x + y * 3) * 0.08) * 2.5;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  return finishTex(c, 5, 2);
}

function makeSidewalkCurbTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#47433e';
  ctx.fillRect(0, 0, 256, 48);
  for (let x = 0; x < 256; x += 32) {
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.strokeRect(x, 0, 32, 48);
  }
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#b91c1c' : '#e5e7eb';
    ctx.fillRect(x, 48, 32, 16);
  }
  return finishTex(c, 32, 1);
}

function makeTeakPlankTex(base = '#422514', dark = '#241208'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 192);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 192, 192);
  for (let y = 0; y < 192; y += 24) {
    ctx.fillStyle = y % 48 === 0 ? 'rgba(255,220,170,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 192, 23);
    ctx.fillStyle = dark;
    ctx.fillRect(0, y + 23, 192, 1.5);
  }
  ctx.strokeStyle = 'rgba(20, 8, 2, 0.25)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 40; i++) {
    const y = (i * 19) % 190;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(192, y + ((i % 3) - 1) * 2);
    ctx.stroke();
  }
  return finishTex(c, 2, 2);
}

function makeTungTex(bodyHex: string, trimHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 224);
  ctx.clearRect(0, 0, 64, 224);
  ctx.fillStyle = bodyHex;
  ctx.beginPath();
  ctx.moveTo(8, 4);
  ctx.lineTo(56, 4);
  ctx.lineTo(52, 186);
  ctx.lineTo(32, 220);
  ctx.lineTo(12, 186);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = trimHex;
  for (let y = 26; y < 176; y += 30) {
    ctx.beginPath();
    ctx.moveTo(32, y - 9);
    ctx.lineTo(44, y);
    ctx.lineTo(32, y + 9);
    ctx.lineTo(20, y);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeYiPengLanternTex(hueHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(96, 128);
  ctx.clearRect(0, 0, 96, 128);
  const g = ctx.createRadialGradient(48, 60, 4, 48, 60, 44);
  g.addColorStop(0, '#fffbeb');
  g.addColorStop(0.55, hueHex);
  g.addColorStop(1, 'rgba(180, 60, 10, 0.92)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(48, 60, 34, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(90, 35, 10, 0.55)';
  ctx.lineWidth = 2;
  for (let y = 30; y <= 90; y += 15) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(80, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#d97706';
  ctx.fillRect(30, 14, 36, 7);
  ctx.fillRect(30, 99, 36, 7);
  ctx.strokeStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(36, 106);
  ctx.lineTo(36, 124);
  ctx.moveTo(48, 106);
  ctx.lineTo(48, 126);
  ctx.moveTo(60, 106);
  ctx.lineTo(60, 124);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeLannaMuralWallTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(384, 224);
  const bg = ctx.createLinearGradient(0, 0, 0, 224);
  bg.addColorStop(0, '#3a0d12');
  bg.addColorStop(0.65, '#4b1116');
  bg.addColorStop(1, '#26080b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 384, 224);

  // Gold leaf floral stencil (ลายคำล้านนา)
  ctx.strokeStyle = 'rgba(234, 179, 8, 0.36)';
  ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
  ctx.lineWidth = 2;
  for (let x = 24; x < 384; x += 48) {
    for (let y = 32; y < 185; y += 46) {
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x, y + 16);
      ctx.lineTo(x - 8, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(0, 190, 384, 6);
  ctx.fillRect(0, 6, 384, 5);
  return finishTex(c, 2, 1);
}

function makeBuddhaAltarLannaTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 240);
  ctx.clearRect(0, 0, 192, 240);

  // Halo (ฉัพพรรณรังสี)
  const halo = ctx.createRadialGradient(96, 62, 6, 96, 62, 54);
  halo.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
  halo.addColorStop(0.55, 'rgba(234, 179, 8, 0.38)');
  halo.addColorStop(1, 'rgba(234, 179, 8, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(96, 62, 54, 0, Math.PI * 2);
  ctx.fill();

  // Base pedestal
  ctx.fillStyle = '#92400e';
  ctx.fillRect(36, 178, 120, 48);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(30, 170, 132, 12);

  // Seated Phra Sihing torso & crossed legs
  const gold = ctx.createLinearGradient(50, 50, 142, 175);
  gold.addColorStop(0, '#fef08a');
  gold.addColorStop(0.5, '#eab308');
  gold.addColorStop(1, '#a16207');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.moveTo(38, 170);
  ctx.quadraticCurveTo(44, 138, 96, 138);
  ctx.quadraticCurveTo(148, 138, 154, 170);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, 142);
  ctx.lineTo(74, 86);
  ctx.lineTo(118, 86);
  ctx.lineTo(128, 142);
  ctx.closePath();
  ctx.fill();

  // Head + Ushnisha flame (เกศมาลาแบบสิงห์หนึ่งล้านนา)
  ctx.beginPath();
  ctx.arc(96, 66, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(88, 48);
  ctx.lineTo(96, 22);
  ctx.lineTo(104, 48);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeLannaSinghaTex(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(160, 224);
  ctx.clearRect(0, 0, 160, 224);

  // Carved Lanna Sandstone Singha Guardian Lion (สิงห์ล้านนาหน้าคุ้มหลวง)
  const stoneG = ctx.createLinearGradient(30, 20, 130, 210);
  stoneG.addColorStop(0, '#e7e5e4');
  stoneG.addColorStop(0.55, '#a8a29e');
  stoneG.addColorStop(1, '#57534e');

  // Curled flame tail on left
  ctx.strokeStyle = '#78716c';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(42, 185);
  ctx.bezierCurveTo(14, 150, 18, 95, 42, 82);
  ctx.stroke();

  // Haunches & upright muscular chest
  ctx.fillStyle = stoneG;
  ctx.beginPath();
  ctx.ellipse(80, 162, 42, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(52, 82, 56, 82, 18);
  ctx.fill();

  // Seated front paws planted on stone base
  ctx.fillStyle = '#d6d3d1';
  ctx.beginPath();
  ctx.roundRect(50, 148, 18, 62, 7);
  ctx.roundRect(92, 148, 18, 62, 7);
  ctx.fill();

  // Sculpted mane crest + crowned ears + fierce snout
  ctx.fillStyle = '#78716c';
  ctx.beginPath();
  ctx.arc(80, 62, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = stoneG;
  ctx.beginPath();
  ctx.arc(80, 65, 25, 0, Math.PI * 2);
  ctx.fill();

  // Flame crest & Lanna ears
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.moveTo(72, 32);
  ctx.lineTo(80, 12);
  ctx.lineTo(88, 32);
  ctx.closePath();
  ctx.fill();
  // Eyes & fangs
  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.arc(69, 60, 4, 0, Math.PI * 2);
  ctx.arc(91, 60, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(66, 74, 28, 8);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(68, 74, 5, 6);
  ctx.fillRect(87, 74, 5, 6);
  // Gold filigree collar
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(56, 94, 48, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a clean, airtight multi-tier Lanna gable roof with extruded triangular pediments (zero protruding cones). */
function buildLannaTieredRoof(
  parent: THREE.Object3D,
  x: number,
  baseY: number,
  z: number,
  width: number,
  depth: number,
  roofMat: THREE.Material,
  goldMat: THREE.Material,
  trimMat: THREE.Material,
  tiers = 2,
  withKalaeHorns = false,
  hornMat?: THREE.Material
): void {
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);

  let topRidgeY = 0;
  let topHalfW = width * 0.48;

  for (let t = 0; t < tiers; t++) {
    const scale = 1 - t * 0.22;
    const w = width * scale;
    const d = depth * (1 - t * 0.2);
    const yOff = t * (0.52 + depth * 0.065);
    const halfSpan = d * 0.48;
    const ridgeRise = d * 0.26;
    const slopeLen = Math.hypot(halfSpan, ridgeRise) + 0.24;
    const pitch = Math.atan2(ridgeRise, halfSpan);

    const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, slopeLen), roofMat);
    frontSlope.position.set(0, yOff + ridgeRise * 0.5, halfSpan * 0.5);
    frontSlope.rotation.x = pitch;

    const backSlope = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, slopeLen), roofMat);
    backSlope.position.set(0, yOff + ridgeRise * 0.5, -halfSpan * 0.5);
    backSlope.rotation.x = -pitch;

    const fasciaF = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.09, 0.14), trimMat);
    fasciaF.position.set(0, yOff - 0.02, halfSpan + 0.06);
    const fasciaB = fasciaF.clone();
    fasciaB.position.z = -halfSpan - 0.06;

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.13, 0.16), goldMat);
    ridge.position.set(0, yOff + ridgeRise + 0.03, 0);

    grp.add(frontSlope, backSlope, fasciaF, fasciaB, ridge);

    // Recessed upright triangular gable end walls strictly within [-halfSpan, +halfSpan]
    const triShape = new THREE.Shape();
    triShape.moveTo(-halfSpan * 0.94, 0);
    triShape.lineTo(halfSpan * 0.94, 0);
    triShape.lineTo(0, ridgeRise * 0.95);
    triShape.closePath();

    const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.14, bevelEnabled: false });
    triGeo.rotateY(Math.PI / 2);

    [-w * 0.48, w * 0.48 - 0.14].forEach((gx, idx) => {
      const gable = new THREE.Mesh(triGeo, trimMat);
      gable.position.set(gx, yOff, 0);
      grp.add(gable);

      // Subtle Chofa finial only on temple / non-Kalae roofs
      if (!withKalaeHorns || t < tiers - 1) {
        const edgeX = idx === 0 ? -w * 0.49 : w * 0.49;
        const chofa = new THREE.Mesh(new THREE.ConeGeometry(0.09 * scale, 0.52 * scale, 6), goldMat);
        chofa.position.set(edgeX, yOff + ridgeRise + 0.24 * scale, 0);
        chofa.rotation.z = edgeX > 0 ? -0.22 : 0.22;
        grp.add(chofa);
      }
    });

    topRidgeY = yOff + ridgeRise;
    topHalfW = w * 0.485;
  }

  // Authentic crossed-horn Lanna Kalae seated strictly on the left & right ridge peaks
  if (withKalaeHorns) {
    const hMat = hornMat ?? trimMat;
    [-topHalfW, topHalfW].forEach((gx) => {
      [-1, 1].forEach((s) => {
        const horn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.11), hMat);
        horn.position.set(gx, topRidgeY + 0.18, s * 0.18);
        horn.rotation.x = s * 0.42;
        grp.add(horn);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), goldMat);
        tip.position.set(gx, topRidgeY + 0.56, s * 0.36);
        tip.rotation.x = s * 0.42;
        grp.add(tip);
      });
    });
  }

  parent.add(grp);
}

function addLannaLanternPost(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  lanternTex: THREE.CanvasTexture,
  swayingLanterns: THREE.Group[]
): void {
  const holder = new THREE.Group();
  holder.position.set(x, y, z);

  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.45, 5),
    new THREE.MeshBasicMaterial({ color: '#78350f' })
  );
  cord.position.y = -0.22;
  holder.add(cord);

  const spr = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: lanternTex,
      transparent: true,
      depthWrite: false,
    })
  );
  spr.position.y = -0.68;
  spr.scale.set(0.62, 0.85, 1);
  holder.add(spr);

  parent.add(holder);
  swayingLanterns.push(holder);
}

/** Shared surface height across road, Ang Kaew Red Bridge, and Doi Suthep Forest Temple climb. */
export function getNorthernSurfaceY(x: number): number {
  if (x >= -18.5 && x <= 34.5) {
    if (x >= -0.85 && x <= 12.85) {
      const t = (x - 6) / 6.85;
      return 0.64 + Math.max(0, 1 - t * t) * 0.42;
    }
    return 0.45;
  }
  if (x > 132.0) {
    if (x >= 164.0) return 5.4;
    const p = (x - 132.0) / 32.0;
    return (0.5 - 0.5 * Math.cos(Math.PI * p)) * 5.4;
  }
  return 0;
}

/** Builds all multi-part, textured 2.5D Chiang Mai / Lanna exterior landmarks & environment. */
export function createChiangMaiRedTruck(
  wheelsOut?: THREE.Mesh[],
  withHeadlightGlow = true
): THREE.Group {
  const truckGroup = new THREE.Group();
  const redPaint = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.34, metalness: 0.25 });
  const darkRedMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.78 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.75 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.92 });
  const benchMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.75 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 });

  // Chassis + chrome front & rear bumpers + rear boarding step
  addPartBox(truckGroup, 4.4, 0.2, 1.84, darkIronMat, 0, 0.42, 0);
  addPartBox(truckGroup, 0.14, 0.18, 1.88, chromeMat, 2.24, 0.5, 0);
  addPartBox(truckGroup, 0.14, 0.16, 1.88, chromeMat, -2.24, 0.48, 0);
  addPartBox(truckGroup, 0.28, 0.06, 1.15, chromeMat, -2.32, 0.34, 0);

  // Pickup truck cab (hood, chrome grille, windshield, side windows & mirrors)
  addPartBox(truckGroup, 1.48, 0.82, 1.72, redPaint, 1.44, 0.92, 0);
  addPartBox(truckGroup, 0.08, 0.42, 1.12, chromeMat, 2.2, 0.92, 0);
  addPartBox(truckGroup, 1.14, 0.66, 1.66, redPaint, 1.24, 1.62, 0);
  addPartBox(truckGroup, 0.14, 0.54, 1.5, glassMat, 1.82, 1.58, 0);
  [-0.84, 0.84].forEach((mz) => {
    addPartBox(truckGroup, 0.68, 0.46, 0.06, glassMat, 1.25, 1.58, mz);
    addPartBox(truckGroup, 0.1, 0.16, 0.12, darkIronMat, 1.68, 1.4, mz * 1.12);
  });

  // Songthaew passenger cargo bed + classic yellow Chiang Mai side stripe
  addPartBox(truckGroup, 2.78, 0.72, 1.8, redPaint, -0.78, 0.9, 0);
  [-0.91, 0.91].forEach((sz) => {
    addPartBox(truckGroup, 2.72, 0.1, 0.03, stripeMat, -0.78, 1.14, sz);
    addPartBox(truckGroup, 1.38, 0.08, 0.03, stripeMat, 1.42, 1.14, sz * 0.96);
  });

  // Interior wooden/padded benches + twin chrome rear grab poles + warm dome light
  [-0.62, 0.62].forEach((bz) => {
    addPartBox(truckGroup, 2.35, 0.14, 0.42, benchMat, -0.78, 0.86, bz);
    addPartBox(truckGroup, 2.35, 0.24, 0.08, darkRedMat, -0.78, 1.05, bz * 1.28);
    addPartBox(truckGroup, 0.05, 1.2, 0.05, chromeMat, -2.14, 1.48, bz * 0.72);
  });
  const domeLight = new THREE.PointLight('#fde68a', 1.1, 4.5);
  domeLight.position.set(-0.78, 1.92, 0);
  truckGroup.add(domeLight);

  // Roof canopy + window pillars + horizontal chrome window rails
  addPartBox(truckGroup, 2.82, 0.14, 1.84, redPaint, -0.78, 2.08, 0);
  [-2.08, -1.2, -0.35, 0.48].forEach((px) => {
    addPartBox(truckGroup, 0.1, 0.88, 0.1, redPaint, px, 1.62, 0.84);
    addPartBox(truckGroup, 0.1, 0.88, 0.1, redPaint, px, 1.62, -0.84);
  });
  [-0.86, 0.86].forEach((rz) => {
    addPartBox(truckGroup, 2.65, 0.04, 0.04, chromeMat, -0.78, 1.54, rz);
  });

  // Chrome roof rack + Chiang Mai route board
  addPartBox(truckGroup, 2.45, 0.08, 1.54, chromeMat, -0.78, 2.21, 0);
  const signTex = makeAyutthayaSignTex('#ffffff', '#b91c1c', '#991b1b', 'รถแดงเชียงใหม่ 30 บ.', 'มช. • นิมมาน • วัดพระธาตุ');
  [-0.82, 0.82].forEach((sz) => {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.52),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    sign.position.set(-0.78, 2.48, sz);
    truckGroup.add(sign);
  });

  // Headlights, taillights & Chiang Mai license plates
  const hlMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const tlMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const plateMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  [-0.58, 0.58].forEach((lz) => {
    addPartBox(truckGroup, 0.08, 0.2, 0.26, hlMat, 2.19, 0.9, lz);
    addPartBox(truckGroup, 0.08, 0.16, 0.22, tlMat, -2.19, 0.84, lz);
  });
  addPartBox(truckGroup, 0.04, 0.18, 0.42, plateMat, 2.26, 0.54, 0);
  addPartBox(truckGroup, 0.04, 0.18, 0.42, plateMat, -2.26, 0.62, 0);

  // 4 detailed wheels with silver hubcaps
  [1.35, -1.35].forEach((wx) => {
    [-0.92, 0.92].forEach((wz) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.24, 14), tireMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.4, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 8), chromeMat);
      wheel.add(hub);
      truckGroup.add(wheel);
      wheelsOut?.push(wheel);
    });
  });

  if (withHeadlightGlow) {
    const truckLight = new THREE.PointLight('#fde68a', 1.35, 9);
    truckLight.position.set(2.85, 1.0, 0.4);
    truckGroup.add(truckLight);
  }
  return truckGroup;
}

export function buildNorthernLandmarks(outdoorGroup: THREE.Group): NorthernLandmarkHandles {
  const grassTex = makeGrassGroundTex();
  const waterTex = makeAngKaewWaterTex();
  const curbTex = makeSidewalkCurbTex();
  const roadTex = createThaiRoadTexture();
  roadTex.repeat.set(36, 1);

  const wallTex = createThaiWallTexture(false);
  const brickTex = makeAyutthayaBrickTex(3, 2);
  const roofLannaTex = makeAyutthayaRoofTex('#1a3a4a', '#2c596f', '#d97706');
  const roofCrimsonTex = makeAyutthayaRoofTex('#69191c', '#99272b', '#f59e0b');
  const roofSlateTex = makeAyutthayaRoofTex('#2e3846', '#475569', '#94a3b8');
  const teakTex = makeTeakPlankTex('#472716', '#211007');
  const teakDarkTex = makeTeakPlankTex('#2d180e', '#140904');
  const awningTex = createMarketAwningTexture();
  const muralTex = makeLannaMuralWallTex();

  const lanternOrangeTex = makeYiPengLanternTex('#fb923c');
  const lanternGoldTex = makeYiPengLanternTex('#facc15');
  const lanternWhiteTex = makeYiPengLanternTex('#fef3c7');
  const tungWhiteTex = makeTungTex('#f8fafc', '#d97706');
  const tungGoldTex = makeTungTex('#b91c1c', '#facc15');

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.92 });
  const limePlasterMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88 });
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.92 });
  const teakMat = new THREE.MeshStandardMaterial({ map: teakTex, roughness: 0.82 });
  const darkTeakMat = new THREE.MeshStandardMaterial({ map: teakDarkTex, roughness: 0.86 });
  const roofLannaMat = new THREE.MeshStandardMaterial({ map: roofLannaTex, roughness: 0.72 });
  const roofCrimsonMat = new THREE.MeshStandardMaterial({ map: roofCrimsonTex, roughness: 0.72 });
  const roofSlateMat = new THREE.MeshStandardMaterial({ map: roofSlateTex, roughness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.65, roughness: 0.28 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.7 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.45 });

  const redTruckWheels: THREE.Mesh[] = [];
  const swayingLanterns: THREE.Group[] = [];
  const candleFlames: THREE.Mesh[] = [];

  // ═══ 1. Ground Terrain (PBR), Textured Road (PBR Wet Asphalt) & Campus Red-White Curbs ═══
  const pbrMats = getNorthernPbrMaterials();
  const terrain = new THREE.Mesh(
    new THREE.PlaneGeometry(430, 78),
    pbrMats.grass
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.set(48, -0.02, -4);
  terrain.receiveShadow = true;
  outdoorGroup.add(terrain);

  // Left & Right asphalt road segments divided by Ang Kaew Lake (-18 .. +34)
  const makeRoadSpan = (x1: number, x2: number) => {
    const w = x2 - x1;
    const cx = (x1 + x2) / 2;
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(w, 4.8),
      pbrMats.road
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(cx, 0.015, 0.15);
    road.receiveShadow = true;
    outdoorGroup.add(road);

    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.16, 2.2),
      new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.88 })
    );
    sidewalk.position.set(cx, 0.08, -2.9);
    sidewalk.receiveShadow = true;
    outdoorGroup.add(sidewalk);
  };
  makeRoadSpan(-130, -18.2);
  makeRoadSpan(34.2, 148);
  void grassTex;
  void roadTex;

  // ═══ 2. Noise-Displaced Doi Suthep Mountain Range & Lathe-Sculpted Glowing Chedi ═══
  const doiRange = createNoiseDisplacedDoiSuthep();
  outdoorGroup.add(doiRange.group);

  // Glowing distant Wat Phra That Doi Suthep seated EXACTLY on the summit of the noise-displaced ridge!
  const doiGroup = new THREE.Group();
  doiGroup.position.set(-12, doiRange.peakY - 0.15, -29.0);
  const doiBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 2.2), trimMat);
  const doiChedi = createLatheDoiSuthepChedi(0.95);
  doiChedi.position.y = 0.42;
  const doiChediGlow = new THREE.PointLight('#fbbf24', 3.2, 34);
  doiChediGlow.position.set(0, 2.4, 2.2);
  const doiKalae = createExtrudedLannaKalae(1.0);
  doiKalae.position.set(0, 1.0, 1.3);
  doiGroup.add(doiBase, doiChedi, doiChediGlow, doiKalae);
  outdoorGroup.add(doiGroup);

  // Procedural Overhead Wires & Curved Gooseneck Chiang Mai Streetlamps + Volumetric Haze Cones
  const lampSys = createNorthernLampsAndWires();
  outdoorGroup.add(lampSys.group);

  // GPU Instanced Highland Pine Forest, Ang Kaew Lotus Pads/Blooms & Wat Pa Bamboo (ZERO walkway grass!)
  const instancedFoliage = createNorthernInstancedFoliage();
  outdoorGroup.add(instancedFoliage.group);

  // Volumetric God Rays & Moonbeam Shafts + Yi Peng Khom Loi Sky Lanterns / Petals / Mist Particles
  const volumetricShafts = createNorthernVolumetricShafts();
  outdoorGroup.add(volumetricShafts.group);
  const particles = createNorthernParticleSystems();
  outdoorGroup.add(particles.group);

  // ═══ 3. Ang Kaew Reservoir (Custom GLSL Water Shader!) & Iconic Arched Red Bridge (x = -18..+34, center +6) ═══
  const angKaewWater = createAngKaewWaterShader();
  outdoorGroup.add(angKaewWater.mesh);

  // Concrete embankments framing Ang Kaew edges
  [-18.3, 34.3].forEach((bx) => {
    addPartBox(outdoorGroup, 0.9, 0.55, 8.8, stoneMat, bx, 0.26, -0.2);
  });
  addPartBox(outdoorGroup, 53.6, 0.5, 1.1, stoneMat, 8, 0.24, -4.6);

  // Red Bridge (สะพานแดงอ่างแก้ว) centered at x = +6 (player walk span -1..+13, pier hiding spot underneath/beside)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(6, 0, 0);
  const redBridgeMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.58, metalness: 0.2 });
  const bridgeWoodMat = new THREE.MeshStandardMaterial({ map: teakTex, roughness: 0.85 });

  // Heavy masonry piers (ตอม่อสะพานแดง) + pier footings
  [-6.2, -3.1, 0, 3.1, 6.2].forEach((px) => {
    addPartBox(bridgeGroup, 0.72, 1.1, 3.6, stoneMat, px, 0.22, 0);
    addPartBox(bridgeGroup, 0.52, 0.8, 3.1, redBridgeMat, px, 0.58, 0);
  });

  // Slightly arched multi-segment timber bridge deck (-1 .. +13 in world X)
  const segCount = 15;
  for (let i = 0; i < segCount; i++) {
    const t = (i / (segCount - 1)) * 2 - 1; // -1 .. 1
    const sx = t * 6.8;
    const archY = 0.56 + (1 - t * t) * 0.42;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.16, 3.4), bridgeWoodMat);
    seg.position.set(sx, archY, 0);
    seg.rotation.z = -t * 0.11;
    bridgeGroup.add(seg);

    // Side red steel handrail posts & top rail bars
    [-1.58, 1.58].forEach((rz) => {
      addPartBox(bridgeGroup, 0.12, 0.92, 0.12, redBridgeMat, sx, archY + 0.48, rz);
      addPartBox(bridgeGroup, 1.06, 0.1, 0.12, redBridgeMat, sx, archY + 0.94, rz);
      addPartBox(bridgeGroup, 1.06, 0.06, 0.08, redBridgeMat, sx, archY + 0.52, rz);
    });
  }
  // Vintage twin-globe bridge lamp posts
  [-5.2, 0, 5.2].forEach((lx) => {
    addPartBox(bridgeGroup, 0.1, 2.3, 0.1, darkIronMat, lx, 1.75, -1.62);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#fde68a' })
    );
    bulb.position.set(lx, 2.95, -1.62);
    bridgeGroup.add(bulb);
    if (lx === 0) {
      const bl = new THREE.PointLight('#fbbf24', 1.8, 13);
      bl.position.set(0, 3.1, -0.6);
      bridgeGroup.add(bl);
    }
  });
  outdoorGroup.add(bridgeGroup);

  // Continuous Ang Kaew Timber Pier Boardwalk connecting both roadsides (-18.4..-0.8 and +12.8..+34.4)
  const buildPierSpan = (x1: number, x2: number) => {
    const pw = x2 - x1;
    const px = (x1 + x2) / 2;
    addPartBox(outdoorGroup, pw, 0.18, 3.5, bridgeWoodMat, px, 0.36, 0.18);
    addPartBox(outdoorGroup, pw + 0.1, 0.1, 0.16, darkTeakMat, px, 0.42, -1.48); // lakeside rear curb
    addPartBox(outdoorGroup, pw + 0.1, 0.1, 0.16, darkTeakMat, px, 0.42, 1.84); // foreground edge beam
    // Support pilings & back safety rail so player stands solidly above Ang Kaew water
    for (let sx = x1 + 0.8; sx <= x2 - 0.6; sx += 2.8) {
      addPartBox(outdoorGroup, 0.28, 0.5, 3.2, stoneMat, sx, 0.12, 0.18);
      addPartBox(outdoorGroup, 0.12, 0.86, 0.12, redBridgeMat, sx, 0.82, -1.48);
    }
    addPartBox(outdoorGroup, pw, 0.08, 0.1, redBridgeMat, px, 1.24, -1.48);
    addPartBox(outdoorGroup, pw, 0.05, 0.07, redBridgeMat, px, 0.84, -1.48);
  };
  buildPierSpan(-18.5, -0.85);
  buildPierSpan(12.85, 34.5);

  // ═══ 4. CMU Girls' Dormitory (x = -104) & Parked Bicycle (x = -98) ═══
  const dormGroup = new THREE.Group();
  dormGroup.position.set(-104, 0, -6.2);
  addPartBox(dormGroup, 13.6, 0.45, 5.8, stoneMat, 0, 0.22, 0); // elevated plinth
  addPartBox(dormGroup, 12.8, 7.6, 5.0, limePlasterMat, 0, 4.15, 0); // 3 floors
  // Floor overhang ledges
  [2.75, 5.35].forEach((ly) => {
    addPartBox(dormGroup, 13.2, 0.24, 5.35, stoneMat, 0, ly, 0.12);
  });
  buildLannaTieredRoof(dormGroup, 0, 7.95, 0, 14.0, 5.8, roofCrimsonMat, goldMat, trimMat, 2);

  // Dorm windows (3 rows x 4 columns)
  const litWinMat = new THREE.MeshStandardMaterial({ map: createThaiWindowTexture(true), emissive: '#b45309', emissiveIntensity: 0.45 });
  const darkWinMat = new THREE.MeshStandardMaterial({ map: createThaiWindowTexture(false), roughness: 0.5 });
  [-4.3, -1.6, 1.6, 4.3].forEach((wx, col) => {
    [1.6, 4.05, 6.45].forEach((wy, row) => {
      if (row === 0 && Math.abs(wx) < 2) return; // entry porch
      const isLit = (col + row) % 2 === 1 || (col === 2 && row === 1);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.2), isLit ? litWinMat : darkWinMat);
      win.position.set(wx, wy, 2.52);
      dormGroup.add(win);
      // AC box on select rooms
      if (isLit) addPartBox(dormGroup, 0.62, 0.42, 0.25, trimMat, wx + 0.55, wy - 0.55, 2.62);
    });
  });

  // Dorm entrance canopy & double louver door at x = -104
  addPartBox(dormGroup, 3.4, 0.2, 1.4, trimMat, 0, 2.65, 2.85);
  [-1.4, 1.4].forEach((px) => addPartBox(dormGroup, 0.22, 2.45, 0.22, trimMat, px, 1.35, 3.35));
  const dormDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 2.3),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('หอ 4 หญิง', false) })
  );
  dormDoor.position.set(0, 1.35, 2.53);
  dormGroup.add(dormDoor);

  const dormSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 1.05),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#1e293b', '#eab308', '#fef08a', 'หอพักหญิง 4 มช.', 'เขตห้ามชายเข้า • ประตู 18:00 น.') })
  );
  dormSign.position.set(0, 3.25, 2.58);
  dormGroup.add(dormSign);
  const dormLight = new THREE.PointLight('#fed7aa', 1.4, 10);
  dormLight.position.set(0, 2.4, 3.2);
  dormGroup.add(dormLight);
  outdoorGroup.add(dormGroup);

  // Bicycle Shed + Detailed Parked Bicycle (x = -98)
  const bikeShed = new THREE.Group();
  bikeShed.position.set(-98, 0, -3.9);
  [-1.2, 1.2].forEach((px) => addPartBox(bikeShed, 0.1, 2.1, 0.1, darkIronMat, px, 1.05, -0.45));
  const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 1.5), roofSlateMat);
  shedRoof.position.set(0, 2.1, 0);
  shedRoof.rotation.x = 0.15;
  bikeShed.add(shedRoof);
  outdoorGroup.add(bikeShed);

  const bikeHandle = buildNorthernBikeMesh();
  const bikeGroup = bikeHandle.group;
  bikeGroup.position.set(-98, 0, -2.55);
  outdoorGroup.add(bikeGroup);

  // ═══ 5. Kad Mua Night Market (x = -84) ═══
  const kadGroup = new THREE.Group();
  kadGroup.position.set(-84, 0, -4.6);
  // Timber market frame
  [-3.8, -1.3, 1.3, 3.8].forEach((px) => {
    addPartBox(kadGroup, 0.16, 2.95, 0.16, teakMat, px, 1.48, -1.2);
    addPartBox(kadGroup, 0.14, 2.55, 0.14, teakMat, px, 1.28, 1.2);
  });
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.12, 3.1),
    new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.75 })
  );
  awning.position.set(0, 2.75, 0.1);
  awning.rotation.x = 0.2;
  kadGroup.add(awning);

  // Stall counter + steaming Khao Soi / Khanom Jeen steel soup pots
  addPartBox(kadGroup, 7.2, 0.92, 1.15, darkTeakMat, 0, 0.46, 0.55);
  addPartBox(kadGroup, 7.3, 0.08, 1.25, trimMat, 0, 0.95, 0.55);
  const potMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.22 });
  [-2.2, -1.2, 1.1, 2.0].forEach((px) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.36, 10), potMat);
    pot.position.set(px, 1.16, 0.55);
    kadGroup.add(pot);
  });
  // Plastic red street stools in front
  const stoolMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
  [-2.4, -0.4, 1.8].forEach((sx) => {
    addPartBox(kadGroup, 0.36, 0.42, 0.36, stoolMat, sx, 0.21, 1.55);
  });
  const kadSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 0.95),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#fff7ed', '#b91c1c', '#9a3412', 'กาดมั่วหน้ามอ • ป้าคำ', 'ข้าวซอย • ขนมจีนน้ำเงี้ยว • แคบหมู') })
  );
  kadSign.position.set(0, 3.35, 1.15);
  kadGroup.add(kadSign);

  // Front eave fascia beam supporting hanging Kad Mua lanterns cleanly
  addPartBox(kadGroup, 7.8, 0.1, 0.12, darkTeakMat, 0, 2.48, 1.38);
  addLannaLanternPost(kadGroup, -3.3, 2.48, 1.38, lanternOrangeTex, swayingLanterns);
  addLannaLanternPost(kadGroup, -1.75, 2.48, 1.38, lanternGoldTex, swayingLanterns);
  addLannaLanternPost(kadGroup, 1.75, 2.48, 1.38, lanternGoldTex, swayingLanterns);
  addLannaLanternPost(kadGroup, 3.3, 2.48, 1.38, lanternOrangeTex, swayingLanterns);
  const kadLight = new THREE.PointLight('#fb923c', 2.0, 12);
  kadLight.position.set(0, 2.2, 1.5);
  kadGroup.add(kadLight);
  outdoorGroup.add(kadGroup);

  // ═══ 6. Chiang Mai Red Songthaew Stand (x = -70) ═══
  const truckGroup = createChiangMaiRedTruck(redTruckWheels, true);
  truckGroup.position.set(-70, 0, -2.3);
  outdoorGroup.add(truckGroup);

  // ═══ 7. Sala Tham CMU Pavilion (x = -44) ═══
  const salaGroup = new THREE.Group();
  salaGroup.position.set(-44, 0, -5.6);
  addPartBox(salaGroup, 10.6, 0.72, 6.2, trimMat, 0, 0.36, 0);
  addPartBox(salaGroup, 11.4, 0.32, 6.9, stoneMat, 0, 0.16, 0.25);
  // Front stairs
  addPartBox(salaGroup, 3.2, 0.35, 1.1, trimMat, 0, 0.18, 3.4);
  // 8 fluted Lanna columns
  [-4.4, -1.6, 1.6, 4.4].forEach((px) => {
    [-2.4, 2.4].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.85, 10), trimMat);
      col.position.set(px, 2.6, pz);
      salaGroup.add(col);
      addPartBox(salaGroup, 0.62, 0.24, 0.62, goldMat, px, 4.42, pz);
    });
  });
  buildLannaTieredRoof(salaGroup, 0, 4.55, 0, 11.4, 6.8, roofLannaMat, goldMat, trimMat, 3, true, darkTeakMat);

  // White ceremonial Tung banners flanking Sala Tham
  [-5.1, 5.1].forEach((tx) => {
    addPartBox(salaGroup, 0.08, 4.4, 0.08, teakMat, tx, 2.2, 3.1);
    const tung = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 2.55),
      new THREE.MeshBasicMaterial({ map: tungWhiteTex, transparent: true, side: THREE.DoubleSide })
    );
    tung.position.set(tx, 2.9, 3.16);
    salaGroup.add(tung);
  });
  const salaSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.9),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#f8fafc', '#d97706', '#0f172a', 'ศาลาธรรม มช.', 'เขตอภัยทาน • จุดหลบภัยยามวิกาล') })
  );
  salaSign.position.set(0, 4.25, 2.62);
  salaGroup.add(salaSign);
  const salaLight = new THREE.PointLight('#fef3c7', 1.8, 12);
  salaLight.position.set(0, 3.2, 1.5);
  salaGroup.add(salaLight);
  outdoorGroup.add(salaGroup);

  // ═══ 8. Lanna Heritage Museum (x = +46) ═══
  const musGroup = new THREE.Group();
  musGroup.position.set(46, 0, -5.8);
  addPartBox(musGroup, 10.2, 0.45, 5.6, brickMat, 0, 0.22, 0);
  // Stilt pillars + raised teak gallery
  [-4.4, -1.5, 1.5, 4.4].forEach((px) => {
    addPartBox(musGroup, 0.28, 1.8, 0.28, darkTeakMat, px, 1.3, 2.4);
  });
  addPartBox(musGroup, 9.6, 3.9, 4.8, teakMat, 0, 2.45, 0);
  addPartBox(musGroup, 10.2, 0.25, 1.4, darkTeakMat, 0, 1.15, 2.65); // front veranda deck
  addPartBox(musGroup, 2.4, 1.1, 1.3, teakMat, 0, 0.55, 3.25); // stairs

  const musDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 2.2),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('พิพิธภัณฑ์') })
  );
  musDoor.position.set(0, 2.25, 2.42);
  musGroup.add(musDoor);

  [-3.0, 3.0].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.3), litWinMat);
    win.position.set(wx, 2.55, 2.42);
    musGroup.add(win);
  });
  buildLannaTieredRoof(musGroup, 0, 4.4, 0, 10.8, 5.6, roofLannaMat, goldMat, teakMat, 2, true, darkTeakMat);

  // Antique terracotta oil jars beside museum stairs
  const jarMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.72 });
  [-2.1, 2.1].forEach((jx) => {
    const jar = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), jarMat);
    jar.position.set(jx, 0.58, 3.05);
    jar.scale.set(1, 1.25, 1);
    musGroup.add(jar);
  });
  const musSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.95),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#2e1a12', '#d97706', '#fde68a', 'หอแสดงเรือนโบราณล้านนา', 'คลังเอกสารคุ้มหลวง (ล็อคหลัง 18:00)') })
  );
  musSign.position.set(0, 4.15, 2.5);
  musGroup.add(musSign);
  addLannaLanternPost(musGroup, -4.4, 3.8, 2.8, lanternGoldTex, swayingLanterns);
  addLannaLanternPost(musGroup, 4.4, 3.8, 2.8, lanternGoldTex, swayingLanterns);
  const musLight = new THREE.PointLight('#fbbf24', 1.4, 11);
  musLight.position.set(0, 2.8, 3.2);
  musGroup.add(musLight);
  outdoorGroup.add(musGroup);

  // ═══ 9. Ancient Lanna Brick Archway / ประตูโขง (x = +70) ═══
  const archGroup = new THREE.Group();
  archGroup.position.set(70, 0, -4.6);
  // Twin thick ancient brick buttress piers + stepped chedi crown
  [-2.1, 2.1].forEach((px) => {
    addPartBox(archGroup, 1.85, 5.2, 2.2, brickMat, px, 2.6, 0);
    addPartBox(archGroup, 2.15, 0.45, 2.45, stoneMat, px, 0.22, 0);
  });
  // Stepped lintel vault & mossy pediment
  addPartBox(archGroup, 6.4, 1.35, 2.3, brickMat, 0, 4.65, 0);
  addPartBox(archGroup, 4.4, 1.15, 1.9, brickMat, 0, 5.85, 0);
  addPartBox(archGroup, 2.2, 0.95, 1.6, brickMat, 0, 6.85, 0);
  const archSpire = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.9, 6), brickMat);
  archSpire.position.set(0, 8.15, 0);
  archGroup.add(archSpire);

  // Flickering terracotta Pang Prathip lamps along archway base
  [-2.4, -1.6, 1.6, 2.4].forEach((lx) => {
    const lamp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 5), new THREE.MeshBasicMaterial({ color: '#fb923c' }));
    lamp.position.set(lx, 0.62, 1.25);
    archGroup.add(lamp);
    candleFlames.push(lamp);
  });
  const archLight = new THREE.PointLight('#ea580c', 1.3, 9);
  archLight.position.set(0, 1.4, 1.5);
  archGroup.add(archLight);
  outdoorGroup.add(archGroup);

  // ═══ 10. Royal Koom Kalae Palace / คุ้มหลวงเจ้านาง (x = +94) ═══
  const koomGroup = new THREE.Group();
  koomGroup.position.set(94, 0, -6.2);
  addPartBox(koomGroup, 13.6, 0.85, 6.8, brickMat, 0, 0.42, 0);
  addPartBox(koomGroup, 4.2, 0.82, 2.1, brickMat, 0, 0.41, 3.6); // wide stone stairway
  addPartBox(koomGroup, 12.6, 4.8, 5.6, darkTeakMat, 0, 3.25, 0);
  addPartBox(koomGroup, 11.4, 3.2, 4.6, muralTexMatHelper(muralTex), 0, 6.2, -0.35);

  // Carved crimson-gold double palace doors
  const koomDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 2.9),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('คุ้มหลวง', true) })
  );
  koomDoor.position.set(0, 2.35, 2.84);
  koomGroup.add(koomDoor);

  // Ornate gilded columns along palace gallery
  [-5.2, -2.5, 2.5, 5.2].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.6, 10), darkTeakMat);
    col.position.set(px, 3.1, 2.95);
    koomGroup.add(col);
    addPartBox(koomGroup, 0.56, 0.22, 0.56, goldMat, px, 5.25, 2.95);
  });

  // Grand double tiered roofs + towering crossed Kalae horns
  buildLannaTieredRoof(koomGroup, 0, 5.65, 0.2, 13.8, 6.4, roofCrimsonMat, goldMat, darkTeakMat, 2);
  buildLannaTieredRoof(koomGroup, 0, 7.65, -0.35, 11.8, 5.2, roofCrimsonMat, goldMat, darkTeakMat, 2, true, darkTeakMat);

  // Carved sandstone Guardian Lanna Lions (สิงห์คู่ล้านนา) on stepped stone plinths + flickering bronze lamps
  const singhaTex = makeLannaSinghaTex();
  const singhaMat = new THREE.MeshStandardMaterial({
    map: singhaTex,
    transparent: true,
    alphaTest: 0.4,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  [-2.35, 2.35].forEach((sx) => {
    addPartBox(koomGroup, 1.05, 0.25, 1.15, stoneMat, sx, 0.12, 4.1);
    addPartBox(koomGroup, 0.85, 0.65, 0.95, brickMat, sx, 0.56, 4.1);
    const lion = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.62), singhaMat);
    lion.position.set(sx, 1.68, 4.15);
    lion.rotation.y = sx < 0 ? 0.18 : -0.18;
    koomGroup.add(lion);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 6), new THREE.MeshBasicMaterial({ color: '#fb923c' }));
    flame.position.set(sx, 0.98, 4.65);
    koomGroup.add(flame);
    candleFlames.push(flame);
  });
  const koomDoorLight = new THREE.PointLight('#fb923c', 1.8, 11);
  koomDoorLight.position.set(0, 2.3, 3.8);
  koomGroup.add(koomDoorLight);

  // Wrought-iron compound fence flanking front
  [-5.4, 5.4].forEach((fx) => {
    addPartBox(koomGroup, 3.2, 1.35, 0.16, darkIronMat, fx, 0.72, 4.15);
    addPartBox(koomGroup, 0.45, 1.9, 0.45, brickMat, fx + (fx < 0 ? 1.75 : -1.75), 0.95, 4.15);
  });
  const koomSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.05),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#2e0910', '#facc15', '#fef08a', 'คุ้มหลวงเจ้านางกมลทิพย์', 'โบราณสถานต้องห้าม • คลองแม่ข่าเก่า') })
  );
  koomSign.position.set(0, 4.65, 3.05);
  koomGroup.add(koomSign);

  addLannaLanternPost(koomGroup, -4.6, 5.1, 3.25, lanternOrangeTex, swayingLanterns);
  addLannaLanternPost(koomGroup, 4.6, 5.1, 3.25, lanternOrangeTex, swayingLanterns);
  const koomAura = new THREE.PointLight('#a855f7', 1.6, 13);
  koomAura.position.set(0, 3.4, 3.8);
  koomGroup.add(koomAura);
  outdoorGroup.add(koomGroup);

  // ═══ 11. Wat Phra That Wihan (x = +113.2) & Golden Lanna Chedi (x = +121) ═══
  const watGroup = new THREE.Group();
  watGroup.position.set(113.2, 0, -5.8);
  addPartBox(watGroup, 9.6, 0.72, 5.8, trimMat, 0, 0.36, 0);
  addPartBox(watGroup, 8.8, 3.7, 5.0, limePlasterMat, 0, 2.55, 0);
  // Sweeping Naga balustrades flanking temple steps
  [-1.35, 1.35].forEach((nx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 2.4), trimMat);
    rail.position.set(nx, 0.56, 3.3);
    rail.rotation.x = 0.25;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.62, 5), goldMat);
    head.position.set(nx, 0.92, 4.35);
    watGroup.add(rail, head);
  });
  const watDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 2.6),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('พระวิหาร') })
  );
  watDoor.position.set(0, 2.02, 2.52);
  watGroup.add(watDoor);
  buildLannaTieredRoof(watGroup, 0, 4.4, 0, 9.6, 5.8, roofCrimsonMat, goldMat, trimMat, 3);

  // Sacred golden Tung banners beside Wihan entrance
  [-3.6, 3.6].forEach((tx) => {
    addPartBox(watGroup, 0.08, 4.8, 0.08, goldMat, tx, 2.4, 3.1);
    const tung = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 2.7),
      new THREE.MeshBasicMaterial({ map: tungGoldTex, transparent: true, side: THREE.DoubleSide })
    );
    tung.position.set(tx, 3.1, 3.16);
    watGroup.add(tung);
  });
  const watLight = new THREE.PointLight('#fbbf24', 1.8, 12);
  watLight.position.set(0, 3.1, 3.2);
  watGroup.add(watLight);
  outdoorGroup.add(watGroup);

  // Grand Golden Lanna Chedi (x = +121.5)
  const chediGroup = new THREE.Group();
  chediGroup.position.set(121.5, 0, -5.6);
  addPartBox(chediGroup, 5.4, 0.65, 5.4, brickMat, 0, 0.32, 0);
  addPartBox(chediGroup, 4.2, 1.35, 4.2, goldMat, 0, 1.32, 0);
  addPartBox(chediGroup, 3.1, 1.25, 3.1, goldMat, 0, 2.62, 0);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.55, 2.35, 14), goldMat);
  bell.position.y = 4.42;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.75, 4.1, 12), goldMat);
  spire.position.y = 7.45;
  const umbrella = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
  umbrella.position.y = 9.65;
  chediGroup.add(bell, spire, umbrella);
  const chediGlow = new THREE.PointLight('#fde047', 2.4, 18);
  chediGlow.position.set(0, 6.2, 2.6);
  chediGroup.add(chediGlow);
  outdoorGroup.add(chediGroup);

  // ═══ 12. Sacred Bodhi Tree & Ancient Burial Mound (x = +128) ═══
  const bodhiGroup = new THREE.Group();
  bodhiGroup.position.set(128, 0, -4.4);
  const barkMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#14331d', roughness: 0.88 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 1.05, 4.6, 10), barkMat);
  trunk.position.y = 2.3;
  bodhiGroup.add(trunk);
  // Seven-colored sacred silk cloth band wrapped around trunk
  const silkColors = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];
  silkColors.forEach((sc, idx) => {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.8 + (idx % 2) * 0.03, 0.05, 6, 14),
      new THREE.MeshStandardMaterial({ color: sc, roughness: 0.6 })
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.2 + idx * 0.11;
    bodhiGroup.add(band);
  });
  [
    [0, 5.2, 0, 2.7],
    [-1.8, 4.5, 0.4, 2.0],
    [1.8, 4.6, -0.3, 2.1],
    [0.2, 6.4, -0.2, 2.0],
  ].forEach(([cx, cy, cz, cr]) => {
    const crSphere = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), leafMat);
    crSphere.position.set(cx, cy, cz);
    bodhiGroup.add(crSphere);
  });

  // Earth mound + clay candles at root (x = +128)
  const mound = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#3f2e21', roughness: 0.96 })
  );
  mound.position.set(0, 0, 1.65);
  bodhiGroup.add(mound);
  [-0.55, 0, 0.55].forEach((cx) => {
    const cFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.2, 5),
      new THREE.MeshBasicMaterial({ color: '#fb923c' })
    );
    cFlame.position.set(cx, 0.25, 2.65);
    bodhiGroup.add(cFlame);
    candleFlames.push(cFlame);
  });
  outdoorGroup.add(bodhiGroup);

  // ═══ 13. Campus Streetlamps, Yi Peng Lantern Arches & Highland Trees ═══
  const lampXs = [-110, -95.5, -62, -32, -22, 36, 58, 82, 104, 126];
  lampXs.forEach((lx, idx) => {
    const post = new THREE.Group();
    post.position.set(lx, 0, -3.55);
    addPartBox(post, 0.14, 4.4, 0.14, darkIronMat, 0, 2.2, 0);
    addPartBox(post, 0.85, 0.08, 0.08, darkIronMat, 0.35, 4.35, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#fde68a' })
    );
    bulb.position.set(0.7, 4.24, 0);
    post.add(bulb);
    addLannaLanternPost(
      post,
      0.7,
      4.15,
      0.1,
      idx % 2 === 0 ? lanternOrangeTex : lanternWhiteTex,
      swayingLanterns
    );
    outdoorGroup.add(post);
  });

  // Lush organic northern street trees, bamboo groves & background highland forest
  const treePositions = [-115, -94, -77, -56, -34, -22, 36, 61, 80, 105, 124];
  treePositions.forEach((tx, idx) => {
    const tree = build25DStreetTree({ dark: idx % 2 === 1, scale: 0.95 + (idx % 3) * 0.18 });
    tree.position.set(tx, 0, -8.2 - (idx % 3) * 1.4);
    outdoorGroup.add(tree);

    if (idx % 2 === 0) {
      const banana = build25DBananaClump(0.88 + (idx % 2) * 0.22);
      banana.position.set(tx + 3.2, 0, -4.6);
      outdoorGroup.add(banana);
    }
  });

  // Grounded distant highland forest ridge & pine silhouettes with proper trunks along hillside berm
  const hillBerm = new THREE.Mesh(
    new THREE.BoxGeometry(290, 2.2, 6.5),
    new THREE.MeshStandardMaterial({ color: '#102116', roughness: 0.96 })
  );
  hillBerm.position.set(8, 0.6, -13.5);
  outdoorGroup.add(hillBerm);

  const backPineMat = new THREE.MeshStandardMaterial({ color: '#143321', roughness: 0.94 });
  const pineTrunkMat = new THREE.MeshStandardMaterial({ color: '#2b180e', roughness: 0.96 });
  for (let fx = -122; fx <= 134; fx += 8.0) {
    const ph = 4.0 + (Math.abs(fx * 13) % 28) * 0.14;
    const zTree = -12.6 - (Math.abs(fx) % 3);
    const trunkM = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.9, 6), pineTrunkMat);
    trunkM.position.set(fx, 0.95, zTree);
    const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.55, ph * 0.65, 7), backPineMat);
    tier1.position.set(fx, 1.7 + ph * 0.28, zTree);
    const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.12, ph * 0.55, 7), backPineMat);
    tier2.position.set(fx, 2.5 + ph * 0.48, zTree);
    outdoorGroup.add(trunkM, tier1, tier2);
  }

  // Cozy CMU Campus Nimman Coffee Corner "เฮือนกาแฟดอย" (x = -56, scenic atmosphere)
  const cafeGroup = new THREE.Group();
  cafeGroup.position.set(-56, 0, -5.7);
  addPartBox(cafeGroup, 6.8, 0.28, 4.4, teakMat, 0, 0.14, 0);
  addPartBox(cafeGroup, 6.2, 3.3, 3.8, teakMat, 0, 1.9, -0.2);
  buildLannaTieredRoof(cafeGroup, 0, 3.55, -0.2, 7.2, 4.4, roofSlateMat, goldMat, teakMat, 2, true, darkTeakMat);
  const cafeWin = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), litWinMat);
  cafeWin.position.set(0, 1.85, 1.72);
  cafeGroup.add(cafeWin);
  // Outdoor terrace awning + wooden bistro table & glowing string bulbs
  addPartBox(cafeGroup, 6.4, 0.1, 1.6, new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.8 }), 0, 2.55, 2.35);
  [-1.8, 1.8].forEach((tx) => {
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 10), teakMat);
    tbl.position.set(tx, 0.78, 2.5);
    addPartBox(cafeGroup, 0.1, 0.75, 0.1, darkIronMat, tx, 0.38, 2.5);
    cafeGroup.add(tbl);
  });
  const cafeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.72),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#29180f', '#f59e0b', '#fef3c7', 'เฮือนกาแฟดอย 24 ชม.', 'กาแฟดอยช้าง • โกโก้ร้อน') })
  );
  cafeSign.position.set(0, 3.2, 1.85);
  cafeGroup.add(cafeSign);
  const cafeLight = new THREE.PointLight('#fbbf24', 1.3, 10);
  cafeLight.position.set(0, 2.3, 2.7);
  cafeGroup.add(cafeLight);
  outdoorGroup.add(cafeGroup);

  // CMU Campus Clocktower & Stone Courtyard (x = -92)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(-92.5, 0, -6.2);
  addPartBox(towerGroup, 3.2, 0.6, 3.2, stoneMat, 0, 0.3, 0);
  addPartBox(towerGroup, 2.1, 6.4, 2.1, limePlasterMat, 0, 3.5, 0);
  buildLannaTieredRoof(towerGroup, 0, 6.7, 0, 2.9, 2.9, roofLannaMat, goldMat, trimMat, 2);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.62, 16), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
  clockFace.position.set(0, 5.4, 1.07);
  towerGroup.add(clockFace);
  outdoorGroup.add(towerGroup);

  // Overwater Ang Kaew Timber Viewing Pavilions (West x = -14.5 & East x = +28) + Moored Lanna Boat
  [-14.5, 28].forEach((gx, idx) => {
    const gazebo = new THREE.Group();
    gazebo.position.set(gx, 0, -3.3);
    [-1.4, 1.4].forEach((px) => {
      addPartBox(gazebo, 0.18, 2.8, 0.18, darkTeakMat, px, 1.4, 1.2);
      addPartBox(gazebo, 0.18, 2.8, 0.18, darkTeakMat, px, 1.4, -1.2);
    });
    addPartBox(gazebo, 3.4, 0.18, 2.8, teakMat, 0, 0.45, 0);
    buildLannaTieredRoof(gazebo, 0, 2.75, 0, 3.8, 3.2, roofLannaMat, goldMat, teakMat, 2, true, darkTeakMat);
    addLannaLanternPost(gazebo, 0, 2.65, 1.35, idx === 0 ? lanternGoldTex : lanternOrangeTex, swayingLanterns);
    const gl = new THREE.PointLight('#fb923c', 1.4, 11);
    gl.position.set(0, 2.1, 1.6);
    gazebo.add(gl);
    outdoorGroup.add(gazebo);
  });

  // Moored wooden Ang Kaew rowboat floating gracefully in front water (x = -9, z = +3.2)
  const boat = new THREE.Group();
  boat.position.set(-9, 0.08, 3.25);
  boat.rotation.y = 0.24;
  addPartBox(boat, 3.1, 0.28, 0.88, darkTeakMat, 0, 0.12, 0);
  addPartBox(boat, 0.8, 0.18, 0.6, teakMat, 1.45, 0.2, 0);
  addPartBox(boat, 0.8, 0.18, 0.6, teakMat, -1.45, 0.2, 0);
  outdoorGroup.add(boat);

  // Mossy Old Chiang Mai Brick Perimeter Walls & Sacred Lanna Spirit House (x = +58, +82)
  [58, 82].forEach((wx, idx) => {
    addPartBox(outdoorGroup, 9.2, 1.35, 0.55, brickMat, wx, 0.68, -4.4);
    addPartBox(outdoorGroup, 9.4, 0.22, 0.72, stoneMat, wx, 1.4, -4.4);
    if (idx === 0) {
      // Ornate Golden Lanna Spirit House (ศาลพระภูมิคุ้มเก่า)
      const shrine = new THREE.Group();
      shrine.position.set(58, 0, -3.5);
      addPartBox(shrine, 0.34, 1.65, 0.34, trimMat, 0, 0.82, 0);
      addPartBox(shrine, 1.15, 0.85, 0.95, goldMat, 0, 1.95, 0);
      buildLannaTieredRoof(shrine, 0, 2.38, 0, 1.45, 1.15, roofCrimsonMat, goldMat, trimMat, 2);
      const sLight = new THREE.PointLight('#fbbf24', 1.2, 8);
      sLight.position.set(0, 2.1, 0.8);
      shrine.add(sLight);
      outdoorGroup.add(shrine);
    }
  });

  // Roadside low moss & garden hedges tucked cleanly along back sidewalk border (never blocking black asphalt!)
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#1b3b24', roughness: 0.95 });
  for (let x = -114; x <= 128; x += 7.5) {
    if (x > -20 && x < 36) continue;
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.36, 0.65), hedgeMat);
    hedge.position.set(x, 0.22, -4.05);
    outdoorGroup.add(hedge);
  }

  // ═══ 14. Expanded Lively Kad Mua Market Plaza (-90 & -77.5) + Charcoal Grill & Fruit Baskets ═══
  [
    { x: -90.2, title: 'ปิ้งย่าง & ไส้อั่วเมือง', sub: 'แคบหมู • น้ำพริกหนุ่ม', light: '#f97316', tex: lanternOrangeTex },
    { x: -77.6, title: 'โคมยี่เป็ง & ส้มดอย', sub: 'ชาไทย • น้ำสมุนไพรเชียงใหม่', light: '#facc15', tex: lanternGoldTex },
  ].forEach((ms) => {
    const stall = new THREE.Group();
    stall.position.set(ms.x, 0, -4.7);
    [-2.0, 2.0].forEach((px) => {
      addPartBox(stall, 0.14, 2.7, 0.14, teakMat, px, 1.35, -1.0);
      addPartBox(stall, 0.12, 2.4, 0.12, teakMat, px, 1.2, 1.0);
    });
    const mAwning = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.1, 2.6),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.78 })
    );
    mAwning.position.set(0, 2.55, 0.08);
    mAwning.rotation.x = 0.2;
    stall.add(mAwning);
    addPartBox(stall, 3.8, 0.88, 1.0, darkTeakMat, 0, 0.44, 0.5);
    // Warm woven khantoke & northern orange fruit crates
    addPartBox(stall, 0.75, 0.24, 0.65, new THREE.MeshStandardMaterial({ color: '#d97706' }), -1.0, 1.0, 0.5);
    addPartBox(stall, 0.75, 0.24, 0.65, new THREE.MeshStandardMaterial({ color: '#ea580c' }), 0.9, 1.0, 0.5);
    const mSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.76),
      new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#2e130b', '#fbbf24', '#fef3c7', ms.title, ms.sub) })
    );
    mSign.position.set(0, 3.08, 1.05);
    stall.add(mSign);
    addPartBox(stall, 4.4, 0.08, 0.1, darkTeakMat, 0, 2.35, 1.15);
    addLannaLanternPost(stall, -1.5, 2.35, 1.15, ms.tex, swayingLanterns);
    addLannaLanternPost(stall, 1.5, 2.35, 1.15, lanternWhiteTex, swayingLanterns);
    const mLight = new THREE.PointLight(ms.light, 1.5, 9);
    mLight.position.set(0, 2.1, 1.4);
    stall.add(mLight);
    outdoorGroup.add(stall);
  });

  // Hanging Yi Peng Festival lantern canopy above Kad Mua plaza (-93.4 .. -74.6)
  // Supported by twin grounded bamboo/timber poles + festive catenary cable so nothing floats in midair!
  [-93.4, -74.6].forEach((px) => {
    addPartBox(outdoorGroup, 0.16, 4.7, 0.16, darkTeakMat, px, 2.35, -2.2);
    addPartBox(outdoorGroup, 0.36, 0.2, 0.36, stoneMat, px, 0.1, -2.2);
  });
  const festLinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = THREE.MathUtils.lerp(-93.4, -74.6, t);
    const sag = Math.sin(t * Math.PI) * 0.42;
    festLinePts.push(new THREE.Vector3(x, 4.62 - sag, -2.2));
  }
  outdoorGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(festLinePts),
      new THREE.LineBasicMaterial({ color: '#78350f' })
    )
  );
  for (let lx = -91; lx <= -76; lx += 3.0) {
    const t = (lx - -93.4) / (-74.6 - -93.4);
    const yCord = 4.62 - Math.sin(t * Math.PI) * 0.42;
    addLannaLanternPost(
      outdoorGroup,
      lx,
      yCord,
      -2.2,
      Math.round(lx) % 2 === 0 ? lanternOrangeTex : lanternGoldTex,
      swayingLanterns
    );
  }

  // ═══ 15. CMU Fine Arts Sketch Studio & Darkroom Building (x = -33) ═══
  const artPlaza = new THREE.Group();
  artPlaza.position.set(-33, 0, -5.6);
  addPartBox(artPlaza, 7.2, 0.35, 4.8, stoneMat, 0, 0.18, 0);
  addPartBox(artPlaza, 6.4, 3.6, 3.8, teakMat, 0, 2.15, -0.4);
  buildLannaTieredRoof(artPlaza, 0, 3.95, -0.4, 7.2, 4.5, roofSlateMat, goldMat, teakMat, 2);
  const darkDoor = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 2.2),
    new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('ห้องมืด', false) })
  );
  darkDoor.position.set(0, 1.45, 1.52);
  artPlaza.add(darkDoor);
  const darkSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.72),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#2e0909', '#ef4444', '#fecaca', 'ห้องล้างฟิล์มวิจิตรฯ', 'Darkroom • กด [E] ล้างภาพ') })
  );
  darkSign.position.set(0, 3.15, 1.58);
  artPlaza.add(darkSign);
  // Framed CMU Notice Board & Painted Canvas Easels in front terrace
  addPartBox(artPlaza, 2.0, 1.35, 0.14, darkTeakMat, -2.4, 1.25, 1.75);
  const artNotice = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.12),
    new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#f8fafc', '#1e3a8a', '#1e293b', 'นิทรรศการวิจิตรศิลป์ มช.', 'ประกวดภาพถ่ายคืนเข้าพรรษา') })
  );
  artNotice.position.set(-2.4, 1.25, 1.84);
  artPlaza.add(artNotice);
  [1.75, 2.75].forEach((ex, ei) => {
    addPartBox(artPlaza, 0.08, 1.4, 0.08, teakMat, ex, 0.72, 1.85);
    const canvasPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.65),
      new THREE.MeshStandardMaterial({ map: ei === 0 ? muralTex : roofLannaTex, roughness: 0.85 })
    );
    canvasPanel.position.set(ex, 1.22, 1.91);
    artPlaza.add(canvasPanel);
  });
  const artLight = new THREE.PointLight('#fb7185', 1.4, 10);
  artLight.position.set(0, 2.5, 2.2);
  artPlaza.add(artLight);
  outdoorGroup.add(artPlaza);

  // ═══ 16. East Gate Campus Guardhouse Booth beside Lung Nan (x = +35.8) ═══
  const booth = new THREE.Group();
  booth.position.set(35.8, 0, -4.7);
  addPartBox(booth, 2.3, 2.5, 2.1, limePlasterMat, 0, 1.25, 0);
  const boothWin = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.05), litWinMat);
  boothWin.position.set(0, 1.48, 1.07);
  booth.add(boothWin);
  buildLannaTieredRoof(booth, 0, 2.5, 0, 2.75, 2.4, roofLannaMat, goldMat, trimMat, 1);
  const boothLight = new THREE.PointLight('#fef08a', 1.3, 8);
  boothLight.position.set(0, 2.0, 1.8);
  booth.add(boothLight);
  outdoorGroup.add(booth);

  // ═══ 17. Lush Highland Tropical Forest & Bamboo Thickets (x = +52 .. +132) ═══
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#3f6212', roughness: 0.78 });
  const forestLeafMat = new THREE.MeshStandardMaterial({ color: '#143d22', roughness: 0.92 });
  for (let fx = 52; fx <= 132; fx += 6.2) {
    // Skip right in front of Museum stairs, Arch, Koom stairs, or Wat steps
    if (Math.abs(fx - 70) < 4 || Math.abs(fx - 94) < 7 || Math.abs(fx - 113) < 6) continue;
    const zBack = -5.4 - (Math.abs(fx) % 4) * 1.1;
    const fTree = build25DStreetTree({ dark: fx % 2 === 0, scale: 1.05 + (fx % 3) * 0.2 });
    fTree.position.set(fx, 0, zBack);
    outdoorGroup.add(fTree);

    // Tall Lanna bamboo grove culms beside the road
    const bamGrp = new THREE.Group();
    bamGrp.position.set(fx + 2.2, 0, -4.45);
    [-0.25, 0, 0.25].forEach((bx, bi) => {
      const culm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 4.4 + bi * 0.6, 6), bambooMat);
      culm.position.set(bx, 2.2, (bi - 1) * 0.14);
      culm.rotation.z = (bi - 1) * 0.08;
      bamGrp.add(culm);
    });
    const tuftTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), forestLeafMat);
    tuftTop.position.set(0, 4.3, 0);
    tuftTop.scale.set(1.2, 0.75, 1.0);
    bamGrp.add(tuftTop);
    outdoorGroup.add(bamGrp);
  }

  // ═══ 18. Mountain Climb, Highland Forest, Waterfall & Wat Pa Phra Tham (x = +132 .. +214) ═══
  const earthTrailMat = new THREE.MeshStandardMaterial({ color: '#4d3b2b', roughness: 0.94 });
  const mossyRockMat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.92 });
  const cliffGreenMat = new THREE.MeshStandardMaterial({ color: '#1b3821', roughness: 0.96 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: '#785a3a', roughness: 0.92 });

  // Continuous sloped mountain road & rocky hillside foundation from x=132 (y=0) to x=216 (y=5.4)
  const segW = 2.0;
  for (let mx = 132; mx < 216; mx += segW) {
    const cx = mx + segW * 0.5;
    const yL = getNorthernSurfaceY(mx);
    const yR = getNorthernSurfaceY(mx + segW);
    const yMid = (yL + yR) * 0.5;
    const slope = Math.atan2(yR - yL, segW);
    const segLen = Math.hypot(segW, yR - yL) + 0.08;

    // Earthen walking path surface aligned with getNorthernSurfaceY
    const pathSlab = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.24, 5.2), earthTrailMat);
    pathSlab.position.set(cx, yMid - 0.1, 0.1);
    pathSlab.rotation.z = slope;
    pathSlab.receiveShadow = true;
    outdoorGroup.add(pathSlab);

    // Underlying hillside earthen/rock fill so no gap appears underneath the elevated mountain trail
    if (yMid > 0.05) {
      const hillMass = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.15, yMid + 0.2, 22), cliffGreenMat);
      hillMass.position.set(cx, (yMid - 0.2) * 0.5, -5.2);
      outdoorGroup.add(hillMass);

      // Trailside stone stepping border + timber safety rail every few meters along climb
      if (mx < 166 && Math.round(mx) % 4 === 0) {
        addPartBox(outdoorGroup, 0.14, 0.85, 0.14, darkTeakMat, cx, yMid + 0.42, -2.2);
        addPartBox(outdoorGroup, 2.4, 0.1, 0.1, teakMat, cx, yMid + 0.78, -2.2).rotation.z = slope;
      }
    }
  }

  // Dense Doi Suthep Forest Pines, Giant Ferns & Bamboo along the Mountain Ascent (134 .. 214)
  for (let fx = 134; fx <= 214; fx += 4.6) {
    // Keep clear in front of Waterfall (148), Sala (154), Viewpoint (168), Wat Pa Gate (180), Meditation Hall (192), Chedi (202)
    if (
      Math.abs(fx - 148) < 3.4 ||
      Math.abs(fx - 154) < 3.0 ||
      Math.abs(fx - 168) < 4.0 ||
      Math.abs(fx - 180) < 2.6 ||
      Math.abs(fx - 192) < 5.2 ||
      Math.abs(fx - 202) < 3.2
    ) {
      continue;
    }
    const sy = getNorthernSurfaceY(fx);
    const zBack = -4.6 - (Math.abs(fx * 3) % 3) * 1.4;
    const mTree = build25DStreetTree({ dark: Math.round(fx) % 2 === 0, scale: 1.08 + (Math.abs(fx) % 3) * 0.22 });
    mTree.position.set(fx, sy, zBack);
    outdoorGroup.add(mTree);

    // Tall mountain pine silhouette further up the slope
    const pTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 3.2, 6), darkTeakMat);
    pTrunk.position.set(fx + 1.4, sy + 1.6, zBack - 3.6);
    const pCone = new THREE.Mesh(new THREE.ConeGeometry(1.45, 4.4, 7), cliffGreenMat);
    pCone.position.set(fx + 1.4, sy + 4.4, zBack - 3.6);
    outdoorGroup.add(pTrunk, pCone);
  }

  // Landmarks 18A: Phalat Highland Forest Waterfall & Mountain Stream (x = +148)
  {
    const wfY = getNorthernSurfaceY(148);
    const wfGrp = new THREE.Group();
    wfGrp.position.set(148, wfY, -5.2);
    // Rocky granite cliff boulders flanking waterfall
    [-1.4, 0, 1.5].forEach((rx, ri) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + (ri === 1 ? 0.55 : 0), 1), mossyRockMat);
      rock.position.set(rx, ri === 1 ? 2.4 : 1.1, -0.5);
      rock.scale.set(1.2, ri === 1 ? 1.85 : 1.0, 0.9);
      wfGrp.add(rock);
    });
    // Cascading mountain waterfall sheet + turquoise plunge pool
    const fallMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.78 });
    const cascade = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.8), fallMat);
    cascade.position.set(0, 1.9, 0.52);
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(2.3, 18),
      new THREE.MeshStandardMaterial({ map: waterTex, color: '#38bdf8', roughness: 0.2, metalness: 0.4 })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.08, 1.5);
    const wfLight = new THREE.PointLight('#38bdf8', 1.4, 11);
    wfLight.position.set(0, 1.8, 1.8);
    wfGrp.add(cascade, pool, wfLight);
    outdoorGroup.add(wfGrp);
  }

  // Landmarks 18B: Trailside Forest Rest Pavilion (ศาลาพักใจป่าดอย x = +154)
  {
    const slY = getNorthernSurfaceY(154);
    const forestSala = new THREE.Group();
    forestSala.position.set(154, slY, -4.3);
    [-1.4, 1.4].forEach((px) => {
      addPartBox(forestSala, 0.16, 2.8, 0.16, darkTeakMat, px, 1.4, -1.0);
      addPartBox(forestSala, 0.16, 2.8, 0.16, darkTeakMat, px, 1.4, 1.0);
    });
    addPartBox(forestSala, 3.4, 0.3, 2.5, teakMat, 0, 0.35, 0);
    addPartBox(forestSala, 2.4, 0.12, 0.55, teakMat, 0, 0.85, 0.2); // wooden rest bench
    buildLannaTieredRoof(forestSala, 0, 2.8, 0, 3.8, 2.9, roofLannaMat, goldMat, teakMat, 2, true, darkTeakMat);
    addLannaLanternPost(forestSala, 0, 2.7, 1.25, lanternGoldTex, swayingLanterns);
    const fSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.65),
      new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#1c1917', '#fbbf24', '#fef3c7', 'ศาลาพักใจป่าดอย', 'ทางขึ้นวัดป่าผาธรรม') })
    );
    fSign.position.set(0, 2.35, 1.15);
    forestSala.add(fSign);
    const sGlow = new THREE.PointLight('#fb923c', 1.4, 10);
    sGlow.position.set(0, 2.1, 1.5);
    forestSala.add(sGlow);
    outdoorGroup.add(forestSala);
  }

  // Landmarks 18C: Doi Suthep Valley Viewpoint Balcony (จุดชมวิวทะเลหมอกเชียงใหม่ x = +168, y = 5.4)
  {
    const vpY = getNorthernSurfaceY(168);
    const vpGrp = new THREE.Group();
    vpGrp.position.set(168, vpY, -2.5);
    addPartBox(vpGrp, 6.4, 0.25, 2.8, teakMat, 0, 0.1, 0);
    [-2.8, -1.4, 0, 1.4, 2.8].forEach((rx) => {
      addPartBox(vpGrp, 0.14, 1.05, 0.14, darkTeakMat, rx, 0.55, -1.25);
    });
    addPartBox(vpGrp, 6.2, 0.12, 0.16, teakMat, 0, 1.02, -1.25);
    const vpSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.1, 0.72),
      new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#0f172a', '#eab308', '#fef08a', 'จุดชมวิวดอยสุเทพ', 'กด [C / E] ถ่ายวิวเมืองเชียงใหม่') })
    );
    vpSign.position.set(0, 1.95, -1.35);
    addPartBox(vpGrp, 0.14, 1.95, 0.14, darkTeakMat, 0, 0.98, -1.4);
    vpGrp.add(vpSign);
    // Warm flickering Chiang Mai city lights shimmering down in the valley far below!
    const cityGlowMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    for (let ci = 0; ci < 18; ci++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 5, 5), cityGlowMat);
      dot.position.set(-4.2 + ci * 0.5, -2.8 - (ci % 3) * 0.45, -8.5 - (ci % 4) * 1.1);
      vpGrp.add(dot);
    }
    outdoorGroup.add(vpGrp);
  }

  // Landmarks 18D: Authentic Ancient Mossy Forest Temple — Wat Pa Pha Tham (x = +180 .. +204, y = 5.4)
  {
    const wpY = 5.4;
    const agedLogMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.96 });
    const oldBrickMat = new THREE.MeshStandardMaterial({ color: '#5c2d1f', roughness: 0.94 });
    const weatheredStoneMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.95 });
    const mossPatchMat = new THREE.MeshStandardMaterial({ color: '#274223', roughness: 0.98 });
    const vineMat = new THREE.MeshStandardMaterial({ color: '#1e3a1a', roughness: 0.95 });
    const saffronClothMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.92 });
    const stoneBuddhaMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88 });

    // Stepping stone path through the ancient forest temple grounds
    for (let sx = 178.5; sx <= 204.5; sx += 1.45) {
      const stepStone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45 + (sx % 0.3) * 0.2, 0.52, 0.08, 7),
        weatheredStoneMat
      );
      stepStone.position.set(sx, wpY + 0.03, -2.1 + Math.sin(sx * 1.7) * 0.18);
      outdoorGroup.add(stepStone);
    }

    // 1. Ancient Crumbled Laterite & Timber Forest Temple Gate (x = +180)
    const wpGate = new THREE.Group();
    wpGate.position.set(180, wpY, -2.5);
    [-1.75, 1.75].forEach((px, idx) => {
      addPartBox(wpGate, 0.72, 3.3, 0.72, mossyRockMat, px, 1.65, 0);
      addPartBox(wpGate, 0.82, 0.45, 0.82, oldBrickMat, px, 0.22, 0);
      addPartBox(wpGate, 0.55, 0.35, 0.55, mossPatchMat, px + (idx === 0 ? 0.12 : -0.12), 3.35, 0.05);
    });
    // Weathered timber lintel beam + small rustic thatch overhang (no shiny gold!)
    addPartBox(wpGate, 4.5, 0.42, 0.65, agedLogMat, 0, 3.45, 0);
    const gateThatch = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.15, 4), thatchMat);
    gateThatch.rotation.y = Math.PI / 4;
    gateThatch.scale.set(1.25, 1, 0.45);
    gateThatch.position.set(0, 4.15, 0);
    wpGate.add(gateThatch);
    // Hanging banyan vines from gate lintel
    [-1.1, -0.4, 0.6, 1.2].forEach((vx, i) => {
      const vLen = 0.75 + (i % 2) * 0.45;
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.012, vLen, 5), vineMat);
      vine.position.set(vx, 3.25 - vLen / 2, 0.35);
      wpGate.add(vine);
    });
    const wpGateSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.72),
      new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#261810', '#92400e', '#e7e5e4', 'วัดป่าผาธรรม (โบราณ)', 'เขตวิปัสสนากรรมฐาน') })
    );
    wpGateSign.position.set(0, 3.45, 0.36);
    wpGate.add(wpGateSign);
    // Single dim oil lantern on stone post
    const gateFlame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 5), new THREE.MeshBasicMaterial({ color: '#fb923c' }));
    gateFlame.position.set(-1.75, 2.25, 0.42);
    wpGate.add(gateFlame);
    candleFlames.push(gateFlame);
    outdoorGroup.add(wpGate);

    // 2. Monk Bamboo-Thatch Forest Kuti raised on stilts (x = +185)
    const kuti = new THREE.Group();
    kuti.position.set(185, wpY, -5.2);
    [-1.3, 1.3].forEach((kx) => {
      [-1.0, 1.0].forEach((kz) => {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.85, 6), agedLogMat);
        stilt.position.set(kx, 0.42, kz);
        kuti.add(stilt);
      });
    });
    addPartBox(kuti, 3.4, 0.18, 2.8, agedLogMat, 0, 0.88, 0);
    addPartBox(kuti, 2.9, 2.1, 2.3, bambooMat, 0, 2.0, 0);
    const kDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.65), new THREE.MeshStandardMaterial({ map: createThaiDoorTexture('กุฏิป่า') }));
    kDoor.position.set(0, 1.82, 1.17);
    const kRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.85, 4), thatchMat);
    kRoof.rotation.y = Math.PI / 4;
    kRoof.position.set(0, 3.85, 0);
    kuti.add(kDoor, kRoof);
    outdoorGroup.add(kuti);

    // 3. Open-air Rustic Timber & Thatch Forest Meditation Sala (ศาลาไม้ซุงมุงแฝก x = +192.5)
    const salaWatPa = new THREE.Group();
    salaWatPa.position.set(192.5, wpY, -5.4);
    addPartBox(salaWatPa, 8.0, 0.45, 4.6, mossyRockMat, 0, 0.22, 0);
    // Rough round timber log pillars
    [-3.3, 0, 3.3].forEach((px) => {
      const backLog = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.2, 8), agedLogMat);
      backLog.position.set(px, 1.8, -1.85);
      salaWatPa.add(backLog);
      if (px !== 0) {
        const frontLog = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.2, 8), agedLogMat);
        frontLog.position.set(px, 1.8, 1.85);
        salaWatPa.add(frontLog);
      }
    });
    // Steep rustic dried-grass thatch roof + exposed bamboo ridge beam (no crimson/gold!)
    const thatchRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.4, 4), thatchMat);
    thatchRoof.rotation.y = Math.PI / 4;
    thatchRoof.scale.set(1.22, 1.0, 0.78);
    thatchRoof.position.set(0, 4.45, 0);
    salaWatPa.add(thatchRoof);
    addPartBox(salaWatPa, 7.6, 0.18, 4.4, agedLogMat, 0, 3.35, 0);

    // Ancient mossy carved sandstone Buddha on stacked boulder altar (not gold!)
    addPartBox(salaWatPa, 2.1, 0.6, 1.1, mossyRockMat, 0, 0.72, -1.05);
    const bodyStone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.15, 7), stoneBuddhaMat);
    bodyStone.position.set(0, 1.55, -1.05);
    const headStone = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), stoneBuddhaMat);
    headStone.position.set(0, 2.22, -1.05);
    const ushnisha = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 6), stoneBuddhaMat);
    ushnisha.position.set(0, 2.5, -1.05);
    salaWatPa.add(bodyStone, headStone, ushnisha);

    // Dim beeswax candles & warm amber meditation glow
    [-0.55, 0.55].forEach((cx) => {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), new THREE.MeshBasicMaterial({ color: '#fb923c' }));
      fl.position.set(cx, 1.15, -0.55);
      salaWatPa.add(fl);
      candleFlames.push(fl);
    });
    const wpHallGlow = new THREE.PointLight('#f59e0b', 1.35, 12);
    wpHallGlow.position.set(0, 2.1, 0.4);
    salaWatPa.add(wpHallGlow);
    outdoorGroup.add(salaWatPa);

    // 4. Ancient Cracked Brick & Mossy Laterite Forest Chedi + Sacred Bodhi Tree (x = +202)
    const fpChedi = new THREE.Group();
    fpChedi.position.set(202, wpY, -5.2);
    // Stepped ancient mossy stone & terracotta brick base
    addPartBox(fpChedi, 4.4, 0.65, 4.4, mossyRockMat, 0, 0.32, 0);
    addPartBox(fpChedi, 3.4, 0.75, 3.4, oldBrickMat, 0, 1.0, 0);
    addPartBox(fpChedi, 2.6, 0.55, 2.6, mossyRockMat, 0, 1.65, 0);
    // Weathered brick bell dome wrapped with aged saffron cloth + stone spire
    const fpBell = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.28, 2.0, 10), oldBrickMat);
    fpBell.position.y = 2.9;
    const clothWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.06, 0.65, 10), saffronClothMat);
    clothWrap.position.y = 2.7;
    const fpSpire = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 8), weatheredStoneMat);
    fpSpire.position.y = 5.1;
    fpChedi.add(fpBell, clothWrap, fpSpire);

    // Moss clumps & weathered Sema boundary stones around the chedi
    [
      [-1.7, 0.7, 1.7],
      [1.7, 0.7, 1.7],
      [-1.1, 1.9, 1.1],
    ].forEach(([mx, my, mz]) => {
      const mClump = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), mossPatchMat);
      mClump.position.set(mx, my, mz);
      fpChedi.add(mClump);
    });
    [-2.5, 2.5].forEach((sx) => {
      const sema = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 0.14), weatheredStoneMat);
      sema.position.set(sx, 0.48, 2.2);
      fpChedi.add(sema);
    });

    // Ancient gnarled Bodhi tree behind the chedi with dangling aerial roots
    const bodhiTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.58, 4.8, 7), agedLogMat);
    bodhiTrunk.position.set(-2.4, 2.4, -1.6);
    bodhiTrunk.rotation.z = -0.08;
    const bodhiCanopy = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 1), mossPatchMat);
    bodhiCanopy.position.set(-2.5, 5.2, -1.6);
    fpChedi.add(bodhiTrunk, bodhiCanopy);

    const fpGlow = new THREE.PointLight('#fb923c', 1.1, 11);
    fpGlow.position.set(0, 2.2, 2.0);
    fpChedi.add(fpGlow);
    [-1.4, 1.4].forEach((cx) => {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 5), new THREE.MeshBasicMaterial({ color: '#fb923c' }));
      fl.position.set(cx, 0.78, 2.05);
      fpChedi.add(fl);
      candleFlames.push(fl);
    });
    outdoorGroup.add(fpChedi);
  }

  return {
    bikeGroup,
    waterTex,
    redTruckWheels,
    swayingLanterns,
    doiChediGlow,
    candleFlames,
    doiRange,
    angKaewWater,
    instancedFoliage,
    volumetricShafts,
    particles,
    lampBulbs: lampSys.bulbMats,
    lampCones: lampSys.volumetricCones,
  };
}

function muralTexMatHelper(muralTex: THREE.CanvasTexture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.8 });
}

/** Builds all 4 detailed furnished 2.5D interiors aligned with Chapter5Engine exit (-5.4) and targets (-1.2..2.8). */
export function buildNorthernInteriors(): Map<Exclude<Ch5RoomId, 'outside'>, THREE.Group> {
  const rooms = new Map<Exclude<Ch5RoomId, 'outside'>, THREE.Group>();
  const plasterTex = createThaiWallTexture(false);
  const tileFloorTex = createThaiTileFloorTexture();
  tileFloorTex.repeat.set(4, 3);
  const teakTex = makeTeakPlankTex('#472716', '#211007');
  const darkTeakTex = makeTeakPlankTex('#2b160c', '#120703');
  const rugTex = createRugTexture('#7f1d1d', '#eab308');
  const muralTex = makeLannaMuralWallTex();
  const buddhaTex = makeBuddhaAltarLannaTex();

  const plasterMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.88 });
  const tileMat = new THREE.MeshStandardMaterial({ map: tileFloorTex, roughness: 0.72 });
  const teakMat = new THREE.MeshStandardMaterial({ map: teakTex, roughness: 0.78 });
  const darkTeakMat = new THREE.MeshStandardMaterial({ map: darkTeakTex, roughness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.65, roughness: 0.25 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.6, roughness: 0.35 });
  const muralMat = new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.76 });

  const makeSoftLightShaftTex = () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    // Vertical soft fade (0 at top -> peak upper-mid -> 0 at bottom)
    const vGrad = ctx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.18, 'rgba(255,255,255,0.65)');
    vGrad.addColorStop(0.55, 'rgba(255,255,255,0.38)');
    vGrad.addColorStop(0.88, 'rgba(255,255,255,0.08)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 128, 256);
    // Horizontal soft fade so edges are completely feathered (no hard cone outline)
    ctx.globalCompositeOperation = 'destination-in';
    const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
    hGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    hGrad.addColorStop(0.22, 'rgba(255,255,255,0.55)');
    hGrad.addColorStop(0.5, 'rgba(255,255,255,1)');
    hGrad.addColorStop(0.78, 'rgba(255,255,255,0.55)');
    hGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 128, 256);
    ctx.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(c);
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  const softShaftTex = makeSoftLightShaftTex();

  const addVolumetricShaft = (
    g: THREE.Group,
    x: number,
    y: number,
    z: number,
    colorHex: string,
    opacity = 0.09,
    tiltZ = 0
  ) => {
    // Soft feathered 2.5D light wash (no hard diagonal cylinder seams)
    const shaft = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.8),
      new THREE.MeshBasicMaterial({
        map: softShaftTex,
        color: colorHex,
        transparent: true,
        opacity: opacity * 1.15,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    shaft.position.set(x, y, z);
    shaft.rotation.z = tiltZ;
    g.add(shaft);
  };

  const addCeilingLantern = (g: THREE.Group, x: number, y: number, z: number, colorHex: string) => {
    addPartBox(g, 0.04, 0.85, 0.04, darkTeakMat, x, y + 0.42, z);
    const frame = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), goldMat);
    frame.position.set(x, y, z);
    frame.scale.set(1, 1.3, 1);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: colorHex }));
    core.position.set(x, y, z);
    g.add(frame, core);
  };

  const addPottedFern = (g: THREE.Group, x: number, z: number) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 8), new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.78 }));
    pot.position.set(x, 0.21, z);
    g.add(pot);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.88 }));
    foliage.position.set(x, 0.62, z);
    foliage.scale.set(1.2, 0.9, 1.1);
    g.add(foliage);
  };

  const createRoomShell = (
    wallMat: THREE.Material,
    floorMat: THREE.Material,
    doorTitle: string,
    lightColor: string,
    lightInt: number
  ): THREE.Group => {
    const g = new THREE.Group();
    const hw = 7.4;
    const h = 4.9;
    const d = 7.4;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, d), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -1.6);
    floor.receiveShadow = true;
    g.add(floor);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, h), wallMat);
    backWall.position.set(0, h / 2, -5.1);
    backWall.receiveShadow = true;
    g.add(backWall);

    // Architectural 3D pilasters, lower wood wainscot rail & overhead coffered beams (ขื่อแป)
    addPartBox(g, hw * 2, 0.95, 0.1, darkTeakMat, 0, 0.48, -5.05);
    [-6.6, -3.5, 0.2, 3.8, 6.6].forEach((px) => {
      addPartBox(g, 0.28, h, 0.24, darkTeakMat, px, h / 2, -4.98);
      // Exposed overhead ceiling joist spanning back-to-front for ceiling depth & shadows
      addPartBox(g, 0.22, 0.28, d, darkTeakMat, px, h - 0.18, -1.6);
    });

    // Side end-walls so camera pan at edges never sees void
    [-hw, hw].forEach((sx) => {
      const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wallMat);
      sideWall.position.set(sx, h / 2, -1.6);
      sideWall.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(sideWall);
    });

    // Ceiling & baseboard + upper cornice molding
    addPartBox(g, hw * 2, 0.22, d, darkTeakMat, 0, h, -1.6);
    addPartBox(g, hw * 2, 0.22, 0.14, darkTeakMat, 0, 0.11, -5.03);
    addPartBox(g, hw * 2, 0.24, 0.18, darkTeakMat, 0, h - 0.12, -5.01);

    // Ornate Exit Door at x = -5.4 (Chapter5Engine exit threshold)
    addPartBox(g, 2.0, 2.8, 0.18, darkTeakMat, -5.4, 1.4, -5.0);
    const doorFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 2.45),
      new THREE.MeshStandardMaterial({ map: createThaiDoorTexture(doorTitle) })
    );
    doorFace.position.set(-5.4, 1.28, -4.89);
    g.add(doorFace);

    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.45),
      new THREE.MeshBasicMaterial({ map: makeAyutthayaSignTex('#064e3b', '#34d399', '#ecfdf5', 'ทางออก (E)') })
    );
    exitSign.position.set(-5.4, 3.08, -4.95);
    g.add(exitSign);

    const pl1 = new THREE.PointLight(lightColor, lightInt, 15);
    pl1.position.set(-2.6, 3.9, -1.0);
    const pl2 = new THREE.PointLight(lightColor, lightInt * 0.95, 15);
    pl2.position.set(2.8, 3.9, -1.0);
    // Warm fill bounce light toward foreground player lane
    const rim = new THREE.PointLight(lightColor, lightInt * 0.45, 12);
    rim.position.set(0, 2.6, 1.4);
    g.add(pl1, pl2, rim);
    return g;
  };

  // ── Room 1: หอพักหญิง ห้อง 208 ──
  const dorm = createRoomShell(plasterMat, tileMat, 'ออกหอพัก', '#ffe4b5', 2.5);
  const dormRug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 2.5),
    new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95 })
  );
  dormRug.rotation.x = -Math.PI / 2;
  dormRug.position.set(0.3, 0.015, -2.0);
  dorm.add(dormRug);

  // Two barred windows with moonlight shafts pouring diagonally across the floor
  const dormWin = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.6),
    new THREE.MeshStandardMaterial({ map: createThaiWindowTexture(false), roughness: 0.45 })
  );
  dormWin.position.set(-1.6, 2.75, -5.01);
  dorm.add(dormWin);
  addPartBox(dorm, 2.28, 0.14, 0.24, darkTeakMat, -1.6, 1.92, -4.92); // window sill
  addVolumetricShaft(dorm, -1.35, 2.05, -3.65, '#7dd3fc', 0.075, -0.14);

  // Study desk, rolling chair, stacked textbooks, polaroid frame & warm desk lamp
  addPartBox(dorm, 2.2, 0.82, 1.05, teakMat, -1.6, 0.41, -4.25);
  addPartBox(dorm, 0.62, 0.55, 0.62, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 }), -1.6, 0.28, -3.15); // chair
  addPartBox(dorm, 0.45, 0.28, 0.35, new THREE.MeshStandardMaterial({ color: '#1e3a8a' }), -2.1, 0.96, -4.25);
  addPartBox(dorm, 0.4, 0.22, 0.32, new THREE.MeshStandardMaterial({ color: '#991b1b' }), -1.6, 0.93, -4.3);
  const deskLamp = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 8), new THREE.MeshBasicMaterial({ color: '#fde047' }));
  deskLamp.position.set(-0.9, 1.18, -4.25);
  dorm.add(deskLamp);

  // Hanging ceiling fan & bulb
  addPartBox(dorm, 0.08, 0.65, 0.08, darkTeakMat, 0.2, 4.5, -2.1);
  addPartBox(dorm, 1.85, 0.05, 0.22, new THREE.MeshStandardMaterial({ color: '#e2e8f0' }), 0.2, 4.18, -2.1);
  addPartBox(dorm, 0.22, 0.05, 1.85, new THREE.MeshStandardMaterial({ color: '#e2e8f0' }), 0.2, 4.18, -2.1);

  // Wall bookshelf + Wooden Wardrobe & Potted Fern
  addPartBox(dorm, 1.5, 2.65, 0.95, darkTeakMat, 5.1, 1.32, -4.38);
  addPartBox(dorm, 1.2, 0.14, 0.45, teakMat, 4.8, 2.25, -4.82);
  addPottedFern(dorm, -3.5, -4.2);
  addPottedFern(dorm, 5.9, -0.4); // foreground corner depth prop

  // Student Bed at x = +2.2 (Interactable `dorm_bed`) + bedside nightstand
  addPartBox(dorm, 2.5, 0.48, 1.65, teakMat, 2.2, 0.24, -4.02);
  addPartBox(dorm, 2.3, 0.28, 1.48, new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.9 }), 2.2, 0.62, -4.02);
  addPartBox(dorm, 1.5, 0.32, 1.5, new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.88 }), 1.8, 0.63, -4.02);
  addPartBox(dorm, 0.54, 0.2, 0.88, new THREE.MeshStandardMaterial({ color: '#ffffff' }), 3.0, 0.83, -4.02);
  addPartBox(dorm, 0.72, 0.62, 0.68, darkTeakMat, 3.9, 0.31, -4.42); // nightstand
  rooms.set('dorm_room', dorm);

  // ── Room 2: พิพิธภัณฑ์เรือนล้านนา ──
  const museum = createRoomShell(plasterMat, teakMat, 'ออกด้านนอก', '#fde68a', 2.25);
  // Large historical mural painting on recessed teak wall frame + museum spot cone
  const musPainting = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.1), muralMat);
  musPainting.position.set(-1.6, 2.7, -4.98);
  museum.add(musPainting);
  addPartBox(museum, 4.1, 2.35, 0.14, darkTeakMat, -1.6, 2.7, -5.04);
  addVolumetricShaft(museum, -1.6, 2.6, -3.8, '#fde68a', 0.08);
  addCeilingLantern(museum, -1.6, 3.95, -2.0, '#fef3c7');
  addCeilingLantern(museum, 2.4, 3.95, -2.0, '#fef3c7');

  // Velvet museum rope stanchions in front of relics (adds strong 3D depth separation)
  [-0.2, 1.1, 3.3, 4.8].forEach((rx) => {
    addPartBox(museum, 0.12, 0.95, 0.12, brassMat, rx, 0.48, -2.9);
  });
  addPartBox(museum, 5.1, 0.05, 0.05, new THREE.MeshStandardMaterial({ color: '#991b1b' }), 2.3, 0.86, -2.9);

  // Antique pottery pedestal & antique teak loom props
  addPartBox(museum, 1.05, 1.05, 0.95, darkTeakMat, -2.6, 0.52, -4.05);
  const musJar = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 }));
  musJar.position.set(-2.6, 1.4, -4.05);
  musJar.scale.set(1, 1.25, 1);
  museum.add(musJar);
  addPottedFern(museum, 5.6, -3.9);

  // Locked Glass Display Cabinet at x = +2.2 (Interactable `mus_cabinet`)
  addPartBox(museum, 2.2, 1.05, 1.15, darkTeakMat, 2.2, 0.52, -4.15);
  const glassCase = new THREE.Mesh(
    new THREE.BoxGeometry(1.95, 1.4, 0.98),
    new THREE.MeshStandardMaterial({ color: '#bae6fd', transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.25 })
  );
  glassCase.position.set(2.2, 1.75, -4.15);
  museum.add(glassCase);
  addPartBox(museum, 2.04, 0.14, 1.04, darkTeakMat, 2.2, 2.48, -4.15);
  addVolumetricShaft(museum, 2.2, 2.5, -3.7, '#bae6fd', 0.09);
  addPartBox(museum, 0.62, 0.18, 0.42, goldMat, 2.2, 1.2, -4.15);
  const artifactOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), brassMat);
  artifactOrb.position.set(2.2, 1.54, -4.15);
  museum.add(artifactOrb);
  rooms.set('lanna_museum', museum);

  // ── Room 3: โถงคุ้มหลวงเจ้านางเรือนกาแล ──
  const koom = createRoomShell(muralMat, darkTeakMat, 'ออกซุ้มคุ้ม', '#d8b4fe', 2.05);
  // Twin ornate dark teak columns framing midground & interactable `koom_pillar` at x = -1.2
  [-1.2, 4.6].forEach((px, idx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 4.75, 12), darkTeakMat);
    col.position.set(px, 2.38, -3.45);
    koom.add(col);
    addPartBox(koom, 0.85, 0.22, 0.85, goldMat, px, 4.55, -3.45);
    if (idx === 0) {
      addPartBox(koom, 1.15, 0.18, 0.78, teakMat, px, 2.45, -2.85); // หิ้งเก๊าผี spirit shelf
      addPartBox(koom, 0.38, 0.34, 0.24, goldMat, px, 2.72, -2.85);
    }
  });
  addCeilingLantern(koom, -1.2, 3.8, -1.7, '#e9d5ff');
  addCeilingLantern(koom, 2.8, 3.8, -1.7, '#fde68a');
  addVolumetricShaft(koom, 0.8, 2.4, -3.2, '#a855f7', 0.08);

  // Royal woven carpet & silk floor cushions
  const koomCarpet = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 2.6),
    new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.92 })
  );
  koomCarpet.rotation.x = -Math.PI / 2;
  koomCarpet.position.set(1.2, 0.015, -2.2);
  koom.add(koomCarpet);
  [0.2, 1.4].forEach((cx) => {
    addPartBox(koom, 0.85, 0.16, 0.85, new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.85 }), cx, 0.08, -3.8);
  });

  // Ancient Lacquered Teak Chest at x = +2.8 (Interactable `koom_chest`) + ceremonial urns
  addPartBox(koom, 2.2, 0.9, 1.28, darkTeakMat, 2.8, 0.45, -4.05);
  addPartBox(koom, 2.28, 0.22, 1.36, goldMat, 2.8, 0.95, -4.05);
  addPartBox(koom, 0.24, 0.3, 0.18, brassMat, 2.8, 0.7, -3.38);
  addPartBox(koom, 0.44, 0.18, 1.38, new THREE.MeshStandardMaterial({ color: '#b91c1c' }), 2.8, 1.0, -4.05);
  const koomUrn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.85, 10), brassMat);
  koomUrn.position.set(5.6, 0.42, -3.9);
  koom.add(koomUrn);
  rooms.set('koom_palace', koom);

  // ── Room 4: ภายในพระวิหารวัดพระธาตุ ──
  const wat = createRoomShell(muralMat, tileMat, 'ออกวิหาร', '#fbbf24', 2.55);
  const watRunner = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 2.2),
    new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.9 })
  );
  watRunner.rotation.x = -Math.PI / 2;
  watRunner.position.set(0.6, 0.015, -1.9);
  wat.add(watRunner);

  // Rows of crimson & gold temple columns creating nave perspective depth
  [-2.6, 0.1, 4.8].forEach((px) => {
    const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.75, 10), new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.65 }));
    pCol.position.set(px, 2.38, -3.7);
    wat.add(pCol);
    addPartBox(wat, 0.66, 0.24, 0.66, goldMat, px, 4.55, -3.7);
  });
  addCeilingLantern(wat, -1.3, 3.85, -1.9, '#fef08a');
  addCeilingLantern(wat, 2.2, 3.95, -2.2, '#fde047');
  addVolumetricShaft(wat, 2.2, 2.6, -3.5, '#fde047', 0.12);

  // Grand Golden Buddha Altar at x = +2.2 (Interactable `wat_altar`)
  addPartBox(wat, 3.4, 0.88, 1.65, goldMat, 2.2, 0.44, -4.25);
  addPartBox(wat, 2.4, 0.58, 1.15, goldMat, 2.2, 1.16, -4.32);
  const buddhaSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: buddhaTex,
      transparent: true,
      depthWrite: false,
    })
  );
  buddhaSprite.position.set(2.2, 2.48, -4.3);
  buddhaSprite.scale.set(2.35, 2.9, 1);
  wat.add(buddhaSprite);

  // Twin glowing tall Lent beeswax candles (เทียนพรรษา) + golden flower vases + incense burner
  [1.1, 3.3].forEach((cx) => {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.05, 8), new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.6 }));
    candle.position.set(cx, 1.38, -3.8);
    const cFlame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), new THREE.MeshBasicMaterial({ color: '#fb923c' }));
    cFlame.position.set(cx, 2.04, -3.8);
    wat.add(candle, cFlame);
  });
  addPartBox(wat, 0.55, 0.35, 0.45, brassMat, 2.2, 1.04, -3.45); // incense & offering table
  rooms.set('wat_chedi', wat);

  // ── Room 5: ห้องล้างฟิล์มมืด (Darkroom) คณะวิจิตรศิลป์ ──
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1a0a0c', roughness: 0.92 });
  const darkroom = createRoomShell(darkMat, tileMat, 'ออกลานคณะ', '#ef4444', 2.2);
  addVolumetricShaft(darkroom, 2.0, 2.5, -3.6, '#ef4444', 0.14);
  addCeilingLantern(darkroom, -1.6, 3.85, -1.9, '#ef4444');
  addCeilingLantern(darkroom, 2.2, 3.85, -1.9, '#dc2626');

  // Light Table on left side (-1.6)
  addPartBox(darkroom, 1.85, 0.82, 1.0, darkTeakMat, -1.6, 0.41, -4.15);
  addPartBox(darkroom, 1.35, 0.06, 0.78, new THREE.MeshBasicMaterial({ color: '#fef2f2' }), -1.6, 0.85, -4.15);

  // Overhead Drying Wire with Hanging B&W / Red-tinted Photo Strips across room!
  addPartBox(darkroom, 6.2, 0.03, 0.03, brassMat, 0.4, 3.15, -3.65);
  const photoMat = new THREE.MeshStandardMaterial({ color: '#fda4af', roughness: 0.4 });
  [-1.9, -0.9, 0.1, 1.1, 2.1].forEach((px, idx) => {
    addPartBox(darkroom, 0.48, 0.64, 0.02, idx % 2 === 0 ? photoMat : plasterMat, px, 2.78, -3.65);
  });

  // Chemical Developing Sink & Photographic Enlarger at x = +2.2 (Interactable)
  addPartBox(darkroom, 2.8, 0.88, 1.15, darkTeakMat, 2.2, 0.44, -4.15);
  [1.35, 2.2, 3.05].forEach((tx, idx) => {
    const trayCol = idx === 0 ? '#7f1d1d' : idx === 1 ? '#451a03' : '#1e293b';
    addPartBox(darkroom, 0.62, 0.12, 0.56, new THREE.MeshStandardMaterial({ color: trayCol, roughness: 0.25 }), tx, 0.94, -4.1);
  });
  // Photo Enlarger column casting crimson beam
  addPartBox(darkroom, 0.14, 1.1, 0.14, new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6 }), 2.2, 1.42, -4.45);
  addPartBox(darkroom, 0.36, 0.32, 0.44, new THREE.MeshStandardMaterial({ color: '#0f172a' }), 2.2, 1.85, -4.18);
  rooms.set('darkroom', darkroom);

  return rooms;
}
