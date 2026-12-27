import * as THREE from 'three';

let sharedGlowTex: THREE.CanvasTexture | null = null;

/** Creates a soft additive volumetric glow halo sprite for streetlamps, tubes, moon & beacons. */
export function createLightHaloSprite(color: string, scale = 1.6, opacity = 0.42): THREE.Sprite {
  if (!sharedGlowTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.09)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    sharedGlowTex = new THREE.CanvasTexture(c);
    sharedGlowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const mat = new THREE.SpriteMaterial({
    map: sharedGlowTex,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale, scale, 1);
  return sp;
}

export interface Dorm3DLightNode {
  id: string;
  x: number;
  y: number;
  z: number;
  color: THREE.Color;
  baseIntensity: number;
  distance: number;
  decay: number;
  floor: number;
  flickerSeed: number;
  corridorBreakerAffected: boolean;
  bulbMat?: THREE.MeshStandardMaterial;
  haloSprite?: THREE.Sprite;
  haloBaseOpacity?: number;
  emissiveColor?: THREE.Color;
}

/**
 * 3D spatial + floor-aware FixedLightPool that binds up to `poolSize` (default 8)
 * hardware PointLights closest to the player in 3D space without triggering shader recompilation.
 */
export class Dorm3DLightPool {
  public readonly lights: THREE.PointLight[] = [];
  private nodes: Dorm3DLightNode[] = [];
  private readonly tmpPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, poolSize = 8) {
    for (let i = 0; i < poolSize; i++) {
      const l = new THREE.PointLight('#fff0d4', 0, 12, 1.45);
      l.castShadow = false;
      l.position.set(0, -999, 0);
      scene.add(l);
      this.lights.push(l);
    }
  }

  public addNode(node: Omit<Dorm3DLightNode, 'color' | 'emissiveColor'> & { color: string }): Dorm3DLightNode {
    const col = new THREE.Color(node.color);
    const entry: Dorm3DLightNode = {
      ...node,
      color: col,
      emissiveColor: col.clone(),
    };
    this.nodes.push(entry);
    return entry;
  }

  public update(
    focusPos: THREE.Vector3,
    playerFloor: number,
    clockSec: number,
    breakerTripped: boolean,
    dayScale: number
  ): void {
    const ranked: { node: Dorm3DLightNode; score: number; intensity: number }[] = [];

    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      const offByBreaker = breakerTripped && n.corridorBreakerAffected;

      let intensity = n.baseIntensity * (n.floor === 0 ? 1.65 : n.floor === 3 ? 0.62 : 0.98);
      if (offByBreaker) {
        intensity = 0;
      } else {
        if (n.floor === 0 && dayScale > 0) {
          intensity *= THREE.MathUtils.lerp(1.0, 0.2, dayScale);
        }
        // Realistic aging fluorescent ballast micro-flicker on select Floor 1/2 corridor tubes
        if ((n.floor === 1 || n.floor === 2) && n.corridorBreakerAffected && n.flickerSeed > 4.0) {
          const cycle = (clockSec + n.flickerSeed * 1.7) % 9.5;
          if (cycle < 0.14 || (cycle > 0.24 && cycle < 0.32)) {
            intensity *= 0.35;
          }
        }
        // Dying irregular fluorescent flicker on Forbidden Floor 3 (genuine horror suspense)
        if (n.floor === 3) {
          const cycle3 = (clockSec * 1.15 + n.flickerSeed * 1.3) % 6.2;
          const stutter =
            cycle3 < 0.12 || (cycle3 > 0.2 && cycle3 < 0.34) || (cycle3 > 3.1 && cycle3 < 3.22)
              ? 0.12
              : 1.0;
          const hum = Math.sin(clockSec * 5.2 + n.flickerSeed) * 0.14 + Math.sin(clockSec * 14.5 + n.flickerSeed) * 0.08;
          intensity *= Math.max(0.08, (0.85 + hum) * stutter);
        }
      }

      if (n.bulbMat) {
        if (intensity <= 0.01) {
          n.bulbMat.emissive.set('#050608');
          n.bulbMat.emissiveIntensity = 0;
        } else {
          n.bulbMat.emissive.copy(n.emissiveColor ?? n.color);
          n.bulbMat.emissiveIntensity = 0.85 + (intensity / Math.max(0.1, n.baseIntensity)) * 0.55;
        }
      }
      if (n.haloSprite) {
        const mat = n.haloSprite.material as THREE.SpriteMaterial;
        const ratio = Math.min(1.2, intensity / Math.max(0.1, n.baseIntensity * 1.3));
        mat.opacity = (n.haloBaseOpacity ?? 0.36) * ratio;
        n.haloSprite.visible = mat.opacity > 0.02;
      }

      if (intensity <= 0.02) continue;

      this.tmpPos.set(n.x, n.y, n.z);
      const distSq = this.tmpPos.distanceToSquared(focusPos);
      if (distSq > 95 * 95) continue;
      const floorPenalty = Math.abs(n.floor - playerFloor) * 45;
      ranked.push({ node: n, score: distSq + floorPenalty, intensity });
    }

    ranked.sort((a, b) => a.score - b.score);

    for (let i = 0; i < this.lights.length; i++) {
      const slot = this.lights[i];
      const pick = ranked[i];
      if (!pick) {
        slot.intensity = 0;
        continue;
      }
      const n = pick.node;
      slot.position.set(n.x, n.y, n.z);
      slot.color.copy(n.color);
      slot.distance = n.distance;
      slot.decay = n.decay;
      slot.intensity = pick.intensity;
    }
  }
}
