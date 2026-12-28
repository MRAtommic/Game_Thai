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

export interface NaturalWorldFXPack {
  group: THREE.Group;
  waterMesh?: THREE.Mesh;
  update: (clock: number, isNight: boolean, isDusk: boolean, active?: boolean) => void;
}

function buildNoiseRidge(
  minX: number,
  maxX: number,
  z: number,
  depth: number,
  maxH: number,
  baseHex: string,
  topHex: string,
  seed: number
): THREE.Mesh {
  const w = maxX - minX;
  const geo = new THREE.PlaneGeometry(w, depth, 140, 12);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cB = new THREE.Color(baseHex);
  const cT = new THREE.Color(topHex);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const vz = pos.getZ(i);
    const env = Math.max(0, 1 - Math.pow(vz / (depth * 0.5), 2));
    const n = fbm2D((x + 200) * 0.048 + seed, vz * 0.14 + seed, 4);
    const h = (0.4 + n * maxH) * env;
    pos.setY(i, Math.max(0, h - 0.18));
    cTmp.copy(cB).lerp(cT, THREE.MathUtils.clamp(h / (maxH * 0.85), 0, 1));
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  );
  mesh.position.set((minX + maxX) * 0.5, 0, z);
  mesh.receiveShadow = true;
  return mesh;
}

function buildWaterShader(
  cx: number,
  cz: number,
  y: number,
  w: number,
  d: number,
  deepHex: string,
  shallowHex: string
): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(deepHex) },
      uShallow: { value: new THREE.Color(shallowHex) },
      uSky: { value: new THREE.Color('#6ba2d4') },
      uGlint: { value: new THREE.Color('#fff2c4') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w = sin(p.x * 1.4 + uTime * 1.5) * cos(p.y * 1.9 - uTime * 1.2) * 0.032;
        vWave = w;
        p.z += w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSky;
      uniform vec3 uGlint;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        float nx = cos(vWorldPos.x * 2.5 + uTime * 1.7) * 0.12;
        float nz = sin(vWorldPos.z * 2.9 - uTime * 1.3) * 0.12;
        vec3 n = normalize(vec3(nx, 1.0, nz));
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.5);
        float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        vec3 base = mix(uDeep, uShallow, 1.0 - smoothstep(0.0, 0.25, edge));
        vec3 col = mix(base, uSky, clamp(fresnel * 0.72 + 0.16, 0.0, 0.85));
        float sp = smoothstep(0.014, 0.032, abs(vWave)) * 0.28;
        col += uGlint * sp;
        gl_FragColor = vec4(col, 0.93);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d, 42, 20), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(cx, y, cz);
  return { mesh, mat };
}

function buildLatheStupaOrJar(kind: 'stupa' | 'jar', colorHex: string, metalness = 0.2, roughness = 0.45): THREE.Mesh {
  const pts =
    kind === 'stupa'
      ? [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.95, 0),
          new THREE.Vector2(0.88, 0.35),
          new THREE.Vector2(0.65, 0.85),
          new THREE.Vector2(0.72, 1.2),
          new THREE.Vector2(0.45, 1.95),
          new THREE.Vector2(0.24, 2.5),
          new THREE.Vector2(0.14, 3.2),
          new THREE.Vector2(0, 3.85),
        ]
      : [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.22, 0),
          new THREE.Vector2(0.38, 0.38),
          new THREE.Vector2(0.4, 0.58),
          new THREE.Vector2(0.25, 0.82),
          new THREE.Vector2(0.31, 0.9),
          new THREE.Vector2(0.23, 0.92),
        ];
  const m = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 20),
    new THREE.MeshStandardMaterial({ color: colorHex, metalness, roughness })
  );
  m.castShadow = true;
  return m;
}

function buildVolumetricShafts(xs: number[], y = 8.4, z = -4.8): { group: THREE.Group; mats: THREE.ShaderMaterial[] } {
  const group = new THREE.Group();
  const mats: THREE.ShaderMaterial[] = [];
  const vert = /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `;
  const frag = /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      float across = sin(vUv.x * 3.14159);
      float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
      gl_FragColor = vec4(uColor, across * across * along * uOpacity);
    }
  `;
  for (const x of xs) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: { uColor: { value: new THREE.Color('#fff1c4') }, uOpacity: { value: 0.06 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    mats.push(mat);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 19.0), mat);
    pl.position.set(x, y, z);
    pl.rotation.z = -0.32;
    group.add(pl);
  }
  return { group, mats };
}

