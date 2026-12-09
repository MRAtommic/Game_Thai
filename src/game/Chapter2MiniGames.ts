import { SoundEngine } from '../audio/SoundEngine';
import { iconLabel } from '../ui/HudIcons';

export interface Ch2MiniGameHost {
  sound: SoundEngine;
  modalBody: HTMLElement;
  isModalOpen: () => boolean;
  openModal: (title: string, html: string) => void;
  closeModal: () => void;
  setCleanup: (fn: () => void) => void;
}

export function launchIsaanFishingMiniGame(
  host: Ch2MiniGameHost,
  onCaught: (perfect: boolean) => void
): void {
  host.sound.playUIClick();
  host.openModal(
    'ท่าน้ำหนองน้ำบ้านทุ่ง — ตกปลาช่อนไปฝากแม่คำ',
    `
    <p class="modal-lead">ลุงชาวบ้านบนท่าน้ำชวนหนุ่มลองเหวี่ยงเบ็ดตกปลาช่อนตัวโตกลับไปให้แม่ทำต้มยำมื้อเย็น กดวัดเบ็ดตอนทุ่นเลื่อนตรงเงาปลา:</p>
    <div class="hmg-canvas-frame modal-canvas-gap">
      <canvas id="fish-canvas" class="hmg-canvas" width="380" height="128"></canvas>
    </div>
    <button id="btn-pull-fish" class="primary-btn modal-btn-full">${iconLabel('hook', 'วัดเบ็ด / ดึงแหจับปลา!')}</button>
    `
  );
  const canvas = document.getElementById('fish-canvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  let pos = 12;
  let dir = 1;
  let lastT = performance.now();
  let rafFish = 0;
  const stepFish = (now: number) => {
    if (!host.isModalOpen()) return;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    pos += dir * 130 * dt;
    if (pos >= 92) {
      pos = 92;
      dir = -1;
    } else if (pos <= 8) {
      pos = 8;
      dir = 1;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    pg.addColorStop(0, '#101815');
    pg.addColorStop(1, '#080c0b');
    ctx.fillStyle = pg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(141, 168, 137, 0.16)';
    ctx.fillRect(142, 18, 96, 92);

    ctx.fillStyle = '#2f4538';
    ctx.beginPath();
    ctx.ellipse(190, 84, 34, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const bx = (pos / 100) * canvas.width;
    ctx.strokeStyle = '#9e8f77';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, 54);
    ctx.stroke();
    ctx.fillStyle = '#b84a4a';
    ctx.beginPath();
    ctx.arc(bx, 56, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dcd2be';
    ctx.beginPath();
    ctx.arc(bx, 52, 4, 0, Math.PI * 2);
    ctx.fill();
    rafFish = requestAnimationFrame(stepFish);
  };
  rafFish = requestAnimationFrame(stepFish);
  const triggerFish = () => {
    cancelAnimationFrame(rafFish);
    window.removeEventListener('keydown', onKey);
    host.sound.playPickup();
    host.closeModal();
    onCaught(pos >= 34 && pos <= 64);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      triggerFish();
    }
  };
  window.addEventListener('keydown', onKey);
  host.setCleanup(() => {
    cancelAnimationFrame(rafFish);
    window.removeEventListener('keydown', onKey);
  });
  canvas.addEventListener('pointerdown', triggerFish);
  document.getElementById('btn-pull-fish')?.addEventListener('click', triggerFish);
}

export function openJeTanStoreModal(
  host: Ch2MiniGameHost,
  baht: number,
  onBuy: (itemId: string, price: number) => void
): void {
  host.sound.playUIClick();
  host.openModal(
    `ร้านชำเจ๊แตน & ตู้บุญเติม (เงินติดตัว: ${baht} ฿)`,
    `
    <p class="modal-lead">เจ๊แตนยิ้มต้อนรับหน้าร้าน: "เอาหยังล่ะหนุ่ม? มีทั้งถ่านไฟฉายตรากบ ยาดมสมุนไพร และน้ำแดงเย็นๆ!"</p>
    <div class="modal-stack">
      <button class="primary-btn" data-buy="battery_cell" data-price="30">${iconLabel('battery', 'ถ่านไฟฉายตรากบ (30 ฿) — ฟื้นแบตไฟฉาย +85%')}</button>
      <button class="secondary-btn" data-buy="inhaler" data-price="25">${iconLabel('wind', 'ยาดมสมุนไพร (25 ฿) — เรียกสติ +35%')}</button>
      <button class="secondary-btn" data-buy="red_soda" data-price="20">${iconLabel('water', 'น้ำแดงเย็น (20 ฿) — ฟื้นสติ +30% &amp; กำลังวิ่งเต็ม 100%')}</button>
    </div>
    <p class="modal-muted">ทิป: จับปลาช่อนหนองน้ำมาขายป้าบัวที่ตลาดได้ตัวละ +60 ฿ หรือชาร์จแบตไฟฉายฟรีตอนนอนบนเรือน</p>
    `
  );
  host.modalBody.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onBuy(btn.dataset.buy!, Number(btn.dataset.price));
    });
  });
}

