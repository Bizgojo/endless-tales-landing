"""ORGANIC-CLIPS-001 (approved by Marc Dec 18, 2026; not yet filed in canon): build the timeline of one clip.

Usage: python timeline.py <slug> <media_dir> <script.txt> <announcement.txt>
Reads (already downloaded by fetch.py, read-only sources):
  <media_dir>/final_mix.mp3, story_body.mp3, announcement_0000.mp3,
  segment_NNNN.mp3 (the voice-only line files)
Writes <media_dir>/timeline.json:
  belle:  start/end of Belle's intro inside final_mix, and its words
  story:  where the story starts inside final_mix; each line with its words
  cut:    the clip end = first sentence end after 60 s of story
  check:  how well the audio matches the script (see README)

How the parts are found:
- Script lines after [START AUDIO DRAMA SCRIPT] are numbered from 1; spoken
  lines and [BEAT]/[PAUSE] lines have a segment_NNNN.mp3, [SFX] lines don't.
- Each line file is found inside story_body.mp3 by waveform match (locate.py).
- Words inside each line are timed by forced alignment (PocketSphinx, free,
  runs here) against the script text, so caption words are the script's.
"""
import json
import os
import re
import subprocess
import sys

import numpy as np
from pocketsphinx import Decoder

sys.path.insert(0, os.path.dirname(__file__))
from locate import pcm  # noqa: E402
from scipy.signal import fftconvolve  # noqa: E402

STORY_SECONDS = 60.0
RATE16 = 16000

# espeak-ng "-x" (Kirshenbaum) phonemes -> CMU phones, for names the
# aligner's dictionary lacks (e.g. Priya, Nandan). Rough is fine: it only
# has to be close enough to keep the timing on track.
KIRSH = [
    ('aI', 'AY'), ('eI', 'EY'), ('oU', 'OW'), ('aU', 'AW'), ('OI', 'OY'),
    ('i@', 'IY'), ('e@', 'EH'), ('U@', 'UH'), ('3:', 'ER'), ('A:', 'AA'),
    ('i:', 'IY'), ('u:', 'UW'), ('O:', 'AO'), ('tS', 'CH'), ('dZ', 'JH'),
    ('a#', 'AH'), ('@L', 'AH L'), ('I2', 'IH'),
    ('@', 'AH'), ('a', 'AE'), ('A', 'AA'), ('E', 'EH'), ('I', 'IH'), ('i', 'IY'),
    ('O', 'AO'), ('U', 'UH'), ('V', 'AH'), ('0', 'AA'), ('3', 'ER'), ('u', 'UW'),
    ('e', 'EH'), ('o', 'OW'), ('T', 'TH'), ('D', 'DH'), ('S', 'SH'), ('Z', 'ZH'),
    ('N', 'NG'), ('j', 'Y'), ('b', 'B'), ('d', 'D'), ('f', 'F'), ('g', 'G'),
    ('h', 'HH'), ('k', 'K'), ('l', 'L'), ('m', 'M'), ('n', 'N'), ('p', 'P'),
    ('r', 'R'), ('s', 'S'), ('t', 'T'), ('v', 'V'), ('w', 'W'), ('z', 'Z'),
]


def g2p(word):
    x = subprocess.run(['espeak-ng', '-q', '-x', word], capture_output=True, text=True).stdout
    x = re.sub(r"[',%=_:!\s]", lambda m: ':' if m.group(0) == ':' else '', x)
    out, i = [], 0
    while i < len(x):
        for k, v in KIRSH:
            if x.startswith(k, i):
                out += v.split()
                i += len(k)
                break
        else:
            i += 1
    return ' '.join(out)


