// Male casti UI, ktere se meni s prehravanim (cas, akord, cekani, rozsah). Ctou se kazdy snimek
// pres useFrame, takze se pri hrani neprekresluje cela aplikace.
import { fmt, useFrame } from '../frame';
import { isBlack, noteName, type Naming } from '../lib/music';
import type { Player } from '../lib/audio';
import type { Chord, Note } from '../lib/types';

export function Clock({ player, duration }: { player: Player; duration: number }) {
  const now = useFrame(() => fmt(player.now()));
  return <output className="readout">{now}<span>/ {fmt(duration)}</span></output>;
}

export function StageClock({ player }: { player: Player }) {
  const now = useFrame(() => fmt(player.now()));
  return <output className="readout small">{now}</output>;
}

export function ChordName({ player, chords }: { player: Player; chords: Chord[] }) {
  const name = useFrame(() => {
    const now = player.now();
    return chords.find((c) => c.s <= now && c.e > now)?.name ?? '';
  });
  return <div className="chord" aria-hidden="true">{name}</div>;
}

export function WaitHud({ player, naming, flats }: { player: Player; naming: Naming; flats: boolean }) {
  const text = useFrame(() => {
    const w = player.waitOn && player.playing ? player.waiting : null;
    return w ? [...w.pitches].sort((a, b) => a - b).map((p) => noteName(p, naming, false, flats)).join(' ') : null;
  });
  return (
    <div className="wait-hud" hidden={text === null}>
      <span className="eyebrow">Zahraj</span>
      <span className="wait-notes">{text}</span>
    </div>
  );
}

// Rozsah, ktery hudba potrebuje, vs. zobrazena klaviatura
export function RangeWarning({ notes, lo, hi, onFit }: { notes: Note[]; lo: number; hi: number; onFit: () => void }) {
  let vlo = lo, vhi = hi;
  while (isBlack(vlo)) vlo--;
  while (isBlack(vhi)) vhi++;
  const out = notes.filter((n) => n.p < vlo || n.p > vhi);
  const text = out.length
    ? `⚠ ${out.length} not mimo klaviaturu (${noteName(Math.min(...out.map((n) => n.p)), 'intl', true)}–${noteName(Math.max(...out.map((n) => n.p)), 'intl', true)})`
    : '';
  return (
    <div className="range-warn" hidden={!text} role="status">
      <span>{text}</span>
      <button className="key-btn" type="button" onClick={onFit}>Zobrazit celé</button>
    </div>
  );
}