function buildLampConesAndWires(
  xs: number[],
  pz: number,
  poleH: number,
  bulbHex: string,
  addWires: boolean
): { group: THREE.Group; bulbs: THREE.MeshStandardMaterial[]; cones: THREE.ShaderMaterial[] } {
  const group = new THREE.Group();
  const bulbs: THREE.MeshStandardMaterial[] = [];
  const cones: THREE.ShaderMaterial[] = [];
  const steelMat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.55, metalness: 0.6 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

  const cVert = /* glsl */ `
    varying vec2 vUv; varying vec3 vNormal; varying vec3 vViewPos;
    void main() {
      vUv = uv; vNormal = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position, 1.0); vViewPos = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }
  `;
  const cFrag = /* glsl */ `
    uniform vec3 uColor; uniform float uOpacity;
    varying vec2 vUv; varying vec3 vNormal; varying vec3 vViewPos;
    void main() {
      float vf = smoothstep(0.0, 0.52, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
      float ef = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 2.8);
      gl_FragColor = vec4(uColor, vf * ef * uOpacity * 0.48);
    }
  `;

  for (let i = 0; i < xs.length; i++) {
    const px = xs[i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, poleH, 8), steelMat);
    pole.position.set(px, poleH * 0.5, pz);
    pole.castShadow = true;
    group.add(pole);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, poleH - 0.55, pz),
      new THREE.Vector3(px, poleH - 0.12, pz + 0.55),
      new THREE.Vector3(px, poleH - 0.25, pz + 1.25),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.03, 7, false), steelMat));

    const bMat = new THREE.MeshStandardMaterial({
      color: '#fff8e1',
      emissive: bulbHex,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    bulbs.push(bMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bMat);
    bulb.position.set(px, poleH - 0.34, pz + 1.25);
    group.add(bulb);

    const coneMat = new THREE.ShaderMaterial({
      vertexShader: cVert,
      fragmentShader: cFrag,
      uniforms: { uColor: { value: new THREE.Color(bulbHex) }, uOpacity: { value: 0.18 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    cones.push(coneMat);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3, poleH - 0.4, 14, 1, true), coneMat);
    cone.position.set(px, (poleH - 0.4) * 0.5, pz + 1.25);
    group.add(cone);

    if (addWires && i < xs.length - 1 && xs[i + 1] - px < 32) {
      const nx = xs[i + 1];
      const wc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(px, poleH - 0.2, pz),
        new THREE.Vector3((px + nx) * 0.5, poleH - 0.9, pz),
        new THREE.Vector3(nx, poleH - 0.2, pz),
      ]);
      group.add(new THREE.Mesh(new THREE.TubeGeometry(wc, 10, 0.014, 5, false), wireMat));
    }
  }
  return { group, bulbs, cones };
}

function buildParticleLayer(
  count: number,
  xR: [number, number],
  yR: [number, number],
  zR: [number, number],
  color: string,
  size: number,
  opacity: number,
  speed: number,
  rise: number,
  seed: number
): { pts: THREE.Points; mat: THREE.ShaderMaterial } {
  const rand = seededRand(seed);
  const pos = new Float32Array(count * 3);
  const ph = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = xR[0] + rand() * (xR[1] - xR[0]);
    pos[i * 3 + 1] = yR[0] + rand() * (yR[1] - yR[0]);
    pos[i * 3 + 2] = zR[0] + rand() * (zR[1] - zR[0]);
    ph[i] = rand() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uSize: { value: size },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uRise: { value: rise },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime; uniform float uSize; uniform float uSpeed; uniform float uRise;
      varying float vTw;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * uSpeed + aPhase * 3.0) * 0.65;
        p.y += sin(uTime * (uSpeed * 1.2) + aPhase * 2.1) * 0.25;
        if (uRise > 0.01) p.y = mod(p.y + uTime * uRise + aPhase, 4.6) + 0.4;
        vTw = 0.45 + 0.55 * sin(uTime * 3.2 + aPhase * 4.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uSize * (18.0 / max(1.0, -mv.z)), 2.0, 44.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uOpacity; varying float vTw;
      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        gl_FragColor = vec4(uColor, smoothstep(0.5, 0.06, d) * uOpacity * vTw);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { pts, mat };
}

/* ============================================================================
 * PUBLIC PACK BUILDERS (Ch3 School, Ch4 Ayutthaya, Ch6 Ban Dong Phee Pop)
 * ============================================================================ */

