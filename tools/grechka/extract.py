"""Cteni padajicich dlazdic z videa sJItn6bwnQ0 (natocene piano + overlay s pismeny, jen bile klavesy).
Modra dlazdice = leva ruka, zelena = prava. Svisle linky mrizky = leve okraje C; zvuk rika C1 u x=33."""
import av, json, numpy as np, sys
SRC, OUT = sys.argv[1], sys.argv[2]          # video, tiles.json
OCT = (607 - 33) / 5; W = OCT / 7
V = 146 / 60; FPS = 30; Y_HIT = 203.0; DT = 1 / 120
BAND = range(140, 162)
WHITE = [0, 2, 4, 5, 7, 9, 11]
keys = [(24 + 12 * o + pc, 33 + o * OCT + (j + 0.5) * W) for o in range(5) for j, pc in enumerate(WHITE)] + [(84, 33 + 5 * OCT + W / 2)]
mid = np.array([m for m, _ in keys]); cols = [np.arange(int(round(cx - 6)), int(round(cx + 6)) + 1) for _, cx in keys]
nT = int(70 / DT); acc = np.zeros((nT, len(keys), 3)); cnt = np.zeros(nT)
c = av.open(SRC); s = c.streams.video[0]
for i, f in enumerate(c.decode(s)):
    a = f.to_ndarray(format='rgb24').astype(int)
    for y in BAND:
        r = a[y]; on = r.mean(1) > 90   # tmave okraje dlazdic = mezera mezi opakovanymi tony
        fr = np.array([on[cc].mean() for cc in cols])
        if (fr > 0.3).mean() > 0.5: continue         # zablesk pres celou sirku
        b = int((i / FPS + (Y_HIT - y) / (V * FPS)) / DT)
        if b >= nT: continue
        g = np.array([r[cc, 1].mean() - r[cc, 2].mean() for cc in cols])
        acc[b, :, 0] += fr > 0.3
        acc[b, :, 1] += (fr > 0.3) & (g > 0)      # zelena (G > B)
        cnt[b] += 1

# biny -> noty
DT = 1 / 120
cnt = np.maximum(cnt, 1)
# biny bez pozorovani (mezery mezi radky) dopln z predchoziho
frac = acc[:, :, 0] / cnt[:, None]; green = acc[:, :, 1] / np.maximum(acc[:, :, 0], 1)
notes = []
for k, m in enumerate(mid):
    on = frac[:, k] > 0.5
    t = 0
    while t < len(on):
        if on[t]:
            t0 = t
            while t < len(on) and on[t]: t += 1
            if (t - t0) * DT >= 0.05:
                h = 'R' if green[t0:t, k].mean() > 0.5 else 'L'
                notes.append({'p': int(m), 's': round(t0*DT, 3), 'e': round(t*DT, 3), 'h': h})
        t += 1
notes.sort(key=lambda n: (n['s'], n['p']))
if notes[0]['e'] - notes[0]['s'] < 0.1:          # prvni dlazdice je ve videu jen z casti (zatmivani)
    notes[0]['s'] = round(notes[1]['s'] - 0.377, 3)
json.dump({'notes': notes}, open(OUT, 'w'))
print(len(notes), 'not ->', OUT)
