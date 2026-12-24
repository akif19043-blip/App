"""İki özgün dövüşçünün tasarımı: vücut, kıyafet, saç ve boya.

Kor    : turuncu şalvarlı, geniş omuzlu, kısa saçlı ve sakallı.
Poyraz : turkuaz kuşaklı ceketli, ince ve atletik, saçı tepede toplu.
"""
from types import SimpleNamespace

import bmesh
import numpy as np

from geometry import Noise, Piece, bump, smoothstep

SKIN, EYE, TOP, PANTS, SASH, WRAP, SHOE, HAIR = range(8)
SIDES = (("Left", 1), ("Right", -1))

FINGERS = ("Index", "Middle", "Ring", "Pinky")


def rgb(hex_color):
    return np.array([int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def lerp(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def unit(v):
    return v / np.linalg.norm(v)


def rotation(axis, angle):
    x, y, z = axis
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


class Fighter:
    name = ""
    height = 1.8
    targets = {}

    def __init__(self, human):
        self.human = human
        points = human.shape(self.targets, self.height)
        joints = human.joints(points)
        self.noise = Noise(sum(map(ord, self.name)))
        weights, names = self._weights(human)
        self.palms = {}
        points = self._make_fists(points, joints, weights, names)

        # Parmaklar yumruk halinde sabitlenir: kemik sayısı yarıdan aza iner.
        self.bones = [n for n in names if not ("Hand" in n and not n.endswith("Hand"))]
        self.weights = np.zeros((len(points), len(self.bones)))
        for i, n in enumerate(names):
            target = n if n in self.bones else n[: n.index("Hand") + 4]
            self.weights[:, self.bones.index(target)] += weights[:, i]
        self.weights /= np.maximum(self.weights.sum(1, keepdims=True), 1e-9)

        self.points = points
        self.joints = {n: joints[n] for n in self.bones}
        self.j = SimpleNamespace(**{n.split(":")[1]: joints[n][0] for n in self.bones})
        self.eye = {s: points[self._verts(f"helper-{s}-eye")].mean(0) for s in "lr"}
        self.eye_radius = np.ptp(points[self._verts("helper-l-eye")][:, 0]) / 2
        self.top_z = points[: 13380, 2].max()

    def _verts(self, group):
        return sorted({v for f, _ in self.human.groups[group] for v in f})

    @staticmethod
    def _weights(human):
        names = list(human.rig)
        weights = np.zeros((len(human.verts), len(names)))
        for i, name in enumerate(names):
            for vertex, weight in human.weights.get(name, ()):
                weights[vertex, i] = weight
        return weights, names

    def _make_fists(self, points, joints, weights, names):
        out = points.copy()
        for side, _ in SIDES:
            def bone(finger, k):
                return f"mixamorig:{side}Hand{finger}{k}"

            wrist = joints[f"mixamorig:{side}Hand"][0]
            knuckles = {f: joints[bone(f, 1)][0] for f in FINGERS}
            palm = unit(np.cross(knuckles["Index"] - wrist, knuckles["Pinky"] - wrist))
            if palm @ (joints[bone("Thumb", 3)][1] - knuckles["Middle"]) < 0:
                palm = -palm
            self.palms[side] = palm
            across = unit(knuckles["Pinky"] - knuckles["Index"])
            forward = unit(knuckles["Middle"] - wrist)
            chains = {f: (78, 100, 62) for f in FINGERS} | {"Thumb": (
                # Başparmak bükülen parmakların önüne kapanır.
                forward * 0.75 + palm * 0.70 - across * 0.12,
                forward * 0.45 + palm * 0.45 + across * 0.70,
                forward * -0.05 + palm * 0.05 + across * 1.0)}
            for finger, angles in chains.items():
                matrix, offset = np.eye(3), np.zeros(3)
                for k, angle in enumerate(angles, 1):
                    head, tail, _ = joints[bone(finger, k)]
                    along = unit(tail - head)
                    if finger == "Thumb":
                        now, goal = matrix @ along, unit(angle)
                        swing = rotation(unit(np.cross(now, goal)), np.arccos(np.clip(now @ goal, -1, 1)))
                        turn = matrix.T @ swing @ matrix
                    else:
                        turn = rotation(unit(np.cross(along, palm)), np.radians(angle))
                    offset = matrix @ (head - turn @ head) + offset
                    matrix = matrix @ turn
                    w = weights[:, names.index(bone(finger, k))][:, None]
                    out += w * (points @ matrix.T + offset - points)
        return out

    # --- Bölge ölçüleri ---------------------------------------------------

    def shin(self, p):
        """Dizden (0) bileğe (1) konum."""
        out = np.zeros(len(p))
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "Leg"), getattr(self.j, side + "Foot")
            t = ((p - a) @ (b - a)) / ((b - a) @ (b - a))
            out = np.where(p[:, 0] * sign > 0, t, out)
        return out

    def forearm(self, p):
        """Dirsekten (0) bileğe (1) konum; eksene uzaklık ile birlikte."""
        t, r = np.full(len(p), -9.0), np.full(len(p), 9.0)
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "ForeArm"), getattr(self.j, side + "Hand")
            s = ((p - a) @ (b - a)) / ((b - a) @ (b - a))
            d = np.linalg.norm(p - (a + np.outer(s, b - a)), axis=1)
            mine = (p[:, 0] * sign > 0) & (d < 0.13)
            t, r = np.where(mine, s, t), np.where(mine, d, r)
        return t, r

    def piece(self, groups, region, keep=None, points=None):
        return Piece.from_human(self.human, self.points if points is None else points,
                                self.weights, groups, self.bones, region, keep)

    def bone_weights(self, **amounts):
        w = np.zeros(len(self.bones))
        for name, amount in amounts.items():
            w[self.bones.index("mixamorig:" + name)] = amount
        return w

    # --- Ortak parçalar ---------------------------------------------------

    def skin(self, hidden):
        """Kıyafetin altında kalan ten yüzeyleri hiç üretilmez."""
        body = Piece.from_human(self.human, self.points, self.weights, ["body"], self.bones, SKIN)
        drop = [f for f in body.bm.faces if hidden(np.array([v.co for v in f.verts])).all()]
        bmesh.ops.delete(body.bm, geom=drop, context="FACES")
        return body

    def eyes(self):
        return self.piece(["helper-l-eye", "helper-r-eye"], EYE)

    def pants(self, waist, ankle, loose):
        p = self.piece(["helper-tights"], PANTS)
        p.cut((0, 0, waist), (0, 0, 1))
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "Leg"), getattr(self.j, side + "Foot")
            p.cut(a + (b - a) * ankle, b - a, lambda c, s=sign: c.x * s > 0 and c.z < 0.45)
        p.smooth(4)
        crotch = self.j.LeftUpLeg[2] - 0.10

        def amount(q):
            shin = self.shin(q)
            leg = smoothstep(crotch + 0.12, crotch - 0.2, q[:, 2])
            billow = 0.35 + 0.65 * bump(shin, 0.35, 0.55)
            gather = 1 - smoothstep(ankle - 0.13, ankle - 0.02, shin)
            folds = 1 + 0.35 * self.noise(q * [1, 1, 0.35], 14, 2)
            return 0.012 + loose * leg * billow * gather * folds

        p.inflate(amount).subdivide()
        q = p.points
        # Bol paçalar birbirine geçmesin.
        low = q[:, 2] < crotch
        q[low, 0] = np.sign(q[low, 0]) * np.maximum(np.abs(q[low, 0]), 0.012)
        p.points = q
        folds = lambda q: 0.35 * loose * smoothstep(waist - 0.1, crotch - 0.1, q[:, 2]) * self.noise(
            q * [1, 1, 0.4], 26, 2) * (1 - smoothstep(ankle - 0.06, ankle, self.shin(q)))
        return p.inflate(folds).rim(0.012)

    def sash(self, z, tall, thick, garment, knot_side=0.35):
        """Belden dolanan kuşak: çevreyi giysiden ölçer, önde düğüm ve iki uç bırakır."""
        p = Piece(self.bones, SASH)
        around = 40
        angles = np.linspace(0, 2 * np.pi, around, endpoint=False)
        ring_points = garment[(np.abs(garment[:, 2] - z) < tall * 0.35) & (np.abs(garment[:, 0]) < 0.3)]
        center = np.array([0, ring_points[:, 1].mean()])
        radius = np.zeros(around)
        for i, a in enumerate(angles):
            d = np.array([np.cos(a), np.sin(a)])
            local = ring_points[:, :2] - center
            facing = (local @ d) / np.maximum(np.linalg.norm(local, axis=1), 1e-9)
            near = facing > 0.985
            radius[i] = (local[near] @ d).max() if near.any() else np.nan
        bad = np.isnan(radius)
        radius[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), radius[~bad])
        radius = (np.roll(radius, 1) + radius * 2 + np.roll(radius, -1)) / 4

        profile = [(-0.5, 0.2), (-0.46, 0.85), (-0.15, 1.05), (0.15, 0.95), (0.46, 0.8), (0.5, 0.2)]
        rings = []
        for h, out in profile:
            r = radius + thick * out
            tilt = 0.012 * np.sin(angles)
            rings.append(np.stack([center[0] + np.cos(angles) * r, center[1] + np.sin(angles) * r,
                                   z + h * tall + tilt], axis=1))
        weights = self.bone_weights(Hips=0.6, Spine=0.4)
        p.add_strip(rings, weights)

        # Düğüm ve sarkan uçlar, önde hafif yanda.
        a = -np.pi / 2 + knot_side
        k = int(round(a % (2 * np.pi) / (2 * np.pi) * around)) % around
        out = np.array([np.cos(a), np.sin(a), 0])
        side = np.array([-out[1], out[0], 0])
        base = np.array([*center, z]) + out * (radius[k] + thick)
        turn = np.linspace(0, 2 * np.pi, 8, endpoint=False)
        blob = [base + out * (0.004 + 0.022 * np.sin(v)) + (np.outer(np.cos(turn), side) * 0.034
                + np.outer(np.sin(turn), [0, 0, 1]) * tall * 0.5) * np.cos(v) for v in np.linspace(0, 1.45, 4)]
        p.add_strip(blob, self.bone_weights(Hips=1))
        leg = "Left" if knot_side > 0 else "Right"
        for shift, length, lean in ((-0.018, 0.30, -0.10), (0.022, 0.24, 0.16)):
            strip = []
            for t in np.linspace(0, 1, 6):
                middle = base + side * (shift + lean * t * length) - np.array([0, 0, length * t]) + out * (
                    0.012 + 0.03 * np.sin(t * 2.4))
                w, d = 0.027 + 0.008 * t, 0.004
                strip.append([middle - side * w + out * d, middle + side * w + out * d,
                              middle + side * w - out * d, middle - side * w - out * d])
            grade = [np.tile(self.bone_weights(Hips=1 - 0.5 * t, **{leg + "UpLeg": 0.5 * t}), (4, 1))
                     for t in np.linspace(0, 1, 6)]
            p.add_strip(strip, np.array(grade))
        return p

    def hairline(self, p):
        """Saç bölgesinin içinde artı değer (metre)."""
        eye_z = self.eye["l"][2]
        front, back = self.eye["l"][1] - 0.02, self.eye["l"][1] + 0.19
        depth = np.clip((p[:, 1] - front) / (back - front), 0, 1)
        line = np.interp(depth, [0, 0.2, 0.36, 0.44, 0.56, 0.64, 0.8, 1],
                         [0.060, 0.056, 0.034, 0.008, 0.012, -0.045, -0.07, -0.075])
        return p[:, 2] - (eye_z + line)

    def scalp(self):
        head = self.weights[:, self.bones.index("mixamorig:Head")] > 0.4
        middle = np.array([0, (self.eye["l"][1] + 0.085), 0])
        ears = np.abs(self.points[:, 0]) > self._head_width() * 1.02
        ears &= self.points[:, 2] < self.eye["l"][2] + 0.045
        keep = head & (self.hairline(self.points) > 0) & ~ears & (self.points[:, 1] > middle[1] - 0.09)
        return self.piece(["body"], HAIR, keep)

    def _head_width(self):
        near = np.abs(self.points[:13380, 2] - (self.eye["l"][2] + 0.06)) < 0.01
        return np.abs(self.points[:13380][near, 0]).max()

    def locks(self, cap, count, length, width, flow, lift, seed):
        """Kafanın yüzeyini izleyen, uca doğru incelen saç tutamları."""
        rng = np.random.default_rng(seed)
        surface = cap.surface()
        p = cap.points
        chosen, distance = [int(rng.integers(len(p)))], np.full(len(p), np.inf)
        while len(chosen) < min(count, len(p)):
            distance = np.minimum(distance, np.linalg.norm(p - p[chosen[-1]], axis=1))
            chosen.append(int(np.argmax(distance * rng.uniform(0.85, 1.15, len(p)))))
        out = Piece(self.bones, HAIR)
        weights = self.bone_weights(Head=1)
        steps = 4
        for i in chosen:
            size = length(p[i]) * rng.uniform(0.8, 1.2)
            w = width * rng.uniform(0.8, 1.25)
            jitter = rng.normal(0, 0.16, 3)
            rise = lift * rng.uniform(0.6, 1.3)
            point, rings = p[i].copy(), []
            for k in range(steps):
                t = k / (steps - 1)
                near, normal, _, _ = surface.find_nearest(point.tolist())
                near, normal = np.array(near), np.array(normal)
                along = unit(flow(near)) + jitter
                along = unit(along - normal * (along @ normal))
                side = np.cross(normal, along)
                # Dipte deriye yapışık, uca doğru hafif kalkık.
                center = near + normal * (0.001 + rise * size * t * t)
                thin = ((1 - t ** 2.2) * 0.95 + 0.05) * min(1, 0.55 + 1.5 * t)
                rings.append([center + side * w * thin, center + normal * w * 0.5 * thin,
                              center - side * w * thin, center - normal * w * 0.3 * thin])
                point = near + along * size / (steps - 1)
            out.add_strip(rings, weights, uv_origin=(rng.uniform(0, 0.7), 0), uv_scale=0.3)
        return out

    # --- Ortak boya -------------------------------------------------------

    skin_color = rgb("C68863")
    hair_color = rgb("1E1612")
    iris_color = rgb("4A2C18")
    beard = 0.0
    wrap_color = rgb("D9CDB4")
    wrap_range = (0.35, 1.35)

    def paint_skin(self, p, n, mask):
        """mask: MPFB'nin dudak, yüz, kulak, tırnak maskeleri."""
        color = np.tile(self.skin_color, (len(p), 1))
        blotch = self.noise(p, 9, 3)
        color *= (1 + 0.07 * blotch)[:, None]
        color *= (1 + 0.035 * self.noise(p, 160, 2))[:, None]
        rough = 0.56 + 0.06 * blotch
        height = 0.00012 * self.noise(p, 420, 2)

        red = np.array([1.06, 0.86, 0.82])
        eye_z, eye_y = self.eye["l"][2], self.eye["l"][1]
        head = p[:, 2] > self.j.Neck[2]
        ax = np.abs(p[:, 0])
        cheeks = bump(ax, 0.045, 0.022) * bump(p[:, 2], eye_z - 0.045, 0.022) * (n[:, 1] < -0.1)
        nose = bump(ax, 0, 0.016) * bump(p[:, 2], eye_z - 0.04, 0.018) * (p[:, 1] < eye_y - 0.012)
        flush = np.clip(0.6 * cheeks + 0.6 * nose, 0, 1) * head + 0.55 * mask["ears"]
        color = lerp(color, color * red, np.clip(flush, 0, 1))

        color = lerp(color, self.skin_color * np.array([0.80, 0.55, 0.52]), mask["lips"] * 0.85)
        rough = rough - 0.16 * mask["lips"]
        color = lerp(color, self.skin_color * np.array([1.1, 0.98, 0.95]),
                     np.clip(mask["fingernails"] + mask["toenails"], 0, 1) * 0.6)

        # Göz çevresi: kirpik dibi koyu, altı hafif gölgeli.
        for center in self.eye.values():
            d = p - center
            opening = np.sqrt((d[:, 0] / 1.28) ** 2 + (d[:, 2] / 0.62) ** 2)
            near = (d[:, 1] < 0.004) & (np.abs(d[:, 0]) < 0.03)
            lash = bump(opening, self.eye_radius * 0.92, 0.0022) * near
            color = lerp(color, rgb("1A100C"), 0.75 * lash * (0.55 + 0.45 * (d[:, 2] > 0)))
            socket = bump(opening, self.eye_radius * 1.5, 0.008) * near
            color = lerp(color, color * np.array([0.80, 0.72, 0.72]), 0.6 * socket)
            # Kaş: göz üstünde içten dışa incelen yay.
            outward = d[:, 0] * np.sign(center[0])
            t = np.clip((outward + 0.016) / 0.046, 0, 1)
            arch = 0.0185 + 0.0065 * np.sin(np.clip(t, 0, 1) * 2.5) - 0.004 * t
            thick = 0.0064 * (1 - 0.6 * t)
            hairs = 0.8 + 0.35 * self.noise(p * [1.0, 1, 0.35], 700)
            brow = np.exp(-((d[:, 2] - arch) / thick) ** 2) * (outward > -0.017) * (outward < 0.031)
            color = lerp(color, self.hair_color, np.clip(brow * hairs * 1.35, 0, 0.95) * (d[:, 1] < 0.02))

        # Kazınmış saç dibi ve sakal.
        ragged = self.hairline(p) - 0.009 + 0.006 * self.noise(p, 130, 2)
        scalp = smoothstep(-0.006, 0.005, ragged) * head * (1 - mask["ears"])
        color = lerp(color, self.hair_color, 0.8 * scalp * (ax < 0.09))
        if self.beard:
            low = self.j.Neck[2] + 0.030 + 0.42 * (p[:, 1] - eye_y)  # çene altı çizgisi arkaya yükselir
            jaw = smoothstep(eye_z - 0.050, eye_z - 0.068, p[:, 2]) * smoothstep(low - 0.008, low + 0.012, p[:, 2])
            side = bump(p[:, 1], eye_y + 0.062, 0.017) * smoothstep(eye_z + 0.02, eye_z, p[:, 2]) * (p[:, 2] > eye_z - 0.065) * (ax > 0.05)
            front = smoothstep(eye_y + 0.080, eye_y + 0.055, p[:, 1])
            soul = 1 - 0.9 * np.clip(mask["lips"] * 2, 0, 1)
            cheek = 1 - bump(ax, 0.034, 0.013) * bump(p[:, 2], eye_z - 0.058, 0.012) * 0.85
            amount = np.clip(jaw * front * cheek + side, 0, 1) * soul * head * (1 - mask["ears"])
            grain = np.clip(0.82 + 0.45 * self.noise(p * [1, 1, 0.5], 520, 2), 0, 1)
            color = lerp(color, self.hair_color, amount * grain * self.beard)
            height = height + 0.0006 * amount * self.noise(p * [1, 1, 0.4], 480)
            rough = rough + 0.2 * amount
        return self._paint_wraps(p, color, rough, height)

    def _paint_wraps(self, p, color, rough, height):
        """Ön kol ve ele sarılı bez bandaj."""
        t, _ = self.forearm(p)
        low, high = self.wrap_range
        edge = 0.012 * self.noise(p, 60)
        wrapped = smoothstep(low - 0.01, low + 0.01, t + edge) * (1 - smoothstep(high - 0.01, high + 0.01, t + edge))
        turns = (t * 7.5 + np.arctan2(p[:, 1], np.abs(p[:, 0])) * 0.45) % 1
        seam = smoothstep(0, 0.12, turns) * smoothstep(1, 0.93, turns)
        weave = self.noise(p, 900)
        cloth = self.wrap_color * (0.66 + 0.34 * seam + 0.05 * weave + 0.08 * self.noise(p, 30, 2))[:, None]
        color = lerp(color, cloth, wrapped)
        return color, rough * (1 - wrapped) + 0.92 * wrapped, height * (1 - wrapped) + wrapped * (
            0.0016 * turns * seam + 0.0001 * weave)

    def paint_eye(self, p, n):
        color = np.tile(rgb("E4DDD6"), (len(p), 1))
        for center in self.eye.values():
            d = p - center
            near = np.linalg.norm(d, axis=1) < self.eye_radius * 1.6
            angle = np.degrees(np.arctan2(np.hypot(d[:, 0], d[:, 2] + 0.0006), -d[:, 1]))
            iris = smoothstep(29, 26, angle)
            tone = self.iris_color * (0.75 + 0.6 * smoothstep(26, 13, angle))[:, None]
            tone = lerp(tone, rgb("0A0706"), np.clip(smoothstep(12.5, 10.5, angle) + 0.8 * smoothstep(23, 28, angle), 0, 1))
            color = np.where(near[:, None], lerp(color, tone, iris), color)
        return color, np.full(len(p), 0.12), np.zeros(len(p))

    def cloth(self, p, base, weave=0.00016, folds=0.0035, stretch=(1, 1, 0.4), scale=17):
        """Kumaş: iplik dokusu, kırışık ve hafif solma."""
        crease = self.noise(p * stretch + 0.03 * self.noise(p, 11)[:, None], scale, 3)
        ridge = 1 - np.abs(crease) * 2.2
        height = folds * np.clip(ridge, -0.6, 1) + weave * self.noise(p, 800)
        fade = 1 + 0.10 * np.clip(ridge, -1, 1) + 0.05 * self.noise(p, 7, 2) + 0.04 * self.noise(p, 700)
        return base * fade[:, None], np.full(len(p), 0.88), height


