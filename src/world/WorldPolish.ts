import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type ChapterVisualPreset = 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'ch5' | 'ch6';

export interface ChapterGradeSpec {
  tint: [number, number, number];
  contrast: number;
  saturation: number;
  vignette: number;
  moteColor: string;
  moteOpacity: number;
  envIntensity: number;
}

const CHAPTER_GRADES: Record<ChapterVisualPreset, ChapterGradeSpec> = {
  ch1: {
    tint: [0.95, 1.01, 0.96], // Humid nocturnal dorm jade
    contrast: 1.03,
    saturation: 0.94,
    vignette: 0.34,
    moteColor: '#fde68a',
    moteOpacity: 0.0, // Urban Bangkok dorm — no glowing floating firefly-like motes!
    envIntensity: 0.16,
  },
  ch2: {
    tint: [1.03, 0.99, 0.93], // Warm Isaan kerosene amber
    contrast: 1.03,
    saturation: 1.04,
    vignette: 0.30,
    moteColor: '#bef264', // Firefly/Krasue spore hints
    moteOpacity: 0.42,
    envIntensity: 0.2,
  },
  ch3: {
    tint: [0.97, 0.99, 1.02], // Dusty high school twilight blue
    contrast: 1.03,
    saturation: 0.96,
    vignette: 0.32,
    moteColor: '#fef3c7',
    moteOpacity: 0.08, // School campus — ultra-subtle dust only, no glowing fireflies
    envIntensity: 0.18,
  },
  ch4: {
    tint: [1.05, 0.97, 0.92], // Torchlit Ayutthaya twilight gold
    contrast: 1.04,
    saturation: 1.03,
    vignette: 0.34,
    moteColor: '#fdba74', // Ember ash & incense sparks
    moteOpacity: 0.44,
    envIntensity: 0.22,
  },
  ch5: {
    tint: [0.93, 0.99, 1.05], // Misty Lanna highland cool mist
    contrast: 1.03,
    saturation: 0.98,
    vignette: 0.32,
    moteColor: '#bae6fd',
    moteOpacity: 0.14, // Cool subtle mist specks (Yi Peng lanterns handle sky glow)
    envIntensity: 0.2,
  },
  ch6: {
    tint: [1.03, 0.95, 0.94], // Blood-moon Phee Pop crimson tension
    contrast: 1.05,
    saturation: 0.95,
    vignette: 0.36,
    moteColor: '#fca5a5',
    moteOpacity: 0.4,
    envIntensity: 0.22,
  },
};

export function getChapterGradeSpec(preset: ChapterVisualPreset): ChapterGradeSpec {
  return CHAPTER_GRADES[preset] ?? CHAPTER_GRADES.ch1;
}

const bumpCache = new WeakMap<object, THREE.CanvasTexture>();
let sharedEnvRT: THREE.WebGLRenderTarget | null = null;
let sharedEnvRenderer: THREE.WebGLRenderer | null = null;

function createSoftMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function deriveBumpMapFromTexture(source: THREE.Texture): THREE.CanvasTexture | null {
  const img = source.image as HTMLCanvasElement | HTMLImageElement | ImageBitmap | undefined;
  if (!img) return null;
  const cached = bumpCache.get(img);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  try {
    ctx.drawImage(img as CanvasImageSource, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      // Luminance contrast heightmap
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.45 + 128)));
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    const bump = new THREE.CanvasTexture(c);
    bump.wrapS = source.wrapS;
    bump.wrapT = source.wrapT;
    bump.repeat.copy(source.repeat);
    bump.offset.copy(source.offset);
    bump.needsUpdate = true;
    bumpCache.set(img, bump);
    return bump;
  } catch {
    return null;
  }
}

export interface AtmosphericDepthController {
  update: (camX: number, dt: number) => void;
  dispose: () => void;
}

