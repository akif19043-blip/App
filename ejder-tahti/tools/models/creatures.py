"""The animals KayKit does not have: four mounts, the dragon, a bow and trimmings.

Everything is lofted: rings of points along a path, joined into a skin. Units
match the KayKit figures (a soldier is about 2.2 tall) and face +z; +x is the
animal's left. Bones sit at rest with no rotation, so clips are plain angles.
"""

import numpy as np


class Shape:
    """Vertices with bone weights, and faces with a named swatch."""

    def __init__(self):
        self.v, self.w, self.shade = [], [], []
        self.f, self.tint, self.group = [], [], []
        self.groups = 0

    def point(self, p, weights, shade=None):
        self.v.append(np.asarray(p, float))
        self.w.append(dict(weights))
        self.shade.append(shade)
        return len(self.v) - 1

    def face(self, idx, tint, group=None):
        self.f.append(tuple(idx))
        self.tint.append(tint)
        self.group.append(self.groups if group is None else group)

    def loft(self, rings, tint, n=12, up=(0, 1, 0), power=2.4, ends=(True, True)):
        """rings: (centre, half width, half height above, below, weights[, tint])."""
        self.groups += 1
        c = np.array([r[0] for r in rings], float)
        t = np.gradient(c, axis=0) if len(c) > 2 else np.tile(c[-1] - c[0], (len(c), 1))
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        rows = []
        for (centre, rx, top, low, weights, *_), d in zip(rings, t):
            side = np.cross(up, d)
            side /= np.linalg.norm(side)
            rise = np.cross(d, side)
            row = []
            for k in range(n):
                a = 2 * np.pi * (k + 0.5) / n
                ca, sa = np.cos(a), np.sin(a)
                r = (abs(ca) ** power + abs(sa) ** power) ** (-1 / power)
                h = top if sa > 0 else low
                row.append(self.point(centre + side * (ca * r * rx) + rise * (sa * r * h), weights))
            rows.append(row)
        for i in range(len(rows) - 1):
            for k in range(n):
                a = 2 * np.pi * (k + 1) / n
                colour = tint(i, np.sin(a)) if callable(tint) else tint
                self.face((rows[i][k], rows[i][(k + 1) % n], rows[i + 1][(k + 1) % n], rows[i + 1][k]), colour)
        for end, row, flip in ((ends[0], rows[0], True), (ends[1], rows[-1], False)):
            if not end:
                continue
            i = 0 if flip else len(rings) - 1
            d = -t[i] if flip else t[i]
            size = min(rings[i][1], rings[i][2])
            tip = self.point(np.asarray(rings[i][0], float) + d * size * 0.35, rings[i][4])
            for k in range(n):
                a = 2 * np.pi * (k + 1) / n
                colour = tint(i, np.sin(a)) if callable(tint) else tint
                pair = (row[(k + 1) % n], row[k]) if flip else (row[k], row[(k + 1) % n])
                self.face((*pair, tip), colour)

    def horn(self, points, radius, tint, weights, n=6, tip=0.02):
        k = len(points) - 1
        self.loft([(p, *(3 * [radius * (1 - i / k) + tip]), weights) for i, p in enumerate(points)], tint, n=n, power=2)

    def box(self, centre, size, tint, weights, turn=None, taper=1.0):
        self.groups += 1
        s = np.asarray(size, float) / 2
        idx = []
        for y in (-1, 1):
            k = taper if y > 0 else 1.0
            for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = np.array([x * s[0] * k, y * s[1], z * s[2] * k])
                if turn is not None:
                    p = turn @ p
                idx.append(self.point(p + centre, weights))
        for q in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.groups += 1
            self.face([idx[i] for i in q], tint)

    def blade(self, base, tip, width, thick, tint, weights, across):
        """A flat pointed plate: back spikes, mane locks, fur."""
        self.groups += 1
        base, tip = np.asarray(base, float), np.asarray(tip, float)
        across = np.asarray(across, float) * width / 2
        d = tip - base
        side = np.cross(across, d)
        side = side / np.linalg.norm(side) * thick / 2
        a, b, c, e = (self.point(base + across, weights), self.point(base + side, weights),
                      self.point(base - across, weights), self.point(base - side, weights))
        t = self.point(tip, weights)
        for p, q in ((a, b), (b, c), (c, e), (e, a)):
            self.groups += 1
            self.face((p, q, t), tint)

    def sheet(self, rows, tint, sides=(False, True)):
        """A thin surface from rows of (point, weights, shade), two-sided unless told."""
        self.groups += 1
        for flip in sides:
            grid = [[self.point(np.asarray(p, float), w, s) for p, w, s in row] for row in rows]
            for i in range(len(grid) - 1):
                for k in range(len(grid[0]) - 1):
                    q = (grid[i][k], grid[i][k + 1], grid[i + 1][k + 1], grid[i + 1][k])
                    self.face(q[::-1] if flip else q, tint)
            self.groups += 1

    def mirrored(self, build):
        """Run build(side) for the left (+1, 'L') and the right (-1, 'R')."""
        for sign, name in ((1, 'L'), (-1, 'R')):
            start_v, start_f = len(self.v), len(self.f)
            build(name)
            if sign < 0:
                for i in range(start_v, len(self.v)):
                    self.v[i] = self.v[i] * np.array([-1, 1, 1])
                for i in range(start_f, len(self.f)):
                    self.f[i] = self.f[i][::-1]


