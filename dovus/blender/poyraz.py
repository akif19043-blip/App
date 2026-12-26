"""Poyraz: rüzgâr. İnce ve çevik; kat kat uçuşan ceket, örme deri göğüslük, uzun atkı, sargılı baldır, topuz saç."""
import numpy as np
from mathutils.kdtree import KDTree

from armor import Frame, unit
from fighters import SIDES, lerp, rgb
from geometry import Piece, bump, smoothstep
from ornament import curl, scroll, tongue, _far
from person import Person


class Poyraz(Person):
    name, height, people = "poyraz", 1.79, "asian"
    targets = {
        "macrodetails/asian-male-young": 0.6, "macrodetails/caucasian-male-young": 0.4,
        "macrodetails/universal-male-young-maxmuscle-averageweight": 0.62,
        "macrodetails/universal-male-young-averagemuscle-minweight": 0.38,
        "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions": 0.8,
        "head/head-oval": 0.4, "chin/chin-triangle": 0.35, "nose/nose-scale-horiz-decr": 0.25,
    }
    skin_photo, skin_tint = "skin_young_asian_male.jpg", (0.97, 0.92, 0.88)
    eye_photo = "eyes_darkbrown.png"
    hair, hair_color, hair_gain = "rehmanpolanski_hair_bun_brown", rgb("29252B"), 0.95
    brows = "eyebrow002"
    rooted, locks, brow_gain, brow_light, lash_light = True, 60, 1.2, 1.0, 0.8
    hair_rough, hair_relief, hair_contrast, matte, carved = 0.60, 1.0, 2.2, 0.8, 0.6
    embers = True
    wrap_color, wrap_range = rgb("B9B69C"), (0.22, 1.22)
    teal, lime, navy = rgb("1B7F7B"), rgb("A9C24C"), rgb("26344A")
    dyes = ("teal", "lime")
    fingers = 1
    # Deri koyu kahve, demir yeşile çalan tunç; süsler solgun altındır.
    hide, hide_worn, char = rgb("4B3A2C"), rgb("A08462"), rgb("17120E")
    iron, iron_bright, iron_hot, brass = rgb("8E9C8C"), rgb("DDE7D2"), rgb("4E8F86"), rgb("C9B26A")
    glow = np.array([0.02, 0.86, 0.80])

    @property
    def beard_color(self):
        return rgb("29252B")

    def pieces(self):
        self.ground = self.body_piece()
        flesh = self.ground.surface()
        pants = self.trousers()
        jacket = self.jacket(pants)
        guard = self.chest_guard(jacket)
        jacket.drop_covered([guard], sink=0.012)
        scarf = self.scarf(flesh)
        shoes, shafts, belts, irons, *caps = self.boots(flesh, pants.surface(), self.shoes("shoes03", self.shoe_paint(cap=False, tone=1.0)), None, self.knee_guard, straps=(0.52, 0.90), top=0.40)
        skirts = self.skirts(pants, jacket)
        tops = [q[q[:, 2] > self.waist - 0.05] for q in (piece.points for piece in skirts)]
        sash = self.sash(self.waist + 0.010, 0.100, 0.010, np.vstack([jacket.points[np.abs(jacket.points[:, 0]) < 0.19], pants.points, *tops]), self.dyed("lime", gain=0.92), -0.50, weave="linen", fitted=True)
        belt, metal = self.belt(sash, 0.044, high=0.012, size=1.0, corner=0.0, sides=20, thick=0.012, studs=(60, 80))
        cuffs = self.cuffs([flesh], self.cuff_paint, start=0.42, end=0.86, rim=0.0075, body=0.0050, at=(0.52, 0.76))
        plates = [self.arm_guard(side, 150 if sign > 0 else 105, [cuffs[0].surface(), cuffs[1].surface()], self.arm_plate, 0.40, 0.86, wide=50, lift=0.005) for side, sign in SIDES]
        skin = self.skin([jacket, pants, shoes, shafts], always=lambda q: self.shin(q) > 0.44, keep=lambda q: self.in_sleeve(q) | (q[:, 2] > self.j.LeftArm[2] - 0.02) & (np.abs(q[:, 0]) < 0.12))
        return [(skin, 5200), (self.eyes(), 700), (self.teeth(), 420), (jacket, 3000), (pants, 1600), (shoes, 1400),
                *((piece, None) for piece in (shafts, belts, irons, *caps, guard, *scarf, sash, belt, metal, *cuffs, *plates, *skirts))]

    # --- Ten ---------------------------------------------------------------

    def paint_skin(self, p, opened, photo):
        """Şakağından yanağına savrulan rüzgâr boyası; ceketin içinde koyu içlik."""
        color, rough, height = super().paint_skin(p, opened, photo)
        eye = self.eye["l"]
        x, y = (p[:, 1] - eye[1] - 0.030) / 0.030, (p[:, 2] - eye[2] + 0.024) / 0.030
        near = (p[:, 0] > 0) & (np.hypot(x, y) < 1.4) & (np.hypot(p[:, 0] - eye[0], p[:, 2] - eye[2]) > 0.017)
        mark = np.full(len(p), -1.0)
        if near.any():
            mark[near] = -_far(self.breeze(), x[near], y[near])
        here = smoothstep(-0.03, 0.02, mark + 0.03 * self.noise(p, 160, 2))
        color, rough = lerp(color, rgb("5FA79A") * (1 + 0.15 * self.noise(p, 300))[:, None], 0.85 * here), rough + 0.10 * here
        low = self.j.Neck[2] + 0.010 + 0.30 * (p[:, 1] - self.j.Neck[1])
        t, _ = self.forearm(p)
        inner = smoothstep(low + 0.001, low - 0.001, p[:, 2]) * (np.abs(p[:, 0]) < 0.20) * (t < 0.0)
        return lerp(color, self.navy * 0.9, inner), rough + (0.88 - rough) * inner, height

    @staticmethod
    def breeze():
        """Yanaktaki işaret: geriye savrulan üç çizgi, birinin ucu kıvrılır."""
        return np.vstack([curl((0.10, 0.12), 0.30, 90, 1.1, 0.12), tongue((-0.55, 0.42), 0, 0.75, 0.10, 10), tongue((-0.60, -0.42), 5, 0.95, 0.12, -12)])

    # --- Kumaş -------------------------------------------------------------

    def trousers(self):
        waist, hip, knee, foot = self.waist, self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot

        def paint(p, flat):
            color, rough, height = self.cloth(p, self.navy * 1.25, 3, broad=0.10)
            line = lambda k: np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[k], knee[k], hip[k]])
            side, back = np.abs(p[:, 0]) - line(0), p[:, 1] - line(1)
            far = np.where(side > 0, np.abs(back - 0.008), 9)
            pattern = np.maximum(self.stripe(far - 0.020, 0.0026), self.stripe(far - 0.027, 0.0009))
            breeze = np.where(far < 0.018, 0.0022 - np.abs(far - 0.0085 - 0.0060 * np.sin(p[:, 2] * 2 * np.pi / 0.060)), -1)
            color, rough, height = self.embroidered(color, rough, height, np.maximum(pattern, breeze), self.lime * 0.95, p[:, 2])
            return color, rough, height, np.zeros(len(p))

        pants = self.wear("outfits", "male_worksuit01", None, keep=[0], loose=0.003)
        self.ankle_cut(pants.cut((0, 0, waist), (0, 0, 1)), 0.47)
        self.drape_trousers(self.billow(pants, waist, 0.47, 0.024, belly=0.05), bend=0.4)
        return self.hug(self.finished(pants, paint, weave="canvas"), 0.004, lambda q: smoothstep(0.18, 0.31, self.shin(q)) * (q[:, 2] < knee[2]))

    def jacket(self, pants):
        """Kruvaze ceket: geniş kollu, kenarı kalın bantlı, omzunda ve kolunda rüzgâr işlemeli."""
        waist, arm = self.waist, self.j.LeftArm
        jacket = self.wear("outfits", "mindfront_kimono", None, keep=[0], crush=0.6)
        jacket.drop_flap()
        jacket.inflate(lambda q: np.full(len(q), 0.004))
        self.wide_sleeves(jacket.cut((0, 0, waist - 0.03), (0, 0, -1)), 0.94, 0.62)
        neck = self.j.Neck[2] - 0.10
        self.drape(jacket, bend=0.15, pinned=lambda q, edge: edge & (q[:, 2] > neck) | (np.abs(q[:, 2] - waist) < 0.02))
        jacket.soften_weights(lambda q: (np.abs(q[:, 0]) > arm[0] * 0.7) & (np.abs(q[:, 0]) < arm[0] + 0.12) & (q[:, 2] < arm[2] - 0.05) & (q[:, 2] > waist + 0.10), 6)
        # Belin üstü bedene oturur ve gövdeyle döner; yoksa kolun altından kumaş dili sarkar.
        low = lambda q: smoothstep(waist + 0.22, waist + 0.08, q[:, 2]) * smoothstep(0.28, 0.23, np.abs(q[:, 0]))
        self.hug(jacket, 0.020, low)
        body = self.ground.surface()
        for v, amount in zip(jacket.bm.verts, low(jacket.points)):
            if amount > 0.5:
                near, _, index, _ = body.find_nearest(v.co)
                jacket.share(v, self.ground, near, index)
        jacket.soften_weights(lambda q: (q[:, 2] < waist + 0.24) & (np.abs(q[:, 0]) < 0.30), 8)
        hem = self.hem(jacket)

        def cloth(p, flat):
            color, rough, height = self.cloth(p, self.teal * 0.96, 1, broad=0.12)
            edge = hem(p)
            t, turned, _ = self.on_arm(p)
            # Kenarındaki kalın bant yeşildir; iki yanında dikiş, yanında ince çizgi.
            band = smoothstep(0.0265, 0.0255, edge)
            trim, dull, lumps = self.cloth(p, self.lime * 0.95, 6, broad=0.08)
            color, rough, height = lerp(color, trim, band), rough + (dull - rough) * band, height * (1 - band) + (lumps + 0.0018) * band
            color = color * (1 - 0.45 * bump(edge, 0.0268, 0.0018))[:, None]
            color, height = self.stitched(color, height, edge - 0.0215, p[:, 2] + 0.6 * p[:, 1], self.teal * 0.8)
            color, rough, height = self.embroidered(color, rough, height, self.stripe(edge - 0.0335, 0.0016), self.lime * 0.95, p[:, 2] + p[:, 0])
            # Omuzdan kola akan rüzgâr.
            a = (turned + 180) % 360 - 180
            swirl = np.where((t > 0.04) & (np.abs(a) < 80), np.minimum(scroll(a / 72, 0.25 + t * 1.25, 0.078, "gust"), edge - 0.042), -1)
            color, rough, height = self.embroidered(color, rough, height, swirl, self.lime * 0.95, t * 0.27 + a * 0.0006)
            return color, rough, height, np.zeros(len(p))

        self.finished(jacket, cloth, weave="linen")
        return jacket.rim(0.010).tuck(pants)

    def hem(self, piece):
        """Parçanın açık kenarlarına uzaklığı (metre) veren işlev."""
        spots = []
        for edge in piece.bm.edges:
            if edge.is_boundary:
                a, b = (np.array(v.co) for v in edge.verts)
                count = max(2, int(np.linalg.norm(b - a) / 0.003))
                spots.extend(a + (b - a) * t for t in np.linspace(0, 1, count, endpoint=False))
        tree = KDTree(len(spots))
        for i, spot in enumerate(spots):
            tree.insert(spot.tolist(), i)
        tree.balance()

        def far(p):
            # Yakın noktalar birlikte sorulur.
            grid = np.round(p / 0.0012).astype(np.int64)
            _, first, where = np.unique(grid @ [1, 1 << 20, 1 << 40], return_index=True, return_inverse=True)
            return np.array([tree.find(q)[2] for q in p[first].tolist()])[where.ravel()]
        return far

    # --- Atkı --------------------------------------------------------------

    def scarf_paint(self, p, flow, across):
        """Kalın dokuma atkı. flow: kumaşın boyunca, across: enine yer (metre)."""
        color, rough, height = self.cloth(p, self.lime * 0.92, 5, weave=190, broad=0.10, rise=0.0004)
        rib = np.cos(across * 2 * np.pi / 0.0052)
        return color * (1 + 0.10 * rib)[:, None], rough, height + 0.0004 * rib

    def scarf(self, flesh):
        """Boynuna iki kat dolanmış atkı; iki ucu ensesinden geriye uçar."""
        neck = self.j.Neck
        frame = Frame([0, neck[1] - 0.004, neck[2]], (0, 0, 1), (0, -1, 0))
        angles = np.linspace(0, 2 * np.pi, 28, endpoint=False)
        around = frame.reach([flesh], [0.030], angles, 3)[0]
        profile = ((-0.022, 0.014), (-0.036, 0.034), (-0.032, 0.054), (-0.012, 0.062), (0.004, 0.056), (0.012, 0.046), (0.020, 0.052), (0.034, 0.050), (0.046, 0.036), (0.050, 0.018), (0.040, 0.004))
        rings = []
        for high, out in profile:
            # Önde göğse sarkar, arkada enseye yükselir; katlar çaprazdır.
            drop = -0.026 * np.cos(angles) * smoothstep(0.05, -0.03, high) - 0.012 * np.cos(angles) + 0.006 * np.sin(angles * 2 + high * 60)
            full = out * (1 + 0.16 * np.sin(angles * 3 + high * 45) + 0.35 * np.maximum(np.cos(angles), 0) * smoothstep(0.03, -0.02, high))
            rings.append(frame.origin + np.outer(np.cos(angles) * (around + full), frame.front) + np.outer(np.sin(angles) * (around + full), frame.side) + np.outer(high + drop, frame.way))

        def wound(p, flat):
            along, a, far = frame.measure(p)
            slant = along + 0.030 * np.cos(a) + 0.012 * np.sin(a * 2)
            color, rough, height = self.scarf_paint(p, a * 0.10, slant + (far - 0.10) * 0.6)
            crease = np.abs(self.noise(np.column_stack([np.cos(a) * 0.05, np.sin(a) * 0.05, slant * 2.6]), 24, 2))
            fold = smoothstep(0.22, 0.0, crease)
            return color * (1 - 0.22 * fold)[:, None], rough, height - 0.0020 * fold, np.zeros(len(p))

        roll = Piece(self.bones, self.hard(wound, glows=False))
        roll.add_strip(np.array(rings), self.bone_weights(Neck=0.45, Spine2=0.55))
        nape = np.array([0, neck[1] + 0.078, neck[2] + 0.010])
        return [roll, self.streamer("Scarf1", nape + [0.022, 0, 0.004], (0.16, 0.62, -0.62), 0.66, 0.050, 1), self.streamer("Scarf2", nape + [-0.026, 0.004, -0.006], (-0.20, 0.52, -0.78), 0.54, 0.046, 2)]

    def streamer(self, name, base, way, length, wide, seed):
        """Atkının ucu: iki yüzü boyalı uzun şerit, iki kemikle sallanır; ucunda püskül çizgileri."""
        way = unit(way)
        side = unit(np.cross(way, [0, 0, 1]))
        up = np.cross(side, way)
        middle = lambda t: base + way * length * t + up * 0.030 * np.sin(np.pi * t * 1.6 + seed)
        half = lambda t: wide * (0.55 + 0.45 * smoothstep(0, 0.25, t))
        steps, across = np.linspace(0, 1, 13), np.array([-1, -0.5, 0, 0.5, 1])
        rings = []
        for t in steps:
            ripple = 0.007 * smoothstep(0, 0.4, t) * np.cos(across * 3.2 + t * 7 + seed)
            line = middle(t) + np.outer(across * half(t), side) + np.outer(ripple, up)
            thick = 0.0025 * (1 if 0 < t < 1 else 0.2)
            rings.append(np.vstack([line + up * thick, (line - up * thick)[::-1]]))
        weights = np.repeat(self.swing_weights(name, middle, 0.5, steps, "Spine2")[:, None], len(across) * 2, axis=1)

        def paint(p, flat):
            t = np.clip((p - base) @ way / length, 0, 1)
            x = (p - base) @ side
            color, rough, height = self.scarf_paint(p, t * length, x)
            edge = half(t) - np.abs(x)
            low = (1 - t) * length
            stripes = np.maximum.reduce([self.stripe(low - 0.060, 0.0090), self.stripe(low - 0.082, 0.0030), self.stripe(low - 0.038, 0.0030)])
            here = smoothstep(-0.0004, 0.0004, stripes)
            color = lerp(color, self.teal * 1.05, here)
            swirl = np.where(t > 0.45, np.minimum(scroll(x / half(t), 0.9 - low / 0.105, 0.048, "gust"), np.minimum(edge - 0.007, low - 0.098)), -1)
            color, rough, height = self.embroidered(color, rough, height, swirl, self.teal * 1.05, t * length)
            fringe = smoothstep(0.026, 0.022, low) * smoothstep(0.1, 0.6, np.cos(x * 2 * np.pi / 0.0075))
            fold = np.cos(x / wide * 3.2 + t * 7 + seed)
            return color * (1 + 0.12 * fold - 0.55 * fringe)[:, None], rough, height - 0.001 * fringe, np.zeros(len(p))

        piece = Piece(self.bones, self.hard(paint, glows=False))
        piece.add_strip(np.array(rings), weights)
        return piece

    # --- Örme göğüslük -----------------------------------------------------

    def woven(self, p, u, v, wide=0.0205):
        """Çapraz örülmüş deri şeritler. u, v: yüzeydeki yer (metre). Renk, pürüz ve yükseklik."""
        a, b = (u + v) / wide * 0.7071, (u - v) / wide * 0.7071
        even = (np.floor(a) + np.floor(b)) % 2 == 0
        fa, fb = a % 1, b % 1
        across, along = np.where(even, fb, fa), np.where(even, fa, fb)
        strip = np.where(even, np.floor(b), np.floor(a) + 77)
        round_ = 1 - np.abs(2 * across - 1) ** 3
        arch = np.sin(np.pi * along)
        color, rough, lumps = self.hide_paint(p, (0.5 - np.abs(across - 0.5)) * wide, 0.0, seed=12, tone=1.35)
        tint = self.noise(np.column_stack([strip * 3.1, strip * 1.7, even * 5.0]) + 0.5)
        shade = (0.30 + 0.70 * arch ** 0.6) * (0.45 + 0.55 * smoothstep(0.0, 0.16, 0.5 - np.abs(across - 0.5)))
        color = color * (shade * (1 + 0.35 * tint) * np.where(even, 1.12, 0.92))[:, None]
        return color, rough - 0.08, 0.5 * lumps + 0.0026 * round_ * (0.35 + 0.65 * arch)

    def chest_guard(self, jacket):
        """Ceketin üstüne giyilen örme deri göğüslük; tunç kenarlı, ortasında ışıyan rüzgâr damgası."""
        arm, waist = self.j.LeftArm, self.waist
        frame = Frame([0, self.j.Spine2[1] - 0.01, 0], (0, 0, 1), (0, -1, 0))
        middle = arm[2] - 0.115

        def paint(p, edge, along, a):
            color, rough, height = self.woven(p, a * 0.145, along)
            brass, dull, dents = self.brass_paint(p, 14)
            r = np.hypot(p[:, 0], along - middle)
            disc = smoothstep(0.0415, 0.0405, r)
            rim = np.maximum(smoothstep(0.0072, 0.0062, edge), smoothstep(0.0012, 0.0004, np.abs(r - 0.0375) - 0.0036))
            groove = np.maximum(bump(edge, 0.0078, 0.0016), bump(r, 0.0428, 0.0018))
            iron, matte, bumps = self.iron_paint(p, None, 0.2, seed=15, bright=0.1)
            color, rough, height = lerp(color, iron * 0.55, disc), rough + (matte - rough) * disc, height * (1 - disc) + (bumps + 0.0022) * disc
            color, rough, height = lerp(color * (1 - 0.6 * groove)[:, None], brass, rim), rough + (dull - rough) * rim, height * (1 - rim) + (dents + 0.0030) * rim
            hot = smoothstep(-0.0004, 0.0006, np.where(r < 0.031, self.emblem(p[:, 0] / 0.030, (along - middle) / 0.030) * 0.030, -1))
            return lerp(color, self.glow, hot), rough + (0.4 - rough) * hot, height, np.maximum(disc, rim) * (1 - hot)

        low = lambda a: waist + 0.062 - 0.030 * np.exp(-(a / 0.35) ** 2) + 0.045 * (np.abs(a) / 1.0) ** 2
        high = lambda a: arm[2] - 0.020 - 0.022 * np.exp(-(a / 0.30) ** 2) - 0.050 * (np.abs(a) / 1.0) ** 3
        plate = self.lame(frame, low, high, 50, [jacket.surface()], 0.0110, paint, count=21, rows=7, thick=0.006, soft=3)
        return plate.hold_on(jacket).soften_weights(lambda q: np.ones(len(q), bool), times=4)

    # --- Tunç ve sargı -----------------------------------------------------

    @staticmethod
    def emblem(x, y):
        """Poyraz'ın damgası: birbirini kovalayan üç rüzgâr kıvrımı. Artı: içerisi. x, y: -1..1."""
        out = np.full(len(x), -1.0)
        for turn in range(3):
            a = 2 * np.pi * turn / 3
            u, v = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
            # Kıvrım: ortadan çıkan yay, ucu kendi içine döner.
            r, b = np.hypot(u, v - 0.50), np.arctan2(u, v - 0.50)
            k = np.clip((b + np.pi) / (2 * np.pi), 0, 1)
            out = np.maximum(out, 0.125 * (0.35 + 0.65 * k) - np.abs(r - 0.42 * (0.55 + 0.45 * k)))
        return out

    def knee_guard(self, p, edge, along, a, sign):
        color, rough, height = self.woven(p, a * 0.075, along, 0.017)
        brass, dull, dents = self.brass_paint(p, 16)
        rim, groove = smoothstep(0.0060, 0.0052, edge), bump(edge, 0.0066, 0.0014)
        return lerp(color * (1 - 0.6 * groove)[:, None], brass, rim), rough + (dull - rough) * rim, height * (1 - rim) + (dents + 0.002) * rim, rim

    def arm_plate(self, p, edge, along, a):
        pattern = np.minimum(scroll(a / np.radians(40), along / 0.090 + 0.35, 0.038, "gust"), edge - 0.0095)
        color, rough, height, metal = self.forged(p, edge, 61, 0.18, 0.0055, pattern, bright=0.10)
        return color, rough, height, metal

    def cuff_paint(self, p, flat):
        t, _ = self.forearm(p)
        color, rough, height = self.hide_paint(p, np.minimum(np.abs(t - 0.42), np.abs(t - 0.86)) * 0.21, 0.05, seed=5, tone=1.1)
        return color, rough, height, np.zeros(len(p))

    def shaft_paint(self, p, flat):
        """Baldıra çapraz dolanan bez sargı."""
        t = self.shin(p)
        side = np.abs(p[:, 0]) - (self.j.LeftLeg[0] + (self.j.LeftFoot[0] - self.j.LeftLeg[0]) * t)
        back = p[:, 1] - (self.j.LeftLeg[1] + (self.j.LeftFoot[1] - self.j.LeftLeg[1]) * t)
        turns = (p[:, 2] * 34 + 0.55 * np.cos(np.arctan2(back, side))) % 1
        color, rough, height = self._bandage(p, turns, np.ones(len(p)), np.zeros((len(p), 3)), np.zeros(len(p)), np.zeros(len(p)))
        return color, rough, height, np.zeros(len(p))

    # --- Ceketin kuyrukları ------------------------------------------------

    def skirts(self, pants, jacket):
        """Kat kat etek: arkada üst üste iki kuyruk rüzgârda uçar, yanlarda ve önde çapraz parçalar."""
        waist = self.waist
        middle = [0, self.ring_middle_at(pants, waist - 0.05), 0]
        around = lambda angle: Frame(middle, (0, 0, 1), (np.sin(np.radians(angle)), -np.cos(np.radians(angle)), 0))
        surface = pants.surface()
        out = []
        for name, angle, span, length, tongues, over, slant, gap, flare, tone in (
                ("Gale1", 180, 0.125, 0.70, 3, None, 0.10, 0.008, 0.09, 0.78), ("Gale2", 180, 0.120, 0.44, 2, None, -0.22, 0.022, 0.10, 0.96),
                ("Coat3", 96, 0.150, 0.46, 3, pants, 0.18, 0.013, 0.05, 0.86), ("Coat4", -96, 0.150, 0.46, 3, pants, -0.18, 0.013, 0.05, 0.86),
                ("Panel5", 22, 0.082, 0.48, 2, None, 0.26, 0.009, 0.05, 0.80), ("Panel6", -14, 0.082, 0.40, 2, None, -0.24, 0.020, 0.05, 0.96)):
            cloth = lambda p, x, t, edge, span=span, length=length, tone=tone, plain=over is not None: self.tail_cloth(p, x, t, edge, span, length, tone, plain)
            lining = lambda p, x, t, edge: (*self.cloth(p, self.navy * 0.85, 7), np.zeros(len(p)))
            out += self.banner(name, around(angle), span, waist - 0.018, length, [surface], cloth, lining, tongues, ragged=0.16, over=over, gap=gap, slant=slant, weave="linen", count=15 if over else 11, flare=flare)
        return out

    def tail_cloth(self, p, x, t, edge, span, length, tone, plain):
        """Kuyruğun kumaşı: kenarı yeşil bantlı, ucundan yukarı rüzgâr işlemesi."""
        color, rough, height = self.cloth(p, self.teal * tone, 1, broad=0.10)
        color = color * (1 + 0.14 * np.cos(x * 7.5) * smoothstep(0, 0.6, t))[:, None]
        side = (1 - np.abs(x)) * span * (1 + 0.2 * t)
        rim = np.minimum(side, edge + 0.003)
        band = smoothstep(0.0125, 0.0118, rim)
        trim, dull, lumps = self.cloth(p, self.lime * 0.95, 6, broad=0.08)
        color, rough, height = lerp(color, trim, band), rough + (dull - rough) * band, height * (1 - band) + (lumps + 0.0012) * band
        color = color * (1 - 0.40 * bump(rim, 0.0128, 0.0014))[:, None]
        size = span * 0.84
        swirl = np.minimum(scroll(x / 0.84, 0.96 - t * length / (size * 1.7), size, "gust"), rim - 0.021)
        swirl = np.where((t > 0.40) & (not plain), swirl, -1)
        color, rough, height = self.embroidered(color, rough, height, np.maximum(swirl, self.stripe(rim - 0.0170, 0.0010)), self.lime * 0.95, t * length + x * span * 0.6)
        return color, rough, height, np.zeros(len(p))
