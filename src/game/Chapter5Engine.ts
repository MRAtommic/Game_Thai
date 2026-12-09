import { Ch5CharacterKind, drawCh5CharacterCanvas, drawCh5ItemIconDataUrl } from '../art/Chapter5Sprites';
import { SoundEngine } from '../audio/SoundEngine';
import { speakDialogueLine, stopVoiceActing } from '../audio/VoiceActor';
import { CH5_CLUES, CH5_ITEMS, CH5_RULES, CH5_ZONE_NAMES, Ch5RoomId } from '../data/chapter5Data';
import { formatDialectText } from '../data/dialectTranslator';
import { DialogueLine, EndingType, TimePeriod, WeatherType } from '../types';
import { CutscenePlayer } from '../ui/CutscenePlayer';
import { clearDialogueHistory } from '../ui/DialogueEnhancer';
import { hudStat, iconLabel, setTouchButtonIcon } from '../ui/HudIcons';
import { adjustNpcRelation, evaluateChapterRank, resetChapterRelations } from './NpcTrustSystem';
import { HorrorMiniGameKind, runHorrorMiniGameSession } from '../ui/HorrorMiniGames';
import { renderSharedInventoryBar } from '../ui/InventoryBar';
import { bindCameraZoomControls } from '../ui/mobileZoom';
import { isDetectiveModeEnabled, isTouchControlViewport, showSharedToast } from './SharedGameUtils';
import { CH5_MAX_X, CH5_MIN_X, NorthernWorld } from '../world/NorthernWorld';

const CH5_SAVE_KEY = 'reuan_chan_ch5_save_v1';

interface Ch5Flags {
  talkedPloyIntro: boolean;
  talkedKadIntro: boolean;
  talkedNanIntro: boolean;
  tookDayPhotos: boolean;
  photoSala: boolean;
  photoArch: boolean;
  photoKoom: boolean;
  developedDarkroomFilm: boolean;
  confrontedPloy: boolean;
  forgavePloy: boolean;
  witnessedParade: boolean;
  snappedParadePhoto: boolean;
  unlockedMuseumCabinet: boolean;
  tunedCaretakerTape: boolean;
  gotNanKoomKey: boolean;
  unlockedKoomGate: boolean;
  foundSlaveRing: boolean;
  foundJadeHairpin: boolean;
  monkBlessedLanna: boolean;
  pacifiedPalanquin: boolean;
  endingReached: EndingType | null;
}

interface Ch5SaveState {
  gameMinutes: number;
  day: number;
  weather: WeatherType;
  x: number;
  sanity: number;
  flashlightOn: boolean;
  baht: number;
  battery: number;
  inventory: string[];
  clues: string[];
  photos: string[];
  flags: Ch5Flags;
}

interface Ch5Interactable {
  id: string;
  label?: string;
  room?: Ch5RoomId;
  x: number;
  range?: number;
  getLabel?: () => string;
  onInteract: () => void;
}

const DEFAULT_CH5_FLAGS = (): Ch5Flags => ({
  talkedPloyIntro: false,
  talkedKadIntro: false,
  talkedNanIntro: false,
  tookDayPhotos: false,
  photoSala: false,
  photoArch: false,
  photoKoom: false,
  developedDarkroomFilm: false,
  confrontedPloy: false,
  forgavePloy: false,
  witnessedParade: false,
  snappedParadePhoto: false,
  unlockedMuseumCabinet: false,
  tunedCaretakerTape: false,
  gotNanKoomKey: false,
  unlockedKoomGate: false,
  foundSlaveRing: false,
  foundJadeHairpin: false,
  monkBlessedLanna: false,
  pacifiedPalanquin: false,
  endingReached: null,
});

const INITIAL_CH5_STATE = (): Ch5SaveState => ({
  gameMinutes: 16 * 60 + 40, // 16:40 — warm late afternoon on Khao Phansa day
  day: 1,
  weather: 'clear',
  x: -102.0,
  sanity: 100,
  flashlightOn: false,
  baht: 140,
  battery: 100,
  inventory: ['camera_phone', 'inhaler'],
  clues: ['campus_assignment'],
  photos: [],
  flags: DEFAULT_CH5_FLAGS(),
});

export class Chapter5Engine {
  private world: NorthernWorld;
  private canvasEl: HTMLCanvasElement;
  private sound: SoundEngine;
  private onExitToMenu: () => void;
  private state: Ch5SaveState;

  private ac = new AbortController();
  private running = false;
  private rafId = 0;
  private paused = false;
  private lastTime = 0;

  private currentRoom: Ch5RoomId = 'outside';
  private outsideReturnX = -104;
  private facing: 1 | -1 = 1;
  private ridingBike = false;
  private stamina = 100;
  private isSprintingTouch = false;
  private codes = new Set<string>();
  private touchMoveDir: -1 | 0 | 1 = 0;
  private stepTimer = 0;
  private autoSaveTimer = 5;
  private hudExtraTimer = 0;

  // Red Palanquin Procession patrol state
  private palanquinActive = false;
  private palanquinX = 48;
  private palanquinDir: 1 | -1 = -1;
  private palanquinCooldown = 0;
  private drumTimer = 3.5;

  private activeDialogue: DialogueLine[] = [];
  private dialogueIndex = 0;
  private modalOpen = false;
  private endingModalActive = false;
  private miniGameCleanup: (() => void) | null = null;
  private cutscene = new CutscenePlayer();
  private iconCache = new Map<string, string>();
  private interactables: Ch5Interactable[] = [];

  // Shared DOM HUD references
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
  private modalClose = document.getElementById('modal-close')!;
  private touchLeft = document.getElementById('touch-left')!;
  private touchRight = document.getElementById('touch-right')!;
  private touchInteract = document.getElementById('touch-interact')!;
  private touchFlashlight = document.getElementById('touch-flashlight')!;
  private touchBike = document.getElementById('touch-bike')!;
  private touchPhoto = document.getElementById('touch-photo')!;
  private touchSprint = document.getElementById('touch-sprint')!;
  private touchUp = document.getElementById('touch-up')!;
  private touchDown = document.getElementById('touch-down')!;
  private touchBow = document.getElementById('touch-bow')!;
  private touchShoot = document.getElementById('touch-shoot')!;
  private btnFlashlight = document.getElementById('btn-flashlight')!;
  private btnRules = document.getElementById('btn-rules')!;
  private btnNotebook = document.getElementById('btn-notebook')!;
  private btnMap = document.getElementById('btn-map')!;
  private btnSound = document.getElementById('btn-sound')!;
  private btnMusic = document.getElementById('btn-music')!;

  constructor(canvas: HTMLCanvasElement, sound: SoundEngine, onExitToMenu: () => void) {
    this.canvasEl = canvas;
    this.sound = sound;
    this.onExitToMenu = onExitToMenu;
    this.world = new NorthernWorld(canvas);
    this.state = INITIAL_CH5_STATE();
    this.buildInteractables();
    this.bindUI();
  }

  public startNewGame(): void {
    resetChapterRelations('ch5');
    clearDialogueHistory();
    this.state = INITIAL_CH5_STATE();
    this.currentRoom = 'outside';
    this.palanquinActive = false;
    this.saveGame();
    this.enterGameView();
    this.playCutscene('lanna_arrival', () => {
      this.startDialogue([
        {
          speaker: 'กล้อง',
          role: 'นศ.ปี 1 วิจิตรศิลป์ มช.',
          portrait: 'player',
          text: 'ลมเชิงดอยค่ำนี้เย็นยะเยือกแปลกๆ แฮะ... ไหนปี้พลอยว่าจะนัดส่งไฟล์ภาพงานคืนเข้าพรรษาก่อนเที่ยงคืน กว่าจะปั่นกล้องไล่เก็บฮูปกาดหมั้ว ศาลาธรรม แล้วก็อ่างแก้วจนครบก็มืดพอดี',
        },
        {
          speaker: 'กล้อง (เหลียวหันไปมองเงาแนวสนข้างอ่างแก้ว)',
          role: 'หน้าหอพักหญิง 4 มช.',
          portrait: 'player',
          text: 'แปลกแต๊... ตะกี้ได้ยินป้าแม่บ้านอู้ซุบซิบกันหน้าประตูหอว่า "เข้าพรรษาปี๋นี้เปิ้นขาดคนแบกคานที่สี่ อย่าไปเดินคนเดียวตี้สะพานแดงเน้อ!" — แถมปี้พลอยกะโทรเร่งให้ฮีบไปเก็บฮูปแถวอ่างแก้วตอนค่ำนี่แหละ ลองแวะถามแม่ค้ากาดหมั้วผ่อก่อนดีกว่า',
        },
      ]);
    });
  }

  public continueGame(): void {
    const raw = localStorage.getItem(CH5_SAVE_KEY);
    if (!raw) return this.startNewGame();
    try {
      const parsed = JSON.parse(raw) as Ch5SaveState;
      this.state = {
        ...INITIAL_CH5_STATE(),
        ...parsed,
        flags: { ...DEFAULT_CH5_FLAGS(), ...(parsed.flags ?? {}) },
      };
    } catch {
      this.state = INITIAL_CH5_STATE();
    }
    this.currentRoom = 'outside';
    this.enterGameView();
    this.showToast('โหลดบันทึกบทที่ ๕ — คืนเข้าพรรษา มช. & คุ้มเจ้านาง');
  }

  private syncTouchControlsVisibility(): void {
    const isTouch = isTouchControlViewport();
    this.mobileControls.classList.toggle('hidden', !isTouch);
    this.touchUp.classList.add('hidden');
    this.touchDown.classList.add('hidden');
    this.touchBow.classList.add('hidden');
    this.touchShoot.classList.add('hidden');
    this.touchFlashlight.classList.toggle('hidden', !isTouch);
    this.touchPhoto.classList.toggle('hidden', !isTouch);
    this.touchSprint.classList.toggle('hidden', !isTouch);
    this.touchBike.classList.toggle('hidden', !(isTouch && this.state.inventory.includes('bicycle')));
  }

