"""ORGANIC-CLIPS-001 (approved by Marc Dec 18, 2026; not yet filed in canon): find where a piece of audio sits
inside the episode's final mix, by cross-correlating the waveforms.

Usage: python locate.py <final_mix.mp3> <piece.mp3> [search_seconds]
Prints JSON: {"offset": seconds, "score": 0..1}. Score near 1 = clean match.
Used to find where Belle's intro (announcement_0000.mp3) and the story
(story_body.mp3) start in final_mix.mp3. Reads files only."""
import json
import subprocess
import sys

import numpy as np
from scipy.signal import fftconvolve

RATE = 8000


def pcm(path, seconds=None, start=0.0):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(start), '-i', path]
    if seconds:
        cmd += ['-t', str(seconds)]
    cmd += ['-ac', '1', '-ar', str(RATE), '-f', 's16le', '-']
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32)


def locate(mix_path, piece_path, search=90.0, probe=8.0):
    mix = pcm(mix_path, seconds=search)
    piece = pcm(piece_path, seconds=probe)
    piece = piece - piece.mean()
    corr = fftconvolve(mix, piece[::-1], mode='valid')
    # Normalise by the energy of each mix window, so loud passages don't win.
    win = len(piece)
    energy = np.sqrt(np.convolve(mix * mix, np.ones(win, dtype=np.float32), mode='valid'))
    score = corr / (energy * np.linalg.norm(piece) + 1e-9)
    i = int(np.argmax(score))
    return {'offset': round(i / RATE, 3), 'score': round(float(score[i]), 3)}


if __name__ == '__main__':
    mix, piece = sys.argv[1], sys.argv[2]
    search = float(sys.argv[3]) if len(sys.argv) > 3 else 90.0
    print(json.dumps(locate(mix, piece, search)))
