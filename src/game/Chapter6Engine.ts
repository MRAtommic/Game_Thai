import { SoundEngine } from '../audio/SoundEngine';
import { speakDialogueLine, stopVoiceActing } from '../audio/VoiceActor';
import { CutscenePlayer } from '../ui/CutscenePlayer';
import { clearDialogueHistory } from '../ui/DialogueEnhancer';
import { runHorrorMiniGameSession } from '../ui/HorrorMiniGames';
import { hudStat, iconLabel, setTouchButtonIcon } from '../ui/HudIcons';
import { CH6_MAX_X, CH6_MIN_X, Ch6VillagerRenderState, Chapter6World } from '../world/Chapter6World';
import { adjustNpcRelation, evaluateChapterRank, formatRelationBadge, getNpcRelation, resetChapterRelations } from './NpcTrustSystem';
import { formatClock24, isDetectiveModeEnabled, isTouchControlViewport, showSharedToast } from './SharedGameUtils';

const CH6_SAVE_KEY = 'reuan_chan_ch6_save_v2';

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
  evidence: { innocent: string; suspect: string };
}

interface ForensicProfile {
  coopTrace: string;
  marketWitness: string;
  bambooNote: string;
  graveOrigin: string;
  confessionLine: string;
  savedEpilogue: string;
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
  replies: VillagerReplySet;
  forensic: ForensicProfile;
}

