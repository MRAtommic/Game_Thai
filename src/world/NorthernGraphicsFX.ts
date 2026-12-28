import * as THREE from 'three';
import { createPbrMaterial } from '../art/PbrTextureFactory';
import { fbm2D } from './IsaanGraphicsFX';

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/* ============================================================================
 * 1. NOISE-DISPLACED DOI SUTHEP HIGHLAND MOUNTAIN RANGE (Noise Displacement)
 * ============================================================================ */

export interface DoiSuthepRangeRefs {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  peakY: number;
}

function evalDoiHeight(
  worldX: number,
  vz: number,
  depth: number,
  maxH: number,
  freq: number,
  seed: number
): number {
  const zNorm = vz / (depth * 0.5);
  const ridgeEnv = Math.max(0, 1 - zNorm * zNorm);
  const mainPeak = Math.exp(-Math.pow((worldX + 12) / 36, 2)) * 0.72;
  const eastPeak = Math.exp(-Math.pow((worldX - 172) / 42, 2)) * 0.68;
  const n = fbm2D((worldX + 200) * freq + seed, vz * 0.1 + seed, 5);
  const h = (0.28 + n * 0.85 + mainPeak + eastPeak) * maxH * ridgeEnv * 0.68;
  return Math.max(0, h - 0.25);
}

export function createNoiseDisplacedDoiSuthep(): DoiSuthepRangeRefs {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];

  const layers = [
    { z: -31.5, depth: 18.0, maxH: 22.5, freq: 0.036, seed: 3.1, baseCol: '#1f3640', peakCol: '#48687a' },
    { z: -24.5, depth: 12.0, maxH: 13.5, freq: 0.056, seed: 7.4, baseCol: '#1d3a2c', peakCol: '#385d4d' },
  ];

  // Exact peak elevation beneath Wat Phra That Doi Suthep (worldX = -12, worldZ = -29.0)
  const mainLayer = layers[0];
  const peakY = evalDoiHeight(-12, -29.0 - mainLayer.z, mainLayer.depth, mainLayer.maxH, mainLayer.freq, mainLayer.seed);

  for (const l of layers) {
    const geo = new THREE.PlaneGeometry(380, l.depth, 180, 20);
    geo.rotateX(-Math.PI * 0.5);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(l.baseCol);
    const cPeak = new THREE.Color(l.peakCol);
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const worldX = vx + 48;
      const h = evalDoiHeight(worldX, vz, l.depth, l.maxH, l.freq, l.seed);

      pos.setY(i, h);
      const ht = THREE.MathUtils.clamp(h / (l.maxH * 0.75), 0, 1);
      cTmp.copy(cBase).lerp(cPeak, ht);
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(48, 0, l.z);
    mesh.receiveShadow = true;
    group.add(mesh);
    materials.push(mat);
  }

  return { group, materials, peakY };
}

/* ============================================================================
 * 2. PROCEDURAL MODELING (Lathe Chedi, Extruded Kalae Roof Horns, Power Lines)
 * ============================================================================ */

/** Sculpted LatheGeometry Golden Wat Phra That Doi Suthep Chedi on the high peak! */
export function createLatheDoiSuthepChedi(scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.05, 0.0),
    new THREE.Vector2(0.98, 0.28),
    new THREE.Vector2(0.76, 0.56),
    new THREE.Vector2(0.66, 0.96),
    new THREE.Vector2(0.78, 1.24),
    new THREE.Vector2(0.58, 1.82),
    new THREE.Vector2(0.32, 2.28),
    new THREE.Vector2(0.26, 2.55),
    new THREE.Vector2(0.2, 3.15),
    new THREE.Vector2(0.1, 3.85),
    new THREE.Vector2(0.0, 4.45),
  ];
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#f2c144',
    emissive: '#b47408',
    emissiveIntensity: 0.55,
    metalness: 0.78,
    roughness: 0.2,
  });
  const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), goldMat);
  lathe.castShadow = true;
  g.add(lathe);

  // Glowing golden umbrella spire (ฉัตรทอง)
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 12),
    new THREE.MeshStandardMaterial({
      color: '#fffce0',
      emissive: '#ffd54f',
      emissiveIntensity: 2.2,
      roughness: 0.1,
    })
  );
  orb.position.y = 4.55;
  g.add(orb);
  // Glowing golden aura sprite visible from miles away across Ang Kaew
  const haloC = document.createElement('canvas');
  haloC.width = 64;
  haloC.height = 64;
  const hctx = haloC.getContext('2d')!;
  const hg = hctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  hg.addColorStop(0, 'rgba(255,244,184,0.95)');
  hg.addColorStop(0.4, 'rgba(255,196,72,0.45)');
  hg.addColorStop(1, 'rgba(255,180,40,0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 64, 64);
  const haloTex = new THREE.CanvasTexture(haloC);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  const haloSp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  haloSp.position.y = 2.6;
  haloSp.scale.set(9.5, 9.5, 1);
  g.add(haloSp);

  g.scale.setScalar(scale);
  return g;
}

