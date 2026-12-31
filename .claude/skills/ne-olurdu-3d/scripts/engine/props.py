"""props.py -- objects a shot can place. {"tip": "kaya", "yer": [x,y,z], "olcek": 1}

'elde' ("kahraman.R") glues a prop to a hand; 'git' slides it to a position;
'hiz' spins it (degrees/s on x,y,z); 'bas'/'son' limit when it is visible.
"""
import math

import numpy as np

from . import core as C
from .core import toon


def _grp(objs, loc, s):
    e = C.bpy.data.objects.new('prop', None)
    C.bpy.context.scene.collection.objects.link(e)
    for o in objs:
        o.parent = e
    e.location, e.scale = loc, (s, s, s)
    return e


def kaya(a, rnd):
    return [C.rock(1, (0, 0, 0), toon(a.get('renk', '#8c86a6'), noise=('#7a7596', 1.2, .55)), a.get('tohum', 3), .03, .92)]


def halter(a, rnd):
    m, p = toon('#c9cfe6'), toon(a.get('renk', '#2c3048'))
    o = [C.cyl(.022, 2.0, (-1, 0, 0), m, .008, 10, rot=(0, math.pi / 2, 0))]
    for q in (-1, 1):
        for i, r in enumerate((.34, .34, .26)):
            o.append(C.cyl(r, .09, (q * (.72 + i * .1) - .045, 0, 0), p, .014, 26, rot=(0, math.pi / 2, 0)))
    return o


def kutu(a, rnd):
    return [C.box((1, 1, 1), (0, 0, 0), toon(a.get('renk', '#b9804f'), stripes=('#a06c40', 2, .33, .08)), .025)]


def bank(a, rnd):
    w = toon(a.get('renk', '#4f9d5c'))
    return [C.box((1.8, .5, .07), (0, .05, .42), w, .015), C.box((1.8, .07, .42), (0, .33, .56), w, .015, (-.15, 0, 0))] + \
           [C.box((.08, .45, .42), (q * .75, .05, 0), toon('#2c3048'), .012) for q in (-1, 1)]


def tabela(a, rnd):
    """Sign on a post or, with asili=true, a hanging lit screen. The text is drawn in 2D by "yazi"."""
    return [C.box((1.9, .08, 1.0), (0, 0, 1.4), toon(a.get('renk', '#ffffff')), .025), C.box((.1, .08, 1.4), (0, .02, 0), toon('#7a4c33'), .015)]


def ekran(a, rnd):
    return [C.box((3.0, .14, 1.7), (0, .05, 0), toon('#20264a'), .03), C.box((2.8, .03, 1.5), (0, -.04, .1), toon(a.get('renk', '#ff4a3d'), glow=.75))]


def ufo(a, rnd):
    b = toon(a.get('renk', '#b9c3e6'), gloss=.8, rim=.8)
    o = [C.ball((2.6, 2.6, .5), (0, 0, 0), b, .04, 40, 20), C.ball((1.15, 1.15, 1.0), (0, 0, .3), toon('#7cf4ff', gloss=1, alpha=.75), .03, 28, 16)]
    for i in range(10):
        t = 2 * math.pi * i / 10
        o.append(C.ball(.14, (2.15 * math.cos(t), 2.15 * math.sin(t), -.18), toon(('#ffd35c', '#ff6a8a')[i % 2], glow=1.6), 0, 10, 8))
    if a.get('isin'):
        o.append(C.cyl(2.4, 14, (0, 0, -14.2), toon('#9ffff0', glow=.9, alpha=.22), 0, 32, .7))
    return o


