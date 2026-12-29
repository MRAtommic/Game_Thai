import { SoundEngine } from '../audio/SoundEngine';
import { iconLabel } from '../ui/HudIcons';

export interface Ch1MiniGameHost {
  sound: SoundEngine;
  modalBody: HTMLElement;
  isModalOpen: () => boolean;
  openModal: (title: string, html: string) => void;
  closeModal: () => void;
  setCleanup: (fn: () => void) => void;
  showToast: (msg: string, horror?: boolean) => void;
}

export function launchCanalLockboxMiniGame(host: Ch1MiniGameHost, onSuccess: () => void): void {
  host.sound.playUIClick();
  host.openModal(
    'สะพานข้ามคลองซอย 9 — งมกล่องหลักฐานใต้น้ำ',
    `
    <p class="modal-lead">ไฟฉายส่องเห็นแสงสะท้อนโลหะใต้กอบัวริมคลอง กดจับจังหวะตอนตะขอเลื่อนตรงแนวกล่องเหล็กใต้น้ำ:</p>
    <div class="hmg-canvas-frame modal-canvas-gap">
      <canvas id="canal-canvas" class="hmg-canvas" width="380" height="132"></canvas>
    </div>
    <button id="btn-hook-canal" class="primary-btn modal-btn-full">${iconLabel('hook', 'ดึงเชือกเกี่ยวกล่องใต้น้ำ!')}</button>
    `
  );
  const canvas = document.getElementById('canal-canvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  let pos = 12;
  let dir = 1;
  let lastT = performance.now();
  let rafCanal = 0;

  const stepCanal = (now: number) => {
    if (!host.isModalOpen()) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    pos += dir * 135 * dt;
    if (pos >= 92) {
      pos = 92;
      dir = -1;
    } else if (pos <= 8) {
      pos = 8;
      dir = 1;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const wg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    wg.addColorStop(0, '#0c1318');
    wg.addColorStop(1, '#05080a');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(159, 180, 199, 0.2)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(0, 26 + r * 28);
      ctx.quadraticCurveTo(190, 20 + r * 28 + Math.sin(now * 0.004 + r) * 5, 380, 26 + r * 28);
      ctx.stroke();
    }
    ctx.fillStyle = '#3b352c';
    ctx.strokeStyle = '#d0a65e';
    ctx.lineWidth = 2;
    ctx.fillRect(156, 86, 68, 30);
    ctx.strokeRect(156, 86, 68, 30);

    const hx = (pos / 100) * canvas.width;
    ctx.strokeStyle = '#9e8f77';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hx, 0);
    ctx.lineTo(hx, 74);
    ctx.stroke();
    ctx.strokeStyle = '#dcd2be';
    ctx.beginPath();
    ctx.arc(hx, 82, 9, 0, Math.PI * 1.15);
    ctx.stroke();
    rafCanal = requestAnimationFrame(stepCanal);
  };
  rafCanal = requestAnimationFrame(stepCanal);
  let resolved = false;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        triggerHook();
      }
    };
    window.addEventListener('keydown', onKey);
    host.setCleanup(() => {
      resolved = true;
      cancelAnimationFrame(rafCanal);
      window.removeEventListener('keydown', onKey);
    });

    const triggerHook = () => {
      if (resolved) return;
      if (pos < 38 || pos > 62) {
        host.sound.playSwitchClick();
        host.showToast('เกี่ยวพลาด! โดนแต่กอผักตบชวา ลองกดให้ตรงแนวกล่องเหล็กอีกที', true);
        return;
      }
      resolved = true;
      cancelAnimationFrame(rafCanal);
      window.removeEventListener('keydown', onKey);
      host.closeModal();
      onSuccess();
    };
    canvas.addEventListener('pointerdown', triggerHook);
    document.getElementById('btn-hook-canal')?.addEventListener('click', triggerHook);
}

