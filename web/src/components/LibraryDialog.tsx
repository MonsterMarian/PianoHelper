import { useEffect, useState, type FormEvent } from 'react';
import { CloseButton, Dialog } from './Dialog';
import { fmt } from '../frame';
import { parseTitle, youtubeId } from '../lib/titles';

export interface SongMeta { file: string; title: string; notes: number; duration: number; source?: string }

interface Props {
  open: boolean;
  onClose: () => void;
  library: SongMeta[];
  current: string;
  onPick: (file: string) => void;
  onFile: (file: File) => void;
  onConverted: (file: string) => void;
}

export function LibraryDialog({ open, onClose, library, current, onPick, onFile, onConverted }: Props) {
  const [filter, setFilter] = useState('');
  const q = filter.trim().toLowerCase();
  const songs = library.filter((s) => !q || s.title.toLowerCase().includes(q));
  return (
    <Dialog open={open} onClose={onClose} labelledBy="library-h">
      <div className="sheet-head">
        <h2 id="library-h">Knihovna</h2>
        <input className="search" type="search" placeholder="Hledat skladbu…" aria-label="Hledat skladbu"
          value={filter} onChange={(e) => setFilter(e.target.value)} />
        <CloseButton onClose={onClose} />
      </div>
      <ul className="song-grid">
        {songs.length ? songs.map((s) => (
          <li key={s.file}><SongCard song={s} playing={s.file === current} onPick={() => { onClose(); onPick(s.file); }} /></li>
        )) : <li className="empty-row">{library.length ? 'Nic nenalezeno.' : 'Zatím tu nic není.'}</li>}
      </ul>
      <div className="sheet-foot">
        <ConvertForm onConverted={onConverted} />
        <label className="key-btn file-btn">
          Otevřít .mid / .json
          <input type="file" accept=".mid,.midi,.json" hidden onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) { onClose(); onFile(f); }
          }} />
        </label>
      </div>
    </Dialog>
  );
}

function SongCard({ song, playing, onPick }: { song: SongMeta; playing: boolean; onPick: () => void }) {
  const { name, series } = parseTitle(song.title);
  const id = youtubeId(song.source);
  const [broken, setBroken] = useState(false);
  return (
    <button type="button" className="song-card" title={song.title} onClick={onPick}>
      <span className="thumb">
        {id && !broken
          // nahled z videa, ze ktereho jsou noty
          ? <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" loading="lazy" onError={() => setBroken(true)} />
          : !id && <span className="initial">{name.slice(0, 1)}</span>}
        <span className="dur">{fmt(song.duration)}</span>
        {playing && <span className="now">Hraje</span>}
      </span>
      <span className="name">{name}</span>
      <span className="series">{series || `${song.notes} not`}</span>
    </button>
  );
}

// Prevod z YouTube (jen kdyz bezi server.py)
function ConvertForm({ onConverted }: { onConverted: (file: string) => void }) {
  const [available, setAvailable] = useState(false);
  const [url, setUrl] = useState('');
  const [startNote, setStartNote] = useState('');
  const [job, setJob] = useState('');
  useEffect(() => {
    fetch('api/health').then((r) => setAvailable(r.ok), () => setAvailable(false));
  }, []);

  async function poll(id: string) {
    const j = await (await fetch(`api/jobs/${id}`)).json();
    setJob(j.status === 'running' ? `Převádím… ${j.last_line || ''}` : j.status === 'done' ? 'Hotovo — skladba je v knihovně.' : `Převod selhal: ${j.last_line || ''}`);
    if (j.status === 'running') setTimeout(() => poll(id), 1500);
    else if (j.status === 'done') onConverted(j.song);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await fetch('api/convert', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url.trim(), start_note: startNote.trim() }),
    });
    const j = await res.json();
    if (!res.ok) { setJob(j.error || 'Chyba'); return; }
    poll(j.id);
  }

  return (
    <form className="convert" hidden={!available} onSubmit={submit}>
      <span className="label">Převést video z YouTube</span>
      <div className="row">
        <input type="url" placeholder="https://www.youtube.com/watch?v=…" required aria-label="Odkaz na YouTube video"
          value={url} onChange={(e) => setUrl(e.target.value)} />
        <input type="text" placeholder="1. klávesa" size={8} pattern="[A-Ga-g][#b]?[0-8]" aria-label="První bílá klávesa (volitelné)"
          title="Např. E2 - nejlevější bílá klávesa ve videu. Prázdné = automaticky" value={startNote} onChange={(e) => setStartNote(e.target.value)} />
        <button className="key-btn accent" type="submit">Převést</button>
      </div>
      <p className="hint" aria-live="polite">{job}</p>
    </form>
  );
}
