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
  if (rec.suspicion >= 3) return `⚠️ น่าสงสัย (${rec.suspicion})`;
  if (rec.suspicion > 0) return `🔍 มีพิรุธ (${rec.suspicion})`;
  if (rec.trust >= 3) return `🤝 ไว้ใจ (+${rec.trust})`;
  if (rec.trust <= -2) return `💢 ระแวง (${rec.trust})`;
  return 'ปกติ';
}
