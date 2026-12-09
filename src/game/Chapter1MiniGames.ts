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
  host.setCleanup(() => cancelAnimationFrame(rafCanal));

  document.getElementById('btn-hook-canal')?.addEventListener('click', () => {
    if (pos < 38 || pos > 62) {
      host.sound.playSwitchClick();
      host.showToast('เกี่ยวพลาด! โดนแต่กอผักตบชวา ลองกดให้ตรงแนวกล่องเหล็กอีกที', true);
      return;
    }
    cancelAnimationFrame(rafCanal);
    host.closeModal();
    onSuccess();
  });
}

export function launchDormBasketballMiniGame(host: Ch1MiniGameHost, onShotResult: (scored: boolean) => void): void {
  host.sound.playUIClick();
  host.openModal(
    'สนามสตรีทบาสหลังหอ — มินิเกมชู้ตบาสคลายเครียด',
    `
    <p class="modal-lead">รุ่นพี่และพนักงานที่สนามชวนชู้ตบาสคลายความหลอน! กดชู้ตให้ตรงจุดสีทองกลางห่วง:</p>
    <div class="mg-bar-track modal-canvas-gap">
      <div class="mg-bar-zone" style="left:37%;width:26%"></div>
      <div id="bball-cursor" class="mg-bar-cursor" style="left:0%"></div>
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
  host.setCleanup(() => cancelAnimationFrame(rafBball));

  document.getElementById('btn-shoot-ball')?.addEventListener('click', () => {
    cancelAnimationFrame(rafBball);
    host.closeModal();
    onShotResult(pos >= 34 && pos <= 65);
  });
}

export function launchKeypadModal(
  host: Ch1MiniGameHost,
  title: string,
  subtitle: string,
  answer: string,
  onSuccess: () => void
): void {
  let code = '';
  host.openModal(
    title,
    `
    <p class="modal-muted modal-lead" style="text-align:center">${subtitle}</p>
    <div class="keypad-display" id="kp-disp">---</div>
    <div class="keypad-grid">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'ตกลง']
        .map((k) => `<button class="keypad-btn" data-kp="${k}">${k}</button>`)
        .join('')}
    </div>
    `
  );
  const disp = document.getElementById('kp-disp')!;
  host.modalBody.querySelectorAll('[data-kp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      host.sound.playSwitchClick();
      const val = (btn as HTMLElement).dataset.kp!;
      if (val === 'C') {
        code = '';
      } else if (val === 'ตกลง') {
        if (code === answer) {
          host.closeModal();
          onSuccess();
          return;
        }
        host.showToast('รหัสไม่ถูกต้อง!', true);
        code = '';
      } else if (code.length < 3) {
        code += val;
      }
      disp.textContent = code.padEnd(3, '-');
    });
  });
}
