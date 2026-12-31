"""poses.py -- every movement the characters know.

A pose is a dict of numbers/triples, triples being (out, fwd, up) metres.
Hands are relative to their shoulder, feet to the ground under the character.
An action is f(t seconds, u 0..1 progress in the shot, dist walked, cfg) -> pose.
"""
import math

import numpy as np

from .core import ease

TAU = 2 * math.pi
sin, cos, pi = math.sin, math.cos, math.pi


def P(**k):
    p = dict(body=(0, 0, 0), pelvis=(0, 0, .87), chest=(2, 0, 0), head=(0, 0, 0), shrug=0,
             handL=(.10, .05, -.47), handR=(.10, .05, -.47), elbowL=(.55, -1, -.1), elbowR=(.55, -1, -.1),
             footL=(.105, 0, 0, 0), footR=(.105, 0, 0, 0), kneeL=(.2, 1, 0), kneeR=(.2, 1, 0),
             gripL='gevsek', gripR='gevsek', wristL=0, wristR=0, palmL=(-1, .1, 0), palmR=(-1, .1, 0))
    for a, v in k.items():
        if a in ('hand', 'elbow', 'foot', 'knee', 'grip', 'wrist', 'palm'):
            p[a + 'L'] = p[a + 'R'] = v
        else:
            p[a] = v
    return p


def mix(a, b, f):
    if f <= 0:
        return a
    if f >= 1:
        return b
    out = {}
    for k in a:
        if isinstance(a[k], str):
            out[k] = a[k] if f < .5 else b[k]
        elif isinstance(a[k], tuple):
            out[k] = tuple(x + (y - x) * f for x, y in zip(a[k], b[k]))
        else:
            out[k] = a[k] + (b[k] - a[k]) * f
    return out


def track(x, *keys):
    """Pose keyframes: (time, pose[, 'snap']) -- eased, or fast-out for hits."""
    if x <= keys[0][0]:
        return keys[0][1]
    for a, b in zip(keys, keys[1:]):
        if x < b[0]:
            f = (x - a[0]) / (b[0] - a[0])
            f = 1 - (1 - f) ** 3 if len(b) > 2 else ease(f)
            return mix(a[1], b[1], f)
    return keys[-1][1]


def add(p, **k):
    p = dict(p)
    for a, v in k.items():
        p[a] = tuple(x + y for x, y in zip(p[a], v)) if isinstance(v, tuple) else p[a] + v
    return p


def breathe(p, t, k=1.0):
    b = sin(t * 2.3)
    return add(p, pelvis=(0, 0, .004 * b * k), shrug=.12 * b * k, chest=(-1.0 * b * k, 0, 0), handL=(0, 0, .006 * b * k), handR=(0, 0, .006 * b * k))


# ------------------------------------------------------------------ actions
def dur(t, u, d, c):
    return breathe(P(), t)


def konus(t, u, d, c):
    a, b = sin(t * 2.9), sin(t * 4.3 + 1)
    p = P(handR=(.12, .30 + .04 * a, -.12 + .07 * b), palmR=(-.3, .2, 1), gripR='acik', head=(2 * b, 3 * a, 5 * sin(t * 1.7)), chest=(2, 2 * a, 4 * a))
    return breathe(p, t)


def anlat(t, u, d, c):
    a, b = sin(t * 2.6), sin(t * 3.7 + 1)
    p = P(handR=(.2 + .03 * a, .27, -.13 + .06 * b), handL=(.2 - .03 * a, .27, -.13 - .06 * b), palm=(-.2, .1, 1), grip='acik',
          head=(3 * b, 4 * a, 4 * b), chest=(3, 3 * a, 3 * b))
    return breathe(p, t)


def yuru(t, u, d, c, A=.27, lift=.10, arm=.24, crouch=.02, lean=4):
    ph = (d / (4 * A) if d else t * 1.0) * TAU
    s, q = sin(ph), cos(ph)

    def foot(x):
        fw = A * sin(x)
        up = max(0, cos(x)) * lift
        return (.09, fw, up, -22 * max(0, -sin(x - .5)) + 18 * max(0, sin(x)) * max(0, cos(x) + .4))
    bob = abs(q) * .028
    return P(pelvis=(0, 0, .85 - crouch + bob), chest=(lean, 2 * s, 7 * s), head=(-lean * .5, 0, -5 * s),
             footL=foot(ph), footR=foot(ph + pi),
             handL=(.09, -arm * s + .03, -.45 + .06 * abs(s)), handR=(.09, arm * s + .03, -.45 + .06 * abs(s)))