# ------------------------------------------------------------------- mounts

def mount_bones(kind):
    k = MOUNTS[kind]
    leg = k['leg']
    bones = [
        ('m_root', None, (0, 0, 0)),
        ('m_body', 'm_root', (0, leg + 0.32, 0)),
        ('m_neck', 'm_body', (0, leg + 0.55, 0.52)),
        ('m_head', 'm_neck', k['poll']),
        ('m_tail', 'm_body', (0, leg + 0.55, -0.72)),
        ('m_saddle', 'm_body', (0, leg + k['back'], -0.06)),
    ]
    for name, x, z in (('fl', 1, 0.46), ('fr', -1, 0.46), ('bl', 1, -0.5), ('br', -1, -0.5)):
        bones.append((f'm_{name}', 'm_body', (0.22 * x * k['girth'], leg + 0.1, z)))
        bones.append((f'm_{name}2', f'm_{name}', (0.23 * x * k['girth'], leg * 0.55, z)))
    return bones


MOUNTS = {
    'horse': dict(leg=0.62, back=0.78, girth=1.0, poll=(0, 1.98, 0.98), head='horse'),
    'stag': dict(leg=0.7, back=0.72, girth=0.86, poll=(0, 2.1, 0.94), head='stag'),
    'boar': dict(leg=0.42, back=0.92, girth=1.24, poll=(0, 1.12, 0.84), head='boar'),
    'dread': dict(leg=0.64, back=0.76, girth=0.94, poll=(0, 1.98, 0.98), head='dread'),
}


def mount(kind):
    k = MOUNTS[kind]
    leg, g = k['leg'], k['girth']
    s = Shape()
    B, N, H = {'m_body': 1}, {'m_neck': 1}, {'m_head': 1}
    y = leg + 0.36
    under = lambda i, up: 'belly' if up < -0.55 else 'hide'

    # Barrel, a little deeper at the chest than at the flank.
    s.loft([
        ((0, y + 0.10, -0.80), 0.20 * g, 0.20, 0.18, B),
        ((0, y + 0.08, -0.70), 0.33 * g, 0.31, 0.30, B),
        ((0, y + 0.06, -0.45), 0.39 * g, 0.36, 0.34, B),
        ((0, y + 0.02, -0.05), 0.38 * g, 0.34, 0.36, B),
        ((0, y + 0.05, 0.35), 0.40 * g, 0.37 + (0.14 if kind == 'boar' else 0), 0.38, B),
        ((0, y + 0.08, 0.62), 0.33 * g, 0.34 + (0.14 if kind == 'boar' else 0), 0.32, B),
        ((0, y + 0.10, 0.76), 0.18 * g, 0.20, 0.18, B),
    ], under, n=14)

    # Legs, with a dark hoof.
    def legs(side):
        for part, z in (('f', 0.46), ('b', -0.5)):
            up, low = {f'm_{part}{side.lower()}': 1}, {f'm_{part}{side.lower()}2': 1}
            both = {**{b: 0.5 for b in up}, **{b: 0.5 for b in low}}
            x = 0.22 * g
            fat = 1.18 if part == 'b' else 1.0
            s.loft([
                ((x, leg + 0.24, z), 0.17 * fat, 0.2 * fat, 0.2 * fat, up),
                ((x, leg * 0.92, z), 0.155 * fat, 0.17 * fat, 0.17 * fat, up),
                ((x + 0.01, leg * 0.56, z - 0.01), 0.115, 0.12, 0.12, both),
                ((x + 0.01, leg * 0.36, z - 0.01), 0.105, 0.11, 0.11, low),
                ((x + 0.01, leg * 0.26, z), 0.13, 0.14, 0.14, low),
            ], 'hide', n=8, up=(0, 0, 1), ends=(False, False))
            s.loft([
                ((x + 0.01, leg * 0.27, z), 0.135, 0.145, 0.145, low),
                ((x + 0.01, 0.0, z + 0.03), 0.165, 0.19, 0.17, low),
            ], 'hoof', n=8, up=(0, 0, 1))
    s.mirrored(legs)

    if kind == 'boar':
        boar_head(s, y)
    else:
        horse_head(s, k, y, kind)

    # Tail.
    T = {'m_tail': 1}
    if kind == 'boar':
        s.horn([(0, y + 0.18, -0.8), (0.05, y + 0.3, -0.95), (0, y + 0.22, -1.06)], 0.05, 'mane', T)
    elif kind == 'stag':
        s.loft([((0, y + 0.25, -0.76), 0.1, 0.1, 0.1, T), ((0, y + 0.34, -0.95), 0.13, 0.1, 0.1, T),
                ((0, y + 0.42, -1.08), 0.04, 0.04, 0.04, T)], 'belly', n=8)
    else:
        s.loft([((0, y + 0.24, -0.74), 0.07, 0.07, 0.07, T), ((0, y + 0.24, -0.92), 0.12, 0.11, 0.11, T),
                ((0, y - 0.02, -1.08), 0.15, 0.13, 0.13, T), ((0, y - 0.32, -1.1), 0.12, 0.1, 0.1, T),
                ((0, y - 0.55, -1.03), 0.03, 0.03, 0.03, T)], 'mane', n=8)

    cloth(s, kind, y, g)
    return s


