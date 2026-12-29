"""ORGANIC-CLIPS-001: download the existing audio and cover of each clip's
episode (read only; Marc's standing approval, Dec 18, 2026).

Usage: python fetch.py <media_root> [slug ...]
Writes <media_root>/<slug>/: final_mix.mp3, story_body.mp3,
announcement_0000.mp3, segment_0001..0015.mp3 (those that exist), cover.jpg.
Nothing is uploaded or changed anywhere."""
import json
import os
import sys
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CONF = json.load(open(os.path.join(HERE, '..', 'clips.json'), encoding='utf-8'))
SEGMENTS = 15


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return True
    try:
        with urllib.request.urlopen(url, timeout=120) as r, open(path + '.part', 'wb') as f:
            f.write(r.read())
        os.replace(path + '.part', path)
        return True
    except urllib.error.HTTPError as e:
        if e.code in (400, 404):
            return False
        raise


def main(root, slugs):
    for c in CONF['clips']:
        if slugs and c['slug'] not in slugs:
            continue
        d = os.path.join(root, c['slug'])
        os.makedirs(d, exist_ok=True)
        base = f"{CONF['audio_base']}/{c['story_id']}"
        names = ['final_mix.mp3', 'story_body.mp3', 'announcement_0000.mp3'] + [f'segment_{i:04d}.mp3' for i in range(1, SEGMENTS + 1)]
        got = [n for n in names if get(f'{base}/{n}', os.path.join(d, n))]
        get(f"{base}/{c['cover']}", os.path.join(d, 'cover.jpg'))
        print(c['slug'], len(got), 'audio files')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