  private enterGameView(): void {
    document.getElementById('title-screen')?.classList.add('hidden');
    this.hudTop.classList.remove('hidden');
    this.hudExtra?.classList.remove('hidden');
    this.invBar.classList.remove('hidden');
    this.syncTouchControlsVisibility();
    this.chaseBanner.classList.add('hidden');
    this.btnFlashlight.classList.toggle('active', this.state.flashlightOn);
    this.touchFlashlight.classList.toggle('active', this.state.flashlightOn);

    this.sound.init();
    this.renderInventory();
    this.updateHUD();
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.loop(now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private saveGame(silent = true): void {
    try {
      localStorage.setItem(CH5_SAVE_KEY, JSON.stringify(this.state));
      if (!silent) this.showToast('บันทึกความคืบหน้าบทที่ ๕ เรียบร้อย');
    } catch {
      // Ignore storage quota errors
    }
  }

  private buildInteractables(): void {
    this.interactables = [
      { id: 'dorm_door', x: -104, range: 2.3, label: 'เข้าหอพักนักศึกษา (ห้อง 108)', onInteract: () => this.enterRoom('dorm_room', -104) },
      { id: 'ch5_bike', x: -98, range: 2.0, label: 'เอาจักรยานนักศึกษาไว้เดินทาง [B]', onInteract: () => this.addItem('bicycle') },
      { id: 'kad_mua', x: -84, range: 2.6, label: 'แวะกาดหมั้วคัวแลง (แม่คำปัน)', onInteract: () => this.interactKadMua() },
      { id: 'red_truck', x: -70, range: 2.6, label: 'ขึ้นรถแดงเชียงใหม่ (เดินทางข้ามโซน)', onInteract: () => this.openRedTruckModal() },
      { id: 'ploy_npc', x: -60, range: 2.4, label: 'คุยกับพี่พลอย (ชมรมประวัติศาสตร์)', onInteract: () => this.interactPloy() },
      { id: 'darkroom_door', x: -33, range: 2.3, label: 'เข้าห้องล้างฟิล์มมืด วิจิตรศิลป์ (Darkroom)', onInteract: () => this.enterRoom('darkroom', -33) },
      {
        id: 'sala_tham',
        x: -44,
        range: 2.8,
        getLabel: () => (this.palanquinActive ? 'หลบหลังเสาศาลาธรรม! (กลั้นหายใจ)' : 'ศาลาธรรม มช. (เก็บภาพ / จุดปลอดภัย)'),
        onInteract: () => this.interactHideOrLandmark('เสาศาลาธรรม'),
      },
      {
        id: 'red_bridge',
        x: 6,
        range: 3.4,
        getLabel: () => {
          const f = this.state.flags;
          if (this.palanquinActive) return 'ซ่อนหลังตอม่อสะพานแดง! (กลั้นหายใจ)';
          if (this.isNightTime() && !f.witnessedParade) return 'เดินตรวจสะพานแดงอ่างแก้วยามดึก';
          if (f.tunedCaretakerTape && !f.foundSlaveRing) return 'คุ้ยโคลนใต้สะพานแดงหาของแทนใจ';
          return 'ชมวิวสะพานแดง & อ่างแก้ว';
        },
        onInteract: () => this.interactRedBridge(),
      },
      { id: 'nan_guard', x: 38, range: 2.5, label: 'คุยกับลุงหนาน (ยามรักษาการณ์คุ้มเก่า)', onInteract: () => this.interactLungNan() },
      { id: 'museum_door', x: 46, range: 2.5, label: 'เข้าหอจดหมายเหตุล้านนา', onInteract: () => this.enterRoom('lanna_museum', 46) },
      {
        id: 'arch_hide',
        x: 70,
        range: 2.6,
        getLabel: () => (this.palanquinActive ? 'แอบหลังซุ้มประตูโขงล้านนา! (กลั้นหายใจ)' : 'สำรวจซุ้มประตูโขงคุ้มเก่า'),
        onInteract: () => this.interactHideOrLandmark('ซุ้มประตูโขง'),
      },
      { id: 'koom_door', x: 94, range: 2.6, label: 'เข้าคุ้มหลวงเจ้านางบัวคำ', onInteract: () => this.interactKoomDoor() },
      { id: 'wat_door', x: 113.2, range: 2.6, label: 'เข้าวิหารวัดพระธาตุเชิงดอย', onInteract: () => this.enterRoom('wat_chedi', 113.2) },
      { id: 'monk_lanna', x: 117, range: 2.5, label: 'กราบนมัสการพระครูบา', onInteract: () => this.interactMonk() },
      { id: 'bodhi_mound', x: 128, range: 3.0, label: 'ตรวจเนินดินใต้ต้นโพธิ์โบราณ', onInteract: () => this.interactBodhiMound() },
      { id: 'forest_waterfall', x: 148, range: 3.2, label: 'น้ำตกผาลาดดอยสุเทพ (ล้างหน้าเติมสติ / ถ่ายรูป)', onInteract: () => this.interactForestWaterfall() },
      { id: 'mountain_pavilion', x: 154, range: 2.8, label: 'ศาลาพักใจป่าดอย (พักเติมสติ + ชาร์จแบตโซลาร์)', onInteract: () => this.interactMountainPavilion() },
      { id: 'doi_viewpoint', x: 168, range: 3.2, label: 'จุดชมวิวทะเลหมอกดอยสุเทพ [E / C]', onInteract: () => this.interactDoiViewpoint() },
      { id: 'wat_pa_monk', x: 191, range: 3.0, label: 'กราบหลวงตาธุดงค์ วัดป่าผาธรรม (ฟังธรรม & ฟื้นสติ)', onInteract: () => this.interactWatPaMonk() },
      { id: 'wat_pa_chedi', x: 202, range: 3.2, label: 'ไหว้พระธาตุเจดีย์หินกลางป่า & เดินจงกรม', onInteract: () => this.interactWatPaChedi() },

      // Interiors
      { id: 'dorm_exit', room: 'dorm_room', x: -5.4, range: 1.8, label: 'ออกจากหอพักไปถนน มช.', onInteract: () => this.exitRoom() },
      { id: 'dorm_bed', room: 'dorm_room', x: 2.2, range: 2.2, label: 'พักผ่อน / รอเวลาเข้าพรรษากลางคืน / เซฟเกม', onInteract: () => this.openSleepModal() },

      { id: 'darkroom_exit', room: 'darkroom', x: -5.4, range: 1.8, label: 'ออกจากห้องล้างฟิล์มมืด', onInteract: () => this.exitRoom() },
      { id: 'darkroom_sink', room: 'darkroom', x: 2.2, range: 2.3, label: 'ล้างฟิล์ม & อัดภาพไฟแดงพิสูจน์เงาวิญญาณ', onInteract: () => this.interactDarkroomBath() },

      { id: 'mus_exit', room: 'lanna_museum', x: -5.4, range: 1.8, label: 'ออกจากหอจดหมายเหตุ', onInteract: () => this.exitRoom() },
      { id: 'mus_cabinet', room: 'lanna_museum', x: 2.2, range: 2.3, label: 'ตรวจตู้เอกสารประวัติคุ้มหลวง (พ.ศ. 2415)', onInteract: () => this.interactMuseumCabinet() },

      { id: 'koom_exit', room: 'koom_palace', x: -5.4, range: 1.8, label: 'ลงจากคุ้มหลวงเจ้านาง', onInteract: () => this.exitRoom() },
      {
        id: 'koom_pillar',
        room: 'koom_palace',
        x: -1.2,
        range: 1.8,
        getLabel: () => (this.palanquinActive ? 'หลบหลังเสาไม้สักคุ้มหลวง!' : 'ชมเสาไม้สักและหิ้งเก๊าผี'),
        onInteract: () => this.interactHideOrLandmark('เสาไม้สักคุ้มหลวง'),
      },
      { id: 'koom_chest', room: 'koom_palace', x: 2.8, range: 2.2, label: 'ตรวจหีบผ้าซิ่นตีนจกโบราณ', onInteract: () => this.interactKoomChest() },

      { id: 'wat_exit', room: 'wat_chedi', x: -5.4, range: 1.8, label: 'ออกจากพระวิหารวัดเชิงดอย', onInteract: () => this.exitRoom() },
      { id: 'wat_altar', room: 'wat_chedi', x: 2.2, range: 2.4, label: 'กราบพระประธาน & ทำพิธีสืบชะตา (+30 สติ)', onInteract: () => this.interactWatAltar() },
    ];
  }

  private bindUI(): void {
    const sig = { signal: this.ac.signal };
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.running) return;
        this.codes.add(e.code);
        if (this.cutscene.isPlaying()) return;
        if (e.code === 'KeyE' || e.code === 'Space') {
          if (this.activeDialogue.length > 0) {
            e.preventDefault();
            this.advanceDialogue();
          } else if (!this.modalOpen && e.code === 'KeyE') {
            e.preventDefault();
            this.tryInteract();
          }
        } else if (e.code === 'Escape' && this.modalOpen) {
          this.closeModal();
        } else if (!this.modalOpen && this.activeDialogue.length === 0) {
          if (e.code === 'KeyF') this.toggleFlashlight();
          if (e.code === 'KeyB') this.toggleBicycle();
          if (e.code === 'KeyC') this.takePhoto();
        }
      },
      sig
    );
    window.addEventListener('keyup', (e) => this.codes.delete(e.code), sig);
    window.addEventListener('resize', () => {
      if (this.running) this.syncTouchControlsVisibility();
    }, sig);
    window.addEventListener('blur', () => { this.codes.clear(); this.touchMoveDir = 0; }, sig);

