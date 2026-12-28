import * as THREE from 'three';

/* ============================================================================
 * 1. PROCEDURAL 360° DYNAMIC SKY DOME SHADER (Rayleigh + FBM Clouds + Stars)
 * ============================================================================ */

export interface DynamicSkyDomeRefs {
  mesh: THREE.Mesh;
  update: (
    clock: number,
    playerPos: THREE.Vector3,
    mode: 'day' | 'dusk' | 'night',
    sunDir: THREE.Vector3,
    urbanGlow?: number
  ) => void;
}

export function createDynamicSkyDomeShader(radius = 205): DynamicSkyDomeRefs {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color('#1d4f8a') },
      uMid: { value: new THREE.Color('#6ca0d2') },
      uHorizon: { value: new THREE.Color('#f4d2a8') },
      uSunCol: { value: new THREE.Color('#fff2cc') },
      uSunDir: { value: new THREE.Vector3(-0.35, 0.24, -0.9).normalize() },
      uCloudTint: { value: new THREE.Color('#fff5e6') },
      uCloudOpacity: { value: 0.58 },
      uStarAlpha: { value: 0.0 },
      uUrbanGlow: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunCol;
      uniform vec3 uSunDir;
      uniform vec3 uCloudTint;
      uniform float uCloudOpacity;
      uniform float uStarAlpha;
      uniform float uUrbanGlow;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = p * 2.04 + vec2(13.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Smooth Rayleigh atmospheric gradient
        vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        sky = mix(sky, uZenith, smoothstep(0.24, 0.88, h));

        // Optional Bangkok sodium horizon smog glow
        float smogBand = exp(-abs(d.y - 0.03) * 14.0);
        sky += vec3(0.22, 0.12, 0.08) * smogBand * uUrbanGlow;

        // Solar / Lunar disc + soft Mie atmospheric scatter halo
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sunAmt, 7.0) * 0.45 + pow(sunAmt, 48.0) * 0.72;
        float disc = smoothstep(0.9978, 0.9992, sunAmt) * 1.6;
        sky += uSunCol * (halo + disc) * smoothstep(-0.08, 0.05, d.y);

        // Animated FBM drifting volumetric clouds
        if (d.y > 0.015) {
          vec2 cuv = d.xz / (d.y + 0.22) * 1.35 + vec2(uTime * 0.012, uTime * 0.005);
          float cl = fbm(cuv);
          float clMask = smoothstep(0.46, 0.78, cl) * smoothstep(0.015, 0.18, d.y) * smoothstep(0.98, 0.65, d.y);
          float sunEdge = pow(sunAmt, 4.0) * 0.42;
          vec3 cCol = mix(uCloudTint * 0.76, uCloudTint + uSunCol * sunEdge, smoothstep(0.45, 0.82, cl));
          sky = mix(sky, cCol, clMask * uCloudOpacity);
        }

        // Crisp subtle night starfield
        if (uStarAlpha > 0.01 && d.y > 0.06) {
          vec2 suv = floor(d.xz / (d.y + 0.08) * 145.0);
          float st = hash21(suv);
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + st * 90.0);
          float starDot = smoothstep(0.9945, 0.9995, st) * twinkle * smoothstep(0.06, 0.34, d.y);
          sky += vec3(0.88, 0.93, 1.0) * starDot * uStarAlpha;
        }

        // Ground-bounce darken below horizon
        if (d.y < 0.0) {
          sky = mix(uHorizon * 0.42, vec3(0.04, 0.05, 0.07), clamp(-d.y * 4.5, 0.0, 1.0));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 22), mat);
  return {
    mesh,
    update: (clock, playerPos, mode, sunDir, urbanGlow = 0) => {
      mesh.position.set(playerPos.x, 0, playerPos.z);
      mat.uniforms.uTime.value = clock;
      mat.uniforms.uSunDir.value.copy(sunDir).normalize();
      mat.uniforms.uUrbanGlow.value = urbanGlow;

      if (mode === 'night') {
        mat.uniforms.uZenith.value.set('#050a18');
        mat.uniforms.uMid.value.set('#12203b');
        mat.uniforms.uHorizon.value.set(urbanGlow > 0.2 ? '#2c2b3c' : '#1b2c44');
        mat.uniforms.uSunCol.value.set('#c9dcff');
        mat.uniforms.uCloudTint.value.set('#314466');
        mat.uniforms.uCloudOpacity.value = 0.44;
        mat.uniforms.uStarAlpha.value = urbanGlow > 0.3 ? 0.55 : 0.95;
      } else if (mode === 'dusk') {
        mat.uniforms.uZenith.value.set('#223868');
        mat.uniforms.uMid.value.set('#965862');
        mat.uniforms.uHorizon.value.set('#f29c5c');
        mat.uniforms.uSunCol.value.set('#ffd08a');
        mat.uniforms.uCloudTint.value.set('#ffc59a');
        mat.uniforms.uCloudOpacity.value = 0.68;
        mat.uniforms.uStarAlpha.value = 0.14;
      } else {
        mat.uniforms.uZenith.value.set('#1e5799');
        mat.uniforms.uMid.value.set('#6aa6db');
        mat.uniforms.uHorizon.value.set('#e8dcc6');
        mat.uniforms.uSunCol.value.set('#fff3cc');
        mat.uniforms.uCloudTint.value.set('#f8f2e8');
        mat.uniforms.uCloudOpacity.value = 0.52;
        mat.uniforms.uStarAlpha.value = 0.0;
      }
    },
  };
}