/** Curved ExtrudeGeometry Lanna Kalae V-shaped gable horns (กาแลเรือนล้านนา). */
export function createExtrudedLannaKalae(scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.12, 0.35, 0.26, 0.78);
  shape.quadraticCurveTo(0.32, 0.94, 0.42, 1.02);
  shape.quadraticCurveTo(0.22, 0.98, 0.12, 0.76);
  shape.quadraticCurveTo(0.0, 0.42, -0.06, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 });
  const mat = new THREE.MeshStandardMaterial({ color: '#4c2618', roughness: 0.72 });
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(geo, mat);
    horn.scale.x = sx;
    horn.rotation.z = sx * -0.22;
    g.add(horn);
  }
  // Glowing golden aura sprite visible from miles away across Ang Kaew
  const haloC = document.createElement('canvas');
  haloC.width = 64;
  haloC.height = 64;
  const hctx = haloC.getContext('2d')!;
  const hg = hctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  hg.addColorStop(0, 'rgba(255,244,184,0.95)');
  hg.addColorStop(0.4, 'rgba(255,196,72,0.45)');
  hg.addColorStop(1, 'rgba(255,180,40,0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 64, 64);
  const haloTex = new THREE.CanvasTexture(haloC);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  const haloSp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  haloSp.position.y = 2.6;
  haloSp.scale.set(9.5, 9.5, 1);
  g.add(haloSp);

  g.scale.setScalar(scale);
  return g;
}

/** Overhead sagging wires & curved gooseneck Chiang Mai streetlamps + volumetric haze cones. */
export function createNorthernLampsAndWires(): {
  group: THREE.Group;
  bulbMats: THREE.MeshStandardMaterial[];
  volumetricCones: THREE.ShaderMaterial[];
} {
  const group = new THREE.Group();
  const bulbMats: THREE.MeshStandardMaterial[] = [];
  const volumetricCones: THREE.ShaderMaterial[] = [];

  const steelMat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.45, metalness: 0.65 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#111827' });

  const lampXs: number[] = [];
  for (let x = -114; x <= 140; x += 22) {
    // Skip open middle of Ang Kaew Reservoir (-16..+32)
    if (x > -17 && x < 33) continue;
    lampXs.push(x);
  }

  const coneVert = /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vViewPos = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }
  `;
  const coneFrag = /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
      float vertFade = smoothstep(0.0, 0.52, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
      float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
      float edgeFade = pow(ndv, 2.8);
      gl_FragColor = vec4(uColor, vertFade * edgeFade * uOpacity * 0.48);
    }
  `;

  for (let i = 0; i < lampXs.length; i++) {
    const px = lampXs[i];
    const pz = -3.85;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 5.8, 8), steelMat);
    pole.position.set(px, 2.9, pz);
    pole.castShadow = true;
    group.add(pole);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 5.15, pz + 0.05),
      new THREE.Vector3(px, 5.55, pz + 0.65),
      new THREE.Vector3(px, 5.38, pz + 1.48),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.036, 8, false), steelMat));

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff4d4',
      emissive: '#ffb84d',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    bulbMats.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), bulbMat);
    bulb.position.set(px, 5.3, pz + 1.48);
    group.add(bulb);

    const coneMat = new THREE.ShaderMaterial({
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      uniforms: {
        uColor: { value: new THREE.Color('#ffd37a') },
        uOpacity: { value: 0.22 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    volumetricCones.push(coneMat);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.5, 5.2, 16, 1, true), coneMat);
    cone.position.set(px, 2.65, pz + 1.48);
    group.add(cone);

    if (i < lampXs.length - 1 && Math.abs(lampXs[i + 1] - px) < 30) {
      const nx = lampXs[i + 1];
      const midX = (px + nx) * 0.5;
      const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(px, 5.65, pz),
        new THREE.Vector3(midX, 4.9, pz),
        new THREE.Vector3(nx, 5.65, pz),
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 12, 0.015, 5, false), wireMat));
    }
  }

  return { group, bulbMats, volumetricCones };
}

/* ============================================================================
 * 3. CUSTOM GLSL ANG KAEW RESERVOIR WATER SHADER (Mountain Reflections & Ripples)
 * ============================================================================ */

