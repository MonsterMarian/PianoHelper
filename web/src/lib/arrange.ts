// Upravy skladby na ruzne obtiznosti. Teorie: teorie/04-aranzovani.md
//
// Zebrik verzi: snazsi nez original jsou jen podmnoziny jeho not (melodie a bas zustavaji nejdel,
// Nakamura et al. 2018), tezsi jsou original + pridane noty. Pet tlacitek je okno do zebriku:
// lehky original je 3. uroven, tezky 4., velmi tezky 5. (nad nim uz se nic nevymysli).
import { onsetGroups, clone, songEnd } from './music';
import { estimateGrid, chordTrack, beatTimes } from './analysis';
import { splitHands, rebalanceHands, MAX_SPAN } from './hands';
import { fingerAll } from './fingering';
import type { Grid, Note, OnsetGroup } from './types';

export const STEPS = {
  beginner: { name: 'Začátečník', hint: 'Jen hlavní tóny melodie, nejvýš jeden na dobu' },
  easy: { name: 'Snadné', hint: 'Celá melodie + původní basové tóny' },
  core: { name: 'Střední', hint: 'Melodie + levá ruka z originálu bez rychlých výplní' },
  thin: { name: 'Skoro originál', hint: 'Originál bez ozdob a šestnáctin, akordy nejvýš 3 tóny' },
  original: { name: 'Originál', hint: 'Přesně podle videa' },
  advanced: { name: 'Pokročilé', hint: 'Originál + rozložené akordy vlevo + harmonie pod melodií' },
  master: { name: 'Mistr', hint: 'Jako pokročilé + oktávy v melodii' },
} as const;
export type StepKey = keyof typeof STEPS;

export interface Level { id: number; key: StepKey; name: string; hint: string }

const LADDERS: StepKey[][] = [
  ['beginner', 'easy', 'original', 'advanced', 'master'],
  ['beginner', 'easy', 'core', 'original', 'advanced'],
  ['beginner', 'easy', 'core', 'thin', 'original'],
];
// Prahy obtiznosti originalu (p90 z D, viz difficulty): EASY tutorialy 3-9, plny cover (Levels) 18.
const HARD = 10, VERY_HARD = 14;

const levelList = (ladder: StepKey[]): Level[] => ladder.map((key, i) => ({ id: i + 1, key, ...STEPS[key] }));
export const LEVELS = levelList(LADDERS[0]);

/**
 * Obtiznost hrani (Nakamura et al. 2018: D = D_L + D_R v 1s oknech): kazdy nastup stoji 1,
 * kazdy dalsi ton akordu 0,5, presun ruky o vic nez kvartu ~1 bod za 7 pultonu. Vraci 90. percentil.
 */
export function difficulty(notes: Note[]): number {
  const end = songEnd(notes);
  const mid = (g: OnsetGroup) => g.notes.reduce((a, n) => a + n.p, 0) / g.notes.length;
  const cost = ['L', 'R'].flatMap((h) => {
    const gs = onsetGroups(notes.filter((n) => (h === 'L') === (n.h === 'L')));
    return gs.map((g, i) => ({ t: g.t, v: 1 + 0.5 * (g.notes.length - 1) + (i ? Math.max(0, Math.abs(mid(g) - mid(gs[i - 1])) - 5) / 7 : 0) }));
  });
  const D: number[] = [];
  for (let t = 0; t < end; t += 0.5) {
    const v = cost.filter((x) => x.t >= t && x.t < t + 1).reduce((a, x) => a + x.v, 0);
    if (v > 0) D.push(v);
  }
  D.sort((a, b) => a - b);
  return D.length ? D[Math.floor(D.length * 0.9)] : 0;
}

/** Pet urovni pro skladbu podle obtiznosti originalu. */
export function levelsFor(notes: Note[]): Level[] {
  const d = difficulty(notes.every((n) => n.h) ? notes : splitHands(clone(notes)));
  return levelList(LADDERS[d >= VERY_HARD ? 2 : d >= HARD ? 1 : 0]);
}

