"""Plna verze: takty originalu (beat tracking) <- takty tutorialu (Viterbi nad chromou), noty na doby originalu."""
import json, sys, numpy as np, librosa
D, OUT = sys.argv[1], sys.argv[2]   # slozka s daty, vysledna skladba
OFF = -0.069                    # posun dlazdic proti zvuku tutorialu
tb = np.load(f'{D}/tut_beats_ext.npy'); ob = np.load(f'{D}/orig_beats.npy')
notes = json.load(open(f'{D}/tiles.json'))['notes']
TPH, SPH = 0, 1                 # faze taktu (index doby, kde zacina takt) v tutorialu / originalu
def tobeat(t, bt):
    T = np.median(np.diff(bt[-20:] if t > bt[-1] else bt[:20]))
    if t < bt[0]: return (t - bt[0]) / np.median(np.diff(bt[:20]))
    if t > bt[-1]: return len(bt) - 1 + (t - bt[-1]) / T
    return float(np.interp(t, bt, np.arange(len(bt))))
def totime(b, bt):
    if b < 0: return bt[0] + b * np.median(np.diff(bt[:20]))
    if b > len(bt) - 1: return bt[-1] + (b - len(bt) + 1) * np.median(np.diff(bt[-20:]))
    return float(np.interp(b, np.arange(len(bt)), bt))
for n in notes: n['bs'], n['be'] = tobeat(n['s'] - OFF, tb), tobeat(n['e'] - OFF, tb)
NT = int(np.ceil((max(n['be'] for n in notes) - TPH) / 4))
# chroma tutorialu po dobach z not (transpozice +1 = toninou originalu)
tch = np.zeros((NT * 4, 12))
for n in notes:
    for k in range(int(np.floor(n['bs'])), int(np.ceil(n['be']))):
        ov = max(0, min(n['be'], k + 1) - max(n['bs'], k))
        if 0 <= k - TPH < NT * 4: tch[k - TPH, (n['p'] + 1) % 12] += ov * (2 if n['h'] == 'L' else 1)
y, sr = librosa.load(f'{D}/orig.wav', sr=22050)
C = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=512)
fb = librosa.time_to_frames(ob, sr=sr, hop_length=512)
sch = librosa.util.sync(C, fb, aggregate=np.median).T[1:len(ob)]   # doba k = [ob[k], ob[k+1])
NS = (len(sch) - SPH) // 4
nz = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
tb4 = nz(tch).reshape(NT, 4, 12); sb4 = nz(sch[SPH:SPH + NS * 4]).reshape(NS, 4, 12)
sim = np.einsum('ibc,jbc->ij', sb4, tb4) / 4          # (takty originalu, takty tutorialu)
STARTS = [0, 4, 8, 12, 16, 18, 20, 28, 36, 40]           # zacatky frazi v tutorialu
P = 0.35
cost = np.full((NS, NT), -1e9); back = np.zeros((NS, NT), int)
cost[0] = sim[0] - P; cost[0, 0] = sim[0, 0]
for i in range(1, NS):
    stay = np.r_[-1e9, cost[i - 1, :-1]]
    jbest = cost[i - 1].argmax()
    for j in range(NT):
        cand = [(stay[j], j - 1)]
        if j in STARTS: cand.append((cost[i - 1, jbest] - P, jbest))
        v, b = max(cand); cost[i, j] = v + sim[i, j]; back[i, j] = b
j = NT - 2 if NT - 2 >= 0 else NT - 1                 # konec: predposledni takt tutorialu (zaver)
path = [NT - 1]                                       # konci zaverem tutorialu
for i in range(NS - 1, 0, -1): path.append(back[i, path[-1]])
path = [int(x) for x in path[::-1]]
print('song bars', NS, 'tut bars', NT)
for i in range(0, NS, 8): print(f'{ob[SPH + 4 * i]:6.1f}s', path[i:i + 8], np.round(sim[i, path[i:i + 8]] if False else [sim[i + k, path[i + k]] for k in range(min(8, NS - i))], 2))

# noty: takt originalu i <- takt tutorialu path[i]
out = []
for i, j in enumerate(path):
    a = TPH + 4 * j; base = SPH + 4 * i
    cont = i + 1 < NS and path[i + 1] == j + 1
    last = i == NS - 1
    for n in notes:
        if not (a - 0.25 <= n['bs'] < a + 3.75): continue   # nota kousek pred dobou patri k ni
        bs = base + n['bs'] - a; be = base + n['be'] - a
        if not cont and not last: be = min(be, base + 4)
        s_, e_ = totime(bs, ob), totime(be, ob)
        if e_ - s_ >= 0.04: out.append({'p': n['p'], 's': round(s_, 3), 'e': round(e_, 3), 'h': n['h']})
out.sort(key=lambda n: (n['s'], n['p']))
song = {'title': 'Гречка – Люби меня, люби (celá verze)', 'source': 'https://www.youtube.com/watch?v=sJItn6bwnQ0', 'notes': out}
json.dump(song, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'not', out[0], out[-1])
