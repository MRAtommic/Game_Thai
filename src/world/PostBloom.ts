import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { getQualityPreset } from '../ui/SettingsMenu';
import {
  AtmosphericDepthController,
  ChapterVisualPreset,
  getChapterGradeSpec,
  polishWorldScene,
} from './WorldPolish';

export type { ChapterVisualPreset };

const CinematicHorrorShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAbberation: { value: 0.0012 },
    uVignette: { value: 0.36 },
    uGrain: { value: 0.012 },
    uTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uContrast: { value: 1.05 },
    uSaturation: { value: 1.0 },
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
    uniform vec3 uTint;
    uniform float uContrast;
    uniform float uSaturation;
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

      // Filmic color grading (chapter tint, contrast, saturation)
      col *= uTint;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;

      // Subtle 35mm cinema film grain
      float noise = (rand(vUv + fract(uTime * 1.37)) - 0.5) * uGrain;
      col += noise;

      // Smooth optical lens vignette
      float d = distance(vUv, vec2(0.5));
      float vig = smoothstep(0.9, 0.24, d);
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class PostBloomRenderer {
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private horrorPass: ShaderPass | null = null;
  private quality = getQualityPreset().quality;
  private lowQuality = false;
  private pulse = 0;
  private sanityStress = 0;
  private preset: ChapterVisualPreset;
  private motes: AtmosphericDepthController | null = null;
  private lastRenderMs = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
    strength = 0.36,
    radius = 0.45,
    threshold = 0.84,
    preset: ChapterVisualPreset = 'ch1'
  ) {
    this.preset = preset;
    this.quality = getQualityPreset().quality;
    this.lowQuality = this.quality === 'low';
    try {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      // Keep bloom high-threshold & half-res so white interiors/clothing never glow out and GPU stays fast
      const safeStrength = Math.min(0.2, strength);
      const safeRadius = Math.min(0.35, radius);
      const safeThreshold = Math.max(0.95, threshold);
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))),
        safeStrength,
        safeRadius,
        safeThreshold
      );
      bloom.enabled = this.quality === 'high';
      composer.addPass(bloom);
      const horror = new ShaderPass(CinematicHorrorShader);
      composer.addPass(horror);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
      this.horrorPass = horror;
      this.applyPresetUniforms();
      if (typeof window !== 'undefined') {
        window.addEventListener('reuan-quality-changed', this.onQualityChange);
      }
    } catch {
      this.composer = null;
    }
  }

  private onQualityChange = (): void => {
    this.quality = getQualityPreset().quality;
    this.lowQuality = this.quality === 'low';
    if (this.bloomPass) {
      this.bloomPass.enabled = this.quality === 'high';
    }
  };

  public setChapterPreset(preset: ChapterVisualPreset): void {
    this.preset = preset;
    this.applyPresetUniforms();
  }

  private applyPresetUniforms(): void {
    if (!this.horrorPass) return;
    const spec = getChapterGradeSpec(this.preset);
    this.horrorPass.uniforms.uTint.value.set(spec.tint[0], spec.tint[1], spec.tint[2]);
    this.horrorPass.uniforms.uContrast.value = spec.contrast;
    this.horrorPass.uniforms.uSaturation.value = spec.saturation;
  }

  public setHorrorPulse(amount: number): void {
    this.pulse = Math.max(this.pulse, Math.min(1, amount));
  }

  public setSanityStress(stress01: number): void {
    this.sanityStress = Math.max(0, Math.min(1, stress01));
  }

  public resize(w: number, h: number): void {
    this.composer?.setSize(Math.max(1, w), Math.max(1, h));
    this.bloomPass?.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  }

  public render(): void {
    const now = performance.now();
    const dt = this.lastRenderMs > 0 ? Math.min(0.1, (now - this.lastRenderMs) * 0.001) : 0.016;
    this.lastRenderMs = now;

    if (!this.scene.userData.__worldPolished && this.scene.children.length > 0) {
      this.motes = polishWorldScene(this.scene, this.renderer, this.preset, this.quality === 'high');
    }
    if (!this.lowQuality) {
      this.motes?.update(this.camera.position.x, dt);
    }

    if (this.composer && this.quality === 'high') {
      if (this.horrorPass) {
        const spec = getChapterGradeSpec(this.preset);
        this.pulse = Math.max(0, this.pulse - 0.035);
        const stress = Math.max(this.pulse, this.sanityStress * 0.45);
        this.horrorPass.uniforms.uTime.value = now * 0.001;
        this.horrorPass.uniforms.uAbberation.value = 0.0011 + stress * 0.0085;
        this.horrorPass.uniforms.uVignette.value = spec.vignette + stress * 0.26;
        this.horrorPass.uniforms.uSaturation.value = Math.max(0.65, spec.saturation - this.sanityStress * 0.22);
      }
      this.composer.render();
    } else {
      this.pulse = Math.max(0, this.pulse - 0.035);
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('reuan-quality-changed', this.onQualityChange);
    }
    this.motes?.dispose();
    this.motes = null;
    this.composer?.dispose();
    this.composer = null;
  }
}
