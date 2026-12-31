"""sets.py -- the worlds. Each builder fills the scene around the origin.

Convention: characters act near (0,0) facing the camera at -Y; the backdrop is at
+Y. Builders return a dict; 'tick' (optional) is called every frame with t.
"""
import math
import random

import numpy as np
from mathutils import Vector

from . import core as C
from .core import toon

SETS = {}


def world(fn):
    SETS[fn.__name__.strip('_')] = fn
    return fn


def clouds(rnd, n=9, y=(60, 130), z=(16, 38), x=90, color='#ffffff', scale=1.0):
    m = toon(color, fog=False, shadow=False, wrap=.25)
    for _ in range(n):
        cx, cy, cz = rnd.uniform(-x, x), rnd.uniform(*y), rnd.uniform(*z)
        s = rnd.uniform(2.5, 5) * scale
        for i in range(5):
            k = (1, .8, .75, .5, .5)[i]
            C.ball((s * k * 1.3, s * k * .7, s * k * .75), (cx + (0, 1.2, -1.2, 2.2, -2.2)[i] * s, cy, cz + (.3, 0, 0, -.25, -.25)[i] * s), m, 0, 20, 12)


def tree(x, y, s, rnd, leaf='#3f9d5a'):
    C.cyl(.16 * s, 1.5 * s, (x, y, 0), toon('#7a4c33'), .02, 10, .11 * s)
    m = toon(leaf)
    for i in range(4):
        C.rock(rnd.uniform(.65, .95) * s, (x + rnd.uniform(-.45, .45) * s, y + rnd.uniform(-.35, .35) * s, (1.7 + .42 * i) * s), m, rnd.randrange(999), .035, .85, False)


def lamp(x, y, glow='#ffe9a8'):
    m = toon('#2c3048')
    C.cyl(.05, 3.4, (x, y, 0), m, .012, 10)
    C.box((.7, .12, .08), (x + .3, y, 3.36), m, .012)
    C.box((.42, .16, .06), (x + .42, y, 3.30), toon(glow, glow=1.6))


def car(x, y, color, rot=90):
    a = math.radians(rot)
    R = lambda px, py, pz: (x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a), pz)
    b = toon(color, gloss=.6)
    C.box((1.75, 4.0, .62), R(0, 0, .32), b, .025, (0, 0, a), .96)
    C.box((1.55, 2.1, .58), R(0, .15, .94), toon('#22304f', gloss=.6), .025, (0, 0, a), .8)
    C.box((1.28, 1.7, .05), R(0, .15, 1.52), b, .015, (0, 0, a))
    for px in (-.82, .82):
        for py in (-1.25, 1.25):
            C.cyl(.34, .22, R(px - .11 * math.copysign(1, px) - .0, py, .34), toon('#191722'), .015, 18, rot=(0, math.pi / 2, a))
    for px in (-.6, .6):
        C.box((.3, .05, .14), R(px, -2.0, .62), toon('#fff4c4', glow=1.4), 0, (0, 0, a))