const VILLAGERS: VillagerInfo[] = [
  {
    id: 'villager_a',
    name: 'ป้าสาย (แม่ค้าตลาด)',
    x: -29.0,
    facing: 1,
    innocentAct1: [
      'พ่อหนุ่มพรานเข้มมาพอดีเลย! ตั้งแต่คืนที่ไอ้จ้อยน้องชายเอ็งหายไป ไก่ในเล้าหลังตลาดก็โดนฉีกกินติดกันสามคืนซ้อนแล้วลูก...',
      'ตอนตีสองป้าได้ยินเสียงคนเดินลากเท้าผ่านหน้าร้านไปทางป่าไผ่ หมามันหอนเกรียวทั้งซอย ป้ายังไม่กล้าแง้มหน้าต่างดูเลย!',
    ],
    suspectAct1: [
      'เอ๊ะ... มาถามเซ้าซี้อะไรป้าแต่บ่าย! ป้าก็ขายกับข้าวอยู่ตลาดนี่แหละ จะไปรู้เรื่องไอ้จ้อยหรือไก่หายได้ยังไง...',
      'อึก... เก็บกระเทียมกับสายสิญจน์ในย่ามเอ็งไปห่างๆ หน่อยได้ไหม! กลิ่นมันฉุนจนป้าเวียนหัวไปหมดแล้ว!',
    ],
    innocentAct2: 'เสียงกรีดร้องเมื่อกี้มาจากดงตะเคียนแน่ๆ! ป้าเห็นเงาคนวิ่งโซเซสวนกลับเข้ามาในหมู่บ้าน... รีบไปช่วยเถอะพ่อหนุ่ม!',
    suspectAct2: 'มะ... ไม่ใช่ป้านะ! เสียงร้องนั่นป้าไม่ได้ทำ... แต่อย่าเข้าใกล้ป้าเกินไป เดี๋ยวป้ากลั้นความหิวไม่อยู่...',
    replies: {
      polite: {
        innocent: 'ป้านั่งเก็บร้านจนดึกทุกคืนจริงๆ ลูก คืนที่ไอ้จ้อยหายไป ป้าเห็นแกถือตะเกียงเดินข้ามสะพานไปทางป่าช้า ลองไปตรวจรอยเท้าแถวเล้าไก่กับตลาดดูสิ',
        suspect: 'ก็... ก็ป้าปิดร้านเข้านอนตั้งแต่สองทุ่มแล้ว! ไก่หายก็คงหมาจรจัดคาบไปกินแหละน่า อย่าไปขุดคุ้ยให้เสียขวัญชาวบ้านเลยพ่อหนุ่ม!',
      },
      press: {
        innocent: 'แหม ถามยังกับนายอำเภอเชียว! มือป้ามีแต่คราบน้ำพริกแกงไม่ได้เปื้อนเลือดสักหน่อย เอ้า ดมดูใกล้ๆ เลยก็ได้!',
        suspect: 'ว้าย! พูดอะไรปรักปรำคนแก่! ตีสองป้าแค่... แค่ลุกมาล้างมือหลังร้านเท่านั้นเอง อย่ามาจ้องตาป้าแบบนั้นนะ!!',
      },
      test: {
        innocent: 'กระเทียมสดหัวใหญ่ดีจังลูก หอมฉุนใช้ได้เลย เดี๋ยวเย็นนี้ป้าขอซื้อไปโขลกน้ำพริกบ้าง... เอ๊ะ สายสิญจน์นี่ของหมอธรรมบุญใช่ไหม?',
        suspect: 'อ่อก!! เอาออกไปเดี๋ยวนี้!! กลิ่นกระเทียมบ้าบออะไรเนี่ย ป้าแสบจมูกจนจะอ้วกอยู่แล้ว!!',
      },
      evidence: {
        innocent: 'โถเอ๊ย หลักฐานจากที่เกิดเหตุชัดขนาดนั้น ป้าอยู่แต่หน้าแผงขายของในตลาด ไม่ได้เฉียดไปทางทุ่งนาหรือป่าช้าเลยนะลูก ลองเทียบกลิ่นกับคราบที่เจอให้ดีๆ สิ!',
        suspect: 'น...นี่เอ็งไปเก็บเศษเชือกฟางกับคราบพริกแกงมาจากเล้าไก่เรอะ?! บ้าไปแล้ว! ตลาดนี้ใครๆ ก็ใช้เชือกฟางเหมือนกันทั้งนั้น... ออกไปจากร้านป้าเดี๋ยวนี้!!',
      },
    },
    forensic: {
      coopTrace: 'ข้างรั้วเล้าไก่ที่ถูกฉีก มี "เศษเชือกฟางมัดผัก" กับ "คราบพริกแกงสีแดงส้ม" ปนอยู่กับรอยเลือดสด — เป็นคราบที่ติดมาจากแผงขายของในตลาด!',
      marketWitness: 'บนโต๊ะไม้หลังตลาดพบรอยเล็บขูดยาวและรอยน้ำล้างมือตอนตีสอง ชาวบ้านข้างเรือนแอบกระซิบว่าเห็น "เงาร่างท้วมใส่ผ้าถุง" เดินโซเซหายเข้าไปในตรอกหลังแผงตลาด',
      bambooNote: 'โคนต้นตะเคียนพบ "ตะกรุดทองเหลืองแตกของไอ้จ้อย" พร้อมเศษผ้ากันเปื้อนขาดวิ่น — ในเศษกระดาษเปื้อนเลือด ไอ้จ้อยเขียนสั้นๆ ว่า "มันทนกลิ่นกระเทียมไม่ได้!"',
      graveOrigin: 'ข้างหลุมศพพบ "หม้อดินอาคมที่ถูกทุบแตก" และรอยขูดบนฝาโลงว่า ปอบเชื้อสายหลุดเข้าสิงคนเก็บสมุนไพรแถวชายป่าเมื่อสี่คืนก่อน — ผู้สิงต้องอยู่ใกล้แหล่งของสดทุกวันเพื่อระงับความหิว!',
      confessionLine: 'ฮึก... พรานเข้ม... สี่คืนก่อนป้าเดินเก็บใบมะกรูดท้ายป่าช้า เผลอไปเหยียบหม้อดินแตกเข้า... ตั้งแต่นั้นป้าก็หิวเนื้อดิบแทบขาดใจ... ป้าไม่ได้ตั้งใจทำร้ายน้องเอ็งนะ... แต่มันกำลังจะยึดร่างป้าแล้ว!!',
      savedEpilogue: 'ป้าสายฟื้นคืนสติอย่างปลอดภัยบนศาลาหมอธรรม หลังวิญญาณปอบถูกสะกดกลับลงหม้ออาคมจนสิ้นฤทธิ์',
    },
  },
  {
    id: 'villager_b',
    name: 'ลุงมิ่ง (ชาวนา)',
    x: -94.0,
    facing: 1,
    innocentAct1: [
      'ลุงเพิ่งเดินกลับมาจากคันนาเมื่อกี้ เห็นรอยเท้าแปลกๆ แถวซุ้มประตูป่าช้า... มันไม่ใช่รอยเท้าคนเดินธรรมดา แต่มันเป็นรอยตะกุยสี่ขา!',
      'ไอ้จ้อยน้องเอ็งเคยมาถามทางลุงเมื่อสามวันก่อน ลุงยังเตือนแกอยู่เลยว่าปอบบ้านดงมันชอบสิงคนที่จิตอ่อนตอนพลบค่ำ ระวังตัวไว้เด้อหล่า!',
    ],
    suspectAct1: [
      'ข... ข้าไม่ได้เดินไปแถวป่าช้าสักหน่อย! แดดบ่ายแค่นี้ทำไมมันร้อนแสบตาจังวะ...',
      'อย่าเอาไฟฉายมาส่องหน้าข้า! ตาข้าไม่ค่อยดี... ถ้าส่องอีกทีข้าไม่รับรองนะว่ามันจะเกิดอะไรขึ้น!',
    ],
    innocentAct2: 'ดูนั่นสิ! หมอกเย็นลงจัดผิดปกติแล้ว เสียงร้องเมื่อกี้มาจากทางดงตะเคียน รีบไปเช็กกับหมอธรรมบุญเร็วเข้า!',
    suspectAct2: 'แฮ่ก... กลิ่นเลือดจากป่าไผ่มันลอยมาถึงคันนาเลยว่ะ... ท้องข้ามันปั่นป่วนจนยืนแทบไม่อยู่แล้ว!',
    replies: {
      polite: {
        innocent: 'ลุงวิดน้ำเข้านาเสร็จก็รีบเข้าเรือนตั้งแต่ค่ำเลยหล่า แต่ตอนเช้าเดินผ่านเล้าไก่ท้ายทุ่ง เห็นไม้เล้าโดนฉีกเหมือนโดนสัตว์ร้ายกัด ลองแวะไปตรวจดูเถอะ',
        suspect: 'ก็... ก็ข้าออกไปไล่นกไล่หนูแถวคันนาตอนดึกนั่นแหละ ทำไมต้องมารายงานเอ็งทุกฝีก้าวด้วยวะ!',
      },
      press: {
        innocent: 'เอ็งสงสัยลุงเรอะ? ลุงทำนาอยู่นี่มาสี่สิบปีไม่เคยเบียดเบียนใคร ถ้าอยากรู้ความจริงก็ลองไปดูคราบที่ติดอยู่ตรงที่เกิดเหตุเองสิ!',
        suspect: 'หุบปากนะไอ้หนุ่ม!! ข้าแค่ปวดหัวเลยตาขวาง... อย่ามาต้อนข้าจนมุม เดี๋ยวจะหาว่าคนแก่ไม่เตือน!',
      },
      test: {
        innocent: 'อืม สายสิญจน์ของหมอธรรมบุญนี่ขลังดีแฮะ จับแล้วอุ่นใจ... ส่วนกระเทียมนี่ลุงก็เคี้ยวกินกับน้ำพริกทุกวันอยู่แล้ว',
        suspect: 'ฮึ่ย!! ถอยไป!! อย่าเอาเส้นสายสิญจน์บ้าๆ นั่นมาแตะตัวข้า!! ผิวข้ามันแสบเหมือนโดนน้ำกรดราด!!',
      },
      evidence: {
        innocent: 'เออ แปลกจริงด้วย... ลุงอยู่แต่ท้ายทุ่งฝั่งตะวันตก ไม่ได้เข้าตลาดหรือข้ามไปป่าช้าตอนดึกเลยนะหล่า ลองเอาหลักฐานนี้ไปซักคนที่อยู่ใกล้จุดเกิดเหตุอีกทีสิ!',
        suspect: 'ด...ดินโคลนคันนาใครมันก็เหยียบติดเท้ากันได้ทั้งนั้นโว้ย!! เอ็งอย่ามามั่วเอาเศษฟางข้าวมาปรักปรำข้านะ... ถอยออกไปเดี๋ยวข้าคุมตัวเองไม่อยู่!!',
      },
    },
    forensic: {
      coopTrace: 'ข้างรั้วเล้าไก่ที่ถูกฉีก มี "โคลนเหนียวท้องนา" และ "เศษฟางข้าวสด" ตกเกลื่อนปนอยู่กับขนไก่ — เป็นโคลนที่พบเฉพาะบริเวณคันนาท้ายหมู่บ้าน!',
      marketWitness: 'ข้างโต๊ะไม้ตลาดพบรอยเท้าเปล่าขนาดใหญ่เหยียบโคลนเลอะเป็นทางยาว มุ่งหน้ากลับไปทางทิศตะวันตกสู่ "คันนาท้ายหมู่บ้าน" ตอนตีสอง',
      bambooNote: 'โคนต้นตะเคียนพบ "ตะกรุดทองเหลืองแตกของไอ้จ้อย" พร้อมเศษเชือกมัดรวงข้าว — ในเศษกระดาษเปื้อนเลือด ไอ้จ้อยเขียนไว้ว่า "มันกลัวแสงไฟสว่าง ตาแดงวาวในเงามืด!"',
      graveOrigin: 'ข้างหลุมศพพบ "หม้อดินอาคมที่ถูกทุบแตก" มีรอยเสียมขุดดินกระทบจนร้าว — ผู้ที่เผลอขุดไปโดนหม้อดินอาคมกลางคืนเมื่อสี่วันก่อนกำลังถูกปอบกลืนกินสติทีละน้อย!',
      confessionLine: 'อ๊ากก... พรานเข้ม... คืนนั้นข้าแค่จะขุดร่องน้ำท้ายป่าช้า ดันจอบไปฟาดหม้อดินโบราณแตก... ควันดำมันพุ่งเข้าปากข้า! หนีไปเถอะหล่า... ข้าหยุดมันไม่ได้แล้ว!!',
      savedEpilogue: 'ลุงมิ่งฟื้นคืนสติท่ามกลางแสงอรุณและก้มกราบขอบคุณพรานเข้มที่ช่วยดึงดวงจิตกลับมาได้ทัน',
    },
  },
  {
    id: 'villager_c',
    name: 'น้าเขียว (สัปเหร่อ)',
    x: 56.0,
    facing: -1,
    innocentAct1: [
      'น้าเฝ้าซุ้มป่าช้าอยู่ตรงนี้ตั้งแต่เช้า แต่เมื่อคืนมีหลุมศพใหม่โดนคุ้ยดินจนกระจุย ทั้งที่ไม่มีหมาจรจัดหลงเข้ามาเลย',
      'สามคืนก่อนไอ้จ้อยน้องเอ็งเคยแวะมาขอดูหม้อดินอาคมแถวเมรุ แล้วแกก็หายเข้าป่าไผ่ไปเลย... น้ายังภาวนาให้แกยังรอดอยู่นะ',
    ],
    suspectAct1: [
      'เฮอะ... ได้กลิ่นคาวเลือดเหรอ? ก็น้าเป็นสัปเหร่อ อยู่กับศพทั้งวันมันก็ต้องมีกลิ่นติดตัวบ้างสิวะ!',
      'ว่าแต่... คืนนี้เอ็งจะเดินกลับคนเดียวไหวเหรอพ่อหนุ่ม? เนื้อแน่นๆ อย่างเอ็งเนี่ย ผีปอบมันชอบนักแล... ฮึๆ',
    ],
    innocentAct2: 'เมื่อกี้มีเงาคลานสี่ขาพุ่งผ่านซุ้มประตูเข้าไปในดงตะเคียน! น้าตัวแข็งทื่อขยับไม่ออกเลย!',
    suspectAct2: 'ใกล้ค่ำแล้ว... ในป่าช้านี่มันเงียบดีนะ เหมาะแก่การฉีกเนื้อกินเงียบๆ เลยว่าไหม!',
    replies: {
      polite: {
        innocent: 'น้าเตรียมฟืนเผาศพไว้ข้างเมรุตั้งแต่เย็น หากเอ็งจะเข้าป่าช้าคืนนี้ อย่าลืมแวะรับข้าวสารเสกจากหมอธรรมบุญติดตัวไว้ด้วยนะ',
        suspect: 'ไม่มีอะไรหรอกน่า... ดินหลุมศพมันแค่ยุบเพราะฝนเซาะ คิดมากไปเองทั้งนั้นแหละไอ้หนุ่ม',
      },
      press: {
        innocent: 'ไอ้หนุ่ม คิดว่าสัปเหร่ออย่างน้าเป็นผีหรือไง? เล็บน้าดำเพราะถ่านเมรุ ไม่ได้เปื้อนเลือดไก่! ลองไปตรวจร่องรอยในตลาดกับเล้าไก่ดูเทียบสิ!',
        suspect: 'เหอะๆ... ตาไวดีนี่หว่า แต่วันนี้ในป่าช้ามีแค่น้ากับเอ็งสองคน... ลองเดาดูสิว่าใครจะรอดออกไปก่อนมืด!',
      },
      test: {
        innocent: 'โห กลิ่นว่านกระเทียมกับสายสิญจน์แรงดีจัง น้าก็พกติดเอวไว้กันผีป่าช้าเหมือนกัน เอ็งกำไว้ให้แน่นๆ นะคืนนี้',
        suspect: 'กร๊อดด... ชักช้า! เอาสายสิญจน์เน่าๆ นั่นออกไปให้พ้นหน้าน้า!! อย่ามาลองดีกับของสูงแถวป่าช้านะโว้ย!',
      },
      evidence: {
        innocent: 'น้าไม่ได้เหยียบเข้าหมู่บ้านตั้งแต่หัวค่ำเลยพ่อหนุ่ม มีชาวบ้านแถวสะพานยืนยันได้ ถ้ารอยเปื้อนมันไม่ใช่ขี้เถ้าเมรุ ก็แสดงว่าปอบมันแฝงอยู่ในหมู่บ้านโน่นแล้ว!',
        suspect: 'ข...ขี้เถ้าเมรุกับผงดินป่าช้าตกอยู่ตรงเล้าไก่เรอะ?! ...ฮ่าๆๆๆ เอ็งมันฉลาดกว่าน้องชายเอ็งเยอะเลยพรานเข้ม! แต่รู้ความจริงตอนนี้มันก็สายไปแล้ว!!',
      },
    },
    forensic: {
      coopTrace: 'ข้างรั้วเล้าไก่ที่ถูกฉีก มี "ผงขี้เถ้าถ่านเมรุ" และ "ดินแดงป่าช้า" ร่วงหล่นปะปนกับรอยเล็บยาว — เป็นดินและเถ้าถ่านที่มาจากลานเผาศพฝั่งตะวันออกเท่านั้น!',
      marketWitness: 'บนโต๊ะไม้ข้างตลาดพบรอยมือเปื้อนเขม่าดำ ชาวบ้านริมสะพานจำได้ว่าตอนตีสองเห็น "เงาร่างสูงผอมคาดผ้าขาวม้า" เดินย้อนข้ามสะพานไม้กลับเข้าป่าช้า',
      bambooNote: 'โคนต้นตะเคียนพบ "ตะกรุดทองเหลืองแตกของไอ้จ้อย" ตกอยู่ข้างก้านธูปไหม้ — ในกระดาษเปื้อนเลือด ไอ้จ้อยเขียนว่า "คนเฝ้าฝั่งป่าช้าไม่ยอมเดินเข้าใกล้วงสายสิญจน์เลย!"',
      graveOrigin: 'ข้างหลุมศพพบ "หม้อดินอาคมที่ถูกทุบแตก" และรอยเท้าเดินวนรอบเมรุ — มีคนพยายามเปิดหม้อเอาของขลังเมื่อสี่คืนก่อน แต่กลับถูกผีปอบในหม้อกระโจนเข้าสิงร่างแทน!',
      confessionLine: 'กร๊อด... ข้ามันโลภเอง... ข้าแอบทุบหม้อดินหวังจะเอาตะกรุดทองคำข้างในมาขาย แต่ผีปอบมันพุ่งเข้าคอข้าแทน! ยิงข้าให้จบเถอะพรานเข้ม... ก่อนข้าจะกินคนทั้งหมู่บ้าน!!',
      savedEpilogue: 'น้าเขียวสลบลงข้างซุ้มป่าช้าแต่ยังมีลมหายใจ ก่อนจะสำนึกผิดและบวชอุทิศส่วนกุศลให้ดวงวิญญาณทั้งหมู่บ้าน',
    },
  },
  {
    id: 'villager_d',
    name: 'อีคำ (สาวโรงสี)',
    x: -3.5,
    facing: -1,
    innocentAct1: [
      'หนูกลัวจะตายอยู่แล้วพี่พราน! เมื่อคืนตอนตีหนึ่งได้ยินเสียงเคี้ยวกร้วมๆ อยู่ข้างเล้าไก่ พอเปิดไฟดูก็เห็นแค่เงาหลังไวๆ วิ่งข้ามสะพานไป',
      'สามวันก่อนพี่จ้อยยังแวะมาขอน้ำดื่มที่โรงสีอยู่เลย พี่ต้องช่วยหาพี่จ้อยให้เจอนะคะ คืนนี้อย่าทิ้งชาวบ้านไปไหนเลย!',
    ],
    suspectAct1: [
      'พี่ชายมาชวนคุยเหรอคะ? หนูไม่ได้ออกไปไหนเลยนะเมื่อคืน... แค่หิวดึกๆ เลยลงไปเดินเล่นหลังโรงสีนิดเดียวเอง',
      'ฮิๆ... พี่ส่องไฟฉายมาทางหนูทำไมคะ? อยากเห็นตาหนูชัดๆ เหรอ... ระวังจะติดใจนะคะ',
    ],
    innocentAct2: 'กรี๊ดด!! พี่ได้ยินเสียงร้องจากดงตะเคียนไหมคะ?! หนูขาอ่อนไปหมดแล้ว!',
    suspectAct2: 'ฮิๆ... เสียงร้องนั่นหอมกลิ่นเลือดจังเลยนะคะพี่... รอฟ้ามืดอีกนิดเถอะ เดี๋ยวหนูจะไปหาถึงที่เลย!',
    replies: {
      polite: {
        innocent: 'หนูอยู่ช่วยแม่สีข้าวตั้งแต่เช้าจริงๆ ค่ะพี่ ถ้าพี่จะเดินเข้าป่าไผ่ระวังโคนต้นตะเคียนด้วยนะคะ เมื่อเช้าหนูเห็นเหมือนมีของตกอยู่แถวนั้น',
        suspect: 'หนูก็อยู่แต่ในโรงสีนี่แหละค่ะ... เอ๊ะ ทำไมพี่จ้องปากหนูจัง มีอะไรติดอยู่หรือคะ? ฮิๆ',
      },
      press: {
        innocent: 'พี่กล่าวหาหนูแบบนี้ได้ไงคะ?! หนูตัวแค่นี้จะไปฉีกไก่ดิบๆ กินได้ยังไง พี่ลองดูเงาหนูบนพื้นก็ได้มันยังขยับตามปกติเลย!',
        suspect: 'ว้าย... พี่ชายดุจังเลยนะคะ แต่ยิ่งพี่บีบคั้นหนู... ข้างในตัวหนูมันยิ่งอยากฉีกอกพี่ออกมาดูจังเลยค่ะ ฮิๆ!!',
      },
      test: {
        innocent: 'ว้าย กลิ่นกระเทียมฉุนจังเลยค่ะพี่! แต่หนูไม่กลัวหรอกค่ะ แม่หนูยังแขวนกระเทียมไว้หน้าประตูโรงสีตั้งหลายพวงเลย',
        suspect: 'กรี๊ด!! เอาสายสิญจน์ออกไป!! แสบตา!! อย่าเอาขยะพวกนั้นมาโดนตัวหนูนะ... เดี๋ยวหนูจะกัดให้คอขาดเลย!!',
      },
      evidence: {
        innocent: 'พี่เจอหลักฐานแบบนี้ยิ่งชัดเลยค่ะว่าไม่ใช่หนู! หนูอยู่แต่ในโรงสีกลางหมู่บ้าน ไม่เคยไปยุ่งกับคราบพวกนั้นเลย ลองเชื่อมเบาะแสกับคนอื่นดูนะคะพี่!',
        suspect: 'ร...รำข้าวกับแกลบตกอยู่ข้างเล้าไก่กับรอยเท้าเล็กๆ งั้นเหรอคะ?! ฮิๆ... ก็น้องชายพี่มันบังอาจเอาตะกรุดมาขวางทางหนูเองนี่นา... พี่อยากตามไปอยู่กับน้องไหมคะ?!',
      },
    },
    forensic: {
      coopTrace: 'ข้างรั้วเล้าไก่ที่ถูกฉีก มี "ผงรำข้าวละเอียด" และ "เปลือกแกลบ" ปลิวติดคราบเลือดสดเป็นหย่อมๆ — เป็นฝุ่นข้าวที่ติดตัวเฉพาะคนทำงานในโรงสี!',
      marketWitness: 'ข้างโต๊ะไม้ตลาดพบรอยเท้าขนาดเล็กเรียวเปื้อนผงแกลบสีเหลือง มุ่งหน้าลัดเลาะกลับเข้าไปทาง "โรงสีกลางหมู่บ้าน" ช่วงตีสอง',
      bambooNote: 'โคนต้นตะเคียนพบ "ตะกรุดทองเหลืองแตกของไอ้จ้อย" พันอยู่กับเส้นผมยาวสีดำ — ในเศษกระดาษเปื้อนเลือด ไอ้จ้อยเขียนว่า "เงาของมันบนพื้นไม่ขยับตามตัว!"',
      graveOrigin: 'ข้างหลุมศพพบ "หม้อดินอาคมที่ถูกทุบแตก" ข้างตะกร้าเก็บหน่อไม้ — หญิงสาวที่หลงเข้ามาเก็บหน่อไม้ตอนเย็นเมื่อสี่วันก่อนเผลอแกะผ้ายันต์ปิดปากหม้อออกจนถูกปอบเข้าสิง!',
      confessionLine: 'ฮึก... พี่พราน... สี่วันก่อนหนูหลงเข้าป่าช้าไปเก็บหน่อไม้แล้วเผลอเปิดผ้ายันต์บนหม้อดิน... หนูหนาวไปทั้งตัว... ช่วยฆ่ามันที... ก่อนหนูจะไม่เหลือความเป็นคนแล้ว!!',
      savedEpilogue: 'อีคำทรุดลงร้องไห้ด้วยความโล่งอกเมื่อวิญญาณปอบถูกขับพ้นร่าง ชาวบ้านต่างช่วยกันพาเธอกลับโรงสีอย่างปลอดภัย',
    },
  },
];

