// Vykresleni padajicich not a klaviatury na canvas.
import { isBlack, noteName } from './music';
import type { Naming } from './music';
import type { FingerTargets } from './hands';
import type { HandKey, Loop, Note } from './types';

type Colors = Record<'R' | 'Rd' | 'L' | 'Ld' | 'stage' | 'accent' | 'paper' | 'ink' | 'wrong' | 'muted', string>;
type Layout = ReturnType<typeof layoutKeys>;

let C: Colors | null = null;                        // barvy z CSS promennych (nacteno jednou, po zmene barev resetColors)
export const resetColors = () => { C = null; };
function colors(): Colors {
  if (C) return C;
  const v = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  C = {
    R: v('--rh'), Rd: v('--rh-deep'), L: v('--lh'), Ld: v('--lh-deep'), stage: v('--stage'),
    accent: v('--accent'), paper: v('--paper'), ink: v('--ink-on-note'), wrong: v('--wrong'), muted: v('--muted'),
  };
  return C;
}

// Standardni klaviatury (jako ve videich): 88 = cele piano, 61 = bezny keyboard.
export const KEY_RANGES: Record<string, [number, number]> = {
  88: [21, 108],   // A0-C8
  76: [28, 103],   // E1-G7
  61: [36, 96],    // C2-C7
  49: [36, 84],    // C2-C6
};

/**
 * Viditelny rozsah klaviatury [lo, hi].
 * mode: 'auto' (podle skladby), '88' | '76' | '61' | '49', 'custom' (custom = {lo, hi}).
 * Standardni rozsah se posune o oktavy, aby skladba byla videt; kdyz je skladba sirsi, rozsiri se.
 */
export function keyRange(mode: string, songLo: number, songHi: number, custom?: { lo: number; hi: number } | null): [number, number] {
  if (mode === 'custom' && custom) return [Math.max(21, custom.lo), Math.min(108, custom.hi)];
  if (mode === 'auto' || !KEY_RANGES[mode]) {
    let lo = Math.min(songLo, 60) - 2, hi = Math.max(songHi, 60) + 2;      // C4 vzdy videt (orientace)
    while (hi - lo < 24) { lo--; hi++; }                                    // aspon 2 oktavy
    return [Math.max(21, lo), Math.min(108, hi)];
  }
  let [lo, hi] = KEY_RANGES[mode];
  if (songHi - songLo > hi - lo) return [Math.max(21, Math.min(lo, songLo)), Math.min(108, Math.max(hi, songHi))];
  while (songLo < lo && lo - 12 >= 21) { lo -= 12; hi -= 12; }
  while (songHi > hi && hi + 12 <= 108) { lo += 12; hi += 12; }
  return [lo, hi];
}

// Rozlozeni klaves pro rozsah [lo, hi] (zaokrouhleno na cele bile klavesy).
export interface KeyBox { x: number; w: number; black: boolean }
export function layoutKeys(lo: number, hi: number, width: number) {
  while (isBlack(lo)) lo--;
  while (isBlack(hi)) hi++;
  const whites: number[] = [];
  for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
  const ww = width / whites.length;
  const keys = new Map<number, KeyBox>();
  whites.forEach((p, i) => keys.set(p, { x: i * ww, w: ww, black: false }));
  for (let p = lo; p <= hi; p++) {
    if (!isBlack(p)) continue;
    const left = keys.get(p - 1)!;
    const bw = ww * 0.6;
    keys.set(p, { x: left.x + ww - bw / 2, w: bw, black: true });
  }
  return { lo, hi, keys, ww };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitCanvas(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W, H };
}

// Jiskry pri dopadu noty (jen kdyz cas bezi dopredu, ne pri skoku)
interface Spark { x: number; y: number; vx: number; vy: number; t0: number; color: string }
let sparks: Spark[] = [];
let sparked = new WeakSet<Note>();
let sparkNotes: Note[] | null = null;
let lastNow = 0;

/**
 * opts: { now, notes, range: [lo, hi], widthFrac (0-1 sirka piana), pps (pixelu za sekundu = delka not),
 *         fallFrac (0-1 vyska padu), kbFrac (vyska klaviatury jako podil vysky sceny), showLetters, naming, showFingers, loop,
 *         mine: {L, R} (ruce, ktere hraje uzivatel), pressed: Map(p -> 'ok'|'wrong'), waiting: {pitches} | null }
 * Vraci { lookahead } - kolik sekund dopredu je videt.
 */