/* ============================================================================
 * 2. REALISTIC PROCEDURAL 3D CAMPFIRE PIT (Stones, Logs, GLSL Flames & Smoke)
 * ============================================================================ */

export interface Campfire3DRefs {
  group: THREE.Group;
  update: (clock: number) => void;
}

export function createRealisticCampfire3D(x: number, y: number, z: number): Campfire3DRefs {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  // Dark ash bed underneath
  const ash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.52, 0.04, 14),
    new THREE.MeshStandardMaterial({ color: '#1f1b18', roughness: 0.98 })
  );
  ash.position.y = 0.02;
  ash.receiveShadow = true;
  group.add(ash);

  // Ring of 9 sculpted river stones
  const stoneMatA = new THREE.MeshStandardMaterial({ color: '#4d4a46', roughness: 0.92 });
  const stoneMatB = new THREE.MeshStandardMaterial({ color: '#3b3936', roughness: 0.95 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + (i % 3) * 0.02, 0), i % 2 === 0 ? stoneMatA : stoneMatB);
    stone.position.set(Math.cos(a) * 0.44, 0.075, Math.sin(a) * 0.44);
    stone.scale.set(1.15, 0.72, 0.95);
    stone.rotation.set(i * 0.4, a, i * 0.25);
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  }

  // 5 crossed charred firewood logs
  const logMat = new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 0.94 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 0.62, 7), logMat);
    log.position.set(Math.cos(a) * 0.14, 0.1, Math.sin(a) * 0.14);
    log.rotation.z = 1.18;
    log.rotation.y = -a;
    log.castShadow = true;
    group.add(log);
  }

  // Glowing bed of hot embers inside the logs
  const coalMat = new THREE.MeshStandardMaterial({
    color: '#2b0e08',
    emissive: '#ff5214',
    emissiveIntensity: 2.2,
    roughness: 0.7,
  });
  const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 1), coalMat);
  coal.scale.set(1.3, 0.42, 1.3);
  coal.position.y = 0.08;
  group.add(coal);

  // 3 layered animated GLSL flame tongues (AdditiveBlending)
  const flameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 8.5 + position.y * 6.0) * 0.085 * uv.y;
        float swayZ = cos(uTime * 6.8 + position.y * 5.0) * 0.065 * uv.y;
        p.x += sway;
        p.z += swayZ;
        p.xz *= mix(1.0, 0.35 + 0.2 * sin(uTime * 11.0), uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float h = vUv.y;
        float flicker = 0.85 + 0.15 * sin(uTime * 14.0 + h * 10.0);
        float shape = (1.0 - smoothstep(0.0, 1.0 - h * 0.88, x)) * (1.0 - smoothstep(0.65, 1.0, h));
        shape *= smoothstep(0.0, 0.14, h) * flicker;
        vec3 col = mix(vec3(1.0, 0.92, 0.48), vec3(1.0, 0.38, 0.06), smoothstep(0.15, 0.82, h));
        gl_FragColor = vec4(col * 1.4, clamp(shape * 1.1, 0.0, 0.92));
      }
    `,
  });
  for (let fi = 0; fi < 3; fi++) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.46 - fi * 0.08, 0.68 - fi * 0.08, 4, 8), flameMat);
    plane.position.y = 0.36;
    plane.rotation.y = (fi / 3) * Math.PI;
    group.add(plane);
  }

  // Rising sparks + soft smoke curl anchored right above the firepit
  const sCount = 16;
  const sPos = new Float32Array(sCount * 3);
  const sPhase = new Float32Array(sCount);
  for (let i = 0; i < sCount; i++) {
    sPos[i * 3] = (Math.sin(i * 2.3) * 0.16);
    sPos[i * 3 + 1] = 0.2;
    sPos[i * 3 + 2] = (Math.cos(i * 1.7) * 0.16);
    sPhase[i] = i * 0.42;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aPhase', new THREE.BufferAttribute(sPhase, 1));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying float vLife;
      void main() {
        vLife = fract(uTime * 0.55 + aPhase);
        vec3 p = position;
        p.y += vLife * 1.85;
        p.x += sin(uTime * 2.8 + aPhase * 6.0) * 0.18 * vLife;
        p.z += cos(uTime * 2.2 + aPhase * 4.0) * 0.15 * vLife;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((1.0 - vLife * 0.6) * 26.0 / max(1.0, -mv.z), 2.0, 10.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        float a = smoothstep(0.5, 0.08, d) * (1.0 - vLife) * 0.9;
        gl_FragColor = vec4(1.0, 0.65, 0.2, a);
      }
    `,
  });
  group.add(new THREE.Points(sGeo, sparkMat));

  return {
    group,
    update: (clock) => {
      flameMat.uniforms.uTime.value = clock;
      sparkMat.uniforms.uTime.value = clock;
      coalMat.emissiveIntensity = 1.9 + Math.sin(clock * 9.5) * 0.45;
    },
  };
}