@world
def sehir(rnd, a, gece=None, kirik=False):
    """City street. a: yikik=true cracks the road and tilts towers."""
    night = C.LOOK['shade'] in ('#2f3670', '#3b3a78', '#5b3d9e', '#5c1b3a')
    C.plane((400, 400), (0, 100, -.02), toon('#565a78' if not night else '#3d4166'))
    C.plane((11, 300), (0, 60, 0), toon('#474a66', noise=('#40435d', .5, .56)))
    for i in range(-3, 34):
        C.plane((.2, 2.0), (0, i * 4.2, .006), toon('#f2efe2'))
    for q in (-1, 1):
        C.box((4.6, 300, .16), (q * 7.8, 60, 0), toon('#a7a9bf', stripes=('#9698b0', 1, 2.4, .04)), .02)
        for i in range(9):
            lamp(q * 6.2 - (.6 if q > 0 else 0), -3 + i * 11)
        for i in range(6):
            if rnd.random() < .7:
                tree(q * 9.1, 3 + i * 11 + rnd.uniform(-1, 1), rnd.uniform(.9, 1.15), rnd)
    cols = ['#d98f6c', '#8a94c9', '#c7cbe0', '#e3b678', '#7d86b5', '#b9738a', '#9fb7c9', '#6f7fae']
    tilt = a.get('yikik')
    for q in (-1, 1):
        y = -4
        while y < 150:
            w, d, h = rnd.uniform(8, 12), rnd.uniform(8, 13), rnd.uniform(9, 20) + max(0, y) * .24
            rx = (0, rnd.uniform(-.13, .13), 0) if tilt and rnd.random() < .5 else (0, 0, 0)
            C.box((w, d, h), (q * (10.6 + w / 2), y + d / 2, 0), toon(rnd.choice(cols), windows=dict(ratio=.55 if night else .16, on='#ffd98a' if night else '#dff2ff', off='#232a52' if night else '#5c74a8')), .06, rx)
            C.box((w * .5, d * .5, 1.6), (q * (10.6 + w / 2), y + d / 2, h), toon('#6b6f90'), .05, rx)
            if y < 30:
                C.box((.7, d * .8, .14), (q * 10.35, y + d / 2, 3.1), toon(rnd.choice(['#e2574c', '#12a39c', '#f2b63c'])), .03)
            y += d + rnd.uniform(.6, 2.5)
    for i in range(16):
        w, h = rnd.uniform(10, 18), rnd.uniform(35, 80)
        C.box((w, w, h), (rnd.uniform(-75, 75), rnd.uniform(155, 210), 0), toon(rnd.choice(cols), windows=dict(ratio=.4 if night else .1, sx=2.6, sz=2.9)), .1)
    if a.get('araba', True):
        car(-4.1, 9, '#e2574c', 0)
        car(4.1, 17, '#f2b63c', 180)
        car(-4.1, 26, '#4c8fe2', 0)
    if not night:
        clouds(rnd)
    if tilt:
        for i in range(34):
            C.rock(rnd.uniform(.15, .8), (rnd.uniform(-9, 9), rnd.uniform(3, 40), .05), toon(rnd.choice(['#8c8fa8', '#6e7190'])), i, .02)


