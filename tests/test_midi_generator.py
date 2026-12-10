"""Nazvy z azbuky: knihovna i MIDI dostanou latinku (driv vsechno skoncilo jako song.json a MIDI spadlo)."""
import os
import sys
import tempfile

import mido

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from midi_generator import notes_to_midi, save_song  # noqa: E402
from note_detector import DetectedNote  # noqa: E402

TITLE = 'Гречка - Люби меня, люби - Пианино'


def test_cyrillic_title():
    notes = [DetectedNote(57, 0.0, 0.5, hand='L'), DetectedNote(69, 0.5, 1.0, hand='R')]
    with tempfile.TemporaryDirectory() as d:
        assert os.path.basename(save_song(notes, d, TITLE)) == 'grechka-lyubi-menya-lyubi-pianino.json'
        path = notes_to_midi(notes, os.path.join(d, 'x.mid'), title=TITLE)
        assert len(mido.MidiFile(path).tracks) == 2
        single = notes_to_midi([DetectedNote(57, 0.0, 0.5)], os.path.join(d, 'y.mid'), title=TITLE)
        assert mido.MidiFile(single).tracks[0].name == 'grechka - lyubi menya, lyubi - pianino'
