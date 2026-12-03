import { SoundEngine } from '../audio/SoundEngine';
import { speakDialogueLine, stopVoiceActing } from '../audio/VoiceActor';
import { CutscenePlayer } from '../ui/CutscenePlayer';
import { clearDialogueHistory } from '../ui/DialogueEnhancer';
import { hudStat, iconLabel, setTouchButtonIcon } from '../ui/HudIcons';
import { CH6_MAX_X, CH6_MIN_X, Ch6VillagerRenderState, Chapter6World } from '../world/Chapter6World';
import { adjustNpcRelation, evaluateChapterRank, formatRelationBadge, getNpcRelation, resetChapterRelations } from './NpcTrustSystem';
import { formatClock24, isTouchControlViewport, showSharedToast } from './SharedGameUtils';

const CH6_SAVE_KEY = 'reuan_chan_ch6_save_v1';

type VillagerId = 'villager_a' | 'villager_b' | 'villager_c' | 'villager_d';

interface Ch6DialogueChoice {
  label: string;
  action: () => void;
}

interface Ch6DialogueLine {
  speaker: string;
  role: string;
  text: string;
  choices?: Ch6DialogueChoice[];
}

interface VillagerReplySet {
  polite: { innocent: string; suspect: string };
  press: { innocent: string; suspect: string };
  test: { innocent: string; suspect: string };
}

interface VillagerInfo {
  id: VillagerId;
  name: string;
  x: number;
  facing: 1 | -1;
  innocentAct1: [string, string];
  suspectAct1: [string, string];
  innocentAct2: string;
  suspectAct2: string;
  hintAboutMe: string;
  replies: VillagerReplySet;
}

