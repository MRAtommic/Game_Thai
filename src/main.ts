import { SoundEngine } from './audio/SoundEngine';
import { bindVoiceAudioBus, bindVoiceToggleButton, stopVoiceActing } from './audio/VoiceActor';
import { bindGlobalDialogueEnhancements, clearDialogueHistory } from './ui/DialogueEnhancer';
import { mountGhostPreviewGallery } from './ui/GhostPreviewGallery';
import { bindSettingsMenu } from './ui/SettingsMenu';

interface DestroyableEngine {
  destroy(): void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const sharedSound = new SoundEngine();
let activeEngine: DestroyableEngine | null = null;
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;

const isCoarseTouch = () =>
  window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0;

async function tryEnterLandscapeMode(): Promise<void> {
  if (!isCoarseTouch()) return;
  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (!document.fullscreenElement) {
      if (docEl.requestFullscreen) await docEl.requestFullscreen();
      else if (docEl.webkitRequestFullscreen) await docEl.webkitRequestFullscreen();
    }
  } catch {
    // Some browsers disallow fullscreen without direct gesture or on iOS Safari
  }
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'portrait') => Promise<void>;
    };
    await orientation?.lock?.('landscape');
  } catch {
    // Fallback handled gracefully by CSS #rotate-landscape-overlay
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { });
  });
}

function replaceFreshCanvas(): HTMLCanvasElement {
  const old = document.getElementById('game-canvas') as HTMLCanvasElement;
  const fresh = old.cloneNode(false) as HTMLCanvasElement;
  old.replaceWith(fresh);
  return fresh;
}

function teardownActiveEngines(): void {
  activeEngine?.destroy();
  activeEngine = null;
  sharedSound.stopChapterAudio();
}

function exitToMainMenu(): void {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch { }
  stopVoiceActing();
  clearDialogueHistory();
  teardownActiveEngines();
  document.getElementById('hud-top')?.classList.add('hidden');
  document.getElementById('hud-extra')?.classList.add('hidden');
  document.getElementById('inventory-bar')?.classList.add('hidden');
  document.getElementById('mobile-controls')?.classList.add('hidden');
  document.getElementById('modal-backdrop')?.classList.add('hidden');
  document.getElementById('dialogue-box')?.classList.add('hidden');
  document.getElementById('chase-banner')?.classList.add('hidden');
  document.getElementById('drunk-banner')?.classList.add('hidden');
  document.getElementById('interact-prompt')?.classList.add('hidden');
  document.getElementById('crosshair-3d')?.classList.add('hidden');
  document.getElementById('pointer-lock-hint')?.classList.add('hidden');
  document.getElementById('touch-look-zone')?.classList.add('hidden');
  document.getElementById('btn-cam-view')?.classList.add('hidden');
  document.getElementById('touch-cam-view')?.classList.add('hidden');
  document.getElementById('title-screen')?.classList.remove('hidden');
  syncTitleButtons();
}

async function launchChapter1(continueSave: boolean): Promise<void> {
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { GameEngine } = await import('./game/GameEngine');
  const eng = new GameEngine(canvas, sharedSound, () => void launchChapter2(false), exitToMainMenu);
  activeEngine = eng;
  if (continueSave) eng.continueGame();
  else eng.startNewGame();
}

async function launchChapter1_3D(continueSave: boolean): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch {}
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Dorm3DEngine } = await import('./game3d/Dorm3DEngine');
  const eng = new Dorm3DEngine(canvas, sharedSound, () => void launchChapter2(false), exitToMainMenu);
  activeEngine = eng;
  if (continueSave) eng.continueGame();
  else eng.startNewGame();
}

async function launchChapter2(continueSave: boolean): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch { }
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Chapter2Engine } = await import('./game/Chapter2Engine');
  const eng = new Chapter2Engine(canvas, sharedSound, exitToMainMenu);
  activeEngine = eng;
  if (continueSave) eng.continueGame();
  else eng.startNewGame();
}

async function launchChapter2_3D(continueSave: boolean): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch {}
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Isaan3DEngine } = await import('./game3d/Isaan3DEngine');
  const eng = new Isaan3DEngine(canvas, sharedSound, exitToMainMenu);
  activeEngine = eng;
  if (continueSave) eng.continueGame();
  else eng.startNewGame();
}

async function launchKrasueHunt3D(): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch {}
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Isaan3DEngine } = await import('./game3d/Isaan3DEngine');
  const eng = new Isaan3DEngine(canvas, sharedSound, exitToMainMenu);
  activeEngine = eng;
  eng.startKrasueHuntMode();
}

async function launchKrasueHunt(): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch { }
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Chapter2Engine } = await import('./game/Chapter2Engine');
  const eng = new Chapter2Engine(canvas, sharedSound, exitToMainMenu);
  activeEngine = eng;
  eng.startKrasueHuntMode();
}

async function launchChapter3(continueSave: boolean): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch { }
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Chapter3Engine } = await import('./game/Chapter3Engine');
  const eng = new Chapter3Engine(canvas, sharedSound, exitToMainMenu);
  activeEngine = eng;
  if (continueSave) eng.continueGame();
  else eng.startNewGame();
}

async function launchChapter4(continueSave: boolean): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch { }
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Chapter4Engine } = await import('./game/Chapter4Engine');
  const eng = new Chapter4Engine(canvas, sharedSound, exitToMainMenu);
  activeEngine = eng;
  if (continueSave) eng.continueGame();
  else eng.startNewGame();
}