export function buildSchoolNaturalFX(): NaturalWorldFXPack {
  const group = new THREE.Group();
  const rand = seededRand(3031);
  const dummy = new THREE.Object3D();

  // 1. Noise-displaced distant treeline ridge
  group.add(buildNoiseRidge(-145, 145, -23.0, 12.0, 7.2, '#1d3124', '#314c3c', 2.4));

  // 2. Procedural utility poles, curved gooseneck lamps & sagging power lines
  const lamps = buildLampConesAndWires([-120, -98, -74, -52, 42, 68, 94, 118], -3.9, 5.8, '#ffe29c', true);
  group.add(lamps.group);

  // 3. Instanced back-fence bamboo & campus trees (STRICTLY behind wall z < -5.2, ZERO yard grass!)
  const bambooGeo = new THREE.CylinderGeometry(0.05, 0.08, 6.2, 6);
  bambooGeo.translate(0, 3.1, 0);
  const bamboo = new THREE.InstancedMesh(bambooGeo, new THREE.MeshStandardMaterial({ color: '#2b5224', roughness: 0.85 }), 90);
  for (let i = 0; i < 90; i++) {
    dummy.position.set(-128 + rand() * 256, 0, -5.8 - rand() * 6.0);
    dummy.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI, (rand() - 0.5) * 0.14);
    dummy.scale.set(0.9, 0.75 + rand() * 0.6, 0.9);
    dummy.updateMatrix();
    bamboo.setMatrixAt(i, dummy.matrix);
  }
  bamboo.instanceMatrix.needsUpdate = true;
  group.add(bamboo);

  // 4. Procedural Lathe rainwater urns flanking old school entrance
  for (const ux of [-50.5, 38.5]) {
    const jar = buildLatheStupaOrJar('jar', '#5b3a24', 0.15, 0.35);
    jar.position.set(ux, 0, -2.1);
    group.add(jar);
  }

  // 5. Shimmering Rainwater Reflection Pond Shader (outside west gate/ditch)
  const water = buildWaterShader(-70, -4.6, 0.03, 18, 4.2, '#0d2630', '#1d464d');
  group.add(water.mesh);

  // 6. Volumetric shafts + dust motes + low mist + moths
  const shafts = buildVolumetricShafts([-96, -54, -18, 18, 64, 108]);
  group.add(shafts.group);
  const motes = buildParticleLayer(120, [-120, 120], [0.6, 7.0], [-3.0, 2.0], '#fff0c4', 7.5, 0.32, 0.42, 0, 311);
  const mist = buildParticleLayer(80, [-120, 120], [0.25, 1.3], [-3.0, 2.2], '#a8c2cc', 70.0, 0.13, 0.2, 0, 312);
  const fireflies = buildParticleLayer(70, [-110, 118], [0.6, 3.8], [-3.5, 1.5], '#d8ff72', 11.0, 0.65, 0.9, 0, 313);
  group.add(motes.pts, mist.pts, fireflies.pts);

  return {
    group,
    waterMesh: water.mesh,
    update: (clock, isNight, isDusk, active = true) => {
      group.visible = active;
      if (!active) return;
      water.mat.uniforms.uTime.value = clock;
      water.mat.uniforms.uSky.value.set(isNight ? '#15243e' : isDusk ? '#9e5d4a' : '#72a6d4');
      motes.mat.uniforms.uTime.value = clock;
      mist.mat.uniforms.uTime.value = clock;
      fireflies.mat.uniforms.uTime.value = clock;
      fireflies.mat.uniforms.uOpacity.value = isNight ? 0.72 : isDusk ? 0.4 : 0.0;
      mist.mat.uniforms.uOpacity.value = isNight ? 0.17 : isDusk ? 0.12 : 0.04;
      for (const b of lamps.bulbs) b.emissiveIntensity = isNight ? 2.4 : isDusk ? 1.55 : 0.15;
      for (const c of lamps.cones) c.uniforms.uOpacity.value = isNight ? 0.2 : isDusk ? 0.12 : 0.0;
      for (const s of shafts.mats) {
        s.uniforms.uColor.value.set(isNight ? '#90b4f2' : isDusk ? '#ffb570' : '#fff1c4');
        s.uniforms.uOpacity.value = isNight ? 0.05 : isDusk ? 0.08 : 0.05;
      }
    },
  };
}

