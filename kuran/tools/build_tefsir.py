#!/usr/bin/env python3
"""
build_tefsir.py -- write kuran/data/tefsir/<surah>.json from QuranEnc.com.

    python3 kuran/tools/build_tefsir.py

Source: Turkish translation of Al-Mukhtasar (key turkish_mokhtasar). QuranEnc
allows republishing when the text is left unchanged, the source and version
are named, and the latest version is used. So the text is written exactly as
received, and the version is stored in every file and shown on the page. Run
this again when QuranEnc publishes a new version.
"""

import json
import os
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
SITE = 'https://quranenc.com/'
KEY = 'turkish_mokhtasar'


def get(path):
    return subprocess.run(['curl', '-sSfL', '-m', '60', '--retry', '3', SITE + path], check=True, capture_output=True).stdout.decode()


# The API's list leaves this title out, so the version is read from its page.
version, = set(re.findall(r'>\s*V(\d+\.\d+\.\d+)\s*<', get('tr/browse/' + KEY)))
with ThreadPoolExecutor(6) as pool:
    surahs = list(pool.map(lambda n: json.loads(get(f'api/v1/translation/sura/{KEY}/{n}'))['result'], range(1, 115)))

counts = [s[3] for s in json.load(open(os.path.join(DATA, 'meta.json'), encoding='utf-8'))['surahs']]
for n, (rows, count) in enumerate(zip(surahs, counts), 1):
    assert [int(r['aya']) for r in rows] == list(range(1, count + 1)), f'surah {n}: verses do not line up'
    assert all(r['translation'].strip() for r in rows), f'surah {n}: empty commentary'
    assert not any(r.get('footnotes') for r in rows), f'surah {n}: has footnotes, which the page does not show yet'

os.makedirs(os.path.join(DATA, 'tefsir'), exist_ok=True)
for n, rows in enumerate(surahs, 1):
    with open(os.path.join(DATA, 'tefsir', f'{n}.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': version, 'text': [r['translation'] for r in rows]}, f, ensure_ascii=False, separators=(',', ':'))
print(f'version {version}, {sum(counts)} verses')