// Poradi kroku od nejsnazsiho - kdyz skladba ulozeny krok nema, vezme se nejblizsi.
export const STEP_ORDER = Object.keys(STEPS) as StepKey[];

/**
 * Melodie = nejvyssi ton kazdeho nastupu prave ruky ("skyline", Uitdenbogerd & Zobel 1999).
 * Ozdoby (kratsi nez 1/4 doby, ktere hned prechazi na sousedni ton) se vynechaji.
 * Nota drzi do dalsiho tonu melodie (legato), nejdele vsak puvodni delku.
 * Usek aspon takt dlouhy, kde prava ruka mlci a leva ma aspon 3 nastupy (predehra, mezihra), dostane
 * melodii z horniho hlasu leve ruky - jinak by snadne verze v tu chvili mlcely. Zustane v leve ruce.
 */
export function extractMelody(notes: Note[], grid: Grid): Note[] {
  const lhSpans = lhOnlySpans(notes, grid);
  const voice = notes.filter((n) => n.h !== 'L' || lhSpans.some(([a, b]) => n.s >= a && n.s < b));
  const tops = onsetGroups(voice).map((g) => g.notes.reduce((a, b) => (b.p > a.p ? b : a)));
  const kept: Note[] = [];
  for (let i = 0; i < tops.length; i++) {
    const n = tops[i], next = tops[i + 1];
    const isOrnament = next && n.e - n.s < grid.beat / 4 && next.s - n.s < grid.beat / 4 && Math.abs(next.p - n.p) <= 2;
    if (isOrnament) continue;
    // ton, ktery zacne pod jeste znejici vyssi notou melodie, je doprovod (vnitrni hlas)
    const prev = kept[kept.length - 1];
    if (prev && prev.e > n.s + 0.05 && prev.p > n.p) continue;
    kept.push(n);
  }
  // legato: ton drzi do dalsiho tonu melodie, nejvys vsak puvodni delku (a aspon 0.1 s)
  return kept.map((n, i) => {
    const next = kept[i + 1];
    const e = next ? Math.max(n.s + 0.1, Math.min(n.e, next.s)) : n.e;
    return { p: n.p, s: n.s, e, h: n.h === 'L' ? 'L' : 'R' };
  });
}

// Useky, kde prava ruka mlci aspon takt (od konce posledniho tonu, ne podle taktovych car -
// odhad prvni doby muze byt posunuty; predehra od zacatku skladby, dohra do konce) a leva ma
// aspon 3 nastupy aspon 1/4 doby od sebe (arpeggiovany akord je jeden nastup).
function lhOnlySpans(notes: Note[], grid: Grid): [number, number][] {
  const rh = notes.filter((n) => n.h !== 'L').sort((a, b) => a.s - b.s);
  const lh = notes.filter((n) => n.h === 'L');
  const spans: [number, number][] = [];
  let busy = Math.min(...notes.map((n) => n.s));
  for (const n of [...rh, { s: songEnd(notes), e: Infinity }]) {
    if (n.s - busy >= 0.9 * grid.beat * grid.meter) {
      const span: [number, number] = [busy - 0.05, n.s - 0.03];
      let count = 0, last = -Infinity;
      for (const g of onsetGroups(lh.filter((m) => m.s >= span[0] && m.s < span[1]))) {
        if (g.t - last >= grid.beat / 4) { count++; last = g.t; }
      }
      if (count >= 3) spans.push(span);
    }
    busy = Math.max(busy, n.e);
  }
  return spans;
}

interface Cand { n: Note; onBeat: boolean; score: number }
interface Kept extends Cand { cands: Cand[] }

/**
 * Zjednodusena melodie (uroven 1): v kazde dobe jen jeden ton - ten, ktery zacina na dobe a je
 * nejdelsi (hlavni ton); rychle behy, prirazy a synkopy mezi dobami zmizi. Ton drzi do dalsiho.
 */
