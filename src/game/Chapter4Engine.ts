import { Ch4CharacterKind, drawCh4CharacterCanvas, drawCh4ItemIconDataUrl } from '../art/Chapter4Sprites';
import { SoundEngine } from '../audio/SoundEngine';
import { speakDialogueLine, stopVoiceActing } from '../audio/VoiceActor';
import { CH4_CLUES, CH4_ITEMS, CH4_RULES, CH4_ZONE_NAMES } from '../data/chapter4Data';
import { DialogueLine, EndingType, FloorIndex, TimePeriod, WeatherType } from '../types';
import { CutscenePlayer, IsaanCutsceneId } from '../ui/CutscenePlayer';
import { clearDialogueHistory } from '../ui/DialogueEnhancer';
import { hudStat, iconLabel, setTouchButtonIcon } from '../ui/HudIcons';
import { adjustNpcRelation, evaluateChapterRank, resetChapterRelations } from './NpcTrustSystem';
import { AyutthayaMiniGameKind, launchAyutthayaMiniGame } from '../ui/AyutthayaMiniGames';
import { HorrorMiniGameKind, runHorrorMiniGameSession } from '../ui/HorrorMiniGames';
import { renderSharedInventoryBar } from '../ui/InventoryBar';
import { bindCameraZoomControls } from '../ui/mobileZoom';
import { isDetectiveModeEnabled, showSharedToast } from './SharedGameUtils';
import { CH4_ROOM_META, Ch4RoomId } from '../world/AyutthayaInteriorRooms';
import { AyutthayaMood, AyutthayaWorld, CH4_MAX_X, CH4_MIN_X } from '../world/AyutthayaWorld';

const CH4_SAVE_KEY = 'reuan_chan_ch4_save_v1';
const PIER_XS = [-168, -128, -84, -36, 18, 72, 134, 178];

interface Ch4Flags {
  act: 1 | 2 | 3 | 4;
  talkedSmithIntro: boolean;
  practicedSword: boolean;
  talkedPhudsornIntro: boolean;
  inspectedSampan: boolean;
  talkedKhunRamIntro: boolean;
  talkedMonkIntro: boolean;
  plagueOutbreakStarted: boolean;
  plagueWaveCleared: boolean;
  riotStarted: boolean;
  sueaKhamDefeated: boolean;
  endingReached: EndingType | null;
  inspectedInfirmaryManifest?: boolean;
  confrontedPhrayaWichai?: boolean;
}

interface Ch4SaveState {
  gameMinutes: number;
  day: number;
  weather: WeatherType;
  x: number;
  hp: number;
  sanity: number;
  stamina: number;
  arrows: number;
  torchOn: boolean;
  isRowing: boolean;
  isRidingHorse?: boolean;
  inventory: string[];
  clues: string[];
  rescuedIds: string[];
  deadIds: string[];
  extinguishedFireIds: string[];
  flags: Ch4Flags;
}

const DEFAULT_CH4_FLAGS = (): Ch4Flags => ({
  act: 1,
  talkedSmithIntro: false,
  practicedSword: false,
  talkedPhudsornIntro: false,
  inspectedSampan: false,
  talkedKhunRamIntro: false,
  talkedMonkIntro: false,
  plagueOutbreakStarted: false,
  plagueWaveCleared: false,
  riotStarted: false,
  sueaKhamDefeated: false,
  endingReached: null,
  inspectedInfirmaryManifest: false,
});

export class Chapter4Engine {
  private world: AyutthayaWorld;
  private sound: SoundEngine;
  private cutscene = new CutscenePlayer();
  private onExitToMenu: () => void;

  private state: Ch4SaveState;
  private ac = new AbortController();
  private running = false;
  private rafId = 0;
  private lastTime = 0;

  private codes = new Set<string>();
  private touchMoveDir = 0;
  private isSprintingTouch = false;
  private playerFacing: 1 | -1 = 1;
  private swordCd = 0;
  private bowCd = 0;
  private swordComboStep = 0;
  private comboWindowTimer = 0;
  private parryWindowTimer = 0;
  private parryCd = 0;
  private hitstopTimer = 0;
  private bleedingTimer = 0;
  private bladeBuffTimer = 0;
  private dmgVignetteTimer = 0;
  private dmgVignetteEl: HTMLElement | null = null;
  private miniGameCleanup: (() => void) | null = null;
  private enemyAtkClock = 0;
  private arrowRegenTimer = 0;
  private pretaSoundTimer = 10;
  private currentRoom: Ch4RoomId = 'outside';
  private outsideReturnX = -84;
  private roomBonusClaimed = new Set<string>();

  private activeDialogue: DialogueLine[] = [];
  private currentLineIdx = 0;
  private modalOpen = false;

  private hudTop = document.getElementById('hud-top')!;
  private hudClock = document.getElementById('hud-clock')!;
  private hudPeriod = document.getElementById('hud-period')!;
  private hudWeather = document.getElementById('hud-weather')!;
  private hudLocation = document.getElementById('hud-location')!;
  private hudExtra = document.getElementById('hud-extra');
  private hudSanityVal = document.getElementById('hud-sanity-val')!;
  private hudSanityFill = document.getElementById('hud-sanity-fill')!;
  private hudQuest = document.getElementById('hud-quest')!;
  private hudNav = document.getElementById('hud-nav')!;
  private invBar = document.getElementById('inventory-bar')!;
  private chaseBanner = document.getElementById('chase-banner')!;
  private mobileControls = document.getElementById('mobile-controls')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private interactLabel = document.getElementById('interact-label')!;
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
  private touchFlashlight = document.getElementById('touch-flashlight')!;
  private touchBike = document.getElementById('touch-bike')!;
  private touchSprint = document.getElementById('touch-sprint');
  private touchShoot = document.getElementById('touch-shoot');
  private touchBow = document.getElementById('touch-bow');
  private touchPhoto = document.getElementById('touch-photo');

  constructor(canvas: HTMLCanvasElement, sound: SoundEngine, onExitToMenu: () => void) {
    this.world = new AyutthayaWorld(canvas);
    this.sound = sound;
    this.onExitToMenu = onExitToMenu;
    this.state = this.createNewState();
    this.bindInputs();
  }

  private createNewState(): Ch4SaveState {
    return {
      gameMinutes: 8 * 60 + 45,
      day: 1,
      weather: 'clear',
      x: -84,
      hp: 100,
      sanity: 100,
      stamina: 100,
      arrows: 12,
      torchOn: false,
      isRowing: false,
      isRidingHorse: false,
      inventory: ['resin_torch'],
      clues: [],
      rescuedIds: [],
      deadIds: [],
      extinguishedFireIds: [],
      flags: DEFAULT_CH4_FLAGS(),
    };
  }

  public startNewGame(): void {
    resetChapterRelations('ch4');
    clearDialogueHistory();
    this.sound.init();
    this.sound.playUIClick();
    this.state = this.createNewState();
    this.currentRoom = 'outside';
    this.roomBonusClaimed.clear();
    this.world.clearDynamicActors();
    this.saveGame();
    this.beginPlay();
    this.playCutscene('ayutthaya_life', () => {
      this.startDialogue([
        {
          speaker: 'มั่น (กรุงศรีอยุธยา — ยามสงบสุข)',
          role: 'ศิษย์ช่างตีดาบหลวง',
          portrait: 'player',
          text: 'แดดยามเช้าเหนือกรุงอโยธยาช่างงดงามนัก ลุงสินเรียกให้ไปรับดาบเหล็กน้ำพี้กับหน้าไม้ที่โรงตีเหล็กด้านขวา ก่อนล่องเรือไปตรวจสินค้าที่ตลาดท่าเรือ... วันนี้ช่างดูสงบสุขเหลือเกิน',
        },
      ]);
    });
  }

  public continueGame(): void {
    this.sound.init();
    this.sound.playUIClick();
    try {
      const raw = localStorage.getItem(CH4_SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Ch4SaveState;
        this.state = {
          ...this.createNewState(),
          ...parsed,
          flags: { ...DEFAULT_CH4_FLAGS(), ...(parsed.flags || {}) },
        };
      }
    } catch {
      this.state = this.createNewState();
    }
    this.currentRoom = 'outside';
    this.roomBonusClaimed.clear();
    this.rebuildPhaseActorsFromSave();
    this.beginPlay();
    this.showToast('โหลดบทที่ ๔: ผีห่าอโยธยา เรียบร้อย');
  }

  private rebuildPhaseActorsFromSave(): void {
    this.world.clearDynamicActors();
    const f = this.state.flags;
    this.world.getFireViews().forEach((fv) => {
      fv.active = f.act >= 3 && !this.state.extinguishedFireIds.includes(fv.id);
      fv.extinguished = this.state.extinguishedFireIds.includes(fv.id);
    });
    if (f.act === 2) {
      this.spawnAct2Actors();
    } else if (f.act === 3) {
      this.spawnAct3Actors();
    } else if (f.act === 4) {
      this.spawnAct4Actors();
    }
  }

  private playCutscene(id: IsaanCutsceneId, after?: () => void): void {
    this.codes.clear();
    this.touchMoveDir = 0;
    this.cutscene.play(id, after);
  }

  private beginPlay(): void {
    document.getElementById('title-screen')?.classList.add('hidden');
    this.hudTop.classList.remove('hidden');
    this.hudExtra?.classList.remove('hidden');
    this.invBar.classList.remove('hidden');
    document.getElementById('touch-up')?.classList.add('hidden');
    document.getElementById('touch-down')?.classList.add('hidden');
    document.getElementById('touch-photo')?.classList.add('hidden');

    const muted = this.sound.isMuted();
    const sSpan = this.btnSound.querySelector('span');
    if (sSpan) sSpan.textContent = muted ? 'เสียง: ปิด' : 'เสียง: เปิด';
    this.btnSound.classList.toggle('muted', muted);

    const fSpan = this.btnFlashlight.querySelector('span');
    if (fSpan) fSpan.textContent = this.state.torchOn ? 'คบไฟ: เปิด' : 'คบไฟ';

    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
    this.mobileControls.classList.toggle('hidden', !isTouch);
    this.touchFlashlight.classList.toggle('hidden', !isTouch);
    setTouchButtonIcon(this.touchFlashlight, 'torch', undefined, this.state.torchOn);
    this.touchBike.classList.toggle('hidden', !isTouch);
    setTouchButtonIcon(this.touchBike, 'boat', 'เรือ', this.state.isRowing);
    this.touchSprint?.classList.toggle('hidden', !isTouch);
    setTouchButtonIcon(this.touchSprint, 'sprint', 'วิ่ง', this.isSprintingTouch);
    if (this.touchShoot) {
      this.touchShoot.classList.toggle('hidden', !isTouch);
      setTouchButtonIcon(this.touchShoot, 'shotgun', 'ฟันดาบ');
    }
    if (this.touchBow) {
      this.touchBow.classList.toggle('hidden', !isTouch);
      setTouchButtonIcon(this.touchBow, 'bow', 'ธนู');
    }
    if (this.touchPhoto) {
      this.touchPhoto.classList.toggle('hidden', !isTouch);
      setTouchButtonIcon(this.touchPhoto, 'shield', 'ปัด');
    }
    if (!this.dmgVignetteEl) {
      const vig = document.createElement('div');
      vig.className = 'ch4-dmg-vignette';
      document.body.appendChild(vig);
      this.dmgVignetteEl = vig;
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
    this.touchBike.classList.add('hidden');
    this.touchFlashlight.classList.add('hidden');
    this.touchSprint?.classList.add('hidden');
    if (this.touchShoot) {
      this.touchShoot.classList.add('hidden');
      this.touchShoot.textContent = 'ยิงปืน!';
    }
    if (this.touchBow) this.touchBow.classList.add('hidden');
    if (this.touchPhoto) {
      this.touchPhoto.classList.add('hidden');
      setTouchButtonIcon(this.touchPhoto, 'camera');
    }
    this.miniGameCleanup?.();
    this.miniGameCleanup = null;
    this.dmgVignetteEl?.remove();
    this.dmgVignetteEl = null;
    const fSpan = this.btnFlashlight.querySelector('span');
    if (fSpan) fSpan.textContent = 'ไฟฉาย';
    this.hudExtra?.classList.add('hidden');
    this.interactPrompt.classList.add('hidden');
    this.dialogueBox.classList.add('hidden');
    this.modalBackdrop.classList.add('hidden');
    this.world.dispose();
  }

  private saveGame(): void {
    try {
      localStorage.setItem(CH4_SAVE_KEY, JSON.stringify(this.state));
    } catch { }
  }

  private bindInputs(): void {
    const sig = { signal: this.ac.signal };
    const handleResize = () => {
      this.world.resize();
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
      this.mobileControls.classList.toggle('hidden', !isTouch);
      this.touchFlashlight.classList.toggle('hidden', !isTouch);
      this.touchBike.classList.toggle('hidden', !isTouch);
      this.touchSprint?.classList.toggle('hidden', !isTouch);
      this.touchShoot?.classList.toggle('hidden', !isTouch);
      this.touchBow?.classList.toggle('hidden', !isTouch);
    };
    window.addEventListener('resize', handleResize, sig);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 120), sig);
    window.addEventListener('blur', () => {
      this.codes.clear();
      this.touchMoveDir = 0;
    }, sig);

