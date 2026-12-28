import * as THREE from 'three';
import { fbm2D } from '../world/IsaanGraphicsFX';

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/* ============================================================================
 * 1. NOISE DISPLACEMENT — 360° Distant Bangkok Treeline & Horizon Ridges
 * ============================================================================ */

export function createDorm3DNoiseHorizon(): THREE.Group {
  const group = new THREE.Group();
  const buildRidge = (zCenter: number, rotY: number, seed: number, baseHex: string, topHex: string) => {
    const geo = new THREE.PlaneGeometry(260, 18.0, 128, 12);
    geo.rotateX(-Math.PI * 0.5);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(baseHex);
    const cTop = new THREE.Color(topHex);
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const zEnv = Math.max(0, 1 - Math.pow(z / 9.0, 2));
      const n = fbm2D((x + 130) * 0.05 + seed, z * 0.16 + seed, 4);
      const h = (1.1 + n * 5.6) * zEnv;
      pos.setY(i, Math.max(0, h - 0.2));
      cTmp.copy(cBase).lerp(cTop, THREE.MathUtils.clamp(h / 5.2, 0, 1));
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.02 })
    );
    mesh.position.set(-42, 0, zCenter);
    mesh.rotation.y = rotY;
    return mesh;
  };

  // North horizon behind skyline towers & South horizon behind BTS viaduct
  group.add(buildRidge(-48, 0, 2.4, '#1b2636', '#2f4359'));
  group.add(buildRidge(46, Math.PI, 7.8, '#192332', '#2c3d52'));
  return group;
}

/* ============================================================================
 * 2. PROCEDURAL MODELING — Soi 9 Gooseneck Hoods, Wires & Silky Haze Cones
 * ============================================================================ */

export interface Dorm3DLampFXRefs {
  group: THREE.Group;
  bulbMats: THREE.MeshStandardMaterial[];
  volumetricCones: THREE.ShaderMaterial[];
  update: (dayScale: number, breakerTripped: boolean) => void;
}

/**
 * Adds curved TubeGeometry gooseneck lamp arms, snug metal lamp hoods, glowing
 * emissive bulbs, silky dual-fade GLSL light cones, and catenary sagging wires
 * at Dorm 3D's exact utility pole coordinates along z = 10.35.
 */
