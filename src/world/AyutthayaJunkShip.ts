import * as THREE from 'three';
import { addPartBox, makeAyutthayaSignTex } from './AyutthayaArchitecture';

function makeHullPlankTexture(isEvac: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const base = isEvac ? '#643218' : '#532912';
  const dark = isEvac ? '#3b1c0c' : '#2f1609';
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, base);
  grad.addColorStop(0.68, base);
  grad.addColorStop(0.74, '#24170f');
  grad.addColorStop(1, '#182420'); // wet waterline darkening & moss
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  // Horizontal teak planks + subtle grain + iron caulking nails
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(255,210,160,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, 512, 14);
    ctx.fillStyle = dark;
    ctx.fillRect(0, y + 14, 512, 2);
    for (let x = ((y / 16) % 2) * 48; x < 512; x += 96) {
      ctx.fillRect(x, y, 2, 16);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(x + 5, y + 4, 2, 2);
      ctx.fillRect(x + 5, y + 10, 2, 2);
      ctx.fillStyle = dark;
    }
  }

  // Painted royal red & tarnished gold sheer-stripe along upper hull
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 12, 512, 11);
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(0, 9, 512, 3);
  ctx.fillRect(0, 23, 512, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function makeSailCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#f3e7c8');
  grad.addColorStop(0.5, '#e8d5ad');
  grad.addColorStop(1, '#d3ba8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven linen grain
  ctx.fillStyle = 'rgba(120, 82, 36, 0.08)';
  for (let x = 0; x < 256; x += 6) ctx.fillRect(x, 0, 2, 256);
  for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 256, 2);

  // Sewn horizontal cloth panel seams & weathered grime gradients near battens
  for (let y = 42; y < 256; y += 44) {
    const sg = ctx.createLinearGradient(0, y - 6, 0, y + 6);
    sg.addColorStop(0, 'rgba(92,55,20,0)');
    sg.addColorStop(0.5, 'rgba(92,55,20,0.34)');
    sg.addColorStop(1, 'rgba(92,55,20,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, y - 6, 256, 12);
    ctx.fillStyle = 'rgba(72,42,16,0.42)';
    ctx.fillRect(0, y, 256, 2);
  }

  // Painted red stamp emblem on lower center (merchant guild mark)
  ctx.strokeStyle = 'rgba(153, 27, 27, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 178, 28, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCurvedSailPanel(w: number, h: number, bulge: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h, 8, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5);
    const ny = y / (h * 0.5);
    // Gentle billowing wind curve bowing toward +X/+Z
    const billow = Math.cos(nx * Math.PI * 0.45) * Math.cos(ny * Math.PI * 0.4) * bulge;
    pos.setZ(i, billow);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function addLantern(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  anchorY: number,
  ropeMat: THREE.Material,
  goldMat: THREE.Material
): void {
  const cordLen = Math.max(0.12, anchorY - y);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, cordLen, 5), ropeMat);
  cord.position.set(x, y + cordLen * 0.5, z);
  parent.add(cord);

  const lantern = new THREE.Group();
  lantern.position.set(x, y, z);

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 8),
    new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#ef4444',
      emissiveIntensity: 0.72,
      roughness: 0.42,
    })
  );
  body.scale.set(0.95, 1.18, 0.95);
  lantern.add(body);

  // Brass top/bottom caps & dangling gold tassel
  [-0.22, 0.22].forEach((cy) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), goldMat);
    cap.position.y = cy;
    lantern.add(cap);
  });
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), goldMat);
  tassel.rotation.x = Math.PI;
  tassel.position.y = -0.35;
  lantern.add(tassel);

  parent.add(lantern);
}

function addRiggingLine(
  parent: THREE.Group,
  from: [number, number, number],
  to: [number, number, number],
  radius: number,
  mat: THREE.Material
): void {
  const p1 = new THREE.Vector3(...from);
  const p2 = new THREE.Vector3(...to);
  const dir = p2.clone().sub(p1);
  const len = dir.length();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 5), mat);
  cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(cyl);
}

