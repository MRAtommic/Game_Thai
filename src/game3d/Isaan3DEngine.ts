import * as THREE from 'three';
import { drawCh2CharacterCanvas } from '../art/Chapter2Sprites';
import { drawItemIconDataUrl } from '../art/TextureFactory';
import { SoundEngine } from '../audio/SoundEngine';
import { CH2_CLUES, CH2_ITEMS, CH2_RULES, CH2_ZONE_NAMES } from '../data/chapter2Data';
import { BaseChapterEngine } from '../game/BaseChapterEngine';
import {
  Ch2MiniGameHost,
  launchIsaanFishingMiniGame,
  openCh2HuntVictoryModal,
  openJeTanStoreModal,
  openSongthaewTransitModal,
} from '../game/Chapter2MiniGames';
import { evaluateChapterRank, resetChapterRelations } from '../game/NpcTrustSystem';
import { isTouchControlViewport, safeStorageGet, safeStorageSet } from '../game/SharedGameUtils';
import {
  buildEndingModalHtml,
  buildMapModalHtml,
  buildNotebookModalHtml,
  buildRulesModalHtml,
  buildSleepModalHtml,
} from '../game/SharedModalBuilders';
import { DialogueLine, TimePeriod } from '../types';
import { clearDialogueHistory } from '../ui/DialogueEnhancer';
import { setTouchButtonIcon } from '../ui/HudIcons';
import { renderSharedInventoryBar } from '../ui/InventoryBar';
import { Isaan3DWorld, IsaanVillageMood } from '../world3d/isaan/Isaan3DWorld';
import {
  ISAAN3D_MAX_X,
  ISAAN3D_MIN_X,
  ISAAN3D_WALK_MAX_Z,
  ISAAN3D_WALK_MIN_Z,
} from '../world3d/isaan/Isaan3DShared';
import { Dorm3DController } from './Dorm3DController';

const SAVE_CH2_3D_KEY = 'reuan_chan_ch2_3d_save_v1';

interface Ch2Flags3D {
  talkedMomIntro: boolean;
  talkedButcher: boolean;
  talkedFishVendor: boolean;
  talkedHerbalVendor: boolean;
  talkedYaiSai: boolean;
  talkedMonk: boolean;
  inspectedBloodJar: boolean;
  inspectedUrn4: boolean;
  inspectedMidwifeLedger: boolean;
  inspectedTorsoJar: boolean;
  installedJujubeThorns: boolean;
  hasCamera: boolean;
  hasShotgun: boolean;
  hasBlessedAmulet: boolean;
  krasueBanished: boolean;
  endingReached: string | null;
}

interface Ch2SaveState3D {
  day: number;
  timePeriod: TimePeriod;
  sanity: number;
  baht: number;
  stamina: number;
  battery: number;
  ammo: number;
  photosTaken: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  flashlightOn: boolean;
  ridingBike: boolean;
  inventory: string[];
  clues: string[];
  flags: Ch2Flags3D;
}

interface InteractMeta {
  label: string;
  onInteract: () => void;
}

const DEFAULT_FLAGS = (): Ch2Flags3D => ({
  talkedMomIntro: false,
  talkedButcher: false,
  talkedFishVendor: false,
  talkedHerbalVendor: false,
  talkedYaiSai: false,
  talkedMonk: false,
  inspectedBloodJar: false,
  inspectedUrn4: false,
  inspectedMidwifeLedger: false,
  inspectedTorsoJar: false,
  installedJujubeThorns: false,
  hasCamera: true,
  hasShotgun: false,
  hasBlessedAmulet: false,
  krasueBanished: false,
  endingReached: null,
});

/**
 * Full 360-degree 3D Isaan Village Engine ("บ้านทุ่งผีกระสือ")
 * Supports [V] 1P/3P toggle, [B] 3D rideable bicycle, [C] 3D evidence photo capture,
 * [G] Krasue repel/shotgun, seamless walk-in interiors, Act 1-5 story & 5-wave 3D Krasue Hunt Mode.
 */
export class Isaan3DEngine extends BaseChapterEngine {
  private world: Isaan3DWorld;
  private controller: Dorm3DController;
  private state: Ch2SaveState3D;

  private playerPos = new THREE.Vector3(0.0, 0, 1.2);
  private isCrouching = false;
  private isHidden = false;
  private joyForward = 0;
  private joyStrafe = 0;
  private joySprint = false;
  private joyTouchId: number | null = null;
  private joyRawTouchId: number | null = null;
  private stepTimer = 0;
  private autoSaveTimer = 8;
  private rafStarted = false;

  // Krasue 3D Boss & Hunt Mode state
  private huntMode = false;
  private huntWave = 1;
  private krasueActive = false;
  private krasueHp = 3;
  private krasuePos = new THREE.Vector3(48, 2.2, -12);
  private krasueRecoilFlash = 0;
  private krasueStunTimer = 0;
  private krasueSpawnTimer = 14;
  private shootCooldown = 0;

  private activeTargetId: string | null = null;

  // Shared 3D HUD DOM refs
  private titleScreen = document.getElementById('title-screen')!;
  private crosshairEl = document.getElementById('crosshair-3d')!;
  private touchLookZone = document.getElementById('touch-look-zone')!;
  private btnCamView = document.getElementById('btn-cam-view')!;
  private touchCamView = document.getElementById('touch-cam-view')!;
  private touchJoystick3d = document.getElementById('touch-joystick-3d')!;
  private touchJoystickKnob = document.getElementById('touch-joystick-knob')!;
  private touchCrouch3d = document.getElementById('touch-crouch-3d')!;
  private pointerLockHint = document.getElementById('pointer-lock-hint')!;
  private scareFlash = document.getElementById('scare-flash')!;
  private movedTouchButtons: Array<{ el: HTMLElement; parent: HTMLElement; next: ChildNode | null }> = [];

  constructor(canvas: HTMLCanvasElement, sharedSound?: SoundEngine, onExitToMenu?: () => void) {
    super(sharedSound ?? new SoundEngine(), onExitToMenu);
    this.world = new Isaan3DWorld(canvas);
    this.state = this.createNewState();

    this.controller = new Dorm3DController(
      canvas,
      this.world.camera,
      this.world.collider,
      this.ac.signal,
      () => !this.isUiBlocked(),
      (is1P) => {
        this.sound.playUIClick();
        this.showToast(is1P ? 'สลับเป็นมุมมองบุคคลที่ 1 (1P)' : 'สลับเป็นมุมมองบุคคลที่ 3 (3P)');
      }
    );

    this.bindInputs();
    this.bindHudButtons();
    this.setup3DHud();
    this.registerQuickSave(() => this.saveGame());
  }

  private createNewState(): Ch2SaveState3D {
    return {
      day: 1,
      timePeriod: 'evening',
      sanity: 100,
      baht: 120,
      stamina: 100,
      battery: 100,
      ammo: 6,
      photosTaken: 0,
      x: 0.0,
      y: 0,
      z: 1.2,
      yaw: 0,
      pitch: -0.04,
      flashlightOn: false,
      ridingBike: false,
      inventory: ['camera', 'inhaler', 'bicycle'],
      clues: [],
      flags: DEFAULT_FLAGS(),
    };
  }

  private isUiBlocked(): boolean {
    return this.modalOpen || this.activeDialogue.length > 0 || this.paused;
  }

  private showIsaanDialogue(lines: DialogueLine[]): void {
    this.controller.releasePointerLock();
    this.startDialogueWithHooks(lines, {
      dialect: 'isaan',
      drawPortrait: (ctx, line) => {
        const key = line.portrait === 'player' ? 'noom' : line.portrait === 'vendor' ? 'herbal_vendor' : line.portrait;
        if (key === 'narrator') return;
        const c = drawCh2CharacterCanvas(key as 'noom', 1);
        ctx.drawImage(c, 0, 0, 96, 96);
      },
    });
  }

