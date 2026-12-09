// Zakladni hudebni pomucky sdilene vsemi moduly.
import type { MusicKey, Note, OnsetGroup } from './types';

export type Naming = 'intl' | 'cz' | 'solfege';

export const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlack = (p: number): boolean => BLACK.has(((p % 12) + 12) % 12);

const NAMES: Record<Naming, string[]> = {
  // mezinarodni: B = si
  intl: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'],
  // cesky: H = si, B = si-bemol
  cz: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B', 'H'],
  solfege: ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'],
};

// Tvary s becky pro toniny s predznamenanim b (F, B, Es... dur / d, g, c... moll).
const FLATS: Record<Naming, string[]> = {
  intl: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'],
  cz: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B', 'H'],
  solfege: ['Do', 'Re♭', 'Re', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'],
};

// Ma tonina predznamenani s becky? (tonic 0-11, mode 'dur' | 'moll')
export function usesFlats(key: Pick<MusicKey, 'tonic' | 'mode'> | null | undefined): boolean {
  if (!key) return false;
  const major = key.mode === 'dur' ? key.tonic : (key.tonic + 3) % 12;
  return [5, 10, 3, 8, 1, 6].includes(major);
}

export function noteName(p: number, system: Naming = 'intl', withOctave = false, flats = false): string {
  const n = (flats ? FLATS : NAMES)[system][((p % 12) + 12) % 12];
  return withOctave ? n + (Math.floor(p / 12) - 1) : n;
}

// Seskupi noty do "udalosti" = noty, ktere zacinaji (skoro) soucasne.
export function onsetGroups(notes: Note[], tol = 0.035): OnsetGroup[] {
  const sorted = [...notes].sort((a, b) => a.s - b.s || a.p - b.p);
  const groups: OnsetGroup[] = [];
  for (const n of sorted) {
    const g = groups[groups.length - 1];
    if (g && n.s - g.t <= tol) g.notes.push(n);
    else groups.push({ t: n.s, notes: [n] });
  }
  return groups;
}

export const clone = (notes: Note[]): Note[] => notes.map((n) => ({ ...n }));
export const songEnd = (notes: Note[]): number => notes.reduce((m, n) => Math.max(m, n.e), 0);