def horse_head(s, k, y, kind):
    N, H = {'m_neck': 1}, {'m_head': 1}
    px, py, pz = k['poll']
    slim = 0.84 if kind == 'stag' else 1.0
    mix = {'m_neck': 0.5, 'm_body': 0.5}
    s.loft([
        ((0, y + 0.10, 0.42), 0.28 * slim, 0.36, 0.34, {'m_body': 1}),
        ((0, y + 0.32, 0.60), 0.24 * slim, 0.33, 0.33, mix),
        ((0, y + 0.62, 0.76), 0.19 * slim, 0.27, 0.27, N),
        ((0, py - 0.06, pz - 0.10), 0.17 * slim, 0.22, 0.22, N),
        ((0, py + 0.06, pz + 0.0), 0.15 * slim, 0.16, 0.16, {'m_neck': 0.4, 'm_head': 0.6}),
    ], 'hide', n=12)
    face = 'skull' if kind == 'dread' else 'hide'
    nose = {'horse': 'belly', 'stag': 'belly', 'dread': 'skull'}[kind]
    s.loft([
        ((0, py + 0.06, pz - 0.14), 0.14 * slim, 0.14, 0.14, H),
        ((0, py + 0.05, pz + 0.02), 0.205 * slim, 0.2, 0.22, H),
        ((0, py - 0.02, pz + 0.2), 0.2 * slim, 0.19, 0.22, H),
        ((0, py - 0.13, pz + 0.42), 0.15 * slim, 0.14, 0.17, H),
        ((0, py - 0.22, pz + 0.58), 0.15 * slim, 0.14, 0.15, H),
        ((0, py - 0.27, pz + 0.66), 0.09 * slim, 0.09, 0.1, H),
    ], lambda i, up: nose if i >= 3 else face, n=12)

    def sides(side):
        w = 0.2 * slim
        s.box((w, py + 0.06, pz + 0.17), (0.035, 0.085, 0.075), 'eye', H)
        s.box((0.075, py - 0.21, pz + 0.665), (0.035, 0.04, 0.03), 'hoof', H)
        s.blade((0.1 * slim, py + 0.2, pz - 0.02), (0.15 * slim, py + 0.42, pz - 0.03), 0.12, 0.07,
                face if kind != 'dread' else 'hide', H, (1, 0, 0))
        if kind == 'stag':
            a = [(0.08, py + 0.22, pz + 0.0), (0.24, py + 0.5, pz - 0.1), (0.4, py + 0.78, pz - 0.08),
                 (0.42, py + 1.08, pz + 0.04)]
            s.horn(a, 0.05, 'horn', H, n=6, tip=0.012)
            for p, q in ((a[1], (0.14, py + 0.74, pz + 0.12)), (a[2], (0.62, py + 0.94, pz - 0.06)),
                         (a[2], (0.28, py + 1.02, pz + 0.1))):
                m = (np.array(p) + np.array(q)) / 2 + np.array([0.02, 0.0, 0.03])
                s.horn([p, tuple(m), q], 0.036, 'horn', H, n=5, tip=0.01)
        if kind == 'dread':
            s.horn([(0.13, py + 0.18, pz - 0.02), (0.24, py + 0.34, pz - 0.14), (0.26, py + 0.54, pz - 0.2)],
                   0.055, 'horn', H, n=6, tip=0.01)
    s.mirrored(sides)

    # Mane: overlapping locks down the crest, plus a forelock.
    if kind == 'stag':
        return
    for i in range(7):
        t = i / 6
        c = np.array([0, y + 0.52 + t * (py - y - 0.36), 0.2 + t * (pz - 0.38)])
        out = np.array([0, 0.05 + 0.05 * t, -0.22 + 0.04 * t])
        w = {'m_neck': 1} if t < 0.85 else H
        for x in (-0.05, 0.05):
            s.blade(c + np.array([x, 0, 0.06]), c + out + np.array([x * 2.4, -0.12 * (1 - t), 0]), 0.24, 0.13, 'mane', w, (0, 0.8, 0.6))
    s.blade((0, py + 0.2, pz + 0.02), (0.03, py + 0.05, pz + 0.3), 0.18, 0.08, 'mane', H, (1, 0, 0))