class Kor(Fighter):
    name = "kor"
    height = 1.80
    targets = {
        "macrodetails/caucasian-male-young": 0.65,
        "macrodetails/african-male-young": 0.35,
        "macrodetails/universal-male-young-maxmuscle-averageweight": 1.0,
        "macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions": 0.75,
        "head/head-square": 0.5,
        "chin/chin-width-incr": 0.4,
        "chin/chin-prominent-incr": 0.35,
        "nose/nose-hump-incr": 0.4,
        "neck/neck-scale-horiz-incr": 0.35,
    }
    skin_color = rgb("B87A54")
    hair_color = rgb("1A1310")
    beard = 0.93
    orange, gold, dark = rgb("C4481B"), rgb("E0A23A"), rgb("2A2526")

    def pieces(self):
        waist, hem, ankle = self.j.Hips[2] + 0.045, self.j.Hips[2] + 0.02, 0.90
        arm = {s: getattr(self.j, s + "Arm") for s, _ in SIDES}
        neck = self.j.Neck

        def cuts(p):
            p.cut((0, 0, hem), (0, 0, -1))
            for side, sign in SIDES:
                p.cut(arm[side] + np.array([-0.018 * sign, 0, 0.02]), (sign, 0, 0.42),
                      lambda c, s=sign: c.x * s > 0.04)
            p.cut(neck + np.array([0, -0.03, -0.045]), (0, -0.62, 0.78))
            return p

        top = cuts(self.piece(["body"], TOP, self.points[:, 2] < neck[2] + 0.05))
        top.smooth(1, 0.35)
        top.inflate(lambda q: 0.0065 + 0.006 * smoothstep(hem + 0.16, hem, q[:, 2])).rim(0.007)
        pants = self.pants(waist, ankle, 0.050)

        def hidden(q):
            z = q[:, 2]
            covered = (z < waist) & (self.shin(q) < ankle - 0.05) & (np.abs(q[:, 0]) < 0.36)  # eller hariç
            torso = (z >= waist - 0.05) & ((q - neck - [0, -0.03, -0.075]) @ [0, -0.62, 0.78] < 0)
            for side, sign in SIDES:
                torso &= (q - arm[side] - [-0.05 * sign, 0, 0.02]) @ [sign, 0, 0.42] < 0
            return covered | torso

        sash = self.sash(waist - 0.005, 0.10, 0.012, np.vstack([top.points, pants.points]))
        skin = self.skin(hidden)
        cap = self.scalp().inflate(lambda q: 0.0008 + 0.009 * smoothstep(0, 0.05, self.hairline(q)))

        def flow(q):
            return np.array([q[0] * 1.5, 1.0, 0.35 - 1.6 * smoothstep(0.02, 0.12, q[1])])

        def length(q):
            return 0.028 + 0.022 * smoothstep(self.top_z - 0.08, self.top_z, q[2])

        locks = self.locks(cap, 230, length, 0.0080, flow, 0.38, 3)
        return [(skin, 5200), (self.eyes(), 200), (top, 1700), (pants, 3000), (sash, None),
                (cap, 700), (locks, None)]

    def paint(self, region, p, n, mask):
        if region == SKIN:
            color, rough, height = self.paint_skin(p, n, mask)
            # Ayak bileğinde bandaj.
            t = self.shin(p)
            band = smoothstep(0.80, 0.82, t) * smoothstep(0.075, 0.095, p[:, 2] - 0.02 * (p[:, 1] < self.j.LeftFoot[1] - 0.04))
            turns = (p[:, 2] * 45) % 1
            seam = smoothstep(0, 0.15, turns) * smoothstep(1, 0.92, turns)
            color = lerp(color, self.wrap_color * (0.62 + 0.38 * seam)[:, None], band)
            return color, rough * (1 - band) + 0.92 * band, height + band * 0.0016 * turns * seam
        if region == EYE:
            return self.paint_eye(p, n)
        if region == TOP:
            color, rough, height = self.cloth(p, self.dark, folds=0.0016, stretch=(1, 1, 1.6), scale=13)
            arm = self.j.LeftArm
            edge = np.minimum(np.abs((np.abs(p[:, 0]) - arm[0] + 0.018) + (p[:, 2] - arm[2] - 0.02) * 0.42) / 1.08, 1)
            collar = np.abs((p - self.j.Neck - [0, -0.03, -0.045]) @ [0, -0.62, 0.78])
            trim = np.clip(smoothstep(0.016, 0.013, edge) * (np.abs(p[:, 0]) > 0.05) + smoothstep(0.018, 0.015, collar), 0, 1)
            return lerp(color, self.orange, trim), rough, height + trim * 0.0012
        if region == PANTS:
            color, rough, height = self.cloth(p, self.orange)
            hip, knee, foot = self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot
            axis_y = np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[1], knee[1], hip[1]])
            axis_x = np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[0], knee[0], hip[0]])
            outside = np.abs(p[:, 0]) > axis_x
            stripe = smoothstep(0.024, 0.021, np.abs(p[:, 1] - axis_y)) * outside
            piping = smoothstep(0.030, 0.028, np.abs(p[:, 1] - axis_y)) * outside
            color = lerp(color, self.gold * 0.95, piping)
            color = lerp(color, self.dark, stripe)
            cuff = smoothstep(0.775, 0.785, self.shin(p))
            color = lerp(color, self.dark * (0.9 + 0.25 * np.sin(p[:, 2] * 700))[:, None], cuff)
            return color, rough, height * (1 - 0.7 * cuff)
        if region == SASH:
            color, rough, height = self.cloth(p, self.gold * 0.92, folds=0.002, stretch=(0.4, 0.4, 2.2), scale=22)
            return color, rough, height