export interface DrawOpts {
  now: number; notes: Note[]; range: [number, number]; widthFrac?: number; pps?: number; fallFrac?: number; kbFrac?: number;
  showLetters: boolean; naming: Naming; showFingers: boolean; loop: Loop | null; mine: Record<HandKey, boolean>;
  pressed: Map<number, 'ok' | 'wrong'>; waiting: { pitches: Set<number> } | null; targets: FingerTargets | null;
  flats: boolean; need: { lo: number; hi: number } | null; ahead?: number;
}
export function draw(canvas: HTMLCanvasElement, opts: DrawOpts): { lookahead: number } {
  const { ctx, W: fullW, H } = fitCanvas(canvas);
  const c = colors();
  const { now, notes, range, widthFrac = 1, pps = 160, fallFrac = 1, kbFrac = 0.22, showLetters, naming, showFingers, loop, mine, pressed, waiting, targets, flats, need } = opts;
  const W = Math.round(fullW * widthFrac);                   // sirka piana (zuzene piano je uprostred)
  const ox = Math.round((fullW - W) / 2);
  const layout = layoutKeys(range[0], range[1], W);
  const kbH = Math.round(Math.min(260, Math.max(50, H * kbFrac)));
  const hitY = H - kbH;
  const fallTop = Math.round(hitY - (hitY - 8) * fallFrac);   // odsud noty padaji
  const lookahead = (hitY - fallTop) / pps;
  const t = performance.now() / 1000;
  const someMine = mine.L || mine.R;

  ctx.fillStyle = c.stage;
  ctx.fillRect(0, 0, fullW, H);
  ctx.save();
  ctx.translate(ox, 0);
  if (ox > 0) {                                               // okraje mimo piano
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    ctx.fillRect(-1, 0, 1, H);
    ctx.fillRect(W, 0, 1, H);
  }

  // drahy cernych klaves a cary u C
  for (const [p, k] of layout.keys) {
    if (k.black) {
      ctx.fillStyle = 'rgba(255,255,255,0.022)';
      ctx.fillRect(k.x, 0, k.w, hitY);
    } else if (p % 12 === 0) {
      ctx.fillStyle = 'rgba(239,233,220,0.07)';
      ctx.fillRect(Math.round(k.x), 0, 1, hitY);
      ctx.fillStyle = 'rgba(239,233,220,0.28)';
      ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(noteName(p, naming, true), k.x + 5, 8);
    }
  }

  // zare nad linii dopadu
  const glow = ctx.createLinearGradient(0, hitY - 90, 0, hitY);
  glow.addColorStop(0, 'rgba(255,79,31,0)');
  glow.addColorStop(1, 'rgba(255,79,31,0.12)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, hitY - 90, W, 90);

  // smycka: ztmavit cas mimo usek
  if (loop) {
    const yA = hitY - (loop.a - now) * pps, yB = hitY - (loop.b - now) * pps;
    ctx.fillStyle = 'rgba(8,7,6,0.6)';
    if (yB > 0) ctx.fillRect(0, 0, W, Math.min(hitY, yB));
    if (yA < hitY) ctx.fillRect(0, Math.max(0, yA), W, hitY - Math.max(0, yA));
    ctx.fillStyle = c.accent;
    for (const y of [yA, yB]) if (y > 0 && y < hitY) ctx.fillRect(0, y - 0.5, W, 1);
  }

  if (sparkNotes !== notes || now < lastNow - 0.05 || now - lastNow > 0.5) { sparked = new WeakSet(); sparkNotes = notes; }
  const forward = now >= lastNow && now - lastNow < 0.5;

  const active = new Map<number, Note>();
  const visible = notes.filter((n) => n.e >= now - 0.05 && n.s <= now + lookahead);
  visible.sort((a, b) => Number(isBlack(a.p)) - Number(isBlack(b.p)));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const n of visible) {
    const k = layout.keys.get(n.p);
    const hand: HandKey = n.h === 'L' ? 'L' : 'R';
    if (!k) {
      // nota mimo zvoleny vyrez klaviatury -> znacka na okraji (at se na ni nezapomene)
      const yb = Math.min(hitY, hitY - (n.s - now) * pps), yt = hitY - (n.e - now) * pps;
      const left = n.p < layout.lo;
      ctx.fillStyle = c[hand];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(left ? 0 : W - 4, yt, 4, Math.max(3, yb - yt));
      ctx.beginPath();
      const ax = left ? 6 : W - 6, dir = left ? -1 : 1;
      ctx.moveTo(ax + dir * 6, yb - 6);
      ctx.lineTo(ax, yb - 12);
      ctx.lineTo(ax, yb);
      ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    const yBottom = Math.min(hitY, hitY - (n.s - now) * pps);
    const yTop = hitY - (n.e - now) * pps;
    const h = Math.max(3, yBottom - yTop - 2);
    const pad = k.black ? 0.5 : Math.max(1.5, k.w * 0.09);
    const x = k.x + pad, w = k.w - 2 * pad;
    const isActive = n.s <= now && n.e > now;
    if (isActive) active.set(n.p, n);
    const outside = loop && (n.s >= loop.b - 1e-3 || n.e <= loop.a + 1e-3);   // mimo opakovany usek
    const dim = (someMine && !mine[hand]) || outside;

    ctx.globalAlpha = outside ? 0.2 : dim ? 0.32 : 1;
    const g = ctx.createLinearGradient(0, yBottom - h, 0, yBottom);
    g.addColorStop(0, c[`${hand}d`]);
    g.addColorStop(1, k.black ? c[`${hand}d`] : c[hand]);
    if (isActive && !dim) { ctx.shadowColor = c[hand]; ctx.shadowBlur = 18; }
    ctx.fillStyle = g;
    roundRect(ctx, x, yBottom - h, w, h, Math.min(5, w / 3));
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';                     // svetla hrana nahore
    ctx.fillRect(x + 2, yBottom - h + 1, Math.max(0, w - 4), 1);
    if (n.moved) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = c.paper;
      ctx.lineWidth = 1.5;
      roundRect(ctx, x, yBottom - h, w, h, Math.min(5, w / 3));
      ctx.stroke();
      ctx.restore();
    }

    // pismeno u spodni hrany, nad nim prst v krouzku; kratka nota ma popisky hned nad sebou
    const size = Math.min(w * 0.6, 15);
    if (size >= 6 && !dim) {
      const inside = h >= size * (showLetters && showFingers && n.f ? 2.9 : 1.5);
      let y = inside ? yBottom - size * 0.85 : yBottom - h - size * 0.75;
      if (showLetters) {
        ctx.fillStyle = inside ? c.ink : c[hand];
        ctx.font = `700 ${size}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(noteName(n.p, naming, false, flats).replace('♯', '#').replace('♭', 'b'), x + w / 2, y);
        y -= size * 1.45;
      }
      if (showFingers && n.f) {
        ctx.beginPath();
        ctx.arc(x + w / 2, y, size * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = c.paper;
        ctx.fill();
        ctx.fillStyle = c.ink;
        ctx.font = `700 ${size * 0.8}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(String(n.f), x + w / 2, y + 0.5);
      }
    }
    ctx.globalAlpha = 1;

    if (forward && isActive && now - n.s < 0.12 && !sparked.has(n) && !dim) {
      sparked.add(n);
      for (let i = 0; i < 7; i++) {
        sparks.push({ x: x + Math.random() * w, y: hitY, vx: (Math.random() - 0.5) * 70, vy: -60 - Math.random() * 110, t0: t, color: c[hand] });
      }
    }
  }
  lastNow = now;

  // jiskry
  sparks = sparks.filter((s) => t - s.t0 < 0.55);
  for (const s of sparks) {
    const age = t - s.t0;
    ctx.globalAlpha = 1 - age / 0.55;
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x + s.vx * age, s.y + s.vy * age + 90 * age * age, 2, 2);
  }
  ctx.globalAlpha = 1;

  // linie dopadu + plstena paska
  ctx.fillStyle = '#1b0f0b';
  ctx.fillRect(0, hitY, W, 6);
  ctx.fillStyle = c.accent;
  ctx.fillRect(0, hitY, W, 1.5);

  // lista rozsahu, ktery hudba prave potrebuje (v plstene pasce); mimo klaviaturu cervene sipky
  if (need) {
    const keyX = (p: number) => { const k = layout.keys.get(p); return k ? k.x + k.w / 2 : null; };
    const outLo = need.lo < layout.lo, outHi = need.hi > layout.hi;
    const x0 = outLo ? 0 : keyX(need.lo), x1 = outHi ? W : keyX(need.hi);
    if (x0 !== null && x1 !== null) {
      ctx.fillStyle = 'rgba(239,233,220,0.55)';
      ctx.fillRect(x0, hitY + 2.5, Math.max(3, x1 - x0), 2);
      ctx.fillStyle = c.wrong;
      const blink = 0.6 + 0.4 * Math.sin(t * 6);
      ctx.globalAlpha = blink;
      for (const [on, ax, dir] of [[outLo, 2, -1], [outHi, W - 2, 1]] as [boolean, number, number][]) {
        if (!on) continue;
        ctx.beginPath();
        ctx.moveTo(ax + dir * 0, hitY - 14);
        ctx.lineTo(ax - dir * 12, hitY - 22);
        ctx.lineTo(ax - dir * 12, hitY - 6);
        ctx.fill();
        ctx.fillRect(dir < 0 ? 0 : W - 40, hitY + 2, 40, 3);
      }
      ctx.globalAlpha = 1;
    }
  }

  // klaviatura
  const top = hitY + 6, kh = kbH - 6;
  for (const pass of [false, true]) {
    for (const [p, k] of layout.keys) {
      if (k.black !== pass) continue;
      const n = active.get(p);
      const input = pressed.get(p);
      const down = n || input;
      const depth = down ? 2 : 0;
      const h = (k.black ? kh * 0.62 : kh) - (k.black ? depth : 0);
      const color = input === 'wrong' ? c.wrong : n ? c[`${n.h === 'L' ? 'L' : 'R'}${k.black ? 'd' : ''}` as keyof Colors] : input ? c.R : null;
      if (k.black) {
        const g = ctx.createLinearGradient(0, top, 0, top + h);
        g.addColorStop(0, color || '#2c2824');
        g.addColorStop(1, color || '#0d0b09');
        ctx.fillStyle = g;
        roundRect(ctx, k.x, top - 2, k.w, h + 2, 3);
        ctx.fill();
        if (!color) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(k.x + 2, top + h - 7, k.w - 4, 2); }
      } else {
        const g = ctx.createLinearGradient(0, top, 0, top + h);
        g.addColorStop(0, color || '#e9e3d5');
        g.addColorStop(0.08, color || '#f7f3ea');
        g.addColorStop(1, color || '#ebe5d7');
        ctx.fillStyle = g;
        roundRect(ctx, k.x + 0.5, top - 2, k.w - 1, h + 2 - depth, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(Math.round(k.x + k.w) - 0.5, top, 1, h - 4);
        if (p % 12 === 0) {
          ctx.fillStyle = color ? c.ink : '#9b9384';
          ctx.font = `500 ${Math.min(11, k.w * 0.4)}px "JetBrains Mono", ui-monospace, monospace`;
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(noteName(p, naming, true), k.x + k.w / 2, top + h - 8);
          ctx.textBaseline = 'middle';
        }
        if (p === 60) {                                       // stred klaviatury (C4) - tecka pro orientaci
          ctx.beginPath();
          ctx.arc(k.x + k.w / 2, top + h - Math.max(26, kh * 0.25), Math.max(2.5, Math.min(4.5, k.w * 0.13)), 0, Math.PI * 2);
          ctx.fillStyle = color ? c.ink : '#2a2520';
          ctx.fill();
        }
      }
      // ceka se na tuto klavesu -> pulzujici krouzek
      if (waiting && waiting.pitches.has(p) && !input) {
        const r = Math.min(k.w * 0.42, 12) * (1 + 0.15 * Math.sin(t * 6));
        ctx.beginPath();
        ctx.arc(k.x + k.w / 2, top + h * (k.black ? 0.7 : 0.62), r, 0, Math.PI * 2);
        ctx.strokeStyle = c.accent;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (n && showFingers && n.f && !targets) {
        ctx.fillStyle = k.black ? c.paper : c.ink;
        ctx.font = `700 ${Math.min(15, k.w * 0.55)}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(String(n.f), k.x + k.w / 2, top + h * (k.black ? 0.72 : 0.5));
      }
    }
  }

  if (targets) drawFingerTargets(ctx, layout, targets, top, kh, c, opts.ahead || 1.5);

  // vyska padu: nad ni noty nejsou videt, prechod je jemne rozmazany
  if (fallTop > 8) {
    ctx.fillStyle = c.stage;
    ctx.fillRect(-ox, 0, fullW, fallTop - 24);
    const fade = ctx.createLinearGradient(0, fallTop - 24, 0, fallTop + 8);
    fade.addColorStop(0, c.stage);
    fade.addColorStop(1, 'rgba(12,11,9,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(-ox, fallTop - 24, fullW, 32);
    ctx.fillStyle = 'rgba(239,233,220,0.12)';
    ctx.fillRect(0, fallTop, W, 1);
  }
  ctx.restore();
  return { lookahead };
}

// Kam polozit prsty: cislo prstu primo na klavese, kterou ten prst zahraje. Kruh kolem cisla je
// odpocet - zaplni se, az je cas klavesu stisknout (pak svitivy okraj). Tenka lista nad klavesami
// = rozpeti ruky (od nejnizsiho po nejvyssi prst), stitek L / P.
function drawFingerTargets(ctx: CanvasRenderingContext2D, layout: Layout, targets: FingerTargets, top: number, kh: number, c: Colors, ahead: number) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const hand of ['L', 'R'] as const) {
    const list = targets[hand].filter((x) => layout.keys.has(x.p));
    if (!list.length) continue;
    const pos = list.map((x) => {
      const k = layout.keys.get(x.p)!;
      const r = Math.max(8, Math.min(12, k.w * 0.46));
      return { ...x, cx: k.x + k.w / 2, cy: top + (k.black ? kh * 0.62 - r - 4 : kh - r - 22), r };
    });
    // rozpeti ruky
    const x0 = Math.min(...pos.map((q) => q.cx)), x1 = Math.max(...pos.map((q) => q.cx));
    ctx.fillStyle = c[hand];
    ctx.globalAlpha = 0.85;
    roundRect(ctx, x0 - 8, top + 3, Math.max(16, x1 - x0 + 16), 6, 3);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(hand === 'L' ? 'L' : 'P', hand === 'L' ? x0 - 16 : x1 + 16, top + 6);
    for (const q of pos) {
      const now = q.dt === 0;
      const progress = now ? 1 : Math.max(0, 1 - q.dt / ahead);
      // podklad + odpocet
      ctx.beginPath();
      ctx.arc(q.cx, q.cy, q.r, 0, Math.PI * 2);
      ctx.fillStyle = now ? c[hand] : 'rgba(23,19,13,0.85)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = c[hand];
      ctx.beginPath();
      ctx.arc(q.cx, q.cy, q.r, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
      ctx.stroke();
      if (now) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = c.paper;
        ctx.beginPath();
        ctx.arc(q.cx, q.cy, q.r + 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = now ? c.ink : c[hand];
      ctx.font = `700 ${Math.round(q.r * 1.15)}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillText(String(q.f), q.cx, q.cy + 0.5);
    }
  }
}

// Minimapa celeho piana (88 klaves): viditelny vyrez + rozsah skladby.
export function drawKeyMap(canvas: HTMLCanvasElement, { lo, hi, songLo, songHi }: { lo: number; hi: number; songLo: number; songHi: number }) {
  const { ctx, W, H } = fitCanvas(canvas);
  const c = colors();
  ctx.clearRect(0, 0, W, H);
  const map = layoutKeys(21, 108, W);
  for (const pass of [false, true]) {
    for (const [p, k] of map.keys) {
      if (k.black !== pass) continue;
      const inside = p >= lo && p <= hi;
      ctx.fillStyle = k.black ? (inside ? '#0c0b09' : '#24211c') : (inside ? c.paper : '#4a453c');
      ctx.fillRect(k.x + (k.black ? 0 : 0.5), 0, k.w - (k.black ? 0 : 1), k.black ? H * 0.6 : H);
      if (p === 60) { ctx.fillStyle = c.accent; ctx.fillRect(k.x + k.w / 2 - 1, H - 6, 2, 3); }
    }
  }
  const x0 = map.keys.get(lo)?.x ?? 0;
  const kh = map.keys.get(hi);
  const x1 = kh ? kh.x + kh.w : W;
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x0 + 1, 1, x1 - x0 - 2, H - 2);
  // rozsah skladby
  const s0 = map.keys.get(songLo), s1 = map.keys.get(songHi);
  if (s0 && s1) {
    ctx.fillStyle = c.accent;
    ctx.fillRect(s0.x, H - 2, s1.x + s1.w - s0.x, 2);
  }
  return map;
}