def boar_head(s, y):
    N, H = {'m_neck': 1}, {'m_head': 1}
    py, pz = 1.12, 0.84
    s.loft([
        ((0, y + 0.14, 0.45), 0.42, 0.42, 0.34, {'m_body': 1}),
        ((0, y + 0.12, 0.7), 0.4, 0.4, 0.34, {'m_neck': 0.6, 'm_body': 0.4}),
        ((0, y + 0.06, 0.92), 0.36, 0.34, 0.31, {'m_neck': 0.3, 'm_head': 0.7}),
        ((0, y - 0.04, 1.12), 0.28, 0.24, 0.25, H),
        ((0, y - 0.12, 1.3), 0.19, 0.16, 0.18, H),
        ((0, y - 0.15, 1.46), 0.165, 0.14, 0.15, H),
    ], 'hide', n=12)
    s.loft([((0, y - 0.15, 1.44), 0.175, 0.15, 0.155, H), ((0, y - 0.16, 1.54), 0.16, 0.135, 0.14, H)],
           'belly', n=10)

    def sides(side):
        s.box((0.07, y - 0.14, 1.575), (0.05, 0.07, 0.04), 'hoof', H)
        s.box((0.27, y + 0.08, 1.12), (0.04, 0.07, 0.08), 'eye', H)
        s.blade((0.24, y + 0.3, 0.9), (0.44, y + 0.5, 0.92), 0.22, 0.08, 'hide', H, (0, 0.3, 1))
        s.horn([(0.16, y - 0.24, 1.34), (0.3, y - 0.22, 1.46), (0.34, y - 0.02, 1.56), (0.29, y + 0.14, 1.56)],
               0.06, 'horn', H, n=6, tip=0.01)
        s.horn([(0.16, y - 0.28, 1.2), (0.27, y - 0.26, 1.28), (0.3, y - 0.12, 1.34)], 0.045, 'horn', H, n=5, tip=0.01)
    s.mirrored(sides)
    for i in range(9):
        t = i / 8
        z = 0.98 - t * 1.6
        h = 0.3 * np.sin(np.pi * (0.25 + 0.65 * (1 - t))) + 0.06
        w = {'m_neck': 0.7, 'm_body': 0.3} if t < 0.25 else {'m_body': 1}
        top = y + (0.42 if 0.05 < t < 0.55 else 0.34)
        s.blade((0, top, z), (0, top + h, z - 0.16), 0.26, 0.12, 'mane', w, (0, 0, 1))


def cloth(s, kind, y, g):
    """A caparison in the kingdom's colour, a saddle, and trim."""
    B = {'m_body': 1}
    n = 13
    front, back, drop = {'horse': (0.6, -0.72, 0.5), 'stag': (0.36, -0.5, 0.16),
                         'boar': (0.3, -0.5, 0.22), 'dread': (0.5, -0.7, 0.42)}[kind]
    rows, hem = [], []
    zs = np.linspace(back, front, 8)
    for i, z in enumerate(zs):
        # Follow the barrel, then hang straight down with a cut or scalloped hem.
        bulge = 0.41 * g + 0.045
        top = 0.40 + (0.12 if kind == 'boar' and z > 0.1 else 0.0) - 0.05 * abs(z)
        ragged = kind == 'dread'
        edge = drop * ((0.72 + 0.28 * (i % 2)) if ragged else 1.0)
        row, low = [], []
        for k in range(n):
            a = np.pi * k / (n - 1)
            x, h = np.cos(a), np.sin(a)
            r = (abs(x) ** 2.4 + abs(h) ** 2.4) ** (-1 / 2.4)
            px, py = x * r * bulge, y + 0.05 + h * r * top
            if k in (0, n - 1):
                py = y + 0.05 - edge
                px *= 1.06
            elif k in (1, n - 2):
                py = y + 0.05 - edge * 0.25
                px = np.sign(x) * bulge * 1.03
            row.append(((px, py, z), B, 0.15 + 0.7 * (1 - h)))
        rows.append(row)
    s.sheet(rows, 'team')
    # Hem.
    for side in (0, n - 1):
        strip = []
        for row in rows:
            (x, py, z), w, _ = row[side]
            strip.append([((x * 1.02, py + 0.09, z), w, 0.2), ((x * 1.03, py - 0.015, z), w, 0.6)])
        s.sheet(strip, 'trim')
    # Saddle.
    top = y + 0.05 + 0.40 + (0.02 if kind != 'boar' else 0.08)
    s.loft([((0, top - 0.02, -0.38), 0.2, 0.17, 0.1, B), ((0, top - 0.02, -0.3), 0.24, 0.08, 0.1, B),
            ((0, top - 0.02, 0.08), 0.24, 0.06, 0.1, B), ((0, top - 0.02, 0.18), 0.17, 0.15, 0.1, B)],
           'saddle', n=10)


