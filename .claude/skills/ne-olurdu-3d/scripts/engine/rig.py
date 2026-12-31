"""rig.py -- procedural character: IK skeleton skinned with lofted tubes.

Body space: x = character's left, front = -Y, z = up, origin between the feet.
Poses use friendlier (out, fwd, up) triples; see poses.py.
"""
import math

import numpy as np
from mathutils import Euler, Matrix, Vector

from . import core as C
from . import face as F

HERO = dict(head='ball', skin='#fff1dc', hair='alev', hair_color='#ff6a2b', brow='#d9541e', iris='#0f5c66',
            top='#12a39c', top_style='uzun', trim='#ffffff', pants='#3b3350', shoes='#f4f1ff', scarf='#ff6a2b',
            muscle=.25, eye=1.3)
HUMAN = dict(head='insan', skin='#e8b48c', hair='kisa', hair_color='#3a2418', brow='#3a2418', iris='#4a2f1c',
             top='#5a6b8c', top_style='uzun', trim='#dfe6f5', pants='#2f3346', shoes='#20202c', scarf=None,
             muscle=.3, eye=1.12)
ALIEN = dict(head='uzayli', skin='#8fd6a8', hair=None, hair_color='#4c8f73', brow=None, iris='#101022',
             top='#5b3f9c', top_style='uzun', trim='#ffd35c', pants='#3f2c70', shoes='#2a1d4d', scarf=None,
             muscle=.05, eye=1.0)
BASES = {'kahraman': HERO, 'insan': HUMAN, 'uzayli': ALIEN}

UP, FORE, THIGH, SHIN = .275, .255, .41, .41
HEAD_R = .335


def v3(t, side=1):
    """(out, fwd, up) -> body space."""
    return np.array([t[0] * side, -t[1], t[2]], float)


def ik(a, t, l1, l2, pole):
    d = t - a
    n = np.linalg.norm(d) + 1e-9
    m = min(n, (l1 + l2) * .998)
    u = d / n
    x = (l1 * l1 - l2 * l2 + m * m) / (2 * m)
    h = math.sqrt(max(0, l1 * l1 - x * x))
    p = pole - u * pole.dot(u)
    k = np.linalg.norm(p)
    p = p / k if k > 1e-5 else np.array([0, -1., 0])
    return a + u * x + p * h, a + u * m


def rot(pitch=0, roll=0, yaw=0):
    """pitch + = lean forward, roll + = to the character's left, yaw + = turn to its left (degrees)."""
    return np.array(Euler((math.radians(pitch), math.radians(roll), math.radians(yaw)), 'XYZ').to_matrix())


