import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { arrange, LEVELS, levelsFor, STEP_ORDER, type Level } from './lib/arrange';
import { estimateGrid, chordTrack, detectKey } from './lib/analysis';
import { Player } from './lib/audio';
import { draw, drawOverview, drawBars, drawKeyMap, layoutKeys, keyRange, HANDLE, resetColors } from './lib/render';
import { barTimes, barAt, loopBars, loopTimes, nearestOnset, shiftByNotes, shiftLoop } from './lib/loop';
import { songEnd, isBlack, usesFlats } from './lib/music';
import { toMusicXML } from './lib/musicxml';
import { keyboardInput, midiInput, type OnNote } from './lib/input';
import { fingerTargets } from './lib/hands';
import { parseTitle } from './lib/titles';
import type { Chord, Grid, HandKey, Loop, MusicKey, Note } from './lib/types';
import { COLOR_DEFAULT, usePrefs, VIEW_DEFAULT, type Prefs, type View } from './prefs';
import { frameTick } from './frame';
import { midiToNotes } from './midi';
import { LibraryDialog, type SongMeta } from './components/LibraryDialog';
import { SettingsDialog } from './components/SettingsDialog';
import { LoopEditor } from './components/LoopEditor';
import { ChordName, Clock, RangeWarning, StageClock, WaitHud } from './components/Live';

const player = new Player();

interface Song { title: string; base: Note[]; grid: Grid; chords: Chord[]; key: MusicKey; levels: Level[]; cache: Map<number, Note[]> }

declare global { interface Window { pianoHelper?: unknown } }

const PIANO_CODES = /^(Key[AWSEDFTGYHUJKOLPZX]|Semicolon)$/;
// barvy not (tmavsi odstin pro cerne klavesy se dopocita)
const darker = (hex: string, k = 0.72) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
// vyrez klaviatury: aspon oktava, okraje na bilych klavesach
const snap = (lo: number, hi: number) => {
  lo = Math.max(21, Math.min(lo, 96)); hi = Math.min(108, Math.max(hi, lo + 12));
  while (isBlack(lo)) lo--;
  while (isBlack(hi)) hi++;
  return { lo, hi };
};

