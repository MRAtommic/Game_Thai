import { drawCh3CharacterCanvas, drawCh3ItemIconDataUrl } from '../art/Chapter3Sprites';
import { SoundEngine } from '../audio/SoundEngine';
import { speakDialogueLine, stopVoiceActing } from '../audio/VoiceActor';
import {
  CH3_CLUES,
  CH3_ITEMS,
  CH3_RULES,
  CH3_ZONE_NAMES,
  Ch3RoomId,
} from '../data/chapter3Data';
import { DialogueLine, EndingType, FloorIndex, TimePeriod, WeatherType } from '../types';
import { CutscenePlayer, IsaanCutsceneId } from '../ui/CutscenePlayer';
import { clearDialogueHistory } from '../ui/DialogueEnhancer';
import { hudStat, iconLabel, setTouchButtonIcon } from '../ui/HudIcons';
import { adjustNpcRelation, evaluateChapterRank, resetChapterRelations } from './NpcTrustSystem';
import { HorrorMiniGameKind, runHorrorMiniGameSession } from '../ui/HorrorMiniGames';
import { renderSharedInventoryBar } from '../ui/InventoryBar';
import { bindCameraZoomControls } from '../ui/mobileZoom';
import { isDetectiveModeEnabled, showSharedToast } from './SharedGameUtils';
import {
  CH3_BLDG_MAX_X,
  CH3_BLDG_MIN_X,
  CH3_MAX_X,
  CH3_MIN_X,
  CH3_STAIR_X,
  SchoolWorld,
} from '../world/SchoolWorld';

const CH3_SAVE_KEY = 'reuan_chan_ch3_save_v1';

interface Ch3Flags {
  talkedMomIntro: boolean;
  acceptedDare: boolean;
  attendedClass: boolean;
  checkedDeskNote: boolean;
  checkedLibrary: boolean;
  playedCassette: boolean;
  askedCoopGossip: boolean;
  checkedClinic: boolean;
  checkedShrineAshes: boolean;
  checkedLockerF2: boolean;
  talkedJanitor: boolean;
  talkedJanitorProof: boolean;
  prayedShrine: boolean;
  sneakedNightSchool: boolean;
  playedRanatNight: boolean;
  snappedMirrorPhoto: boolean;
  hidFromGhostOnce: boolean;
  confrontedWilai: boolean;
  unlockedSafeProof: boolean;
  confrontedSomchai: boolean;
  confrontedKongTwist: boolean;
  returnedChadaCrown: boolean;
  endingReached: EndingType | null;
  checkedRestroom?: boolean;
}

interface Ch3SaveState {
  gameMinutes: number;
  day: number;
  weather: WeatherType;
  floor: FloorIndex;
  x: number;
  sanity: number;
  flashlightOn: boolean;
  inventory: string[];
  clues: string[];
  photos: string[];
  baht: number;
  battery: number;
  flags: Ch3Flags;
}

interface Ch3Interactable {
  id: string;
  label: string;
  floor: FloorIndex;
  room?: Ch3RoomId;
  x: number;
  range?: number;
  getLabel?: () => string;
  onInteract: () => void;
}

const DEFAULT_CH3_FLAGS = (): Ch3Flags => ({
  talkedMomIntro: false,
  acceptedDare: false,
  attendedClass: false,
  checkedDeskNote: false,
  checkedLibrary: false,
  playedCassette: false,
  askedCoopGossip: false,
  checkedClinic: false,
  checkedShrineAshes: false,
  checkedLockerF2: false,
  talkedJanitor: false,
  talkedJanitorProof: false,
  prayedShrine: false,
  sneakedNightSchool: false,
  playedRanatNight: false,
  snappedMirrorPhoto: false,
  hidFromGhostOnce: false,
  confrontedWilai: false,
  unlockedSafeProof: false,
  confrontedSomchai: false,
  confrontedKongTwist: false,
  returnedChadaCrown: false,
  endingReached: null,
  checkedRestroom: false,
});

export class Chapter3Engine {
  private world: SchoolWorld;
  private sound: SoundEngine;
  private onExitToMenu: () => void;
  private state: Ch3SaveState;

  private ac = new AbortController();
  private running = false;
  private rafId = 0;
  private paused = false;
  private lastTime = 0;

  private currentRoom: Ch3RoomId = 'protagonist_house';
  private outsideReturnX = -110.0;
  private playerZ = 0.45;
  private facing: 1 | -1 = 1;
  private ridingBike = false;
  private isHiding = false;
  private hideSpotLabel = '';
  private stamina = 100;
  private isSprintingTouch = false;
  private codes = new Set<string>();
  private touchMoveDir: -1 | 0 | 1 = 0;
  private stepTimer = 0;
  private autoSaveTimer = 5;
  private hudExtraTimer = 0;
  private lastBellHour = -1;

  // Ghost Dancer AI & Chase State
  private ghostFloor: FloorIndex = 3;
  private ghostX = 22.0;
  private ghostShowTimer = 0;
  private ghostChase = false;
  private ghostChaseTimer = 0;
  private ghostCooldown = 0;

  private activeDialogue: DialogueLine[] = [];
  private dialogueIndex = 0;
  private modalOpen = false;
  private endingModalActive = false;
  private miniGameCleanup: (() => void) | null = null;
  private musicDoorUnlocked = false;
  private cutscene = new CutscenePlayer();
  private iconCache = new Map<string, string>();
  private interactables: Ch3Interactable[] = [];

  // Shared HUD DOM references
  private hudTop = document.getElementById('hud-top')!;
  private hudExtra = document.getElementById('hud-extra');
  private invBar = document.getElementById('inventory-bar')!;
  private mobileControls = document.getElementById('mobile-controls')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private interactLabel = document.getElementById('interact-label')!;
  private chaseBanner = document.getElementById('chase-banner')!;
  private hudClock = document.getElementById('hud-clock')!;
  private hudPeriod = document.getElementById('hud-period')!;
  private hudWeather = document.getElementById('hud-weather')!;
  private hudLocation = document.getElementById('hud-location')!;
  private hudSanityVal = document.getElementById('hud-sanity-val')!;
  private hudSanityFill = document.getElementById('hud-sanity-fill')!;
  private hudQuest = document.getElementById('hud-quest')!;
  private hudNav = document.getElementById('hud-nav')!;
  private sanityOverlay = document.getElementById('sanity-overlay')!;
  private scareFlash = document.getElementById('scare-flash')!;
  private toastContainer = document.getElementById('toast-container')!;

  private dialogueBox = document.getElementById('dialogue-box')!;
  private dialoguePortrait = document.getElementById('dialogue-portrait') as HTMLCanvasElement;
  private dialogueSpeaker = document.getElementById('dialogue-speaker')!;
  private dialogueRole = document.getElementById('dialogue-role')!;
  private dialogueText = document.getElementById('dialogue-text')!;
  private dialogueChoices = document.getElementById('dialogue-choices')!;
  private dialogueContinue = document.getElementById('dialogue-continue')!;

  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalTitle = document.getElementById('modal-title')!;
  private modalBody = document.getElementById('modal-body')!;

  private btnFlashlight = document.getElementById('btn-flashlight')!;
  private btnSound = document.getElementById('btn-sound')!;
  private touchUp = document.getElementById('touch-up')!;
  private touchDown = document.getElementById('touch-down')!;
  private touchFlashlight = document.getElementById('touch-flashlight')!;
  private touchBike = document.getElementById('touch-bike')!;
  private touchSprint = document.getElementById('touch-sprint');
  private touchPhoto = document.getElementById('touch-photo');

  constructor(canvas: HTMLCanvasElement, sound: SoundEngine, onExitToMenu: () => void) {
    this.world = new SchoolWorld(canvas);
    this.sound = sound;
    this.onExitToMenu = onExitToMenu;
    this.state = this.createNewState();
    this.setupInteractables();
    this.bindInputs();
  }

  private createNewState(): Ch3SaveState {
    return {
      gameMinutes: 7 * 60 + 25, // Fresh morning before school bell!
      day: 1,
      weather: 'clear',
      floor: 0,
      x: 1.5, // Starts inside Peem's House!
      sanity: 100,
      flashlightOn: false,
      inventory: ['camera_phone', 'inhaler'],
      clues: [],
      photos: [],
      baht: 150,
      battery: 100,
      flags: DEFAULT_CH3_FLAGS(),
    };
  }

  private playCutscene(id: IsaanCutsceneId, after?: () => void): void {
    this.codes.clear();
    this.touchMoveDir = 0;
    this.cutscene.play(id, after);
  }

  public startNewGame(): void {
    resetChapterRelations('ch3');
    clearDialogueHistory();
    this.sound.init();
    this.sound.playUIClick();
    this.state = this.createNewState();
    this.currentRoom = 'protagonist_house';
    this.outsideReturnX = -110.0;
    this.ridingBike = false;
    this.isHiding = false;
    this.ghostChase = false;
    this.ghostShowTimer = 0;
    this.saveGame();
    this.beginPlay();
    this.startDialogue([
      {
        speaker: 'ภีม (เช้าวันจันทร์ — บ้านพักซอย 5)',
        role: 'นักเรียนชั้น ม.5/2',
        portrait: 'player',
        text: 'เจ็ดโมงครึ่งแล้ว... ต้องรีบไปโรงเรียนมัธยมจันทรารัตน์ก่อนเข้าแถวเคารพธงชาติ! เดี๋ยวเดินไปกอดลาแม่ตรงห้องรับแขกฝั่งซ้าย แล้วค่อยขี่จักรยานหน้าบ้านไปโรงเรียนดีกว่า',
      },
    ]);
  }

  public continueGame(): void {
    this.sound.init();
    this.sound.playUIClick();
    try {
      const raw = localStorage.getItem(CH3_SAVE_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Ch3SaveState;
        this.state = {
          ...this.createNewState(),
          ...p,
          flags: { ...DEFAULT_CH3_FLAGS(), ...(p.flags || {}) },
        };
      }
    } catch {
      this.state = this.createNewState();
    }
    this.currentRoom = 'outside';
    this.stamina = 100;
    this.isHiding = false;
    this.beginPlay();
    this.showToast('โหลด Chapter 3: โรงเรียนผีนางรำ เรียบร้อย');
  }

  private beginPlay(): void {
    this.sound.stopRegionalBgm();
    document.getElementById('title-screen')?.classList.add('hidden');
    this.hudTop.classList.remove('hidden');
    this.hudExtra?.classList.remove('hidden');
    this.invBar.classList.remove('hidden');
    this.touchUp.classList.add('hidden');
    this.touchDown.classList.add('hidden');
    this.touchFlashlight.classList.add('hidden');
    this.touchBike.classList.add('hidden');
    this.isSprintingTouch = false;
    if (this.touchSprint) {
      this.touchSprint.classList.add('hidden');
      setTouchButtonIcon(this.touchSprint, 'sprint', 'วิ่ง', false);
    }
    this.touchPhoto?.classList.add('hidden');
    this.chaseBanner.querySelector('span:last-child')!.textContent =
      'ผีนางรำกำลังร่ายรำลอยไล่ล่า! รีบกด [Shift / วิ่ง] หนีเข้าซ่อนในตู้ล็อกเกอร์ หรือใต้โต๊ะเรียน [E]!';

    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
    if (isTouch) {
      this.mobileControls.classList.remove('hidden');
      this.touchFlashlight.classList.remove('hidden');
      setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, this.state.flashlightOn);
      this.touchSprint?.classList.remove('hidden');
      this.touchPhoto?.classList.remove('hidden');
      if (this.state.inventory.includes('bicycle')) {
        this.touchBike.classList.remove('hidden');
        setTouchButtonIcon(this.touchBike, 'bike', undefined, this.ridingBike);
      }
    }

    this.running = true;
    this.lastTime = performance.now();
    this.renderInventory();
    this.updateHUD();
    const tick = (t: number) => {
      if (!this.running) return;
      this.loop(t);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    this.cutscene.stop();
    stopVoiceActing();
    this.sound.stopChapterAudio();
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.ac.abort();
    this.chaseBanner.classList.add('hidden');
    this.touchUp.classList.add('hidden');
    this.touchDown.classList.add('hidden');
    this.touchFlashlight.classList.add('hidden');
    this.touchBike.classList.add('hidden');
    if (this.touchSprint) {
      this.touchSprint.classList.add('hidden');
      setTouchButtonIcon(this.touchSprint, 'sprint', 'วิ่ง', false);
    }
    this.touchPhoto?.classList.add('hidden');
    this.hudExtra?.classList.add('hidden');
    this.interactPrompt.classList.add('hidden');
    this.dialogueBox.classList.add('hidden');
    this.modalBackdrop.classList.add('hidden');
    this.mobileControls.classList.remove('overlay-paused');
    this.interactPrompt.classList.remove('overlay-paused');
    this.invBar.classList.remove('overlay-paused');
    this.world.dispose();
  }

  private saveGame(silent = true): void {
    try {
      const toSave =
        this.currentRoom === 'outside'
          ? this.state
          : { ...this.state, x: this.outsideReturnX };
      localStorage.setItem(CH3_SAVE_KEY, JSON.stringify(toSave));
      if (!silent) this.showToast('บันทึก Chapter 3 แล้ว');
    } catch {}
  }