export interface AngKaewWaterRefs {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (clock: number, period: string) => void;
}

export function createAngKaewWaterShader(): AngKaewWaterRefs {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color('#092838') },
      uShallowColor: { value: new THREE.Color('#1a525e') },
      uSkyColor: { value: new THREE.Color('#78b4e6') },
      uSunColor: { value: new THREE.Color('#fff1c4') },
      uSunDir: { value: new THREE.Vector3(-0.25, 0.6, -0.75).normalize() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.85 + uTime * 1.1) * cos(p.y * 1.4 - uTime * 0.9) * 0.04;
        float w2 = sin(p.x * 2.1 - uTime * 1.8 + p.y * 2.4) * 0.018;
        vWave = w1 + w2;
        p.z += vWave;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        float nx = cos(vWorldPos.x * 1.9 + uTime * 1.3) * 0.1 + sin(vWorldPos.z * 3.8 - uTime * 1.9) * 0.06;
        float nz = sin(vWorldPos.z * 2.4 - uTime * 1.2) * 0.1 + cos(vWorldPos.x * 3.6 + uTime * 1.7) * 0.06;
        vec3 n = normalize(vec3(nx, 1.0, nz));
        vec3 v = normalize(cameraPosition - vWorldPos);

        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.5);
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float shallow = 1.0 - smoothstep(0.0, 0.22, edgeDist);

        // Subtle mountain-silhouette mirror reflection tinted into sky reflection
        float mountBand = smoothstep(0.15, 0.55, vUv.y) * (0.28 + 0.14 * sin(vWorldPos.x * 0.12));
        vec3 baseCol = mix(uDeepColor, uShallowColor, shallow);
        vec3 reflCol = mix(uSkyColor, uDeepColor * 1.4, mountBand);
        vec3 col = mix(baseCol, reflCol, clamp(fresnel * 0.72 + 0.18, 0.0, 0.88));

        vec3 hVec = normalize(uSunDir + v);
        float spec = pow(max(dot(n, hVec), 0.0), 92.0) * 1.5;
        col += uSunColor * spec;

        // Soft shoreline shimmer
        float caustic = smoothstep(0.02, 0.048, abs(vWave)) * 0.16;
        col += vec3(0.7, 0.88, 0.96) * caustic;

        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(52.4, 15.5, 64, 24);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(8, 0.04, 0.4);
  mesh.receiveShadow = true;

  return {
    mesh,
    material,
    update: (clock, period) => {
      material.uniforms.uTime.value = clock;
      if (period === 'night') {
        material.uniforms.uSkyColor.value.set('#182a4c');
        material.uniforms.uSunColor.value.set('#c4dcff');
      } else if (period === 'evening' || period === 'dawn') {
        material.uniforms.uSkyColor.value.set('#d4754a');
        material.uniforms.uSunColor.value.set('#ffd082');
      } else {
        material.uniforms.uSkyColor.value.set('#7ab6e8');
        material.uniforms.uSunColor.value.set('#fff5cc');
      }
    },
  };
}

/* ============================================================================
 * 4. GPU INSTANCED FOLIAGE (ZERO GRASS ON WALKING ROAD/SIDEWALK!)
 * ============================================================================ */

export interface NorthernFoliageRefs {
  group: THREE.Group;
  update: (clock: number) => void;
}

