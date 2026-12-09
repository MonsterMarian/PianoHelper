// Nastaveni uzivatele v localStorage (jen pohodli; bez localStorage vse funguje s vychozimi hodnotami).
import { useCallback, useState } from 'react';
import { LEVELS, STEP_ORDER, type StepKey } from './lib/arrange';
import { PIANOS } from './lib/audio';
import type { Naming } from './lib/music';
import type { HandKey } from './lib/types';

export interface View { width: number; pps: number; fall: number; kb: number }
export const VIEW_DEFAULT: View = { width: 100, pps: 160, fall: 100, kb: 22 };
export const COLOR_DEFAULT: Record<HandKey, string> = { R: '#f2b134', L: '#4fc4b8' };

export interface Prefs {
  step: StepKey;
  song?: string;
  octave: number;
  range: string;
  custom: { lo: number; hi: number } | null;
  view: View;
  letters: boolean;
  fingers: boolean;
  handPos: boolean;
  ahead: number;
  colors?: Partial<Record<HandKey, string>>;
  piano: string;
  showHand: 'both' | HandKey;
  echo: boolean;
  mineR: boolean;
  mineL: boolean;
  wait: boolean;
  naming: Naming;
  levels2: true;
}

const KEY = 'pianohelper';

function load(): Prefs {
  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* soukrome okno */ }
  // obtiznosti 2.0: original je uroven 3 (driv 4) - prevest ulozenou volbu
  let level = typeof raw.level === 'number' ? raw.level : undefined;
  if (level && !raw.levels2) level = ({ 1: 1, 2: 2, 3: 2, 4: 3, 5: 5 } as Record<number, number>)[level] || 3;
  // obtiznosti 3.0: uklada se krok zebriku (napr. 'original'), cislo urovne zavisi na skladbe
  const step = STEP_ORDER.includes(raw.step as StepKey) ? raw.step as StepKey : LEVELS[(level || 3) - 1].key;
  const r = raw as Partial<Prefs>;
  return {
    step,
    song: r.song,
    octave: r.octave ?? 4,
    range: r.range ?? '61',
    custom: r.custom ?? null,
    view: { ...VIEW_DEFAULT, ...(r.view || {}) },
    letters: r.letters ?? true,
    fingers: r.fingers ?? false,
    handPos: r.handPos ?? true,
    ahead: r.ahead ?? 1.5,
    colors: r.colors,
    piano: PIANOS.some((x) => x.id === r.piano) ? r.piano! : 'salamander',
    showHand: r.showHand ?? 'both',
    echo: r.echo ?? true,
    mineR: r.mineR ?? false,
    mineL: r.mineL ?? false,
    wait: r.wait ?? false,
    naming: r.naming ?? 'intl',
    levels2: true,
  };
}

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState(load);
  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* soukrome okno */ }
      return next;
    });
  }, []);
  return [prefs, update];
}
