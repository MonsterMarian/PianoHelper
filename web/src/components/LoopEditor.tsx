// Editor useku: vsechny takty jako dlazdice, tazenim (nebo Shift+klikem) se vybere usek.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { CloseButton, Dialog } from './Dialog';
import { fmt } from '../frame';
import { drawBarGrid } from '../lib/render';
import type { Note } from '../lib/types';

const CELL = 70;
type Sel = { from: number; to: number } | null;

interface Props {
  open: boolean;
  onClose: () => void;
  initial: Sel;
  notes: Note[];
  bars: number[];
  currentBar: () => number;
  lo: number;
  hi: number;
  onApply: (from: number, to: number) => void;
  onClear: () => void;
}

export function LoopEditor({ open, onClose, initial, notes, bars, currentBar, lo, hi, onApply, onClear }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [cols, setCols] = useState(8);
  const drag = useRef({ anchor: 0, down: false });

  // otevreni: vyber = aktualni usek, sloupce podle sirky, posunout k useku
  useEffect(() => {
    if (!open) return;
    setSel(initial);
    const id = requestAnimationFrame(() => {
      const c = canvas.current!;
      const n = Math.max(4, Math.floor(c.clientWidth / 112));
      setCols(n);
      const row = Math.floor((initial ? initial.from : currentBar()) / n);
      c.parentElement!.scrollTop = Math.max(0, (row - 1) * CELL);
    });
    return () => cancelAnimationFrame(id);
  }, [open]);                     // jen pri otevreni; initial a currentBar se ctou v tu chvili

  useEffect(() => {
    if (open) drawBarGrid(canvas.current!, { notes, bars, cols, cellH: CELL, sel, cur: currentBar(), lo, hi });
  }, [open, notes, bars, cols, sel, lo, hi, currentBar]);

  const barOf = (ev: PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    const col = Math.min(cols - 1, Math.max(0, Math.floor(((ev.clientX - r.left) / r.width) * cols)));
    const row = Math.max(0, Math.floor((ev.clientY - r.top) / CELL));
    return Math.min(bars.length - 2, row * cols + col);
  };

  const info = sel
    ? (sel.to - sel.from === 1 ? `Takt ${sel.from + 1}` : `Takty ${sel.from + 1}–${sel.to}`) + ` · ${fmt(bars[sel.from])}–${fmt(bars[sel.to])}`
    : 'Klikni na takt, nebo táhni přes víc taktů';

  return (
    <Dialog open={open} onClose={onClose} labelledBy="loop-editor-h">
      <div className="sheet-head">
        <h2 id="loop-editor-h">Úsek</h2>
        <span className="le-info">{info}</span>
        <CloseButton onClose={onClose} />
      </div>
      <div className="le-scroll">
        <canvas
          id="le-grid" ref={canvas} aria-label="Takty skladby: tažením vyber úsek"
          onPointerDown={(ev) => {
            const i = barOf(ev);
            if (ev.shiftKey && sel) setSel({ from: Math.min(drag.current.anchor, i), to: Math.max(drag.current.anchor, i) + 1 });
            else { drag.current.anchor = i; setSel({ from: i, to: i + 1 }); }
            drag.current.down = true;
            ev.currentTarget.setPointerCapture(ev.pointerId);
          }}
          onPointerMove={(ev) => {
            if (!drag.current.down) return;
            const i = barOf(ev), a = drag.current.anchor;
            setSel({ from: Math.min(a, i), to: Math.max(a, i) + 1 });
          }}
          onPointerUp={() => { drag.current.down = false; }}
        />
      </div>
      <div className="sheet-foot le-foot">
        <button className="key-btn accent" type="button" disabled={!sel} onClick={() => { if (sel) { onApply(sel.from, sel.to); onClose(); } }}>Opakovat tento úsek</button>
        <button className="key-btn" type="button" onClick={() => { onClear(); onClose(); }}>Zrušit opakování</button>
        <span className="hint">Shift + klik rozšíří výběr. Noty pravé ruky žlutě, levé tyrkysově.</span>
      </div>
    </Dialog>
  );
}