@world
def uzayli_gezegen(rnd, a):
    """Alien planet: ringed moon, crystal spires, twisted arches."""
    g1, g2, cr = a.get('zemin', '#7a4fb0'), a.get('zemin2', '#6a429f'), a.get('kristal', '#54f0d8')
    C.plane((700, 700), (0, 200, 0), toon(g1, noise=(g2, .16, .52)))
    for i in range(70):
        y = rnd.uniform(-2, 95)
        x = rnd.choice((-1, 1)) * rnd.uniform(2.6 + y * .05, 10 + y * .8)
        C.rock(rnd.uniform(.12, .5) + y * .012, (x, y, 0), toon(rnd.choice([g2, '#8d63c4', '#5b3a90'])), i, .025)
    for i in range(34):
        y = rnd.uniform(4, 80)
        x = rnd.choice((-1, 1)) * rnd.uniform(4 + y * .1, 14 + y * .7)
        h = rnd.uniform(1.4, 4.2) * (1 + y * .02)
        for k in range(rnd.randint(2, 4)):
            r = h * rnd.uniform(.1, .16)
            C.cyl(r, h * rnd.uniform(.55, 1), (x + rnd.uniform(-.5, .5) * h * .3, y + rnd.uniform(-.2, .2), -.1), toon(cr, gloss=1, shadow=False, wrap=.3), .03, 6, r * .12, (rnd.uniform(-.35, .35), rnd.uniform(-.35, .35), 0), False)
    for i in range(12):                       # curling horns of rock
        q = rnd.choice((-1, 1))
        x, y, s = q * rnd.uniform(14, 48), rnd.uniform(28, 95), rnd.uniform(6, 15)
        p = C.bez(np.array([x, y, -1.]), np.array([x + q * s * .1, y, s * 1.3]), np.array([x - q * s * .95, y, s * 1.12]), 14)
        v = C.loft(p, [s * .17 * (1 - (k / 14) ** 1.5) + .06 for k in range(14)], (1, 0, 0), 12)
        C.obj('horn', v, C.loft_faces(len(v) // 12, 12), toon('#5a3a94', stripes=('#6c49aa', 2, 2.2, .3)), .07)
    for i in range(14):
        C.rock(rnd.uniform(18, 34), (-190 + i * 28 + rnd.uniform(-8, 8), rnd.uniform(170, 230), -6), toon('#4c3286'), i, .1, 1.2)
    mx, my, mz, mr = a.get('ay', (46, 240, 96, 34))
    C.ball(mr, (mx, my, mz), toon('#ffb35c', fog=False, shadow=False, stripes=('#ff9450', 2, 9, .45), wrap=.1), 0, 48, 32, (.35, .3, 0))
    C.ring(mr * 1.7, mr * .42, (mx, my, mz), toon('#ffe0a8', glow=.9, alpha=.8), 72, (.34, .30, 0))
    C.ball(9, (-70, 220, 104), toon('#9fe8ff', fog=False, shadow=False), 0, 32, 20)
    if a.get('kule', True):                   # a city of needle towers on the horizon
        for i in range(15):
            x, h = -66 + i * 9 + rnd.uniform(-3, 3), rnd.uniform(18, 46)
            C.cyl(2.2, h, (x, 125, 0), toon('#efe3ff', windows=dict(sx=1.4, sz=2.4, ratio=.6, on='#7ffff0', off='#8f7cc9')), .08, 14, 1.1)
            C.ball((3.0, 3.0, 2.2), (x, 125, h), toon('#c7b2f2'), .08, 20, 12)
            C.cyl(.35, 9, (x, 125, h + 1.6), toon('#c7b2f2'), .04, 8, .02)


@world
def gemi(rnd, a):
    """Spaceship deck with a panoramic window on a planet."""
    wall, dark = toon('#59608c'), toon('#3b416a')
    C.plane((30, 40), (0, 6, 0), toon('#4a5079', stripes=('#3f456d', 0, 1.6, .035)))
    for i in range(-3, 12):
        C.plane((30, .05), (0, i * 1.8, .004), toon('#3a4068'))
    C.plane((1.5, 40), (0, 6, .006), toon('#666eA0'))
    for q in (-1, 1):
        C.box((.4, 40, 6), (q * 7.4, 6, 0), wall, .03)
        for i in range(8):
            C.box((.5, .55, 6), (q * 7.1, -5 + i * 3.1, 0), dark, .03)
            C.box((.07, 1.7, .10), (q * 7.14, -3.45 + i * 3.1, 3.4), toon('#7cf4ff', glow=1.5))
            C.box((.12, 1.3, 1.0), (q * 7.15, -3.45 + i * 3.1, 1.5), toon('#20264a'), .02)
            for k in range(3):
                C.box((.05, rnd.uniform(.3, 1.0), .07), (q * 7.06, -3.5 + i * 3.1, 1.75 + k * .22), toon(rnd.choice(['#ffd35c', '#7cf4ff', '#ff7a5c']), glow=1.2))
    C.box((15, 40, .3), (0, 6, 6), dark, .03)
    for i in range(5):
        C.box((3.4, .4, .08), (0, -3 + i * 3.4, 5.9), toon('#fff2cf', glow=1.5))
    y = 11
    C.box((15, .5, 1.1), (0, y, 0), dark, .04)
    C.box((15, .5, .8), (0, y, 5.2), dark, .04)
    for x in (-7, -3.6, 3.6, 7):
        C.box((.32, .55, 6), (x, y, 0), dark, .04)
    planet(rnd, (a.get('gezegen_x', 9), 90, a.get('gezegen_z', 14)), a.get('gezegen_r', 17), a.get('gezegen', 'dunya'))
    for q in (-1, 1):
        C.box((2.4, .9, .95), (q * 4.6, 9.7, 0), toon('#6c74a6'), .03, (0, 0, 0), .92)
        C.box((2.0, .1, .5), (q * 4.6, 9.4, .95), toon('#7cf4ff', glow=1.1), 0, (-.5, 0, 0))


def planet(rnd, loc, r, kind='dunya'):
    c = dict(dunya=('#2f7fe0', '#4fb86a', '#eaf6ff'), mars=('#d9653b', '#b84d2e', '#ffc9a0'), buz=('#a9dcf5', '#e6f7ff', '#ffffff'), lav=('#4a1f2e', '#ff6a2b', '#ffb35c'))[kind]
    # patches are in world space, so scale the noise to the planet's size
    C.ball(r, loc, toon(c[0], noise=(c[1], 2.0 / r, .53), fog=False, shadow=False, wrap=.05), 0, 64, 40)
    C.ball(r * 1.035, loc, toon(c[2], fog=False, glow=.5, alpha=.13), 0, 64, 40)


@world
def uzay(rnd, a):
    """Open space: planet, asteroids. Actors float (suzul / uc)."""
    planet(rnd, tuple(a.get('gezegen_yer', (16, 70, -16))), a.get('gezegen_r', 26), a.get('gezegen', 'dunya'))
    rocks = []
    for i in range(46):
        y = rnd.uniform(6, 70)
        x, z = rnd.uniform(-1, 1) * (8 + y * .7), rnd.uniform(-.6, 1) * (5 + y * .5)
        if abs(x) < 3 and abs(z) < 3.5:
            continue
        o = C.rock(rnd.uniform(.15, .7) * (1 + y * .03), (x, y, z), toon(rnd.choice(['#77719c', '#5f5a86', '#8c86b0'])), i, .03, .85)
        rocks.append((o, rnd.uniform(-.5, .5), rnd.uniform(-.4, .4)))

    def tick(t):
        for o, p, q in rocks:
            o.rotation_euler = (p * t, q * t, p * t)
    return dict(tick=tick)


@world
def cayir(rnd, a):
    """Green hills, trees, a village."""
    C.plane((600, 600), (0, 200, 0), toon('#7cc861', noise=('#6cbb56', .22, .5)))
    for i in range(170):
        x, y = rnd.uniform(-14, 14), rnd.uniform(-3, 26)
        if abs(x) < 1.4 and y < 3:
            continue
        for k in range(3):
            C.cyl(.022, rnd.uniform(.12, .26), (x + k * .05, y, 0), toon('#4fa348'), 0, 4, .002, (rnd.uniform(-.3, .3), rnd.uniform(-.4, .4), 0))
        if rnd.random() < .22:
            C.ball(.05, (x, y, .24), toon(rnd.choice(['#ffffff', '#ffd35c', '#ff8fb0'])), 0, 8, 6)
    for i in range(24):
        y = rnd.uniform(6, 60)
        tree(rnd.choice((-1, 1)) * rnd.uniform(5 + y * .1, 12 + y * .6), y, rnd.uniform(1.2, 2.1), rnd, rnd.choice(['#3f9d5a', '#57ad4c', '#2f8a5c']))
    for i in range(11):
        C.ball((rnd.uniform(24, 46), 30, rnd.uniform(9, 22)), (-160 + i * 32, rnd.uniform(130, 180), -3), toon(rnd.choice(['#6cbf74', '#5bb088', '#83cc7a'])), .1, 32, 20)
    if a.get('koy', True):
        for i in range(8):
            x, y = (-1) ** i * rnd.uniform(8, 24), rnd.uniform(24, 52)
            house(x, y, rnd)
    clouds(rnd, 11)


def house(x, y, rnd):
    w, d, h = rnd.uniform(4, 6), rnd.uniform(4, 5.5), rnd.uniform(2.6, 3.6)
    C.box((w, d, h), (x, y, 0), toon(rnd.choice(['#fff0d6', '#f6d9b8', '#e6eef7'])), .04)
    r = 1.9
    v = [(-w / 2 - .3, -d / 2 - .3, 0), (w / 2 + .3, -d / 2 - .3, 0), (w / 2 + .3, d / 2 + .3, 0), (-w / 2 - .3, d / 2 + .3, 0), (0, -d / 2 - .3, r), (0, d / 2 + .3, r)]
    C.obj('roof', v, [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5), (3, 2, 1, 0)], toon(rnd.choice(['#d9573f', '#c4683a', '#5a7fb5'])), .04, False, (x, y, h))
    C.box((.9, .08, 1.7), (x, y - d / 2 - .03, 0), toon('#7a4c33'), .02)
    for q in (-1, 1):
        C.box((.8, .08, .8), (x + q * w * .3, y - d / 2 - .03, 1.3), toon('#8fd0f5'), .02)


@world
def spor_salonu(rnd, a):
    """Gravity/training chamber: heavy metal room, bags, warning lamps."""
    C.plane((26, 26), (0, 4, 0), toon('#6a6f8c', stripes=('#5d627e', 0, 2.0, .025)))
    for i in range(-3, 8):
        C.plane((26, .05), (0, i * 2.0, .004), toon('#5d627e'))
    w = toon('#7d83a6', stripes=('#6c7296', 2, 1.5, .04))
    C.box((26, .5, 8), (0, 10, 0), w, .03)
    for q in (-1, 1):
        C.box((.5, 26, 8), (q * 8.5, 4, 0), w, .03)
        for i in range(4):
            C.box((.5, .6, 8), (q * 8.2, -2 + i * 3.7, 0), toon('#4c5276'), .03)
    for x in (-6.2, -3.1, 0, 3.1, 6.2):
        C.box((.5, .5, 8), (x, 9.75, 0), toon('#4c5276'), .03)
    C.plane((3.6, 3.6), (0, .2, .008), toon('#f2b63c'))
    C.plane((3.3, 3.3), (0, .2, .012), toon('#6a6f8c'))
    if a.get('torba', True):
        for x, y in ((-3.6, 5), (3.8, 6)):
            C.cyl(.015, 5, (x, y, 3), toon('#2c3048'), .008, 6)
            C.cyl(.38, 1.6, (x, y, 1.3), toon('#c9433d', stripes=('#f1e6d8', 2, 1.6, .12)), .025, 22)
    for i in range(3):
        for q in (-1, 1):
            C.cyl(.42, .16, (-6 + i * .9, 8.4 + q * .3, .42), toon('#2c3048'), .02, 20, rot=(math.pi / 2, 0, 0))
        C.cyl(.05, 1.2, (-6 + i * .9, 9, .42), toon('#c9cfe6'), .01, 8, rot=(math.pi / 2, 0, 0))
    lamps = []
    for x in (-4.65, 4.65):
        o = C.ball((.28, .2, .28), (x, 9.6, 5.2), toon('#ff4a3d', glow=1.8), .02, 16, 10)
        lamps.append(o)

    def tick(t):
        for o in lamps:
            k = 1 + .25 * max(0, math.sin(t * 7))
            o.scale = (k, k, k)
    return dict(tick=tick)


def crater(x, y, z, r, rnd):
    """Wall crater facing the camera."""
    dark = toon('#1b1830')
    n = 18
    for q, m, yy in ((1.0, toon('#454a6c'), 0), (.74, toon('#2f3353'), -.02), (.42, dark, -.04)):
        v = [(0, 0, 0)] + [(q * r * rnd.uniform(.86, 1.12) * math.cos(2 * math.pi * i / n), 0, q * r * rnd.uniform(.86, 1.12) * math.sin(2 * math.pi * i / n)) for i in range(n)]
        C.obj('cr', v, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], m, 0, False, (x, y + yy, z))
    for i in range(11):
        a = 2 * math.pi * i / 11 + rnd.uniform(-.2, .2)
        p, L = np.array([math.cos(a), 0, math.sin(a)]) * r * .9, r * rnd.uniform(.5, 1.1)
        pts = [p]
        for k in range(4):
            a += rnd.uniform(-.5, .5)
            pts.append(pts[-1] + np.array([math.cos(a), 0, math.sin(a)]) * L / 4)
        for k in range(4):
            u, w = pts[k], pts[k + 1]
            d = w - u
            nrm = np.array([-d[2], 0, d[0]]) / (np.linalg.norm(d) + 1e-9)
            w0, w1 = .05 * r * (1 - k / 4), .05 * r * (1 - (k + 1) / 4)
            C.obj('ck', [u - nrm * w0, w - nrm * w1, w + nrm * w1, u + nrm * w0], [(0, 1, 2, 3)], dark, 0, False, (x, y - .03, z))