export function createNorthernInstancedFoliage(): NorthernFoliageRefs {
  const group = new THREE.Group();
  const rand = seededRand(5051);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // A) 320 Instanced Highland Pine & Teak Forest Trees flanking Doi Suthep foothills (far behind sidewalk z < -7.5!)
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 3.6, 6);
  trunkGeo.translate(0, 1.8, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.92 });
  const canopyGeo = new THREE.ConeGeometry(1.55, 4.4, 7);
  canopyGeo.translate(0, 4.8, 0);
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#274c34', roughness: 0.88 });

  const treeCount = 260;
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  trunks.frustumCulled = false;
  canopies.frustumCulled = false;

  for (let i = 0; i < treeCount; i++) {
    const x = -124 + rand() * 320;
    const z = -9.2 - rand() * 14.0;
    const sc = 0.72 + rand() * 0.95;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc * 0.9, sc, sc * 0.9);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    canopies.setMatrixAt(i, dummy.matrix);

    // Subtle mix of evergreen highland pine & occasional pink Wild Himalayan Cherry (นางพญาเสือโคร่ง)
    if (rand() < 0.08) cTmp.set('#f4a8c4');
    else cTmp.setRGB(0.68 + rand() * 0.28, 0.88 + rand() * 0.24, 0.7 + rand() * 0.22);
    canopies.setColorAt(i, cTmp);
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  group.add(trunks, canopies);

  // B) 96 Instanced Lotus Pads + 32 Blossoms strictly on Ang Kaew Reservoir (x = -16..32, clear of bridge center)
  const padGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.03, 10, 1, false, 0, Math.PI * 1.88);
  const padMat = new THREE.MeshStandardMaterial({ color: '#1b6636', roughness: 0.74 });
  const pads = new THREE.InstancedMesh(padGeo, padMat, 96);

  const bloomGeo = new THREE.ConeGeometry(0.13, 0.19, 7);
  const bloomMat = new THREE.MeshStandardMaterial({
    color: '#f9a8d4',
    emissive: '#9d174d',
    emissiveIntensity: 0.28,
    roughness: 0.5,
  });
  const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, 32);
  let bIdx = 0;
  for (let i = 0; i < 96; i++) {
    const px = -16.5 + rand() * 48.0;
    const pz = rand() > 0.5 ? -3.4 + rand() * 2.2 : 2.1 + rand() * 2.8;
    if (Math.abs(px - 6) < 4.5 && Math.abs(pz) < 2.2) {
      dummy.position.set(-14, -2, -3);
      dummy.scale.setScalar(0.01);
    } else {
      dummy.position.set(px, 0.065, pz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      const sc = 0.65 + rand() * 0.85;
      dummy.scale.set(sc, 1, sc);
    }
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);
    if (i % 3 === 0 && bIdx < 32 && Math.abs(px - 6) >= 4.5) {
      dummy.position.set(px, 0.16, pz);
      dummy.rotation.set(Math.PI, rand() * Math.PI, 0);
      dummy.scale.setScalar(0.9 + rand() * 0.45);
      dummy.updateMatrix();
      blooms.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  pads.instanceMatrix.needsUpdate = true;
  blooms.instanceMatrix.needsUpdate = true;
  group.add(pads, blooms);

  // C) 110 Instanced Swaying Highland Bamboo Culms around Wat Pa Forest Temple (x = 128..204, strictly behind z < -6.0)
  const bambooGeo = new THREE.CylinderGeometry(0.055, 0.09, 7.2, 6);
  bambooGeo.translate(0, 3.6, 0);
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#3b6422', roughness: 0.8 });
  const bamboo = new THREE.InstancedMesh(bambooGeo, bambooMat, 110);
  for (let i = 0; i < 110; i++) {
    dummy.position.set(126 + rand() * 82, 0, -6.5 - rand() * 7.5);
    dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI, (rand() - 0.5) * 0.14);
    const sc = 0.78 + rand() * 0.62;
    dummy.scale.set(0.85, sc, 0.85);
    dummy.updateMatrix();
    bamboo.setMatrixAt(i, dummy.matrix);
  }
  bamboo.instanceMatrix.needsUpdate = true;
  group.add(bamboo);

  return {
    group,
    update: (clock) => {
      pads.position.y = Math.sin(clock * 1.45) * 0.016;
      blooms.position.y = Math.sin(clock * 1.45) * 0.016;
    },
  };
}

/* ============================================================================
 * 5. VOLUMETRIC GOD RAYS & HIGHLAND MIST SHAFTS (Volumetric Light)
 * ============================================================================ */

export interface NorthernShaftsRefs {
  group: THREE.Group;
  update: (clock: number, period: string) => void;
}