// Casova osa ve dvou patrech:
//  - prehled cele skladby (tenky pruh) s oknem, ktere ukazuje priblizeny usek,
//  - detail po taktech: kazdy takt je bunka s cislem a nahledem not, usek s uchyty, pozice.
export const HANDLE = 8;                  // sirka uchytu useku v px (i pro klikani)

interface TimeView { notes: Note[]; now: number; loop: Loop | null; loopOn: boolean; t0: number; t1: number; lo: number; hi: number }
export function drawOverview(canvas: HTMLCanvasElement, { notes, duration, now, loop, loopOn, t0, t1, lo, hi }: TimeView & { duration: number }) {
  const { ctx, W, H } = fitCanvas(canvas);
  const c = colors();
  ctx.clearRect(0, 0, W, H);
  const x = (t: number) => (t / (duration || 1)) * W;
  const range = Math.max(1, hi - lo);
  for (const n of notes) {
    ctx.fillStyle = n.h === 'L' ? c.L : c.R;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x(n.s), H - 2 - ((n.p - lo) / range) * (H - 4), Math.max(1, x(n.e) - x(n.s)), 1);
  }
  ctx.globalAlpha = 1;
  if (loop) {
    ctx.fillStyle = loopOn ? 'rgba(255,79,31,0.35)' : 'rgba(239,233,220,0.12)';
    ctx.fillRect(x(loop.a), 0, Math.max(2, x(loop.b) - x(loop.a)), H);
  }
  if (t1 - t0 < duration - 1e-3) {                           // okno priblizeni
    ctx.fillStyle = 'rgba(239,233,220,0.10)';
    ctx.fillRect(x(t0), 0, x(t1) - x(t0), H);
    ctx.strokeStyle = 'rgba(239,233,220,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x(t0)) + 0.5, 0.5, Math.max(2, x(t1) - x(t0) - 1), H - 1);
  }
  ctx.fillStyle = c.paper;
  ctx.fillRect(x(now) - 0.5, 0, 1, H);
}

