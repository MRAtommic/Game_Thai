import { SoundEngine } from '../audio/SoundEngine';
import { speakDialogueLine, stopVoiceActing } from '../audio/VoiceActor';
import { formatDialectText } from '../data/dialectTranslator';
import { DialogueLine } from '../types';
import { CutscenePlayer } from '../ui/CutscenePlayer';
import { setTouchButtonIcon } from '../ui/HudIcons';
import { HorrorMiniGameKind, runHorrorMiniGameSession } from '../ui/HorrorMiniGames';
import { isTouchControlViewport, formatInteractLabelForDevice, showSharedToast } from './SharedGameUtils';

export interface DialogueRenderHooks {
  dialect?: 'isaan' | 'lanna';
  choicePrefix?: string;
  drawPortrait: (ctx: CanvasRenderingContext2D, line: DialogueLine) => void;
  onChoiceSelected?: () => void;
}

/**
 * Shared base lifecycle, DOM bindings, modal/minigame hosting, toast notifications,
 * and dialogue queue playback across all chapter engines.
 */
export abstract class BaseChapterEngine {
  protected sound: SoundEngine;
  protected onExitToMenu: () => void;

  protected ac = new AbortController();
  protected running = false;
  protected rafId = 0;
  protected paused = false;
  protected lastTime = 0;
  protected modalOpen = false;
  protected endingModalActive = false;
  protected miniGameCleanup: (() => void) | null = null;
  protected cutscene = new CutscenePlayer();
  protected codes = new Set<string>();
  protected touchMoveDir: -1 | 0 | 1 = 0;
  protected isSprintingTouch = false;
  protected iconCache = new Map<string, string>();

  protected activeDialogue: DialogueLine[] = [];
  protected dialogueIndex = 0;
  private dialogueHooks?: DialogueRenderHooks;

  // Shared HUD, Dialogue, Modal, and Mobile Controls DOM references
  protected hudTop = document.getElementById('hud-top')!;
  protected hudExtra = document.getElementById('hud-extra');
  protected invBar = document.getElementById('inventory-bar')!;
  protected mobileControls = document.getElementById('mobile-controls')!;
  protected interactPrompt = document.getElementById('interact-prompt')!;
  protected interactLabel = document.getElementById('interact-label')!;
  protected chaseBanner = document.getElementById('chase-banner')!;
  protected hudClock = document.getElementById('hud-clock')!;
  protected hudPeriod = document.getElementById('hud-period')!;
  protected hudWeather = document.getElementById('hud-weather')!;
  protected hudLocation = document.getElementById('hud-location')!;
  protected hudSanityVal = document.getElementById('hud-sanity-val')!;
  protected hudSanityFill = document.getElementById('hud-sanity-fill')!;
  protected hudQuest = document.getElementById('hud-quest')!;
  protected hudNav = document.getElementById('hud-nav')!;
  protected sanityOverlay = document.getElementById('sanity-overlay')!;
  protected toastContainer = document.getElementById('toast-container')!;

  protected dialogueBox = document.getElementById('dialogue-box')!;
  protected dialoguePortrait = document.getElementById('dialogue-portrait') as HTMLCanvasElement;
  protected dialogueSpeaker = document.getElementById('dialogue-speaker')!;
  protected dialogueRole = document.getElementById('dialogue-role')!;
  protected dialogueText = document.getElementById('dialogue-text')!;
  protected dialogueChoices = document.getElementById('dialogue-choices')!;
  protected dialogueContinue = document.getElementById('dialogue-continue')!;

  protected modalBackdrop = document.getElementById('modal-backdrop')!;
  protected modalTitle = document.getElementById('modal-title')!;
  protected modalBody = document.getElementById('modal-body')!;
  protected modalClose = document.getElementById('modal-close')!;

  protected touchLeft = document.getElementById('touch-left')!;
  protected touchRight = document.getElementById('touch-right')!;
  protected touchInteract = document.getElementById('touch-interact')!;
  protected touchUp = document.getElementById('touch-up')!;
  protected touchDown = document.getElementById('touch-down')!;
  protected touchFlashlight = document.getElementById('touch-flashlight')!;
  protected touchBike = document.getElementById('touch-bike')!;
  protected touchSprint = document.getElementById('touch-sprint')!;
  protected touchPhoto = document.getElementById('touch-photo')!;
  protected touchBow = document.getElementById('touch-bow')!;
  protected touchShoot = document.getElementById('touch-shoot')!;

