# Гречка – Люби меня, люби: celá verze z tutoriálu

`web/public/songs/grechka-lyubi-menya-lyubi.json` vznikl z tutoriálu
[sJItn6bwnQ0](https://www.youtube.com/watch?v=sJItn6bwnQ0) (67 s, A moll), který ukazuje jen asi 40 % písně.
Zbytek je poskládaný z jeho taktů podle originálu [DBGCHjBSNzo](https://www.youtube.com/watch?v=DBGCHjBSNzo)
(3:07, B♭ moll) a noty jsou na dobách originálu.

1. **Čtení dlaždic** (`extract.py`): `note_detector.py` na tomhle videu selže (malé dlaždice s písmeny nad
   natočeným pianem). Video používá jen bílé klávesy: vzorkuje se pás řádků nad linkou dopadu po bílých
   klávesách, světlá dlaždice = nota, tmavý okraj = mezera mezi opakovanými tóny, zelená = pravá ruka.
   Rychlost pádu 2,43 px/snímek, levý okraj C1 na x = 33. Proti zvuku tutoriálu (basic-pitch) 93 % přesnost.
2. **Doby** (`beats.py`): beat tracking obou nahrávek (~161 BPM, takt = 4 doby).
3. **Složení** (`build.py`): chroma originálu po dobách proti chromě not tutoriálu (+1 půltón),
   Viterbi přiřadí každému taktu originálu takt tutoriálu (souvislé úseky zdarma, skok jen na začátek fráze,
   konec = závěr tutoriálu). Vyjde: sloka, předrefrén, 3× refrén, sloka 2, předrefrén, refrény, mezihra, refrény.
   Noty se přepočtou z dob tutoriálu na doby originálu. Tónina zůstává A moll (o půltón níž než nahrávka).

```bash
D=output/grechka; mkdir -p $D
python main.py https://www.youtube.com/watch?v=sJItn6bwnQ0 --skip-sheet      # stáhne video do output/
python -m yt_dlp --js-runtimes node -f bestaudio -o "$D/tut.%(ext)s"  https://www.youtube.com/watch?v=sJItn6bwnQ0
python -m yt_dlp --js-runtimes node -f bestaudio -o "$D/orig.%(ext)s" https://www.youtube.com/watch?v=DBGCHjBSNzo
python tools/eval_detekce.py wav $D/tut.webm $D/tut.wav
python tools/eval_detekce.py wav $D/orig.webm $D/orig.wav
python tools/grechka/extract.py "output/Гречка - Люби меня, люби - Пианино.mp4" $D/tiles.json
output/venv-bp/Scripts/python tools/grechka/beats.py $D                       # librosa (prostředí z README)
output/venv-bp/Scripts/python tools/grechka/build.py $D web/public/songs/grechka-lyubi-menya-lyubi.json
```
