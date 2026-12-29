"""TEST3-AD-002: Test 3 ad v2 (Marc, Dec 22, 2026: "FIX IT").

Changes from v1 (ad.py):
- Tight edit: every pause is shortened so no gap between words is over
  0.4 s (v1 had 1.1 s at 4.87-5.98 s).
- Ends on tension, not calm (hook-first ad rule): the ending is one of the
  ENDINGS below, picked by name; v2 uses ENDINGS['connor'].
- End card is 3 s max and starts while the last word is still ringing.
Same as v1: real episode voice (voice-line files), NO music (decision 39), the
approved caption style, end card "Episodes 1–2 free." / "10 more for $0.99."
/ "Endless Tales", no trial or subscription wording, 9:16 + 1:1. Drafts only;
nothing goes to Meta; approval card before spend (rule 19). One-off: S3 cut
it at Marc's request, not Hal (rule 37).

Usage: python ad_v2.py <media_dir> <fonts_dir> <out_dir> [ending] [version]
Needs <media_dir>/timeline_ad.json (timeline.py ... 95 timeline_ad.json)."""
import json
import os
import subprocess
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ad import ass_for, FORMATS  # noqa: E402
from render import MAX_BYTES  # noqa: E402

RATE = 48000
PAD_IN, PAD_OUT = 0.05, 0.10     # keep breath before / ring after each piece
SPLIT_GAP = 0.30                 # pauses longer than this inside a line are shortened
JOIN_GAP = 0.16                  # silence put between pieces (word gap ~0.31 s)
CARD = 3.0                       # end card length (Marc: max 3 s)
CARD_EARLY = 0.10                # card starts this long before the last word ends
RING = 0.30                      # last word rings this long, fading, under the card

# (line number, first word index, last word index inclusive) per piece.
ENDINGS = {
    # Hook -> "So when Connor Reed called me ... I assumed I was getting fired." ->
    # "You wanted to see me, Mister Reed?" -> "Close the door. Sit down. And call
    # me Connor, because what I am about to say to you is going to sound insane"
    'connor': [(1, 0, None), (7, 0, 'fired.'), (8, 0, None), (9, 0, 'insane,')],
    # Hook -> "But the hospital ... down payment. And my mother needed a new valve
    # in her heart, and the surgeon's office needed eighty thousand dollars, and
    # my savings account had exactly four thousand one hundred and twelve dollars in it"
    'money': [(1, 0, None), (5, 0, 'it,')],
    # TEST3-AD-007 (Marc, Dec 28, 2026, 8:22 PM ET): money stakes, then Episode 1's own cliffhanger:
    # DIANE: "Tomorrow at sunset, you and Connor are going to renew yours with us. ... In front of everyone."
    'money3': [(1, 0, None), (5, 0, 'it,'), (78, 45, 'us.'), (78, 63, 'everyone.')],
    # TEST3-AD-008 (Marc, Dec 28, 2026, 8:40 PM ET): as money3, but without the hospital sentence and with
    # Diane's first sentence ("Robert and I renewed our vows on this beach.") so "yours" is clear.
    'money4': [(1, 0, None), (5, 12, 'it,'), (78, 0, 'beach.'), (78, 45, 'us.'), (78, 63, 'everyone.')],
}


# TEST3-AD-003 (Marc, Dec 22, 2026): caption screens set by hand at phrase
# breaks, so no screen reads as broken grammar on its own (v2 showed
# "you is going to"). Each screen is the exact spoken words, in order; the
# build fails if they don't match the audio's words.
SCREENS = {
    'connor': [
        'My new boss offered me', 'triple pay', 'if I pretend to be his wife', 'for one weekend in Miami.',
        'So when Connor Reed', 'called me into his office', 'on a Thursday afternoon,', 'nine days after',
        'he became my boss,', 'I assumed', 'I was getting fired.',
        'You wanted to see me,', 'Mister Reed?',
        'Close the door.', 'Sit down.', 'And call me Connor,',
        'because what I am | about to say', 'to you is going to | sound insane…',
    ],
    # TEST3-AD-004 (Marc, Dec 28, 2026): the parked "money" ending, as its own ad.
    'money': [
        'My new boss offered me', 'triple pay', 'if I pretend to be his wife', 'for one weekend in Miami.',
        'But the hospital', 'does not take | fiscal responsibility', 'as a down payment.',
        'And my mother needed', 'a new valve in her heart,', "and the surgeon's office", 'needed eighty thousand dollars,',
        'and my savings account | had exactly', 'four thousand | one hundred and twelve', 'dollars in it…',
    ],
    'money3': [
        'My new boss offered me', 'triple pay', 'if I pretend to be his wife', 'for one weekend in Miami.',
        'But the hospital', 'does not take | fiscal responsibility', 'as a down payment.',
        'And my mother needed', 'a new valve in her heart,', "and the surgeon's office", 'needed eighty thousand dollars,',
        'and my savings account | had exactly', 'four thousand | one hundred and twelve', 'dollars in it,',
        'Tomorrow at sunset,', 'you and Connor are going to | renew yours with us.', 'In front of everyone.',
    ],
    'money4': [
        'My new boss offered me', 'triple pay', 'if I pretend to be his wife', 'for one weekend in Miami.',
        'And my mother needed', 'a new valve in her heart,', "and the surgeon's office", 'needed eighty thousand dollars,',
        'and my savings account | had exactly', 'four thousand | one hundred and twelve', 'dollars in it,',
        'Robert and I | renewed our vows', 'on this beach.',
        'Tomorrow at sunset,', 'you and Connor are going to | renew yours with us.', 'In front of everyone.',
    ],
}