export function launchDormBasketballMiniGame(host: Ch1MiniGameHost, onShotResult: (scored: boolean) => void): void {
  host.sound.playUIClick();
  host.openModal(
    'สนามสตรีทบาสหลังหอ — มินิเกมชู้ตบาสคลายเครียด',
    `
    <p class="modal-lead">รุ่นพี่และพนักงานที่สนามชวนชู้ตบาสคลายความหลอน! กด [Space] หรือแตะชู้ตให้ตรงจุดสีทองกลางห่วง:</p>
    <div class="mg-bar-track modal-canvas-gap">
      <div class="mg-bar-zone mg-bar-zone-bball"></div>
      <div id="bball-cursor" class="mg-bar-cursor mg-cursor-start"></div>
    </div>
    <button id="btn-shoot-ball" class="primary-btn modal-btn-full">${iconLabel('shotgun', 'ปล่อยบอลชู้ตลงห่วง!')}</button>
    `
  );
  const cur = document.getElementById('bball-cursor')!;
  let pos = 0;
  let dir = 1;
  let lastT = performance.now();
  let rafBball = 0;
  const stepBall = (now: number) => {
    if (!host.isModalOpen()) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    pos += dir * 125 * dt;
    if (pos >= 94) {
      pos = 94;
      dir = -1;
    } else if (pos <= 4) {
      pos = 4;
      dir = 1;
    }
    cur.style.left = `${pos}%`;
    rafBball = requestAnimationFrame(stepBall);
  };
  rafBball = requestAnimationFrame(stepBall);
  let resolved = false;
  const triggerShoot = () => {
    if (resolved) return;
    resolved = true;
    cancelAnimationFrame(rafBball);
    window.removeEventListener('keydown', onKey);
    host.closeModal();
    onShotResult(pos >= 34 && pos <= 65);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      triggerShoot();
    }
  };
  window.addEventListener('keydown', onKey);
  host.setCleanup(() => {
    resolved = true;
    cancelAnimationFrame(rafBball);
    window.removeEventListener('keydown', onKey);
  });
  document.getElementById('btn-shoot-ball')?.addEventListener('click', triggerShoot);
}

export function launchKeypadModal(
  host: Ch1MiniGameHost,
  title: string,
  subtitle: string,
  answer: string,
  onSuccess: () => void
): void {
  let code = '';
  let resolved = false;
  host.openModal(
    title,
    `
    <p class="modal-muted modal-lead modal-center-lead">${subtitle}</p>
    <div class="keypad-display" id="kp-disp">---</div>
    <div class="keypad-grid">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'ตกลง']
        .map((k) => `<button type="button" class="keypad-btn" data-kp="${k}">${k}</button>`)
        .join('')}
    </div>
    `
  );
  const disp = document.getElementById('kp-disp');
  const maxLen = Math.max(3, answer.length);

  const updateDisp = () => {
    if (disp) disp.textContent = code.padEnd(maxLen, '-');
  };
  updateDisp();

  const handleKeyInput = (val: string) => {
    if (resolved || !host.isModalOpen()) return;
    host.sound.playSwitchClick();
    if (val === 'C') {
      code = '';
    } else if (val === 'BACK') {
      code = code.slice(0, -1);
    } else if (val === 'ตกลง') {
      if (code === answer) {
        resolved = true;
        cleanup();
        host.closeModal();
        try {
          onSuccess();
        } catch (err) {
          console.error('Keypad onSuccess failed:', err);
        }
        return;
      }
      host.showToast('รหัสไม่ถูกต้อง!', true);
      code = '';
    } else if (code.length < maxLen) {
      code += val;
    }
    updateDisp();
  };

  const onKey = (e: KeyboardEvent) => {
    if (resolved || !host.isModalOpen()) return;
    const digitMatch = /^Digit([0-9])$/.exec(e.code) ?? /^Numpad([0-9])$/.exec(e.code);
    if (digitMatch) {
      e.preventDefault();
      e.stopPropagation();
      handleKeyInput(digitMatch[1]);
    } else if (e.code === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      handleKeyInput('BACK');
    } else if (e.code === 'KeyC') {
      e.preventDefault();
      e.stopPropagation();
      handleKeyInput('C');
    } else if (e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleKeyInput('ตกลง');
    }
  };

  const cleanup = () => {
    window.removeEventListener('keydown', onKey);
  };
  window.addEventListener('keydown', onKey);
  host.setCleanup(() => {
    resolved = true;
    cleanup();
  });

  host.modalBody.querySelectorAll<HTMLButtonElement>('[data-kp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.blur();
      handleKeyInput(btn.dataset.kp ?? '');
    });
  });
}