interface Ch6SaveState {
  act: 1 | 2 | 3 | 4;
  gameMinutes: number;
  x: number;
  sanity: number;
  flashlightOn: boolean;
  hostId: VillagerId;
  talkedMorThamIntro: boolean;
  foundJoiCloth: boolean;
  cluesFound: string[];
  ammoLooted: string[];
  interrogatedIds: VillagerId[];
  evidencePressedIds: VillagerId[];
  accusedId: VillagerId | null;
  shotgunMag: number;
  shotgunReserve: number;
  holyCharms: number;
  pheePopHp: number;
  pheePopMaxHp: number;
  transformed: boolean;
  banishReady: boolean;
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
  private miniGameCleanup: (() => void) | null = null;

  private pheePopX = 36;
  private pheePopStunTimer = 0;
  private pheePopAttackCd = 0;
  private pheePopAiState: 'stalk' | 'telegraph' | 'pounce' = 'stalk';
  private pheePopAiTimer = 0;
  private hitstopTimer = 0;
  private isHiding = false;
  private insideRoom: 'outside' | 'mor_tham_house' = 'outside';
  private outsideReturnX = -58;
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
  private btnNotebook = document.getElementById('btn-notebook');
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
      act: 1,
      gameMinutes: 15 * 60 + 15,
      x: -48,
      sanity: 100,
      flashlightOn: false,
      hostId,
      talkedMorThamIntro: false,
      foundJoiCloth: false,
      cluesFound: [],
      ammoLooted: [],
      interrogatedIds: [],
      evidencePressedIds: [],
      accusedId: null,
      shotgunMag: 2,
      shotgunReserve: 4,
      holyCharms: 3,
      pheePopHp: 12,
      pheePopMaxHp: 12,
      transformed: false,
      banishReady: false,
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
    this.introSweepTimer = 4.6;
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
        this.state = { ...this.createNewState(), ...(JSON.parse(raw) as Partial<Ch6SaveState>) };
        this.act2Triggered = this.state.act >= 3 || this.state.cluesFound.length >= 2;
        this.phase2Triggered = this.state.transformed && this.state.pheePopHp <= Math.ceil(this.state.pheePopMaxHp / 2);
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
    this.miniGameCleanup?.();
    this.miniGameCleanup = null;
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