export function drawBars(canvas: HTMLCanvasElement, { notes, bars, meter, t0, t1, now, loop, loopOn, lo, hi }: TimeView & { bars: number[]; meter: number }) {
  const { ctx, W, H } = fitCanvas(canvas);
  const c = colors();
  ctx.clearRect(0, 0, W, H);
  const span = t1 - t0 || 1;
  const x = (t: number) => ((t - t0) / span) * W;
  const range = Math.max(1, hi - lo);
  const top = 16;
  let cur = 0;
  while (cur + 2 < bars.length && bars[cur + 1] <= now) cur++;
  const minCell = Math.min(...bars.slice(1).map((b, i) => x(b) - x(bars[i])).filter((w) => w > 0), 999);
  const labelEvery = [1, 2, 4, 8, 16].find((k) => minCell * k >= 22) || 32;

  ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  for (let i = 0; i < bars.length - 1; i++) {
    const xa = x(bars[i]), xb = x(bars[i + 1]);
    if (xb < 0 || xa > W) continue;
    const inLoop = loop && i >= loop.from && i < loop.to;
    ctx.fillStyle = i === cur ? 'rgba(239,233,220,0.09)' : i % 2 ? 'rgba(239,233,220,0.025)' : 'rgba(239,233,220,0.045)';
    ctx.fillRect(xa + 0.5, 0, Math.max(0, xb - xa - 1), H);
    if (inLoop) {                                              // usek od noty k note muze zabrat jen cast taktu
      const la = Math.max(xa, x(loop.a)), lb = Math.min(xb, x(loop.b));
      ctx.fillStyle = loopOn ? 'rgba(255,79,31,0.18)' : 'rgba(239,233,220,0.08)';
      ctx.fillRect(la + 0.5, 0, Math.max(0, lb - la - 1), H);
    }
    if (xb - xa >= 48 && meter > 1) {                          // doby
      ctx.fillStyle = 'rgba(239,233,220,0.08)';
      for (let k = 1; k < meter; k++) ctx.fillRect(Math.round(xa + ((xb - xa) * k) / meter), top, 1, H - top);
    }
    if (i % labelEvery === 0) {
      ctx.fillStyle = i === cur ? c.paper : inLoop && loopOn ? c.accent : c.muted;
      ctx.fillText(String(i + 1), xa + 4, 3);
    }
  }
  for (const n of notes) {                                     // nahled not
    if (n.e < t0 || n.s > t1) continue;
    ctx.fillStyle = n.h === 'L' ? c.L : c.R;
    ctx.globalAlpha = n.s < now ? 0.9 : 0.45;
    ctx.fillRect(x(n.s), H - 3 - ((n.p - lo) / range) * (H - top - 6), Math.max(1.5, x(n.e) - x(n.s) - 1), 2);
  }
  ctx.globalAlpha = 1;
  if (loop) {                                                  // uchyty useku
    ctx.fillStyle = loopOn ? c.accent : 'rgba(239,233,220,0.5)';
    for (const hx of [x(loop.a), x(loop.b)]) {
      if (hx < -HANDLE || hx > W + HANDLE) continue;
      ctx.fillRect(hx - 1, 0, 2, H);
      roundRect(ctx, hx - HANDLE / 2, H / 2 - 10, HANDLE, 20, 2);
      ctx.fill();
    }
    ctx.fillStyle = loopOn ? '#1a0b05' : '#0c0b09';
    for (const hx of [x(loop.a), x(loop.b)]) { ctx.fillRect(hx - 1.5, H / 2 - 4, 1, 8); ctx.fillRect(hx + 0.5, H / 2 - 4, 1, 8); }
  }
  ctx.fillStyle = c.paper;
  ctx.fillRect(x(now) - 0.75, 0, 1.5, H);
}

