import * as THREE from 'three';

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

      let intensity = n.baseIntensity;
      if (offByBreaker) {
        intensity = 0;
      } else {
        if (n.floor === 0 && dayScale > 0) {
          intensity *= THREE.MathUtils.lerp(1.0, 0.2, dayScale);
        }
        // Subtle eerie fluorescent pulse on floor 3 only (gentle, never strobing)
        if (n.floor === 3) {
          const wave = Math.sin(clockSec * 3.7 + n.flickerSeed) * 0.16 + Math.sin(clockSec * 11.3 + n.flickerSeed) * 0.08;
          intensity *= Math.max(0.45, 1 + wave);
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