  private advanceDialogueOrClose(): void {
    if (this.activeDialogue.length === 0) return;
    const cur = this.activeDialogue[this.dialogueIndex];
    if (cur?.choices && cur.choices.length > 0) return;
    const finishCb = cur?.onFinish;
    this.dialogueIndex += 1;
    if (this.dialogueIndex >= this.activeDialogue.length) {
      this.closeDialogueBase();
      finishCb?.();
    } else {
      finishCb?.();
      this.renderDialogueLine();
    }
  }

  private getVillageMood(): IsaanVillageMood {
    if (this.huntMode || this.state.flags.inspectedUrn4 || this.state.day >= 3) return 'lockdown';
    if (this.state.flags.inspectedBloodJar || this.state.timePeriod === 'night') return 'uneasy';
    return 'festive';
  }

  private resetJoystick3d(): void {
    this.joyTouchId = null;
    this.joyRawTouchId = null;
    this.joyForward = 0;
    this.joyStrafe = 0;
    this.joySprint = false;
    this.touchJoystick3d.classList.remove('is-sprinting');
    this.touchJoystickKnob.style.transform = 'translate(0px, 0px)';
  }

  private moveTouchBtnToRightRow(el: HTMLElement | null): void {
    const rightRow = this.touchCrouch3d.parentElement;
    if (!el || !rightRow || el.parentElement === rightRow) return;
    if (!this.movedTouchButtons.some((m) => m.el === el) && el.parentElement) {
      this.movedTouchButtons.push({ el, parent: el.parentElement, next: el.nextSibling });
    }
    rightRow.insertBefore(el, this.touchCrouch3d);
  }

