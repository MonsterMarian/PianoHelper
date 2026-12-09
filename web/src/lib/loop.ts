// Usek na opakovani po taktech: zacina vzdy na prvni dobe taktu a konci na zacatku dalsiho.
import { beatTimes } from './analysis';
import type { Grid, Loop } from './types';

// Casy zacatku taktu (posledni prvek = konec skladby zaokrouhleny na cely takt).
export function barTimes(grid: Pick<Grid, 'beats' | 'meter'>, end: number): number[] {
  const beats = beatTimes(grid, end);
  const bars: number[] = [];
  for (let i = 0; i < beats.length; i += grid.meter) bars.push(beats[i]);
  if (bars[bars.length - 1] < end) bars.push(beats[Math.min(beats.length - 1, Math.ceil(beats.length / grid.meter) * grid.meter)] ?? end);
  return bars;
}

// Index taktu, ve kterem lezi cas t (0 = prvni takt).
export function barAt(bars: number[], t: number): number {
  let lo = 0, hi = bars.length - 2;
  if (t < bars[0]) return 0;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (bars[m] <= t + 1e-6) lo = m; else hi = m - 1;
  }
  return Math.max(0, Math.min(lo, bars.length - 2));
}

// Usek z taktu [from, to) - indexy taktu, to je exkluzivni.
export function loopBars(bars: number[], from: number, to: number): Loop {
  const last = bars.length - 1;
  from = Math.max(0, Math.min(from, last - 1));
  to = Math.max(from + 1, Math.min(to, last));
  return { from, to, a: bars[from], b: bars[to] };
}

// Usek pokryvajici casy t0..t1 (vybrany tazenim) - cele takty.
export function loopFromTimes(bars: number[], t0: number, t1: number): Loop {
  const [x, y] = t0 <= t1 ? [t0, t1] : [t1, t0];
  return loopBars(bars, barAt(bars, x), barAt(bars, y) + 1);
}

// Usek od noty k note: a, b = libovolne casy (zacatky not), from/to = takty, ktere pokryva.
// Kdyz a i b padnou na hrany taktu, je to obycejny usek po taktech (bez free).
export function loopTimes(bars: number[], a: number, b: number): Loop {
  const from = barAt(bars, a + 1e-3), to = barAt(bars, b - 1e-3) + 1;
  if (Math.abs(bars[from] - a) < 1e-3 && Math.abs(bars[to] - b) < 1e-3) return loopBars(bars, from, to);
  return { from, to, a, b, free: true };
}

// Nejblizsi zacatek noty k casu t (null, kdyz zadny neni).
export function nearestOnset(onsets: number[], t: number): number | null {
  let best: number | null = null;
  for (const s of onsets) if (best === null || Math.abs(s - t) < Math.abs(best - t)) best = s;
  return best;
}

// Dalsi/predchozi usek se stejnym poctem zacatku not; end = konec skladby (konec posledniho useku).
export function shiftByNotes(onsets: number[], end: number, loop: Pick<Loop, 'a' | 'b'>, dir: number): [number, number] {
  const idx = (t: number) => { const i = onsets.findIndex((s) => s >= t - 1e-3); return i < 0 ? onsets.length : i; };
  const i = idx(loop.a), n = Math.max(1, idx(loop.b) - i);
  const at = (k: number) => (k < onsets.length ? onsets[k] : end);
  const k = Math.max(0, Math.min(i + dir * n, onsets.length - n));
  return [at(k), at(k + n)];
}

// Posun useku o jeho delku (dalsi/predchozi usek), na okraji skladby se zastavi.
export function shiftLoop(bars: number[], loop: Pick<Loop, 'from' | 'to'>, dir: number): Loop {
  const len = loop.to - loop.from;
  const last = bars.length - 1;
  const from = Math.max(0, Math.min(loop.from + dir * len, last - len));
  return loopBars(bars, from, from + len);
}