export function createAtmosphericDepthLayer(
  scene: THREE.Scene,
  spec: ChapterGradeSpec,
  count = 42
): AtmosphericDepthController {
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 38;
    positions[i * 3 + 1] = 0.35 + Math.random() * 5.8;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 14 - 1.5;
    speeds[i] = 0.25 + Math.random() * 0.55;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const tex = createSoftMoteTexture();
  const mat = new THREE.PointsMaterial({
    color: spec.moteColor,
    map: tex,
    size: 0.16,
    transparent: true,
    opacity: spec.moteOpacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.name = '__world_polish_motes';
  scene.add(points);

  let clock = 0;
  return {
    update: (camX: number, dt: number) => {
      clock += dt;
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        let px = posAttr.getX(i) + Math.sin(clock * 0.6 + i) * 0.18 * dt;
        let py = posAttr.getY(i) + speeds[i] * 0.12 * dt;
        if (py > 6.4) py = 0.35;
        // Keep motes wrapped cleanly inside camera view frustum
        if (px < camX - 20) px += 40;
        else if (px > camX + 20) px -= 40;
        posAttr.setXY(i, px, py);
      }
      posAttr.needsUpdate = true;
    },
    dispose: () => {
      scene.remove(points);
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

/**
 * Enhances any 3D Three.js scene automatically once world meshes exist:
 * - Binds a cached RoomEnvironment PMREM for realistic specular highlights on wet roads, metal, and wood
 * - Synthesizes cached bump maps from diffuse CanvasTextures for tactile 3D surface relief under flashlight/moonlight
 * - Applies anisotropic texture filtering up to 4x on world textures
 */
export function polishWorldScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  preset: ChapterVisualPreset,
  highDetail = false
): AtmosphericDepthController | null {
  if (scene.userData.__worldPolished) return null;
  scene.userData.__worldPolished = true;

  const spec = getChapterGradeSpec(preset);
  if (highDetail && spec.moteOpacity > 0.01) {
    try {
      if (!scene.environment) {
        if (!sharedEnvRT || sharedEnvRenderer !== renderer) {
          sharedEnvRT?.dispose();
          const pmrem = new THREE.PMREMGenerator(renderer);
          const envScene = new RoomEnvironment();
          sharedEnvRT = pmrem.fromScene(envScene, 0.04);
          sharedEnvRenderer = renderer;
          pmrem.dispose();
          (envScene as unknown as { dispose?: () => void }).dispose?.();
        }
        scene.environment = sharedEnvRT.texture;
        scene.environmentIntensity = spec.envIntensity;
      }
    } catch {
      // Headless or software contexts may skip PMREM safely
    }

    const maxAniso = Math.min(4, renderer.capabilities?.getMaxAnisotropy?.() || 1);

    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        // Skip 2D billboard characters and alpha cutouts so sprite artwork stays crisp
        if (m.transparent || m.alphaTest > 0) continue;

        if (m.map) {
          if (m.map.anisotropy < maxAniso) {
            m.map.anisotropy = maxAniso;
            m.map.needsUpdate = true;
          }
          if (!m.normalMap && !m.bumpMap) {
            const bump = deriveBumpMapFromTexture(m.map);
            if (bump) {
              m.bumpMap = bump;
              m.bumpScale = 0.032;
              m.needsUpdate = true;
            }
          }
        }
        if (m.envMapIntensity === 1) {
          m.envMapIntensity = m.metalness > 0.35 ? 1.05 : 0.55;
        }
      }
    });
  }

  if (!scene.getObjectByName('__world_polish_motes')) {
    addGroundedContactAO(scene);
    return createAtmosphericDepthLayer(scene, spec, highDetail ? 40 : 22);
  }
  return null;
}

let cachedAoTex: THREE.CanvasTexture | null = null;
function getAoFootprintTexture(): THREE.CanvasTexture | null {
  if (cachedAoTex) return cachedAoTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 8, 32, 32, 31);
  g.addColorStop(0, 'rgba(5, 6, 10, 0.42)');
  g.addColorStop(0.65, 'rgba(5, 6, 10, 0.22)');
  g.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  cachedAoTex = new THREE.CanvasTexture(c);
  return cachedAoTex;
}

/**
 * Adds soft grounded ambient-occlusion footprint shadows beneath static building/wall bases
 * resting near ground level (y ≈ 0) so structures sit heavily on terrain without extra lights.
 */
function addGroundedContactAO(scene: THREE.Scene): void {
  const aoTex = getAoFootprintTexture();
  if (!aoTex) return;
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
  });
  const unitPlane = new THREE.PlaneGeometry(1, 1);
  const box = new THREE.Box3();
  const candidates: Array<{ x: number; z: number; sx: number; sz: number }> = [];

  scene.updateMatrixWorld(true);
  const isHierarchyVisible = (node: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = node;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  };
  scene.traverse((obj) => {
    if (candidates.length >= 42) return;
    if (!(obj instanceof THREE.Mesh)) return;
    if (!(obj.geometry instanceof THREE.BoxGeometry)) return;
    if (!isHierarchyVisible(obj)) return;
    box.setFromObject(obj);
    const sx = box.max.x - box.min.x;
    const sy = box.max.y - box.min.y;
    const sz = box.max.z - box.min.z;
    // Only ground static building walls/columns resting on floor y=0 (exclude tiny props & sky planes)
    if (Math.abs(box.min.y) <= 0.14 && sy >= 1.6 && sx >= 1.6 && sx <= 18 && sz >= 0.4 && sz <= 14) {
      candidates.push({
        x: (box.min.x + box.max.x) * 0.5,
        z: (box.min.z + box.max.z) * 0.5,
        sx: sx * 1.18,
        sz: Math.max(1.2, sz * 1.45),
      });
    }
  });

  candidates.forEach((c) => {
    const decal = new THREE.Mesh(unitPlane, aoMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(c.x, 0.014, c.z);
    decal.scale.set(c.sx, c.sz, 1);
    decal.name = '__world_ao';
    scene.add(decal);
  });
}