# ------------------------------------------------------------------- dragon

DRAGON_BONES = [
    ('d_root', None, (0, 0, 0)),
    ('d_body', 'd_root', (0, 1.05, -0.15)),
    ('d_chest', 'd_body', (0, 1.42, 0.3)),
    ('d_neck1', 'd_chest', (0, 1.82, 0.62)),
    ('d_neck2', 'd_neck1', (0, 2.24, 0.78)),
    ('d_head', 'd_neck2', (0, 2.66, 0.98)),
    ('d_jaw', 'd_head', (0, 2.58, 1.1)),
    ('d_tail1', 'd_body', (0, 0.82, -0.62)),
    ('d_tail2', 'd_tail1', (0, 0.52, -1.12)),
    ('d_tail3', 'd_tail2', (0, 0.34, -1.72)),
]
SHOULDER, ELBOW, WRIST = (0.34, 1.86, 0.12), (1.08, 2.42, -0.12), (1.86, 2.62, 0.16)
for _s, _x in (('L', 1), ('R', -1)):
    DRAGON_BONES += [
        (f'd_wing{_s}1', 'd_chest', (SHOULDER[0] * _x, *SHOULDER[1:])),
        (f'd_wing{_s}2', f'd_wing{_s}1', (ELBOW[0] * _x, *ELBOW[1:])),
        (f'd_wing{_s}3', f'd_wing{_s}2', (WRIST[0] * _x, *WRIST[1:])),
        (f'd_leg{_s}', 'd_body', (0.4 * _x, 0.92, -0.4)),
        (f'd_foot{_s}', f'd_leg{_s}', (0.5 * _x, 0.42, -0.42)),
        (f'd_arm{_s}', 'd_chest', (0.38 * _x, 1.28, 0.48)),
        (f'd_hand{_s}', f'd_arm{_s}', (0.5 * _x, 0.9, 0.62)),
    ]


