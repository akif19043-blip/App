"""stage.py -- turns one shot of the story into a posed scene, frame by frame."""
import math
import random

import numpy as np
from mathutils import Vector

from . import core as C
from . import face, poses, props, rig, sets
from .core import ease, toon

FRAMING = {          # distance, height of the aim point above the feet, lens
    'burun': (1.25, None, 50), 'yakin': (2.0, None, 50), 'orta': (3.5, 1.22, 45), 'boy': (5.2, .98, 40),
    'genis': (9.0, 1.4, 32), 'epik': (17.0, 3.4, 26),
}


def _path(v):
    """A point or a list of points -> function of u."""
    if not isinstance(v[0], (list, tuple)):
        return lambda u: Vector(v)
    pts = [Vector(p) for p in v]

    def f(u):
        x = min(max(u, 0), 1) * (len(pts) - 1)
        i = min(int(x), len(pts) - 2)
        return pts[i].lerp(pts[i + 1], x - i)
    return f


class Stage:
    def __init__(self, story, shot, dur, env, size, samples, seed):
        """env: loudness of this shot's speech, sampled at 100 Hz, 0..1"""
        self.shot, self.dur, self.env, self.size = shot, dur, env, size
        over = dict(shot.get('isik_ayar', {}))
        self.sc = C.reset(shot.get('isik', 'gunduz'), size, samples, over)
        face.forget()
        rnd = random.Random(seed)
        world = shot.get('dunya', 'sehir')
        self.info = sets.SETS[world](rnd, shot.get('dunya_ayar', {})) or {}
        self.actors = {}
        for a in shot.get('oyuncular', []):
            spec = dict(story['kadro'][a['kim']])
            spec.update(a.get('gorunum', {}))
            self.actors[a.get('ad', a['kim'])] = (rig.Actor(spec), a, rnd.random() * 9)
        self.props = [(props.build(p, rnd), p) for p in shot.get('esyalar', [])]
        self.fx = [self._fx(e, rnd) for e in shot.get('efektler', [])]
        cam = C.bpy.data.cameras.new('cam')
        cam.clip_end = 900
        self.cam = C.bpy.data.objects.new('cam', cam)
        self.sc.collection.objects.link(self.cam)
        self.sc.camera = self.cam
        self.placed = False
        self.shake = [e for e in shot.get('efektler', []) if e['tip'] == 'sarsinti']

    # ------------------------------------------------------------- effects
    def _fx(self, e, rnd):
        k = e['tip']
        at = Vector(e.get('yer', (0, 0, 0)))
        s = e.get('guc', 1.0)
        t0 = e.get('t', 0.0) * self.dur
        if k == 'toz':
            m = toon(e.get('renk', '#e9e2f2'), shadow=False, wrap=.35)
            puffs = []
            for i in range(e.get('adet', 16)):
                a = rnd.uniform(0, 2 * math.pi)
                puffs.append((C.ball(1, at, m, 0, 14, 9), Vector((math.cos(a), math.sin(a) * .7, rnd.uniform(.05, .35))) * rnd.uniform(.9, 1.7) * s, rnd.uniform(.16, .36) * s, rnd.uniform(.7, 1.15)))

            def f(t):
                for o, v, r, life in puffs:
                    x = (t - t0) / life
                    if 0 <= x < 1:
                        g = 1 - (1 - x) ** 3
                        o.location = at + v * g
                        q = r * (.35 + 1.0 * g) * (1 - x ** 3)
                        o.scale = (q, q, q * .85)
                    o.hide_render = not 0 <= x < 1
            return f
        if k == 'sok':
            m = toon(e.get('renk', '#ffffff'), glow=1.5, alpha=.75)
            rot = (math.pi / 2, 0, 0) if e.get('dik') else (0, 0, 0)
            o = C.ring(1, .16, at + Vector((0, 0, .04)), m, 56, rot)
            o2 = C.ring(1, .05, at + Vector((0, 0, .06)), m, 56, rot)

            def f(t):
                x = (t - t0) / .5
                for q, z in ((o, 1), (o2, 1.35)):
                    q.hide_render = not 0 <= x < 1
                    r = max(.01, (1 - (1 - min(max(x, 0), 1)) ** 3) * 4.2 * s * z)
                    q.scale = (r, r, r)
            return f
        if k == 'moloz':
            m = [toon(c) for c in e.get('renkler', ['#8c8fa8', '#6e7190', '#a7a9bf'])]
            d = Vector(e.get('yon', (0, 0, 1)))
            bits = [(C.rock(rnd.uniform(.05, .2) * s, at, rnd.choice(m), i, .012),
                     Vector((rnd.uniform(-2.6, 2.6), rnd.uniform(-2.6, 2.6), rnd.uniform(1.5, 5.5))) * s ** .5 + d * rnd.uniform(1, 4), rnd.uniform(-9, 9)) for i in range(e.get('adet', 26))]

            def f(t):
                x = t - t0
                for o, v, w in bits:
                    o.hide_render = x < 0
                    p = at + v * x + Vector((0, 0, -4.9 * x * x))
                    o.location = (p.x, p.y, max(.05, p.z))
                    o.rotation_euler = (w * min(x, 1.2), w * .7 * min(x, 1.2), 0)
            return f
        if k == 'yuzen_tas':                 # pebbles lifting off the ground around a power-up
            m = toon(e.get('renk', '#8c8fa8'))
            bits = [(C.rock(rnd.uniform(.025, .085) * s, at, m, i, .012), rnd.uniform(-.25, 3.4), rnd.uniform(.7, 2.4), rnd.uniform(.25, .8), rnd.uniform(-2, 2)) for i in range(26)]

            def f(t):
                for o, a, r, v, w in bits:
                    x = max(0, t - t0)
                    o.location = at + Vector((math.cos(a + x * .3) * r, math.sin(a + x * .3) * r, .04 + min(2.6, v * x * x * .5 + v * x * .4)))
                    o.rotation_euler = (w * x, w * x, 0)
            return f
        if k == 'aura':
            col = e.get('renk', '#6ff0ff')
            m1, m2 = toon(col, glow=1.25, alpha=.42), toon('#eafffb', glow=1.2, alpha=.5)
            tongues = []
            for i in range(26):
                a = -.25 + 3.65 * i / 25       # behind and beside: never over the face
                inner = i % 2
                v = np.zeros((5 * 8, 3))
                o = C.obj('flame', C.loft([(0, 0, z) for z in (0, .25, .5, .75, 1)], [.12, .15, .12, .07, .005], (1, 0, 0), 8, (False, False)), C.loft_faces(5, 8), m2 if inner else m1)
                tongues.append((o, a, rnd.uniform(0, 1), .34 if inner else .46, rnd.uniform(.8, 1.3)))
            who = e.get('kim')

            def f(t):
                on = ease((t - t0) / .35) if t0 or e.get('t') else 1.0
                base = Vector(self.actors[who][0].root.matrix_world.translation) if who else at
                for o, a, ph, r, sp in tongues:
                    x = (t * 1.5 * sp + ph) % 1
                    rr = r * s * (1 - .45 * x)
                    o.location = base + Vector((math.cos(a) * rr * 1.25, math.sin(a) * rr + .12, (.02 + 1.75 * x) * s))
                    h = on * s * math.sin(math.pi * min(1, x * 1.05 + .06)) * .95
                    o.scale = (on * s * (1 - .6 * x), on * s * (1 - .6 * x), max(.001, h))
                    o.hide_render = on <= 0
            return f
        if k == 'simsek':
            m = toon(e.get('renk', '#c9f7ff'), glow=2.0)
            who = e.get('kim')
            bolts = [C.obj('bolt', np.zeros((9 * 5, 3)), C.loft_faces(9, 5), m, 0, False) for _ in range(e.get('adet', 5))]

            def f(t):
                q = random.Random(int(t * 12) * 77 + 5)
                on = t >= t0
                c = Vector(self.actors[who][0].chest_w) if who else at + Vector((0, 0, 1))
                for o in bolts:
                    o.hide_render = not on or q.random() < .35
                    a, b = q.uniform(0, 6.28), q.uniform(-.9, 1.1)
                    p = np.array(c + Vector((math.cos(a) * .3, math.sin(a) * .3, b * .4)))
                    pts = [p]
                    d = np.array([math.cos(a), math.sin(a), b * .8])
                    for _ in range(8):
                        pts.append(pts[-1] + d * .13 * s + np.array([q.uniform(-.1, .1) for _ in range(3)]) * s)
                    C.move(o, C.loft(pts, [.016 * s * (1 - i / 9) + .003 for i in range(9)], (.3, .2, 1), 5, (False, False)))
            return f
        if k == 'yagmur':
            m = toon('#cfe4ff', glow=.9, alpha=.55)
            drops = [(C.cyl(.009, .55, (0, 0, 0), m, 0, 4, rot=(0, .12, 0)), rnd.uniform(-7, 7), rnd.uniform(-3.5, 9), rnd.uniform(0, 1), rnd.uniform(10, 14)) for _ in range(150)]

            def f(t):
                for o, x, y, ph, v in drops:
                    o.location = (x, y, 8.5 - (t * v + ph * 9) % 9)
            return f
        if k == 'yol':                        # ground streaks/objects rushing by: sells speed
            m = toon(e.get('renk', '#ffffff'), glow=1.0, alpha=.6)
            bits = [(C.cyl(.02, rnd.uniform(1.5, 4), (0, 0, 0), m, 0, 5, rot=(0, math.pi / 2, 0)), rnd.uniform(-2, 9), rnd.uniform(.1, 4.5), rnd.random()) for _ in range(34)]

            def f(t):
                for o, y, z, ph in bits:
                    o.location = (14 - ((t * 22 * s + ph * 30) % 30), y, z)
            return f
        return lambda t: None                 # 2D effects are drawn in post.py

    # ------------------------------------------------------------- frame
    def level(self, t):
        if self.env is None or not len(self.env):
            return 0.0
        i = int(t * 100)
        return float(self.env[i]) if 0 <= i < len(self.env) else 0.0

    def apply(self, t):
        u = min(1.0, t / self.dur)
        if self.info.get('tick'):
            self.info['tick'](t)
        for name, (act, a, ph) in self.actors.items():
            self._actor(act, a, ph, t, u)
        for o, p in self.props:
            self._prop(o, p, t, u)
        for f in self.fx:
            f(t)
        self._camera(t, u)
        if not self.placed:                    # first frame: now that the camera exists, pose again
            self.placed = True
            return self.apply(t)
        for act, a, ph in self.actors.values():
            d = (self.cam.location - act.root.matrix_world.translation).length
            w = d * 36 / self.cam.data.lens
            if self.size[0] < self.size[1]:
                w *= self.size[0] / self.size[1]
            act.set_line(min(.034, max(.0045, w * .0033)) / act.scale)

    def _actor(self, act, a, ph, t, u):
        start = Vector((*a.get('yer', (0, 0)), 0)[:3]) if len(a.get('yer', (0, 0))) == 2 else Vector(a['yer'])
        loc, yaw, dist = start.copy(), a.get('yon', 0), 0
        if 'git' in a:
            end = Vector((*a['git'], start.z)) if len(a['git']) == 2 else Vector(a['git'])
            g0, g1 = a.get('git_t', (0, 1))
            f = min(1, max(0, (u - g0) / max(1e-6, g1 - g0)))
            if a.get('yumusak'):
                f = ease(f)
            loc = start.lerp(end, f)
            dist = (end - start).length * f
            if 'yon' not in a and (end - start).length > .01:
                d = end - start
                yaw = math.degrees(math.atan2(d.x, -d.y))
        # 'hareket' is one action or a list of [start 0..1, action, emotion?]
        seq = a.get('hareket', 'dur')
        if isinstance(seq, str):
            seq = [[0, seq]]
        i = max(k for k, s in enumerate(seq) if s[0] <= u + 1e-6 or k == 0)

        def pose_at(j):
            b, e = seq[j][0], (seq[j + 1][0] if j + 1 < len(seq) else 1.0)
            uu = min(1., max(0., (u - b) / max(1e-6, e - b)))
            return poses.ACTIONS[seq[j][1]](t - b * self.dur + (ph if len(seq) == 1 and seq[j][1] in ('dur', 'konus', 'anlat', 'suzul') else 0), uu, dist, a.get('ayar', {}))
        p = pose_at(i)
        since = (u - seq[i][0]) * self.dur
        if i and since < .22:
            p = poses.mix(pose_at(i - 1), p, ease(since / .22))
        emo = a.get('duygu', 'normal')
        if isinstance(emo, list):
            emo = [e for e in emo if e[0] <= u + 1e-6][-1][1]
        if 'bas' in a:                        # extra head turn: [pitch, roll, yaw]
            p = poses.add(p, head=tuple(a['bas']))
        turn = a.get('kameraya', .45)          # cheat the head towards the lens so faces read
        if turn:
            d = self.cam.location - loc
            want = (math.degrees(math.atan2(d.x, -d.y)) - yaw + 180) % 360 - 180
            if abs(want) < 125 and self.placed:
                p = poses.add(p, head=(0, 0, max(-62, min(62, want)) * turn))
        talk = 0
        if a.get('konusuyor'):
            talk = self.level(t) if self.level(t) > .1 else 0
            p = poses.add(p, head=(-3 * talk, 0, 0))
        b = (t + ph) % 3.4
        blink = max(0, 1 - abs(b - .1) / .09) if b < .2 else 0
        if emo in ('saskin', 'korku', 'guc'):
            blink = 0
        look = a.get('bakis', (0, 0))
        if isinstance(look[0], (list, tuple)):
            look = [q for q in look if q[0] <= u + 1e-6][-1][1:]
        mu = a.get('kas')
        if isinstance(mu, list):
            mu = C.lerp(mu[0], mu[1], ease(u))
        act.pose(p, loc, yaw, mu, emo, talk, blink, look, t, a.get('ruzgar', .3 + (.5 if 'git' in a else 0)))

    def _prop(self, o, p, t, u):
        a, b = p.get('bas', 0), p.get('son', 1.01)
        vis = a <= u <= b
        for c in o.children:
            c.hide_render = not vis
        w = p.get('hiz')
        rot = [math.radians(x) for x in p.get('donus', (0, 0, 0))]
        if w:
            rot = [r + math.radians(x) * t for r, x in zip(rot, w)]
        o.rotation_euler = rot
        if 'elde' in p:
            who, side = p['elde'].split('.')
            act = self.actors[who][0]
            if side == 'RL':                  # held between both hands
                o.location = (act.hand_w['L'] + act.hand_w['R']) / 2 + Vector(p.get('kay', (0, 0, 0)))
            else:
                o.location = act.hand_w[side] + Vector(p.get('kay', (0, 0, 0)))
            return
        loc = Vector(p.get('yer', (0, 0, 0)))
        if 'git' in p:
            g0, g1 = p.get('git_t', (0, 1))
            f = min(1, max(0, (u - g0) / max(1e-6, g1 - g0)))
            f = f * f if p.get('ivme') else (ease(f) if p.get('yumusak', True) else f)
            loc = loc.lerp(Vector(p['git']), f)
        if p.get('salin'):
            loc.z += math.sin(t * 1.7) * p['salin']
        if 'vurus' in p:                       # recoil from 'antrenman' punches (same hiz)
            v = p['vurus']
            k = (t * v.get('hiz', 2.4) - .4) % 1
            if t * v.get('hiz', 2.4) > .4:
                loc += Vector(v.get('yon', (.8, .6, 0))) * v.get('guc', .2) * math.sin(math.pi * k) * math.exp(-1.6 * k)
        o.location = loc

    def _camera(self, t, u):
        k = self.shot.get('kamera', {})
        cam = self.cam
        e = ease(u) if k.get('yumusak', True) else u
        if 'konum' in k:
            pos, aim, lens = _path(k['konum'])(e), _path(k.get('bak', (0, 0, 1)))(e), k.get('lens', 35)
        else:
            dist, up, lens = FRAMING[k.get('kadraj', 'boy')]
            who = k.get('hedef') or (next(iter(self.actors)) if self.actors else None)
            if isinstance(who, str):
                act = self.actors[who][0]
                a = self.actors[who][1]
                if k.get('takip', True) or t == 0:
                    root = act.root.matrix_world.translation.copy()
                else:
                    root = Vector((*a.get('yer', (0, 0)), 0)[:3])
                if up is None or k.get('basi_izle'):
                    aim = act.hc.copy()
                else:
                    aim = root + Vector((0, 0, up * act.scale))
            else:
                aim = Vector(who or (0, 0, 1.2))
            dist = k.get('uzaklik', dist)
            lens = k.get('lens', lens)
            az, el = k.get('az', 18), k.get('el', 6)
            mv, g = k.get('hareket', 'yaklas'), k.get('miktar', 1.0)
            c = e - .5
            if mv == 'yaklas':
                dist *= 1 + .16 * g * (.5 - e)
            elif mv == 'uzaklas':
                dist *= 1 - .22 * g * (.5 - e) * 1.2
            elif mv == 'don':
                az += 46 * g * c
            elif mv in ('sag', 'sol'):
                aim = aim + Vector(((1 if mv == 'sag' else -1) * dist * .22 * g * c, 0, 0))
            elif mv in ('yuksel', 'alcal'):
                el += (1 if mv == 'yuksel' else -1) * 22 * g * c
            elif mv == 'carp':                # crash zoom onto the target
                dist *= 1 + 1.3 * g * (1 - ease(u * 5))
            if self.size[0] < self.size[1]:
                dist *= 1.35                   # vertical video needs more room
            aim = aim + Vector(k.get('kay', (0, 0, 0)))
            a, b = math.radians(az), math.radians(el)
            pos = aim + Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))) * dist
            pos.z = max(.12, pos.z) if self.shot.get('dunya') != 'uzay' else pos.z
        h = k.get('el_kamerasi', .35)          # faint handheld drift keeps stills alive
        pos = pos + Vector((math.sin(t * 1.3), math.sin(t * 1.1 + 2), math.sin(t * 1.7 + 1))) * .012 * h * (pos - aim).length * .3
        for s in self.shake:
            x = t - s.get('t', 0) * self.dur
            L = s.get('sure', .5)
            if 0 <= x < L:
                m = s.get('guc', 1) * (1 - x / L) ** 1.5 * .02 * (pos - aim).length
                pos = pos + Vector((math.sin(x * 71), math.sin(x * 83 + 1), math.sin(x * 97 + 2))) * m
                aim = aim + Vector((math.sin(x * 61), 0, math.sin(x * 89))) * m
        cam.location = pos
        q = (aim - pos).to_track_quat('-Z', 'Y')
        roll = math.radians(k.get('yatik', 0))
        cam.rotation_euler = (q @ Vector((0, 0, 1)).rotation_difference(Vector((0, 0, 1)))).to_euler()
        if roll:
            cam.rotation_euler = (q.to_matrix() @ C.Matrix.Rotation(roll, 3, 'Z')).to_euler()
        cam.data.lens = lens