def roket(a, rnd):
    w, r = toon('#f4f1ff', rim=.6), toon(a.get('renk', '#ff6a2b'))
    v = C.loft([(0, 0, z) for z in (0, .5, 1.5, 2.6, 3.4, 4.0)], [.45, .6, .68, .58, .32, .03], (1, 0, 0), 24, (False, False))
    o = [C.obj('b', v, C.loft_faces(6, 24), w, .035), C.ball((.24, .1, .24), (0, -.62, 2.3), toon('#7cf4ff', gloss=1), .02, 20, 12), C.cyl(.36, .25, (0, 0, -.22), toon('#2c3048'), .02, 20, .45)]
    for i in range(3):
        t = 2 * math.pi * i / 3 + .5
        c, s = math.cos(t), math.sin(t)
        o.append(C.obj('f', [(c * .5, s * .5, 1.2), (c * 1.15, s * 1.15, -.3), (c * 1.1, s * 1.1, -.35), (c * .45, s * .45, .1), (c * .5 - s * .08, s * .5 + c * .08, 1.2), (c * 1.15 - s * .08, s * 1.15 + c * .08, -.3), (c * 1.1 - s * .08, s * 1.1 + c * .08, -.35), (c * .45 - s * .08, s * .45 + c * .08, .1)],
                       [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], r, .03, False))
    if a.get('ates', True):
        o.append(C.cyl(.34, 1.7, (0, 0, -.2), toon('#ffb23c', glow=1.7), 0, 14, .02, (math.pi, 0, 0)))
        o.append(C.cyl(.19, 1.0, (0, 0, -.2), toon('#fff6c4', glow=1.9), 0, 14, .02, (math.pi, 0, 0)))
    return o


def gulle(a, rnd):
    """Wrecking ball on a chain."""
    o = [C.ball(1.0, (0, 0, 0), toon(a.get('renk', '#3b3f5c'), gloss=1.2, rim=.8), .035, 40, 26)]
    return o + [C.ball((.09, .05, .14) if i % 2 else (.05, .09, .14), (0, 0, 1.1 + i * .22), toon('#8c93b5'), .012, 12, 8) for i in range(26)]


def meteor(a, rnd):
    return [C.rock(1, (0, 0, 0), toon('#6a4152', noise=('#ff7a3c', 1.4, .58)), 5, .035, .95), C.cyl(.95, 5, (0, 0, .1), toon('#ff8a3c', glow=1.4, alpha=.55), 0, 18, .05), C.cyl(.6, 3.4, (0, 0, .1), toon('#ffe08a', glow=1.7, alpha=.7), 0, 18, .04)]


def enerji(a, rnd):
    c = a.get('renk', '#6ff0ff')
    return [C.ball(1, (0, 0, 0), toon('#ffffff', glow=1.8), 0, 28, 18), C.ball(1.25, (0, 0, 0), toon(c, glow=1.6, alpha=.45), 0, 28, 18), C.ball(1.55, (0, 0, 0), toon(c, glow=1.3, alpha=.2), 0, 28, 18)]


def kase(a, rnd):
    return [C.cyl(.06, .1, (0, 0, 0), toon(a.get('renk', '#f4f1ff')), .008, 22, .14), C.cyl(.125, .012, (0, 0, .088), toon('#ffcf7a'), 0, 22)]


def telefon(a, rnd):
    return [C.box((.09, .014, .17), (0, 0, 0), toon('#20202c'), .005), C.box((.078, .004, .15), (0, -.009, .01), toon('#7cf4ff', glow=1.2))]


def araba(a, rnd):
    from . import sets
    before = set(C.bpy.data.objects)
    sets.car(0, 0, a.get('renk', '#e2574c'), a.get('yon', 0))
    return [o for o in C.bpy.data.objects if o not in before]


def duvar_krateri(a, rnd):
    """Hole punched in a wall that faces the camera; put it 5 cm in front of the wall."""
    from . import sets
    before = set(C.bpy.data.objects)
    sets.crater(0, 0, 0, 1, rnd)
    return [o for o in C.bpy.data.objects if o not in before]


def krater(a, rnd):
    """Crater in the ground: broken slabs around a dark pit."""
    o = [C.cyl(.92, .02, (0, 0, .004), toon('#2a2540'), 0, 24)]
    o.append(C.cyl(.6, .02, (0, 0, .012), toon('#191528'), 0, 24))
    for i in range(16):
        t = 2 * math.pi * i / 16
        s = rnd.uniform(.16, .3)
        o.append(C.box((s * 1.3, s, s * .3), (math.cos(t) * 1.02, math.sin(t) * 1.02, 0), toon(a.get('renk', '#8c8fa8')), .015, (rnd.uniform(-.2, .2), -.6, t)))
    return o


PROPS = {k: v for k, v in list(globals().items()) if callable(v) and not k.startswith('_') and k not in ('toon',)}


def build(spec, rnd):
    return _grp(PROPS[spec['tip']](spec, rnd), tuple(spec.get('yer', (0, 0, 0))), spec.get('olcek', 1))
