# AgentMEMORY — Piano (PianoHelper)

Aktualizováno: 2026-12-09 14:10

## Cíl repa
PianoHelper: z videa piano tutoriálu (YouTube) vytáhne noty (detekce kláves z obrazu + kontrola zvukem)
a webový přehrávač (`web/`, TypeScript + React, Vite) je ukáže jako padající noty
s klaviaturou, 5 obtížnostmi, prstokladem a opakováním úseku.

## Stav a jak spustit
- Přehrávač: `npm install`, pak `npm run build` (→ `web/dist`) a `py server.py` → http://localhost:8000
  (server bez `web/dist` skončí s hláškou). Vývoj: `npm run dev` (Vite, :5173; `/api` proxy na :8000).
- Kontroly: `npm run typecheck`, `npm test` (Vitest, `tests/theory.test.ts`), `npm run build`;
  Python: `py -m pytest -q tests/`.
- Na tomto PC není `python` v PATH, funguje `py` (3.14). `gh` není nainstalované.
- Uživatel nechce v projektu žádný JS (2026-12-09) — jen TS/TSX.

## Hotovo
- Opakování úseku: po taktech (L, editor „Vybrat úsek…“, 1/2/4/8 taktů) i od noty k notě
  (tlačítka „Od“/„Do“, úchyty na časové ose se přichytí na začátek nejbližší noty).
- Převod přehrávače z JS na TypeScript + React (2026-12-09).

## Rozpracováno
- nic

## Další kroky
- nic dohodnutého

## Rozhodnutí a poznámky
- Struktura: `web/src/lib/*.ts` = logika (beze změny chování, kryje ji `tests/theory.test.ts`),
  `web/src/App.tsx` + `components/` = UI, `prefs.ts` = localStorage `pianohelper`, `frame.ts` = tik snímku.
  `web/public/songs` (knihovna; osobní skladby jsou v `.gitignore`) a `web/public/samples` (zvuky).
- `server.py` servíruje `web/dist`, ale `/songs/*` čte přímo z `web/public/songs` (nové převody bez rebuildu).
- React: jedna rAF smyčka v App kreslí canvasy a čte stav z `L.current` (ref s posledním stavem);
  čas/akord/čekání jsou malé komponenty přes `useFrame` (useSyncExternalStore), ať se při hraní
  nepřekresluje celá appka. `player.loop` se nastavuje synchronně v `applyLoop` (skok na úsek ve stejném kliku).
- Past: nativní `<dialog>` posílá `close` asynchronně → `Dialog.tsx` volá onClose jen když je ještě `open`,
  jinak přepnutí dialogu (Knihovna → Nastavení) nový dialog hned zavřelo.
- CSS (`web/src/style.css`) cílí na původní id/třídy (`#stage`, `#le-grid`, `.playing`, `body.stage-mode`) — v JSX je drž.
- Konce řádků: `web/src` CRLF (kromě `loop.ts`, `titles.ts`), Python a kořenové configy LF.
- Úsek: `Loop { from, to, a, b, free? }`. Přehrávač (`audio.ts`) i kreslení pracují jen s časy a/b,
  takty from/to slouží jen pro popisky, editor a posun. `free` = okraje nejsou na hranách taktů (`loop.ts: loopTimes`).
- „Od“ = nota, která právě zní (poslední začátek ≤ teď + 50 ms); „Do“ = první začátek noty za teď → nota, která zní, v úseku je.
- `[` `]` u úseku od noty k notě posouvají o stejný počet začátků not (`shiftByNotes`), na konci skladby drží délku.
- Hranice taktů (odhad mřížky) se od začátků not liší o pár ms → úsek přetažený na notu na začátku taktu se ukáže jako „5.1“, ne „Takt 5“.

## Log
- 2026-12-09 11:09 — opakování od konkrétní noty, ne jen po taktech → přidány „Od“/„Do“, úchyty na noty, posun o počet not, test
- 2026-12-09 14:10 — „předělej do TS + React, žádné JS“ → Vite + React 19 + TS, testy na Vitest, server.py servíruje web/dist, otestováno v prohlížeči
