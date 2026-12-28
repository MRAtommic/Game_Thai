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
 * 1. NOISE-DISPLACED BANGKOK CANAL EMBANKMENT & DISTANT TREELINE RIDGE
 * ============================================================================ */

export function createDormNoiseHorizon(): THREE.Group {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(240, 14.0, 120, 10);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color('#22303e');
  const cTop = new THREE.Color('#34485c');
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const zEnv = Math.max(0, 1 - Math.pow(z / 7.0, 2));
    const n = fbm2D((x + 120) * 0.055 + 2.4, z * 0.2, 4);
    const h = (0.8 + n * 4.4) * zEnv;
    pos.setY(i, Math.max(0, h - 0.15));
    cTmp.copy(cBase).lerp(cTop, THREE.MathUtils.clamp(h / 4.2, 0, 1));
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ridge = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 })
  );
  ridge.position.set(-42, 0, -24.5);
  group.add(ridge);
  return group;
}

/* ============================================================================
 * 2. PROCEDURAL MODELING (Bangkok Soi 9 Wires, Gooseneck Lamps, Lathe Tank)
 * ============================================================================ */

export function createLatheWaterTank(scale = 1.0): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.62, 0.0),
    new THREE.Vector2(0.68, 0.2),
    new THREE.Vector2(0.64, 0.95),
    new THREE.Vector2(0.68, 1.35),
    new THREE.Vector2(0.62, 1.68),
    new THREE.Vector2(0.32, 1.88),
    new THREE.Vector2(0.26, 1.98),
    new THREE.Vector2(0.0, 2.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  const mat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.78,
    roughness: 0.26,
  });
  const m = new THREE.Mesh(geo, mat);
  m.scale.setScalar(scale);
  m.castShadow = true;
  return m;
}