def kos(t, u, d, c):
    A = .42
    ph = (d / (4 * A * 1.25) if d else t * 1.7) * TAU
    s, q = sin(ph), cos(ph)

    def foot(x):
        return (.075, A * sin(x) - .05, max(0, cos(x)) * .26 + .06 * abs(sin(ph)), -48 * max(0, -sin(x)) + 14 * max(0, sin(x)))
    arm = lambda k: (.06, .20 * k + .04, -.24 + .12 * max(0, k) + .02 * abs(k))
    return P(pelvis=(0, 0, .80 + .06 * abs(s)), chest=(20, 3 * s, 14 * s), head=(-15, 0, -10 * s),
             footL=foot(ph), footR=foot(ph + pi), handL=arm(-s), handR=arm(s), grip='yumruk', elbow=(.3, -1, -.4))


GARD = P(pelvis=(0, 0, .79), chest=(9, 0, -22), head=(-5, 0, 18), footL=(.13, .17, 0, 0), footR=(.15, -.17, 0, -8),
         handL=(-.02, .31, .06), handR=(-.02, .17, .02), elbow=(.5, -.1, -1), grip='yumruk', palm=(-1, 0, 0))
WIND = P(pelvis=(0, -.06, .76), chest=(4, 0, -42), head=(-3, 0, 36), footL=(.13, .19, 0, 0), footR=(.17, -.2, 0, -6),
         handL=(-.03, .32, .04), handR=(.12, -.10, -.06), elbow=(.6, -1, -.2), grip='yumruk')
HIT = P(pelvis=(0, .13, .75), chest=(16, 0, 38), head=(-10, 0, -32), footL=(.13, .24, 0, 0), footR=(.16, -.26, 0, -34),
        handL=(.08, .08, -.10), handR=(-.06, .53, .05), elbow=(.6, -.5, -.5), grip='yumruk')


def gard(t, u, d, c):
    b = sin(t * 7)
    return add(GARD, pelvis=(0, 0, .012 * b), handL=(0, .012 * b, .01), handR=(0, -.012 * b, .008))


def yumruk(t, u, d, c):
    """One big punch; contact at cfg.hit (default .5 of the shot)."""
    h = c.get('hit', .5)
    return track(u, (0, GARD), (h * .72, WIND), (h * .9, WIND), (h, HIT, 1), (min(.99, h + .28), HIT), (1.01, GARD))


def antrenman(t, u, d, c):
    """Fast alternating bag work."""
    x = t * c.get('hiz', 2.4)
    k = x % 1
    o = track(k, (0, GARD), (.22, WIND), (.42, HIT, 1), (.62, HIT), (1, GARD))
    if int(x) % 2:                          # mirror the combo to the other hand
        o = dict(o)
        for a in ('hand', 'elbow', 'foot', 'knee', 'grip', 'wrist', 'palm'):
            o[a + 'L'], o[a + 'R'] = o[a + 'R'], o[a + 'L']
        for a in ('chest', 'head'):
            o[a] = (o[a][0], -o[a][1], -o[a][2])
    return o


def tekme(t, u, d, c):
    h = c.get('hit', .5)
    cham = P(pelvis=(0, 0, .85), chest=(-8, -8, 20), footL=(.08, 0, 0, 0), footR=(.1, .28, .55, 10), hand=(.05, .22, -.02), grip='yumruk', kneeR=(.1, 1, .4))
    ext = P(pelvis=(0, .06, .87), chest=(-26, -10, 28), head=(16, 0, -14), footL=(.08, -.02, 0, -10), footR=(.04, .82, .92, 40), handL=(.2, .15, -.05), handR=(.2, -.15, -.2), grip='yumruk', kneeR=(.1, 1, .4))
    return track(u, (0, GARD), (h * .8, cham), (h, ext, 1), (min(.98, h + .22), ext), (1.01, GARD))


def sinav(t, u, d, c):
    """Push-ups, face down along the facing direction."""
    k = .5 + .5 * cos(t * c.get('hiz', 1.0) * TAU)
    z = .20 + .27 * k
    return P(body=(80 - 6 * (1 - k), 0, 0), pelvis=(0, 0, z), chest=(0, 0, 0), head=(-34, 0, 0),
             foot=(.09, .0, -.02, -60), hand=(.10, .13 + .38 * k, -.02), elbow=(1, -.3, -.2), palm=(0, 0, -1), grip='acik', wrist=60)


