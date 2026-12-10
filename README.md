# 🎹 PianoHelper

**YouTube video s padajícími notami → noty → přehrávač pro nácvik.** Přehrávač má písmena
na notách, 5 obtížností, opakování úseku a rady k prstokladu.

## Rychlý start

```bash
pip install -r requirements.txt
npm install && npm run build     # přehrávač (TypeScript + React) → web/dist
python server.py                 # → http://localhost:8000
```

V prohlížeči vlož odkaz na YouTube video s padajícími notami (Synthesia nebo natočené piano
s padajícími notami, např. Pianella, Rousseau), klikni **Převést** a po chvíli se
skladba objeví v knihovně. V knihovně je i demo (Óda na radost) a jde otevřít libovolný `.mid`.

**Windows bez instalace:** stáhni `PianoHelper.exe` z [Releases](https://github.com/MonsterMarian/PianoHelper/releases)
a dvojklikni — spustí se přehrávač a otevře se v prohlížeči (zavřením okna konzole se ukončí). Skladby
(`*.json`) čte ze složky `songs` vedle exe, kam stačí nakopírovat soubory z `web/public/songs`.
Převod z YouTube exe neumí (ten běží jen přes `server.py`). Sestavení: `tools/build_exe.py`.

Převod jde spustit i z příkazové řádky:

```bash
python main.py https://www.youtube.com/watch?v=UVnXmLGu4cI
python main.py --local video.mp4 --start-note E2      # nejlevější bílá klávesa, když ji znáš
```

## Přehrávač (`web/`)

| funkce | jak |
|---|---|
| Padající noty s **písmenem** na notě | „Písmena“; názvy C D E F G A B, česky (H) nebo Do Re Mi (nastavení) |
| **5 obtížností** | Snazší verze = jen tóny originálu, těžší = celý originál + přidané noty. Začátečník (hlavní tóny melodie) · Snadné (melodie + původní bas) · Střední (+ levá ruka bez výplní) · Skoro originál (bez ozdob, akordy ≤ 3 tóny) · **Originál** · Pokročilé (+ rozklady, harmonie) · Mistr (+ oktávy). Originál je na 3, u těžkých skladeb na 4 nebo 5 (tlačítko s rumělkovou linkou). Klávesy 1–5 |
| **Úsek** na opakování — po taktech nebo od noty k notě | „Opakovat“ (L) = úsek od aktuálního taktu; ‹ › nebo `[` `]` = předchozí/další úsek (u úseku od noty k notě se posune o stejný počet not); délka 1/2/4/8 taktů. **„Od“ / „Do“** = začátek úseku na notě, která právě zní / konec hned za ní (úsek nemusí začínat ani končit na taktu, ukazuje se jako „takt.doba“, např. `Úsek 3.4–5.2`). Na časové ose: klik / tažení = jen posun v čase, úchyty = okraje úseku (přichytí se na nejbližší notu), klik mimo úsek = konec opakování. **„Vybrat úsek…“** (nebo dvojklik na osu) otevře velké okno se všemi takty — tažením nebo Shift+klikem vybereš takty. Každé opakování začne o dobu dřív (předehra) |
| **Časová osa** | nahoře přehled celé skladby (táhni okno), pod ním přiblížené takty, které jedou s hudbou (🔒). Kolečko = přiblížit/oddálit, Shift+kolečko = posun (odemkne), přehrání nebo ‹ › osu zase zamkne |
| **Pohled** (V) | kolik piana je vidět (klaviatura + minimapa), šířka piana, délka not (jen vzhled — kratší noty padají pomaleji, tempo hudby se nemění), výška pádu, výška klaviatury |
| **Režim jeviště** (F) | celá obrazovka jen pro noty, malý ovladač nahoře, Esc = konec |
| **Prstoklad** | „Prsty“ (P): číslo prstu na notě i na stisknuté klávese |
| **Čekej na mě** | přehrávač počká, až zahraješ správné tóny — MIDI klavír nebo klávesnice počítače (A W S E D F T G Y H U J K = C…C, Z/X oktáva) |
| Nácvik po rukou | „Hraju já: Pravá / Levá“ — tu ruku hraješ sám, druhá zní a je ztlumená |
| **Kolik piana je vidět** | Pohled → „Klaviatura“: 88 / 76 / 61 (výchozí, jako ve videích) / 49 kláves / podle skladby; v minimapě táhni výřez, za okraj měníš velikost. Noty mimo výřez ukazuje šipka na okraji |
| **Kam dát prsty** | „Ruce“ (R, i v nastavení): číslo prstu přímo na klávese, kterou zahraje; kruh kolem čísla se plní jako odpočet. Předstih (0,5–5 s) v nastavení |
| **Jen jedna ruka** | „Zobrazit: Obě / P / L“ — skryje noty, prsty i osu druhé ruky (zvuk se nemění) |
| **Zvuk piana** | Nastavení: 6 zvuků (koncertní křídlo Salamander = výchozí, Musyng Kite, FatBoy, jasné piano, Rhodes, honky-tonk), uložené v `web/public/samples` — funguje i offline |
| Barvy not, názvy | Nastavení: barva pravé a levé ruky, názvy not zap/vyp, české/mezinárodní/Do-Re-Mi; ♯ / ♭ podle tóniny |
| Přepínání skladeb | ‹ Knihovna › v hlavičce (K); knihovna má náhledy z YouTube, název + série (anime/film) a hledání |
| **Rozsah skladby** | pod notami pruh, které klávesy skladba potřebuje; když je část mimo zobrazenou klaviaturu, objeví se „⚠ N not mimo klaviaturu“ a tlačítko „Zobrazit celé“ |
| Orientace | tečka na C4, popisky C3/C4/C5, velký název akordu na scéně |
| **Notový zápis** s prstokladem | Nastavení → „Stáhnout notový zápis (MusicXML)“ → MuseScore |
| Tempo 25–150 %, hlasitost | posuvníky; ←/→ = takt zpět/vpřed |

Přehrávač je v TypeScriptu + Reactu (Vite). `npm run build` ho sestaví do `web/dist` — to je statický web, který funguje i bez `server.py` (např. GitHub Pages), jen bez převodu z YouTube. Při vývoji `npm run dev` (http://localhost:5173, hot reload; API pro převod se přes proxy posílá na `server.py` na portu 8000). Zvuky pian jsou v `web/public/samples` (licence tamtéž), takže zvuk funguje i offline.

## Jak to funguje

1. **Detekce z videa** (`note_detector.py`): medián snímků → klávesnice → vzor černých kláves
   určí názvy → rozsvícené klávesy po snímcích = noty → barva = ruka. U natočeného piana, kde
   klávesy zakrývají ruce, se noty čtou ze záblesků nad klávesnicí (styl videa se pozná sám).
   Oktáva se ověří podle zvuku (`audio_octave.py`). Podrobně:
   [teorie/05-detekce-videa.md](teorie/05-detekce-videa.md).
2. **Hudební analýza** (`web/src/lib/analysis.ts`): sledování dob (i proměnné tempo), takt, akordy
   (Viterbi), tónina.
3. **Obtížnosti** (`web/src/lib/arrange.ts`): melodie, bas, kvinty, originál, oktávy a rozklady.
4. **Prstoklad** (`web/src/lib/fingering.ts`): dynamické programování nad ergonomickými pravidly
   (Parncutt 1997, Jacobs 2001).

Teorie, rozhodnutí a plán dalších kroků: **[teorie/](teorie/README.md)**.

## Výstupy `main.py`

Do `--output` (default `output/`): `*.mid` (pravá a levá ruka jako dvě stopy), `*_notes.txt`,
`*_sheet.png` (jednoduchý notový zápis), `preview.jpg` (snímek s vyznačenými klávesami).
Do knihovny přehrávače (`--library`, default `web/public/songs/`): `*.json`.

| parametr | popis | default |
|---|---|---|
| `url` / `--local` | YouTube odkaz / lokální video | – |
| `--start-note` | nejlevější bílá klávesa ve videu (např. `E2`); jinak odhad + zvuk | auto |
| `--frame-skip` | analyzovat každý N-tý snímek (1 = nutné pro opakované tóny) | 1 |
| `--min-duration` | kratší noty se zahodí (s) | 0.05 |
| `--library` | kam uložit skladbu pro přehrávač | `web/public/songs` |
| `--audio` | audio→MIDI (basic-pitch/librosa) místo videa – pro videa bez klávesnice | – |
| `--isolate-piano`, `--remove-vocals`, `--separate-stems`, … | jen s `--audio` | – |
| `--skip-midi`, `--skip-sheet`, `--preview-only`, `--title`, `--tempo` | | |

Starší Streamlit GUI (`streamlit run app.py`) je pořád k dispozici.

## Testy

```bash
python -m pytest -q tests/            # detekce: syntetické video se známými notami, záblesky, styl videa
npm test                              # analýza, prstoklad, ruce, obtížnosti, úseky, notový zápis (Vitest)
npm run typecheck                     # TypeScript
```

### Kontrola detekce proti zvuku

`tools/eval_detekce.py` porovná noty z videa s notami ze zvukové stopy (basic-pitch) a vypíše
přesnost a úplnost po notách. basic-pitch na Pythonu 3.14 nejde, proto běží ve vlastním
prostředí (Python 3.10, ~520 MB, `output/` je mimo git):

```bash
py -3.10 -m venv output/venv-bp && output/venv-bp/Scripts/pip install basic-pitch
python tools/eval_detekce.py wav output/<id>/audio.m4a output/<id>/audio.wav
output/venv-bp/Scripts/python tools/eval_detekce.py ref output/<id>/audio.wav output/<id>/ref.json
python tools/eval_detekce.py cmp web/public/songs/<skladba>.json output/<id>/ref.json
```

Čísla pro 21 skladeb (17 Synthesia, 4 natočená piana) jsou v [teorie/05-detekce-videa.md](teorie/05-detekce-videa.md). Slouží hlavně
k porovnání dvou verzí detektoru na stejném videu (basic-pitch sám není přesný).

## Struktura

```
main.py               CLI pipeline: stažení → detekce → oktáva → MIDI/TXT/PNG → knihovna
server.py             web/dist + skladby + API pro převod z YouTube (jen localhost)
note_detector.py      detekce klávesnice a not z videa
audio_octave.py       kalibrace oktávy podle zvuku (PyAV)
video_downloader.py   yt-dlp (video H.264 ≤480p + zvuková stopa)
midi_generator.py     MIDI, text, JSON pro přehrávač
sheet_renderer.py     PNG notový zápis
audio_to_midi.py, instrument_separator.py, app.py    audio cesta a Streamlit GUI
web/                  přehrávač: index.html, src/ (React: App.tsx, components/), src/lib/ (logika v TS),
                      public/ (songs/, samples/), dist/ (sestavený, mimo git)
teorie/               hudební teorie, algoritmy, plán
tests/                testy
tools/                eval_detekce.py – kontrola detekce proti zvuku (basic-pitch), build_exe.py – PianoHelper.exe,
                      grechka/ – celá verze písně z neúplného tutoriálu
```

## Omezení

- Video musí ukazovat klávesnici a padající noty: buď se klávesy při hraní barví (Synthesia
  a většina tutoriálů), nebo noty při dopadu na linku nad klávesami bliknou (natočené piano –
  Pianella, Rousseau). Natočené piano je méně přesné (proti zvuku přesnost 60–73 %, úplnost
  47–61 %, krátké noty pod ~0,08 s chybí). Video bez padajících not zvládne jen `--audio`.
- Tempo se sleduje i při zrychlování/zpomalování, ale náhlé zlomy (fermata) se chvíli
  hledají znovu.
- Převedené skladby jsou jen pro osobní nácvik; do repozitáře se necommitují (`.gitignore`). Výjimky: demo
  a Гречка – Люби меня, люби (celá verze, jak vznikla: [tools/grechka/](tools/grechka/README.md)).

## Licence

MIT. Vzorky pian: viz `web/public/samples/README.md` (CC BY 3.0 / CC BY-SA 3.0).