def dragon():
    s = Shape()
    one = lambda b: {b: 1}
    mix = lambda a, b, t=0.5: {a: 1 - t, b: t}
    belly = lambda i, up: 'belly' if up < -0.6 else 'hide'

    # Tail to the base of the skull in one skin.
    spine = [
        ((0, 0.34, -2.35), 0.05, 0.05, 0.05, one('d_tail3')),
        ((0, 0.30, -2.05), 0.09, 0.09, 0.08, one('d_tail3')),
        ((0, 0.34, -1.72), 0.13, 0.13, 0.12, mix('d_tail2', 'd_tail3')),
        ((0, 0.42, -1.40), 0.18, 0.17, 0.16, one('d_tail2')),
        ((0, 0.54, -1.10), 0.23, 0.22, 0.20, mix('d_tail1', 'd_tail2')),
        ((0, 0.70, -0.84), 0.30, 0.28, 0.26, one('d_tail1')),
        ((0, 0.86, -0.58), 0.40, 0.37, 0.34, mix('d_body', 'd_tail1')),
        ((0, 0.98, -0.30), 0.50, 0.46, 0.42, one('d_body')),
        ((0, 1.10, -0.02), 0.54, 0.50, 0.46, one('d_body')),
        ((0, 1.28, 0.24), 0.53, 0.50, 0.47, mix('d_body', 'd_chest')),
        ((0, 1.50, 0.44), 0.46, 0.44, 0.44, one('d_chest')),
        ((0, 1.72, 0.58), 0.35, 0.34, 0.36, mix('d_chest', 'd_neck1')),
        ((0, 1.94, 0.68), 0.27, 0.27, 0.29, one('d_neck1')),
        ((0, 2.18, 0.76), 0.23, 0.23, 0.24, mix('d_neck1', 'd_neck2')),
        ((0, 2.40, 0.84), 0.21, 0.21, 0.22, one('d_neck2')),
        ((0, 2.60, 0.94), 0.20, 0.20, 0.21, mix('d_neck2', 'd_head')),
    ]
    s.loft(spine, belly, n=16, up=(0, 1, -0.4))
    # Belly plates: broad scales that overlap down the front.
    plates = [(-0.16, 0.40, 'd_body'), (0.04, 0.42, 'd_body'), (0.24, 0.42, 'd_body'), (0.42, 0.38, 'd_chest'),
              (0.58, 0.32, 'd_chest'), (0.70, 0.26, 'd_neck1'), (0.80, 0.21, 'd_neck1'), (0.90, 0.185, 'd_neck2'),
              (0.99, 0.165, 'd_neck2')]
    front = [(0, 0.545, -0.2), (0, 0.62, 0.08), (0, 0.83, 0.42), (0, 1.13, 0.74), (0, 1.42, 0.94),
             (0, 1.70, 1.0), (0, 1.95, 1.0), (0, 2.18, 1.02), (0, 2.38, 1.06)]
    for (z, half, bone), c, nxt in zip(plates, front, front[1:] + [(0, 2.52, 1.12)]):
        c, nxt = np.array(c), np.array(nxt)
        d = (nxt - c) / np.linalg.norm(nxt - c)
        out = np.cross(d, (-1, 0, 0))
        row = lambda p, lift, sh: [((x * half, *(p + out * (lift - 0.13 * (x ** 2) * half * 2.4))[1:]), one(bone), sh)
                                   for x in (-0.86, -0.45, 0, 0.45, 0.86)]
        s.sheet([row(c - d * 0.02, 0.012, 0.75), row(c + d * np.linalg.norm(nxt - c) * 0.95, 0.055, 0.1)], 'plate', sides=(False,))

    # Spines from the skull to the tail.
    ridge = [((0, 2.80, 0.80), 0.16, 'd_neck2'), ((0, 2.60, 0.66), 0.2, 'd_neck2'), ((0, 2.36, 0.56), 0.24, 'd_neck1'),
             ((0, 2.10, 0.44), 0.26, 'd_neck1'), ((0, 1.88, 0.26), 0.28, 'd_chest'), ((0, 1.70, 0.02), 0.28, 'd_body'),
             ((0, 1.52, -0.24), 0.28, 'd_body'), ((0, 1.32, -0.50), 0.26, 'd_body'), ((0, 1.10, -0.76), 0.24, 'd_tail1'),
             ((0, 0.86, -1.02), 0.22, 'd_tail1'), ((0, 0.68, -1.30), 0.2, 'd_tail2'), ((0, 0.54, -1.58), 0.17, 'd_tail2'),
             ((0, 0.45, -1.84), 0.14, 'd_tail3')]
    pts = [np.array(r[0]) for r in ridge]
    for i, (p, h, bone) in enumerate(ridge):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        out = np.cross(d, (1, 0, 0))
        out = out if out[1] > 0 else -out
        s.blade(p - out * 0.07, p + out * h + d * h * 0.75, h * 1.15, 0.1, 'horn', one(bone), d)
    # Tail spade.
    T = one('d_tail3')
    s.sheet([[((0, 0.34, -2.28), T, 0.2), ((0, 0.36, -2.34), T, 0.2)],
             [((0.24, 0.40, -2.42), T, 0.5), ((-0.24, 0.40, -2.42), T, 0.5)],
             [((0.02, 0.44, -2.86), T, 0.9), ((-0.02, 0.44, -2.86), T, 0.9)]], 'horn')

    head(s)
    s.mirrored(lambda side: limbs(s, side))
    s.mirrored(lambda side: wing(s, side))
    return s


