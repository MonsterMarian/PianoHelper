"""Doby obou nahravek (librosa beat tracking): orig_beats.npy, tut_beats_ext.npy (prodlouzene do konce videa)."""
import sys
import numpy as np, librosa
D = sys.argv[1]
def beats(wav):
    y, sr = librosa.load(wav, sr=22050)
    _, b = librosa.beat.beat_track(y=y, sr=sr, hop_length=256, start_bpm=160, tightness=400)
    return librosa.frames_to_time(b, sr=sr, hop_length=256)
np.save(f'{D}/orig_beats.npy', beats(f'{D}/orig.wav'))
tb = list(beats(f'{D}/tut.wav')); T = np.median(np.diff(tb))
while tb[-1] + T < 67: tb.append(tb[-1] + T)      # konec tutorialu dozniva, tracker tam doby nenajde
np.save(f'{D}/tut_beats_ext.npy', np.array(tb))
print('orig', len(np.load(f'{D}/orig_beats.npy')), 'tut', len(tb))