def words_of(text):
    """Caption words exactly as written, plus the aligner's form of each."""
    shown = re.findall(r"[A-Za-z0-9][A-Za-z0-9'’\-]*[A-Za-z0-9]?[.,!?;:—…\"”)]*|—", text)
    shown = [w for w in shown if re.search(r'[A-Za-z0-9]', w)]
    keys = []
    for w in shown:
        # "ex-husband" is said as two words: align the parts, show it whole.
        parts = [re.sub(r"[^a-z0-9']", '', p) for p in w.lower().replace('’', "'").split('-')]
        keys.append(' '.join(p for p in parts if p))
    return shown, keys


class Aligner:
    def __init__(self):
        self.d = Decoder(samprate=RATE16, bestpath=False, loglevel='ERROR')
        self.added = {}

    def key(self, k):
        if self.d.lookup_word(k) is not None:
            return k
        if k.endswith("'s") and self.d.lookup_word(k[:-2]) is not None:
            base = self.d.lookup_word(k[:-2])
            self.d.add_word(k, base + ' Z', True)
            return k
        if k not in self.added:
            phones = g2p(k) or 'AH'
            self.d.add_word(k, phones, True)
            self.added[k] = phones
        return k

    def align(self, audio16, keys):
        """Returns [(start, end)] per key, seconds from the audio start."""
        ks = [self.key(p) for k in keys if k for p in k.split()]
        raw = audio16.astype(np.int16).tobytes()
        d = self.d
        d.set_align_text(' '.join(ks))
        d.start_utt(); d.process_raw(raw, full_utt=True); d.end_utt()
        d.set_alignment()
        d.start_utt(); d.process_raw(raw, full_utt=True); d.end_utt()
        got = [(w.name, w.start / 100, (w.start + w.duration) / 100)
               for w in d.get_alignment() if not w.name.startswith('<') and w.name != '[NOISE]']
        times, j = [], 0
        for k in keys:
            if not k:
                times.append(None)
                continue
            # alignment returns words in order; tolerate "word(2)" variants
            span = []
            for p in k.split():
                while j < len(got) and re.sub(r'\(\d+\)$', '', got[j][0]) != p:
                    j += 1
                if j < len(got):
                    span.append((got[j][1], got[j][2]))
                    j += 1
            times.append((span[0][0], span[-1][1]) if span else None)
        return times


def parse_items(script):
    body = script.split('[START AUDIO DRAMA SCRIPT]', 1)[1]
    items = []
    for line in body.split('\n'):
        line = line.strip()
        if not line:
            continue
        if line.startswith('[') and line.endswith(']'):
            items.append({'kind': line[1:].split(':')[0].strip().upper(), 'raw': line})
            continue
        m = re.match(r"^([A-Z][A-Z .'’\-]+):\s*(.*)$", line)
        if m:
            text = m.group(2).strip().strip('"“”').strip()
            items.append({'kind': 'LINE', 'speaker': m.group(1).strip(), 'text': text})
        else:
            items.append({'kind': 'OTHER', 'raw': line})
    for n, it in enumerate(items, 1):
        it['n'] = n
    return items


def find_in(hay, needle, start_s, window_s, rate):
    a = int(start_s * rate)
    b = min(len(hay), a + int(window_s * rate) + len(needle))
    seg = hay[a:b]
    if len(seg) < len(needle):
        return None, 0.0
    nd = needle - needle.mean()
    corr = fftconvolve(seg, nd[::-1], mode='valid')
    energy = np.sqrt(np.convolve(seg * seg, np.ones(len(nd), dtype=np.float32), mode='valid'))
    score = corr / (energy * np.linalg.norm(nd) + 1e-9)
    i = int(np.argmax(score))
    return start_s + i / rate, float(score[i])


