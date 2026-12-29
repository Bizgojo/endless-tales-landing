"""ORGANIC-CLIPS-001 (approved by Marc Dec 18, 2026; not yet filed in canon): render one post per platform.

Usage: python render.py <slug> <media_dir> <fonts_dir> <out_dir>
Needs <media_dir>/timeline.json (timeline.py) and the files fetch.py got.
Writes <out_dir>/<post id>.mp4 for each platform, plus <post id>.ass.

Version B (voice only): Belle's intro file and the story's voice-line files
placed at their original times; no sting, no music. 1080x1920, 30 fps,
H.264 + AAC, loudness -14 LUFS. Picture: blurred cover background, the cover
with a slow zoom, series name, the hook line (first seconds), captions with
the spoken word in orange, then the end card:
  "Episodes 1 and 2 free · no card" + endless-tales.com/p/<post id>."""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONF = json.load(open(os.path.join(HERE, '..', 'clips.json'), encoding='utf-8'))
PLATFORM_CODE = {'tiktok': 'tt', 'instagram': 'ig', 'youtube': 'yt'}
SITE = 'endless-tales.com'
W, H, FPS = 1080, 1920, 30
MAX_BYTES = 7_300_000   # under the Drive connector's ~7.5 MB per file
BELLE_AT = 0.3      # Belle starts 0.3 s in (no sting in version B)
TAIL = 0.8          # breath after the last word
END_CARD = 4.0      # seconds
HOOK_UNTIL = 5.0    # hook line shown for the first seconds
COVER_W, COVER_CY = 900, 740   # cover width; its centre stays here while it zooms
ORANGE = '&H000A52E8&'   # #e8520a (ASS is BGR)
WHITE = '&H00FFFFFF&'


def post_id(clip, platform):
    return f"{clip['go']}-e1-{PLATFORM_CODE[platform]}-v{clip['version']}"


def ts(t):
    t = max(0.0, t)
    h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f'{h}:{m:02d}:{s:05.2f}'


def esc(text):
    return text.replace('\\', '\\\\').replace('{', '(').replace('}', ')').replace('\n', '\\N')


def groups(words, max_words=4, max_gap=0.45):
    """Caption groups: up to 4 words, broken at sentence/clause ends and pauses."""
    out, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else None
        end = (len(cur) >= max_words or re.search(r'[.!?…,;:—]["”)]?$', w['w'])
               or nxt is None or nxt['t0'] - w['t1'] > max_gap)
        if end:
            out.append(cur)
            cur = []
    return out


