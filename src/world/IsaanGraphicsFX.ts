import * as THREE from 'three';
import { createPbrMaterial } from '../art/PbrTextureFactory';

/* ============================================================================
 * 1. DETERMINISTIC 2D fBM NOISE (for Noise Displacement Terrain & Hills)
 * ============================================================================ */

function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x: number, y: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/* ============================================================================
 * 2. NOISE-DISPLACED PHUPHAN HILLS & PADDY BUNDS (Noise Displacement)
 * ============================================================================ */

export interface PhuphanRangeRefs {
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
}

export function createNoiseDisplacedPhuphanRange(): PhuphanRangeRefs {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];

  const layers = [
    { z: -27.5, depth: 12.0, maxH: 10.5, freq: 0.048, seed: 1.7, baseCol: '#2a4d3d', peakCol: '#3f6873' },
    { z: -21.5, depth: 9.0, maxH: 5.8, freq: 0.072, seed: 9.3, baseCol: '#2d5736', peakCol: '#416c49' },
  ];

  for (const l of layers) {
    const segX = 160;
    const segZ = 18;
    const width = 320;
    const geo = new THREE.PlaneGeometry(width, l.depth, segX, segZ);
    geo.rotateX(-Math.PI * 0.5);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(l.baseCol);
    const cPeak = new THREE.Color(l.peakCol);
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      // Taper cleanly to ground along front/back edges so ridges sit organically into paddies
      const zNorm = vz / (l.depth * 0.5);
      const ridgeEnv = Math.max(0, 1 - zNorm * zNorm);
      const n1 = fbm2D((vx + 160) * l.freq + l.seed, vz * 0.14 + l.seed, 5);
      const n2 = Math.pow(Math.max(0, fbm2D((vx + 160) * l.freq * 0.45 + 3.1, l.seed * 2, 3)), 1.35);
      // Keep ridges lower behind the center village/temple so open sky breathes beautifully
      const h = (0.35 + n1 * 0.95) * n2 * l.maxH * ridgeEnv;
      pos.setY(i, Math.max(0, h - 0.18));

      const ht = THREE.MathUtils.clamp(h / (l.maxH * 0.72), 0, 1);
      cTmp.copy(cBase).lerp(cPeak, ht);
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(10, 0, l.z);
    mesh.receiveShadow = true;
    group.add(mesh);
    materials.push(mesh.material as THREE.MeshStandardMaterial);
  }

  return { group, materials };
}

/** Creates an undulating noise-displaced earthen paddy berm (คันนา) framing rice fields organically. */
export function createPaddyBundStrip(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(280, 1.8, 180, 4);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const zEnv = Math.max(0, 1 - Math.pow(z / 0.9, 2));
    const n = fbm2D(x * 0.16 + 4.2, z * 0.6, 3);
    pos.setY(i, zEnv * (0.14 + n * 0.24) - 0.04);
  }
  geo.computeVertexNormals();
  const mat = createPbrMaterial('laterite_earth', 38, 1, { roughness: 0.94 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(8, 0.02, -3.55);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

/* ============================================================================
 * 3. PROCEDURAL MODELING (LatheGeometry, ExtrudeGeometry, TubeGeometry)
 * ============================================================================ */

/** Lathe-turned glazed Thai Dragon Water Jar (โอ่งมังกร) with authentic curved belly & rolled lip. */
export function createLatheDragonJar(scale = 1.0, glazeColor = '#6e2a14'): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.22, 0.0),
    new THREE.Vector2(0.26, 0.08),
    new THREE.Vector2(0.39, 0.34),
    new THREE.Vector2(0.42, 0.52),
    new THREE.Vector2(0.36, 0.69),
    new THREE.Vector2(0.28, 0.78),
    new THREE.Vector2(0.33, 0.84),
    new THREE.Vector2(0.29, 0.86),
    new THREE.Vector2(0.25, 0.80),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  const mat = new THREE.MeshStandardMaterial({
    color: glazeColor,
    roughness: 0.26,
    metalness: 0.16,
  });
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Sculpted golden ceramic relief collar band around shoulder
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.37, 0.022, 8, 20),
    new THREE.MeshStandardMaterial({ color: '#c48f32', roughness: 0.35, metalness: 0.45 })
  );
  band.rotation.x = Math.PI * 0.5;
  band.position.y = 0.62;
  g.add(band);

  g.scale.setScalar(scale);
  return g;
}

