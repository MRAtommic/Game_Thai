import * as THREE from 'three';

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  active: boolean;
  cameraBlocks?: boolean;
}

export interface StairRamp {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startCoord: number;
  endCoord: number;
  startY: number;
  endY: number;
  active: boolean;
}

export interface FloorPlatform {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

/**
 * 3D collision & stair navigation solver for the 360-degree Dormitory world.
 * Handles cylinder-vs-AABB sliding, smooth ramp climbing, and 3P spring-arm camera clipping.
 */
export class WorldCollider3D {
  public boxes: ColliderBox[] = [];
  public ramps: StairRamp[] = [];
  public platforms: FloorPlatform[] = [];

  private readonly tmpRayOrigin = new THREE.Vector3();
  private readonly tmpRayDir = new THREE.Vector3();
  private readonly tmpBox = new THREE.Box3();
  private readonly tmpHit = new THREE.Vector3();
  private readonly tmpRay = new THREE.Ray();

  public addBox(
    id: string,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    cameraBlocks = true,
    active = true
  ): ColliderBox {
    const box: ColliderBox = {
      id,
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minY: cy - h * 0.5,
      maxY: cy + h * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      active,
      cameraBlocks,
    };
    this.boxes.push(box);
    return box;
  }

  public addPlatform(cx: number, cz: number, w: number, d: number, topY: number): void {
    this.platforms.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      y: topY,
    });
  }

  public addRamp(ramp: StairRamp): StairRamp {
    this.ramps.push(ramp);
    return ramp;
  }

  public setBoxActive(id: string, active: boolean): void {
    for (const b of this.boxes) {
      if (b.id === id) b.active = active;
    }
  }

  public setRampActive(id: string, active: boolean): void {
    for (const r of this.ramps) {
      if (r.id === id) r.active = active;
    }
  }

  public sampleGroundY(x: number, z: number, currentFootY: number): number {
    let bestY = -999;
    let bestDiff = Infinity;

    for (const p of this.platforms) {
      if (x >= p.minX - 0.12 && x <= p.maxX + 0.12 && z >= p.minZ - 0.12 && z <= p.maxZ + 0.12) {
        const diff = Math.abs(p.y - currentFootY);
        if (p.y <= currentFootY + 0.72 && diff < bestDiff) {
          bestY = p.y;
          bestDiff = diff;
        }
      }
    }

    for (const r of this.ramps) {
      if (!r.active) continue;
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const coord = r.axis === 'x' ? x : z;
        const span = r.endCoord - r.startCoord;
        const t = span === 0 ? 0 : THREE.MathUtils.clamp((coord - r.startCoord) / span, 0, 1);
        const ry = THREE.MathUtils.lerp(r.startY, r.endY, t);
        const diff = Math.abs(ry - currentFootY);
        if (diff <= 0.85 && (diff < bestDiff || ry > bestY - 0.15)) {
          bestY = ry;
          bestDiff = diff;
        }
      }
    }

    return bestY < -100 ? 0 : bestY;
  }

  public resolveMove(
    curX: number,
    curY: number,
    curZ: number,
    dx: number,
    dz: number,
    radius = 0.34,
    playerH = 1.72
  ): { x: number; y: number; z: number } {
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / 0.08));
    const stepX = dx / steps;
    const stepZ = dz / steps;

    let x = curX;
    let y = curY;
    let z = curZ;

    for (let s = 0; s < steps; s++) {
      const prevX = x;
      const prevZ = z;
      let candX = x + stepX;
      let candZ = z + stepZ;

      // Prevent accidentally stepping off upper-floor stairwell corners/shafts (>0.95m sheer drop)
      let nextY = this.sampleGroundY(candX, candZ, y);
      if (nextY < y - 0.95) {
        const tryX = this.sampleGroundY(candX, prevZ, y);
        const tryZ = this.sampleGroundY(prevX, candZ, y);
        if (tryX >= y - 0.95 && tryX <= y + 0.72) {
          candZ = prevZ;
          nextY = tryX;
        } else if (tryZ >= y - 0.95 && tryZ <= y + 0.72) {
          candX = prevX;
          nextY = tryZ;
        } else {
          candX = prevX;
          candZ = prevZ;
          nextY = y;
        }
      }

      x = candX;
      z = candZ;
      if (nextY - y <= 0.72 && nextY >= y - 0.95) {
        y = THREE.MathUtils.lerp(y, nextY, 0.78);
      }

      const footCheckMinY = y + 0.35; // ignore floor/low threshold below step height
      const headMaxY = y + playerH - 0.08;

      for (const b of this.boxes) {
        if (!b.active) continue;
        if (b.maxY <= footCheckMinY || b.minY >= headMaxY) continue;

        const closestX = THREE.MathUtils.clamp(x, b.minX, b.maxX);
        const closestZ = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
        const vx = x - closestX;
        const vz = z - closestZ;
        const dSq = vx * vx + vz * vz;

        if (dSq < radius * radius) {
          if (dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const push = radius - d;
            x += (vx / d) * push;
            z += (vz / d) * push;
          } else {
            // Inside box: push out toward nearest face
            const left = Math.abs(x - b.minX);
            const right = Math.abs(b.maxX - x);
            const back = Math.abs(z - b.minZ);
            const front = Math.abs(b.maxZ - z);
            const minPen = Math.min(left, right, back, front);
            if (minPen === left) x = b.minX - radius;
            else if (minPen === right) x = b.maxX + radius;
            else if (minPen === back) z = b.minZ - radius;
            else z = b.maxZ + radius;
          }
        }
      }

      const postY = this.sampleGroundY(x, z, y);
      if (postY < y - 0.95) {
        x = prevX;
        z = prevZ;
      } else if (postY - y <= 0.72) {
        y = postY;
      }
    }

    return { x, y, z };
  }

  /**
   * Spring-arm camera occlusion check for Third-Person (3P) mode so the camera
   * pulls smoothly forward when approaching walls, ceilings, or tight room corners.
   */
  public resolveCameraSpring(
    pivot: THREE.Vector3,
    desired: THREE.Vector3,
    padding = 0.22
  ): THREE.Vector3 {
    this.tmpRayOrigin.copy(pivot);
    this.tmpRayDir.subVectors(desired, pivot);
    const maxDist = this.tmpRayDir.length();
    if (maxDist < 0.05) return desired.clone();
    this.tmpRayDir.divideScalar(maxDist);
    this.tmpRay.set(this.tmpRayOrigin, this.tmpRayDir);

    let closest = maxDist;
    for (const b of this.boxes) {
      if (!b.active || b.cameraBlocks === false) continue;
      this.tmpBox.min.set(b.minX, b.minY, b.minZ);
      this.tmpBox.max.set(b.maxX, b.maxY, b.maxZ);
      if (this.tmpRay.intersectBox(this.tmpBox, this.tmpHit)) {
        const hitDist = this.tmpRayOrigin.distanceTo(this.tmpHit);
        if (hitDist > 0.08 && hitDist - padding < closest) {
          closest = Math.max(0.28, hitDist - padding);
        }
      }
    }

    return this.tmpRayOrigin.clone().addScaledVector(this.tmpRayDir, closest);
  }
}
