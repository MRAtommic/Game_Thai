import { SoundEngine } from '../audio/SoundEngine';
import { stripLeadingUiEmoji } from '../game/SharedGameUtils';
import { iconLabel } from './HudIcons';

export type HorrorMiniGameKind =
  | 'lockpick'
  | 'breath_hide'
  | 'tape_tune'
  | 'stealth_search'
  | 'fuse_repair'
  | 'incense_ritual';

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
    title: stripLeadingUiEmoji(title),
    subtitle,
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
 * Interactive horror, stealth, and detective mini-games shared across Chapters 1-4.
 * Supports both mouse/touch (mobile) and keyboard controls, always cleaning up listeners/timers.
 */
export function launchHorrorMiniGame(opts: HorrorMiniGameOptions): () => void {
  const { kind, sound, modalBackdrop, modalTitle, modalBody, onSuccess, onFail } = opts;
  modalBackdrop.classList.remove('hidden');

  let stopped = false;
  let rafId = 0;
  const ac = new AbortController();

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(rafId);
    ac.abort();
  };

  const finishSuccess = (delayMs = 420) => {
    cleanup();
    window.setTimeout(() => {
      modalBackdrop.classList.add('hidden');
      onSuccess();
    }, delayMs);
  };

  const finishFail = (delayMs = 520) => {
    cleanup();
    window.setTimeout(() => {
      modalBackdrop.classList.add('hidden');
      onFail?.();
    }, delayMs);
  };

  // ==================== 1. LOCKPICK (ไขกุญแจ / สะเดาะกลอนขึ้นสนิม) ====================
  if (kind === 'lockpick') {
    modalTitle.innerHTML = iconLabel('unlock', (opts.title ?? 'ไขกลอนประตูเก่าขึ้นสนิม').replace(/^[^\u0E00-\u0E7FA-Za-z0-9(\["']+/, '').trim(), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'แตะปุ่มหรือกด <strong>[Space]</strong> ให้เข็มสลักตรงแถบสีทอง เพื่อปลดล็อกสลักทั้ง 3 ชั้น!'}</p>
        <div class="mg-stats">
          <span id="hmg-lp-pins">สลักที่ไขแล้ว: 0 / 3</span>
          <span id="hmg-lp-noise">เสียงดังพลาด: 0 / 4</span>
        </div>
        <div class="hmg-pin-row">
          <span class="hmg-pin" id="hmg-pin-0">${iconLabel('lock', '1', 13)}</span>
          <span class="hmg-pin" id="hmg-pin-1">${iconLabel('lock', '2', 13)}</span>
          <span class="hmg-pin" id="hmg-pin-2">${iconLabel('lock', '3', 13)}</span>
        </div>
        <div class="mg-bar-track">
          <div class="mg-bar-zone" id="hmg-lp-zone"></div>
          <div class="mg-bar-cursor" id="hmg-lp-cursor"></div>
        </div>
        <div id="hmg-lp-fb" class="mg-feedback">หมุนลูกบิดอย่างเบามือ...</div>
        <button id="hmg-lp-btn" type="button" class="primary-btn mg-action-btn">${iconLabel('key', 'กดล็อกสลัก! [Space]')}</button>
      </div>
    `;

    let pin = 0;
    let fails = 0;
    let pos = 12;
    let dir = 1;
    let zoneLeft = 38;
    const zoneW = 20;
    let last = performance.now();

    const zoneEl = document.getElementById('hmg-lp-zone')!;
    const cursorEl = document.getElementById('hmg-lp-cursor')!;
    const pinsEl = document.getElementById('hmg-lp-pins')!;
    const noiseEl = document.getElementById('hmg-lp-noise')!;
    const fbEl = document.getElementById('hmg-lp-fb')!;
    zoneEl.style.left = `${zoneLeft}%`;
    zoneEl.style.width = `${zoneW}%`;

    const tryPin = () => {
      if (stopped) return;
      if (pos >= zoneLeft - 2 && pos <= zoneLeft + zoneW + 2) {
        sound.playSwitchClick();
        const badge = document.getElementById(`hmg-pin-${pin}`);
        if (badge) {
          badge.innerHTML = iconLabel('unlock', String(pin + 1), 13);
          badge.classList.add('unlocked');
        }
        pin++;
        pinsEl.textContent = `สลักที่ไขแล้ว: ${pin} / 3`;
        if (pin >= 3) {
          sound.playClueChime();
          fbEl.innerHTML = iconLabel('check', 'แกร๊ก... กลอนประตูหลุดออกอย่างเงียบเชียบ');
          fbEl.style.color = '#a7c4a0';
          finishSuccess(420);
          return;
        }
        fbEl.textContent = 'เข้าล็อก! เหลืออีก ' + (3 - pin) + ' สลัก...';
        fbEl.style.color = '#fde047';
        zoneLeft = 14 + Math.random() * 62;
        zoneEl.style.left = `${zoneLeft}%`;
      } else {
        fails++;
        sound.playDoorCreak();
        noiseEl.textContent = `เสียงดังพลาด: ${fails} / 4`;
        fbEl.textContent = 'แกร่ง!! เข็มขัดสลักดีดกลับ — เบามือหน่อย!';
        fbEl.style.color = '#d97373';
        if (fails >= 4) {
          if (onFail) {
            finishFail(450);
          } else {
            fails = 0;
            pin = Math.max(0, pin - 1);
            const resetBadge = document.getElementById(`hmg-pin-${pin}`);
            if (resetBadge) {
              resetBadge.innerHTML = iconLabel('lock', String(pin + 1), 13);
              resetBadge.classList.remove('unlocked');
            }
            pinsEl.textContent = `สลักที่ไขแล้ว: ${pin} / 3`;
            noiseEl.textContent = `เสียงดังพลาด: 0 / 4`;
            fbEl.textContent = 'สนิมติดขัด! สลักหล่นกลับหนึ่งชั้น ลองใหม่!';
          }
        }
      }
    };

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
      pos += dir * (80 + pin * 24) * dt;
      if (pos >= 96) { pos = 96; dir = -1; }
      else if (pos <= 4) { pos = 4; dir = 1; }
      cursorEl.style.left = `${pos}%`;
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return cleanup;
  }

  // ==================== 2. BREATH HIDE (กลั้นหายใจแอบผี) ====================
  if (kind === 'breath_hide') {
    modalTitle.innerHTML = iconLabel('wind', (opts.title ?? 'กลั้นหายใจซ่อนตัว!').replace(/^[^\u0E00-\u0E7FA-Za-z0-9(\["']+/, '').trim(), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'กด <strong>[Space]</strong> หรือ <strong>แตะค้างที่ปุ่ม</strong> เฉพาะตอนผีเข้ามาใกล้ — ปล่อยมือตอนปลอดภัยเพื่อสูดอากาศ!'}</p>
        <div class="mg-stats">
          <span id="hmg-bh-time">รอดชีวิตใน: 7.5 วิ</span>
          <span id="hmg-bh-oxy">อากาศ: 100%</span>
        </div>
        <div id="hmg-bh-state" class="hmg-danger-banner safe">${iconLabel('wind', 'ยังไม่ได้ยินเสียงใกล้ตัว... หายใจได้')}</div>
        <div class="hmg-oxy-track"><div id="hmg-bh-oxy-fill" class="hmg-oxy-fill"></div></div>
        <button id="hmg-bh-hold" type="button" class="primary-btn mg-action-btn" style="touch-action:none;user-select:none;-webkit-user-select:none">${iconLabel('shield', 'กดค้างเพื่อกลั้นหายใจ! [Space]')}</button>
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
        : iconLabel('shield', 'กดค้างเพื่อกลั้นหายใจ! [Space]');
    };

    holdBtn.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: ac.signal });
    holdBtn.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          holdBtn.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if pointer capture unsupported
        }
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

      // Two fair, clearly telegraphed ghost passes: 1.6-3.3s and 5.1-6.8s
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
          ? iconLabel('eye', 'ผีกำลังหยุดยืนชิดจุดซ่อน! นิ่งไว้...')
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
        ? 'linear-gradient(90deg, #7f1d1d, #b91c1c)'
        : 'linear-gradient(90deg, #9a7438, #e5c17b)';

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

  // ==================== 3. TAPE TUNE (จูนความถี่เทป/เครื่องอัดเสียง) ====================
  if (kind === 'tape_tune') {
    modalTitle.innerHTML = iconLabel('volume', (opts.title ?? 'กู้ไฟล์เสียงที่ถูกทำลาย').replace(/^[^\u0E00-\u0E7FA-Za-z0-9(\["']+/, '').trim(), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'เลื่อนแถบปรับความเร็วเทปให้ตรงโซนสีทองเพื่อขจัดเสียงซ่า (ลากแถบ หรือกด <strong>[A]/[D]</strong>)'}</p>
        <div class="mg-stats">
          <span id="hmg-tt-sync">ความชัดเสียง: 0%</span>
          <span id="hmg-tt-hz">ความเร็วหัวอ่าน: 50</span>
        </div>
        <div class="mg-bar-track">
          <div class="mg-bar-zone" id="hmg-tt-zone"></div>
          <div class="mg-bar-cursor" id="hmg-tt-cursor"></div>
        </div>
        <input id="hmg-tt-slider" type="range" min="0" max="100" value="18" class="hmg-slider" />
        <div id="hmg-tt-fb" class="mg-feedback">หมุนคลื่นหาเสียงที่ถูกบันทึกไว้...</div>
      </div>
    `;

    let target = 62;
    let targetDir = 1;
    let val = 18;
    let sync = 0;
    let last = performance.now();

    const zoneEl = document.getElementById('hmg-tt-zone')!;
    const cursorEl = document.getElementById('hmg-tt-cursor')!;
    const sliderEl = document.getElementById('hmg-tt-slider') as HTMLInputElement;
    const syncEl = document.getElementById('hmg-tt-sync')!;
    const hzEl = document.getElementById('hmg-tt-hz')!;
    const fbEl = document.getElementById('hmg-tt-fb')!;
    zoneEl.style.width = '20%';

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

    const step = (now: number) => {
      if (stopped) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      target += targetDir * 13 * dt;
      if (target >= 78) { target = 78; targetDir = -1; }
      else if (target <= 14) { target = 14; targetDir = 1; }

      zoneEl.style.left = `${target - 10}%`;
      cursorEl.style.left = `${val}%`;
      hzEl.textContent = `ความเร็วหัวอ่าน: ${Math.round(val)}`;

      const inZone = Math.abs(val - target) <= 10;
      if (inZone) {
        sync = Math.min(100, sync + 32 * dt);
        fbEl.innerHTML = iconLabel('volume', 'จับคลื่นเสียงพูดได้แล้ว! เลี้ยงให้ตรงโซนไว้');
        fbEl.style.color = '#a7c4a0';
      } else {
        sync = Math.max(0, sync - 10 * dt);
        fbEl.innerHTML = iconLabel('alert', 'ซ่า... คลื่นเสียงขาดหาย รีบขยับแถบตามโซนสีทอง');
        fbEl.style.color = '#e5c17b';
      }
      syncEl.textContent = `ความชัดเสียง: ${Math.round(sync)}%`;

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

  // ==================== 4. STEALTH SEARCH (คุ้ยค้นหลักฐานเงียบๆ) ====================
  if (kind === 'stealth_search') {
    modalTitle.innerHTML = iconLabel('search', (opts.title ?? 'ค้นหาหลักฐานอย่างเงียบกริบ').replace(/^[^\u0E00-\u0E7FA-Za-z0-9(\["']+/, '').trim(), 17);
    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'กด <strong>ค้าง</strong> เพื่อคุ้ยค้นหลักฐาน — <strong>หยุดมือทันที</strong> เมื่อมีสัญญาณเตือนคนกำลังเดินผ่าน!'}</p>
        <div class="mg-stats">
          <span id="hmg-ss-prog">ความคืบหน้า: 0%</span>
          <span id="hmg-ss-noise">ความระแวง: 0 / 100</span>
        </div>
        <div id="hmg-ss-alert" class="hmg-danger-banner safe">${iconLabel('shield', 'เงียบเชียบ — ลงมือค้นหาได้เลย')}</div>
        <div class="hmg-oxy-track"><div id="hmg-ss-fill" class="hmg-oxy-fill" style="background:#eab308;width:0%"></div></div>
        <button id="hmg-ss-btn" type="button" class="primary-btn mg-action-btn">${iconLabel('search', 'กดค้างเพื่อค้นหาเงียบๆ [Space]')}</button>
      </div>
    `;

    let searching = false;
    let progress = 0;
    let suspicion = 0;
    let elapsed = 0;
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
      elapsed += dt;

      const cycle = elapsed % 4.4;
      const alertOn = cycle >= 2.3 && cycle <= 3.75;
      const warningSoon = cycle >= 1.65 && cycle < 2.3;

      if (alertOn) {
        alertEl.className = 'hmg-danger-banner danger';
        alertEl.innerHTML = iconLabel('eye', 'ระวัง! มีคนหันมามอง / เสียงเคลื่อนไหว — หยุดมือเดี๋ยวนี้');
        if (searching) {
          suspicion = Math.min(100, suspicion + 75 * dt);
        } else {
          suspicion = Math.max(0, suspicion - 12 * dt);
        }
      } else if (warningSoon) {
        alertEl.className = 'hmg-danger-banner warn';
        alertEl.innerHTML = iconLabel('alert', 'ได้ยินเสียงกุกกักใกล้เข้ามา... เตรียมหยุดมือ');
        if (searching) progress = Math.min(100, progress + 27 * dt);
      } else {
        alertEl.className = 'hmg-danger-banner safe';
        alertEl.innerHTML = iconLabel('shield', 'ทางสะดวก — รีบคุ้ยค้นได้เลย');
        if (searching) progress = Math.min(100, progress + 30 * dt);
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

  // ==================== 5. FUSE REPAIR (ต่อวงจรตู้ไฟที่ช็อต) ====================
  if (kind === 'fuse_repair') {
    modalTitle.innerHTML = iconLabel('bolt', (opts.title ?? 'ซ่อมแผงวงจรเครื่องปั่นไฟ').replace(/^[^\u0E00-\u0E7FA-Za-z0-9(\["']+/, '').trim(), 17);
    const colors = [
      { id: 'red', label: 'สายไฟหลัก (แดง)', hex: '#b84a4a' },
      { id: 'blue', label: 'สายนิวทรัล (น้ำเงิน)', hex: '#4a6fa5' },
      { id: 'yellow', label: 'สายควบคุม (เหลือง)', hex: '#c79c42' },
      { id: 'green', label: 'สายดิน (เขียว)', hex: '#4d8c63' },
    ];
    const shuffledRight = [...colors].sort(() => Math.random() - 0.5);

    modalBody.innerHTML = `
      <div class="mg-wrap">
        <p class="mg-desc">${opts.subtitle ?? 'แตะสายไฟฝั่งซ้าย แล้วต่อเข้ากับขั้วสีเดียวกันฝั่งขวาให้ครบทั้ง 4 เส้นเพื่อเปิดไฟสำรอง:'}</p>
        <div class="mg-stats">
          <span id="hmg-fr-count">เชื่อมต่อแล้ว: 0 / 4</span>
          <span id="hmg-fr-err">ไฟช็อต: 0</span>
        </div>
        <div class="hmg-wire-grid">
          <div class="hmg-wire-col">
            ${colors.map((c) => `<button type="button" class="secondary-btn hmg-wire-l" data-wl="${c.id}" style="border-left:5px solid ${c.hex}">${c.label}</button>`).join('')}
          </div>
          <div class="hmg-wire-col">
            ${shuffledRight.map((c) => `<button type="button" class="secondary-btn hmg-wire-r" data-wr="${c.id}" style="border-right:5px solid ${c.hex}">ขั้ว ${c.label}</button>`).join('')}
          </div>
        </div>
        <div id="hmg-fr-fb" class="mg-feedback">เลือกสายไฟฝั่งซ้ายก่อนหนึ่งเส้น</div>
      </div>
    `;

    let selectedLeft: string | null = null;
    let connected = 0;
    let shorts = 0;
    const doneSet = new Set<string>();
    const countEl = document.getElementById('hmg-fr-count')!;
    const errEl = document.getElementById('hmg-fr-err')!;
    const fbEl = document.getElementById('hmg-fr-fb')!;

    modalBody.querySelectorAll<HTMLButtonElement>('.hmg-wire-l').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.wl!;
        if (doneSet.has(id)) return;
        sound.playUIClick();
        selectedLeft = id;
        modalBody.querySelectorAll('.hmg-wire-l').forEach((x) => x.classList.remove('selected'));
        btn.classList.add('selected');
        fbEl.textContent = 'แตะขั้วสีเดียวกันฝั่งขวาเพื่อเชื่อมสาย!';
        fbEl.style.color = '#fde047';
      }, { signal: ac.signal });
    });

    modalBody.querySelectorAll<HTMLButtonElement>('.hmg-wire-r').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = btn.dataset.wr!;
        if (doneSet.has(rid) || !selectedLeft) return;
        if (selectedLeft === rid) {
          sound.playSwitchClick();
          doneSet.add(rid);
          connected++;
          modalBody.querySelector(`.hmg-wire-l[data-wl="${rid}"]`)?.classList.add('connected');
          btn.classList.add('connected');
          selectedLeft = null;
          countEl.textContent = `เชื่อมต่อแล้ว: ${connected} / 4`;
          fbEl.innerHTML = iconLabel('bolt', 'ต่อติดเรียบร้อย');
          fbEl.style.color = '#a7c4a0';
          if (connected >= 4) {
            sound.playClueChime();
            fbEl.innerHTML = iconLabel('check', 'วงจรจ่ายไฟกลับมาทำงานเต็มระบบแล้ว!');
            finishSuccess(420);
          }
        } else {
          shorts++;
          sound.playScare();
          selectedLeft = null;
          modalBody.querySelectorAll('.hmg-wire-l').forEach((x) => x.classList.remove('selected'));
          errEl.textContent = `ไฟช็อต: ${shorts}`;
          fbEl.innerHTML = iconLabel('alert', 'ต่อผิดขั้ว! ไฟช็อตกระตุก');
          fbEl.style.color = '#d97373';
        }
      }, { signal: ac.signal });
    });

    return cleanup;
  }

  // ==================== 6. INCENSE RITUAL (จุดธูปตั้งจิต / ปัดเป่าอาคม) ====================
  modalTitle.innerHTML = iconLabel('flame', (opts.title ?? 'พิธีตั้งจิตจุดธูปสะกดอาคม').replace(/^[^\u0E00-\u0E7FA-Za-z0-9(\["']+/, '').trim(), 17);
  modalBody.innerHTML = `
    <div class="mg-wrap">
      <p class="mg-desc">${opts.subtitle ?? 'ท่ามกลางลมกรรโชก กด <strong>[Space]</strong> หรือแตะปุ่มตอนเปลวเทียนนิ่งตรงกลางแถบสีทอง เพื่อปักธูปศักดิ์สิทธิ์ให้ครบ 3 ดอก!'}</p>
      <div class="mg-stats">
        <span id="hmg-ir-lit">ปักธูปแล้ว: 0 / 3 ดอก</span>
        <span id="hmg-ir-wind">แรงลม: สงบ</span>
      </div>
      <div class="hmg-pin-row">
        <span class="hmg-pin" id="hmg-inc-0">${iconLabel('flame', 'ดอก 1', 13)}</span>
        <span class="hmg-pin" id="hmg-inc-1">${iconLabel('flame', 'ดอก 2', 13)}</span>
        <span class="hmg-pin" id="hmg-inc-2">${iconLabel('flame', 'ดอก 3', 13)}</span>
      </div>
      <div class="mg-bar-track">
        <div class="mg-bar-zone" id="hmg-ir-zone"></div>
        <div class="mg-bar-cursor" id="hmg-ir-cursor"></div>
      </div>
      <div id="hmg-ir-fb" class="mg-feedback">ประคองจิตให้นิ่ง... รอจังหวะไฟเทียนนิ่งตรงกลาง</div>
      <button id="hmg-ir-btn" type="button" class="primary-btn mg-action-btn">${iconLabel('flame', 'จุดและปักธูป! [Space]')}</button>
    </div>
  `;

  let lit = 0;
  let pos = 18;
  let dir = 1;
  let zoneLeft = 39;
  const zoneW = 22;
  let last = performance.now();

  const zoneEl = document.getElementById('hmg-ir-zone')!;
  const cursorEl = document.getElementById('hmg-ir-cursor')!;
  const litEl = document.getElementById('hmg-ir-lit')!;
  const windEl = document.getElementById('hmg-ir-wind')!;
  const fbEl = document.getElementById('hmg-ir-fb')!;
  zoneEl.style.left = `${zoneLeft}%`;
  zoneEl.style.width = `${zoneW}%`;

  const plantIncense = () => {
    if (stopped) return;
    if (pos >= zoneLeft - 2 && pos <= zoneLeft + zoneW + 2) {
      sound.playTempleBell();
      const b = document.getElementById(`hmg-inc-${lit}`);
      if (b) {
        b.innerHTML = iconLabel('check', `ติดแล้ว ${lit + 1}`, 13);
        b.classList.add('unlocked');
      }
      lit++;
      litEl.textContent = `ปักธูปแล้ว: ${lit} / 3 ดอก`;
      if (lit >= 3) {
        sound.playClueChime();
        fbEl.innerHTML = iconLabel('check', 'ควันธูปลอยนิ่งเป็นเส้นตรง อาคมมืดเริ่มเสื่อมสลาย!');
        fbEl.style.color = '#a7c4a0';
        finishSuccess(450);
        return;
      }
      zoneLeft = 22 + Math.random() * 52;
      zoneEl.style.left = `${zoneLeft}%`;
      fbEl.textContent = 'ติดไฟแล้ว! ตั้งสมาธิกับดอกต่อไป!';
      fbEl.style.color = '#fde047';
    } else {
      sound.playDoorCreak();
      fbEl.innerHTML = iconLabel('wind', 'ลมพัดเปลวเทียนวูบ! กดให้ตรงจุดทอง');
      fbEl.style.color = '#d97373';
    }
  };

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
    const gust = Math.sin(now * 0.004) > 0.55;
    windEl.innerHTML = gust ? iconLabel('wind', 'แรงลม: กระโชกแรง', 13) : 'แรงลม: สงบ';
    pos += dir * (74 + lit * 22 + (gust ? 36 : 0)) * dt;
    if (pos >= 96) { pos = 96; dir = -1; }
    else if (pos <= 4) { pos = 4; dir = 1; }
    cursorEl.style.left = `${pos}%`;
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
  return cleanup;
}