/** Sculpted Lathe-turned Golden Thai Bell Chedi (เจดีย์ทรงลังกา) with smooth authentic profile. */
export function createLatheGoldenChedi(): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.02, 0.0),
    new THREE.Vector2(1.0, 0.2),
    new THREE.Vector2(0.84, 0.34),
    new THREE.Vector2(0.88, 0.48),
    new THREE.Vector2(0.76, 0.66),
    new THREE.Vector2(0.7, 0.92),
    new THREE.Vector2(0.78, 1.08),
    new THREE.Vector2(0.68, 1.48),
    new THREE.Vector2(0.42, 1.92),
    new THREE.Vector2(0.32, 2.02),
    new THREE.Vector2(0.34, 2.26), // Harmika
    new THREE.Vector2(0.24, 2.34),
    new THREE.Vector2(0.28, 2.52),
    new THREE.Vector2(0.18, 2.98),
    new THREE.Vector2(0.12, 3.35),
    new THREE.Vector2(0.06, 3.85),
    new THREE.Vector2(0.0, 4.18),
  ];
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e5b232',
    emissive: '#5e3d06',
    emissiveIntensity: 0.28,
    metalness: 0.78,
    roughness: 0.22,
  });
  const lathe = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), goldMat);
  lathe.castShadow = true;
  lathe.receiveShadow = true;
  g.add(lathe);

  // Glowing crystal dewdrop orb atop finial
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 12, 12),
    new THREE.MeshStandardMaterial({
      color: '#fffce0',
      emissive: '#ffe066',
      emissiveIntensity: 1.85,
      roughness: 0.1,
    })
  );
  orb.position.y = 4.24;
  g.add(orb);
  return g;
}

/** Extruded curving Thai Chofah / Horned gable finial (ช่อฟ้าเรือนไทย–อุโบสถ). */
export function createExtrudedChofah(scale = 1.0): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0);
  shape.quadraticCurveTo(-0.18, 0.36, -0.02, 0.68);
  shape.quadraticCurveTo(0.12, 0.96, 0.22, 1.18);
  shape.quadraticCurveTo(0.2, 0.88, 0.1, 0.54);
  shape.quadraticCurveTo(0.06, 0.24, 0.14, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color: '#f2c144',
    emissive: '#6e4c08',
    emissiveIntensity: 0.32,
    metalness: 0.72,
    roughness: 0.25,
  });
  const m = new THREE.Mesh(geo, mat);
  m.scale.setScalar(scale);
  m.castShadow = true;
  return m;
}