def mekik(t, u, d, c):
    k = .5 - .5 * cos(t * c.get('hiz', .9) * TAU)
    return P(body=(-88 + 0, 0, 0), pelvis=(0, 0, .13), chest=(8 + 62 * k, 0, 0), head=(14, 0, 0), foot=(.12, .42, -.42, 0), knee=(.1, 1, .3),
             hand=(.02, .1, .22), elbow=(1, .1, .2))


def agirlik(t, u, d, c):
    """Overhead barbell/rock lift, straining."""
    k = ease(min(1, u * 1.5)) if c.get('tek', True) else .5 - .5 * cos(t * 2.6)
    j = .006 * sin(t * 43) * (1 - .4 * k)
    low = P(pelvis=(0, -.12, .56), chest=(26, 0, 0), head=(-20, 0, 0), foot=(.2, 0, 0, 0), knee=(.55, 1, 0), hand=(.12, .16, -.36), elbow=(1, -.4, 0), grip='tut', palm=(0, -1, 0))
    rack = P(pelvis=(0, 0, .74), chest=(-4, 0, 0), head=(-8, 0, 0), foot=(.19, 0, 0, 0), knee=(.45, 1, 0), hand=(.10, .17, .12), elbow=(.6, .4, -1), grip='tut', palm=(0, 1, 0))
    top = P(pelvis=(0, 0, .82), chest=(-3, 0, 0), head=(-6, 0, 0), foot=(.18, 0, 0, 0), knee=(.35, 1, 0), hand=(.10, .05, .50), elbow=(1, .2, 0), grip='tut', palm=(0, 1, 0))
    return add(track(k, (0, low), (.5, rack), (1, top)), handL=(j, 0, j), handR=(j, 0, -j), pelvis=(j, 0, 0))


def zipla(t, u, d, c):
    cr = P(pelvis=(0, -.08, .55), chest=(32, 0, 0), head=(-22, 0, 0), foot=(.13, 0, 0, 0), hand=(.12, -.34, -.22), knee=(.4, 1, 0), grip='yumruk')
    h = c.get('yukseklik', 1.2)
    ap = P(pelvis=(0, 0, .87 + h), chest=(-8, 0, 0), head=(4, 0, 0), footL=(.12, .14, h + .22, -30), footR=(.12, -.12, h + .06, -40), hand=(.24, .08, .38), knee=(.3, 1, 0), grip='yumruk')
    return track(u, (0, P()), (.22, cr), (.55, ap, 1), (.62, ap), (.82, cr), (1, P()))


def in_(t, u, d, c):
    """Superhero landing."""
    h = c.get('yukseklik', 5)
    fall = P(pelvis=(0, 0, .87 + h), chest=(8, 0, 0), foot=(.14, .05, h + .06, -30), hand=(.4, 0, .2), grip='yumruk')
    land = P(pelvis=(0, -.05, .36), chest=(48, 0, -14), head=(-6, 0, 6), footL=(.17, .2, 0, 0), footR=(.16, -.42, .04, -50), kneeL=(.4, 1, .1), kneeR=(.6, 1, -.6),
             handR=(.0, .22, -.44), handL=(.42, -.24, .16), grip='yumruk', elbowR=(1, 0, 0), elbowL=(.2, -1, .2))
    look = add(land, head=(-26, 0, 0))
    k = c.get('hit', .3)
    if u < k:
        f = (u / k) ** 2
        return mix(fall, land, f)
    return track(u, (k, land), (min(.95, k + .3), land), (1, look))


def uc(t, u, d, c):
    """Superman flight along the facing direction."""
    b = sin(t * 2.2)
    return P(body=(74 + 3 * b, 4 * b, 0), pelvis=(0, 0, .9 + .04 * b), chest=(-6, 0, 0), head=(-52, 0, 0), footL=(.07, -.02, .02, -62), footR=(.07, -.1, .1, -66),
             handR=(-.02, .06, .51), handL=(.08, -.06, -.46), gripR='yumruk', gripL='yumruk', elbowR=(1, 0, 0))