  protected btnFlashlight = document.getElementById('btn-flashlight')!;
  protected btnRules = document.getElementById('btn-rules')!;
  protected btnNotebook = document.getElementById('btn-notebook')!;
  protected btnMap = document.getElementById('btn-map')!;
  protected btnSound = document.getElementById('btn-sound')!;
  protected btnMusic = document.getElementById('btn-music')!;

  constructor(sound: SoundEngine, onExitToMenu: () => void = () => {}) {
    this.sound = sound;
    this.onExitToMenu = onExitToMenu;
  }

  protected openModal(title: string, html: string): void {
    const prevCleanup = this.miniGameCleanup;
    this.miniGameCleanup = null;
    try {
      prevCleanup?.();
    } catch (err) {
      console.error('Previous mini-game cleanup failed:', err);
    }
    this.codes.clear();
    this.touchMoveDir = 0;
    this.modalTitle.textContent = title;
    this.modalBody.innerHTML = html;
    this.modalBackdrop.classList.remove('hidden');
    this.modalOpen = true;
  }

  protected registerQuickSave(onSave: () => void): void {
    window.addEventListener('reuan-quick-save', onSave, { signal: this.ac.signal });
  }

  protected closeBaseModal(onEndingRestore?: () => void): void {
    const cleanup = this.miniGameCleanup;
    this.miniGameCleanup = null;
    try {
      cleanup?.();
    } catch (err) {
      console.error('Modal cleanup failed:', err);
    } finally {
      this.modalBackdrop.classList.add('hidden');
      this.modalOpen = false;
      this.codes.clear();
      this.touchMoveDir = 0;
      const active = document.activeElement as HTMLElement | null;
      if (active && this.modalBackdrop.contains(active)) {
        active.blur();
      }
    }
    if (this.endingModalActive) {
      this.endingModalActive = false;
      this.paused = false;
      onEndingRestore?.();
    }
  }

  protected runHorrorMiniGame(
    kind: HorrorMiniGameKind,
    title: string,
    subtitle: string,
    onSuccess: () => void,
    onFail?: () => void,
    onClose?: () => void
  ): void {
    runHorrorMiniGameSession(
      {
        sound: this.sound,
        modalBackdrop: this.modalBackdrop,
        modalTitle: this.modalTitle,
        modalBody: this.modalBody,
        prepareOpen: () => {
          this.miniGameCleanup?.();
          this.modalOpen = true;
          this.codes.clear();
          this.touchMoveDir = 0;
        },
        closeModal: () => {
          if (onClose) onClose();
          else this.closeBaseModal();
        },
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

  protected showToast(msg: string, horror = false, durationMs = 4000): void {
    showSharedToast(this.toastContainer, msg, horror, durationMs);
  }

  protected setInteractPromptLabel(label: string): void {
    this.interactLabel.textContent = formatInteractLabelForDevice(label);
  }

  protected startDialogueWithHooks(lines: DialogueLine[], hooks: DialogueRenderHooks): void {
    this.activeDialogue = lines;
    this.dialogueIndex = 0;
    this.dialogueHooks = hooks;
    this.codes.clear();
    this.touchMoveDir = 0;
    this.dialogueBox.classList.remove('hidden');
    this.renderDialogueWithHooks();
  }

  protected renderDialogueLine(): void {
    this.renderDialogueWithHooks();
  }

  protected renderDialogueWithHooks(): void {
    const line = this.activeDialogue[this.dialogueIndex];
    const hooks = this.dialogueHooks;
    if (!line || !hooks) return;

    const dialect = hooks.dialect;
    const speaker = dialect ? formatDialectText(line.speaker, dialect) : line.speaker;
    const role = dialect ? formatDialectText(line.role, dialect) : line.role;
    const text = dialect ? formatDialectText(line.text, dialect) : line.text;

    this.dialogueSpeaker.textContent = speaker;
    this.dialogueRole.textContent = role;
    this.dialogueText.textContent = text;
    try {
      speakDialogueLine(line.speaker, line.role, text, line.portrait, this.sound.isMuted(), line.text);
    } catch (err) {
      console.error('Voice playback failed:', err);
    }

    const ctx = this.dialoguePortrait.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 96, 96);
      try {
        hooks.drawPortrait(ctx, line);
      } catch (err) {
        console.error('Portrait draw failed:', err);
        this.drawDocumentPortrait(ctx);
      }
    }

    this.dialogueChoices.innerHTML = '';
    const availableChoices = (line.choices ?? []).filter((ch) => !ch.condition || ch.condition());
    if (availableChoices.length > 0) {
      this.dialogueContinue.classList.add('hidden');
      const prefix = hooks.choicePrefix ?? '> ';
      availableChoices.forEach((ch) => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn';
        const label = dialect ? formatDialectText(ch.label, dialect) : ch.label;
        btn.textContent = `${prefix}${label}`;
        btn.addEventListener('click', () => {
          this.sound.playUIClick();
          this.closeDialogueBase();
          hooks.onChoiceSelected?.();
          ch.action?.();
        });
        this.dialogueChoices.appendChild(btn);
      });
    } else {
      this.dialogueContinue.textContent = isTouchControlViewport()
        ? 'แตะเพื่อไปต่อ'
        : 'แตะหรือกด [E / Space] เพื่อไปต่อ (เลือกตอบกด 1-4)';
      this.dialogueContinue.classList.remove('hidden');
    }
  }