/* ============================================================================
 * 3. GLSL WET-ROAD FRESNEL PUDDLE SHEEN (Dorm 3D Soi 9 — NO polka dots!)
 * ============================================================================ */

export interface WetRoadSheenRefs {
  mesh: THREE.Mesh;
  update: (clock: number, isNight: boolean, isDusk: boolean) => void;
}

export function createWetRoadSheenOverlay(
  width: number,
  depth: number,
  centerX: number,
  centerZ: number,
  y: number
): WetRoadSheenRefs {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSkyColor: { value: new THREE.Color('#284b78') },
      uWarmColor: { value: new THREE.Color('#f0a850') },
      uOpacity: { value: 0.28 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSkyColor;
      uniform vec3 uWarmColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float n2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float p1 = n2(vWorldPos.xz * 0.22);
        float p2 = n2(vWorldPos.xz * 0.58 + vec2(4.2, -1.7));
        float puddle = smoothstep(0.46, 0.72, p1 * 0.65 + p2 * 0.35);
        float ripple = 0.85 + 0.15 * sin(vWorldPos.x * 6.5 + uTime * 3.2) * cos(vWorldPos.z * 7.2 - uTime * 2.6);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(v.y, 0.0), 2.4);
        float lampBand = 0.5 + 0.5 * sin(vWorldPos.x * 0.34);
        vec3 sheen = mix(uSkyColor, uWarmColor, lampBand * 0.45);
        float edge = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        gl_FragColor = vec4(sheen, puddle * fresnel * ripple * edge * uOpacity);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth, 1, 1), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(centerX, y, centerZ);
  return {
    mesh,
    update: (clock, isNight, isDusk) => {
      mat.uniforms.uTime.value = clock;
      if (isNight) {
        mat.uniforms.uSkyColor.value.set('#385a8a');
        mat.uniforms.uWarmColor.value.set('#f5b056');
        mat.uniforms.uOpacity.value = 0.42;
      } else if (isDusk) {
        mat.uniforms.uSkyColor.value.set('#96686e');
        mat.uniforms.uWarmColor.value.set('#ffba6b');
        mat.uniforms.uOpacity.value = 0.32;
      } else {
        mat.uniforms.uOpacity.value = 0.08;
      }
    },
  };
}

/* ============================================================================
 * 4. VOLUMETRIC GROUND LAMP GLOW POOLS (Soft Additive Light Pools on Asphalt)
 * ============================================================================ */

export interface GroundLampPoolsRefs {
  group: THREE.Group;
  update: (opacity: number) => void;
}

export function createGroundLampPoolDecals(
  xs: number[],
  zPos: number,
  yPos: number,
  alternatingCool = true
): GroundLampPoolsRefs {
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
    varying vec2 vUv;
    void main() {
      float d = distance(vUv, vec2(0.5)) * 2.0;
      float falloff = pow(max(0.0, 1.0 - d), 2.3);
      gl_FragColor = vec4(uColor, falloff * uOpacity);
    }
  `;
  for (let i = 0; i < xs.length; i++) {
    const isCool = alternatingCool && i % 2 === 1;
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uColor: { value: new THREE.Color(isCool ? '#a4d4ff' : '#ffbe66') },
        uOpacity: { value: 0.24 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    mats.push(mat);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 7.6), mat);
    pool.rotation.x = -Math.PI * 0.5;
    pool.position.set(xs[i], yPos, zPos);
    group.add(pool);
  }
  return {
    group,
    update: (opacity) => {
      for (const m of mats) m.uniforms.uOpacity.value = opacity;
    },
  };
}