def head(s):
    H, J = {'d_head': 1}, {'d_jaw': 1}
    s.loft([
        ((0, 2.62, 0.80), 0.17, 0.17, 0.15, H),
        ((0, 2.74, 0.94), 0.27, 0.23, 0.2, H),
        ((0, 2.78, 1.12), 0.30, 0.23, 0.18, H),
        ((0, 2.74, 1.32), 0.25, 0.17, 0.14, H),
        ((0, 2.68, 1.52), 0.19, 0.13, 0.1, H),
        ((0, 2.65, 1.70), 0.18, 0.14, 0.09, H),
        ((0, 2.63, 1.80), 0.13, 0.1, 0.07, H),
    ], 'hide', n=12, power=2.8)
    s.loft([
        ((0, 2.56, 0.98), 0.2, 0.08, 0.12, J),
        ((0, 2.55, 1.2), 0.21, 0.06, 0.1, J),
        ((0, 2.53, 1.45), 0.16, 0.05, 0.08, J),
        ((0, 2.53, 1.7), 0.12, 0.05, 0.07, J),
    ], lambda i, up: 'mouth' if up > 0.6 else 'belly', n=10, power=2.8)

    def sides(side):
        # A bulging almond eye with a slit, under a low brow.
        s.loft([((0.19, 2.83, 1.17), 0.115, 0.085, 0.075, H), ((0.295, 2.83, 1.205), 0.11, 0.08, 0.07, H),
                ((0.325, 2.83, 1.215), 0.06, 0.045, 0.04, H)], 'eye', n=8)
        s.box((0.332, 2.832, 1.217), (0.02, 0.082, 0.036), 'grip', H, turn=turn_y(-0.12))
        # Brow, nostril, cheek frill, teeth.
        s.loft([((0.22, 2.99, 0.98), 0.05, 0.04, 0.04, H), ((0.28, 2.975, 1.14), 0.075, 0.045, 0.03, H),
                ((0.20, 2.85, 1.38), 0.025, 0.025, 0.02, H)], 'hide', n=6)
        s.box((0.09, 2.755, 1.74), (0.06, 0.045, 0.06), 'mouth', H)
        s.horn([(0.17, 2.90, 0.94), (0.27, 3.08, 0.72), (0.34, 3.18, 0.44), (0.36, 3.34, 0.2)], 0.095, 'horn', H, n=7, tip=0.012)
        s.horn([(0.25, 2.76, 0.92), (0.4, 2.82, 0.76), (0.48, 2.9, 0.58)], 0.06, 'horn', H, n=6, tip=0.01)
        s.horn([(0.24, 2.62, 0.96), (0.36, 2.6, 0.82), (0.43, 2.62, 0.68)], 0.045, 'horn', H, n=5, tip=0.01)
        for z, x in ((1.42, 0.185), (1.56, 0.165), (1.69, 0.14)):
            s.blade((x, 2.62, z), (x * 0.98, 2.5, z + 0.01), 0.07, 0.05, 'horn', H, (0, 0, 1))
    s.mirrored(sides)