/** Sagging catenary power lines & curved steel streetlamps stretching along the Isaan village road. */
export function createPowerLinesAndGooseneckLamps(): {
  group: THREE.Group;
  bulbMats: THREE.MeshStandardMaterial[];
  volumetricCones: THREE.ShaderMaterial[];
} {
  const group = new THREE.Group();
  const bulbMats: THREE.MeshStandardMaterial[] = [];
  const volumetricCones: THREE.ShaderMaterial[] = [];

  const poleMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.86, metalness: 0.08 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.65 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#111827' });

  const poleXs: number[] = [];
  for (let x = -112; x <= 102; x += 18) poleXs.push(x);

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

  for (let i = 0; i < poleXs.length; i++) {
    const px = poleXs[i];
    const pz = -3.85;
    // Tapered Thai concrete utility pole + crossarm
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.2, 0.18), poleMat);
    pole.position.set(px, 3.1, pz);
    pole.castShadow = true;
    group.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.1), steelMat);
    arm.position.set(px, 5.75, pz);
    group.add(arm);

    // Curved TubeGeometry gooseneck streetlamp bracket!
    const lampCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 4.95, pz + 0.08),
      new THREE.Vector3(px, 5.28, pz + 0.7),
      new THREE.Vector3(px, 5.1, pz + 1.55),
    ]);
    const armTube = new THREE.Mesh(new THREE.TubeGeometry(lampCurve, 10, 0.036, 8, false), steelMat);
    group.add(armTube);

    // Emissive lamp hood & glowing bulb seated snugly inside fixture head
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.46), steelMat);
    hood.position.set(px, 5.12, pz + 1.5);
    group.add(hood);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff6d6',
      emissive: '#ffbc54',
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    bulbMats.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bulbMat);
    bulb.position.set(px, 5.02, pz + 1.55);
    group.add(bulb);

    // Volumetric light haze cone hanging gently under every streetlamp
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
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.0, 16, 1, true), coneMat);
    cone.position.set(px, 2.52, pz + 1.55);
    group.add(cone);

    // Catenary power wires connecting to next pole
    if (i < poleXs.length - 1) {
      const nx = poleXs[i + 1];
      const midX = (px + nx) * 0.5;
      for (const zOff of [-0.14, 0.14]) {
        const wireCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(px, 5.78, pz + zOff),
          new THREE.Vector3(midX, 4.95, pz + zOff),
          new THREE.Vector3(nx, 5.78, pz + zOff),
        ]);
        const wire = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 12, 0.016, 5, false), wireMat);
        group.add(wire);
      }
    }
  }

  return { group, bulbMats, volumetricCones };
}

/* ============================================================================
 * 4. CUSTOM GLSL ANIMATED WATER SHADER (Pond with Fresnel, Ripples & Foam)
 * ============================================================================ */

export interface WaterShaderController {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (clock: number, isNight: boolean, isDusk: boolean, eerie: boolean) => void;
}

export function createAnimatedPondWaterShader(
  centerX: number,
  centerZ: number,
  width: number,
  depth: number
): WaterShaderController {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color('#0c3846') },
      uShallowColor: { value: new THREE.Color('#1c6460') },
      uSkyColor: { value: new THREE.Color('#7fb3dc') },
      uSunColor: { value: new THREE.Color('#fff2c4') },
      uSunDir: { value: new THREE.Vector3(-0.35, 0.65, -0.6).normalize() },
      uEerie: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 2.1 + uTime * 1.6) * cos(p.y * 2.4 - uTime * 1.2) * 0.032;
        float w2 = sin(p.x * 4.3 - uTime * 2.3 + p.y * 3.1) * 0.016;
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
      uniform float uEerie;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        // Multi-directional capillary normal perturbation
        float nx = cos(vWorldPos.x * 3.2 + uTime * 1.8) * 0.12 + sin(vWorldPos.z * 5.1 - uTime * 2.2) * 0.08;
        float nz = sin(vWorldPos.z * 3.7 - uTime * 1.5) * 0.12 + cos(vWorldPos.x * 4.8 + uTime * 2.0) * 0.08;
        vec3 n = normalize(vec3(nx, 1.0, nz));
        vec3 v = normalize(cameraPosition - vWorldPos);

        // Fresnel sky reflection
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.8);
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float shallow = 1.0 - smoothstep(0.0, 0.28, edgeDist);

        vec3 baseCol = mix(uDeepColor, uShallowColor, shallow);
        vec3 reflCol = mix(uSkyColor, vec3(0.28, 0.85, 0.42), uEerie * 0.32);
        vec3 col = mix(baseCol, reflCol, clamp(fresnel * 0.72 + 0.16, 0.0, 0.85));

        // Sun / Moon specular glints
        vec3 hVec = normalize(uSunDir + v);
        float spec = pow(max(dot(n, hVec), 0.0), 96.0) * 1.6;
        col += uSunColor * spec;

        // Subtle shimmering caustic ripples & shore foam band
        float caustic = smoothstep(0.015, 0.042, abs(vWave)) * 0.18;
        col += vec3(0.65, 0.88, 0.95) * caustic;
        float foam = (1.0 - smoothstep(0.0, 0.075, edgeDist)) * (0.45 + 0.35 * sin(vWorldPos.x * 4.5 + uTime * 2.5));
        col = mix(col, vec3(0.86, 0.94, 0.96), clamp(foam * 0.32, 0.0, 0.36));

        gl_FragColor = vec4(col, 0.93);
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(width, depth, 42, 32);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(centerX, 0.065, centerZ);
  mesh.receiveShadow = true;

  return {
    mesh,
    material,
    update: (clock, isNight, isDusk, eerie) => {
      material.uniforms.uTime.value = clock;
      material.uniforms.uEerie.value = THREE.MathUtils.lerp(material.uniforms.uEerie.value, eerie ? 1.0 : 0.0, 0.05);
      if (isNight) {
        material.uniforms.uSkyColor.value.set('#1e3252');
        material.uniforms.uSunColor.value.set('#c4dcff');
      } else if (isDusk) {
        material.uniforms.uSkyColor.value.set('#d97c4a');
        material.uniforms.uSunColor.value.set('#ffd07a');
      } else {
        material.uniforms.uSkyColor.value.set('#80b8e6');
        material.uniforms.uSunColor.value.set('#fff5cc');
      }
    },
  };
}