export function createDorm3DLampsAndPowerLines(poleXs: number[]): Dorm3DLampFXRefs {
  const group = new THREE.Group();
  const bulbMats: THREE.MeshStandardMaterial[] = [];
  const volumetricCones: THREE.ShaderMaterial[] = [];

  const sorted = [...poleXs].sort((a, b) => a - b);
  const armMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.65 });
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
      // Smooth fade at BOTH lamp rim & ground — zero hard paper-lampshade edges!
      float vertFade = smoothstep(0.0, 0.54, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
      float ndv = abs(dot(normalize(vNormal), normalize(vViewPos)));
      float edgeFade = pow(ndv, 2.8);
      gl_FragColor = vec4(uColor, vertFade * edgeFade * uOpacity * 0.44);
    }
  `;

  for (let i = 0; i < sorted.length; i++) {
    const px = sorted[i];
    const pz = 10.35;

    // Crossarms authentic to Bangkok electric poles
    for (const cy of [5.85, 6.25]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 1.05), armMat);
      cross.position.set(px, cy, pz);
      group.add(cross);
    }

    // Curved TubeGeometry gooseneck streetlamp bracket reaching over the wet road
    const lampCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(px, 5.2, pz + 0.08),
      new THREE.Vector3(px, 5.65, pz + 0.72),
      new THREE.Vector3(px, 5.52, pz + 1.48),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(lampCurve, 10, 0.036, 8, false), armMat));

    const isCool = i % 2 === 1;
    const bulbHex = isCool ? '#d8f3ff' : '#ffd27a';

    // Proper metal lamp hood seated snugly over glowing emissive bulb
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.46), armMat);
    hood.position.set(px, 5.52, pz + 1.45);
    group.add(hood);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fff8e1',
      emissive: bulbHex,
      emissiveIntensity: 2.1,
      roughness: 0.18,
    });
    bulbMats.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), bulbMat);
    bulb.position.set(px, 5.44, pz + 1.48);
    group.add(bulb);

    const coneMat = new THREE.ShaderMaterial({
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      uniforms: {
        uColor: { value: new THREE.Color(bulbHex) },
        uOpacity: { value: 0.22 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    volumetricCones.push(coneMat);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.65, 5.42, 16, 1, true), coneMat);
    cone.position.set(px, 2.74, pz + 1.48);
    group.add(cone);

    // Classic sagging catenary overhead wires connecting consecutive poles
    if (i < sorted.length - 1) {
      const nx = sorted[i + 1];
      const midX = (px + nx) * 0.5;
      for (const [wy, sag, zo] of [
        [6.25, 0.42, -0.32],
        [5.85, 0.62, 0.28],
        [5.05, 0.78, 0.0],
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

  return {
    group,
    bulbMats,
    volumetricCones,
    update: (dayScale, breakerTripped) => {
      const nightFactor = THREE.MathUtils.clamp(1.0 - dayScale * 0.85, 0.1, 1.0);
      const coneOpacity = breakerTripped ? 0.16 : nightFactor * 0.24;
      const bulbEmissive = breakerTripped ? 1.5 : THREE.MathUtils.lerp(0.2, 2.35, nightFactor);
      for (const bm of bulbMats) bm.emissiveIntensity = bulbEmissive;
      for (const cm of volumetricCones) cm.uniforms.uOpacity.value = dayScale > 0.72 ? 0 : coneOpacity;
    },
  };
}

/* ============================================================================
 * 3. CUSTOM GLSL CANAL WATER SHADER (คลองซอย 9 at x = -118.5, z = 11.0)
 * ============================================================================ */

export interface Dorm3DCanalWaterRefs {
  mesh: THREE.Mesh;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
}

export function createDorm3DCanalWaterShader(): Dorm3DCanalWaterRefs {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color('#091f28') },
      uShallow: { value: new THREE.Color('#134048') },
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
        float w = sin(p.x * 2.1 + uTime * 1.7) * cos(p.y * 1.4 - uTime * 1.35) * 0.035;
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
        float nx = cos(vWorldPos.x * 3.2 + uTime * 2.0) * 0.14;
        float nz = sin(vWorldPos.z * 2.6 - uTime * 1.6) * 0.14;
        vec3 n = normalize(vec3(nx, 1.0, nz));
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.5);
        float edge = min(vUv.x, 1.0 - vUv.x);
        vec3 base = mix(uDeep, uShallow, 1.0 - smoothstep(0.0, 0.28, edge));
        vec3 col = mix(base, uSky, clamp(fresnel * 0.68 + 0.18, 0.0, 0.85));
        float glint = smoothstep(0.015, 0.034, abs(vWave)) * 0.36;
        col += uLamp * glint;
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 26.0, 24, 34), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(-118.5, -0.34, 11.0);

  return {
    mesh,
    update: (clock, isNight, isDusk) => {
      mat.uniforms.uTime.value = clock;
      if (isNight) {
        mat.uniforms.uSky.value.set('#142742');
        mat.uniforms.uLamp.value.set('#67e8f9');
      } else if (isDusk) {
        mat.uniforms.uSky.value.set('#965848');
        mat.uniforms.uLamp.value.set('#ffd08a');
      } else {
        mat.uniforms.uSky.value.set('#5e92bf');
        mat.uniforms.uLamp.value.set('#d8f0ff');
      }
    },
  };
}

/* ============================================================================
 * 4. GPU INSTANCED FOLIAGE (Back-Alley Bamboo & Canal Hyacinth — ZERO path grass!)
 * ============================================================================ */

export function createDorm3DInstancedFoliage(): THREE.Group {
  const group = new THREE.Group();
  const rand = seededRand(2569);
  const dummy = new THREE.Object3D();

  // Bamboo culms strictly behind Soi 9 rear walls (z < -13.2) & far canal banks (zero road/sidewalk grass!)
  const bambooGeo = new THREE.CylinderGeometry(0.05, 0.085, 6.4, 6);
  bambooGeo.translate(0, 3.2, 0);
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#274824', roughness: 0.85 });
  const bambooCount = 96;
  const bamboo = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooCount);
  for (let i = 0; i < bambooCount; i++) {
    let bx = 0;
    let bz = -14.5;
    if (i < 42) {
      bx = -128 + rand() * 34;
      bz = -1.5 - rand() * 5.0;
    } else if (i < 72) {
      bx = 16 + rand() * 28;
      bz = -1.2 - rand() * 5.2;
    } else {
      bx = -62 + rand() * 68;
      bz = -14.0 - rand() * 5.5;
    }
    dummy.position.set(bx, 0, bz);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI, (rand() - 0.5) * 0.12);
    const sc = 0.72 + rand() * 0.65;
    dummy.scale.set(0.9, sc, 0.9);
    dummy.updateMatrix();
    bamboo.setMatrixAt(i, dummy.matrix);
  }
  bamboo.instanceMatrix.needsUpdate = true;
  group.add(bamboo);

  // Floating water hyacinth pads inside คลองซอย 9 (-122.2 .. -114.8, z = -1.5 .. 22.8)
  const padGeo = new THREE.CylinderGeometry(0.26, 0.24, 0.04, 8);
  const padMat = new THREE.MeshStandardMaterial({ color: '#23522b', roughness: 0.82 });
  const pads = new THREE.InstancedMesh(padGeo, padMat, 56);
  for (let i = 0; i < 56; i++) {
    dummy.position.set(-122.1 + rand() * 7.2, -0.3, -1.0 + rand() * 23.0);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.62 + rand() * 0.78);
    dummy.updateMatrix();
    pads.setMatrixAt(i, dummy.matrix);
  }
  pads.instanceMatrix.needsUpdate = true;
  group.add(pads);

  return group;
}

/* ============================================================================
 * 5. VOLUMETRIC SHAFTS & URBAN PARTICLE SYSTEMS (NO fireflies / yellow dots!)
 * ============================================================================ */

export interface Dorm3DAtmosphereRefs {
  group: THREE.Group;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
}

export function createDorm3DVolumetricsAndParticles(): Dorm3DAtmosphereRefs {
  const group = new THREE.Group();
  const rand = seededRand(5123);

  // Soft diagonal moon/storm volumetric shafts strictly outdoors over Soi 9 road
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
      float along = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
      gl_FragColor = vec4(uColor, across * across * along * uOpacity);
    }
  `;
  for (const sx of [-118, -88, -52, -27, -2, 22]) {
    const m = new THREE.ShaderMaterial({
      vertexShader: sVert,
      fragmentShader: sFrag,
      uniforms: {
        uColor: { value: new THREE.Color('#9ec5ff') },
        uOpacity: { value: 0.048 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    shaftMats.push(m);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 19.0), m);
    pl.position.set(sx, 10.6, 13.5);
    pl.rotation.z = -0.26;
    group.add(pl);
  }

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
          p.x += sin(uTime * uSpeed + aPhase * 3.0) * 0.45;
          p.z += cos(uTime * uSpeed * 0.8 + aPhase * 2.0) * 0.25;
          if (uRise > 0.01) {
            p.y = position.y + mod(uTime * uRise + aPhase, 1.9);
          } else {
            p.y += sin(uTime * (uSpeed * 1.1) + aPhase * 2.0) * 0.16;
          }
          vTw = 0.45 + 0.55 * sin(uTime * 2.6 + aPhase * 5.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uSize * (16.0 / max(1.0, -mv.z)), 2.0, 44.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vTw;
        void main() {
          float d = distance(gl_PointCoord, vec2(0.5));
          gl_FragColor = vec4(uColor, smoothstep(0.5, 0.08, d) * uOpacity * vTw);
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    return mat;
  };

  // STRICTLY urban particles — NO fireflies / glowing yellow dots in Bangkok Dorm 3D!
  const mistMat = makePts(96, [-126, 42], [0.22, 1.15], [10.5, 19.5], '#94a3b8', 68.0, 0.11, 0.2);
  // Hot steam rising from Thai noodle cart soup pot (-41.35, z = 7.2)
  const noodleSteam = makePts(28, [-41.65, -41.05], [1.38, 1.62], [6.95, 7.45], '#e2e8f0', 22.0, 0.2, 0.45, 0.62);
  // Charcoal smoke rising from Isaan restaurant grill (-75.0, z = 4.6)
  const grillSmoke = makePts(24, [-75.4, -74.6], [0.95, 1.2], [4.35, 4.85], '#cbd5e1', 24.0, 0.16, 0.35, 0.52);

  return {
    group,
    update: (clock, isNight, isDusk) => {
      mistMat.uniforms.uTime.value = clock;
      noodleSteam.uniforms.uTime.value = clock;
      grillSmoke.uniforms.uTime.value = clock;
      mistMat.uniforms.uOpacity.value = isNight ? 0.12 : isDusk ? 0.08 : 0.025;
      for (const sm of shaftMats) {
        if (isNight) {
          sm.uniforms.uColor.value.set('#8db4ff');
          sm.uniforms.uOpacity.value = 0.048;
        } else if (isDusk) {
          sm.uniforms.uColor.value.set('#ffae68');
          sm.uniforms.uOpacity.value = 0.075;
        } else {
          sm.uniforms.uColor.value.set('#fff1c4');
          sm.uniforms.uOpacity.value = 0.04;
        }
      }
    },
  };
}