def ass(clip, tl, shift, total, card_text):
    lines = [
        '[Script Info]', 'ScriptType: v4.00+', f'PlayResX: {W}', f'PlayResY: {H}', 'WrapStyle: 0',
        'ScaledBorderAndShadow: yes', '',
        '[V4+ Styles]',
        'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, '
        'Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, '
        'MarginR, MarginV, Encoding',
        # captions: white, thick black outline, lower third
        'Style: Cap,Inter ExtraBold,78,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,7,2,2,70,70,400,1',
        # series name, small, top
        'Style: Top,Inter Bold,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,1,0,1,4,0,8,60,60,110,1',
        # hook line: on a dark box over the top of the cover
        'Style: Hook,Inter ExtraBold,58,&H00FFFFFF,&H00FFFFFF,&H40000000,&H40000000,-1,0,0,0,100,100,0,0,3,18,0,8,90,90,250,1',
        # end card
        'Style: Big,Inter ExtraBold,76,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,5,0,5,80,80,0,1',
        'Style: Link,Inter Bold,50,&H000A52E8,&H000A52E8,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,4,0,5,60,60,0,1',
        'Style: Small,Inter Bold,44,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,4,0,5,60,60,0,1',
        '',
        '[Events]',
        'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ]
    main_end = total - END_CARD
    lines.append(f"Dialogue: 1,{ts(0)},{ts(main_end)},Top,,0,0,0,,{esc(clip['series'].upper() + ' · EPISODE 1')}")
    lines.append(f"Dialogue: 2,{ts(0.2)},{ts(HOOK_UNTIL)},Hook,,0,0,0,,{{\\fad(250,350)}}{esc(clip['hook'])}")
    words = [dict(w, t0=w['t0'] - shift, t1=w['t1'] - shift)
             for w in tl['belle']['words'] + [w for ln in tl['lines'] for w in ln['words']]
             if w['t0'] is not None and w['t0'] - shift < main_end - TAIL + 0.01]
    for g in groups(words):
        for i, w in enumerate(g):
            start = w['t0']
            end = g[i + 1]['t0'] if i + 1 < len(g) else max(w['t1'], start + 0.25)
            text = ' '.join((f'{{\\c{ORANGE}}}{esc(x["w"])}{{\\c{WHITE}}}' if j == i else esc(x['w'])) for j, x in enumerate(g))
            lines.append(f'Dialogue: 0,{ts(start)},{ts(end)},Cap,,0,0,0,,{text}')
    c0 = main_end
    lines.append(f"Dialogue: 0,{ts(c0)},{ts(total)},Big,,0,0,0,,{{\\pos(540,720)\\fad(300,0)}}{esc(clip['series'])}")
    lines.append(f"Dialogue: 0,{ts(c0)},{ts(total)},Big,,0,0,0,,{{\\pos(540,900)\\fad(300,0)\\fs54}}{esc(card_text[0])}")
    lines.append(f"Dialogue: 0,{ts(c0 + 0.3)},{ts(total)},Small,,0,0,0,,{{\\pos(540,1180)\\fad(300,0)}}Keep listening:")
    lines.append(f"Dialogue: 0,{ts(c0 + 0.3)},{ts(total)},Link,,0,0,0,,{{\\pos(540,1260)\\fad(300,0)}}{esc(card_text[1])}")
    lines.append(f"Dialogue: 0,{ts(c0 + 0.6)},{ts(total)},Small,,0,0,0,,{{\\pos(540,1360)\\fad(300,0)}}Link in bio")
    return '\n'.join(lines) + '\n'


def voice_track(media, tl, shift, total, out_wav):
    """Belle + voice lines at their original times (version B: no music)."""
    inputs, delays = [f"{media}/announcement_0000.mp3"], [tl['belle']['start'] - shift]
    for ln in tl['lines']:
        inputs.append(f"{media}/segment_{ln['n']:04d}.mp3")
        delays.append(tl['story']['start'] + ln['at_story'] - shift)
    cmd = ['ffmpeg', '-v', 'error', '-y']
    for f in inputs:
        cmd += ['-i', f]
    parts = []
    for i, d in enumerate(delays):
        ms = int(round(d * 1000))
        parts.append(f'[{i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[a{i}]')
    mix = ''.join(f'[a{i}]' for i in range(len(inputs)))
    main_len = total - END_CARD
    parts.append(f'{mix}amix=inputs={len(inputs)}:normalize=0:dropout_transition=0,'
                 f'atrim=0:{main_len:.3f},afade=t=out:st={main_len - 0.35:.3f}:d=0.35,'
                 f'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,apad=whole_dur={total:.3f}[out]')
    cmd += ['-filter_complex', ';'.join(parts), '-map', '[out]', '-ac', '2', '-ar', '48000', out_wav]
    subprocess.run(cmd, check=True)


def render(slug, media, fonts, out):
    clip = next(c for c in CONF['clips'] if c['slug'] == slug)
    tl = json.load(open(f'{media}/timeline.json', encoding='utf-8'))
    shift = tl['belle']['start'] - BELLE_AT
    total = (tl['cut'] - shift) + TAIL + END_CARD
    os.makedirs(out, exist_ok=True)
    wav = f'{media}/voice_b.wav'
    voice_track(media, tl, shift, total, wav)
    main_end = total - END_CARD
    made = []
    for platform in CONF['platforms']:
        pid = post_id(clip, platform)
        card = [CONF['end_card'][0] + ' · ' + CONF['end_card'][1], f'{SITE}/p/{pid}']
        ass_path = f'{out}/{pid}.ass'
        open(ass_path, 'w', encoding='utf-8').write(ass(clip, tl, shift, total, card))
        zoom = f"{COVER_W}*(1+0.06*t/{main_end:.3f})"
        vf = (
            f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},gblur=sigma=40,"
            f"eq=brightness=-0.28:saturation=0.8,format=yuv420p[bg];"
            f"[0:v]scale=w='trunc({zoom}/2)*2':h=-2:eval=frame[fg];"
            f"[bg][fg]overlay=x='(W-w)/2':y='{COVER_CY}-h/2':enable='lt(t,{main_end:.3f})':shortest=0,"
            f"subtitles='{ass_path}':fontsdir='{fonts}',format=yuv420p[v]"
        )
        mp4 = f'{out}/{pid}.mp4'
        # Size cap (Marc, Dec 18, 2026): the Google Drive connector takes about
        # 7.5 MB per file, so keep every post at or under MAX_BYTES by
        # stepping the quality down one notch at a time (CRF 20 -> 26 max).
        for crf in range(20, 27):
            subprocess.run([
                'ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', str(FPS), '-t', f'{total:.3f}',
                '-i', f'{media}/cover.jpg', '-i', wav, '-filter_complex', vf, '-map', '[v]', '-map', '1:a',
                '-t', f'{total:.3f}', '-r', str(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', str(crf),
                '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
                '-movflags', '+faststart', mp4], check=True)
            if os.path.getsize(mp4) <= MAX_BYTES:
                break
        else:
            raise SystemExit(f'{pid}: still over {MAX_BYTES} bytes at CRF 26')
        made.append({'post_id': pid, 'platform': platform, 'file': mp4, 'seconds': round(total, 2),
                     'crf': crf, 'bytes': os.path.getsize(mp4)})
    print(json.dumps(made))


if __name__ == '__main__':
    render(*sys.argv[1:5])
