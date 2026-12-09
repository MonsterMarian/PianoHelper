import { CloseButton, Dialog } from './Dialog';
import { PIANOS } from '../lib/audio';
import type { Naming } from '../lib/music';
import { COLOR_DEFAULT, type Prefs } from '../prefs';

interface Props {
  open: boolean;
  onClose: () => void;
  prefs: Prefs;
  setPref: (patch: Partial<Prefs>) => void;
  volume: number;
  onVolume: (v: number) => void;
  onPiano: (id: string) => void;
  onPianoTest: () => void;
  pianoStatus: string;
  midiStatus: string;
  onExport: () => void;
}

export function SettingsDialog({ open, onClose, prefs, setPref, volume, onVolume, onPiano, onPianoTest, pianoStatus, midiStatus, onExport }: Props) {
  const colors = { ...COLOR_DEFAULT, ...(prefs.colors || {}) };
  return (
    <Dialog open={open} onClose={onClose} className="sheet side" labelledBy="settings-h">
      <div className="sheet-head">
        <h2 id="settings-h">Nastavení</h2>
        <CloseButton onClose={onClose} />
      </div>
      <div className="settings">
        <section className="field">
          <span className="label">Zvuk piana</span>
          <div className="row">
            <select aria-label="Zvuk piana" value={prefs.piano} onChange={(e) => onPiano(e.target.value)}>
              {PIANOS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button className="key-btn" type="button" title="Zahrát akord pro poslech" onClick={onPianoTest}>▶ Poslech</button>
          </div>
          <p className="hint">{pianoStatus}</p>
        </section>

        <section className="field">
          <span className="label">Noty</span>
          <label className="chip wide"><input type="checkbox" checked={prefs.letters} onChange={(e) => setPref({ letters: e.target.checked })} /><span>Názvy not na notách</span></label>
          <label className="field"><span className="label">Názvy</span>
            <select value={prefs.naming} onChange={(e) => setPref({ naming: e.target.value as Naming })}>
              <option value="intl">C D E F G A B</option>
              <option value="cz">C D E F G A H — česky</option>
              <option value="solfege">Do Re Mi</option>
            </select>
          </label>
          <div className="colors">
            <label><input type="color" value={colors.R} onChange={(e) => setPref({ colors: { ...(prefs.colors || {}), R: e.target.value } })} /> Pravá ruka</label>
            <label><input type="color" value={colors.L} onChange={(e) => setPref({ colors: { ...(prefs.colors || {}), L: e.target.value } })} /> Levá ruka</label>
            <button className="key-btn" type="button" onClick={() => setPref({ colors: undefined })}>Výchozí</button>
          </div>
        </section>

        <section className="field">
          <span className="label">Prsty</span>
          <label className="chip wide"><input type="checkbox" checked={prefs.handPos} onChange={(e) => setPref({ handPos: e.target.checked })} /><span>Ukazovat kam dát prsty</span></label>
          <label className="field"><span className="label">Předstih <output>{`${String(prefs.ahead).replace('.', ',')} s`}</output></span>
            <input type="range" min="0.5" max="5" step="0.5" value={prefs.ahead} onChange={(e) => setPref({ ahead: Number(e.target.value) })} /></label>
          <p className="hint">Jak dlouho dopředu se na klávese ukáže číslo prstu. Kruh kolem čísla se plní, až je čas stisknout.</p>
        </section>

        <label className="field"><span className="label">Hlasitost</span>
          <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(e) => onVolume(Number(e.target.value))} /></label>
        <label className="chip wide"><input type="checkbox" checked={prefs.echo} onChange={(e) => setPref({ echo: e.target.checked })} /><span>Ozvučit moje hraní</span></label>

        <section className="field">
          <span className="label">Hraní</span>
          <p className="hint">MIDI klavír stačí připojit (Chrome, Edge). <span>{midiStatus}</span></p>
          <p className="hint">S „Čekej na mě“ funguje i klávesnice počítače:</p>
          <div className="keymap" aria-hidden="true">
            <div><kbd>W</kbd><kbd>E</kbd><i></i><kbd>T</kbd><kbd>Y</kbd><kbd>U</kbd><i></i><kbd>O</kbd><kbd>P</kbd></div>
            <div><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><kbd>F</kbd><kbd>G</kbd><kbd>H</kbd><kbd>J</kbd><kbd>K</kbd><kbd>L</kbd></div>
          </div>
          <p className="hint">A = C{prefs.octave} · Z / X = oktáva níž / výš · na QWERTZ platí poloha kláves</p>
        </section>

        <section className="field">
          <span className="label">Noty</span>
          <button className="key-btn wide" type="button" onClick={onExport}>Stáhnout notový zápis (MusicXML)</button>
          <p className="hint">Aktuální obtížnost i s prstokladem — otevře MuseScore.</p>
        </section>

        <section className="field">
          <span className="label">Zkratky</span>
          <p className="hint">Mezerník hrát · ← → takt zpět/vpřed · [ ] předchozí/další úsek · L opakovat · V pohled · F celá obrazovka · 1–5 obtížnost · P prsty · R poloha rukou · N písmena · M čekej na mě · K knihovna (v režimu čekání patří písmena klavíru)</p>
        </section>
      </div>
    </Dialog>
  );
}
