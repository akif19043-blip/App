"""face.py -- 2D faces drawn with PIL and projected on the 3D head.

A face is a handful of numbers, so any expression can be blended with any mouth.
"""
import math

import bpy
import numpy as np
from PIL import Image, ImageDraw

S = 640            # texture size
Q = 2              # supersampling

# lid: how far the upper lid is down, low: lower lid up, brow: (angle, height),
# size: eye scale, pup: pupil scale, mouth: name
EMO = {
    'normal':   dict(lid=.12, low=0, brow=(0, 0), size=1, pup=1, mouth='duz'),
    'havali':   dict(lid=.46, low=.06, brow=(-6, .01), size=1, pup=1, mouth='yan'),
    'kararli':  dict(lid=.26, low=.08, brow=(-20, -.05), size=1, pup=.95, mouth='duz'),
    'kizgin':   dict(lid=.30, low=.14, brow=(-30, -.08), size=1, pup=.8, mouth='dis'),
    'mutlu':    dict(lid=.0, low=.34, brow=(8, .06), size=1.02, pup=1.1, mouth='gulus'),
    'kahkaha':  dict(lid=1, low=0, brow=(10, .08), size=1, pup=1, mouth='kocaman'),
    'saskin':   dict(lid=0, low=0, brow=(8, .14), size=1.2, pup=.62, mouth='o'),
    'korku':    dict(lid=0, low=0, brow=(22, .1), size=1.16, pup=.45, mouth='dalga', sweat=1),
    'uzgun':    dict(lid=.25, low=0, brow=(24, .03), size=1, pup=1.1, mouth='ters'),
    'aci':      dict(lid=1, low=0, brow=(-24, -.04), size=1, pup=1, mouth='dis', sweat=1, squint=1),
    'yorgun':   dict(lid=.6, low=.1, brow=(12, 0), size=1, pup=.95, mouth='duz', sweat=1, bags=1),
    'supheli':  dict(lid=.42, low=.2, brow=(-10, 0), size=1, pup=.9, mouth='duz', cock=1),
    'uyku':     dict(lid=1, low=0, brow=(4, .02), size=1, pup=1, mouth='duz'),
    'guc':      dict(lid=.16, low=.1, brow=(-28, -.06), size=1.05, pup=0, mouth='dis', glow=1),
}


