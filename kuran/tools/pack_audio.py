#!/usr/bin/env python3
"""
pack_audio.py -- bundle recitation files next to the page.

    python3 kuran/tools/pack_audio.py OUT_DIR

The site normally streams each verse from everyayah.com. Some hosts (such as
the claude.ai preview) block every outside sound. For those, this writes
OUT_DIR/ses/<surah>.mp3 (the untouched verse files, one after another) and
OUT_DIR/ses.json (where each verse starts and ends, in bytes). Publish them as
ses/ and data/ses.json. The repository keeps an empty data/ses.json, which
means "stream everything".
"""

import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

RECITER = 'Alafasy_64kbps'
SHOWN_AS = 'Alafasy_128kbps'        # the same recitation in app.js RECITERS
WHOLE = [1, 18, 32, 36, 44, 48, 55, 56, 67, 73, *range(78, 115)]
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def fetch(key):
    s, a = key
    url = f'https://everyayah.com/data/{RECITER}/{s:03}{a:03}.mp3'
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=40) as r:
                body = r.read()
                if r.headers['Content-Type'] == 'audio/mpeg' and len(body) == int(r.headers['Content-Length']):
                    return body
        except OSError as e:
            error = e
    raise SystemExit(f'{url}: {error}')


def main():
    out = sys.argv[1]
    os.makedirs(os.path.join(out, 'ses'), exist_ok=True)
    surahs = json.load(open(os.path.join(HERE, 'data', 'meta.json')))['surahs']
    want = {(s, a) for s in WHOLE for a in range(1, surahs[s - 1][3] + 1)}
    app = open(os.path.join(HERE, 'app.js'), encoding='utf-8').read()
    daily = re.search(r'const DAILY = \[(.*?)\]', app, re.S)[1]
    want |= {tuple(map(int, k.split(':'))) for k in re.findall(r"'(\d+:\d+)'", daily)}
    want |= {(2, 255), (2, 285), (2, 286)}
    want = sorted(want)
    with ThreadPoolExecutor(12) as pool:
        bodies = dict(zip(want, pool.map(fetch, want)))
    index = {}
    for s in sorted({s for s, _ in want}):
        pos, blob = 0, b''
        for a in [a for t, a in want if t == s]:
            body = bodies[s, a]
            index.setdefault(s, {})[a] = [pos, pos + len(body)]
            pos += len(body)
            blob += body
        with open(os.path.join(out, 'ses', f'{s}.mp3'), 'wb') as f:
            f.write(blob)
    with open(os.path.join(out, 'ses.json'), 'w') as f:
        json.dump({'reciter': SHOWN_AS, 'surahs': index}, f, separators=(',', ':'))
    print(len(want), 'verses,', len(index), 'files,', sum(map(len, bodies.values())) // 1000000, 'MB')


main()