/* ============================================================================
 * 5. GPU INSTANCED FOLIAGE (2,200 Rice Stalks, 900 Grass Tufts, Lotus, Bamboo)
 * ============================================================================ */

export interface InstancedFoliageRefs {
  group: THREE.Group;
  update: (clock: number, windStrength: number, isNight: boolean, isDusk: boolean) => void;
}

export function createInstancedIsaanFoliage(): InstancedFoliageRefs {
  const group = new THREE.Group();
  const rand = seededRand(2549);

  // Wind-swaying vertex shader material for rice & grass
  const bladeMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWind: { value: 1.0 },
      uBaseColor: { value: new THREE.Color('#274a22') },
      uTipColor: { value: new THREE.Color('#96ab42') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWind;
      varying float vHeight;
      varying vec3 vTint;
      void main() {
        vHeight = clamp(position.y, 0.0, 1.0);
        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 1.9 + worldBase.x * 0.45 + worldBase.z * 0.35) * 0.14 * uWind;
        sway += sin(uTime * 3.2 + worldBase.x * 1.1) * 0.05 * uWind;
        vec3 p = position;
        p.x += sway * vHeight * vHeight;
        p.z += sway * 0.45 * vHeight * vHeight;
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #else
          vTint = vec3(1.0);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uTipColor;
      varying float vHeight;
      varying vec3 vTint;
      void main() {
        vec3 col = mix(uBaseColor, uTipColor, pow(vHeight, 0.85)) * vTint;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Tapered rice blade cluster geometry (crossed pair = rich volume from any angle!)
  const makeBladeClusterGeo = (h: number, w: number) => {
    const positions: number[] = [];
    for (let i = 0; i < 2; i++) {
      const a = i * (Math.PI * 0.5);
      const ca = Math.cos(a) * w;
      const sa = Math.sin(a) * w;
      positions.push(
        -ca, 0, -sa,
         ca, 0,  sa,
          0, h,   0
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  };

  // A) 2,200 Instanced Golden-Green Rice Paddy Stalks
  const riceGeo = makeBladeClusterGeo(0.95, 0.12);
  const riceCount = 2200;
  const riceMesh = new THREE.InstancedMesh(riceGeo, bladeMat, riceCount);
  riceMesh.frustumCulled = false;
  const riceRanges: [number, number][] = [
    [-124, -108],
    [-102, -92],
    [-85, -60],
    [-26, -7.2],
    [7.8, 17.5],
    [60, 92],
    [102, 132],
  ];
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < riceCount; i++) {
    const rng = riceRanges[Math.floor(rand() * riceRanges.length)];
    const x = rng[0] + rand() * (rng[1] - rng[0]);
    const z = -4.0 - rand() * 11.5;
    dummy.position.set(x, 0, z);
    dummy.rotation.y = rand() * Math.PI * 2;
    const sc = 0.72 + rand() * 0.65;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.45), sc);
    dummy.updateMatrix();
    riceMesh.setMatrixAt(i, dummy.matrix);
    // Natural patchy green-to-harvest-gold tint variation
    const goldPatch = fbm2D(x * 0.12, z * 0.15, 2);
    cTmp.setRGB(0.88 + goldPatch * 0.25, 0.92 + rand() * 0.18, 0.68 + rand() * 0.2);
    riceMesh.setColorAt(i, cTmp);
  }
  riceMesh.instanceMatrix.needsUpdate = true;
  if (riceMesh.instanceColor) riceMesh.instanceColor.needsUpdate = true;
  group.add(riceMesh);

  // B) 420 Instanced soft grass tufts tucked strictly behind the paddy bund (zero grass on the walking path!)
  const grassGeo = makeBladeClusterGeo(0.42, 0.08);
  const grassCount = 420;
  const grassMesh = new THREE.InstancedMesh(grassGeo, bladeMat, grassCount);
  grassMesh.frustumCulled = false;
  for (let i = 0; i < grassCount; i++) {
    const x = -124 + rand() * 260;
    const z = -3.9 - rand() * 1.6;
    dummy.position.set(x, 0, z);
    dummy.rotation.y = rand() * Math.PI * 2;
    const sc = 0.65 + rand() * 0.65;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
    cTmp.setRGB(0.76 + rand() * 0.24, 0.92 + rand() * 0.14, 0.62 + rand() * 0.18);
    grassMesh.setColorAt(i, cTmp);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);

  // C) 72 Instanced Lotus Pads + 24 Pink Lotus Blossoms on the Pond (x = 18.4..24.8)
  const padGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.025, 10, 1, false, 0, Math.PI * 1.88);
  const padMat = new THREE.MeshStandardMaterial({ color: '#2b6b36', roughness: 0.72 });
  const padCount = 72;
  const pads = new THREE.InstancedMesh(padGeo, padMat, padCount);
  const bloomGeo = new THREE.ConeGeometry(0.11, 0.15, 7);
  const bloomMat = new THREE.MeshStandardMaterial({
    color: '#f472b6',
    emissive: '#831843',
    emissiveIntensity: 0.22,
    roughness: 0.55,
  });
  const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, 24);
  let bloomIdx = 0;
  for (let i = 0; i < padCount; i++) {
    const px = 18.5 + rand() * 6.2;
    const pz = -1.0 - rand() * 4.4;
    dummy.position.set(px, 0.085, pz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.65 + rand() * 0.8;
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);
    if (i % 3 === 0 && bloomIdx < 24) {
      dummy.position.set(px, 0.16, pz);
      dummy.rotation.set(Math.PI, rand() * Math.PI, 0);
      dummy.scale.setScalar(0.85 + rand() * 0.4);
      dummy.updateMatrix();
      blooms.setMatrixAt(bloomIdx++, dummy.matrix);
    }
  }
  pads.instanceMatrix.needsUpdate = true;
  blooms.instanceMatrix.needsUpdate = true;
  group.add(pads, blooms);

  // D) 140 Instanced Swaying Bamboo Culms around Pond & Cemetery Grove
  const bambooGeo = new THREE.CylinderGeometry(0.055, 0.085, 6.2, 6);
  bambooGeo.translate(0, 3.1, 0);
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#3f6212', roughness: 0.78 });
  const bambooCount = 140;
  const bambooMesh = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooCount);
  bambooMesh.castShadow = true;
  bambooMesh.frustumCulled = false;
  const bambooZones = [
    { xMin: 24.4, xMax: 26.8, zMin: -6.5, zMax: -3.2, n: 26 },
    { xMin: 105.0, xMax: 131.0, zMin: -8.5, zMax: -4.2, n: 74 },
    { xMin: -102.0, xMax: -93.0, zMin: -7.5, zMax: -4.2, n: 40 },
  ];
  let bIdx = 0;
  for (const bz of bambooZones) {
    for (let k = 0; k < bz.n && bIdx < bambooCount; k++) {
      dummy.position.set(
        bz.xMin + rand() * (bz.xMax - bz.xMin),
        0,
        bz.zMin + rand() * (bz.zMax - bz.zMin)
      );
      dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI, (rand() - 0.5) * 0.16);
      const sy = 0.7 + rand() * 0.65;
      dummy.scale.set(0.8 + rand() * 0.4, sy, 0.8 + rand() * 0.4);
      dummy.updateMatrix();
      bambooMesh.setMatrixAt(bIdx++, dummy.matrix);
    }
  }
  bambooMesh.instanceMatrix.needsUpdate = true;
  group.add(bambooMesh);

  // E) 96 Instanced Marigold & Wildflower Clusters flanking temple, shrines & cottages
  const flowerGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.7,
    emissive: '#3d2804',
    emissiveIntensity: 0.15,
  });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 96);
  const fPal = ['#facc15', '#fb923c', '#f472b6', '#fef08a'];
  for (let i = 0; i < 96; i++) {
    const clusterCenter = i < 32 ? 32.0 + (rand() - 0.5) * 20 : i < 64 ? -4.0 + (rand() - 0.5) * 20 : 114.0 + (rand() - 0.5) * 18;
    dummy.position.set(clusterCenter, 0.12 + rand() * 0.16, -2.2 - rand() * 1.6);
    dummy.scale.setScalar(0.75 + rand() * 0.75);
    dummy.rotation.set(rand(), rand(), rand());
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    flowers.setColorAt(i, cTmp.set(fPal[Math.floor(rand() * fPal.length)]));
  }
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  group.add(flowers);

  return {
    group,
    update: (clock, windStrength, isNight, isDusk) => {
      bladeMat.uniforms.uTime.value = clock;
      bladeMat.uniforms.uWind.value = windStrength;
      if (isNight) {
        bladeMat.uniforms.uBaseColor.value.set('#0e2116');
        bladeMat.uniforms.uTipColor.value.set('#2c4d30');
      } else if (isDusk) {
        bladeMat.uniforms.uBaseColor.value.set('#283a1a');
        bladeMat.uniforms.uTipColor.value.set('#b88930');
      } else {
        bladeMat.uniforms.uBaseColor.value.set('#254a1f');
        bladeMat.uniforms.uTipColor.value.set('#9ab546');
      }
      // Gentle lotus pond bobbing
      pads.position.y = Math.sin(clock * 1.7) * 0.014;
      blooms.position.y = Math.sin(clock * 1.7) * 0.014;
    },
  };
}