/**
 * Adds natural idle breathing, walk/run bounce, and subtle lean-into-movement tilt
 * to 2D character billboard planes so they feel fluid inside the 3D scene.
 */
export function apply2DBillboardMotion(
  mesh: THREE.Object3D,
  dt: number,
  animClock: number,
  isMoving: boolean,
  facing: number,
  baseScaleY = 1.0,
  riding = false
): void {
  const breathe = isMoving
    ? Math.sin(animClock * 18) * 0.022
    : Math.sin(animClock * 2.4) * 0.014;
  mesh.scale.y = baseScaleY * (1 + breathe);
  const targetTilt = isMoving && !riding ? -facing * 0.045 : 0;
  mesh.rotation.z = THREE.MathUtils.lerp(mesh.rotation.z, targetTilt, Math.min(1, dt * 14));
  if (isMoving && !riding) {
    mesh.position.y += Math.abs(Math.sin(animClock * 9)) * 0.032;
  }
}

/** Flips a 2D billboard PlaneGeometry horizontally via UV coordinates instead of negative scale.x. */
export function setBillboardFacingUV(mesh: THREE.Mesh, facing: 1 | -1): void {
  if (mesh.userData.lastFacing === facing && mesh.scale.x === 1) return;
  mesh.userData.lastFacing = facing;
  mesh.scale.x = 1;
  const uv = mesh.geometry.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv || uv.count < 4) return;
  if (facing > 0) {
    uv.setXY(0, 0, 1);
    uv.setXY(1, 1, 1);
    uv.setXY(2, 0, 0);
    uv.setXY(3, 1, 0);
  } else {
    uv.setXY(0, 1, 1);
    uv.setXY(1, 0, 1);
    uv.setXY(2, 1, 0);
    uv.setXY(3, 0, 0);
  }
  uv.needsUpdate = true;
}

/** Prevents silent WebGL blackouts on mobile GPU pressure and triggers recovery on restore. */
export function attachWebGLContextGuards(
  canvas: HTMLCanvasElement,
  onRestore: () => void
): () => void {
  const onLost = (e: Event) => {
    e.preventDefault();
  };
  const onRestored = () => {
    try {
      onRestore();
    } catch {}
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  return () => {
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
  };
}

/** Recursively disposes geometries, materials, and textures inside a Three.js subtree. */
export function disposeObject3DTree(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      disposedGeos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const rawMat = mesh.material;
    const mats = Array.isArray(rawMat) ? rawMat : rawMat ? [rawMat] : [];
    for (const m of mats) {
      if (disposedMats.has(m)) continue;
      disposedMats.add(m);
      for (const val of Object.values(m as unknown as Record<string, unknown>)) {
        if (val && typeof val === 'object' && (val as THREE.Texture).isTexture && !disposedTexs.has(val as THREE.Texture)) {
          disposedTexs.add(val as THREE.Texture);
          (val as THREE.Texture).dispose();
        }
      }
      m.dispose();
    }
  });
}

let cachedRealBeamTex: THREE.CanvasTexture | null = null;

/**
 * Generates an optically realistic dual-cone LED flashlight volumetric beam texture:
 * crisp warm-white central hotspot + wide silky atmospheric outer spill with zero hard edges.
 */
export function createRealisticFlashlightBeamTexture(): THREE.CanvasTexture {
  if (cachedRealBeamTex) return cachedRealBeamTex;
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const cy = h * 0.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tx = x / (w - 1);
      // Expanding cone envelope from tiny LED lens bezel (4px) to wide soft air scatter (60px)
      const outerHalf = 4.5 + tx * 55.5;
      const innerHalf = 2.5 + tx * 22.0;
      const ady = Math.abs(y - cy);

      const outerNorm = Math.min(1, ady / outerHalf);
      const innerNorm = Math.min(1, ady / innerHalf);

      const outerProfile = Math.pow(Math.cos(outerNorm * Math.PI * 0.5), 2.4) * 0.42;
      const coreProfile = Math.pow(Math.cos(innerNorm * Math.PI * 0.5), 3.6) * 0.58;
      // Silky entry right at lens + natural inverse-like distance attenuation to zero at tip
      const lenEnv = Math.min(1, tx * 18.0 + 0.12) * Math.pow(1 - tx, 1.75);
      const alpha = Math.max(0, Math.min(1, (outerProfile + coreProfile) * lenEnv * 0.52));

      // Warm-white hotspot tinting cooler/softer amber in outer atmospheric scatter
      const coreMix = coreProfile / Math.max(0.001, outerProfile + coreProfile);
      const r = 255;
      const g = Math.round(234 + coreMix * 20);
      const b = Math.round(182 + coreMix * 62);

      const idx = (y * w + x) * 4;
      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cachedRealBeamTex = tex;
  return tex;
}
