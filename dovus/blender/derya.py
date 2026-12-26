"""Derya: su. Atletik kadın; pul desenli mavi zırh, gümüş tokalı kemer, bileklik, dizlik, çıplak ayak, mavi tutamlı at kuyruğu."""
import numpy as np

from armor import Frame
from fighters import SIDES, lerp, rgb
from geometry import bump, smoothstep
from ornament import curl, scroll, tongue, _far
from person import Person


class Derya(Person):
    name, height = "derya", 1.73
    targets = {
        "macrodetails/caucasian-female-young": 0.55, "macrodetails/asian-female-young": 0.45,
        "macrodetails/universal-female-young-maxmuscle-averageweight": 0.6,
        "macrodetails/universal-female-young-averagemuscle-averageweight": 0.4,
        "macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions": 0.7,
        "head/head-oval": 0.5, "nose/nose-scale-horiz-decr": 0.2, "cheek/l-cheek-bones-incr": 0.4, "cheek/r-cheek-bones-incr": 0.4,
    }
    skin_photo, skin_tint = "skin_young_caucasian_female2.jpg", (0.95, 0.88, 0.82)
    eye_photo = "eyes_bluegreen.png"
    hair, hair_color, hair_gain, ponytail = "ponytail01", rgb("241C1E"), 1.9, True
    brows, lashes = "eyebrow006", "eyelashes02"
    strand_budget = (4600, 160, 220, None)
    matte = 0.7
    rooted, locks, brow_gain, brow_light, lash_light = True, 50, 1.2, 1.0, 0.8
    hair_rough, hair_relief, hair_contrast = 0.52, 1.0, 1.35
    embers = True
    wrap_color, wrap_range, ankle_wraps = rgb("C9E4EA"), (0.86, 1.18), True
    blue, aqua, night = rgb("1F4A94"), rgb("63BECB"), rgb("1B2740")
    dyes = ("blue", "aqua")
    # Deri gece mavisi, demir gümüş mavisi, süsler gümüştür.
    hide, hide_worn, char = rgb("24344F"), rgb("7C95AD"), rgb("0B111C")
    iron, iron_bright, iron_hot, brass = rgb("93A8B8"), rgb("EAF4F9"), rgb("5E9CB8"), rgb("C6D3DC")
    silver, glow = rgb("C6D3DC"), np.array([0.02, 0.80, 0.94])

    @property
    def beard_color(self):
        return rgb("241C1E")

    def dye_hair(self, photo):
        """Kuyruğun ucu ve başın üstündeki ince tutamlar deniz mavisine döner."""
        dark = super().dye_hair(photo)
        size = int(np.sqrt(len(photo)))
        if size * size != len(photo):
            return dark
        y, x = (k.ravel() / size for k in np.mgrid[0:size, 0:size])
        light = np.clip(photo.mean(1), 0, 1)
        tail = ((x < 0.20) | (np.abs(x - 0.49) < 0.045) | (x > 0.79)) & (y < 0.50)
        thin = ((y < 0.48) & (np.abs(x - 0.49) > 0.045) & (x > 0.20) & (x < 0.76) & (np.abs(x - 0.48) + 0.62 * y < 0.33)) | ((y > 0.74) & (x > 0.32) & (x < 0.74))
        # Renk bant gibi durmasın diye yalnız ışık alan teller boyalıdır.
        strand = self.noise(np.column_stack([x * 9, y * 0.35, np.zeros(len(x))]), 24, 3)
        amount = np.where(tail, 0.85 * smoothstep(0.42, 0.06, y - 0.16 * strand), np.where(thin, 0.75 * smoothstep(0.45, 0.85, light), 0.0))
        return lerp(dark, rgb("2794BC") * (0.10 + 1.0 * light ** 1.6)[:, None], amount)

    def pieces(self):
        self.ground = self.body_piece()
        flesh = self.ground.surface()
        top = self.wear("outfits", "female_casualsuit01", None, keep=[0], loose=0.004)
        self.finished(top.even_rim(), self.mail)
        legs = self.wear("outfits", "female_sportsuit01_racer", None, keep=[1])
        self.finished(self.ankle_cut(legs, 0.70), self.leggings, weave="jersey")
        self.hug(legs, 0.004, lambda q: smoothstep(0.20, 0.32, self.shin(q)) * (q[:, 2] < self.j.LeftLeg[2]))
        legs.tuck(top, reach=0.06, gap=0.006).move_with(top, reach=0.06)
        shafts, belts, irons, *guards = self.boots(flesh, legs.surface(), None, self.shin_guard, self.knee_guard, straps=(0.56, 0.74), top=0.42, high=0.80, end=0.84)
        skirts = self.skirts(legs, top)
        tops = [q[q[:, 2] > self.waist - 0.040] for q in (piece.points for piece in skirts)]
        sash = self.sash(self.waist + 0.006, 0.078, 0.008, np.vstack([top.points, legs.points, *tops]), self.dyed("aqua", gain=0.95), -0.55, weave="silk", fitted=True)
        belt, metal = self.belt(sash, 0.042, high=0.006, size=1.10, corner=0.0, sides=20, studs=(56, 74, 92))
        cuffs = self.cuffs([flesh], self.cuff_paint, start=0.24, end=0.88, rim=0.0090, body=0.0055, at=(0.36, 0.76))
        plates = [self.arm_guard(side, 150 if sign > 0 else 105, [cuffs[0].surface(), cuffs[1].surface()], self.arm_plate, 0.24, 0.86, wide=58, lift=0.005) for side, sign in SIDES]
        neck = self.gorget(flesh, top)
        shells = [piece for side, _ in SIDES for piece in self.shoulder(side, [top.surface()], self.shells(side))[1]]
        top.rim(0.007)
        skin = self.skin([top, legs, shafts], always=lambda q: (self.shin(q) > 0.46) & (self.shin(q) < 0.79), keep=lambda q: q[:, 2] > self.j.LeftArm[2] - 0.01)
        return [(skin, 6200), (self.eyes(), 700), (self.teeth(), 420), (top, 2100), (legs, 1300), *((piece, None) for piece in (shafts, belts, irons, *guards, sash, belt, metal, *cuffs, *plates, neck, *shells, *skirts))]

    # --- Ten ---------------------------------------------------------------

    def paint_skin(self, p, opened, photo):
        """Dik yakalı içlik; gözünün kenarından elmacık kemiğine inen dalga boyası."""
        color, rough, height = super().paint_skin(p, opened, photo)
        for sign in (1, -1):
            eye = self.eye["l" if sign > 0 else "r"]
            x, y = (p[:, 1] - eye[1] - 0.028) / 0.030, (p[:, 2] - eye[2] + 0.022) / 0.030
            near = (p[:, 0] * sign > 0) & (np.hypot(x, y) < 1.3) & (np.hypot(p[:, 0] - eye[0], p[:, 2] - eye[2]) > 0.017)
            mark = np.full(len(p), -1.0)
            if near.any():
                mark[near] = -_far(self.crest(), x[near], y[near])
            here = smoothstep(-0.03, 0.02, mark + 0.03 * self.noise(p, 160, 2))
            color, rough = lerp(color, rgb("3FA7CF") * (1 + 0.15 * self.noise(p, 300))[:, None], 0.88 * here), rough + 0.10 * here
        low = self.j.Neck[2] + 0.020 + 0.30 * (p[:, 1] - self.j.Neck[1])
        t, _ = self.forearm(p)
        inner = smoothstep(low + 0.001, low - 0.001, p[:, 2]) * (t < 0.2) * (p[:, 2] > self.waist)
        rib = np.cos(np.arctan2(p[:, 0], self.j.Neck[1] - p[:, 1]) * 44)
        roll = bump(p[:, 2] - low, -0.005, 0.005)
        color, rough = lerp(color, self.night * (0.85 + 0.22 * rib + 0.6 * roll)[:, None], inner), rough + (0.80 - rough) * inner
        return color, rough, height * (1 - inner) + inner * (0.0006 * rib + 0.0014 * roll)

    @staticmethod
    def crest():
        """Yanaktaki dalga: kıvrılan bir tepe, altında iki damla."""
        return np.vstack([curl((-0.15, 0.25), 0.42, -80, 1.2, 0.16), tongue((0.30, -0.10), -120, 0.75, 0.15, -40), tongue((-0.45, -0.35), -100, 0.45, 0.10, -30)])

    # --- Pul ve kumaş ------------------------------------------------------

    def scales(self, p, across, down, tone, wide=0.0165, tall=0.0125):
        """Balık pulu gibi üst üste binen zırh pulları. across, down: yüzeydeki yer (metre). Renk, pürüz ve yükseklik."""
        row = np.floor(down / tall)
        out, color, shine = np.full(len(p), -1.0), np.zeros((len(p), 3)), np.zeros(len(p))
        # Her pul altındaki sıranın üstüne sarkar; en üstte duran görünür.
        for back in (1, 0):
            r = row - back
            x = across / wide + 0.5 * (r % 2)
            cell = np.round(x)
            u, v = (x - cell) * 2, down / tall - r
            edge = 1.0 - np.hypot(u * 0.98, np.maximum(v - 0.75, 0) / 1.02)
            here = (edge > 0) & (v < 1.80) & (out < 0) if back else (out < 0)
            tint = self.noise(np.column_stack([cell * 3.7, r * 5.3, np.zeros(len(p))]) + 0.5)
            shade = 0.52 + 0.55 * smoothstep(0.0, 1.5, v) + 0.30 * tint
            rim = smoothstep(0.24, 0.10, edge)
            paint = tone * shade[:, None]
            color = np.where(here[:, None], lerp(paint, self.silver * 0.80, 0.55 * rim) * (1 - 0.65 * smoothstep(0.08, 0.0, edge))[:, None], color)
            shine = np.where(here, 0.0010 * v + 0.0011 * smoothstep(0, 0.25, edge), shine)
            out = np.where(here, np.maximum(edge, 0), out)
        return color, 0.36 + 0.08 * self.noise(p, 60, 2), shine

    def around(self, p):
        """Gövdenin çevresindeki yer (metre); pullar buna göre dizilir."""
        return np.arctan2(p[:, 0], -(p[:, 1] - self.j.Spine2[1])) * 0.135

    def mail(self, p, flat):
        """Pullu zırh: göğsünde ve kol ağzında gümüş dalga işlemeli deri bant."""
        t, turned, _ = self.on_arm(p)
        sleeve = t > 0.14
        across = np.where(sleeve, np.radians(turned) * 0.060, self.around(p))
        down = np.where(sleeve, t * 0.25, -p[:, 2])
        color, rough, height = self.scales(p, across, down, self.blue * 1.25)
        # Bantlar: göğsün altından omza çapraz, kol ağzı, etek ucu.
        side = np.abs(p[:, 0])
        front = p[:, 1] < self.j.LeftArm[1]
        cross = np.where(front & ~sleeve, np.abs((p[:, 2] - self.j.Spine2[2] + 0.070) - 1.30 * np.abs(side - 0.012)) * 0.61 - 0.0125, 9)
        cuff = np.where(sleeve, 0.014 - (0.62 - t) * 0.25 * 0 - 0.014 + (0.52 - t) * 0.25, 9)
        far = np.minimum(cross, cuff)
        hide, dull, lumps = self.hide_paint(p, far, 0.0, seed=4, tone=1.0)
        here = smoothstep(0.0007, -0.0007, far)
        along = np.where(cross < cuff, side, across)
        ripple = np.where(np.abs(far) < 0.02, self.stripe(far + 0.0125 + 0.0045 * np.sin(along * 2 * np.pi / 0.026), 0.0016), -1)
        line = self.stripe(far + 0.0022, 0.0014)
        color, rough, height = lerp(color, hide, here), rough + (dull - rough) * here, height * (1 - here) + (lumps + 0.0024) * here
        color, rough, height = self.embroidered(color, rough, height, np.where(here > 0.5, np.maximum(ripple, line), -1), self.silver, along)
        return color, rough, height, np.zeros(len(p))

    def leggings(self, p, flat):
        """Gece mavisi tayt: dış yanında pullu şerit, uyluğun önünde akan dalga çizgileri."""
        hip, knee, foot = self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot
        color, rough, height = self.cloth(p, self.night * 1.25, 4, weave=330, broad=0.06)
        line = lambda k: np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[k], knee[k], hip[k]])
        side, back = np.abs(p[:, 0]) - line(0), p[:, 1] - line(1)
        half = np.interp(p[:, 2], [knee[2] - 0.05, knee[2] + 0.12, hip[2]], [0.004, 0.030, 0.056])
        far = np.where(side > -0.01, np.abs(back - 0.012) - half, 9)
        pearl, dull, rise = self.scales(p, back, -p[:, 2], self.blue * 1.15)
        panel = smoothstep(0.0008, -0.0008, far) * (p[:, 2] > knee[2] - 0.05)
        color, rough, height = lerp(color, pearl, panel), rough - 0.08 + (dull - rough) * panel, height * (1 - panel) + (rise + 0.0010) * panel
        color, rough, height = self.embroidered(color, rough, height, self.stripe(np.where(side > -0.03, far, 9) - 0.0030, 0.0026), self.aqua * 0.95, p[:, 2])
        for k, tone in ((0, self.aqua * 0.95), (1, self.aqua * 0.70), (2, self.aqua * 0.95)):
            flow = p[:, 2] - knee[2] - 0.150 - 0.030 * k - 0.95 * side - 0.012 * np.sin(side * 62 + k * 0.9)
            flow = np.where((back < 0.03) & (far > 0.008), flow, 9)
            color, rough, height = self.embroidered(color, rough, height, self.stripe(flow, 0.0052 - 0.0012 * k) * 0.7, tone, side)
        return color, rough, height, np.zeros(len(p))

    # --- Gümüş -------------------------------------------------------------

    @staticmethod
    def emblem(x, y):
        """Derya'nın damgası: kıvrılan dalga ve üstünde damla. Artı: içerisi. x, y: -1..1."""
        r = np.hypot(x - 0.12, y + 0.02)
        a = np.arctan2(y + 0.02, x - 0.12)
        out = np.full(len(x), -1.0)
        # Sarmal: yarıçapı açıyla küçülür.
        for turn in range(2):
            angle = a + 2 * np.pi * turn
            k = np.clip((angle + np.pi) / (3.2 * np.pi), 0, 1)
            out = np.maximum(out, np.where(angle < 2.2 * np.pi, 0.115 * (1 - 0.55 * k) - np.abs(r - 0.66 * (1 - k) ** 0.9), -1))
        swell = 0.095 - np.abs(y + 0.72 - 0.10 * np.sin(x * 5.0)) - 0.10 * np.maximum(np.abs(x) - 0.75, 0)
        return np.maximum(out, np.where(np.abs(x) < 0.72, swell, -1))

    def pearly(self, p, edge, pattern, seed, live=None, trim=0.0060, gain=1.0):
        """Gümüş mavisi levha: gümüş kenar, dalga kabartması. live: içinden ışık geçen su damarı (metre, içeride artı)."""
        color, rough, height, metal = self.forged(p, edge, seed, 0.18, trim, pattern, bright=0.16)
        sea = smoothstep(0.1, 0.9, 0.5 + self.noise(p + seed, 13, 2))
        color = np.clip(color * gain, 0, 1) * lerp(np.ones((len(p), 3)), rgb("86B4DC") * np.ones((len(p), 3)), 0.45 * sea)
        if live is not None:
            hot, groove = smoothstep(-0.0004, 0.0006, live), bump(live, -0.0010, 0.0013)
            color = lerp(color * (1 - 0.6 * groove)[:, None], self.glow, hot)
            rough, height, metal = rough + (0.35 - rough) * hot, height - 0.0010 * hot, metal * (1 - hot)
        return color, rough - 0.05, height, metal

    def shin_guard(self, p, edge, along, a, sign, length):
        pattern = np.minimum(scroll(a / np.radians(48), 1 - (along - 0.300 * length) / 0.110, 0.046, "wave"), edge - 0.0115)
        return self.pearly(p, edge, pattern, 31 + sign, gain=1.6)

    def knee_guard(self, p, edge, along, a, sign):
        mark = self.emblem(a * 0.070 * sign / 0.034, -(along + 0.004) / 0.034) * 0.030
        return self.pearly(p, edge, None, 41 + sign, np.minimum(mark, edge - 0.009), gain=1.5)

    def arm_plate(self, p, edge, along, a):
        pattern = np.minimum(scroll(a / np.radians(48), along / 0.100 + 0.1, 0.040, "wave"), edge - 0.0105)
        return self.pearly(p, edge, pattern, 61, gain=1.3)

    def cuff_paint(self, p, flat):
        t, _ = self.forearm(p)
        color, rough, height = self.hide_paint(p, np.minimum(np.abs(t - 0.24), np.abs(t - 0.88)) * 0.21, 0.0, seed=5, tone=1.1)
        return color, rough, height, np.zeros(len(p))

    def shell(self, seed, wide):
        """Deniz kabuğu gibi yelpaze oluklu levha."""
        def paint(p, edge, along, a):
            fan = np.cos(a / np.radians(wide) * 8.5 * np.pi)
            pattern = np.minimum(0.0030 * fan - 0.0006, edge - 0.0105)
            color, rough, height, metal = self.pearly(p, edge, None, seed)
            deep = smoothstep(0.2, -0.9, fan) * smoothstep(0.004, 0.012, edge)
            return color * (1 - 0.55 * deep)[:, None], rough, height + 0.0022 * smoothstep(-0.003, 0.003, pattern), metal
        return paint

    def shells(self, side):
        low = ((0.062, 0.112, 74, 0.008, 0.008, 1.0, self.shell(3, 74)), (0.018, 0.078, 84, 0.014, 0.010, 0.85, self.shell(2, 84)), (-0.050, 0.038, 92, 0.020, 0.012, 0.60, self.shell(1, 92)))
        return low if side == "Right" else low[1:]

    def gorget(self, flesh, top):
        """Köprücük kemiğinin üstünde duran gümüş yakalık; ortasında ışıyan damla."""
        frame = Frame([0, self.j.Neck[1] + 0.012, self.j.LeftArm[2]], (0, 0, 1), (0, -1, 0))
        low = lambda a: -0.058 - 0.030 * np.exp(-(a / 0.30) ** 2) + 0.066 * (np.abs(a) / 1.25) ** 1.7
        high = lambda a: 0.018 + 0.040 * (np.abs(a) / 1.25) ** 1.5

        def paint(p, edge, along, a):
            y = along + 0.048
            drop = 0.0115 - np.hypot(p[:, 0], y) - 0.45 * np.maximum(y, 0)
            pattern = np.minimum(np.minimum(scroll(np.abs(a) / 1.05, (along + 0.030 - 0.045 * np.abs(a)) / 0.110 + 0.2, 0.090, "wave"), edge - 0.0105), np.hypot(p[:, 0], y) - 0.022)
            pattern = np.maximum(pattern, self.stripe(np.hypot(p[:, 0], y) - 0.0185, 0.0018))
            return self.pearly(p, edge, pattern, 91, drop)

        plate = self.lame(frame, low, high, 72, [flesh, top.surface()], 0.0060, paint, count=25, rows=4, thick=0.004, soft=2)
        return plate.hold_on(self.ground).soften_weights(lambda q: np.ones(len(q), bool), times=6)

    # --- Etek --------------------------------------------------------------

    def skirts(self, legs, top):
        """Kemerden sarkanlar: önde ve arkada su gibi akan ipek, iki kalçada üst üste pullu levhalar."""
        waist = self.waist
        middle = [0, self.ring_middle_at(legs, self.j.LeftUpLeg[2]), 0]
        around = lambda angle: Frame(middle, (0, 0, 1), (np.sin(np.radians(angle)), -np.cos(np.radians(angle)), 0))
        surfaces, out = [top.surface(), legs.surface()], []
        lining = lambda p, x, t, edge: (*self.cloth(p, self.aqua * 0.42, 7), np.zeros(len(p)))
        for name, angle, span, length in (("Panel1", 0, 0.080, 0.50), ("Train2", 180, 0.110, 0.56)):
            silk = lambda p, x, t, edge, span=span, length=length: self.stream(p, x, t, edge, span, length)
            out += self.banner(name, around(angle), span, waist - 0.032, length, surfaces, silk, lining, 2 if angle == 0 else 3, ragged=0.10, weave="silk", count=13)
        for sign in (1, -1):
            frame = around(sign * 72)
            for low, high, span, lift, seed in ((waist - 0.225, waist - 0.115, 30, 0.007, 21), (waist - 0.155, waist - 0.030, 35, 0.011, 23)):
                end = lambda a, low=low, span=span: low - 0.018 * np.exp(-(a / 0.25) ** 2) + 0.030 * (np.abs(a) / np.radians(span)) ** 2
                out.append(self.trail_legs(self.lame(frame, end, high, span, surfaces, lift, self.tasset(seed), count=11, rows=2, thick=0.005), waist, 0.16))
        return out

    def tasset(self, seed):
        def paint(p, edge, along, a):
            color, rough, height = self.scales(p, a * 0.15, -along, self.blue * 1.25)
            metal, shine, dents = self.brass_paint(p, seed)
            rim = smoothstep(0.0062, 0.0054, edge)
            color = lerp(color * (1 - 0.6 * bump(edge, 0.0066, 0.0014))[:, None], metal, rim)
            return color, rough + (shine - rough) * rim, height * (1 - rim) + (dents + 0.0014) * rim, rim
        return paint

    def stream(self, p, x, t, edge, span, length):
        """İpek: yukarısı koyu mavi, ucuna doğru açık turkuaz; üstünde gümüş dalgalar."""
        color, rough, height = self.cloth(p, np.ones(3), 1, broad=0.06)
        deep = smoothstep(0.30, 1.0, t + 0.06 * self.noise(p, 12, 3))
        color = color * lerp(self.blue * 1.15 * np.ones((len(p), 3)), self.aqua * 0.95, deep)
        color = color * (1 + 0.14 * np.cos(x * 7.5) * smoothstep(0, 0.6, t))[:, None]
        size = span * 0.86
        waves = np.minimum(scroll(x / 0.84, 0.95 - t * length / (size * 1.75), size, "wave"), edge - 0.016)
        lines = np.maximum(self.stripe(edge - 0.0065, 0.0024), self.stripe(edge - 0.0115, 0.0009))
        color, rough, height = self.embroidered(color, rough - 0.25, height, np.maximum(waves, lines), self.silver * 0.95, t * length + x * span * 0.6)
        return color, rough, height, np.zeros(len(p))