export function createNorthernVolumetricShafts(): NorthernShaftsRefs {
  const group = new THREE.Group();
  const mats: THREE.ShaderMaterial[] = [];

  const vert = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const frag = /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      float across = sin(vUv.x * 3.14159);
      float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
      float shimmer = 0.85 + 0.15 * sin(uTime * 0.8 + vUv.x * 5.0);
      gl_FragColor = vec4(uColor, across * across * along * uOpacity * shimmer);
    }
  `;

  const xs = [-102, -74, -44, -12, 8, 36, 78, 118, 162, 192];
  for (let i = 0; i < xs.length; i++) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uColor: { value: new THREE.Color('#ffe8b6') },
        uOpacity: { value: 0.08 },
        uTime: { value: i * 1.3 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    mats.push(mat);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 22.0), mat);
    plane.position.set(xs[i], 9.2, -5.2);
    plane.rotation.z = -0.32;
    group.add(plane);
  }

  return {
    group,
    update: (clock, period) => {
      for (const m of mats) {
        m.uniforms.uTime.value = clock;
        if (period === 'night') {
          m.uniforms.uColor.value.set('#a8ccff');
          m.uniforms.uOpacity.value = 0.06;
        } else if (period === 'evening' || period === 'dawn') {
          m.uniforms.uColor.value.set('#ffba70');
          m.uniforms.uOpacity.value = 0.115;
        } else {
          m.uniforms.uColor.value.set('#fff4d0');
          m.uniforms.uOpacity.value = 0.075;
        }
      }
    },
  };
}

/* ============================================================================
 * 6. GPU PARTICLE SYSTEMS (Yi Peng Sky Lanterns โคมลอย, Sakura Petals, Mist, Motes)
 * ============================================================================ */

export interface NorthernParticlesRefs {
  group: THREE.Group;
  update: (clock: number, period: string) => void;
}

export function createNorthernParticleSystems(): NorthernParticlesRefs {
  const group = new THREE.Group();
  const rand = seededRand(9921);

  const makePoints = (
    count: number,
    xRange: [number, number],
    yRange: [number, number],
    zRange: [number, number],
    colorHex: string,
    size: number,
    opacity: number,
    speed: number,
    rise = 0
  ) => {
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = xRange[0] + rand() * (xRange[1] - xRange[0]);
      pos[i * 3 + 1] = yRange[0] + rand() * (yRange[1] - yRange[0]);
      pos[i * 3 + 2] = zRange[0] + rand() * (zRange[1] - zRange[0]);
      phase[i] = rand() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(colorHex) },
        uSize: { value: size },
        uOpacity: { value: opacity },
        uSpeed: { value: speed },
        uRise: { value: rise },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform float uSize;
        uniform float uSpeed;
        uniform float uRise;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * uSpeed + aPhase * 2.5) * 0.8;
          p.y += sin(uTime * (uSpeed * 1.1) + aPhase * 1.9) * 0.35;
          if (uRise > 0.01) {
            p.y = mod(p.y + uTime * uRise + aPhase * 2.0, 22.0) + 2.5;
          } else if (uRise < -0.01) {
            p.y = 14.0 - mod(14.0 - p.y + uTime * abs(uRise) + aPhase * 2.0, 14.0);
          }
          vTwinkle = 0.5 + 0.5 * sin(uTime * 2.4 + aPhase * 4.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uSize * (22.0 / max(1.0, -mv.z)), 2.5, 44.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vTwinkle;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          float alpha = smoothstep(0.5, 0.06, d) * uOpacity * vTwinkle;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    return mat;
  };

  // 1) 96 Floating Yi Peng Khom Loi Sky Lanterns drifting upward over Ang Kaew & Doi Suthep at dusk/night!
  const khomMat = makePoints(96, [-118, 198], [3.5, 24.0], [-20.0, -7.5], '#ffba52', 24.0, 0.92, 0.35, 0.55);
  // 2) 120 Falling Pink Wild Himalayan Cherry Petals (ดอกนางพญาเสือโคร่ง)
  const petalMat = makePoints(120, [-115, 195], [0.5, 13.5], [-4.5, 2.2], '#fbcfe8', 8.5, 0.42, 0.9, -0.55);
  // 3) 140 Golden Highland Mist / Temple Incense Motes
  const moteMat = makePoints(140, [-110, 195], [0.8, 6.2], [-4.5, 1.8], '#fff0c4', 7.0, 0.35, 0.45, 0);
  // 4) 110 Cool Highland Morning/Night Mist Wisps drifting over Ang Kaew Reservoir
  const mistMat = makePoints(110, [-26, 44], [0.3, 1.8], [-5.2, 2.0], '#cbe5f0', 76.0, 0.16, 0.22, 0);

  return {
    group,
    update: (clock, period) => {
      khomMat.uniforms.uTime.value = clock;
      petalMat.uniforms.uTime.value = clock;
      moteMat.uniforms.uTime.value = clock;
      mistMat.uniforms.uTime.value = clock;

      const isNight = period === 'night';
      const isDusk = period === 'evening' || period === 'dawn';
      khomMat.uniforms.uOpacity.value = isNight ? 0.92 : isDusk ? 0.65 : 0.0;
      petalMat.uniforms.uOpacity.value = isNight ? 0.18 : 0.44;
      moteMat.uniforms.uOpacity.value = isNight ? 0.22 : 0.38;
      mistMat.uniforms.uOpacity.value = isNight ? 0.2 : isDusk ? 0.22 : 0.12;
    },
  };
}

/** Shared helper returning PBR highland road & grass materials for NorthernArchitecture. */
export function getNorthernPbrMaterials() {
  return {
    grass: createPbrMaterial('paddy_grass', 48, 8, { roughness: 0.96 }),
    road: createPbrMaterial('asphalt_wet', 36, 1, { roughness: 0.64, metalness: 0.12 }),
  };
}