def suzul(t, u, d, c):
    """Weightless drifting."""
    a, b = sin(t * 1.1), sin(t * .8 + 1)
    return P(body=(10 * a, 12 * b, 0), pelvis=(0, 0, 1.0 + .06 * a), chest=(6, 0, 6 * b), head=(-4, 6 * a, 0), footL=(.17, .08 + .05 * a, .16, -40), footR=(.15, -.16, .30 + .05 * b, -46),
             handL=(.33, .16 + .05 * b, .0 + .06 * a), handR=(.34, .12, -.10 - .06 * a), palm=(0, .3, -1), grip='acik')


def dus(t, u, d, c):
    """Falling, flailing."""
    a, b = sin(t * 11), cos(t * 9.3)
    return P(body=(-62, 8 * a, 0), pelvis=(0, 0, 1.0), chest=(-10, 0, 8 * b), head=(24, 0, 0), footL=(.2, .22 + .1 * a, .2, 0), footR=(.2, .1 - .1 * a, .1, 0),
             handL=(.3, .22 + .1 * b, .22 + .08 * a), handR=(.32, .2 - .1 * a, .22 + .08 * b), grip='acik', knee=(.3, 1, .2))


def savrul(t, u, d, c):
    """Hit and thrown backwards, ends on the back."""
    a = P(pelvis=(0, -.12, .8), chest=(-24, 0, 0), head=(26, 0, 0), hand=(.2, .34, -.02), grip='acik')
    b = P(body=(-58, 0, 0), pelvis=(0, -.6, 1.05), chest=(16, 0, 0), head=(22, 0, 0), foot=(.14, .22, .3, 0), hand=(.2, .42, .0), grip='acik')
    e = P(body=(-86, 0, 0), pelvis=(0, -1.0, .14), chest=(4, 0, 0), head=(8, 0, 0), footL=(.18, .06, .05, 0), footR=(.15, -.1, .16, 0), hand=(.42, 0, .1), grip='acik', kneeR=(.2, 1, .5))
    return track(u, (0, P()), (.12, a, 1), (.42, b, 1), (.68, e), (1, e))


def otur(t, u, d, c):
    """Sitting on something about .48 high (bank, sandalye, kutu)."""
    return breathe(P(pelvis=(0, 0, .60), chest=(8, 0, 0), foot=(.12, .40, 0, 0), knee=(.2, 1, .6), hand=(.02, .30, -.30), elbow=(1, -.4, 0), palm=(0, 0, -1)), t)


def yere_otur(t, u, d, c):
    """Cross-legged meditation; cfg.havada floats it."""
    h = c.get('havada', 0) * (1 + .08 * sin(t * 1.6))
    return breathe(P(pelvis=(0, 0, .17 + h), chest=(2, 0, 0), footL=(-.06, .25, .02 + h, 20), footR=(-.06, .20, .05 + h, 20), knee=(1.3, .5, -.05), hand=(.15, .26, -.34), palm=(0, 0, 1), elbow=(1, -.4, 0), grip='gevsek'), t)


def yat(t, u, d, c):
    return breathe(P(body=(-88, 0, 0), pelvis=(0, 0, .14), chest=(2, 0, 0), foot=(.11, 0, 0, 10), hand=(.16, .05, -.44)), t, .8)


def comel(t, u, d, c):
    return breathe(P(pelvis=(0, -.1, .38), chest=(28, 0, 0), head=(-14, 0, 0), footL=(.12, .1, 0, 0), footR=(.14, -.2, .04, -40), handL=(.0, .30, -.24), handR=(.02, .26, -.30), kneeR=(.5, 1, -.4)), t)


def isaret(t, u, d, c):
    k = ease(u * 4)
    return breathe(mix(P(), P(handR=(.08, .50, .06), gripR='isaret', palmR=(-1, 0, 0), chest=(4, 0, 14), head=(0, 0, -8), elbowR=(.7, -.2, -.6)), k), t)


def yukari_bak(t, u, d, c):
    return breathe(mix(P(), P(chest=(-10, 0, 0), head=(-24, 0, 0), hand=(.12, .06, -.46)), ease(u * 3)), t)


def kol_kavustur(t, u, d, c):
    return breathe(P(chest=(-3, 0, 0), head=(-3, 0, 0), handL=(-.24, .20, -.20), handR=(-.22, .25, -.15), elbow=(.8, .5, -1), grip='gevsek', palm=(0, -1, 0)), t)


