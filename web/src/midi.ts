// Import .mid: stopy -> noty, ruka podle nazvu stopy (nebo vyssi stopa = prava).
import { Midi } from '@tonejs/midi';
import type { Hand, Note } from './lib/types';

export function midiToNotes(buf: ArrayBuffer): Note[] {
  const midi = new Midi(buf);
  const tracks = midi.tracks.filter((t) => t.notes.length && t.channel !== 9);
  const avg = (t: (typeof tracks)[number]) => t.notes.reduce((a, n) => a + n.midi, 0) / t.notes.length;
  const hand = (t: (typeof tracks)[number]): Hand => (/left|lev|\blh\b|bass/i.test(t.name) ? 'L' : /right|prav|\brh\b|melod/i.test(t.name) ? 'R' : '');
  let hands = tracks.map(hand);
  if (hands.every((h) => !h) && tracks.length === 2) hands = avg(tracks[0]) >= avg(tracks[1]) ? ['R', 'L'] : ['L', 'R'];
  return tracks.flatMap((t, i) => t.notes.map((n) => ({ p: n.midi, s: n.time, e: n.time + n.duration, h: hands[i] || '' })));
}