def main(slug, media, script_path, ann_path, story_seconds=None, out_name='timeline.json'):
    global STORY_SECONDS
    if story_seconds:
        STORY_SECONDS = float(story_seconds)
    script = open(script_path, encoding='utf-8').read()
    announcement = open(ann_path, encoding='utf-8').read().strip()
    items = parse_items(script)
    al = Aligner()

    # 1. Belle and the story inside the final mix (8 kHz match).
    mix8 = pcm(f'{media}/final_mix.mp3', seconds=120)
    belle8 = pcm(f'{media}/announcement_0000.mp3', seconds=8)
    body8 = pcm(f'{media}/story_body.mp3', seconds=8)
    belle_at, belle_score = find_in(mix8, belle8, 0, 60, 8000)
    story_at, story_score = find_in(mix8, body8, 0, 90, 8000)
    belle_len = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0',
                                      f'{media}/announcement_0000.mp3'], capture_output=True, text=True).stdout)

    # Belle's words, aligned on her voice-only file.
    raw =subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{media}/announcement_0000.mp3', '-ac', '1', '-ar', str(RATE16),
                          '-f', 's16le', '-'], capture_output=True, check=True).stdout
    ann16 = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
    shown, keys = words_of(announcement)
    t = al.align(ann16, keys)
    belle_words = [{'w': s, 't0': round(belle_at + a[0], 3), 't1': round(belle_at + a[1], 3)} if a else {'w': s, 't0': None, 't1': None}
                   for s, a in zip(shown, t)]

    # 2. Each story line inside story_body (8 kHz match), then its words.
    body_full8 = pcm(f'{media}/story_body.mp3', seconds=STORY_SECONDS + 60)
    lines, cursor, cut = [], 0.0, None
    for it in items:
        if it['kind'] != 'LINE':
            continue
        f = f"{media}/segment_{it['n']:04d}.mp3"
        if not os.path.exists(f):
            raise SystemExit(f"missing line file {f} for line {it['n']}")
        seg8 = pcm(f, seconds=4)
        at, score = find_in(body_full8, seg8, max(0, cursor - 1), 20, 8000)
        if at is None:
            break
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(RATE16), '-f', 's16le', '-'],
                             capture_output=True, check=True).stdout
        a16 = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
        dur = len(a16) / RATE16
        shown, keys = words_of(it['text'])
        tt = al.align(a16, keys)
        words = []
        for s, a in zip(shown, tt):
            words.append({'w': s, 't0': round(story_at + at + a[0], 3) if a else None,
                          't1': round(story_at + at + a[1], 3) if a else None})
        lines.append({'n': it['n'], 'speaker': it['speaker'], 'text': it['text'], 'at_story': round(at, 3),
                      'match': round(score, 3), 'dur': round(dur, 3), 'words': words})
        cursor = at + dur
        # cut: first sentence end after STORY_SECONDS of story
        for w in words:
            if w['t1'] is not None and w['t1'] - story_at >= STORY_SECONDS and re.search(r'[.!?…]["”)]?$', w['w']):
                cut = w['t1']
                break
        if cut:
            break

    all_words = belle_words + [w for ln in lines for w in ln['words'] if cut is None or (w['t0'] or 0) <= cut]
    timed = [w for w in all_words if w['t0'] is not None]
    durs = [w['t1'] - w['t0'] for w in timed]
    plausible = sum(1 for d in durs if 0.04 <= d <= 1.6)
    out = {
        'slug': slug,
        'belle': {'start': round(belle_at, 3), 'end': round(belle_at + belle_len, 3), 'match': round(belle_score, 3),
                  'text': announcement, 'words': belle_words},
        'story': {'start': round(story_at, 3), 'match': round(story_score, 3)},
        'lines': lines,
        'cut': round(cut, 3) if cut else None,
        'check': {
            'words': len(all_words),
            'timed': len(timed),
            'plausible_timing': plausible,
            'line_match_min': round(min(l['match'] for l in lines), 3) if lines else None,
            'new_pronunciations': al.added,
        },
    }
    json.dump(out, open(f'{media}/{out_name}', 'w'), indent=1, ensure_ascii=False)
    c = out['check']
    print(json.dumps({'slug': slug, 'belle': out['belle']['start'], 'belle_end': out['belle']['end'], 'story': out['story']['start'],
                      'cut': out['cut'], 'lines': len(lines), **c}, ensure_ascii=False))


if __name__ == '__main__':
    main(*sys.argv[1:7])