def _hex(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def draw(emo='normal', talk=0.0, blink=0.0, look=(0, 0), style=None):
    st = dict(kind='ball', iris='#17324d', brow='#d9541e', lip='#6b1e2e', skin='#fff1dc', y=0.0, eye=1.0, gap=1.0)
    st.update(style or {})
    e = EMO[emo]
    n = S * Q
    im = Image.new('RGBA', (n, n), (*_hex(st['skin']), 0))
    d = ImageDraw.Draw(im)
    ink = (20, 14, 30, 255)
    X = lambda x: n * (.5 + x / 2)
    Y = lambda y: n * (.5 - (y + st['y']) / 2)
    U = n / 2
    human = st['kind'] == 'insan'
    alien = st['kind'] == 'uzayli'
    ew, eh = (.145, .185) if not human else (.125, .10)
    if alien:
        ew, eh = .21, .27
    ew *= e['size'] * st['eye']
    eh *= e['size'] * st['eye']
    gap = (.27 if not human else .28) * st['gap'] * (1.12 if alien else 1)
    ey = .08 if not human else .02
    lid = max(e['lid'], blink)
    for s in (-1, 1):
        cx, cy = X(s * gap), Y(ey)
        w, h = ew * U, eh * U
        box = (cx - w, cy - h, cx + w, cy + h)
        if lid >= .95:
            if e.get('squint'):
                k = .7 * w
                d.line([(cx + s * k, cy - k * .7), (cx - s * k, cy), (cx + s * k, cy + k * .7)], fill=ink, width=int(.034 * U), joint='curve')
            else:
                up = emo == 'kahkaha'
                b = (cx - w, cy - h * .5, cx + w, cy + h * .7)
                d.arc(b, 200 if up else 20, 340 if up else 160, fill=ink, width=int(.036 * U))
        else:
            layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
            q = ImageDraw.Draw(layer)
            white = (16, 14, 34, 255) if alien else (255, 255, 255, 255)
            if e.get('glow'):
                white = (190, 250, 255, 255)
            q.ellipse(box, fill=white)
            if not e.get('glow'):
                pr = (.078 if not human else .066) * U * e['pup']
                px, py = cx + look[0] * w * .5, cy - look[1] * h * .45 + h * .06
                if not alien:
                    q.ellipse((px - pr, py - pr * 1.18, px + pr, py + pr * 1.18), fill=(*_hex(st['iris']), 255))
                    k = pr * .58
                    q.ellipse((px - k, py - k * 1.15, px + k, py + k * 1.15), fill=ink)
                hr = pr * (.36 if not alien else .6)
                hx, hy = (px - pr * .36, py - pr * .5) if not alien else (cx - w * .35, cy - h * .4)
                q.ellipse((hx - hr, hy - hr, hx + hr, hy + hr), fill=(255, 255, 255, 255))
            a = math.radians(e['brow'][0] * .55) * s
            ly = cy - h + 2 * h * lid
            skin = tuple(int(v * .86) for v in _hex(st['skin'])) + (255,)
            dx = w * 1.5
            if lid > .02:
                q.polygon([(cx - dx, ly + dx * math.sin(a) * -1), (cx + dx, ly + dx * math.sin(a)), (cx + dx, cy - 3 * h), (cx - dx, cy - 3 * h)], fill=skin)
                q.line([(cx - dx, ly - dx * math.sin(a)), (cx + dx, ly + dx * math.sin(a))], fill=ink, width=int(.03 * U))
            if e['low'] > .02:
                by = cy + h - 2 * h * e['low'] * .6
                q.ellipse((cx - w * 1.5, by, cx + w * 1.5, by + 3 * h), fill=skin)
                q.arc((cx - w * 1.5, by, cx + w * 1.5, by + 3 * h), 180, 360, fill=ink, width=int(.02 * U))
            mask = Image.new('L', im.size, 0)
            ImageDraw.Draw(mask).ellipse(box, fill=255)
            im.paste(layer, (0, 0), mask)
            d.ellipse(box, outline=ink, width=int(.026 * U))
        # brow
        if st.get('brow'):
            ang, up = e['brow']
            a = math.radians(ang) * s
            by = ey + eh + .085 + up + (.1 if e.get('cock') and s > 0 else 0)
            bw = .15 if not human else .125
            pts = []
            for i in range(9):
                t = i / 8 * 2 - 1
                x, y = t * bw, .022 * (1 - t * t)
                pts.append((X(s * gap + x * math.cos(a) + y * math.sin(a)), Y(by - x * math.sin(a) + y * math.cos(a))))
            wid = int((.062 if not human else .05) * U)
            d.line(pts, fill=(*_hex(st['brow']), 255), width=wid, joint='curve')
            for p in (pts[0], pts[-1]):
                d.ellipse((p[0] - wid / 2, p[1] - wid / 2, p[0] + wid / 2, p[1] + wid / 2), fill=(*_hex(st['brow']), 255))
        if e.get('bags'):
            d.arc((cx - w * .8, cy + h * .7, cx + w * .8, cy + h * 1.5), 30, 150, fill=(120, 90, 130, 200), width=int(.018 * U))
        if emo in ('mutlu', 'kahkaha'):
            d.ellipse((cx + s * w * .5 - .08 * U, cy + h * 1.15, cx + s * w * .5 + .08 * U, cy + h * 1.15 + .08 * U), fill=(255, 130, 120, 120))
    _mouth(d, e['mouth'], talk, X, Y, U, ink, _hex(st['lip']), -.33 if not human else -.40)
    if e.get('sweat'):
        x, y = X(.56), Y(.30)
        r = .045 * U
        d.polygon([(x, y - r * 2.4), (x - r * .95, y), (x + r * .95, y)], fill=(130, 215, 255, 255))
        d.ellipse((x - r, y - r * .7, x + r, y + r * 1.3), fill=(130, 215, 255, 255))
    return im.resize((S, S), Image.LANCZOS)


def _mouth(d, kind, talk, X, Y, U, ink, lip, y):
    lw = int(.032 * U)
    dark = (*lip, 255)
    if talk > .12:
        w, h = .105 + .05 * talk, .03 + .13 * talk
        b = (X(-w), Y(y + h), X(w), Y(y - h))
        d.ellipse(b, fill=dark, outline=ink, width=int(.024 * U))
        d.chord((X(-w * .6), Y(y - h * .2), X(w * .6), Y(y - h * 1.5)), 180, 360, fill=(230, 90, 100, 255))
        return
    if kind == 'duz':
        d.line([(X(-.085), Y(y)), (X(.085), Y(y))], fill=ink, width=lw)
    elif kind == 'yan':
        d.line([(X(-.09), Y(y - .01)), (X(.02), Y(y - .012)), (X(.12), Y(y + .045))], fill=ink, width=lw, joint='curve')
    elif kind == 'gulus':
        d.chord((X(-.16), Y(y + .15), X(.16), Y(y - .13)), 0, 180, fill=dark, outline=ink, width=int(.024 * U))
    elif kind == 'kocaman':
        d.chord((X(-.24), Y(y + .24), X(.24), Y(y - .22)), 0, 180, fill=dark, outline=ink, width=int(.026 * U))
        d.chord((X(-.13), Y(y - .06), X(.13), Y(y - .3)), 180, 360, fill=(230, 90, 100, 255))
    elif kind == 'ters':
        d.arc((X(-.12), Y(y + .02), X(.12), Y(y - .13)), 200, 340, fill=ink, width=lw)
    elif kind == 'o':
        d.ellipse((X(-.085), Y(y + .1), X(.085), Y(y - .13)), fill=dark, outline=ink, width=int(.024 * U))
    elif kind == 'dalga':
        pts = [(X(-.15 + .3 * i / 24), Y(y + .022 * math.sin(i / 24 * 6 * math.pi))) for i in range(25)]
        d.line(pts, fill=ink, width=int(.028 * U), joint='curve')
    elif kind == 'dis':
        b = (X(-.15), Y(y + .06), X(.15), Y(y - .06))
        d.rounded_rectangle(b, radius=.045 * U, fill=(255, 255, 255, 255), outline=ink, width=int(.024 * U))
        for i in range(1, 5):
            x = X(-.15 + .3 * i / 5)
            d.line([(x, b[1]), (x, b[3])], fill=ink, width=int(.011 * U))
        d.line([(b[0], Y(y)), (b[2], Y(y))], fill=ink, width=int(.011 * U))


_cache = {}


def image(emo, talk, blink, look, style):
    talk = round(talk * 5) / 5
    blink = round(blink * 3) / 3
    look = (round(look[0] * 4) / 4, round(look[1] * 4) / 4)
    key = repr((emo, talk, blink, look, sorted(style.items())))
    img = _cache.get(key)
    if img is None:
        a = np.asarray(draw(emo, talk, blink, look, style), 'f')[::-1] / 255
        img = bpy.data.images.new('face', S, S, alpha=True, float_buffer=False)
        img.alpha_mode = 'CHANNEL_PACKED'
        img.pixels.foreach_set(a.ravel())
        img.update()
        _cache[key] = img
    return img


def forget():
    _cache.clear()