@world
def oda(rnd, a):
    """Bedroom / living room."""
    C.plane((14, 12), (0, 2, 0), toon('#c58a5c', stripes=('#b57c50', 0, .8, .04)))
    C.box((14, .3, 4.4), (0, 6, 0), toon('#8fa6d6'), .03)
    C.box((14, .1, .3), (0, 5.8, 0), toon('#f4f1ff'), .015)
    for q in (-1, 1):
        C.box((.3, 12, 4.4), (q * 5.6, 2, 0), toon('#7d95c9'), .03)
    C.box((2.6, .1, 1.9), (1.6, 5.82, 1.5), toon('#f4f1ff'), .02)
    C.box((2.3, .1, 1.6), (1.6, 5.77, 1.65), toon(C.LOOK['sky'][1], glow=1.1))
    C.box((.07, .1, 1.6), (1.6, 5.72, 1.65), toon('#f4f1ff'))
    C.box((2.2, 3.2, .45), (-3.8, 3.8, 0), toon('#7a4c33'), .025)
    C.box((2.1, 3.1, .3), (-3.8, 3.8, .45), toon('#f4f1ff'), .02)
    C.box((2.16, 2.0, .34), (-3.8, 3.3, .46), toon('#12a39c'), .02)
    C.box((1.3, .6, .2), (-3.8, 5.0, .75), toon('#ffffff'), .02)
    C.box((1.9, .8, .07), (4.0, 4.9, .95), toon('#a8703f'), .02)
    for x in (3.2, 4.8):
        C.box((.08, .7, .95), (x, 4.9, 0), toon('#7a4c33'), .015)
    C.box((1.0, .08, .62), (4.0, 5.1, 1.1), toon('#20264a'), .02)
    C.box((.9, .02, .52), (4.0, 5.05, 1.15), toon('#7cf4ff', glow=1.1))
    C.cyl(1.5, .02, (.2, 1.0, 0), toon('#ff8a5c'), .015, 40)
    C.cyl(1.1, .024, (.2, 1.0, 0), toon('#ffe0b8'), 0, 40)
    for i, c in enumerate(('#ff6a2b', '#ffd35c', '#e2574c')):
        C.box((.7, .05, .95), (-1.5 - i * 1.0, 5.8, 2.1), toon(c), .02)