const VILLAGERS: VillagerInfo[] = [
  {
    id: 'villager_a',
    name: 'ป้าสาย (แม่ค้าตลาด)',
    x: -29.0,
    facing: 1,
    innocentAct1: [
      'พ่อหนุ่มมาพอดีเลย! ตั้งแต่เมื่อคืนไก่ในเล้าหลังตลาดหายไปตั้งสามตัว เช้านี้ป้าเจอแค่ขนกับรอยเลือดเป็นทางยาวเลยลูก...',
      'ตอนตีสองป้าได้ยินเสียงคนเดินโซเซไปทางป่าไผ่ หมามันหอนเกรียวทั้งซอย ป้ายังไม่กล้าแง้มหน้าต่างดูเลย!',
    ],
    suspectAct1: [
      'เอ๊ะ... มาถามเซ้าซี้อะไรป้าแต่บ่าย! ป้าก็ขายของอยู่ตลาดนี่แหละ จะไปรู้เรื่องไก่หายได้ยังไง...',
      'อึก... เก็บกระเทียมกับสายสิญจน์ในกระเป๋าเอ็งไปไกลๆ เลยนะ! กลิ่นมันฉุนจนป้าเวียนหัวไปหมดแล้ว!',
    ],
    innocentAct2: 'เสียงกรีดร้องเมื่อกี้มาจากป่าไผ่แน่ๆ! ป้าเห็นเงาคนตัวสั่นวิ่งสวนมาทางนี้... รีบไปดูเถอะพ่อหนุ่ม!',
    suspectAct2: 'มะ... ไม่ใช่ป้านะ! เสียงร้องนั่นป้าไม่ได้ทำ... แต่อย่าเข้าใกล้ป้าเกินไป เดี๋ยวป้าอดใจไม่ไหว...',
    hintAboutMe: 'มีคนเห็น "ป้าสาย" แอบล้างคราบแดงๆ ที่มือหลังร้านตลาดตอนตีสอง และทำหน้าพะอืดพะอมเมื่อได้กลิ่นกระเทียม',
    replies: {
      polite: {
        innocent: 'ป้านั่งเก็บร้านจนดึกจริงๆ ลูก เห็นแต่คนเดินลัดเลาะไปทางซุ้มป่าช้าหลังตลาด ลองไปดูรอยเท้าแถวโต๊ะไม้หรือถามน้าเขียวดูสิ',
        suspect: 'ก็... ก็ป้านอนแต่หัวค่ำ! ไก่หายก็คงหมาคาบไปกินแหละน่า อย่าไปขุดคุ้ยให้เสียขวัญชาวบ้านเลยพ่อหนุ่ม!',
      },
      press: {
        innocent: 'แหม พูดจาเป็นตำรวจเชียว! มือป้ามีแต่คราบน้ำปลาพริกแกงไม่ได้เปื้อนเลือดสักหน่อย เอ้า ดูใกล้ๆ เลยก็ได้!',
        suspect: 'ว้าย! พูดอะไรปรักปรำคนแก่! ตีสองป้าแค่... แค่ลุกมาล้างมือล้างไม้เท่านั้นเอง อย่ามาจ้องตาป้าแบบนั้นนะ!!',
      },
      test: {
        innocent: 'กระเทียมสดดีจังลูก หอมฉุนใช้ได้เลย เอามาผัดกะเพราตอนเย็นคงอร่อย... เอ๊ะ แล้วสายสิญจน์นี่ของหลวงพี่หรือหมอธรรมล่ะ?',
        suspect: 'อ่อก!! เอาออกไปเดี๋ยวนี้!! กลิ่นกระเทียมบ้าบออะไรเนี่ย ป้าแสบจมูกจนจะอ้วกอยู่แล้ว!!',
      },
    },
  },
  {
    id: 'villager_b',
    name: 'ลุงมิ่ง (ชาวนา)',
    x: -94.0,
    facing: 1,
    innocentAct1: [
      'ลุงเพิ่งเดินกลับมาจากคันนาเมื่อกี้ เห็นรอยเท้าแปลกๆ แถวซุ้มประตูป่าช้า... มันไม่ใช่รอยเท้าคนเดินธรรมดา แต่มันเป็นรอยตะกุยสี่ขา!',
      'สมัยลุงยังหนุ่ม เคยเจอผีปอบอาละวาดทีนึง มันชอบสิงคนที่จิตอ่อนแล้วออกหากินตอนพลบค่ำ ระวังตัวไว้เด้อหล่า!',
    ],
    suspectAct1: [
      'ข... ข้าไม่ได้เดินไปแถวป่าช้าสักหน่อย! แดดบ่ายแค่นี้ทำไมมันร้อนแสบตาจังวะ...',
      'อย่าเอาไฟฉายมาส่องหน้าข้า! ตาข้าไม่ค่อยดี... ถ้าส่องอีกทีข้าไม่รับรองนะว่ามันจะเกิดอะไรขึ้น!',
    ],
    innocentAct2: 'ดูนั่นสิ! หมอกเริ่มลงจัดผิดปกติแล้ว ใครบางคนในหมู่บ้านกำลังจะคุมสติไม่อยู่แน่ๆ รีบไปเช็กกับหมอธรรมเร็ว!',
    suspectAct2: 'แฮ่ก... กลิ่นเลือดจากป่าไผ่มันลอยมาถึงนี่เลยว่ะ... ท้องข้ามันปั่นป่วนไปหมดแล้ว!',
    hintAboutMe: 'มีคนเห็น "ลุงมิ่ง" ยืนตัวสั่นตาขวางอยู่หน้าซุ้มประตูป่าช้าตอนโพล้เพล้ และหลบแสงไฟฉายตลอดเวลา',
    replies: {
      polite: {
        innocent: 'ลุงวิดน้ำเข้านาเสร็จก็รีบเข้าเรือนเลยหล่า แต่ตอนเดินผ่านเล้าไก่ท้ายทุ่ง เห็นไม้เล้าโดนฉีกเหมือนโดนสัตว์ร้ายกัด ลองแวะไปดูเถอะ',
        suspect: 'ก็... ก็ข้าไปไล่นกไล่หนูแถวคันนานั่นแหละ ทำไมต้องรายงานเอ็งทุกฝีก้าวด้วยวะ!',
      },
      press: {
        innocent: 'เอ็งสงสัยลุงเรอะ? ลุงอยู่นี่มาสี่สิบปีไม่เคยทำร้ายใคร ถ้าอยากรู้ความจริงก็ลองไปส่องรอยเล็บตรงท้ายนาดูเอง!',
        suspect: 'หุบปากนะไอ้หนุ่ม!! ข้าแค่ปวดหัวเลยตาขวาง... อย่ามาต้อนข้าจนมุม เดี๋ยวจะหาว่าคนแก่ไม่เตือน!',
      },
      test: {
        innocent: 'อืม สายสิญจน์ของหมอธรรมนี่ขลังดีแฮะ จับแล้วอุ่นใจ... ส่วนกระเทียมนี่ลุงก็เคี้ยวกินกับข้าวทุกวันอยู่แล้ว',
        suspect: 'ฮึ่ย!! ถอยไป!! อย่าเอาเส้นสายสิญจน์บ้าๆ นั่นมาแตะตัวข้า!! ผิวข้ามันแสบเหมือนโดนน้ำกรดราด!!',
      },
    },
  },
  {
    id: 'villager_c',
    name: 'น้าเขียว (สัปเหร่อ)',
    x: 56.0,
    facing: -1,
    innocentAct1: [
      'น้าเฝ้าซุ้มป่าช้าอยู่ตรงนี้ตั้งแต่เช้า แต่เมื่อคืนมีหลุมศพใหม่โดนคุ้ยดินจนกระจุย ทั้งที่ไม่มีหมาจรจัดหลงเข้ามาเลย',
      'คนเฒ่าคนแก่บอกว่าถ้าผีปอบหิวจัด มันจะมากินเครื่องในสัตว์ก่อน พอไม่พอก็จะเริ่มคุ้ยหลุมศพ... น่าขนลุกชะมัด!',
    ],
    suspectAct1: [
      'เฮอะ... ได้กลิ่นคาวเลือดเหรอ? ก็น้าเป็นสัปเหร่อ อยู่กับศพทั้งวันมันก็ต้องมีกลิ่นติดตัวบ้างสิวะ!',
      'ว่าแต่... คืนนี้เอ็งจะเดินกลับคนเดียวไหวเหรอพ่อหนุ่ม? เนื้อแน่นๆ อย่างเอ็งเนี่ย ผีปอบมันชอบนักแล... ฮึๆ',
    ],
    innocentAct2: 'เมื่อกี้มีเงาคลานสี่ขาพุ่งผ่านซุ้มประตูเข้าไปในป่าไผ่! น้าตัวแข็งทื่อขยับไม่ออกเลย!',
    suspectAct2: 'ใกล้ค่ำแล้ว... ในป่าช้านี่มันเงียบดีนะ เหมาะแก่การฉีกเนื้อกินเงียบๆ เลยว่าไหม!',
    hintAboutMe: 'มีคนได้กลิ่นคาวเลือดสดคลุ้งมาจาก "น้าเขียว" แถมแกไม่ยอมก้าวเข้าใกล้วงสายสิญจน์ศาลาหมอธรรมเลย',
    replies: {
      polite: {
        innocent: 'น้าเตรียมฟืนเผาศพไว้ข้างเมรุตั้งแต่เย็น หากเอ็งกลัวก็ไปขอน้ำมนต์หรือข้าวสารเสกจากหมอธรรมติดตัวไว้ก่อนมืดนะ',
        suspect: 'ไม่มีอะไรหรอกน่า... ดินหลุมศพมันแค่ยุบเพราะฝนเซาะ คิดมากไปเองทั้งนั้นแหละไอ้หนุ่ม',
      },
      press: {
        innocent: 'ไอ้หนุ่ม คิดว่าสัปเหร่ออย่างน้าเป็นผีหรือไง? เล็บน้าดำเพราะดินป่าช้า ไม่ได้เปื้อนเลือดไก่! ลองไปดูหลุมศพข้างในสิ!',
        suspect: 'เหอะๆ... ตาไวดีนี่หว่า แต่วันนี้ในป่าช้ามีแค่น้ากับเอ็งสองคน... ลองเดาดูสิว่าใครจะรอดออกไปก่อนมืด!',
      },
      test: {
        innocent: 'โห กลิ่นว่านกระเทียมกับสายสิญจน์แรงดีจัง น้าพกไว้กันผีป่าช้าเหมือนกัน เอ็งกำไว้ให้แน่นๆ นะคืนนี้',
        suspect: 'กร๊อดด... ชักช้า! เอาสายสิญจน์เน่าๆ นั่นออกไปให้พ้นหน้าน้า!! อย่ามาลองดีกับของสูงแถวป่าช้านะโว้ย!',
      },
    },
  },
  {
    id: 'villager_d',
    name: 'อีคำ (สาวโรงสี)',
    x: -3.5,
    facing: -1,
    innocentAct1: [
      'หนูกลัวจะตายอยู่แล้วพี่! เมื่อคืนตอนตีหนึ่งได้ยินเสียงเคี้ยวกร้วมๆ อยู่ข้างเล้าไก่ พอเปิดไฟดูก็เห็นแค่เงาหลังไวๆ',
      'พี่พกลูกซองมาด้วยใช่ไหมคะ? คืนนี้อย่าทิ้งชาวบ้านไปไหนนะ หนูรู้สึกเหมือนมีคนจ้องมาจากความมืดตลอดเวลาเลย!',
    ],
    suspectAct1: [
      'พี่ชายมาชวนคุยเหรอคะ? หนูไม่ได้ออกไปไหนเลยนะเมื่อคืน... แค่หิวดึกๆ เลยลงไปเดินเล่นหลังบ้านนิดเดียวเอง',
      'ฮิๆ... พี่ส่องไฟฉายมาทางหนูทำไมคะ? อยากเห็นตาหนูชัดๆ เหรอ... ระวังจะติดใจนะคะ',
    ],
    innocentAct2: 'กรี๊ดด!! พี่ได้ยินเสียงร้องจากป่าไผ่ไหมคะ?! หนูขาอ่อนไปหมดแล้ว!',
    suspectAct2: 'ฮิๆ... เสียงร้องนั่นน่าอร่อยจังเลยนะคะพี่... รอฟ้ามืดอีกนิดเถอะ เดี๋ยวหนูจะไปหาถึงที่เลย!',
    hintAboutMe: 'มีคนเห็น "อีคำ" ยืนจ้องเล้าไก่ตาไม่กะพริบกลางดึก และเงาของเธอบนพื้นดินไม่ยอมขยับตามตัว',
    replies: {
      polite: {
        innocent: 'หนูอยู่ช่วยแม่สีข้าวตั้งแต่เช้าจริงๆ ค่ะพี่ ถ้าพี่จะเดินเข้าป่าไผ่ระวังต้นตะเคียนกลางดงด้วยนะคะ ชาวบ้านลือว่ามันแรงมาก',
        suspect: 'หนูก็อยู่แต่ในโรงสีนี่แหละค่ะ... เอ๊ะ ทำไมพี่จ้องปากหนูจัง มีอะไรติดอยู่หรือคะ? ฮิๆ',
      },
      press: {
        innocent: 'พี่กล่าวหาหนูแบบนี้ได้ไงคะ?! หนูตัวแค่นี้จะไปฉีกไก่ดิบๆ กินได้ยังไง พี่ลองดูเงาหนูบนพื้นก็ได้มันยังขยับตามปกติเลย!',
        suspect: 'ว้าย... พี่ชายดุจังเลยนะคะ แต่ยิ่งพี่บีบคั้นหนู... ข้างในตัวหนูมันยิ่งอยากฉีกอกพี่ออกมาดูจังเลยค่ะ ฮิๆ!!',
      },
      test: {
        innocent: 'ว้าย กลิ่นกระเทียมฉุนจังเลยค่ะพี่! แต่หนูไม่กลัวหรอกค่ะ แม่หนูยังแขวนกระเทียมไว้หน้าประตูบ้านตั้งหลายพวงเลย',
        suspect: 'กรี๊ด!! เอาสายสิญจน์ออกไป!! แสบตา!! อย่าเอาขยะพวกนั้นมาโดนตัวหนูนะ... เดี๋ยวหนูจะกัดให้คอขาดเลย!!',
      },
    },
  },
];

interface Ch6SaveState {
  gameMinutes: number;
  x: number;
  sanity: number;
  flashlightOn: boolean;
  hostId: VillagerId;
  cluesFound: string[];
  accusedId: VillagerId | null;
  shotgunMag: number;
  shotgunReserve: number;
  holyCharms: number;
  pheePopHp: number;
  transformed: boolean;
}

export class Chapter6Engine {
  private world: Chapter6World;
  private sound: SoundEngine;
  private cutscene = new CutscenePlayer();
  private onExitToMenu: () => void;
  private ac = new AbortController();

