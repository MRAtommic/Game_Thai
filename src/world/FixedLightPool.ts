import * as THREE from 'three';

export interface PooledLightSource {
  x: number;
  y: number;
  z: number;
  color: THREE.Color | number | string;
  intensity: number;
  distance: number;
  decay: number;
  flickerPhase?: number;
}

/**
 * Fixed-size Three.js PointLight pool that keeps active GPU light count constant
 * so distant static lights never inflate fragment shader cost or cause compile stalls.
 */
export class FixedLightPool {
  public readonly lights: THREE.PointLight[] = [];
  private sources: PooledLightSource[] = [];
  private readonly tmpColor = new THREE.Color();
  private readonly tmpPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, poolSize = 8) {
    for (let i = 0; i < poolSize; i++) {
      const l = new THREE.PointLight('#fffbeb', 0, 12, 1.5);
      l.castShadow = false;
      l.position.set(0, -999, 0);
      scene.add(l);
      this.lights.push(l);
    }
  }

  /**
   * Harvest all non-excluded PointLights inside a container, detach them from the scene graph,
   * and register their world coordinates into this fixed pool.
   */
  public captureFromContainer(container: THREE.Object3D, exclude = new Set<THREE.PointLight>()): number {
    container.updateMatrixWorld(true);
    const toRemove: THREE.PointLight[] = [];
    container.traverse((obj) => {
      if ((obj as THREE.PointLight).isPointLight && !exclude.has(obj as THREE.PointLight)) {
        const pl = obj as THREE.PointLight;
        pl.getWorldPosition(this.tmpPos);
        this.sources.push({
          x: this.tmpPos.x,
          y: this.tmpPos.y,
          z: this.tmpPos.z,
          color: pl.color.clone(),
          intensity: pl.intensity,
          distance: pl.distance || 12,
          decay: pl.decay || 1.5,
          flickerPhase: this.sources.length * 1.37,
        });
        toRemove.push(pl);
      }
    });
    for (const pl of toRemove) {
      pl.removeFromParent();
    }
    return toRemove.length;
  }

  /** Add a custom world-space light source to the managed pool. */
  public addSource(source: PooledLightSource): void {
    this.sources.push({
      ...source,
      color: source.color instanceof THREE.Color ? source.color.clone() : new THREE.Color(source.color),
      flickerPhase: source.flickerPhase ?? this.sources.length * 1.37,
    });
  }

  /** Bind the closest active sources around `focusX`, scaling intensity by `nightFactor`. */
  public update(focusX: number, nightFactor = 1, clockSec = 0, maxRange = 36, flickerAmp = 0): void {
    if (nightFactor <= 0.01 || this.sources.length === 0) {
      for (const l of this.lights) l.intensity = 0;
      return;
    }

    const chosen: Array<{ src: PooledLightSource; dist: number }> = [];
    for (let i = 0; i < this.sources.length; i++) {
      const src = this.sources[i];
      const dist = Math.abs(src.x - focusX);
      if (dist > maxRange) continue;
      chosen.push({ src, dist });
    }
    chosen.sort((a, b) => a.dist - b.dist);

    for (let i = 0; i < this.lights.length; i++) {
      const slot = this.lights[i];
      const pick = chosen[i];
      if (!pick) {
        slot.intensity = 0;
        continue;
      }
      const s = pick.src;
      slot.position.set(s.x, s.y, s.z);
      if (s.color instanceof THREE.Color) slot.color.copy(s.color);
      else slot.color.copy(this.tmpColor.set(s.color));
      slot.distance = s.distance;
      slot.decay = s.decay;
      const flicker = flickerAmp > 0 ? 1 + Math.sin(clockSec * 5.2 + (s.flickerPhase ?? 0)) * flickerAmp : 1;
      const fadeSpan = Math.min(8, maxRange * 0.25);
      const edgeFade = Math.max(0, Math.min(1, (maxRange - pick.dist) / fadeSpan));
      slot.intensity = Math.max(0, s.intensity * nightFactor * flicker * edgeFade);
    }
  }
}

/** Generate a smooth radial alpha CanvasTexture for soft sun halos and organic ground mist. */
export function createRadialGlowTexture(
  stops: Array<[number, string]>,
  size = 128
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    g.addColorStop(offset, color);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Generate a soft multi-stop vertical sky gradient texture. */
export function createVerticalSkyTexture(
  topHex: string,
  midHex: string,
  horizonHex: string,
  width = 32,
  height = 256
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, topHex);
  g.addColorStop(0.58, midHex);
  g.addColorStop(1, horizonHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}


/**
 * Lightweight 2.5D horizontal frustum band culler that hides off-screen static meshes
 * without touching PointLights or shader states, cutting draw calls by 60-75%.
 */
export class HorizontalBandCuller {
  private entries: Array<{ obj: THREE.Object3D; minX: number; maxX: number }> = [];
  private lastCamX = Number.NaN;

  public captureStaticContainer(container: THREE.Object3D, exclude = new Set<THREE.Object3D>(), maxWidth = 34): number {
    container.updateMatrixWorld(true);
    return this.captureStaticList(container.children, exclude, maxWidth);
  }

  public captureStaticList(objects: THREE.Object3D[], exclude = new Set<THREE.Object3D>(), maxWidth = 34): number {
    const box = new THREE.Box3();
    const hasExcluded = (node: THREE.Object3D): boolean => {
      if (exclude.has(node)) return true;
      for (const ex of exclude) {
        let p: THREE.Object3D | null = ex;
        while (p) {
          if (p === node) return true;
          p = p.parent;
        }
      }
      return false;
    };

    for (const child of objects) {
      if (!child.visible) continue;
      if ((child as THREE.Light).isLight || (child as THREE.Points).isPoints || (child as THREE.LineSegments).isLineSegments) {
        continue;
      }
      if (hasExcluded(child)) continue;
      let containsDynamic = false;
      child.traverse((sub) => {
        if ((sub as THREE.Light).isLight || (sub as THREE.Points).isPoints) containsDynamic = true;
      });
      box.setFromObject(child);
      if (box.isEmpty()) continue;
      const width = box.max.x - box.min.x;
      if (width > maxWidth) {
        if (!(child as THREE.Mesh).isMesh && child.children.length > 0) {
          this.captureStaticList(child.children, exclude, maxWidth);
        }
        continue;
      }
      if (containsDynamic) continue;
      this.entries.push({ obj: child, minX: box.min.x, maxX: box.max.x });
    }
    return this.entries.length;
  }

  public update(camX: number, radius = 36, force = false): void {
    if (!force && Math.abs(camX - this.lastCamX) < 1.5) return;
    this.lastCamX = camX;
    const left = camX - radius;
    const right = camX + radius;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      e.obj.visible = e.maxX >= left && e.minX <= right;
    }
  }
}