async function launchChapter5(continueSave: boolean): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch { }
  try {
    teardownActiveEngines();
    const canvas = replaceFreshCanvas();
    const { Chapter5Engine } = await import('./game/Chapter5Engine');
    const eng = new Chapter5Engine(canvas, sharedSound, exitToMainMenu);
    activeEngine = eng;
    if (continueSave) eng.continueGame();
    else eng.startNewGame();
  } catch (err) {
    console.error('Chapter 5 launch failed:', err);
    alert(`ไม่สามารถเปิด Chapter 5 ได้: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function launchChapter6(continueSave: boolean): Promise<void> {
  try {
    sessionStorage.removeItem('reuan_chan_active_session');
  } catch { }
  teardownActiveEngines();
  const canvas = replaceFreshCanvas();
  const { Chapter6Engine } = await import('./game/Chapter6Engine');
  const eng = new Chapter6Engine(canvas, sharedSound, exitToMainMenu);
  activeEngine = eng;
  if (continueSave) eng.continueGame();
  else eng.startNewGame();
}

const btnStart = document.getElementById('btn-start-game')!;
const btnContinue = document.getElementById('btn-continue-game')!;
const btnStart3D = document.getElementById('btn-start-3d')!;
const btnContinue3D = document.getElementById('btn-continue-3d')!;
document.getElementById('btn-start-krasue-hunt')?.addEventListener('click', () => launchKrasueHunt());

const btnStartCh2 = document.getElementById('btn-start-ch2')!;
const btnContinueCh2 = document.getElementById('btn-continue-ch2')!;
const btnStartCh2_3D = document.getElementById('btn-start-ch2-3d')!;
const btnContinueCh2_3D = document.getElementById('btn-continue-ch2-3d')!;
document.getElementById('btn-start-krasue-hunt-3d')?.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  void launchKrasueHunt3D();
});
const btnStartCh3 = document.getElementById('btn-start-ch3')!;
const btnContinueCh3 = document.getElementById('btn-continue-ch3')!;
const btnStartCh4 = document.getElementById('btn-start-ch4')!;
const btnContinueCh4 = document.getElementById('btn-continue-ch4')!;
const btnStartCh5 = document.getElementById('btn-start-ch5')!;
const btnContinueCh5 = document.getElementById('btn-continue-ch5')!;
const btnStartCh6 = document.getElementById('btn-start-ch6')!;
const btnContinueCh6 = document.getElementById('btn-continue-ch6')!;
const btnInstallApp = document.getElementById('btn-install-app')!;
const iosInstallHint = document.getElementById('ios-install-hint')!;
const btnLockLandscape = document.getElementById('btn-lock-landscape');

function syncTitleButtons(): void {
  const hasCh1 = Boolean(localStorage.getItem('reuan_chan_dorm_save_v1'));
  const hasCh1_3d = Boolean(localStorage.getItem('reuan_chan_dorm3d_save_v1'));
  const hasCh2 = Boolean(localStorage.getItem('reuan_chan_ch2_save_v1'));
  const hasCh2_3d = Boolean(localStorage.getItem('reuan_chan_ch2_3d_save_v1'));
  const hasCh3 = Boolean(localStorage.getItem('reuan_chan_ch3_save_v1'));
  const hasCh4 = Boolean(localStorage.getItem('reuan_chan_ch4_save_v1'));
  const hasCh5 = Boolean(localStorage.getItem('reuan_chan_ch5_save_v1'));
  const hasCh6 = Boolean(localStorage.getItem('reuan_chan_ch6_save_v1'));
  btnContinue.classList.toggle('hidden', !hasCh1);
  btnContinue3D.classList.toggle('hidden', !hasCh1_3d);
  btnContinueCh2.classList.toggle('hidden', !hasCh2);
  btnContinueCh2_3D.classList.toggle('hidden', !hasCh2_3d);
  btnContinueCh3.classList.toggle('hidden', !hasCh3);
  btnContinueCh4.classList.toggle('hidden', !hasCh4);
  btnContinueCh5.classList.toggle('hidden', !hasCh5);
  btnContinueCh6.classList.toggle('hidden', !hasCh6);
}
syncTitleButtons();

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e as BeforeInstallPromptEvent;
  btnInstallApp.classList.remove('hidden');
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  btnInstallApp.classList.add('hidden');
});

const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as unknown as { MSStream?: unknown }).MSStream;
const isStandalone =
  window.matchMedia?.('(display-mode: standalone)').matches ||
  window.matchMedia?.('(display-mode: fullscreen)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
if (isIos && !isStandalone) {
  iosInstallHint.classList.remove('hidden');
}

btnInstallApp.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  await deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  btnInstallApp.classList.add('hidden');
});

btnLockLandscape?.addEventListener('click', () => {
  void tryEnterLandscapeMode();
});

btnStart.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter1(false);
});
btnContinue.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter1(true);
});
btnStart3D.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter1_3D(false);
});
btnContinue3D.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter1_3D(true);
});
btnStartCh2.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter2(false);
});
btnContinueCh2.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter2(true);
});
btnStartCh2_3D.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter2_3D(false);
});
btnContinueCh2_3D.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter2_3D(true);
});
btnStartCh3.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter3(false);
});
btnContinueCh3.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter3(true);
});
btnStartCh4.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter4(false);
});
btnContinueCh4.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter4(true);
});
btnStartCh5.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter5(false);
});
btnContinueCh5.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter5(true);
});
btnStartCh6.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter6(false);
});
btnContinueCh6.addEventListener('click', () => {
  void tryEnterLandscapeMode();
  launchChapter6(true);
});

bindVoiceAudioBus(() => sharedSound.getVoiceBus());
bindVoiceToggleButton();
bindGlobalDialogueEnhancements();
bindSettingsMenu(sharedSound, exitToMainMenu);
mountGhostPreviewGallery(sharedSound);

if (sessionStorage.getItem('reuan_chan_active_session') === '1' && localStorage.getItem('reuan_chan_dorm_save_v1')) {
  launchChapter1(true);
}