/**
 * Builds a richly sculpted 3D Ayutthaya Chinese Merchant Junk (เรือสำเภาจีนกรุงศรีอยุธยา)
 * with planked curved hull, painted bow eyes, stern castle cabin with glowing windows & curved roof,
 * billowing bamboo-battened sails, rigging lines, deck cargo, anchor, rudder & physically hung lanterns.
 */
export function buildSculptedJunkShip(
  x: number,
  z: number,
  labelTitle: string,
  isEvac = false
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const hullTex = makeHullPlankTexture(isEvac);
  const sailTex = makeSailCanvasTexture();

  const hullMat = new THREE.MeshStandardMaterial({ map: hullTex, roughness: 0.82, metalness: 0.06 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#2b160a', roughness: 0.9 });
  const cabinWood = new THREE.MeshStandardMaterial({ color: isEvac ? '#7a3519' : '#6c2f16', roughness: 0.78 });
  const trimWood = new THREE.MeshStandardMaterial({ color: '#8f4f22', roughness: 0.72 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.72, roughness: 0.25 });
  const redTrimMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.58 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#3b2e22', roughness: 0.96 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.78, roughness: 0.35 });
  const winGlowMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
  const sailMat = new THREE.MeshStandardMaterial({
    map: sailTex,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  // 1) Stepped Planked Main Hull + Lower Waterline Keel + Rub Rails (no flat cardboard box!)
  addPartBox(g, 9.4, 0.36, 2.38, darkWood, 0, -0.02, 0); // lower dark keel hull sitting cleanly in water
  addPartBox(g, 9.2, 1.18, 2.66, hullMat, 0, 0.68, 0); // main planked body with painted red/gold stripe
  addPartBox(g, 8.9, 0.14, 2.52, trimWood, 0, 1.28, 0); // main wooden deck cap

  // Raised thick wooden rub-rails & curved vertical hull ribs along BOTH sides
  [-1.36, 1.36].forEach((sz) => {
    addPartBox(g, 9.0, 0.12, 0.1, darkWood, 0, 0.42, sz);
    addPartBox(g, 9.15, 0.1, 0.12, redTrimMat, 0, 1.12, sz);
    addPartBox(g, 9.1, 0.08, 0.1, goldMat, 0, 1.22, sz);
    // Bulwark protective deck railing + balusters
    addPartBox(g, 5.9, 0.08, 0.08, trimWood, 1.1, 1.66, sz * 0.96);
    for (let bx = -1.6; bx <= 3.9; bx += 0.55) {
      addPartBox(g, 0.08, 0.38, 0.08, darkWood, bx, 1.46, sz * 0.96);
    }
  });

  // 2) Seamless Upswept Tapered Bow (หัวเรือสำเภาโค้งเชิด + ตาเรือ + โขนเรือทอง)
  const bowSegs = [
    { x: 4.55, y: 0.78, w: 1.05, h: 1.22, d: 2.52, rot: 0.08 },
    { x: 5.3, y: 0.96, w: 1.0, h: 1.12, d: 2.15, rot: 0.18 },
    { x: 5.98, y: 1.18, w: 0.92, h: 0.96, d: 1.62, rot: 0.28 },
    { x: 6.52, y: 1.46, w: 0.76, h: 0.72, d: 0.96, rot: 0.38 },
  ];
  bowSegs.forEach((s) => {
    const seg = addPartBox(g, s.w, s.h, s.d, hullMat, s.x, s.y, 0);
    seg.rotation.z = s.rot;
    const cap = addPartBox(g, s.w + 0.06, 0.09, s.d + 0.08, redTrimMat, s.x, s.y + s.h * 0.48, 0);
    cap.rotation.z = s.rot;
  });
  // Gilded dragon-prow stempost rising smoothly from bow tip
  const prowPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.35, 8), redTrimMat);
  prowPost.position.set(6.88, 2.02, 0);
  prowPost.rotation.z = -0.32;
  const prowFinial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), goldMat);
  prowFinial.position.set(7.1, 2.66, 0);
  prowFinial.rotation.z = -0.32;
  g.add(prowPost, prowFinial);

  // Iconic painted Ship Eyes (ตาเรือ) on BOTH sides of bow!
  [-1.08, 1.08].forEach((ez) => {
    const eyeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 14), goldMat);
    eyeRing.rotation.x = Math.PI / 2;
    eyeRing.position.set(5.15, 0.98, ez);
    const sclera = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.07, 14),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    sclera.rotation.x = Math.PI / 2;
    sclera.position.set(5.15, 0.98, ez + Math.sign(ez) * 0.01);
    const pupil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12),
      new THREE.MeshBasicMaterial({ color: '#09090b' })
    );
    pupil.rotation.x = Math.PI / 2;
    pupil.position.set(5.19, 0.96, ez + Math.sign(ez) * 0.02);
    g.add(eyeRing, sclera, pupil);
  });

  // Heavy iron anchor hanging over the starboard bow!
  addRiggingLine(g, [5.4, 1.48, -1.06], [5.4, 0.56, -1.16], 0.028, ironMat);
  addPartBox(g, 0.09, 0.58, 0.09, ironMat, 5.4, 0.42, -1.16);
  addPartBox(g, 0.52, 0.09, 0.09, ironMat, 5.4, 0.62, -1.16);
  addPartBox(g, 0.54, 0.1, 0.08, ironMat, 5.4, 0.16, -1.16).rotation.z = 0.08;

  // 3) Raised Stern Castle & Detailed Two-Tier Chinese Cabin (เก๋งเรือท้ายสำเภา)
  addPartBox(g, 3.2, 0.62, 2.52, hullMat, -3.25, 1.56, 0); // elevated quarterdeck base
  addPartBox(g, 2.85, 1.28, 2.24, cabinWood, -3.15, 2.38, 0); // cabin walls
  // Corner red lacquered pillars + gold bands
  [-4.5, -1.8].forEach((px) => {
    [-1.12, 1.12].forEach((pz) => {
      addPartBox(g, 0.14, 1.38, 0.14, redTrimMat, px, 2.38, pz);
    });
  });
  // Glowing framed cabin windows on BOTH sides (camera-facing & river-facing)
  [-1.14, 1.14].forEach((wz) => {
    [-3.75, -2.55].forEach((wx) => {
      addPartBox(g, 0.64, 0.56, 0.05, darkWood, wx, 2.42, wz);
      addPartBox(g, 0.52, 0.44, 0.06, winGlowMat, wx, 2.42, wz);
      addPartBox(g, 0.56, 0.04, 0.08, darkWood, wx, 2.42, wz);
      addPartBox(g, 0.04, 0.48, 0.08, darkWood, wx, 2.42, wz);
    });
  });
  // Carved upturned Chinese cabin roof with red eaves & gold ridge cap
  addPartBox(g, 3.45, 0.14, 2.85, redTrimMat, -3.15, 3.08, 0);
  addPartBox(g, 2.95, 0.24, 2.1, darkWood, -3.15, 3.24, 0);
  addPartBox(g, 3.05, 0.12, 0.22, goldMat, -3.15, 3.38, 0);
  [-1.68, 1.68].forEach((rx) => {
    const eaveCurl = addPartBox(g, 0.42, 0.12, 2.86, goldMat, -3.15 + rx, 3.16, 0);
    eaveCurl.rotation.z = Math.sign(rx) * 0.38;
  });
  // Large wooden stern rudder dipping cleanly into the canal!
  const rudder = addPartBox(g, 0.52, 1.65, 0.14, darkWood, -4.92, 0.45, 0);
  rudder.rotation.z = 0.18;

  // 4) Deck Cargo: stacked trade crates & glazed celadon water jars!
  addPartBox(g, 0.85, 0.58, 0.72, trimWood, 0.65, 1.58, -0.58);
  addPartBox(g, 0.62, 0.52, 0.62, cabinWood, 0.62, 2.12, -0.58);
  addPartBox(g, 0.78, 0.48, 0.68, trimWood, 3.15, 1.54, 0.45);
  [1.45, 3.55].forEach((jx) => {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.19, 0.54, 12),
      new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.48 })
    );
    jar.position.set(jx, 1.56, -0.62);
    g.add(jar);
  });

  // 5) Twin Masts, Curved Billowing Battened Sails, Pennants & Rigging Ropes!
  const masts = [
    { x: -0.65, h: 7.4, sailW: 2.95, segs: 5 },
    { x: 2.35, h: 6.1, sailW: 2.35, segs: 4 },
  ];
  masts.forEach((m, mi) => {
    // Tapered wooden mast anchored onto deck collar
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, m.h, 8), darkWood);
    mast.position.set(m.x, m.h * 0.5 + 0.9, 0);
    g.add(mast);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.24, 10), redTrimMat);
    collar.position.set(m.x, 1.38, 0);
    g.add(collar);
    // Gold masthead cap + fluttering red silk pennant flag!
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), goldMat);
    cap.position.set(m.x, m.h + 0.94, 0);
    const flag = makeCurvedSailPanel(1.35, 0.42, 0.14, redTrimMat);
    flag.position.set(m.x - 0.7, m.h + 0.65, 0);
    g.add(cap, flag);

    // Curved billowing bamboo-battened junk sails!
    for (let s = 0; s < m.segs; s++) {
      const segW = m.sailW * (1 - s * 0.06);
      const segH = (m.h * 0.68) / m.segs;
      const sy = 2.65 + s * segH + segH * 0.5;
      const curveOff = Math.sin((s / m.segs) * Math.PI) * 0.24;
      const panel = makeCurvedSailPanel(segW, segH * 0.96, 0.34, sailMat);
      panel.position.set(m.x + 0.18 + curveOff, sy, -0.06);
      panel.rotation.y = 0.08;
      g.add(panel);
      // Bamboo horizontal batten rod + mast hoop ring
      const batten = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, segW + 0.18, 6), darkWood);
      batten.rotation.z = Math.PI / 2;
      batten.position.set(m.x + 0.18 + curveOff, sy - segH * 0.46, 0.06);
      g.add(batten);
    }

    // Rigging stays anchoring mast cleanly to deck bulwarks!
    addRiggingLine(g, [m.x, m.h + 0.25, 0], [m.x - 1.55, 1.58, -1.24], 0.018, ropeMat);
    addRiggingLine(g, [m.x, m.h + 0.25, 0], [m.x - 1.55, 1.58, 1.24], 0.018, ropeMat);
    addRiggingLine(g, [m.x, m.h + 0.25, 0], [m.x + 1.55, 1.58, -1.24], 0.018, ropeMat);
    addRiggingLine(g, [m.x, m.h + 0.25, 0], [m.x + 1.55, 1.58, 1.24], 0.018, ropeMat);
    if (mi === 1) {
      addRiggingLine(g, [m.x, m.h + 0.35, 0], [6.65, 2.02, 0], 0.022, ropeMat); // forestay to bow!
    } else {
      addRiggingLine(g, [m.x, m.h + 0.45, 0], [masts[1].x, masts[1].h + 0.45, 0], 0.022, ropeMat); // triatic stay
      addRiggingLine(g, [m.x, m.h + 0.25, 0], [-4.35, 3.16, 0], 0.022, ropeMat); // backstay to cabin!
    }
  });

  // 6) Physically Hung Red Silk Lanterns (attached by cords & bracket arms — ZERO floating balls!)
  addLantern(g, -4.45, 2.48, -1.26, 3.06, ropeMat, goldMat);
  addLantern(g, -1.9, 2.48, -1.26, 3.06, ropeMat, goldMat);
  addPartBox(g, 0.65, 0.08, 0.08, darkWood, 6.72, 2.46, 0); // forward bracket arm welded to bow stempost
  addLantern(g, 6.45, 1.98, 0, 2.46, ropeMat, goldMat);

  // Subtle warm cabin glow point-light (kept tiny/optional on hull — no bloom blowout)
  const signTex = makeAyutthayaSignTex('#451a03', '#eab308', '#fef08a', labelTitle);
  [-1.4, 1.4].forEach((sz) => {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.72),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    sign.position.set(0.35, 0.76, sz);
    g.add(sign);
  });

  return g;
}