export function buildAyutthayaNaturalFX(): NaturalWorldFXPack {
  const group = new THREE.Group();
  const rand = seededRand(4041);
  const dummy = new THREE.Object3D();

  // 1. Noise-displaced distant Chao Phraya jungle ridge + ancient Lathe brick/gold chedi silhouettes
  group.add(buildNoiseRidge(-135, 165, -24.0, 14.0, 6.2, '#243422', '#4c5e42', 5.8));
  for (const cx of [-88, -32, 24, 78, 126]) {
    const chedi = buildLatheStupaOrJar('stupa', cx === 24 ? '#b88a32' : '#7a3b26', cx === 24 ? 0.5 : 0.08, cx === 24 ? 0.35 : 0.85);
    chedi.position.set(cx, 0.2, -16.5 - (Math.abs(cx) % 4));
    chedi.scale.setScalar(1.35 + (Math.abs(cx) % 3) * 0.25);
    group.add(chedi);
  }

  // 2. Ancient warm riverfront oil-lantern / torch poles (no modern power wires in Ayutthaya!)
  const lamps = buildLampConesAndWires([-92, -64, -36, -12, 16, 44, 72, 102, 130], -3.5, 4.4, '#ff9c38', false);
  group.add(lamps.group);

  // 3. Instanced distant riverbank sugar palms & bamboo (strictly z < -6.2, ZERO path/pier grass!)
  const palmGeo = new THREE.CylinderGeometry(0.11, 0.2, 7.2, 6);
  palmGeo.translate(0, 3.6, 0);
  const palms = new THREE.InstancedMesh(palmGeo, new THREE.MeshStandardMaterial({ color: '#423020', roughness: 0.9 }), 85);
  const crownGeo = new THREE.DodecahedronGeometry(1.4, 0);
  crownGeo.translate(0, 7.1, 0);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: '#2b4d24', roughness: 0.88 }), 85);
  for (let i = 0; i < 85; i++) {
    const x = -125 + rand() * 270;
    const z = -7.0 - rand() * 10.0;
    dummy.position.set(x, 0, z);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
    const sc = 0.72 + rand() * 0.58;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    palms.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);
  }
  palms.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  group.add(palms, crowns);

  // 4. Chao Phraya River Water Shader (golden twilight & moonlit ripples along foreground river edge)
  const water = buildWaterShader(14, 4.3, 0.03, 290, 4.8, '#0c2833', '#244a4c');
  group.add(water.mesh);

  // 5. Volumetric sunset/moon rays + drifting torch embers + temple incense + river mist
  const shafts = buildVolumetricShafts([-90, -52, -16, 22, 62, 108, 138], 8.8, -5.2);
  group.add(shafts.group);
  const embers = buildParticleLayer(130, [-110, 145], [0.4, 5.2], [-3.2, 2.2], '#ffaa44', 9.5, 0.72, 0.9, 0.85, 411);
  const incense = buildParticleLayer(110, [-110, 145], [0.5, 5.6], [-3.5, 1.5], '#f5e8c8', 8.0, 0.28, 0.35, 0.22, 412);
  const mist = buildParticleLayer(95, [-115, 150], [0.25, 1.4], [1.5, 5.2], '#c4d8d4', 76.0, 0.15, 0.25, 0, 413);
  group.add(embers.pts, incense.pts, mist.pts);

  return {
    group,
    waterMesh: water.mesh,
    update: (clock, isNight, isDusk, active = true) => {
      group.visible = active;
      if (!active) return;
      water.mat.uniforms.uTime.value = clock;
      water.mat.uniforms.uSky.value.set(isNight ? '#16243d' : isDusk ? '#d47c44' : '#78b0dc');
      water.mat.uniforms.uGlint.value.set(isNight ? '#b8d4ff' : '#ffd878');
      embers.mat.uniforms.uTime.value = clock;
      incense.mat.uniforms.uTime.value = clock;
      mist.mat.uniforms.uTime.value = clock;
      embers.mat.uniforms.uOpacity.value = isNight ? 0.86 : isDusk ? 0.65 : 0.2;
      mist.mat.uniforms.uOpacity.value = isNight ? 0.2 : isDusk ? 0.16 : 0.06;
      for (const b of lamps.bulbs) b.emissiveIntensity = isNight ? 2.5 : isDusk ? 1.8 : 0.2;
      for (const c of lamps.cones) c.uniforms.uOpacity.value = isNight ? 0.22 : isDusk ? 0.15 : 0.0;
      for (const s of shafts.mats) {
        s.uniforms.uColor.value.set(isNight ? '#90b4f2' : isDusk ? '#ffb35c' : '#fff0be');
        s.uniforms.uOpacity.value = isNight ? 0.05 : isDusk ? 0.11 : 0.065;
      }
    },
  };
}

