import { SoundEngine } from '../audio/SoundEngine';
import { stripAllUiEmoji } from '../game/SharedGameUtils';
import { iconLabel } from './HudIcons';

export type HorrorMiniGameKind =
  | 'lockpick'
  | 'breath_hide'
  | 'tape_tune'
  | 'stealth_search'
  | 'fuse_repair'
  | 'incense_ritual'
  | 'darkroom_develop';

export interface HorrorMiniGameOptions {
  kind: HorrorMiniGameKind;
  title?: string;
  subtitle?: string;
  sound: SoundEngine;
  modalBackdrop: HTMLElement;
  modalTitle: HTMLElement;
  modalBody: HTMLElement;
  onSuccess: () => void;
  onFail?: () => void;
}

export interface EngineMiniGameHost {
  sound: SoundEngine;
  modalBackdrop: HTMLElement;
  modalTitle: HTMLElement;
  modalBody: HTMLElement;
  prepareOpen: () => void;
  closeModal: () => void;
  setCleanup: (fn: (() => void) | null) => void;
}

const PALETTE = {
  gold: '#d0a65e',
  goldBright: '#e6c37a',
  goldDim: '#7a5d2e',
  blood: '#b84a4a',
  bloodDeep: '#5c1414',
  sage: '#8da889',
  parchment: '#dcd2be',
  ash: '#8d867a',
  ink: '#0d0c0b',
};

/** Shared wrapper so all chapter engines launch horror mini-games without duplicating lifecycle boilerplate. */
export function runHorrorMiniGameSession(
  host: EngineMiniGameHost,
  kind: HorrorMiniGameKind,
  title: string,
  subtitle: string,
  onSuccess: () => void,
  onFail?: () => void
): void {
  host.prepareOpen();
  const stop = launchHorrorMiniGame({
    kind,
    title: stripAllUiEmoji(title),
    subtitle: stripAllUiEmoji(subtitle),
    sound: host.sound,
    modalBackdrop: host.modalBackdrop,
    modalTitle: host.modalTitle,
    modalBody: host.modalBody,
    onSuccess: () => {
      host.setCleanup(null);
      host.closeModal();
      onSuccess();
    },
    onFail: onFail
      ? () => {
          host.setCleanup(null);
          host.closeModal();
          onFail();
        }
      : undefined,
  });
  host.setCleanup(stop);
}

/**
 * Interactive horror, stealth, and detective mini-games shared across Chapters 1-6.
 * Renders diegetic Canvas/SVG mechanisms instead of generic progress bars,
 * supporting both mouse/touch (mobile) and keyboard controls with deterministic cleanup.
 */