def omuz_silk(t, u, d, c):
    k = ease(u * 5) - ease((u - .7) * 5)
    return mix(P(), P(shrug=1, hand=(.24, .24, -.08), palm=(0, 0, 1), grip='acik', head=(4, 14, 0), elbow=(.4, -.3, -1)), k)


def sasir(t, u, d, c):
    j = .004 * sin(t * 50)
    return track(u, (0, P()), (.10, P(pelvis=(0, -.05, .80), chest=(-14, 0, 0), head=(-4, 0, 0), foot=(.16, 0, 0, 0), hand=(.16, .26, .12), grip='acik', palm=(0, 1, 0), elbow=(1, -.2, -.6)), 1),
                 (1, P(pelvis=(j, -.05, .82), chest=(-10, 0, 0), foot=(.16, 0, 0, 0), hand=(.14, .27, .08 + j), grip='acik', palm=(0, 1, 0), elbow=(1, -.2, -.6))))


def zafer(t, u, d, c):
    b = abs(sin(t * 5)) * .05
    k = ease(u * 5)
    return mix(P(), P(pelvis=(0, 0, .86 + b), foot=(.16, 0, b, 0), hand=(.16, .02, .47 + b * .5), grip='yumruk', chest=(-9, 0, 0), head=(-10, 0, 0)), k)


def guc_topla(t, u, d, c):
    """Charging up: braced stance, trembling fists."""
    j = .007 * sin(t * 57)
    return P(pelvis=(j, -.03, .70), chest=(6 - 10 * u, 0, 0), head=(-4 - 12 * u, 0, 0), foot=(.24, 0, 0, 0), knee=(.6, 1, 0), hand=(.17 + j, .12, -.26 + j), elbow=(1, -.6, 0), grip='yumruk', palm=(0, -.4, 1))


def el_salla(t, u, d, c):
    return breathe(P(handR=(.20 + .07 * sin(t * 9), .12, .30), gripR='acik', palmR=(0, 1, 0), elbowR=(1, -.2, -1), head=(0, 6, 0)), t)


def yorgun(t, u, d, c):
    b = sin(t * 4.2)
    return P(pelvis=(0, -.08, .72), chest=(40 + 3 * b, 0, 0), head=(-20 + 3 * b, 0, 0), foot=(.16, 0, 0, 0), knee=(.35, 1, 0), hand=(.02, .16, -.40 - .01 * b), elbow=(1, -.2, 0), palm=(0, -1, 0), shrug=.3 * b)


def yemek(t, u, d, c):
    k = max(0, sin(t * 3)) ** 2
    return breathe(P(handL=(-.05, .26, -.20), palmL=(0, 0, 1), handR=(-.08 , .24, -.12 + .22 * k), gripL='tut', gripR='tut', elbow=(.8, -.2, -.7), head=(6, 0, 0)), t)


def tut(t, u, d, c):
    """Both hands hold something out in front."""
    return breathe(P(hand=(-.05, .33, -.14), palm=(-1, 0, .3), grip='tut', elbow=(.8, -.2, -.7), head=(10, 0, 0)), t)


def durdur(t, u, d, c):
    """One raised palm stops something huge."""
    j = .004 * sin(t * 49)
    return mix(P(), P(pelvis=(0, .02, .83), handR=(.04, .49 + j, .12), gripR='acik', palmR=(0, 1, 0), wristR=62, chest=(2, 0, 12), head=(0, 0, -8), footR=(.13, -.14, 0, -6), footL=(.12, .14, 0, 0)), ease(u * 5))


ACTIONS = dict(dur=dur, konus=konus, anlat=anlat, yuru=yuru, kos=kos, gard=gard, yumruk=yumruk, antrenman=antrenman, tekme=tekme,
               sinav=sinav, mekik=mekik, agirlik=agirlik, zipla=zipla, inis=in_, uc=uc, suzul=suzul, dus=dus, savrul=savrul,
               otur=otur, yere_otur=yere_otur, yat=yat, comel=comel, isaret=isaret, yukari_bak=yukari_bak, kol_kavustur=kol_kavustur,
               omuz_silk=omuz_silk, sasir=sasir, zafer=zafer, guc_topla=guc_topla, el_salla=el_salla, yorgun=yorgun, yemek=yemek,
               tut=tut, durdur=durdur)