class Poyraz(Fighter):
    name = "poyraz"
    height = 1.79
    targets = {
        "macrodetails/asian-male-young": 0.6,
        "macrodetails/caucasian-male-young": 0.4,
        "macrodetails/universal-male-young-maxmuscle-averageweight": 0.62,
        "macrodetails/universal-male-young-averagemuscle-minweight": 0.38,
        "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions": 0.8,
        "head/head-oval": 0.4,
        "chin/chin-triangle": 0.35,
        "nose/nose-scale-horiz-decr": 0.25,
    }
    skin_color = rgb("CF9A74")
    hair_color = rgb("15131A")
    iris_color = rgb("3A2A20")
    wrap_color = rgb("23303C")
    wrap_range = (0.22, 0.98)
    teal, lime, navy = rgb("17807C"), rgb("B9D94B"), rgb("1D2836")

    def pieces(self):
        waist, hem, ankle = self.j.Hips[2] + 0.05, self.j.Hips[2] - 0.005, 0.90
        arm = {s: getattr(self.j, s + "Arm") for s, _ in SIDES}
        elbow = {s: getattr(self.j, s + "ForeArm") for s, _ in SIDES}
        neck = self.j.Neck

        jacket = self.piece(["helper-tights"], TOP).cut((0, 0, hem), (0, 0, -1))
        cap_sleeve = 0.42
        for side, sign in SIDES:
            along = elbow[side] - arm[side]
            jacket.cut(arm[side] + along * cap_sleeve, along, lambda c, s=sign: c.x * s > (0.16 if c.z > arm["Left"][2] - 0.11 else 0.25))
        # Yaka: önde V şeklinde açılır.
        jacket.cut(neck + np.array([0, 0.02, 0.028]), (0, 0.15, 1))
        for sign in (1, -1):
            jacket.cut(neck + np.array([0.052 * sign, -0.05, 0.02]), (-sign * 0.90, 0, 0.44),
                       lambda c, s=sign: c.y < neck[1] - 0.012 and c.x * s > 0 and c.z > neck[2] - 0.17)
        jacket.smooth(5)
        jacket.inflate(lambda q: 0.011 + 0.010 * smoothstep(waist + 0.22, waist + 0.06, q[:, 2])
                       + 0.012 * smoothstep(0.22, 0.29, np.abs(q[:, 0]))
                       + 0.003 * self.noise(q, 16, 2)).rim(0.012)

        skirt = self.piece(["helper-skirt"], TOP)
        skirt.cut((0, 0, waist - 0.24), (0, 0, -1)).cut((0, 0, waist - 0.02), (0, 0, 1))
        skirt.smooth(2)
        skirt.inflate(lambda q: 0.022 + 0.022 * smoothstep(waist, waist - 0.24, q[:, 2])
                      + 0.010 * np.sin(np.arctan2(q[:, 1], q[:, 0]) * 9) * smoothstep(waist - 0.03, waist - 0.24, q[:, 2]))
        self._skirt_weights(skirt, waist)
        skirt.rim(0.008)
        pants = self.pants(waist - 0.12, ankle, 0.034)
        shoes = self.shoes()

        def hidden(q):
            z = q[:, 2]
            covered = (z < waist) & (self.shin(q) < 1.6) & (np.abs(q[:, 0]) < 0.36)  # eller hariç
            torso = (z >= waist - 0.05) & (z < neck[2] - 0.005) & (np.abs(q[:, 0]) < 0.30)
            for side, _ in SIDES:
                along = unit(elbow[side] - arm[side])
                limit = np.linalg.norm(elbow[side] - arm[side]) * (cap_sleeve - 0.12)
                torso &= ((q - arm[side]) @ along < limit) | ((np.abs(q[:, 0]) < 0.215) & (z < arm[side][2] - 0.09))
            chest = (q[:, 1] < neck[1] + 0.01) & (np.abs(q[:, 0]) < 0.10) & (z > neck[2] - 0.20)
            return covered | (torso & ~chest)

        sash = self.sash(waist - 0.012, 0.085, 0.012, np.vstack([jacket.points, skirt.points]), -0.4)
        skin = self.skin(hidden)
        cap = self.scalp().inflate(lambda q: 0.0008 + 0.009 * smoothstep(0, 0.05, self.hairline(q)))
        self.knot = np.array([0, self.eye["l"][1] + 0.150, self.top_z + 0.004])

        def flow(q):
            return self.knot - q

        def length(q):
            return min(0.075, 0.35 * np.linalg.norm(self.knot - q) + 0.022)

        locks = self.locks(cap, 210, length, 0.0095, flow, 0.05, 5)
        self._bun(locks)
        return [(skin, 5000), (self.eyes(), 200), (jacket, 2300), (skirt, 900), (pants, 2400),
                (shoes, 1100), (sash, None), (cap, 700), (locks, None)]

    def _skirt_weights(self, skirt, waist):
        """Etek ucu bacakları yarı yarıya izler, beli kalçadan kopmaz."""
        layer = skirt.deform
        hips = self.bones.index("mixamorig:Hips")
        legs = [self.bones.index(f"mixamorig:{s}UpLeg") for s, _ in SIDES]
        for v in skirt.bm.verts:
            t = float(smoothstep(waist - 0.02, waist - 0.17, v.co.z)) * 0.94
            right = float(smoothstep(0.07, -0.07, v.co.x))
            v[layer].clear()
            v[layer][hips] = 1 - t
            v[layer][legs[0]] = t * (1 - right)
            v[layer][legs[1]] = t * right

    def shoes(self):
        p = self.piece(["helper-tights"], SHOE, self.points[:, 2] < 0.30)
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "Leg"), getattr(self.j, side + "Foot")
            p.cut(a + (b - a) * 0.84, a - b, lambda c, s=sign: c.x * s > 0)
        p.smooth(3)
        p.inflate(lambda q: 0.007 + 0.004 * smoothstep(0.05, 0.01, q[:, 2])).rim(0.006)
        q = p.points
        q[:, 2] = np.maximum(q[:, 2], 0.0)
        q[:, 2] = np.where(q[:, 2] < 0.012, 0, q[:, 2])
        p.points = q
        return p

    def _bun(self, out):
        """Tepede toplanmış saç ve arkaya düşen kısa kuyruk."""
        weights = self.bone_weights(Head=1)
        turn = np.linspace(0, 2 * np.pi, 10, endpoint=False)
        axis = unit(np.array([0, 0.62, 0.78]))
        side = np.array([1.0, 0, 0])
        third = np.cross(axis, side)
        ball = []
        for v in np.linspace(-1.45, 1.45, 7):
            r = 0.030 * np.cos(v) * (1 + 0.10 * np.sin(turn * 3 + v * 4))
            ball.append(self.knot + axis * (0.014 + 0.026 * np.sin(v)) + np.outer(np.cos(turn) * r, side)
                        + np.outer(np.sin(turn) * r, third))
        out.add_strip(ball, weights, uv_scale=0.3)
        rng = np.random.default_rng(9)
        for i in range(12):
            start = self.knot + axis * 0.030 + side * rng.uniform(-0.016, 0.016)
            drift = np.array([rng.uniform(-0.25, 0.25), 0.8, rng.uniform(-0.1, 0.35)])
            strip = []
            for t in (0, 0.35, 0.7, 1):
                c = start + drift * 0.10 * t + np.array([0, 0, -0.085 * t * t])
                w = 0.010 * (1 - t ** 1.7) + 0.0006
                strip.append([c + side * w, c + third * w * 0.6, c - side * w, c - third * w * 0.6])
            out.add_strip(strip, weights, uv_origin=(rng.uniform(0, 0.7), 0), uv_scale=0.3)

    def paint(self, region, p, n, mask):
        if region == SKIN:
            return self.paint_skin(p, n, mask)
        if region == EYE:
            return self.paint_eye(p, n)
        if region == TOP:
            color, rough, height = self.cloth(p, self.teal, folds=0.0028, stretch=(1, 1, 0.6), scale=13)
            neck = self.j.Neck
            front = p[:, 1] < neck[1] + 0.02
            # Çapraz kapanan yaka şeridi, kol ağzı ve etek ucu.
            v = np.abs((np.abs(p[:, 0]) - 0.052) * 0.90 - (p[:, 2] - neck[2] - 0.02) * 0.44)
            collar = smoothstep(0.034, 0.031, v) * front * (p[:, 2] > neck[2] - 0.16)
            cross = np.abs((p[:, 0] + 0.0) * 0.90 + (p[:, 2] - neck[2] + 0.115) * 0.44)
            wrap = smoothstep(0.019, 0.016, cross) * front * (p[:, 2] <= neck[2] - 0.10) * (p[:, 0] > -0.02)
            hem = smoothstep(self.j.Hips[2] - 0.158, self.j.Hips[2] - 0.166, p[:, 2])
            arm, elbow = self.j.LeftArm, self.j.LeftForeArm
            q = np.abs(p[:, 0:1]) * [[1, 0, 0]] + p * [[0, 1, 1]]
            sleeve = ((q - arm) @ (elbow - arm)) / ((elbow - arm) @ (elbow - arm))
            cuff = smoothstep(0.335, 0.345, sleeve) * (np.abs(p[:, 0]) > 0.2) * (p[:, 2] > elbow[2])
            trim = np.clip(collar + wrap + hem + cuff, 0, 1)
            color = lerp(color, self.lime * (0.92 + 0.1 * self.noise(p, 60))[:, None], trim)
            return color, rough, height * (1 - 0.6 * trim) + trim * 0.0014
        if region == PANTS:
            return self.cloth(p, self.navy)
        if region == SASH:
            return self.cloth(p, self.lime * 0.9, folds=0.002, stretch=(0.4, 0.4, 2.2), scale=22)
        if region == SHOE:
            color, rough, height = self.cloth(p, rgb("17181D"), folds=0.0006)
            sole = smoothstep(0.019, 0.016, p[:, 2])
            strap = smoothstep(0.35, 0.45, np.sin(p[:, 2] * 210)) * (p[:, 2] > 0.09)
            color = lerp(color, rgb("C9C4B6"), sole)
            return lerp(color, self.teal * 0.7, strap * 0.6), rough - 0.25 * (1 - sole), height + strap * 0.0012


ALL = (Kor, Poyraz)