export function simplifyMelody(melody: Note[], grid: Grid, end: number): Note[] {
  const beats = beatTimes(grid, end);
  const T = grid.beat;
  // u rychlych skladeb jeden ton na pul taktu / takt: mezi tony aspon 0.6 s
  let step = 1;
  while (step < grid.meter && step * T < 0.6) step = grid.meter % 2 === 0 && step * 2 <= grid.meter ? step * 2 : grid.meter;
  const minGap = Math.max(0.55, 0.75 * step * T);
  const kept: Kept[] = [];
  for (let i = 0; i + step < beats.length; i += step) {
    const a = beats[i] - 0.15 * T, b = beats[i + step] - 0.15 * T;
    const cands: Cand[] = melody.filter((n) => n.s >= a && n.s < b).map((n) => {
      const onBeat = Math.abs(n.s - beats[i]) < 0.15 * T;
      return { n, onBeat, score: (onBeat ? 1 : 0) + Math.min(n.e, beats[i + step]) - n.s };
    });
    const top = <C extends Cand>(cs: C[]) => cs.reduce<C | null>((x, c) => (!x || c.score > x.score ? c : x), null);
    // dlouhy ton na konci predchoziho okna + ton na zacatku tohoto = dva tony tesne po sobe
    const fits = (c: Cand, before: Cand | undefined) => !before || c.n.s - before.n.s >= minGap;
    const prev = kept[kept.length - 1] as Kept | undefined, free = top(cands);
    let best = top(cands.filter((c) => fits(c, prev)));
    if (free?.onBeat && prev && !prev.onBeat && !fits(free, prev)) {
      // ton na dobe vytlaci predchozi ton mimo dobu (predtakt), ne naopak; predchozi okno si
      // vezme jiny svuj ton, pokud nejaky neni tesne u sousedu
      kept.pop();
      const alt = top(prev.cands.filter((c) => fits(c, kept[kept.length - 1]) && fits(free, c)));
      if (alt) kept.push({ ...alt, cands: prev.cands });
      best = free;
    }
    if (best) kept.push({ ...best, cands });
  }
  return kept.map(({ n }, i) => {
    const next = kept[i + 1]?.n;
    const e = next ? Math.max(n.s + 0.1, Math.min(Math.max(n.e, n.s + T * step * 0.9), next.s - 0.02)) : n.e;
    return { p: n.p, s: n.s, e, h: n.h === 'L' ? 'L' : 'R' };
  });
}

// Ton akordu v rozsahu [lo, hi] co nejbliz cili.
function placeInRange(pc: number, lo: number, hi: number, target: number): number | null {
  let best: number | null = null;
  for (let p = lo; p <= hi; p++) if (p % 12 === pc && (best === null || Math.abs(p - target) < Math.abs(best - target))) best = p;
  return best;
}

/**
 * Stredni: cela melodie + leva ruka z originalu, ale jen nastupy aspon pul doby od sebe
 * (rychle vyplne pryc) a nejvys 2 tony naraz (nejnizsi + nejvyssi = bas a tvar akordu).
 */
function core(notes: Note[], grid: Grid): Note[] {
  const melody = extractMelody(notes, grid);
  const lhMel = melody.filter((m) => m.h === 'L');
  const gs = onsetGroups(notes.filter((n) => n.h === 'L'))
    .filter((g) => !lhMel.some((m) => m.s < g.t + 0.03 && m.e > g.t + 0.03));     // tady leva hraje melodii
  const lh = sparse(gs, grid.beat / 2 - 0.03, beatTimes(grid, songEnd(notes)), grid).flatMap((g) => {
    const ns = [...g.notes].sort((a, b) => a.p - b.p);
    return [...new Set([ns[0], ns[ns.length - 1]])];
  });
  return [...melody, ...lh.map((n) => ({ ...n }))];
}

