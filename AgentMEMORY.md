# AgentMEMORY — Piano (PianoHelper)

Aktualizováno: 2026-12-10 15:11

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
- Exe: `py -m venv output/venv-exe` + `pip install pyinstaller`, pak `output/venv-exe/Scripts/python tools/build_exe.py`
  → `output/exe/PianoHelper.exe` (~14 MB). Test bez otevírání prohlížeče: `BROWSER=echo ./PianoHelper.exe 8123`.
- `.claude/launch.json` (necommitnuté) = `py server.py` na :8000 pro náhled v aplikaci.

## Hotovo
- Opakování úseku: po taktech (L, editor „Vybrat úsek…“, 1/2/4/8 taktů) i od noty k notě
  (tlačítka „Od“/„Do“, úchyty na časové ose se přichytí na začátek nejbližší noty).
- Převod přehrávače z JS na TypeScript + React (2026-12-09).
- Гречка – Люби меня, люби (2026-12-10): `web/public/songs/grechka-lyubi-menya-lyubi.json` (osobní, mimo git),
  celá píseň 3:00 složená z tutoriálu sJItn6bwnQ0 (67 s), noty na dobách originálu DBGCHjBSNzo. V gitu i v exe.
- PianoHelper.exe (PyInstaller, `tools/build_exe.py`): `server.py` má režim FROZEN — otevře prohlížeč,
  skladby ze `songs/` vedle exe, `/api/*` vypnuté (převod jen přes zdrojáky).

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

- Гречка: `note_detector` na tom videu selhal (shoda se zvukem 4 %) — overlay s malými dlaždicemi s písmeny nad
  natočeným pianem. Postup a příkazy: `tools/grechka/README.md` (data/audio v `output/grechka/`, mimo git;
  skripty ověřené — od nuly dají stejný JSON). Tutoriál je v A moll, originál B♭ moll — nechán A moll.
- Převedené skladby do gitu/exe nedávat (repo je veřejné) — kromě dema a Гречка, kterou uživatel výslovně
  chtěl na GH „se vším všudy“ (2026-12-10). `build_exe.py` bere do exe skladby z `git ls-files`.
- Release v1.0.0: https://github.com/MonsterMarian/PianoHelper/releases/tag/v1.0.0 (exe jako asset,
  aktualizace `gh release upload v1.0.0 output/exe/PianoHelper.exe --clobber`). `gh` je přihlášené.
- Windows: `HTTPServer` má SO_REUSEADDR → druhý server na stejném portu se nabinduje bez chyby; běžící appku
  proto `server.py` hledá dotazem na port (`running_here`) před bindem.
- Názvy z azbuky: `midi_generator.to_ascii` (přepis) — dřív slug `song.json` a pád MIDI (latin-1).

## Log
- 2026-12-09 11:09 — opakování od konkrétní noty, ne jen po taktech → přidány „Od“/„Do“, úchyty na noty, posun o počet not, test
- 2026-12-09 14:10 — „předělej do TS + React, žádné JS“ → Vite + React 19 + TS, testy na Vitest, server.py servíruje web/dist, otestováno v prohlížeči
- 2026-12-10 15:03 — přidat Гречка z videa (40 % písně) dodělat na celou délku + .exe release → vlastní čtení dlaždic, skladba 3:00 na dobách originálu, oprava azbuky v názvech, PianoHelper.exe + tools/build_exe.py
- 2026-12-10 15:11 — release + „pushni i ten song se vším všudy“ → release v1.0.0, píseň + tools/grechka (ověřeno, že dají stejný JSON) v gitu, exe s písní nahrané do releasu
