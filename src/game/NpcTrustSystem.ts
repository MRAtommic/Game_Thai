export type ChapterRelationId = 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'ch5' | 'ch6';

export interface NpcRelationRecord {
  trust: number; // -10 .. +10
  suspicion: number; // 0 .. +10
  notes: string[];
}

export type TrustTier = 'hostile' | 'wary' | 'neutral' | 'trusted';

export const NPC_RELATIONS_KEY = 'reuan_chan_npc_relations_v1';

type RelationsStore = Record<string, Record<string, NpcRelationRecord>>;

let memoryStore: RelationsStore = {};

function loadStore(): RelationsStore {
  if (typeof localStorage === 'undefined') return memoryStore;
  try {
    const raw = localStorage.getItem(NPC_RELATIONS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as RelationsStore;
  } catch {
    return {};
  }
}

function saveStore(store: RelationsStore): void {
  memoryStore = store;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(NPC_RELATIONS_KEY, JSON.stringify(store));
    } catch {}
  }
}

export function clampTrust(val: number): number {
  return Math.max(-10, Math.min(10, Math.round(val)));
}

export function clampSuspicion(val: number): number {
  return Math.max(0, Math.min(10, Math.round(val)));
}

export function getTrustTier(trust: number): TrustTier {
  if (trust >= 3) return 'trusted';
  if (trust <= -3) return 'hostile';
  if (trust < 0) return 'wary';
  return 'neutral';
}

export function getNpcRelation(chapterId: ChapterRelationId, npcId: string): NpcRelationRecord {
  const store = loadStore();
  const rec = store[chapterId]?.[npcId];
  if (!rec) return { trust: 0, suspicion: 0, notes: [] };
  return {
    trust: clampTrust(rec.trust ?? 0),
    suspicion: clampSuspicion(rec.suspicion ?? 0),
    notes: Array.isArray(rec.notes) ? [...rec.notes] : [],
  };
}

export function adjustNpcRelation(
  chapterId: ChapterRelationId,
  npcId: string,
  delta: { trustDelta?: number; suspicionDelta?: number; note?: string }
): NpcRelationRecord {
  const store = loadStore();
  if (!store[chapterId]) store[chapterId] = {};
  const prev = store[chapterId][npcId] ?? { trust: 0, suspicion: 0, notes: [] };
  const notes = Array.isArray(prev.notes) ? [...prev.notes] : [];
  if (delta.note && !notes.includes(delta.note)) {
    notes.push(delta.note);
  }
  const updated: NpcRelationRecord = {
    trust: clampTrust((prev.trust ?? 0) + (delta.trustDelta ?? 0)),
    suspicion: clampSuspicion((prev.suspicion ?? 0) + (delta.suspicionDelta ?? 0)),
    notes: notes.slice(-8),
  };
  store[chapterId][npcId] = updated;
  saveStore(store);
  return updated;
}

export function resetChapterRelations(chapterId: ChapterRelationId): void {
  const store = loadStore();
  delete store[chapterId];
  saveStore(store);
}

export function formatRelationBadge(rec: NpcRelationRecord): string {
  if (rec.suspicion >= 3) return `น่าสงสัย (${rec.suspicion})`;
  if (rec.suspicion > 0) return `มีพิรุธ (${rec.suspicion})`;
  if (rec.trust >= 3) return `ไว้ใจ (+${rec.trust})`;
  if (rec.trust <= -2) return `ระแวง (${rec.trust})`;
  return 'ปกติ';
}

export interface ChapterRelationSummary {
  totalTrust: number;
  maxSuspicion: number;
  trustedCount: number;
  notesCount: number;
}

export function getChapterRelationSummary(chapterId: ChapterRelationId): ChapterRelationSummary {
  const store = loadStore();
  const chapter = store[chapterId] ?? {};
  let totalTrust = 0;
  let maxSuspicion = 0;
  let trustedCount = 0;
  let notesCount = 0;
  for (const rec of Object.values(chapter)) {
    totalTrust += rec.trust ?? 0;
    maxSuspicion = Math.max(maxSuspicion, rec.suspicion ?? 0);
    if ((rec.trust ?? 0) >= 2) trustedCount++;
    notesCount += Array.isArray(rec.notes) ? rec.notes.length : 0;
  }
  return { totalTrust, maxSuspicion, trustedCount, notesCount };
}

export interface ChapterRankResult {
  grade: 'S' | 'A' | 'B' | 'C';
  score: number;
  label: string;
  color: string;
  summaryHtml: string;
}

export function evaluateChapterRank(input: {
  chapterId: ChapterRelationId;
  endingType: 'true' | 'normal' | 'bad';
  cluesFound: number;
  totalClues: number;
  sanity: number;
  correctAccusation?: boolean;
}): ChapterRankResult {
  const rel = getChapterRelationSummary(input.chapterId);
  const clueRatio = input.totalClues > 0 ? Math.min(1, input.cluesFound / input.totalClues) : 1;
  let score = Math.round(clueRatio * 40 + Math.max(0, Math.min(100, input.sanity)) * 0.2);
  if (input.endingType === 'true') score += 30;
  else if (input.endingType === 'normal') score += 16;
  score += Math.min(10, Math.max(0, rel.totalTrust * 2 + rel.maxSuspicion));
  if (input.correctAccusation) score += 10;
  score = Math.max(0, Math.min(100, score));

  const grade: 'S' | 'A' | 'B' | 'C' =
    input.endingType === 'bad' ? 'C' : score >= 85 ? 'S' : score >= 65 ? 'A' : score >= 45 ? 'B' : 'C';
  const labelMap: Record<'S' | 'A' | 'B' | 'C', string> = {
    S: 'ระดับ S — ยอดนักสืบ & ผู้รอดชีวิตสมบูรณ์แบบ',
    A: 'ระดับ A — สืบค้นครบถ้วนและคุมสติได้ดีเยี่ยม',
    B: 'ระดับ B — รอดชีวิตแต่อาจยังมีเงื่อนงำตกหล่น',
    C: 'ระดับ C — พ่ายแพ้ต่ออาถรรพ์หรือหลักฐานยังไม่ครบ',
  };
  const colorMap: Record<'S' | 'A' | 'B' | 'C', string> = {
    S: '#facc15',
    A: '#4ade80',
    B: '#38bdf8',
    C: '#f87171',
  };
  const summaryHtml = `<div style="margin-top:10px;padding:10px 12px;border:1px solid ${colorMap[grade]}55;background:rgba(255,255,255,0.04);border-radius:6px;text-align:left;font-size:0.86rem;">
    <div style="color:${colorMap[grade]};font-weight:700;font-size:0.98rem;">★ ผลการประเมิน: ${labelMap[grade]} (${score}/100)</div>
    <div style="margin-top:4px;color:#cbd5e1;">เบาะแส: <strong>${input.cluesFound}/${input.totalClues}</strong> • สติคงเหลือ: <strong>${Math.round(input.sanity)}%</strong> • สายสัมพันธ์/จับพิรุธ NPC: <strong>+${rel.totalTrust} ไว้ใจ / ${rel.maxSuspicion} พิรุธ</strong></div>
  </div>`;
  return { grade, score, label: labelMap[grade], color: colorMap[grade], summaryHtml };
}