export function App() {
  const [prefs, setPref] = usePrefs();
  const [library, setLibrary] = useState<SongMeta[]>([]);
  const [file, setFile] = useState('');
  const [song, setSongState] = useState<Song | null>(null);
  const [level, setLevelState] = useState(3);
  const [message, setMessage] = useState('');
  const [loop, setLoopState] = useState<Loop | null>(null);
  const [loopOn, setLoopOn] = useState(false);
  const [lenSel, setLenSel] = useState('2');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(0.8);
  const [viewOpen, setViewOpen] = useState(false);
  const [stageMode, setStageModeState] = useState(false);
  const [dialog, setDialog] = useState<'library' | 'settings' | 'loop' | null>(null);
  const [pianoStatus, setPianoStatus] = useState('');
  const [midiStatus, setMidiStatus] = useState('');

  const stage = useRef<HTMLCanvasElement>(null);
  const tl = useRef<HTMLCanvasElement>(null);
  const ov = useRef<HTMLCanvasElement>(null);
  const km = useRef<HTMLCanvasElement>(null);
  const pressed = useRef(new Map<number, 'ok' | 'wrong'>());
  const lookahead = useRef(3);

  // ── Odvozene hodnoty ──────────────────────────────────────────────────────
  const levels = song?.levels ?? LEVELS;
  const notes = useMemo(() => {
    if (!song) return [];
    let n = song.cache.get(level);
    if (!n) { n = arrange(song.base, song.levels[level - 1].key, song.grid); song.cache.set(level, n); }
    return n;
  }, [song, level]);
  const [songLo, songHi] = useMemo(() => {
    if (!notes.length) return [60, 72];
    let a = Infinity, b = -Infinity;
    for (const n of notes) { a = Math.min(a, n.p); b = Math.max(b, n.p); }
    return [a, b];
  }, [notes]);
  const duration = useMemo(() => songEnd(notes), [notes]);
  const bars = useMemo(() => (song ? barTimes(song.grid, Math.max(duration, songEnd(song.base))) : [0, 1]), [song, duration]);
  const onsets = useMemo(() => [...new Set(notes.map((n) => n.s))].sort((x, y) => x - y), [notes]);
  const [lo, hi] = keyRange(prefs.range, songLo, songHi, prefs.custom);
  // zobrazit jen jednu ruku (jen vzhled - zvuk se nemeni)
  const shown = useMemo(() => (prefs.showHand === 'both' ? notes : notes.filter((n) => (n.h === 'L' ? 'L' : 'R') === prefs.showHand)), [notes, prefs.showHand]);
  const flats = usesFlats(song?.key);
  const pre = Math.min(1.5, song?.grid.beat ?? 0.5);       // predehra = jedna doba pred usekem
  const songStop = bars[bars.length - 1];

  // Aktualni stav pro smycku kresleni a posluchace udalosti (ty se registruji jen jednou).
  const L = useRef({ song, notes, shown, bars, duration, lo, hi, songLo, songHi, loop, loopOn, prefs, flats });
  L.current = { song, notes, shown, bars, duration, lo, hi, songLo, songHi, loop, loopOn, prefs, flats };

  // ── Prehravac ─────────────────────────────────────────────────────────────
  useEffect(() => { player.piano = prefs.piano; player.onEnd = () => setPlaying(false); }, []);
  useEffect(() => { player.setNotes(notes); }, [notes]);
  useEffect(() => { player.setMute('R', prefs.mineR); }, [prefs.mineR]);
  useEffect(() => { player.setMute('L', prefs.mineL); }, [prefs.mineL]);
  useEffect(() => { player.setWait(prefs.wait); }, [prefs.wait]);
  useEffect(() => { player.setVolume(volume); }, [volume]);
  useEffect(() => { player.setSpeed(speed); }, [speed]);
  useEffect(() => { document.title = song ? `${parseTitle(song.title).name} — PianoHelper` : 'PianoHelper'; }, [song]);
  useEffect(() => {
    const col = { ...COLOR_DEFAULT, ...(prefs.colors || {}) };
    const root = document.documentElement.style;
    root.setProperty('--rh', col.R); root.setProperty('--rh-deep', darker(col.R));
    root.setProperty('--lh', col.L); root.setProperty('--lh-deep', darker(col.L));
    resetColors();
  }, [prefs.colors]);

  function togglePlay() {
    if (!L.current.song) return;
    if (player.playing) player.pause();
    else {
      const l = player.loop;
      if (l && (player.now() < l.a - l.pre - 0.01 || player.now() >= l.b)) player.seek(l.a - l.pre);
      player.play();
    }
    setPlaying(player.playing);
  }

  // ── Knihovna ──────────────────────────────────────────────────────────────
  function setSong(title: string, raw: Note[]) {
    player.pause();
    setPlaying(false);
    const base: Note[] = raw.map((n): Note => ({ p: n.p, s: n.s, e: n.e, h: n.h || '' })).filter((n) => n.e > n.s);
    if (!base.length) { setMessage('Skladba neobsahuje žádné noty.'); return; }
    const grid = estimateGrid(base);
    const lv = levelsFor(base);
    // ulozeny krok (nebo nejblizsi, ktery skladba ma - tezka skladba nema "Mistr")
    const want = STEP_ORDER.indexOf(L.current.prefs.step);
    const pick = lv.reduce((b, l) => (Math.abs(STEP_ORDER.indexOf(l.key) - want) < Math.abs(STEP_ORDER.indexOf(b.key) - want) ? l : b));
    setSongState({ title, base, grid, chords: chordTrack(base, grid, songEnd(base)), key: detectKey(base), levels: lv, cache: new Map() });
    setLevelState(pick.id);
    applyLoop(null, false);
    setMessage('');
    player.seek(Math.max(0, base[0].s - 1));
  }

  async function loadSongFile(f: string) {
    try {
      const s = await (await fetch(`songs/${encodeURIComponent(f)}`)).json();
      setPref({ song: f });
      setFile(f);
      setSong(s.title, s.notes);
    } catch (e) { setMessage(`Skladbu se nepodařilo načíst: ${(e as Error).message}`); }
  }

  async function loadIndex(select?: string) {
    let lib: SongMeta[] = [];
    try { lib = await (await fetch('songs/index.json', { cache: 'no-store' })).json(); } catch { lib = []; }
    setLibrary(lib);
    // prvni navsteva: demo, at je hned co hrat
    const pick = select || L.current.prefs.song || lib.find((s) => s.file === 'oda-na-radost.json')?.file || lib[0]?.file;
    if (pick && lib.some((s) => s.file === pick)) await loadSongFile(pick);
    else if (!L.current.song) setMessage('Knihovna je prázdná. Otevři MIDI soubor, nebo převeď video z YouTube.');
  }
  useEffect(() => { loadIndex(); }, []);

  async function openFile(f: File) {
    try {
      setFile('');
      if (/\.json$/i.test(f.name)) {
        const s = JSON.parse(await f.text());
        setSong(s.title || f.name, s.notes);
      } else {
        setSong(f.name.replace(/\.midi?$/i, ''), midiToNotes(await f.arrayBuffer()));
      }
    } catch (e) { setMessage(`Soubor nejde otevřít: ${(e as Error).message}`); }
  }

  function stepSong(dir: number) {
    if (!library.length) return;
    const i = library.findIndex((x) => x.file === file);
    loadSongFile(library[(i + dir + library.length) % library.length].file);
  }

  function setLevel(id: number) {
    if (!levels[id - 1]) return;
    setLevelState(id);
    setPref({ step: levels[id - 1].key });
  }

  function exportXml() {
    if (!song || !notes.length) return;
    const lvName = levels[level - 1].name;
    const name = parseTitle(song.title).name;                     // bez "EASY Piano Tutorial..."
    const xml = toMusicXML(notes, song.grid, `${name} (${lvName})`, song.key);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml' }));
    a.download = `${name.replace(/[\\/:*?"<>|]+/g, '').slice(0, 80)} - ${lvName}.musicxml`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ── Usek na opakovani: po taktech (from..to = indexy taktu, to exkluzivne),
  // nebo od noty k note (free: a, b = zacatky not, from..to = takty, ktere pokryva) ──
  function applyLoop(l: Loop | null, on: boolean) {
    setLoopState(l);
    setLoopOn(on);
    // prehravac ho potrebuje hned (skok na zacatek useku ve stejnem kliknuti)
    player.loop = on && l ? { a: l.a, b: l.b, pre } : null;
  }
  const setLoop = (from: number, to: number, on = true) => applyLoop(loopBars(bars, from, to), on);
  const setLoopTimes = (a: number, b: number, on = true) => applyLoop(loopTimes(bars, a, b), on);
  // zmena obtiznosti muze zmenit takty -> usek se na ne znovu prichyti
  const lastBars = useRef(bars);
  useEffect(() => {
    if (lastBars.current === bars) return;
    lastBars.current = bars;
    if (loop) applyLoop(loop.free ? loopTimes(bars, loop.a, loop.b) : loopBars(bars, loop.from, loop.to), loopOn);
  }, [bars]);

  const lenValue = loop ? (!loop.free && [1, 2, 4, 8].includes(loop.to - loop.from) ? String(loop.to - loop.from) : 'custom') : lenSel;
  const loopLen = Number(lenValue) || 2;
  const currentBar = () => barAt(bars, player.now() + 0.05);
  // "takt.doba" casu t (konec taktu = 1. doba dalsiho)
  const barBeat = (t: number) => {
    const i = barAt(bars, t + 1e-3);
    if (t >= bars[i + 1] - 1e-3) return `${i + 2}.1`;
    return `${i + 1}.${Math.floor(((t - bars[i]) / (bars[i + 1] - bars[i])) * (song?.grid.meter ?? 4) + 1e-3) + 1}`;
  };
  const loopInfo = !loop ? 'Takty —' : loop.free ? `Úsek ${barBeat(loop.a)}–${barBeat(loop.b)}`
    : loop.to - loop.from === 1 ? `Takt ${loop.from + 1}` : `Takty ${loop.from + 1}–${loop.to}`;

  function jumpToLoop() {
    const l = player.loop;
    if (!l) return;
    player.seek(l.a - l.pre);
    showInTimeline(l.a - l.pre);             // tlacitka useku: osa ukaze novy usek
  }
  function loopButton() {
    if (!loop) { setLoop(currentBar(), currentBar() + loopLen); jumpToLoop(); return; }
    applyLoop(loop, !loopOn);
    if (!loopOn && (player.now() < loop.a - 2 || player.now() >= loop.b)) jumpToLoop();
  }
  // Od / Do: okraj useku na note, kde prave jsem (Od = nota, ktera prave zni; Do = az za ni)
  function loopFromHere() {
    const now = player.now() + 0.05;
    const a = nearestOnset(onsets.filter((s) => s <= now), now) ?? onsets[0];
    if (a === undefined) return;
    const b = loop && loop.b > a + 1e-3 ? loop.b : bars[Math.min(bars.length - 1, barAt(bars, a) + loopLen)];
    setLoopTimes(a, b);
  }
  function loopToHere() {
    if (!onsets.length) return;
    const now = player.now() + 0.05;
    const b = onsets.find((s) => s > now) ?? songStop;
    const a = loop && loop.a < b - 1e-3 ? loop.a : bars[barAt(bars, now)];
    setLoopTimes(a, b);
    jumpToLoop();
  }
  function stepLoop(dir: number) {
    // vypnuty (nebo zadny) usek -> novy usek tam, kde prave jsem; jinak posun o delku useku
    if (!loop || !loopOn) {
      const len = loop ? loop.to - loop.from : loopLen;
      setLoop(currentBar(), currentBar() + len);
    } else if (loop.free) setLoopTimes(...shiftByNotes(onsets, songStop, loop, dir));
    else { const next = shiftLoop(bars, loop, dir); setLoop(next.from, next.to); }
    jumpToLoop();
  }

  // ── Casova osa: prehled cele skladby + detail po taktech ────────────────────
  // Detail ukazuje okno [t0, t0 + span]. Kdyz pozice z okna uteče, osa se "prelistuje" dal
  // (jako v hudebnich programech); po rucnim posunu chvili ne, at uzivatele neprepere.
  const tlView = useRef({ t0: 0, span: 0, zoomBars: null as number | null, manualUntil: 0 });
  const drag = useRef<{ part: 'a' | 'b' | 'none'; a: number; b: number } | null>(null);
  const ovDrag = useRef<{ grab: number } | null>(null);
  const tlWidth = () => tl.current?.clientWidth || 1;
  const avgBar = () => { const b = L.current.bars; return b.length > 1 ? (b[b.length - 1] - b[0]) / (b.length - 1) : 2; };
  function viewSpan() {
    // vychozi priblizeni: takt aspon ~56 px; uzivatel meni kolecko / + -
    const n = tlView.current.zoomBars ?? Math.max(6, Math.round(tlWidth() / 56));
    return Math.min(L.current.duration || 1, n * avgBar());
  }
  function clampView() {
    const v = tlView.current;
    v.span = viewSpan();
    v.t0 = Math.max(0, Math.min(v.t0, (L.current.duration || 0) - v.span));
  }
  function showInTimeline(t: number) {
    const v = tlView.current;
    if (t < v.t0 || t > v.t0 + v.span * 0.95) v.t0 = t - v.span * 0.1;
    clampView();
  }
  const manualPan = () => { tlView.current.manualUntil = performance.now() + 4000; };
  function zoom(factor: number, anchorX = tlWidth() * 0.25) {
    const v = tlView.current;
    const tAnchor = v.t0 + (anchorX / tlWidth()) * v.span;
    const total = Math.max(1, L.current.bars.length - 1);
    const cur = v.zoomBars ?? Math.max(6, Math.round(tlWidth() / 56));
    v.zoomBars = Math.max(2, Math.min(total, Math.round(cur * factor) + (factor > 1 ? 1 : 0)));
    v.span = viewSpan();
    v.t0 = tAnchor - (anchorX / tlWidth()) * v.span;
    clampView();
  }
  useEffect(() => {
    const el = tl.current!;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) || ev.shiftKey) {        // posun do strany = odemknout
        manualPan();
        tlView.current.t0 += ((ev.shiftKey ? ev.deltaY : ev.deltaX) / tlWidth()) * tlView.current.span;
        clampView();
      } else zoom(ev.deltaY > 0 ? 1.25 : 1 / 1.25, ev.offsetX);
    };
    el.addEventListener('wheel', onWheel, { passive: false });         // React onWheel je pasivni
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const tlX = (ev: RPointerEvent) => ev.clientX - tl.current!.getBoundingClientRect().left;
  const tlTime = (x: number) => Math.max(0, Math.min(duration, tlView.current.t0 + (x / tlWidth()) * tlView.current.span));
  const tlPx = (t: number) => ((t - tlView.current.t0) / (tlView.current.span || 1)) * tlWidth();
  function hitTest(x: number): 'a' | 'b' | 'none' {
    if (!loop) return 'none';
    if (Math.abs(x - tlPx(loop.a)) <= HANDLE) return 'a';
    if (Math.abs(x - tlPx(loop.b)) <= HANDLE) return 'b';
    return 'none';
  }
  function scrubTo(t: number) {
    if (loopOn && loop && (t < loop.a - pre || t >= loop.b)) applyLoop(loop, false);
    player.seek(t);
  }
  // Na ose jedno gesto = jedna vec: klik / tazeni = posun v case, uchyty = okraje useku.
  // Vytvoreni a presun useku je ve velkem editoru (tlacitko "Vybrat usek" nebo dvojklik).
  function tlDown(ev: RPointerEvent<HTMLCanvasElement>) {
    const x = tlX(ev);
    drag.current = { part: hitTest(x), a: loop?.a ?? 0, b: loop?.b ?? 0 };
    ev.currentTarget.setPointerCapture(ev.pointerId);
    if (drag.current.part === 'none') scrubTo(tlTime(x));
  }
  function tlMove(ev: RPointerEvent<HTMLCanvasElement>) {
    const x = tlX(ev);
    const d = drag.current;
    if (!d) { ev.currentTarget.style.cursor = hitTest(x) === 'none' ? 'pointer' : 'ew-resize'; return; }
    manualPan();                                                  // behem tazeni osa neujizdi
    if (d.part === 'none') { scrubTo(tlTime(x)); return; }
    // uchyty se prichyti na zacatek nejblizsi noty (konec i na konec skladby), ne na takt
    const t = tlTime(x);
    if (d.part === 'a') setLoopTimes(nearestOnset(onsets.filter((s) => s < d.b - 1e-3), t) ?? d.a, d.b);
    else setLoopTimes(d.a, nearestOnset([...onsets, songStop].filter((s) => s > d.a + 1e-3), t) ?? d.b);
  }
  function tlUp() {
    if (drag.current && drag.current.part !== 'none') jumpToLoop();
    drag.current = null;
  }

  // prehled: tazeni okna = posun detailu (odemkne), klik vedle = skok
  const ovTime = (ev: RPointerEvent) => Math.max(0, Math.min(1, (ev.clientX - ov.current!.getBoundingClientRect().left) / ov.current!.clientWidth)) * duration;
  function ovDown(ev: RPointerEvent<HTMLCanvasElement>) {
    const t = ovTime(ev), v = tlView.current;
    if (t >= v.t0 && t <= v.t0 + v.span && v.span < duration) {
      ovDrag.current = { grab: t - v.t0 };
      manualPan();
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } else {
      if (loopOn && loop && (t < loop.a || t >= loop.b)) applyLoop(loop, false);
      player.seek(t);
      showInTimeline(t);
    }
  }
  function ovMove(ev: RPointerEvent) {
    if (!ovDrag.current) return;
    tlView.current.t0 = ovTime(ev) - ovDrag.current.grab;
    manualPan();
    clampView();
  }

  // ── Pohled: vyrez klaviatury, sirka piana, delka not, vyska padu (jen vizualni) ──
  // minimapa: tazeni = posun vyrezu, tazeni za okraj = velikost, klik vedle = skok
  const kmDrag = useRef<{ mode: 'lo' | 'hi' | 'pan'; grab: number; width: number } | null>(null);
  const kmPitch = (ev: RPointerEvent) => {
    const r = km.current!.getBoundingClientRect();
    const x = ev.clientX - r.left;
    for (const [p, k] of layoutKeys(21, 108, r.width).keys) if (!k.black && x >= k.x && x < k.x + k.w) return p;
    return x < 0 ? 21 : 108;
  };
  const setCustom = (c: { lo: number; hi: number }) => setPref({ custom: c, range: 'custom' });
  function kmDown(ev: RPointerEvent<HTMLCanvasElement>) {
    const p = kmPitch(ev);
    if (Math.abs(p - lo) <= 1) kmDrag.current = { mode: 'lo', grab: 0, width: 0 };
    else if (Math.abs(p - hi) <= 1) kmDrag.current = { mode: 'hi', grab: 0, width: 0 };
    else {
      let nlo = lo;
      if (p < lo || p > hi) {                                           // klik vedle -> vyrez se tam presune
        const w = hi - lo;
        nlo = Math.max(21, Math.min(108 - w, p - Math.round(w / 2)));
        setCustom(snap(nlo, nlo + w));
      }
      kmDrag.current = { mode: 'pan', grab: p - nlo, width: hi - lo };
    }
    ev.currentTarget.setPointerCapture(ev.pointerId);
  }
  function kmMove(ev: RPointerEvent) {
    const d = kmDrag.current;
    if (!d) return;
    const p = kmPitch(ev);
    let a = lo, b = hi;
    if (d.mode === 'lo') a = Math.min(p, b - 12);
    else if (d.mode === 'hi') b = Math.max(p, a + 12);
    else { a = Math.max(21, Math.min(108 - d.width, p - d.grab)); b = a + d.width; }
    setCustom(snap(a, b));
  }
  const setView = (patch: Partial<View>) => setPref({ view: { ...prefs.view, ...patch } });

  // rezim jeviste = cela obrazovka + schovane ovladani (funguje i kdyz prohlizec fullscreen nedovoli)
  function setStageMode(on: boolean) {
    setStageModeState(on);
    if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  useEffect(() => { document.body.classList.toggle('stage-mode', stageMode); }, [stageMode]);
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setStageModeState(false); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // ── Zvuk piana ────────────────────────────────────────────────────────────
  async function changePiano(id: string) {
    setPref({ piano: id });
    setPianoStatus('Načítám zvuk…');
    player.ensureContext();
    const n = await player.setPiano(id);
    setPianoStatus(n ? 'Načteno.' : '');
  }
  async function pianoTest() {
    const ctx = player.ensureContext();
    await ctx.resume();
    await player.loadSamples();
    const t = ctx.currentTime + 0.05;
    [60, 64, 67, 72].forEach((p, i) => player.noteOn(p, t + i * 0.12, 1.4 - i * 0.12, 0.7));
  }

  // ── Hrani: MIDI klavir a klavesnice pocitace ────────────────────────────────
  useEffect(() => {
    const onNote: OnNote = (p, on, source) => {
      const { prefs: pr, notes: ns } = L.current;
      if (on) {
        const expected = player.waiting?.pitches.has(p) || ns.some((n) => n.p === p && Math.abs(n.s - player.now()) < 0.4);
        pressed.current.set(p, expected || !pr.wait ? 'ok' : 'wrong');
      } else pressed.current.delete(p);
      player.input(p, on, pr.echo && (source === 'keys' || source === 'midi'));
    };
    const stopKeys = keyboardInput(onNote, {
      isActive: () => L.current.prefs.wait && !document.querySelector('dialog[open]'),
      getOctave: () => L.current.prefs.octave,
      setOctave: (o) => { L.current.prefs = { ...L.current.prefs, octave: o }; setPref({ octave: o }); },   // plati hned, i pro dalsi klavesu ve stejnem okamziku
    });
    let stopMidi = () => {};
    let alive = true;
    midiInput(onNote).then(({ names, stop }) => {
      if (!alive) { stop(); return; }
      stopMidi = stop;
      setMidiStatus(names.length ? `Připojeno: ${names.join(', ')}.` : '');
    });
    return () => { alive = false; stopKeys(); stopMidi(); };
  }, [setPref]);

  // klavesove zkratky (posluchac jen jeden, vola vzdy aktualni onKey)
  function onKey(e: KeyboardEvent) {
    const t = e.target instanceof Element ? e.target : document.body;
    if (t.closest('input[type="text"], input[type="url"], select, textarea, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (prefs.wait && PIANO_CODES.test(e.code)) return;    // pismena patri klaviru
    const k = e.key.toLowerCase();
    if (k === ' ' && t.closest('button, input, summary')) return;            // mezernik tlacitko aktivuje samo
    if (k.startsWith('arrow') && t.matches('input[type="range"]')) return;   // sipky ovladaji posuvnik
    if (k === ' ') { e.preventDefault(); togglePlay(); }
    else if (k === 'arrowleft') {                                         // na zacatek taktu / predchozi takt
      const i = currentBar();
      player.seek(bars[player.now() - bars[i] > 0.4 ? i : Math.max(0, i - 1)]);
    }
    else if (k === 'arrowright') player.seek(bars[Math.min(bars.length - 2, currentBar() + 1)]);
    else if (k === '[') stepLoop(-1);
    else if (k === ']') stepLoop(1);
    else if (k === 'v') setViewOpen((o) => !o);
    else if (k === 'f') setStageMode(!stageMode);
    else if (k === 'escape' && stageMode) setStageMode(false);
    else if (k === 'l') loopButton();
    else if (k.length === 1 && k >= '1' && k <= '5') setLevel(Number(k));
    else if (k === 'p') setPref({ fingers: !prefs.fingers });
    else if (k === 'n') setPref({ letters: !prefs.letters });
    else if (k === 'r') setPref({ handPos: !prefs.handPos });
    else if (k === 'm') setPref({ wait: !prefs.wait });
    else if (k === 'k') setDialog('library');
    else return;
    setPlaying(player.playing);
  }
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);

  // ── Smycka vykreslovani ─────────────────────────────────────────────────────
  useEffect(() => {
    // tony, ktere hudba potrebuje ted (od teto chvile do konce viditelneho padu + 3 s)
    const needRange = (ns: Note[], now: number) => {
      const win = ns.filter((n) => n.e > now - 0.2 && n.s < now + lookahead.current + 3);
      return win.length ? { lo: Math.min(...win.map((n) => n.p)), hi: Math.max(...win.map((n) => n.p)) } : null;
    };
    let id = 0;
    const frame = () => {
      const s = L.current;
      const now = player.now();
      if (s.notes.length && s.song && stage.current && tl.current && ov.current && km.current) {
        const p = s.prefs;
        const waiting = player.waitOn && player.playing ? player.waiting : null;
        const mine: Record<HandKey, boolean> = { L: p.mineL, R: p.mineR };
        lookahead.current = draw(stage.current, {
          now, notes: s.shown, range: [s.lo, s.hi], ahead: p.ahead, flats: s.flats,
          widthFrac: p.view.width / 100, pps: p.view.pps, fallFrac: p.view.fall / 100, kbFrac: p.view.kb / 100,
          showLetters: p.letters, naming: p.naming, showFingers: p.fingers, loop: s.loopOn ? s.loop : null,
          mine, pressed: pressed.current, waiting,
          targets: p.handPos ? fingerTargets(s.shown, now, p.ahead) : null,
          need: needRange(s.shown, now),
        }).lookahead;
        clampView();
        if (!drag.current && !ovDrag.current && performance.now() > tlView.current.manualUntil) showInTimeline(now);
        const { t0, span } = tlView.current, t1 = t0 + span;
        drawBars(tl.current, { notes: s.shown, bars: s.bars, meter: s.song.grid.meter, t0, t1, now, loop: s.loop, loopOn: s.loopOn, lo: s.songLo, hi: s.songHi });
        drawOverview(ov.current, { notes: s.shown, duration: s.duration, now, loop: s.loop, loopOn: s.loopOn, t0, t1, lo: s.songLo, hi: s.songHi });
        drawKeyMap(km.current, { lo: s.lo, hi: s.hi, songLo: s.songLo, songHi: s.songHi });
      }
      frameTick();
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);

  // pro ladeni v konzoli a testy v prohlizeci
  useEffect(() => { window.pianoHelper = { player, get state() { return L.current; }, tl: tlView.current }; }, []);

  const parsed = song ? parseTitle(song.title) : null;
  const viewRow = (label: string, key: keyof View, out: string, min: number, max: number, step = 1) => (
    <label className="field"><span className="label">{label} <output>{out}</output></span>
      <input type="range" min={min} max={max} step={step} value={prefs.view[key]} onChange={(e) => setView({ [key]: Number(e.target.value) })} /></label>
  );
  const check = (key: keyof Prefs, label: string, extra?: { className?: string; title?: string }) => (
    <label className={`chip${extra?.className ? ` ${extra.className}` : ''}`} title={extra?.title}>
      <input type="checkbox" checked={Boolean(prefs[key])} onChange={(e) => setPref({ [key]: e.target.checked })} /><span>{label}</span>
    </label>
  );
  const PlayIcons = () => (<>
    <svg className="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
    <svg className="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" /></svg>
  </>);

  return (
    <>
      <div className="app">
        <header className="top">
          <a className="mark" href="./" aria-label="PianoHelper">Piano<em>Helper</em></a>
          <button className="title-btn" aria-haspopup="dialog" title="Knihovna (K)" onClick={() => setDialog('library')}>
            <span className="eyebrow">{parsed ? parsed.series || 'Skladba' : 'Skladba'}</span>
            <span className="title" title={song?.title}>{parsed ? parsed.name : 'Vyber skladbu'}</span>
          </button>
          <div className="song-nav" role="group" aria-label="Skladby">
            <button className="icon-btn" aria-label="Předchozí skladba" title="Předchozí skladba" onClick={() => stepSong(-1)}>‹</button>
            <button className="key-btn" aria-haspopup="dialog" title="Všechny skladby (K)" onClick={() => setDialog('library')}>
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              Knihovna
            </button>
            <button className="icon-btn" aria-label="Další skladba" title="Další skladba" onClick={() => stepSong(1)}>›</button>
          </div>
          <dl className="meta">
            <div><dt>Tónina</dt><dd>{song ? song.key.name : '—'}</dd></div>
            <div><dt>Tempo</dt><dd>{song ? Math.round(60 / song.grid.beat) : '—'}</dd></div>
            <div><dt>Takt</dt><dd>{song ? `${song.grid.meter}/4` : '—'}</dd></div>
          </dl>
          <button className="icon-btn" aria-expanded={viewOpen} aria-controls="view-panel" aria-label="Pohled: šířka piana, délka not, výška pádu (V)" title="Pohled (V)" onClick={() => setViewOpen((o) => !o)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" fill="none" /><path d="M8 7v6M12 7v9M16 7v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          </button>
          <button className="icon-btn" aria-label="Celá obrazovka (F)" title="Celá obrazovka (F)" onClick={() => setStageMode(!stageMode)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
          </button>
          <button className="icon-btn" aria-haspopup="dialog" aria-label="Nastavení" onClick={() => setDialog('settings')}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" /><circle cx="16" cy="7" r="2" stroke="currentColor" strokeWidth="1.6" fill="none" /><circle cx="8" cy="17" r="2" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
          </button>
        </header>

        <main className="stage">
          <canvas id="stage" ref={stage} aria-label="Padající noty a klaviatura" />
          <ChordName player={player} chords={song?.chords ?? []} />
          <div id="view-panel" className="view-panel" hidden={!viewOpen}>
            <span className="eyebrow">Pohled</span>
            <div className="range-ctrl field">
              <label className="label" htmlFor="range">Klaviatura</label>
              <select id="range" title="Kolik kláves je vidět" value={prefs.range} onChange={(e) => {
                const range = e.target.value;
                setPref({ range, custom: range === 'custom' && !prefs.custom ? { lo, hi } : prefs.custom });
              }}>
                <option value="88">88 · celé piano</option>
                <option value="76">76 kláves</option>
                <option value="61">61 kláves</option>
                <option value="49">49 kláves</option>
                <option value="auto">Podle skladby</option>
                <option value="custom">Vlastní výřez</option>
              </select>
              <canvas ref={km} className="keymap-mini" aria-label="Výřez klaviatury: táhni pro posun, za okraj pro velikost"
                onPointerDown={kmDown} onPointerMove={kmMove} onPointerUp={() => { kmDrag.current = null; }} />
            </div>
            {viewRow('Šířka piana', 'width', `${prefs.view.width} %`, 35, 100)}
            {viewRow('Délka not', 'pps', `${prefs.view.pps} px/s`, 40, 480, 10)}
            {viewRow('Výška pádu', 'fall', `${prefs.view.fall} %`, 25, 100)}
            {viewRow('Výška klaviatury', 'kb', `${prefs.view.kb} %`, 8, 35)}
            <p className="hint">Délka not mění jen vzhled: kratší noty padají pomaleji, hudba hraje stejně rychle. Noty uvidíš dřív s menší klaviaturou nebo v režimu jeviště (F) — schová ovládání.</p>
            <button className="key-btn" type="button" onClick={() => setPref({ view: VIEW_DEFAULT })}>Výchozí</button>
          </div>
          <div className="stage-bar" role="group" aria-label="Ovládání v režimu jeviště">
            <button className={`play small${playing ? ' playing' : ''}`} aria-label="Přehrát / pauza (mezerník)" onClick={togglePlay}><PlayIcons /></button>
            <StageClock player={player} />
            <output className="loop-readout">{loopOn ? loopInfo : ''}</output>
            <button className="key-btn" type="button" title="Ukončit režim jeviště (F / Esc)" onClick={() => setStageMode(false)}>Ukončit</button>
          </div>
          <WaitHud player={player} naming={prefs.naming} flats={flats} />
          <RangeWarning notes={shown} lo={lo} hi={hi} onFit={() => setCustom(snap(songLo - 1, songHi + 1))} />
          <div className="empty" hidden={!message}>
            <p className="eyebrow">PianoHelper</p>
            <h2>Zahraj, co&nbsp;slyšíš.</h2>
            <p>{message}</p>
            <button className="key-btn accent" type="button" onClick={() => setDialog('library')}>Otevřít knihovnu</button>
          </div>
        </main>

        <footer className="deck">
          <div className="scrub">
            <div className="loop-ctrl" role="group" aria-label="Opakování úseku">
              <button className="key-btn" aria-pressed={loopOn} title="Opakovat úsek (L)" onClick={loopButton}>
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 12a7 7 0 0 1 12-5l2 2M20 12a7 7 0 0 1-12 5l-2-2M18 4v5h-5M6 20v-5h5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Opakovat
              </button>
              <button className="key-btn" title="Vybrat úsek po taktech ve větším okně (dvojklik na osu)" onClick={() => { if (song) setDialog('loop'); }}>Vybrat úsek…</button>
              <button className="key-btn" title="Začátek úseku na notě, která právě zní" onClick={loopFromHere}>Od</button>
              <button className="key-btn" title="Konec úseku za notou, která právě zní (pak se úsek hned přehraje)" onClick={loopToHere}>Do</button>
              <button className="key-btn square" aria-label="Předchozí úsek ([)" title="Předchozí úsek ( [ )" onClick={() => stepLoop(-1)}>‹</button>
              <output className={`loop-readout${loopOn ? '' : ' off'}`} title={loop?.free ? 'Od noty k notě (takt.doba)' : ''}>{loopInfo}</output>
              <button className="key-btn square" aria-label="Další úsek (])" title="Další úsek ( ] )" onClick={() => stepLoop(1)}>›</button>
              <select aria-label="Délka úseku" title="Délka úseku" value={lenValue} onChange={(e) => {
                const len = Number(e.target.value) || 2;
                setLenSel(e.target.value);
                const from = loop ? loop.from : currentBar();
                setLoop(from, from + len);
                jumpToLoop();
              }}>
                <option value="1">1 takt</option>
                <option value="2">2 takty</option>
                <option value="4">4 takty</option>
                <option value="8">8 taktů</option>
                <option value="custom" hidden>vlastní</option>
              </select>
            </div>
            <div className="timeline-wrap">
              <canvas ref={ov} className="overview" aria-label="Celá skladba: klik = skok, táhni okno pro posun detailu"
                onPointerDown={ovDown} onPointerMove={ovMove} onPointerUp={() => { ovDrag.current = null; }} />
              <canvas ref={tl} className="timeline" aria-label="Takty: klik = skok, tažení = úsek, kolečko = přiblížení"
                onPointerDown={tlDown} onPointerMove={tlMove} onPointerUp={tlUp} onPointerCancel={() => { drag.current = null; }}
                onDoubleClick={() => { if (song) setDialog('loop'); }} />
            </div>
            <div className="tl-tools" role="group" aria-label="Časová osa">
              <button className="key-btn square" aria-label="Oddálit (víc taktů)" title="Oddálit" onClick={() => zoom(1.5)}>−</button>
              <button className="key-btn square" aria-label="Přiblížit (míň taktů)" title="Přiblížit" onClick={() => zoom(1 / 1.5)}>+</button>
            </div>
          </div>
          <div className="deck-row">
            <div className="cell transport">
              <button className={`play${playing ? ' playing' : ''}`} aria-label={playing ? 'Pauza (mezerník)' : 'Přehrát (mezerník)'} onClick={togglePlay}><PlayIcons /></button>
              <button className="key-btn square" aria-label="Na začátek" onClick={() => player.seek(player.loop ? player.loop.a - player.loop.pre : 0)}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 5h2v14H6zM19 5.5v13L9.5 12z" fill="currentColor" /></svg>
              </button>
              <Clock player={player} duration={duration} />
            </div>

            <div className="cell grow">
              <span className="label">Obtížnost · <b className="level-name">{song ? levels[level - 1].name : ''}</b></span>
              <div className="levels" role="group" aria-label="Obtížnost">
                {/* popisky podle skladby: u tezke skladby je original 4 nebo 5 (pod nim jen zjednoduseni) */}
                {levels.map((l) => (
                  <button key={l.id} type="button" aria-pressed={!!song && l.id === level} className={l.key === 'original' ? 'orig' : undefined}
                    title={`${l.name} — ${l.hint} (${l.id})`} aria-label={`${l.id} ${l.name}: ${l.hint}`} onClick={() => setLevel(l.id)}><b>{l.id}</b></button>
                ))}
              </div>
            </div>

            <div className="cell">
              <span className="label">Na notách</span>
              <div className="row">
                {check('letters', 'Písmena')}
                {check('fingers', 'Prsty')}
                {check('handPos', 'Ruce', { title: 'Kam položit ruce: lišta přes 5 kláves s čísly prstů' })}
              </div>
            </div>

            <div className="cell">
              <span className="label">Zobrazit</span>
              <div className="seg" role="group" aria-label="Zobrazit ruku">
                {([['both', 'Obě', undefined], ['R', 'P', 'Jen pravá ruka'], ['L', 'L', 'Jen levá ruka']] as const).map(([h, text, title]) => (
                  <button key={h} type="button" aria-pressed={prefs.showHand === h} title={title} onClick={() => setPref({ showHand: h })}>{text}</button>
                ))}
              </div>
            </div>

            <div className="cell">
              <span className="label">Hraju já</span>
              <div className="row">
                {check('mineR', 'Pravá', { className: 'rh' })}
                {check('mineL', 'Levá', { className: 'lh' })}
                {check('wait', 'Čekej na mě', { className: 'accent' })}
              </div>
            </div>

            <div className="cell tempo">
              <span className="label">Tempo <output>{Math.round(speed * 100)} %</output></span>
              <input type="range" min="0.25" max="1.5" step="0.05" value={speed} aria-label="Tempo" onChange={(e) => setSpeed(Number(e.target.value))} />
            </div>
          </div>
        </footer>
      </div>

      <LibraryDialog open={dialog === 'library'} onClose={() => setDialog(null)} library={library} current={file}
        onPick={loadSongFile} onFile={openFile} onConverted={(f) => loadIndex(f)} />
      <LoopEditor open={dialog === 'loop'} onClose={() => setDialog(null)} initial={loop ? { from: loop.from, to: loop.to } : null}
        notes={shown} bars={bars} currentBar={currentBar} lo={songLo} hi={songHi}
        onApply={(from, to) => { setLoop(from, to); jumpToLoop(); }} onClear={() => applyLoop(loop, false)} />
      <SettingsDialog open={dialog === 'settings'} onClose={() => setDialog(null)} prefs={prefs} setPref={setPref}
        volume={volume} onVolume={setVolume} onPiano={changePiano} onPianoTest={pianoTest}
        pianoStatus={pianoStatus} midiStatus={midiStatus} onExport={exportXml} />
    </>
  );
}
