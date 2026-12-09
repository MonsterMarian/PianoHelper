// Rozdeleni not mezi ruce. Teorie: teorie/03-ruce.md
import { onsetGroups } from './music';
import type { HandKey, Note } from './types';

export const MAX_SPAN = 12;   // pohodlny rozsah jedne ruky (oktava)
const MAX_NOTES = 5;

const spanOf = (ps: number[]) => (ps.length ? Math.max(...ps) - Math.min(...ps) : 0);

/**
 * Noty bez ruky (h = '') rozdeli na levou/pravou.
 * Kazda ruka ma "teziste", ktere sleduje jeji posledni noty; akord se rozdeli
 * v miste, ktere minimalizuje vzdalenost od tezist a nepretahne rozpeti ruky.
 */
export function splitHands(notes: Note[]): Note[] {
  if (notes.every((n) => n.h)) return notes;
  let cL = 48, cR = 67;
  for (const g of onsetGroups(notes)) {
    const free = g.notes.filter((n) => !n.h).sort((a, b) => a.p - b.p);
    if (!free.length) continue;
    const fixedL = g.notes.filter((n) => n.h === 'L').map((n) => n.p);
    const fixedR = g.notes.filter((n) => n.h === 'R').map((n) => n.p);
    let best: { k: number; cost: number } | null = null;
    for (let k = 0; k <= free.length; k++) {
      const L = [...fixedL, ...free.slice(0, k).map((n) => n.p)];
      const R = [...fixedR, ...free.slice(k).map((n) => n.p)];
      let cost = L.reduce((a, p) => a + Math.abs(p - cL), 0) + R.reduce((a, p) => a + Math.abs(p - cR), 0);
      cost += 10 * Math.max(0, spanOf(L) - MAX_SPAN) + 10 * Math.max(0, spanOf(R) - MAX_SPAN);
      cost += 20 * (Math.max(0, L.length - MAX_NOTES) + Math.max(0, R.length - MAX_NOTES));
      if (L.length && R.length && Math.max(...L) > Math.min(...R)) cost += 20;   // ruce se nekrizi
      if (!best || cost < best.cost) best = { k, cost };
    }
    const split = best!.k;
    free.forEach((n, i) => { n.h = i < split ? 'L' : 'R'; });
    const avg = (h: HandKey) => { const ps = g.notes.filter((n) => n.h === h).map((n) => n.p); return ps.length ? ps.reduce((a, b) => a + b) / ps.length : null; };
    const aL = avg('L'), aR = avg('R');
    if (aL !== null) cL = 0.6 * cL + 0.4 * aL;
    if (aR !== null) cR = 0.6 * cR + 0.4 * aR;
    if (cR - cL < 7) { const m = (cL + cR) / 2; cL = m - 3.5; cR = m + 3.5; }
  }
  return notes;
}

// Noty dane ruky, ktere zni v case t (vcetne drzenych).
const soundingAt = (notes: Note[], h: HandKey, t: number) => notes.filter((n) => n.h === h && n.s <= t + 0.035 && n.e > t + 0.035);

/**
 * Kdyz je akord v jedne ruce moc siroky (> oktava) nebo ma > 5 not,
 * presune krajni noty do druhe ruky, pokud je volna a noty se ji vejdou.
 * Presunute noty dostanou moved = true (UI ukaze "hraj druhou rukou").
 */
export function rebalanceHands(notes: Note[]): Note[] {
  const pairs: [HandKey, HandKey][] = [['R', 'L'], ['L', 'R']];
  for (const g of onsetGroups(notes)) {
    for (const [from, to] of pairs) {
      for (let guard = 0; guard < 4; guard++) {
        const own = soundingAt(notes, from, g.t);
        const ps = own.map((n) => n.p);
        if (spanOf(ps) <= MAX_SPAN && own.length <= MAX_NOTES) break;
        // kandidat = krajni nota smerem k druhe ruce, ktera prave zacina
        const starting = g.notes.filter((n) => n.h === from).sort((a, b) => a.p - b.p);
        const cand = from === 'R' ? starting[0] : starting[starting.length - 1];
        if (!cand) break;
        const other = soundingAt(notes, to, g.t).map((n) => n.p);
        const after = [...other, cand.p];
        if (spanOf(after) > MAX_SPAN || after.length > MAX_NOTES) break;
        cand.h = to;
        cand.moved = true;
      }
    }
  }
  return notes;
}

// ── Kam polozit prsty (ukazatel na klaviature) ─────────────────────────────
export interface FingerTarget { f: number; p: number; dt: number }
export type FingerTargets = Record<HandKey, FingerTarget[]>;

/**
 * Cile prstu kazde ruky v case now: { L: [{ f, p, dt }], R: [...] }.
 * Pro kazdy prst klavesa, kterou zahraje nejdriv (znejici noty dt = 0, pak noty v pristich
 * `ahead` sekundach). Nejde o pevnou petiprstovou polohu - u oktavy je 1 a 5 o oktavu od sebe.
 */
export function fingerTargets(notes: Note[], now: number, ahead = 1.5): FingerTargets {
  const out: FingerTargets = { L: [], R: [] };
  for (const hand of ['L', 'R'] as const) {
    const seen = new Map<number, FingerTarget>();          // prst -> cil
    const usedKeys = new Set<number>();
    const cand = notes
      .filter((n) => (n.h === 'L' ? 'L' : 'R') === hand && n.f !== undefined && n.f >= 1 && n.f <= 5 && n.e > now && n.s < now + ahead)
      .sort((a, b) => a.s - b.s);
    for (const n of cand) {
      const f = n.f!;
      if (seen.has(f) || usedKeys.has(n.p)) continue;
      seen.set(f, { f, p: n.p, dt: Math.max(0, n.s - now) });
      usedKeys.add(n.p);
    }
    out[hand] = [...seen.values()].sort((a, b) => a.p - b.p);
  }
  return out;
}
