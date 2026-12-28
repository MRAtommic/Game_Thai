import * as THREE from 'three';
import { WorldCollider3D } from '../world3d/WorldCollider3D';

const CAM_MODE_KEY = 'reuan_chan_3d_cam_mode';

export interface ControllerMoveInput {
  forward: number;
  strafe: number;
  sprint: boolean;
  crouch: boolean;
  speedMultiplier?: number;
}

/**
 * Unified 360-degree First-Person (1P) and Third-Person Over-the-Shoulder (3P)
 * camera & movement controller with [V] toggle, spring-arm wall collision,
 * pointer lock + drag fallback, and mobile touch look.
 */
export class Dorm3DController {
  public yaw = 0;
  public pitch = -0.05;
  public isFirstPerson = true;

  private camBlend = 0; // 0 = 1P, 1 = 3P
  private shakeAmp = 0;
  private velX = 0;
  private velZ = 0;
  private bobPhase = 0;
  private bobBlend = 0;
  private idleClock = 0;
  private dragLooking = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private lookTouchId: number | null = null;
  private lookRawTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;

  private readonly pivot = new THREE.Vector3();
  private readonly desiredCam = new THREE.Vector3();
  private readonly forwardVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();

  private pointerHintEl = document.getElementById('pointer-lock-hint');
  private btnCamView = document.getElementById('btn-cam-view');
  private touchCamView = document.getElementById('touch-cam-view');
  private touchLookZone = document.getElementById('touch-look-zone');

  constructor(
    private canvas: HTMLCanvasElement,
    private camera: THREE.PerspectiveCamera,
    private collider: WorldCollider3D,
    private signal: AbortSignal,
    private canControlLook: () => boolean,
    private onModeChanged?: (isFirstPerson: boolean) => void
  ) {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(CAM_MODE_KEY) : null;
    this.isFirstPerson = saved !== '3p';
    this.camBlend = this.isFirstPerson ? 0 : 1;
    this.syncModeUi();
    this.bindEvents();
  }