# TEST3-AD-005 (Marc, Dec 28, 2026): optional large hook line on screen for the
# first 2 s (the spoken hook and its captions play as usual underneath).
HOOK_SECONDS = 2.0


def add_hook(ass_text, fmt, hook):
    W, H = FORMATS[fmt]
    size, y = (76, 300) if fmt == '1x1' else (96, 560)
    style = (f'Style: HookBig,Inter ExtraBold,{size},&H00FFFFFF,&H00FFFFFF,&H00000000,&HB0000000,'
             f'-1,0,0,0,100,100,0,0,3,26,0,5,70,70,0,1\n')
    assert '\n\n[Events]' in ass_text
    ass_text = ass_text.replace('\n\n[Events]', '\n' + style + '\n[Events]', 1)
    from ad import ts, esc
    # Hand-set breaks: " || " breaks in every format, " | " only in 9:16.
    parts = [[w.strip() for w in half.split(' | ')] for half in hook.split(' || ')]
    lines = [w for half in parts for w in half] if fmt == '9x16' else [' '.join(half) for half in parts]
    body = '\\N'.join(esc(l) for l in lines)
    ev = f'Dialogue: 3,{ts(0)},{ts(HOOK_SECONDS)},HookBig,,0,0,0,,{{\\pos({W // 2},{y})\\fad(0,250)}}{body}\n'
    return ass_text + ev


def planned(ending):
    plan = SCREENS[ending]

    def split(ws):
        out, i = [], 0
        for screen in plan:
            # " | " marks a hand-set line break inside the screen.
            toks = screen.split()
            words = [t for t in toks if t != '|']
            breaks = {sum(1 for t in toks[:j] if t != '|') - 1 for j, t in enumerate(toks) if t == '|'}
            n = len(words)
            got = ' '.join(w['w'] for w in ws[i:i + n])
            if got != ' '.join(words):
                raise SystemExit(f'caption plan mismatch: planned "{screen}" but audio words are "{got}"')
            out.append([dict(w, br=(k in breaks)) for k, w in enumerate(ws[i:i + n])])
            i += n
        if i != len(ws):
            raise SystemExit(f'caption plan covers {i} of {len(ws)} words')
        return out
    return split


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(RATE), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32).reshape(-1, 2) / 32768


def pieces(tl, ending):
    """Word runs to keep, each with its source line and times within that line file."""
    by_n = {l['n']: l for l in tl['lines']}
    out = []
    for n, first, last in ENDINGS[ending]:
        line = by_n[n]
        base = tl['story']['start'] + line['at_story']          # line file starts here in final-mix time
        ws = [w for w in line['words'] if w['t0'] is not None]
        end = len(ws) - 1 if last is None else next(i for i, w in enumerate(ws) if w['w'] == last)
        run = []
        for i in range(first, end + 1):
            w = dict(ws[i], t0=ws[i]['t0'] - base, t1=ws[i]['t1'] - base)
            if run and w['t0'] - run[-1]['t1'] > SPLIT_GAP:
                out.append((n, run))
                run = []
            run.append(w)
        out.append((n, run))
    return out


