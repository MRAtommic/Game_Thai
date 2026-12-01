export function showSharedToast(container: HTMLElement, msg: string, horror = false, durationMs = 4000): void {
  const el = document.createElement('div');
  el.className = `toast ${horror ? 'horror' : ''}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), durationMs);
}

export function formatClock24(gameMinutes: number): string {
  const m = Math.floor(gameMinutes) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
