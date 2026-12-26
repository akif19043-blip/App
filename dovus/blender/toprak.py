"""Toprak: kaya. İri, yaşlı, kır sakallı demirci; kalın deri önlük, taş omuzluk, geniş kemer, uzun eldiven, ağır çizme."""
import numpy as np

from armor import Frame, unit
from fighters import SIDES, lerp, rgb
from geometry import Piece, bump, smoothstep
from ornament import bar, scroll
from person import Person


class Toprak(Person):
    name, height = "toprak", 1.92
    targets = {
        "macrodetails/caucasian-male-old": 0.45, "macrodetails/caucasian-male-young": 0.55,
        "macrodetails/universal-male-young-maxmuscle-maxweight": 0.55,
        "macrodetails/universal-male-young-maxmuscle-averageweight": 0.45,
        "macrodetails/proportions/male-young-maxmuscle-maxweight-idealproportions": 0.4,
        "head/head-rectangular": 0.5, "chin/chin-width-incr": 0.6, "nose/nose-scale-horiz-incr": 0.4,
        "neck/neck-scale-horiz-incr": 0.6,
    }
    skin_photo, skin_tint = "skin_old_caucasian_male.jpg", (0.90, 0.84, 0.80)
    eye_photo = "eyes_grey.png"
    hair, hair_color, hair_gain = "short04", rgb("8D8883"), 1.15
    beard, brows = 1.0, "eyebrow011"
    brawn, veins, matte = 1.0, 0.8, 0.95
    rooted, locks, brow_gain, brow_light, lash_light = True, 1, 1.2, 1.1, 0.5
    hair_rough, hair_relief, hair_contrast = 0.66, 1.0, 1.3
    embers = True
    earth, moss = rgb("8A5A33"), rgb("5F6B45")
    dyes = ("earth", "moss")
    # Deri koyu kahverengi, demir pas rengi, süsler eski tunçtur.
    hide, hide_worn, char = rgb("4E3524"), rgb("A07C54"), rgb("1A130D")
    iron, iron_bright, iron_hot, brass = rgb("6E665C"), rgb("CFC6B8"), rgb("7A573A"), rgb("AD8A4A")
    stone, glow = rgb("8F8779"), np.array([1.0, 0.56, 0.05])

    @property
    def beard_color(self):
        return rgb("8B857E")

    def pieces(self):
        self.ground = self.body_piece()
        flesh = self.ground.surface()
        overall = self.overall()
        shirt = self.shirt(overall)
        boots = self.boots(flesh, overall.surface(), self.shoes("shoes03", self.shoe_paint(tone=1.0)), self.shin_guard, self.knee_guard, straps=(0.50, 0.70, 0.88), top=0.38)
        straps = self.braces(shirt, overall)
        skirts = self.skirts(overall)
        tops = [q[q[:, 2] > self.waist - 0.06] for q in (piece.points for piece in skirts)]
        sash = self.sash(self.waist - 0.004, 0.120, 0.010, np.vstack([overall.points, *tops]), self.dyed("moss", gain=1.1), ends=False, weave="linen", fitted=True)
        belt, metal = self.belt(sash, 0.082, high=-0.002, size=1.30, corner=0.0, sides=8, squeeze=0.86, thick=0.011, studs=(40, 52, 64, 76, 88, 100, 112))
        cuffs = self.cuffs([flesh], self.cuff_paint, start=0.20, end=0.96, rim=0.0150, body=0.0085, strap=self.strap_paint(0.020), at=(0.36, 0.74))
        guards = [self.arm_guard(side, 150 if sign > 0 else 105, [cuffs[0].surface(), cuffs[1].surface()], self.arm_plate, 0.28, 0.90, wide=52) for side, sign in SIDES]
        skin = self.skin([overall, shirt, *boots[:2]], always=lambda q: self.shin(q) > 0.44, keep=lambda q: q[:, 2] > self.j.LeftArm[2] - 0.02)
        shirt.drop_covered([overall])
        return [(skin, 5000), (self.eyes(), 700), (self.teeth(), 420), (overall, 3400), (shirt, 1500), (sash, None), (belt, None), (metal, None),
                (boots[0], 1400), *((piece, None) for piece in (*boots[1:], *straps, *cuffs, *guards, *self.shoulders(shirt, overall), *skirts))]

    def lock_pieces(self):
        return self.beard_locks(super().lock_pieces(), 460, length=0.021, wide=0.012)

    def paint_skin(self, p, opened, photo):
        """Uzun demirci eldiveni; yüzünde ve kollarında is ile taş tozu."""
        color, rough, height = super().paint_skin(p, opened, photo)
        dusty = smoothstep(0.10, 0.60, self.noise(p + 4, 14, 3)) * (0.5 + 0.5 * self.noise(p, 90, 2))
        color = lerp(color, rgb("A8957C"), 0.30 * dusty)
        soot = smoothstep(0.35, 0.70, self.noise(p + 9, 17, 3)) * (np.abs(p[:, 0]) > 0.012)
        color = lerp(color, color * 0.45, 0.45 * soot)
        return self.gloved(color, rough + 0.12 * dusty, height, opened, 0.90, tone=1.25)

    # --- Kumaş ve deri -----------------------------------------------------

    def overall(self):
        """Tulum: belden yukarısı askılı kalın deri önlük, aşağısı çizmeye giren bol kumaş pantolon."""
        waist, hip, knee, foot = self.waist, self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot

        def paint(p, flat):
            color, rough, height = self.cloth(p, self.earth * 0.92, 1, weave=200, broad=0.20)
            line = lambda k: np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[k], knee[k], hip[k]])
            side, back = np.abs(p[:, 0]) - line(0), p[:, 1] - line(1)
            # Dizde ve yanda deri; kenarları kalın dikişli.
            cap = np.where(back < 0.01, np.maximum(np.abs(side) - 0.066, np.abs(p[:, 2] - knee[2] - 0.045) - 0.125), 9)
            seam = np.where(side > 0, np.abs(back - 0.008) - 0.016, 9)
            far = np.where(p[:, 2] < waist - 0.05, np.minimum(cap, seam), 9)
            # Belden yukarısı baştan sona deri.
            bib = smoothstep(waist - 0.01, waist, p[:, 2])
            hide, dull, lumps = self.hide_paint(p, np.where(bib > 0.5, 9, far), 0.12, seed=11, tone=1.30)
            middle = np.where(p[:, 1] < self.j.Spine2[1], np.abs(p[:, 0]), 9)
            mark = np.where(bib > 0.5, np.minimum(scroll(middle / 0.128, (p[:, 2] - waist) / 0.235 + 0.70, 0.120, "carve"), self.j.LeftArm[2] - 0.075 - p[:, 2]), -1)
            groove, inside = bump(mark, 0, 0.0017), smoothstep(0, 0.002, mark)
            hide = lerp(hide * (1 - 0.6 * groove)[:, None], self.hide_worn * 0.95, 0.42 * inside)
            lumps = lumps + 0.0020 * inside - 0.0012 * groove
            hide, lumps = self.stitched(hide, lumps, np.where(bib > 0.5, 9, far + 0.0075), np.where(cap < seam, p[:, 2] + side, p[:, 2]), self.hide_worn * 1.2)
            here = np.maximum(bib, smoothstep(0.0012, -0.0012, far))
            color = lerp(color * (1 - 0.45 * bump(far, 0.0015, 0.0022))[:, None], hide, here)
            height = height * (1 - here) + (lumps + 0.0020) * here
            # Paçaya doğru taş tozu.
            dust = smoothstep(0.80, 0.30, p[:, 2]) * np.clip(0.5 + 0.7 * self.noise(p, 11, 3), 0, 1)
            return lerp(color, rgb("A08B6E"), 0.40 * dust), rough + (dull - rough) * here, height, np.zeros(len(p))

        piece = self.wear("outfits", "male_worksuit01", None, keep=[0], loose=0.006)
        # Hazır askılar ince ve yamuktur; kesilir, yerine kalın kayış takılır.
        piece.cut((0, 0, self.bib), (0, 0, 1)).largest()
        self.ankle_cut(piece, 0.45)
        self.drape_trousers(self.billow(piece, waist, 0.45, 0.022, belly=0.01), bend=0.4)
        self.finished(piece, paint, weave="linen")
        self.hug(piece, 0.004, lambda q: smoothstep(0.14, 0.29, self.shin(q)) * (q[:, 2] < knee[2]))
        return piece.rim(0.011)

    @property
    def bib(self):
        """Önlüğün üst kenarı."""
        return self.j.LeftArm[2] - 0.100

    def braces(self, shirt, overall):
        """Önlüğü tutan kalın kayışlar: göğüsten omzun üstüne, oradan sırta iner; önde tokası ve perçinleri var."""
        def paint(p, edge, along, a):
            color, rough, height = self.hide_paint(p, edge, 0.10, seed=9, tone=1.45)
            color, height = self.stitched(color, height, edge - 0.0055, a * 0.16, self.thread)
            return color, rough, height, np.zeros(len(p))

        straps, irons = [], Piece(self.bones, self.hard(lambda p, flat: (*self.iron_paint(p, None, 0.15, bright=0.35), np.ones(len(p)))))
        surfaces = [shirt.surface(), overall.surface()]
        for sign in (1, -1):
            # Sırtta birbirine yaklaşırlar.
            frame = Frame([sign * 0.090, 0.020, self.bib + 0.010], unit([1, sign * 0.21, 0]), (0, 0, 1))
            strap = self.lame(frame, -0.021, 0.021, 112, surfaces, 0.0120, paint, count=27, rows=2, thick=0.006)
            straps.append(strap.hold_on(shirt).soften_weights(lambda q: np.ones(len(q), bool), times=3))
            front = np.radians(-82 if frame.side[1] > 0 else 82)
            spot, out = self.spot(frame, front, 0, [strap.surface()], outside=False), frame.out(np.array([front]))[0]
            buckle = Piece(self.bones, irons.region)
            self.buckle(buckle, spot, out, np.cross(frame.way, out), 0.050, 0.040)
            irons.absorb(self.held(buckle, shirt, spot))
        return [*straps, irons]

    def shirt(self, overall):
        """Kaba dokunmuş yosun rengi gömlek; kol ağzında işleme."""
        def paint(p, flat):
            t, turned, _ = self.on_arm(p)
            color, rough, height = self.cloth(p, self.moss * 0.98, 2, weave=190, broad=0.20)
            around = np.radians(turned) * 0.075
            low = (0.60 - t) * 0.27
            wave = np.where(t > 0.15, scroll((around % 0.056 - 0.028) / 0.028, low / 0.036 - 0.35, 0.028, "carve"), -1)
            wave = np.minimum(wave, np.minimum(low - 0.010, 0.050 - low))
            lines = np.where(t > 0.15, np.maximum(self.stripe(low - 0.008, 0.0016), self.stripe(low - 0.054, 0.0016)), -1)
            color, rough, height = self.embroidered(color, rough, height, np.maximum(wave, lines), self.earth * 1.25, around, shine=0.15)
            sweat = smoothstep(0.1, 0.6, self.noise(p + 2, 9, 3)) * (p[:, 2] > self.j.LeftArm[2] - 0.10)
            return color * (1 - 0.25 * sweat)[:, None], rough, height, np.zeros(len(p))

        top = self.wear("outfits", "male_worksuit01", None, keep=[1])
        self.drape(top, wide=1.05, bend=0.12)
        self.finished(top, paint, weave="linen")
        top.tuck(overall)
        return top.rim(0.006)

    # --- Taş ---------------------------------------------------------------

    @staticmethod
    def emblem(x, y):
        """Toprak'ın damgası: iki dağ ve altında yer çizgisi. Artı: içerisi. x, y: -1..1."""
        out = np.maximum(bar(x, y, (-0.92, -0.38), (-0.22, 0.80), 0.10), bar(x, y, (-0.22, 0.80), (0.36, -0.20), 0.10))
        out = np.maximum(out, np.maximum(bar(x, y, (0.12, 0.22), (0.44, 0.52), 0.09), bar(x, y, (0.44, 0.52), (0.94, -0.38), 0.10)))
        return np.maximum(out, bar(x, y, (-0.70, -0.72), (0.70, -0.72), 0.10))

    def rock(self, p, edge, seed=0.0, carved=None, live=0.0):
        """Taş: kırık yüzler, çatlaklar, aralarında yosun. carved: oyulmuş desen (metre, içeride artı); live: içinden sızan ışık, 0-1."""
        q = p + seed
        broad, fine = self.noise(q, 16, 3), self.noise(q, 85, 3)
        color = self.stone * (0.86 + 0.24 * broad + 0.22 * fine)[:, None]
        color = lerp(color, rgb("A58F6B"), 0.35 * smoothstep(0.1, 0.6, self.noise(q + 5, 10, 2)))
        far = self.noise.cracks(q + 0.010 * self.noise(q, 40, 2)[:, None], 20)
        line = smoothstep(0.060, 0.010, far)
        color = color * (1 - 0.70 * line)[:, None]
        height = 0.0022 * broad + 0.0011 * fine - 0.0022 * line
        # Kenarı kırılıp açılmıştır.
        chip = smoothstep(0.010, 0.001, np.abs(edge) + 0.006 * self.noise(q, 70, 2)) if edge is not None else np.zeros(len(p))
        color = lerp(color, rgb("C9BFAE") * (0.9 + 0.25 * fine)[:, None], 0.65 * chip)
        green = smoothstep(0.18, 0.50, self.noise(q + 7, 13, 3) + 0.25 * line) * (1 - chip)
        color = lerp(color, rgb("55682F") * (0.8 + 0.5 * self.noise(q, 260))[:, None], 0.80 * green)
        height = height + 0.0011 * green * (1 + self.noise(q, 260))
        rough = 0.90 - 0.06 * fine
        if carved is not None:
            deep = smoothstep(-0.0010, 0.0014, carved)
            color = lerp(color, color * 0.34, deep) * (1 + 0.35 * bump(carved, -0.0020, 0.0016))[:, None]
            height = height - 0.0032 * deep
            hot = np.clip(live, 0, 1) * smoothstep(0.0006, 0.0022, carved)
            color, rough = lerp(color, self.glow, hot), rough - 0.2 * hot
        return color, rough, height, np.zeros(len(p))

    def shin_guard(self, p, edge, along, a, sign, length):
        carved = np.minimum(scroll(a / np.radians(50), (along - 0.300 * length) / 0.100 + 0.1, 0.052, "carve"), edge - 0.013)
        return self.rock(p, edge, 31 + sign, carved)

    def knee_guard(self, p, edge, along, a, sign):
        return self.rock(p, edge, 41 + sign, np.minimum(self.emblem(a * 0.080 / 0.034, -(along + 0.002) / 0.034) * 0.034, edge - 0.008), 0.9)

    def cuff_paint(self, p, flat):
        """Eldivenin koncu: kalın deri, boydan boya dikiş."""
        t, _ = self.forearm(p)
        color, rough, height = self.hide_paint(p, np.minimum(np.abs(t - 0.20), np.abs(t - 0.96)) * 0.27, 0.10, seed=5, tone=1.35)
        color, height = self.stitched(color, height, (t - 0.255) * 0.27, p[:, 1] + p[:, 2], self.thread)
        return color, rough, height, np.zeros(len(p))

    def arm_plate(self, p, edge, along, a):
        """Kolluğun demiri: köşeli oyma ve iri perçinler."""
        x = np.abs(a) * 0.056
        carved = np.minimum(scroll(x / 0.036, along / 0.076, 0.036, "carve"), edge - 0.0125)
        return self.forged(p, edge, 61, 0.35, 0.0080, carved, bright=0.05)

    def shoulders(self, shirt, overall):
        """Taş omuzluk: sağda iri ve üstünden kaya fışkırır, solda tek parça."""
        under = [shirt.surface(), overall.surface()]

        def slab(seed, marked=False):
            def paint(p, edge, along, a):
                x, y = a * 0.095, along - 0.012
                mark = self.emblem(x / 0.042, -y / 0.042) * 0.042 if marked else scroll(a / 1.05, along / 0.100 + 0.5, 0.090, "carve")
                return self.rock(p, edge, seed, np.minimum(mark, edge - 0.014), 0.9 if marked else 0.0)
            return paint

        rng = np.random.default_rng(9)
        out = []
        for side, plates, rocks in (
                ("Right", ((0.082, 0.160, 82, 0.012, 0.010, 1.0, slab(3)), (0.018, 0.108, 92, 0.022, 0.012, 0.85, slab(2)), (-0.082, 0.060, 104, 0.034, 0.012, 0.60, slab(1, True))),
                 ((-0.048, -38, 0.075, 0.080), (-0.040, 36, 0.090, 0.088), (0.034, -46, 0.065, 0.070), (0.036, 44, 0.075, 0.074), (-0.066, 2, 0.055, 0.072))),
                ("Left", ((0.056, 0.128, 80, 0.012, 0.010, 1.0, slab(4)), (-0.074, 0.078, 98, 0.023, 0.012, 0.62, slab(5, True))), ())):
            frame, made = self.shoulder(side, under, plates, thick=0.013)
            crown = made[-1].surface()
            if rocks:
                chunks = Piece(self.bones, self.hard(lambda p, flat: self.rock(p, 0.02 + 0 * p[:, 0], 8)))
                for along, angle, tall, wide in rocks:
                    a = np.radians(angle)
                    at = self.spot(frame, a, along, [crown], outside=False)
                    way = frame.out(np.array([a * 1.2]))[0] + frame.way * 4 * along + rng.normal(0, 0.12, 3)
                    self.crystal(chunks, at, way, tall, wide, rng.uniform(0, 1), sides=5)
                made.append(self.bound(chunks, self.bone_weights(**{f"{side}Arm": 0.60, f"{side}Shoulder": 0.40})))
            out += made
        return out

    # --- Etek --------------------------------------------------------------

    def skirts(self, pants):
        """Kemerden sarkanlar: önde uzun deri önlük, kalçalarda taş levhalar, arkada yosun rengi yırtık kumaş."""
        waist = self.waist
        middle = [0, self.ring_middle_at(pants, waist - 0.05), 0]
        around = lambda angle: Frame(middle, (0, 0, 1), (np.sin(np.radians(angle)), -np.cos(np.radians(angle)), 0))
        surface = pants.surface()
        lining = lambda p, x, t, edge: (*(v if i else v * 0.55 for i, v in enumerate(self.hide_paint(p, None, 0.2, 3))), np.zeros(len(p)))
        inside = lambda p, x, t, edge: (*self.cloth(p, self.moss * 0.42, 7), np.zeros(len(p)))
        out = self.banner("Panel1", around(0), 0.115, waist - 0.045, 0.56, [surface], self.apron, lining, 2, ragged=0.05, flare=0.06, gap=0.024)
        out += self.banner("Train2", around(180), 0.125, waist - 0.045, 0.46, [surface], self.rag, inside, 4, ragged=0.20, weave="linen")
        for sign in (1, -1):
            frame = around(sign * 74)
            for low, high, span, lift, seed in ((waist - 0.265, waist - 0.140, 27, 0.009, 21), (waist - 0.170, waist - 0.040, 32, 0.021, 23)):
                end = lambda a, low=low, span=span: low + 0.030 * (np.abs(a) / np.radians(span)) ** 2.5
                paint = lambda p, edge, along, a, low=low, seed=seed: self.rock(p, edge, seed + sign, np.minimum(scroll(a * 0.17 / 0.072, (along - low) / 0.118 + 0.05, 0.070, "carve"), edge - 0.014) if seed == 23 else None)
                out.append(self.trail_legs(self.lame(frame, end, high, span, [surface], lift, paint, count=9, rows=2, thick=0.011), waist, 0.16))
        return out

    def apron(self, p, x, t, edge):
        """Önlüğün eteği: kıvılcım yanıkları olan kalın deri, kenarında tunç şerit, ortasında damga."""
        span, length = 0.115, 0.56
        y = t * length
        mark = self.emblem(x * span / 0.058, -(y - 0.215) / 0.058) * 0.058
        frame = np.minimum(scroll(x / 0.82, 0.96 - y / 0.200, 0.094, "carve"), edge - 0.024)
        pattern = np.where(np.hypot(x * span, y - 0.215) < 0.075, mark, np.where((y > 0.335) | (y < 0.12), frame, -1))
        color, rough, height, metal = self.hide_plate(p, edge, 27, 0.15, 1.35, pattern)
        holes = smoothstep(0.52, 0.66, self.noise(p, 70)) * smoothstep(0.2, 0.7, t)
        color = lerp(color, self.char, 0.8 * holes * (1 - metal))
        return color, rough, height - 0.0006 * holes, metal

    def rag(self, p, x, t, edge):
        color, rough, height = self.cloth(p, self.moss * 0.95, 1, weave=190, broad=0.22)
        color = color * (1 + 0.12 * np.cos(x * 7.5) * smoothstep(0, 0.6, t))[:, None]
        lines = np.maximum(self.stripe(edge - 0.020, 0.0030), self.stripe(edge - 0.028, 0.0012))
        color, rough, height = self.embroidered(color, rough, height, lines, self.earth * 1.25, t * 0.46 + x * 0.1, shine=0.15)
        dust = smoothstep(0.45, 1.0, t + 0.2 * self.noise(p, 13, 3))
        frayed = smoothstep(0.010, 0.0, edge) * (0.5 + 0.5 * np.cos(x * 160))
        return lerp(color, rgb("A08B6E"), 0.45 * dust) * (1 - 0.4 * frayed)[:, None], rough, height, np.zeros(len(p))
