import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Polyfill FileReader in Node for GLTFExporter binary (.glb) export
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    result = null;
    onload = null;
    onloadend = null;
    onerror = null;
    async readAsArrayBuffer(blob) {
      try {
        this.result = await blob.arrayBuffer();
        this.onload?.({ target: this });
        this.onloadend?.({ target: this });
      } catch (err) {
        this.onerror?.(err);
      }
    }
  };
}

function buildSculptedSpiritShrine() {
  const root = new THREE.Group();
  root.name = 'ThaiSpiritShrine';

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#d6cbb5', roughness: 0.72, metalness: 0.08 });
  const stuccoMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.65, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#881337', roughness: 0.45, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28, metalness: 0.78 });

  // Turned lotus-petal pedestal column (LatheGeometry)
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.38, 0.14),
    new THREE.Vector2(0.24, 0.24),
    new THREE.Vector2(0.16, 0.35),
    new THREE.Vector2(0.13, 1.25),
    new THREE.Vector2(0.26, 1.38),
    new THREE.Vector2(0.48, 1.48),
    new THREE.Vector2(0.0, 1.48),
  ];
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), stoneMat);
  root.add(pedestal);

  // Main sanctuary terrace platform
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 1.02), stoneMat);
  terrace.position.set(0, 1.54, 0.04);
  root.add(terrace);

  // Inner shrine chamber with golden trim pilasters
  const chamber = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.68), stuccoMat);
  chamber.position.set(0, 1.92, -0.02);
  root.add(chamber);

  [-0.36, 0.36].forEach((px) => {
    [-0.32, 0.32].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.68, 10), goldMat);
      col.position.set(px, 1.93, pz);
      root.add(col);
    });
  });

  // Beveled multi-tier Siamese gable roof (ExtrudeGeometry)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-0.56, 0);
  gableShape.lineTo(0, 0.44);
  gableShape.lineTo(0.56, 0);
  gableShape.lineTo(0.44, -0.06);
  gableShape.lineTo(0, 0.3);
  gableShape.lineTo(-0.44, -0.06);
  gableShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 0.96,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  roofGeo.translate(0, 0, -0.48);

  const lowerRoof = new THREE.Mesh(roofGeo, roofMat);
  lowerRoof.position.set(0, 2.24, 0);
  root.add(lowerRoof);

  const upperRoof = new THREE.Mesh(roofGeo, roofMat);
  upperRoof.scale.set(0.72, 0.78, 0.8);
  upperRoof.position.set(0, 2.46, 0);
  root.add(upperRoof);

  // Golden Chofa spire finial (LatheGeometry)
  const spirePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.08, 0.14),
    new THREE.Vector2(0.04, 0.36),
    new THREE.Vector2(0.01, 0.56),
  ];
  const spire = new THREE.Mesh(new THREE.LatheGeometry(spirePts, 12), goldMat);
  spire.position.set(0, 2.75, 0);
  root.add(spire);

  return root;
}

function buildGoldenBellChedi() {
  const root = new THREE.Group();
  root.name = 'GoldenBellChedi';
  const baseMat = new THREE.MeshStandardMaterial({ color: '#d4c8ae', roughness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28, metalness: 0.82 });

  const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 2.6), baseMat);
  b1.position.y = 0.16;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.28, 2.05), baseMat);
  b2.position.y = 0.46;
  root.add(b1, b2);

  // Contoured Sri Lanka/Lanna bell stupa profile via LatheGeometry
  const chediPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.86, 0.0),
    new THREE.Vector2(0.82, 0.35),
    new THREE.Vector2(0.68, 0.62),
    new THREE.Vector2(0.62, 1.08),
    new THREE.Vector2(0.32, 1.56),
    new THREE.Vector2(0.24, 1.72),
    new THREE.Vector2(0.16, 2.25),
    new THREE.Vector2(0.05, 2.95),
    new THREE.Vector2(0.0, 3.25),
  ];
  const bell = new THREE.Mesh(new THREE.LatheGeometry(chediPts, 20), goldMat);
  bell.position.y = 0.6;
  root.add(bell);
  return root;
}

async function exportGlb(object, outPath) {
  const exporter = new GLTFExporter();
  const ab = await new Promise((resolve, reject) => {
    exporter.parse(object, resolve, reject, { binary: true });
  });
  fs.writeFileSync(outPath, Buffer.from(ab));
  console.log('Exported', outPath, `(${fs.statSync(outPath).size} bytes)`);
}

const outDir = path.join(process.cwd(), 'public/models');
fs.mkdirSync(outDir, { recursive: true });
await exportGlb(buildSculptedSpiritShrine(), path.join(outDir, 'thai_spirit_shrine.glb'));
await exportGlb(buildGoldenBellChedi(), path.join(outDir, 'golden_bell_chedi.glb'));