// Metricka vaha casu: 1. doba taktu 3, doba 2, osmina 1, jinak 0.
function weight(t: number, beats: number[], grid: Grid): number {
  const tol = 0.12 * grid.beat;
  let i = 0;
  while (i + 1 < beats.length && beats[i + 1] <= t + tol) i++;
  if (Math.abs(t - beats[i]) < tol) return i % grid.meter === 0 ? 3 : 2;
  return i + 1 < beats.length && Math.abs(t - (beats[i] + beats[i + 1]) / 2) < tol ? 1 : 0;
}

// Nastupy aspon gap od sebe. Z blizkych nastupu zustane ten na silnejsi dobe - predtakt
// (sestnactina pred dobou) nesmi vytlacit akord na dobe.
function sparse(groups: OnsetGroup[], gap: number, beats: number[], grid: Grid): (OnsetGroup & { w: number })[] {
  const kept: (OnsetGroup & { w: number })[] = [];
  for (const g of groups) {
    const w = weight(g.t, beats, grid);
    while (kept.length && g.t - kept[kept.length - 1].t < gap && w > kept[kept.length - 1].w) kept.pop();
    if (kept.length && g.t - kept[kept.length - 1].t < gap) continue;
    kept.push({ ...g, w });
  }
  return kept;
}

/**
 * Skoro original: original bez ozdob (ton kratsi nez 1/4 doby tesne pred sousednim tonem), bez
 * sestnactin (nastupy v ruce aspon 1/3 doby od sebe - osminy a trioly zustanou) a akordy nejvys
 * 3 tony v ruce - zustane melodie (nahore v prave), bas (dole v leve) a tony nejblize k nim.
 */
function thin(notes: Note[], grid: Grid): Note[] {
  const q = grid.beat / 4;
  const beats = beatTimes(grid, songEnd(notes));
  const out: Note[] = [];
  for (const h of ['L', 'R']) {
    const gs = onsetGroups(notes.filter((n) => (h === 'L') === (n.h === 'L')));
    const plain = gs.filter((g, i) => {
      const next = gs[i + 1], n0 = g.notes[0];
      return !(g.notes.length === 1 && next && next.t - g.t < q && n0.e - n0.s < q &&
        next.notes.some((n) => Math.abs(n.p - n0.p) <= 2));                          // ozdoba
    });
    for (const g of sparse(plain, grid.beat / 3 - 0.03, beats, grid)) {
      out.push(...[...g.notes].sort((a, b) => (h === 'R' ? b.p - a.p : a.p - b.p)).slice(0, 3));
    }
  }
  return out.map((n) => ({ ...n }));
}

// Basovy ton pro okno: nejnizsi puvodni nota leve ruky pod stropem, ktera v okne zacina (kousek
// pred dobou se pocita). Zadny vymysleny ton - kde original bas nema, nema ho ani snadna verze.
function bassFor(notes: Note[], a: number, b: number, ceiling: number, tol: number): Note | null {
  return notes.filter((n) => n.h === 'L' && n.s >= a - tol && n.s < b - tol && n.p <= ceiling)
    .sort((x, y) => x.p - y.p)[0] ?? null;
}