  private runHorrorMiniGame(
    kind: 'lockpick' | 'breath_hide' | 'tape_tune' | 'stealth_search' | 'fuse_repair' | 'incense_ritual',
    title: string,
    subtitle: string,
    onSuccess: () => void,
    onFail?: () => void
  ): void {
    runHorrorMiniGameSession(
      {
        sound: this.sound,
        modalBackdrop: this.modal,
        modalTitle: this.modalTitle,
        modalBody: this.modalBody,
        prepareOpen: () => {
          this.miniGameCleanup?.();
          this.modalOpen = true;
          this.codes.clear();
          this.touchMoveDir = 0;
        },
        closeModal: () => this.closeModal(),
        setCleanup: (fn) => {
          this.miniGameCleanup = fn;
        },
      },
      kind,
      title,
      subtitle,
      onSuccess,
      onFail
    );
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
        } else if (e.code === 'KeyN') {
          this.openNotebookModal();
        } else if (e.code === 'KeyT') {
          if (!this.state.transformed) {
            if (!this.state.foundJoiCloth || this.state.cluesFound.length < 2) {
              this.showToast('ยังเร่งค่ำไม่ได้ — ต้องตรวจเรือนหมอธรรมและเก็บเบาะแสที่เกิดเหตุอย่างน้อย 2 จุดก่อน!', true);
            } else {
              this.state.act = 3;
              this.state.gameMinutes = 18 * 60 + 15;
              this.showToast('เข้าสู่ช่วงพลบค่ำแล้ว! รีบไปทำพิธีชี้ตัวผีปอบที่หมอธรรมบุญ (-52 ม.)');
              this.saveGame();
              this.updateHUD();
            }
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
    this.btnNotebook?.addEventListener('click', () => this.openNotebookModal(), sig);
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
    this.miniGameCleanup?.();
    this.miniGameCleanup = null;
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

  private getHostInfo(): VillagerInfo {
    return VILLAGERS.find((v) => v.id === this.state.hostId) ?? VILLAGERS[0];
  }

  private openNotebookModal(): void {
    if (!this.running || this.dialogueActive) return;
    const host = this.getHostInfo();
    const clueLabels: Record<string, { title: string; text: string }> = {
      coop_paddy: { title: '1. เล้าไก่ท้ายทุ่งนา (-106 ม.)', text: host.forensic.coopTrace },
      claw_market: { title: '2. โต๊ะไม้หลังตลาด (-16 ม.)', text: host.forensic.marketWitness },
      organs_bamboo: { title: '3. โคนต้นตะเคียนป่าไผ่ (+45 ม.)', text: host.forensic.bambooNote },
      grave_cemetery: { title: '4. หลุมศพป่าช้าโบราณ (+77 ม.)', text: host.forensic.graveOrigin },
    };

    const foundHtml =
      this.state.cluesFound.length === 0
        ? '<p style="opacity:0.75">ยังไม่ได้ตรวจหลักฐานจากที่เกิดเหตุทั้ง 4 จุด</p>'
        : this.state.cluesFound
            .map((id) => {
              const c = clueLabels[id];
              return c
                ? `<div class="clue-item"><strong>${c.title}</strong><p style="margin:4px 0 0">${c.text}</p></div>`
                : '';
            })
            .join('');

    const villagerHtml = VILLAGERS.map((v) => {
      const rel = getNpcRelation('ch6', v.id);
      const badge = formatRelationBadge(rel);
      const notes = rel.notes.length > 0 ? rel.notes.join(' • ') : 'ยังไม่ได้สอบปากคำ';
      return `<div class="clue-item"><strong>${v.name}</strong> <span style="float:right;opacity:0.85">[${badge}]</span><p style="margin:4px 0 0;opacity:0.86">${notes}</p></div>`;
    }).join('');

    this.openModal(
      'สมุดบันทึกสืบสวน — คดีผีปอบบ้านดง',
      `
      <div class="clue-item" style="border-left:3px solid #d4af6a">
        <strong>ปมเริ่มต้น: การหายตัวของไอ้จ้อย</strong>
        <p style="margin:4px 0 0">${
          this.state.foundJoiCloth
            ? 'พบผ้าขาวม้าเปื้อนเลือดและสมุดข่อยตำราผีปอบในเรือนหมอธรรมบุญ — ไอ้จ้อยถูกผีปอบเชื้อสายลากหายไปทางดงตะเคียนเมื่อสามคืนก่อน'
            : 'ขึ้นเรือนหมอธรรมบุญ (-58 ม.) เพื่อตรวจข้าวของที่เหลืออยู่ของไอ้จ้อยและอ่านตำราจับผีปอบ'
        }</p>
      </div>
      <h4 style="margin:12px 0 6px;color:#e5c17b">หลักฐานนิติเวชที่เกิดเหตุ (${this.state.cluesFound.length}/4)</h4>
      ${foundHtml}
      <h4 style="margin:12px 0 6px;color:#e5c17b">แฟ้มคำให้การชาวบ้านบ้านดง</h4>
      ${villagerHtml}
      `
    );
  }

  private getNearestAction(): { label: string; run: () => void } | null {
    const x = this.state.x;
    if (this.insideRoom === 'mor_tham_house') {
      if (x < -3.6) {
        return {
          label: 'ลงบันไดออกจากเรือนหมอธรรมบุญ',
          run: () => {
            this.sound.playDoorCreak();
            this.insideRoom = 'outside';
            this.state.x = this.outsideReturnX;
          },
        };
      }
      if (Math.abs(x - -2.5) < 2.0 && !this.state.ammoLooted.includes('ammo_house')) {
        return {
          label: 'เก็บกระสุนลูกซองอาคมในลังไม้ (+6 นัด)',
          run: () => {
            this.state.ammoLooted.push('ammo_house');
            this.state.shotgunReserve += 6;
            this.sound.playPickup();
            this.saveGame();
            this.showToast('ได้รับกระสุนลูกซองอาคม +6 นัด!');
          },
        };
      }
      if (Math.abs(x - 0.5) < 2.1 && !this.state.foundJoiCloth) {
        return {
          label: 'ตรวจผ้าขาวม้าของไอ้จ้อย & สมุดข่อยตำราผีปอบ',
          run: () => this.inspectMorThamLedger(),
        };
      }
      if (Math.abs(x - 3.2) < 2.0) {
        return {
          label: 'จุดธูปบูชาหิ้งอาคมหมอธรรมบุญ (+20 สติ)',
          run: () => {
            this.state.sanity = Math.min(100, this.state.sanity + 20);
            this.sound.playClueChime();
            this.showToast('จิตใจสงบลงใต้ควันธูปอาคม (+20 สติ)');
          },
        };
      }
      return null;
    }

    if (Math.abs(x - -58) < 2.2) {
      return {
        label: 'ขึ้นบันไดเข้าเรือนหมอธรรมบุญ',
        run: () => {
          this.sound.playDoorCreak();
          this.outsideReturnX = x;
          this.insideRoom = 'mor_tham_house';
          this.state.x = -4.2;
        },
      };
    }

    if (Math.abs(x - 96) < 2.4 && !this.state.ammoLooted.includes('ammo_morgue')) {
      return {
        label: 'ค้นโรงเก็บศพเก่าป่าช้า (รับกระสุนลูกซอง +6 นัด)',
        run: () => {
          this.state.ammoLooted.push('ammo_morgue');
          this.state.shotgunReserve += 6;
          this.sound.playPickup();
          this.saveGame();
          this.showToast('ค้นโรงเก็บศพพบกระสุนลูกซองอาคม +6 นัด!');
        },
      };
    }

    if (Math.abs(x - 84) < 2.2 && !this.state.ammoLooted.includes('ammo_cemetery')) {
      return {
        label: 'เก็บกระสุนลูกซองตกข้างหลุมศพ (+6 นัด)',
        run: () => {
          this.state.ammoLooted.push('ammo_cemetery');
          this.state.shotgunReserve += 6;
          this.sound.playPickup();
          this.saveGame();
          this.showToast('เก็บกระสุนลูกซองข้างหลุมศพ +6 นัด!');
        },
      };
    }

    if (Math.abs(x - -52) < 2.4) {
      return {
        label: this.state.transformed
          ? 'ขอข้าวสารเสกเพิ่มในวงสายสิญจน์หมอธรรมบุญ'
          : 'คุยกับหมอธรรมบุญ / ทำพิธีชี้ตัวผีปอบ',
        run: () => this.interactMorTham(),
      };
    }

    if (this.state.transformed && this.state.banishReady && Math.abs(x - 77) < 3.4) {
      return {
        label: 'ทำพิธีจุดธูปสะกดวิญญาณผีปอบลงหม้ออาคม!',
        run: () => this.performFinalSealRitual(),
      };
    }

    if (this.state.transformed && !this.state.banishReady) {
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
              this.showToast(this.isHiding ? `ซ่อนตัวหลัง${spot.name} — กลั้นหายใจเงียบไว้!` : 'ก้าวออกจากที่ซ่อนแล้ว');
            },
          };
        }
      }
    }

    if (!this.state.transformed) {
      for (const v of VILLAGERS) {
        if (Math.abs(x - v.x) < 2.4) {
          return {
            label: `สอบปากคำ ${v.name}`,
            run: () => this.talkToVillager(v),
          };
        }
      }
    }

    if (!this.state.transformed) {
      const host = this.getHostInfo();
      const clues: { id: string; x: number; label: string; headline: string; desc: string }[] = [
        {
          id: 'coop_paddy',
          x: -106,
          label: 'ตรวจเล้าไก่ที่ถูกฉีกท้ายทุ่งนา',
          headline: 'ร่องรอยที่เล้าไก่ท้ายทุ่งนา',
          desc: `ไม้รั้วเล้าไก่ถูกฉีกด้วยแรงมหาศาลเหมือนกรงเล็บสัตว์ป่า...\n\n[หลักฐานที่พบ]: ${host.forensic.coopTrace}`,
        },
        {
          id: 'claw_market',
          x: -16,
          label: 'ตรวจรอยเล็บและคราบเลือดหลังตลาด',
          headline: 'ร่องรอยหลังตลาดบ้านดง',
          desc: `พบรอยเล็บยาว 4 นิ้วขูดเป็นทางบนโต๊ะไม้และกลิ่นคาวเลือดสด...\n\n[พยานและทิศทาง]: ${host.forensic.marketWitness}`,
        },
        {
          id: 'organs_bamboo',
          x: 45,
          label: 'ตรวจโคนต้นตะเคียนกลางป่าไผ่',
          headline: 'หลักฐานของไอ้จ้อยใต้ต้นตะเคียน',
          desc: `ใต้รากตะเคียนมีเศษเครื่องในสัตว์และรอยต่อสู้ดุเดือด...\n\n[ของที่ไอ้จ้อยทิ้งไว้]: ${host.forensic.bambooNote}`,
        },
        {
          id: 'grave_cemetery',
          x: 77,
          label: 'ตรวจหลุมศพถูกขุดและหม้อดินแตกในป่าช้า',
          headline: 'ต้นตอผีปอบแห่งป่าช้าบ้านดง',
          desc: `ดินหน้าหลุมศพถูกคุ้ยกระจุยรอบเศษหม้อดินอาคมที่แตกเป็นเสี่ยง...\n\n[เบาะแสต้นตอ]: ${host.forensic.graveOrigin}`,
        },
      ];
      for (const c of clues) {
        if (Math.abs(x - c.x) < 2.3 && !this.state.cluesFound.includes(c.id)) {
          return {
            label: c.label,
            run: () => this.collectForensicClue(c),
          };
        }
      }
    }
    return null;
  }

  private inspectMorThamLedger(): void {
    this.state.foundJoiCloth = true;
    if (this.state.act < 2) this.state.act = 2;
    this.state.gameMinutes = Math.max(this.state.gameMinutes, 15 * 60 + 45);
    this.sound.playClueChime();
    this.saveGame();
    this.startDialogue([
      {
        speaker: 'พรานเข้ม (ก้มหยิบผ้าขาวม้าเปื้อนเลือดแห้งบนโต๊ะ)',
        role: 'ภายในเรือนหมอธรรมบุญ',
        text: 'นี่มันผ้าขาวม้าของไอ้จ้อย... ชายผ้าถูกกรงเล็บฉีกขาดเป็นริ้วๆ ตั้งแต่สามคืนก่อนที่มันตามรอยผีปอบเข้าป่าไผ่!',
      },
      {
        speaker: 'สมุดข่อยตำราผีปอบโบราณ',
        role: 'บันทึกอาคมหมอธรรมบุญ',
        text: 'ตำราระบุไว้ชัด: "ปอบเชื้อสายจะซ่อนตัวในร่างคนเป็นยามกลางวัน แต่ไม่อาจลบคราบจากอาชีพเดิม รอยเท้า และอาการแพ้แสงจ้า/กระเทียม/สายสิญจน์ได้ — จงตรวจที่เกิดเหตุทั้ง 4 จุดแล้วนำหลักฐานไปซักค้านชาวบ้านก่อนพลบค่ำ!"',
      },
      {
        speaker: 'พรานเข้ม (กำลูกซองอาคมแน่น)',
        role: 'ภายในเรือนหมอธรรมบุญ',
        text: 'ถ้าไอ้จ้อยยังมีลมหายใจ ข้าต้องจับตัวร่างสิงให้ได้ก่อนฟ้ามืด! กด [N] เปิดสมุดบันทึกเทียบหลักฐานได้ตลอดเวลา',
      },
    ]);
    this.updateHUD();
  }

  private collectForensicClue(c: { id: string; headline: string; desc: string }): void {
    this.state.cluesFound.push(c.id);
    if (this.state.act < 2) this.state.act = 2;
    this.sound.playClueChime();

    // Advance narrative time naturally with each discovery so afternoon -> twilight -> dusk feels grounded
    const count = this.state.cluesFound.length;
    const targetMinutes = count === 1 ? 16 * 60 + 15 : count === 2 ? 17 * 60 + 10 : count === 3 ? 17 * 60 + 45 : 18 * 60 + 15;
    if (this.state.gameMinutes < targetMinutes) {
      this.state.gameMinutes = targetMinutes;
    }
    if (count >= 3) {
      this.state.act = 3;
    }
    this.saveGame();

    const lines: Ch6DialogueLine[] = [
      {
        speaker: c.headline,
        role: `บันทึกนิติเวช (${count}/4)`,
        text: c.desc,
      },
    ];

    if (count === 1) {
      lines.push({
        speaker: 'พรานเข้ม (จดลงสมุดบันทึก)',
        role: 'นักล่าอาคม',
        text: 'หลักฐานชิ้นแรกเริ่มตีวงแคบลงแล้ว... ตอนนี้ข้าเอาหลักฐานนี้ไป "ซักค้าน" ชาวบ้านทั้ง 4 คนเพื่อจับพิรุธคำโกหกได้แล้ว!',
      });
    } else if (count === 2 && !this.act2Triggered) {
      this.act2Triggered = true;
      this.sound.playPheePopGrowl();
      lines.push(
        {
          speaker: 'เสียงกรีดร้องจากดงตะเคียน!',
          role: 'เหตุการณ์ด่วน — ยามโพล้เพล้',
          text: 'กรี๊ดดด!! ... "ช่วยด้วย! ไอ้จ้อยยังหายใจอยู่ข้างป่าไผ่... แต่มันมีตัวอะไรตาแดงฉานกำลังลากอะไรบางอย่างเข้าไปในป่าช้า!!"',
        },
        {
          speaker: 'พรานเข้ม',
          role: 'นักล่าอาคม',
          text: 'ฟ้าเริ่มแดงโพล้เพล้แล้ว! ชาวบ้านกำลังตื่นตระหนก — รีบตามเก็บหลักฐานที่เหลือและส่องไฟฉาย [F] จับแววตาแดงก่อนที่มันจะกลายร่างเต็มตัว!',
        }
      );
    } else if (count >= 4) {
      lines.push({
        speaker: 'พรานเข้ม (ปะติดปะต่อหลักฐานครบทั้ง 4 จุด)',
        role: 'นักล่าอาคม',
        text: 'ครบหมดแล้วทั้งคราบอาชีพ รอยเท้า คำเตือนสุดท้ายของไอ้จ้อย และหม้อดินแตกในป่าช้า! กด [N] ทวนหลักฐานให้แม่น แล้วกลับไปทำพิธีชี้ตัวที่หมอธรรมบุญ (-52 ม.) เดี๋ยวนี้!',
      });
    }

    this.startDialogue(lines);
    this.updateHUD();
  }

  private tryInteract(): void {
    const act = this.getNearestAction();
    if (act) act.run();
  }

  private talkToVillager(v: VillagerInfo): void {
    const isHost = v.id === this.state.hostId;
    if (!this.state.interrogatedIds.includes(v.id)) {
      this.state.interrogatedIds.push(v.id);
      this.saveGame();
    }
    const role = this.act2Triggered ? 'ชาวบ้านบ้านดง (ตื่นตระหนก)' : 'ชาวบ้านบ้านดง';
    const opening = this.act2Triggered
      ? isHost
        ? v.suspectAct2
        : v.innocentAct2
      : (isHost ? v.suspectAct1 : v.innocentAct1).join('\n\n');

    const choices: Ch6DialogueChoice[] = [
      {
        label: 'ถามดีๆ เรื่องเหตุการณ์เมื่อคืนและไอ้จ้อย',
        action: () => {
          const reply = isHost ? v.replies.polite.suspect : v.replies.polite.innocent;
          adjustNpcRelation('ch6', v.id, {
            trustDelta: isHost ? 0 : 2,
            suspicionDelta: isHost ? 1 : 0,
            note: isHost ? 'ตอบบ่ายเบี่ยงเวลาเมื่อคืน' : 'ให้เบาะแสอย่างเปิดเผย',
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
        label: 'ยื่นกระเทียมกับสายสิญจน์ใกล้ๆ ดูปฏิกิริยา',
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
            this.showToast(`${v.name} สะดุ้งเฮือกและถอยหนีกลิ่นกระเทียมกับสายสิญจน์!`, true);
          }
          this.showDialogue(v.name, isHost ? 'ปฏิกิริยาผิดปกติ!' : `${role} (ไม่มีพิรุธ)`, reply);
        },
      },
    ];

    if (this.state.cluesFound.length > 0) {
      choices.push({
        label: `ยื่นหลักฐานจากที่เกิดเหตุ (${this.state.cluesFound.length} จุด) ซักค้าน!`,
        action: () => {
          if (!this.state.evidencePressedIds.includes(v.id)) {
            this.state.evidencePressedIds.push(v.id);
          }
          const reply = isHost ? v.replies.evidence.suspect : v.replies.evidence.innocent;
          adjustNpcRelation('ch6', v.id, {
            trustDelta: isHost ? -4 : 2,
            suspicionDelta: isHost ? 5 : 0,
            note: isHost ? 'จำนนต่อหลักฐานคราบ/รอยเท้า!' : 'หลักฐานไม่ตรงกับตัวบุคคลนี้',
          });
          if (isHost) {
            this.state.sanity = Math.max(15, this.state.sanity - 5);
            this.sound.playPheePopGrowl();
            this.world.triggerHorrorPulse(0.55);
            this.showToast(`${v.name} หลุดพิรุธเต็มๆ เมื่อโดนหลักฐานจากที่เกิดเหตุจี้ใส่หน้า!`, true);
          }
          this.saveGame();
          this.showDialogue(v.name, isHost ? 'จำนนต่อหลักฐาน!' : `${role} (พยานยืนยัน)`, reply);
        },
      });
    }

    choices.push({ label: 'ขอตัวไปสืบต่อ', action: () => {} });

    this.startDialogue([{ speaker: v.name, role, text: opening, choices }]);
  }

  private interactMorTham(): void {
    if (this.state.transformed) {
      if (this.state.banishReady) {
        this.showToast('ผีปอบสิ้นแรงแล้ว! รีบไปทำพิธีจุดธูปสะกดลงหม้ออาคมที่หลุมศพป่าช้า (+77 ม.)!');
        return;
      }
      if (this.state.holyCharms < 3) {
        this.state.holyCharms = 3;
        this.state.shotgunReserve += 6;
        this.sound.playClueChime();
        this.showToast('หมอธรรมบุญมอบข้าวสารเสก 3 กำ และกระสุนลูกซองอาคม +6 นัด!');
      } else {
        this.showToast('อยู่ในวงสายสิญจน์ปลอดภัย! ออกไปล่าผีปอบด้วยลูกซอง [G] ได้เลย');
      }
      return;
    }

    if (!this.state.talkedMorThamIntro) {
      this.state.talkedMorThamIntro = true;
      this.saveGame();
      this.startDialogue([
        {
          speaker: 'หมอธรรมบุญ',
          role: 'หมอธรรมประจำหมู่บ้านบ้านดง',
          text: 'พรานเข้ม... ข้าขอโทษที่รั้งน้องชายเอ็งไว้ไม่ทัน สามคืนก่อนไอ้จ้อยอาสาตามรอยสัตว์ที่ฉีกไก่ชาวบ้านเข้าไปทางป่าไผ่ แล้วก็ไม่กลับออกมาอีกเลย ชาวบ้านจึงต้องปิดสะพานทางออกหมู่บ้านไว้ไม่ให้ผีปอบเล็ดลอดไปกินคนหมู่บ้านอื่น!',
        },
        {
          speaker: 'พรานเข้ม (คุณ)',
          role: 'นักล่าอาคม',
          text: 'พ่อหมอครับ... ไอ้จ้อยมันต้องยังมีชีวิตอยู่ หรืออย่างน้อยก็ต้องทิ้งเบาะแสไว้ให้ผม! ผมจะจับตัวคนที่ถูกปอบสิงให้ได้ก่อนฟ้ามืด',
        },
        {
          speaker: 'หมอธรรมบุญ',
          role: 'หมอธรรมประจำหมู่บ้านบ้านดง',
          text: 'เช่นนั้นจงขึ้นไปบน **เรือนไม้ของข้า (-58 ม.)** ก่อนเถิด ข้าเก็บผ้าขาวม้าเปื้อนเลือดของไอ้จ้อยกับสมุดข่อยตำราจับผีปอบไว้ข้างบน จากนั้นค่อยออกตรวจที่เกิดเหตุ 4 จุด และซักค้านชาวบ้านทั้ง 4 คนให้กระจ่าง!',
        },
      ]);
      this.updateHUD();
      return;
    }

    const cluesCount = this.state.cluesFound.length;
    this.startDialogue([
      {
        speaker: 'หมอธรรมบุญ',
        role: 'หมอธรรมประจำหมู่บ้านบ้านดง',
        text:
          !this.state.foundJoiCloth
            ? 'เอ็งยังไม่ได้ขึ้นไปดูผ้าขาวม้าของไอ้จ้อยกับตำราผีปอบบนเรือนข้าเลย (-58 ม.) รีบขึ้นไปตรวจดูก่อนเถิดพรานเข้ม!'
            : cluesCount < 2
              ? `ตอนนี้เอ็งเพิ่งตรวจที่เกิดเหตุได้ ${cluesCount}/4 จุด ข้อมูลยังไม่พอชี้ตัวหรอกพรานเข้ม ลองเดินตรวจเล้าไก่ (-106), ตลาด (-16), ป่าไผ่ (+45) และป่าช้า (+77) ก่อนนะ`
              : `เอ็งรวบรวมหลักฐานได้ ${cluesCount}/4 จุดแล้ว ตะวันกำลังจะลับยอดไผ่ มั่นใจหรือยังว่าชาวบ้านคนใดถูกผีปอบเชื้อสายเข้าสิง?`,
        choices: [
          {
            label: 'ถามวิธีสังเกตและจับพิรุธผีปอบอีกครั้ง',
            action: () => {
              this.showDialogue(
                'หมอธรรมบุญ',
                'หมอธรรมประจำหมู่บ้านบ้านดง',
                'จำคำข้าไว้นะ: 1) เทียบคราบสิ่งของและรอยเท้าจาก 4 ที่เกิดเหตุกับอาชีพของชาวบ้าน 2) ลองส่องไฟฉาย [F] ใส่หน้าดูว่าตาแดงวาวหรือไม่ 3) ยื่นกระเทียมกับสายสิญจน์ทดสอบและยื่นหลักฐานซักค้าน — คนถูกปอบสิงจะกลบเกลื่อนไม่เนียน!'
              );
            },
          },
          {
            label: 'เปิดสมุดบันทึกทวนหลักฐานทั้งหมด [N]',
            action: () => this.openNotebookModal(),
          },
          ...(this.state.foundJoiCloth && cluesCount >= 2
            ? [
                {
                  label: 'พร้อมแล้ว! เริ่มพิธีเรียกขวัญและชี้ตัวผู้ถูกสิง',
                  action: () => this.openAccuseModal(),
                },
              ]
            : []),
          {
            label: 'ขอตัวไปสืบต่อให้แน่ใจก่อน',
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
      'พิธีชี้ตัวผู้ถูกผีปอบสิงกลางศาลา',
      `<p style="margin-bottom:10px;">หลักฐานที่เกิดเหตุ: <strong>${this.state.cluesFound.length}/4</strong> • หากชี้ตัวถูกต้อง หมอธรรมบุญจะบริกรรมมนต์กดฤทธิ์ผีปอบให้อ่อนกำลังลงและช่วยชีวิตร่างสิงไว้ได้!</p>${btns}`
    );
    document.querySelectorAll('.ch6-accuse-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = btn.getAttribute('data-vid') as VillagerId;
        this.closeModal();
        this.state.accusedId = vid;
        const host = this.getHostInfo();
        const accused = VILLAGERS.find((v) => v.id === vid)!;
        const correct = vid === this.state.hostId;

        if (correct) {
          this.state.pheePopHp = 8;
          this.state.pheePopMaxHp = 8;
          this.sound.playClueChime();
          this.startDialogue(
            [
              {
                speaker: 'หมอธรรมบุญ (ซัดน้ำมนต์ใส่วงสายสิญจน์)',
                role: 'พิธีชี้ตัวกลางหมู่บ้าน',
                text: `ถูกตัวแล้ว!! "${host.name}"... มนต์อาคมของข้าตรึงร่างเอ็งไว้แล้ว ผีปอบเชื้อสาย จงเปิดเผยโฉมหน้าออกมาเดี๋ยวนี้!!`,
              },
              {
                speaker: `${host.name} (ทรุดเข่ากุมขมับ เสียงสั่นเครือทั้งน้ำตา)`,
                role: 'ร่างสิงที่กำลังถูกกลืนสติ',
                text: host.forensic.confessionLine,
              },
              {
                speaker: 'พรานเข้ม (ขึ้นลำลูกซอง 12G)',
                role: 'นักล่าอาคม',
                text: 'ทนไว้ก่อน! ข้าจะยิงสกัดด้วยกระสุนอาคมจนมันสิ้นฤทธิ์ แล้วทำพิธีสะกดกลับลงหม้อดินที่หลุมศพป่าช้า (+77 ม.) ให้เอ็งกลับมาเป็นคนเดิม!',
              },
            ],
            () => {
              this.state.gameMinutes = 18 * 60 + 35;
              this.triggerNightTransform();
            }
          );
        } else {
          this.state.pheePopHp = 12;
          this.state.pheePopMaxHp = 12;
          this.sound.playScare();
          this.startDialogue(
            [
              {
                speaker: accused.name,
                role: 'ชาวบ้านผู้บริสุทธิ์',
                text: 'หา?! ข้าไม่ได้เป็นผีปอบนะพรานเข้ม!! ทำไมเอ็งมาชี้หน้าคนบริสุทธิ์แบบนี้!!',
              },
              {
                speaker: `${host.name} (หัวเราะเย็นยะเยือกมาจากเงามืดหลังศาลา)`,
                role: 'ร่างสิงที่แท้จริง!',
                text: `ฮ่าๆๆๆ... เสียดายจังพรานเข้ม! เอ็งชี้ผิดคนแล้ว... ขอบใจนะที่ทำลายสมาธิหมอธรรมแทนข้า! คืนนี้ข้าจะฉีกเนื้อทั้งหมู่บ้านให้หมดเลย!!`,
              },
            ],
            () => {
              this.state.gameMinutes = 18 * 60 + 35;
              this.triggerNightTransform();
            }
          );
        }
      });
    });
  }

  private triggerNightTransform(): void {
    if (this.state.transformed) return;
    this.state.act = 4;
    this.state.transformed = true;
    const host = this.getHostInfo();
    this.pheePopX = Math.abs(host.x - this.state.x) < 8 ? Math.min(CH6_MAX_X - 8, this.state.x + 16) : host.x;
    this.sound.playScare();
    this.chaseBanner.classList.remove('hidden');
    const cLabel = this.chaseBanner.querySelector('span:last-child');
    if (cLabel) {
      cLabel.textContent = `${host.name} กลายร่างเป็นผีปอบ!! กด [G] ยิงลูกซอง | [R] รีโหลด | [Q] ข้าวสารเสก`;
    }
    this.showToast(`${host.name} ตาวาวแดงกลายร่างเป็นผีปอบเต็มตัวแล้ว!`, true);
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
    if (this.state.transformed && !this.state.banishReady && inFront && Math.abs(dx) <= 14.5) {
      this.world.triggerShotgunBlast(this.state.x, this.facing, this.pheePopX);
      this.sound.playZombieHit();
      const counterBonus = this.pheePopAiState === 'pounce' || this.pheePopAiState === 'telegraph' ? 1 : 0;
      const dmg = (Math.abs(dx) <= 6.2 ? 2 : 1) + counterBonus;
      this.state.pheePopHp = Math.max(0, this.state.pheePopHp - dmg);
      const push = dx >= 0 ? 1 : -1;
      this.pheePopX = Math.max(CH6_MIN_X + 3, Math.min(CH6_MAX_X - 3, this.pheePopX + push * 5.4));
      this.pheePopStunTimer = 1.1;
      this.pheePopAiState = 'stalk';
      this.hitstopTimer = 0.045;
      this.world.triggerHorrorPulse(counterBonus > 0 ? 0.34 : 0.2);

      if (this.state.pheePopHp <= 0) {
        this.enterBanishPhase();
      } else {
        this.showToast(
          counterBonus > 0
            ? `ยิงสวนกลางอากาศเต็มๆ! (-${dmg} HP, เหลือ ${this.state.pheePopHp})`
            : `ลูกซองอาคมเข้าเต็มอกผีปอบ! (-${dmg} HP, เหลือ ${this.state.pheePopHp})`
        );
      }
    } else {
      this.world.triggerShotgunBlast(this.state.x, this.facing);
    }
    this.updateHUD();
  }

  private enterBanishPhase(): void {
    this.state.banishReady = true;
    this.pheePopX = 77;
    this.pheePopStunTimer = 999;
    this.sound.playPheePopGrowl();
    this.saveGame();
    const cLabel = this.chaseBanner.querySelector('span:last-child');
    if (cLabel) {
      cLabel.textContent = 'ผีปอบสิ้นแรงหนีกลับหลุมศพป่าช้า (+77 ม.)! รีบตามไปจุดธูปสะกดลงหม้ออาคม!';
    }
    this.startDialogue([
      {
        speaker: 'เสียงกรีดร้องโหยหวนจากป่าช้า',
        role: 'ผีปอบสิ้นกำลัง',
        text: 'กรี๊ดดด!! ... ร่างผีปอบกระเสือกกระสนหนีควันลูกซองอาคมมุ่งกลับไปยังหลุมหม้อดินแตกในป่าช้าโบราณ (+77 ม.)!',
      },
      {
        speaker: 'พรานเข้ม (คุณ)',
        role: 'นักล่าอาคม',
        text: 'มันหนีกลับหลุมต้นตอแล้ว! ข้าต้องรีบตามไปที่ **ป่าช้าโบราณ (+77 ม.)** เพื่อจุดธูปสะกดวิญญาณกลับลงหม้ออาคมให้จบสิ้นก่อนมันฟื้นตัว!',
      },
    ]);
    this.updateHUD();
  }

  private performFinalSealRitual(): void {
    this.runHorrorMiniGame(
      'incense_ritual',
      'พิธีจุดธูปสะกดผีปอบลงหม้อดินอาคม',
      'ลมพายุป่าช้าโหมพัดรอบหลุมศพ! ตั้งจิตให้มั่น จุดธูปอาคมทั้ง 3 ดอกเพื่อปิดผนึกผีปอบเชื้อสายตลอดกาล',
      () => this.victoryBanishPheePop(),
      () => {
        this.state.sanity = Math.max(10, this.state.sanity - 12);
        this.sound.playScare();
        this.showToast('ลมอาถรรพ์พัดธูปดับ! ตั้งสติแล้วลองทำพิธีใหม่อีกครั้ง (-12 สติ)', true);
        this.updateHUD();
      }
    );
  }

  private reloadShotgun(): void {
    if (this.reloadTimer > 0 || this.state.shotgunMag >= 6) return;
    if (this.state.shotgunReserve <= 0) {
      this.showToast('กระสุนสำรองหมด! แวะรับกระสุนอาคมที่หมอธรรมบุญ (-52 ม.) หรือค้นโรงเก็บศพ (+96 ม.)', true);
      return;
    }
    const take = Math.min(6 - this.state.shotgunMag, this.state.shotgunReserve);
    this.state.shotgunMag += take;
    this.state.shotgunReserve -= take;
    this.reloadTimer = 0.7;
    this.sound.playShotgunReload();
    this.showToast(`รีโหลดลูกซอง ${this.state.shotgunMag}/6 (สำรอง ${this.state.shotgunReserve})`);
    this.updateHUD();
  }

  private useHolyCharm(): void {
    if (!this.state.transformed || this.state.banishReady || this.state.holyCharms <= 0) return;
    this.state.holyCharms -= 1;
    this.sound.playClueChime();
    if (Math.abs(this.pheePopX - this.state.x) < 10) {
      this.pheePopStunTimer = 2.6;
      this.state.pheePopHp = Math.max(0, this.state.pheePopHp - 1);
      this.showToast(`สาดข้าวสารเสกใส่ผีปอบ! มันกรีดร้องชะงัก 2.6 วินาที (เหลือ ${this.state.pheePopHp} HP)`);
      if (this.state.pheePopHp <= 0) this.enterBanishPhase();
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
    const host = this.getHostInfo();
    const correctAccuse = this.state.accusedId === this.state.hostId;
    const isTrueEnd = correctAccuse && this.state.foundJoiCloth && this.state.cluesFound.length >= 3;

    this.startDialogue(
      [
        {
          speaker: 'หมอธรรมบุญ',
          role: 'หมอธรรมประจำหมู่บ้านบ้านดง',
          text: isTrueEnd
            ? `สำเร็จแล้ว!! ผ้ายันต์ปิดปากหม้ออาคมลงสนิทพอดีรุ่งสาง — ${host.forensic.savedEpilogue}!`
            : 'สำเร็จแล้ว!! ผีปอบถูกผนึกลงหม้อดินจนสิ้นฤทธิ์ แม้ว่าร่างสิงจะบอบช้ำหนักจากการต่อสู้ แต่ชาวบ้านที่เหลือปลอดภัยแล้ว!',
        },
        {
          speaker: 'พรานเข้ม (คุณ)',
          role: 'นักล่าอาคม',
          text: isTrueEnd
            ? 'แล้วเสียงเคาะมาจากโรงเก็บศพข้างเมรุ... ไอ้จ้อย!! มันหลบซ่อนอยู่ในนั้นตั้งแต่คืนที่ตะกรุดแตก รอดชีวิตมาได้จริงๆ ด้วยครับพ่อหมอ!'
            : 'วิญญาณร้ายสงบลงแล้วครับพ่อหมอ... แต่ข้ายังต้องตามหาร่องรอยสุดท้ายของไอ้จ้อยต่อไปจนกว่าจะพบความจริงทั้งหมด',
        },
      ],
      () => {
        this.cutscene.play('phee_pop_victory', () => {
          const rank = evaluateChapterRank({
            chapterId: 'ch6',
            endingType: isTrueEnd ? 'true' : 'normal',
            cluesFound: this.state.cluesFound.length,
            totalClues: 4,
            sanity: this.state.sanity,
            correctAccusation: correctAccuse,
          });
          this.openModal(
            isTrueEnd ? 'True Ending — ปิดผนึกผีปอบและช่วยชีวิตบ้านดง 100%' : 'Normal Ending — ปราบผีปอบป่าช้าบ้านดงสำเร็จ',
            `<div style="text-align:center;line-height:1.7;">
              <p style="color:#e5c17b;font-size:1.06rem;">${
                isTrueEnd
                  ? `${host.forensic.savedEpilogue} และพรานเข้มช่วยไอ้จ้อยออกมาจากโรงเก็บศพได้ทันรุ่งสาง!`
                  : 'ผีปอบถูกสะกดลงหม้อดินเรียบร้อย แต่การสืบสวนหรือชี้ตัวยังมีจุดตกหล่น (ลองตรวจเรือนหมอธรรม เก็บหลักฐานอย่างน้อย 3/4 จุด และชี้ตัวให้ถูกเพื่อปลดล็อก True Ending)'
              }</p>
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
    this.hudPeriod.textContent = m >= 18 * 60 + 30 ? 'กลางคืน' : m >= 17 * 60 + 10 ? 'โพล้เพล้' : 'บ่าย';
    this.hudWeather.textContent = this.state.transformed ? 'ลมป่าช้า' : this.act2Triggered ? 'หมอกลงจัด' : 'แดดอ่อน';
    const x = this.state.x;
    this.hudLocation.textContent =
      this.insideRoom === 'mor_tham_house'
        ? 'ในเรือนหมอธรรมบุญ'
        : x < -82
          ? 'ทุ่งนาท้ายหมู่บ้าน'
          : x < -36
            ? 'ซอยเรือนไม้ & ศาลาหมอธรรม'
            : x < 12
              ? 'ตลาดเย็น & โรงสี'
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

    const detective = isDetectiveModeEnabled();
    if (!this.state.transformed) {
      if (!this.state.talkedMorThamIntro) {
        this.hudQuest.textContent = 'องก์ 1: สนทนากับหมอธรรมบุญเรื่องการหายตัวของไอ้จ้อย';
        this.hudNav.textContent = detective ? 'โหมดสืบสวน: เดินหาศาลาหมอธรรมในซอยเรือนไม้' : 'เดินไปคุยกับหมอธรรมบุญ (-52 ม.)';
      } else if (!this.state.foundJoiCloth) {
        this.hudQuest.textContent = 'องก์ 1: ขึ้นเรือนหมอธรรมบุญตรวจผ้าขาวม้าไอ้จ้อย & ตำราผีปอบ';
        this.hudNav.textContent = detective ? 'โหมดสืบสวน: ขึ้นบันไดเรือนไม้ข้างศาลาหมอธรรม' : 'ขึ้นเรือนหมอธรรมบุญ (-58 ม.) แล้วตรวจโต๊ะกลางห้อง';
      } else if (this.state.cluesFound.length < 3) {
        this.hudQuest.textContent = `องก์ 2: ตรวจที่เกิดเหตุ (${this.state.cluesFound.length}/4) & ซักค้านชาวบ้าน [N สมุดบันทึก]`;
        this.hudNav.textContent = detective
          ? 'โหมดสืบสวน: ตรวจเล้าไก่ ตลาด ดงตะเคียน ป่าช้า แล้วเทียบคำให้การชาวบ้าน 4 คน'
          : 'ตรวจ 4 จุด: เล้าไก่ (-106), ตลาด (-16), ต้นตะเคียน (+45), ป่าช้า (+77) • ส่องไฟ [F] จับตาแดง';
      } else {
        this.hudQuest.textContent = `องก์ 3: พร้อมชี้ตัวผีปอบ! (หลักฐาน ${this.state.cluesFound.length}/4) • [N ทวนหลักฐาน]`;
        this.hudNav.textContent = detective
          ? 'โหมดสืบสวน: กลับไปหาหมอธรรมบุญเพื่อเริ่มพิธีชี้ตัวผู้ถูกสิง'
          : 'กลับไปหาหมอธรรมบุญ (-52 ม.) เพื่อเริ่มพิธีชี้ตัวผีปอบ (หรือเก็บจุดที่ 4 ให้ครบ)';
      }
    } else if (this.state.banishReady) {
      this.hudQuest.textContent = 'องก์ 4 (ปิดฉาก): ตามไปทำพิธีจุดธูปสะกดผีปอบที่หลุมศพป่าช้า!';
      const dx = 77 - this.state.x;
      this.hudNav.textContent = Math.abs(dx) < 3.5 ? 'กด [E] ทำพิธีจุดธูปสะกดผีปอบเดี๋ยวนี้!' : dx > 0 ? '► ไปทางขวาเข้าป่าช้า (+77 ม.)' : '◄ ไปทางซ้ายสู่หลุมศพป่าช้า';
    } else {
      const dx = this.pheePopX - this.state.x;
      this.hudQuest.textContent = `องก์ 4: ปราบผีปอบ (HP: ${this.state.pheePopHp}/${this.state.pheePopMaxHp}) • [G] ลูกซอง | [Q] ข้าวสารเสก`;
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
      const t = 1 - this.introSweepTimer / 4.6;
      camOverrideX = 108 - t * 156;
      targetFov = 37;
      if (this.introSweepTimer <= 0) {
        this.startDialogue([
          {
            speaker: 'พรานเข้ม (คุณ)',
            role: 'นักล่าอาคม — ทางเข้าบ้านดง',
            text: 'สามวันแล้วที่ไอ้จ้อยน้องชายข้าหายเงียบไปหลังรับคำเชิญมาช่วยปราบอาถรรพ์ที่บ้านดง... พอข้ามาถึง ชาวบ้านกลับปิดสะพานทางออกหมู่บ้านเงียบกริบทั้งซอย',
          },
          {
            speaker: 'หมอธรรมบุญ',
            role: 'หมอธรรมประจำหมู่บ้านบ้านดง',
            text: 'พรานเข้ม! ดีแล้วที่เอ็งมาถึงก่อนพลบค่ำ... เดินเข้ามาคุยกับข้าที่ศาลา (-52 ม.) เถิด ผีปอบเชื้อสายมันแฝงอยู่ในร่างชาวบ้าน 1 ใน 4 คนนี้ แล้วคืนนี้มันกำลังจะกลืนกินคนทั้งหมู่บ้าน!',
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
      if (this.pheePopStunTimer > 0 && !this.state.banishReady) this.pheePopStunTimer -= dt;
      if (this.pheePopAttackCd > 0) this.pheePopAttackCd -= dt;
      if (this.dogHowlCd > 0) this.dogHowlCd -= dt;

      // Gentle ambient clock during investigation (capped at 18:22 until player triggers trial or finishes clues so player isn't cut off unfairly!)
      if (!this.state.transformed) {
        const capMinutes = this.state.cluesFound.length >= 3 ? 18 * 60 + 28 : 18 * 60 + 20;
        if (this.state.gameMinutes < capMinutes) {
          this.state.gameMinutes = Math.min(capMinutes, this.state.gameMinutes + dt * 0.45);
        }
      }

      // Flashlight eye-glow check on possessed villager before night!
      const hostV = this.getHostInfo();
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
        adjustNpcRelation('ch6', hostV.id, {
          suspicionDelta: 3,
          note: 'ดวงตาสะท้อนแสงไฟฉายเป็นสีแดงฉาน!',
        });
      } else if (!litByFlashlight) {
        this.eyesFlared = false;
      }

      if (this.saiSinBreakTimer > 0) {
        this.saiSinBreakTimer = Math.max(0, this.saiSinBreakTimer - dt);
        if (this.saiSinBreakTimer <= 0) {
          this.saiSinUsesLeft = 2;
          this.showToast('หมอธรรมบุญสวดซ่อมวงสายสิญจน์กลับมาคุ้มภัยแล้ว!');
        }
      }

      // Phee Pop Stalk -> Telegraph -> Pounce AI at night
      if (this.state.transformed && !this.state.banishReady && this.insideRoom === 'outside') {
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
            this.showToast('วงสายสิญจน์ขาดสะบั้นชั่วคราว! รีบหนีหรือยิงสกัด 18 วินาที!', true);
          } else {
            this.showToast(`วงสายสิญจน์ส่องแสงขวางผีปอบไว้! (ทนได้อีก ${this.saiSinUsesLeft} ครั้ง)`);
          }
        } else if (this.pheePopStunTimer <= 0) {
          const pDir = this.state.x >= this.pheePopX ? 1 : -1;
          const distToPlayer = Math.abs(this.pheePopX - this.state.x);
          if (this.isHiding) {
            this.pheePopAiState = 'stalk';
            this.pheePopX += Math.sin(now * 0.002) * 1.6 * dt;
          } else if (this.pheePopAiState === 'stalk') {
            if (!this.phase2Triggered && this.state.pheePopHp <= Math.ceil(this.state.pheePopMaxHp / 2)) {
              this.phase2Triggered = true;
              this.sound.playPheePopGrowl();
              this.showToast('ผีปอบคลั่งเลือดระยะที่สอง! มันพุ่งเข้าใส่ไวขึ้นกว่าเดิม!', true);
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
            const awayDir = this.pheePopX >= this.state.x ? 1 : -1;
            this.pheePopX = Math.max(CH6_MIN_X + 2, Math.min(CH6_MAX_X - 2, this.state.x + awayDir * 4.8));
            this.state.sanity = Math.max(0, this.state.sanity - 20);
            this.sound.playScare();
            this.showToast('ผีปอบกระโจนขย้ำ! (-20 สติ) รีบถอยแล้วสาดลูกซอง [G]!', true);
            if (this.state.sanity <= 0) {
              this.running = false;
              this.openModal(
                'Bad Ending — เหยื่อรายต่อไปของบ้านดง',
                `<div style="text-align:center;line-height:1.7;"><p>สติของพรานเข้มดับวูบลงกลางความมืดป่าช้า เสียงเคี้ยวดังก้องใต้แสงจันทร์... บ้านดงถูกกลืนกินไปอีกหนึ่งชีวิต</p><button id="ch6-retry" class="menu-start-btn" style="margin-top:12px;">เริ่มสืบสวนใหม่</button></div>`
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
      this.sound.setGhostSpatialPan(this.state.transformed && !this.state.banishReady ? this.pheePopX : null, this.state.x);
      this.sound.updateAmbience(dt, 'windy', period, this.state.sanity, 0, this.state.transformed && !this.state.banishReady && !this.isHiding, true);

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
        this.pheePopStunTimer > 0 || this.state.banishReady,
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
