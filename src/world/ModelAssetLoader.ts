import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface GlbMountOptions {
  scale?: number;
  position?: [number, number, number];
  rotationY?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  hideFallbackOnLoad?: THREE.Object3D;
}

const gltfLoader = new GLTFLoader();
const modelCache = new Map<string, THREE.Group>();

/**
 * Loads an optional sculpted .glb asset from `public/models/` onto `parent`.
 * If the optional asset file is absent on disk, leaves any procedural fallback untouched.
 */
export async function mountOptionalGlbModel(
  url: string,
  parent: THREE.Object3D,
  opts: GlbMountOptions = {}
): Promise<THREE.Group | null> {
  try {
    let base = modelCache.get(url);
    if (!base) {
      const probe = await fetch(url, { method: 'HEAD' });
      if (!probe.ok) return null;
      const gltf = await gltfLoader.loadAsync(url);
      base = gltf.scene;
      modelCache.set(url, base);
    }

    const clone = base.clone(true);
    const scale = opts.scale ?? 1;
    clone.scale.setScalar(scale);
    if (opts.position) {
      clone.position.set(opts.position[0], opts.position[1], opts.position[2]);
    }
    if (opts.rotationY !== undefined) {
      clone.rotation.y = opts.rotationY;
    }

    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = opts.castShadow ?? true;
        child.receiveShadow = opts.receiveShadow ?? true;
      }
    });

    if (opts.hideFallbackOnLoad) {
      opts.hideFallbackOnLoad.visible = false;
    }
    parent.add(clone);
    return clone;
  } catch {
    return null;
  }
}
