import * as THREE from 'three';
import { drawCharacterCanvas } from '../art/SpriteFactory';
import { drawItemIconDataUrl } from '../art/TextureFactory';
import { SoundEngine } from '../audio/SoundEngine';
import { CLUES, DORM_RULES, FLOOR_NAMES, ITEMS } from '../data/storyData';
import { BaseChapterEngine } from '../game/BaseChapterEngine';
import {
  Ch1MiniGameHost,
  launchCanalLockboxMiniGame,
  launchDormBasketballMiniGame,
  launchKeypadModal,
  openSevenSnacksModal,
  openWinMotoModal,
} from '../game/Chapter1MiniGames';
import { evaluateChapterRank, resetChapterRelations } from '../game/NpcTrustSystem';
import { isDetectiveModeEnabled, isTouchControlViewport, safeStorageGet, safeStorageSet } from '../game/SharedGameUtils';
import {
  buildEndingModalHtml,
  buildMapModalHtml,
  buildNotebookModalHtml,
  buildRulesModalHtml,
  buildSleepModalHtml,
} from '../game/SharedModalBuilders';
import { DialogueLine, FloorIndex, GameFlags, SaveState, TimePeriod, WeatherType } from '../types';
import { IsaanCutsceneId } from '../ui/CutscenePlayer';
import { clearDialogueHistory } from '../ui/DialogueEnhancer';
import { iconLabel, setTouchButtonIcon } from '../ui/HudIcons';
import { renderSharedInventoryBar } from '../ui/InventoryBar';
import { DORM3D_FLOOR_H } from '../world3d/Dorm3DBuilding';
import { Dorm3DWorld } from '../world3d/Dorm3DWorld';
import { Dorm3DController } from './Dorm3DController';

const SAVE_3D_KEY = 'reuan_chan_dorm3d_save_v1';

interface SaveState3D extends SaveState {
  z: number;
  y: number;
  yaw: number;
  pitch: number;
}

const DEFAULT_FLAGS = (): GameFlags => ({
  talkedToUncleIntro: false,
  gotRoom202Key: false,
  checkedMailbox: false,
  mailboxUnlocked: false,
  gotStorageKey: false,
  storageUnlocked: false,
  gaveUncleCoffee: false,
  uncleSecretRevealed: false,
  offeredRedFanta: false,
  sawBathroomGhost: false,
  confrontedTomDay: false,
  confrontedTomNight: false,
  breakerTripped: false,
  breakerFixedCount: 0,
  gotHolyThread: false,
  gotScrewdriver: false,
  room204BoxUnlocked: false,
  checkedRoom304Chair: false,
  gotCctvCard: false,
  gotPrimDiary: false,
  gotVoiceRecorder: false,
  gotTalisman: false,
  unlockedFloor3: false,
  unlockedRoom304: false,
  insideRoom304: false,
  endingReached: null,
});

interface InteractMeta {
  label: string;
  onInteract: () => void;
}

/**
 * Full 360-degree 3D Dormitory Engine supporting [V] First-Person / Third-Person toggle,
 * seamless walk-in rooms, PBR shadows, hinged doors, and creepy 3D Prim ghost AI.
 */
export class Dorm3DEngine extends BaseChapterEngine {
  private world: Dorm3DWorld;
  private controller: Dorm3DController;
  private state: SaveState3D;

  private playerPos = new THREE.Vector3(-4.0, 0, 8.8);
  private isCrouching = false;
  private touchMoveZ: -1 | 0 | 1 = 0;
  private joyForward = 0;
  private joyStrafe = 0;
  private joySprint = false;
  private joyTouchId: number | null = null;
  private joyRawTouchId: number | null = null;
  private stepTimer = 0;
  private weatherTimer = 60;
  private autoSaveTimer = 6;
  private rafStarted = false;

  // Horror & Ghost AI state
  private primPos = new THREE.Vector3(-12.5, DORM3D_FLOOR_H * 2, 1.45);
  private primVisibleTimer = 0;
  private chaseActive = false;
  private chaseTimer = 0;
  private chaseCooldown = 0;
  private darkRuleTimer = 0;
  private shineAtGhostTimer = 0;
  private floor3RuleCooldown = 0;
  private hallwaySightingCooldown = 18;
  private bathStallSlammed = false;

  private activeTargetId: string | null = null;
  private iconUrlCache = new Map<string, string>();
  private onStartChapter2?: () => void;