def turn_y(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def limbs(s, side):
    leg, foot, arm, hand = ({f'd_{n}{side}': 1} for n in ('leg', 'foot', 'arm', 'hand'))
    both = lambda a, b: {**{k: 0.5 for k in a}, **{k: 0.5 for k in b}}
    s.loft([
        ((0.30, 1.02, -0.34), 0.2, 0.26, 0.26, leg), ((0.44, 0.88, -0.30), 0.23, 0.31, 0.31, leg),
        ((0.52, 0.64, -0.26), 0.19, 0.24, 0.24, leg), ((0.53, 0.42, -0.36), 0.12, 0.14, 0.14, both(leg, foot)),
        ((0.53, 0.22, -0.40), 0.1, 0.11, 0.11, foot), ((0.53, 0.10, -0.34), 0.12, 0.13, 0.13, foot),
    ], 'hide', n=10, up=(0, 0, 1))
    s.loft([((0.53, 0.09, -0.46), 0.1, 0.07, 0.08, foot), ((0.53, 0.09, -0.24), 0.15, 0.08, 0.09, foot),
            ((0.53, 0.07, -0.06), 0.13, 0.05, 0.07, foot)], 'hide', n=8)
    for x in (0.44, 0.53, 0.62):
        s.horn([(x, 0.08, -0.08), (x, 0.09, 0.04), (x, 0.01, 0.14)], 0.042, 'horn', foot, n=5, tip=0.008)
    s.loft([
        ((0.30, 1.36, 0.46), 0.14, 0.16, 0.16, arm), ((0.44, 1.2, 0.5), 0.13, 0.15, 0.15, arm),
        ((0.5, 0.96, 0.54), 0.09, 0.1, 0.1, both(arm, hand)), ((0.48, 0.82, 0.72), 0.075, 0.08, 0.08, hand),
        ((0.46, 0.76, 0.84), 0.09, 0.07, 0.07, hand),
    ], 'hide', n=8, up=(1, 0, 0))
    for x in (0.4, 0.47, 0.54):
        s.horn([(x, 0.76, 0.86), (x, 0.73, 0.96), (x, 0.65, 1.0)], 0.034, 'horn', hand, n=5, tip=0.006)


def wing(s, side):
    w1, w2, w3 = ({f'd_wing{side}{k}': 1} for k in (1, 2, 3))
    sh, el, wr = (np.array(p) for p in (SHOULDER, ELBOW, WRIST))
    s.loft([(sh - (0.1, 0.1, 0), 0.15, 0.14, 0.14, w1), (sh * 0.5 + el * 0.5, 0.115, 0.11, 0.11, w1),
            (el, 0.1, 0.1, 0.1, {**{k: 0.5 for k in w1}, **{k: 0.5 for k in w2}}),
            (el * 0.45 + wr * 0.55, 0.075, 0.075, 0.075, w2),
            (wr, 0.08, 0.08, 0.08, {**{k: 0.5 for k in w2}, **{k: 0.5 for k in w3}})], 'hide', n=8, up=(0, 0, 1))
    s.horn([wr, wr + (0.05, 0.2, 0.1), wr + (0.0, 0.32, 0.26)], 0.055, 'horn', w3, n=6, tip=0.01)
    # Fingers fan out from the wrist; the last strut is the flank itself.
    tips = [np.array(p) for p in ((3.12, 2.36, -0.18), (2.86, 1.86, -1.02), (2.12, 1.52, -1.52))]
    fingers = []
    for tip in tips:
        mid = (wr + tip) / 2 + np.array([0.06, 0.22, 0.02])
        q = [(1 - t) ** 2 * wr + 2 * t * (1 - t) * mid + t * t * tip for t in np.linspace(0, 1, 7)]
        s.horn(q, 0.052, 'hide', w3, n=6, tip=0.012)
        fingers.append([(p, w3) for p in q])
    inner = [el + (np.array([0.98, 1.36, -1.42]) - el) * t + np.array([0, 0.1 * np.sin(np.pi * t), 0])
             for t in np.linspace(0, 1, 7)]
    fingers.append([(p, w2) for p in inner])
    flank = [np.array(p) for p in np.linspace(sh + (-0.05, -0.05, -0.05), (0.36, 1.1, -0.72), 7)]
    fingers.append([(p, {'d_body': 1} if i > 3 else {'d_chest': 1}) for i, p in enumerate(flank)])

    def blend(a, b, t):
        out = {k: v * (1 - t) for k, v in a.items()}
        for k, v in b.items():
            out[k] = out.get(k, 0) + v * t
        return out

    for a, b in zip(fingers, fingers[1:]):
        rows = []
        # Between the elbow and the flank the root is the upper arm, not a point.
        for i in range(7):
            t = i / 6
            row = []
            for k in range(6):
                u = k / 5
                p = a[i][0] * (1 - u) + b[i][0] * u
                hub = a[0][0] * (1 - u) + b[0][0] * u
                sag = np.sin(np.pi * u)
                p = p + (hub - p) * 0.24 * sag * t * t      # scalloped trailing edge
                p = p - np.array([0, 0.12 * sag * t, 0])     # belly of the sail
                row.append((p, blend(a[i][1], b[i][1], u), 0.15 + 0.8 * t))
            rows.append(row)
        s.sheet(rows, 'membrane')


# ---------------------------------------------------------------- trimmings

def bow():
    """A recurve bow in the y-z plane: grip at the origin, arrow along +z."""
    s = Shape()
    W = {'x': 1}
    up = [(0, 0.0, 0.0), (0, 0.18, 0.03), (0, 0.42, -0.04), (0, 0.66, -0.2), (0, 0.80, -0.24), (0, 0.90, -0.17)]
    path = [(x, -y, z) for x, y, z in up[::-1]] + up[1:]
    size = [0.022, 0.03, 0.036, 0.044, 0.05, 0.052, 0.05, 0.044, 0.036, 0.03, 0.022]
    s.loft([(p, r, r * 1.3, r * 1.3, W) for p, r in zip(path, size)],
           lambda i, up_: 'grip' if i in (4, 5) else 'wood', n=6, up=(1, 0, 0), power=2)
    s.loft([((0, -0.88, -0.19), 0.01, 0.01, 0.01, W), ((0, 0, -0.34), 0.01, 0.01, 0.01, W),
            ((0, 0.88, -0.19), 0.01, 0.01, 0.01, W)], 'string', n=4, up=(1, 0, 0), power=2)
    s.loft([((0, 0, -0.34), 0.012, 0.012, 0.012, W), ((0, 0, 0.42), 0.012, 0.012, 0.012, W)], 'wood', n=5, power=2)
    s.horn([(0, 0, 0.40), (0, 0, 0.46), (0, 0, 0.58)], 0.045, 'metal', W, n=4, tip=0.004)
    return s


def ears():
    """Long elf ears, placed in the figure's rest pose."""
    s = Shape()
    H = {'head': 1}

    def one(side):
        s.loft([((0.40, 1.60, 0.02), 0.03, 0.09, 0.09, H), ((0.54, 1.68, -0.04), 0.035, 0.085, 0.08, H),
                ((0.72, 1.80, -0.12), 0.025, 0.05, 0.05, H), ((0.88, 1.93, -0.2), 0.008, 0.01, 0.01, H)],
               'skin', n=6, up=(0, 1, 0), power=2)
    s.mirrored(one)
    return s


def tusks():
    s = Shape()
    H = {'head': 1}
    s.mirrored(lambda side: s.horn([(0.13, 1.36, 0.42), (0.155, 1.42, 0.52), (0.15, 1.54, 0.55)], 0.045, 'horn', H,
                                   n=6, tip=0.01))
    return s