def build(media, tl, ending):
    files, audio, words, t = {}, [], [], 0.0
    ps = pieces(tl, ending)
    fade = int(0.008 * RATE)
    for k, (n, run) in enumerate(ps):
        if n not in files:
            files[n] = decode(f'{media}/segment_{n:04d}.mp3')
        src = files[n]
        last = k == len(ps) - 1
        a = max(0.0, run[0]['t0'] - PAD_IN)
        b = run[-1]['t1'] + (RING if last else PAD_OUT)
        chunk = src[int(a * RATE):int(b * RATE)].copy()
        ramp = np.linspace(0, 1, fade)[:, None]
        chunk[:fade] *= ramp
        tail = int((RING if last else 0.02) * RATE)
        chunk[-tail:] *= np.linspace(1, 0, tail)[:, None]
        for w in run:
            words.append(dict(w, t0=round(t + w['t0'] - a, 3), t1=round(t + w['t1'] - a, 3)))
        audio.append(chunk)
        t += len(chunk) / RATE
        if not last:
            audio.append(np.zeros((int(JOIN_GAP * RATE), 2), dtype=np.float32))
            t += JOIN_GAP
    last_word_end = words[-1]['t1']
    return np.concatenate(audio), words, last_word_end


def longest_gap(wav, until):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', wav, '-t', f'{until:.3f}', '-ac', '1', '-ar', '16000',
                          '-f', 's16le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768
    w = 160
    n = len(x) // w
    db = 20 * np.log10(np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-9)
    best = cur = 0
    for v in db:
        cur = cur + 1 if v < -40 else 0
        best = max(best, cur)
    return best / 100


def main(media, fonts, out, ending='connor', version='2', captions='auto', name_base=None, hook=None, card=None):
    # TEST3-AD-006 (Marc, Dec 28, 2026, 2:57 PM ET): end card text can be set, e.g. no price:
    # "Episodes 1–2 free.|Start free|Endless Tales".
    if card:
        import ad
        ad.CARD = card.split('|')
    tl = json.load(open(f'{media}/timeline_ad.json', encoding='utf-8'))
    audio, words, last_end = build(media, tl, ending)
    card_start = round(last_end - CARD_EARLY, 3)
    total = round(card_start + CARD, 3)
    # The cut word ends mid-sentence: show it with an ellipsis, not the comma.
    if words[-1]['w'].endswith(','):
        words[-1]['w'] = words[-1]['w'][:-1] + '…'
    os.makedirs(out, exist_ok=True)
    pre = f'{media}/ad_v{version}_raw.wav'
    wav = f'{media}/ad_v{version}_voice.wav'
    import wave
    with wave.open(pre, 'wb') as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(RATE)
        f.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', pre, '-af',
                    f'loudnorm=I=-14:TP=-1.5:LRA=11,aresample={RATE},apad=whole_dur={total:.3f}',
                    '-t', f'{total:.3f}', '-ac', '2', '-ar', str(RATE), wav], check=True)
    report = {'ending': ending, 'last_line_ends': round(last_end, 2), 'card_start': card_start, 'total': total,
              'longest_gap_before_card': longest_gap(wav, card_start), 'files': []}
    for fmt, (W, H) in FORMATS.items():
        name = f'{name_base or "miami-t3-ad-v" + version}-{fmt}'
        ass_path = f'{out}/{name}.ass'
        text = ass_for(fmt, words, 0.0, card_start, total, planned(ending) if captions == 'plan' else None)
        if hook:
            text = add_hook(text, fmt, hook)
        open(ass_path, 'w', encoding='utf-8').write(text)
        cw = 520 if fmt == '1x1' else 900
        cy = 470 if fmt == '1x1' else 740
        zoom = f'{cw}*(1+0.05*t/{card_start:.3f})'
        vf = (f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},gblur=sigma=40,"
              f"eq=brightness=-0.28:saturation=0.8,format=yuv420p[bg];"
              f"[0:v]scale=w='trunc({zoom}/2)*2':h=-2:eval=frame[fg];"
              f"[bg][fg]overlay=x='(W-w)/2':y='{cy}-h/2':enable='lt(t,{card_start:.3f})',"
              f"subtitles='{ass_path}':fontsdir='{fonts}',format=yuv420p[v]")
        mp4 = f'{out}/{name}.mp4'
        for crf in range(20, 27):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-t', f'{total:.3f}',
                            '-i', f'{media}/cover.jpg', '-i', wav, '-filter_complex', vf, '-map', '[v]', '-map', '1:a',
                            '-t', f'{total:.3f}', '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', str(crf),
                            '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
                            '-movflags', '+faststart', mp4], check=True)
            if os.path.getsize(mp4) <= MAX_BYTES:
                break
        report['files'].append({'file': mp4, 'bytes': os.path.getsize(mp4)})
    print(json.dumps(report))


if __name__ == '__main__':
    main(*sys.argv[1:10])