  private state: Ch6SaveState;
  private running = false;
  private rafId = 0;
  private lastTime = 0;
  private facing: 1 | -1 = 1;
  private stamina = 100;
  private codes = new Set<string>();
  private modalOpen = false;

  private pheePopX = 36;
  private pheePopStunTimer = 0;
  private pheePopAttackCd = 0;
  private pheePopAiState: 'stalk' | 'telegraph' | 'pounce' = 'stalk';
  private pheePopAiTimer = 0;
  private hitstopTimer = 0;
  private isHiding = false;
  private insideRoom: 'outside' | 'mor_tham_house' = 'outside';
  private outsideReturnX = -41.5;
  private saiSinUsesLeft = 2;
  private saiSinBreakTimer = 0;
  private stepTimer = 0;
  private shootCooldown = 0;
  private reloadTimer = 0;
  private dogHowlCd = 0;
  private eyesFlared = false;

  // Shared HUD DOM
  private hudLayer = document.getElementById('hud-top')!;
  private hudLocation = document.getElementById('hud-location')!;
  private hudClock = document.getElementById('hud-clock')!;
  private hudPeriod = document.getElementById('hud-period')!;
  private hudWeather = document.getElementById('hud-weather')!;
  private hudSanityVal = document.getElementById('hud-sanity-val')!;
  private hudSanityFill = document.getElementById('hud-sanity-fill')!;
  private hudQuest = document.getElementById('hud-quest')!;
  private hudNav = document.getElementById('hud-nav')!;
  private hudExtra = document.getElementById('hud-extra');
  private btnFlashlight = document.getElementById('btn-flashlight')!;
  private interactPrompt = document.getElementById('interact-prompt')!;
  private interactLabel = document.getElementById('interact-label')!;
  private chaseBanner = document.getElementById('chase-banner')!;
  private toastContainer = document.getElementById('toast-container')!;
  private modal = document.getElementById('modal-backdrop')!;
  private modalTitle = document.getElementById('modal-title')!;
  private modalBody = document.getElementById('modal-body')!;
  private modalClose = document.getElementById('modal-close')!;
  private invBar = document.getElementById('inventory-bar')!;
  private dialogueOverlay = document.getElementById('dialogue-box')!;
  private dSpeaker = document.getElementById('dialogue-speaker')!;
  private dRole = document.getElementById('dialogue-role')!;
  private dText = document.getElementById('dialogue-text')!;
  private dChoices = document.getElementById('dialogue-choices')!;
  private dNext = document.getElementById('dialogue-continue')!;
  private touchMoveDir: -1 | 0 | 1 = 0;
  private dialogueActive = false;
  private dialogueHasChoices = false;
  private dialogueQueue: Ch6DialogueLine[] = [];
  private dialogueDoneCb?: () => void;
  private act2Triggered = false;
  private phase2Triggered = false;
  private introSweepTimer = 0;

  constructor(canvas: HTMLCanvasElement, sound: SoundEngine, onExitToMenu: () => void) {
    this.world = new Chapter6World(canvas);
    this.sound = sound;
    this.onExitToMenu = onExitToMenu;
    this.state = this.createNewState();
    this.bindInputs();
  }

  private createNewState(): Ch6SaveState {
    const hosts: VillagerId[] = ['villager_a', 'villager_b', 'villager_c', 'villager_d'];
    const hostId = hosts[Math.floor(Math.random() * hosts.length)];
    return {
      gameMinutes: 15 * 60 + 30,
      x: -48,
      sanity: 100,
      flashlightOn: false,
      hostId,
      cluesFound: [],
      accusedId: null,
      shotgunMag: 2,
      shotgunReserve: 4,
      holyCharms: 3,
      pheePopHp: 10,
      transformed: false,
    };
  }

  public startNewGame(): void {
    resetChapterRelations('ch6');
    clearDialogueHistory();
    this.sound.init();
    this.sound.playUIClick();
    this.state = this.createNewState();
    this.pheePopX = 76;
    this.act2Triggered = false;
    this.phase2Triggered = false;
    this.introSweepTimer = 4.8;
    this.saveGame();
    this.beginPlay();
    this.sound.playPheePopGrowl();
    this.world.triggerHorrorPulse(0.65);
  }

  public continueGame(): void {
    this.sound.init();
    this.sound.playUIClick();
    try {
      const raw = localStorage.getItem(CH6_SAVE_KEY);
      if (raw) {
        this.state = { ...this.createNewState(), ...(JSON.parse(raw) as Ch6SaveState) };
      }
    } catch {}
    this.beginPlay();
  }

  private syncTouchControlsVisibility(): void {
    const isTouch = isTouchControlViewport();
    const tShoot = document.getElementById('touch-shoot');
    if (tShoot) {
      setTouchButtonIcon(tShoot, 'shotgun', 'ยิง [G]');
      tShoot.classList.toggle('hidden', !isTouch);
    }
    document.getElementById('mobile-controls')?.classList.toggle('hidden', !isTouch);
    document.getElementById('touch-flashlight')?.classList.toggle('hidden', !isTouch);
    document.getElementById('touch-sprint')?.classList.add('hidden');
    document.getElementById('touch-photo')?.classList.add('hidden');
    document.getElementById('touch-bike')?.classList.add('hidden');
  }