  private bindInputs(): void {
    const sig = { signal: this.ac.signal };
    const handleResize = () => {
      this.world.resize();
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
      this.mobileControls.classList.toggle('hidden', !isTouch);
      this.touchFlashlight.classList.toggle('hidden', !isTouch);
      this.touchSprint?.classList.toggle('hidden', !isTouch);
      this.touchPhoto?.classList.toggle('hidden', !isTouch);
      this.touchBike.classList.toggle('hidden', !(isTouch && this.state.inventory.includes('bicycle')));
      this.renderInventory();
    };
    window.addEventListener('resize', handleResize, sig);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 120), sig);
    window.visualViewport?.addEventListener('resize', handleResize, sig);
    window.addEventListener('blur', () => {
      this.codes.clear();
      this.touchMoveDir = 0;
    }, sig);

    bindCameraZoomControls(
      this.world.renderer.domElement,
      (f) => this.world.setZoomFactor(f),
      this.ac.signal,
      (m) => this.showToast(m)
    );

    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.running || this.cutscene.isPlaying()) return;
        const code = e.code;
        this.codes.add(code);
        if (e.repeat) return;
        if (this.modalOpen) {
          if (code === 'Escape') this.closeModal();
          return;
        }
        if (this.activeDialogue.length > 0) {
          if (code === 'KeyE' || code === 'Space' || code === 'Enter') {
            e.preventDefault();
            this.advanceDialogue();
          }
          return;
        }
        if (this.isHiding) {
          if (code === 'KeyE' || code === 'Space') {
            e.preventDefault();
            this.exitHideSpot();
          }
          return;
        }
        if (code === 'KeyE' || code === 'Space') {
          e.preventDefault();
          this.tryInteract();
        } else if (code === 'KeyW' || code === 'ArrowUp') {
          this.tryChangeFloor(1);
        } else if (code === 'KeyS' || code === 'ArrowDown') {
          this.tryChangeFloor(-1);
        } else if (code === 'KeyF') {
          this.toggleFlashlight();
        } else if (code === 'KeyC') {
          e.preventDefault();
          this.takePhoto();
        } else if (code === 'KeyB') {
          if (this.state.inventory.includes('bicycle')) this.toggleBicycle();
        } else if (code === 'KeyR') {
          this.openRulesModal();
        } else if (code === 'KeyN') {
          this.openNotebookModal();
        } else if (code === 'KeyM') {
          this.openMapModal();
        } else if (code.startsWith('Digit')) {
          const idx = Number(code.replace('Digit', '')) - 1;
          if (idx >= 0 && idx < 9 && this.state.inventory[idx]) this.useItem(this.state.inventory[idx]);
        }
      },
      sig
    );
    window.addEventListener('keyup', (e) => this.codes.delete(e.code), sig);

    const blur = () => (document.activeElement as HTMLElement | null)?.blur();
    this.btnFlashlight.addEventListener('click', () => { blur(); this.toggleFlashlight(); }, sig);
    document.getElementById('btn-rules')!.addEventListener('click', () => { blur(); this.openRulesModal(); }, sig);
    document.getElementById('btn-notebook')!.addEventListener('click', () => { blur(); this.openNotebookModal(); }, sig);
    document.getElementById('btn-map')!.addEventListener('click', () => { blur(); this.openMapModal(); }, sig);
    this.btnSound.addEventListener(
      'click',
      () => {
        blur();
        this.sound.init();
        const next = !this.sound.isMuted();
        this.sound.setMuted(next);
        const lb = this.btnSound.querySelector('span');
        if (lb) lb.textContent = next ? 'เสียง: ปิด' : 'เสียง: เปิด';
        this.btnSound.classList.toggle('muted', next);
      },
      sig
    );
    this.dialogueBox.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.choice-btn')) return;
      this.advanceDialogue();
    }, sig);
    document.getElementById('modal-close')!.addEventListener('click', () => this.closeModal(), sig);
    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.closeModal();
    }, sig);

    const bindHold = (id: string, dir: -1 | 1) => {
      const btn = document.getElementById(id)!;
      let pId: number | null = null;
      const start = (ev: PointerEvent) => {
        ev.preventDefault();
        this.sound.init();
        pId = ev.pointerId;
        this.touchMoveDir = dir;
        btn.classList.add('pressed');
        try { btn.setPointerCapture(ev.pointerId); } catch {}
      };
      const end = (ev: PointerEvent) => {
        if (pId !== null && ev.pointerId !== pId) return;
        ev.preventDefault();
        pId = null;
        if (this.touchMoveDir === dir) this.touchMoveDir = 0;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', start as EventListener, sig);
      btn.addEventListener('pointerup', end as EventListener, sig);
      btn.addEventListener('pointercancel', end as EventListener, sig);
    };
    bindHold('touch-left', -1);
    bindHold('touch-right', 1);

    document.getElementById('touch-interact')!.addEventListener('click', () => {
      this.sound.init();
      if (this.activeDialogue.length > 0) this.advanceDialogue();
      else if (this.isHiding) this.exitHideSpot();
      else this.tryInteract();
    }, sig);
    this.touchUp.addEventListener('click', () => { this.sound.init(); this.tryChangeFloor(1); }, sig);
    this.touchDown.addEventListener('click', () => { this.sound.init(); this.tryChangeFloor(-1); }, sig);
    this.touchFlashlight.addEventListener('click', () => { this.sound.init(); this.toggleFlashlight(); }, sig);
    this.touchBike.addEventListener('click', () => {
      this.sound.init();
      if (this.state.inventory.includes('bicycle')) this.toggleBicycle();
    }, sig);
    this.touchSprint?.addEventListener('click', () => {
      this.sound.init();
      this.sound.playUIClick();
      this.isSprintingTouch = !this.isSprintingTouch;
      if (this.touchSprint) setTouchButtonIcon(this.touchSprint, 'sprint', 'วิ่ง', this.isSprintingTouch);
      this.showToast(this.isSprintingTouch ? 'เปิดโหมดวิ่งแล้ว!' : 'กลับสู่โหมดเดินปกติ');
    }, sig);
    this.touchPhoto?.addEventListener('click', () => { this.sound.init(); this.takePhoto(); }, sig);
    this.interactPrompt.addEventListener('click', () => {
      this.sound.init();
      if (this.isHiding) this.exitHideSpot();
      else if (this.activeDialogue.length === 0 && !this.modalOpen) this.tryInteract();
    }, sig);
  }

  private setupInteractables(): void {
    this.interactables = [
      // OUTSIDE GROUND FLOOR (floor 0)
      {
        id: 'ch3_home_door',
        floor: 0,
        x: -110.0,
        range: 2.2,
        label: 'เข้าบ้านของภีม (หาแม่ / นอนพัก & ชาร์จไฟฉาย)',
        onInteract: () => this.enterRoom('protagonist_house', 0, -110.0),
      },
      {
        id: 'ch3_bike',
        floor: 0,
        x: -104.5,
        range: 2.0,
        label: 'เก็บจักรยานเสือหมอบ (ปั่นไปโรงเรียนไว x2.3)',
        onInteract: () => {
          this.addItem('bicycle');
          this.sound.playBicycleBell();
          this.showToast('เก็บจักรยานเสือหมอบแล้ว! กด [B] หรือปุ่ม 🚲 เพื่อปั่นได้เลย');
        },
      },
      {
        id: 'ch3_school_bus',
        floor: 0,
        x: -88.0,
        range: 2.5,
        label: 'ขึ้นรถสองแถวรับส่งนักเรียน (เดินทางด่วน บ้าน ↔ โรงเรียน)',
        onInteract: () => this.openSchoolBusModal(),
      },
      {
        id: 'ch3_school_gate',
        floor: 0,
        x: -52.0,
        range: 2.5,
        getLabel: () =>
          this.isNightTime() ? 'แอบมุดรั้วประตูโรงเรียนยามวิกาล!' : 'ซุ้มประตูโรงเรียนมัธยมจันทรารัตน์',
        label: 'ซุ้มประตูโรงเรียน',
        onInteract: () => {
          if (this.isNightTime()) {
            this.state.flags.sneakedNightSchool = true;
            this.sound.playDoorCreak();
            this.state.x = -40.0;
            this.showToast('แอบลอดช่องข้างรั้วเหล็กเข้ามาในโรงเรียนตอนกลางคืนได้แล้ว! เงียบเชียบสุดๆ...', true);
            this.saveGame();
          } else {
            this.showToast('ซุ้มประตูโรงเรียนมัธยมจันทรารัตน์ — รีบเดินไปเข้าแถวหรือขึ้นห้อง ม.5/2 ได้เลย');
          }
        },
      },
      {
        id: 'ch3_cafe_shop',
        floor: 0,
        x: -96.0,
        range: 2.5,
        label: 'แวะ "ร้านกาแฟโบราณ & นมสด" (คุยข่าวลือ / ซื้อโอเลี้ยง 20 ฿)',
        onInteract: () => this.interactCafeShop(),
      },
      {
        id: 'ch3_clinic',
        floor: 0,
        x: -69.0,
        range: 2.6,
        label: 'สอบถาม "คลินิก & ร้านยา" เรื่องบันทึกคนไข้ปี 2554',
        onInteract: () => this.interactClinicArchive(),
      },
      {
        id: 'ch3_bami_cart',
        floor: 0,
        x: -61.0,
        range: 2.8,
        label: 'ซื้อบะหมี่เกี๊ยว "ชายสี่หมี่เกี๊ยว" หน้าโรงเรียน (35 ฿)',
        onInteract: () => this.interactBamiCart(),
      },
      {
        id: 'ch3_janitor',
        floor: 0,
        x: -44.0,
        range: 2.3,
        label: 'คุยกับลุงมั่น ภารโรงเวรป้อมหน้าโรงเรียน',
        onInteract: () => this.interactJanitor(),
      },
      {
        id: 'ch3_kong_gang',
        floor: 0,
        x: -38.5,
        range: 2.4,
        label: 'คุยกับกลุ่มไอ้ก้อง (หัวโจกที่ท้าพิสูจน์คืนนี้)',
        onInteract: () => this.interactKongGang(),
      },
      {
        id: 'ch3_lobby_admin',
        floor: 0,
        x: -7.5,
        range: 2.0,
        label: 'ตรวจดูแฟ้มเซ็นชื่อครูปี 2554 หน้าห้องธุรการ',
        onInteract: () => this.interactLobbyAdmin(),
      },
      {
        id: 'ch3_lobby_nurse',
        floor: 0,
        x: -0.5,
        range: 2.0,
        label: 'ค้นตู้ประวัติคนไข้ & ขอยาดมห้องพยาบาล',
        onInteract: () => this.interactLobbyNurse(),
      },
      {
        id: 'ch3_lobby_council',
        floor: 0,
        x: 21.5,
        range: 2.0,
        label: 'อ่านแฟ้มร้องเรียนเด็กหายหน้าห้องสภาฯ นร.',
        onInteract: () => this.interactLobbyCouncil(),
      },
      {
        id: 'ch3_coop',
        floor: 0,
        x: 50.0,
        range: 4.2,
        label: 'สหกรณ์ & โรงอาหารโรงเรียน (ซื้อน้ำแดง / ถ่านไฟฉาย)',
        onInteract: () => this.interactCoopShop(),
      },
      {
        id: 'ch3_outdoor_restroom',
        floor: 0,
        x: 67.0,
        range: 3.6,
        label: 'เดินเข้าไปในอาคารห้องน้ำนักเรียน (+67 ม.)',
        onInteract: () => this.enterRoom('restroom', 0, 67.0),
      },
      {
        id: 'ch3_bball',
        floor: 0,
        x: 88.0,
        range: 2.8,
        label: 'สนามบาสโรงเรียน — มินิเกมชู้ตบาส (+25 สติ)',
        onInteract: () => this.interactBasketballGame(),
      },
      {
        id: 'ch3_shrine',
        floor: 0,
        x: 112.2,
        range: 2.2,
        label: 'กราบศาลตายายใต้ต้นโพธิ์หลังโรงเรียน',
        onInteract: () => this.interactSchoolShrine(),
      },
      {
        id: 'ch3_shrine_ashes',
        floor: 0,
        x: 116.5,
        range: 2.2,
        label: 'คุ้ยเขี่ยกองขี้เถ้าเผาจดหมายหลังต้นโพธิ์ (+116 ม.)',
        onInteract: () => this.interactShrineAshes(),
      },

      // FLOOR 1 (Library + Teacher Office + 2 Hiding Lockers)
      {
        id: 'ch3_library_door',
        floor: 1,
        x: 4.0,
        range: 2.0,
        label: 'เข้าไปในหอสมุด & ค้นข่าวเก่า 15 ปีก่อน',
        onInteract: () => this.enterRoom('library_room', 1, 4.0),
      },
      {
        id: 'ch3_locker_f1a',
        floor: 1,
        x: 14.0,
        range: 1.9,
        label: 'ซ่อนตัวในตู้ล็อกเกอร์ชั้น 1',
        onInteract: () => this.enterHideSpot('ตู้ล็อกเกอร์ชั้น 1'),
      },
      {
        id: 'ch3_teacher_door',
        floor: 1,
        x: 21.5,
        range: 2.0,
        label: 'เข้าไปในห้องพักครูหมวดศิลปะ',
        onInteract: () => this.interactTeacherDoor(),
      },
      {
        id: 'ch3_locker_f1b',
        floor: 1,
        x: 28.0,
        range: 1.9,
        label: 'ซ่อนตัวในตู้ล็อกเกอร์มุมบันไดชั้น 1',
        onInteract: () => this.enterHideSpot('ตู้ล็อกเกอร์มุมบันไดชั้น 1'),
      },

      // FLOOR 2 (Classroom M.5/2 + Bath + Lockers)
      {
        id: 'ch3_class_door',
        floor: 2,
        x: 4.0,
        range: 2.0,
        label: 'เข้าห้องเรียน ม.5/2 (เข้าเรียน / ค้นใต้โต๊ะ)',
        onInteract: () => this.enterRoom('classroom_2b', 2, 4.0),
      },
      {
        id: 'ch3_locker_f2a',
        floor: 2,
        x: 14.0,
        range: 2.0,
        getLabel: () => (this.ghostChase ? 'ซ่อนตัวในตู้ล็อกเกอร์ชั้น 2!!' : 'ค้น / ซ่อนตัวในตู้ล็อกเกอร์ชั้น 2'),
        label: 'ตู้ล็อกเกอร์ชั้น 2',
        onInteract: () => this.interactLockerF2(),
      },
      {
        id: 'ch3_bath_hide',
        floor: 2,
        x: 25.0,
        range: 2.0,
        label: 'หลบเข้าห้องน้ำนักเรียนชั้น 2 (ที่ซ่อน)',
        onInteract: () => this.enterHideSpot('ห้องน้ำนักเรียนชั้น 2'),
      },

      // FLOOR 3 (Haunted Music Room + Prop Closet)
      {
        id: 'ch3_closet_f3',
        floor: 3,
        x: 8.0,
        range: 1.9,
        label: 'แอบซ่อนในห้องเก็บชุดรำชั้น 3',
        onInteract: () => this.enterHideSpot('ห้องเก็บชุดรำชั้น 3'),
      },
      {
        id: 'ch3_music_door',
        floor: 3,
        x: 22.0,
        range: 2.2,
        label: 'เปิดประตูห้องดนตรีไทย & นาฏศิลป์ (ชั้น 3)',
        onInteract: () => this.interactMusicDoor(),
      },

      // INSIDE HOUSE ('protagonist_house')
      {
        id: 'house_exit',
        floor: 0,
        room: 'protagonist_house',
        x: -5.6,
        range: 1.8,
        label: 'เดินออกหน้าบ้าน',
        onInteract: () => this.exitRoom(),
      },
      {
        id: 'house_mom',
        floor: 0,
        room: 'protagonist_house',
        x: -2.2,
        range: 2.2,
        label: 'คุยกับแม่ในห้องรับแขก',
        onInteract: () => this.interactMomAtHome(),
      },
      {
        id: 'house_bed',
        floor: 0,
        room: 'protagonist_house',
        x: 4.3,
        range: 2.2,
        label: 'นอนพัก / เลื่อนเวลาไปกลางคืนหรือเช้า / ชาร์จไฟฉาย 100%',
        onInteract: () => this.openSleepModal(),
      },

      // INSIDE CLASSROOM ('classroom_2b')
      {
        id: 'cls_exit',
        floor: 2,
        room: 'classroom_2b',
        x: -6.4,
        range: 1.8,
        label: 'เดินออกระเบียงชั้น 2',
        onInteract: () => this.exitRoom(),
      },
      {
        id: 'cls_lesson',
        floor: 2,
        room: 'classroom_2b',
        x: -3.2,
        range: 2.2,
        label: 'เข้าเรียน & ตอบคำถามกับครูสมชาย (ช่วงกลางวัน)',
        onInteract: () => this.interactClassroomLesson(),
      },
      {
        id: 'cls_desk_hide',
        floor: 2,
        room: 'classroom_2b',
        x: 3.6,
        range: 2.2,
        getLabel: () => (this.ghostChase ? 'มุดซ่อนใต้โต๊ะเรียน ม.5/2!!' : 'ตรวจดูใต้โต๊ะเรียนของเพื่อน'),
        label: 'โต๊ะเรียน ม.5/2',
        onInteract: () => {
          if (this.ghostChase) this.enterHideSpot('ใต้โต๊ะเรียน ม.5/2');
          else this.interactClassroomNote();
        },
      },

      // INSIDE LIBRARY ('library_room')
      {
        id: 'lib_exit',
        floor: 1,
        room: 'library_room',
        x: -6.0,
        range: 1.8,
        label: 'ออกจากหอสมุด',
        onInteract: () => this.exitRoom(),
      },
      {
        id: 'lib_archive',
        floor: 1,
        room: 'library_room',
        x: 0.2,
        range: 2.5,
        label: 'ค้นแฟ้มหนังสือพิมพ์เก่าปี 2554 บนชั้นหนังสือ',
        onInteract: () => this.interactLibraryArchive(),
      },

      // INSIDE TEACHER OFFICE ('teacher_office')
      {
        id: 'tOff_exit',
        floor: 1,
        room: 'teacher_office',
        x: -6.0,
        range: 1.8,
        label: 'ออกจากห้องพักครู',
        onInteract: () => this.exitRoom(),
      },
      {
        id: 'tOff_wilai',
        floor: 1,
        room: 'teacher_office',
        x: 1.7,
        range: 2.2,
        label: 'พูดคุยสอบถามครูวิไล (หัวหน้าชมรมนาฏศิลป์)',
        onInteract: () => this.interactTeacherWilai(),
      },
      {
        id: 'tOff_safe',
        floor: 1,
        room: 'teacher_office',
        x: 4.6,
        range: 2.2,
        label: 'ตู้เซฟนิรภัยมุมโต๊ะครูวิไล (ใส่รหัส 3 หลัก)',
        onInteract: () => this.interactTeacherSafe(),
      },

      // INSIDE MUSIC ROOM ('music_room')
      {
        id: 'mr_exit',
        floor: 3,
        room: 'music_room',
        x: -7.0,
        range: 1.8,
        label: 'ออกจากห้องดนตรีไทย',
        onInteract: () => this.exitRoom(),
      },
      {
        id: 'mr_ranat',
        floor: 3,
        room: 'music_room',
        x: 1.8,
        range: 2.0,
        label: 'ตีระนาดเอกหน้าเวที (มินิเกมตามคำท้า!)',
        onInteract: () => this.interactRanatStage(),
      },
      {
        id: 'mr_mirror',
        floor: 3,
        room: 'music_room',
        x: 3.6,
        range: 2.0,
        label: 'ตรวจดู & ถ่ายรูปหน้ากระจกนาฏศิลป์ [กด E]',
        onInteract: () => this.interactMusicMirror(),
      },
      {
        id: 'mr_altar',
        floor: 3,
        room: 'music_room',
        x: 5.4,
        range: 2.2,
        label: 'แท่นบูชาครูนาฏศิลป์ — คืนชฎาทอง & ปิดฉากความจริง',
        onInteract: () => this.interactMusicAltar(),
      },

      // INSIDE RESTROOM ('restroom')
      {
        id: 'restroom_exit',
        floor: 0,
        room: 'restroom',
        x: -5.2,
        range: 1.8,
        label: 'เดินออกจากห้องน้ำนักเรียน',
        onInteract: () => this.exitRoom(),
      },
      {
        id: 'restroom_mirror',
        floor: 0,
        room: 'restroom',
        x: -1.6,
        range: 2.2,
        label: 'ตรวจดูรอยลิปสติกบนกระจกอ่างล้างหน้า',
        onInteract: () => this.interactRestroomMirror(),
      },
      {
        id: 'restroom_stall',
        floor: 0,
        room: 'restroom',
        x: 3.2,
        range: 2.2,
        getLabel: () => (this.ghostChase ? 'รีบเข้าซ่อนในห้องน้ำปิดประตูกลอน!!' : 'เข้าไปหลบซ่อนในห้องน้ำปิดประตูกลอน'),
        label: 'หลบซ่อนในห้องน้ำปิดประตูกลอน',
        onInteract: () => this.enterHideSpot('ห้องน้ำนักเรียนปิดประตูกลอน'),
      },
    ];
  }

  private isNightTime(): boolean {
    const h = (this.state.gameMinutes % 1440) / 60;
    return h >= 19.0 || h < 5.5;
  }

  private enterRoom(room: Ch3RoomId, fl: FloorIndex, returnX: number): void {
    if (this.ridingBike) {
      this.ridingBike = false;
      setTouchButtonIcon(this.touchBike, 'bike', undefined, false);
      this.renderInventory();
    }
    this.sound.playDoorCreak();
    this.outsideReturnX = returnX;
    this.state.floor = fl;
    this.currentRoom = room;
    this.state.x = room === 'music_room' ? -5.8 : room === 'classroom_2b' ? -5.2 : -4.8;
    this.playerZ = 0.45;
    this.facing = 1;
    this.updateHUD();
  }

  private exitRoom(): void {
    this.sound.playDoorCreak();
    this.currentRoom = 'outside';
    this.state.x = this.outsideReturnX;
    this.playerZ = 0.45;
    this.updateHUD();
  }

  private enterHideSpot(label: string): void {
    if (this.ghostChase) {
      this.runHorrorMiniGame(
        'breath_hide',
        `🤐 กลั้นหายใจซ่อนใน${label}!`,
        'เสียงก้าวเท้าและเสียงระนาดแว่วเข้ามาใกล้หน้าจุดซ่อน! กดค้างกลั้นหายใจไว้ตอนเธอยืนหยุดฟัง!',
        () => {
          this.isHiding = true;
          this.hideSpotLabel = label;
          this.ghostChase = false;
          this.ghostCooldown = 15;
          this.chaseBanner.classList.add('hidden');
          this.adjustSanity(10);
          this.updateHUD();
          if (!this.state.flags.hidFromGhostOnce) {
            this.state.flags.hidFromGhostOnce = true;
            this.saveGame();
            this.playCutscene('locker_hide', () => {
              this.showToast(`ซ่อนใน "${label}" สำเร็จ! ผีนางรำลอยผ่านหน้าไปอย่างหวุดหวิด — กด [E] เพื่อออกมา`);
            });
          } else {
            this.showToast(`กลั้นหายใจหลบใน "${label}" สำเร็จ! ผีนางรำลอยผ่านไป (+10 สติ) — กด [E] เพื่อออกมา`);
          }
        },
        () => {
          this.isHiding = false;
          this.adjustSanity(-15);
          this.showToast(`เผลอหายใจเสียงดังจนผีนางรำกระชากเปิดประตู!! รีบวิ่งหนี! (-15 สติ)`, true);
        }
      );
      return;
    }

    this.isHiding = true;
    this.hideSpotLabel = label;
    this.sound.playDoorCreak();
    this.updateHUD();
    this.showToast(`กำลังซ่อนตัวใน "${label}" — กด [E] หรือแตะ สำรวจ เพื่อกลับออกมา`);
  }

  private exitHideSpot(): void {
    this.isHiding = false;
    this.sound.playDoorCreak();
    this.showToast(`ออกจาก${this.hideSpotLabel}แล้ว`);
  }

  private tryChangeFloor(delta: 1 | -1): void {
    if (this.currentRoom !== 'outside') return;
    if (Math.abs(this.state.x - CH3_STAIR_X) > 2.2) return;
    const next = (this.state.floor + delta) as FloorIndex;
    if (next < 0 || next > 3) return;
    this.state.floor = next;
    this.sound.playFootstep('concrete');
    this.updateHUD();
  }

  private interactMomAtHome(): void {
    const f = this.state.flags;
    this.adjustSanity(25);
    if (!f.talkedMomIntro) {
      f.talkedMomIntro = true;
      this.state.baht += 50;
      this.sound.playCoinJingle();
      this.startDialogue([
        {
          speaker: 'แม่ของภีม',
          role: 'บ้านพักซอย 5',
          portrait: 'vendor',
          text: 'ภีม รีบกินข้าวแล้วไปโรงเรียนนะลูก (+50 ฿ ค่าขนม) ตอนนี้โรงเรียนมัธยมจันทรารัตน์มีข่าวเด็กโดนรุ่นพี่แกล้งท้าให้แอบเข้าไปตอนดึกด้วย แม่เป็นห่วง อย่าไปหลงเชื่อคำท้าอันตรายนะลูก!',
          choices: [
            {
              label: 'ข่าวเด็กโดนรุ่นพี่ท้าเข้าไปตอนดึก เป็นเรื่องตึกดนตรีไทยชั้น 3 เหรอครับแม่?',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'แม่ของภีม (ถอนหายใจ)',
                    role: 'บ้านพักซอย 5',
                    portrait: 'vendor',
                    text: 'ใช่จ้ะลูก... แม่ได้ยินผู้ปกครองพูดกันว่าสมัยก่อนเคยมีนักเรียนหญิงชมรมนาฏศิลป์หายตัวไปบนนั้น อย่าไปยุ่งกับพวกหัวโจก ม.6 อย่างไอ้ก้องเลยนะลูก',
                  },
                ]),
            },
            {
              label: 'สัญญาครับแม่ ผมจะระวังตัวและรีบกลับบ้านครับ',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'แม่ของภีม (ยิ้มอบอุ่น)',
                    role: 'บ้านพักซอย 5',
                    portrait: 'vendor',
                    text: 'จ้ะลูก ตั้งใจเรียนนะภีม ถ้าเหนื่อยหรือหิวก็แวะซื้อขนมสหกรณ์โรงเรียนกินบ้างล่ะ',
                  },
                ]),
            },
          ],
        },
      ]);
      this.saveGame();
      return;
    }
    this.showToast('แม่: "ตั้งใจเรียนนะลูก ถ้ามืดแล้วให้รีบกลับมานอนพักที่บ้าน" (+25 สติ)');
  }

  private interactKongGang(): void {
    const f = this.state.flags;
    if (!f.acceptedDare) {
      f.acceptedDare = true;
      this.addClue('dare_pact');
      this.playCutscene('school_dare', () => {
        this.startDialogue([
          {
            speaker: 'ไอ้ก้อง (หัวโจก ม.6)',
            role: 'หน้าซุ้มประตูโรงเรียน',
            portrait: 'tom',
            text: 'เฮ้ยไอ้ภีม! อยากเข้าแก๊งพวกกูจริงๆ ป่าววะ? งั้นคืนนี้หลังสองทุ่ม (19:30+) มึงกล้าแอบปีนรั้วขึ้นไป "ห้องดนตรีไทยชั้น 3" แล้วตีระนาดเอกให้ดัง 3 ที พร้อมถ่ายรูปหน้ากระจกกลับมาอวดพวกกูไหมล่ะ! ถ้าปอดแหกก็ไสหัวไป!',
            choices: [
              {
                label: 'เออ! เดี๋ยวคืนนี้มึงรอดูรูปหน้ากระจกจากกูได้เลย!',
                action: () =>
                  this.startDialogue([
                    {
                      speaker: 'ไอ้ก้อง (ยิ้มเยาะ)',
                      role: 'หน้าซุ้มประตูโรงเรียน',
                      portrait: 'tom',
                      text: 'ฮ่าๆๆ ปากเก่งดีนี่หว่า! แต่กูเตือนไว้อย่าง อย่าส่องไฟมั่วซั่วในห้องพักครูหรือหอสมุดล่ะ เดี๋ยวจะหาว่าไม่เตือน!',
                    },
                  ]),
              },
              {
                label: 'ทำไมต้องเจาะจงห้องดนตรีไทยชั้น 3 ด้วยล่ะพี่? เคยมีคนขึ้นไปแล้วไม่ลงมาเหรอ?',
                action: () => {
                  const rel = adjustNpcRelation('ch3', 'kong_bully', { suspicionDelta: 2, note: 'สังเกตพิรุธไอ้ก้องเรื่องห้องดนตรีชั้น 3' });
                  this.showToast(`🔍 จับพิรุธไอ้ก้องได้ (ความสงสัย ${rel.suspicion})`);
                  this.startDialogue([
                    {
                      speaker: 'ไอ้ก้อง (ชะงักไปเสี้ยววิ ก่อนทำกลบเกลื่อน)',
                      role: 'หน้าซุ้มประตูโรงเรียน',
                      portrait: 'tom',
                      text: 'พ... พูดมากน่ะ! กูแค่ท้าวัดใจเฉยๆ ไม่มีอะไรหรอก! แน่จริงคืนนี้หลัง 19:30 ก็ขึ้นไปพิสูจน์เองสิวะ!',
                    },
                  ]);
                },
              },
            ],
          },
        ]);
      });
      this.saveGame();
      return;
    }

    if (f.unlockedSafeProof && !f.confrontedKongTwist) {
      f.confrontedKongTwist = true;
      this.addClue('gongs_betrayal');
      this.startDialogue([
        {
          speaker: 'ภีม (กำจดหมายลาตาย & ชฎาทองแน่น!)',
          role: 'เค้นคอถามไอ้ก้อง',
          portrait: 'player',
          text: 'ไอ้ก้อง!! นอกจาก "ครูวิไล" จะเป็นน้ามึงที่หลอกท้าเด็กไปตายบนชั้น 3 แล้ว... "ครูสมชาย" ยังจ้างเกรด 4 ให้มึงคอยข่มขู่ห้ามใครค้นเรื่องปี 2554 อีกคนใช่ไหม?!',
        },
        {
          speaker: 'ไอ้ก้อง (หน้าซีดตัวสั่นเข่าอ่อน!)',
          role: 'หน้าซุ้มประตูโรงเรียน',
          portrait: 'tom',
          text: 'พอเถอะเว้ยภีม!! กูยอมแล้ว! ครูสมชายขู่ว่าถ้ากูไม่กันเด็กไม่ให้รู้เรื่องคืนนั้น ครูจะปัดตกวิชากูไม่ให้จบ ม.6! ส่วนน้าวิไลก็หลอนจนสติแตกกลัวผีพี่ดาว... รีบขึ้นไปคืนชฎาทองและทวงความยุติธรรมให้พี่ดาวเถอะ!',
        },
      ]);
      this.saveGame();
      return;
    }

    this.showToast(
      f.snappedMirrorPhoto
        ? 'ไอ้ก้อง: "เฮ้ย! มึงถ่ายติดผีนางรำมาจริงเหรอวะ?! กู... กูไม่เกี่ยวแล้วนะ!"'
        : 'ไอ้ก้อง: "คืนนี้หลัง 19:00 น. แน่จริงก็ขึ้นไปตีระนาดและถ่ายรูปหน้ากระจกชั้น 3 มาให้ดู!"'
    );
  }

  private interactClassroomLesson(): void {
    const f = this.state.flags;
    if (f.unlockedSafeProof && !f.confrontedSomchai) {
      f.confrontedSomchai = true;
      this.addClue('somchai_betrayal');
      this.sound.playScare();
      this.adjustSanity(-15);
      this.startDialogue([
        {
          speaker: 'ภีม (ชูใบฝากครรภ์ & จดหมายลาตายต่อหน้าโต๊ะครูสมชาย!)',
          role: 'ห้องเรียน ม.5/2',
          portrait: 'player',
          text: 'ครูสมชาย!! เลิกแกล้งทำเป็นครูแสนดีได้แล้ว! ในเทปปี 2554 กับจดหมายลาตายของพี่ดาวประกายระบุชื่อ "ส.ช." ชัดเจนว่าครูทำให้เธอตั้งท้องแล้วขู่ทิ้งจนเธอจบชีวิตตัวเอง!!',
        },
        {
          speaker: 'ครูสมชาย (สีหน้าอบอุ่นแปรเปลี่ยนเป็นเย็นชาอำมหิต!!)',
          role: 'ถอดหน้ากากผู้ร้ายตัวจริง',
          portrait: 'worker',
          text: 'หึ... เด็กปากไม่สิ้นกลิ่นน้ำนมอย่างแกกล้ามาขุดอดีตของฉันเรอะ?! 15 ปีก่อนฉันกำลังจะได้บรรจุราชการ ใครจะยอมอนาคตพังเพราะผู้หญิงคนเดียว! เอาจดหมายนั่นมาเดี๋ยวนี้นะไอ้ภีม!! (-15 สติ!)',
        },
        {
          speaker: 'ภีม (ถอยหนีคว้าหลักฐานแน่น!)',
          role: 'ห้องเรียน ม.5/2',
          portrait: 'player',
          text: 'ไม่มีทาง!! ความจริงทั้งหมดและชฎาทองจะถูกส่งคืนบนชั้น 3 คืนนี้ พี่ดาวประกายจะไม่ตายฟรีอีกต่อไป!',
        },
      ]);
      this.saveGame();
      return;
    }

    const h = (this.state.gameMinutes % 1440) / 60;
    if (h < 6.8 || h > 16.5) {
      this.showToast('ห้องเรียน ม.5/2 เงียบสนิทนอกเวลาเรียน — ลองมาเข้าเรียนช่วงกลางวัน (07:00–16:00 น.)');
      return;
    }
    this.openModal(
      'คาบเรียนนาฏศิลป์ & ประวัติศาสตร์ — ครูสมชาย',
      `
      <p style="margin-top:0">ครูสมชาย: "นักเรียนภีม! ลองตอบคำถามหน้ากระดานหน่อยซิ เครื่องดนตรีไทยชนิดใดเป็น 'เครื่องตีทำนองเอก' ที่ทำจากไม้ไผ่บงและใช้บรรเลงนำวงปี่พาทย์?"</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="primary-btn" data-ans="right">${iconLabel('music', 'ระนาดเอก')}</button>
        <button class="secondary-btn" data-ans="wrong">${iconLabel('music', 'จะเข้')}</button>
        <button class="secondary-btn" data-ans="wrong">${iconLabel('music', 'ปี่ชวา')}</button>
      </div>
      `
    );
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-ans]').forEach((b) => {
      b.addEventListener('click', () => {
        this.closeModal();
        if (b.dataset.ans === 'right') {
          this.sound.playClueChime();
          this.adjustSanity(25);
          if (!f.attendedClass) {
            f.attendedClass = true;
            this.state.baht += 50;
            this.sound.playCoinJingle();
            this.addClue('school_rumor');
            this.playCutscene('classroom_lesson', () => {
              this.startDialogue([
                {
                  speaker: 'เพื่อนร่วมชั้น ม.5/2 (กระซิบ)',
                  role: 'หลังจบคาบเรียน',
                  portrait: 'prim',
                  text: 'เก่งมากภีม! (+25 สติ & +50 ฿) ว่าแต่อย่าไปบ้าจี้ตามคำท้าไอ้ก้องเลยนะ... เมื่อวานตอนอยู่เวรเย็น ฉันก้มเก็บของใต้โต๊ะริมขวาสุดแถวเรานั่น เห็นมีรอยขีดกับเศษกระดาษเก่าๆ ซุกอยู่ใต้แผ่นไม้ด้วย ไม่รู้รุ่นพี่สมัยก่อนเขียนอะไรไว้',
                },
              ]);
            });
          } else {
            this.showToast('ครูสมชาย: "ตอบถูกเก่งมาก! (+25 สติ)" — (ภีมสังเกตแววตาครูหลบสายตาตอนพูดถึงปี 2554...)');
          }
          this.saveGame();
        } else {
          this.showToast('ครูสมชาย: "ยังไม่ใช่ลูก เครื่องตีไม้ไผ่บงคือ ระนาดเอก นะ!"', true);
        }
      });
    });
  }

  private interactClassroomNote(): void {
    this.state.flags.checkedDeskNote = true;
    this.addClue('classroom_note');
    this.sound.playPickup();
    this.startDialogue([
      {
        speaker: 'ภีม (แกะกระดาษสมุดฉีกเก่าใต้โต๊ะเรียน)',
        role: 'ห้องเรียน ม.5/2',
        portrait: 'player',
        text: 'กระดาษเหลืองกรอบเขียนด้วยลายมือสั่นๆ: "ความจริงทั้งหมดกับของสำคัญของดาวถูกเก็บไว้ในตู้เซฟห้องพักครู... รหัส 3 ตัวคือเลขที่เขาพยายามลบ — วันครบรอบตรงหลังศาลต้นโพธิ์, เลขตู้ชมรมชั้น 2, กับวันที่พาไปคลินิกหน้าปากซอย... ใครก็ได้ช่วยแฉมันที"',
      },
    ]);
    this.saveGame();
  }

  private interactLibraryArchive(): void {
    const f = this.state.flags;
    if (!f.checkedLibrary) {
      f.checkedLibrary = true;
      this.addClue('library_archive');
      this.addItem('old_cassette');
      this.sound.playClueChime();
      this.startDialogue([
        {
          speaker: 'ภีม (เปิดแฟ้มข่าวเก่าปี 2554)',
          role: 'หอสมุดโรงเรียนชั้น 1',
          portrait: 'player',
          text: 'แปลกมาก... หน้าบันทึกการสอบสวนคดีปี 2554 ถูกฉีกขาดหายไปทั้งแผ่น เหลือแค่ข่าวการเสียชีวิตของรุ่นพี่ "ดาวประกาย" กับชื่อคู่แข่งชมรมนาฏศิลป์ "น.ส. วิไลวรรณ" — แถมในซอกลิ้นชักมีม้วน "เทปโหมโรง 2554" ซุกอยู่ด้วย ลองเปิดฟังดูในกระเป๋าดีกว่า',
        },
      ]);
      this.saveGame();
    } else {
      if (!f.playedCassette) this.playCassetteModal();
      else this.showToast('ค้นแฟ้มข่าวปี 2554 และถอดเสียงท้ายเทปเรียบร้อยแล้ว');
    }
  }

  private playCassetteModal(): void {
    this.sound.playSwitchClick();
    this.runHorrorMiniGame(
      'tape_tune',
      '📼 กรอปรับความเร็ว "เทปโหมโรง 2554"',
      'ช่วงท้ายม้วนถูกอัดทับจนเสียงซ่าแทรก! ปรับหัวอ่านให้ตรงแถบสีทองเพื่อกู้เสียงทะเลาะวิวาทเมื่อ 15 ปีก่อน',
      () => {
        this.sound.playRanatNote(3, true);
        this.state.flags.playedCassette = true;
        this.addClue('cassette_audio');
        this.startDialogue([
          {
            speaker: 'เสียงผู้ชายในเทป (สั่นเครือเกรี้ยวกราด!)',
            role: 'บันทึกเสียงลับท้ายเทปปี 2554',
            portrait: 'worker',
            text: '"ดาว!! ถ้าเรื่องลูกในท้องหลุดออกไป ฉันหมดอนาคตข้าราชการแน่! เอาเงินนี่ไปจัดการเงียบๆ ซะ!" — (เสียงพี่ดาวร้องไห้สะอื้น: "หนูไม่เอาเงิน... ทำไมครูใจร้ายขนาดนี้!!")',
          },
          {
            speaker: 'เสียงผู้หญิงในเทป (หัวเราะเย็นยะเยือก)',
            role: 'นาทีถัดมาในห้องซ้อม',
            portrait: 'narrator',
            text: '"ตายจริง... นางรำคนเก่งตั้งท้องกับครูสมชายงั้นเหรอ?! รอให้ฉันแฉหน้าเสาธงพรุ่งนี้ทั้งคู่เลยเป็นไง!" — (เสียงฝีเท้าวิ่งหนีเข้าห้องกระจกและเสียงกลอนล็อกดังแกร๊ก!!)',
          },
          {
            speaker: 'ภีม (ขนลุกซู่ทั้งตัว)',
            role: 'ถอดรหัสความจริงจากม้วนเทป',
            portrait: 'player',
            text: 'เสียงผู้ชายในเทป... ทำไมคุ้นเหมือนเสียง "ครูสมชาย" เลยล่ะ?! แล้วผู้หญิงอีกคนก็น่าจะรู้จักกับคนในหมวดศิลปะ... แบบนี้คงต้องลองไปถามลุงมั่นหน้าป้อมกับไล่หาหลักฐานเก่าปี 2554 ให้รู้เรื่องแล้วล่ะ!',
          },
        ]);
        this.saveGame();
      }
    );
  }

  private interactJanitor(): void {
    const f = this.state.flags;
    if (!f.playedCassette && !f.checkedLibrary && !f.checkedDeskNote) {
      this.startDialogue([
        {
          speaker: 'ลุงมั่น',
          role: 'ภารโรงเก่าแก่ — ป้อมหน้าโรงเรียน',
          portrait: 'uncle',
          text: 'อ้าว ภีม ม.5/2 ทำไมยังไม่กลับบ้านอีกล่ะ? อย่าไปหลงกลคำท้าไอ้ก้องมันเชียว ข้างบนห้องดนตรีเก่ามันปิดตายมาหลายปีแล้ว ส่วนห้องพักครูเขาก็ห้ามนักเรียนเข้ามั่วซั่วถ้าไม่มีธุระจำเป็น ลุงให้กุญแจใครไม่ได้หรอก',
        },
      ]);
      return;
    }
    if (!f.talkedJanitor) {
      f.talkedJanitor = true;
      this.addClue('janitor_witness');
      this.addItem('teacher_key');
      this.sound.playPickup();
      this.startDialogue([
        {
          speaker: 'ลุงมั่น (ลดเสียงลงแล้วเหลือบซ้ายขวา)',
          role: 'ภารโรงเก่าแก่ — ป้อมหน้าโรงเรียน',
          portrait: 'uncle',
          text: 'เอ็งไปค้นเจอเทปกับเรื่องปี 2554 มาจากไหน... เฮ้อ คืนนั้นลุงได้ยินเสียงคนทะเลาะกันบนห้องซ้อมจริงๆ ทั้งครูผู้หญิงอย่าง "ครูวิไล" แล้วก็อาจารย์ผู้ชายอีกคน แต่ผู้ใหญ่เขาปิดปากกันเงียบ ลุงมันลูกจ้างไม่กล้ายุ่ง',
        },
        {
          speaker: 'ลุงมั่น',
          role: 'ยื่นกุญแจสำรองอย่างลังเล',
          portrait: 'uncle',
          text: 'เอ้า ถ้าอยากรู้ความจริงก็เอา "กุญแจห้องพักครูหมวดศิลปะ" ไปเปิดดูเงียบๆ ก่อน แต่อย่าให้ครูวิไลรู้ว่าลุงให้เชียว ส่วนกุญแจชั้น 3 ลุงยังไม่กล้าให้หรอก จนกว่าเอ็งจะหาหลักฐานเรื่องอาจารย์ผู้ชายจากคลินิกหน้าซอยหรือแถวศาลตายายมายืนยันได้เสียก่อน',
          choices: [
            {
              label: 'อาจารย์ผู้ชายคนนั้นเป็นใครเหรอครับลุง?',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'ลุงมั่น',
                    role: 'ภารโรงเก่าแก่ — ป้อมหน้าโรงเรียน',
                    portrait: 'uncle',
                    text: 'ลุงจำหน้าไม่ถนัดนักหรอก... แต่เคยเห็นแกทำผ้าเช็ดหน้าหรือใบเสร็จคลินิกตกไว้แถวหน้าซอย ลองเดินออกไปทางคลินิกหน้าซอยดูสิภีม',
                  },
                ]),
            },
            {
              label: 'ห้องพักครูหมวดศิลปะอยู่ชั้นไหนครับ?',
              action: () => {
                this.adjustSanity(10);
                this.startDialogue([
                  {
                    speaker: 'ลุงมั่น',
                    role: 'ภารโรงเก่าแก่ — ป้อมหน้าโรงเรียน',
                    portrait: 'uncle',
                    text: 'อยู่ชั้น 2 ฝั่งซ้ายเลยภีม ระวังอย่าให้เสียงดังตอนกลางคืนล่ะ ตั้งสติไว้ให้ดี (+10 สติ)',
                  },
                ]);
              },
            },
            {
              label: 'ขอบคุณครับลุง เดี๋ยวผมจะรีบไปสืบต่อครับ',
            },
          ],
        },
      ]);
      this.saveGame();
      return;
    }
    if (!f.talkedJanitorProof && (f.checkedClinic || f.checkedShrineAshes || f.unlockedSafeProof)) {
      f.talkedJanitorProof = true;
      this.addItem('music_room_key');
      this.sound.playPickup();
      this.startDialogue([
        {
          speaker: 'ลุงมั่น (เบิกตากว้างเมื่อเห็นหลักฐาน ส.ช.)',
          role: 'ป้อมหน้าโรงเรียน',
          portrait: 'uncle',
          text: 'ส.ช.... ที่แท้ตลอด 15 ปีแกทำตัวเป็นครูใจดีกลบเกลื่อนความผิดมาตลอดเลยรึ! เอา "กุญแจห้องดนตรีไทยชั้น 3" นี่ไปเถอะภีม ลุงเชื่อใจเอ็งแล้ว ถ้าได้ของสำคัญของหนูดาวมาก็เอาขึ้นไปคืนให้เธอเสียที',
        },
      ]);
      this.saveGame();
      return;
    }
    this.adjustSanity(15);
    this.showToast(
      !f.talkedJanitorProof
        ? 'ลุงมั่น: "ลองไปหาหลักฐานยืนยันแถวคลินิกหน้าปากซอยหรือหลังศาลตายายให้ได้ก่อน แล้วค่อยกลับมาเอากุญแจชั้น 3" (+15 สติ)'
        : 'ลุงมั่น: "ระวังตัวบนชั้น 3 ด้วยนะลูก ถ้าได้ยินเสียงระนาดผิดปกติให้รีบหลบในตู้ล็อกเกอร์!" (+15 สติ)'
    );
  }

  private interactTeacherDoor(): void {
    if (!this.state.inventory.includes('teacher_key')) {
      this.showToast('ประตูห้องพักครูหมวดศิลปะล็อกอยู่ — ลองคุยขอพวงกุญแจจากลุงมั่นภารโรงป้อมหน้าโรงเรียน');
      return;
    }
    this.enterRoom('teacher_office', 1, 21.5);
  }

  private interactTeacherWilai(): void {
    const f = this.state.flags;
    const h = (this.state.gameMinutes % 1440) / 60;
    if (h >= 19 || h < 5.5) {
      this.showToast('โต๊ะครูวิไลว่างเปล่าในยามวิกาล... แต่ตู้เซฟเหล็กมุมห้องยังคงตั้งอยู่');
      return;
    }
    if ((f.playedCassette || f.checkedClinic) && !f.confrontedWilai) {
      f.confrontedWilai = true;
      this.addClue('wilai_confession');
      this.sound.playScare();
      this.startDialogue([
        {
          speaker: 'ภีม (เปิดหลักฐานใบฝากครรภ์ & เทปเสียงปี 2554!)',
          role: 'จี้ถามครูวิไลวรรณกลางห้องพักครู',
          portrait: 'player',
          text: 'ครูวิไล!! ในเทปเสียงคืนนั้น ครูเป็นคนขู่จะประจานเรื่องพี่ดาวประกายท้องหน้าเสาธงใช่ไหม?! แล้วยังขโมยชฎาทองของพี่ดาวมาซ่อนไว้อีก!',
        },
        {
          speaker: 'ครูวิไล (หน้าซีดเผือด ลุกพรวดขึ้นจับขอบโต๊ะ)',
          role: 'ปฏิเสธเสียงสั่น',
          portrait: 'narrator',
          text: 'หยุดพูดจาเพ้อเจ้อเดี๋ยวนี้นะภีม! ฉันแค่... ฉันแค่เก็บชฎากับข้าวของเก่าของชมรมไว้ไม่ให้เกะกะ! ส่วนเรื่องผู้ชายคนนั้น... คนที่ทำให้ดาวมันหมดหนทางก็ไม่ใช่ฉันสักหน่อย ไปถาม "ครูสมชาย" เองสิ!!',
        },
        {
          speaker: 'ครูวิไล (รีบขวางหน้าตู้เซฟมุมห้อง)',
          role: 'ห้องพักครูหมวดศิลปะ',
          portrait: 'narrator',
          text: 'อย่าคิดจะมายุ่งกับตู้เซฟส่วนตัวของครูเด็ดขาด! ไม่มีอะไรข้างในทั้งนั้น ออกไปจากห้องพักครูเดี๋ยวนี้ ก่อนครูจะเรียกผู้ปกครอง!',
        },
      ]);
      this.saveGame();
      return;
    }
    this.startDialogue([
      {
        speaker: 'ครูวิไล (มองลอดแว่นอย่างไม่พอใจ)',
        role: 'หัวหน้าชมรมนาฏศิลป์',
        portrait: 'narrator',
        text: 'อ้าว ภีม ม.5/2 เข้ามาทำอะไรในห้องพักครู? ถ้าไม่มีงานส่งก็รีบกลับห้องเรียนไป อย่ามัวสนใจข่าวลือไร้สาระเรื่องตึกชั้น 3 เลย',
        choices: [
          {
            label: 'ขอโทษครับครู ผมแค่อยากถามเรื่องประวัติชมรมนาฏศิลป์เมื่อปี 2554',
            action: () =>
              this.startDialogue([
                {
                  speaker: 'ครูวิไล (เสียงแข็งขึ้นทันที)',
                  role: 'หัวหน้าชมรมนาฏศิลป์',
                  portrait: 'narrator',
                  text: 'เรื่องเก่าตั้งสิบกว่าปีแล้วจะรื้อฟื้นขึ้นมาทำไม! ห้องดนตรีเก่าบนนั้นชำรุดหมดแล้ว ใครขึ้นไปครูลบจิตพิสัยหมดทุกคน เข้าใจไหม?!',
                },
              ]),
          },
          {
            label: 'ไม่มีอะไรครับครู เดี๋ยวผมกลับห้องเรียนก่อนครับ',
          },
        ],
      },
    ]);
  }

  private interactTeacherSafe(): void {
    const f = this.state.flags;
    if (f.unlockedSafeProof) {
      this.showToast('ตู้เซฟเปิดออกแล้ว — คุณนำ "ชฎาทองโบราณ & จดหมายลาตาย" ออกมาเรียบร้อย');
      return;
    }
    const d1 = f.checkedShrineAshes ? '7' : '?';
    const d2 = f.checkedLockerF2 ? '2' : '?';
    const d3 = f.checkedClinic ? '9' : '?';
    let code = '';
    this.openModal(
      'ตู้เซฟนิรภัยมุมโต๊ะครูวิไล',
      `
      <p style="text-align:center;color:#9fa6b8;margin-top:0">กรอกรหัส 3 หลักจากการสืบสวน: [<strong style="color:#fde047">${d1}</strong>] - [<strong style="color:#fde047">${d2}</strong>] - [<strong style="color:#fde047">${d3}</strong>]</p>
      <div style="font-size:0.78rem;text-align:center;color:#94a3b8;margin-bottom:8px">วันหลังศาลตายาย • เลขตู้ล็อกเกอร์ชมรม • วันที่ตรวจคลินิกหน้าปากซอย</div>
      <div class="keypad-display" id="safe-disp">---</div>
      <div class="keypad-grid">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'ตกลง'].map((k) => `<button class="keypad-btn" data-skp="${k}">${k}</button>`).join('')}
      </div>
      `
    );
    const disp = document.getElementById('safe-disp')!;
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-skp]').forEach((b) => {
      b.addEventListener('click', () => {
        this.sound.playSwitchClick();
        const v = b.dataset.skp!;
        if (v === 'C') code = '';
        else if (v === 'ตกลง') {
          if (code === '729') {
            f.unlockedSafeProof = true;
            this.addItem('gold_chada');
            this.addItem('daw_diary_proof');
            this.addClue('wilai_safe_proof');
            this.closeModal();
            this.sound.playClueChime();
            this.startDialogue([
              {
                speaker: 'ภีม (เบิกตากว้าง)',
                role: 'หน้าตู้เซฟห้องพักครู',
                portrait: 'player',
                text: 'ข้างในตู้เซฟมี "ชฎาทองโบราณ" กับ "จดหมายลาตายตัวจริงของพี่ดาวประกาย"!! เธอเขียนชัดเจนว่า "ครูสมชาย" คือพ่อของลูกในท้องที่ขู่ให้ทำแท้งแล้วทอดทิ้ง ส่วนครูวิไลก็ขู่ประจานจนเธออับอาย... ต้องเอาหลักฐานนี้ไปเค้นครูสมชายในห้อง ม.5/2 แล้ว!',
              },
            ]);
            this.saveGame();
            return;
          } else {
            this.showToast('รหัสตู้เซฟไม่ถูกต้อง! ลองทบทวนตัวเลขจากหลักฐานทั้ง 3 จุดใหม่อีกครั้ง', true);
            code = '';
          }
        } else if (code.length < 3) code += v;
        disp.textContent = code.padEnd(3, '-');
      });
    });
  }

  private interactMusicDoor(): void {
    if (!this.state.inventory.includes('music_room_key')) {
      this.showToast('ประตูห้องดนตรีไทยล็อกโซ่! ขอ "กุญแจห้องดนตรีไทย" จากลุงมั่นภารโรงป้อมหน้าโรงเรียน');
      return;
    }
    if (!this.musicDoorUnlocked) {
      this.runHorrorMiniGame(
        'lockpick',
        '🔓 ไขแม่กุญแจโซ่ตรวนห้องดนตรีไทยชั้น 3',
        'แม่กุญแจคล้องโซ่ขึ้นสนิมแน่น และมีเสียงระนาดก้องแผ่วๆ ลอดมาจากด้านใน... ไขสลักทั้ง 3 ชั้นให้เปิดออก!',
        () => {
          this.musicDoorUnlocked = true;
          this.enterRoom('music_room', 3, 22.0);
        }
      );
      return;
    }
    this.enterRoom('music_room', 3, 22.0);
  }

  private interactRanatStage(): void {
    const f = this.state.flags;
    if (f.playedRanatNight) {
      this.sound.playRanatNote(0, true);
      this.showToast('เสียงระนาดเอกก้องสะท้อนเย็นยะเยือกในห้องดนตรีไทย!');
      return;
    }
    if (!this.isNightTime()) {
      this.sound.playRanatNote(2, false);
      this.showToast('ลองตีระนาดเอกตอนกลางวันเสียงไพเราะกังวาน — คำท้าต้องมาตีและถ่ายรูปหลัง 19:00 น.!');
      return;
    }

    // Interactive 6-Note Thai Ranat Melody Mini-Game!
    let seqIdx = 0;
    const targetSeq = [0, 1, 2, 3, 2, 0];
    this.openModal(
      'มินิเกมบรรเลงระนาดเอก 6 จังหวะ (ทำตามคำท้ากลางดึก!)',
      `
      <p style="margin-top:0">กดตีลูกระนาดเรียงตามทำนองโบราณ <strong style="color:#fde047">โด → เร → มี → ซอล → มี → โด</strong>:</p>
      <div id="ranat-prog" style="margin-bottom:10px;color:#38bdf8">ขั้นที่ 1/6: กดลูก "โด"</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">
        <button class="secondary-btn" data-rn="2">มี</button>
        <button class="secondary-btn" data-rn="0">โด</button>
        <button class="secondary-btn" data-rn="3">ซอล</button>
        <button class="secondary-btn" data-rn="1">เร</button>
      </div>
      `
    );
    const names = ['โด', 'เร', 'มี', 'ซอล', 'มี', 'โด'];
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-rn]').forEach((b) => {
      b.addEventListener('click', () => {
        const n = Number(b.dataset.rn);
        this.sound.playRanatNote(n, true);
        if (n === targetSeq[seqIdx]) {
          seqIdx++;
          if (seqIdx >= targetSeq.length) {
            f.playedRanatNight = true;
            this.closeModal();
            this.playCutscene('music_room_ranat', () => {
              this.ghostChase = true;
              this.ghostChaseTimer = 14;
              this.ghostFloor = 3;
              this.ghostX = 4.5;
              const cLabel = this.chaseBanner.querySelector('span:last-child');
        if (cLabel) cLabel.textContent = 'ผีนางรำกำลังตามแสงไฟฉายมา! รีบวิ่งไปซ่อนในล็อกเกอร์ หรือ ห้องน้ำหลบภัย!';
        this.chaseBanner.classList.remove('hidden');
              this.sound.playScare();
              this.showToast('วิญญาณผีนางรำตื่นขึ้นหน้ากระจกแล้ว!! ถ่ายรูปหน้ากระจก [C / E] แล้วรีบหนี!', true);
            });
            this.saveGame();
          } else {
            document.getElementById('ranat-prog')!.textContent = `ขั้นที่ ${seqIdx + 1}/6: กดลูก "${names[seqIdx]}"`;
          }
        } else {
          seqIdx = 0;
          document.getElementById('ranat-prog')!.textContent = 'ผิดคีย์! เริ่มกดใหม่จากลูก "โด"';
        }
      });
    });
  }

  private interactMusicMirror(): void {
    const f = this.state.flags;
    if (!this.isNightTime()) {
      this.showToast('กระจกบานใหญ่หน้าเวทีห้องดนตรีไทย — ตอนกลางวันสะท้อนเงาห้องเรียนปกติ');
      return;
    }
    this.sound.playCameraShutter();
    if (!f.snappedMirrorPhoto) {
      f.snappedMirrorPhoto = true;
      this.addClue('mirror_photo');
      if (!this.state.photos.includes('ภาพถ่ายผีนางรำหน้ากระจกห้องดนตรีไทย')) {
        this.state.photos.push('ภาพถ่ายผีนางรำหน้ากระจกห้องดนตรีไทย');
      }
      this.sound.playScare();
      this.adjustSanity(-15);
      this.startDialogue([
        {
          speaker: 'ภีม (ชัตเตอร์มือถือสว่างวาบ!)',
          role: 'หน้ากระจกห้องดนตรีไทย — กลางดึก',
          portrait: 'player',
          text: 'แชะ!! ในรูปถ่ายติดเงาหญิงสวมสไบแดงยืนกุมท้องร้องไห้เป็นสายเลือดแล้วเอียงคอจ้องเขม็ง!! คำท้าสำเร็จแล้ว... เธอชี้นิ้วไปทาง "ห้องพักครูชั้น 1" ราวกับอยากให้เราเปิดโปงจดหมายความจริงในตู้เซฟและนำ "ชฎาทอง" กลับมา!',
        },
      ]);
      this.saveGame();
    } else {
      this.showToast('ถ่ายภาพหลักฐานหน้ากระจกไว้แล้ว — รีบไปค้นตู้เซฟห้องพักครูชั้น 1 หรือคืนชฎาทองที่แท่นบูชา!');
    }
  }

  private interactMusicAltar(): void {
    const f = this.state.flags;
    if (!this.state.inventory.includes('gold_chada')) {
      this.showToast('แท่นบูชาครูนาฏศิลป์ว่างเปล่าไร้ "ชฎาทองโบราณ" — ลองไปค้นตู้เซฟในห้องพักครูวิไล (ชั้น 1)');
      return;
    }
    f.returnedChadaCrown = true;
    this.removeItem('gold_chada');
    this.ghostChase = false;
    this.chaseBanner.classList.add('hidden');
    this.sound.playClueChime();
    this.saveGame();

    const endType: EndingType =
      f.unlockedSafeProof &&
      f.snappedMirrorPhoto &&
      f.confrontedKongTwist &&
      f.confrontedSomchai &&
      f.confrontedWilai &&
      f.playedCassette
        ? 'true'
        : 'normal';

    this.playCutscene('dancer_finale', () => {
      this.startDialogue([
        {
          speaker: 'วิญญาณพี่ดาวประกาย',
          role: 'หน้าแท่นบูชาห้องดนตรีไทย',
          portrait: 'prim',
          text: '(ร่ายรำโค้งคำนับอย่างอ่อนช้อยกลางแสงสีทอง) "ขอบคุณที่นำชฎาทองและทวงคืนความยุติธรรมให้พี่... จากนี้ไปโรงเรียนมัธยมจันทรารัตน์จะไม่มีเสียงร่ำไห้ยามค่ำคืนอีกแล้ว..."',
          choices: [
            {
              label: 'สรุปความจริงทั้งหมดและปิดฉาก Chapter 3 อย่างสมบูรณ์',
              action: () => this.triggerEnding(endType),
            },
          ],
        },
      ]);
    });
  }

  private triggerEnding(type: EndingType): void {
    this.state.flags.endingReached = type;
    this.paused = true;
    this.endingModalActive = true;
    this.ghostChase = false;
    this.chaseBanner.classList.add('hidden');
    this.saveGame();

    const info: Record<EndingType, { title: string; sub: string; body: string }> = {
      true: {
        title: 'Chapter 3 True Ending — กระชากหน้ากาก & ปลดปล่อยดวงวิญญาณแม่ลูก',
        sub: 'เปิดโปงทั้ง "ครูสมชาย", "ครูวิไล" และ "แก๊งไอ้ก้อง" ได้ครบ 100%',
        body: 'ภาพถ่ายหน้ากระจก เทปโหมโรงปี 2554 ใบฝากครรภ์คลินิก เศษสัญญาหมั้น และจดหมายลาตายในเซฟ 729 ถูกส่งถึงตำรวจและกระทรวงศึกษาธิการ! "ครูสมชาย" ผู้ซ่อนหน้ากากคนดีถูกถอดใบประกอบวิชาชีพและจับกุมทันทีพร้อม "ครูวิไล" ส่วนไอ้ก้องสารภาพผิดทั้งหมด ดวงวิญญาณพี่ดาวประกายและลูกน้อยพ้นบ่วงกรรมสู่สุคติในแสงรุ่งอรุณ...',
      },
      normal: {
        title: 'Chapter 3 Normal Ending — คืนชฎาแต่ความจริงยังเปิดโปงไม่หมด',
        sub: 'ดวงวิญญาณสงบลงชั่วคราว แต่ผู้ร้ายตัวจริง (ครูสมชาย/ครูวิไล) ยังลอยนวลบางส่วน',
        body: 'ภีมวางชฎาทองคืนที่แท่นบูชาได้สำเร็จ ผีนางรำสงบลงและปล่อยให้ภีมกลับบ้านปลอดภัย ทว่าหลักฐานเทปเสียง การคาดคั้นครูวิไล ครูสมชาย และไอ้ก้องยังไม่ครบถ้วนพอจะจับกุมผู้กระทำผิดทั้งหมด...',
      },
      bad: {
        title: 'Chapter 3 Bad Ending — นาฏศิลป์นิรันดร์บนชั้น 3',
        sub: 'สติหมดสิ้นท่ามกลางเสียงระนาดยามวิกาล',
        body: 'ความกลัวครอบงำจนภีมก้าวพลาดในความมืด เหลือเพียงมือถือและกล้องที่ยังเปิดแฟลชทิ้งไว้หน้ากระจกห้องดนตรีไทย...',
      },
    };

    const d = info[type];
    const rank = evaluateChapterRank({
      chapterId: 'ch3',
      endingType: type,
      cluesFound: this.state.clues.length,
      totalClues: Object.keys(CH3_CLUES).length,
      sanity: this.state.sanity,
    });
    this.openModal(
      d.title,
      `
      <h3 style="color:#f6d594;margin-top:0">${d.sub}</h3>
      <p>${d.body}</p>
      ${rank.summaryHtml}
      <div style="margin-top:14px;padding:10px;background:rgba(255,255,255,0.05);border-radius:4px;font-size:0.86rem;color:#9fa6b8">
        เบาะแสที่รวบรวมได้: <strong>${this.state.clues.length}/${Object.keys(CH3_CLUES).length}</strong> • วันที่: วันที่ ${this.state.day}
      </div>
      <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
        <button id="ch3-restart" class="secondary-btn">เล่น Chapter 3 ใหม่</button>
        <button id="ch3-menu" class="primary-btn">กลับหน้าหลักเลือกบท</button>
      </div>
      `
    );
    document.getElementById('ch3-restart')?.addEventListener('click', () => {
      this.endingModalActive = false;
      this.closeModal();
      this.paused = false;
      this.startNewGame();
    });
    document.getElementById('ch3-menu')?.addEventListener('click', () => {
      this.endingModalActive = false;
      this.closeModal();
      this.onExitToMenu();
    });
  }

  private openSchoolBusModal(): void {
    this.sound.playVehicleHorn();
    this.openModal(
      'รถสองแถวนักเรียน — เดินทางด่วน',
      `
      <p style="margin-top:0">เลือกจุดจอดรถสองแถว (ฟรีสำหรับนักเรียน):</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="secondary-btn" data-bus="-110">${iconLabel('home', 'หน้าบ้านของภีม (-110 ม.)')}</button>
        <button class="secondary-btn" data-bus="-52">${iconLabel('compass', 'หน้าซุ้มประตูโรงเรียนมัธยมจันทรารัตน์ (-52 ม.)')}</button>
        <button class="secondary-btn" data-bus="50">${iconLabel('coin', 'หน้าโรงอาหาร &amp; สหกรณ์โรงเรียน (+50 ม.)')}</button>
      </div>
      `
    );
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-bus]').forEach((b) => {
      b.addEventListener('click', () => {
        const dest = Number(b.dataset.bus);
        this.closeModal();
        this.ridingBike = false;
        this.playCutscene('songthaew_ride', () => {
          this.state.x = dest;
          this.updateHUD();
          this.saveGame();
        });
      });
    });
  }

  private interactCoopShop(): void {
    const h = (this.state.gameMinutes % 1440) / 60;
    if (h >= 18.0 || h < 6.0) {
      this.showToast('ร้านสหกรณ์โรงเรียนปิดประตูเหล็กแล้วในยามค่ำคืน!');
      return;
    }
    const f = this.state.flags;
    const canAskGossip = f.checkedDeskNote || f.checkedLibrary || f.playedCassette || f.talkedJanitor;
    this.openModal(
      `สหกรณ์โรงเรียน (เงินติดตัว: ${this.state.baht} ฿)`,
      `
      <p style="margin-top:0">ป้าแม่ค้าสหกรณ์: "เอาอะไรดีลูกภีม เตรียมเสบียงไว้หน่อยไหม เย็นๆ เดี๋ยวป้าก็เก็บร้านแล้วนะ"</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        ${canAskGossip ? `<button class="primary-btn" data-gossip="1">${iconLabel('search', 'กระซิบถามป้าเรื่องเหตุผิดปกติในโรงเรียน')}</button>` : ''}
        <button class="secondary-btn" data-buy="battery_pack" data-p="30">${iconLabel('battery', 'ถ่านไฟฉายพลังสูง (30 ฿) — ฟื้นแบต +85%')}</button>
        <button class="secondary-btn" data-buy="inhaler" data-p="25">${iconLabel('wind', 'ยาดมสมุนไพร (25 ฿) — ฟื้นสติ +35%')}</button>
        <button class="secondary-btn" data-buy="chilled_soda" data-p="20">${iconLabel('water', 'น้ำแดงโซดา (20 ฿) — ฟื้นสติ +30% &amp; กำลังวิ่ง 100%')}</button>
      </div>
      `
    );
    this.modalBody.querySelector('[data-gossip]')?.addEventListener('click', () => {
      this.closeModal();
      this.state.flags.askedCoopGossip = true;
      this.addClue('coop_gossip');
      this.startDialogue([
        {
          speaker: 'ป้าแม่ค้าสหกรณ์ (ชะโงกหน้าลดเสียง)',
          role: 'โรงอาหารโรงเรียน',
          portrait: 'vendor',
          text: 'อุ๊ย อย่าเอ็ดไปนะลูก... เมื่ออาทิตย์ก่อนตอนป้าเดินไปปิดไฟโรงอาหาร เห็นครูฝ่ายศิลปะรีบเดินลงมาจากแถวตู้ล็อกเกอร์ชั้น 2 หน้าตาเลิ่กลั่กชอบกล แถมคนกวาดลานวัดข้างรั้วยังเล่าว่าเห็นคนเอาลังเอกสารเก่าไปเผาตรงต้นโพธิ์หลังศาลตายายด้วย ป้าก็ไม่กล้าถามหรอก',
        },
      ]);
      this.saveGame();
    });
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.buy!;
        const p = Number(b.dataset.p);
        if (this.state.baht < p) return this.showToast(`เงินไม่พอ (ต้องใช้ ${p} ฿)`, true);
        this.state.baht -= p;
        this.sound.playCoinJingle();
        this.addItem(id);
        this.closeModal();
        this.updateExtraHud();
        this.saveGame();
      });
    });
  }

  private interactBamiCart(): void {
    this.sound.playUIClick();
    this.openModal(
      `รถเข็นชายสี่หมี่เกี๊ยวหน้าโรงเรียน (เงินติดตัว: ${this.state.baht} ฿)`,
      `
      <p style="margin-top:0">ลุงพ่อค้าชายสี่: "รับบะหมี่เกี๊ยวหมูแดงร้อนๆ สักชามไหมไอ้หนุ่ม เติมพลังก่อนเข้าเรียนหรือท้าพิสูจน์!"</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="primary-btn" data-bami="35">${iconLabel('flame', 'บะหมี่เกี๊ยวหมูแดงพิเศษ (35 ฿) — ฟื้นสติ +40% &amp; กำลังวิ่ง 100%')}</button>
      </div>
      `
    );
    this.modalBody.querySelector('[data-bami]')?.addEventListener('click', () => {
      if (this.state.baht < 35) return this.showToast('เงินไม่พอ (ต้องใช้ 35 ฿)', true);
      this.state.baht -= 35;
      this.sound.playCoinJingle();
      this.addItem('bami_kiew');
      this.closeModal();
      this.updateExtraHud();
      this.saveGame();
    });
  }

  private interactBasketballGame(): void {
    this.openModal(
      'สนามบาสโรงเรียน — มินิเกมชู้ตบาส',
      `
      <p style="margin-top:0">กดปล่อยบอลเมื่อเคอร์เซอร์วิ่งเข้าโซนสีส้ม:</p>
      <div style="height:24px;background:#0f172a;border:1px solid #f97316;border-radius:8px;position:relative;overflow:hidden;margin:14px 0">
        <div style="position:absolute;left:38%;width:24%;top:0;bottom:0;background:rgba(249,115,22,0.4)"></div>
        <div id="ch3-bb" style="position:absolute;top:2px;bottom:2px;width:10px;background:#fde047;left:0%"></div>
      </div>
      <button id="ch3-bb-go" class="primary-btn" style="width:100%">${iconLabel('shotgun', 'ชู้ตบาส!')}</button>
      `
    );
    const cur = document.getElementById('ch3-bb')!;
    let pos = 0;
    let dir = 1;
    const tm = window.setInterval(() => {
      if (!this.modalOpen) return clearInterval(tm);
      pos += dir * 3.8;
      if (pos >= 92) { pos = 92; dir = -1; }
      else if (pos <= 0) { pos = 0; dir = 1; }
      cur.style.left = `${pos}%`;
    }, 28);
    document.getElementById('ch3-bb-go')?.addEventListener('click', () => {
      clearInterval(tm);
      this.closeModal();
      const hit = pos >= 35 && pos <= 65;
      this.adjustSanity(hit ? 25 : 10);
      if (hit) this.sound.playClueChime();
      this.showToast(hit ? 'สวบ! ลงห่วงสวยๆ (+25 สติ)' : 'แกร๊ง! ขยับร่างกายคลายเครียด (+10 สติ)');
    });
  }

  private interactSchoolShrine(): void {
    const f = this.state.flags;
    this.adjustSanity(25);
    this.sound.playClueChime();
    if (!f.prayedShrine) {
      f.prayedShrine = true;
      this.addItem('holy_sai_sin');
      this.showToast('กราบขอพรศาลตายายใต้ต้นโพธิ์ ได้รับ "ด้ายสายสิญจน์ศาลตายาย" คุ้มครองกาย!');
      this.saveGame();
    } else {
      this.showToast('นั่งพักใต้ร่มต้นโพธิ์ศาลตายาย (+25 สติ)');
    }
  }

  private interactRestroomMirror(): void {
    const f = this.state.flags;
    if (f.checkedRestroom) {
      this.adjustSanity(10);
      this.showToast('ล้างหน้าเรียกสติที่อ่างล้างหน้า (+10 สติ) — รอยขูดปี 2554 ยังติดอยู่บนมุมกระจก');
      return;
    }
    this.runHorrorMiniGame(
      'stealth_search',
      '🪞 เช็ดคราบฝ้าบนกระจกห้องน้ำที่แตกร้าว',
      'น้ำจากก๊อกไหลออกมาเองเบาๆ! กดค้างเพื่อเช็ดกระจก — หยุดมือทันทีเมื่อเงาสะท้อนด้านหลังขยับ!',
      () => {
        f.checkedRestroom = true;
        this.addClue('restroom_clue');
        this.adjustSanity(20);
        this.sound.playClueChime();
        this.startDialogue([
          {
            speaker: 'ภีม',
            role: 'หน้ากระจกอ่างล้างหน้าห้องน้ำนักเรียน',
            portrait: 'player',
            text: 'พอปาดไอน้ำออก... ตรงมุมกระจกมีรอยลิปสติกเก่าขูดซ่อนไว้เมื่อปี 2554: "ห้องดนตรีชั้น 3 มีคนเห็นทั้งหมด... อย่าเชื่อคำพูดครูหมวดศิลป์!" ชัดเลยว่ามีคนพยายามปิดปากดาวประกายในโรงเรียนนี้! (ลองกด [C] ถ่ายภาพไว้เป็นหลักฐานด้วยได้)',
          },
        ]);
        this.saveGame();
      },
      () => {
        this.adjustSanity(-12);
        this.showToast('ก๊อกน้ำเปิดแรงกะทันหันและเงาชุดสไบวาบผ่านกระจกหลัง! (-12 สติ)', true);
      }
    );
  }

  private openSleepModal(): void {
    this.openModal(
      'ห้องนอนของภีม — พักผ่อน & รอเวลา',
      `
      <p style="margin-top:0">เลือกเวลาตื่น ชาร์จแบตไฟฉายมือถือเต็ม 100% หรือเซฟเกม:</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">
        <button class="secondary-btn" data-slp="460">${iconLabel('sun', 'เช้าไปเรียน (07:40)')}</button>
        <button class="secondary-btn" data-slp="750">${iconLabel('sun', 'เที่ยงวัน (12:30)')}</button>
        <button class="primary-btn" data-slp="1260">${iconLabel('moon', 'คืนท้าพิสูจน์ (21:00)')}</button>
        <button class="secondary-btn" id="ch3-save-now">${iconLabel('save', 'บันทึกเกมตอนนี้')}</button>
      </div>
      `
    );
    this.modalBody.querySelectorAll<HTMLElement>('[data-slp]').forEach((el) => {
      el.addEventListener('click', () => {
        const m = Number(el.dataset.slp);
        if (m <= this.state.gameMinutes) this.state.day++;
        this.state.gameMinutes = m;
        this.state.sanity = 100;
        this.state.battery = 100;
        this.stamina = 100;
        this.closeModal();
        this.updateHUD();
        this.saveGame();
        this.showToast('พักผ่อน & ชาร์จไฟฉายเต็ม 100% เรียบร้อย!');
      });
    });
    document.getElementById('ch3-save-now')?.addEventListener('click', () => this.saveGame(false));
  }

  private takePhoto(): void {
    if (this.modalOpen || this.activeDialogue.length > 0 || this.cutscene.isPlaying()) return;
    this.sound.playCameraShutter();
    if (this.currentRoom === 'music_room' && Math.abs(this.state.x - 3.6) < 2.8) {
      this.interactMusicMirror();
    } else if (this.currentRoom === 'restroom' && Math.abs(this.state.x - (-1.6)) < 2.6) {
      if (!this.state.photos.includes('ภาพถ่ายรอยลิปสติกปี 2554 บนกระจกห้องน้ำ')) {
        this.state.photos.push('ภาพถ่ายรอยลิปสติกปี 2554 บนกระจกห้องน้ำ');
        this.adjustSanity(15);
        this.saveGame();
      }
      this.showToast('📷 แชะ! ถ่ายภาพรอยลิปสติกบนกระจกห้องน้ำติดเงาชฎาลางๆ! (+15 สติ)');
    } else if (this.ghostChase || this.ghostShowTimer > 0) {
      if (!this.state.photos.includes('ภาพถ่ายผีนางรำกลางทางเดิน')) {
        this.state.photos.push('ภาพถ่ายผีนางรำกลางทางเดิน');
        this.adjustSanity(15);
        this.saveGame();
      }
      this.showToast('📷 แชะ! เก็บภาพผีนางรำได้กลางทางเดิน (+15 สติ)');
    } else {
      this.showToast('📷 แชะ! บันทึกภาพบรรยากาศโรงเรียน (จุดสำคัญ: หน้ากระจกห้องดนตรีไทยตอนกลางคืน)');
    }
  }

  private toggleBicycle(): void {
    if (this.currentRoom !== 'outside' || this.state.floor !== 0) {
      return this.showToast('ปั่นจักรยานได้เฉพาะบนถนน/ลานชั้นล่างเท่านั้น');
    }
    this.ridingBike = !this.ridingBike;
    this.sound.playBicycleBell();
    setTouchButtonIcon(this.touchBike, 'bike', undefined, this.ridingBike);
    this.renderInventory();
    this.showToast(this.ridingBike ? 'ขึ้นปั่นจักรยานเสือหมอบ!' : 'จอดจักรยานแล้ว');
  }

  private toggleFlashlight(): void {
    this.sound.init();
    this.sound.playSwitchClick();
    if (!this.state.flashlightOn && this.state.battery <= 0) {
      return this.showToast('แบตไฟฉายหมด! ซื้อถ่านที่สหกรณ์หรือนอนชาร์จที่บ้าน', true);
    }
    this.state.flashlightOn = !this.state.flashlightOn;
    this.btnFlashlight.classList.toggle('active', this.state.flashlightOn);
    setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, this.state.flashlightOn);
  }

  private useItem(id: string): void {
    const it = CH3_ITEMS[id];
    if (!it) return;
    this.sound.playUIClick();
    if (id === 'inhaler') {
      this.adjustSanity(35);
      this.removeItem('inhaler');
      return this.showToast('สูดยาดมเรียกสติ (+35 สติ)');
    }
    if (id === 'chilled_soda') {
      this.adjustSanity(30);
      this.stamina = 100;
      this.removeItem('chilled_soda');
      return this.showToast('ดื่มน้ำแดงโซดาเย็นซ่า (+30 สติ & กำลังวิ่ง 100%)');
    }
    if (id === 'bami_kiew') {
      this.adjustSanity(40);
      this.stamina = 100;
      this.removeItem('bami_kiew');
      return this.showToast('กินบะหมี่เกี๊ยวหมูแดงชายสี่อิ่มจุใจ (+40 สติ & กำลังวิ่ง 100%)');
    }
    if (id === 'holy_sai_sin') {
      this.adjustSanity(45);
      this.removeItem('holy_sai_sin');
      return this.showToast('อาราธนาด้ายสายสิญจน์ศาลตายาย (+45 สติ)');
    }
    if (id === 'battery_pack') {
      this.state.battery = Math.min(100, this.state.battery + 85);
      this.removeItem('battery_pack');
      this.updateExtraHud();
      return this.showToast('ชาร์จพลังไฟฉาย +85% แล้ว!');
    }
    if (id === 'bicycle') return this.toggleBicycle();
    if (id === 'camera_phone') return this.takePhoto();
    if (id === 'old_cassette') return this.playCassetteModal();
    this.showToast(`${it.name} — ${it.description}`);
  }

  private interactClinicArchive(): void {
    if (this.isNightTime()) {
      this.showToast('คลินิก & ร้านยาปิดประตูเหล็กม้วนแล้วตอนกลางคืน! แวะมาใหม่ช่วง 06:00–19:00 น.');
      return;
    }
    const f = this.state.flags;
    if (f.checkedClinic) {
      this.showToast('ตรวจแฟ้มผู้ป่วยปี 2554 แล้ว — ใบฝากครรภ์วันที่ 9 ธ.ค. ลงชื่อผู้จ่ายเงิน "นาย ส.ช."');
      return;
    }
    this.openModal(
      'คลินิก & ร้านยาหน้าโรงเรียน',
      `
      <p style="margin-top:0">พนักงานคลินิก: "หนูมาซื้อยาหรือขอค้นประวัติเวชระเบียนเก่าคะ? ถ้าเป็นแฟ้มเอกสารเมื่อสิบกว่าปีก่อนทางร้านคิดค่าค้นเอกสาร 15 บาทนะจ๊ะ"</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="primary-btn" data-clinic="1">ขอค้นแฟ้มเวชระเบียนปี 2554 (ค่าธรรมเนียม 15 ฿)</button>
      </div>
      `
    );
    this.modalBody.querySelector('[data-clinic]')?.addEventListener('click', () => {
      if (this.state.baht < 15) return this.showToast('เงินไม่พอ (ต้องใช้ 15 ฿ — ลองเข้าเรียนช่วงกลางวันดูก่อน)', true);
      this.state.baht -= 15;
      f.checkedClinic = true;
      this.closeModal();
      this.addItem('clinic_receipt');
      this.addClue('clinic_record');
      this.updateExtraHud();
      this.startDialogue([
        {
          speaker: 'พยาบาลคลินิก (พลิกแฟ้มเก่าปี 2554)',
          role: 'คลินิกหน้าปากซอย',
          portrait: 'vendor',
          text: 'เจอแล้วจ้ะ... บัตรตรวจคนไข้ชื่อ "ด.ญ. ดาวประกาย อายุครรภ์ 10 สัปดาห์" วันที่ 9 ธันวาคม 2554 ในช่องผู้รับรองค่าใช้จ่ายเซ็นย่อไว้ว่า "นาย ส.ช." ... ทำไมคนไข้เด็กมัธยมถึงมากับผู้ใหญ่ชื่อย่อนี้นะ',
        },
      ]);
      this.saveGame();
    });
  }

  private interactShrineAshes(): void {
    const f = this.state.flags;
    if (f.checkedShrineAshes) {
      this.showToast('ตรวจสอบกองเถ้าแล้ว — เศษกระดาษลงวันที่ "7 กุมภาพันธ์ 2554" ลงชื่อ "ส.ช."');
      return;
    }
    this.runHorrorMiniGame(
      'stealth_search',
      '🔎 เขี่ยคุ้ยกองเถ้าหลังศาลตายายอย่างระมัดระวัง',
      'เศษกระดาษเปราะมากและอาจมีคนเดินผ่านแถวหลังโรงเรียน! กดค้างเพื่อเขี่ยเถ้าอย่างเบามือ และหยุดมือเมื่อได้ยินเสียงคนเดิน',
      () => {
        f.checkedShrineAshes = true;
        this.addClue('shrine_ashes');
        this.sound.playPickup();
        this.startDialogue([
          {
            speaker: 'ภีม (เขี่ยกองขี้เถ้าหลังต้นโพธิ์)',
            role: 'สวนหลังโรงเรียน',
            portrait: 'player',
            text: 'เศษกระดาษที่ยังไหม้ไม่หมดนี่มัน... จดหมายนัดเก่าลงวันที่ "7 กุมภาพันธ์" ลงท้ายด้วยลายเซ็นย่อ "รักเสมอ — ส.ช." วันที่ 7 เดือนสอง... น่าจะเป็นหลักฐานที่คนคนนั้นพยายามเอามาเผาทิ้งแน่ๆ!',
          },
        ]);
        this.saveGame();
      }
    );
  }

  private interactLockerF2(): void {
    if (this.ghostChase) {
      this.enterHideSpot('ตู้ล็อกเกอร์ชั้น 2');
      return;
    }
    const f = this.state.flags;
    this.openModal(
      'ตู้ล็อกเกอร์ชมรมนาฏศิลป์ ชั้น 2',
      `
      <p style="margin-top:0">ตู้เหล็กหมายเลข 2 ประตูแง้มอยู่เล็กน้อย ด้านในมืดสลัว:</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="primary-btn" data-lk="search">${iconLabel('search', 'แง้มค้นซับในตู้ล็อกเกอร์หมายเลข 2')}</button>
        <button class="secondary-btn" data-lk="hide">${iconLabel('shield', 'เข้าไปแอบซ่อนตัวในตู้ล็อกเกอร์')}</button>
      </div>
      `
    );
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-lk]').forEach((b) => {
      b.addEventListener('click', () => {
        this.closeModal();
        if (b.dataset.lk === 'hide') {
          this.enterHideSpot('ตู้ล็อกเกอร์ชั้น 2');
        } else {
          if (f.checkedLockerF2) {
            this.showToast('ค้นตู้ล็อกเกอร์หมายเลข 2 แล้ว — สมุดบันทึกซ้อมรำของพี่ดาวประกายซ่อนอยู่ที่นี่');
          } else {
            f.checkedLockerF2 = true;
            this.addClue('locker_f2_diary');
            this.startDialogue([
              {
                speaker: 'ภีม (ล้วงเจอสมุดโน้ตหลังแผ่นเหล็ก)',
                role: 'ตู้ล็อกเกอร์หมายเลข 2',
                portrait: 'player',
                text: 'สมุดไดอารี่ซ้อมรำของพี่ดาวประกาย... หน้าสุดท้ายเปื้อนคราบน้ำตา: "หนูไม่มีหน้าไปเจอใครแล้ว ให้ตู้หมายเลข 2 นี้เก็บความลับของหนูไว้ตลอดกาล..."',
              },
            ]);
            this.saveGame();
          }
        }
      });
    });
  }

  private interactCafeShop(): void {
    if (this.isNightTime()) {
      this.showToast('ร้านกาแฟโบราณปิดประตูเหล็กม้วนแล้วตอนกลางคืน! แวะมาใหม่ตอนกลางวันนะ');
      return;
    }
    const f = this.state.flags;
    const knowsTeachers = f.checkedLibrary || f.playedCassette;
    this.openModal(
      `ร้านกาแฟโบราณ & นมสด (เงินติดตัว: ${this.state.baht} ฿)`,
      `
      <p style="margin-top:0">แปะเจ้าของร้าน: "รับโอเลี้ยงเย็นๆ สักแก้วไหมไอ้หนุ่ม? เด็กโรงเรียนนี้แวะมาพักเหนื่อยร้านแปะประจำ"</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="primary-btn" data-cf="talk">${iconLabel('scroll', knowsTeachers ? 'ถามแปะเรื่อง "ครูวิไล" กับ "ครูสมชาย" สมัยปี 2554' : 'ชวนแปะคุยเรื่องเก่าๆ แถวโรงเรียน')}</button>
        <button class="secondary-btn" data-cf="buy">${iconLabel('water', 'ซื้อโอเลี้ยงสูตรโบราณ (20 ฿ — ฟื้นสติ +30% &amp; กำลังวิ่ง 100%)')}</button>
      </div>
      `
    );
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-cf]').forEach((b) => {
      b.addEventListener('click', () => {
        this.closeModal();
        if (b.dataset.cf === 'talk') {
          this.startDialogue([
            {
              speaker: 'แปะร้านกาแฟโบราณ',
              role: 'ตึกแถวหน้าโรงเรียน',
              portrait: 'uncle',
              text: knowsTeachers
                ? 'อ๋อ... อาจารย์สมชายสมัยเพิ่งบรรจุใหม่แกมานั่งกินกาแฟร้านแปะบ่อยกับครูวิไลและเด็กสาวชมรมรำนั่นแหละ พอกลางธันวาปี 54 เห็นหน้าตาตื่นเดินเข้าไปทางคลินิกปากซอย จากนั้นก็มีข่าวเศร้าที่ห้องดนตรีเลยลูกเอ๊ย...'
                : 'แปะเปิดร้านนี้มายี่สิบกว่าปีแล้ว เห็นนักเรียนจันทรารัตน์มาหลายรุ่น สมัยก่อนก็มีข่าวเด็กชมรมรำเสียชีวิตคาตึกเก่า แต่ผู้ใหญ่เขาปิดเรื่องเงียบกันไปนานแล้วล่ะ',
            },
          ]);
        } else {
          if (this.state.baht < 20) return this.showToast('เงินไม่พอ (ต้องใช้ 20 ฿)', true);
          this.state.baht -= 20;
          this.sound.playCoinJingle();
          this.addItem('chilled_soda');
          this.updateExtraHud();
          this.saveGame();
        }
      });
    });
  }

  private interactLobbyAdmin(): void {
    const f = this.state.flags;
    this.sound.playPickup();
    if (!f.playedCassette && !f.checkedLibrary) {
      this.showToast('แฟ้มลงเวลาครูเก่าๆ หน้าห้องธุรการมีฝุ่นจับหนา เต็มไปด้วยชื่อครูหลายสิบคน (ยังไม่มีจุดสังเกตที่เจาะจง)');
      return;
    }
    this.startDialogue([
      {
        speaker: 'แฟ้มลงเวลาครูปี 2554 (หน้าห้องธุรการ)',
        role: 'ใต้ถุนอาคารเรียน',
        portrait: 'player',
        text: 'เปิดดูหน้าวันที่ 9 ธันวาคม 2554... ชื่อ "ครูสมชาย (ส.ช.)" และ "ครูวิไลวรรณ (ว.ว.)" เซ็นอยู่เวรเย็นตอนทุ่มตรงทั้งคู่! ไหนเมื่อเช้าครูสมชายพูดเหมือนไม่รู้เรื่องปี 2554 ไงล่ะ...',
      },
    ]);
  }

  private interactLobbyNurse(): void {
    const f = this.state.flags;
    this.sound.playPickup();
    this.adjustSanity(20);
    if (!f.checkedDeskNote) this.addItem('inhaler');
    if (!f.checkedLibrary && !f.playedCassette) {
      this.showToast('ห้องพยาบาลปิดเงียบ หยิบยาดมสำรองมาพักใจ (+20 สติ) ในสมุดบันทึกมีแต่รายชื่อนักเรียนเข้าออกเก่าๆ');
      return;
    }
    this.startDialogue([
      {
        speaker: 'สมุดเวชระเบียนเก่า (ห้องพยาบาลชั้นล่าง)',
        role: 'ใต้ถุนอาคารเรียน',
        portrait: 'player',
        text: 'บันทึกปี 2554: "น.ส. ดาวประกาย เป็นลมอาเจียนกลางคาบซ้อมนาฏศิลป์ — ครูสมชายเซ็นรับตัวออกไปพาไปคลินิกข้างนอก" (+20 สติ)',
      },
    ]);
  }

  private interactLobbyCouncil(): void {
    this.sound.playUIClick();
    this.startDialogue([
      {
        speaker: 'บอร์ดร้องเรียนสภานักเรียนเก่า',
        role: 'ใต้ถุนอาคารเรียน',
        portrait: 'player',
        text: 'มีกระดาษคำร้องเรื่องรุ่นพี่ ม.6 ชอบท้าพนันรุ่นน้องให้ขึ้นตึกเก่าตอนกลางคืน... แต่ถูกสั่งพับเก็บเข้าแฟ้มไปตั้งแต่เทอมก่อนแล้ว',
      },
    ]);
  }

  private addItem(id: string): void {
    if (!this.state.inventory.includes(id)) {
      this.state.inventory.push(id);
      this.sound.playPickup();
      this.renderInventory();
      if (id === 'bicycle') this.touchBike.classList.remove('hidden');
      this.showToast(`เก็บไอเทม: ${CH3_ITEMS[id]?.name}`);
      this.saveGame();
    }
  }

  private removeItem(id: string): void {
    this.state.inventory = this.state.inventory.filter((x) => x !== id);
    this.renderInventory();
    this.saveGame();
  }

  private addClue(id: string): void {
    if (!this.state.clues.includes(id)) {
      this.state.clues.push(id);
      this.sound.playClueChime();
      this.showToast(`เบาะแสใหม่: ${CH3_CLUES[id].title}`);
      this.saveGame();
    }
  }

  private adjustSanity(delta: number): void {
    this.state.sanity = Math.max(0, Math.min(100, Math.round(this.state.sanity + delta)));
    this.updateHUD();
    if (this.state.sanity === 0 && !this.state.flags.endingReached) {
      this.triggerEnding('bad');
    }
  }

  private renderInventory(): void {
    renderSharedInventoryBar({
      invBar: this.invBar,
      modalBody: this.modalBody,
      items: this.state.inventory,
      getMeta: (id) => {
        const it = CH3_ITEMS[id];
        if (!it) return undefined;
        return {
          name: it.name,
          description: it.description,
          badgeText: id === 'bicycle' && this.ridingBike ? 'กำลังปั่น [B]' : it.name,
          active: id === 'bicycle' && this.ridingBike,
        };
      },
      getIconUrl: (id) => {
        let u = this.iconCache.get(id);
        if (!u) {
          u = drawCh3ItemIconDataUrl(id);
          this.iconCache.set(id, u);
        }
        return u;
      },
      onUse: (id) => this.useItem(id),
      onReorder: (order) => {
        this.state.inventory = order;
        this.saveGame();
      },
      onOpenModal: (t, h) => this.openModal(t, h),
      onCloseModal: () => this.closeModal(),
      onPlayClick: () => this.sound.playUIClick(),
    });
  }

  private getNearestInteractable(): Ch3Interactable | null {
    let best: Ch3Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.interactables) {
      if ((it.room ?? 'outside') !== this.currentRoom) continue;
      if (this.currentRoom === 'outside' && it.floor !== this.state.floor) continue;
      if (it.id === 'ch3_bike' && this.state.inventory.includes('bicycle')) continue;
      const d = Math.abs(this.state.x - it.x);
      if (d <= (it.range ?? 2.0) && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  }

  private tryInteract(): void {
    const f = this.getNearestInteractable();
    if (f) f.onInteract();
  }

  private startDialogue(lines: DialogueLine[]): void {
    this.activeDialogue = lines;
    this.dialogueIndex = 0;
    this.dialogueBox.classList.remove('hidden');
    this.renderDialogueLine();
  }

  private renderDialogueLine(): void {
    const line = this.activeDialogue[this.dialogueIndex];
    if (!line) return;
    this.dialogueSpeaker.textContent = line.speaker;
    this.dialogueRole.textContent = line.role;
    this.dialogueText.textContent = line.text;
    speakDialogueLine(line.speaker, line.role, line.text, line.portrait, this.sound.isMuted());
    const ctx = this.dialoguePortrait.getContext('2d')!;
    ctx.clearRect(0, 0, 96, 96);
    const kindMap = {
      player: 'peem',
      vendor: 'mom_ch3',
      uncle: 'janitor_man',
      tom: 'kong_bully',
      prim: 'dancer_ghost',
      worker: 'teacher_somchai',
      narrator: 'teacher_wilai',
    } as const;
    const sp = drawCh3CharacterCanvas(kindMap[line.portrait], 0);
    ctx.drawImage(sp, 16, 4, 96, 120, 0, 0, 96, 96);

    this.dialogueChoices.innerHTML = '';
    if (line.choices?.length) {
      this.dialogueContinue.classList.add('hidden');
      line.choices.forEach((ch) => {
        const b = document.createElement('button');
        b.className = 'choice-btn';
        b.textContent = ch.label;
        b.addEventListener('click', () => {
          this.sound.playUIClick();
          stopVoiceActing();
          this.dialogueBox.classList.add('hidden');
          this.activeDialogue = [];
          ch.action?.();
        });
        this.dialogueChoices.appendChild(b);
      });
    } else {
      this.dialogueContinue.classList.remove('hidden');
    }
  }

  private advanceDialogue(): void {
    const cur = this.activeDialogue[this.dialogueIndex];
    if (cur?.choices?.length) return;
    this.sound.playUIClick();
    this.dialogueIndex++;
    if (this.dialogueIndex >= this.activeDialogue.length) {
      stopVoiceActing();
      this.dialogueBox.classList.add('hidden');
      this.activeDialogue = [];
      cur?.onFinish?.();
    } else {
      this.renderDialogueLine();
    }
  }

  private openModal(t: string, html: string): void {
    this.modalTitle.textContent = t;
    this.modalBody.innerHTML = html;
    this.modalBackdrop.classList.remove('hidden');
    this.modalOpen = true;
  }

  private closeModal(): void {
    this.miniGameCleanup?.();
    this.miniGameCleanup = null;
    this.modalBackdrop.classList.add('hidden');
    this.modalOpen = false;
    if (this.endingModalActive) {
      this.endingModalActive = false;
      this.paused = false;
      this.state.flags.endingReached = null;
      if (this.state.sanity <= 0) this.state.sanity = 60;
      this.updateHUD();
      this.showToast('กลับสู่การสำรวจต่อ (เปิด ตั้งค่า เพื่อกลับหน้าหลักได้ตลอด)');
    }
  }

  private runHorrorMiniGame(kind: HorrorMiniGameKind, title: string, subtitle: string, onSuccess: () => void, onFail?: () => void): void {
    runHorrorMiniGameSession(
      {
        sound: this.sound,
        modalBackdrop: this.modalBackdrop,
        modalTitle: this.modalTitle,
        modalBody: this.modalBody,
        prepareOpen: () => { this.miniGameCleanup?.(); this.modalOpen = true; this.codes.clear(); this.touchMoveDir = 0; },
        closeModal: () => this.closeModal(),
        setCleanup: (fn) => { this.miniGameCleanup = fn; },
      },
      kind, title, subtitle, onSuccess, onFail
    );
  }

  private openRulesModal(): void {
    this.sound.playUIClick();
    this.openModal(
      'กฎเหล็กโรงเรียนมัธยมจันทรารัตน์',
      CH3_RULES.map((r) => `<div class="rule-card"><div class="rule-title">${r.number} ${r.title}</div><div>${r.desc}</div></div>`).join('')
    );
  }

  private openNotebookModal(): void {
    this.sound.playUIClick();
    const list =
      this.state.clues.length === 0
        ? '<p style="color:#9fa6b8">ยังไม่มีเบาะแส</p>'
        : this.state.clues.map((id) => `<div class="clue-item"><div class="clue-title">${CH3_CLUES[id].title}</div><div>${CH3_CLUES[id].detail}</div></div>`).join('');
    this.openModal(`สมุดสืบปมโรงเรียน (${this.state.clues.length}/${Object.keys(CH3_CLUES).length})`, list);
  }

  private openMapModal(): void {
    this.sound.playUIClick();
    this.openModal(
      'แผนผังโรงเรียนมัธยมจันทรารัตน์ & บ้านภีม',
      `
      <div class="map-floor"><strong>บ้านของภีม & ป้ายสองแถว (-124 .. -56)</strong><div style="font-size:0.84rem;color:#9fa6b8;margin-top:4px">บ้านภีม (-110) • จักรยาน (-104.5) • ป้ายสองแถว (-88)</div></div>
      <div class="map-floor"><strong>ชั้น 0 — หน้าประตู อาคารเรียน โรงอาหาร ห้องน้ำ สนามบาส (-52 .. +124)</strong><div style="font-size:0.84rem;color:#9fa6b8;margin-top:4px">ประตู (-52) • ลุงมั่น (-44) • แก๊งไอ้ก้อง (-38.5) • บันไดขึ้นชั้น 1-3 (+33.2) • โรงอาหาร & สหกรณ์ (+50) • ห้องน้ำนักเรียนเข้าด้านในได้ (+67) • สนามบาส (+88) • ศาลตายาย (+112)</div></div>
      <div class="map-floor"><strong>ชั้น 1: หอสมุด (+4) • ล็อกเกอร์ (+14/+28) • ห้องพักครู (+21.5)</strong></div>
      <div class="map-floor"><strong>ชั้น 2: ห้องเรียน ม.5/2 (+4) • ล็อกเกอร์ (+14) • ห้องน้ำหลบภัย (+25)</strong></div>
      <div class="map-floor"><strong>ชั้น 3: ห้องเก็บชุดหลบภัย (+8) • ห้องดนตรีไทยต้องคำสาป (+22)</strong></div>
      `
    );
  }

  private getNavigationGuide(): { text: string; direction: string } {
    const f = this.state.flags;
    let tRoom: Ch3RoomId = 'outside';
    let tFloor: FloorIndex = 0;
    let tx = -110;
    let text = '';

    if (!f.talkedMomIntro) {
      tRoom = 'protagonist_house';
      tx = -2.2;
      text = 'คุยลาแม่คำในห้องรับแขกเพื่อรับค่าขนมก่อนไปโรงเรียน';
    } else if (!f.acceptedDare) {
      tx = -38.5;
      text = 'ปั่นจักรยาน/นั่งสองแถวไปหน้าโรงเรียน (-38 ม.) คุยกับกลุ่มไอ้ก้อง';
    } else if (!f.attendedClass) {
      tRoom = 'classroom_2b';
      tFloor = 2;
      tx = -3.2;
      text = 'ขึ้นชั้น 2 เข้าห้องเรียน ม.5/2 (+4 ม.) เรียนกับครูสมชาย (+25 สติ & +50 ฿)';
    } else if (!f.checkedDeskNote) {
      tRoom = 'classroom_2b';
      tFloor = 2;
      tx = 3.6;
      text = 'ตรวจดูใต้โต๊ะเรียนฝั่งขวาในห้อง ม.5/2 เพื่อหาคำใบ้รหัสตู้เซฟ!';
    } else if (!f.checkedLibrary) {
      tRoom = 'library_room';
      tFloor = 1;
      tx = 0.2;
      text = 'เข้าหอสมุดชั้น 1 (+4 ม.) ค้นแฟ้มข่าวปี 2554 & เก็บเทปโหมโรง';
    } else if (!f.playedCassette) {
      tx = this.state.x;
      tRoom = this.currentRoom;
      tFloor = this.state.floor;
      text = 'กดใช้งาน "เทปโหมโรง 2554" ในช่องไอเทมด้านล่างเพื่อกรอฟังความจริง!';
    } else if (!f.talkedJanitor) {
      tx = -44.0;
      text = 'ไปป้อมยาม (-44 ม.) คุยกับลุงมั่นขอกุญแจห้องพักครู';
    } else if (!f.checkedClinic) {
      tx = -69.0;
      text = 'แวะ "คลินิก & ร้านยา" (-69 ม.) ช่วงกลางวันค้นใบฝากครรภ์ปี 2554 (หลักที่ 3)';
    } else if (!f.checkedShrineAshes) {
      tx = 116.5;
      text = 'ไปหลังต้นโพธิ์ศาลตายาย (+116 ม.) คุ้ยกองขี้เถ้าหาสัญญาหมั้น ส.ช. (หลักที่ 1)';
    } else if (!f.checkedLockerF2) {
      tFloor = 2;
      tx = 14.0;
      text = 'ค้น "ตู้ล็อกเกอร์ชั้น 2 (+14 ม.)" หาสมุดบันทึกชมรม (หลักที่ 2)';
    } else if (!f.talkedJanitorProof) {
      tx = -44.0;
      text = 'นำหลักฐาน ส.ช. กลับไปรับ "กุญแจห้องดนตรีไทยชั้น 3" จากลุงมั่น (-44 ม.)!';
    } else if (!f.confrontedWilai) {
      tRoom = 'teacher_office';
      tFloor = 1;
      tx = 1.7;
      text = 'เข้าห้องพักครูชั้น 1 (+21.5 ม.) เค้นความจริงจากครูวิไลช่วงกลางวัน!';
    } else if (!f.unlockedSafeProof) {
      tRoom = 'teacher_office';
      tFloor = 1;
      tx = 4.6;
      text = 'นำรหัส 3 หลัก (ศาล+ล็อกเกอร์+คลินิก) ไขตู้เซฟห้องพักครู!';
    } else if (!f.confrontedSomchai) {
      tRoom = 'classroom_2b';
      tFloor = 2;
      tx = -3.2;
      text = 'ถือหลักฐานจดหมายลาตายไปกระชากหน้ากาก "ครูสมชาย" ในห้อง ม.5/2!';
    } else if (!f.confrontedKongTwist) {
      tx = -38.5;
      text = 'เค้นความจริงจากไอ้ก้องหน้าโรงเรียน (-38 ม.) เรื่องสินบนครูสมชาย & น้าวิไล!';
    } else if (!this.isNightTime() && !f.playedRanatNight) {
      tRoom = 'protagonist_house';
      tx = 4.3;
      text = 'กลับบ้านพักนอนบนเตียงรอถึงคืนท้าพิสูจน์ (21:00 น.)!';
    } else if (!f.playedRanatNight || !f.snappedMirrorPhoto) {
      tRoom = 'music_room';
      tFloor = 3;
      tx = f.playedRanatNight ? 3.6 : 1.8;
      text = f.playedRanatNight ? 'ถ่ายรูปหน้ากระจกห้องดนตรีไทย [E/C]' : 'ขึ้นชั้น 3 เข้าห้องดนตรีไทย (+22 ม.) ตีระนาดเอกหน้าเวที!';
    } else {
      tRoom = 'music_room';
      tFloor = 3;
      tx = 5.4;
      text = 'วาง "ชฎาทองโบราณ & หลักฐานความจริง" บนแท่นบูชาปลดปล่อยวิญญาณพี่ดาว!';
    }

    const doorX: Record<Ch3RoomId, number> = {
      outside: tx,
      protagonist_house: -110.0,
      library_room: 4.0,
      teacher_office: 21.5,
      classroom_2b: 4.0,
      music_room: 22.0,
      restroom: 67.0,
    };

    let direction = '';
    if (this.currentRoom !== tRoom) {
      const targetOutsideX = doorX[tRoom] ?? tx;
      direction =
        this.currentRoom !== 'outside'
          ? '◀ เดินไปประตูซ้ายเพื่อออกจากห้อง'
          : this.state.floor !== tFloor
          ? Math.abs(this.state.x - CH3_STAIR_X) <= 2.2
            ? tFloor > this.state.floor ? `▲ กด [W] ขึ้นชั้น ${this.state.floor + 1}` : `▼ กด [S] ลงชั้น ${this.state.floor - 1}`
            : CH3_STAIR_X > this.state.x ? '▶ เดินไปบันไดฝั่งขวา (+33.2 ม.)' : '◀ เดินไปบันไดฝั่งขวา (+33.2 ม.)'
          : Math.abs(targetOutsideX - this.state.x) <= 2.0
          ? 'ถึงหน้าประตูห้องแล้ว — กด [E]'
          : targetOutsideX < this.state.x
          ? `◀ เดินไปทางซ้าย (${Math.round(this.state.x - targetOutsideX)} ม.)`
          : `▶ เดินไปทางขวา (${Math.round(targetOutsideX - this.state.x)} ม.)`;
    } else if (this.currentRoom === 'outside' && this.state.floor !== tFloor) {
      direction =
        Math.abs(this.state.x - CH3_STAIR_X) <= 2.2
          ? tFloor > this.state.floor ? `▲ กด [W] ขึ้นชั้น ${this.state.floor + 1}` : `▼ กด [S] ลงชั้น ${this.state.floor - 1}`
          : CH3_STAIR_X > this.state.x ? '▶ ไปบันไดฝั่งขวา (+33.2 ม.)' : '◀ ไปบันไดฝั่งขวา (+33.2 ม.)';
    } else {
      const dx = tx - this.state.x;
      direction = Math.abs(dx) <= 2.0 ? 'ถึงจุดหมายแล้ว — กด [E]' : dx < 0 ? `◀ ซ้าย (${Math.round(-dx)} ม.)` : `▶ ขวา (${Math.round(dx)} ม.)`;
    }
    return { text, direction };
  }

  private updateHUD(): void {
    const tm = Math.floor(this.state.gameMinutes) % 1440;
    this.hudClock.textContent = `${String(Math.floor(tm / 60)).padStart(2, '0')}:${String(tm % 60).padStart(2, '0')}`;
    const period = this.world.getTimePeriod(this.state.gameMinutes);
    const pMap: Record<TimePeriod, string> = { dawn: 'รุ่งสาง', morning: 'เช้า', noon: 'กลางวัน', evening: 'เย็น', night: 'กลางคืน' };
    this.hudPeriod.textContent = pMap[period];
    const wMap: Record<WeatherType, string> = {
      clear: 'ฟ้าใสโรงเรียน',
      windy: 'ลมพัด & เมฆครึ้ม',
      rain: 'ฝนโปรยยามเย็น',
      storm: 'พายุฝนฟ้าคะนอง',
    };
    this.hudWeather.textContent = wMap[this.state.weather] ?? 'แดดร่มลมตก';
    this.hudLocation.textContent = CH3_ZONE_NAMES(this.state.x, this.state.floor, this.currentRoom);
    this.hudSanityVal.textContent = `${this.state.sanity}%`;
    this.hudSanityFill.style.width = `${this.state.sanity}%`;
    this.hudSanityFill.style.background = this.state.sanity > 60 ? '#679c77' : this.state.sanity > 30 ? '#c99746' : '#b83b3b';
    this.sanityOverlay.classList.toggle('low-sanity', this.state.sanity <= 55 && this.state.sanity > 25);
    this.sanityOverlay.classList.toggle('critical-sanity', this.state.sanity <= 25);

    const g = this.getNavigationGuide();
    if (isDetectiveModeEnabled()) {
      this.hudQuest.textContent = `เป้าหมาย: ${g.text.replace(/\s*\([+-]?\d+\s*ม\.\)/g, '')}`;
      this.hudNav.textContent = 'โหมดสืบสวนสมจริง — ใช้สมุดเบาะแส [N] และกฎโรงเรียน [R]';
    } else {
      this.hudQuest.textContent = `เป้าหมาย: ${g.text}`;
      this.hudNav.textContent = g.direction;
    }
    this.updateExtraHud();

    // Show staircase up/down mobile buttons near stairs
    const nearStair = this.currentRoom === 'outside' && Math.abs(this.state.x - CH3_STAIR_X) <= 2.2;
    this.touchUp.classList.toggle('hidden', !(nearStair && this.state.floor < 3));
    this.touchDown.classList.toggle('hidden', !(nearStair && this.state.floor > 0));
  }

  private updateExtraHud(): void {
    if (this.hudExtra) {
      this.hudExtra.innerHTML = [
        hudStat('coin', `${this.state.baht} ฿`),
        hudStat('sprint', `${Math.round(this.stamina)}%`),
        hudStat('battery', `${Math.round(this.state.battery)}%`),
      ].join('');
    }
  }

  private showToast(msg: string, horror = false): void {
    showSharedToast(this.toastContainer, msg, horror, 4200);
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (!this.paused) {
      const canMove = !this.modalOpen && this.activeDialogue.length === 0 && !this.cutscene.isPlaying() && !this.isHiding;
      this.mobileControls.classList.toggle('overlay-paused', !canMove && !this.isHiding);
      this.interactPrompt.classList.toggle('overlay-paused', !canMove && !this.isHiding);
      this.invBar.classList.toggle('overlay-paused', !canMove);

      let mx = 0;
      let mz = 0;
      if (canMove) {
        if (this.codes.has('KeyA') || this.codes.has('ArrowLeft') || this.touchMoveDir === -1) mx -= 1;
        if (this.codes.has('KeyD') || this.codes.has('ArrowRight') || this.touchMoveDir === 1) mx += 1;
        if (this.codes.has('KeyW') || this.codes.has('ArrowUp')) mz -= 1;
        if (this.codes.has('KeyS') || this.codes.has('ArrowDown')) mz += 1;
      }

      const moving = mx !== 0 || mz !== 0;
      const wantSprint =
        moving &&
        !this.ridingBike &&
        (this.codes.has('ShiftLeft') || this.codes.has('ShiftRight') || this.isSprintingTouch) &&
        this.stamina > 2;
      this.stamina = wantSprint ? Math.max(0, this.stamina - 24 * dt) : Math.min(100, this.stamina + 15 * dt);

      if (this.state.flashlightOn && !this.isHiding) {
        this.state.battery = Math.max(0, this.state.battery - 1.0 * dt);
        if (this.state.battery <= 0) {
          this.state.flashlightOn = false;
          this.btnFlashlight.classList.remove('active');
          setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, false);
          this.sound.playSwitchClick();
          this.showToast('แบตไฟฉายหมด! ซื้อที่สหกรณ์หรือกลับไปนอนชาร์จที่บ้าน', true);
        }
      }

      this.hudExtraTimer -= dt;
      if (this.hudExtraTimer <= 0) {
        this.hudExtraTimer = 0.25;
        this.updateExtraHud();
      }

      const isNight = this.isNightTime();
      if (moving) {
        if (mx !== 0) this.facing = mx > 0 ? 1 : -1;
        const speed = this.ridingBike && this.state.floor === 0 ? 10.6 : wantSprint ? 7.4 : 4.6;
        let minX = this.currentRoom !== 'outside' ? -6.6 : this.state.floor === 0 ? CH3_MIN_X : CH3_BLDG_MIN_X;
        const maxX = this.currentRoom !== 'outside' ? 6.6 : this.state.floor === 0 ? CH3_MAX_X : CH3_BLDG_MAX_X;
        let nextX = this.state.x + mx * speed * dt;
        // Night gate blocks straight entry at -52 unless you climbed through side gate!
        if (this.currentRoom === 'outside' && this.state.floor === 0 && isNight && !this.state.flags.sneakedNightSchool) {
          if (this.state.x <= -52.1 && nextX > -52.8) {
            nextX = -52.8;
            this.showToast('ประตูใหญ่ล็อกตอนกลางคืน — กด [E] แอบลอดรั้วข้างป้อมยามเข้าไป!');
          }
        }
        this.state.x = Math.max(minX, Math.min(maxX, nextX));
        this.playerZ = Math.max(-0.35, Math.min(0.95, this.playerZ + mz * 2.1 * dt));
        this.updateHUD();
        if (!this.ridingBike) {
          this.stepTimer -= dt;
          if (this.stepTimer <= 0) {
            this.stepTimer = wantSprint ? 0.28 : 0.4;
            this.sound.playFootstep('concrete');
          }
        }
      }

      const prevM = Math.floor(this.state.gameMinutes);
      this.state.gameMinutes = (this.state.gameMinutes + dt * 1.4) % 1440;
      const curH = Math.floor(this.state.gameMinutes / 60);
      if ((curH === 8 || curH === 12 || curH === 16) && this.lastBellHour !== curH) {
        this.lastBellHour = curH;
        this.sound.playSchoolBell();
      }
      const hrNow = this.state.gameMinutes / 60;
      const nextWeather: WeatherType =
        this.ghostChase || (isNight && this.state.flags.playedRanatNight && !this.state.flags.returnedChadaCrown)
          ? 'storm'
          : hrNow >= 16.5 && hrNow < 19.2
            ? 'rain'
            : hrNow >= 13.0 && hrNow < 16.5
              ? 'windy'
              : hrNow >= 19.2 || hrNow < 6.0
                ? 'windy'
                : 'clear';
      if (nextWeather !== this.state.weather) {
        this.state.weather = nextWeather;
        this.updateHUD();
      } else if (Math.floor(this.state.gameMinutes) !== prevM) {
        this.updateHUD();
      }

      this.autoSaveTimer -= dt;
      if (this.autoSaveTimer <= 0) {
        this.autoSaveTimer = 5;
        this.saveGame();
      }

      if (this.ghostCooldown > 0) this.ghostCooldown -= dt;
      if (this.ghostShowTimer > 0 && !this.ghostChase) this.ghostShowTimer -= dt;

      // Ghost Dancer Pursuit Logic
      if (this.ghostChase && !this.isHiding) {
        this.ghostChaseTimer -= dt;
        if (this.currentRoom === 'protagonist_house' || this.state.x < -55) {
          this.ghostChase = false;
          this.chaseBanner.classList.add('hidden');
          this.ghostCooldown = 12;
        } else {
          this.ghostFloor = this.state.floor;
          const dir = this.state.x >= this.ghostX ? 1 : -1;
          this.ghostX += dir * 3.15 * dt;
          this.ghostShowTimer = 1.0;
          if (Math.abs(this.ghostX - this.state.x) < 0.85) {
            this.ghostChase = false;
            this.ghostCooldown = 14;
            this.chaseBanner.classList.add('hidden');
            this.sound.playScare();
            this.scareFlash.classList.add('active');
            setTimeout(() => this.scareFlash.classList.remove('active'), 260);
            this.adjustSanity(-30);
            this.showToast('ผีนางรำพุ่งร่ายรำเฉียดลำคอจนสติหลุด! (-30 สติ)', true);
          } else if (this.ghostChaseTimer <= 0) {
            this.ghostChase = false;
            this.chaseBanner.classList.add('hidden');
            this.ghostCooldown = 10;
          }
        }
      } else if (
        isNight &&
        !this.isHiding &&
        !this.state.flags.returnedChadaCrown &&
        this.state.flags.playedRanatNight &&
        canMove &&
        this.ghostCooldown <= 0 &&
        this.state.floor >= 1 &&
        this.state.flashlightOn &&
        Math.random() < dt * 0.14
      ) {
        this.ghostFloor = this.state.floor;
        this.ghostX = this.state.x + this.facing * 7.5;
        this.ghostChase = true;
        this.ghostChaseTimer = 12;
        this.ghostShowTimer = 2.5;
        const cLabel = this.chaseBanner.querySelector('span:last-child');
        if (cLabel) cLabel.textContent = 'ผีนางรำกำลังตามแสงไฟฉายมา! รีบวิ่งไปซ่อนในล็อกเกอร์ หรือ ห้องน้ำหลบภัย!';
        this.chaseBanner.classList.remove('hidden');
        this.sound.playScare();
        this.showToast('เสียงระนาดดังลั่น! ผีนางรำกำลังลอยตามแสงไฟฉายมาแล้ว — รีบหนีซ่อนในล็อกเกอร์!', true);
      }

      const nearest = this.isHiding
        ? { id: 'hide_exit', label: `ออกจาก${this.hideSpotLabel} [E]`, floor: this.state.floor, x: this.state.x, onInteract: () => this.exitHideSpot() }
        : canMove
        ? this.getNearestInteractable()
        : null;
      if (nearest) {
        this.interactPrompt.classList.remove('hidden');
        this.interactLabel.textContent = nearest.getLabel ? nearest.getLabel() : nearest.label;
      } else {
        this.interactPrompt.classList.add('hidden');
      }

      // Spatial Thai Classical Music & School Ambience
      const h = (this.state.gameMinutes % 1440) / 60;
      const inSchoolHours = h >= 7.0 && h < 16.5;
      const distCampus = this.currentRoom === 'outside' ? Math.abs(this.state.x - 24) : 0;
      const musicProx =
        this.currentRoom === 'music_room' || this.ghostChase
          ? 1.0
          : this.currentRoom === 'outside' && this.state.floor === 3
          ? Math.max(0.25, 1 - Math.abs(this.state.x - 22) / 42)
          : this.currentRoom === 'outside' && this.state.x > -30 && this.state.x < 95 && (inSchoolHours || isNight)
          ? 0.22
          : 0;

      this.sound.setGhostSpatialPan(this.ghostChase ? this.ghostX : null, this.state.x);
      this.sound.updateAmbience(
        dt,
        this.state.weather,
        this.world.getTimePeriod(this.state.gameMinutes),
        this.state.sanity,
        this.state.floor,
        this.ghostChase
      );
      this.sound.updateSchoolCrowdAmbience(
        dt,
        Math.max(0, 1 - distCampus / 78),
        inSchoolHours && !isNight && !this.ghostChase && !this.cutscene.isPlaying()
      );
      this.sound.updateThaiClassicalAmbience(
        dt,
        !this.cutscene.isPlaying() ? musicProx : 0,
        isNight || this.ghostChase,
        this.ghostChase
      );
      this.sound.updateSchoolChaseMusic(
        dt,
        this.ghostChase && !this.cutscene.isPlaying()
      );

      this.world.update(
        dt,
        this.state.x,
        this.playerZ,
        this.state.floor,
        this.currentRoom,
        this.facing,
        moving,
        this.state.flashlightOn,
        this.state.gameMinutes,
        this.state.weather,
        this.state.inventory.includes('bicycle'),
        this.ridingBike,
        this.ghostShowTimer > 0 || this.ghostChase,
        this.ghostChase,
        this.ghostFloor,
        this.ghostX,
        this.isHiding,
        this.state.flags.snappedMirrorPhoto,
        this.state.flags.returnedChadaCrown,
        isNight && !this.state.flags.sneakedNightSchool
      );
    }
  }
}