    const bindHold = (el: HTMLElement, dir: -1 | 1) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touchMoveDir = dir; }, sig);
      const stop = () => { if (this.touchMoveDir === dir) this.touchMoveDir = 0; };
      el.addEventListener('pointerup', stop, sig);
      el.addEventListener('pointercancel', stop, sig);
      el.addEventListener('pointerleave', stop, sig);
    };
    bindHold(this.touchLeft, -1);
    bindHold(this.touchRight, 1);

    this.touchInteract.addEventListener('click', () => {
      if (this.activeDialogue.length > 0) this.advanceDialogue();
      else if (!this.modalOpen) this.tryInteract();
    }, sig);
    this.touchFlashlight.addEventListener('click', () => this.toggleFlashlight(), sig);
    this.touchBike.addEventListener('click', () => this.toggleBicycle(), sig);
    this.touchPhoto.addEventListener('click', () => this.takePhoto(), sig);
    this.touchSprint.addEventListener('pointerdown', (e) => { e.preventDefault(); this.isSprintingTouch = true; }, sig);
    window.addEventListener('pointerup', () => { this.isSprintingTouch = false; }, sig);

    this.dialogueContinue.addEventListener('click', () => this.advanceDialogue(), sig);
    this.modalClose.addEventListener('click', () => this.closeModal(), sig);
    this.btnFlashlight.addEventListener('click', () => this.toggleFlashlight(), sig);
    this.btnRules.addEventListener('click', () => this.openRulesModal(), sig);
    this.btnNotebook.addEventListener('click', () => this.openNotebookModal(), sig);
    this.btnMap.addEventListener('click', () => this.openMapModal(), sig);

    window.addEventListener(
      'reuan-dialect-changed',
      () => {
        if (this.activeDialogue.length > 0) this.renderDialogueLine();
      },
      sig
    );

    this.btnSound.addEventListener('click', () => {
      const m = !this.sound.isMuted();
      this.sound.setMuted(m);
      const s = this.btnSound.querySelector('span');
      if (s) s.textContent = m ? 'เสียง: ปิด' : 'เสียง: เปิด';
      this.btnSound.classList.toggle('muted', m);
    }, sig);

    this.btnMusic.addEventListener('click', () => {
      const next = !this.sound.isMusicEnabled();
      this.sound.setMusicEnabled(next);
      const s = this.btnMusic.querySelector('span');
      if (s) s.textContent = next ? 'ดนตรี: เปิด' : 'ดนตรี: ปิด';
      this.btnMusic.classList.toggle('muted', !next);
    }, sig);

    bindCameraZoomControls(
      this.canvasEl,
      (factor) => this.world.setZoomFactor(factor),
      this.ac.signal,
      (txt: string) => this.showToast(txt)
    );
  }

  private enterRoom(room: Exclude<Ch5RoomId, 'outside'>, returnX: number): void {
    if (this.ridingBike) {
      this.ridingBike = false;
      this.touchBike.classList.remove('active');
    }
    if (room !== 'koom_palace' && this.palanquinActive) {
      this.palanquinActive = false;
      this.palanquinCooldown = 14;
      this.chaseBanner.classList.add('hidden');
    }
    this.sound.playDoorCreak();
    this.outsideReturnX = returnX;
    this.currentRoom = room;
    this.state.x = -4.6;
    this.updateHUD();
  }

  private exitRoom(): void {
    this.sound.playDoorCreak();
    this.currentRoom = 'outside';
    this.state.x = this.outsideReturnX;
    this.updateHUD();
  }

  private interactDarkroomBath(): void {
    const f = this.state.flags;
    if (this.state.photos.length === 0) {
      this.showToast('ยังไม่มีภาพถ่ายในมือ! ลองออกไปกด [C] ถ่ายสะพานแดง ศาลาธรรม หรือประตูโขงก่อน');
      return;
    }
    if (f.developedDarkroomFilm) {
      this.adjustSanity(15);
      this.showToast('ตรวจภาพอัดไฟแดงในอ่างน้ำยาแล้ว — แสงสีแดงช่วยให้จิตใจ๋นิ่งขึ้น (+15 สติ)');
      return;
    }
    this.runHorrorMiniGame(
      'tape_tune',
      'แกว่งถาดน้ำยา & จูนเวลาอัดภาพไฟแดง',
      'ตั้งเวลาเปิดแสงเครื่องขยายภาพให้พอดีจุดทอง ก่อนจุ่มกระดาษอัดภาพลงถาดน้ำยาล้างฟิล์ม!',
      () => {
        f.developedDarkroomFilm = true;
        this.addClue('darkroom_film');
        this.adjustSanity(15);
        this.saveGame();
        this.startDialogue([
          {
            speaker: 'กล้อง (จ้องกระดาษอัดภาพที่ค่อยๆ ปรากฏขึ้นในถาดน้ำยาไฟแดง!)',
            role: 'ห้องล้างฟิล์มมืด วิจิตรศิลป์',
            portrait: 'player',
            text: 'เฮ้ย... ในเงามืดมุมภาพข้างสะพานแดงไม่ได้มีแค่บ่าวไร้หัวสี่คน... แต่มุมล่างซ้ายกลับเห็น **หน้ารุ่นพี่ต้นน้ำ** ยืนซ้อนอยู่ข้างหลังขบวน มือชี้ไปที่เสาศาลาธรรมเหมือนพยายามส่งสัญญาณเตือน!',
          },
          {
            speaker: 'กล้อง (กุมข้อมือซ้ายที่เริ่มขึ้นรอยไหม้สีคล้ำเย็นเฉียบ!)',
            role: 'ห้องล้างฟิล์มมืด วิจิตรศิลป์',
            portrait: 'player',
            text: 'บ้าไปแล้ว... รอยเย็นที่ข้อมือผมมันขึ้นมาตั้งแต่ตอนกดชัตเตอร์บนสะพานแดง! นี่มันไม่ใช่แค่ภาพติดวิญญาณ — พี่พลอยหลอกให้ผมไปรับ "ตราจอง" แทนพี่เขาแน่ๆ! ผมต้องรีบไปกด [C] ถ่ายตรวจดู **เสาศาลาธรรม (-44 ม.)** ที่ต้นน้ำชี้ไว้เดี๋ยวนี้!',
          },
        ]);
      }
    );
  }

  private interactKadMua(): void {
    const f = this.state.flags;
    if (!f.talkedKadIntro) {
      f.talkedKadIntro = true;
      this.addClue('kad_rumor');
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'แม่คำปัน',
          role: 'แม่ค้ากาดหมั้วคัวแลง',
          portrait: 'vendor',
          text: 'อ้าว ไอ้หล้าคณะวิจิตรฯ นี่หว่า! มาผ่อข้าวซอยไก่แม่ก่อนมา ฮ้อนๆ กำลังลำ... แล้วจะยะหยังแบกกล้องเดินไปตางอ่างแก้วค่ำมืดปานนี้ลูก?',
        },
        {
          speaker: 'กล้อง',
          role: 'นศ.ปี 1 คณะวิจิตรศิลป์ มช.',
          portrait: 'player',
          text: 'ปี้พลอยให้ผมไปถ่ายฮูปคืนเข้าพรรษาที่สะพานแดงครับแม่... แต่ตะกี้ได้ยินเปิ้นอู้กันเรื่อง "ขบวนเสลี่ยงหาคนแบกที่สี่" มันแม่นเรื่องแต๊กาครับ?',
        },
        {
          speaker: 'แม่คำปัน (วางทัพพีลง ใบหน้าซีดเผือดทันที)',
          role: 'แม่ค้ากาดหมั้วคัวแลง',
          portrait: 'vendor',
          text: 'จุ๊ๆ! อย่าไปปากดังแถวนี้เน้อลูก... ตะก่อนห้วยแก้วยาวไปถึงคุ้มเก่าเปิ้นเป๋นเส้นแห่ประหาร! ผีเสลี่ยงมันมีบ่าวแบกสี่คน แต่คนหน้าสุดหัวขาดหาย... ตึงคืนเข้าพรรษาหลังสองทุ่ม มันจะออกเสาะหาคนเป๋นมาแบกคานแทน!',
        },
        {
          speaker: 'แม่คำปัน (กระซิบเตือน)',
          role: 'แม่ค้ากาดหมั้วคัวแลง',
          portrait: 'vendor',
          text: 'ถือเป๋น **คำขึด** เลยนะลูก! ถ้าได้ยินเสียงกลองสะบัดชัยตึงๆๆ ลอยมากับหมอก ห้ามหันผ่อ ห้ามทัก — ฮีบมุดเข้าหลัง **เสาศาลาธรรม** หรือ **ตอม่อสะพานแดง** แล้วกลั้นหายใจ้นิ่งๆ จนมันพ้นตางไปเน้อ! ส่วนอี่หนูพลอยนั่น... เตือนมันตวยเน้อ อย่าไว้ใจ๋ไผ่ยามมืดง่ายๆ ล่ะ',
          choices: [
            {
              label: 'ทำไมแม่ถึงเตือนเรื่องพี่พลอยล่ะครับ?',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'แม่คำปัน',
                    role: 'แม่ค้ากาดหมั้วคัวแลง',
                    portrait: 'vendor',
                    text: 'ปี๊ก่อนแม่เห็นมันพาน้องปี๊หนึ่งไปถ่ายฮูปแถวอ่างแก้วคืนเข้าพรรษา แล้วน้องคนนั้นก็หายตัวไปเลย... ลองไปสืบแถวเสาศาลาธรรมดูสิลูก',
                  },
                ]),
            },
            {
              label: 'มีวิธีแก้บ่วงคำสาปเสลี่ยงถาวรไหมครับแม่?',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'แม่คำปัน',
                    role: 'แม่ค้ากาดหมั้วคัวแลง',
                    portrait: 'vendor',
                    text: 'ต้องไปถาม **ลุงหนานยามคุ้มเก่า** หรือ **พระครูบาที่วัด** ดูนะลูก เรื่องร้อยปีก่อนมันผูกอยู่ที่คุ้มหลวงเก่าโน่น',
                  },
                ]),
            },
            {
              label: 'ขอบคุณครับแม่ เดี๋ยวผมจะระวังตัวให้ดี',
            },
          ],
        },
      ]);
      return;
    }

    this.openModal(
      `กาดหมั้วคัวแลง — แม่คำปัน (เงินติดตัว: ${this.state.baht} ฿)`,
      `
      <p style="margin-top:0">แม่คำปัน: "เอาอะหยั๋งติดเป๋าก่อนดีลูกหล้า? กิ๋นฮ้อนๆ ไว้ ขวัญจะได้บ่าหนีหายยามเจอของขึด!"</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="primary-btn" data-buy="khao_soi" data-p="45">${iconLabel('flame', 'ข้าวซอยไก่เข้มข้น (45 ฿ — ฟื้นสติ +40% &amp; กำลังวิ่ง 100%)')}</button>
        <button class="secondary-btn" data-buy="sai_oua" data-p="30">${iconLabel('flame', 'ไส้อั่วสมุนไพร (30 ฿ — ฟื้นสติ +30% &amp; กำลังวิ่ง 100%)')}</button>
        <button class="secondary-btn" data-buy="inhaler" data-p="25">${iconLabel('wind', 'ยาดมพิมเสนล้านนา (25 ฿ — ฟื้นสติ +35%)')}</button>
        <button class="secondary-btn" data-buy="battery_cell" data-p="30">${iconLabel('battery', 'แบตสำรองไฟฉาย (30 ฿ — ฟื้นแบต +85%)')}</button>
        <button class="secondary-btn" id="ch5-work-kad">${iconLabel('camera', 'ช่วยแม่คำปันจัดร้าน &amp; ถ่ายรูปโปรโมตกาด (+40 ฿ / ใช้แรง 15%)')}</button>
      </div>
      `
    );
    document.getElementById('ch5-work-kad')?.addEventListener('click', () => {
      if (this.stamina < 15) {
        this.showToast('เหนื่อยเกินไปแล้ว! พักหายใจสักครู่หรือกลับหอพักนอนเอาแรง', true);
        return;
      }
      this.stamina -= 15;
      this.state.baht += 40;
      this.sound.playCoinJingle();
      this.closeModal();
      this.updateExtraHud();
      this.saveGame();
      this.showToast('ช่วยแม่คำปันจัดร้านและถ่ายรูปโปรโมตกาดหมั้ว ได้ค่าขนม +40 ฿! (หรือนอนพักหอ 108 เพื่อชาร์จแบตฟรี 100%)');
    });
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.buy!;
        const p = Number(b.dataset.p);
        if (this.state.baht < p) return this.showToast(`สตางค์บ่าปอลูก (ต้องใช้ ${p} ฿)`, true);
        this.state.baht -= p;
        this.sound.playCoinJingle();
        this.addItem(id);
        this.closeModal();
        this.updateExtraHud();
        this.saveGame();
      });
    });
  }

  private openRedTruckModal(): void {
    this.sound.playVehicleHorn();
    this.openModal(
      'รถแดงเชียงใหม่ — บริการรับส่งรอบ มช.',
      `
      <p style="margin-top:0">ลุงคนขับรถแดง: "ไปตางใดดีไอ้หล้า? คืนเข้าพรรษาหมอกลงจัดแถมถนนลงเมืองน้ำป่าไหลหลากปิดทางหมดแล้ว ออกนอกเขตดอยบ่าได้เน้อ ลุงส่งหื้อฟรีเฉพาะรอบมหาลัยกับเชิงดอย!"</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        <button class="secondary-btn" data-rt="-104">${iconLabel('home', 'หน้าหอพัก &amp; กาดหมั้ว')}</button>
        <button class="secondary-btn" data-rt="-44">${iconLabel('compass', 'ศาลาธรรม มช.')}</button>
        <button class="secondary-btn" data-rt="6">${iconLabel('water', 'อ่างแก้ว &amp; สะพานแดง')}</button>
        <button class="secondary-btn" data-rt="46">${iconLabel('scroll', 'หอจดหมายเหตุล้านนา')}</button>
        <button class="secondary-btn" data-rt="113">${iconLabel('flame', 'วัดพระธาตุเชิงดอย')}</button>
        <button class="secondary-btn" data-rt="148">${iconLabel('water', 'น้ำตกผาลาด &amp; ทางขึ้นดอย (+148 ม.)')}</button>
        <button class="secondary-btn" data-rt="182">${iconLabel('sun', 'วัดป่าผาธรรมบนดอย (+182 ม.)')}</button>
      </div>
      `
    );
    this.modalBody.querySelectorAll<HTMLButtonElement>('[data-rt]').forEach((b) => {
      b.addEventListener('click', () => {
        const dest = Number(b.dataset.rt);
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

  private interactPloy(): void {
    const f = this.state.flags;
    if (!f.talkedPloyIntro) {
      f.talkedPloyIntro = true;
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'พี่พลอย (สวมเสื้อคลุมปิดข้อมือซ้ายแน่นผิดปกติ)',
          role: 'รุ่นพี่ปี 3 โบราณคดี มช.',
          portrait: 'prim',
          text: 'มาแล้วก๋ากล้อง... พี่รอตั้งเมินละ วันนี้ช่วยพี่ไปถ่ายมุมกว้างที่ "สะพานแดงอ่างแก้ว" ช่วงเย็นก่อนนะ เสร็จแล้วตอนค่ำหลัง 19:30 น. ค่อยไปเก็บแสงโคมตรงนั้นแหมรอบหนึ่ง ได้ฮูปงามๆ แน่...',
        },
        {
          speaker: 'กล้อง (สังเกตเห็นขอบตาดำคล้ำของรุ่นพี่)',
          role: 'นศ.ปี 1 วิจิตรศิลป์ มช.',
          portrait: 'player',
          text: 'ปี้พลอยเป็นอะหยั๋งก่อครับ? หน้าซีดเชียว... แล้วน้องต้นน้ำที่ปีก่อนมาถ่ายด้วยกั๋น ปี้นัดมาด้วยก่อครับ?',
          choices: [
            {
              label: 'ถามจี้เรื่อง "ต้นน้ำ" รุ่นพี่ที่หายตัวไปปีก่อน',
              action: () => {
                this.startDialogue([
                  {
                    speaker: 'พี่พลอย (สะดุ้ง รีบคว้ากระเป๋ากล้องมากอด)',
                    role: 'รุ่นพี่ปี 3 โบราณคดี มช.',
                    portrait: 'prim',
                    text: 'ต...ต้นน้ำเปิ้นย้ายคณะปิ๊กบ้านที่ลำปางไปแล้ว! อย่าไปฟังข่าวลือไร้สาระจากแม่ค้าเลยกล้อง — เชื่อพี่ แค่ไปถ่ายสะพานแดงให้จบงาน ลองกด [C] ถ่ายเสาศาลาธรรมหรือมุมอ่างแก้วก่อนก็ได้ ถ้าดึกแล้วค่อยมาพักหอเอา...',
                  },
                ]);
              },
            },
            {
              label: 'รับคำเงียบๆ แต่แอบสังเกตความผิดปกติรอบศาลาธรรม',
              action: () => {
                this.startDialogue([
                  {
                    speaker: 'พี่พลอย (ยิ้มฝืนๆ โล่งอกอย่างเห็นได้ชัด)',
                    role: 'รุ่นพี่ปี 3 โบราณคดี มช.',
                    portrait: 'prim',
                    text: 'ดีมากเลยกล้อง... จำไว้นะ กด [C] เก็บภาพหลายๆ มุมตรงเสาศาลาธรรมกับสะพานแดงดูนะ เผลอๆ กล้องฟิล์มดิจิทัลของเธออาจถ่ายติดอะหยั๋งดีๆ กว่าสายตาคนก็เป็นได้...',
                  },
                ]);
              },
            },
          ],
        },
      ]);
      return;
    }

    // Twist Confrontation: Player photographed the bloody nail marks on Sala Tham pillar!
    if (f.photoSala && !f.confrontedPloy) {
      f.confrontedPloy = true;
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'กล้อง (ยื่นภาพล้างไฟแดงกับภาพรอยเล็บหลังเสาศาลาธรรมให้พี่พลอยดู)',
          role: 'หน้าศาลาธรรม มช.',
          portrait: 'player',
          text: 'ปี้พลอย! อย่ามาตั๋วผมแหมเลย! ผมล้างฟิล์มจากสะพานแดงแล้วเห็นหน้าต้นน้ำยืนซ้อนอยู่ในขบวน แถมหลังเสานี่ยังมีรอยเล็บขูด: "ปี้พลอยอย่าทิ้งน้อง — ต้นน้ำ 67"!! ที่ปี้หลอกให้ผมไปถ่ายสะพานแดง ปี้จงใจ๋โยน "ตราจอง" ใส่ข้อมือผมแม่นก่อ?!',
        },
        {
          speaker: 'พี่พลอย (ทรุดเข่าลงพื้น ดึงแขนเสื้อขึ้นเผยรอยไหม้ดำจางๆ ที่ข้อมือซ้าย)',
          role: 'รุ่นพี่ปี 3 โบราณคดี มช.',
          portrait: 'prim',
          text: 'ฮึก... พี่ขอโทษกล้อง! ปีก่อนพี่พาน้องต้นน้ำไปลองดีกลางสะพานแดง พอเสียงกลองสะบัดชัยดังขึ้น พี่กลั๋วจนวิ่งหนีทิ้งน้องไว้หลังเสาศาลาธรรม... แล้วตั้งแต่นั้นรอยดำเย็นเฉียบก็ลามขึ้นข้อมือพี่! พอถนนลงเมืองปิดคืนเข้าพรรษา พี่หนีไปไหนบ่ได้... พี่เลยคิดว่าถ้ามีคนมารับกล้องถ่ายแทน พี่จะรอด!',
        },
        {
          speaker: 'กล้อง (มองรอยดำที่เริ่มลามบนข้อมือซ้ายของตัวเอง)',
          role: 'หน้าศาลาธรรม มช.',
          portrait: 'player',
          text: 'แต่รอยมันไม่ได้หายจากข้อมือปี้เลยสักนิด! มันแค่ลามมาจองตัวผมเพิ่มอีกคน! ถ้าเราไม่หาต้นตอคำสาปร้อยปีแล้วถอนบ่วงให้จบคืนนี้ ทั้งปี้ทั้งผมจะหายตัวไปก่อนสว่างเหมือนต้นน้ำ!',
          choices: [
            {
              label: 'อภัยและชวนร่วมมือ: "บ่ามีไผ่รอดด้วยการส่งคนอื่นไปตายหรอกปี้ — บอกทุกอย่างที่ปี้ฮู้มา เฮาจะจบคำสาปนี้คืนนี้"',
              action: () => {
                f.forgavePloy = true;
                this.adjustSanity(15);
                this.saveGame();
                this.startDialogue([
                  {
                    speaker: 'พี่พลอย (เช็ดน้ำตา มอบเบาะแสสำคัญที่เธอแอบซ่อนไว้)',
                    role: 'รุ่นพี่ปี 3 โบราณคดี มช.',
                    portrait: 'prim',
                    text: 'ขอบใจ๋กล้องแต๊ๆ... ถ้าเธอคิดจะแก้บ่วงให้ขบวนผีจริงๆ พี่เคยแอบเห็นลุงหนานยามคุ้มเก่าเดินเข้า **หอจดหมายเหตุ (+46 ม.)** ตอนกลางคืน ลุงแกซ่อนสมุดข่อยกับม้วนเทปของปู่แกไว้ในตู้กระจกข้างในนั้น! พี่จะคอยเฝ้าดูลาดเลาตรงศาลาธรรมให้เอง!',
                  },
                ]);
              },
            },
            {
              label: 'เย็นชาและเดินหนี: "เวรกรรมของปี้ ปี้กะรับเอาเอง ผมจะหาทางถอนตราของผมเอง!"',
              action: () => {
                f.forgavePloy = false;
                this.adjustSanity(-10);
                this.saveGame();
                this.startDialogue([
                  {
                    speaker: 'พี่พลอย (กำข้อมือร้องไห้ฟูมฟายอยู่ลำพัง)',
                    role: 'หน้าศาลาธรรม มช.',
                    portrait: 'prim',
                    text: '"อย่าทิ้งพี่ไว้ตรงนี้เหมือนที่พี่ทำกับต้นน้ำเลยกล้อง... เสียงกลองมันใกล้เข้ามาแล้ว..."',
                  },
                ]);
              },
            },
          ],
        },
      ]);
      return;
    }

    if ((f.witnessedParade || f.snappedParadePhoto) && !f.unlockedMuseumCabinet) {
      this.startDialogue([
        {
          speaker: 'กล้อง (โชว์ภาพถ่ายร่างไร้หัวชี้หน้าจากสะพานแดงให้ดู)',
          role: 'หน้าศาลาธรรม มช.',
          portrait: 'player',
          text: 'ปี้พลอย! ขบวนผีเสลี่ยงมันออกมาแต๊ๆ — แล้วข้อมือซ้ายผมมันกะเย็นเหมือนโดนจับจองเป๋น **คนแบกคนที่สี่** แล้ว! ในหอจดหมายเหตุฝั่งตะวันออก (+46 ม.) น่าจะมีประวัติของมันอยู่ ผมต้องฮีบไปค้นเดี๋ยวนี้!',
        },
        {
          speaker: 'พี่พลอย (หลบตาด้วยความรู้สึกผิด)',
          role: 'รุ่นพี่ปี 3 โบราณคดี มช.',
          portrait: 'prim',
          text: 'ข...ข้อมือเธอโดนตราจองแล้วก๋า?! กล้อง... ฮีบไปที่หอจดหมายเหตุเลย ลุงหนานรู้เรื่องตู้เอกสารเก่าข้างในดีที่สุด ถ้าไขตู้นั้นได้อาจมีทางถอนตราคำสาปก่อนรุ่งสาง!',
        },
      ]);
      return;
    }
    this.adjustSanity(12);
    this.showToast('พี่พลอย (เสียงสั่น): "อย่าอยู่ห่างแสงไฟตางศาลาธรรมเน้อกล้อง... ถ้าได้ยินเสียงกลอง ฮีบหลบหลังเสา!" (+12 สติ)');
  }

  private interactHideOrLandmark(spotName: string): void {
    if (!this.palanquinActive) {
      this.adjustSanity(15);
      this.showToast(`พักตั้งหลักหลัง${spotName} (+15 สติ) — ลองกด [C] ยกกล้องถ่ายรอบจุดนี้ดูเผื่อมีร่องรอยที่ตาเปล่ามองไม่เห็น`);
      return;
    }
    this.runHorrorMiniGame(
      'breath_hide',
      `🤐 กลั้นหายใจหลบหลัง${spotName}!`,
      'เสียงกลองและเสียงครืดของคานเสลี่ยงกำลังลากผ่านข้างหลัง! กดค้างกลั้นหายใจให้นิ่งที่สุดจนกว่าไอเย็นจะถอยห่าง!',
      () => {
        this.palanquinActive = false;
        this.palanquinCooldown = 20;
        this.chaseBanner.classList.add('hidden');
        this.adjustSanity(18);
        this.sound.playClueChime();
        this.showToast(`กลั้นหายใจหลบหลัง${spotName}พ้นอย่างหวุดหวิด! เสียงลมหายใจขาดห้วงของบ่าวไร้หัวเดินเลยเข้าหมอกไปแล้ว (+18 สติ)`);
      },
      () => {
        this.adjustSanity(-16);
        this.palanquinX = this.state.x + (this.state.x < 50 ? 12 : -12);
        this.sound.playPalanquinDrum();
        this.showToast(`บ่าวแบกเสลี่ยงชะงักฝีเท้าหันมาทาง${spotName}!! ฮีบวิ่งหนีออกมาด่วน (-16 สติ)`, true);
      }
    );
  }

  private interactRedBridge(): void {
    const f = this.state.flags;
    if (this.palanquinActive) {
      this.interactHideOrLandmark('ตอม่อสะพานแดง');
      return;
    }

    if (!this.isNightTime()) {
      f.tookDayPhotos = true;
      this.adjustSanity(10);
      this.sound.playCameraShutter();
      if (!this.state.photos.includes('ภาพสะพานแดงและดอยสุเทพยามเย็น')) {
        this.state.photos.push('ภาพสะพานแดงและดอยสุเทพยามเย็น');
      }
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'กล้อง (ข้อมือซ้ายชาแปลบขึ้นมาทันทีที่กดชัตเตอร์!)',
          role: 'กลางสะพานแดงอ่างแก้ว',
          portrait: 'player',
          text: 'โอ๊ย!! ข้อมือซ้ายเย็นเฉียบเหมือนโดนเชือกเปียกน้ำแข็งรัดไว้เลย! แล้วดูเงาสะท้อนบนจอกล้องสิ — บนสะพานไม่มีใคร แต่ในน้ำอ่างแก้วกลับมีเงาคนสี่คนแบกแคร่... แถมแต่ละคนไม่มีหัว!!',
        },
        {
          speaker: 'กล้อง (รีบเก็บกล้องใส่กระเป๋าด้วยมือสั่น)',
          role: 'กลางสะพานแดงอ่างแก้ว',
          portrait: 'player',
          text: 'ภาพบนจอมันมืดเกินไป มองไม่ชัดว่าเงาที่ยืนด้านหลังขบวนคือใคร... ต้องรีบเอาฟิล์มไปอัดขยายดูใน **ห้องล้างฟิล์มมืดคณะวิจิตรศิลป์ (-33 ม.)** เดี๋ยวนี้!',
        },
      ]);
      return;
    }

    if (!f.witnessedParade) {
      f.tookDayPhotos = true;
      f.witnessedParade = true;
      if (!this.state.photos.includes('ภาพสะพานแดงและดอยสุเทพยามเย็น')) {
        this.state.photos.push('ภาพสะพานแดงและดอยสุเทพยามเย็น');
      }
      this.palanquinActive = true;
      this.palanquinX = 32;
      this.palanquinDir = -1;
      this.setPalanquinChaseBanner();
      this.chaseBanner.classList.remove('hidden');
      this.sound.playPalanquinDrum();
      this.updateHUD();
      this.saveGame();
      this.playCutscene('palanquin_parade', () => {
        this.startDialogue([
          {
            speaker: 'เสียงก้องจากใต้หมอกอ่างแก้ว',
            role: 'สะพานแดง — คืนวันเข้าพรรษา',
            portrait: 'narrator',
            text: '"...ตึง!! ตึง!! ตึง!! แคร่เสลี่ยงหนักนัก... บ่าวคนที่สี่อยู่หนใด... เจ้าหนุ่มแบกกล้องนั่นไง!!"',
          },
          {
            speaker: 'กล้อง (ข้อมือซ้ายชาเย็นเฉียบขึ้นมาทันที!)',
            role: 'กลางสะพานแดงอ่างแก้ว',
            portrait: 'player',
            text: 'เชี่ย!! ผิวน้ำอ่างแก้วแข็งตัวเป็นไอหมอก กลิ่นดอกจำปีเน่าคลุ้งไปหมดแล้ว! ร่างหัวขาดข้างหน้ามันชี้มาที่ข้อมือผม! ต้องกด [C] ถ่ายรูปเก็บหลักฐาน แล้วฮีบพุ่งไปหลบหลัง **เสา/ตอม่อ** กลั้นหายใจ้เดี๋ยวนี้!!',
          },
        ]);
      });
      return;
    }

    if (f.tunedCaretakerTape && !f.foundSlaveRing) {
      this.runHorrorMiniGame(
        'stealth_search',
        '🔎 งมโคลนใต้ตอม่อสะพานแดงท่ามกลางหมอกหนาว',
        'ปู่หนานในเทปบอกว่าของบ่าวตกตรงคูเมืองเดิม! กดค้างเพื่อแหวกโคลนเงียบๆ — หยุดมือทันทีเมื่อได้ยินเสียงน้ำกระเพื่อม!',
        () => {
          f.foundSlaveRing = true;
          this.addItem('slave_ring');
          this.addClue('bridge_ring');
          this.saveGame();
          this.startDialogue([
            {
              speaker: 'กล้อง (จ้องมองแหวนเงินเก่าคร่ำในมือ)',
              role: 'ริมตอม่อสะพานแดง',
              portrait: 'player',
              text: 'เจอแต๊ๆ ด้วย... แหวนเงินสลักอักษรธรรมล้านนา "ไอ้มิ่ง — บัวคำ" พอหยิบขึ้นมาปุ๊บ เสียงกลองรอบสะพานก็เบาลงเหมือนมีคนถอนหายใจโล่งอก... เหลือแต่ **ปิ่นหยกของเจ้านาง** ที่ยังถูกกักขังอยู่ในคุ้มเก่าฝั่งตะวันออก!',
            },
          ]);
        }
      );
      return;
    }

    this.showToast('หมอกเย็นจากอ่างแก้วลอยคลุ้งใต้สะพานแดง — รอยข้อมือซ้ายยังสั่นเตือนเมื่อหันไปทางทิศตะวันออก');
  }

  private interactLungNan(): void {
    const f = this.state.flags;
    if (!f.talkedNanIntro) {
      f.talkedNanIntro = true;
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'ลุงหนาน',
          role: 'ยามเฝ้าเขตหอจดหมายเหตุ & คุ้มเก่า',
          portrait: 'uncle',
          text: 'หยุดอยู่ตรงนั้นแหละไอ้หล้า! ค่ำมืดดึกดื่นมาเดินป้วนเปี้ยนแถวเขตคุ้มหลวงยะหยัง? ตางนี้บ่าใช่สวนสาธารณะเน้อ กุญแจคุ้มอยู่กับข้า ไผ่กะห้ามล่วงล้ำเข้าไปหลังสองทุ่มเด็ดขาด!',
        },
        {
          speaker: 'กล้อง',
          role: 'นศ.ปี 1 วิจิตรศิลป์ มช.',
          portrait: 'player',
          text: 'ลุงหนานครับ ผมบ่าได้จะมาบุกรุก — แต่ขบวนผีเสลี่ยงตรงสะพานแดงมันจองตัวผมเป็นคนแบกคนที่สี่แล้ว! ลุงพอจะฮู้วิธีถอนคำสาปจากเอกสารในหอจดหมายเหตุก่อครับ?',
        },
        {
          speaker: 'ลุงหนาน (หันหลังควับ หลบสายตาอย่างมีพิรุธ)',
          role: 'ยามเฝ้าคุ้มเก่า',
          portrait: 'uncle',
          text: 'พ...พูดจาเพ้อเจ้อ! มันเป็นแค่นิทานหลอกเด็ก... อยากผ่อหนังสือเก่าก็เข้าไปดูใน **หอจดหมายเหตุ** ข้างหลังนี่เอาเอง แต่ข้าไม่มีอะไรเกี่ยวกับคุ้มหลวงทั้งนั้น อย่ามาซักไซ้ข้าแหม!',
          choices: [
            {
              label: 'ลุงพูดจามีพิรุธนะครับ ทำไมต้องห้ามคนเข้าคุ้มหลวงหลังสองทุ่มด้วย?',
              action: () => {
                const rel = adjustNpcRelation('ch5', 'lung_nan', { suspicionDelta: 2, note: 'คาดคั้นลุงหนานเรื่องคุ้มหลวง' });
                this.showToast(`🔍 จับพิรุธลุงหนาน (ความสงสัย ${rel.suspicion})`);
                this.startDialogue([
                  {
                    speaker: 'ลุงหนาน (เสียงสั่นกลบเกลื่อน)',
                    role: 'ยามเฝ้าคุ้มเก่า',
                    portrait: 'uncle',
                    text: 'ก็... ก็ไม้คุ้มเก่ามันผุเดี๋ยวพังทับหัวเอาไงวะ! อยากรู้นักก็ไปอ่านบันทึกในหอจดหมายเหตุเองเถอะ อย่ามาถามข้าเลย!',
                  },
                ]);
              },
            },
            {
              label: 'ครับลุง เดี๋ยวผมเข้าไปหาข้อมูลในหอจดหมายเหตุเองครับ',
            },
          ],
        },
      ]);
      return;
    }

    if (f.tunedCaretakerTape && !f.gotNanKoomKey) {
      f.gotNanKoomKey = true;
      this.addItem('koom_key');
      this.sound.playPickup();
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'กล้อง (กดเปิดเทปปี 2528 จ่อหน้าลุงหนาน)',
          role: 'หน้าป้อมยามคุ้มเก่า',
          portrait: 'player',
          text: 'ลุงหนานครับ ฟังเสียงปู่ของลุงเองเถอะ! ในเทปปู่ลุงสารภาพหมดแล้วว่า **ตระกูลลุงรับทองเจ้าเมืองมาผูกยันต์สะกดปิ่นหยกไว้ในคุ้ม** แล้วปล่อยให้ขบวนผีต้องทรมานมาเป็นร้อยปี!',
        },
        {
          speaker: 'ลุงหนาน (แข้งขาอ่อนทรุดลงกับเก้าอี้ป้อมยาม มือกุมขมับ)',
          role: 'ยามเฝ้าคุ้มเก่า',
          portrait: 'uncle',
          text: 'โอ๊ย... พ่ออุ๊ย! ลุงบ่าอยากยอมรับเลยว่าที่ดินสวนลิ้นจี่ของบ้านเฮาแลกมาด้วยคำสาปของเจ้านาง... มิน่าล่ะทุกคืนเข้าพรรษา ลุงได้ยินเสียงคนร้องไห้หน้าป้อมยามตลอดเวลา!',
        },
        {
          speaker: 'ลุงหนาน (ปลดกุญแจทองเหลืองจากเอวส่งให้ด้วยมือสั่นเทา)',
          role: 'ยามเฝ้าคุ้มเก่า',
          portrait: 'uncle',
          text: 'เอา **"กุญแจทองเหลืองคุ้มเก่า"** นี่ไปเลยลูก... ข้าม **ซุ้มประตูโขง** เข้าไปเอาปิ่นหยกของเจ้านางออกมาจากหีบเสียที ถือว่าช่วยล้างบาปให้ตระกูลลุงด้วยเถอะไอ้หล้า!',
        },
      ]);
      return;
    }

    this.adjustSanity(15);
    this.showToast(
      f.witnessedParade
        ? 'ลุงหนาน (หลบตา): "อยากรู้ความจริงก็เข้าไปไขตู้กระจกในหอจดหมายเหตุข้างหลังนี่เอาเอง... แต่อย่าเอาชื่อปู่ข้าไปพูด!"'
        : 'ลุงหนาน: "อย่าเลยเขตซุ้มประตูโขงตอนกลางคืนเน้อไอ้หล้า ถ้าไม่อยากหายสาบสูญไปอีกคน!" (+15 สติ)'
    );
  }

  private interactMuseumCabinet(): void {
    const f = this.state.flags;
    if (f.unlockedMuseumCabinet) {
      if (!f.tunedCaretakerTape) this.playReelTape();
      else this.showToast('อ่านพับสา พ.ศ. 2415 และกู้เสียงเทปสารภาพปู่หนานเรียบร้อยแล้ว');
      return;
    }
    this.runHorrorMiniGame(
      'lockpick',
      '🔓 สะเดาะกุญแจตู้กระจกจดหมายเหตุคุ้มหลวง (พ.ศ. 2415)',
      'กุญแจตู้ไม้สักฝืดสนิท สะเดาะสลัก 3 ชั้นให้ตรงจุดทองเพื่อเปิดอ่านบันทึกต้องห้ามและหยิบม้วนเทปเก่า',
      () => {
        f.unlockedMuseumCabinet = true;
        this.addItem('reel_tape');
        this.addClue('museum_chronicle');
        this.saveGame();
        this.startDialogue([
          {
            speaker: 'กล้อง (ค่อยๆ พลิกพับสาอักษรธรรมด้วยมืออันสั่นเทา)',
            role: 'ภายในหอจดหมายเหตุล้านนา',
            portrait: 'player',
            text: 'จ.ศ. 1234 (พ.ศ. 2415) — "เจ้านางบัวคำต้องโทษอาญาแผ่นดินฐานรักใคร่บ่าวแบกเสลี่ยงนามไอ้มิ่ง เจ้าเมืองสั่งประหารกุดศีรษะกลางป่าห้วยแก้ว แล้วจ้างคนเฝ้าคุ้มเอาปิ่นหยกซ่อนสะกดไว้ ส่วนแหวนของไอ้มิ่งหล่นหายตรงสะพานข้ามคูเมืองเก่า..."',
          },
          {
            speaker: 'กล้อง',
            role: 'ภายในหอจดหมายเหตุล้านนา',
            portrait: 'player',
            text: 'ใต้กองพับสายังซ่อน **ม้วนเทปแม่เหล็กปี 2528** กับรายชื่อคนหายเมื่อปีที่แล้ว! ลองกดใช้งานม้วนเทปในกระเป๋าไอเทม เพื่อฟังว่า "ปู่หนาน" พูดความลับอะไรไว้!',
          },
        ]);
      }
    );
  }

  private playReelTape(): void {
    const f = this.state.flags;
    this.runHorrorMiniGame(
      'tape_tune',
      '📼 จูนคลื่นกู้เสียงเทปลับปู่หนาน (ปี 2528)',
      'แถบแม่เหล็กเสื่อมจนมีเสียงซ่าดังกลบ! หมุนหาจุดสีทองเพื่อฟังคำสารภาพบาปของปู่หนาน',
      () => {
        f.tunedCaretakerTape = true;
        this.addClue('caretaker_tape');
        this.saveGame();
        this.startDialogue([
          {
            speaker: 'เสียงปู่หนาน (ในเทป — เสียงหอบหายใจหนักสลับเสียงกลอง)',
            role: 'บันทึกคาสเซ็ตต์ต้องห้าม ปี 2528',
            portrait: 'uncle',
            text: '"...ข้าบาปหนาแต๊ๆ... รับทองเจ้าเมืองมาลงยันต์ขังปิ่นหยกเจ้านางไว้ในหีบผ้าซิ่นคุ้มหลวง แล้วยังปักยันต์ตรง **ซุ้มประตูโขง** กันไม่ให้ดวงวิญญาณบ่าวสาวเข้าวัดเชิงดอยได้..."',
          },
          {
            speaker: 'เสียงปู่หนาน (เสียงกระซิบแหบพร่าชิดไมโครโฟน)',
            role: 'บันทึกคาสเซ็ตต์ต้องห้าม ปี 2528',
            portrait: 'uncle',
            text: '"...เมื่อคืนบ่าวไร้หัวมันมายืนเคาะกระจกป้อมยาม... ตราบใดที่แหวนไอ้มิ่งในโคลน **สะพานข้ามคูเมืองเก่า** ยังบ่ได้เคียงคู่ปิ่นหยกใต้ร่มโพธิ์ ตระกูลข้าและคนเชียงใหม่จะบ่มีวันพ้นเวรกรรม...!"',
          },
        ]);
      }
    );
  }

  private interactKoomDoor(): void {
    const f = this.state.flags;
    if (!this.state.inventory.includes('koom_key')) {
      this.showToast('ประตูไม้สักคุ้มหลวงล็อคกุญแจทองเหลืองแน่นหนา! ต้องไปฟังเทปสารภาพแล้วเอาความจริงไปบีบขอกุญแจจากลุงหนาน');
      return;
    }
    if (!f.unlockedKoomGate) {
      this.runHorrorMiniGame(
        'lockpick',
        '🔓 ไขแม่กุญแจทองเหลืองคุ้มหลวงเจ้านาง',
        'สัมผัสได้ถึงเสียงสะอื้นและกลิ่นดอกจำปีรุนแรงลอดผ่านรูกุญแจ... ไขสลักทั้ง 3 ชั้นให้เปิดออก',
        () => {
          f.unlockedKoomGate = true;
          this.saveGame();
          this.enterRoom('koom_palace', 94);
          this.startDialogue([
            {
              speaker: 'กล้อง (ส่องไฟฉายกวาดมองโถงไม้สักมืดทึบ)',
              role: 'ภายในคุ้มหลวงเจ้านาง',
              portrait: 'player',
              text: 'ลมไม่มีสักนิด แต่ม่านแดงข้างหีบกลับพลิ้วไหวเหมือนมีคนยืนแอบอยู่... ลองยกกล้อง **[C]** ถ่ายเสาหิ้งเก๊าผีดูสักที หรือย่องเข้าไปเปิดหีบผ้าซิ่นปลายห้องเลย!',
            },
          ]);
        }
      );
      return;
    }
    this.enterRoom('koom_palace', 94);
  }

  private interactKoomChest(): void {
    const f = this.state.flags;
    if (f.foundJadeHairpin) {
      this.showToast('เก็บปิ่นหยกเจ้านางบัวคำมาครบคู่กับแหวนเงินแล้ว! รีบไปวัดพระธาตุเชิงดอย (+117 ม.)');
      return;
    }
    this.runHorrorMiniGame(
      'stealth_search',
      '🔎 ค้นหีบผ้าซิ่นตีนจกต้องสาป',
      'เงาร่างสวมสไบแดงยืนจ้องอยู่หลังม่าน! กดค้างเพื่อแหวกผ้าซิ่นช้าๆ — หยุดมือทันทีเมื่อได้ยินเสียงสะล้อก้องเตือน!',
      () => {
        f.foundJadeHairpin = true;
        this.addItem('jade_hairpin');
        this.addClue('palace_hairpin');
        this.palanquinActive = true;
        this.palanquinX = 86;
        this.palanquinDir = 1;
        this.chaseBanner.classList.remove('hidden');
        this.sound.playPalanquinDrum();
        this.saveGame();
        this.startDialogue([
          {
            speaker: 'วิญญาณเจ้านางบัวคำ (ปรากฏกายข้างหีบ ผ้าสไบแดงปลิวสยาย!)',
            role: 'โถงคุ้มหลวง',
            portrait: 'prim',
            text: '"...เจ้าเป็นลูกหลานอ้ายทรยศคนเฝ้าคุ้มก๋า?! บังอาจมาแตะต้องปิ่นหยกของข้า — คิดจะลักไปฝังซ่อนไว้ที่ใดแหม?!"',
            choices: [
              {
                label: 'ชูแหวนเงินของไอ้มิ่งขึ้นพร้อมอู้คำเมือง: "ข้าเจ้าบ่ได้ลัก! พี่มิ่งยังถ่าเจ้านางอยู่เจ้า!"',
                action: () => {
                  this.adjustSanity(15);
                  this.startDialogue([
                    {
                      speaker: 'วิญญาณเจ้านางบัวคำ (ดวงตาสีแดงสั่นไหว น้ำตาไหลอาบแก้ม)',
                      role: 'โถงคุ้มหลวง',
                      portrait: 'prim',
                      text: '"...นะ...นั่นมันแหวนเงินของพี่มิ่ง!! กล้อง... จงฮีบนำเราทั้งสองไปพบพระครูบาที่ **วัดพระธาตุเชิงดอย** ก่อนที่ขบวนบริวารอันขาดสติหน้าคุ้มจะฉีกร่างเจ้าเสียก่อน!!"',
                    },
                  ]);
                },
              },
              {
                label: 'คว้าปิ่นหยกแล้ววิ่งหนีออกจากคุ้มทันที!',
                action: () => {
                  this.adjustSanity(-15);
                  this.showToast('เสียงกรีดร้องก้องคุ้ม!! กล้องโดนแรงอาฆาตเสียสติ -15! รีบหลบหลังเสาหรือพุ่งไปวัดเชิงดอย!', true);
                },
              },
            ],
          },
        ]);
      }
    );
  }

  private interactMonk(): void {
    const f = this.state.flags;
    if (f.foundSlaveRing && f.foundJadeHairpin && !f.monkBlessedLanna) {
      this.runHorrorMiniGame(
        'incense_ritual',
        '🕯️ จุดธูปเทียนสืบชะตารับขันดอกข้าวตอกขอสูมา',
        'ตั้งจิตให้นิ่ง จุดธูปศักดิ์สิทธิ์ทั้ง 3 ดอกให้ติดมั่นคงเพื่อรับน้ำขมิ้นส้มปล่อยและขันดอกข้าวตอกล้านนา',
        () => {
          f.monkBlessedLanna = true;
          this.addItem('lanna_holy_water');
          this.addItem('khao_tok_flowers');
          this.addClue('bodhi_burial_site');
          this.adjustSanity(100);
          this.sound.playTempleBell();
          this.saveGame();
          this.startDialogue([
            {
              speaker: 'พระครูบา',
              role: 'เจ้าอาวาสวัดพระธาตุเชิงดอย',
              portrait: 'uncle',
              text: 'สาธุเน้อโยมหล้า... รอยเย็นบนข้อมือของโยมคือตราจองกรรมเก่า อันเกิดจากแรงพยาบาทแลคำมั่นรักของสองดวงจิต บ่มีมนต์ขับไล่ใดจักตัดขาดได้ นอกจากความเมตตาแลการคืนความชอบธรรมให้เขาทั้งคู่...',
            },
            {
              speaker: 'พระครูบา',
              role: 'เจ้าอาวาสวัดพระธาตุเชิงดอย',
              portrait: 'uncle',
              text: 'อาตมาปลุกเสก **น้ำขมิ้นส้มปล่อยกับขันดอกข้าวตอก** ฮื้อแล้ว จงนำไปวางแหวนกับปิ่นหยกเคียงคู่กั๋นที่ **เนินดินใต้ร่มโพธิ์** ด้านขวาหลังสองทุ่ม เพื่อขอสูมาและส่งขบวนเสลี่ยงสู่ภพภูมิอันสงบสุขเถิด',
            },
          ]);
        }
      );
      return;
    }

    this.adjustSanity(30);
    this.sound.playTempleBell();
    this.startDialogue([
      {
        speaker: 'พระครูบา',
        role: 'เจ้าอาวาสวัดพระธาตุเชิงดอย',
        portrait: 'uncle',
        text:
          f.foundSlaveRing && f.foundJadeHairpin
            ? 'นำแหวนและปิ่นหยกพร้อมขันดอกไปทำพิธีขอสูมาใต้ต้นโพธิ์ด้านขวาหลัง 20:00 น. เน้อโยม (+30 สติ)'
            : 'เจริญพรโยมหล้า เขตวัดพระธาตุเชิงดอยร่มเย็น ปลอดภัยจากขบวนอาถรรพ์ทั้งปวง (+30 สติ) มีสิ่งใดติดค้างในใจก็สนทนากับอาตมาได้เน้อ',
        choices: [
          {
            label: 'นมัสการถามครับหลวงพ่อ ขบวนเสลี่ยงผีสะพานแดงมีที่มาอย่างไรครับ?',
            action: () =>
              this.startDialogue([
                {
                  speaker: 'พระครูบา',
                  role: 'เจ้าอาวาสวัดพระธาตุเชิงดอย',
                  portrait: 'uncle',
                  text: 'โบราณว่าไว้เป็นดวงจิตเจ้านางบัวคำและบ่าวรับใช้ไอ้มิ่งผู้ถูกกีดกันรักจนต้องตายอย่างอยุติธรรม วิญญาณจึงวนเวียนตามหาของสำคัญสองสิ่ง คือ **แหวนเงินของไอ้มิ่งและปิ่นหยกของเจ้านาง** ที่ถูกแยกซ่อนไว้คนละที่นะโยม',
                },
              ]),
          },
          {
            label: 'ถ้าผมถูกวิญญาณตามล่า ต้องทำอย่างไรถึงจะพ้นภัยครับ?',
            action: () =>
              this.startDialogue([
                {
                  speaker: 'พระครูบา',
                  role: 'เจ้าอาวาสวัดพระธาตุเชิงดอย',
                  portrait: 'uncle',
                  text: 'หากจวนตัวให้หลบเข้าเขตวัดพระธาตุหรือซ่อนกายหลังเสา/ตอม่อเงียบๆ แล้วรีบตามหาแหวนเงินจากโคลนใต้สะพานแดงคูเมืองเก่าและปิ่นหยกจากคุ้มหลวงเก่ามามอบให้อาตมาปลุกเสกขันดอกขอสูมานะโยม',
                },
              ]),
          },
          {
            label: 'สาธุครับพระครูบา ผมขอตัวไปทำภารกิจต่อครับ',
          },
        ],
      },
    ]);
  }

  private interactWatAltar(): void {
    this.adjustSanity(30);
    this.sound.playTempleBell();
    this.showToast('ก้มกราบพระสิงห์วัดเชิงดอย จิตใจ๋สงบเย็นขึ้นมาก (+30 สติ)');
  }

  private interactBodhiMound(): void {
    const f = this.state.flags;
    if (!this.isNightTime()) {
      this.showToast('เนินดินใต้ต้นโพธิ์โบราณ — ต้องมาประกอบพิธีขอสูมาคืนของแทนใจช่วงหลัง 20:00 น.');
      return;
    }
    if (!f.monkBlessedLanna) {
      this.sound.playPalanquinDrum();
      this.adjustSanity(-15);
      this.showToast('ลมภูเขากรรโชกแรง! ต้องรวบรวมแหวนเงิน ปิ่นหยก และรับขันดอกข้าวตอกจากพระครูบาก่อน (-15 สติ)', true);
      return;
    }

    this.runHorrorMiniGame(
      'incense_ritual',
      '💐 พิธีขอสูมาวางแหวนเงิน & ปิ่นหยกใต้ต้นโพธิ์',
      'สี่บ่าวแบกเสลี่ยงไร้หัวเดินมาคุกเข่าล้อมต้นโพธิ์ไว้หมดแล้ว! ประคองสติจุดธูปทั้ง 3 ดอกฝ่าลมหนาวเพื่อปลดปล่อยวิญญาณ!',
      () => {
        f.pacifiedPalanquin = true;
        this.palanquinActive = false;
        this.chaseBanner.classList.add('hidden');
        this.sound.playClueChime();
        const isTrueEnd =
          f.snappedParadePhoto &&
          f.tunedCaretakerTape &&
          f.foundSlaveRing &&
          f.foundJadeHairpin &&
          f.monkBlessedLanna &&
          f.photoSala &&
          f.photoArch &&
          f.forgavePloy;
        const endType: EndingType = isTrueEnd ? 'true' : 'normal';
        this.saveGame();

        this.playCutscene('lanna_reunion', () => {
          this.startDialogue([
            {
              speaker: 'วิญญาณเจ้านางบัวคำ (ก้มประคองแหวนเงินเคียงปิ่นหยก)',
              role: 'ใต้ร่มโพธิ์วัดเชิงดอย',
              portrait: 'prim',
              text: '"ขอบใจ๋เจ้ามากเน้ออ้ายหล้า... นับจากร้อยปีอันหนาวเหน็บ บัดนี้ข้าและพี่มิ่งได้อยู่เคียงคู่กั๋นแหมกำแล้ว ขบวนเสลี่ยงจักบ่มารบกวนชาวเจียงใหม่แหมเลย..."',
            },
            {
              speaker: 'เสียงแผ่วเบาของบ่าวไอ้มิ่ง (ก่อนแสงทองโอบล้อมขบวน)',
              role: 'รุ่งสางเชิงดอยสุเทพ',
              portrait: 'uncle',
              text: '"...รอยจองตัวบนข้อมือของอ้ายและแม่หญิงคนนั้น ข้าขอปลดคืนให้ทั้งหมด... รักษาชีวิตไว้ทำหน้าที่ของคนเป็นหื้อดีเถิด"',
            },
            {
              speaker: 'กล้อง (มองหิ่งห้อยนับร้อยลอยขึ้นสู่ยอดพระธาตุดอยสุเทพ)',
              role: 'รุ่งสางแห่งเชียงใหม่',
              portrait: 'player',
              text: f.confrontedPloy
                ? f.forgavePloy
                  ? 'แสงแดดแรกจับยอดเจดีย์... รอยเย็นที่ข้อมือผมกับปี้พลอยสลายหายไปพร้อมกันหมดแล้ว... ลาก่อนนะครับ เจ้านางบัวคำ พี่มิ่ง'
                  : 'แสงแดดแรกจับยอดเจดีย์ รอยเย็นที่ข้อมือผมสลายไป... แต่ไม่รู้ป่านนี้ปี้พลอยจะเป็นอย่างไรบ้างหลังจากปฏิเสธเธอไว้ตรงศาลาธรรม...'
                : 'แสงแดดแรกจับยอดพระธาตุ รอยเย็นบนข้อมือผมจางหายไป... ลาก่อนนะครับ เจ้านางบัวคำ พี่มิ่ง',
              choices: [
                {
                  label: 'น้อมส่งดวงวิญญาณสู่สุคติ — ดูบทสรุป Chapter 5',
                  action: () => this.triggerEnding(endType),
                },
              ],
            },
          ]);
        });
      }
    );
  }

  private interactForestWaterfall(): void {
    this.adjustSanity(20);
    this.sound.playClueChime();
    if (!this.state.photos.includes('ภาพน้ำตกผาลาดกลางป่าดอยสุเทพ')) {
      this.state.photos.push('ภาพน้ำตกผาลาดกลางป่าดอยสุเทพ');
      this.saveGame();
    }
    this.showToast('🌊 น้ำตกผาลาดไหลเย็นชุ่มฉ่ำ ล้างหน้าเรียกสติ (+20 สติ & เก็บภาพน้ำตกกลางป่าแล้ว)');
  }

  private interactMountainPavilion(): void {
    this.adjustSanity(22);
    this.state.battery = Math.min(100, this.state.battery + 35);
    this.stamina = 100;
    this.updateExtraHud();
    this.saveGame();
    this.showToast('🛖 นั่งพักรับลมเย็นที่ศาลาป่าดอย (+22 สติ, กำลังวิ่ง 100%, ชาร์จแบตโซลาร์ +35%)');
  }

  private interactDoiViewpoint(): void {
    this.sound.playCameraShutter();
    this.adjustSanity(18);
    if (!this.state.photos.includes('ภาพทะเลหมอกและแสงไฟเชียงใหม่จากจุดชมวิวดอยสุเทพ')) {
      this.state.photos.push('ภาพทะเลหมอกและแสงไฟเชียงใหม่จากจุดชมวิวดอยสุเทพ');
      this.saveGame();
    }
    this.startDialogue([
      {
        speaker: 'กล้อง (มองแสงไฟเมืองเชียงใหม่ทอดยาวสุดสายตาเบื้องล่าง)',
        role: 'จุดชมวิวบนดอย (+168 ม.)',
        portrait: 'player',
        text: 'ขึ้นมาสูงขนาดนี้แล้ว... เห็นทั้งแสงโคมอ่างแก้วกับยอดพระธาตุข้างล่างเลย ลมภูเขาก็เย็นชื่นใจมาก! เดินลึกเข้าไปอีกหน่อยข้างหน้ามีซุ้มประตูหิน "วัดป่าผาธรรม" อยู่กลางป่าสนด้วย (+18 สติ)',
      },
    ]);
  }

  private interactWatPaMonk(): void {
    this.sound.playTempleBell();
    this.adjustSanity(45);
    if (!this.state.inventory.includes('lanna_holy_water')) {
      this.addItem('lanna_holy_water');
    }
    this.saveGame();
    this.startDialogue([
      {
        speaker: 'หลวงตาธุดงค์ (วัดป่าผาธรรม)',
        role: 'พระวิปัสสนากรรมฐานกลางดอย',
        portrait: 'uncle',
        text: 'เจริญพรโยมกล้อง... เดินขึ้นมาถึงวัดป่ากลางดอยได้นับว่ามีบุญสัมพันธ์ดีแท้ ด้านบนนี้เป็นเขตอภัยทานและป่าสงวน สัตว์ป่าและภูตผีเร่ร่อนมิอาจเข้ามากล้ำกรายได้ พักให้หายเหนื่อยแล้วจำไว้ว่า "ความเมตตาและการให้อภัย" คือสิ่งที่จะปลดปล่อยบ่วงเสลี่ยงข้างล่างนั้นได้ดีที่สุด (+45 สติ)',
        choices: [
          {
            label: 'ขอสนทนาธรรมเรื่องการปลดปล่อยวิญญาณเจ้านางบัวคำครับ',
            action: () => {
              this.adjustSanity(15);
              this.startDialogue([
                {
                  speaker: 'หลวงตาธุดงค์',
                  role: 'วัดป่าผาธรรม',
                  portrait: 'uncle',
                  text: 'วิญญาณที่ผูกอาฆาตด้วยความแค้น ย่อมคลายได้ด้วยของแทนใจและความจริงใจของคนเป็น จงนำแหวนและปิ่นหยกไปคืนให้ครบถ้วน (+15 สติ)',
                },
              ]);
            },
          },
          {
            label: 'กราบลาหลวงตาลงดอยครับ',
          },
        ],
      },
    ]);
  }

  private interactWatPaChedi(): void {
    this.sound.playTempleBell();
    this.adjustSanity(30);
    if (!this.state.photos.includes('ภาพธาตุเจดีย์หินมอสส์ วัดป่าผาธรรม')) {
      this.state.photos.push('ภาพธาตุเจดีย์หินมอสส์ วัดป่าผาธรรม');
      this.saveGame();
    }
    this.showToast('🛕 กราบพระธาตุเจดีย์หินกลางป่าและเดินจงกรมใต้ร่มไทร จิตใจสงบมั่นคง (+30 สติ)');
  }

  private triggerEnding(type: EndingType): void {
    this.state.flags.endingReached = type;
    this.paused = true;
    this.endingModalActive = true;
    this.saveGame();
    const f = this.state.flags;
    const map: Record<EndingType, { title: string; sub: string; body: string }> = {
      true: {
        title: 'Chapter 5 True Ending — ฟ้าสางไร้เงาเสลี่ยง',
        sub: 'เปิดโปงทุกความจริง + กู้ภาพถ่ายอาถรรพ์ + ปลดปล่อยเจ้านางบัวคำ ไอ้มิ่ง และพี่พลอย 100%',
        body: 'ภาพถ่ายเงาอ่างแก้ว รอยเล็บหลังเสาศาลาธรรม ยันต์ซุ้มประตูโขง ภาพเงาคุ้มหลวง เทปคำสารภาพตระกูลลุงหนาน แหวนเงินไอ้มิ่ง และปิ่นหยกเจ้านางถูกเชื่อมร้อยเข้าด้วยกันอย่างสมบูรณ์! กล้องให้อภัยพี่พลอยและร่วมปลดบ่วงกรรมจนตำนานสยองขวัญคืนเข้าพรรษาจบลงอย่างสงบสุขตลอดกาล',
      },
      normal: {
        title: 'Chapter 5 Normal Ending — รอดพ้นคืนเข้าพรรษา',
        sub: 'ถอนตราจองคนแบกที่ ๔ สำเร็จ แต่ยังมีปมบางส่วนที่ค้างคา',
        body: f.confrontedPloy && !f.forgavePloy
          ? 'กล้องคืนของแทนใจให้เจ้านางบัวคำและไอ้มิ่งสำเร็จจนเอาชีวิตรอดมาได้ แต่การทอดทิ้งพี่พลอยไว้กับความรู้สึกผิดทำให้ยังเหลือร่องรอยปริศนาบางจุด (ลองเก็บภาพถ่ายลี้ลับให้ครบ 5 จุดและเลือกอภัยให้พี่พลอยเพื่อปลดล็อก True Ending 100%)'
          : 'กล้องปลดปล่อยขบวนเสลี่ยงและรอดพ้นคำสาปคนแบกที่ 4 ได้อย่างหวุดหวิด ทว่ายังเก็บภาพถ่ายเบาะแสลี้ลับหรือคลี่ปมของรุ่นพี่พลอยไม่ครบถ้วน (ลองกด [C] ถ่ายศาลาธรรม ประตูโขง และคุ้มหลวงเพิ่มเติมเพื่อปลดล็อก True Ending 100%)',
      },
      bad: {
        title: 'Chapter 5 Bad Ending — คนแบกเสลี่ยงคนที่ ๔',
        sub: 'สติแตกกลางม่านหมอกสะพานแดงก่อนรุ่งสาง',
        body: 'เสียงกลองสะบัดชัยดังกลบเสียงหัวใจ ตราจองบนข้อมือเย็นเฉียบลงจนไร้ความรู้สึก... รุ่งเช้ามีเพียงกล้องถ่ายรูปตกอยู่ริมสะพานแดง ส่วนกล้องได้เดินตามขบวนโคมสีเลือดเข้าไปรับหน้าที่คนแบกคานเสลี่ยงแทนคนเก่าตลอดกาล...',
      },
    };
    const info = map[type];
    const rank = evaluateChapterRank({
      chapterId: 'ch5',
      endingType: type,
      cluesFound: this.state.clues.length,
      totalClues: Object.keys(CH5_CLUES).length,
      sanity: this.state.sanity,
    });
    this.openModal(
      info.title,
      `
      <h3 style="color:#f6d594;margin-top:0">${info.sub}</h3>
      <p>${info.body}</p>
      ${rank.summaryHtml}
      <div style="margin-top:14px;padding:10px;background:rgba(255,255,255,0.05);border-radius:4px;font-size:0.86rem;color:#9fa6b8">
        เบาะแสที่รวบรวมได้: <strong>${this.state.clues.length}/${Object.keys(CH5_CLUES).length}</strong> • วันที่: วันที่ ${this.state.day}
      </div>
      <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
        <button id="ch5-restart" class="secondary-btn">เล่น Chapter 5 ใหม่</button>
        <button id="ch5-menu" class="primary-btn">กลับหน้าแรกเลือกบท</button>
      </div>
      `
    );
    document.getElementById('ch5-restart')?.addEventListener('click', () => {
      this.endingModalActive = false;
      this.closeModal();
      this.paused = false;
      this.startNewGame();
    });
    document.getElementById('ch5-menu')?.addEventListener('click', () => {
      this.endingModalActive = false;
      this.closeModal();
      this.onExitToMenu();
    });
  }

  private computeNorthernWeather(minutes: number): WeatherType {
    const hr = (minutes % 1440) / 60;
    if (this.palanquinActive) return 'storm';
    if (hr >= 17.6 && hr < 19.3) return 'rain';
    if (hr >= 5.0 && hr < 8.5) return 'windy';
    if (hr >= 19.3 && hr < 23.0 && this.state.flags.witnessedParade) return 'rain';
    if (hr >= 23.0 || hr < 5.0) return 'windy';
    return 'clear';
  }

  private openSleepModal(): void {
    this.openModal(
      'หอพักนักศึกษา มช. ห้อง 108',
      `
      <p style="margin-top:0">เลือกเวลาตื่น ชาร์จแบตไฟฉาย 100% หรือเซฟเกม (สภาพอากาศ & แสงสว่างเปลี่ยนตามช่วงเวลา):</p>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">
        <button class="secondary-btn" data-slp="450">${iconLabel('sun', 'เช้าหมอกลงเชิงดอย (07:30)')}</button>
        <button class="secondary-btn" data-slp="750">${iconLabel('sun', 'กลางวันแดดใส (12:30)')}</button>
        <button class="secondary-btn" data-slp="1040">${iconLabel('sun', 'เย็นอาทิตย์อัสดง (17:20)')}</button>
        <button class="primary-btn" data-slp="1230">${iconLabel('moon', 'คืนเข้าพรรษา (20:30)')}</button>
        <button class="secondary-btn" id="ch5-save-now" style="grid-column:1 / -1">${iconLabel('save', 'บันทึกเกมตอนนี้')}</button>
      </div>
      `
    );
    this.modalBody.querySelectorAll<HTMLElement>('[data-slp]').forEach((el) => {
      el.addEventListener('click', () => {
        const m = Number(el.dataset.slp);
        if (m <= this.state.gameMinutes) this.state.day++;
        this.state.gameMinutes = m;
        this.state.weather = this.computeNorthernWeather(m);
        this.state.sanity = 100;
        this.state.battery = 100;
        this.stamina = 100;
        this.closeModal();
        this.updateHUD();
        this.saveGame();
        this.showToast('พักผ่อน & ชาร์จไฟฉายเต็ม 100% เรียบร้อย!');
      });
    });
    document.getElementById('ch5-save-now')?.addEventListener('click', () => this.saveGame(false));
  }

  private takePhoto(): void {
    if (this.modalOpen || this.activeDialogue.length > 0 || this.cutscene.isPlaying()) return;
    this.sound.playCameraShutter();
    const f = this.state.flags;

    if (this.currentRoom === 'koom_palace' && !f.photoKoom) {
      f.photoKoom = true;
      this.adjustSanity(8);
      if (!this.state.photos.includes('ภาพสะท้อนเจ้านางบัวคำข้างหิ้งเก๊าผี')) {
        this.state.photos.push('ภาพสะท้อนเจ้านางบัวคำข้างหิ้งเก๊าผี');
      }
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'กล้อง (ตาเบิกกว้างเมื่อดูพรีวิวบนจอกล้อง!)',
          role: 'ภายในคุ้มหลวงเจ้านาง',
          portrait: 'player',
          text: 'ในกล้องติดเงาผู้หญิงชุดแดงยืนก้มหน้าสะอื้นข้าง **หิ้งเก๊าผี** ชี้มือไปที่ **หีบผ้าซิ่นตีนจก** ปลายห้อง! แต่พอหันมองด้วยตาเปล่า... ตรงนั้นมีแค่ความว่างเปล่า!',
        },
      ]);
      return;
    }

    if (this.currentRoom === 'outside') {
      if (this.palanquinActive || (this.isNightTime() && Math.abs(this.state.x - 6) < 10)) {
        if (Math.abs(this.state.x - 6) < 10 && !f.tookDayPhotos) {
          f.tookDayPhotos = true;
          if (!this.state.photos.includes('ภาพสะพานแดงและดอยสุเทพยามเย็น')) {
            this.state.photos.push('ภาพสะพานแดงและดอยสุเทพยามเย็น');
          }
        }
        f.snappedParadePhoto = true;
        this.addClue('red_procession_photo');
        if (!this.state.photos.includes('ภาพถ่ายตราจอง — ขบวนเสลี่ยงไร้หัวสะพานแดง')) {
          this.state.photos.push('ภาพถ่ายตราจอง — ขบวนเสลี่ยงไร้หัวสะพานแดง');
        }
        this.updateHUD();
        this.saveGame();
        this.showToast('📷 แชะ!! ในรูปติดนิ้วชี้ของบ่าวไร้หัวตรงหน้าเลนส์ ("คนแบกคนที่ ๔ คือเจ้า!")', true);
        return;
      }

      if (Math.abs(this.state.x - -44) < 7.5 && !f.photoSala) {
        f.photoSala = true;
        this.addClue('photo_sala_clue');
        if (!this.state.photos.includes('ภาพรอยเล็บขูดหลังเสาศาลาธรรม (ต้นน้ำ 67)')) {
          this.state.photos.push('ภาพรอยเล็บขูดหลังเสาศาลาธรรม (ต้นน้ำ 67)');
        }
        this.updateHUD();
        this.saveGame();
        this.startDialogue([
          {
            speaker: 'กล้อง (ขนลุกซู่เมื่อซูมภาพเสาศาลาธรรม!)',
            role: 'ศาลาธรรม มช.',
            portrait: 'player',
            text: 'เฮ้ย!! ตาเปล่าเห็นแค่ปูนขาวเรียบๆ แต่ในรูปถ่ายกลับติดรอยเล็บขูดเปื้อนโคลนหลังเสา: **"ปี้พลอยอย่าทิ้งน้อง — ต้นน้ำ 67"**!! รีบเอาภาพนี้ไปถามความจริงจากปี้พลอยตรงหน้าศาลาเลย!!',
          },
        ]);
        return;
      }

      if (Math.abs(this.state.x - 70) < 7.5 && !f.photoArch) {
        f.photoArch = true;
        this.addClue('arch_seal_clue');
        if (!this.state.photos.includes('ภาพยันต์ชาดแดงบนซุ้มประตูโขงโบราณ')) {
          this.state.photos.push('ภาพยันต์ชาดแดงบนซุ้มประตูโขงโบราณ');
        }
        this.updateHUD();
        this.saveGame();
        this.showToast('📷 แชะ!! แฟลชกล้องเผยยันต์อักษรชาดโบราณซ่อนใต้ตะไคร่ซุ้มประตูโขง — ปลดล็อกเบาะแสลับ!');
        return;
      }

      if (Math.abs(this.state.x - 148) < 6.5) {
        this.interactForestWaterfall();
        return;
      }

      if (Math.abs(this.state.x - 168) < 7.5) {
        this.interactDoiViewpoint();
        return;
      }

      if (Math.abs(this.state.x - 202) < 6.5) {
        this.interactWatPaChedi();
        return;
      }

      if (Math.abs(this.state.x - 6) < 10 && !f.tookDayPhotos) {
        this.interactRedBridge();
        return;
      }
    }

    this.showToast('📷 แชะ! เก็บภาพบรรยากาศเชียงใหม่ (+จุดลี้ลับที่ถ่ายติดวิญญาณได้: ศาลาธรรม, สะพานแดง, ประตูโขง, คุ้มหลวง)');
  }

  private toggleBicycle(): void {
    if (this.currentRoom !== 'outside') return this.showToast('ปั่นจักรยานได้เฉพาะถนนข้างนอก');
    if (!this.state.inventory.includes('bicycle')) return;
    this.ridingBike = !this.ridingBike;
    this.sound.playBicycleBell();
    setTouchButtonIcon(this.touchBike, 'bike', undefined, this.ridingBike);
    this.renderInventory();
    this.showToast(this.ridingBike ? 'ปั่นจักรยานเลียบถนน มช.!' : 'จอดจักรยานแล้ว');
  }

  private toggleFlashlight(): void {
    this.sound.init();
    this.sound.playSwitchClick();
    if (!this.state.flashlightOn && this.state.battery <= 0) {
      return this.showToast('แบตไฟฉายหมด! ซื้อแบตที่กาดหมั้วหรือชาร์จที่ห้องพัก', true);
    }
    this.state.flashlightOn = !this.state.flashlightOn;
    this.btnFlashlight.classList.toggle('active', this.state.flashlightOn);
    this.touchFlashlight.classList.toggle('active', this.state.flashlightOn);
  }

  private useItem(id: string): void {
    const it = CH5_ITEMS[id];
    if (!it) return;
    this.sound.playUIClick();
    if (id === 'inhaler') {
      this.adjustSanity(35);
      this.removeItem('inhaler');
      return this.showToast('สูดยาดมพิมเสนล้านนา (+35 สติ)');
    }
    if (id === 'khao_soi') {
      this.adjustSanity(40);
      this.stamina = 100;
      this.removeItem('khao_soi');
      return this.showToast('กินข้าวซอยไก่ร้อนๆ อร่อยอิ่มใจ (+40 สติ & กำลังวิ่ง 100%)');
    }
    if (id === 'sai_oua') {
      this.adjustSanity(30);
      this.stamina = 100;
      this.removeItem('sai_oua');
      return this.showToast('กินไส้อั่วสมุนไพร (+30 สติ & กำลังวิ่ง 100%)');
    }
    if (id === 'lanna_holy_water') {
      this.adjustSanity(50);
      return this.showToast('พรมน้ำขมิ้นส้มปล่อยเสกพระครูบา (+50 สติ)');
    }
    if (id === 'battery_cell') {
      this.state.battery = Math.min(100, this.state.battery + 85);
      this.removeItem('battery_cell');
      this.updateExtraHud();
      return this.showToast('ชาร์จไฟฉาย +85% แล้ว!');
    }
    if (id === 'bicycle') return this.toggleBicycle();
    if (id === 'camera_phone') return this.takePhoto();
    if (id === 'reel_tape') return this.playReelTape();
    this.showToast(`${it.name} — ${it.description}`);
  }

  private isNightTime(): boolean {
    const h = (this.state.gameMinutes % 1440) / 60;
    return h >= 19.2 || h < 5.5;
  }

  private addItem(id: string): void {
    if (!this.state.inventory.includes(id)) {
      this.state.inventory.push(id);
      this.sound.playPickup();
      this.renderInventory();
      if (id === 'bicycle') this.touchBike.classList.remove('hidden');
      this.showToast(`เก็บไอเทม: ${CH5_ITEMS[id]?.name}`);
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
      this.showToast(`เบาะแสใหม่: ${CH5_CLUES[id].title}`);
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
        const it = CH5_ITEMS[id];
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
          u = drawCh5ItemIconDataUrl(id);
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

  private getNearestInteractable(): Ch5Interactable | null {
    let best: Ch5Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.interactables) {
      if ((it.room ?? 'outside') !== this.currentRoom) continue;
      if (it.id === 'ch5_bike' && this.state.inventory.includes('bicycle')) continue;
      const d = Math.abs(this.state.x - it.x);
      if (d <= (it.range ?? 2.2) && d < bestD) {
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

  private getNavigationGuide(): { text: string; direction: string } {
    const f = this.state.flags;
    let tx = -84;
    let tRoom: Ch5RoomId = 'outside';
    let text = 'เดินชมกาดหมั้ว & คุยกับพี่พลอย';
    if (!f.talkedKadIntro) { tx = -84; text = 'แวะถามข่าวลือที่กาดหมั้วคัวแลง (-84 ม.)'; }
    else if (!f.talkedPloyIntro) { tx = -60; text = 'คุยกับปี้พลอยเรื่องงานถ่ายภาพหน้าศาลาธรรม (-60 ม.)'; }
    else if (!f.tookDayPhotos && !f.witnessedParade) { tx = 6; text = 'ถ่ายภาพสะพานแดงอ่างแก้ว (+6 ม.) [E / C]'; }
    else if (!f.developedDarkroomFilm) { tRoom = 'darkroom'; tx = 2.0; text = 'นำฟิล์มไปล้างขยายในห้องมืดวิจิตรศิลป์ (-33 ม.)'; }
    else if (!f.photoSala) { tx = -44; text = 'กด [C] ถ่ายตรวจเสาศาลาธรรมตามที่เห็นในภาพล้างฟิล์ม (-44 ม.)'; }
    else if (!f.confrontedPloy) { tx = -60; text = 'นำภาพล้างฟิล์มและรอยเล็บไปคาดคั้นความจริงจากปี้พลอย (-60 ม.)'; }
    else if (!this.isNightTime() && !f.witnessedParade) { tRoom = 'dorm_room'; tx = 2.2; text = 'กลับหอพัก 108 เตรียมตัวรอเวลาคืนเข้าพรรษา (20:30)'; }
    else if (!f.witnessedParade) { tx = 6; text = 'เผชิญหน้าขบวนเสลี่ยงคืนเข้าพรรษาที่สะพานแดง (+6 ม.)'; }
    else if (!f.unlockedMuseumCabinet) { tRoom = 'lanna_museum'; tx = 2.2; text = 'แอบไขตู้ประวัติศาสตร์ในหอจดหมายเหตุ (+46 ม.)'; }
    else if (!f.tunedCaretakerTape) { tx = this.state.x; tRoom = this.currentRoom; text = 'กดเปิดฟัง "เทปลับปู่หนานปี 2528" ในกระเป๋าไอเทม'; }
    else if (!f.photoArch) { tx = 70; text = 'ส่องไฟและกด [C] ถ่ายซุ้มประตูโขงหายันต์สะกด (+70 ม.)'; }
    else if (!f.foundSlaveRing) { tx = 6; text = 'งมโคลนใต้ตอม่อสะพานแดงคูเมืองเก่า (+6 ม.)'; }
    else if (!f.gotNanKoomKey) { tx = 38; text = 'เอาความจริงในเทปไปบีบขอกุญแจคุ้มจากลุงหนาน (+38 ม.)'; }
    else if (!f.foundJadeHairpin) { tRoom = 'koom_palace'; tx = 2.8; text = 'ไขเข้าคุ้มหลวงเจ้านาง (+94 ม.) ค้นหีบผ้าซิ่น'; }
    else if (!f.monkBlessedLanna) { tx = 117; text = 'นำของแทนใจทั้งสองไปกราบพระครูบาวัดเชิงดอย (+117 ม.)'; }
    else { tx = 128; text = 'ทำพิธีขอสูมาใต้ร่มโพธิ์ด้านขวา (+128 ม.) หลัง 20:00 น.'; }

    const doorX: Record<Ch5RoomId, number> = {
      outside: tx,
      dorm_room: -104,
      darkroom: -33,
      lanna_museum: 46,
      koom_palace: 94,
      wat_chedi: 113.2,
    };
    const targetOutsideX = doorX[tRoom];
    const dir =
      this.currentRoom !== tRoom
        ? this.currentRoom !== 'outside'
          ? '◀ เดินซ้ายออกจากห้อง'
          : Math.abs(targetOutsideX - this.state.x) <= 2.2
            ? 'ถึงทางเข้าแล้ว — กด [E]'
            : targetOutsideX < this.state.x
              ? `◀ ไปทางซ้าย (${Math.round(this.state.x - targetOutsideX)} ม.)`
              : `▶ ไปทางขวา (${Math.round(targetOutsideX - this.state.x)} ม.)`
        : Math.abs(tx - this.state.x) <= 2.0
          ? 'อยู่ใกล้เป้าหมายแล้ว — กด [E]'
          : tx < this.state.x
            ? `◀ ซ้าย (${Math.round(this.state.x - tx)} ม.)`
            : `▶ ขวา (${Math.round(tx - this.state.x)} ม.)`;
    if (isDetectiveModeEnabled()) {
      return {
        text: text.replace(/\s*\([+-]?\d+\s*ม\.\)/g, ''),
        direction: 'โหมดสืบสวนสมจริง — ใช้สมุดบันทึก [N] และเบาะแสจากคำบอกเล่า',
      };
    }
    return { text, direction: dir };
  }

  private updateHUD(): void {
    const tm = Math.floor(this.state.gameMinutes) % 1440;
    this.hudClock.textContent = `${String(Math.floor(tm / 60)).padStart(2, '0')}:${String(tm % 60).padStart(2, '0')}`;
    const period = this.world.getTimePeriod(this.state.gameMinutes);
    const pMap: Record<TimePeriod, string> = { dawn: 'รุ่งสาง', morning: 'เช้า', noon: 'กลางวัน', evening: 'เย็น', night: 'เข้าพรรษากลางคืน' };
    this.hudPeriod.textContent = pMap[period];
    const wMap: Record<WeatherType, string> = {
      clear: 'ฟ้าใสเชียงใหม่',
      windy: 'หมอก & ลมหนาวเชิงดอย',
      rain: 'ฝนโปรยเข้าพรรษา',
      storm: 'พายุฝนคืนเสลี่ยง',
    };
    this.hudWeather.textContent = wMap[this.state.weather] ?? 'ลมหนาวเมืองเหนือ';
    this.hudLocation.textContent = CH5_ZONE_NAMES(this.state.x, this.currentRoom);
    this.hudSanityVal.textContent = `${this.state.sanity}%`;
    this.hudSanityFill.style.width = `${this.state.sanity}%`;
    this.hudSanityFill.style.background = this.state.sanity > 60 ? '#679c77' : this.state.sanity > 30 ? '#c99746' : '#b83b3b';
    this.sanityOverlay.classList.toggle('low-sanity', this.state.sanity <= 55 && this.state.sanity > 25);
    this.sanityOverlay.classList.toggle('critical-sanity', this.state.sanity <= 25);

    const g = this.getNavigationGuide();
    this.hudQuest.textContent = `ภารกิจ: ${g.text}`;
    this.hudNav.textContent = g.direction;
    this.updateExtraHud();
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

  private startDialogue(lines: DialogueLine[]): void {
    this.activeDialogue = lines;
    this.dialogueIndex = 0;
    this.dialogueBox.classList.remove('hidden');
    this.renderDialogueLine();
  }

  private renderDialogueLine(): void {
    const line = this.activeDialogue[this.dialogueIndex];
    if (!line) return;
    const speaker = formatDialectText(line.speaker, 'lanna');
    const role = formatDialectText(line.role, 'lanna');
    const text = formatDialectText(line.text, 'lanna');
    this.dialogueSpeaker.textContent = speaker;
    this.dialogueRole.textContent = role;
    this.dialogueText.textContent = text;
    speakDialogueLine(line.speaker, line.role, text, line.portrait, this.sound.isMuted(), line.text);

    const ctx = this.dialoguePortrait.getContext('2d')!;
    ctx.clearRect(0, 0, 96, 96);
    const kindMap: Record<DialogueLine['portrait'], Ch5CharacterKind> = {
      player: 'nuea',
      vendor: 'mae_ka_kad',
      uncle: line.speaker.includes('พระครูบา') ? 'monk_lanna' : 'nan_guard',
      tom: 'nan_guard',
      worker: 'nan_guard',
      prim: line.speaker.includes('เจ้านาง') ? 'jao_nang' : 'senior_ploy',
      narrator: 'palanquin_ghost',
    };
    const sp = drawCh5CharacterCanvas(kindMap[line.portrait], 0);
    // Frame expressive upper-body bust inside 96x96 portrait without vertical squash
    ctx.drawImage(sp, 0, 0, sp.width, Math.round(sp.width * 1.05), 0, 0, 96, 96);

    this.dialogueChoices.innerHTML = '';
    if (line.choices && line.choices.length > 0) {
      this.dialogueContinue.classList.add('hidden');
      line.choices.forEach((ch) => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn';
        btn.textContent = `> ${formatDialectText(ch.label, 'lanna')}`;
        btn.addEventListener('click', () => {
          this.sound.playUIClick();
          this.activeDialogue = [];
          this.dialogueBox.classList.add('hidden');
          stopVoiceActing();
          ch.action?.();
        });
        this.dialogueChoices.appendChild(btn);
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
      'ตำนานและข้อปฏิบัติคืนเข้าพรรษา (ภาคเหนือ)',
      CH5_RULES.map(
        (r) =>
          `<div class="rule-card"><div class="rule-title">${r.number} ${formatDialectText(r.title, 'lanna')}</div><div>${formatDialectText(r.desc, 'lanna')}</div></div>`
      ).join('')
    );
  }

  private openNotebookModal(): void {
    this.sound.playUIClick();
    const list =
      this.state.clues.length === 0
        ? '<p style="color:#9fa6b8">ยังไม่มีเบาะแส</p>'
        : this.state.clues
          .map(
            (id) =>
              `<div class="clue-item"><div class="clue-title">${formatDialectText(CH5_CLUES[id].title, 'lanna')}</div><div>${formatDialectText(CH5_CLUES[id].detail, 'lanna')}</div></div>`
          )
          .join('');
    this.openModal(`สมุดสืบคืนเข้าพรรษา (${this.state.clues.length}/${Object.keys(CH5_CLUES).length})`, list);
  }

  private openMapModal(): void {
    this.sound.playUIClick();
    this.openModal(
      'แผนผังเมืองเชียงใหม่ ดอยสุเทพ & วัดป่า (๓๒๔ ม.)',
      `
      <div class="map-floor"><strong>หอพัก มช. (-104) & กาดหมั้วคัวแลง (-84) & ท่ารถแดง (-70)</strong></div>
      <div class="map-floor"><strong>ศาลาธรรม (-44) — จุดหลบภัยศักดิ์สิทธิ์ & พี่พลอย (-60)</strong></div>
      <div class="map-floor"><strong>อ่างแก้ว & สะพานแดง (+6) — เส้นทางขบวนผีเสลี่ยงไร้หัวหลัง 19:30 น.</strong></div>
      <div class="map-floor"><strong>ลุงหนาน (+38) • หอจดหมายเหตุล้านนา (+46) • ประตูโขง (+70)</strong></div>
      <div class="map-floor"><strong>คุ้มหลวงเจ้านาง (+94) • วัดเชิงดอย (+117) • ต้นโพธิ์ (+128)</strong></div>
      <div class="map-floor"><strong>${iconLabel('water', 'ทางเดินขึ้นเขาดอยสุเทพ: น้ำตกผาลาด (+148) • ศาลาป่าดอย (+154) • จุดชมวิวดอย (+168)')}</strong></div>
      <div class="map-floor"><strong>${iconLabel('flame', 'เขตอภัยทานยอดดอย: วัดป่าผาธรรม (+180..+194) • ธาตุเจดีย์หินกลางป่า (+202)')}</strong></div>
      `
    );
  }

  private showToast(msg: string, horror = false): void {
    showSharedToast(this.toastContainer, formatDialectText(msg, 'lanna'), horror, 4200);
  }

  private setPalanquinChaseBanner(): void {
    const label = this.chaseBanner.querySelector('span:last-child');
    if (label) {
      label.textContent = formatDialectText(
        'ขบวนเสลี่ยงผีแดงกำลังผ่านมา! ฮีบหลบหลังเสาศาลาธรรม / ตอม่อสะพาน แล้วกด [E] กลั้นหายใจ!',
        'lanna'
      );
    }
  }

  private playCutscene(id: Parameters<CutscenePlayer['play']>[0], cb: () => void): void {
    this.cutscene.play(id, cb);
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (this.paused) return;

    const canMove = !this.modalOpen && this.activeDialogue.length === 0 && !this.cutscene.isPlaying();
    let mx = 0;
    if (canMove) {
      if (this.codes.has('KeyA') || this.codes.has('ArrowLeft') || this.touchMoveDir === -1) mx -= 1;
      if (this.codes.has('KeyD') || this.codes.has('ArrowRight') || this.touchMoveDir === 1) mx += 1;
    }

    const moving = mx !== 0;
    const wantSprint = moving && !this.ridingBike && (this.codes.has('ShiftLeft') || this.codes.has('ShiftRight') || this.isSprintingTouch) && this.stamina > 2;
    if (wantSprint) this.stamina = Math.max(0, this.stamina - 22 * dt);
    else this.stamina = Math.min(100, this.stamina + 16 * dt);

    if (moving) {
      this.facing = mx > 0 ? 1 : -1;
      const spd = this.ridingBike ? 10.6 : wantSprint ? 7.4 : 4.9;
      const minX = this.currentRoom === 'outside' ? CH5_MIN_X + 1.5 : -6.2;
      const maxX = this.currentRoom === 'outside' ? CH5_MAX_X - 1.5 : 5.8;
      this.state.x = Math.max(minX, Math.min(maxX, this.state.x + mx * spd * dt));
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = this.ridingBike ? 0.35 : 0.36;
        if (!this.ridingBike) this.sound.playFootstep('concrete');
      }
    }

    if (canMove) {
      const prevMin = Math.floor(this.state.gameMinutes);
      this.state.gameMinutes = (this.state.gameMinutes + dt * 2.2) % 1440;
      const curMin = Math.floor(this.state.gameMinutes);
      const nextWeather = this.computeNorthernWeather(this.state.gameMinutes);
      if (nextWeather !== this.state.weather) {
        this.state.weather = nextWeather;
        this.updateHUD();
      } else if (curMin !== prevMin) {
        this.updateHUD();
      }
      if (this.state.flashlightOn) {
        this.state.battery = Math.max(0, this.state.battery - dt * 1.4);
        if (this.state.battery <= 0) this.state.flashlightOn = false;
      }

      // Red Palanquin patrol at night after witnessing parade
      if (this.palanquinCooldown > 0) this.palanquinCooldown -= dt;
      if (
        this.state.flags.witnessedParade &&
        !this.state.flags.pacifiedPalanquin &&
        this.isNightTime() &&
        !this.palanquinActive &&
        this.palanquinCooldown <= 0 &&
        this.currentRoom === 'outside' &&
        this.state.x > -24 &&
        this.state.x < 105 &&
        Math.random() < 0.08 * dt
      ) {
        this.palanquinActive = true;
        this.palanquinX = this.state.x > 40 ? -10 : 72;
        this.palanquinDir = this.state.x > this.palanquinX ? 1 : -1;
        this.setPalanquinChaseBanner();
        this.chaseBanner.classList.remove('hidden');
        this.sound.playPalanquinDrum();
        this.showToast('เสียงกลองสะบัดชัยดังขึ้น! ขบวนเสลี่ยงแดงกำลังเดินผ่านมา รีบหาจุดกำบังและกลั้นหายใจ!', true);
      }

      if (this.palanquinActive && this.currentRoom === 'outside') {
        this.palanquinX += this.palanquinDir * 3.4 * dt;
        if (this.palanquinX < -35) this.palanquinDir = 1;
        else if (this.palanquinX > 105) this.palanquinDir = -1;
        this.drumTimer -= dt;
        if (this.drumTimer <= 0) {
          this.drumTimer = 2.6;
          this.sound.playPalanquinDrum();
        }
        if (Math.abs(this.palanquinX - this.state.x) < 2.2) {
          this.adjustSanity(-16 * dt);
          if (this.drumTimer > 2.35) {
            this.showToast('ไอเย็นจากขบวนเสลี่ยงแดงแผ่ซ่าน! รีบหลบหลังเสา/สะพานแล้วกด [E]!', true);
          }
        }
      }
    }

    if (this.currentRoom === 'outside' && this.state.x >= 178 && this.palanquinActive) {
      this.palanquinActive = false;
      this.palanquinCooldown = 16;
      this.chaseBanner.classList.add('hidden');
      this.showToast('เข้าสู่เขตอภัยทานวัดป่าผาธรรมแล้ว — ไอร้ายจากขบวนเสลี่ยงไม่อาจตามขึ้นมาได้!');
    }

    const period = this.world.getTimePeriod(this.state.gameMinutes);
    this.sound.setGhostSpatialPan(this.palanquinActive ? this.palanquinX : null, this.state.x);
    this.sound.updateAmbience(dt, this.state.weather, period, this.state.sanity, 0, this.palanquinActive, false);
    this.sound.updateLannaMusic(
      dt,
      period,
      this.currentRoom === 'wat_chedi' || (this.currentRoom === 'outside' && this.state.x >= 178),
      this.currentRoom === 'darkroom',
      this.palanquinActive
    );
    this.sound.updateLannaAmbience(
      dt,
      period,
      this.currentRoom === 'outside',
      Math.abs(this.state.x - 42) < 18
    );

    this.world.update(
      dt,
      this.state.x,
      this.facing,
      moving,
      this.state.flashlightOn,
      this.state.gameMinutes,
      this.state.weather,
      this.currentRoom,
      this.palanquinActive,
      this.palanquinX,
      Boolean(this.state.flags.monkBlessedLanna && !this.state.flags.pacifiedPalanquin && this.isNightTime()),
      this.state.inventory.includes('bicycle'),
      this.ridingBike
    );

    const near = canMove ? this.getNearestInteractable() : null;
    if (near) {
      this.interactPrompt.classList.remove('hidden');
      this.interactLabel.textContent = near.getLabel ? near.getLabel() : (near.label ?? 'สำรวจ');
    } else {
      this.interactPrompt.classList.add('hidden');
    }

    this.hudExtraTimer += dt;
    if (this.hudExtraTimer >= 0.4) {
      this.hudExtraTimer = 0;
      this.updateHUD();
    }

    this.autoSaveTimer -= dt;
    if (this.autoSaveTimer <= 0) {
      this.autoSaveTimer = 6;
      this.saveGame();
    }
  }

  public destroy(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.miniGameCleanup?.();
    this.cutscene.stop();
    stopVoiceActing();
    this.sound.stopChapterAudio();
    this.ac.abort();
    this.world.destroy();
  }
}
