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
    tint: [0.95, 1.02, 0.96], // Humid nocturnal dorm jade
    contrast: 1.06,
    saturation: 0.94,
    vignette: 0.38,
    moteColor: '#fde68a',
    moteOpacity: 0.42,
    envIntensity: 0.36,
  },
  ch2: {
    tint: [1.04, 0.99, 0.92], // Warm Isaan kerosene amber
    contrast: 1.05,
    saturation: 1.05,
    vignette: 0.32,
    moteColor: '#bef264', // Firefly/Krasue spore hints
    moteOpacity: 0.5,
    envIntensity: 0.38,
  },
  ch3: {
    tint: [0.97, 0.99, 1.03], // Dusty high school twilight blue
    contrast: 1.05,
    saturation: 0.96,
    vignette: 0.35,
    moteColor: '#fef3c7',
    moteOpacity: 0.38,
    envIntensity: 0.35,
  },
  ch4: {
    tint: [1.06, 0.97, 0.91], // Torchlit Ayutthaya twilight gold
    contrast: 1.07,
    saturation: 1.04,
    vignette: 0.36,
    moteColor: '#fdba74', // Ember ash & incense sparks
    moteOpacity: 0.52,
    envIntensity: 0.4,
  },
  ch5: {
    tint: [0.92, 0.99, 1.06], // Misty Lanna highland cool mist
    contrast: 1.05,
    saturation: 0.98,
    vignette: 0.34,
    moteColor: '#bae6fd',
    moteOpacity: 0.45,
    envIntensity: 0.38,
  },
  ch6: {
    tint: [1.03, 0.95, 0.94], // Blood-moon Phee Pop crimson tension
    contrast: 1.09,
    saturation: 0.95,
    vignette: 0.4,
    moteColor: '#fca5a5',
    moteOpacity: 0.46,
    envIntensity: 0.42,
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
  count = 85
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
  preset: ChapterVisualPreset
): AtmosphericDepthController | null {
  if (scene.userData.__worldPolished) return null;
  scene.userData.__worldPolished = true;

  const spec = getChapterGradeSpec(preset);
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
      if (m.transparent && !m.depthWrite) continue;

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

  if (!scene.getObjectByName('__world_polish_motes')) {
    return createAtmosphericDepthLayer(scene, spec);
  }
  return null;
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