/* ============================================================================
 * 6. VOLUMETRIC GOD RAYS & MOONBEAM SHAFTS (Volumetric Light)
 * ============================================================================ */

export interface VolumetricShaftsRefs {
  group: THREE.Group;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
}

export function createVolumetricSunShafts(): VolumetricShaftsRefs {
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
      float shimmer = 0.85 + 0.15 * sin(uTime * 0.9 + vUv.x * 6.0);
      gl_FragColor = vec4(uColor, across * across * along * uOpacity * shimmer);
    }
  `;

  const shaftXs = [-96, -68, -42, -16, 0, 22, 40.5, 76, 112, 128];
  for (let i = 0; i < shaftXs.length; i++) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uColor: { value: new THREE.Color('#ffe5a8') },
        uOpacity: { value: 0.085 },
        uTime: { value: i * 1.4 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    mats.push(mat);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 17.0), mat);
    plane.position.set(shaftXs[i], 7.2, -3.5 - (i % 2) * 1.4);
    plane.rotation.z = -0.34;
    group.add(plane);
  }

  return {
    group,
    update: (clock, isNight, isDusk) => {
      for (const m of mats) {
        m.uniforms.uTime.value = clock;
        if (isNight) {
          m.uniforms.uColor.value.set('#9ec5ff');
          m.uniforms.uOpacity.value = 0.055;
        } else if (isDusk) {
          m.uniforms.uColor.value.set('#ffb366');
          m.uniforms.uOpacity.value = 0.11;
        } else {
          m.uniforms.uColor.value.set('#fff1c4');
          m.uniforms.uOpacity.value = 0.075;
        }
      }
    },
  };
}

/* ============================================================================
 * 7. GPU PARTICLE SYSTEMS (Fireflies, Temple Incense/Dust Motes, Mist, Embers)
 * ============================================================================ */

export interface IsaanParticleSystemsRefs {
  group: THREE.Group;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
}

export function createIsaanParticleSystems(): IsaanParticleSystemsRefs {
  const group = new THREE.Group();
  const rand = seededRand(8871);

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
          p.x += sin(uTime * uSpeed + aPhase * 3.0) * 0.65;
          p.y += sin(uTime * (uSpeed * 1.3) + aPhase * 2.1) * 0.35;
          if (uRise > 0.01) {
            p.y = mod(p.y + uTime * uRise + aPhase, 4.2) + 0.3;
          }
          vTwinkle = 0.45 + 0.55 * sin(uTime * 3.2 + aPhase * 5.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uSize * (18.0 / max(1.0, -mv.z)), 2.0, 42.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vTwinkle;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          float alpha = smoothstep(0.5, 0.05, d) * uOpacity * vTwinkle;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    return mat;
  };

  // 1) 200 glowing Isaan Fireflies (active dusk & night across entire village)
  const fireflyMat = makePoints(200, [-118, 134], [0.55, 3.6], [-6.5, 1.5], '#d8ff66', 14.0, 0.85, 0.75);
  // 2) 140 shimmering Sunlight Dust / Temple Incense Motes
  const moteMat = makePoints(140, [-110, 130], [0.6, 5.2], [-4.2, 2.2], '#ffeab0', 7.5, 0.42, 0.42);
  // 3) 90 rising glowing Ember Sparks around Stilt House, Temple & Fair
  const emberMat = makePoints(90, [-60, 92], [0.2, 2.5], [-3.8, 0.8], '#ff9b42', 8.5, 0.65, 1.2, 0.85);
  // 4) 110 low drifting Ground Mist Wisps over pond & cemetery
  const mistMat = makePoints(110, [14, 136], [0.2, 1.15], [-5.2, 1.6], '#b8d4c8', 68.0, 0.16, 0.25);

  return {
    group,
    update: (clock, isNight, isDusk) => {
      fireflyMat.uniforms.uTime.value = clock;
      moteMat.uniforms.uTime.value = clock;
      emberMat.uniforms.uTime.value = clock;
      mistMat.uniforms.uTime.value = clock;

      fireflyMat.uniforms.uOpacity.value = isNight ? 0.92 : isDusk ? 0.62 : 0.08;
      moteMat.uniforms.uOpacity.value = isNight ? 0.22 : isDusk ? 0.46 : 0.36;
      emberMat.uniforms.uOpacity.value = isNight ? 0.78 : isDusk ? 0.62 : 0.2;
      mistMat.uniforms.uOpacity.value = isNight ? 0.22 : isDusk ? 0.12 : 0.03;
    },
  };
}
