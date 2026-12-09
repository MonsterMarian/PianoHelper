# AgentMEMORY — Piano (PianoHelper)

Aktualizováno: 2026-12-09 11:09

## Cíl repa
PianoHelper: z videa piano tutoriálu (YouTube) vytáhne noty (detekce kláves z obrazu + kontrola zvukem)
a webový přehrávač (`web/`, statický HTML + JS moduly bez buildu) je ukáže jako padající noty
s klaviaturou, 5 obtížnostmi, prstokladem a opakováním úseku.

## Stav a jak spustit
- Web: `python server.py` → http://localhost:8000 (včetně převodu z YouTube). Jen přehrávač stačí
  statický server nad `web/` (např. `py -m http.server 8123 --directory web`; `/api/health` pak vrací 404, to nevadí).
- Na tomto PC není `python` v PATH, funguje `py` (3.14).
- JS testy: `node --test tests/theory.test.mjs` (`node --test tests/` na Windows padá, cestu k souboru dej přímo).

## Hotovo
- Opakování úseku: po taktech (L, editor „Vybrat úsek…“, 1/2/4/8 taktů) i od noty k notě
  (tlačítka „Od“/„Do“, úchyty na časové ose se přichytí na začátek nejbližší noty).

## Rozpracováno
- nic

## Další kroky
- nic dohodnutého

## Rozhodnutí a poznámky
- Úsek: `state.loop = { from, to, a, b, free? }`. Přehrávač (`audio.js`) i kreslení pracují jen s časy a/b,
  takty from/to slouží jen pro popisky, editor a posun. `free` = okraje nejsou na hranách taktů (`loop.js: loopTimes`).
- „Od“ = nota, která právě zní (poslední začátek ≤ teď + 50 ms); „Do“ = první začátek noty za teď → nota, která zní, v úseku je.
- `[` `]` u úseku od noty k notě posouvají o stejný počet začátků not (`shiftByNotes`), na konci skladby drží délku.
- Hranice taktů (odhad mřížky) se od začátků not liší o pár ms → úsek přetažený na notu na začátku taktu se ukáže jako „5.1“, ne „Takt 5“.

## Log
- 2026-12-09 11:09 — opakování od konkrétní noty, ne jen po taktech → přidány „Od“/„Do“, úchyty na noty, posun o počet not, test v theory.test.mjs
