import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const CinematicHorrorShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAbberation: { value: 0.0012 },
    uVignette: { value: 0.36 },
    uGrain: { value: 0.032 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAbberation;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 offset = (vUv - 0.5) * uAbberation;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      // Subtle 35mm cinema film grain
      float noise = (rand(vUv + fract(uTime * 1.37)) - 0.5) * uGrain;
      col += noise;

      // Smooth optical lens vignette
      float d = distance(vUv, vec2(0.5));
      float vig = smoothstep(0.88, 0.25, d);
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostBloomRenderer {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private horrorPass: ShaderPass | null = null;
  private pulse = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    strength = 0.36,
    radius = 0.45,
    threshold = 0.84
  ) {
    try {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), strength, radius, threshold);
      composer.addPass(bloom);
      const horror = new ShaderPass(CinematicHorrorShader);
      composer.addPass(horror);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
      this.horrorPass = horror;
    } catch {
      this.composer = null;
    }
  }

  public setHorrorPulse(amount: number): void {
    this.pulse = Math.max(this.pulse, Math.min(1, amount));
  }

  public resize(w: number, h: number): void {
    this.composer?.setSize(Math.max(1, w), Math.max(1, h));
    this.bloomPass?.setSize(Math.max(1, w), Math.max(1, h));
  }

  public render(): void {
    if (this.horrorPass) {
      this.pulse = Math.max(0, this.pulse - 0.035);
      this.horrorPass.uniforms.uTime.value = performance.now() * 0.001;
      this.horrorPass.uniforms.uAbberation.value = 0.0011 + this.pulse * 0.0085;
      this.horrorPass.uniforms.uVignette.value = 0.34 + this.pulse * 0.28;
    }
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    this.composer?.dispose();
    this.composer = null;
  }
}