function leftHandSimple(notes: Note[], melody: Note[], grid: Grid, end: number): Note[] {
  const chords = chordTrack(notes, grid, end);
  const beats = beatTimes(grid, end);
  const out: Note[] = [];
  // ton, ktery uz hraje leva ruka jako melodii (napr. predtakt tesne pred dobou), neni zaroven bas
  const lhMel = new Set(melody.filter((m) => m.h === 'L').map((m) => `${m.p}@${m.s}`));
  const pool = notes.filter((n) => !lhMel.has(`${n.p}@${n.s}`));
  // ton na kazdy takt + zmena akordu delsi nez 2 doby.
  // Doby jsou pole casu (tempo se muze menit), beats[0] je prvni doba taktu.
  const unit = grid.meter;
  for (const ch of chords) {
    const ei = beats.indexOf(ch.e);
    const slots = [ch.si];
    for (let i = ch.si + 1; i < ei; i++) if (i % unit === 0) slots.push(i);
    for (let k = 0; k < slots.length; k++) {
      const a = beats[slots[k]], b = k + 1 < slots.length ? beats[slots[k + 1]] : ch.e;
      // kratka zmena akordu uprostred taktu je pro zacatecnika zbytecna
      if (k === 0 && ch.si % unit !== 0 && ei - ch.si < 2) continue;
      // leva ruka nesmi prekryt melodii: strop = nejnizsi melodicky ton v okne - 3
      if (melody.some((m) => m.h === 'L' && m.s < b && m.e > a)) continue;     // melodii hraje leva ruka
      const mel = melody.filter((m) => m.s < b && m.e > a).map((m) => m.p);
      const ceiling = (mel.length ? Math.min(...mel) : 72) - 3;
      const bass = bassFor(pool, a, b, ceiling, 0.25 * grid.beat);
      if (!bass || out.some((o) => o.s === bass.s)) continue;
      out.push({ p: bass.p, s: bass.s, e: Math.max(bass.e, bass.s + 0.1), h: 'L' });
    }
  }
  // preskocena kratka zmena akordu nesmi nechat diru: ton drzi do dalsiho basu (nebo melodie
  // v leve ruce), nejdele takt
  const bar = grid.beat * grid.meter;
  const starts = [...new Set([...out, ...melody.filter((m) => m.h === 'L')].map((n) => n.s))].sort((x, y) => x - y);
  for (const n of out) {
    const next = starts.find((t) => t > n.s + 1e-6) ?? Infinity;
    n.e = Math.max(n.e, Math.min(next - 0.02, n.s + bar, end));
  }
  return out;
}

// Osminy (puldoby) v useku [a, b): doby + stredy mezi nimi; zacina vzdy v a.
function eighthsIn(beats: number[], a: number, b: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i + 1 < beats.length; i++) pts.push(beats[i], (beats[i] + beats[i + 1]) / 2);
  const step = (beats[1] - beats[0]) / 2;
  const out = pts.filter((t) => t > a + 0.25 * step && t < b - 0.5 * step);
  return [a, ...out];
}

