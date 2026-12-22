"""TEST3-AD-001: Test 3 Meta ad drafts (Marc, Dec 22, 2026, option B).

DRAFTS ONLY. Nothing goes to Meta. Marc's approval card is required before
any spend (CANON-13 rule 19). One-off: Marc asked S3, not Hal, to cut this ad
(CANON-13 rule 37).

Rebuilt from Weekend Wife in Miami, Episode 1: starts at the hook line ("My new
boss offered me triple pay..."), real episode voice, NO music (decision 39),
the approved caption style (ORGANIC-CLIPS-001 M3), end card
"Episodes 1–2 free. 10 more for $0.99." + "Endless Tales". No trial or
subscription wording. 9:16 and 1:1.

Usage: python ad.py <media_dir> <fonts_dir> <out_dir> [end_word_seconds]
Needs <media_dir>/timeline.json (timeline.py) for the miami episode."""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render import groups, ts, esc, ORANGE, WHITE, MAX_BYTES  # noqa: E402

AD_ID = 'miami-t3-ad-v1'
FIRST_LINE = 1                 # script line 1 = the hook line
END_AFTER = 'soap.'            # last word: "I comparison-shop for dish soap."
LEAD = 0.3                     # silence before the hook line
TAIL = 0.7
END_CARD = 4.0
CARD = ['Episodes 1–2 free.', '10 more for $0.99.', 'Endless Tales']
FORMATS = {'9x16': (1080, 1920), '1x1': (1080, 1080)}
SERIES = 'WEEKEND WIFE IN MIAMI'


def words_and_span(tl):
    lines = [l for l in tl['lines'] if l['n'] >= FIRST_LINE]
    words = [w for l in lines for w in l['words'] if w['t0'] is not None]
    end_i = next(i for i, w in enumerate(words) if w['w'] == END_AFTER)
    words = words[:end_i + 1]
    start = words[0]['t0'] - LEAD          # times are final-mix based
    return lines, words, start, words[-1]['t1'] + TAIL


def ass_for(fmt, words, shift, main_len, total, screens=None):
    W, H = FORMATS[fmt]
    square = fmt == '1x1'
    cap_size, cap_mv = (64, 70) if square else (78, 400)
    top_mv = 40 if square else 110
    big = 60 if square else 72
    out = [
        '[Script Info]', 'ScriptType: v4.00+', f'PlayResX: {W}', f'PlayResY: {H}', 'WrapStyle: 0',
        'ScaledBorderAndShadow: yes', '', '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, '
        'Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, '
        'MarginR, MarginV, Encoding',
        f'Style: Cap,Inter ExtraBold,{cap_size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,7,2,2,60,60,{cap_mv},1',
        f'Style: Top,Inter Bold,{34 if square else 40},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,1,0,1,4,0,8,60,60,{top_mv},1',
        f'Style: Big,Inter ExtraBold,{big},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,5,0,5,60,60,0,1',
        f'Style: Brand,Inter ExtraBold,{big - 6},&H000A52E8,&H000A52E8,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,4,0,5,60,60,0,1',
        '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
        f'Dialogue: 1,{ts(0)},{ts(main_len)},Top,,0,0,0,,{SERIES} · EPISODE 1',
    ]
    ws = [dict(w, t0=w['t0'] - shift, t1=w['t1'] - shift) for w in words]
    gs = screens(ws) if screens else groups(ws)
    for k, g in enumerate(gs):
        nxt = gs[k + 1][0]['t0'] if k + 1 < len(gs) else None
        for i, w in enumerate(g):
            end = g[i + 1]['t0'] if i + 1 < len(g) else max(w['t1'], w['t0'] + 0.25)
            if nxt is not None:
                end = min(end, nxt)      # never two caption screens at once
            text = ' '.join((f'{{\\c{ORANGE}}}{esc(x["w"])}{{\\c{WHITE}}}' if j == i else esc(x['w']))
                            + ('\\N' if x.get('br') else '') for j, x in enumerate(g)).replace('\\N ', '\\N')
            out.append(f'Dialogue: 0,{ts(w["t0"])},{ts(end)},Cap,,0,0,0,,{text}')
    cy = H // 2
    gap = 90 if square else 110
    out.append(f'Dialogue: 0,{ts(main_len)},{ts(total)},Big,,0,0,0,,{{\\pos({W // 2},{cy - gap})\\fad(300,0)}}{esc(CARD[0])}')
    out.append(f'Dialogue: 0,{ts(main_len)},{ts(total)},Big,,0,0,0,,{{\\pos({W // 2},{cy})\\fad(300,0)}}{esc(CARD[1])}')
    out.append(f'Dialogue: 0,{ts(main_len + 0.3)},{ts(total)},Brand,,0,0,0,,{{\\pos({W // 2},{cy + gap + 40})\\fad(300,0)}}{esc(CARD[2])}')
    return '\n'.join(out) + '\n'


def voice(media, lines, start, main_len, total, wav):
    """Voice-only: the episode's voice-line files at their original times."""
    tl = json.load(open(f'{media}/timeline.json', encoding='utf-8'))
    ins, delays = [], []
    for l in lines:
        at = tl['story']['start'] + l['at_story'] - start
        if at > main_len:
            break
        ins.append(f"{media}/segment_{l['n']:04d}.mp3")
        delays.append(max(0.0, at))
    cmd = ['ffmpeg', '-v', 'error', '-y']
    for f in ins:
        cmd += ['-i', f]
    parts = [f'[{i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={int(d * 1000)}|{int(d * 1000)}[a{i}]'
             for i, d in enumerate(delays)]
    parts.append(''.join(f'[a{i}]' for i in range(len(ins))) +
                 f'amix=inputs={len(ins)}:normalize=0:dropout_transition=0,atrim=0:{main_len:.3f},'
                 f'afade=t=out:st={main_len - 0.3:.3f}:d=0.3,loudnorm=I=-14:TP=-1.5:LRA=11,'
                 f'aresample=48000,apad=whole_dur={total:.3f}[out]')
    cmd += ['-filter_complex', ';'.join(parts), '-map', '[out]', '-ac', '2', '-ar', '48000', wav]
    subprocess.run(cmd, check=True)


def main(media, fonts, out):
    tl = json.load(open(f'{media}/timeline.json', encoding='utf-8'))
    lines, words, start, end = words_and_span(tl)
    main_len = end - start
    total = main_len + END_CARD
    os.makedirs(out, exist_ok=True)
    wav = f'{media}/ad_voice.wav'
    voice(media, lines, start, main_len, total, wav)
    made = []
    for fmt, (W, H) in FORMATS.items():
        name = f'{AD_ID}-{fmt}'
        ass_path = f'{out}/{name}.ass'
        open(ass_path, 'w', encoding='utf-8').write(ass_for(fmt, words, start, main_len, total))
        cw = 520 if fmt == '1x1' else 900
        cy = 470 if fmt == '1x1' else 740
        zoom = f'{cw}*(1+0.05*t/{main_len:.3f})'
        vf = (f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},gblur=sigma=40,"
              f"eq=brightness=-0.28:saturation=0.8,format=yuv420p[bg];"
              f"[0:v]scale=w='trunc({zoom}/2)*2':h=-2:eval=frame[fg];"
              f"[bg][fg]overlay=x='(W-w)/2':y='{cy}-h/2':enable='lt(t,{main_len:.3f})',"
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
        made.append({'file': mp4, 'seconds': round(total, 2), 'bytes': os.path.getsize(mp4), 'end_card_at': round(main_len, 2)})
    print(json.dumps(made))


if __name__ == '__main__':
    main(*sys.argv[1:4])