  private crosshairEl = document.getElementById('crosshair-3d')!;
  private touchLookZone = document.getElementById('touch-look-zone')!;
  private btnCamView = document.getElementById('btn-cam-view')!;
  private touchCamView = document.getElementById('touch-cam-view')!;
  private touchJoystick3d = document.getElementById('touch-joystick-3d')!;
  private touchJoystickKnob = document.getElementById('touch-joystick-knob')!;
  private touchCrouch3d = document.getElementById('touch-crouch-3d')!;
  private pointerLockHint = document.getElementById('pointer-lock-hint')!;
  private scareFlash = document.getElementById('scare-flash')!;
  private touchFlashlightOrigin: HTMLElement | null = null;
  private touchFlashlightNext: ChildNode | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    sharedSound?: SoundEngine,
    onStartChapter2?: () => void,
    onExitToMenu?: () => void
  ) {
    super(sharedSound ?? new SoundEngine(), onExitToMenu);
    this.onStartChapter2 = onStartChapter2;
    this.world = new Dorm3DWorld(canvas);
    this.state = this.createNewState();

    this.controller = new Dorm3DController(
      canvas,
      this.world.camera,
      this.world.collider,
      this.ac.signal,
      () => this.running && !this.paused && !this.modalOpen && this.activeDialogue.length === 0 && !this.cutscene.isPlaying(),
      (is1P) => {
        this.sound.playUIClick();
        this.showToast(is1P ? 'มุมมองบุคคลที่ 1 (1P)' : 'มุมมองบุคคลที่ 3 ข้ามไหล่ (3P)');
      }
    );

    this.world.onThunder(() => {
      this.sound.playThunder();
      const fl = this.getCurrentFloor();
      if (fl >= 1 && Math.random() < 0.38 && !this.state.flags.breakerTripped) {
        this.state.flags.breakerTripped = true;
        this.showToast('ฟ้าผ่าจนคัตเอาต์ชั้น 1 ตัด! ไฟทางเดินดับทั้งตึก รีบเปิดไฟฉาย [F]', true);
      }
      if (fl >= 2 && Math.random() < 0.45 && !this.chaseActive) {
        this.spawnPrimStalk(fl, this.playerPos.x > 0 ? -11.5 : 8.5, 2.6);
      }
    });

    this.bindInputs();
  }

  private createNewState(): SaveState3D {
    return {
      version: 1,
      gameMinutes: 17 * 60 + 25,
      day: 1,
      weather: 'windy',
      floor: 0,
      x: -4.0,
      y: 0,
      z: 8.8,
      yaw: 0.25,
      pitch: -0.04,
      sanity: 100,
      flashlightOn: false,
      inventory: ['inhaler'],
      clues: [],
      flags: DEFAULT_FLAGS(),
    };
  }

  public startNewGame(): void {
    resetChapterRelations('ch1');
    clearDialogueHistory();
    this.sound.init();
    this.sound.playUIClick();
    this.state = this.createNewState();
    this.playerPos.set(this.state.x, this.state.y, this.state.z);
    this.controller.yaw = this.state.yaw;
    this.controller.pitch = this.state.pitch;
    this.chaseActive = false;
    this.primVisibleTimer = 0;
    this.saveGame();
    this.beginPlay();
    this.startDialogue([
      {
        speaker: 'ต้น',
        role: 'นักศึกษาปี 2 (โหมด 3D 360°)',
        portrait: 'player',
        text: 'ซอยลึกเอาเรื่องแฮะ... แต่หอเรือนจันทร์ค่าเช่าถูกกว่าที่อื่นเกือบครึ่ง เดินเข้าไปคุยกับลุงยามตรงป้อมหน้าหอก่อนดีกว่า',
      },
      {
        speaker: 'คำแนะนำการเล่น 3D',
        role: 'ระบบควบคุม',
        portrait: 'narrator',
        text: 'คลิกที่ฉากเพื่อหมุนกล้อง 360° • กด [W A S D] เดิน • กด [V] สลับมุมมอง 1P / 3P ได้ตลอดเวลา • กด [E] เปิดประตู/สำรวจ • กด [F] เปิดไฟฉาย',
      },
    ]);
  }

  public continueGame(): void {
    this.sound.init();
    this.sound.playUIClick();
    const raw = safeStorageGet(localStorage, SAVE_3D_KEY);
    if (!raw) {
      this.startNewGame();
      return;
    }
    try {
      const parsed = JSON.parse(raw) as SaveState3D;
      this.state = {
        ...this.createNewState(),
        ...parsed,
        flags: { ...DEFAULT_FLAGS(), ...(parsed.flags || {}) },
      };
    } catch {
      this.state = this.createNewState();
    }
    this.playerPos.set(this.state.x, this.state.y ?? 0, this.state.z ?? 8.8);
    this.controller.yaw = this.state.yaw ?? 0;
    this.controller.pitch = this.state.pitch ?? -0.04;
    this.chaseActive = false;
    this.primVisibleTimer = 0;
    this.beginPlay();
    this.showToast('โหลดข้อมูลโหมด 3D ล่าสุดเรียบร้อย');
  }

  private syncMobileControls3d(isTouch: boolean): void {
    this.mobileControls.classList.toggle('hidden', !isTouch);
    this.touchLookZone.classList.toggle('hidden', !isTouch);
    this.touchJoystick3d.classList.toggle('hidden', !isTouch);
    this.touchFlashlight.classList.toggle('hidden', !isTouch);
    this.touchCrouch3d.classList.toggle('hidden', !isTouch);
    this.touchCamView.classList.add('hidden');
    this.touchUp.classList.add('hidden');
    this.touchDown.classList.add('hidden');
    this.touchSprint.classList.add('hidden');

    if (isTouch) {
      const rightUtilityRow = this.touchCrouch3d.parentElement;
      if (rightUtilityRow && this.touchFlashlight.parentElement !== rightUtilityRow) {
        if (!this.touchFlashlightOrigin) {
          this.touchFlashlightOrigin = this.touchFlashlight.parentElement;
          this.touchFlashlightNext = this.touchFlashlight.nextSibling;
        }
        rightUtilityRow.insertBefore(this.touchFlashlight, this.touchCrouch3d);
      }
      setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, this.state.flashlightOn);
      this.touchCrouch3d.classList.toggle('active', this.isCrouching);
    }
  }

  private resetJoystick3d(): void {
    this.joyTouchId = null;
    this.joyRawTouchId = null;
    this.joyForward = 0;
    this.joyStrafe = 0;
    this.joySprint = false;
    this.touchMoveDir = 0;
    this.touchMoveZ = 0;
    this.touchJoystick3d.classList.remove('is-sprinting');
    this.touchJoystickKnob.style.transform = 'translate(0px, 0px)';
  }

  private beginPlay(): void {
    this.sound.stopRegionalBgm();
    this.paused = false;
    this.endingModalActive = false;
    document.body.classList.add('mode-3d');
    document.documentElement.classList.remove('resuming');
    document.getElementById('title-screen')?.classList.add('hidden');
    this.hudTop.classList.remove('hidden');
    this.invBar.classList.remove('hidden');
    this.crosshairEl.classList.remove('hidden');
    this.btnCamView.classList.remove('hidden');
    document.getElementById('btn-zoom')?.classList.add('hidden');

    this.controller.syncModeUi();
    this.mobileControls.classList.remove('overlay-paused');
    this.interactPrompt.classList.remove('overlay-paused');
    this.invBar.classList.remove('overlay-paused');
    this.syncMobileControls3d(isTouchControlViewport());

    this.running = true;
    this.lastTime = performance.now();
    this.renderInventory();
    this.updateHUD();
    if (!this.rafStarted) {
      this.rafStarted = true;
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  }

  public destroy(): void {
    this.controller.releasePointerLock();
    this.sound.stopChapterAudio();
    this.resetJoystick3d();
    document.body.classList.remove('mode-3d');
    if (this.touchFlashlightOrigin && this.touchFlashlight.parentElement !== this.touchFlashlightOrigin) {
      this.touchFlashlightOrigin.insertBefore(this.touchFlashlight, this.touchFlashlightNext);
    }
    this.cleanupEngineBase();
    this.resetTouchControlsVisibility();
    this.mobileControls.classList.remove('overlay-paused');
    this.interactPrompt.classList.remove('overlay-paused');
    this.invBar.classList.remove('overlay-paused');
    this.crosshairEl.classList.add('hidden');
    this.touchLookZone.classList.add('hidden');
    this.touchJoystick3d.classList.add('hidden');
    this.touchCrouch3d.classList.add('hidden');
    this.touchCrouch3d.classList.remove('active');
    this.touchInteract.classList.remove('has-target');
    this.btnCamView.classList.add('hidden');
    this.touchCamView.classList.add('hidden');
    this.pointerLockHint.classList.add('hidden');
    document.getElementById('btn-zoom')?.classList.remove('hidden');
    this.touchUp.textContent = '▲ ขึ้น';
    this.touchDown.textContent = '▼ ลง';
    this.world.dispose();
  }

  public saveGame(silent = true): void {
    this.state.x = Number(this.playerPos.x.toFixed(2));
    this.state.y = Number(this.playerPos.y.toFixed(2));
    this.state.z = Number(this.playerPos.z.toFixed(2));
    this.state.floor = this.getCurrentFloor() as FloorIndex;
    this.state.yaw = Number(this.controller.yaw.toFixed(3));
    this.state.pitch = Number(this.controller.pitch.toFixed(3));
    safeStorageSet(localStorage, SAVE_3D_KEY, JSON.stringify(this.state));
    if (!silent) this.showToast('บันทึกความคืบหน้าโหมด 3D แล้ว');
  }

  private getCurrentFloor(): number {
    return Math.min(4, Math.max(0, Math.floor((this.playerPos.y + 0.6) / DORM3D_FLOOR_H)));
  }

  private getCurrentRoomLabel(): string {
    const fl = this.getCurrentFloor();
    const x = this.playerPos.x;
    const z = this.playerPos.z;
    if (fl === 4) return 'ดาดฟ้าหอพักเรือนจันทร์ (ชั้นบนสุด)';
    if (z <= 0.2 && z >= -5.5) {
      if (fl === 1 && x >= 0.4 && x <= 5.6) return 'ภายในห้องเก็บของ (ชั้น 1)';
      if (fl === 2 && x >= -12.9 && x <= -6.5) return 'ภายในห้อง 202 (ห้องพักของคุณ)';
      if (fl === 2 && x >= -5.9 && x <= 0.5) return 'ภายในห้องน้ำรวม (ชั้น 2)';
      if (fl === 2 && x >= 1.7 && x <= 8.3) return 'ภายในห้อง 204 (ห้องพี่ต้อม)';
      if (fl === 3 && x >= 0.9 && x <= 7.1) return 'ภายในห้อง 304 (จุดเกิดเหตุ)';
    }
    if (fl === 0 && z > 3.2) return 'ลานหน้าหอพักเรือนจันทร์ & ซอย 9';
    return FLOOR_NAMES[Math.min(3, fl) as FloorIndex];
  }

  private bindInputs(): void {
    this.registerQuickSave(() => this.saveGame(false));
    const sig = { signal: this.ac.signal };

    const handleResize = () => {
      this.world.resize();
      this.syncMobileControls3d(isTouchControlViewport());
      this.renderInventory();
    };
    window.addEventListener('resize', handleResize, sig);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 120), sig);
    window.visualViewport?.addEventListener('resize', handleResize, sig);
    window.addEventListener('reuan-touch-controls-changed', handleResize, sig);
    window.addEventListener('blur', () => {
      this.codes.clear();
      this.resetJoystick3d();
    }, sig);

    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.running) return;
        this.codes.add(e.code);
        if (e.repeat) return;

        if (this.modalOpen) {
          if (e.code === 'Escape') this.closeModal();
          return;
        }
        if (this.activeDialogue.length > 0) {
          if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
            e.preventDefault();
            this.advanceDialogue();
          }
          return;
        }
        if (this.cutscene.isPlaying()) return;

        if (e.code === 'KeyV') {
          e.preventDefault();
          this.controller.togglePerspective();
        } else if (e.code === 'KeyC') {
          this.isCrouching = !this.isCrouching;
          this.touchCrouch3d.classList.toggle('active', this.isCrouching);
        } else if (e.code === 'KeyF') {
          this.toggleFlashlight();
        } else if (e.code === 'KeyE' || e.code === 'Space') {
          e.preventDefault();
          this.tryInteract();
        } else if (e.code === 'KeyR') {
          this.openRulesModal();
        } else if (e.code === 'KeyN') {
          this.openNotebookModal();
        } else if (e.code === 'KeyM') {
          this.openMapModal();
        } else if (e.code.startsWith('Digit')) {
          const idx = Number(e.code.replace('Digit', '')) - 1;
          if (idx >= 0 && idx < 9 && this.state.inventory[idx]) {
            this.useInventoryItem(this.state.inventory[idx]);
          }
        }
      },
      sig
    );

    window.addEventListener('keyup', (e) => {
      this.codes.delete(e.code);
    }, sig);

    const blurActive = () => (document.activeElement as HTMLElement | null)?.blur();
    this.btnCamView.addEventListener('click', () => {
      blurActive();
      this.controller.togglePerspective();
    }, sig);
    this.touchCamView.addEventListener('click', () => {
      this.sound.init();
      this.controller.togglePerspective();
    }, sig);
    this.btnFlashlight.addEventListener('click', () => {
      blurActive();
      this.toggleFlashlight();
    }, sig);
    this.btnRules.addEventListener('click', () => {
      blurActive();
      this.openRulesModal();
    }, sig);
    this.btnNotebook.addEventListener('click', () => {
      blurActive();
      this.openNotebookModal();
    }, sig);
    this.btnMap.addEventListener('click', () => {
      blurActive();
      this.openMapModal();
    }, sig);
    this.btnSound.addEventListener('click', () => {
      blurActive();
      this.sound.init();
      const next = !this.sound.isMuted();
      this.sound.setMuted(next);
      const label = this.btnSound.querySelector('span');
      if (label) label.textContent = next ? 'เสียง: ปิด' : 'เสียง: เปิด';
      this.btnSound.classList.toggle('muted', next);
    }, sig);

    this.dialogueBox.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.choice-btn')) return;
      this.advanceDialogue();
    }, sig);
    this.modalClose.addEventListener('click', () => this.closeModal(), sig);
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.closeModal();
    }, sig);

    // Touch D-Pad (Left/Right = Strafe, Up/Down = Forward/Back in 3D)
    const bindHold = (el: HTMLElement, onStart: () => void, onEnd: () => void) => {
      let pid: number | null = null;
      el.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        this.sound.init();
        pid = ev.pointerId;
        onStart();
        el.classList.add('pressed');
        try { el.setPointerCapture(ev.pointerId); } catch {}
      }, sig);
      const finish = (ev: PointerEvent) => {
        if (pid !== null && ev.pointerId !== pid) return;
        pid = null;
        onEnd();
        el.classList.remove('pressed');
      };
      el.addEventListener('pointerup', finish, sig);
      el.addEventListener('pointercancel', finish, sig);
    };
    bindHold(this.touchLeft, () => { this.touchMoveDir = -1; }, () => { if (this.touchMoveDir === -1) this.touchMoveDir = 0; });
    bindHold(this.touchRight, () => { this.touchMoveDir = 1; }, () => { if (this.touchMoveDir === 1) this.touchMoveDir = 0; });
    bindHold(this.touchUp, () => { this.touchMoveZ = 1; }, () => { if (this.touchMoveZ === 1) this.touchMoveZ = 0; });
    bindHold(this.touchDown, () => { this.touchMoveZ = -1; }, () => { if (this.touchMoveZ === -1) this.touchMoveZ = 0; });

    this.touchInteract.addEventListener('click', () => {
      this.sound.init();
      if (this.activeDialogue.length > 0) this.advanceDialogue();
      else this.tryInteract();
    }, sig);
    this.interactPrompt.addEventListener('click', () => {
      this.sound.init();
      if (this.activeDialogue.length === 0 && !this.modalOpen) this.tryInteract();
    }, sig);
    this.touchFlashlight.addEventListener('click', () => {
      this.sound.init();
      this.toggleFlashlight();
    }, sig);
    this.touchCrouch3d.addEventListener('click', () => {
      this.sound.init();
      this.isCrouching = !this.isCrouching;
      this.touchCrouch3d.classList.toggle('active', this.isCrouching);
    }, sig);
    this.touchSprint.addEventListener('click', () => {
      this.sound.init();
      this.isSprintingTouch = !this.isSprintingTouch;
      setTouchButtonIcon(this.touchSprint, 'sprint', 'วิ่ง', this.isSprintingTouch);
    }, sig);

    // 3D Virtual Analog Joystick (Bottom-Left): 360 walk + auto-sprint at outer rim
    const updateJoystick = (clientX: number, clientY: number) => {
      const rect = this.touchJoystick3d.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(24, rect.width * 0.42);
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, dist);
      const ang = Math.atan2(dy, dx);
      const kx = Math.cos(ang) * clamped;
      const ky = Math.sin(ang) * clamped;
      this.touchJoystickKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;

      const norm = dist / maxR;
      if (norm < 0.14) {
        this.joyForward = 0;
        this.joyStrafe = 0;
        this.joySprint = false;
        this.touchJoystick3d.classList.remove('is-sprinting');
      } else {
        this.joyStrafe = kx / maxR;
        this.joyForward = -(ky / maxR);
        this.joySprint = norm >= 0.78;
        this.touchJoystick3d.classList.toggle('is-sprinting', this.joySprint);
      }
    };
    this.touchJoystick3d.addEventListener(
      'touchstart',
      (ev) => {
        if (this.joyTouchId !== null || this.joyRawTouchId !== null) return;
        const t = ev.changedTouches[0];
        if (!t) return;
        ev.preventDefault();
        ev.stopPropagation();
        this.sound.init();
        this.joyRawTouchId = t.identifier;
        updateJoystick(t.clientX, t.clientY);
      },
      { signal: this.ac.signal, passive: false }
    );
    window.addEventListener(
      'touchmove',
      (ev) => {
        if (this.joyRawTouchId === null || this.joyTouchId !== null) return;
        for (let i = 0; i < ev.changedTouches.length; i++) {
          const t = ev.changedTouches[i];
          if (t.identifier === this.joyRawTouchId) {
            ev.preventDefault();
            updateJoystick(t.clientX, t.clientY);
            break;
          }
        }
      },
      { signal: this.ac.signal, passive: false }
    );
    const endRawJoy = (ev: TouchEvent) => {
      if (this.joyRawTouchId === null) return;
      for (let i = 0; i < ev.changedTouches.length; i++) {
        if (ev.changedTouches[i].identifier === this.joyRawTouchId) {
          this.resetJoystick3d();
          break;
        }
      }
    };
    window.addEventListener('touchend', endRawJoy, sig);
    window.addEventListener('touchcancel', endRawJoy, sig);

    this.touchJoystick3d.addEventListener(
      'pointerdown',
      (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.sound.init();
        this.joyRawTouchId = null;
        this.joyTouchId = ev.pointerId;
        updateJoystick(ev.clientX, ev.clientY);
        try {
          this.touchJoystick3d.setPointerCapture(ev.pointerId);
        } catch {}
      },
      sig
    );
    window.addEventListener(
      'pointermove',
      (ev) => {
        if (this.joyTouchId !== ev.pointerId) return;
        ev.preventDefault();
        updateJoystick(ev.clientX, ev.clientY);
      },
      sig
    );
    const endJoy = (ev: PointerEvent) => {
      if (this.joyTouchId !== ev.pointerId) return;
      this.resetJoystick3d();
    };
    window.addEventListener('pointerup', endJoy, sig);
    window.addEventListener('pointercancel', endJoy, sig);
    this.touchJoystick3d.addEventListener('lostpointercapture', endJoy, sig);
  }

  private toggleFlashlight(): void {
    this.sound.init();
    this.sound.playSwitchClick();
    this.state.flashlightOn = !this.state.flashlightOn;
    this.btnFlashlight.classList.toggle('active', this.state.flashlightOn);
    setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, this.state.flashlightOn);
  }

  private getInteractMeta(id: string): InteractMeta | null {
    const f = this.state.flags;
    const period = this.world.getTimePeriod(this.state.gameMinutes);

    switch (id) {
      case 'uncle_chai':
        return { label: 'คุยกับลุงชัย (ยาม)', onInteract: () => this.interactUncle() };
      case 'dorm_sign':
        return {
          label: 'ดูป้ายหน้าหอพัก',
          onInteract: () => this.showToast('ป้ายไม้เก่า "หอพักเรือนจันทร์ ซอย 9" สีซีดจางจนแทบมองไม่ออกในความมืด'),
        };
      case 'spirit_house':
        return {
          label: this.state.inventory.includes('incense_soda') ? 'วางธูปกับน้ำแดงที่ศาลพระภูมิ' : 'ยกมือไหว้ศาลพระภูมิ',
          onInteract: () => this.interactSpiritHouse(),
        };
      case 'clothesline':
        return {
          label: 'ดูชุดนักศึกษาบนราวตากผ้า',
          onInteract: () => {
            if (period === 'night') {
              this.startGhostChase('เสื้อนักศึกษาเย็นเฉียบและเปียกโชก... เงาบางอย่างโผล่ออกมาจากมุมมืดแล้ว!', 11.5, 0, 2.2);
            } else {
              this.showToast('ชุดนักศึกษาเก่าตัวหนึ่งแขวนค้างอยู่ ลุงยามน่าจะไม่มีใครกล้าเก็บ');
            }
          },
        };
      case 'parking_shed':
        return { label: 'สำรวจโรงจอดรถและมอเตอร์ไซค์', onInteract: () => this.interactParkingShed() };
      case 'win_moto_stand':
        return {
          label: 'เรียกวินมอไซค์ซอย 9 (พี่เบิร์ด) & ถามพยาน',
          onInteract: () => this.interactWinMoto(),
        };
      case 'bus_stop':
        return {
          label: 'ดูป้ายรถเมล์ซอย 9',
          onInteract: () => this.showToast('ป้ายรถเมล์สาย 8 และ 29 — บนเสามีรอยใบประกาศตามหา "น้องพริม ห้อง 304" หลุดลอกอยู่'),
        };
      case 'noodle_cart':
        return {
          label: 'กินบะหมี่เกี๊ยวหมูแดงซอย 9',
          onInteract: () => {
            this.adjustSanity(18);
            this.showToast('กินบะหมี่เกี๊ยวหมูแดงร้อนๆ น้ำซุปกระดูกหมูช่วยฟื้นสติได้มาก (+18 Sanity)');
          },
        };
      case 'market_vendor':
        return { label: 'คุยกับป้ากิม (แผงกับข้าวตลาดซอย 9)', onInteract: () => this.interactMarketVendor() };
      case 'soi9_kiosk':
        return { label: 'ร้าน 24-Seven ปากซอย 9 (ซื้อเสบียง & ถามพยาน)', onInteract: () => this.interactSoi9Kiosk() };
      case 'isaan_shop':
        return { label: 'คุยกับเจ๊ภา & ลูกค้าร้านลาบ-ส้มตำ แซ่บซอย 9', onInteract: () => this.interactIsaanShop() };
      case 'delinquent_gang':
        return { label: 'ถามแก๊งวัยรุ่นสูบบุหรี่หน้าบ้านร้าง', onInteract: () => this.interactDelinquentGang() };
      case 'abandoned_house':
        return { label: 'สำรวจรั้วบ้านร้างท้ายซอย 9', onInteract: () => this.interactAbandonedHouse() };
      case 'police_kiosk':
        return { label: 'ติดต่อตำรวจสายตรวจ 191 (ป้อมตำรวจซอย 9)', onInteract: () => this.interactPoliceKiosk() };
      case 'canal_bridge':
        return {
          label: this.state.clues.includes('canal_evidence') ? 'มองคลองซอย 9' : 'งมกล่องเหล็กใต้น้ำสะพานข้ามคลอง',
          onInteract: () => this.interactCanalBridge(),
        };
      case 'basketball_court':
        return { label: 'เล่นชู้ตบาสคลายเครียดกับรุ่นพี่หลังหอ', onInteract: () => this.interactBasketballCourt() };
      case 'laundry_shop':
        return { label: 'คุยกับป้าแมว (ร้านซักรีด 24 ชม.)', onInteract: () => this.interactLaundryShop() };
      case 'generator_shed':
        return { label: 'คุยกับช่างตง & เช็กห้องเครื่องปั่นไฟ', onInteract: () => this.interactGeneratorShed() };
      case 'notice_board':
        return { label: 'อ่านบอร์ดประกาศหอพัก', onInteract: () => this.interactNoticeBoard() };
      case 'mailboxes':
        return {
          label: f.mailboxUnlocked ? 'ดูตู้จดหมาย 304' : 'ไขรหัสตู้จดหมาย 304',
          onInteract: () => this.interactMailbox(),
        };
      case 'storage_door':
        return {
          label: this.world.isDoorOpen('storage') ? 'ปิดประตูห้องเก็บของ' : f.storageUnlocked ? 'เปิดประตูห้องเก็บของ' : 'ไขประตูห้องเก็บของ',
          onInteract: () => this.interactStorageDoor(),
        };
      case 'storage_crate':
        return { label: 'ค้นลังแฟ้มเวรยาม & เอกสารเก่า', onInteract: () => this.interactStorageCrate() };
      case 'storage_shelf':
        return { label: 'หยิบอุปกรณ์ช่างบนชั้นวางของ', onInteract: () => this.collectStorageSupplies() };
      case 'breaker_panel':
        return {
          label: f.breakerTripped ? 'สับคัตเอาต์ไฟขึ้น' : 'เช็กตู้คัตเอาต์',
          onInteract: () => {
            this.sound.playSwitchClick();
            if (f.breakerTripped) {
              f.breakerTripped = false;
              f.breakerFixedCount++;
              this.darkRuleTimer = 0;
              this.showToast('ไฟทางเดินทั้งตึกติดกลับมาแล้ว');
              this.saveGame();
            } else {
              this.showToast('ตู้คัตเอาต์เก่า สายไฟพันเทปดำเต็มไปหมด');
            }
          },
        };
      case 'room_202':
        return {
          label: this.world.isDoorOpen('room202') ? 'ปิดประตูห้อง 202' : 'เปิดประตูห้อง 202',
          onInteract: () => this.interactRoom202Door(),
        };
      case 'r202_desk':
        return { label: 'ดูโต๊ะอ่านหนังสือ & ใบกฎหอพัก', onInteract: () => this.openRulesModal() };
      case 'r202_bed':
        return { label: 'พักผ่อนบนเตียง / นอนรอเวลา / เซฟเกม', onInteract: () => this.openSleepModal() };
      case 'bathroom_2':
        return {
          label: this.world.isDoorOpen('bathroom2') ? 'ปิดประตูห้องน้ำรวม' : 'เปิดประตูห้องน้ำรวม',
          onInteract: () => {
            this.sound.playDoorCreak();
            this.world.toggleDoor('bathroom2');
          },
        };
      case 'bath_mirror':
        return { label: 'ส่องกระจกอ่างล้างหน้า', onInteract: () => this.interactBathMirror() };
      case 'bath_drain':
        return { label: 'ก้มดูท่อระบายน้ำ', onInteract: () => this.interactBathDrain() };
      case 'bath_stalls':
        return {
          label: 'เช็กห้องน้ำด้านใน',
          onInteract: () => {
            if (period === 'night') {
              this.bathStallSlammed = !this.bathStallSlammed;
              this.triggerScare(8, 'ประตูห้องน้ำด้านในกระแทกเสียงดังสนั่น!', 2, -0.5, -2.2);
            } else {
              this.showToast('ห้องน้ำว่างเปล่า มีเพียงกลิ่นอับชื้นและน้ำหยด');
            }
          },
        };
      case 'room_204':
        return {
          label: this.world.isDoorOpen('room204') ? 'ปิดประตูห้อง 204' : period === 'night' ? 'เปิดประตูย่องเข้าห้อง 204' : 'คุยกับพี่ต้อม (ห้อง 204)',
          onInteract: () => this.interactRoom204(),
        };
      case 'r204_desk':
        return {
          label: 'สำรวจโต๊ะทำงานของพี่ต้อม',
          onInteract: () => {
            this.startDialogue([
              {
                speaker: 'โต๊ะทำงานห้อง 204',
                role: 'ภายในห้องพี่ต้อม',
                portrait: 'narrator',
                text: 'บนโต๊ะมีสมุดบัญชีชมรมถูกขีดฆ่าเต็มไปหมด และมีกระดาษโพสต์อิทแปะไว้: "กันลืมรหัสกล่องเหล็กใต้เตียง (3 หลัก): เวลาที่นัดไว้(กี่ทุ่ม 1 หลัก) + วันที่คืนนั้น(2 หลัก)"',
              },
            ]);
          },
        };
      case 'r204_box':
        return {
          label: f.room204BoxUnlocked ? 'ดูกล่องเหล็กใต้เตียงพี่ต้อม' : 'ไขรหัสกล่องเหล็กใต้เตียง (3 หลัก)',
          onInteract: () => this.collectTomRecorder(),
        };
      case 'floor3_chain_gate':
        return {
          label: this.state.inventory.includes('wire_cutter') ? 'ใช้คีมตัดโซ่ขึ้นชั้น 3' : 'ตรวจดูโซ่กั้นบันไดชั้น 3',
          onInteract: () => this.cutFloor3Chain(),
        };
      case 'f3_evidence':
        return {
          label: 'ก้มดูรอยขูดบนพื้นชั้น 3',
          onInteract: () => {
            this.triggerScare(10, 'พื้นปูนมีรอยขูดเป็นทางยาวลากเข้าไปในห้อง 304...', 3, 2.0, 1.45);
          },
        };
      case 'floor3_rooftop_door':
        return {
          label: 'เปิดประตูเหล็กขึ้นดาดฟ้า',
          onInteract: () => {
            this.sound.playDoorCreak();
            this.playerPos.set(-11.2, DORM3D_FLOOR_H * 4, -0.8);
            this.updateHUD();
            this.showToast('ขึ้นมาถึงดาดฟ้าหอพักเรือนจันทร์แล้ว');
          },
        };
      case 'roof_exit':
        return {
          label: 'เปิดประตูลงไปชั้น 3',
          onInteract: () => {
            this.sound.playDoorCreak();
            this.playerPos.set(-11.2, DORM3D_FLOOR_H * 3, 1.2);
            this.updateHUD();
          },
        };
      case 'roof_tank':
        return {
          label: 'สำรวจหลังแท็งก์น้ำบนดาดฟ้า',
          onInteract: () => {
            f.checkedRooftop = true;
            this.addClue('rooftop_twist');
            this.startDialogue([
              {
                speaker: 'มือถือบันทึกเสียงหลังแท็งก์น้ำ',
                role: 'ความจริงบนดาดฟ้า',
                portrait: 'narrator',
                text: 'พบเสียงบันทึกของลุงชัย: คืนนั้นพี่ต้อมผลักพริมแล้วหนี แต่ "เสี่ยวิรัช (เจ้าของหอ)" ขึ้นมาฆ่าปิดปากพริมซ้ำและขู่ลุงชัยให้ปิดตายชั้น 3!',
              },
            ]);
            this.saveGame();
          },
        };
      case 'roof_edge':
        return {
          label: 'มองวิวซอย 9 ยามค่ำคืน',
          onInteract: () => {
            this.adjustSanity(15);
            this.showToast('ลมเย็นบนดาดฟ้าช่วยให้ตั้งสติได้ (+15 Sanity)');
          },
        };
      case 'room_304':
        return {
          label: this.world.isDoorOpen('room304') ? 'ปิดประตูห้อง 304' : f.unlockedRoom304 ? 'เปิดประตูห้อง 304' : 'สำรวจประตูห้อง 304',
          onInteract: () => this.interactRoom304Door(),
        };
      case 'r304_chair':
        return { label: 'ตรวจดูเก้าอี้ล้มและรอยครูด', onInteract: () => this.inspectRoom304Chair() };
      case 'r304_books':
        return { label: 'ค้นกองแฟ้ม & SD Card กล้องชั้น 3', onInteract: () => this.collectRoom304BooksAndCard() };
      case 'r304_diary':
        return { label: 'หยิบสมุดบันทึกสีแดงบนโต๊ะเครื่องแป้ง', onInteract: () => this.collectPrimDiaryAndConclude() };
      default:
        return null;
    }
  }

  private tryInteract(): void {
    if (!this.activeTargetId) return;
    const meta = this.getInteractMeta(this.activeTargetId);
    meta?.onInteract();
  }

  private interactUncle(): void {
    const f = this.state.flags;
    const period = this.world.getTimePeriod(this.state.gameMinutes);
    if (!f.talkedToUncleIntro) {
      f.talkedToUncleIntro = true;
      f.gotRoom202Key = true;
      this.addItem('room202_key');
      this.addClue('rumor_prim');
      this.startDialogue([
        {
          speaker: 'ลุงชัย (ยาม)',
          role: 'ป้อมยามหน้าหอ',
          portrait: 'uncle',
          text: 'อ้าว นักศึกษาใหม่ห้อง 202 ใช่ไหม? เอ้า กุญแจห้อง... อยู่ชั้น 2 เดินขึ้นบันไดฝั่งขวาไปได้เลย',
        },
        {
          speaker: 'ลุงชัย (ยาม)',
          role: 'ป้อมยามหน้าหอ',
          portrait: 'uncle',
          text: 'อ้อ จำไว้อย่างหนึ่งนะ: ชั้น 3 ปิดตายไว้ ห้ามขึ้นไปเด็ดขาด โดยเฉพาะหลังสามทุ่ม! กฎหอพักติดอยู่ตรงบอร์ดชั้น 1 กับโต๊ะในห้อง 202 ไปอ่านให้ดีล่ะ',
        },
      ]);
      this.saveGame();
      return;
    }

    if (period === 'night' && this.state.inventory.includes('canned_coffee') && !f.gaveUncleCoffee) {
      f.gaveUncleCoffee = true;
      f.uncleSecretRevealed = true;
      f.gotTalisman = true;
      this.removeItem('canned_coffee');
      this.addItem('talisman');
      this.addClue('uncle_witness');
      this.startDialogue([
        {
          speaker: 'ลุงชัย (ยาม)',
          role: 'ป้อมยามกลางดึก',
          portrait: 'uncle',
          text: 'ขอบใจมากไอ้หนู... จริงๆ ลุงปิดบังไม่ได้หรอก คืน 14 ต.ค. ปีก่อน ลุงเห็นไอ้ต้อมห้อง 204 วิ่งหน้าซีดลงมาจากชั้น 3 ก่อนจะเจอศพน้องพริมห้อง 304',
        },
        {
          speaker: 'ลุงชัย (ยาม)',
          role: 'ป้อมยามกลางดึก',
          portrait: 'uncle',
          text: 'เอ้า เอาผ้ายันต์เก่าของลุงพกติดตัวไว้ เผื่อจำเป็นต้องขึ้นไปข้างบน... จะได้กันตัวไว้ได้บ้าง',
        },
      ]);
      this.saveGame();
      return;
    }

    this.showToast('ลุงชัย: "มีอะไรก็ดูในสมุดเบาะแส [N] หรือแผนผัง [M] ได้นะไอ้หนู ถ้าค่ำๆ มีกาแฟติดมือมาฝากลุงบ้างก็ดี"');
  }

  private interactSpiritHouse(): void {
    const f = this.state.flags;
    if (this.state.inventory.includes('incense_soda')) {
      f.offeredRedFanta = true;
      f.gotHolyThread = true;
      this.removeItem('incense_soda');
      this.addItem('holy_thread');
      this.adjustSanity(25);
      this.startDialogue([
        {
          speaker: 'ต้น',
          role: 'หน้าศาลพระภูมิ',
          portrait: 'player',
          text: 'ขอถวายธูปกับน้ำแดงครับเจ้าที่เจ้าทาง... เอ๊ะ ตรงฐานศาลมีสายสิญจน์วางอยู่ ขออนุญาตพกติดตัวไว้นะครับ (+25 Sanity)',
        },
      ]);
      this.saveGame();
      return;
    }
    this.adjustSanity(12);
    this.showToast('ยกมือไหว้ศาลพระภูมิ กลิ่นควันธูปช่วยให้ใจเย็นลง (+12 Sanity)');
  }

  private interactParkingShed(): void {
    if (!this.state.clues.includes('parking_clue')) {
      this.addClue('parking_clue');
      this.startDialogue([
        {
          speaker: 'ใบเสร็จ 24-Seven ในตะกร้ามอเตอร์ไซค์',
          role: 'โรงจอดรถข้างหอ',
          portrait: 'narrator',
          text: 'สลิปลงวันที่ 14 ต.ค. เวลา 21:15 น. ซื้อน้ำดื่มกับเทปกาว — ข้างแฮนด์รถห้อยพวงกุญแจห้อง 204!',
        },
      ]);
      this.saveGame();
    } else {
      this.showToast('รถมอเตอร์ไซค์ของพี่ต้อมห้อง 204 จอดสนิทอยู่ใต้โรงจอดรถ');
    }
  }

  private getCh1MiniGameHost(): Ch1MiniGameHost {
    return {
      sound: this.sound,
      modalBody: this.modalBody,
      isModalOpen: () => this.modalOpen,
      openModal: (t, h) => this.openModal(t, h),
      closeModal: () => this.closeModal(),
      setCleanup: (fn) => {
        this.miniGameCleanup = fn;
      },
      showToast: (m, hr) => this.showToast(m, hr),
    };
  }

  private interactSoi9Kiosk(): void {
    if (!this.state.clues.includes('clerk_clue') && this.state.clues.includes('dorm_ledger')) {
      this.addClue('clerk_clue');
      this.addClue('vendor_clue');
      this.startDialogue([
        {
          speaker: 'พนักงาน 24-Seven & ป้ากิมปากซอย',
          role: 'ปากซอย 9',
          portrait: 'vendor',
          text: 'คืน 14 ต.ค. ช่างตงขึ้นรถกลับต่างจังหวัดตั้งแต่ 6 โมงเย็นแล้ว แต่รุ่นพี่เสื้อช็อปห้อง 204 เข้ามาซื้อน้ำกับเทปกาวตอน 21:15 น. ท่าทางลุกลี้ลุกลน!',
        },
      ]);
      this.saveGame();
      return;
    }
    openSevenSnacksModal(
      this.getCh1MiniGameHost(),
      (id) => this.state.inventory.includes(id),
      (id) => this.addItem(id)
    );
  }

  private interactWinMoto(): void {
    if (!this.state.clues.includes('win_moto_clue')) {
      this.addClue('win_moto_clue');
      this.showToast('พี่เบิร์ดวินซอย 9 เล่าว่าคืน 14 ต.ค. เห็นคนแบกกล่องเหล็กไปทางสะพานข้ามคลอง!');
      this.saveGame();
    }
    openWinMotoModal(this.getCh1MiniGameHost(), (destX) => {
      this.closeModal();
      this.sound.playUIClick();
      this.playerPos.set(destX, 0, 10.0);
      this.updateHUD();
      this.showToast('พี่เบิร์ดขี่วินมาส่งถึงจุดหมายแล้ว');
    });
  }

  private interactMarketVendor(): void {
    if (!this.state.clues.includes('vendor_clue')) {
      this.addClue('vendor_clue');
      this.startDialogue([
        {
          speaker: 'ป้ากิม (แผงกับข้าว)',
          role: 'ตลาดปากซอย 9',
          portrait: 'vendor',
          text: 'ป้าเก็บร้านดึกแทบทุกวัน คืน 14 ต.ค. พวกกลุ่มวัยรุ่นหลังร้านลาบเห็นคนวิ่งถือถุงดำไปทางคลองท้ายซอยด้วยนะ ลองเดินเลยซอยไปถามร้านลาบหรือป้อมตำรวจดูสิ',
        },
      ]);
      this.saveGame();
      return;
    }
    this.adjustSanity(10);
    this.showToast('ป้ากิมแบ่งลูกชิ้นปิ้งอุ่นๆ ให้ทานฟรี (+10 Sanity)');
  }

  private interactIsaanShop(): void {
    if (!this.state.clues.includes('isaan_clue')) {
      this.addClue('isaan_clue');
      this.startDialogue([
        {
          speaker: 'เจ๊ภา & ลุงสมศักดิ์ (ร้านลาบ-ส้มตำ)',
          role: 'ซอย 9 ฝั่งตะวันตก',
          portrait: 'vendor',
          text: 'คืนนั้นสี่ทุ่มกว่าๆ เห็นคนใส่เสื้อหอเรือนจันทร์หอบของไปทางบ้านร้างกับสะพานข้ามคลอง... พวกวัยรุ่นตรงบ้านร้างน่าจะเห็นหน้าชัดกว่านะ!',
        },
      ]);
      this.saveGame();
      return;
    }
    this.adjustSanity(12);
    this.showToast('จิบน้ำอัดลมเย็นๆ ที่โต๊ะม้าหินหน้าร้านลาบ (+12 Sanity)');
  }

  private interactDelinquentGang(): void {
    this.startDialogue([
      {
        speaker: 'แก๊งวัยรุ่นซอย 9',
        role: 'หน้าบ้านร้างท้ายซอย',
        portrait: 'narrator',
        text: '"มองไรวะ? คืน 14 ต.ค. พวกกูได้ยินเสียงคนโยนกล่องเหล็กตกคลองดังตู้มตรงสะพานนู่น ไม่ใช่เรื่องของพวกกู... อยากรู้ก็ไปงมเอาเองดิ!"',
      },
    ]);
  }

  private interactAbandonedHouse(): void {
    this.adjustSanity(-8);
    this.showToast('ป้ายสังกะสีขึ้นสนิมเขียนว่า "อันตราย ห้ามเข้า" — มีเสียงไม้ลั่นเบาๆ จากชั้นสอง (-8 Sanity)', true);
  }

  private interactPoliceKiosk(): void {
    if (!this.state.clues.includes('police_clue')) {
      this.addClue('police_clue');
      this.startDialogue([
        {
          speaker: 'ดาบสมชาย (สายตรวจ 191)',
          role: 'ป้อมตำรวจซอย 9',
          portrait: 'worker',
          text: 'คดีห้อง 304 หอเรือนจันทร์ถูกเจ้าของหอปิดสำนวนว่าเป็นอุบัติเหตุ... แต่ชาวบ้านแจ้งว่ากลางดึกมีวัตถุถูกโยนทิ้งคลองใกล้สะพาน หากนักศึกษาหาหลักฐานมาได้ ให้รีบมาส่งให้หมวดเลยนะ',
        },
      ]);
      this.saveGame();
      return;
    }
    this.showToast('ดาบสมชาย: "ระวังตัวด้วยนะ ถ้าเจอคีย์การ์ดหรือกล่องหลักฐานใต้น้ำให้นำมาเปิดโปงความจริงให้ได้"');
  }

  private interactCanalBridge(): void {
    if (this.state.clues.includes('canal_evidence')) {
      this.showToast('งมกล่องหลักฐานจากคลองซอย 9 เรียบร้อยแล้ว');
      return;
    }
    launchCanalLockboxMiniGame(this.getCh1MiniGameHost(), () => {
      this.addItem('canal_lockbox');
      this.addClue('canal_evidence');
      this.startDialogue([
        {
          speaker: 'ต้น (คุณ)',
          role: 'สะพานข้ามคลองซอย 9',
          portrait: 'player',
          text: 'งมกล่องเหล็กกันน้ำขึ้นมาได้แล้ว! ข้างในมีสำเนาใบส่งเงินค่าปิดปากจากเสี่ยวิรัชลงคืนวันที่ 14 ต.ค.!',
        },
      ]);
      this.saveGame();
    });
  }

  private interactBasketballCourt(): void {
    launchDormBasketballMiniGame(this.getCh1MiniGameHost(), (scored) => {
      if (scored) {
        this.adjustSanity(20);
        if (!this.state.inventory.includes('sports_drink')) {
          this.addItem('sports_drink');
          this.showToast('ชู้ตลงห่วง! (+20 Sanity) รุ่นพี่ใจดีโยนเครื่องดื่มเกลือแร่ให้ 1 ขวด');
        } else {
          this.showToast('ชู้ตลงห่วงเต็มๆ! (+20 Sanity)');
        }
        this.saveGame();
      } else {
        this.adjustSanity(6);
        this.showToast('ลูกชนขอบห่วงเด้งออก แต่ได้ขยับตัวคลายเครียด (+6 Sanity)');
      }
    });
  }

  private interactLaundryShop(): void {
    if (!this.state.clues.includes('laundry_clue')) {
      this.addClue('laundry_clue');
      this.startDialogue([
        {
          speaker: 'ป้าแมว (ร้านซักรีด 24 ชม.)',
          role: 'ฝั่งตะวันออกหอพัก',
          portrait: 'vendor',
          text: 'คืนเกิดเหตุไฟทางเดินหอดับช่วง 22:05 น. พอดีเลยลูก แต่ช่างตงไม่ได้อยู่ที่หอนะ มีคนอื่นแอบย่องไปที่ห้องเครื่องปั่นไฟข้างๆ ร้านป้าด้วย!',
        },
      ]);
      this.saveGame();
      return;
    }
    this.showToast('เครื่องซักผ้ากำลังปั่นหมาดเสียงดังสม่ำเสมอ แสงไฟสีฟ้าในร้านดูอบอุ่นปลอดภัยดี');
  }

  private interactGeneratorShed(): void {
    if (this.state.inventory.includes('master_key_card') && this.state.clues.includes('electrician_clue')) {
      this.showToast('ช่างตง: "ปั่นไฟสำรองเรียบร้อย ใช้คีย์การ์ดขึ้นไปเช็กชั้น 3 กับดาดฟ้าได้เต็มที่เลยน้อง"');
      return;
    }
    this.runHorrorMiniGame(
      'fuse_repair',
      'ช่วยช่างตงต่อสายไฟเครื่องปั่นไฟ',
      'ช่างตง: "ช่วยจับจังหวะสับสวิตช์เช็กวงจรหน่อย พอดีเจอคีย์การ์ดตกอยู่ใต้เครื่องปั่นไฟด้วย!"',
      () => {
        this.addClue('electrician_clue');
        this.addItem('master_key_card');
        this.startDialogue([
          {
            speaker: 'ช่างตง (ช่างไฟฟ้า)',
            role: 'โรงเครื่องปั่นไฟ',
            portrait: 'worker',
            text: 'ไฟสำรองกลับมาเดินเรียบร้อย! เฮ้ย ดูนี่สิ... ใต้ตู้ควบคุมมี "คีย์การ์ดมาสเตอร์ (Master Key)" ตกอยู่ตั้งแต่คืนเกิดเหตุ พกติดตัวไว้เลยน้อง!',
          },
        ]);
        this.saveGame();
      },
      () => {
        this.adjustSanity(-10);
        this.showToast('ไฟดูดเบาๆ ตอนต่อสาย! ลองกดสับสวิตช์ใหม่อีกที', true);
      }
    );
  }

  private interactNoticeBoard(): void {
    this.addClue('notice_code');
    this.startDialogue([
      {
        speaker: 'บอร์ดประกาศชั้น 1',
        role: 'กระดานไม้เก่า',
        portrait: 'narrator',
        text: 'โน้ตแม่บ้าน: "รหัส 3 หลักตู้จดหมาย 304 = ชั้นที่เกิดเรื่อง (3) + วันที่ฝนตกหนักคืนพริมหายตัวเดือน ต.ค. (ลองไปเช็กสลิปที่โรงจอดรถ)"',
      },
    ]);
  }

  private interactMailbox(): void {
    if (this.state.flags.mailboxUnlocked) {
      this.showToast('ในตู้จดหมาย 304 ไม่มีอะไรเหลือแล้ว');
      return;
    }
    launchKeypadModal(
      {
        sound: this.sound,
        modalBody: this.modalBody,
        isModalOpen: () => this.modalOpen,
        openModal: (t, h) => this.openModal(t, h),
        closeModal: () => this.closeModal(),
        setCleanup: (fn) => {
          this.miniGameCleanup = fn;
        },
        showToast: (m, hr) => this.showToast(m, hr),
      },
      'รหัสตู้จดหมายห้อง 304',
      'รหัส 3 หลัก = ชั้นที่เกิดเรื่อง (3) + วันที่คืนฝนตกหนัก (14)',
      '314',
      () => {
        this.state.flags.mailboxUnlocked = true;
        this.state.flags.gotStorageKey = true;
        this.addItem('storage_key');
        this.addClue('threat_letter');
        this.startDialogue([
          {
            speaker: 'ซองจดหมายในตู้ 304',
            role: '14 ตุลาคม ปีก่อน',
            portrait: 'narrator',
            text: '"สี่ทุ่มเจอกันชั้น 3 ถ้าไม่ยอมลบคลิปและคืนเงิน อย่าหาว่าไม่เตือน — ต." และข้างในยังมีกุญแจห้องเก็บของชั้น 1!',
          },
        ]);
        this.saveGame();
      }
    );
  }

  private interactStorageDoor(): void {
    const f = this.state.flags;
    if (!f.storageUnlocked) {
      if (!this.state.inventory.includes('storage_key')) {
        this.showToast('ประตูห้องเก็บของล็อกอยู่ ต้องหากุญแจจากตู้จดหมายชั้น 1 ก่อน');
        return;
      }
      this.runHorrorMiniGame(
        'lockpick',
        'ไขแม่กุญแจห้องเก็บของ',
        'กดตรงแถบสีทองทั้ง 3 สลักเพื่อเปิดประตูห้องเก็บของ',
        () => {
          f.storageUnlocked = true;
          this.removeItem('storage_key');
          this.sound.playDoorCreak();
          this.world.setDoorOpen('storage', true);
          this.showToast('ไขกุญแจเปิดประตูห้องเก็บของออกแล้ว เดินเข้าไปด้านในได้เลย');
          this.saveGame();
        }
      );
      return;
    }
    this.sound.playDoorCreak();
    this.world.toggleDoor('storage');
  }

  private interactStorageCrate(): void {
    this.addClue('dorm_ledger');
    this.startDialogue([
      {
        speaker: 'แฟ้มเวรยามหอพัก',
        role: 'ห้องเก็บของชั้น 1',
        portrait: 'narrator',
        text: 'คืน 14 ต.ค. กล้องชั้น 3 ดับตอน 22:07 น. ผู้มีชื่อย่อ "ต." มี 2 คน: พี่ต้อม (ห้อง 204) และ ช่างตง (ช่างไฟ) — ลองไปถามพยานที่ซุ้มปากซอย 9',
      },
    ]);
    this.saveGame();
  }

  private collectStorageSupplies(): void {
    if (this.state.inventory.includes('wire_cutter') && this.state.inventory.includes('screwdriver')) {
      this.showToast('เก็บอุปกรณ์ช่างบนชั้นวางของครบแล้ว');
      return;
    }
    this.state.flags.gotScrewdriver = true;
    this.addItem('wire_cutter');
    this.addItem('screwdriver');
    this.showToast('เก็บคีมตัดเหล็กและไขควงหัวแฉกจากชั้นวางของแล้ว');
    this.saveGame();
  }

  private interactRoom202Door(): void {
    if (!this.state.flags.gotRoom202Key) {
      this.showToast('ห้อง 202 ล็อกอยู่ ต้องลงไปรับกุญแจจากลุงชัยที่ป้อมยามหน้าหอก่อน');
      return;
    }
    if (this.chaseActive && !this.world.isDoorOpen('room202')) {
      this.runHorrorMiniGame(
        'breath_hide',
        'กลั้นหายใจหนีเข้าห้อง 202!',
        'เงาเย็นเยียบไล่ตามมาถึงหน้าประตู! กดค้างเพื่อกลั้นหายใจจนกว่าเสียงฝีเท้าจะห่างไป',
        () => {
          this.stopGhostChase('หลบเข้าห้อง 202 ทันเวลา!');
          this.world.setDoorOpen('room202', true);
        },
        () => {
          this.adjustSanity(-15);
          this.world.setDoorOpen('room202', true);
        }
      );
      return;
    }
    this.sound.playDoorCreak();
    this.world.toggleDoor('room202');
  }

  private openSleepModal(): void {
    this.openModal(
      'เตียงนอน — ห้อง 202',
      buildSleepModalHtml(
        'ล็อกประตูแล้วพักผ่อนเพื่อฟื้นสติหรือรอเวลาที่ต้องการ:',
        [
          { attr: 'data-sleep', value: 450, icon: 'sun', label: 'ตื่นตอนเช้า (07:30)' },
          { attr: 'data-sleep', value: 720, icon: 'sun', label: 'รอถึงเที่ยง (12:00)' },
          { attr: 'data-sleep', value: 1040, icon: 'sun', label: 'รอถึงเย็น (17:20)' },
          { attr: 'data-sleep', value: 1290, icon: 'moon', label: 'รอถึงกลางคืน (21:30)', primary: true },
        ],
        'btn-manual-save'
      )
    );
    this.modalBody.querySelectorAll('[data-sleep]').forEach((el) => {
      el.addEventListener('click', () => {
        const targetMin = Number((el as HTMLElement).dataset.sleep);
        if (targetMin <= this.state.gameMinutes) this.state.day += 1;
        this.state.gameMinutes = targetMin;
        this.state.sanity = 100;
        this.closeModal();
        this.updateHUD();
        this.saveGame();
        this.showToast('งีบหลับพักผ่อนจนฟื้นสติเต็มร้อย');
      });
    });
    document.getElementById('btn-manual-save')?.addEventListener('click', () => this.saveGame(false));
  }

  private interactBathMirror(): void {
    const period = this.world.getTimePeriod(this.state.gameMinutes);
    if (period !== 'night') {
      this.showToast('กระจกอ่างล้างหน้ามีรอยร้าวเล็กน้อย ตอนกลางวันยังดูปกติ');
      return;
    }
    if (this.state.flags.sawBathroomGhost) {
      this.showToast('กระจกมีรอยร้าวเป็นรูปฝ่ามือ...');
      return;
    }
    this.state.flags.sawBathroomGhost = true;
    this.bathStallSlammed = true;
    this.saveGame();
    this.playCutscene('dorm_bath_ghost', () => {
      this.triggerScare(
        20,
        'ก๊อกน้ำเปิดเอง! ในกระจกมีผู้หญิงผมยาวเปียกโชกยืนซ้อนหลังคุณ ก่อนชี้ลงไปที่ท่อระบายน้ำกลางห้องน้ำ!',
        2,
        -1.5,
        -2.4
      );
    });
  }

  private interactBathDrain(): void {
    if (this.state.inventory.includes('room304_key')) {
      this.showToast('ในท่อระบายน้ำว่างเปล่า คุณเก็บกุญแจห้อง 304 แล้ว');
      return;
    }
    if (!this.state.inventory.includes('screwdriver')) {
      this.showToast('ตะแกรงท่อขันน็อตไว้แน่น ต้องใช้ "ไขควงหัวแฉก" จากห้องเก็บของชั้น 1');
      return;
    }
    this.sound.playSwitchClick();
    this.addItem('room304_key');
    this.addClue('bathroom_mirror');
    this.showToast('งัดฝาท่อระบายน้ำออกสำเร็จ! พบ "กุญแจห้อง 304" ซ่อนอยู่ข้างใน!');
    this.saveGame();
  }

  private interactRoom204(): void {
    const period = this.world.getTimePeriod(this.state.gameMinutes);
    if (period !== 'night') {
      this.state.flags.confrontedTomDay = true;
      this.startDialogue([
        {
          speaker: 'พี่ต้อม',
          role: 'รุ่นพี่ห้อง 204',
          portrait: 'tom',
          text: 'เด็กใหม่ห้อง 202 เหรอ... อย่าเปิดเพลงดังล่ะ แล้วชั้น 3 ข้างบนอย่าขึ้นไปเดินเล่น เดี๋ยวจะหาว่าไม่เตือน (ตอนกลางคืนค่อยแอบเข้ามาดูในห้องแก)',
        },
      ]);
      this.saveGame();
      return;
    }
    this.sound.playDoorCreak();
    this.world.toggleDoor('room204');
  }

  private collectTomRecorder(): void {
    const f = this.state.flags;
    if (f.gotVoiceRecorder) {
      this.showToast('เก็บเครื่องอัดเสียงจากกล่องเหล็กไปแล้ว');
      return;
    }
    launchKeypadModal(
      {
        sound: this.sound,
        modalBody: this.modalBody,
        isModalOpen: () => this.modalOpen,
        openModal: (t, h) => this.openModal(t, h),
        closeModal: () => this.closeModal(),
        setCleanup: (fn) => {
          this.miniGameCleanup = fn;
        },
        showToast: (m, hr) => this.showToast(m, hr),
      },
      'กล่องเหล็กใต้เตียงห้อง 204',
      'รหัส 3 หลัก = เวลาที่นัด (กี่ทุ่ม 1 หลัก) + วันที่คืนเกิดเหตุ (2 หลัก)',
      '414',
      () => {
        this.runHorrorMiniGame(
          'tape_tune',
          'กู้ไฟล์เสียงจากเครื่องอัดหน้าจอแตก',
          'ขยับแถบความเร็วให้ตรงจุดสีทองเพื่อฟังเสียงคืน 14 ต.ค.',
          () => {
            f.room204BoxUnlocked = true;
            f.confrontedTomNight = true;
            f.gotVoiceRecorder = true;
            this.addItem('voice_recorder');
            this.addClue('tom_recording');
            this.saveGame();
            this.startDialogue([
              {
                speaker: 'เสียงจากเครื่องอัดเสียง',
                role: 'ไฟล์บันทึก 14 ต.ค.',
                portrait: 'narrator',
                text: '"มึงคิดจะเอาเรื่องชมรมไปแจ้งความเหรอพริม!" [เสียงผลักล้มกระแทกพื้น... ก่อนที่ 5 นาทีต่อมาจะมีเสียงรองเท้าบูทหนักๆ อีกคู่เดินขึ้นชั้น 3 ตามหลัง]',
              },
            ]);
          }
        );
      }
    );
  }

  private cutFloor3Chain(): void {
    if (this.state.flags.unlockedFloor3) return;
    if (!this.state.inventory.includes('wire_cutter')) {
      this.showToast('บันไดขึ้นชั้น 3 คล้องโซ่กุญแจแน่น! ต้องหา "คีมตัดเหล็ก" จากห้องเก็บของชั้น 1');
      return;
    }
    this.state.flags.unlockedFloor3 = true;
    this.sound.playSwitchClick();
    this.showToast('แกร๊ก! ตัดโซ่ขาดแล้ว เดินขึ้นบันไดสู่ชั้น 3 ได้เลย');
    this.saveGame();
  }

  private interactRoom304Door(): void {
    const f = this.state.flags;
    if (f.unlockedRoom304) {
      this.sound.playDoorCreak();
      this.world.toggleDoor('room304');
      return;
    }
    if (!this.state.inventory.includes('room304_key')) {
      this.showToast('ประตูห้อง 304 ล็อกสนิท ต้องหากุญแจห้อง 304 จากห้องน้ำรวมชั้น 2 ก่อน');
      return;
    }
    const hasProtection = this.state.inventory.includes('holy_thread') || this.state.inventory.includes('talisman');
    if (!hasProtection) {
      this.startDialogue([
        {
          speaker: 'ต้น',
          role: 'หน้าห้อง 304',
          portrait: 'player',
          text: 'ลูกบิดเย็นเฉียบจนมือชา... ยังไม่มีสายสิญจน์หรือผ้ายันต์ติดตัวเลย จะเสี่ยงเปิดเข้าไปตอนนี้เลยไหม?',
          choices: [
            { label: 'ถอยไปหาของป้องกันตัวก่อน (ศาลพระภูมิ / ลุงชัย)', action: () => {} },
            { label: 'ไขเข้าไปเดี๋ยวนี้', action: () => this.triggerEnding('bad') },
          ],
        },
      ]);
      return;
    }
    this.runHorrorMiniGame(
      'lockpick',
      'ปลดกลอนประตูปิดตายห้อง 304',
      'ไขสลักกลอนทั้ง 3 ชั้นเพื่อเปิดประตูเข้าสู่ห้องเกิดเหตุ',
      () => {
        f.unlockedRoom304 = true;
        this.sound.playDoorCreak();
        this.world.setDoorOpen('room304', true);
        this.saveGame();
        this.playCutscene('dorm_climax_304', () => {
          this.showToast('ประตูห้อง 304 เปิดออกแล้ว... เดินเข้าไปตรวจหลักฐานด้านในได้เลย', true);
        });
      }
    );
  }

  private inspectRoom304Chair(): void {
    this.state.flags.checkedRoom304Chair = true;
    this.addClue('crime_scene_clue');
    this.adjustSanity(-8);
    this.showToast('เก้าอี้ไม้ล้มผิดแนวพัดลมเพดาน และมีรอยเล็บขูดบนผนัง — เป็นการจัดฉากฆาตกรรม!', true);
    this.saveGame();
  }

  private collectRoom304BooksAndCard(): void {
    if (this.state.flags.gotCctvCard) {
      this.showToast('เก็บ SD Card กล้องวงจรปิดชั้น 3 ไปแล้ว');
      return;
    }
    this.state.flags.gotCctvCard = true;
    this.addItem('cctv_sd_card');
    this.showToast('พบ SD Card กล้องวงจรปิดคืน 14 ต.ค. ซ่อนอยู่ในสันปกหนังสือ!');
    this.saveGame();
  }

  private collectPrimDiaryAndConclude(): void {
    const f = this.state.flags;
    if (!f.checkedRoom304Chair || !f.gotCctvCard) {
      this.showToast('ลองสำรวจเก้าอี้ล้มและกองหนังสือหา SD Card ในห้อง 304 ให้ครบก่อน');
      return;
    }
    f.insideRoom304 = true;
    f.gotPrimDiary = true;
    this.addItem('prim_diary');
    this.addClue('prim_truth');

    this.spawnPrimStalk(3, 5.8, -3.5, 6.0);
    const hasDoubleTwist = this.state.clues.includes('rooftop_twist');
    const canTrue =
      this.state.clues.includes('threat_letter') &&
      this.state.clues.includes('tom_recording') &&
      this.state.clues.includes('crime_scene_clue') &&
      (this.state.clues.includes('uncle_witness') || this.state.clues.includes('clerk_clue'));

    this.startDialogue([
      {
        speaker: 'เงาในห้อง 304',
        role: 'วิญญาณของพริม',
        portrait: 'prim',
        text: '"รู้ความจริงทั้งหมดแล้วใช่ไหม... ใครคือคนฆ่าฉันในคืนวันที่ 14 ตุลาคม?"',
        choices: [
          ...(hasDoubleTwist
            ? [
                {
                  label: 'เปิดโปงปมซ้อนปม: พี่ต้อมผลักพริมแล้วหนี แต่ "เสี่ยวิรัช (เจ้าของหอ)" ขึ้นมาฆ่าซ้ำและจัดฉาก!',
                  action: () => {
                    f.uncoveredDoubleTwist = true;
                    this.triggerEnding('true');
                  },
                },
              ]
            : []),
          {
            label: 'พี่ต้อม (ห้อง 204) เป็นคนลงมือปิดปากเพราะเรื่องยักยอกเงินชมรม',
            action: () => this.triggerEnding(canTrue ? 'true' : 'normal'),
          },
          {
            label: 'ช่างตงเป็นคนทำ / เธอคิดสั้นไปเอง',
            action: () => this.triggerEnding('bad'),
          },
        ],
      },
    ]);
  }

  private triggerEnding(type: 'true' | 'normal' | 'bad'): void {
    this.state.flags.endingReached = type;
    this.paused = true;
    this.endingModalActive = true;
    this.saveGame();

    const titles = {
      true: 'True Ending — ความจริงของห้อง 304 (3D)',
      normal: 'Normal Ending — เช้าวันที่รอดออกมาได้ (3D)',
      bad: 'Bad Ending — ไม่มีใครลงมาจากชั้น 3 (3D)',
    };
    const bodies = {
      true: 'หลักฐานในห้อง 304 เครื่องอัดเสียง และ SD Card ถูกส่งให้ตำรวจจนปิดคดีได้อย่างสมบูรณ์ วิญญาณของพริมหลุดพ้นจากความแค้น',
      normal: 'คุณหนีรอดออกมาจากหอพักได้ก่อนรุ่งสาง แม้จะยังไม่สามารถเอาผิดผู้บงการทั้งหมดได้',
      bad: 'ประตูห้อง 304 ปิดลงจากด้านใน... ไม่มีใครเห็นนักศึกษาห้อง 202 เดินกลับออกมาอีกเลย',
    };
    const rank = evaluateChapterRank({
      chapterId: 'ch1',
      endingType: type,
      cluesFound: this.state.clues.length,
      totalClues: Object.keys(CLUES).length,
      sanity: this.state.sanity,
    });
    this.openModal(
      titles[type],
      buildEndingModalHtml(
        'สรุปผลการสืบสวนโหมด 3D 360°',
        `<p>${bodies[type]}</p>`,
        rank.summaryHtml,
        `เบาะแสที่พบ: <strong>${this.state.clues.length}/${Object.keys(CLUES).length}</strong>`,
        [
          { id: 'btn-end3d-restart', label: 'เล่นโหมด 3D ใหม่' },
          { id: 'btn-end3d-menu', label: iconLabel('home', 'กลับหน้าหลักเลือกบท') },
          { id: 'btn-end3d-ch2', label: 'เล่นต่อ Chapter 2', primary: true },
        ]
      )
    );
    document.getElementById('btn-end3d-restart')?.addEventListener('click', () => {
      this.endingModalActive = false;
      this.closeModal();
      this.startNewGame();
    });
    document.getElementById('btn-end3d-menu')?.addEventListener('click', () => {
      this.endingModalActive = false;
      this.closeModal();
      this.onExitToMenu();
    });
    document.getElementById('btn-end3d-ch2')?.addEventListener('click', () => {
      this.endingModalActive = false;
      this.closeModal();
      this.onStartChapter2?.();
    });
  }

  private addItem(itemId: string): void {
    if (!this.state.inventory.includes(itemId)) {
      this.state.inventory.push(itemId);
      this.sound.playPickup();
      this.renderInventory();
      this.showToast(`เก็บไอเทม: ${ITEMS[itemId].name}`);
      this.saveGame();
    }
  }

  private removeItem(itemId: string): void {
    this.state.inventory = this.state.inventory.filter((id) => id !== itemId);
    this.renderInventory();
    this.saveGame();
  }

  private addClue(clueId: string): void {
    if (!this.state.clues.includes(clueId)) {
      this.state.clues.push(clueId);
      this.sound.playClueChime();
      this.showToast(`จดบันทึกใหม่: ${CLUES[clueId].title}`);
      this.saveGame();
    }
  }

  private adjustSanity(delta: number): void {
    this.state.sanity = Math.max(0, Math.min(100, Math.round(this.state.sanity + delta)));
    this.updateHUD();
    if (this.state.sanity === 0 && !this.state.flags.endingReached) {
      this.stopGhostChase();
      if (this.getCurrentFloor() === 3) {
        this.triggerEnding('bad');
      } else {
        this.state.sanity = 60;
        this.playerPos.set(-8.5, 0, 8.2);
        this.showToast('สติหลุดจนวูบไป... รู้สึกตัวอีกทีก็มานั่งหอบอยู่หน้าป้อมยาม', true);
      }
    }
  }

  private spawnPrimStalk(floor: number, x: number, z: number, duration = 3.2): void {
    this.primPos.set(x, floor * DORM3D_FLOOR_H, z);
    this.primVisibleTimer = duration;
  }

  private startGhostChase(reason: string, x?: number, floor?: number, z?: number): void {
    if (this.chaseActive || this.chaseCooldown > 0) return;
    const fl = floor ?? this.getCurrentFloor();
    this.chaseActive = true;
    this.chaseTimer = 13;
    this.primPos.set(x ?? (this.playerPos.x > 0 ? -11.5 : 8.5), fl * DORM3D_FLOOR_H, z ?? 1.45);
    this.primVisibleTimer = 13;
    this.sound.playScare();
    this.world.triggerHorrorPulse(0.95);
    this.controller.addShake(0.1);
    this.scareFlash.classList.add('active');
    setTimeout(() => this.scareFlash.classList.remove('active'), 240);
    this.chaseBanner.classList.remove('hidden');
    this.showToast(reason, true);
  }

  private stopGhostChase(safeMsg?: string): void {
    this.chaseActive = false;
    this.primVisibleTimer = 0;
    this.chaseCooldown = 11;
    this.chaseBanner.classList.add('hidden');
    if (safeMsg) this.showToast(safeMsg);
  }

  private triggerScare(loss: number, msg: string, floor: number, x: number, z: number): void {
    this.sound.playScare();
    this.world.triggerHorrorPulse(0.9);
    this.controller.addShake(0.12);
    this.scareFlash.classList.add('active');
    setTimeout(() => this.scareFlash.classList.remove('active'), 250);
    this.spawnPrimStalk(floor, x, z, 2.5);
    this.adjustSanity(-loss);
    this.showToast(msg, true);
  }

  private evaluateGhostAndRules(dt: number, period: TimePeriod): void {
    if (this.chaseCooldown > 0) this.chaseCooldown -= dt;
    if (this.floor3RuleCooldown > 0) this.floor3RuleCooldown -= dt;
    if (this.hallwaySightingCooldown > 0) this.hallwaySightingCooldown -= dt;

    const fl = this.getCurrentFloor();
    const inRoom202Closed =
      fl === 2 &&
      this.playerPos.x >= -12.8 &&
      this.playerPos.x <= -6.6 &&
      this.playerPos.z <= 0.15 &&
      !this.world.isDoorOpen('room202');
    const inGuardZone = fl === 0 && this.playerPos.x <= -6.5 && this.playerPos.z >= 5.0;
    const inSafeZone = inRoom202Closed || inGuardZone;

    if (this.chaseActive) {
      if (inSafeZone) {
        this.stopGhostChase('ประตูปิดลงทันเวลา... เสียงฝีเท้าข้างนอกค่อยๆ เงียบหายไป');
        return;
      }
      this.chaseTimer -= dt;
      if (this.chaseTimer <= 0) {
        this.stopGhostChase('เสียงหายใจเย็นเยือกล่าถอยเข้าไปในมุมมืด...');
        return;
      }

      // Move Prim smoothly toward player along corridor/stairs
      const primFloor = Math.round(this.primPos.y / DORM3D_FLOOR_H);
      let targetX = this.playerPos.x;
      let targetY = this.playerPos.y;
      let targetZ = this.playerPos.z;
      if (primFloor !== fl) {
        // Head to stairwell x = 11.8, z = 1.4 first, then climb/descend
        if (Math.abs(this.primPos.x - 11.6) > 1.2) {
          targetX = 11.6;
          targetZ = 1.45;
          targetY = primFloor * DORM3D_FLOOR_H;
        } else {
          targetX = 11.6;
          targetZ = -0.8;
          targetY = this.playerPos.y;
        }
      } else if (this.playerPos.z < 0.2 && this.primPos.z > 0.4) {
        // Move along corridor before entering open doorway
        targetZ = 1.4;
      }

      const vx = targetX - this.primPos.x;
      const vy = targetY - this.primPos.y;
      const vz = targetZ - this.primPos.z;
      const dist = Math.hypot(vx, vy, vz) || 1;
      const speed = fl === 3 ? 3.2 : 2.75;
      this.primPos.x += (vx / dist) * speed * dt;
      this.primPos.y += (vy / dist) * speed * dt;
      this.primPos.z += (vz / dist) * speed * dt;
      this.primVisibleTimer = 1.0;

      const playerDist = this.primPos.distanceTo(this.playerPos);
      if (playerDist < 4.5) this.controller.addShake(0.035);
      if (playerDist < 1.05) {
        this.stopGhostChase();
        this.triggerScare(
          35,
          'มือเย็นเฉียบคว้าเข้าที่ไหล่คุณเต็มแรง! กลิ่นน้ำอบและคาวเลือดคละคลุ้งจนแทบขาดสติ!',
          fl,
          this.primPos.x,
          this.primPos.z
        );
      }
      return;
    }

    if (inSafeZone || this.chaseCooldown > 0) {
      this.darkRuleTimer = 0;
      this.shineAtGhostTimer = 0;
      return;
    }

    // Eerie atmospheric hallway sighting: Prim silently stands at the far end of the corridor at night
    if (
      period === 'night' &&
      fl >= 1 &&
      fl <= 3 &&
      this.playerPos.z >= 0.35 &&
      this.primVisibleTimer <= 0 &&
      this.hallwaySightingCooldown <= 0
    ) {
      const farX = this.playerPos.x > -1.0 ? -12.4 : 8.4;
      if (Math.abs(farX - this.playerPos.x) > 7.5) {
        this.spawnPrimStalk(fl, farX, 1.45, 4.2);
        this.hallwaySightingCooldown = 28 + Math.random() * 20;
        this.world.triggerHorrorPulse(0.45);
        this.controller.addShake(0.025);
        this.sound.playDoorCreak();
        this.showToast('เหมือนมีเงาใครบางคนยืนจ้องมาจากปลายทางเดิน...', true);
      }
    }

    // If Prim is only haunting/stalking (not chasing), vanish eerily when player closes in
    if (this.primVisibleTimer > 0 && !this.chaseActive) {
      const stalkDist = this.primPos.distanceTo(this.playerPos);
      if (stalkDist < 4.2) {
        this.primVisibleTimer = 0;
        this.world.triggerHorrorPulse(0.6);
        this.controller.addShake(0.05);
      }
    }

    const hasProtection = this.state.inventory.includes('holy_thread') || this.state.inventory.includes('talisman');
    if (fl === 3 && period === 'night' && !hasProtection && this.floor3RuleCooldown <= 0) {
      this.floor3RuleCooldown = 18;
      this.startGhostChase('ลมหนาวพัดวูบมาจากปลายทางเดินชั้น 3... มีใครบางคนกำลังเดินตรงเข้ามาหาคุณ!', -11.5, 3, 1.45);
      return;
    }

    if (this.state.flags.breakerTripped && fl >= 1 && !this.state.flashlightOn) {
      this.darkRuleTimer += dt;
      if (this.darkRuleTimer >= 6.5) {
        this.darkRuleTimer = 0;
        this.startGhostChase('เสียงกระซิบดังขึ้นข้างหูในความมืด... บางอย่างขยับเข้ามาใกล้แล้ว!');
        return;
      }
    } else {
      this.darkRuleTimer = 0;
    }

    // Rule 3: Shining flashlight directly at Prim at night makes her snap & chase!
    if (this.primVisibleTimer > 0 && this.state.flashlightOn) {
      const camDir = new THREE.Vector3();
      this.world.camera.getWorldDirection(camDir);
      const toGhost = new THREE.Vector3().subVectors(this.primPos, this.playerPos);
      const d = toGhost.length();
      if (d < 12 && d > 0.2) {
        toGhost.divideScalar(d);
        if (camDir.dot(toGhost) > 0.88) {
          this.shineAtGhostTimer += dt;
          if (this.shineAtGhostTimer >= 1.3) {
            this.shineAtGhostTimer = 0;
            this.startGhostChase('แสงไฟฉายส่องกระทบใบหน้าซีดขาว... เธอหันขวับแล้วพุ่งตรงเข้ามา!', this.primPos.x, fl, this.primPos.z);
          }
          return;
        }
      }
    }
    this.shineAtGhostTimer = 0;
  }

  private renderInventory(): void {
    renderSharedInventoryBar({
      invBar: this.invBar,
      modalBody: this.modalBody,
      items: this.state.inventory,
      getMeta: (id) => ITEMS[id],
      getIconUrl: (id) => {
        let url = this.iconUrlCache.get(id);
        if (!url) {
          url = drawItemIconDataUrl(id);
          this.iconUrlCache.set(id, url);
        }
        return url;
      },
      onUse: (id) => this.useInventoryItem(id),
      onReorder: (order) => {
        this.state.inventory = order;
        this.saveGame();
      },
      onOpenModal: (t, h) => this.openModal(t, h),
      onCloseModal: () => this.closeModal(),
      onPlayClick: () => this.sound.playUIClick(),
    });
  }

  private useInventoryItem(itemId: string): void {
    const item = ITEMS[itemId];
    if (!item) return;
    this.sound.playUIClick();
    if (itemId === 'inhaler') {
      if (this.state.sanity >= 100) return this.showToast('สติยังดีอยู่ เก็บยาดมไว้ใช้ตอนจำเป็น');
      this.adjustSanity(35);
      this.removeItem('inhaler');
      this.showToast('สูดยาดมเต็มปอด ใจเย็นลงเยอะ (+35 Sanity)');
      return;
    }
    if (itemId === 'snack_bread') {
      this.adjustSanity(20);
      this.removeItem('snack_bread');
      this.showToast('กินขนมปังรองท้อง (+20 Sanity)');
      return;
    }
    if (itemId === 'drinking_water') {
      this.adjustSanity(15);
      this.removeItem('drinking_water');
      this.showToast('ดื่มน้ำเย็นล้างหน้าชื่นใจ (+15 Sanity)');
      return;
    }
    if (itemId === 'soda_can') {
      this.adjustSanity(25);
      this.removeItem('soda_can');
      this.showToast('ดื่มน้ำอัดลมซ่าตาสว่าง (+25 Sanity)');
      return;
    }
    this.showToast(`${item.name} — ${item.description}`);
  }

  protected override openModal(title: string, html: string): void {
    this.controller.releasePointerLock();
    super.openModal(title, html);
  }

  private closeModal(): void {
    this.closeBaseModal(() => this.onExitToMenu());
  }

  private playCutscene(id: IsaanCutsceneId, after?: () => void): void {
    this.codes.clear();
    this.resetJoystick3d();
    this.controller.releasePointerLock();
    this.cutscene.play(id, after);
  }

  private startDialogue(lines: DialogueLine[]): void {
    this.resetJoystick3d();
    this.controller.releasePointerLock();
    this.startDialogueWithHooks(lines, {
      drawPortrait: (ctx, line) => {
        if (line.portrait === 'narrator') {
          this.drawDocumentPortrait(ctx);
          return;
        }
        const c = drawCharacterCanvas(line.portrait, 0);
        ctx.drawImage(c, 16, 0, 96, 96, 0, 0, 96, 96);
      },
    });
  }

  private advanceDialogue(): void {
    this.advanceDialogueBase(false);
  }

  private openRulesModal(): void {
    this.sound.playUIClick();
    this.openModal(
      'กฎการเข้าพัก — หอพักเรือนจันทร์',
      buildRulesModalHtml(
        DORM_RULES,
        '<p class="modal-muted modal-lead">หมายเหตุ: ในโหมด 3D กด [V] เพื่อสลับมุมกล้อง 1P / 3P และกด [E] เพื่อเปิด-ปิดประตูทุกห้องได้จริง</p>'
      )
    );
  }

  private openNotebookModal(): void {
    this.sound.playUIClick();
    const list = this.state.clues.map((id) => CLUES[id]).filter(Boolean);
    this.openModal('สมุดบันทึกเบาะแส (3D)', buildNotebookModalHtml(list, 'ยังไม่มีบันทึกเบาะแส'));
  }

  private openMapModal(): void {
    this.sound.playUIClick();
    const curFl = this.getCurrentFloor();
    this.openModal(
      'แผนผังหอพักเรือนจันทร์ (โหมด 3D 360°)',
      buildMapModalHtml(
        [
          { title: 'ดาดฟ้า', detail: 'แท็งก์น้ำใหญ่ • วิวซอย 9', current: curFl === 4 },
          { title: 'ชั้น 3 (เขตหวงห้าม)', detail: 'ประตูดาดฟ้า • ห้อง 302 • ห้อง 304 (จุดเกิดเหตุ)', current: curFl === 3 },
          { title: 'ชั้น 2 (ห้องพัก)', detail: 'ห้อง 202 • ห้องน้ำรวม • ห้อง 204 (พี่ต้อม) • โซ่บันไดชั้น 3', current: curFl === 2 },
          { title: 'ชั้น 1 (โถงกลาง)', detail: 'บอร์ดประกาศ • ตู้จดหมาย 304 • ห้องเก็บของ • คัตเอาต์ไฟ', current: curFl === 1 },
          { title: 'ชั้น 0 (ลานหน้าหอ & ซอย 9)', detail: 'ป้อมยามลุงชัย • ศาลพระภูมิ • ราวตากผ้า • โรงจอดรถ • ซุ้มปากซอย', current: curFl === 0 },
        ],
        '<p class="modal-muted modal-lead">เดินขึ้นลงบันไดฝั่งขวา (+X) และกด [V] สลับมุมมอง 1P / 3P ได้ตลอดเวลา</p>'
      )
    );
  }

  private getQuestHint(): string {
    const f = this.state.flags;
    if (!f.talkedToUncleIntro) return 'คุยกับลุงชัยที่ป้อมยามหน้าหอเพื่อรับกุญแจ 202';
    if (!this.state.clues.includes('notice_code')) return 'ขึ้นบันไดขวาไปชั้น 1 อ่านบอร์ดประกาศหอพัก';
    if (!this.state.clues.includes('parking_clue')) return 'เดินไปโรงจอดรถฝั่งซ้ายหน้าหอเพื่อสืบวันที่คืนเกิดเหตุ';
    if (!f.mailboxUnlocked) return 'ไขรหัสตู้จดหมายชั้น 1 (314)';
    if (!f.storageUnlocked || !this.state.inventory.includes('screwdriver')) return 'ไขห้องเก็บของชั้น 1 ค้นแฟ้ม & เก็บคีมตัดเหล็กกับไขควง';
    if (!this.state.clues.includes('clerk_clue') || !f.gotHolyThread) return 'แวะซุ้มปากซอย 9 รับกาแฟ+ชุดธูปน้ำแดง แล้วไปไหว้ศาลพระภูมิ';
    if (!this.state.inventory.includes('room304_key')) return 'รอถึงกลางคืนในห้อง 202 แล้วส่องกระจก/งัดท่อห้องน้ำชั้น 2';
    if (!f.gotVoiceRecorder) return 'ย่องเข้าห้อง 204 ตอนกลางคืน ไขกล่องเหล็กใต้เตียง (414)';
    if (!f.unlockedFloor3) return 'ตัดโซ่ทางขึ้นชั้น 3 ที่บันไดฝั่งขวาชั้น 2';
    return 'ตรวจดาดฟ้า & เข้าห้อง 304 เพื่อเปิดโปงความจริงทั้งหมด';
  }

  private updateHUD(): void {
    const totalM = Math.floor(this.state.gameMinutes) % 1440;
    this.hudClock.textContent = `${String(Math.floor(totalM / 60)).padStart(2, '0')}:${String(totalM % 60).padStart(2, '0')}`;
    const period = this.world.getTimePeriod(this.state.gameMinutes);
    const periodMap: Record<TimePeriod, string> = {
      dawn: 'รุ่งสาง',
      morning: 'เช้า',
      noon: 'เที่ยง',
      evening: 'เย็น',
      night: 'กลางคืน',
    };
    this.hudPeriod.textContent = periodMap[period];
    const weatherMap: Record<WeatherType, string> = {
      clear: 'โปร่ง',
      windy: 'ลมแรง',
      rain: 'ฝนตก',
      storm: 'พายุฟ้าคะนอง',
    };
    this.hudWeather.textContent = weatherMap[this.state.weather];
    this.hudLocation.textContent = this.getCurrentRoomLabel();
    this.hudSanityVal.textContent = `${this.state.sanity}%`;
    this.hudSanityFill.style.width = `${this.state.sanity}%`;
    this.sanityOverlay.classList.toggle('low-sanity', this.state.sanity <= 55 && this.state.sanity > 25);
    this.sanityOverlay.classList.toggle('critical-sanity', this.state.sanity <= 25);
    const hint = this.getQuestHint();
    this.hudQuest.textContent = `เป้าหมาย: ${hint}`;
    if (isTouchControlViewport()) {
      this.hudNav.textContent = isDetectiveModeEnabled()
        ? 'โหมดสืบสวน 3D — หาเบาะแสด้วยตัวเอง'
        : 'ลากจอหมุนมุมมอง • ใช้จอยซ้ายเดิน';
    } else {
      this.hudNav.textContent = isDetectiveModeEnabled()
        ? 'โหมดสืบสวน 3D 360° — กด [V] สลับ 1P/3P'
        : 'กด [V] สลับ 1P/3P • กด [E] เปิดประตู/สำรวจ • กด [F] ไฟฉาย';
    }
  }

  private loop(now: number): void {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (!this.paused) {
      const canMove = !this.modalOpen && this.activeDialogue.length === 0 && !this.cutscene.isPlaying();
      const isTouch = isTouchControlViewport();
      this.mobileControls.classList.toggle('overlay-paused', !canMove);
      this.interactPrompt.classList.toggle('overlay-paused', !canMove);
      this.invBar.classList.toggle('overlay-paused', !canMove);
      this.controller.updateHintVisibility(isTouch, !canMove);

      let forward = 0;
      let strafe = 0;
      if (canMove) {
        if (this.codes.has('KeyW') || this.codes.has('ArrowUp')) forward += 1;
        if (this.codes.has('KeyS') || this.codes.has('ArrowDown')) forward -= 1;
        if (this.codes.has('KeyA') || this.codes.has('ArrowLeft')) strafe -= 1;
        if (this.codes.has('KeyD') || this.codes.has('ArrowRight')) strafe += 1;
        forward += this.touchMoveZ + this.joyForward;
        strafe += this.touchMoveDir + this.joyStrafe;
      }
      const sprint = !this.isCrouching && (this.codes.has('ShiftLeft') || this.codes.has('ShiftRight') || this.isSprintingTouch || this.joySprint);
      const isMoving = this.controller.step(dt, this.playerPos, {
        forward,
        strafe,
        sprint,
        crouch: this.isCrouching,
      });

      if (isMoving) {
        this.stepTimer -= dt;
        if (this.stepTimer <= 0 && !this.isCrouching) {
          this.stepTimer = sprint ? 0.28 : 0.42;
          const fl = this.getCurrentFloor();
          const surf =
            fl === 0 && this.playerPos.z > 3.2 && (this.state.weather === 'rain' || this.state.weather === 'storm')
              ? 'wet'
              : fl === 3
                ? 'wood'
                : 'concrete';
          this.sound.playFootstep(surf);
        }
      }

      const prevMin = Math.floor(this.state.gameMinutes);
      this.state.gameMinutes += dt * 1.4;
      if (this.state.gameMinutes >= 1440) {
        this.state.gameMinutes -= 1440;
        this.state.day += 1;
      }
      if (Math.floor(this.state.gameMinutes) !== prevMin) this.updateHUD();

      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 50 + Math.random() * 45;
        const r = Math.random();
        this.state.weather = r < 0.28 ? 'clear' : r < 0.54 ? 'windy' : r < 0.82 ? 'rain' : 'storm';
        this.updateHUD();
      }

      this.autoSaveTimer -= dt;
      if (this.autoSaveTimer <= 0) {
        this.autoSaveTimer = 6;
        this.saveGame();
      }

      if (this.primVisibleTimer > 0 && !this.chaseActive) {
        this.primVisibleTimer -= dt;
      }

      const period = this.world.getTimePeriod(this.state.gameMinutes);
      if (canMove) {
        this.evaluateGhostAndRules(dt, period);
      }

      // Raycast interactable target from crosshair
      this.activeTargetId = canMove ? this.world.raycastInteractable(this.playerPos, 2.85) : null;
      const meta = this.activeTargetId ? this.getInteractMeta(this.activeTargetId) : null;
      const hasTarget = Boolean(meta && canMove);
      this.crosshairEl.classList.toggle('has-target', hasTarget);
      this.touchInteract.classList.toggle('has-target', hasTarget);
      if (meta && canMove) {
        this.interactPrompt.classList.remove('hidden');
        this.setInteractPromptLabel(meta.label);
      } else {
        this.interactPrompt.classList.add('hidden');
      }

      // Spatial 3D audio for Prim ghost relative to player camera yaw
      const showPrim = this.primVisibleTimer > 0 || this.chaseActive;
      if (showPrim) {
        const dx = this.primPos.x - this.playerPos.x;
        const dz = this.primPos.z - this.playerPos.z;
        const rightX = Math.cos(this.controller.yaw);
        const rightZ = -Math.sin(this.controller.yaw);
        const projectedRight = dx * rightX + dz * rightZ;
        this.sound.setGhostSpatialPan(projectedRight, 0);
      } else {
        this.sound.setGhostSpatialPan(null, 0);
      }
      this.sound.updateAmbience(
        dt,
        this.state.weather,
        period,
        this.chaseActive ? Math.min(20, this.state.sanity) : this.state.sanity,
        Math.min(3, this.getCurrentFloor()) as FloorIndex,
        this.chaseActive
      );

      this.world.update({
        dt,
        playerPos: this.playerPos,
        playerYaw: this.controller.yaw,
        playerPitch: this.controller.pitch,
        isFirstPerson: this.controller.isFirstPerson,
        isMoving,
        isSprinting: sprint,
        isCrouching: this.isCrouching,
        flashlightOn: this.state.flashlightOn,
        gameMinutes: this.state.gameMinutes,
        weather: this.state.weather,
        breakerTripped: this.state.flags.breakerTripped,
        unlockedFloor3: this.state.flags.unlockedFloor3,
        unlockedRoom304: this.state.flags.unlockedRoom304,
        offeredRedFanta: this.state.flags.offeredRedFanta,
        gotTools: this.state.inventory.includes('wire_cutter') && this.state.inventory.includes('screwdriver'),
        gotCctvCard: this.state.flags.gotCctvCard,
        gotPrimDiary: this.state.flags.gotPrimDiary,
        room204BoxUnlocked: this.state.flags.room204BoxUnlocked,
        showTom: period !== 'night',
        showPrim,
        primChasing: this.chaseActive,
        primPos: this.primPos,
        sanity: this.state.sanity,
        bathStallSlammed: this.bathStallSlammed,
      });
    }

    if (this.running) {
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  }
}