  public togglePerspective(): boolean {
    this.isFirstPerson = !this.isFirstPerson;
    this.camBlend = this.isFirstPerson ? 1 : 0; // smooth transition from previous state
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CAM_MODE_KEY, this.isFirstPerson ? '1p' : '3p');
    }
    this.syncModeUi();
    this.onModeChanged?.(this.isFirstPerson);
    return this.isFirstPerson;
  }

  public setPerspective(is1P: boolean): void {
    this.isFirstPerson = is1P;
    this.camBlend = is1P ? 0 : 1;
    this.syncModeUi();
  }

  public syncModeUi(): void {
    const label = this.isFirstPerson ? 'มุมมอง: 1P' : 'มุมมอง: 3P';
    const short = this.isFirstPerson ? '1P' : '3P';
    const span = this.btnCamView?.querySelector('span');
    if (span) span.textContent = label;
    if (this.btnCamView) this.btnCamView.dataset.mode = short;
    if (this.touchCamView) {
      this.touchCamView.textContent = short;
    }
  }

  public addShake(amount: number): void {
    this.shakeAmp = Math.min(0.18, Math.max(this.shakeAmp, amount));
  }

  public releasePointerLock(): void {
    this.dragLooking = false;
    this.lookTouchId = null;
    this.lookRawTouchId = null;
    if (document.pointerLockElement === this.canvas) {
      try {
        document.exitPointerLock();
      } catch {}
    }
  }

  public updateHintVisibility(isTouchDevice: boolean, blockedByUi: boolean): void {
    if (!this.pointerHintEl) return;
    const locked = document.pointerLockElement === this.canvas;
    const show = !isTouchDevice && !blockedByUi && !locked;
    this.pointerHintEl.classList.toggle('hidden', !show);
  }

  private applyLookDelta(dx: number, dy: number, sensitivity = 0.0022): void {
    this.yaw -= dx * sensitivity;
    const minPitch = this.isFirstPerson ? -1.28 : -0.88;
    const maxPitch = this.isFirstPerson ? 1.28 : 1.08;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sensitivity, minPitch, maxPitch);
  }

  private bindEvents(): void {
    const sig = { signal: this.signal };
    const clearLookState = () => {
      this.dragLooking = false;
      this.lookTouchId = null;
      this.lookRawTouchId = null;
    };

    window.addEventListener('blur', clearLookState, sig);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) clearLookState();
      },
      sig
    );

    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.canControlLook()) return;
        if (e.pointerType === 'touch') {
          if (this.lookTouchId !== null) return;
          e.preventDefault();
          this.lookTouchId = e.pointerId;
          this.lastTouchX = e.clientX;
          this.lastTouchY = e.clientY;
          try {
            this.canvas.setPointerCapture(e.pointerId);
          } catch {}
          return;
        }
        this.dragLooking = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        if (document.pointerLockElement !== this.canvas) {
          try {
            this.canvas.requestPointerLock?.();
          } catch {}
        }
      },
      sig
    );

    this.canvas.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'touch' || this.lookTouchId !== e.pointerId || !this.canControlLook()) return;
        e.preventDefault();
        const dx = e.clientX - this.lastTouchX;
        const dy = e.clientY - this.lastTouchY;
        this.lastTouchX = e.clientX;
        this.lastTouchY = e.clientY;
        this.applyLookDelta(dx, dy, 0.0055);
      },
      sig
    );

    const endCanvasTouch = (e: PointerEvent) => {
      if (this.lookTouchId === e.pointerId) this.lookTouchId = null;
    };
    this.canvas.addEventListener('pointerup', endCanvasTouch, sig);
    this.canvas.addEventListener('pointercancel', endCanvasTouch, sig);
    this.canvas.addEventListener('lostpointercapture', endCanvasTouch, sig);

    window.addEventListener(
      'pointermove',
      (e) => {
        if (this.lookTouchId !== e.pointerId || !this.canControlLook()) return;
        const dx = e.clientX - this.lastTouchX;
        const dy = e.clientY - this.lastTouchY;
        this.lastTouchX = e.clientX;
        this.lastTouchY = e.clientY;
        this.applyLookDelta(dx, dy, 0.0055);
      },
      sig
    );

    window.addEventListener(
      'pointerup',
      (e) => {
        this.dragLooking = false;
        if (this.lookTouchId === e.pointerId) this.lookTouchId = null;
      },
      sig
    );
    window.addEventListener(
      'pointercancel',
      (e) => {
        if (this.lookTouchId === e.pointerId) this.lookTouchId = null;
      },
      sig
    );

    // Raw TouchEvent fallback (bulletproof for iOS Safari & Android in-app WebViews!)
    const startRawTouchLook = (e: TouchEvent) => {
      if (!this.canControlLook() || this.lookTouchId !== null || this.lookRawTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      this.lookRawTouchId = t.identifier;
      this.lastTouchX = t.clientX;
      this.lastTouchY = t.clientY;
    };
    this.canvas.addEventListener('touchstart', startRawTouchLook, { signal: this.signal, passive: true });
    this.touchLookZone?.addEventListener('touchstart', startRawTouchLook, { signal: this.signal, passive: true });
    window.addEventListener(
      'touchmove',
      (e) => {
        if (this.lookRawTouchId === null || this.lookTouchId !== null || !this.canControlLook()) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.lookRawTouchId) {
            e.preventDefault();
            const dx = t.clientX - this.lastTouchX;
            const dy = t.clientY - this.lastTouchY;
            this.lastTouchX = t.clientX;
            this.lastTouchY = t.clientY;
            this.applyLookDelta(dx, dy, 0.0055);
            break;
          }
        }
      },
      { signal: this.signal, passive: false }
    );
    const endRawTouchLook = (e: TouchEvent) => {
      if (this.lookRawTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.lookRawTouchId) {
          this.lookRawTouchId = null;
          break;
        }
      }
    };
    window.addEventListener('touchend', endRawTouchLook, sig);
    window.addEventListener('touchcancel', endRawTouchLook, sig);

    window.addEventListener(
      'mousemove',
      (e) => {
        if (!this.canControlLook()) return;
        if (document.pointerLockElement === this.canvas) {
          this.applyLookDelta(e.movementX, e.movementY, 0.0021);
        } else if (this.dragLooking) {
          const dx = e.clientX - this.lastDragX;
          const dy = e.clientY - this.lastDragY;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          this.applyLookDelta(dx, dy, 0.0034);
        }
      },
      sig
    );

    if (this.touchLookZone) {
      this.touchLookZone.addEventListener(
        'touchmove',
        (e) => {
          if (this.canControlLook()) e.preventDefault();
        },
        { signal: this.signal, passive: false }
      );
      this.touchLookZone.addEventListener(
        'pointerdown',
        (e) => {
          if (!this.canControlLook()) return;
          e.preventDefault();
          e.stopPropagation();
          this.lookTouchId = e.pointerId;
          this.lastTouchX = e.clientX;
          this.lastTouchY = e.clientY;
          try {
            this.touchLookZone?.setPointerCapture(e.pointerId);
          } catch {}
        },
        sig
      );
      this.touchLookZone.addEventListener(
        'pointermove',
        (e) => {
          if (this.lookTouchId !== e.pointerId || !this.canControlLook()) return;
          e.preventDefault();
          e.stopPropagation();
          const dx = e.clientX - this.lastTouchX;
          const dy = e.clientY - this.lastTouchY;
          this.lastTouchX = e.clientX;
          this.lastTouchY = e.clientY;
          this.applyLookDelta(dx, dy, 0.0055);
        },
        sig
      );
      const endTouchLook = (e: PointerEvent) => {
        if (this.lookTouchId === e.pointerId) this.lookTouchId = null;
      };
      this.touchLookZone.addEventListener('pointerup', endTouchLook, sig);
      this.touchLookZone.addEventListener('pointercancel', endTouchLook, sig);
      this.touchLookZone.addEventListener('lostpointercapture', endTouchLook, sig);
    }
  }

  /** Updates player position through 3D collision & stair ramps, then updates 1P/3P camera transform. */
  public step(dt: number, playerPos: THREE.Vector3, input: ControllerMoveInput): boolean {
    this.idleClock += dt;
    const moveLen = Math.hypot(input.forward, input.strafe);
    const hasInput = moveLen > 0.01;

    let targetVx = 0;
    let targetVz = 0;
    if (hasInput) {
      const fNorm = input.forward / moveLen;
      const sNorm = input.strafe / moveLen;
      const analogMag = Math.min(1, moveLen);
      const speed = (input.crouch ? 2.2 : input.sprint ? 5.6 : 3.55) * analogMag * (input.speedMultiplier ?? 1.0);

      // Forward along XZ plane from yaw (camera looks toward -sin(yaw), -cos(yaw))
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      targetVx = (-sinY * fNorm + cosY * sNorm) * speed;
      targetVz = (-cosY * fNorm - sinY * sNorm) * speed;
    }

    // If camera isn't allowed to look (dialogue/modal), drop any stale drag/touch capture
    if (!this.canControlLook()) {
      this.dragLooking = false;
      this.lookTouchId = null;
      this.lookRawTouchId = null;
    }

    // Smooth acceleration & grounded deceleration inertia
    const accelRate = hasInput ? 11.5 : 15.0;
    const alpha = dt > 0 ? 1 - Math.exp(-accelRate * dt) : 1;
    this.velX = THREE.MathUtils.lerp(this.velX, targetVx, alpha);
    this.velZ = THREE.MathUtils.lerp(this.velZ, targetVz, alpha);

    const curSpeed = Math.hypot(this.velX, this.velZ);
    const isMoving = curSpeed > 0.12;
    if (curSpeed > 0.02 && dt > 0) {
      const resolved = this.collider.resolveMove(
        playerPos.x,
        playerPos.y,
        playerPos.z,
        this.velX * dt,
        this.velZ * dt,
        0.34,
        input.crouch ? 1.25 : 1.72
      );
      playerPos.set(resolved.x, resolved.y, resolved.z);
    }

    // Smooth FOV kick when sprinting
    const targetFov = input.sprint && isMoving ? 72.5 : 68.0;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-8 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Smoothly blend between 1P (0) and 3P (1)
    const targetBlend = this.isFirstPerson ? 0 : 1;
    this.camBlend = THREE.MathUtils.lerp(this.camBlend, targetBlend, 1 - Math.exp(-12 * dt));

    // Natural walking head-bob & subtle breathing sway in 1P
    this.bobBlend = THREE.MathUtils.lerp(this.bobBlend, isMoving ? Math.min(1, curSpeed / 3.4) : 0, 1 - Math.exp(-10 * dt));
    if (isMoving) {
      this.bobPhase += dt * (input.sprint ? 11.5 : input.crouch ? 5.8 : 8.2);
    }
    const eyeH = input.crouch ? 1.12 : 1.56;
    const breathY = Math.sin(this.idleClock * 1.7) * 0.007;
    const bobY = Math.sin(this.bobPhase * 2) * 0.032 * this.bobBlend * (1 - this.camBlend);
    const bobSide = Math.cos(this.bobPhase) * 0.018 * this.bobBlend * (1 - this.camBlend);
    this.pivot.set(playerPos.x, playerPos.y + eyeH + breathY + bobY, playerPos.z);

    // Camera forward vector from yaw & pitch
    const cosP = Math.cos(this.pitch);
    this.forwardVec.set(-Math.sin(this.yaw) * cosP, Math.sin(this.pitch), -Math.cos(this.yaw) * cosP).normalize();
    this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    if (this.camBlend < 0.02) {
      this.camera.position.copy(this.pivot).addScaledVector(this.rightVec, bobSide);
      this.lookTarget.copy(this.camera.position).addScaledVector(this.forwardVec, 5.0);
    } else {
      // Over-the-shoulder offset scaled by camBlend
      const armDist = 2.35 * this.camBlend;
      const shoulderR = 0.42 * this.camBlend;
      const shoulderUp = 0.14 * this.camBlend;

      this.desiredCam
        .copy(this.pivot)
        .addScaledVector(this.rightVec, shoulderR)
        .addScaledVector(this.forwardVec, -armDist);
      this.desiredCam.y += shoulderUp;

      const safeCam = this.collider.resolveCameraSpring(this.pivot, this.desiredCam, 0.22);
      this.camera.position.copy(safeCam);

      // Look point ahead of player so crosshair aligns cleanly in 3P too
      this.lookTarget.copy(this.pivot).addScaledVector(this.rightVec, shoulderR * 0.45).addScaledVector(this.forwardVec, 8.0);
    }

    if (this.shakeAmp > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp;
      this.shakeAmp = Math.max(0, this.shakeAmp - dt * 0.42);
    }

    this.camera.lookAt(this.lookTarget);
    return isMoving;
  }
}