export function buildBanDongNaturalFX(): NaturalWorldFXPack {
  const group = new THREE.Group();
  const rand = seededRand(6061);
  const dummy = new THREE.Object3D();

  // 1. Noise-displaced misty forest valley hills
  group.add(buildNoiseRidge(-135, 145, -22.5, 14.0, 9.5, '#192a22', '#2c4238', 7.3));

  // 2. Rural village wooden lamp poles & sagging wires + Lathe spirit jars
  const lamps = buildLampConesAndWires([-108, -82, -56, -32, -6, 36, 62, 88], -3.6, 5.2, '#ffb852', true);
  group.add(lamps.group);
  for (const jx of [-42, 4, 52, 84]) {
    const jar = buildLatheStupaOrJar('jar', '#54321e', 0.12, 0.42);
    jar.position.set(jx, 0, -2.3);
    group.add(jar);
  }

  // 3. Instanced dense bamboo & highland forest behind road (z < -5.2, ZERO road grass!)
  const bambooGeo = new THREE.CylinderGeometry(0.055, 0.088, 7.0, 6);
  bambooGeo.translate(0, 3.5, 0);
  const bamboo = new THREE.InstancedMesh(bambooGeo, new THREE.MeshStandardMaterial({ color: '#2b471e', roughness: 0.85 }), 160);
  for (let i = 0; i < 160; i++) {
    dummy.position.set(-124 + rand() * 258, 0, -5.6 - rand() * 9.5);
    dummy.rotation.set((rand() - 0.5) * 0.15, rand() * Math.PI, (rand() - 0.5) * 0.16);
    const sc = 0.78 + rand() * 0.65;
    dummy.scale.set(0.9, sc, 0.9);
    dummy.updateMatrix();
    bamboo.setMatrixAt(i, dummy.matrix);
  }
  bamboo.instanceMatrix.needsUpdate = true;
  group.add(bamboo);

  // 4. Woodland Creek Water Shader under bridge (x = 12..26)
  const water = buildWaterShader(19, 0, 0.04, 16, 28, '#081b24', '#16383e');
  group.add(water.mesh);

  // 5. Volumetric moonlight/blood-moon shafts + fireflies + crimson spores + ground mist
  const shafts = buildVolumetricShafts([-92, -48, -12, 19, 54, 92, 118]);
  group.add(shafts.group);
  const fireflies = buildParticleLayer(130, [-118, 130], [0.6, 3.8], [-4.5, 1.5], '#c8ff66', 12.0, 0.75, 0.85, 0, 611);
  const spores = buildParticleLayer(85, [28, 128], [0.4, 4.4], [-3.8, 1.8], '#ff7878', 8.5, 0.36, 0.55, 0.45, 612);
  const mist = buildParticleLayer(105, [-118, 132], [0.25, 1.4], [-4.5, 2.2], '#b6ccc4', 76.0, 0.18, 0.24, 0, 613);
  group.add(fireflies.pts, spores.pts, mist.pts);

  return {
    group,
    waterMesh: water.mesh,
    update: (clock, isNight, isDusk, active = true) => {
      group.visible = active;
      if (!active) return;
      water.mat.uniforms.uTime.value = clock;
      water.mat.uniforms.uSky.value.set(isNight ? '#1a1a2e' : isDusk ? '#8c3f2e' : '#6b94b8');
      fireflies.mat.uniforms.uTime.value = clock;
      spores.mat.uniforms.uTime.value = clock;
      mist.mat.uniforms.uTime.value = clock;
      fireflies.mat.uniforms.uOpacity.value = isNight ? 0.82 : isDusk ? 0.5 : 0.05;
      spores.mat.uniforms.uOpacity.value = isNight ? 0.5 : isDusk ? 0.28 : 0.0;
      mist.mat.uniforms.uOpacity.value = isNight ? 0.22 : isDusk ? 0.15 : 0.05;
      for (const b of lamps.bulbs) b.emissiveIntensity = isNight ? 2.4 : isDusk ? 1.65 : 0.15;
      for (const c of lamps.cones) c.uniforms.uOpacity.value = isNight ? 0.22 : isDusk ? 0.14 : 0.0;
      for (const s of shafts.mats) {
        s.uniforms.uColor.value.set(isNight ? '#c8a8c0' : isDusk ? '#ff9d5e' : '#fff1c4');
        s.uniforms.uOpacity.value = isNight ? 0.055 : isDusk ? 0.09 : 0.055;
      }
    },
  };
}

export function getNaturalPbrRoad(kind: 'asphalt_wet' | 'laterite_earth' | 'paddy_grass' | 'brick_old') {
  return createPbrMaterial(kind, 24, 1.5);
}