// Editor useku: vsechny takty jako dlazdice v radcich (cislo + nahled not), vyber, aktualni takt.
export function drawBarGrid(canvas: HTMLCanvasElement, { notes, bars, cols, cellH, sel, cur, lo, hi }: {
  notes: Note[]; bars: number[]; cols: number; cellH: number; sel: { from: number; to: number } | null; cur: number; lo: number; hi: number;
}) {
  const n = bars.length - 1;
  const rows = Math.ceil(n / cols);
  canvas.style.height = `${rows * cellH}px`;
  const { ctx, W } = fitCanvas(canvas);
  const c = colors();
  const cw = W / cols;
  ctx.clearRect(0, 0, W, rows * cellH);
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < n; i++) {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * cellH;
    const inSel = sel && i >= sel.from && i < sel.to;
    ctx.fillStyle = inSel ? 'rgba(255,79,31,0.22)' : i === cur ? 'rgba(239,233,220,0.12)' : 'rgba(239,233,220,0.04)';
    roundRect(ctx, x + 2, y + 2, cw - 4, cellH - 4, 6);
    ctx.fill();
    if (inSel) { ctx.strokeStyle = c.accent; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.fillStyle = inSel ? c.accent : i === cur ? c.paper : c.muted;
    ctx.font = '500 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(i + 1), x + 8, y + 7);
    const a = bars[i], b = bars[i + 1], top = y + 24, h = cellH - 32;
    for (const nt of notes) {
      if (nt.e <= a || nt.s >= b) continue;
      ctx.fillStyle = nt.h === 'L' ? c.L : c.R;
      const x0 = x + 6 + Math.max(0, (nt.s - a) / (b - a)) * (cw - 12);
      const x1 = x + 6 + Math.min(1, (nt.e - a) / (b - a)) * (cw - 12);
      ctx.fillRect(x0, top + h - ((nt.p - lo) / range) * h, Math.max(1.5, x1 - x0 - 1), 2);
    }
  }
}