  protected advanceDialogueBase(finishBeforeRender = false): void {
    const cur = this.activeDialogue[this.dialogueIndex];
    if (!cur) {
      this.closeDialogueBase();
      return;
    }
    const availableChoices = (cur.choices ?? []).filter((ch) => !ch.condition || ch.condition());
    if (availableChoices.length > 0) return;
    this.sound.playUIClick();
    const finishCb = cur.onFinish;
    this.dialogueIndex++;
    if (this.dialogueIndex >= this.activeDialogue.length) {
      this.closeDialogueBase();
      finishCb?.();
    } else {
      if (finishBeforeRender) finishCb?.();
      this.renderDialogueWithHooks();
    }
  }

  protected closeDialogueBase(): void {
    stopVoiceActing();
    this.activeDialogue = [];
    this.dialogueIndex = 0;
    this.dialogueBox.classList.add('hidden');
  }

  protected resetTouchControlsVisibility(): void {
    this.mobileControls.classList.add('hidden');
    this.hudTop.classList.add('hidden');
    this.hudExtra?.classList.add('hidden');
    this.invBar.classList.add('hidden');
    this.interactPrompt.classList.add('hidden');
    this.chaseBanner.classList.add('hidden');
    this.dialogueBox.classList.add('hidden');
    this.modalBackdrop.classList.add('hidden');
    this.touchUp.classList.add('hidden');
    this.touchDown.classList.add('hidden');
    this.touchFlashlight.classList.add('hidden');
    this.touchBike.classList.add('hidden');
    this.touchPhoto?.classList.add('hidden');
    this.touchBow?.classList.add('hidden');
    this.touchShoot?.classList.add('hidden');
    this.isSprintingTouch = false;
    if (this.touchSprint) {
      this.touchSprint.classList.add('hidden');
      setTouchButtonIcon(this.touchSprint, 'sprint', 'วิ่ง', false);
    }
    this.btnFlashlight?.classList.remove('active');
    setTouchButtonIcon(this.touchFlashlight, 'flashlight', undefined, false);
    setTouchButtonIcon(this.touchBike, 'bike', undefined, false);
    setTouchButtonIcon(this.touchPhoto, 'camera', undefined, false);
  }

  protected drawDocumentPortrait(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, 96, 96);
    ctx.strokeStyle = '#c89e4c';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 18, 56, 60);
    ctx.fillStyle = '#e0a94c';
    ctx.fillRect(28, 30, 40, 4);
    ctx.fillRect(28, 42, 32, 3);
    ctx.fillRect(28, 52, 36, 3);
    ctx.fillRect(28, 62, 24, 3);
  }

  protected cleanupEngineBase(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.miniGameCleanup?.();
    this.miniGameCleanup = null;
    this.cutscene.stop();
    stopVoiceActing();
    this.sound.stopChapterAudio();
    this.btnFlashlight?.classList.remove('active');
    const kicker = document.querySelector('#hud-top .status-kicker');
    if (kicker) kicker.textContent = 'สภาพจิตใจ';
    this.resetTouchControlsVisibility();
    this.ac.abort();
  }
}