class Actor:
    def __init__(self, spec, line=.017):
        base = dict(BASES[spec.get('base', 'kahraman')])
        base.update({k: v for k, v in spec.items() if v is not None or k in ('scarf', 'hair')})
        self.s = s = base
        self.line = line
        self.scale = s.get('scale', 1.0)
        self.root = C.bpy.data.objects.new('root', None)
        C.bpy.context.scene.collection.objects.link(self.root)
        self.parts = {}
        self.objs = []
        self.style = dict(kind=s['head'], iris=s['iris'], brow=s['brow'], skin=s['skin'], eye=s['eye'])
        self._materials()
        self._head()

    def _materials(self):
        s = self.s
        t = lambda c, **k: C.toon(c, rim=.9, wrap=.12, **k)
        self.m = dict(skin=t(s['skin'], gloss=.6 if s['head'] == 'ball' else 0), top=t(s['top']), trim=t(s['trim']), pants=t(s['pants']),
                      shoes=t(s['shoes']), sole=t('#2a2438'))
        if s['hair_color']:
            self.m['hair'] = t(s['hair_color'], gloss=.5)
        if s.get('scarf'):
            self.m['scarf'] = t(s['scarf'])

    def _keep(self, o, parent=None):
        o.parent = parent or self.root
        self.objs.append(o)
        return o

    # -- head: rigid, so it is built once and only transformed ----------------
    def _head(self):
        s, ln = self.s, self.line
        self.head = C.bpy.data.objects.new('head', None)
        C.bpy.context.scene.collection.objects.link(self.head)
        self.head.parent = self.root
        v, f = C.ball_geo(56, 36)
        kind = s['head']
        R = HEAD_R
        if kind == 'ball':
            v = v * R
        elif kind == 'insan':
            R = .27
            z = v[:, 2]
            w = np.where(z < 0, 1 - .30 * np.abs(z) ** 1.6, 1.0)
            v = np.stack([v[:, 0] * w * R * .84, v[:, 1] * w * R * .9, z * R * 1.12], 1)
        else:
            R = .33
            z = v[:, 2]
            w = np.where(z < 0, 1 - .55 * np.abs(z) ** 1.2, 1.0 + .06 * z)
            v = np.stack([v[:, 0] * w * R * .92, v[:, 1] * w * R * .86, z * R * 1.18], 1)
        self.R = R
        img = F.image('normal', 0, 0, (0, 0), self.style)
        self.face_r = R * (1.0 if kind == 'ball' else 1.02)
        self.face_mat = C.toon(s['skin'], rim=.9, gloss=.7 if kind == 'ball' else 0, face=(img, self.face_r), wrap=.58, shadow=False, soft=.32)
        o = C.obj('skull', v, f, self.face_mat, ln)
        self._keep(o, self.head)
        self.skull = o
        self._hair(kind, R)
        if kind == 'insan':
            for q in (-1, 1):
                self._keep(C.ball((.03, .045, .06), (q * R * .86, .01, -.01), self.m['skin'], ln, 14, 10), self.head)
            n = C.loft([(0, -R * .84, .03), (0, -R * .98, -.035), (0, -R * .88, -.06)], [.014, .032, .02], (1, 0, 0), 10)
            self._keep(C.obj('nose', n, C.loft_faces(len(n) // 10, 10), self.m['skin'], ln * .5), self.head)
        if s.get('beard'):
            self._cap(R, lambda x, y, z: (z < -.10 and y < .35 and not (abs(x) < .34 and z > -.50 and y < 0)) and z < .1, .03)
        if s.get('glasses'):
            for q in (-1, 1):
                r = C.loft([(q * .076 + .062 * math.cos(a), -R * .93, .008 + .055 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 21)], [.007] * 21, (0, 1, 0), 6)
                self._keep(C.obj('g', r, C.loft_faces(len(r) // 6, 6), C.toon('#1c1a2a')), self.head)
        if s.get('helmet'):
            self._keep(C.ball(R * 1.42, (0, 0, 0), C.toon('#bfe8ff', glow=.6, alpha=.13), 0), self.head)
            self._keep(C.ring(R * 1.0, .09, (0, 0, -R * 1.02), self.m['trim']), self.head)

    def _cap(self, R, keep, grow, zoff=0.0, mat='hair'):
        """Shell over the skull, kept where keep(x,y,z) on the unit sphere."""
        v, f = C.ball_geo(48, 32)
        ok = [keep(*p) for p in v]
        f = [q for q in f if all(ok[i] for i in q)]
        used = sorted({i for q in f for i in q})
        m = {a: b for b, a in enumerate(used)}
        z = v[:, 2]
        k = np.where(z < 0, 1 - .30 * np.abs(z) ** 1.6, 1.0)
        p = np.stack([v[:, 0] * k * (R * .84 + grow), v[:, 1] * k * (R * .9 + grow), z * (R * 1.12 + grow) + zoff], 1)
        o = C.obj('cap', p[used], [tuple(m[i] for i in q) for q in f], self.m[mat], self.line * .8)
        return self._keep(o, self.head)

    def _spike(self, pts, rad, mat='hair', flat=.6):
        r = np.stack([np.array(rad), np.array(rad) * flat], 1)
        v = C.loft(pts, r, (1, 0, 0), 12, cap=(True, False))
        self._keep(C.obj('spike', v, C.loft_faces(len(v) // 12, 12), self.m[mat], self.line), self.head)

    def _hair(self, kind, R):
        h = self.s.get('hair')
        if not h:
            if kind == 'uzayli':
                for q in (-1, 1):
                    self._spike(C.bez(np.array([q * .1, 0, R * 1.1]), np.array([q * .16, .02, R * 1.6]), np.array([q * .3, -.05, R * 1.75]), 8), [.022] * 8, 'skin', 1)
                    self._keep(C.ball(.045, (q * .3, -.05, R * 1.75), C.toon('#ffd35c', glow=1.3), self.line), self.head)
            return
        B = lambda a, b, c, n=9: C.bez(np.array(a, float), np.array(b, float), np.array(c, float), n)
        taper = lambda w, n=9: [w * (1 - (i / (n - 1)) ** 1.6) + .004 for i in range(n)]
        if h == 'alev':                 # swept flame: the hero's signature
            self._spike(B((-.02, 0, R * .9), (-.10, .02, R * 1.65), (.17, .04, R * 1.92)), taper(.092))
            self._spike(B((.08, .02, R * .88), (.14, .02, R * 1.35), (.30, .05, R * 1.42)), taper(.066))
            self._spike(B((-.11, .02, R * .86), (-.22, .02, R * 1.25), (-.12, .05, R * 1.52)), taper(.062))
        elif h == 'filiz':
            self._spike(B((0, 0, R * .95), (.0, 0, R * 1.2), (0, 0, R * 1.35)), [.016] * 9)
            self._spike(B((0, 0, R * 1.32), (.12, 0, R * 1.7), (.24, 0, R * 1.42)), [.01, .04, .06, .068, .062, .05, .034, .018, .004], flat=.3)
            self._spike(B((0, 0, R * 1.32), (-.12, 0, R * 1.6), (-.2, 0, R * 1.32)), [.01, .034, .05, .056, .052, .042, .03, .015, .004], flat=.3)
        elif h == 'diken':
            for a in range(-2, 3):
                self._spike(B((a * .075, 0, R * .82), (a * .13, .02, R * 1.2), (a * .17, .05, R * (1.62 - .07 * abs(a)))), taper(.07))
        elif h == 'kisa':
            self._cap(R, lambda x, y, z: z > (.42 if y < -.1 else -.25 + .3 * max(0, -y)), .022)
        elif h == 'uzun':
            self._cap(R, lambda x, y, z: z > (.45 if y < -.25 else -2), .035)
            for q in (-1, 1):
                self._spike(B((q * .19, .02, .1), (q * .27, .03, -.12), (q * .2, .02, -.36)), [.08, .09, .09, .085, .08, .07, .055, .035, .012])
        elif h == 'topuz':
            self._cap(R, lambda x, y, z: z > (.42 if y < -.2 else -.35), .024)
            self._keep(C.ball(.105, (0, .1, R * 1.32), self.m['hair'], self.line), self.head)
        elif h == 'dagin':
            self._cap(R, lambda x, y, z: z > (.4 if y < -.1 else -.4), .035)
            for i, a in enumerate((-.16, -.08, .0, .08, .16)):
                self._spike(B((a, -.14, R * .75), (a * 1.2, -.27, R * .9), (a * 1.3 + .04, -.27, R * .42)), taper(.055))
        elif h == 'kel':
            self._cap(R, lambda x, y, z: -.4 < z < .25 and y > -.05, .014)

    # -- soft parts: rebuilt from the skeleton each frame ---------------------
    def _part(self, name, verts, seg, mat, line=None):
        o = self.parts.get(name)
        if o is None or len(o.data.vertices) != len(verts):
            o = C.obj(name, verts, C.loft_faces(len(verts) // seg, seg), self.m[mat], self.line if line is None else line)
            self.parts[name] = self._keep(o)
        else:
            C.move(o, verts)

    def set_line(self, w):
        for o in self.objs:
            m = o.modifiers.get('ink')
            if m:
                m.thickness = w * o['line'] / self.line

    def pose(self, p, loc=(0, 0, 0), yaw=0, muscle=None, emo='normal', talk=0, blink=0, look=(0, 0), t=0, wind=.35):
        s = self.s
        mu = s['muscle'] if muscle is None else muscle
        k = self.scale
        self.root.matrix_world = Matrix.LocRotScale(Vector(loc), Euler((0, 0, math.radians(yaw))), Vector((k, k, k)))
        whole = rot(*p['body'])
        pel = np.array([p['pelvis'][0], -p['pelvis'][1], p['pelvis'][2]])
        W = lambda q: pel + whole @ (np.asarray(q) - pel)     # tumble the whole body about the pelvis
        chest_R = whole @ rot(*p['chest'])
        hips_R = whole @ rot(p['chest'][0] * .25, p['chest'][1] * .2, p['chest'][2] * .1)
        spine = .335
        mid = pel + (hips_R + chest_R) / 2 @ np.array([0, 0, spine * .5])
        chest = mid + chest_R @ np.array([0, 0, spine * .5])
        neck = chest + chest_R @ np.array([0, .005, .115])
        head_R = chest_R @ rot(*p['head'])
        ball = s['head'] == 'ball'
        hc = neck + chest_R @ np.array([0, 0, .035]) + head_R @ np.array([0, -.01, self.R * (.93 if ball else .98) + (.0 if ball else .03)])
        xs = chest_R[:, 0]

        # torso
        sh = .165 + .075 * mu
        w = np.array([[.128, .102], [.132, .104], [.122, .098], [.128 + .035 * mu, .1 + .015 * mu],
                      [.158 + .07 * mu, .116 + .045 * mu], [.160 + .075 * mu, .112 + .04 * mu], [.125 + .04 * mu, .09], [.062 + .022 * mu, .06]])
        base = pel + hips_R @ np.array([0, 0, -.045])
        pts = [base, pel + hips_R @ np.array([0, 0, .02]), mid - (mid - pel) * .35, mid + (chest - mid) * .25,
               chest - (chest - mid) * .35, chest + (neck - chest) * .05, chest + (neck - chest) * .55, neck - (neck - chest) * .06]
        self._part('torso', C.loft(pts, w, xs, 24), 24, 'top')
        hp = [pel + hips_R @ np.array([0, 0, z]) for z in (-.10, -.05, .0, .045)]
        self._part('hips', C.loft(hp, [[.125, .108], [.142, .114], [.142, .113], [.137, .109]], hips_R[:, 0], 24), 24, 'pants')
        self._part('belt', C.loft([pel + hips_R @ np.array([0, 0, z]) for z in (.036, .064)], [[.143, .114]] * 2, hips_R[:, 0], 24, (False, False)), 24, 'trim', self.line * .6)
        self._part('neck', C.loft([chest + (neck - chest) * .5, neck + chest_R @ np.array([0, 0, .07])], [.052 + .03 * mu] * 2, xs, 14), 14, 'skin')

        # arms
        st = s['top_style']
        for side, q in ((1, 'L'), (-1, 'R')):
            a = chest + chest_R @ np.array([side * sh, 0, .045 + p['shrug'] * .06])
            tgt = a + chest_R @ v3(p['hand' + q], side)
            el, hd = ik(a, tgt, UP, FORE, chest_R @ v3(p['elbow' + q], side))
            line = np.concatenate([[a], C.bez(a + (el - a) * .45, a + (el - a) * .62, a + (el - a) * .78, 3), C.bez(a + (el - a) * .86, el, el + (hd - el) * .18, 5),
                                   [el + (hd - el) * f for f in (.38, .62, .85, 1)]])
            m = mu
            r = np.array([.058 + .032 * m, .054 + .04 * m, .053 + .044 * m, .05 + .032 * m, .046 + .018 * m, .043 + .014 * m, .043 + .013 * m, .044 + .016 * m,
                          .045 + .022 * m, .046 + .028 * m, .042 + .019 * m, .035 + .008 * m, .031 + .004 * m])
            sd = chest_R @ np.array([0, -1., 0])
            self._part('arm' + q, C.loft(line, r * (1.16 if st == 'uzun' else 1), sd, 14), 14, 'top' if st == 'uzun' else 'skin')
            if st == 'kisa':
                self._part('slv' + q, C.loft(line[:4], r[:4] * [1.2, 1.24, 1.26, 1.32], sd, 14, (True, False)), 14, 'top')
            elif st == 'uzun':
                self._part('cuf' + q, C.loft([hd - (hd - el) * .12, hd], [r[-1] * 1.42] * 2, sd, 14, (False, False)), 14, 'trim', self.line * .7)
            self._hand(q, side, el, hd, p, chest_R)

        # legs
        for side, q in ((1, 'L'), (-1, 'R')):
            a = pel + hips_R @ np.array([side * .078, 0, -.06])
            foot = p['foot' + q]
            tgt = W(np.array([side * foot[0], -foot[1], foot[2] + .085]))
            kn, an = ik(a, tgt, THIGH, SHIN, whole @ v3(p['knee' + q], side))
            line = np.concatenate([[a, a + (kn - a) * .35], C.bez(a + (kn - a) * .8, kn, kn + (an - kn) * .2, 5), [kn + (an - kn) * f for f in (.4, .7, 1)]])
            m = mu
            r = np.array([.085 + .02 * m, .086 + .026 * m, .072 + .018 * m, .066 + .012 * m, .064 + .01 * m, .063 + .01 * m, .062 + .012 * m, .063 + .016 * m, .056 + .008 * m, .054])
            self._part('leg' + q, C.loft(line, r, hips_R[:, 0], 16), 16, 'pants')
            F_ = whole @ rot(-foot[3], 0, side * 10)
            f = lambda y, z: an + F_ @ np.array([0, y, z])
            self._part('shoe' + q, C.loft([f(.075, -.028), f(.03, -.018), f(-.04, -.03), f(-.11, -.042), f(-.155, -.048)],
                                          [[.05, .048], [.058, .062], [.06, .052], [.062, .04], [.052, .032]], F_[:, 0], 16), 16, 'shoes')
            self._part('sole' + q, C.loft([f(.082, -.074), f(-.02, -.074), f(-.165, -.076)], [[.052, .012], [.062, .013], [.054, .012]], F_[:, 0], 12), 12, 'sole', self.line * .6)

        if s.get('scarf'):
            self._scarf(neck, chest_R, t, wind)

        self.head.matrix_local = Matrix.LocRotScale(Vector(hc), Matrix(head_R.tolist()).to_quaternion(), Vector((1, 1, 1)))
        self.face_mat.node_tree.nodes['FACE'].image = F.image(emo, talk, blink, look, self.style)
        self.hc = Vector(loc) + Euler((0, 0, math.radians(yaw))).to_matrix() @ (Vector(hc) * k)
        self.chest_w = Vector(loc) + Euler((0, 0, math.radians(yaw))).to_matrix() @ (Vector(chest) * k)

    def _hand(self, q, side, el, hd, p, chest_R):
        kind = p['grip' + q]
        d = hd - el
        d /= np.linalg.norm(d) + 1e-9
        bend = p['wrist' + q]
        palm = chest_R @ v3(p['palm' + q], side)      # direction the palm faces
        palm = palm - d * palm.dot(d)
        nn = np.linalg.norm(palm)
        palm = palm / nn if nn > 1e-4 else chest_R @ np.array([-side * 1., 0, 0])
        a = math.radians(bend)
        d, palm = d * math.cos(a) + palm * math.sin(a), palm * math.cos(a) - d * math.sin(a)
        x = np.cross(d, palm) * side                  # towards the thumb
        z = 1.16
        at = lambda f, t, n: hd + z * (d * f + x * t + palm * n)
        fist = kind == 'yumruk'
        self._part('palm' + q, C.loft([at(-.005, 0, 0), at(.03, 0, 0), at(.075, 0, 0), at(.10, 0, 0)],
                                      np.array([[.028, .024], [.043, .026], [.05, .026], [.047, .022]]) * z * (1.12 if fist else 1), x, 14), 14, 'skin')
        for i, off in enumerate((.036, .013, -.011, -.034)):
            L = (.066, .076, .071, .055)[i]
            curl = {'yumruk': 1, 'acik': 0, 'gevsek': .42, 'isaret': 0 if i == 0 else 1, 'tut': .75}[kind]
            spread = off * (1.45 if kind == 'acik' else 1.08)
            c1 = curl * 1.75
            b = at(.09, off, 0)
            m = b + z * L * .55 * (d * math.cos(c1 * .8) + palm * math.sin(c1 * .8)) + x * (spread - off) * .5 * z
            e = m + z * L * .6 * (d * math.cos(c1 * 1.75) + palm * math.sin(c1 * 1.75)) + x * (spread - off) * z
            self._part(f'f{i}{q}', C.loft(C.bez(b, m, e, 5), np.array([.0145, .015, .0148, .0138, .0125]) * z, x, 8), 8, 'skin', self.line * .7)
        b = at(.025, .034, .004)
        if fist:
            m, e = at(.065, .07, .034), at(.092, .012, .06)
        elif kind in ('gevsek', 'tut', 'isaret'):
            m, e = at(.06, .066, .018), at(.105, .05, .045)
        else:
            m, e = at(.045, .075, .004), at(.09, .105, .012)
        self._part('th' + q, C.loft(C.bez(b, m, e, 5), np.array([.0185, .0185, .018, .0165, .0145]) * z, d, 8), 8, 'skin', self.line * .7)
        self.__dict__.setdefault('hand_w', {})[q] = self.root.matrix_world @ Vector(at(.07, 0, .03))

    def _scarf(self, neck, R, t, wind):
        a = np.linspace(0, 2 * math.pi, 19)
        pts = [neck + R @ np.array([.098 * math.cos(i), .088 * math.sin(i) , -.012 + .014 * math.sin(i)]) for i in a]
        self._part('scarf', C.loft(pts, [[.046, .034]] * 19, R[:, 2], 12, (False, False)), 12, 'scarf')
        for j, (x0, L) in enumerate(((.05, .46), (-.02, .38))):
            p0 = neck + R @ np.array([x0, .095, -.01])
            pts, w = [], []
            for i in range(10):
                f = i / 9
                sway = math.sin(t * 5.2 - f * 4.2 + j * 1.3) * f
                back = .05 + wind * L * f
                pts.append(p0 + np.array([.055 * sway * (1 + wind) + (x0 * .8) * f, back, -L * f * max(.12, 1 - wind) + .045 * sway * wind]))
                w.append([.046 + .014 * f, .0085])
            self._part(f'tail{j}', C.loft(pts, w, R[:, 0], 10), 10, 'scarf')