    bindCameraZoomControls(this.world.getCanvas(), (f) => this.world.setZoomFactor(f), this.ac.signal, (m) => this.showToast(m));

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
        if (code === 'KeyE' || code === 'Space') {
          e.preventDefault();
          this.tryInteract();
        } else if (code === 'KeyF') {
          e.preventDefault();
          this.swingSword();
        } else if (code === 'KeyG') {
          e.preventDefault();
          this.shootBow();
        } else if (code === 'KeyC' || code === 'KeyV') {
          e.preventDefault();
          this.triggerParry();
        } else if (code === 'KeyJ') {
          e.preventDefault();
          this.openMiniGameHub();
        } else if (code === 'KeyT') {
          this.toggleTorch();
        } else if (code === 'KeyB') {
          this.toggleBoat();
        } else if (code === 'KeyH') {
          this.toggleHorse();
        } else if (code === 'KeyQ') {
          if (this.state.inventory.includes('herb_medicine')) this.useItem('herb_medicine');
          else if (this.state.inventory.includes('holy_water')) this.useItem('holy_water');
        } else if (code === 'KeyR') {
          this.openRulesModal();
        } else if (code === 'KeyN') {
          this.openNotebookModal();
        } else if (code === 'KeyM') {
          this.openMapModal();
        } else if (code.startsWith('Digit')) {
          const idx = Number(code.replace('Digit', '')) - 1;
          if (idx >= 0 && this.state.inventory[idx]) this.useItem(this.state.inventory[idx]);
        }
      },
      sig
    );
    window.addEventListener('keyup', (e) => this.codes.delete(e.code), sig);

    const blur = () => (document.activeElement as HTMLElement | null)?.blur();
    this.btnFlashlight.addEventListener('click', () => { blur(); this.toggleTorch(); }, sig);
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
        const s = this.btnSound.querySelector('span');
        if (s) s.textContent = next ? 'เสียง: ปิด' : 'เสียง: เปิด';
        this.btnSound.classList.toggle('muted', next);
      },
      sig
    );
    this.dialogueBox.addEventListener(
      'click',
      (e) => {
        if ((e.target as HTMLElement).closest('.choice-btn')) return;
        this.advanceDialogue();
      },
      sig
    );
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
      };
      const end = (ev: PointerEvent) => {
        if (pId !== null && ev.pointerId !== pId) return;
        ev.preventDefault();
        pId = null;
        if (this.touchMoveDir === dir) this.touchMoveDir = 0;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', start, sig);
      btn.addEventListener('pointerup', end, sig);
      btn.addEventListener('pointercancel', end, sig);
    };
    bindHold('touch-left', -1);
    bindHold('touch-right', 1);

    document.getElementById('touch-interact')!.addEventListener('click', () => {
      this.sound.init();
      if (this.activeDialogue.length > 0) this.advanceDialogue();
      else this.tryInteract();
    }, sig);
    this.touchFlashlight.addEventListener('click', () => { this.sound.init(); this.toggleTorch(); }, sig);
    this.touchBike.addEventListener('click', () => {
      this.sound.init();
      const nearPier = PIER_XS.some((px) => Math.abs(px - this.state.x) < 4.2);
      if (this.state.isRowing || nearPier) this.toggleBoat();
      else this.toggleHorse();
    }, sig);
    this.touchSprint?.addEventListener('click', () => {
      this.sound.init();
      this.isSprintingTouch = !this.isSprintingTouch;
      if (this.touchSprint) setTouchButtonIcon(this.touchSprint, 'sprint', 'วิ่ง', this.isSprintingTouch);
    }, sig);
    this.touchShoot?.addEventListener('click', () => { this.sound.init(); this.swingSword(); }, sig);
    this.touchBow?.addEventListener('click', () => { this.sound.init(); this.shootBow(); }, sig);
    this.touchPhoto?.addEventListener('click', () => { this.sound.init(); this.triggerParry(); }, sig);
  }

  private toggleTorch(): void {
    this.state.torchOn = !this.state.torchOn;
    const s = this.btnFlashlight.querySelector('span');
    if (s) s.textContent = this.state.torchOn ? 'คบไฟ: เปิด' : 'คบไฟ';
    setTouchButtonIcon(this.touchFlashlight, 'torch', undefined, this.state.torchOn);
    this.sound.playUIClick();
  }

  private toggleBoat(): void {
    if (this.state.isRowing) {
      const nearPier = PIER_XS.find((px) => Math.abs(px - this.state.x) < 4.5);
      if (!nearPier) {
        this.showToast('พายไปเทียบใกล้ท่าน้ำ [ท่าเรือ -168, -128, -84, -36, 18, 72, 134, 178] ก่อนขึ้นฝั่ง!');
        return;
      }
      this.state.isRowing = false;
      this.state.x = nearPier;
      this.sound.playWaterSplash();
      setTouchButtonIcon(this.touchBike, 'boat', 'เรือ', false);
      this.showToast('ขึ้นฝั่งจากเรือพายแล้ว');
      return;
    }
    const nearPier = PIER_XS.find((px) => Math.abs(px - this.state.x) < 4.5);
    if (!nearPier) {
      this.showToast('ต้องเดินไปที่ท่าน้ำริมคลอง (เสาป้ายท่าน้ำ) เพื่อลงเรือพาย!');
      return;
    }
    this.state.isRidingHorse = false;
    this.state.isRowing = true;
    this.sound.playWaterSplash();
    setTouchButtonIcon(this.touchBike, 'boat', 'เรือ', true);
    this.showToast('ลงเรือพายแล้ว — กด ◀ ▶ พายล่องคลองหนีผีห่าได้เลย!');
  }

  private toggleHorse(): void {
    if (this.state.isRowing) {
      this.showToast('ต้องเทียบท่าขึ้นฝั่ง [E] ก่อนจึงจะขึ้นขี่ม้าได้!');
      return;
    }
    this.state.isRidingHorse = !this.state.isRidingHorse;
    this.sound.playUIClick();
    this.showToast(this.state.isRidingHorse ? 'ควบม้าศึกอโยธยา! วิ่งไวขึ้นและฟันดาบบนหลังม้าได้ [F]' : 'ลงจากหลังม้าแล้ว');
  }

  private triggerParry(): void {
    if (this.parryCd > 0 || this.state.isRowing || this.currentRoom !== 'outside') return;
    if (!this.state.inventory.includes('namphi_sword')) {
      this.showToast('ต้องมีดาบเหล็กน้ำพี้ก่อนจึงจะปัดดาบ/ป้องกันได้!');
      return;
    }
    this.parryCd = 0.85;
    this.parryWindowTimer = 0.44;
    this.state.x = Math.max(CH4_MIN_X + 2, Math.min(CH4_MAX_X - 2, this.state.x - this.playerFacing * 0.8));
    this.sound.playSwordSlash();

    let parriedAny = false;
    this.world.getEnemyViews().forEach((ev) => {
      if (ev.alive && Math.abs(ev.x - this.state.x) < 3.4 && ev.windUp > 0.15) {
        ev.windUp = 0;
        ev.stunTimer = 2.1;
        ev.x += ev.x >= this.state.x ? 1.8 : -1.8;
        parriedAny = true;
      }
    });
    this.world.triggerParryGuard(this.state.x, this.playerFacing, parriedAny);
    if (parriedAny) {
      this.sound.playSwordHit();
      this.state.stamina = Math.min(100, this.state.stamina + 20);
      this.showCombatFloat('ปัดดาบสำเร็จ! ศัตรูมึนงง!', '#38bdf8');
    }
  }

  private swingSword(): void {
    if (this.swordCd > 0) return;
    if (!this.state.inventory.includes('namphi_sword')) {
      this.showToast('ยังไม่มีดาบ! รีบไปรับดาบเหล็กน้ำพี้จากลุงสินที่โรงตีดาบ (-81 ม.)');
      return;
    }
    this.swordComboStep = this.comboWindowTimer > 0 ? (this.swordComboStep % 3) + 1 : 1;
    this.comboWindowTimer = 0.95;
    const isFinisher = this.swordComboStep === 3;
    this.swordCd = isFinisher ? 0.42 : 0.24;

    this.sound.playSwordSlash();
    this.world.triggerSwordSlash(this.state.x, this.playerFacing, this.swordComboStep, this.bladeBuffTimer > 0);

    // Training dummy strike in Act 1
    if (this.state.flags.act === 1 && Math.abs(this.state.x - -77.5) < 3.0 && !this.state.flags.practicedSword) {
      this.state.flags.practicedSword = true;
      this.sound.playSwordHit();
      this.showToast('ฝึกฟันดาบเหล็กน้ำพี้สำเร็จ! ล่องเรือหรือเดินไปตลาดน้ำอโยธยาด้านซ้ายต่อได้');
      this.saveGame();
      return;
    }

    if (this.state.isRowing) return;

    const baseDmg = isFinisher ? 64 : this.swordComboStep === 2 ? 42 : 34;
    const buffedDmg = this.bladeBuffTimer > 0 ? Math.round(baseDmg * 1.35) : baseDmg;
    const reach = isFinisher ? 3.35 : 2.85;

    let hitAny = false;
    this.world.getEnemyViews().forEach((ev) => {
      if (!ev.alive) return;
      const dx = ev.x - this.state.x;
      if (Math.abs(dx) < reach && (dx === 0 || Math.sign(dx) === this.playerFacing || Math.abs(dx) < 1.45)) {
        const finalDmg = ev.stunTimer > 0 ? Math.round(buffedDmg * 1.4) : buffedDmg;
        const crit = isFinisher || ev.stunTimer > 0;
        ev.hp = Math.max(0, ev.hp - finalDmg);
        ev.flashTimer = 0.28;
        ev.windUp = 0; // stagger enemy wind-up!
        ev.x = Math.max(CH4_MIN_X + 3, Math.min(CH4_MAX_X - 3, ev.x + this.playerFacing * (crit ? 3.2 : 1.7)));
        hitAny = true;
        this.world.triggerHitImpact(ev.x, this.playerFacing, crit, ev.hp <= 0);
        this.showCombatFloat(
          crit ? `-${finalDmg} คริ!` : `-${finalDmg}`,
          crit ? '#facc15' : '#f87171'
        );
        if (ev.hp <= 0) {
          ev.alive = false;
          this.onEnemyDefeated(ev.kind);
        }
      }
    });
    if (hitAny) {
      this.sound.playSwordHit();
      if (isFinisher) this.hitstopTimer = 0.055;
    }
  }

  private shootBow(): void {
    if (this.bowCd > 0) return;
    if (!this.state.inventory.includes('ayutthaya_bow')) {
      this.showToast('ยังไม่มีหน้าไม้! ไปรับหน้าไม้อโยธยาจากลุงสินที่โรงตีดาบ (-45 ม.)');
      return;
    }
    if (this.state.arrows <= 0) {
      this.showToast('ลูกดอกหมดชั่วคราว กำลังเตรียมลูกดอกใหม่หรือเติมที่โรงตีดาบ!');
      return;
    }
    this.bowCd = 0.45;
    this.state.arrows--;
    this.sound.playBowShot();
    this.world.spawnArrowProjectile(this.state.x, this.playerFacing);
  }

  private onEnemyDefeated(kind: 'phee_ha' | 'bandit' | 'suea_kham'): void {
    if (kind === 'suea_kham') {
      this.state.flags.sueaKhamDefeated = true;
      this.showToast('ปราบขุนโจรเสือคำลงได้แล้ว! รีบไปชำระหลุมศพใหญ่ (+97 ม.) หรือพาขึ้นเรืออพยพ (+116 ม.)!');
      this.saveGame();
      return;
    }
    this.checkActProgression();
  }

  private addItem(id: string): void {
    if (!this.state.inventory.includes(id)) {
      this.state.inventory.push(id);
      this.renderInventory();
    }
  }

  private addClue(id: string): void {
    if (!this.state.clues.includes(id)) {
      this.state.clues.push(id);
      const cl = CH4_CLUES.find((c) => c.id === id);
      if (cl) this.showToast(`บันทึกเบาะแสใหม่: ${cl.title}`);
    }
  }

  private useItem(id: string): void {
    if (id === 'herb_medicine') {
      this.state.hp = Math.min(100, this.state.hp + 45);
      this.state.sanity = Math.min(100, this.state.sanity + 25);
      this.bleedingTimer = 0;
      const idx = this.state.inventory.indexOf(id);
      if (idx >= 0) this.state.inventory.splice(idx, 1);
      this.renderInventory();
      this.showToast('ดื่มยาต้มสมุนไพรหลวง หยุดเลือดออก +45 เลือด และ +25 สติ!');
    } else if (id === 'holy_water') {
      this.state.hp = Math.min(100, this.state.hp + 30);
      this.state.sanity = Math.min(100, this.state.sanity + 40);
      this.bleedingTimer = 0;
      this.sound.playWaterSplash();
      this.world.getEnemyViews().forEach((ev) => {
        if (ev.alive && ev.kind === 'phee_ha' && Math.abs(ev.x - this.state.x) < 8) {
          ev.hp = Math.max(0, ev.hp - 42);
          ev.flashTimer = 0.25;
          ev.stunTimer = 1.5;
          ev.x += ev.x >= this.state.x ? 3.5 : -3.5;
          this.world.triggerHitImpact(ev.x, ev.x >= this.state.x ? 1 : -1, true, ev.hp <= 0);
          if (ev.hp <= 0) {
            ev.alive = false;
            this.onEnemyDefeated('phee_ha');
          }
        }
      });
      const idx = this.state.inventory.indexOf(id);
      if (idx >= 0) this.state.inventory.splice(idx, 1);
      this.renderInventory();
      this.showToast('สาดน้ำพระพุทธมนต์ขับไล่ผีห่ารอบตัวและฟื้นสติ!');
    } else if (id === 'resin_torch') {
      this.toggleTorch();
      this.renderInventory();
    } else if (id === 'namphi_sword') {
      this.swingSword();
    } else if (id === 'ayutthaya_bow') {
      this.shootBow();
    } else if (id === 'water_bucket') {
      this.tryInteract();
    } else {
      const item = CH4_ITEMS[id];
      if (item) this.showToast(`${item.name}: ${item.description}`);
    }
  }

  private spawnAct2Actors(): void {
    this.world.clearDynamicActors();
    this.world.addEnemyVisual('p1', 'phee_ha', 152, 70);
    this.world.addEnemyVisual('p2', 'phee_ha', 102, 70);
    this.world.addEnemyVisual('p3', 'phee_ha', 48, 70);
    this.world.addEnemyVisual('p4', 'phee_ha', -34, 70);
    this.world.addEnemyVisual('p5', 'phee_ha', -148, 70);
    if (!this.state.rescuedIds.includes('phudsorn') && !this.state.deadIds.includes('phudsorn')) {
      this.world.addSurvivorVisual('phudsorn', 'แม่พุดซ้อน (ตลาดน้ำ)', 'phudsorn', -157);
    }
    if (!this.state.rescuedIds.includes('child_kla') && !this.state.deadIds.includes('child_kla')) {
      this.world.addSurvivorVisual('child_kla', 'น้องกล้า (หมู่บ้าน)', 'child_kla', -102);
    }
  }

  private spawnAct3Actors(): void {
    this.world.clearDynamicActors();
    this.world.getFireViews().forEach((fv) => {
      const done = this.state.extinguishedFireIds.includes(fv.id);
      fv.active = !done;
      fv.extinguished = done;
    });
    this.world.addEnemyVisual('b1', 'bandit', -154, 80);
    this.world.addEnemyVisual('b2', 'bandit', -98, 80);
    this.world.addEnemyVisual('b3', 'bandit', -35, 85);
    this.world.addEnemyVisual('b4', 'bandit', 18, 90);
    this.world.addEnemyVisual('p6', 'phee_ha', 66, 85);
    this.world.addEnemyVisual('p7', 'phee_ha', 112, 85);
    [
      { id: 'phudsorn', name: 'แม่พุดซ้อน (ตลาดน้ำ)', kind: 'phudsorn' as const, x: -157 },
      { id: 'smith', name: 'ลุงสินช่างตีดาบ', kind: 'smith' as const, x: -82 },
      { id: 'child_kla', name: 'น้องกล้า', kind: 'child_kla' as const, x: -102 },
      { id: 'villager_bua', name: 'ยายบัว (ย่านขุนนาง)', kind: 'villager' as const, x: -34 },
    ].forEach((sv) => {
      if (!this.state.rescuedIds.includes(sv.id) && !this.state.deadIds.includes(sv.id)) {
        this.world.addSurvivorVisual(sv.id, sv.name, sv.kind, sv.x);
      }
    });
  }

  private spawnAct4Actors(): void {
    this.world.clearDynamicActors();
    if (!this.state.flags.sueaKhamDefeated) {
      this.world.addEnemyVisual('boss_kham', 'suea_kham', 148, 160);
      this.world.addEnemyVisual('p8', 'phee_ha', 156, 85);
      this.world.addEnemyVisual('p9', 'phee_ha', 166, 85);
    }
  }

  private triggerAct2Plague(): void {
    this.state.flags.plagueOutbreakStarted = true;
    this.state.flags.act = 2;
    this.state.gameMinutes = 16 * 60 + 40;
    this.state.torchOn = true;
    this.sound.playTempleBell();
    this.addClue('ch4_clue_pit');
    this.spawnAct2Actors();
    this.saveGame();
    this.playCutscene('ayutthaya_plague', () => {
      this.startDialogue([
        {
          speaker: 'เสียงระฆังวัดมหาธาตุ & หอกลอง',
          role: 'เหตุวิปโยคอโยธยา',
          portrait: 'narrator',
          text: 'เก๊ง!! เก๊ง!! เก๊ง!! ศพโรคห่าในหลุมฝังรวมลุกพรวดขึ้นมาไล่กัดผู้คน! มั่นรีบชักดาบ [F] หรือยิงหน้าไม้ [G] กำจัดผีห่า และช่วยพาผู้รอดชีวิตเข้าเขตวัดมหาธาตุ!',
        },
      ]);
    });
  }

  private triggerAct3Riot(): void {
    this.state.flags.plagueWaveCleared = true;
    this.state.flags.riotStarted = true;
    this.state.flags.act = 3;
    this.state.gameMinutes = 20 * 60 + 25;
    this.sound.playTempleBell();
    this.addClue('ch4_clue_bandit');
    this.spawnAct3Actors();
    this.saveGame();
    this.startDialogue([
      {
        speaker: 'ขุนราม (นายทวารประตูชัย)',
        role: 'ทหารกรุงศรีฯ — บาดเจ็บที่ไหล่',
        portrait: 'uncle',
        text: 'เจ้ามั่น!! โจรเสือคำมันมิได้แค่ซุ่มดูลาดเลา แต่มันสมคบกับพวกเฝ้าท่าเรือลับลอบนำเรือสำเภาติดเชื้อเข้ามาปล่อยข่าวลือให้คนหนีทิ้งเรือน!',
      },
      {
        speaker: 'ขุนราม',
        role: 'ทหารกรุงศรีฯ',
        portrait: 'uncle',
        text: 'บัดนี้พวกมันจุดไฟเผาตลาดน้ำและเรือนชาวบ้านเป็นตัวล่อทหารข้า! รีบช่วยสาดน้ำดับไฟ [E] คุ้มครองชาวบ้านเข้าเขตอภัยทานวัดไชยฯ และไล่ฟันพวกโจรปล้นเมืองให้ราบคาบเถิด!',
      },
    ]);
  }

  private triggerAct4Climax(): void {
    this.state.flags.act = 4;
    this.state.gameMinutes = 25 * 60 + 45;
    this.sound.playTempleBell();
    this.addClue('ch4_clue_purify');
    this.spawnAct4Actors();
    this.saveGame();
    this.startDialogue([
      {
        speaker: 'หลวงตาคง (วัดไชยวัฒนาราม)',
        role: 'เจ้าอาวาสเขตอภัยทาน',
        portrait: 'uncle',
        text: 'สาธุ... เปลวเพลิงกลางเมืองสงบลงด้วยมือโยมแล้ว ทว่าขุนโจรเสือคำยังไม่ยอมจำนน มันนำสมุนส่วนที่เหลือหนีออกประตูผีไปสมทบแถวหลุมศพใหญ่ หวังขุดเอาเครื่องรางและทรัพย์ของคนตายแล้วลอบหนีลงเรือสำเภา!',
      },
      {
        speaker: 'หลวงตาคง',
        role: 'เจ้าอาวาสเขตอภัยทาน',
        portrait: 'uncle',
        text: 'จงออกไปปราบขุนโจรเสือคำที่ปากหลุมป่าช้า แล้วจุดไต้ไฟศักดิ์สิทธิ์กับน้ำพระพุทธมนต์ชำระหลุมศพใหญ่เสีย ก่อนไอร้ายและไข้ห่าจะลามซ้ำถึงในพระนคร!',
      },
    ]);
  }

  private checkActProgression(): void {
    const f = this.state.flags;
    const aliveEnemies = this.world.getEnemyViews().filter((e) => e.alive).length;
    if (f.act === 2 && aliveEnemies === 0) {
      this.triggerAct3Riot();
    } else if (f.act === 3) {
      const firesLeft = this.world.getFireViews().filter((fv) => !fv.extinguished).length;
      const unresolvedSurv = this.world.getSurvivorViews().filter((s) => s.alive && !s.rescued).length;
      if (firesLeft === 0 && unresolvedSurv === 0 && aliveEnemies <= 1) {
        this.triggerAct4Climax();
      }
    }
  }

  private enterRoom(room: Exclude<Ch4RoomId, 'outside'>, returnX: number): void {
    if (this.state.isRidingHorse) this.state.isRidingHorse = false;
    if (this.state.isRowing) this.state.isRowing = false;
    this.outsideReturnX = returnX;
    this.currentRoom = room;
    const rMeta = CH4_ROOM_META[room];
    this.state.x = -(rMeta.halfW - 2.6);
    this.playerFacing = 1;
    this.sound.playDoorCreak();
    this.showToast(`เข้าสู่${rMeta.name}`);
    this.updateHUD();
  }

  private exitRoom(): void {
    this.sound.playDoorCreak();
    this.currentRoom = 'outside';
    this.state.x = this.outsideReturnX;
    this.playerFacing = -1;
    this.updateHUD();
  }

  private interactInsideRoom(room: Exclude<Ch4RoomId, 'outside'>): void {
    const claimed = this.roomBonusClaimed.has(room);
    if (room === 'royal_palace') {
      if (!claimed) {
        this.roomBonusClaimed.add(room);
        this.addItem('herb_medicine');
        this.addItem('holy_water');
        this.showToast('รับพระราชทานโอสถหลวงและน้ำพระพุทธมนต์หน้าพระมหาเศวตฉัตร!');
      } else {
        this.state.sanity = Math.min(100, this.state.sanity + 25);
        this.showToast('ชมความวิจิตรแห่งพระที่นั่งสรรเพชญมหาปราสาทและพระมหาเศวตฉัตร 9 ชั้น');
      }
    } else if (room === 'temple_ubosot') {
      this.bleedingTimer = 0;
      this.openMiniGame('ranat');
      return;
    } else if (room === 'noble_mansion') {
      if (!claimed) {
        this.roomBonusClaimed.add(room);
        this.addItem('herb_medicine');
        this.showToast('เปิดตู้โอสถหลวงของพระยาวิชัย ได้รับยาสมุนไพรหลวง!');
      } else {
        this.showToast('ภายในจวนขุนนางประดับฉากลายรดน้ำทองและเครื่องถ้วยเบญจรงค์งดงาม');
      }
    } else if (room === 'garrison_fort') {
      this.openMiniGame('duel');
      return;
    } else if (room === 'blacksmith_interior') {
      this.openMiniGame('forge');
      return;
    } else if (room === 'market_hall') {
      if (!claimed) {
        this.roomBonusClaimed.add(room);
        this.addItem('herb_medicine');
        this.showToast('ได้รับสมุนไพรแห้งจากชั้นเครื่องเทศตลาดน้ำอโยธยา!');
      } else {
        this.showToast('ผ้าแพรอยุธยาและเครื่องสังคโลกเรียงรายอย่างวิจิตรในเรือนแพ');
      }
    } else if (room === 'peasant_house') {
      this.state.hp = Math.min(100, this.state.hp + 30);
      this.state.stamina = 100;
      this.bleedingTimer = 0;
      this.showToast('พักกายบนแคร่เรือนไทย หยุดเลือดออก & ฟื้น +30 เลือด!');
    } else if (room === 'plague_infirmary') {
      if (!this.state.flags.inspectedInfirmaryManifest) {
        this.runHorrorMiniGame(
          'stealth_search',
          'ตรวจค้นหีบสมุดข่อยบัญชีสินบนเรือสำเภา',
          'หมอหลวงเฝ้าประตูอยู่ด้านนอก! กดค้างเพื่อแง้มหีบบัญชีลับ — หยุดมือทันทีเมื่อได้ยินเสียงฝีเท้า!',
          () => {
            this.state.flags.inspectedInfirmaryManifest = true;
            this.addClue('ch4_clue_infirmary');
            this.addItem('herb_medicine');
            this.bleedingTimer = 0;
            this.state.hp = Math.min(100, this.state.hp + 30);
            this.state.sanity = Math.min(100, this.state.sanity + 25);
            this.saveGame();
            this.updateHUD();
            this.startDialogue([
              {
                speaker: 'มั่น (พลิกสมุดข่อยบัญชีลับด้วยมือสั่นเทา)',
                role: 'ในเรือนกักกันโรคห่านอกประตูผี',
                portrait: 'player',
                text: 'เจอหลักฐานมัดตัวแล้ว! สมุดบัญชีลงตราประทับ **"พระยาวิชัย กรมท่า"** — ยอมรับสินบนหีบเงินจากกัปตันสำเภาต่างชาติทั้งที่รู้ว่าลูกเรือติดไข้ห่าตายเกือบหมด แถมจ้าง **"ขุนโจรเสือคำ"** ขนศพมาโยนทิ้งหลุมรวมนอกประตูผีเพื่อปิดข่าว!',
              },
              {
                speaker: 'มั่น',
                role: 'ในเรือนกักกันโรคห่านอกประตูผี',
                portrait: 'player',
                text: 'มิน่าเล่าพระยาวิชัยถึงรีบไล่ข้าไม่ให้ยุ่งกับเรือสำเภา! ต้องรีบนำสมุดข่อยบัญชีสินบนนี้กลับไปคาดคั้น **พระยาวิชัยหน้าจวนขุนนาง (-37 ม.)** ก่อนที่มันจะสั่งปิดปากชาวบ้านทั้งหมด! (ได้ยาสมุนไพรหลวง & ฟื้น +30 เลือด)',
              },
            ]);
          },
          () => {
            this.state.sanity = Math.max(0, this.state.sanity - 15);
            this.updateHUD();
            this.showToast('หมอหลวงเปิดม่านเข้ามาตรวจเตียงจนต้องรีบถอยออกมาก่อน (-15 สติ)');
          }
        );
        return;
      }
      this.bleedingTimer = 0;
      this.state.hp = Math.min(100, this.state.hp + 20);
      this.updateHUD();
      this.showToast('ซดน้ำสมุนไพรจากหม้อต้มหมอหลวง หยุดเลือดออก & ฟื้น +20 เลือด!');
    }
    this.saveGame();
  }

  private openMiniGame(kind: AyutthayaMiniGameKind): void {
    this.miniGameCleanup?.();
    this.modalOpen = true;
    this.codes.clear();
    this.touchMoveDir = 0;
    this.miniGameCleanup = launchAyutthayaMiniGame(
      kind,
      this.sound,
      this.modalBackdrop,
      this.modalTitle,
      this.modalBody,
      (res) => {
        this.miniGameCleanup = null;
        this.closeModal();
        if (res.kind === 'forge') {
          if (res.won) {
            this.state.arrows = Math.max(this.state.arrows, 14) + 4;
            this.bladeBuffTimer = 120;
            this.showToast('🔥 ชุบเหล็กน้ำพี้สำเร็จ! +4/+14 ลูกดอก & บัฟคมดาบ +35% ดาเมจ 2 นาที!');
          } else {
            this.state.arrows = Math.max(this.state.arrows, 10);
            this.showToast(`ตีดาบได้ ${res.score}/5 ครั้ง — เติมลูกดอกให้ครบ 10 ดอกแล้ว!`);
          }
        } else if (res.kind === 'duel') {
          if (res.won) {
            this.addItem('herb_medicine');
            this.state.hp = Math.min(100, this.state.hp + 35);
            this.state.sanity = Math.min(100, this.state.sanity + 25);
            this.showToast(`⚔️ ชนะประลองยุทธ์ (${res.score} คะแนน)! รับยาสมุนไพรหลวง & +35 เลือด!`);
          } else {
            this.showToast(`ประลองได้ ${res.score} คะแนน — ลองใหม่เพื่อรับยาสมุนไพรหลวง!`);
          }
        } else if (res.kind === 'ranat') {
          this.state.hp = 100;
          this.state.sanity = 100;
          this.bleedingTimer = 0;
          this.addItem('holy_water');
          this.showToast('🎶 ลั่นระนาดเอกครบ 3 บท! ฟื้นเลือดเต็ม 100% & ได้รับน้ำพระพุทธมนต์!');
        }
        this.saveGame();
        this.updateHUD();
      }
    );
  }

  private openMiniGameHub(): void {
    this.modalOpen = true;
    this.modalTitle.innerHTML = iconLabel('sword', 'มินิเกมกรุงศรีอยุธยา [J]', 17);
    this.modalBody.innerHTML = `
      <div class="mg-hub-grid">
        <button type="button" class="secondary-btn" id="mg-pick-forge">${iconLabel('hammer', 'ตีดาบเหล็กน้ำพี้ (เพิ่มลูกดอก &amp; คมดาบ +35%)')}</button>
        <button type="button" class="secondary-btn" id="mg-pick-duel">${iconLabel('sword', 'ประลองยุทธ์ค่ายทหาร (รับสมุนไพร &amp; ฟื้นเลือด)')}</button>
        <button type="button" class="secondary-btn" id="mg-pick-ranat">${iconLabel('music', 'ตีระนาดเอกถวายพระ (ฟื้นเลือด 100% &amp; น้ำมนต์)')}</button>
      </div>
    `;
    document.getElementById('mg-pick-forge')?.addEventListener('click', () => this.openMiniGame('forge'));
    document.getElementById('mg-pick-duel')?.addEventListener('click', () => this.openMiniGame('duel'));
    document.getElementById('mg-pick-ranat')?.addEventListener('click', () => this.openMiniGame('ranat'));
    this.modalBackdrop.classList.remove('hidden');
  }

  private getNearestAction(): { label: string; run: () => void } | null {
    const px = this.state.x;
    const f = this.state.flags;

    if (this.currentRoom !== 'outside') {
      const rMeta = CH4_ROOM_META[this.currentRoom];
      if (px <= -(rMeta.halfW - 3.9)) {
        return { label: 'เดินออกประตูสู่กรุงศรีอยุธยา', run: () => this.exitRoom() };
      }
      if (Math.abs(px - rMeta.actionX) < 3.4) {
        const activeRoom = this.currentRoom;
        return { label: rMeta.actionLabel, run: () => this.interactInsideRoom(activeRoom) };
      }
      return null;
    }

    if (this.state.isRowing) {
      const pier = PIER_XS.find((p) => Math.abs(p - px) < 4.5);
      if (pier !== undefined) {
        return { label: 'เทียบท่าขึ้นฝั่ง', run: () => this.toggleBoat() };
      }
      if (f.act === 4 && f.sueaKhamDefeated && Math.abs(px - 178) < 6) {
        return { label: 'นำเรือเทียบสำเภาหลวงอพยพ', run: () => this.finishChapter('normal') };
      }
      return null;
    }

    // Active arson fire extinguishing
    for (const fv of this.world.getFireViews()) {
      if (fv.active && !fv.extinguished && Math.abs(px - fv.x) < 3.8) {
        return {
          label: `สาดน้ำดับ${fv.label}`,
          run: () => {
            fv.extinguished = true;
            fv.active = false;
            if (!this.state.extinguishedFireIds.includes(fv.id)) this.state.extinguishedFireIds.push(fv.id);
            this.sound.playWaterSplash();
            this.showToast(`ดับ${fv.label}สำเร็จ!`);
            this.saveGame();
            this.checkActProgression();
          },
        };
      }
    }

    // Rescue live survivors once threats around them are clear
    for (const sv of this.world.getSurvivorViews()) {
      if (sv.alive && !sv.rescued && Math.abs(px - sv.x) < 3.2) {
        const attackerNear = this.world.getEnemyViews().some((ev) => ev.alive && Math.abs(ev.x - sv.x) < 7.0);
        return {
          label: attackerNear ? `ฟันศัตรูรอบตัว ${sv.name} ก่อน!` : `ช่วยพา ${sv.name} อพยพเข้าวัด`,
          run: () => {
            if (attackerNear) {
              this.showToast(`ยังมีโจร/ผีห่าล้อมอยู่! กด [F] ฟันหรือ [G] ยิงหน้าไม้ไล่มันก่อน`);
              return;
            }
            sv.rescued = true;
            const slotOffset = (this.state.rescuedIds.length % 4) * 1.4;
            sv.x = 134 + slotOffset;
            if (!this.state.rescuedIds.includes(sv.id)) this.state.rescuedIds.push(sv.id);
            this.showToast(`คุ้มกัน ${sv.name} เข้าเขตอภัยทานวัดไชยฯ ปลอดภัย!`);
            this.saveGame();
            this.checkActProgression();
          },
        };
      }
    }

    // Story NPCs, Enterable City Buildings / Palaces / Temples & Waterfront Piers!
    if (Math.abs(px - -81.5) < 2.4) {
      return { label: 'คุยกับลุงสิน (โรงตีดาบ)', run: () => this.interactSmith() };
    }
    if (Math.abs(px - -79.0) < 2.2) {
      return { label: 'เข้าภายในโรงตีดาบหลวงลุงสิน', run: () => this.enterRoom('blacksmith_interior', -79.0) };
    }
    if (Math.abs(px - -156.5) < 2.6 && f.act === 1) {
      return { label: 'คุยกับแม่พุดซ้อน (ตลาดน้ำอโยธยา)', run: () => this.interactPhudsorn() };
    }
    if (Math.abs(px - -160.2) < 2.6) {
      return { label: 'เข้าภายในเรือนแพตลาดน้ำอโยธยา', run: () => this.enterRoom('market_hall', -160.2) };
    }
    if (Math.abs(px - -97) < 2.8) {
      return { label: 'เข้าภายในเรือนไทยฝาปะกนชาวบ้าน', run: () => this.enterRoom('peasant_house', -97) };
    }
    if (Math.abs(px - -174) < 5.0 && f.act === 1 && !f.inspectedSampan) {
      return { label: 'ตรวจเรือสำเภาสินค้าน่านน้ำ', run: () => this.interactSampan() };
    }
    if (Math.abs(px - -37.2) < 2.2 && f.act === 1) {
      return {
        label: 'คุยกับพระยาวิชัย (หน้าจวนขุนนาง)',
        run: () => this.interactPhrayaWichai(),
      };
    }
    if (Math.abs(px - -40.8) < 2.5) {
      return { label: 'เข้าภายในจวนพระยาวิชัย (เรือนขุนนาง)', run: () => this.enterRoom('noble_mansion', -40.8) };
    }
    if (Math.abs(px - 11.5) < 2.8 && f.act === 1) {
      return { label: 'คุยกับขุนราม (ค่ายทหารประตูชัย)', run: () => this.interactKhunRam() };
    }
    if (Math.abs(px - 22.5) < 3.4) {
      return { label: 'เข้าภายในหอบัญชาการกองทัพประตูชัย', run: () => this.enterRoom('garrison_fort', 22.5) };
    }
    if (Math.abs(px - 66) < 4.5) {
      return { label: 'เข้าชมภายในพระบรมมหาราชวัง (พระที่นั่งสรรเพชญฯ)', run: () => this.enterRoom('royal_palace', 66) };
    }
    if (Math.abs(px - 125) < 3.8) {
      return { label: 'เข้าภายในพระอุโบสถหลวง วัดพระศรีสรรเพชญ์', run: () => this.enterRoom('temple_ubosot', 125) };
    }
    if (Math.abs(px - 136) < 3.0) {
      return { label: 'กราบหลวงตาคง (วัดไชยวัฒนาราม)', run: () => this.interactMonk() };
    }
    if (Math.abs(px - 171.5) < 3.0) {
      return { label: 'เข้าภายในโรงทานหมอหลวง & เรือนกักกันโรคห่า (+171 ม.)', run: () => this.enterRoom('plague_infirmary', 171.5) };
    }

    // Pier boating prompt (narrow range so boat piers never mask building doorways; press [B] within 4.5m anytime)
    const pier = PIER_XS.find((p) => Math.abs(p - px) < 1.85);
    if (pier !== undefined) {
      if (f.act === 4 && f.sueaKhamDefeated && pier === 178) {
        return { label: 'ขึ้นเรือสำเภาอพยพชาวบ้าน', run: () => this.finishChapter('normal') };
      }
      return { label: 'ลงเรือพายล่องคลองกรุงศรีฯ [B]', run: () => this.toggleBoat() };
    }
    if (Math.abs(px - 160) < 4.6) {
      if (f.act === 1) {
        if (!f.talkedSmithIntro) {
          return {
            label: 'ไปรับอาวุธที่โรงตีดาบลุงสินก่อน',
            run: () => this.showToast('ยังไม่มีศาสตราวุธติดตัว ควรแวะโรงตีดาบลุงสินให้เรียบร้อยก่อนออกนอกกำแพง'),
          };
        }
        if (!f.inspectedSampan || !f.talkedMonkIntro) {
          return {
            label: 'สำรวจกำแพงป่าช้าประตูผี',
            run: () => this.showToast('ประตูผีด้านนอกเงียบเชียบและมีกลิ่นสาบแปลกๆ ลองไต่ถามข่าวคราวจากชาวบ้านริมน้ำและวัดไชยฯ ดูก่อน'),
          };
        }
        if (!f.inspectedInfirmaryManifest) {
          return {
            label: 'สำรวจกำแพงป่าช้าประตูผี',
            run: () => this.showToast('ได้ยินเสียงคนแอบขนหีบเข้าไปในเรือนกักกันโรคห่าข้างหน้า (+171 ม.) ควรเข้าไปสืบความจริงในเรือนกักกันก่อนเปิดหลุมศพ'),
          };
        }
        if (!f.confrontedPhrayaWichai) {
          return {
            label: 'สำรวจหลุมศพใหญ่หลังประตูผี',
            run: () => this.showToast('ได้สมุดบัญชีสินบนแล้ว! กลับไปคาดคั้นความจริงจากพระยาวิชัย (-37 ม.) ก่อนเผชิญหน้าเหตุร้ายที่หลุมศพ'),
          };
        }
        return { label: 'ตรวจดูหลุมศพใหญ่หลังประตูผี', run: () => this.triggerAct2Plague() };
      }
      if (f.act === 4 && f.sueaKhamDefeated) {
        return {
          label: 'จุดไต้เผา & สาดน้ำมนต์ชำระหลุมศพห่า',
          run: () => {
            const endType: EndingType =
              this.state.rescuedIds.length >= 2 && this.state.extinguishedFireIds.length >= 4 ? 'true' : 'normal';
            this.runHorrorMiniGame(
              'incense_ritual',
              '🔥 ตั้งจิตจุดไต้ไฟและน้ำพระพุทธมนต์ชำระหลุมศพใหญ่',
              'พายุฝนโหมซัดรอบปากหลุมป่าช้า! ประคองเปลวไฟจุดไต้ศักดิ์สิทธิ์ให้ติดครบ 3 ดวงเพื่อแผดเผาเชื้อห่าให้สิ้นซาก',
              () => this.finishChapter(endType)
            );
          },
        };
      }
    }

    return null;
  }

  private interactSmith(): void {
    const f = this.state.flags;
    if (!f.talkedSmithIntro) {
      f.talkedSmithIntro = true;
      this.addItem('namphi_sword');
      this.addItem('ayutthaya_bow');
      this.addItem('herb_medicine');
      this.state.arrows = Math.max(this.state.arrows, 14);
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'ลุงสิน',
          role: 'ช่างตีดาบหลวง',
          portrait: 'uncle',
          text: 'มาสายนะเอ็งไอ้มั่น! วันนี้มีใบสั่งตีดาบเหล็กน้ำพี้กับหน้าไม้เข้าค่ายประตูชัย เอ็งลองถือดาบไปฟันหุ่นฟางข้างโรงตีทดสอบสมดุลก่อน แล้วเดี๋ยวพายเรือไปรับยางชันกับน้ำมันสมุนไพรจากแพแม่พุดซ้อนที่ตลาดน้ำฝั่งตะวันตกทีหนึ่งนะ',
          choices: [
            {
              label: 'ขอถามวิธีใช้ดาบเหล็กน้ำพี้กับหน้าไม้ครับลุง',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'ลุงสิน',
                    role: 'ช่างตีดาบหลวง',
                    portrait: 'uncle',
                    text: 'กด [F] ฟันดาบเหล็กน้ำพี้ระยะประชิด กด [G] ยิงหน้าไม้ระยะไกล และกด [C] หรือ [V] ยกดาบปัดป้องสวนกลับ! เหล็กน้ำพี้กันอาถรรพ์ได้ดีนัก พกไว้ให้มั่นล่ะ',
                  },
                ]),
            },
            {
              label: 'วันนี้แถวท่าเรือมีข่าวอะไรแปลกๆ ไหมครับ?',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'ลุงสิน',
                    role: 'ช่างตีดาบหลวง',
                    portrait: 'uncle',
                    text: 'เห็นว่ามีเรือสำเภาต่างถิ่นจอดเงียบอยู่คุ้งน้ำฝั่งตะวันตก ไม่มีใครลงจากเรือเลยสักคน... เอ็งพายเรือผ่านก็ระวังตัวด้วยล่ะ',
                  },
                ]),
            },
            {
              label: 'รับทราบครับลุง เดี๋ยวผมไปซ้อมฟันหุ่นฟางเลย!',
            },
          ],
        },
      ]);
      return;
    }
    this.state.arrows = Math.max(this.state.arrows, 14);
    this.addItem('herb_medicine');
    this.saveGame();
    this.showToast('เติมลูกดอกหน้าไม้ครบ ๑๔ ดอก และยาต้มสมุนไพรแล้ว!');
  }

  private interactPhrayaWichai(): void {
    const f = this.state.flags;
    if (!f.inspectedSampan) {
      this.startDialogue([
        {
          speaker: 'พระยาวิชัย',
          role: 'ขุนนางกรมท่า',
          portrait: 'uncle',
          text: 'หืม... เอ็งเป็นศิษย์ช่างตีดาบเรือนโน้นใช่หรือไม่? งานส่งดาบหลวงเข้าค่ายประตูชัยอย่าให้ขาดตกบกพร่องเล่า ส่วนแถวนี้เป็นเขตจวนขุนนาง อย่ามัวเดินเตร็ดเตร่ไร้ธุระ',
          choices: [
            {
              label: 'ขออภัยครับท่านเจ้าคุณ พอดีได้ยินข่าวเรื่องเรือสำเภาต่างถิ่นทางคุ้งน้ำฝั่งซ้าย',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'พระยาวิชัย (ชะงักแล้วขมวดคิ้ว)',
                    role: 'ขุนนางกรมท่า',
                    portrait: 'uncle',
                    text: 'ฮึ... ข่าวลือชาวบ้านตลาดน้ำน่ะรึ เรือลำนั้นแจ้งจอดพักซ่อมเสากระโดง ไม่ใช่ธุระของเอ็ง รีบไปรับของจากแพแม่พุดซ้อนแล้วส่งงานลุงสินให้เรียบร้อยเถิด',
                  },
                ]),
            },
            {
              label: 'ขอตัวครับท่านเจ้าคุณ ข้าจะรีบไปทำงานต่อครับ',
            },
          ],
        },
      ]);
      return;
    }
    if (f.inspectedInfirmaryManifest && !f.confrontedPhrayaWichai) {
      f.confrontedPhrayaWichai = true;
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'มั่น (ชูสมุดข่อยบัญชีสินบนต่อหน้าพระยาวิชัย!)',
          role: 'หน้าจวนขุนนางกรมท่า',
          portrait: 'player',
          text: 'ท่านเจ้าคุณ!! อย่าได้ปัดสวะให้พ้นตัวอีกเลย! ข้าเจอสมุดข่อยลงตราประทับกรมท่าในเรือนกักกันแล้ว ท่านรับสินบนจากสำเภาติดโรคห่า แล้วจ้างโจรเสือคำลักลอบขนศพไปทิ้งหลุมรวมนอกประตูผีใช่หรือไม่?!',
        },
        {
          speaker: 'พระยาวิชัย (หน้าซีดเผือด ถอยกรูดชนเสาจวน)',
          role: 'ขุนนางกรมท่า (จำนนต่อหลักฐาน)',
          portrait: 'uncle',
          text: 'อ...ไอ้เด็กสามหาว! ลดเสียงลงเดี๋ยวนี้! ข้า...ข้าไม่ได้คิดจะให้ไข้ห่ามันระบาดเข้าพระนคร กัปตันสำเภามันยัดเงินมาพันตำลึง บอกว่าแค่ไข้ป่าธรรมดา... พอคนเรือตายเกลื่อน ข้าเลยจำต้องจ้างไอ้เสือคำเอาศพไปฝังกลบเงียบๆ นอกประตูผี!',
        },
        {
          speaker: 'พระยาวิชัย (เสียงสั่นกลัว)',
          role: 'ขุนนางกรมท่า',
          portrait: 'uncle',
          text: 'แต่เมื่อคืนไอ้เสือคำมันหักหลังข้า! มันขู่ว่าจะปล่อยข่าวลือแล้วจุดไฟเผาเมืองชิงทองตอนทหารชุลมุน... มั่น! เอ็งจะทำอย่างไรกับข้าก็สุดแท้แต่ แต่รีบออกไปดูหลุมศพนอกประตูผี (+160 ม.) เถิด ข้าได้ยินคนใช้บอกว่าศพในหลุมมันเริ่มขยับแล้ว!!',
          choices: [
            {
              label: 'ยึดสมุดบัญชีไว้เป็นหลักฐานส่งขุนรามดำเนินคดี แล้วรับโอสถหลวงมาช่วยชาวบ้าน',
              action: () => {
                adjustNpcRelation('ch4', 'phraya_wichai', { trustDelta: -4, suspicionDelta: 5, note: 'ยึดบัญชีสินบนเตรียมส่งขุนราม' });
                this.addItem('herb_medicine');
                this.addItem('holy_water');
                this.saveGame();
                this.showToast('ยึดสมุดบัญชีสินบนไว้เป็นหลักฐาน พร้อมรับโอสถหลวงและน้ำมนต์!');
                this.updateHUD();
              },
            },
            {
              label: 'บีบให้พระยาวิชัยเปิดคลังแจกสมุนไพรและอาวุธช่วยค่ายทหารไถ่บาป',
              action: () => {
                adjustNpcRelation('ch4', 'phraya_wichai', { trustDelta: -1, suspicionDelta: 3, note: 'บีบให้เปิดคลังช่วยชาวบ้านไถ่บาป' });
                this.addItem('herb_medicine');
                this.state.arrows = Math.max(this.state.arrows + 8, 20);
                this.saveGame();
                this.showToast('พระยาวิชัยยอมเปิดคลังมอบลูกดอกหน้าไม้ +8 ดอกและสมุนไพรช่วยชาวบ้าน!');
                this.updateHUD();
              },
            },
          ],
        },
      ]);
      return;
    }
    this.addItem('herb_medicine');
    this.saveGame();
    this.startDialogue([
      {
        speaker: 'พระยาวิชัย',
        role: 'ขุนนางกรมท่า',
        portrait: 'uncle',
        text: f.confrontedPhrayaWichai
          ? 'ข้าสำนึกผิดแล้วมั่น... รีบไปประตูผี (+160 ม.) ป้องกันไม่ให้เชื้อห่าและพวกโจรเสือคำบุกเข้ากรุงศรีฯ เถิด!'
          : 'เรื่องเรือสำเภาต่างถิ่นที่ท่าน้ำนั่น... เอ็งอย่าเพิ่งโพนทะนาให้ผู้คนในตลาดแตกตื่นไป เร่งเอาเรื่องไปบอกขุนรามที่ประตูชัยเงียบๆ เถิด เอ้า นี่ใบยาดมสมุนไพรติดตัวไว้กันไข้ลมด้วย',
      },
    ]);
  }

  private interactPhudsorn(): void {
    const f = this.state.flags;
    if (!f.practicedSword) {
      this.startDialogue([
        {
          speaker: 'แม่พุดซ้อน',
          role: 'แม่ค้าตลาดน้ำอโยธยา',
          portrait: 'vendor',
          text: 'อ้าวพ่อมั่น มาเอาของให้ลุงสินรึยังจ๊ะ? วันนี้ตลาดน้ำคึกคักนัก ทั้งเครื่องเทศ ผ้าแพร ยังไม่ได้มัดยางชันใส่ห่อให้เลย ประเดี๋ยวเอ็งซ้อมมือที่โรงตีดาบให้เรียบร้อยก่อนค่อยแวะมาใหม่นะพ่อคุณ',
        },
      ]);
      return;
    }
    if (!f.talkedPhudsornIntro) {
      f.talkedPhudsornIntro = true;
      this.addItem('water_bucket');
      this.addClue('ch4_clue_boat');
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'แม่พุดซ้อน (ลดเสียงลง)',
          role: 'แม่ค้าตลาดน้ำอโยธยา',
          portrait: 'vendor',
          text: 'พ่อมั่น... เห็นเรือสำเภาลำใหญ่ที่เลยคุ้งน้ำทางซ้ายนั่นไหมจ๊ะ จอดนิ่งมาสองวันแล้วไม่เห็นลูกเรือลงมาซื้อข้าวซื้อปลากันเลย มีแต่กลิ่นคาวชื้นลอยตามลม อ้อ เอ็งเอาถังไม้ตักน้ำติดเรือพายไปด้วยสิ เผื่อเรือกินน้ำ',
          choices: [
            {
              label: 'กลิ่นคาวแบบนั้น... มีใครป่วยบนเรือหรือเปล่าครับแม่?',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'แม่พุดซ้อน',
                    role: 'แม่ค้าตลาดน้ำอโยธยา',
                    portrait: 'vendor',
                    text: 'แม่ก็ไม่กล้าพายเข้าไปใกล้หรอกพ่อมั่น... เมื่อคืนคนพายเรือผ่านยังได้ยินเสียงครืดคราดเหมือนคนลากขาอยู่ในท้องเรือ ลองพายไปดูห่างๆ แล้วรีบไปแจ้งขุนรามเถิดนะ',
                  },
                ]),
            },
            {
              label: 'ขอบคุณครับแม่ เดี๋ยวผมเอาถังน้ำติดเรือไปด้วย',
            },
          ],
        },
      ]);
      return;
    }
    this.startDialogue([
      {
        speaker: 'แม่พุดซ้อน',
        role: 'แม่ค้าตลาดน้ำอโยธยา',
        portrait: 'vendor',
        text: 'พวกแม่ค้าแถวนี้ใจคอไม่ดีเลยพ่อมั่น เห็นควันธูปแปลกๆ แถวท่าน้ำทางซ้ายตอนพลบค่ำ อย่าเข้าไปใกล้คนเดียวหากไม่มีอาวุธติดตัวนะจ๊ะ',
      },
    ]);
  }

  private interactSampan(): void {
    const f = this.state.flags;
    if (!f.talkedPhudsornIntro) {
      this.showToast('เรือสำเภาต่างถิ่นจอดปิดม่านมิดชิด ยังไม่รู้ต้นสายปลายเหตุ ลองถามข่าวที่ตลาดน้ำอโยธยาก่อน');
      return;
    }
    this.runHorrorMiniGame(
      'stealth_search',
      '🔎 ลอบค้นระวางเรือสำเภาต่างถิ่น',
      'ได้ยินเสียงไอแห้งๆ กับเสียงฝีเท้าอยู่ใต้ท้องเรือ! กดค้างเพื่อตรวจห่อผ้าและรอยลาก — หยุดมือทันทีเมื่อมีคนขยับตัว!',
      () => {
        f.inspectedSampan = true;
        this.addClue('ch4_clue_sampan');
        this.saveGame();
        this.startDialogue([
          {
            speaker: 'มั่น',
            role: 'ศิษย์ช่างตีดาบ',
            portrait: 'player',
            text: 'เหม็นกลิ่นสาบคล้ายน้ำเหลืองปนน้ำเกลือ... บนกระดานเรือไม่มีคนเฝ้า มีแต่รอยลากของหนักเปื้อนคราบดำมุ่งหน้าเลียบกำแพงเมืองไปทางทิศตะวันออก! เรื่องนี้ไม่ชอบมาพากล ต้องไปแจ้งขุนรามที่ประตูชัยให้รู้เรื่องเสียแล้ว',
          },
        ]);
      },
      () => {
        this.state.hp = Math.max(15, this.state.hp - 12);
        this.showToast('เกือบถูกคนป่วยติดเชื้อบนเรือกระโจนใส่! ถอยมาตั้งหลักก่อน (-12 เลือด)');
      }
    );
  }

  private interactKhunRam(): void {
    const f = this.state.flags;
    if (!f.inspectedSampan) {
      this.startDialogue([
        {
          speaker: 'ขุนราม',
          role: 'นายทวารประตูชัย & ค่ายช้างศึก',
          portrait: 'uncle',
          text: 'หยุดก่อนไอ้หนุ่ม! นี่เขตค่ายทหารช้างศึก ถ้ายังไม่มีธุระราชการหรือใบส่งดาบจากโรงตีลุงสิน ก็อย่ามายืนเกะกะหน้าประตูค่าย',
        },
      ]);
      return;
    }
    if (!f.talkedKhunRamIntro) {
      f.talkedKhunRamIntro = true;
      this.addClue('ch4_clue_bandit');
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'ขุนราม (ขมวดคิ้วแน่น)',
          role: 'นายทวารประตูชัย & ค่ายช้างศึก',
          portrait: 'uncle',
          text: 'เรือสำเภาไร้ลูกเรืองั้นรึ... อย่าเพิ่งพูดโผงผางให้ไพร่บ้านพลเมืองแตกตื่นเชียวไอ้มั่น เมื่อคืนพลลาดตระเวนของข้าก็เพิ่งเห็นเงาคนแปลกหน้าป้วนเปี้ยนแถวกำแพงฝั่งตะวันออก ช่วงนี้คนริมคลองล้มป่วยไข้ลงหลายเรือนจนพระสงฆ์ต้องสวดมนต์อยู่แถววัดไชยฯ เอ็งผ่านไปทางนั้นก็ช่วยดูลาดเลาให้เงียบเชียบด้วย',
          choices: [
            {
              label: 'เงาคนแปลกหน้าแถวกำแพงตะวันออกมันมุ่งหน้าไปทางไหนครับนายท่าน?',
              action: () => {
                const rel = adjustNpcRelation('ch4', 'khun_ram', { trustDelta: 2, note: 'รายงานเหตุเรือสำเภาให้ขุนราม' });
                this.showToast(`🤝 ความไว้ใจขุนราม +${rel.trust}`);
                this.startDialogue([
                  {
                    speaker: 'ขุนราม',
                    role: 'นายทวารประตูชัย & ค่ายช้างศึก',
                    portrait: 'uncle',
                    text: 'มันลัดเลาะไปทางคลองวัดไชยวัฒนารามและป่าช้านอกกำแพงฝั่งขวา! ก่อนเข้าไปให้แวะกราบหลวงตาคงที่วัดไชยฯ ขอเครื่องคุ้มครองเสียก่อนนะไอ้มั่น',
                  },
                ]);
              },
            },
            {
              label: 'รับคำสั่งครับขุนราม เดี๋ยวข้าจะรีบไปดูที่วัดไชยฯ ครับ',
            },
          ],
        },
      ]);
      return;
    }
    this.startDialogue([
      {
        speaker: 'ขุนราม',
        role: 'นายทวารประตูชัย & ค่ายช้างศึก',
        portrait: 'uncle',
        text: 'ทหารยามกำลังตรวจตราตามป้อมประตู ถ้าพบเหตุร้ายนอกกำแพงฝั่งวัดไชยฯ ให้รีบมาแจ้งข้าทันที',
      },
    ]);
  }

  private interactMonk(): void {
    const f = this.state.flags;
    if (!f.talkedKhunRamIntro) {
      this.startDialogue([
        {
          speaker: 'หลวงตาคง',
          role: 'เจ้าอาวาสวัดไชยวัฒนาราม',
          portrait: 'uncle',
          text: 'เจริญพรโยมมั่น ขยันขันแข็งฝึกฝนวิชาช่างตีดาบดีแล้วแต่อย่าได้ประมาทในวัยและความสงบสุข หากว่างเว้นจากการงานก็หมั่นแวะมาฟังธรรมเจริญสติที่วัดเถิด',
        },
      ]);
      return;
    }
    if (!f.talkedMonkIntro) {
      f.talkedMonkIntro = true;
      this.addItem('holy_water');
      this.addItem('biakae_amulet');
      this.state.hp = 100;
      this.state.sanity = 100;
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'หลวงตาคง (ถอนหายใจยาว)',
          role: 'เจ้าอาวาสวัดไชยวัฒนาราม',
          portrait: 'uncle',
          text: 'โยมก็เห็นความผิดปกติริมน้ำมาด้วยตัวเองแล้วสินะ... เมื่อคืนมีทหารกรมท่าแอบหามหีบและผู้ป่วยตัวเย็นซีดเข้าไปเก็บไว้ใน **เรือนกักกันโรคห่านอกประตูผี (+171 ม.)** เงียบๆ อาตมาสงสัยว่าทางการกำลังปกปิดความจริงบางอย่าง พกเบี้ยแก้กับน้ำมนต์นี้ติดกายไว้ แล้วลองแอบไปตรวจหาบัญชีลับในเรือนกักกันดูเถิดโยม',
          choices: [
            {
              label: 'กราบนมัสการครับหลวงตา น้ำมนต์กับเบี้ยแก้ใช้ยังไงครับ?',
              action: () =>
                this.startDialogue([
                  {
                    speaker: 'หลวงตาคง',
                    role: 'เจ้าอาวาสวัดไชยวัฒนาราม',
                    portrait: 'uncle',
                    text: 'กดใช้น้ำมนต์จากช่องไอเทมเพื่อล้างพิษและเรียกสติคืน ส่วนเบี้ยแก้จะช่วยคุ้มครองจิตใจยามเผชิญผีร้ายนอกกำแพงเมืองจงตั้งสติให้มั่นเถิด',
                  },
                ]),
            },
            {
              label: 'รับพรครับหลวงตา ผมจะไปสืบประตูผีต่อ',
            },
          ],
        },
      ]);
      return;
    }
    this.addItem('holy_water');
    this.state.hp = Math.min(100, this.state.hp + 40);
    this.state.sanity = 100;
    this.sound.playTempleBell();
    this.saveGame();
    this.showToast('หลวงตาคงประพรมน้ำพระพุทธมนต์ ฟื้นกำลังใจเต็ม 100%!');
  }

  private finishChapter(ending: EndingType): void {
    this.state.flags.endingReached = ending;
    this.saveGame();
    const afterCut = () => {
      this.modalOpen = true;
      this.modalTitle.textContent =
        ending === 'true'
          ? 'ฉากจบวีรชน: ผู้กอบกู้กรุงอโยธยา'
          : ending === 'normal'
            ? 'ฉากจบรอดชีวิต: ล่องนาวาฝ่าเพลิงห่า'
            : 'กรุงศรีฯ สิ้นแสงใต้คมเขี้ยวห่า';
      const rescued = this.state.rescuedIds.length;
      const fires = this.state.extinguishedFireIds.length;
      const rank = evaluateChapterRank({
        chapterId: 'ch4',
        endingType: ending,
        cluesFound: this.state.clues.length,
        totalClues: CH4_CLUES.length,
        sanity: this.state.hp,
      });
      this.modalBody.innerHTML =
        ending === 'bad'
          ? `<p>เจ้ามั่นล้มลงท่ามกลางเพลิงจลาจลและฝูงผีห่าอโยธยา...</p>${rank.summaryHtml}<div style="margin-top:14px;display:flex;gap:10px;justify-content:flex-end"><button id="ch4-retry" class="primary-btn">ลุกขึ้นสู้ใหม่ (จุดเซฟล่าสุด)</button><button id="ch4-menu" class="secondary-btn">กลับหน้าแรก</button></div>`
          : `<p>${ending === 'true' ? 'เจ้ามั่นปราบขุนโจรเสือคำ ดับเพลิงเผาเมืองทั้ง ๔ จุด ช่วยชาวบ้านไว้ได้ ' + rescued + ' ชีวิต และนำไต้ไฟกับน้ำพระพุทธมนต์ชำระล้างหลุมศพใหญ่จนเชื้อห่ามอดดับ คืนความสงบสู่กรุงอโยธยา!' : 'เจ้ามั่นนำชาวบ้านผู้รอดชีวิต ' + rescued + ' คนฝ่าเพลิงจลาจลลงเรือสำเภาอพยพพ้นภัยโรคห่าได้สำเร็จ!'}</p>${rank.summaryHtml}<p style="color:#d6b984;margin-top:8px">• ชาวบ้านที่รอดปลอดภัย: ${rescued} คน • ไฟที่ดับ: ${fires}/4 จุด • เบาะแส: ${this.state.clues.length}/${Object.keys(CH4_CLUES).length}</p><div style="margin-top:14px;display:flex;gap:10px;justify-content:flex-end"><button id="ch4-replay" class="secondary-btn">เล่นบทที่ ๔ ใหม่</button><button id="ch4-menu" class="primary-btn">กลับหน้าแรก</button></div>`;
      this.modalBackdrop.classList.remove('hidden');
      document.getElementById('ch4-retry')?.addEventListener('click', () => {
        this.state.flags.endingReached = null;
        this.closeModal();
        this.state.hp = 100;
        this.state.sanity = 85;
        this.rebuildPhaseActorsFromSave();
      });
      document.getElementById('ch4-replay')?.addEventListener('click', () => {
        this.state.flags.endingReached = null;
        this.closeModal();
        this.startNewGame();
      });
      document.getElementById('ch4-menu')?.addEventListener('click', () => {
        this.state.flags.endingReached = null;
        this.closeModal();
        this.onExitToMenu();
      });
    };

    if (ending !== 'bad') {
      this.playCutscene('ayutthaya_purify', afterCut);
    } else {
      afterCut();
    }
  }

  private tryInteract(): void {
    const act = this.getNearestAction();
    if (act) {
      this.sound.playUIClick();
      act.run();
    } else {
      this.showToast('ไม่มีจุดโต้ตอบใกล้ตัว — เดินไปใกล้ชาวบ้าน ท่าน้ำ หรือกองไฟ');
    }
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (this.cutscene.isPlaying()) return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    const paused = this.modalOpen || this.activeDialogue.length > 0 || Boolean(this.state.flags.endingReached);
    let moving = false;

    if (this.comboWindowTimer > 0) this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
    if (this.parryWindowTimer > 0) this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    if (this.parryCd > 0) this.parryCd = Math.max(0, this.parryCd - dt);
    if (this.bladeBuffTimer > 0) this.bladeBuffTimer = Math.max(0, this.bladeBuffTimer - dt);
    if (this.dmgVignetteTimer > 0) this.dmgVignetteTimer = Math.max(0, this.dmgVignetteTimer - dt);
    if (this.dmgVignetteEl) {
      const bleedOpacity = this.bleedingTimer > 0 ? 0.28 + Math.sin(now * 0.008) * 0.1 : 0;
      this.dmgVignetteEl.style.opacity = String(Math.min(0.85, Math.max(bleedOpacity, this.dmgVignetteTimer * 1.3)));
    }

    if (!paused) {
      if (this.bleedingTimer > 0) {
        this.bleedingTimer = Math.max(0, this.bleedingTimer - dt);
        this.state.hp = Math.max(1, this.state.hp - 1.35 * dt);
      }
      let dir = 0;
      if (this.codes.has('KeyA') || this.codes.has('ArrowLeft')) dir -= 1;
      if (this.codes.has('KeyD') || this.codes.has('ArrowRight')) dir += 1;
      if (this.touchMoveDir !== 0) dir = this.touchMoveDir;

      const sprinting = (this.codes.has('ShiftLeft') || this.codes.has('ShiftRight') || this.isSprintingTouch) && this.state.stamina > 2;
      if (dir !== 0) {
        moving = true;
        this.playerFacing = dir > 0 ? 1 : -1;
        const baseSpeed = this.state.isRowing ? 8.6 : this.state.isRidingHorse ? 9.4 : sprinting ? 7.2 : 4.8;
        const rLimit = this.currentRoom !== 'outside' ? CH4_ROOM_META[this.currentRoom].halfW - 1.2 : 0;
        const minBound = this.currentRoom !== 'outside' ? -rLimit : CH4_MIN_X + 1.5;
        const maxBound = this.currentRoom !== 'outside' ? rLimit : CH4_MAX_X - 1.5;
        this.state.x = Math.max(minBound, Math.min(maxBound, this.state.x + dir * baseSpeed * dt));
        if (sprinting && !this.state.isRowing) this.state.stamina = Math.max(0, this.state.stamina - 16 * dt);
      } else {
        this.state.stamina = Math.min(100, this.state.stamina + 18 * dt);
      }

      if (this.swordCd > 0) this.swordCd -= dt;
      if (this.bowCd > 0) this.bowCd -= dt;
      if (this.state.arrows < 6) {
        this.arrowRegenTimer += dt;
        if (this.arrowRegenTimer >= 6.5) {
          this.arrowRegenTimer = 0;
          this.state.arrows++;
        }
      }

      this.updateCombat(dt);

      // Periodic cemetery Preta cry ONLY when near cemetery pit at night (never leaks to other chapters!)
      const hr = (this.state.gameMinutes % 1440) / 60;
      if ((hr >= 18.5 || hr < 5.5) && this.state.x >= 136) {
        this.pretaSoundTimer -= dt;
        if (this.pretaSoundTimer <= 0) {
          this.pretaSoundTimer = 14 + Math.random() * 10;
          this.sound.playPretaWail();
        }
      }

      this.state.gameMinutes += dt * (this.state.flags.act === 1 ? 1.8 : 2.6);
      if (this.state.gameMinutes >= 1440) this.state.gameMinutes -= 1440;
      const wHr = this.state.gameMinutes / 60;
      this.state.weather =
        this.state.flags.act >= 4
          ? 'storm'
          : this.state.flags.act === 3
            ? wHr >= 19.5 || wHr < 4.5
              ? 'storm'
              : 'windy'
            : this.state.flags.act === 2
              ? wHr >= 15 && wHr < 19
                ? 'rain'
                : 'windy'
              : wHr >= 16.8 && wHr < 18.2
                ? 'rain'
                : wHr >= 12.5 && wHr < 16.8
                  ? 'windy'
                  : 'clear';
    }

    const mood: AyutthayaMood =
      this.state.flags.act === 1
        ? 'prosperous'
        : this.state.flags.act === 2
          ? 'plague'
          : this.state.flags.act === 3
            ? 'riot'
            : 'climax';

    this.world.update(
      dt,
      this.state.x,
      this.playerFacing,
      moving,
      this.state.isRowing,
      Boolean(this.state.isRidingHorse),
      this.state.torchOn,
      this.state.inventory.includes('namphi_sword'),
      this.state.gameMinutes,
      this.state.weather,
      mood,
      this.currentRoom
    );

    const period = this.getPeriod();
    const musicHr = (this.state.gameMinutes % 1440) / 60;
    this.sound.updateAmbience(dt, this.state.weather, period, this.state.sanity, 0 as FloorIndex, this.state.flags.act >= 3, false);
    this.sound.updateAyutthayaMusic(
      dt,
      mood,
      musicHr >= 18.5 || musicHr < 5.5,
      this.currentRoom === 'royal_palace' || this.currentRoom === 'temple_ubosot'
    );

    const near = !paused ? this.getNearestAction() : null;
    if (near) {
      this.interactPrompt.classList.remove('hidden');
      this.interactLabel.textContent = near.label;
    } else {
      this.interactPrompt.classList.add('hidden');
    }

    this.updateHUD();
  }

  private updateCombat(dt: number): void {
    if (this.currentRoom !== 'outside') return;
    // Update arrow bolts hitting enemies cleanly
    const enemies = this.world.getEnemyViews();
    this.world.getProjectiles().forEach((proj) => {
      if (!proj.active) return;
      proj.x += proj.vx * dt;
      proj.mesh.position.x = proj.x;
      if (Math.abs(proj.x - this.state.x) > 15) {
        proj.active = false;
        proj.mesh.visible = false;
        return;
      }
      for (const ev of enemies) {
        if (ev.alive && Math.abs(ev.x - proj.x) < 1.05) {
          proj.active = false;
          proj.mesh.visible = false;
          const bDmg = this.bladeBuffTimer > 0 ? 44 : 34;
          ev.hp = Math.max(0, ev.hp - bDmg);
          ev.flashTimer = 0.24;
          ev.x += Math.sign(proj.vx) * 1.1;
          this.world.triggerHitImpact(ev.x, Math.sign(proj.vx), false, ev.hp <= 0);
          this.showCombatFloat(`ธนู -${bDmg}`, '#fde047');
          this.sound.playSwordHit();
          if (ev.hp <= 0) {
            ev.alive = false;
            this.onEnemyDefeated(ev.kind);
          }
          break;
        }
      }
    });

    // Enemy pursuit, wind-up telegraph & combat strikes against survivors or player
    this.enemyAtkClock += dt;
    const attackTick = this.enemyAtkClock >= 1.5;
    if (attackTick) this.enemyAtkClock = 0;

    const survivors = this.world.getSurvivorViews();
    enemies.forEach((ev) => {
      if (!ev.alive) return;
      if (ev.stunTimer > 0) {
        ev.windUp = 0;
        return;
      }
      let targetX: number | null = null;
      let targetSurv: (typeof survivors)[number] | null = null;

      // Nearest un-rescued alive survivor within 12m
      for (const sv of survivors) {
        if (sv.alive && !sv.rescued && Math.abs(sv.x - ev.x) < 12) {
          targetX = sv.x;
          targetSurv = sv;
          break;
        }
      }
      // Or target player if on land within 16m
      const distPlayer = Math.abs(this.state.x - ev.x);
      if (targetX === null && !this.state.isRowing && distPlayer < 16) {
        targetX = this.state.x;
      }

      if (targetX !== null) {
        const dx = targetX - ev.x;
        ev.dir = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 1.45) {
          ev.windUp = Math.max(0, ev.windUp - dt * 2);
          const spd = ev.kind === 'phee_ha' ? 2.15 : ev.kind === 'suea_kham' ? 3.2 : 2.85;
          ev.x += ev.dir * spd * dt;
        } else {
          ev.windUp = Math.min(1, ev.windUp + dt * 1.45);
          if (attackTick) {
            ev.windUp = 0;
            if (targetSurv) {
              targetSurv.hp = Math.max(0, targetSurv.hp - 4);
              if (targetSurv.hp <= 0) {
                targetSurv.alive = false;
                if (!this.state.deadIds.includes(targetSurv.id)) this.state.deadIds.push(targetSurv.id);
                this.showToast(`⚠️ ${targetSurv.name} ถูกทำร้ายจนสิ้นใจแล้ว!`);
                this.checkActProgression();
              }
            } else if (!this.state.isRowing && distPlayer < 1.9) {
              if (this.parryWindowTimer > 0) {
                ev.stunTimer = 2.0;
                this.world.triggerParryGuard(this.state.x, ev.dir, true);
                this.sound.playSwordHit();
                this.showCombatFloat('ปัดดาบสำเร็จ!', '#38bdf8');
                return;
              }
              const rawDmg = ev.kind === 'suea_kham' ? 16 : 11;
              const dmg = this.state.inventory.includes('biakae_amulet') ? Math.ceil(rawDmg * 0.65) : rawDmg;
              this.state.hp = Math.max(0, this.state.hp - dmg);
              this.dmgVignetteTimer = 0.55;
              this.bleedingTimer = Math.max(this.bleedingTimer, 7.0);
              this.world.triggerPlayerHurt(this.state.x, ev.dir);
              this.sound.playHurt();
              this.showCombatFloat(`-${dmg} บาดเจ็บ!`, '#ef4444');
              if (this.state.hp <= 0) {
                this.finishChapter('bad');
              }
            }
          }
        }
      }
    });
  }

  private getPeriod(): TimePeriod {
    const h = (this.state.gameMinutes % 1440) / 60;
    if (h < 6) return 'dawn';
    if (h < 12) return 'morning';
    if (h < 17) return 'noon';
    if (h < 19.5) return 'evening';
    return 'night';
  }

  private getObjectiveTarget(): { text: string; targetX: number } {
    const f = this.state.flags;
    if (f.act === 1) {
      if (!f.talkedSmithIntro) return { text: 'คุยกับลุงสินที่โรงตีดาบรับอาวุธ', targetX: -81.5 };
      if (!f.practicedSword) return { text: 'ฝึกฟันหุ่นฟางข้างโรงตีดาบ [F]', targetX: -77.5 };
      if (!f.talkedPhudsornIntro) return { text: 'ล่องเรือหรือเดินไปตลาดน้ำอโยธยา (-157 ม.)', targetX: -157 };
      if (!f.inspectedSampan) return { text: 'ตรวจเรือสำเภาสินค้าน่านน้ำ (-174 ม.)', targetX: -174 };
      if (!f.talkedKhunRamIntro) return { text: 'เข้าประตูชัยไปพบขุนรามค่ายทหารช้างศึก', targetX: 11.5 };
      if (!f.talkedMonkIntro) return { text: 'ผ่านวังหลวงไปกราบหลวงตาคงวัดไชยฯ', targetX: 136 };
      if (!f.inspectedInfirmaryManifest) return { text: 'แอบเข้าเรือนกักกันโรคห่า (+171 ม.) ตรวจหาบัญชีลับ', targetX: 171.5 };
      if (!f.confrontedPhrayaWichai) return { text: 'นำสมุดบัญชีสินบนกลับไปคาดคั้นพระยาวิชัย (-37 ม.)', targetX: -37.2 };
      return { text: 'ออกประตูผีตรวจดูหลุมศพใหญ่ป่าช้า (+160 ม.)', targetX: 160 };
    }
    if (f.act === 2) {
      const e = this.world.getEnemyViews().find((v) => v.alive);
      if (e) return { text: 'ฟัน [F]/ยิง [G] ปราบผีห่า & ช่วยชาวบ้าน', targetX: e.x };
    }
    if (f.act === 3) {
      const fire = this.world.getFireViews().find((fv) => fv.active && !fv.extinguished);
      if (fire) return { text: `รีบดับ${fire.label} [E] & ปราบโจร`, targetX: fire.x };
      const surv = this.world.getSurvivorViews().find((sv) => sv.alive && !sv.rescued);
      if (surv) return { text: `ช่วยคุ้มกัน ${surv.name} เข้าวัด`, targetX: surv.x };
      const e = this.world.getEnemyViews().find((v) => v.alive);
      if (e) return { text: 'ปราบโจรและผีห่าที่เหลือ', targetX: e.x };
    }
    if (!f.sueaKhamDefeated) return { text: 'ปราบขุนโจรเสือคำหน้าหลุมศพ (+148 ม.)', targetX: 148 };
    return { text: 'ชำระหลุมศพใหญ่ (+160) หรือขึ้นสำเภาอพยพ (+178)', targetX: 160 };
  }

  private lastHudExtraSig = '';
  private lastTouchBikeSig = '';

  private updateHUD(): void {
    const mins = Math.floor(this.state.gameMinutes % 1440);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    this.hudClock.textContent = `${hh}:${mm}`;

    const actNames: Record<number, string> = { 1: 'อยุธยารุ่งเรือง', 2: 'โรคห่าระบาด', 3: 'โจรจลาจลเผาเมือง', 4: 'ศึกหลุมศพใหญ่' };
    const weatherLabels: Record<typeof this.state.weather, string> = {
      clear: 'แดดอุ่น',
      windy: 'ลมโชย',
      rain: 'ฝนพรำ',
      storm: 'พายุฝน',
    };
    const moveLabel = this.state.isRowing ? 'พายเรือ' : this.state.isRidingHorse ? 'ขี่ม้า' : 'บนฝั่ง';
    this.hudPeriod.textContent = actNames[this.state.flags.act];
    this.hudWeather.textContent = `${weatherLabels[this.state.weather]} · ${moveLabel}`;
    const nearPier = PIER_XS.some((px) => Math.abs(px - this.state.x) < 4.2);
    const bikeSig = `${this.state.isRowing}_${nearPier}_${this.state.isRidingHorse}`;
    if (bikeSig !== this.lastTouchBikeSig) {
      this.lastTouchBikeSig = bikeSig;
      setTouchButtonIcon(
        this.touchBike,
        this.state.isRowing || nearPier ? 'boat' : 'horse',
        this.state.isRowing ? 'เรือ' : nearPier ? 'เรือ' : 'ขี่ม้า',
        this.state.isRowing || this.state.isRidingHorse
      );
    }

    const zone =
      this.currentRoom !== 'outside'
        ? CH4_ROOM_META[this.currentRoom].name
        : CH4_ZONE_NAMES.find((z) => this.state.x >= z.minX && this.state.x <= z.maxX)?.name ?? 'กรุงศรีอยุธยา';
    this.hudLocation.textContent = zone;
    if (this.hudExtra) {
      const hpRound = Math.round(this.state.hp);
      const bleeding = this.bleedingTimer > 0 ? 1 : 0;
      const buffed = this.bladeBuffTimer > 0 ? 1 : 0;
      const extraSig = `${hpRound}_${this.state.arrows}_${this.state.rescuedIds.length}_${this.state.extinguishedFireIds.length}_${bleeding}_${buffed}`;
      if (extraSig !== this.lastHudExtraSig) {
        this.lastHudExtraSig = extraSig;
        const stats = [
          hudStat('heart', `${hpRound}%`),
          hudStat('bow', `${this.state.arrows}`),
          hudStat('shield', `รอด ${this.state.rescuedIds.length}`),
          hudStat('water', `ดับไฟ ${this.state.extinguishedFireIds.length}/4`),
        ];
        if (bleeding) stats.push(hudStat('heart', 'เลือดออก([Q]ยา)'));
        if (buffed) stats.push(hudStat('torch', 'คมดาบ+35%'));
        this.hudExtra.innerHTML = stats.join('');
      }
    }
    this.hudSanityVal.textContent = `เลือด ${Math.round(this.state.hp)}%`;
    this.hudSanityFill.style.width = `${Math.max(0, Math.min(100, this.state.hp))}%`;

    const obj = this.getObjectiveTarget();
    const detective = isDetectiveModeEnabled();
    this.hudQuest.textContent = `ภารกิจ: ${detective ? obj.text.replace(/\s*\([+-]?\d+\s*ม\.\)/g, '') : obj.text}`;
    if (this.currentRoom !== 'outside') {
      this.hudNav.textContent = 'เดินชมด้านใน (◀ ประตูซ้ายเพื่อออกนอกอาคาร)';
    } else if (detective) {
      this.hudNav.textContent = 'โหมดสืบสวนสมจริง — อ่านเบาะแสจากสมุดบันทึก [N] และคำบอกเล่า';
    } else {
      const dx = obj.targetX - this.state.x;
      this.hudNav.textContent =
        Math.abs(dx) < 3.5 ? 'อยู่ใกล้เป้าหมายแล้ว' : `${dx > 0 ? 'ไปทางขวา ▶' : '◀ ไปทางซ้าย'} (${Math.round(Math.abs(dx))} ม.)`;
    }
  }

  private renderInventory(): void {
    renderSharedInventoryBar({
      invBar: this.invBar,
      modalBody: this.modalBody,
      items: this.state.inventory,
      getMeta: (id) => {
        const it = CH4_ITEMS[id];
        return it ? { name: it.name, description: it.description, active: id === 'resin_torch' && this.state.torchOn } : undefined;
      },
      getIconUrl: (id) => drawCh4ItemIconDataUrl(CH4_ITEMS[id]?.icon ?? id),
      onUse: (id) => this.useItem(id),
      onReorder: (order) => {
        this.state.inventory = order;
        this.saveGame();
        this.renderInventory();
      },
      onOpenModal: (title, html) => {
        this.modalOpen = true;
        this.modalTitle.textContent = title;
        this.modalBody.innerHTML = html;
        this.modalBackdrop.classList.remove('hidden');
      },
      onCloseModal: () => this.closeModal(),
      onPlayClick: () => this.sound.playUIClick(),
    });
  }

  private startDialogue(lines: DialogueLine[]): void {
    this.activeDialogue = lines;
    this.currentLineIdx = 0;
    this.codes.clear();
    this.touchMoveDir = 0;
    this.renderDialogueLine();
  }

  private renderDialogueLine(): void {
    const line = this.activeDialogue[this.currentLineIdx];
    if (!line) {
      this.closeDialogue();
      return;
    }
    this.dialogueBox.classList.remove('hidden');
    this.dialogueSpeaker.textContent = line.speaker;
    this.dialogueRole.textContent = line.role;
    this.dialogueText.textContent = line.text;
    const pKind: Ch4CharacterKind = line.portrait === 'player' ? 'man' : line.portrait === 'vendor' ? 'phudsorn' : line.portrait === 'uncle' ? 'smith' : 'narrator';
    drawCh4CharacterCanvas(this.dialoguePortrait.getContext('2d')!, pKind, 0, 96, 96);
    speakDialogueLine(line.speaker, line.role, line.text, line.portrait, this.sound.isMuted());

    this.dialogueChoices.innerHTML = '';
    if (line.choices && line.choices.length > 0) {
      this.dialogueContinue.classList.add('hidden');
      line.choices.forEach((ch) => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn';
        btn.textContent = `> ${ch.label}`;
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
    const cur = this.activeDialogue[this.currentLineIdx];
    if (cur?.choices?.length) return;
    cur?.onFinish?.();
    this.currentLineIdx++;
    if (this.currentLineIdx >= this.activeDialogue.length) {
      this.closeDialogue();
    } else {
      this.renderDialogueLine();
    }
  }

  private closeDialogue(): void {
    this.activeDialogue = [];
    this.dialogueBox.classList.add('hidden');
    stopVoiceActing();
  }

  private openRulesModal(): void {
    this.modalOpen = true;
    this.modalTitle.textContent = 'กฎเอาชีวิตรอดกรุงอโยธยายามวิกฤต';
    this.modalBody.innerHTML = `<ul class="rules-list">${CH4_RULES.map((r) => `<li>${r}</li>`).join('')}</ul>`;
    this.modalBackdrop.classList.remove('hidden');
  }

  private openNotebookModal(): void {
    this.modalOpen = true;
    this.modalTitle.textContent = `บันทึกเหตุการณ์อโยธยา (${this.state.clues.length}/${CH4_CLUES.length})`;
    const items = this.state.clues.map((cid) => CH4_CLUES.find((c) => c.id === cid)).filter(Boolean);
    this.modalBody.innerHTML = items.length
      ? items.map((c) => `<div class="clue-item"><strong>${c!.title}</strong><p>${c!.detail}</p></div>`).join('')
      : '<p>ยังไม่มีบันทึกเหตุการณ์ ออกเดินสำรวจตลาดท่าเรือ โรงตีดาบ และวัดมหาธาตุ</p>';
    this.modalBackdrop.classList.remove('hidden');
  }

  private openMapModal(): void {
    this.modalOpen = true;
    this.modalTitle.textContent = 'แผนที่ราชอาณาจักรอโยธยา (๓๘๐ เมตร)';
    this.modalBody.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;font-size:0.88rem">
      <div>${iconLabel('compass', `ตำแหน่งปัจจุบัน: <strong>${Math.round(this.state.x)} ม.</strong> (${this.state.isRowing ? 'กำลังพายเรือในคลอง' : 'อยู่บนบก'})`)}</div>
      <div>${iconLabel('boat', '<strong>-174 ถึง -135 ม. ท่าเรือสำเภา &amp; ตลาดน้ำอโยธยา</strong> — แพค้าขายและเรือประทุน')}</div>
      <div>${iconLabel('hammer', '<strong>-82 ม. ชุมชนนาข้าว &amp; โรงตีดาบลุงสิน</strong> — ตีดาบเหล็กน้ำพี้ หน้าไม้ &amp; เติมยา')}</div>
      <div>${iconLabel('home', '<strong>-38 ม. เรือนหมู่ขุนนางพระยาวิชัย</strong> — คฤหาสน์เรือนไทยในกำแพง')}</div>
      <div>${iconLabel('shield', '<strong>+10 ถึง +35 ม. ประตูชัยกำแพงพระนคร &amp; กองช้างศึก</strong> — ค่ายทหารขุนราม')}</div>
      <div>${iconLabel('charm', '<strong>+66 ม. พระบรมมหาราชวังอโยธยา</strong> — พระที่นั่งสรรเพชญ์ อุทยานสระบัว &amp; สุพรรณหงส์')}</div>
      <div>${iconLabel('flame', '<strong>+102 ถึง +136 ม. วัดพระศรีสรรเพชญ์ &amp; วัดไชยฯ ๕ ยอด</strong> — เขตอภัยทานปลอดภัย')}</div>
      <div>${iconLabel('alert', '<strong>+160 ม. ป่าช้าหลุมศพใหญ่ (หลังประตูผี) • +171.5 ม. โรงทานหมอหลวง &amp; +178 ม. กองสำเภาอพยพ</strong>')}</div>
      <button type="button" class="primary-btn" id="map-open-mg" style="margin-top:6px">${iconLabel('sword', 'เปิดเล่นมินิเกมกรุงศรีอยุธยา (3 เกม) [J]')}</button>
    </div>`;
    document.getElementById('map-open-mg')?.addEventListener('click', () => this.openMiniGameHub());
    this.modalBackdrop.classList.remove('hidden');
  }

  private closeModal(): void {
    const wasEnding = Boolean(this.state.flags.endingReached);
    this.miniGameCleanup?.();
    this.miniGameCleanup = null;
    this.modalOpen = false;
    this.modalBackdrop.classList.add('hidden');
    if (wasEnding) {
      this.state.flags.endingReached = null;
      if (this.state.hp <= 0) {
        this.state.hp = 100;
        this.state.sanity = 85;
        this.rebuildPhaseActorsFromSave();
      }
      this.updateHUD();
      this.showToast('กลับสู่การเล่นต่อ (เปิด ตั้งค่า เพื่อกลับหน้าหลักได้ตลอด)');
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

  private showCombatFloat(text: string, color: string): void {
    const el = document.createElement('div');
    el.className = 'ch4-combat-float';
    el.textContent = text;
    el.style.color = color;
    el.style.left = `${44 + Math.random() * 12}%`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 750);
  }

  private showToast(msg: string): void {
    showSharedToast(this.toastContainer, msg, false, 3400);
  }
}