@world
def col(rnd, a):
    """Desert with mesas and a road to nowhere."""
    C.plane((700, 700), (0, 200, 0), toon('#eeb06a', noise=('#e6a25c', .15, .5)))
    for i in range(13):
        x, y, s = -190 + i * 31 + rnd.uniform(-10, 10), rnd.uniform(90, 210), rnd.uniform(9, 24)
        for k in range(3):
            C.cyl(s * (1 - k * .2), s * .5, (x, y, k * s * .45), toon('#c9653f', stripes=('#b5573a', 2, s * .18, .4)), .08, 11, s * (.92 - k * .2), smooth=False)
    for i in range(44):
        y = rnd.uniform(1, 60)
        x = rnd.choice((-1, 1)) * rnd.uniform(3, 9 + y * .7)
        C.rock(rnd.uniform(.1, .5), (x, y, 0), toon(rnd.choice(['#c9834f', '#b5723f'])), i, .02)
    for i in range(9):
        y = rnd.uniform(8, 50)
        x = rnd.choice((-1, 1)) * rnd.uniform(4, 8 + y * .5)
        m = toon('#4f9d5c')
        h = rnd.uniform(1.6, 2.8)
        C.cyl(.24, h, (x, y, 0), m, .025, 12)
        C.ball(.24, (x, y, h), m, .025, 12, 8)
        for q in (-1, 1):
            z = h * rnd.uniform(.35, .6)
            v = C.loft(C.bez(np.array([x, y, z]), np.array([x + q * .7, y, z]), np.array([x + q * .62, y, z + .75]), 7), [.14] * 7, (0, 1, 0), 10)
            C.obj('arm', v, C.loft_faces(len(v) // 10, 10), m, .025)
    clouds(rnd, 6)


@world
def bosluk(rnd, a):
    """Plain coloured stage for diagrams, lists, close jokes."""
    c = a.get('renk', '#ffd35c')
    C.plane((200, 200), (0, 60, 0), toon(c, fog=False))
    C.box((200, 1, 90), (0, 34, -10), toon(a.get('duvar', c), glow=.92))