  private syncMobileControls3d(isTouch: boolean): void {
    this.mobileControls.classList.toggle('hidden', !isTouch);
    this.touchLookZone.classList.toggle('hidden', !isTouch);
    this.touchJoystick3d.classList.toggle('hidden', !isTouch);
    this.touchCrouch3d.classList.toggle('hidden', !isTouch);
    this.touchCamView.classList.add('hidden');
    this.touchUp.classList.add('hidden');
    this.touchDown.classList.add('hidden');
    this.touchSprint.classList.add('hidden');

    if (isTouch) {
      // Place all active 3D Isaan buttons in the visible right-hand .touch-stair-row (NOT .touch-util-row which CSS hides in mode-3d!)
      this.moveTouchBtnToRightRow(this.touchFlashlight);
      this.moveTouchBtnToRightRow(this.touchBike);
      this.moveTouchBtnToRightRow(this.touchPhoto);
      this.moveTouchBtnToRightRow(this.touchShoot);

      this.touchFlashlight.classList.remove('hidden');
      this.touchBike?.classList.remove('hidden');
      this.touchPhoto?.classList.remove('hidden');
      const showShoot = this.huntMode || this.state.flags.hasShotgun;
      this.touchShoot?.classList.toggle('hidden', !showShoot);

      setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, this.state.flashlightOn);
      this.touchBike?.classList.toggle('active', this.state.ridingBike);
      this.touchCrouch3d.classList.toggle('active', this.isCrouching);
      this.touchInteract.textContent = 'สำรวจ';
    } else {
      this.touchFlashlight.classList.add('hidden');
      this.touchBike?.classList.add('hidden');
      this.touchPhoto?.classList.add('hidden');
      this.touchShoot?.classList.add('hidden');
    }
  }

  private setup3DHud(): void {
    document.body.classList.add('mode-3d');
    this.hudExtra?.classList.remove('hidden');
    this.crosshairEl.classList.remove('hidden');
    this.btnCamView.classList.remove('hidden');
    this.controller.syncModeUi();
    this.syncMobileControls3d(isTouchControlViewport());
  }

  private bindInputs(): void {
    const sig = { signal: this.ac.signal };
    this.dialogueBox.addEventListener(
      'click',
      (e) => {
        if ((e.target as HTMLElement).closest('.choice-btn')) return;
        this.advanceDialogueOrClose();
      },
      sig
    );
    this.modalClose.addEventListener('click', () => this.closeBaseModal(), sig);
    const syncLayout = () => {
      this.syncMobileControls3d(isTouchControlViewport());
    };
    window.addEventListener('resize', syncLayout, sig);
    window.addEventListener('orientationchange', () => setTimeout(syncLayout, 120), sig);
    window.visualViewport?.addEventListener('resize', syncLayout, sig);
    window.addEventListener('reuan-touch-controls-changed', syncLayout, sig);
    window.addEventListener(
      'blur',
      () => {
        this.codes.clear();
        this.resetJoystick3d();
      },
      sig
    );

    window.addEventListener(
      'keydown',
      (e) => {
        this.codes.add(e.code);
        if (this.activeDialogue.length > 0) {
          if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
            e.preventDefault();
            this.advanceDialogueOrClose();
          }
          return;
        }
        if (this.modalOpen) {
          if (e.code === 'Escape') this.closeBaseModal();
          return;
        }
        if (e.code === 'KeyV') {
          this.controller.togglePerspective();
        } else if (e.code === 'KeyF') {
          this.toggleFlashlight();
        } else if (e.code === 'KeyE') {
          this.handleInteract();
        } else if (e.code === 'KeyB') {
          this.toggleBicycle();
        } else if (e.code === 'KeyC') {
          this.take3DPhotoEvidence();
        } else if (e.code === 'KeyG') {
          this.fireRepelWeapon();
        } else if (e.code === 'KeyJ') {
          this.openNotebookModal();
        } else if (e.code === 'KeyM') {
          this.openMapModal();
        } else if (e.code === 'KeyR') {
          this.openRulesModal();
        }
      },
      sig
    );

    window.addEventListener('keyup', (e) => this.codes.delete(e.code), sig);

    // Virtual Joystick for Mobile 3D (matches Dorm3DEngine deadzone + centered knob transform!)
    const updateJoy = (clientX: number, clientY: number) => {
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
      (e) => {
        if (this.joyTouchId !== null || this.joyRawTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        e.preventDefault();
        e.stopPropagation();
        this.sound.init();
        this.joyRawTouchId = t.identifier;
        updateJoy(t.clientX, t.clientY);
      },
      { signal: this.ac.signal, passive: false }
    );
    window.addEventListener(
      'touchmove',
      (e) => {
        if (this.joyRawTouchId === null || this.joyTouchId !== null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.joyRawTouchId) {
            e.preventDefault();
            updateJoy(t.clientX, t.clientY);
            break;
          }
        }
      },
      { signal: this.ac.signal, passive: false }
    );
    const endRawJoy = (e: TouchEvent) => {
      if (this.joyRawTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.joyRawTouchId) {
          this.resetJoystick3d();
          break;
        }
      }
    };
    window.addEventListener('touchend', endRawJoy, sig);
    window.addEventListener('touchcancel', endRawJoy, sig);

    this.touchJoystick3d.addEventListener(
      'pointerdown',
      (e) => {
        if (this.joyTouchId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        this.sound.init();
        this.joyRawTouchId = null;
        this.joyTouchId = e.pointerId;
        try {
          this.touchJoystick3d.setPointerCapture(e.pointerId);
        } catch {}
        updateJoy(e.clientX, e.clientY);
      },
      sig
    );
    window.addEventListener(
      'pointermove',
      (e) => {
        if (this.joyTouchId !== e.pointerId) return;
        e.preventDefault();
        updateJoy(e.clientX, e.clientY);
      },
      sig
    );
    const endJoy = (e: PointerEvent) => {
      if (this.joyTouchId !== e.pointerId) return;
      this.resetJoystick3d();
    };
    window.addEventListener('pointerup', endJoy, sig);
    window.addEventListener('pointercancel', endJoy, sig);
    this.touchJoystick3d.addEventListener('lostpointercapture', endJoy, sig);
  }

  private bindHudButtons(): void {
    const sig = { signal: this.ac.signal };
    this.btnFlashlight.addEventListener('click', () => this.toggleFlashlight(), sig);
    this.btnNotebook.addEventListener('click', () => this.openNotebookModal(), sig);
    this.btnMap.addEventListener('click', () => this.openMapModal(), sig);
    this.btnRules.addEventListener('click', () => this.openRulesModal(), sig);
    this.btnCamView.addEventListener('click', () => this.controller.togglePerspective(), sig);
    this.touchCamView.addEventListener('click', () => {
      this.sound.init();
      this.controller.togglePerspective();
    }, sig);
    this.touchFlashlight.addEventListener('click', () => {
      this.sound.init();
      this.toggleFlashlight();
    }, sig);
    this.touchInteract.addEventListener('click', () => {
      this.sound.init();
      if (this.activeDialogue.length > 0) this.advanceDialogueOrClose();
      else this.handleInteract();
    }, sig);
    this.interactPrompt.addEventListener('click', () => {
      this.sound.init();
      if (this.activeDialogue.length === 0 && !this.modalOpen) this.handleInteract();
    }, sig);
    this.touchBike?.addEventListener('click', () => {
      this.sound.init();
      this.toggleBicycle();
    }, sig);
    this.touchPhoto?.addEventListener('click', () => {
      this.sound.init();
      this.take3DPhotoEvidence();
    }, sig);
    this.touchShoot?.addEventListener('click', () => {
      this.sound.init();
      this.fireRepelWeapon();
    }, sig);
    this.touchCrouch3d.addEventListener(
      'click',
      () => {
        this.sound.init();
        this.isCrouching = !this.isCrouching;
        this.touchCrouch3d.classList.toggle('active', this.isCrouching);
        this.showToast(this.isCrouching ? 'ย่อตัวลงแล้ว' : 'ยืนขึ้นปกติ');
      },
      sig
    );
  }

  public startNewGame(): void {
    this.huntMode = false;
    resetChapterRelations('ch2');
    clearDialogueHistory();
    this.state = this.createNewState();
    this.playerPos.set(0.0, 0, 1.2);
    this.controller.yaw = 0;
    this.controller.pitch = -0.04;
    this.bootSession();
    this.showIsaanDialogue([
      {
        speaker: 'หนุ่ม (โหมด 3D 360°)',
        role: 'ผู้กลับบ้านทุ่ง',
        portrait: 'player',
        text: 'กลับมาถึงบ้านทุ่งอีสานแล้ว... เดินขึ้นบันไดบ้านไม้ยกใต้ถุนไปหาแม่คำกับน้องสาว หรือกด [B] ปั่นจักรยานสำรวจหมู่บ้านได้เลย',
      },
      {
        speaker: 'ระบบควบคุม 3D',
        role: 'คำแนะนำ',
        portrait: 'narrator',
        text: 'กด [V] สลับมุมกล้อง 1P/3P • กด [B] ขี่/ลงจักรยาน • กด [C] ถ่ายรูปหลักฐาน • กด [G] ยิงไล่กระสือ • กด [F] ไฟฉาย',
        onFinish: () => this.saveGame(),
      },
    ]);
  }

  public continueGame(): void {
    this.huntMode = false;
    const raw = safeStorageGet(localStorage, SAVE_CH2_3D_KEY);
    if (!raw) {
      this.startNewGame();
      return;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<Ch2SaveState3D>;
      this.state = {
        ...this.createNewState(),
        ...parsed,
        flags: { ...DEFAULT_FLAGS(), ...(parsed.flags ?? {}) },
      };
      const safeX = Number.isFinite(this.state.x)
        ? THREE.MathUtils.clamp(this.state.x, ISAAN3D_MIN_X + 1, ISAAN3D_MAX_X - 1)
        : 0.0;
      const safeZ = Number.isFinite(this.state.z)
        ? THREE.MathUtils.clamp(this.state.z, ISAAN3D_WALK_MIN_Z + 1, ISAAN3D_WALK_MAX_Z - 1)
        : 1.2;
      const safeY = Number.isFinite(this.state.y) && this.state.y >= 0 ? this.state.y : 0;
      this.playerPos.set(safeX, safeY, safeZ);
      this.controller.yaw = Number.isFinite(this.state.yaw) ? this.state.yaw : 0;
      this.controller.pitch = Number.isFinite(this.state.pitch) ? this.state.pitch : -0.04;
      this.world.setJujubeThornsVisible(this.state.flags.installedJujubeThorns);
    } catch {
      this.state = this.createNewState();
    }
    this.bootSession();
  }

  public startKrasueHuntMode(): void {
    this.huntMode = true;
    this.huntWave = 1;
    this.state = this.createNewState();
    this.state.timePeriod = 'night';
    this.state.flashlightOn = true;
    this.state.flags.hasShotgun = true;
    this.state.ammo = 15;
    this.state.inventory = ['camera', 'inhaler'];
    this.playerPos.set(14.0, 0, 1.5);
    this.controller.yaw = 0;
    this.bootSession();
    this.spawnKrasueForWave();
    this.showToast('โหมดล่ากระสือ 3D 360° — ระลอกที่ 1/5! เล็งเป้าแล้วกด [G] ยิงลูกซอง!');
  }

  private bootSession(): void {
    this.sound.init();
    this.running = true;
    this.paused = false;
    this.titleScreen.classList.add('hidden');
    this.hudTop.classList.remove('hidden');
    this.invBar.classList.remove('hidden');
    this.mobileControls.classList.remove('overlay-paused');
    this.interactPrompt.classList.remove('overlay-paused');
    this.invBar.classList.remove('overlay-paused');
    this.syncMobileControls3d(isTouchControlViewport());
    // Position camera cleanly at eye height BEFORE the very first frame (prevents underground spawn view!)
    this.controller.step(0, this.playerPos, { forward: 0, strafe: 0, sprint: false, crouch: false });
    this.syncHud();
    this.renderInventory();
    if (!this.rafStarted) {
      this.rafStarted = true;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  private saveGame(): void {
    if (this.huntMode) return;
    this.state.x = this.playerPos.x;
    this.state.y = this.playerPos.y;
    this.state.z = this.playerPos.z;
    this.state.yaw = this.controller.yaw;
    this.state.pitch = this.controller.pitch;
    safeStorageSet(localStorage, SAVE_CH2_3D_KEY, JSON.stringify(this.state));
  }

  private getMiniGameHost(): Ch2MiniGameHost {
    return {
      sound: this.sound,
      modalBody: this.modalBody,
      isModalOpen: () => this.modalOpen,
      openModal: (title, html) => {
        this.controller.releasePointerLock();
        this.openModal(title, html);
      },
      closeModal: () => this.closeBaseModal(),
      setCleanup: (fn) => {
        this.miniGameCleanup = fn;
      },
    };
  }

  private addItem(id: string): void {
    if (!this.state.inventory.includes(id)) {
      this.state.inventory.push(id);
      this.sound.playPickup();
      const item = CH2_ITEMS[id];
      if (item) this.showToast(`ได้รับไอเทม: ${item.name}`);
      this.renderInventory();
    }
  }

  private addClue(id: string): void {
    if (!this.state.clues.includes(id)) {
      this.state.clues.push(id);
      this.sound.playClueChime();
      const clue = CH2_CLUES[id];
      if (clue) this.showToast(`บันทึกเบาะแสใหม่: ${clue.title}`);
    }
  }

  private toggleFlashlight(): void {
    if (this.state.battery <= 0.5) {
      this.showToast('แบตเตอรี่ไฟฉายหมด! ซื้อถ่านตรากบที่ร้านเจ๊แตน หรือนอนพักบนเรือน');
      this.state.flashlightOn = false;
      return;
    }
    this.state.flashlightOn = !this.state.flashlightOn;
    this.sound.playSwitchClick();
    setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, this.state.flashlightOn);
    this.syncHud();
  }

  private toggleBicycle(): void {
    if (this.state.ridingBike) {
      this.state.ridingBike = false;
      this.touchBike?.classList.remove('active');
      this.sound.playUIClick();
      this.showToast('ลงจากจักรยานแล้ว');
      return;
    }
    if (this.playerPos.y > 0.35) {
      this.showToast('ไม่สามารถขี่จักรยานบนเรือนหรือบันไดได้');
      return;
    }
    this.state.ridingBike = true;
    this.isCrouching = false;
    this.touchBike?.classList.add('active');
    this.touchCrouch3d.classList.remove('active');
    this.sound.playBicycleBell();
    this.showToast(
      isTouchControlViewport()
        ? 'ขึ้นปั่นจักรยาน 3D แล้ว! แตะปุ่มจักรยานเพื่อลง'
        : 'ขึ้นปั่นจักรยาน 3D แล้ว! (กด [B] เพื่อลง)'
    );
  }

  private take3DPhotoEvidence(): void {
    this.sound.playCameraShutter();
    this.state.photosTaken += 1;
    this.scareFlash.classList.add('active');
    setTimeout(() => this.scareFlash.classList.remove('active'), 110);

    if (this.krasueActive && this.krasuePos.distanceTo(this.playerPos) < 22) {
      this.addClue('krasue_photo');
      this.showToast('ถ่ายภาพหลักฐานผีกระสือ 3D สำเร็จ! (+เบาะแสสำคัญ)');
    } else if (Math.abs(this.playerPos.x - 120.5) < 7) {
      this.addClue('urn_photo');
      this.showToast('ถ่ายภาพหลักฐานโกศอัฐิ #4 สำเร็จ!');
    } else {
      this.showToast(`ถ่ายภาพบันทึกบรรยากาศบ้านทุ่ง (รวม ${this.state.photosTaken} ภาพ)`);
    }
    this.syncHud();
  }

  private fireRepelWeapon(): void {
    if (this.shootCooldown > 0) return;
    if (this.state.ammo <= 0) {
      this.showToast('กระสุนหมดแล้ว!');
      return;
    }
    this.shootCooldown = 0.65;
    this.state.ammo -= 1;
    this.controller.addShake(0.09);
    this.sound.playShotgunBlast();
    this.scareFlash.classList.add('active');
    setTimeout(() => this.scareFlash.classList.remove('active'), 90);

    if (this.krasueActive) {
      const toKrasue = this.krasuePos.clone().sub(this.world.camera.position);
      const dist = toKrasue.length();
      const camDir = new THREE.Vector3();
      this.world.camera.getWorldDirection(camDir);
      const aimDot = toKrasue.normalize().dot(camDir);

      if (dist < 26 && aimDot > 0.86) {
        this.krasueHp -= 1;
        this.krasueRecoilFlash = 0.45;
        this.krasueStunTimer = 1.6;
        this.krasuePos.addScaledVector(camDir, 4.5);
        if (this.krasueHp <= 0) {
          this.onKrasueDefeated();
        } else {
          this.showToast(`ยิงโดนกระสือ! (เหลือพลัง ${this.krasueHp})`);
        }
      } else {
        this.showToast('ยิงพลาดเป้า! เล็งจุดกลางจอไปที่หัวกระสือแล้วกด [G]');
      }
    } else {
      this.showToast('ยิงปืนลูกซองขึ้นฟ้าไล่สิ่งชั่วร้าย');
    }
    this.syncHud();
  }

  private spawnKrasueForWave(): void {
    this.krasueActive = true;
    this.krasueHp = 2 + this.huntWave;
    const side = Math.random() > 0.5 ? 1 : -1;
    this.krasuePos.set(
      THREE.MathUtils.clamp(this.playerPos.x + side * 22, -105, 125),
      2.3,
      -5.0 + Math.random() * 6.0
    );
  }

  private onKrasueDefeated(): void {
    this.krasueActive = false;
    if (this.huntMode) {
      if (this.huntWave >= 5) {
        openCh2HuntVictoryModal(
          this.getMiniGameHost(),
          this.state.sanity,
          this.state.ammo,
          () => this.startKrasueHuntMode(),
          () => this.onExitToMenu()
        );
      } else {
        this.huntWave += 1;
        this.state.ammo += 4;
        this.showToast(`กำจัดกระสือสำเร็จ! เตรียมรับมือระลอกที่ ${this.huntWave}/5 (+4 กระสุน)`);
        this.krasueSpawnTimer = 3.5;
      }
    } else {
      this.state.flags.krasueBanished = true;
      this.showToast('ผีกระสือกรีดร้องแล้วลอยหนีหายเข้าไปในป่าช้า!');
    }
  }

  private getInteractMeta(id: string): InteractMeta | null {
    const f = this.state.flags;
    switch (id) {
      case 'door_stilt_house':
        return {
          label: 'เปิด/ปิด ประตูเรือนไม้ยกใต้ถุน',
          onInteract: () => {
            this.world.toggleDoor(id);
            this.sound.playDoorCreak();
          },
        };
      case 'door_ubosot_main':
        return {
          label: 'เปิด/ปิด ประตูอุโบสถวัดป่าบ้านทุ่ง',
          onInteract: () => {
            this.world.toggleDoor(id);
            this.sound.playDoorCreak();
          },
        };
      case 'door_kuti':
        return {
          label: 'เปิด/ปิด ประตูกุฏิหลวงพี่',
          onInteract: () => {
            this.world.toggleDoor(id);
            this.sound.playDoorCreak();
          },
        };
      case 'door_midwife_hut':
        return {
          label: 'เปิด/ปิด ประตูกระต๊อบร้างหมอตำแย',
          onInteract: () => {
            this.world.toggleDoor(id);
            this.sound.playDoorCreak();
          },
        };
      case 'parked_bicycle':
        return {
          label: 'ขึ้นปั่นจักรยาน [B]',
          onInteract: () => this.toggleBicycle(),
        };
      case 'npc_mom':
        return {
          label: 'คุยกับแม่คำ (บนเรือน)',
          onInteract: () => {
            f.talkedMomIntro = true;
            this.addClue('mom_warning');
            this.showIsaanDialogue([
              {
                speaker: 'แม่คำ',
                role: 'แม่ของหนุ่ม',
                portrait: 'vendor',
                text: 'กลับมาแล้วบ่ลูกหนุ่ม ช่วงนี้กลางคืนหมู่บ้านเงียบผิดปกติ ห้ามออกนอกบ้านหลังค่ำเด้อ ถ้าจะไปตลาดแวะซื้อหนามพุทราจากตาชมมาติดหน้าต่างบ้านนำ',
                onFinish: () => this.saveGame(),
              },
            ]);
          },
        };
      case 'npc_sister':
        return {
          label: 'คุยกับน้องสาว (บนเรือน)',
          onInteract: () => {
            this.showIsaanDialogue([
              {
                speaker: 'น้องสาว',
                role: 'น้องสาวของหนุ่ม',
                portrait: 'player',
                text: 'พี่หนุ่ม... เมื่อคืนหนูเห็นดวงไฟสีเขียวแดงลอยผ่านหน้าต่างด้านข้าง น่ากลัวมากเลย พี่รีบไปหาหนามพุทรามาติดไว้นะ!',
              },
            ]);
          },
        };
      case 'grandma_portrait':
        return {
          label: 'ดูรูปถ่ายยายบุญมา',
          onInteract: () => {
            this.addClue('grandma_boonma');
            this.showIsaanDialogue([
              {
                speaker: 'หนุ่ม',
                role: 'ลูกชายบ้านทุ่ง',
                portrait: 'player',
                text: 'รูปถ่ายยายบุญมา... ดวงตายายดูเศร้าเหมือนกำลังเตือนอะไรบางอย่างเกี่ยวกับสายเลือดของบ้านเรา',
              },
            ]);
          },
        };
      case 'haunted_window':
        return {
          label: f.installedJujubeThorns ? 'ตรวจหนามพุทราที่ติดไว้แล้ว' : 'ติดหนามพุทราป้องกันกระสือที่หน้าต่าง',
          onInteract: () => {
            if (f.installedJujubeThorns) {
              this.showToast('ติดหนามพุทราป้องกันหน้าต่างเรียบร้อยแล้ว');
              return;
            }
            if (this.state.inventory.includes('jujube_thorns')) {
              f.installedJujubeThorns = true;
              this.world.setJujubeThornsVisible(true);
              this.sound.playPickup();
              this.showToast('ติดหนามพุทราป้องกันกระสือที่หน้าต่างเรียบร้อย!');
              this.saveGame();
            } else {
              this.showToast('ต้องไปขอ "หนามพุทรา" จากแผงสมุนไพรตาชมในตลาดสดก่อน');
            }
          },
        };
      case 'stilt_house_bed':
        return {
          label: 'พักผ่อน / เปลี่ยนช่วงเวลา (ฟื้นแบตไฟฉาย 100%)',
          onInteract: () => {
            this.controller.releasePointerLock();
            const html = buildSleepModalHtml(
              'เลือกช่วงเวลาที่ต้องการพักผ่อน (ชาร์จไฟฉายเต็ม 100% & ฟื้นแรงกายเต็ม):',
              [
                { attr: 'data-period', value: 'morning', label: 'พักถึงเช้า (กลางวัน)', icon: 'sun', primary: true },
                { attr: 'data-period', value: 'evening', label: 'พักถึงยามเย็น (งานวัดเปิดไฟ)', icon: 'flame' },
                { attr: 'data-period', value: 'night', label: 'รอจนกลางคืน (กระสือออกล่า)', icon: 'moon' },
              ],
              'btn-save-now'
            );
            this.openModal('มุ้งนอนบนเรือนไม้', html);
            this.modalBody.querySelectorAll<HTMLButtonElement>('[data-period]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const next = btn.dataset.period as TimePeriod;
                this.closeBaseModal();
                this.setTimePeriodAndRest(next);
              });
            });
            document.getElementById('btn-save-now')?.addEventListener('click', () => {
              this.saveGame();
              this.closeBaseModal();
              this.showToast('บันทึกความคืบหน้าด่านอีสาน 3D แล้ว');
            });
          },
        };
      case 'hide_dragon_jars':
      case 'hide_bamboo':
        return {
          label: this.isHidden ? 'ออกจากที่ซ่อน' : 'ซ่อนตัวจากผีกระสือ',
          onInteract: () => {
            this.isHidden = !this.isHidden;
            this.showToast(this.isHidden ? 'ซ่อนตัวเงียบๆ แล้ว (กระสือมองไม่เห็น)' : 'ออกมาจากที่ซ่อนแล้ว');
          },
        };
      case 'je_tan_store':
        return {
          label: 'ซื้อของร้านเจ๊แตน โชห่วย',
          onInteract: () => {
            openJeTanStoreModal(this.getMiniGameHost(), this.state.baht, (itemId, price) => {
              if (this.state.baht < price) {
                this.showToast('เงินไม่พอ! ไปตกปลาช่อนที่ท่าน้ำแล้วขายป้าบัวได้');
                return;
              }
              this.state.baht -= price;
              if (itemId === 'battery_cell') this.state.battery = Math.min(100, this.state.battery + 85);
              else if (itemId === 'inhaler') this.state.sanity = Math.min(100, this.state.sanity + 35);
              else if (itemId === 'red_soda') {
                this.state.sanity = Math.min(100, this.state.sanity + 30);
                this.state.stamina = 100;
              }
              this.sound.playPickup();
              this.closeBaseModal();
              this.syncHud();
              this.showToast('ซื้อของเรียบร้อยแล้ว!');
            });
          },
        };
      case 'songthaew_west':
      case 'songthaew_market':
      case 'songthaew_east':
        return {
          label: 'ขึ้นรถสองแถวเดินทางข้ามหมู่บ้าน',
          onInteract: () => {
            openSongthaewTransitModal(this.getMiniGameHost(), (destX) => {
              this.closeBaseModal();
              this.state.ridingBike = false;
              this.playerPos.set(destX, 0, 1.5);
              this.showToast(`ลงรถสองแถวที่จุดหมาย (${Math.round(destX)} ม.)`);
            });
          },
        };
      case 'npc_butcher':
        return {
          label: 'คุยกับเฮียตี๋ (เขียงหมู)',
          onInteract: () => {
            f.talkedButcher = true;
            this.addClue('butcher_blood');
            this.showIsaanDialogue([
              {
                speaker: 'เฮียตี๋ เขียงหมู',
                role: 'พ่อค้าเขียงหมู',
                portrait: 'worker',
                text: 'ช่วง 3 คืนมานี้เครื่องในหมูกับเลือดสดหลังร้านหายไปทุกคืนเลยว่ะหนุ่ม แถมมีกลิ่นคาวลอยไปทางบ้านยายสายด้วย!',
              },
            ]);
          },
        };
      case 'npc_fish_vendor':
        return {
          label: 'คุยกับป้าบัว (แผงปลาสด)',
          onInteract: () => {
            f.talkedFishVendor = true;
            if (this.state.inventory.includes('snakehead_fish')) {
              this.state.inventory = this.state.inventory.filter((x) => x !== 'snakehead_fish');
              this.state.baht += 60;
              this.renderInventory();
              this.syncHud();
              this.showToast('ขายปลาช่อนให้ป้าบัวได้ +60 บาท!');
              return;
            }
            this.showIsaanDialogue([
              {
                speaker: 'ป้าบัว แผงปลา',
                role: 'แม่ค้าตลาดสด',
                portrait: 'vendor',
                text: 'ถ้าหนุ่มจับปลาช่อนจากหนองน้ำบ้านทุ่งมาขาย ป้ารับซื้อตัวละ 60 บาทเลยนะ!',
              },
            ]);
          },
        };
      case 'npc_herbal_vendor':
        return {
          label: 'คุยกับตาชม (แผงสมุนไพร & หนามพุทรา)',
          onInteract: () => {
            f.talkedHerbalVendor = true;
            this.addItem('jujube_thorns');
            this.showIsaanDialogue([
              {
                speaker: 'ตาชม หมอสมุนไพร',
                role: 'ผู้เฒ่าบ้านทุ่ง',
                portrait: 'uncle',
                text: 'เอาหนามพุทรานี่ไปติดหน้าต่างเรือนไว้เด้อหนุ่ม ผีกระสือมันย่านหนามพุทราเพราะกลัวไส้เกี่ยวขาด!',
              },
            ]);
          },
        };
      case 'npc_yai_sai':
        return {
          label: 'คุยกับยายสาย',
          onInteract: () => {
            f.talkedYaiSai = true;
            this.addClue('yai_sai_secret');
            this.showIsaanDialogue([
              {
                speaker: 'ยายสาย',
                role: 'หญิงชราลึกลับ',
                portrait: 'prim',
                text: 'มึงมาแอบดูหยังแถวบ้านกู... คืนนี้อย่าเดินเฉียดป่าช้าโกศอัฐิเด็ดขาด ถ้ายังอยากมีชีวิตรอด!',
              },
            ]);
          },
        };
      case 'blood_jar':
        return {
          label: 'ตรวจโอ่งดินกลิ่นคาวเลือด',
          onInteract: () => {
            f.inspectedBloodJar = true;
            this.addClue('blood_jar_clue');
            this.showIsaanDialogue([
              {
                speaker: 'หนุ่ม',
                role: 'ผู้สืบสวน',
                portrait: 'player',
                text: 'กลิ่นคาวเลือดสดคละคลุ้งมาจากก้นโอ่ง... มีเศษผ้าเปื้อนเลือดกับรอยน้ำลายเหนียวๆ ติดขอบโอ่งด้วย!',
              },
            ]);
          },
        };
      case 'fishing_pier':
        return {
          label: 'ตกปลาช่อนริมสระบัว',
          onInteract: () => {
            launchIsaanFishingMiniGame(this.getMiniGameHost(), (perfect) => {
              if (perfect) {
                this.addItem('snakehead_fish');
                this.showToast('จับปลาช่อนตัวใหญ่ได้สำเร็จ! นำไปขายป้าบัวที่ตลาดได้ +60 ฿');
              } else {
                this.showToast('ปลาหลุดเบ็ดไปเสียก่อน ลองเหวี่ยงเบ็ดใหม่อีกครั้ง');
              }
            });
          },
        };
      case 'sai_sin_circle':
        return {
          label: 'สำรวจวงสายสิญจน์วัดป่า (เขตปลอดภัยกันกระสือ)',
          onInteract: () => {
            this.state.sanity = Math.min(100, this.state.sanity + 15);
            this.syncHud();
            this.showToast('อยู่ในวงสายสิญจน์อันศักดิ์สิทธิ์ — ผีกระสือไม่สามารถพุ่งเข้ามาได้ (+15% สติ)');
          },
        };
      case 'ubosot_altar':
        return {
          label: 'กราบพระประธานในอุโบสถ',
          onInteract: () => {
            this.state.sanity = Math.min(100, this.state.sanity + 25);
            this.syncHud();
            this.showToast('จิตใจสงบลงเมื่อกราบพระประธานวัดป่าบ้านทุ่ง (+25% สติ)');
          },
        };
      case 'ubosot_cabinet':
        return {
          label: 'เปิดดูตู้พระธรรมลายรดน้ำ',
          onInteract: () => {
            this.addClue('ancient_scroll');
            this.showIsaanDialogue([
              {
                speaker: 'บันทึกใบลานโบราณ',
                role: 'ตำนานบ้านทุ่ง',
                portrait: 'narrator',
                text: 'ตำนานกระสือบ้านทุ่ง: "ผู้สืบทายาทอาคมจะซ่อนร่างไร้หัวไว้ในกระต๊อบหมอตำแยท้ายป่าช้า หากทำลายอาคมที่โหลร่างเดิมได้ คำสาปจะสิ้นสุดลง"',
              },
            ]);
          },
        };
      case 'npc_monk':
        return {
          label: 'สนทนากับหลวงพี่ (ในกุฏิ)',
          onInteract: () => {
            f.talkedMonk = true;
            f.hasBlessedAmulet = true;
            f.hasShotgun = true;
            this.addItem('holy_amulet');
            this.state.ammo = Math.max(this.state.ammo, 8);
            this.showIsaanDialogue([
              {
                speaker: 'หลวงพี่วัดป่า',
                role: 'พระลูกวัดป่าบ้านทุ่ง',
                portrait: 'uncle',
                text: 'โยมหนุ่ม... อาตมามอบตะกรุดกันผีกับปืนลูกซองลงอาคมของสัปเหร่อเก่าให้ติดตัวไว้ กด [G] ยิงไล่กระสือได้ และจงไปสืบโกศอัฐิช่องที่ 4 กับกระต๊อบหมอตำแยท้ายป่าช้าเพื่อปิดตำนานนี้',
              },
            ]);
          },
        };
      case 'npc_medic':
        return {
          label: 'คุยกับหมออนามัย รพ.สต.',
          onInteract: () => {
            this.state.sanity = Math.min(100, this.state.sanity + 20);
            this.syncHud();
            this.showIsaanDialogue([
              {
                speaker: 'หมออนามัยบ้านทุ่ง',
                role: 'เจ้าหน้าที่สาธารณสุข',
                portrait: 'narrator',
                text: 'ช่วงนี้ชาวบ้านถูกสัตว์ประหลาดทำร้ายหลายคน แผลคล้ายรอยกรงเล็บและมีเมือกเรืองแสง หมอให้ยาบำรุงสติไว้ดูแลตัวเองด้วยนะ (+20% สติ)',
              },
            ]);
          },
        };
      case 'cemetery_urn_4':
        return {
          label: 'ตรวจโกศอัฐิช่องที่ 4 (ป่าช้า)',
          onInteract: () => {
            f.inspectedUrn4 = true;
            this.addClue('urn_4_truth');
            this.state.timePeriod = 'night';
            this.krasueActive = true;
            this.krasuePos.set(112.0, 2.4, -2.5);
            this.controller.addShake(0.12);
            this.sound.playThunder();
            this.showIsaanDialogue([
              {
                speaker: 'หนุ่ม',
                role: 'ผู้สืบสวน',
                portrait: 'player',
                text: 'ข้างในโกศ #4 ว่างเปล่า! มีเพียงผ้ายันต์อาคมเปื้อนเลือดชี้ไปทาง "กระต๊อบร้างหมอตำแย" ด้านตะวันออก... ระวัง! แสงสีเขียวกำลังพุ่งมา!',
              },
            ]);
          },
        };
      case 'midwife_ledger':
        return {
          label: 'อ่านสมุดบันทึกหมอตำแย',
          onInteract: () => {
            f.inspectedMidwifeLedger = true;
            this.addClue('midwife_ledger_clue');
            this.showIsaanDialogue([
              {
                speaker: 'สมุดบันทึกหมอตำแย',
                role: 'หลักฐานสำคัญ',
                portrait: 'narrator',
                text: 'ความจริงเปิดเผย: อาคมผีกระสือถูกส่งต่อผ่านโหลพิธีในกระต๊อบนี้เพื่อยื้อชีวิตคนรัก แต่กลับกลายเป็นคำสาปกลืนกินหมู่บ้าน!',
              },
            ]);
          },
        };
      case 'midwife_torso_jar':
        return {
          label: 'ทำลายโหลพิธีร่างกระสือ (ปิดฉากตำนานบ้านทุ่ง)',
          onInteract: () => {
            f.inspectedTorsoJar = true;
            f.endingReached = 'true_banish';
            this.krasueActive = false;
            this.saveGame();
            this.triggerEnding();
          },
        };
      case 'drunk_villager':
        return {
          label: 'คุยกับลุงทิดขี้เมา',
          onInteract: () => {
            this.showIsaanDialogue([
              {
                speaker: 'ลุงทิด',
                role: 'ชาวบ้าน',
                portrait: 'narrator',
                text: 'เอิ๊ก... เมื่อคืนข้าเห็นหัวคนมีไส้เรืองแสงลอยข้ามสระบัวไปทางป่าช้าจริงๆ นะโว้ยหนุ่ม อย่าหาว่าข้าเมา!',
              },
            ]);
          },
        };
      case 'takian_shrine':
      case 'paddy_shrine':
      case 'school_board':
      case 'banana_clump':
        return {
          label: 'สำรวจสถานที่',
          onInteract: () => {
            this.showToast('บรรยากาศรอบๆ เย็นยะเยือกและเงียบสงัดอย่างน่าประหลาด...');
          },
        };
      default:
        return null;
    }
  }

  private handleInteract(): void {
    if (!this.activeTargetId) return;
    const meta = this.getInteractMeta(this.activeTargetId);
    meta?.onInteract();
  }

  private setTimePeriodAndRest(next: TimePeriod): void {
    this.state.battery = 100;
    this.state.stamina = 100;
    this.state.sanity = Math.min(100, this.state.sanity + 25);
    if (next === 'morning') {
      this.state.day += 1;
      this.krasueActive = false;
    } else if (next === 'night') {
      this.state.flashlightOn = true;
      this.krasueSpawnTimer = 8;
    }
    this.state.timePeriod = next;
    this.syncHud();
    this.saveGame();
    this.showToast(
      next === 'night'
        ? 'เข้าสู่ยามค่ำคืน — ระวังผีกระสือออกหากิน!'
        : next === 'evening'
          ? 'เข้าสู่ยามเย็น — งานวัดเริ่มเปิดไฟแล้ว'
          : `เช้าวันใหม่ (วันที่ ${this.state.day}) — แบตไฟฉายชาร์จเต็ม 100%`
    );
  }

  private triggerEnding(): void {
    this.controller.releasePointerLock();
    const totalClues = Object.keys(CH2_CLUES).length;
    const rank = evaluateChapterRank({
      chapterId: 'ch2',
      endingType: 'true',
      cluesFound: this.state.clues.length,
      totalClues,
      sanity: this.state.sanity,
    });
    const html = buildEndingModalHtml(
      'บทสรุป — ปิดตำนานผีกระสือบ้านทุ่ง (โหมด 3D 360°)',
      '<p>คุณทำลายโหลพิธีในกระต๊อบหมอตำแยและปลดปล่อยหมู่บ้านทุ่งอีสานจากคำสาปได้สำเร็จ!</p>',
      rank.summaryHtml,
      `เบาะแส ${this.state.clues.length}/${totalClues} ชิ้น • ถ่ายภาพหลักฐาน ${this.state.photosTaken} ภาพ • สติ ${Math.round(this.state.sanity)}%`,
      [
        { id: 'ending-replay-btn', label: 'เล่นใหม่อีกครั้ง', primary: true },
        { id: 'ending-menu-btn', label: 'กลับหน้าหลัก' },
      ]
    );
    this.openModal('จบด่าน 2 — บ้านทุ่งผีกระสือ 3D', html);
    document.getElementById('ending-replay-btn')?.addEventListener('click', () => {
      this.closeBaseModal();
      this.startNewGame();
    });
    document.getElementById('ending-menu-btn')?.addEventListener('click', () => {
      this.closeBaseModal();
      this.onExitToMenu();
    });
  }

  private getCurrentZoneName(): string {
    const insideTag =
      this.playerPos.y > 1.8 && Math.abs(this.playerPos.x) < 6
        ? 'stilt_house'
        : this.playerPos.y > 0.7 && this.playerPos.x > 36 && this.playerPos.x < 45
          ? 'temple_sala'
          : this.playerPos.y > 0.8 && this.playerPos.x > 51 && this.playerPos.x < 58
            ? 'kuti'
            : this.playerPos.y > 0.4 && this.playerPos.x > 126
              ? 'midwife_hut'
              : 'outside';
    return CH2_ZONE_NAMES(this.playerPos.x, insideTag);
  }

  private syncHud(): void {
    const timeLabels: Record<TimePeriod, string> = {
      dawn: 'รุ่งสาง',
      morning: 'กลางวัน',
      noon: 'เที่ยงวัน',
      evening: 'ยามเย็น',
      night: 'กลางคืน',
    };
    this.hudClock.textContent = `วันที่ ${this.state.day}`;
    this.hudPeriod.textContent = timeLabels[this.state.timePeriod];
    this.hudWeather.textContent = this.getVillageMood() === 'lockdown' ? 'เคอร์ฟิว' : 'อากาศโปร่ง';
    this.hudLocation.textContent = this.getCurrentZoneName();
    this.hudSanityVal.textContent = `${Math.round(this.state.sanity)}%`;
    this.hudSanityFill.style.width = `${Math.max(0, Math.min(100, this.state.sanity))}%`;

    const bikeTag = this.state.ridingBike && !isTouchControlViewport() ? ' • ปั่นจักรยาน [B]' : '';
    const objective = this.huntMode
      ? `โหมดล่ากระสือ 3D — ระลอก ${this.huntWave}/5 (กระสุน ${this.state.ammo} นัด • กด [G] ยิง)`
      : !this.state.flags.talkedMomIntro
        ? 'เดินขึ้นบันไดบ้านไม้ไปคุยกับแม่คำบนเรือน'
        : !this.state.flags.installedJujubeThorns
          ? 'ไปตลาดสดหาตาชมรับหนามพุทรามาติดหน้าต่างเรือน'
          : !this.state.flags.talkedMonk
            ? 'ไปวัดป่าบ้านทุ่ง ปรึกษาหลวงพี่ในกุฏิรับของขลัง'
            : !this.state.flags.inspectedUrn4
              ? 'สำรวจป่าช้าโกศอัฐิช่องที่ 4 ทางทิศตะวันออก'
              : 'บุกกระต๊อบร้างหมอตำแยทำลายโหลพิธีร่างกระสือ';
    this.hudQuest.textContent = `เป้าหมาย: ${objective}${bikeTag}`;

    if (this.hudExtra) {
      this.hudExtra.textContent = `เงิน ${this.state.baht} ฿ | แบตไฟฉาย ${Math.round(this.state.battery)}% | กระสุน ${this.state.ammo} | ภาพ ${this.state.photosTaken}`;
    }
  }

  private renderInventory(): void {
    renderSharedInventoryBar({
      invBar: this.invBar,
      modalBody: this.modalBody,
      items: this.state.inventory,
      getMeta: (id) => {
        const it = CH2_ITEMS[id];
        return it ? { name: it.name, description: it.description } : { name: id, description: '' };
      },
      getIconUrl: (id) => {
        const cached = this.iconCache.get(id);
        if (cached) return cached;
        const url = drawItemIconDataUrl(id);
        this.iconCache.set(id, url);
        return url;
      },
      onUse: (id) => {
        const it = CH2_ITEMS[id];
        if (it) this.showToast(`${it.name}: ${it.description}`);
      },
      onReorder: (next) => {
        this.state.inventory = next;
        this.renderInventory();
      },
      onOpenModal: (title, html) => {
        this.controller.releasePointerLock();
        this.openModal(title, html);
      },
      onCloseModal: () => this.closeBaseModal(),
      onPlayClick: () => this.sound.playUIClick(),
    });
  }

  private openNotebookModal(): void {
    this.controller.releasePointerLock();
    const list = this.state.clues
      .map((id) => CH2_CLUES[id])
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    this.openModal(
      `สมุดเบาะแสบ้านทุ่งอีสาน (${list.length}/${Object.keys(CH2_CLUES).length})`,
      buildNotebookModalHtml(list, 'ยังไม่มีเบาะแส ลองคุยกับแม่คำ ชาวบ้าน หรือสำรวจสถานที่รอบหมู่บ้าน')
    );
  }

  private openRulesModal(): void {
    this.controller.releasePointerLock();
    this.openModal('ข้อห้ามหมู่บ้านทุ่งอีสาน 5 ข้อ', buildRulesModalHtml(CH2_RULES));
  }

  private openMapModal(): void {
    this.controller.releasePointerLock();
    const zones = [
      { title: 'โรงเรียน & ซุ้มหมู่บ้าน (-113 ม.)', current: this.playerPos.x < -90 },
      { title: 'ร้านเจ๊แตน & ลานบุญบั้งไฟ (-89 ถึง -67 ม.)', current: this.playerPos.x >= -90 && this.playerPos.x < -58 },
      { title: 'ตลาดสดบ้านทุ่ง & บ้านยายสาย (-58 ถึง -24 ม.)', current: this.playerPos.x >= -58 && this.playerPos.x < -22 },
      { title: 'บ้านไม้ยกใต้ถุน & สระบัว (0 ถึง +25 ม.)', current: this.playerPos.x >= -22 && this.playerPos.x < 26 },
      { title: 'วัดป่าบ้านทุ่ง อุโบสถ & กุฏิ (+26 ถึง +59 ม.)', current: this.playerPos.x >= 26 && this.playerPos.x < 60 },
      { title: 'ลานงานวัด & รพ.สต. อนามัย (+60 ถึง +103 ม.)', current: this.playerPos.x >= 60 && this.playerPos.x < 103 },
      { title: 'ป่าช้าโกศอัฐิ & กระต๊อบหมอตำแย (+103 ถึง +135 ม.)', current: this.playerPos.x >= 103 },
    ];
    this.openModal('แผนที่หมู่บ้านทุ่งอีสาน 3D (259 เมตร)', buildMapModalHtml(zones));
  }

  private updateKrasueAi(dt: number): void {
    if (this.krasueRecoilFlash > 0) this.krasueRecoilFlash = Math.max(0, this.krasueRecoilFlash - dt);
    if (this.krasueStunTimer > 0) {
      this.krasueStunTimer -= dt;
      return;
    }

    if (!this.krasueActive) {
      if (this.huntMode || (this.state.timePeriod === 'night' && !this.state.flags.krasueBanished)) {
        this.krasueSpawnTimer -= dt;
        if (this.krasueSpawnTimer <= 0) {
          this.spawnKrasueForWave();
          this.showToast('แสงสีเขียวอมแดงลอยมาแต่ไกล... ผีกระสือปรากฏตัวแล้ว!');
        }
      }
      return;
    }

    if (this.isHidden) {
      this.krasuePos.x += Math.sin(performance.now() * 0.001) * dt * 2.4;
      return;
    }

    const target = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.85, this.playerPos.z);
    const dir = target.clone().sub(this.krasuePos);
    const dist = dir.length();
    if (dist > 0.1) {
      dir.divideScalar(dist);
      const speed = this.huntMode ? 3.2 + this.huntWave * 0.35 : 3.4;
      this.krasuePos.addScaledVector(dir, speed * dt);
    }

    // Sacred Sai Sin Circle Repulsion Barrier (x = 31.8, z = -1.2, radius = 2.65m)!
    const distSaiSin = Math.hypot(this.krasuePos.x - 31.8, this.krasuePos.z + 1.2);
    if (distSaiSin < 2.65) {
      const pushX = (this.krasuePos.x - 31.8) / Math.max(0.1, distSaiSin);
      const pushZ = (this.krasuePos.z + 1.2) / Math.max(0.1, distSaiSin);
      this.krasuePos.x = 31.8 + pushX * 5.2;
      this.krasuePos.z = -1.2 + pushZ * 5.2;
      this.krasueRecoilFlash = 0.55;
      this.krasueStunTimer = 1.2;
      this.sound.playThunder();
      this.showToast('ผีกระสือพุ่งชนวงสายสิญจน์จนกระเด็นถอยหลัง!');
      return;
    }

    if (dist < 1.65) {
      this.state.sanity = Math.max(0, this.state.sanity - 22 * dt);
      this.controller.addShake(0.08);
      if (this.state.sanity <= 0.5) {
        this.state.sanity = 65;
        this.krasueActive = false;
        this.krasueSpawnTimer = 14;
        this.playerPos.set(31.8, 0, -1.2);
        this.showToast('สติหลุด! ชาวบ้านช่วยพามานั่งพักในวงสายสิญจน์วัดป่า');
      }
    }
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.shootCooldown > 0) this.shootCooldown = Math.max(0, this.shootCooldown - dt);

    const blocked = this.isUiBlocked();
    const isTouch = isTouchControlViewport();
    this.mobileControls.classList.toggle('overlay-paused', blocked);
    this.interactPrompt.classList.toggle('overlay-paused', blocked);
    this.invBar.classList.toggle('overlay-paused', blocked);
    this.controller.updateHintVisibility(isTouch, blocked);

    let forward = 0;
    let strafe = 0;
    let sprint = false;
    let crouch = false;
    if (!blocked) {
      forward = this.joyForward;
      strafe = this.joyStrafe;
      if (this.codes.has('KeyW') || this.codes.has('ArrowUp')) forward += 1;
      if (this.codes.has('KeyS') || this.codes.has('ArrowDown')) forward -= 1;
      if (this.codes.has('KeyD') || this.codes.has('ArrowRight')) strafe += 1;
      if (this.codes.has('KeyA') || this.codes.has('ArrowLeft')) strafe -= 1;

      sprint = (this.codes.has('ShiftLeft') || this.codes.has('ShiftRight') || this.joySprint) && this.state.stamina > 5;
      crouch = !this.state.ridingBike && (this.codes.has('ControlLeft') || this.isCrouching);

      if (this.state.ridingBike && this.playerPos.y > 0.35) {
        this.state.ridingBike = false;
        this.touchBike?.classList.remove('active');
        this.showToast('จอดจักรยานอัตโนมัติก่อนขึ้นบันได');
      }
    } else {
      this.resetJoystick3d();
    }

    // ALWAYS step the camera controller (even while dialogue/modal is open) so camera stays at eye height!
    const isMoving = this.controller.step(dt, this.playerPos, {
      forward,
      strafe,
      sprint: sprint && !this.state.ridingBike,
      crouch,
      speedMultiplier: this.state.ridingBike ? 1.85 : 1.0,
    });
    let bikeSpeed = 0;
    if (!blocked) {
      if (isMoving) {
        if (this.isHidden) this.isHidden = false;
        bikeSpeed = this.state.ridingBike ? (forward >= 0 ? 5.5 : -3.5) : 0;
        if (sprint && !this.state.ridingBike) {
          this.state.stamina = Math.max(0, this.state.stamina - 14 * dt);
        } else {
          this.state.stamina = Math.min(100, this.state.stamina + 10 * dt);
        }
        this.stepTimer -= dt;
        if (this.stepTimer <= 0 && !this.state.ridingBike) {
          this.sound.playFootstep(this.playerPos.y > 0.3 ? 'wood' : 'concrete');
          this.stepTimer = sprint ? 0.32 : 0.46;
        }
      } else {
        this.state.stamina = Math.min(100, this.state.stamina + 16 * dt);
      }

      if (this.state.flashlightOn) {
        this.state.battery = Math.max(0, this.state.battery - 0.55 * dt);
        if (this.state.battery <= 0.2) {
          this.state.flashlightOn = false;
          setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, false);
          this.showToast('ถ่านไฟฉายหมดแล้ว!');
        }
      }

      this.sound.updateIsaanAmbience(dt, this.state.timePeriod, this.playerPos.y < 0.4, this.krasueActive);
      this.updateKrasueAi(dt);

      this.activeTargetId = this.world.raycastInteract(3.1);
      const meta = this.activeTargetId ? this.getInteractMeta(this.activeTargetId) : null;
      const hasTarget = Boolean(meta);
      this.crosshairEl.classList.toggle('has-target', hasTarget);
      this.touchInteract.classList.toggle('has-target', hasTarget);
      if (meta) {
        this.setInteractPromptLabel(`[E] ${meta.label}`);
        this.interactPrompt.classList.remove('hidden');
      } else {
        this.interactPrompt.classList.add('hidden');
      }

      if (isTouch && this.touchShoot) {
        this.touchShoot.classList.toggle('hidden', !(this.huntMode || this.state.flags.hasShotgun));
      }

      this.autoSaveTimer -= dt;
      if (this.autoSaveTimer <= 0) {
        this.autoSaveTimer = 10;
        this.saveGame();
      }
      this.syncHud();
    } else {
      this.crosshairEl.classList.remove('has-target');
      this.touchInteract.classList.remove('has-target');
      this.interactPrompt.classList.add('hidden');
    }

    this.world.update({
      dt,
      playerPos: this.playerPos,
      playerYaw: this.controller.yaw,
      isFirstPerson: this.controller.isFirstPerson,
      isMoving,
      isRidingBike: this.state.ridingBike,
      bikeSpeed,
      flashlightOn: this.state.flashlightOn,
      batteryPct: this.state.battery,
      timePeriod: this.state.timePeriod,
      mood: this.getVillageMood(),
      krasueActive: this.krasueActive,
      krasuePos: this.krasuePos,
      krasueRecoilFlash: this.krasueRecoilFlash,
    });

    this.rafId = requestAnimationFrame(this.loop);
  };

  public destroy(): void {
    this.saveGame();
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.ac.abort();
    this.resetJoystick3d();
    document.body.classList.remove('mode-3d');
    this.hudExtra?.classList.add('hidden');
    this.crosshairEl.classList.add('hidden');
    this.crosshairEl.classList.remove('has-target');
    this.pointerLockHint.classList.add('hidden');
    this.touchLookZone.classList.add('hidden');
    this.touchJoystick3d.classList.add('hidden');
    this.touchCrouch3d.classList.add('hidden');
    this.touchCrouch3d.classList.remove('active');
    this.touchInteract.classList.remove('has-target');
    this.touchBike?.classList.remove('active');
    this.btnCamView.classList.add('hidden');
    this.touchCamView.classList.add('hidden');
    for (const m of this.movedTouchButtons) {
      if (m.el.parentElement !== m.parent) {
        m.parent.insertBefore(m.el, m.next);
      }
    }
    this.movedTouchButtons = [];
    this.mobileControls.classList.remove('overlay-paused');
    this.interactPrompt.classList.remove('overlay-paused');
    this.invBar.classList.remove('overlay-paused');
    this.resetTouchControlsVisibility();
    this.controller.releasePointerLock();
    this.world.destroy();
  }
}