export function createSoi9LampsAndPowerLines(): {
  group: THREE.Group;
  bulbMats: THREE.MeshStandardMaterial[];
  volumetricCones: THREE.ShaderMaterial[];
} {
  const group = new THREE.Group();
  const bulbMats: THREE.MeshStandardMaterial[] = [];
  const volumetricCones: THREE.ShaderMaterial[] = [];

  const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85, metalness: 0.1 });
  const armMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.6 });
  const wireMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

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
      // Silky fade at BOTH top lamp rim AND bottom ground — zero paper-lampshade edges!
      float vertFade = smoothstep(0.0, 0.52, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
      float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
      float edgeFade = pow(ndv, 2.8);
      gl_FragColor = vec4(uColor, vertFade * edgeFade * uOpacity * 0.48);
    }
  `;

  const poleXs: number[] = [];
  for (let x = -124; x <= 40; x += 18) poleXs.push(x);

  for (let i = 0; i < poleXs.length; i++) {
    const px = poleXs[i];
    const pz = -2.8;
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.2, 0.18), poleMat);
    pole.position.set(px, 3.1, pz);
    pole.castShadow = true;
    group.add(pole);
    // Double crossarm authentic to Bangkok electric poles
    for (const cy of [5.45, 5.9]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.1), armMat);
      arm.position.set(px, cy, pz);
      group.add(arm);
    }

    // Curved gooseneck streetlamp TubeGeometry
    const lampCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 4.95, pz + 0.05),
      new THREE.Vector3(px, 5.38, pz + 0.72),
      new THREE.Vector3(px, 5.2, pz + 1.55),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(lampCurve, 10, 0.036, 8, false), armMat));

    const isCool = i % 3 === 1;
    const bulbColor = isCool ? '#d8f3ff' : '#ffd27a';
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff8e1',
      emissive: bulbColor,
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });
    bulbMats.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bulbMat);
    bulb.position.set(px, 5.12, pz + 1.55);
    group.add(bulb);

    const coneMat = new THREE.ShaderMaterial({
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      uniforms: {
        uColor: { value: new THREE.Color(bulbColor) },
        uOpacity: { value: 0.2 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    volumetricCones.push(coneMat);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.5, 5.1, 16, 1, true), coneMat);
    cone.position.set(px, 2.58, pz + 1.55);
    group.add(cone);

    // Classic sagging tangled Bangkok Soi 9 overhead wires!
    if (i < poleXs.length - 1) {
      const nx = poleXs[i + 1];
      const midX = (px + nx) * 0.5;
      for (const [wy, sag, zo] of [
        [5.9, 0.55, -0.14],
        [5.48, 0.72, 0.14],
        [4.7, 0.85, 0.0],
      ]) {
        const wc = new THREE.CatmullRomCurve3([
          new THREE.Vector3(px, wy, pz + zo),
          new THREE.Vector3(midX, wy - sag, pz + zo),
          new THREE.Vector3(nx, wy, pz + zo),
        ]);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(wc, 10, 0.015, 5, false), wireMat));
      }
    }
  }

  return { group, bulbMats, volumetricCones };
}

/* ============================================================================
 * 3. CUSTOM GLSL CANAL WATER SHADER (คลองซอย 9 at x = -118.5)
 * ============================================================================ */

export interface CanalWaterShaderRefs {
  mesh: THREE.Mesh;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
}

export function createSoi9CanalWaterShader(): CanalWaterShaderRefs {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#091e26') },
      uShallow: { value: new THREE.Color('#133a42') },
      uSky: { value: new THREE.Color('#284b6e') },
      uLamp: { value: new THREE.Color('#67e8f9') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w = sin(p.x * 2.2 + uTime * 1.8) * cos(p.y * 1.5 - uTime * 1.4) * 0.032;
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
      uniform vec3 uLamp;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        float nx = cos(vWorldPos.x * 3.4 + uTime * 2.1) * 0.14;
        float nz = sin(vWorldPos.z * 2.8 - uTime * 1.7) * 0.14;
        vec3 n = normalize(vec3(nx, 1.0, nz));
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.4);
        float edge = min(vUv.x, 1.0 - vUv.x);
        vec3 base = mix(uDeep, uShallow, 1.0 - smoothstep(0.0, 0.25, edge));
        vec3 col = mix(base, uSky, clamp(fresnel * 0.68 + 0.16, 0.0, 0.85));
        float glint = smoothstep(0.015, 0.032, abs(vWave)) * 0.35;
        col += uLamp * glint;
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 22.0, 24, 32), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(-118.5, -0.3, 1.0);

  return {
    mesh,
    update: (clock, isNight, isDusk) => {
      mat.uniforms.uTime.value = clock;
      if (isNight) {
        mat.uniforms.uSky.value.set('#14253e');
        mat.uniforms.uLamp.value.set('#67e8f9');
      } else if (isDusk) {
        mat.uniforms.uSky.value.set('#8f5446');
        mat.uniforms.uLamp.value.set('#ffd08a');
      } else {
        mat.uniforms.uSky.value.set('#5a8db8');
        mat.uniforms.uLamp.value.set('#d8f0ff');
      }
    },
  };
}

/* ============================================================================
 * 4. GPU INSTANCED FOLIAGE (Back-Alley Bamboo, Shrubs & Canal Hyacinth — NO road grass!)
 * ============================================================================ */

export function createDormInstancedFoliage(): THREE.Group {
  const group = new THREE.Group();
  const rand = seededRand(1019);
  const dummy = new THREE.Object3D();

  // Back-alley bamboo & urban foliage behind Soi 9 wall (strictly z < -4.2, zero walkway grass!)
  const bambooGeo = new THREE.CylinderGeometry(0.05, 0.08, 6.2, 6);
  bambooGeo.translate(0, 3.1, 0);
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#2b4d24', roughness: 0.85 });
  const bamboo = new THREE.InstancedMesh(bambooGeo, bambooMat, 80);
  for (let i = 0; i < 80; i++) {
    const x = i < 40 ? -128 + rand() * 34 : 18 + rand() * 28;
    dummy.position.set(x, 0, -4.6 - rand() * 4.5);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI, (rand() - 0.5) * 0.12);
    const sc = 0.72 + rand() * 0.65;
    dummy.scale.set(0.9, sc, 0.9);
    dummy.updateMatrix();
    bamboo.setMatrixAt(i, dummy.matrix);
  }
  bamboo.instanceMatrix.needsUpdate = true;
  group.add(bamboo);

  // Floating water hyacinth / lotus pads inside คลองซอย 9 (-122 .. -115)
  const padGeo = new THREE.CylinderGeometry(0.26, 0.24, 0.04, 8);
  const padMat = new THREE.MeshStandardMaterial({ color: '#26582c', roughness: 0.8 });
  const pads = new THREE.InstancedMesh(padGeo, padMat, 48);
  for (let i = 0; i < 48; i++) {
    dummy.position.set(-122.2 + rand() * 7.2, -0.26, -7.5 + rand() * 15.0);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.65 + rand() * 0.8);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);
  }
  pads.instanceMatrix.needsUpdate = true;
  group.add(pads);

  return group;
}

/* ============================================================================
 * 5. VOLUMETRIC MOON/STORM SHAFTS & GPU PARTICLE SYSTEMS
 * ============================================================================ */

export interface DormAtmosphereFXRefs {
  group: THREE.Group;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
}

export function createDormVolumetricsAndParticles(): DormAtmosphereFXRefs {
  const group = new THREE.Group();
  const rand = seededRand(4411);

  // Diagonal Moonlight / Storm God Rays behind dorm & canal
  const shaftMats: THREE.ShaderMaterial[] = [];
  const sVert = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const sFrag = /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      float across = sin(vUv.x * 3.14159);
      float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
      gl_FragColor = vec4(uColor, across * across * along * uOpacity);
    }
  `;
  for (const sx of [-118, -88, -54, -22, 0, 22]) {
    const m = new THREE.ShaderMaterial({
      vertexShader: sVert,
      fragmentShader: sFrag,
      uniforms: {
        uColor: { value: new THREE.Color('#9ec5ff') },
        uOpacity: { value: 0.055 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    shaftMats.push(m);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 20.0), m);
    pl.position.set(sx, 8.8, -5.8);
    pl.rotation.z = -0.28;
    group.add(pl);
  }

  // GPU Particle Systems: Dust/Spirit Motes + Wet Mist + Noodle Cart Steam + Lamp Bugs
  const makePts = (
    count: number,
    xR: [number, number],
    yR: [number, number],
    zR: [number, number],
    color: string,
    size: number,
    opacity: number,
    speed: number,
    rise = 0
  ) => {
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = xR[0] + rand() * (xR[1] - xR[0]);
      pos[i * 3 + 1] = yR[0] + rand() * (yR[1] - yR[0]);
      pos[i * 3 + 2] = zR[0] + rand() * (zR[1] - zR[0]);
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
        uColor: { value: new THREE.Color(color) },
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
        varying float vTw;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * uSpeed + aPhase * 3.0) * 0.55;
          p.y += sin(uTime * (uSpeed * 1.2) + aPhase * 2.0) * 0.25;
          if (uRise > 0.01) {
            p.y = mod(p.y + uTime * uRise + aPhase, 4.2) + 0.5;
          }
          vTw = 0.45 + 0.55 * sin(uTime * 3.4 + aPhase * 5.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uSize * (18.0 / max(1.0, -mv.z)), 2.0, 46.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vTw;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          gl_FragColor = vec4(uColor, smoothstep(0.5, 0.06, d) * uOpacity * vTw);
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    return mat;
  };

  const moteMat = makePts(140, [-126, 42], [0.6, 12.0], [-2.5, 2.5], '#fde68a', 7.5, 0.34, 0.45);
  const mistMat = makePts(90, [-126, 42], [0.25, 1.3], [-2.5, 2.8], '#94a3b8', 74.0, 0.14, 0.22);
  const bugMat = makePts(72, [-122, 38], [3.6, 5.8], [-2.0, 0.8], '#ffe49e', 9.0, 0.72, 1.4);
  const steamMat = makePts(42, [-82, -62], [0.8, 2.8], [-1.5, 0.6], '#e2e8f0', 22.0, 0.24, 0.4, 0.55);

  return {
    group,
    update: (clock, isNight, isDusk) => {
      moteMat.uniforms.uTime.value = clock;
      mistMat.uniforms.uTime.value = clock;
      bugMat.uniforms.uTime.value = clock;
      steamMat.uniforms.uTime.value = clock;

      bugMat.uniforms.uOpacity.value = isNight ? 0.78 : isDusk ? 0.45 : 0.0;
      mistMat.uniforms.uOpacity.value = isNight ? 0.16 : isDusk ? 0.11 : 0.04;
      for (const sm of shaftMats) {
        if (isNight) {
          sm.uniforms.uColor.value.set('#8db4ff');
          sm.uniforms.uOpacity.value = 0.055;
        } else if (isDusk) {
          sm.uniforms.uColor.value.set('#ffae68');
          sm.uniforms.uOpacity.value = 0.085;
        } else {
          sm.uniforms.uColor.value.set('#fff1c4');
          sm.uniforms.uOpacity.value = 0.05;
        }
      }
    },
  };
}

export function getDormPbrMaterials() {
  return {
    wetAsphalt: createPbrMaterial('asphalt_wet', 18, 1.6, {
      roughness: 0.84,
      metalness: 0.04,
      normalScale: new THREE.Vector2(0.24, 0.24),
    }),
  };
}