export function openWinMotoModal(host: Ch1MiniGameHost, onTravel: (destX: number) => void): void {
  host.openModal(
    'วินมอเตอร์ไซค์ซอย 9 — พี่เบิร์ด',
    `
    <p class="modal-lead">พี่เบิร์ด: "ดึกแล้วเดินไกลเดี๋ยวเมื่อย! เลือกจุดที่จะให้พี่ไปส่งได้เลย ฟรีสำหรับลูกบ้านเรือนจันทร์:"</p>
    <div class="modal-stack">
      <button class="secondary-btn" data-win="-118.5">${iconLabel('compass', 'สะพานข้ามคลองซอย 9 (-118 ม.)')}</button>
      <button class="secondary-btn" data-win="-104.5">${iconLabel('shield', 'ป้อมตำรวจชุมชนซอย 9 (-104 ม.)')}</button>
      <button class="secondary-btn" data-win="-72.5">${iconLabel('flame', 'ร้านอาหารอีสาน แซ่บซอย 9 (-72 ม.)')}</button>
      <button class="secondary-btn" data-win="-51.5">${iconLabel('home', 'หน้าเซเว่น 24-Seven (-51 ม.)')}</button>
      <button class="secondary-btn" data-win="-11.2">${iconLabel('key', 'ป้อมยามหน้าหอพักเรือนจันทร์ (-11 ม.)')}</button>
      <button class="secondary-btn" data-win="27.5">${iconLabel('water', 'ร้านซักรีด 24 ชม. & สนามบาส (+27 ม.)')}</button>
    </div>
    `
  );
  host.modalBody.querySelectorAll<HTMLButtonElement>('[data-win]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onTravel(Number(btn.dataset.win));
    });
  });
}

export function openSevenSnacksModal(
  host: Ch1MiniGameHost,
  hasItem: (itemId: string) => boolean,
  onAddItem: (itemId: string) => void
): void {
  host.sound.playUIClick();
  host.openModal(
    'ตู้แช่ & ชั้นวางของ 24-Seven',
    `
    <p class="modal-lead">เลือกหยิบเสบียง น้ำดื่ม และของไหว้ติดกระเป๋าไว้ได้เลย</p>
    <div class="modal-grid-2">
      <button class="secondary-btn" id="buy-snack">ขนมปัง & ไส้กรอก (+20 สติ)</button>
      <button class="secondary-btn" id="buy-water">น้ำดื่มเย็น (+15 สติ)</button>
      <button class="secondary-btn" id="buy-soda-drink">น้ำอัดลมซ่า (+25 สติ)</button>
      <button class="secondary-btn" id="buy-coffee">กาแฟกระป๋อง (ฝากลุงยาม)</button>
      <button class="secondary-btn" id="buy-inhaler">ยาดมสมุนไพร (+35 สติ)</button>
      <button class="secondary-btn" id="buy-soda">ชุดธูป & น้ำแดง (ศาลพระภูมิ)</button>
    </div>
    `
  );
  const items: Array<[string, string, string]> = [
    ['buy-snack', 'snack_bread', 'คุณมีขนมปัง & ไส้กรอกแล้ว'],
    ['buy-water', 'drinking_water', 'คุณมีน้ำดื่มเย็นอยู่ในกระเป๋าแล้ว'],
    ['buy-soda-drink', 'soda_can', 'คุณมีน้ำอัดลมอยู่ในกระเป๋าแล้ว'],
    ['buy-coffee', 'canned_coffee', 'คุณมีกาแฟกระป๋องอยู่ในกระเป๋าแล้ว'],
    ['buy-inhaler', 'inhaler', 'คุณมียาดมอยู่ในกระเป๋าแล้ว'],
    ['buy-soda', 'incense_soda', 'คุณมีชุดธูป & น้ำแดงอยู่ในกระเป๋าแล้ว'],
  ];
  for (const [btnId, itemId, alreadyMsg] of items) {
    document.getElementById(btnId)?.addEventListener('click', () => {
      if (hasItem(itemId)) host.showToast(alreadyMsg);
      else onAddItem(itemId);
    });
  }
}