export function openSongthaewTransitModal(
  host: Ch2MiniGameHost,
  onTravel: (destX: number) => void
): void {
  host.sound.playVehicleHorn();
  host.openModal(
    'ขึ้นรถสองแถวสายบ้านทุ่ง (เดินทางข้ามหมู่บ้าน)',
    `
    <p class="modal-lead">เลือกป้ายปลายทางที่ต้องการลง (ฟรีสำหรับคนในหมู่บ้าน!):</p>
    <div class="modal-stack">
      <button class="secondary-btn" data-bus="-82">${iconLabel('compass', 'ท่ารถปากหมู่บ้าน &amp; ศาลเจ้าแม่ตะเคียน (-82 ม.)')}</button>
      <button class="secondary-btn" data-bus="-24.5">${iconLabel('coin', 'หน้าตลาดใหญ่บ้านทุ่ง — ส้มตำ เขียงหมู สมุนไพร (-24 ม.)')}</button>
      <button class="secondary-btn" data-bus="0">${iconLabel('home', 'หน้าบ้านไม้ยกสูงของหนุ่ม (0 ม.)')}</button>
      <button class="secondary-btn" data-bus="26.5">${iconLabel('flame', 'หน้าซุ้มประตูวัดป่า &amp; วงสายสิญจน์ (+26 ม.)')}</button>
      <button class="secondary-btn" data-bus="61.4">${iconLabel('sun', 'ป้ายรถวัดป่า &amp; ลานงานวัดชิงช้าสวรรค์ (+61 ม.)')}</button>
    </div>
    `
  );
  host.modalBody.querySelectorAll<HTMLButtonElement>('[data-bus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onTravel(Number(btn.dataset.bus));
    });
  });
}

export function openCh2HuntVictoryModal(
  host: Ch2MiniGameHost,
  sanity: number,
  ammoLeft: number,
  onReplay: () => void,
  onExitMenu: () => void
): void {
  host.openModal(
    'ล่ากระสือสำเร็จครบ 5 ระลอก',
    `
    <div class="rules-list modal-center-lead">
      <p class="modal-ending-sub">คุณใช้ปืนลูกซองปราบฝูงผีกระสือกลางทุ่งอีสานจนสิ้นซาก!</p>
      <p>สติคงเหลือ: <strong>${Math.round(sanity)}%</strong> • กระสุนคงเหลือ: <strong>${ammoLeft} นัด</strong></p>
      <div class="modal-actions modal-actions-center">
        <button type="button" id="hunt-replay-btn" class="menu-start-btn">ล่าอีกรอบ</button>
        <button type="button" id="hunt-exit-btn" class="menu-link-btn">กลับหน้าหลัก</button>
      </div>
    </div>
    `
  );
  document.getElementById('hunt-replay-btn')?.addEventListener('click', () => {
    host.closeModal();
    onReplay();
  });
  document.getElementById('hunt-exit-btn')?.addEventListener('click', () => {
    host.closeModal();
    onExitMenu();
  });
}