  private beginPlay(): void {
    this.sound.stopRegionalBgm();
    document.getElementById('title-screen')?.classList.add('hidden');
    document.getElementById('ending-screen')?.classList.add('hidden');
    this.hudLayer.classList.remove('hidden');
    this.hudExtra?.classList.remove('hidden');
    this.invBar.classList.remove('hidden');
    this.renderActionBar();
    this.chaseBanner.classList.add('hidden');
    this.syncTouchControlsVisibility();
    this.running = true;
    this.lastTime = performance.now();
    this.updateHUD();
    const tick = (t: number) => {
      if (!this.running) return;
      this.loop(t);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private saveGame(): void {
    try {
      localStorage.setItem(CH6_SAVE_KEY, JSON.stringify(this.state));
    } catch {}
  }

  public destroy(): void {
    this.cutscene.stop();
    stopVoiceActing();
    this.sound.stopChapterAudio();
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.ac.abort();
    document.getElementById('mobile-controls')?.classList.add('hidden');
    this.hudLayer.classList.add('hidden');
    this.hudExtra?.classList.add('hidden');
    this.invBar.classList.add('hidden');
    this.chaseBanner.classList.add('hidden');
    this.interactPrompt.classList.add('hidden');
    this.dialogueOverlay.classList.add('hidden');
    this.modal.classList.add('hidden');
    this.world.dispose();
  }

  private bindInputs(): void {
    const sig = { signal: this.ac.signal };
    window.addEventListener(
      'resize',
      () => {
        this.world.resize();
        if (this.running) this.syncTouchControlsVisibility();
      },
      sig
    );

    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.running) return;
        this.codes.add(e.code);
        if (e.code === 'Escape') {
          if (this.modalOpen) this.closeModal();
          else if (this.introSweepTimer > 0) this.introSweepTimer = 0.01;
          else this.onExitToMenu();
          return;
        }
        if (this.introSweepTimer > 0 && (e.code === 'Space' || e.code === 'Enter')) {
          e.preventDefault();
          this.introSweepTimer = 0.01;
          return;
        }
        if (this.dialogueActive) {
          if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
            e.preventDefault();
            this.closeDialogue();
          }
          return;
        }
        if (this.modalOpen) return;

        if (e.code === 'KeyE' || e.code === 'Space') {
          e.preventDefault();
          this.tryInteract();
        } else if (e.code === 'KeyF') {
          this.toggleFlashlight();
        } else if (e.code === 'KeyG' || e.code === 'KeyJ') {
          e.preventDefault();
          this.shootShotgun();
        } else if (e.code === 'KeyR') {
          this.reloadShotgun();
        } else if (e.code === 'KeyQ' || e.code === 'Digit1') {
          this.useHolyCharm();
        } else if (e.code === 'KeyT') {
          if (!this.state.transformed && this.state.gameMinutes < 18 * 60 + 30) {
            this.state.gameMinutes = 18 * 60 + 35;
            this.triggerNightTransform();
          }
        }
      },
      sig
    );
    window.addEventListener('keyup', (e) => this.codes.delete(e.code), sig);
    window.addEventListener(
      'blur',
      () => {
        this.codes.clear();
        this.touchMoveDir = 0;
      },
      sig
    );

    this.btnFlashlight.addEventListener('click', () => this.toggleFlashlight(), sig);
    this.modalClose.addEventListener('click', () => this.closeModal(), sig);
    this.dNext.addEventListener('click', () => this.closeDialogue(), sig);
    document.getElementById('btn-exit-game')?.addEventListener('click', () => this.onExitToMenu(), sig);
    document.getElementById('touch-shoot')?.addEventListener('click', () => this.shootShotgun(), sig);
    document.getElementById('touch-flashlight')?.addEventListener('click', () => this.toggleFlashlight(), sig);
    document.getElementById('touch-interact')?.addEventListener('click', () => this.tryInteract(), sig);
    document.getElementById('touch-left')?.addEventListener('touchstart', () => (this.touchMoveDir = -1), sig);
    document.getElementById('touch-left')?.addEventListener('touchend', () => (this.touchMoveDir = 0), sig);
    document.getElementById('touch-right')?.addEventListener('touchstart', () => (this.touchMoveDir = 1), sig);
    document.getElementById('touch-right')?.addEventListener('touchend', () => (this.touchMoveDir = 0), sig);
  }

  private showDialogue(speaker: string, role: string, text: string): void {
    this.startDialogue([{ speaker, role, text }]);
  }

  private renderDialogueLine(line: Ch6DialogueLine): void {
    this.dSpeaker.textContent = line.speaker;
    this.dRole.textContent = line.role;
    this.dText.textContent = line.text;
    this.dChoices.innerHTML = '';

    if (line.choices && line.choices.length > 0) {
      this.dialogueHasChoices = true;
      this.dNext.classList.add('hidden');
      line.choices.forEach((ch) => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn';
        btn.textContent = `> ${ch.label}`;
        btn.addEventListener('click', () => {
          this.sound.playUIClick();
          this.dialogueHasChoices = false;
          this.dChoices.innerHTML = '';
          this.dNext.classList.remove('hidden');
          this.dialogueQueue = [];
          this.dialogueActive = false;
          this.dialogueOverlay.classList.add('hidden');
          stopVoiceActing();
          ch.action();
        });
        this.dChoices.appendChild(btn);
      });
    } else {
      this.dialogueHasChoices = false;
      this.dNext.classList.remove('hidden');
    }

    speakDialogueLine(line.speaker, line.role, line.text, 'narrator', this.sound.isMuted());
  }

  private startDialogue(lines: Ch6DialogueLine[], onDone?: () => void): void {
    if (!lines.length) {
      onDone?.();
      return;
    }
    this.dialogueQueue = lines.slice(1);
    this.dialogueDoneCb = onDone;
    this.dialogueActive = true;
    this.dialogueOverlay.classList.remove('hidden');
    this.renderDialogueLine(lines[0]);
  }

  private closeDialogue(): void {
    if (this.dialogueHasChoices) return;
    stopVoiceActing();
    if (this.dialogueQueue.length > 0) {
      const next = this.dialogueQueue.shift()!;
      this.renderDialogueLine(next);
      return;
    }
    this.dialogueHasChoices = false;
    this.dChoices.innerHTML = '';
    this.dNext.classList.remove('hidden');
    this.dialogueActive = false;
    this.dialogueOverlay.classList.add('hidden');
    const cb = this.dialogueDoneCb;
    this.dialogueDoneCb = undefined;
    cb?.();
  }

  private openModal(title: string, html: string): void {
    this.modalOpen = true;
    this.modalTitle.textContent = title;
    this.modalBody.innerHTML = html;
    this.modal.classList.remove('hidden');
  }

  private closeModal(): void {
    this.modalOpen = false;
    this.modal.classList.add('hidden');
  }

  private showToast(msg: string, horror = false): void {
    showSharedToast(this.toastContainer, msg, horror);
  }

  private toggleFlashlight(): void {
    this.sound.playSwitchClick();
    this.state.flashlightOn = !this.state.flashlightOn;
    this.btnFlashlight.classList.toggle('active', this.state.flashlightOn);
  }

  private getNearestAction(): { label: string; run: () => void } | null {
    const x = this.state.x;
    if (this.insideRoom === 'mor_tham_house') {
      if (x < -3.6) {
        return {
          label: 'ลงบันไดออกจากเรือนหมอธรรม',
          run: () => {
            this.sound.playDoorCreak();
            this.insideRoom = 'outside';
            this.state.x = this.outsideReturnX;
          },
        };
      }
      if (Math.abs(x - -2.5) < 2.0 && !this.state.cluesFound.includes('ammo_house')) {
        return {
          label: 'เก็บกระสุนลูกซองอาคมในลังไม้ (+6 นัด)',
          run: () => {
            this.state.cluesFound.push('ammo_house');
            this.state.shotgunReserve += 6;
            this.sound.playPickup();
            this.showToast('🔫 ได้รับกระสุนลูกซองอาคม +6 นัด!');
          },
        };
      }
      if (Math.abs(x - 3.2) < 2.0) {
        return {
          label: 'จุดธูปบูชาหิ้งอาคมหมอธรรม (+20 สติ)',
          run: () => {
            this.state.sanity = Math.min(100, this.state.sanity + 20);
            this.sound.playClueChime();
            this.showToast('🙏 จิตใจสงบลง (+20 สติ)');
          },
        };
      }
      return null;
    }

    if (Math.abs(x - -58) < 2.2) {
      return {
        label: 'ขึ้นบันไดเข้าเรือนหมอธรรม',
        run: () => {
          this.sound.playDoorCreak();
          this.outsideReturnX = x;
          this.insideRoom = 'mor_tham_house';
          this.state.x = -4.2;
        },
      };
    }

    if (Math.abs(x - 96) < 2.4 && !this.state.cluesFound.includes('ammo_morgue')) {
      return {
        label: 'ค้นโรงเก็บศพเก่าป่าช้า (รับกระสุนลูกซอง +6 นัด)',
        run: () => {
          this.state.cluesFound.push('ammo_morgue');
          this.state.shotgunReserve += 6;
          this.sound.playPickup();
          this.showToast('🔫 ค้นโรงเก็บศพพบกระสุนลูกซองอาคม +6 นัด!');
        },
      };
    }

    if (Math.abs(x - 84) < 2.2 && !this.state.cluesFound.includes('ammo_cemetery')) {
      return {
        label: 'เก็บกระสุนลูกซองตกข้างหลุมศพ (+6 นัด)',
        run: () => {
          this.state.cluesFound.push('ammo_cemetery');
          this.state.shotgunReserve += 6;
          this.sound.playPickup();
          this.showToast('🔫 เก็บกระสุนลูกซองข้างหลุมศพ +6 นัด!');
        },
      };
    }

    if (Math.abs(x - -52) < 2.4) {
      return {
        label: this.state.transformed ? 'ขอข้าวสารเสกเพิ่มในวงสายสิญจน์' : 'คุยกับหมอธรรม / ชี้ตัวผู้ต้องสงสัยผีปอบ',
        run: () => this.interactMorTham(),
      };
    }

    if (this.state.transformed) {
      for (const spot of [
        { x: -61, name: 'ตุ่มน้ำหลังเรือนหมอธรรม' },
        { x: -45, name: 'ตุ่มน้ำกลางบ้านดง' },
        { x: 42, name: 'กอไผ่ดงตะเคียน' },
        { x: 75, name: 'หลังเจดีย์อัฐิป่าช้า' },
      ]) {
        if (Math.abs(x - spot.x) < 2.0) {
          return {
            label: this.isHiding ? `ออกจากที่ซ่อน (${spot.name})` : `ซ่อนตัวหลัง${spot.name} (หลบผีปอบ)`,
            run: () => {
              this.isHiding = !this.isHiding;
              this.showToast(this.isHiding ? `ซ่อนตัวหลัง${spot.name} — เงียบไว้!` : 'ก้าวออกจากที่ซ่อนแล้ว!');
            },
          };
        }
      }
    }

    if (!this.state.transformed) {
      for (const v of VILLAGERS) {
        if (Math.abs(x - v.x) < 2.4) {
          return {
            label: `สอบถาม ${v.name}`,
            run: () => this.talkToVillager(v),
          };
        }
      }
    }

    const clues = [
      { id: 'coop_paddy', x: -106, label: 'ตรวจเล้าไก่ที่ถูกฉีกท้ายทุ่งนา', desc: 'เล้าไก่พังยับเยิน มีรอยเล็บสี่ขาและกองขนเปื้อนเลือดสด!' },
      { id: 'claw_market', x: -16, label: 'ตรวจรอยเล็บและคราบเลือดข้างตลาด', desc: 'พบรอยเล็บยาว 4 นิ้วขูดบนโต๊ะไม้ พร้อมกลิ่นคาวเลือดสด!' },
      { id: 'organs_bamboo', x: 45, label: 'ตรวจโคนต้นตะเคียนกลางป่าไผ่', desc: 'พบเศษเครื่องในไก่สดๆ ถูกฉีกทิ้งไว้ข้างต้นตะเคียน!' },
      { id: 'grave_cemetery', x: 77, label: 'ตรวจหลุมศพถูกขุดในป่าช้า', desc: 'ดินหน้าหลุมศพถูกคุ้ยด้วยมือเปล่า รอยเท้ามุ่งกลับเข้าหมู่บ้าน!' },
    ];
    for (const c of clues) {
      if (Math.abs(x - c.x) < 2.2 && !this.state.cluesFound.includes(c.id)) {
        return {
          label: c.label,
          run: () => {
            this.state.cluesFound.push(c.id);
            this.sound.playClueChime();
            const hostInfo = VILLAGERS.find((v) => v.id === this.state.hostId)!;
            this.showDialogue('เบาะแสสำคัญ', 'การสืบสวน', `${c.desc}\n\n[ข้อมูลเพิ่ม]: ${hostInfo.hintAboutMe}`);
            this.saveGame();
          },
        };
      }
    }
    return null;
  }

  private tryInteract(): void {
    const act = this.getNearestAction();
    if (act) act.run();
  }

  private talkToVillager(v: VillagerInfo): void {
    const isHost = v.id === this.state.hostId;
    const role = this.act2Triggered ? 'ชาวบ้านบ้านดง (ตื่นตระหนก)' : 'ชาวบ้านบ้านดง';
    const opening = this.act2Triggered
      ? isHost
        ? v.suspectAct2
        : v.innocentAct2
      : (isHost ? v.suspectAct1 : v.innocentAct1).join('\n\n');

    this.startDialogue([
      {
        speaker: v.name,
        role,
        text: opening,
        choices: [
          {
            label: 'ถามดีๆ เรื่องเหตุการณ์เมื่อคืนและเบาะแสแถวนี้',
            action: () => {
              const reply = isHost ? v.replies.polite.suspect : v.replies.polite.innocent;
              adjustNpcRelation('ch6', v.id, {
                trustDelta: isHost ? 0 : 2,
                suspicionDelta: isHost ? 1 : 0,
                note: isHost ? 'ตอบบ่ายเบี่ยงเรื่องเมื่อคืน' : 'ให้เบาะแสอย่างเปิดเผย',
              });
              this.showDialogue(v.name, role, reply);
            },
          },
          {
            label: 'คาดคั้นตรงๆ ถึงพิรุธของเจ้าตัว',
            action: () => {
              const reply = isHost ? v.replies.press.suspect : v.replies.press.innocent;
              adjustNpcRelation('ch6', v.id, {
                trustDelta: -1,
                suspicionDelta: isHost ? 2 : 0,
                note: isHost ? 'หน้าเปลี่ยนสี/กลบเกลื่อนเวลา 02:00' : 'ยืนยันความบริสุทธิ์ชัดเจน',
              });
              if (isHost) {
                this.state.sanity = Math.max(15, this.state.sanity - 4);
                this.sound.playPheePopGrowl();
                this.world.triggerHorrorPulse(0.35);
                this.updateHUD();
                this.saveGame();
              }
              this.showDialogue(v.name, isHost ? `${v.name} (หน้าเปลี่ยนสี)` : role, reply);
            },
          },
          {
            label: 'ลองยื่นกระเทียมกับสายสิญจน์ใกล้ๆ ดูปฏิกิริยา',
            action: () => {
              const reply = isHost ? v.replies.test.suspect : v.replies.test.innocent;
              adjustNpcRelation('ch6', v.id, {
                trustDelta: isHost ? -3 : 1,
                suspicionDelta: isHost ? 4 : 0,
                note: isHost ? 'สะดุ้งถอยหนีกลิ่นกระเทียม/สายสิญจน์!' : 'จับสายสิญจน์และดมกระเทียมได้ปกติ',
              });
              if (isHost) {
                this.state.sanity = Math.max(15, this.state.sanity - 6);
                this.sound.playScare();
                this.world.triggerHorrorPulse(0.5);
                this.updateHUD();
                this.saveGame();
                this.showToast(`⚠️ ${v.name} สะดุ้งเฮือกและถอยหนีกลิ่นกระเทียมกับสายสิญจน์!!`, true);
              }
              this.showDialogue(
                v.name,
                isHost ? 'ปฏิกิริยาผิดปกติ!' : `${role} (ไม่มีพิรุธ)`,
                reply
              );
            },
          },
          {
            label: 'ขอตัวไปสืบต่อ',
            action: () => {},
          },
        ],
      },
    ]);
  }

  private interactMorTham(): void {
    if (this.state.transformed) {
      if (this.state.holyCharms < 3) {
        this.state.holyCharms = 3;
        this.state.shotgunReserve += 6;
        this.sound.playClueChime();
        this.showToast('หมอธรรมมอบข้าวสารเสก 3 กำ และกระสุนลูกซองอาคม +6 นัด!');
      } else {
        this.showToast('อยู่ในวงสายสิญจน์ปลอดภัย! ออกไปล่าผีปอบด้วยลูกซอง [G] ได้เลย');
      }
      return;
    }

    this.startDialogue([
      {
        speaker: 'หมอธรรมเสือ',
        role: 'หมอธรรมประจำบ้านดง',
        text:
          this.state.cluesFound.length === 0
            ? 'เอ็งยังไม่มีหลักฐานเลยไอ้หนุ่ม... ตะวันใกล้ตกดินแล้ว จะให้ข้าร่ายอาคมชี้ตัวเลย หรืออยากฟังวิธีจับพิรุธผีปอบก่อน?'
            : `ตอนนี้เอ็งเก็บหลักฐานได้ ${this.state.cluesFound.length}/3 จุดแล้ว มั่นใจแล้วหรือยังว่าใครถูกผีปอบสิง?`,
        choices: [
          {
            label: 'ถามวิธีจับพิรุธผีปอบจากปากชาวบ้าน',
            action: () => {
              this.showDialogue(
                'หมอธรรมเสือ',
                'หมอธรรมประจำบ้านดง',
                'จำคำข้าไว้นะ: คนถูกปอบสิงจะกลัวแสงจ้า ไม่กล้าเข้าใกล้สายสิญจน์ พะอืดพะอมกลิ่นกระเทียม และถ้าเอ็งคาดคั้นมันตรงๆ ตาหรือน้ำเสียงมันจะเปลี่ยนไป! ไปลองทดสอบชาวบ้านทั้ง 4 คนดู แล้วตรวจรอยเล็บแถวเล้าไก่ ตลาด ป่าไผ่ และป่าช้าด้วย!'
              );
            },
          },
          {
            label: 'ขอดูเบาะแสที่รวบรวมได้และพร้อมชี้ตัวผู้ต้องสงสัย',
            action: () => this.openAccuseModal(),
          },
          {
            label: 'ขอตัวไปสืบต่อก่อน',
            action: () => {},
          },
        ],
      },
    ]);
  }

  private openAccuseModal(): void {
    const btns = VILLAGERS.map((v) => {
      const rel = getNpcRelation('ch6', v.id);
      const badge = formatRelationBadge(rel);
      const noteLine = rel.notes.length > 0 ? `<br><small style="opacity:0.82;">${rel.notes.join(' • ')}</small>` : '';
      return `<button type="button" class="menu-start-btn ch6-accuse-btn" data-vid="${v.id}" style="margin:6px 0;width:100%;text-align:left;">ชี้ตัว: ${v.name} <span style="float:right;font-size:0.82rem;">[${badge}]</span>${noteLine}</button>`;
    }).join('');
    this.openModal(
      'พิธีจับพิรุธและชี้ตัวผีปอบ',
      `<p style="margin-bottom:10px;">เบาะแสที่พบ: <strong>${this.state.cluesFound.length}/3</strong> • หากชี้ตัวถูกต้อง หมอธรรมจะลงอาคมทำให้อ่อนแรงลง!</p>${btns}`
    );
    document.querySelectorAll('.ch6-accuse-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = btn.getAttribute('data-vid') as VillagerId;
        this.closeModal();
        this.state.accusedId = vid;
        if (vid === this.state.hostId) {
          this.state.pheePopHp = 6;
          this.sound.playClueChime();
          this.showToast('✨ ชี้ตัวถูกต้อง! หมอธรรมลงอาคมลดพลังผีปอบเหลือ 6 HP!');
        } else {
          this.state.pheePopHp = 10;
          this.sound.playScare();
          this.showToast('😱 ชี้ตัวผิด! ผีปอบตัวจริงหัวเราะลั่นและกลายร่างเต็มกำลัง (10 HP)!', true);
        }
        this.state.gameMinutes = 18 * 60 + 35;
        this.triggerNightTransform();
      });
    });
  }

  private triggerNightTransform(): void {
    if (this.state.transformed) return;
    this.state.transformed = true;
    const host = VILLAGERS.find((v) => v.id === this.state.hostId)!;
    this.pheePopX = host.x;
    this.sound.playScare();
    this.chaseBanner.classList.remove('hidden');
    const cLabel = this.chaseBanner.querySelector('span:last-child');
    if (cLabel) {
      cLabel.textContent = `${host.name} กลายร่างเป็นผีปอบวิ่งสี่ขา!! กด [G] ยิงลูกซอง | [R] รีโหลด | [Q] ข้าวสารเสก`;
    }
    this.showToast(`⚠️ ${host.name} ตาวาวแดงกลายร่างเป็น "ผีปอบ" แล้ว!!`, true);
    this.saveGame();
  }

  private shootShotgun(): void {
    if (this.shootCooldown > 0 || this.reloadTimer > 0 || this.dialogueActive || this.modalOpen) return;
    if (this.state.shotgunMag <= 0) {
      this.reloadShotgun();
      return;
    }
    this.state.shotgunMag -= 1;
    this.shootCooldown = 0.56;
    this.sound.playShotgunBlast();

    const dx = this.pheePopX - this.state.x;
    const inFront = Math.sign(dx) === this.facing || Math.abs(dx) < 1.3;
    if (this.state.transformed && inFront && Math.abs(dx) <= 14.5) {
      this.world.triggerShotgunBlast(this.state.x, this.facing, this.pheePopX);
      this.sound.playZombieHit();
      const counterBonus = this.pheePopAiState === 'pounce' || this.pheePopAiState === 'telegraph' ? 1 : 0;
      const dmg = (Math.abs(dx) <= 6.2 ? 2 : 1) + counterBonus;
      this.state.pheePopHp = Math.max(0, this.state.pheePopHp - dmg);
      const push = dx >= 0 ? 1 : -1;
      this.pheePopX = Math.max(CH6_MIN_X + 3, Math.min(CH6_MAX_X - 3, this.pheePopX + push * 5.2));
      this.pheePopStunTimer = 1.05;
      this.pheePopAiState = 'stalk';
      this.hitstopTimer = 0.045;
      this.world.triggerHorrorPulse(counterBonus > 0 ? 0.34 : 0.2);

      if (this.state.pheePopHp <= 0) {
        this.victoryBanishPheePop();
      } else {
        this.showToast(
          counterBonus > 0
            ? `💥 ยิงสวนกลางอากาศเต็มๆ! (-${dmg} HP, เหลือ ${this.state.pheePopHp})`
            : `💥 ลูกซองเข้าเต็มอกผีปอบ! (-${dmg} HP, เหลือ ${this.state.pheePopHp})`
        );
      }
    } else {
      this.world.triggerShotgunBlast(this.state.x, this.facing);
    }
    this.updateHUD();
  }

  private reloadShotgun(): void {
    if (this.reloadTimer > 0 || this.state.shotgunMag >= 6) return;
    if (this.state.shotgunReserve <= 0) {
      this.showToast('กระสุนสำรองหมด! แวะรับกระสุนอาคมที่หมอธรรม (x = -38)', true);
      return;
    }
    const take = Math.min(6 - this.state.shotgunMag, this.state.shotgunReserve);
    this.state.shotgunMag += take;
    this.state.shotgunReserve -= take;
    this.reloadTimer = 0.7;
    this.sound.playShotgunReload();
    this.showToast(`🔫 รีโหลดลูกซอง ${this.state.shotgunMag}/6 (สำรอง ${this.state.shotgunReserve})`);
    this.updateHUD();
  }

  private useHolyCharm(): void {
    if (!this.state.transformed || this.state.holyCharms <= 0) return;
    this.state.holyCharms -= 1;
    this.sound.playClueChime();
    if (Math.abs(this.pheePopX - this.state.x) < 10) {
      this.pheePopStunTimer = 2.6;
      this.state.pheePopHp = Math.max(0, this.state.pheePopHp - 1);
      this.showToast(`✨ สาดข้าวสารเสกใส่ผีปอบ! มันกรีดร้องชะงัก 2.6 วินาที (เหลือ ${this.state.pheePopHp} HP)`);
      if (this.state.pheePopHp <= 0) this.victoryBanishPheePop();
    } else {
      this.showToast('โปรยข้าวสารเสกคุ้มกันรอบตัว! (ผีปอบอยู่ไกลเกินระยะ)');
    }
    this.updateHUD();
  }

  private victoryBanishPheePop(): void {
    this.running = false;
    this.chaseBanner.classList.add('hidden');
    this.sound.playClueChime();
    localStorage.removeItem(CH6_SAVE_KEY);
    this.startDialogue(
      [
        {
          speaker: 'หมอธรรมบุญ',
          role: 'ผู้เฒ่าประจำหมู่บ้านบ้านดง',
          text: 'สำเร็จแล้ว!! กระสุนอาคมของพ่อหนุ่มดับความคลั่งของผีปอบลงได้ทันก่อนที่ชาวบ้านคนอื่นจะเป็นเหยื่อ!',
        },
        {
          speaker: 'พรานเข้ม (คุณ)',
          role: 'นักล่าอาคม & ปืนลูกซอง 12G',
          text: 'วิญญาณร้ายสลายไปแล้วครับพ่อหมอ... ชาวบ้านดงคืนนี้คงได้นอนหลับอย่างสงบเสียที',
        },
      ],
      () => {
        this.cutscene.play('phee_pop_victory', () => {
          const rank = evaluateChapterRank({
            chapterId: 'ch6',
            endingType: this.state.accusedId === this.state.hostId ? 'true' : 'normal',
            cluesFound: this.state.cluesFound.length,
            totalClues: 3,
            sanity: this.state.sanity,
            correctAccusation: this.state.accusedId === this.state.hostId,
          });
          this.openModal(
            'ปราบผีปอบป่าช้าบ้านดงสำเร็จ!',
            `<div style="text-align:center;line-height:1.7;">
              <p style="color:#fbbf24;font-size:1.1rem;">เสียงกรีดร้องของผีปอบสงบลงใต้แสงจันทร์ ชาวบ้านดงปลอดภัยแล้ว!</p>
              ${rank.summaryHtml}
              <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
                <button type="button" id="ch6-replay" class="menu-start-btn">เล่นใหม่ (สุ่มคนร้ายใหม่)</button>
                <button type="button" id="ch6-exit" class="menu-link-btn">กลับหน้าหลัก</button>
              </div>
            </div>`
          );
          document.getElementById('ch6-replay')?.addEventListener('click', () => {
            this.closeModal();
            this.startNewGame();
          });
          document.getElementById('ch6-exit')?.addEventListener('click', () => {
            this.closeModal();
            this.onExitToMenu();
          });
        });
      }
    );
  }

  private updateHUD(): void {
    const m = Math.floor(this.state.gameMinutes) % 1440;
    this.hudClock.textContent = formatClock24(this.state.gameMinutes);
    this.hudPeriod.textContent = m >= 18 * 60 + 30 ? 'กลางคืน' : m >= 17 * 60 + 15 ? 'โพล้เพล้' : 'บ่าย';
    this.hudWeather.textContent = this.state.transformed ? 'ลมป่าช้า' : 'แดดอ่อน';
    const x = this.state.x;
    this.hudLocation.textContent =
      this.insideRoom === 'mor_tham_house'
        ? 'ในเรือนหมอธรรม'
        : x < -82
          ? 'ทุ่งนาท้ายหมู่บ้าน'
          : x < -36
            ? 'ซอยเรือนไม้ & ศาลาหมอธรรม'
            : x < 12
              ? 'ตลาดเย็น & ศาลเจ้าที่'
              : x < 26
                ? 'สะพานไม้ข้ามคลองมืด'
                : x < 58
                  ? 'ป่าไผ่ & ดงตะเคียน'
                  : x < 94
                    ? 'ป่าช้าโบราณบ้านดง'
                    : 'โรงเก็บศพ & เมรุเผาศพ';
    this.hudSanityVal.textContent = `${Math.round(this.state.sanity)}%`;
    this.hudSanityFill.style.width = `${this.state.sanity}%`;
    this.hudSanityFill.style.background = this.state.sanity > 55 ? '#679c77' : this.state.sanity > 25 ? '#c99746' : '#b83b3b';

    if (!this.state.transformed) {
      this.hudQuest.textContent = `สืบหาผีปอบในแมป 240m (เบาะแส ${this.state.cluesFound.length}/4) • [T] เร่งค่ำ`;
      this.hudNav.textContent = 'คุยชาวบ้าน [E] ตั้งแต่ทุ่งนา (-94) ถึงป่าช้า (+56) แล้วชี้ตัวที่หมอธรรม (x=-52)';
    } else {
      const dx = this.pheePopX - this.state.x;
      this.hudQuest.textContent = `ปราบผีปอบ (HP: ${this.state.pheePopHp}) • กด [G] ยิงลูกซอง | [Q] ข้าวสารเสก (${this.state.holyCharms})`;
      this.hudNav.textContent = Math.abs(dx) < 4 ? 'ผีปอบอยู่ใกล้!' : dx < 0 ? '◄ ผีปอบอยู่ทางซ้าย' : '► ผีปอบอยู่ทางขวา';
    }
    if (this.hudExtra) {
      const stamPct = Math.round(this.stamina);
      const extraSig = `${this.state.shotgunMag}_${this.state.shotgunReserve}_${this.state.holyCharms}_${stamPct}`;
      if (extraSig !== this.lastHudExtraSig) {
        this.lastHudExtraSig = extraSig;
        this.hudExtra.innerHTML = [
          hudStat('shotgun', `ลูกซอง ${this.state.shotgunMag}/6 (สำรอง ${this.state.shotgunReserve})`),
          hudStat('charm', `ข้าวสารเสก ${this.state.holyCharms}`),
          hudStat('sprint', `${stamPct}%`),
        ].join('');
      }
    }
    this.renderActionBar();
  }

  private lastHudExtraSig = '';
  private lastActionSig = '';
  private renderActionBar(): void {
    if (!this.invBar) return;
    const sig = `${this.state.shotgunMag}_${this.state.shotgunReserve}_${this.state.holyCharms}_${this.state.flashlightOn}`;
    if (sig === this.lastActionSig) return;
    this.lastActionSig = sig;
    this.invBar.innerHTML = `
      <button type="button" class="inv-slot inv-slot-row" id="ch6-slot-shoot">${iconLabel('shotgun', `ลูกซอง ${this.state.shotgunMag}/6 [G]`)}</button>
      <button type="button" class="inv-slot inv-slot-row" id="ch6-slot-reload">${iconLabel('reload', `รีโหลด (${this.state.shotgunReserve}) [R]`)}</button>
      <button type="button" class="inv-slot inv-slot-row" id="ch6-slot-charm">${iconLabel('charm', `ข้าวสารเสก (${this.state.holyCharms}) [Q]`)}</button>
      <button type="button" class="inv-slot inv-slot-row ${this.state.flashlightOn ? 'active' : ''}" id="ch6-slot-torch">${iconLabel('flashlight', 'ไฟฉาย [F]')}</button>
    `;
    document.getElementById('ch6-slot-shoot')?.addEventListener('click', () => this.shootShotgun());
    document.getElementById('ch6-slot-reload')?.addEventListener('click', () => this.reloadShotgun());
    document.getElementById('ch6-slot-charm')?.addEventListener('click', () => this.useHolyCharm());
    document.getElementById('ch6-slot-torch')?.addEventListener('click', () => this.toggleFlashlight());
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    let camOverrideX: number | undefined;
    let targetFov: number | undefined;
    if (this.introSweepTimer > 0) {
      this.introSweepTimer = Math.max(0, this.introSweepTimer - dt);
      const t = 1 - this.introSweepTimer / 4.8;
      camOverrideX = 108 - t * 156;
      targetFov = 37;
      if (this.introSweepTimer <= 0) {
        this.startDialogue([
          {
            speaker: 'หมอธรรมบุญ',
            role: 'ผู้เฒ่าประจำหมู่บ้านบ้านดง',
            text: 'ดีแล้วที่พ่อหนุ่มพรานอาคมมาทันพลบค่ำ... ตั้งแต่เมื่อคืนบ้านดงไม่สงบเลย ไก่ในเล้าถูกฉีกกินสดๆ แถมหมาหอนเกรียวทั้งคืน!',
          },
          {
            speaker: 'หมอธรรมบุญ',
            role: 'ผู้เฒ่าประจำหมู่บ้านบ้านดง',
            text: '"ผีปอบ" แฝงตัวอยู่ในร่างชาวบ้าน 1 ใน 4 คนนี้! จงเดินสอบถามจับพิรุธ ตรวจร่องรอย แล้วลองส่องไฟฉาย [F] ดูแววตาพวกมันก่อนฟ้ามืด!',
          },
        ]);
      }
    }

    if (!this.dialogueActive && !this.modalOpen && this.introSweepTimer <= 0) {
      const moveL = this.codes.has('KeyA') || this.codes.has('ArrowLeft') || this.touchMoveDir === -1;
      const moveR = this.codes.has('KeyD') || this.codes.has('ArrowRight') || this.touchMoveDir === 1;
      const sprint = (this.codes.has('ShiftLeft') || this.codes.has('ShiftRight')) && this.stamina > 2;
      let dir = 0;
      if (moveL) dir -= 1;
      if (moveR) dir += 1;
      const isMoving = dir !== 0;
      if (isMoving) {
        if (this.isHiding) this.isHiding = false;
        this.facing = dir > 0 ? 1 : -1;
        const speed = sprint ? 7.2 : 4.8;
        const minB = this.insideRoom === 'mor_tham_house' ? -5.2 : CH6_MIN_X;
        const maxB = this.insideRoom === 'mor_tham_house' ? 5.2 : CH6_MAX_X;
        this.state.x = Math.max(minB, Math.min(maxB, this.state.x + dir * speed * dt));
        if (sprint) this.stamina = Math.max(0, this.stamina - dt * 20);
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          this.stepTimer = sprint ? 0.28 : 0.42;
          const surf = this.insideRoom === 'mor_tham_house' ? 'wood' : this.state.x > 58 ? 'stone' : 'dirt';
          this.sound.playFootstep(surf as 'wood' | 'concrete' | 'wet');
        }
      } else {
        this.stamina = Math.min(100, this.stamina + dt * 22);
      }

      if (this.shootCooldown > 0) this.shootCooldown -= dt;
      if (this.reloadTimer > 0) this.reloadTimer -= dt;
      if (this.pheePopStunTimer > 0) this.pheePopStunTimer -= dt;
      if (this.pheePopAttackCd > 0) this.pheePopAttackCd -= dt;
      if (this.dogHowlCd > 0) this.dogHowlCd -= dt;

      // Advance clock slowly during day + Act 2 mid-story bamboo scream event
      if (!this.state.transformed) {
        this.state.gameMinutes += dt * 1.4;
        if (!this.act2Triggered && (this.state.cluesFound.length >= 2 || this.state.gameMinutes >= 17 * 60 + 15)) {
          this.act2Triggered = true;
          this.sound.playPheePopGrowl();
          this.startDialogue([
            {
              speaker: 'เสียงกรีดร้องจากป่าไผ่',
              role: 'เหตุการณ์ด่วน — ช่วงโพล้เพล้',
              text: 'กรี๊ดดด!! ... "ช่วยด้วย! ใครก็ได้ช่วยด้วย! มีตัวอะไรไม่รู้ตาแดงฉานกำลังฉีกไก่สดๆ อยู่ในป่าไผ่!"',
            },
            {
              speaker: 'พรานเข้ม (คุณ)',
              role: 'นักล่าอาคม',
              text: 'ฟ้าเริ่มมืดแล้ว! ชาวบ้านกำลังตื่นตระหนก — รีบไปคุยเค้นความจริงรอบสอง หรือส่องไฟฉาย [F] จับตาแดงแล้วไปชี้ตัวที่หมอธรรมด่วน!',
            },
          ]);
        }
        if (this.state.gameMinutes >= 18 * 60 + 30) {
          this.triggerNightTransform();
        }
      }

      // Flashlight eye-glow check on possessed villager before night!
      const hostV = VILLAGERS.find((v) => v.id === this.state.hostId)!;
      const dxHost = hostV.x - this.state.x;
      const litByFlashlight =
        !this.state.transformed &&
        this.state.flashlightOn &&
        Math.sign(dxHost) === this.facing &&
        Math.abs(dxHost) < 9.5;
      if (litByFlashlight && !this.eyesFlared) {
        this.eyesFlared = true;
        this.sound.playPheePopGrowl();
        this.world.triggerHorrorPulse(0.85);
      } else if (!litByFlashlight) {
        this.eyesFlared = false;
      }

      if (this.saiSinBreakTimer > 0) {
        this.saiSinBreakTimer = Math.max(0, this.saiSinBreakTimer - dt);
        if (this.saiSinBreakTimer <= 0) {
          this.saiSinUsesLeft = 2;
          this.showToast('✨ หมอธรรมสวดซ่อมวงสายสิญจน์กลับมาคุ้มภัยแล้ว!');
        }
      }

      // Phee Pop Stalk -> Telegraph -> Pounce AI at night
      if (this.state.transformed && this.insideRoom === 'outside') {
        if (this.dogHowlCd <= 0) {
          this.dogHowlCd = 13;
          this.sound.playDogHowl();
        }
        const inSaiSin = this.saiSinUsesLeft > 0 && Math.abs(this.state.x - -52) < 2.8;
        if (inSaiSin && Math.abs(this.pheePopX - -52) < 4.2) {
          this.world.triggerSaiSinFlash();
          this.pheePopStunTimer = 1.4;
          this.pheePopAiState = 'stalk';
          this.pheePopX = -43;
          this.saiSinUsesLeft -= 1;
          if (this.saiSinUsesLeft <= 0) {
            this.saiSinBreakTimer = 18;
            this.showToast('💥 วงสายสิญจน์ขาดสะบั้นชั่วคราว! รีบหนีหรือยิงสกัด 18 วินาที!', true);
          } else {
            this.showToast(`✨ วงสายสิญจน์ส่องแสงขวางผีปอบไว้! (ทนได้อีก ${this.saiSinUsesLeft} ครั้ง)`);
          }
        } else if (this.pheePopStunTimer <= 0) {
          const pDir = this.state.x >= this.pheePopX ? 1 : -1;
          const distToPlayer = Math.abs(this.pheePopX - this.state.x);
          if (this.isHiding) {
            this.pheePopAiState = 'stalk';
            this.pheePopX += Math.sin(now * 0.002) * 1.6 * dt;
          } else if (this.pheePopAiState === 'stalk') {
            if (!this.phase2Triggered && this.state.pheePopHp <= 4) {
              this.phase2Triggered = true;
              this.sound.playPheePopGrowl();
              this.showToast('🩸 ผีปอบคลั่งเลือดระยะสุดท้าย!! มันพุ่งไวขึ้น!', true);
            }
            const stalkSpd = this.phase2Triggered ? 3.2 : 2.55;
            this.pheePopX += pDir * stalkSpd * dt;
            if (distToPlayer < (this.phase2Triggered ? 7.2 : 6.4)) {
              this.pheePopAiState = 'telegraph';
              this.pheePopAiTimer = this.phase2Triggered ? 0.5 : 0.65;
              this.sound.playPheePopGrowl();
              this.world.triggerHorrorPulse(0.95);
            }
          } else if (this.pheePopAiState === 'telegraph') {
            this.pheePopAiTimer -= dt;
            if (this.pheePopAiTimer <= 0) {
              this.pheePopAiState = 'pounce';
              this.pheePopAiTimer = 0.65;
            }
          } else if (this.pheePopAiState === 'pounce') {
            this.pheePopX += pDir * (this.phase2Triggered ? 6.6 : 5.85) * dt;
            this.pheePopAiTimer -= dt;
            if (this.pheePopAiTimer <= 0) {
              this.pheePopAiState = 'stalk';
            }
          }

          if (!this.isHiding && Math.abs(this.pheePopX - this.state.x) < 1.05 && this.pheePopAttackCd <= 0) {
            this.pheePopAttackCd = 2.0;
            this.pheePopStunTimer = 1.05;
            this.pheePopAiState = 'stalk';
            // Rebound Phee Pop away after lunging so she never glues to the player!
            const awayDir = this.pheePopX >= this.state.x ? 1 : -1;
            this.pheePopX = Math.max(CH6_MIN_X + 2, Math.min(CH6_MAX_X - 2, this.state.x + awayDir * 4.8));
            this.state.sanity = Math.max(0, this.state.sanity - 20);
            this.sound.playScare();
            this.showToast('🩸 ผีปอบกระโจนขย้ำ! (-20 สติ) รีบถอยแล้วสาดลูกซอง [G]!', true);
            if (this.state.sanity <= 0) {
              this.running = false;
              this.openModal(
                'สติแตกพ่ายแพ้ต่อผีปอบ',
                `<div style="text-align:center;"><p>คุณถูกผีปอบป่าช้าบ้านดงเล่นงานจนหมดสติ...</p><button id="ch6-retry" class="menu-start-btn" style="margin-top:12px;">เริ่มล่าใหม่</button></div>`
              );
              document.getElementById('ch6-retry')?.addEventListener('click', () => {
                this.closeModal();
                this.startNewGame();
              });
            }
          }
        }
      }

      const period = this.state.gameMinutes >= 18 * 60 + 30 ? 'night' : 'evening';
      this.sound.setGhostSpatialPan(this.state.transformed ? this.pheePopX : null, this.state.x);
      this.sound.updateAmbience(dt, 'windy', period, this.state.sanity, 0, this.state.transformed && !this.isHiding, true);

      const nearest = this.getNearestAction();
      if (nearest) {
        this.interactPrompt.classList.remove('hidden');
        this.interactLabel.textContent = nearest.label;
      } else {
        this.interactPrompt.classList.add('hidden');
      }

      this.updateHUD();
      const tSec = now * 0.001;
      const villagerStates: Ch6VillagerRenderState[] = VILLAGERS.map((v, idx) => {
        const vx = v.x + Math.sin(tSec * 0.55 + idx * 1.7) * 2.2;
        const movingV = Math.abs(Math.cos(tSec * 0.55 + idx * 1.7)) > 0.25;
        const nearPlayer = Math.abs(this.state.x - vx) < 2.6;
        return {
          id: v.id,
          x: vx,
          facing: nearPlayer ? (this.state.x >= vx ? 1 : -1) : Math.cos(tSec * 0.55 + idx * 1.7) >= 0 ? 1 : -1,
          visible: !(this.state.transformed && v.id === this.state.hostId),
          moving: !nearPlayer && movingV,
          eyesRed: v.id === this.state.hostId && litByFlashlight,
        };
      });

      this.world.update(
        dt,
        this.state.x,
        this.facing,
        isMoving,
        this.state.flashlightOn,
        this.state.gameMinutes,
        villagerStates,
        this.state.transformed,
        this.pheePopX,
        this.pheePopStunTimer > 0,
        this.isHiding,
        this.pheePopAiState,
        this.insideRoom,
        camOverrideX,
        targetFov
      );
    } else if (this.introSweepTimer > 0) {
      this.world.update(
        dt,
        this.state.x,
        this.facing,
        false,
        this.state.flashlightOn,
        19 * 60 + 30,
        [],
        true,
        24,
        false,
        false,
        'stalk',
        'outside',
        camOverrideX,
        targetFov
      );
    }
  }
}