export function launchHorrorMiniGame(opts: HorrorMiniGameOptions): () => void {
  const { kind, sound, modalBackdrop, modalTitle, modalBody, onSuccess, onFail } = opts;
  modalBackdrop.classList.remove('hidden');

  let stopped = false;
  let finalized = false;
  let rafId = 0;
  let pendingTimer = 0;
  const ac = new AbortController();

  const stopLoopAndInputs = () => {
    cancelAnimationFrame(rafId);
    ac.abort();
  };

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (pendingTimer) {
      window.clearTimeout(pendingTimer);
      pendingTimer = 0;
    }
    stopLoopAndInputs();
  };

  const finishSuccess = (delayMs = 420) => {
    if (stopped || finalized) return;
    finalized = true;
    stopLoopAndInputs();
    pendingTimer = window.setTimeout(() => {
      pendingTimer = 0;
      if (stopped) return;
      stopped = true;
      modalBackdrop.classList.add('hidden');
      try {
        onSuccess();
      } catch (err) {
        console.error('Mini-game onSuccess failed:', err);
      }
    }, delayMs);
  };

  const finishFail = (delayMs = 520) => {
    if (stopped || finalized) return;
    finalized = true;
    stopLoopAndInputs();
    pendingTimer = window.setTimeout(() => {
      pendingTimer = 0;
      if (stopped) return;
      stopped = true;
      modalBackdrop.classList.add('hidden');
      try {
        onFail?.();
      } catch (err) {
        console.error('Mini-game onFail failed:', err);
      }
    }, delayMs);
  };

  const cleanTitle = (fallback: string) => stripAllUiEmoji(opts.title ?? fallback) || fallback;

  // ==================== 1. LOCKPICK (Mechanical 3-Pin Tumbler Canvas) ====================
  if (kind === 'lockpick') {
    modalTitle.innerHTML = iconLabel('unlock', cleanTitle('ไขกลอนประตูเก่าขึ้นสนิม'), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'แตะแม่กุญแจ หรือกด <strong>[Space]</strong> เมื่อเข็มสลักเลื่อนตรงร่องทองเหลืองทั้ง 3 ชั้น'}</p>
        <div class="mg-stats">
          <span id="hmg-lp-pins">สลักที่ไขแล้ว: 0 / 3</span>
          <span id="hmg-lp-noise">เสียงดังพลาด: 0 / 4</span>
        </div>
        <div class="hmg-canvas-frame">
          <canvas id="hmg-lp-canvas" class="hmg-canvas" width="380" height="156"></canvas>
        </div>
        <div id="hmg-lp-fb" class="mg-feedback">ประคองเข็มเขี่ยสลักอย่างเบามือ...</div>
        <button id="hmg-lp-btn" type="button" class="primary-btn mg-action-btn">${iconLabel('key', 'งัดสลักขึ้น! [Space]')}</button>
      </div>
    `;

    let pin = 0;
    let fails = 0;
    let pinY = 0.5;
    let dir = 1;
    let sparkTimer = 0;
    let last = performance.now();
    const targetYs = [0.46, 0.56, 0.42];
    const lockedPins = [false, false, false];

    const canvas = document.getElementById('hmg-lp-canvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const pinsEl = document.getElementById('hmg-lp-pins')!;
    const noiseEl = document.getElementById('hmg-lp-noise')!;
    const fbEl = document.getElementById('hmg-lp-fb')!;

    const tryPin = () => {
      if (stopped) return;
      const target = targetYs[pin];
      if (Math.abs(pinY - target) <= 0.13) {
        sound.playSwitchClick();
        lockedPins[pin] = true;
        sparkTimer = 0.28;
        pin++;
        pinsEl.textContent = `สลักที่ไขแล้ว: ${pin} / 3`;
        if (pin >= 3) {
          sound.playClueChime();
          fbEl.innerHTML = iconLabel('check', 'แกร๊ก... กลอนทองเหลืองปลดล็อกเงียบเชียบ');
          fbEl.style.color = PALETTE.sage;
          finishSuccess(420);
          return;
        }
        fbEl.textContent = `เข้าล็อก! เหลืออีก ${3 - pin} สลัก...`;
        fbEl.style.color = PALETTE.goldBright;
      } else {
        fails++;
        sound.playDoorCreak();
        noiseEl.textContent = `เสียงดังพลาด: ${fails} / 4`;
        fbEl.textContent = 'แกร่ง! เข็มเขี่ยลื่นหลุดร่อง — เบามือหน่อย';
        fbEl.style.color = PALETTE.blood;
        if (fails >= 4) {
          if (onFail) {
            finishFail(450);
          } else {
            fails = 0;
            pin = Math.max(0, pin - 1);
            lockedPins[pin] = false;
            pinsEl.textContent = `สลักที่ไขแล้ว: ${pin} / 3`;
            noiseEl.textContent = 'เสียงดังพลาด: 0 / 4';
            fbEl.textContent = 'สนิมติดขัด! สลักหล่นกลับหนึ่งชั้น ลองใหม่';
          }
        }
      }
    };

    canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); tryPin(); }, { signal: ac.signal });
    document.getElementById('hmg-lp-btn')?.addEventListener('click', tryPin, { signal: ac.signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          tryPin();
        }
      },
      { signal: ac.signal }
    );

    const step = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (sparkTimer > 0) sparkTimer = Math.max(0, sparkTimer - dt);

      const speed = 1.45 + pin * 0.45;
      pinY += dir * speed * dt;
      if (pinY >= 0.88) { pinY = 0.88; dir = -1; }
      else if (pinY <= 0.14) { pinY = 0.14; dir = 1; }

      // Draw antique brass lock cutaway
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const bgG = ctx.createLinearGradient(0, 0, 0, canvas.height);
      bgG.addColorStop(0, '#191410');
      bgG.addColorStop(1, '#0b0908');
      ctx.fillStyle = bgG;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Lock body housing
      ctx.fillStyle = '#241c15';
      ctx.strokeStyle = '#6b532c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(42, 16, 296, 124, 8);
      ctx.fill();
      ctx.stroke();

      // Shear line (horizontal brass seam across lock cylinder)
      const shearY = 78;
      ctx.strokeStyle = 'rgba(208, 166, 94, 0.48)';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(52, shearY);
      ctx.lineTo(328, shearY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3 tumbler pin chambers
      [0, 1, 2].forEach((idx) => {
        const cx = 115 + idx * 75;
        const tY = 30 + targetYs[idx] * 92;
        const curNorm = idx < pin ? targetYs[idx] : idx === pin ? pinY : 0.78;
        const curPy = 30 + curNorm * 92;

        // Chamber slot
        ctx.fillStyle = '#0e0b09';
        ctx.fillRect(cx - 14, 24, 28, 108);
        ctx.strokeStyle = idx === pin ? PALETTE.gold : '#3e3326';
        ctx.lineWidth = idx === pin ? 1.8 : 1;
        ctx.strokeRect(cx - 14, 24, 28, 108);

        // Sweet spot notch on chamber
        ctx.fillStyle = lockedPins[idx] ? 'rgba(141, 168, 137, 0.35)' : 'rgba(208, 166, 94, 0.25)';
        ctx.fillRect(cx - 13, tY - 11, 26, 22);

        // Upper spring coils
        ctx.strokeStyle = '#6d6253';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) {
          const sy = 26 + ((curPy - 14 - 26) * s) / 4;
          ctx.lineTo(cx + (s % 2 === 0 ? -7 : 7), sy);
        }
        ctx.stroke();

        // Brass pin cylinder
        const pinG = ctx.createLinearGradient(cx - 10, 0, cx + 10, 0);
        pinG.addColorStop(0, lockedPins[idx] ? '#5b7558' : '#85642e');
        pinG.addColorStop(0.5, lockedPins[idx] ? '#9ab896' : '#e0b86e');
        pinG.addColorStop(1, lockedPins[idx] ? '#445942' : '#6e5124');
        ctx.fillStyle = pinG;
        ctx.beginPath();
        ctx.roundRect(cx - 10, curPy - 14, 20, 28, 3);
        ctx.fill();

        // Pin tip alignment marker
        ctx.fillStyle = PALETTE.parchment;
        ctx.fillRect(cx - 10, curPy - 1, 20, 2);
      });

      // Tension wrench & pick needle under active tumbler
      const activeX = 115 + Math.min(2, pin) * 75;
      const activeY = 30 + (pin < 3 ? pinY : targetYs[2]) * 92 + 16;
      ctx.strokeStyle = '#9e978b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, 126);
      ctx.lineTo(activeX - 10, activeY + 8);
      ctx.lineTo(activeX, activeY);
      ctx.stroke();

      if (sparkTimer > 0) {
        ctx.fillStyle = `rgba(230, 195, 122, ${sparkTimer * 2.5})`;
        ctx.beginPath();
        ctx.arc(115 + Math.max(0, pin - 1) * 75, 78, 12, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return cleanup;
  }

  // ==================== 2. BREATH HIDE (กลั้นหายใจแอบผี) ====================
  if (kind === 'breath_hide') {
    modalTitle.innerHTML = iconLabel('wind', cleanTitle('กลั้นหายใจซ่อนตัว!'), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'กด <strong>[Space]</strong> หรือ <strong>แตะค้างที่ปุ่ม</strong> เฉพาะตอนเงาผีเข้ามาใกล้ — ปล่อยมือตอนปลอดภัยเพื่อสูดอากาศ'}</p>
        <div class="mg-stats">
          <span id="hmg-bh-time">รอดชีวิตใน: 7.5 วิ</span>
          <span id="hmg-bh-oxy">อากาศ: 100%</span>
        </div>
        <div id="hmg-bh-state" class="hmg-danger-banner safe">${iconLabel('wind', 'ยังไม่ได้ยินเสียงใกล้ตัว... หายใจได้')}</div>
        <div class="hmg-oxy-track"><div id="hmg-bh-oxy-fill" class="hmg-oxy-fill"></div></div>
        <button id="hmg-bh-hold" type="button" class="primary-btn mg-action-btn hmg-hold-btn">${iconLabel('shield', 'กดค้างเพื่อกลั้นหายใจ [Space]')}</button>
      </div>
    `;

    let holding = false;
    let oxygen = 100;
    let timeLeft = 7.5;
    let exposure = 0;
    let suffocateTimer = 0;
    let elapsed = 0;
    let last = performance.now();

    const stateEl = document.getElementById('hmg-bh-state')!;
    const timeEl = document.getElementById('hmg-bh-time')!;
    const oxyEl = document.getElementById('hmg-bh-oxy')!;
    const fillEl = document.getElementById('hmg-bh-oxy-fill')!;
    const holdBtn = document.getElementById('hmg-bh-hold')!;

    const setHold = (v: boolean) => {
      holding = v;
      holdBtn.classList.toggle('holding', v);
      holdBtn.innerHTML = v
        ? iconLabel('shield', 'กำลังกลั้นหายใจ... (ปล่อยเพื่อสูดอากาศ)')
        : iconLabel('shield', 'กดค้างเพื่อกลั้นหายใจ [Space]');
    };

    holdBtn.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: ac.signal });
    holdBtn.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          holdBtn.setPointerCapture(e.pointerId);
        } catch {}
        setHold(true);
      },
      { signal: ac.signal }
    );
    holdBtn.addEventListener('pointerup', () => setHold(false), { signal: ac.signal });
    holdBtn.addEventListener('pointercancel', () => setHold(false), { signal: ac.signal });
    window.addEventListener('pointerup', () => setHold(false), { signal: ac.signal });
    window.addEventListener('blur', () => setHold(false), { signal: ac.signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyW' || e.code === 'ArrowUp') {
          e.preventDefault();
          if (document.activeElement === holdBtn) holdBtn.blur();
          setHold(true);
        }
      },
      { signal: ac.signal }
    );
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyW' || e.code === 'ArrowUp') {
          setHold(false);
        }
      },
      { signal: ac.signal }
    );

    const step = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      timeLeft = Math.max(0, timeLeft - dt);

      const danger = (elapsed >= 1.6 && elapsed <= 3.3) || (elapsed >= 5.1 && elapsed <= 6.8);
      const approaching = !danger && ((elapsed >= 0.65 && elapsed < 1.6) || (elapsed >= 4.15 && elapsed < 5.1));

      if (holding) {
        oxygen = Math.max(0, oxygen - 16 * dt);
      } else {
        oxygen = Math.min(100, oxygen + 52 * dt);
      }

      if (danger) {
        stateEl.className = 'hmg-danger-banner danger';
        stateEl.innerHTML = holding
          ? iconLabel('eye', 'เงาผีหยุดยืนชิดจุดซ่อน! นิ่งไว้...')
          : iconLabel('alert', 'อย่าหายใจแรง! กดค้างกลั้นหายใจเดี๋ยวนี้');
        if (!holding) {
          exposure += dt;
          if (exposure > 1.35) {
            sound.playScare();
            stateEl.innerHTML = iconLabel('alert', 'มันได้ยินเสียงลมหายใจของคุณแล้ว!');
            if (onFail) finishFail(420);
            else finishSuccess(420);
            return;
          }
        } else {
          exposure = Math.max(0, exposure - dt * 1.2);
        }
      } else if (approaching) {
        stateEl.className = 'hmg-danger-banner warn';
        stateEl.innerHTML = iconLabel('sprint', 'เสียงฝีเท้าเย็นเยียบกำลังใกล้เข้ามา... เตรียมกลั้นหายใจ');
        exposure = Math.max(0, exposure - dt * 0.8);
      } else {
        stateEl.className = 'hmg-danger-banner safe';
        stateEl.innerHTML = iconLabel('wind', 'เงียบลงแล้ว — ปล่อยปุ่มเพื่อรีบสูดอากาศ');
        exposure = 0;
      }

      if (oxygen <= 0.5) {
        suffocateTimer += dt;
        if (suffocateTimer > 0.4) {
          sound.playScare();
          stateEl.className = 'hmg-danger-banner danger';
          stateEl.innerHTML = iconLabel('alert', 'ขาดอากาศหายใจจนสำลักเสียงดัง!');
          if (onFail) finishFail(450);
          else finishSuccess(450);
          return;
        }
      } else {
        suffocateTimer = 0;
      }

      timeEl.textContent = `รอดชีวิตใน: ${timeLeft.toFixed(1)} วิ`;
      oxyEl.textContent = `อากาศ: ${Math.round(oxygen)}%`;
      fillEl.style.width = `${oxygen}%`;
      fillEl.style.background = oxygen < 30
        ? 'linear-gradient(90deg, #5c1414, #a83232)'
        : 'linear-gradient(90deg, #7a5d2e, #d0a65e)';

      if (timeLeft <= 0) {
        sound.playClueChime();
        stateEl.className = 'hmg-danger-banner safe';
        stateEl.innerHTML = iconLabel('check', 'เงาผีเดินลับหายไปในความมืดแล้ว');
        finishSuccess(450);
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return cleanup;
  }

  // ==================== 3. TAPE TUNE (Animated Magnetic Reel & Signal Canvas) ====================
  if (kind === 'tape_tune') {
    modalTitle.innerHTML = iconLabel('volume', cleanTitle('กู้ไฟล์เสียงที่ถูกทำลาย'), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'หมุนแถบจูนความเร็วหัวอ่านให้ตรงสัญญาณเสียงจริง (ลากแถบ หรือกด <strong>[A]/[D]</strong>)'}</p>
        <div class="mg-stats">
          <span id="hmg-tt-sync">ความชัดเสียง: 0%</span>
          <span id="hmg-tt-hz">ความถี่หัวอ่าน: 50 Hz</span>
        </div>
        <div class="hmg-canvas-frame">
          <canvas id="hmg-tt-canvas" class="hmg-canvas" width="380" height="110"></canvas>
        </div>
        <input id="hmg-tt-slider" type="range" min="0" max="100" value="18" class="hmg-slider" />
        <div id="hmg-tt-fb" class="mg-feedback">หมุนคลื่นหาเสียงที่ถูกบันทึกไว้...</div>
      </div>
    `;

    let target = 62;
    let targetDir = 1;
    let val = 18;
    let sync = 0;
    let clock = 0;
    let last = performance.now();

    const canvas = document.getElementById('hmg-tt-canvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const sliderEl = document.getElementById('hmg-tt-slider') as HTMLInputElement;
    const syncEl = document.getElementById('hmg-tt-sync')!;
    const hzEl = document.getElementById('hmg-tt-hz')!;
    const fbEl = document.getElementById('hmg-tt-fb')!;

    sliderEl.addEventListener('input', () => {
      val = Number(sliderEl.value);
    }, { signal: ac.signal });

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          val = Math.max(0, val - 5);
          sliderEl.value = String(val);
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          val = Math.min(100, val + 5);
          sliderEl.value = String(val);
        }
      },
      { signal: ac.signal }
    );

    const drawReel = (rx: number, ry: number, angle: number) => {
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(angle);
      ctx.strokeStyle = '#6f6659';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
        ctx.stroke();
      }
      ctx.fillStyle = '#d0a65e';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const step = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;

      target += targetDir * 12 * dt;
      if (target >= 80) { target = 80; targetDir = -1; }
      else if (target <= 16) { target = 16; targetDir = 1; }

      hzEl.textContent = `ความถี่หัวอ่าน: ${Math.round(val)} Hz`;
      const dist = Math.abs(val - target);
      const inZone = dist <= 10;
      if (inZone) {
        sync = Math.min(100, sync + 34 * dt);
        fbEl.innerHTML = iconLabel('volume', 'จับคลื่นเสียงพูดได้แล้ว! เลี้ยงให้ตรงคลื่นไว้');
        fbEl.style.color = PALETTE.sage;
      } else {
        sync = Math.max(0, sync - 9 * dt);
        fbEl.innerHTML = iconLabel('alert', 'ซ่า... คลื่นเสียงขาดหาย รีบขยับแถบเข้าหาจุดชัด');
        fbEl.style.color = PALETTE.gold;
      }
      syncEl.textContent = `ความชัดเสียง: ${Math.round(sync)}%`;

      // Render cassette deck & oscilloscope signal
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0d0b0a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      drawReel(44, 55, clock * (1.5 + val * 0.04));
      drawReel(336, 55, clock * (1.5 + val * 0.04));

      // Oscilloscope frame
      ctx.fillStyle = '#14110f';
      ctx.strokeStyle = 'rgba(208, 166, 94, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(78, 18, 224, 74);
      ctx.strokeRect(78, 18, 224, 74);

      const clarity = Math.max(0, 1 - dist / 40);
      ctx.strokeStyle = inZone ? PALETTE.sage : PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= 220; x += 3) {
        const px = 80 + x;
        const voiceWave = Math.sin(x * 0.09 + clock * 11) * (10 + clarity * 16) * Math.sin(x * 0.03);
        const staticNoise = (1 - clarity) * Math.sin(x * 1.7 + clock * 35) * 14;
        const py = 55 + voiceWave + staticNoise;
        if (x === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Target guide indicator & current head needle
      const tx = 80 + (target / 100) * 220;
      const vx = 80 + (val / 100) * 220;
      ctx.fillStyle = 'rgba(208, 166, 94, 0.22)';
      ctx.fillRect(tx - 18, 18, 36, 74);
      ctx.strokeStyle = PALETTE.parchment;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(vx, 18);
      ctx.lineTo(vx, 92);
      ctx.stroke();

      if (sync >= 100) {
        sound.playClueChime();
        fbEl.innerHTML = iconLabel('check', 'กู้ไฟล์บันทึกเสียงลับสำเร็จ');
        finishSuccess(420);
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return cleanup;
  }

  // ==================== 4. DARKROOM DEVELOP (ล้างฟิล์มในถาดน้ำยาไฟแดง) ====================
  if (kind === 'darkroom_develop') {
    modalTitle.innerHTML = iconLabel('film', cleanTitle('ล้างฟิล์ม & อัดภาพไฟแดง'), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'ลากนิ้ว/เมาส์แกว่งกระดาษอัดภาพในถาดน้ำยาเบาๆ (หรือกด <strong>[A]/[D]</strong>) เพื่อให้เงาในฟิล์มค่อยๆ ปรากฏขึ้นใต้ไฟแดง'}</p>
        <div class="mg-stats">
          <span id="hmg-dr-dev">ความคมชัดภาพ: 0%</span>
          <span id="hmg-dr-stain">คราบไหม้แสง: 0%</span>
        </div>
        <div class="hmg-canvas-frame hmg-darkroom-frame">
          <canvas id="hmg-dr-canvas" class="hmg-canvas" width="380" height="176"></canvas>
        </div>
        <div id="hmg-dr-fb" class="mg-feedback">แกว่งถาดน้ำยาเบาๆ ให้น้ำยา Developer ซึมทั่วกระดาษ...</div>
      </div>
    `;

    let develop = 0;
    let overAgitation = 0;
    let trayTilt = 0;
    let lastPointerX: number | null = null;
    let motionEnergy = 0;
    let clock = 0;
    let last = performance.now();

    const canvas = document.getElementById('hmg-dr-canvas') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const devEl = document.getElementById('hmg-dr-dev')!;
    const stainEl = document.getElementById('hmg-dr-stain')!;
    const fbEl = document.getElementById('hmg-dr-fb')!;

    const addAgitate = (amount: number, dirSign: number) => {
      motionEnergy = Math.min(2.4, motionEnergy + amount);
      trayTilt = Math.max(-0.12, Math.min(0.12, trayTilt + dirSign * 0.04));
    };

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      lastPointerX = e.clientX;
      addAgitate(0.45, 1);
    }, { signal: ac.signal });

    canvas.addEventListener('pointermove', (e) => {
      if (lastPointerX === null && e.buttons === 0) return;
      const dx = lastPointerX !== null ? e.clientX - lastPointerX : 0;
      lastPointerX = e.clientX;
      if (Math.abs(dx) > 1) {
        addAgitate(Math.min(0.6, Math.abs(dx) * 0.03), dx > 0 ? 1 : -1);
      }
    }, { signal: ac.signal });

    window.addEventListener('pointerup', () => { lastPointerX = null; }, { signal: ac.signal });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') addAgitate(0.75, -1);
      else if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'Space') {
        e.preventDefault();
        addAgitate(0.75, 1);
      }
    }, { signal: ac.signal });

    const step = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      motionEnergy = Math.max(0, motionEnergy - dt * 1.15);
      trayTilt *= Math.pow(0.08, dt);

      if (motionEnergy >= 0.25 && motionEnergy <= 1.65) {
        develop = Math.min(100, develop + 22 * dt);
        overAgitation = Math.max(0, overAgitation - 10 * dt);
        fbEl.innerHTML = iconLabel('film', 'น้ำยากำลังกัดภาพ... เงาบางอย่างกำลังโผล่ขึ้นมา!');
        fbEl.style.color = PALETTE.parchment;
      } else if (motionEnergy > 1.65) {
        overAgitation = Math.min(100, overAgitation + 24 * dt);
        fbEl.innerHTML = iconLabel('alert', 'เขย่าแรงเกินไป! น้ำยากระฉอกจะทำให้ภาพเสีย');
        fbEl.style.color = PALETTE.blood;
      } else {
        fbEl.textContent = 'เลื่อนนิ้วไปมาหรือกด [A]/[D] แกว่งถาดน้ำยาช้าๆ';
        fbEl.style.color = PALETTE.ash;
      }

      devEl.textContent = `ความคมชัดภาพ: ${Math.round(develop)}%`;
      stainEl.textContent = `คราบไหม้แสง: ${Math.round(overAgitation)}%`;

      // Render darkroom chemical tray & developing ghost photo
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const redGlow = ctx.createRadialGradient(190, 20, 12, 190, 88, 220);
      redGlow.addColorStop(0, '#4d0c11');
      redGlow.addColorStop(1, '#120406');
      ctx.fillStyle = redGlow;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(190, 92);
      ctx.rotate(trayTilt);

      // Stainless/bakelite darkroom tray
      ctx.fillStyle = '#1f0d0f';
      ctx.strokeStyle = '#753136';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-130, -68, 260, 136, 8);
      ctx.fill();
      ctx.stroke();

      // Photo paper inside bath
      const pAlpha = Math.max(0.05, develop / 100);
      ctx.fillStyle = '#e8d8cf';
      ctx.fillRect(-98, -52, 196, 104);

      // Slowly emerging Bridge + Palanquin Bearers + Hidden Face in corner
      ctx.fillStyle = `rgba(38, 10, 14, ${pAlpha})`;
      ctx.fillRect(-92, -46, 184, 92);

      // Red bridge arch silhouette
      ctx.strokeStyle = `rgba(185, 58, 58, ${pAlpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-88, 24);
      ctx.quadraticCurveTo(0, 6, 88, 24);
      ctx.stroke();

      // Headless bearers silhouettes
      ctx.fillStyle = `rgba(15, 5, 7, ${pAlpha})`;
      [-45, -18, 22, 50].forEach((bx) => {
        ctx.fillRect(bx - 5, -6, 10, 28);
      });
      // Eerie face emerging bottom-left
      if (develop > 35) {
        const faceA = Math.min(1, (develop - 35) / 55);
        ctx.fillStyle = `rgba(232, 200, 194, ${faceA * 0.85})`;
        ctx.beginPath();
        ctx.arc(-62, 16, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(15, 4, 6, ${faceA})`;
        ctx.beginPath();
        ctx.arc(-66, 14, 2, 0, Math.PI * 2);
        ctx.arc(-58, 14, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Liquid chemical shimmer ripples
      ctx.strokeStyle = `rgba(220, 90, 90, ${0.18 + motionEnergy * 0.15})`;
      ctx.lineWidth = 1.5;
      for (let r = 0; r < 3; r++) {
        const ry = -32 + r * 28 + Math.sin(clock * 4 + r) * 3;
        ctx.beginPath();
        ctx.moveTo(-116, ry);
        ctx.quadraticCurveTo(0, ry + trayTilt * 45, 116, ry);
        ctx.stroke();
      }
      ctx.restore();

      if (develop >= 100) {
        sound.playClueChime();
        fbEl.innerHTML = iconLabel('check', 'อัดภาพสำเร็จ — เงาใบหน้าในมุมภาพปรากฏชัดแล้ว!');
        fbEl.style.color = PALETTE.sage;
        finishSuccess(480);
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return cleanup;
  }

  // ==================== 5. STEALTH SEARCH (Randomized Organic Telegraph) ====================
  if (kind === 'stealth_search') {
    modalTitle.innerHTML = iconLabel('search', cleanTitle('ค้นหาหลักฐานอย่างเงียบกริบ'), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'กด <strong>ค้าง</strong> เพื่อคุ้ยค้นหลักฐาน — <strong>หยุดมือทันที</strong> เมื่อมีเสียงเตือนหรือเงาเคลื่อนไหว!'}</p>
        <div class="mg-stats">
          <span id="hmg-ss-prog">ความคืบหน้า: 0%</span>
          <span id="hmg-ss-noise">ความระแวง: 0 / 100</span>
        </div>
        <div id="hmg-ss-alert" class="hmg-danger-banner safe">${iconLabel('shield', 'เงียบเชียบ — ลงมือค้นหาได้เลย')}</div>
        <div class="hmg-oxy-track"><div id="hmg-ss-fill" class="hmg-oxy-fill hmg-ss-fill-gold"></div></div>
        <button id="hmg-ss-btn" type="button" class="primary-btn mg-action-btn">${iconLabel('search', 'กดค้างเพื่อค้นหาเงียบๆ [Space]')}</button>
      </div>
    `;

    let searching = false;
    let progress = 0;
    let suspicion = 0;
    let phase: 'safe' | 'warn' | 'danger' = 'safe';
    let phaseTimer = 1.6 + Math.random() * 1.1;
    let last = performance.now();

    const alertEl = document.getElementById('hmg-ss-alert')!;
    const progEl = document.getElementById('hmg-ss-prog')!;
    const noiseEl = document.getElementById('hmg-ss-noise')!;
    const fillEl = document.getElementById('hmg-ss-fill')!;
    const btn = document.getElementById('hmg-ss-btn')!;

    const setSearch = (v: boolean) => {
      searching = v;
      btn.classList.toggle('holding', v);
      btn.innerHTML = v
        ? iconLabel('search', 'กำลังรื้อค้น... (ปล่อยเพื่อนิ่งเงียบ)')
        : iconLabel('search', 'กดค้างเพื่อค้นหาเงียบๆ [Space]');
    };

    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); setSearch(true); }, { signal: ac.signal });
    window.addEventListener('pointerup', () => setSearch(false), { signal: ac.signal });
    window.addEventListener('pointercancel', () => setSearch(false), { signal: ac.signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Space') {
          e.preventDefault();
          if (!e.repeat) setSearch(true);
        }
      },
      { signal: ac.signal }
    );
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.code === 'Space') setSearch(false);
      },
      { signal: ac.signal }
    );

    const step = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      phaseTimer -= dt;

      if (phaseTimer <= 0) {
        if (phase === 'safe') {
          phase = 'warn';
          phaseTimer = 0.78 + Math.random() * 0.45;
          sound.playDoorCreak();
        } else if (phase === 'warn') {
          phase = 'danger';
          phaseTimer = 1.1 + Math.random() * 0.65;
        } else {
          phase = 'safe';
          phaseTimer = 1.5 + Math.random() * 1.25;
        }
      }

      if (phase === 'danger') {
        alertEl.className = 'hmg-danger-banner danger';
        alertEl.innerHTML = iconLabel('eye', 'ระวัง! มีสายตาจับจ้องอยู่ — หยุดมือเดี๋ยวนี้');
        if (searching) {
          suspicion = Math.min(100, suspicion + 78 * dt);
        } else {
          suspicion = Math.max(0, suspicion - 12 * dt);
        }
      } else if (phase === 'warn') {
        alertEl.className = 'hmg-danger-banner warn';
        alertEl.innerHTML = iconLabel('alert', 'ได้ยินเสียงกุกกักใกล้เข้ามา... เตรียมหยุดมือ');
        if (searching) progress = Math.min(100, progress + 25 * dt);
      } else {
        alertEl.className = 'hmg-danger-banner safe';
        alertEl.innerHTML = iconLabel('shield', 'ทางสะดวก — รีบคุ้ยค้นได้เลย');
        if (searching) progress = Math.min(100, progress + 31 * dt);
        suspicion = Math.max(0, suspicion - 18 * dt);
      }

      progEl.textContent = `ความคืบหน้า: ${Math.round(progress)}%`;
      noiseEl.textContent = `ความระแวง: ${Math.round(suspicion)} / 100`;
      fillEl.style.width = `${progress}%`;

      if (suspicion >= 100) {
        sound.playScare();
        alertEl.className = 'hmg-danger-banner danger';
        alertEl.innerHTML = iconLabel('alert', 'เผลอทำเสียงดัง! ต้องรีบถอยออกมาก่อน');
        if (onFail) finishFail(450);
        else finishSuccess(450);
        return;
      }

      if (progress >= 100) {
        sound.playPickup();
        alertEl.className = 'hmg-danger-banner safe';
        alertEl.innerHTML = iconLabel('check', 'เจอสิ่งของสำคัญแล้ว!');
        finishSuccess(420);
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return cleanup;
  }

  // ==================== 6. FUSE REPAIR (Drag/Tap SVG Wire Circuit Board) ====================
  if (kind === 'fuse_repair') {
    modalTitle.innerHTML = iconLabel('bolt', cleanTitle('ซ่อมแผงวงจรเครื่องปั่นไฟ'), 17);
    const colors = [
      { id: 'red', label: 'สายไฟหลัก', hex: '#9e3b3b' },
      { id: 'blue', label: 'สายนิวทรัล', hex: '#4c6b8a' },
      { id: 'yellow', label: 'สายควบคุม', hex: '#b58d3d' },
      { id: 'green', label: 'สายดิน', hex: '#517a5e' },
    ];
    const shuffledRight = [...colors].sort(() => Math.random() - 0.5);

    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'ลากสายไฟจากขั้วซ้ายไปต่อขั้วสีเดียวกันฝั่งขวา (หรือแตะจับคู่ทีละข้าง) ให้ครบ 4 เส้น'}</p>
        <div class="mg-stats">
          <span id="hmg-fr-count">เชื่อมต่อแล้ว: 0 / 4</span>
          <span id="hmg-fr-err">ไฟช็อต: 0</span>
        </div>
        <div class="hmg-wire-board" id="hmg-wire-board">
          <svg class="hmg-wire-svg" id="hmg-wire-svg"></svg>
          <div class="hmg-wire-col">
            ${colors.map((c) => `<button type="button" class="secondary-btn hmg-wire-l" data-wl="${c.id}">${c.label}</button>`).join('')}
          </div>
          <div class="hmg-wire-col">
            ${shuffledRight.map((c) => `<button type="button" class="secondary-btn hmg-wire-r" data-wr="${c.id}">ขั้ว${c.label}</button>`).join('')}
          </div>
        </div>
        <div id="hmg-fr-fb" class="mg-feedback">ลากหรือแตะเลือกสายไฟฝั่งซ้ายหนึ่งเส้น</div>
      </div>
    `;

    let selectedLeft: string | null = null;
    let draggingLeft: string | null = null;
    let dragPt: { x: number; y: number } | null = null;
    let connected = 0;
    let shorts = 0;
    const donePairs: Array<{ id: string; hex: string }> = [];
    const doneSet = new Set<string>();
    const board = document.getElementById('hmg-wire-board')!;
    const svg = document.getElementById('hmg-wire-svg')!;
    const countEl = document.getElementById('hmg-fr-count')!;
    const errEl = document.getElementById('hmg-fr-err')!;
    const fbEl = document.getElementById('hmg-fr-fb')!;

    const getCenterRel = (el: Element, side: 'left' | 'right') => {
      const bRect = board.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return {
        x: (side === 'left' ? r.right : r.left) - bRect.left,
        y: r.top + r.height * 0.5 - bRect.top,
      };
    };

    const renderWires = () => {
      const lines: string[] = [];
      for (const pair of donePairs) {
        const lEl = board.querySelector(`.hmg-wire-l[data-wl="${pair.id}"]`);
        const rEl = board.querySelector(`.hmg-wire-r[data-wr="${pair.id}"]`);
        if (lEl && rEl) {
          const p1 = getCenterRel(lEl, 'left');
          const p2 = getCenterRel(rEl, 'right');
          const mx = (p1.x + p2.x) * 0.5;
          lines.push(
            `<path d="M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${p2.y}, ${p2.x} ${p2.y}" stroke="${pair.hex}" stroke-width="4" fill="none" stroke-linecap="round"/>`
          );
        }
      }
      if (draggingLeft && dragPt) {
        const lEl = board.querySelector(`.hmg-wire-l[data-wl="${draggingLeft}"]`);
        const cObj = colors.find((c) => c.id === draggingLeft);
        if (lEl && cObj) {
          const p1 = getCenterRel(lEl, 'left');
          const mx = (p1.x + dragPt.x) * 0.5;
          lines.push(
            `<path d="M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${dragPt.y}, ${dragPt.x} ${dragPt.y}" stroke="${cObj.hex}" stroke-width="3.5" stroke-dasharray="6 4" fill="none" stroke-linecap="round"/>`
          );
        }
      }
      svg.innerHTML = lines.join('');
    };

    const connectPair = (lid: string, rid: string, rightBtn: HTMLElement) => {
      if (doneSet.has(rid)) return;
      if (lid === rid) {
        sound.playSwitchClick();
        doneSet.add(rid);
        const colHex = colors.find((c) => c.id === rid)?.hex ?? PALETTE.gold;
        donePairs.push({ id: rid, hex: colHex });
        connected++;
        board.querySelector(`.hmg-wire-l[data-wl="${rid}"]`)?.classList.add('connected');
        rightBtn.classList.add('connected');
        selectedLeft = null;
        draggingLeft = null;
        dragPt = null;
        renderWires();
        countEl.textContent = `เชื่อมต่อแล้ว: ${connected} / 4`;
        fbEl.innerHTML = iconLabel('bolt', 'ต่อติดเรียบร้อย');
        fbEl.style.color = PALETTE.sage;
        if (connected >= 4) {
          sound.playClueChime();
          fbEl.innerHTML = iconLabel('check', 'วงจรจ่ายไฟกลับมาทำงานเต็มระบบแล้ว!');
          finishSuccess(420);
        }
      } else {
        shorts++;
        sound.playScare();
        selectedLeft = null;
        draggingLeft = null;
        dragPt = null;
        board.querySelectorAll('.hmg-wire-l').forEach((x) => x.classList.remove('selected'));
        renderWires();
        errEl.textContent = `ไฟช็อต: ${shorts}`;
        fbEl.innerHTML = iconLabel('alert', 'ต่อผิดขั้ว! ไฟช็อตกระตุก');
        fbEl.style.color = PALETTE.blood;
      }
    };

    board.querySelectorAll<HTMLButtonElement>('.hmg-wire-l').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        const id = btn.dataset.wl!;
        if (doneSet.has(id)) return;
        e.preventDefault();
        sound.playUIClick();
        selectedLeft = id;
        draggingLeft = id;
        const bRect = board.getBoundingClientRect();
        dragPt = { x: e.clientX - bRect.left, y: e.clientY - bRect.top };
        board.querySelectorAll('.hmg-wire-l').forEach((x) => x.classList.remove('selected'));
        btn.classList.add('selected');
        fbEl.textContent = 'ลากหรือแตะขั้วสีเดียวกันฝั่งขวาเพื่อเชื่อมสาย';
        fbEl.style.color = PALETTE.goldBright;
        renderWires();
      }, { signal: ac.signal });
    });

    window.addEventListener('pointermove', (e) => {
      if (!draggingLeft) return;
      const bRect = board.getBoundingClientRect();
      dragPt = { x: e.clientX - bRect.left, y: e.clientY - bRect.top };
      renderWires();
    }, { signal: ac.signal });

    window.addEventListener('pointerup', (e) => {
      if (!draggingLeft) return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('.hmg-wire-r');
      const lid = draggingLeft;
      draggingLeft = null;
      dragPt = null;
      if (target && target.dataset.wr) {
        connectPair(lid, target.dataset.wr, target);
      } else {
        renderWires();
      }
    }, { signal: ac.signal });

    board.querySelectorAll<HTMLButtonElement>('.hmg-wire-r').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = btn.dataset.wr!;
        if (doneSet.has(rid) || !selectedLeft) return;
        connectPair(selectedLeft, rid, btn);
      }, { signal: ac.signal });
    });

    return cleanup;
  }

  // ==================== 7. INCENSE RITUAL (Wind-Swaying Flame & 3 Incense Sticks Canvas) ====================
  modalTitle.innerHTML = iconLabel('flame', cleanTitle('พิธีตั้งจิตจุดธูปสะกดอาคม'), 17);
  modalBody.innerHTML = `
    <div class="mg-wrap">
      <p class="mg-desc">${opts.subtitle ?? 'ท่ามกลางลมหนาว กด <strong>[Space]</strong> หรือแตะกระถางธูปตอนเปลวเทียนพาดผ่านปลายธูปตรงกลาง'}</p>
      <div class="mg-stats">
        <span id="hmg-ir-lit">ปักธูปแล้ว: 0 / 3 ดอก</span>
        <span id="hmg-ir-wind">แรงลม: สงบ</span>
      </div>
      <div class="hmg-canvas-frame">
        <canvas id="hmg-ir-canvas" class="hmg-canvas" width="380" height="162"></canvas>
      </div>
      <div id="hmg-ir-fb" class="mg-feedback">ประคองเปลวเทียนรอจังหวะลมสงบตรงปลายธูป...</div>
      <button id="hmg-ir-btn" type="button" class="primary-btn mg-action-btn">${iconLabel('flame', 'จุดธูปบูชา! [Space]')}</button>
    </div>
  `;

  let lit = 0;
  let flameOffset = -0.7;
  let dir = 1;
  let targetOffset = 0;
  let clock = 0;
  let last = performance.now();

  const canvas = document.getElementById('hmg-ir-canvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const litEl = document.getElementById('hmg-ir-lit')!;
  const windEl = document.getElementById('hmg-ir-wind')!;
  const fbEl = document.getElementById('hmg-ir-fb')!;

  const plantIncense = () => {
    if (stopped) return;
    if (Math.abs(flameOffset - targetOffset) <= 0.24) {
      sound.playTempleBell();
      lit++;
      litEl.textContent = `ปักธูปแล้ว: ${lit} / 3 ดอก`;
      if (lit >= 3) {
        sound.playClueChime();
        fbEl.innerHTML = iconLabel('check', 'ควันธูปลอยนิ่งเป็นเส้นตรง อาคมมืดเริ่มเสื่อมสลาย!');
        fbEl.style.color = PALETTE.sage;
        finishSuccess(450);
        return;
      }
      targetOffset = (Math.random() - 0.5) * 0.55;
      fbEl.textContent = 'ติดไฟแล้ว! ตั้งสมาธิกับดอกต่อไป';
      fbEl.style.color = PALETTE.goldBright;
    } else {
      sound.playDoorCreak();
      fbEl.innerHTML = iconLabel('wind', 'ลมพัดเปลวเทียนวูบ! กดให้ตรงปลายธูป');
      fbEl.style.color = PALETTE.blood;
    }
  };

  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); plantIncense(); }, { signal: ac.signal });
  document.getElementById('hmg-ir-btn')?.addEventListener('click', plantIncense, { signal: ac.signal });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        plantIncense();
      }
    },
    { signal: ac.signal }
  );

  const step = (now: number) => {
    if (stopped) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;

    const gust = Math.sin(clock * 3.1) > 0.52;
    windEl.innerHTML = gust ? iconLabel('wind', 'แรงลม: กระโชกแรง', 13) : 'แรงลม: สงบ';
    flameOffset += dir * (1.25 + lit * 0.35 + (gust ? 0.65 : 0)) * dt;
    if (flameOffset >= 0.92) { flameOffset = 0.92; dir = -1; }
    else if (flameOffset <= -0.92) { flameOffset = -0.92; dir = 1; }

    // Draw brass censer, 3 incense sticks & swaying candle flame
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const bgG = ctx.createRadialGradient(190, 88, 12, 190, 90, 210);
    bgG.addColorStop(0, '#1e1610');
    bgG.addColorStop(1, '#090807');
    ctx.fillStyle = bgG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Brass incense censer at bottom center
    const brassG = ctx.createLinearGradient(148, 122, 232, 152);
    brassG.addColorStop(0, '#785a28');
    brassG.addColorStop(0.5, '#d0a65e');
    brassG.addColorStop(1, '#5e441c');
    ctx.fillStyle = brassG;
    ctx.beginPath();
    ctx.ellipse(190, 140, 44, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b332c';
    ctx.beginPath();
    ctx.ellipse(190, 130, 34, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3 incense sticks
    [-22, 0, 22].forEach((sx, i) => {
      const tipX = 190 + sx + (i === lit ? targetOffset * 65 : 0);
      const tipY = 64;
      ctx.strokeStyle = '#5c4128';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(190 + sx * 0.6, 130);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = '#9e7c56';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(190 + sx * 0.65, 114);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      if (i < lit) {
        // Glowing ember & serene rising smoke
        ctx.fillStyle = '#e06b3b';
        ctx.beginPath();
        ctx.arc(tipX, tipY, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(220, 210, 190, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY - 3);
        ctx.quadraticCurveTo(tipX + Math.sin(clock * 2 + i) * 6, 36, tipX + (gust ? 18 : 2), 8);
        ctx.stroke();
      } else if (i === lit) {
        // Target aura ring
        ctx.strokeStyle = 'rgba(208, 166, 94, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tipX, tipY, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // Moving hand candle flame
    const fx = 190 + (lit < 3 ? flameOffset * 95 : 0);
    const fy = 64;
    if (lit < 3) {
      const fGlow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 24);
      fGlow.addColorStop(0, 'rgba(230, 195, 122, 0.72)');
      fGlow.addColorStop(1, 'rgba(230, 195, 122, 0)');
      ctx.fillStyle = fGlow;
      ctx.beginPath();
      ctx.arc(fx, fy, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e6c37a';
      ctx.beginPath();
      ctx.moveTo(fx, fy - 14);
      ctx.quadraticCurveTo(fx + 8, fy, fx, fy + 8);
      ctx.quadraticCurveTo(fx - 8, fy, fx, fy - 14);
      ctx.fill();
    }

    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
  return cleanup;
}
