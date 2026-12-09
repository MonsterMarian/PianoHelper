// Spolecne typy prehravace.

export type HandKey = 'L' | 'R';
/** '' = ruka zatim neni urcena (rozdeli ji splitHands). */
export type Hand = HandKey | '';

export interface Note {
  p: number;            // MIDI vyska
  s: number;            // zacatek (s)
  e: number;            // konec (s)
  h?: Hand;
  f?: number;           // prst 1-5 (0 = zadny)
  v?: number;           // sila uhozu 0-1
  moved?: boolean;      // presunuta do druhe ruky (rebalanceHands)
  added?: boolean;      // pridana aranzmanem (Pokrocile, Mistr)
  fixF?: number;        // doporuceny prst z aranzma
}

export interface Grid {
  beats: number[];      // casy dob, beats[0] = prvni doba taktu
  meter: number;
  beat: number;         // median delky doby
  downbeat?: number;
  confidence?: number;
}

export interface MusicKey { tonic: number; mode: 'dur' | 'moll'; score: number; name: string }

export interface Chord { s: number; e: number; si: number; root: number; quality: string; tones: number[]; name: string }

/** Usek na opakovani: takty [from, to) a casy a..b; free = okraje nejsou na hranach taktu. */
export interface Loop { from: number; to: number; a: number; b: number; free?: boolean }

/** Usek, jak ho pouziva prehravac: pre = predehra pred usekem (s). */
export interface PlayerLoop { a: number; b: number; pre: number }

export interface OnsetGroup { t: number; notes: Note[] }
