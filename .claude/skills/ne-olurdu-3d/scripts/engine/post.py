"""post.py -- 2D finishing: bloom, vignette, speed lines, flashes, titles, captions."""
import math
import os
import random
import re

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

FONTS = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'fonts')
_f, _v = {}, {}


def font(name, px):
    k = (name, int(px))
    if k not in _f:
        _f[k] = ImageFont.truetype(os.path.join(FONTS, name), int(px))
    return _f[k]


def upper(s):
    return s.replace('i', 'İ').replace('ı', 'I').upper()


def rgb(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def _vignette(size, k):
    key = (size, k)
    if key not in _v:
        w, h = size
        y, x = np.mgrid[0:h, 0:w]
        r = np.hypot((x - w / 2) / (w * .72), (y - h / 2) / (h * .72))
        _v[key] = Image.fromarray((255 * (1 - k * np.clip(r - .45, 0, 1) ** 1.4)).clip(0, 255).astype('u1')).convert('RGB')
    return _v[key]


def bloom(im, k):
    w, h = im.size
    s = im.resize((w // 4, h // 4), Image.BILINEAR)
    a = np.asarray(s, 'f')
    lum = a.max(2, keepdims=True)
    s = Image.fromarray((a * np.clip((lum - 244) / 11, 0, 1)).astype('u1'))
    g = ImageChops.add(s.filter(ImageFilter.GaussianBlur(w / 240)), s.filter(ImageFilter.GaussianBlur(w / 70)))
    g = g.resize((w, h), Image.BILINEAR).point(lambda v: int(v * k))
    return ImageChops.screen(im, g)


def speedlines(im, seed, k, center, color=(255, 255, 255)):
    w, h = im.size
    r = random.Random(seed)
    lay = Image.new('RGBA', im.size, (*color, 0))
    d = ImageDraw.Draw(lay)
    cx, cy = center[0] * w, center[1] * h
    R = math.hypot(w, h)
    for _ in range(int(70 * k)):
        a = r.uniform(0, 2 * math.pi)
        q = r.uniform(.30, .55) * R * .8
        t = r.uniform(.002, .010)
        d.polygon([(cx + math.cos(a) * q, cy + math.sin(a) * q), (cx + math.cos(a - t) * R, cy + math.sin(a - t) * R), (cx + math.cos(a + t) * R, cy + math.sin(a + t) * R)], fill=(*color, 215))
    im.paste(lay, (0, 0), lay)
    return im


def _pop(x):
    """Overshooting scale-in."""
    x = min(1, max(0, x))
    return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2 if x < 1 else 1


def title(im, y, u, t, dur):
    w, h = im.size
    a, b = y.get('t', (0, 1.01))
    if not a <= u <= b:
        return im
    x = (u - a) * dur
    s = y['s']
    m = re.search(r'\{(-?\d+)\.\.(-?\d+)\}', s)
    if m:                                     # "{1..10}. YIL" counts up
        p = min(1, (u - a) / max(1e-6, (b - a) * .8))
        n = round(int(m[1]) + (int(m[2]) - int(m[1])) * p)
        s = s[:m.start()] + f'{n:,}'.replace(',', '.') + s[m.end():]
    kind = y.get('stil', 'buyuk')
    base = min(w, h * 1.35)
    size = dict(buyuk=.115, orta=.07, etiket=.042, dev=.2)[kind] * y.get('olcek', 1) * base
    k = _pop(x / .22) if y.get('pop', True) else 1
    out = (b - u) * dur
    k *= min(1, out / .1) if b < 1 else 1
    if k <= .03:
        return im
    fnt = font('Anton.ttf', max(8, size * k))
    s = upper(s)
    lay = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    px, py = y.get('yer', (.5, .2))
    col = (*rgb(y.get('renk', '#ffffff')), 255)
    st = max(2, int(size * k * .085))
    if kind == 'etiket':
        bb = d.textbbox((px * w, py * h), s, font=fnt, anchor='mm')
        q = size * .42
        d.rounded_rectangle((bb[0] - q * 1.3, bb[1] - q, bb[2] + q * 1.3, bb[3] + q), radius=size * .3, fill=(20, 16, 31, 235))
        d.text((px * w, py * h), s, font=fnt, fill=col, anchor='mm')
    else:
        o = st * .9
        d.multiline_text((px * w + o, py * h + o), s, font=fnt, fill=(20, 16, 31, 255), anchor='mm', align='center', stroke_width=st, stroke_fill=(20, 16, 31, 255), spacing=size * .15)
        d.multiline_text((px * w, py * h), s, font=fnt, fill=col, anchor='mm', align='center', stroke_width=st, stroke_fill=(20, 16, 31, 255), spacing=size * .15)
    if y.get('yatik'):
        lay = lay.rotate(y['yatik'], Image.BICUBIC, center=(px * w, py * h))
    im.paste(lay, (0, 0), lay)
    return im


def captions(text, dur, width=24):
    """Split narration into short chunks timed by their length."""
    words, out, cur = text.split(), [], []
    for q in words:
        cur.append(q)
        if len(' '.join(cur)) > width or q[-1] in '.!?,:;':
            out.append(' '.join(cur))
            cur = []
    if cur:
        out.append(' '.join(cur))
    n = sum(len(o) + 3 for o in out)
    t, res = 0, []
    for o in out:
        d = dur * (len(o) + 3) / n
        res.append((t, t + d, o))
        t += d
    return res


def caption(im, chunks, t):
    for a, b, s in chunks:
        if a <= t < b:
            w, h = im.size
            tall = h > w
            fnt = font('Baloo2-ExtraBold.ttf', (.075 * w) if tall else .062 * h)
            d = ImageDraw.Draw(im)
            wide = d.textlength(s, font=fnt)
            if wide > w * .88:
                fnt = font('Baloo2-ExtraBold.ttf', fnt.size * w * .88 / wide)
            d.text((w / 2, h * (.74 if tall else .905)), s, font=fnt, fill=(255, 255, 255), anchor='mm', stroke_width=max(2, int(fnt.size * .13)), stroke_fill=(20, 16, 31))
    return im


def finish(im, shot, t, dur, idx, caps=None):
    u = t / dur
    im = bloom(im, shot.get('parlama', .75))
    for e in shot.get('efektler', []):
        k, t0 = e['tip'], e.get('t', 0) * dur
        x = t - t0
        L = e.get('sure', .35 if k in ('flas', 'negatif') else 99)
        if k == 'hizcizgi' and 0 <= x < L:
            im = speedlines(im, idx // 2 * 31 + 7, e.get('guc', 1), e.get('merkez', (.5, .5)), rgb(e.get('renk', '#ffffff')))
        elif k == 'flas' and 0 <= x < L:
            im = Image.blend(im, Image.new('RGB', im.size, rgb(e.get('renk', '#ffffff'))), min(1, e.get('guc', .9)) * (1 - x / L) ** 2)
        elif k == 'negatif' and 0 <= x < min(L, .13):   # anime impact frame
            g = ImageOps.autocontrast(im.convert('L'), cutoff=4)
            im = g.point(lambda v: 255 - min(255, v // 86 * 128)).convert('RGB')
    im = ImageChops.multiply(im, _vignette(im.size, shot.get('vinyet', .5)))
    for y in shot.get('yazilar', []):
        im = title(im, y, u, t, dur)
    if caps:
        im = caption(im, caps, t)
    g = shot.get('gecis')                       # 'karart' | 'ac' | 'ikisi'
    if g in ('ac', 'ikisi') and t < .5:
        im = Image.blend(Image.new('RGB', im.size), im, t / .5)
    if g in ('karart', 'ikisi') and dur - t < .5:
        im = Image.blend(Image.new('RGB', im.size), im, max(0, (dur - t) / .5))
    return im