// Pokrocile / Mistr: drzene basy v leve ruce -> rozlozene akordy; pak v prave ruce pod dlouhe
// tony melodie ton akordu (tercie/sexta), u Mistra navic oktava - jen nad levou rukou, at se ruce nesrazi.
function advanced(notes: Note[], grid: Grid, end: number, { octaves }: { octaves: boolean }): Note[] {
  const chords = chordTrack(notes, grid, end);
  const beats = beatTimes(grid, end);
  const chordAt = (t: number) => chords.find((c) => c.s <= t + 0.05 && c.e > t + 0.05);

  // 1) leva ruka: drzena nota (>= 2 doby) zustane cela (original, malicek ji drzi)
  //    a v osminach se prida kvinta, oktava, kvinta (prsty 2-1-2)
  const result: Note[] = [];
  for (const n of notes) {
    if (n.h !== 'L' || n.e - n.s < grid.beat * 2) { result.push({ ...n }); continue; }
    const others = notes.filter((o) => o !== n && o.h === 'L' && o.s < n.e && o.e > n.s);
    if (others.some((o) => o.p < n.p)) { result.push({ ...n }); continue; }   // jen nejnizsi (basovy) ton
    const ch = chordAt(n.s);
    if (!ch || !ch.tones.includes(n.p % 12)) { result.push({ ...n }); continue; }
    const top = Math.min(...notes.filter((o) => o.h !== 'L' && o.s < n.e && o.e > n.s).map((o) => o.p), 84);
    const fifth = placeInRange((ch.root + 7) % 12, n.p + 1, n.p + 11, n.p + 7);
    // oktava by narazila do melodie -> nejvyssi jiny ton akordu pod ni (C3 G3 E3 G3 misto diry)
    let high = n.p + 12;
    for (let p = Math.min(n.p + 11, top - 3); high >= top - 2 && p > n.p; p--) if (p !== fifth && ch.tones.includes(p % 12)) high = p;
    const pattern = [n.p, fifth, high, fifth].map((p) => (p !== null && p < top - 2 ? p : null));
    // rozklad, ktery se pod melodii cely nevejde, by mel diry -> radsi jen drzeny bas
    if (pattern.includes(null)) { result.push({ ...n }); continue; }
    const times = eighthsIn(beats, n.s, n.e);
    const FINGERS = high > fifth! ? [5, 2, 1, 2] : [5, 1, 2, 1];   // ucebnicovy rozklad leve ruky (palec nahore)
    result.push({ ...n, fixF: 5 });
    times.forEach((t, k) => {
      const p = pattern[k % 4];
      // posledni ton rozkladu je taky cela osmina, i kdyz original pusti bas o kousek driv
      const next = times[k + 1] ?? t + (t - times[k - 1]);
      if (p === null || k % 4 === 0) return;
      if (others.some((o) => o.p === p && o.s < next && o.e > t)) return;
      result.push({ p, s: t, e: t + (next - t) * 0.95, h: 'L', added: true, fixF: FINGERS[k % 4] });
    });
  }

  // 2) prava ruka: harmonie (a oktava) pod dlouhe tony melodie
  const melody = extractMelody(notes, grid);
  const melodySet = new Set(melody.map((m) => `${m.p}@${m.s.toFixed(3)}`));
  for (const n of notes) {
    if (n.h === 'L' || !melodySet.has(`${n.p}@${n.s.toFixed(3)}`) || n.e - n.s < grid.beat * 0.9) continue;
    const others = result.filter((o) => o.p !== n.p && o.h !== 'L' && o.s < n.e && o.e > n.s).map((o) => o.p);
    const lhTop = Math.max(-1, ...result.filter((o) => o.h === 'L' && o.s < n.e && o.e > n.s).map((o) => o.p));
    const fits = (p: number) => p > lhTop + 2 && !others.includes(p) && !others.some((o) => o < p && o > n.p - 13) &&
      Math.max(n.p, ...others) - Math.min(p, ...others) <= MAX_SPAN;
    const ch = chordAt(n.s);
    if (ch) {
      const cand = [n.p - 3, n.p - 4, n.p - 8, n.p - 9, n.p - 5].find((p) => ch.tones.includes(((p % 12) + 12) % 12) && fits(p));
      if (cand !== undefined) { result.push({ p: cand, s: n.s, e: n.e, h: 'R', added: true }); others.push(cand); }
    }
    if (octaves && fits(n.p - 12)) result.push({ p: n.p - 12, s: n.s, e: n.e, h: 'R', added: true });
  }
  return result;
}

/**
 * Vrati noty pro danou uroven, kazda s rukou (h), prstem (f) a pripadne moved/added.
 * level = klic kroku ('easy', 'original'...), nebo cislo 1-5 podle levelsFor - to se pak
 * obtiznost pocita znovu, proto kdo ma urovne skladby, preda klic. Vstupni noty se nemeni.
 */
export function arrange(notes: Note[], level: StepKey | number, grid: Grid | null = null): Note[] {
  const base = splitHands(clone(notes));
  const end = songEnd(base);
  const g = grid || estimateGrid(base);
  const step = typeof level === 'string' ? level : levelsFor(base)[level - 1].key;
  let out: Note[];
  if (step === 'beginner') out = simplifyMelody(extractMelody(base, g), g, end);
  else if (step === 'easy') {
    const melody = extractMelody(base, g);
    out = [...melody, ...leftHandSimple(base, melody, g, end)];
  } else if (step === 'core') out = core(base, g);
  else if (step === 'thin') out = thin(base, g);
  else if (step === 'advanced' || step === 'master') out = advanced(base, g, end, { octaves: step === 'master' });
  else out = base;
  out.sort((a, b) => a.s - b.s || a.p - b.p);
  rebalanceHands(out);
  fingerAll(out);
  return out;
}
