"""Şimşek: yıldırım. Çevik kadın; bakır şeritli kısa sarı dövüş ceketi, siyah spor kıyafet, parmaksız eldiven, sarı kısa saç."""
import numpy as np

from armor import Frame
from fighters import SIDES, lerp, rgb
from geometry import bump, smoothstep
from ornament import bar, scroll
from person import Person


class Simsek(Person):
    name, height, people = "simsek", 1.70, "african"
    targets = {
        "macrodetails/african-female-young": 1.0,
        "macrodetails/universal-female-young-maxmuscle-averageweight": 0.5,
        "macrodetails/universal-female-young-maxmuscle-minweight": 0.5,
        "macrodetails/proportions/female-young-maxmuscle-averageweight-idealproportions": 0.6,
        "cheek/l-cheek-bones-incr": 0.5, "cheek/r-cheek-bones-incr": 0.5, "chin/chin-triangle": 0.2,
    }
    skin_photo, skin_tint = "skin_young_african_female.jpg", (1.12, 1.06, 1.02)
    eye_photo = "eyes_blackbrown.png"
    hair, hair_color, hair_gain, hair_cards = "short01", rgb("E3B14E"), 1.0, True
    brows, lashes = "eyebrow007", "eyelashes02"
    matte = 0.8
    rooted, locks, brow_gain = True, 60, 1.5
    hair_rough, hair_relief, hair_contrast = 0.62, 1.0, 1.4
    embers = True
    yellow, black = rgb("D9A21E"), rgb("202024")
    dyes = ("yellow", "black")
    fingers = 3
    # Deri siyah, demir koyu gri, süsler bakırdır.
    hide, hide_worn, char = rgb("29292D"), rgb("75706C"), rgb("0D0D0F")
    iron, iron_bright, iron_hot, brass = rgb("64666C"), rgb("C6C9CE"), rgb("A8623A"), rgb("D08450")
    copper, glow = rgb("CE8250"), np.array([1.0, 0.74, 0.08])

    @property
    def beard_color(self):
        return rgb("1A1310")

    @property
    def thread(self):
        return self.copper

    def pieces(self):
        self.ground = self.body_piece()
        flesh = self.ground.surface()
        top = self.wear("outfits", "female_casualsuit01", None, keep=[0])
        self.finished(top, self.knit, weave="jersey")
        legs = self.wear("outfits", "female_sportsuit01_racer", None, keep=[1])
        self.finished(legs, self.leggings, weave="jersey")
        self.hug(legs, 0.004, lambda q: smoothstep(0.20, 0.32, self.shin(q)) * (q[:, 2] < self.j.LeftLeg[2]))
        jacket, piping = self.jacket()
        top.tuck(jacket)
        legs.tuck(top, reach=0.06, gap=0.006).move_with(top, reach=0.06)
        boots = self.boots(flesh, legs.surface(), self.shoes("shoes03", self.shoe_paint(cap=False)), self.shin_guard, self.knee_guard, straps=(0.56, 0.72, 0.88), top=0.44, low=0.350)
        skirts = self.skirts(legs, top)
        belt, metal = self.belt(self.sash(self.waist - 0.012, 0.080, 0.008, np.vstack([top.points, legs.points, *(q[q[:, 2] > self.waist - 0.05] for q in (s.points for s in skirts))]), self.dyed("black", gain=1.3), ends=False, weave="canvas", fitted=True),
                                0.044, high=-0.012, size=0.86, corner=0.0, sides=6, studs=(50, 66, 82))
        cuffs = self.cuffs([flesh], self.cuff_paint, start=0.34, end=0.86, rim=0.0085, body=0.0050, strap=self.coil_paint, at=(0.44, 0.56, 0.68))
        guards = [self.arm_guard(side, 150 if sign > 0 else 105, [cuffs[0].surface(), cuffs[1].surface()], self.arm_plate, 0.36, 0.84, wide=40, lift=0.004) for side, sign in SIDES]
        caps = [piece for side, _ in SIDES for piece in self.shoulder(side, [jacket.surface()], ((-0.052, 0.062, 88, 0.009, 0.014, 0.62, self.cap_paint),))[1]]
        skin = self.skin([jacket, top, legs, *boots[:2]], always=lambda q: self.shin(q) > 0.44, keep=lambda q: (self.opening(q) > -0.05) & (q[:, 2] > self.waist + 0.20))
        top.drop_covered([jacket])
        return [(skin, 5200), (self.eyes(), 700), (self.teeth(), 420), (jacket, 3000), (piping, None), (top, 1100), (legs, 1500), (self.last_sash, None), (belt, None), (metal, None),
                (boots[0], 1400), *((piece, None) for piece in (*boots[1:], *cuffs, *guards, *caps, *skirts))]

    def sash(self, *args, **how):
        self.last_sash = super().sash(*args, **how)
        return self.last_sash

    # --- Ten ---------------------------------------------------------------

    def paint_skin(self, p, opened, photo):
        """Dik yakalı içlik, parmaksız eldiven, elmacık kemiğinde sarı şimşek boyası."""
        color, rough, height = super().paint_skin(p, opened, photo)
        for sign in (1, -1):
            eye = self.eye["l" if sign > 0 else "r"]
            q = np.column_stack([(p[:, 1] - eye[1]) - 0.014, p[:, 2] - eye[2] + 0.034]) / 0.026
            mark = np.maximum(bar(q[:, 0], q[:, 1], (0.95, 0.75), (-0.10, 0.10), 0.02, 0.14), bar(q[:, 0], q[:, 1], (0.32, 0.22), (-0.75, -0.62), 0.15, 0.01))
            here = smoothstep(-0.02, 0.02, mark + 0.05 * self.noise(p, 160, 2)) * (p[:, 0] * sign > 0) * (p[:, 2] < eye[2] - 0.004)
            color, rough = lerp(color, rgb("E9A81C") * (1 + 0.15 * self.noise(p, 300))[:, None], 0.92 * here), rough + 0.12 * here
        # İçlik.
        low = self.j.Neck[2] + 0.022 + 0.30 * (p[:, 1] - self.j.Neck[1])
        t, _ = self.forearm(p)
        inner = smoothstep(low + 0.001, low - 0.001, p[:, 2]) * (t < 0.2)
        rib = np.cos(np.arctan2(p[:, 0], self.j.Neck[1] - p[:, 1]) * 44)
        roll = bump(p[:, 2] - low, -0.005, 0.005)
        color, rough = lerp(color, self.black * (0.95 + 0.25 * rib + 0.6 * roll)[:, None], inner), rough + (0.86 - rough) * inner
        height = height * (1 - inner) + inner * (0.0006 * rib + 0.0014 * roll)
        # Parmaksız eldiven: boğumların önünde biter; elin üstünde bakır dikişli dolgu.
        o, _ = self.forearm(opened)
        edge = (1.52 - o) * 0.21
        glove = smoothstep(0.80, 0.82, o) * smoothstep(-0.0006, 0.0006, edge)
        hide, dull, lumps = self.hide_paint(opened, edge, 0.10, seed=6, tone=1.0)
        hide, lumps = self.stitched(hide, lumps, edge - 0.006, opened[:, 1], self.copper)
        band = bump(edge, 0.0015, 0.0025)
        hide = hide * (1 + 0.8 * band)[:, None]
        color, rough, height = lerp(color, hide, glove), rough + (dull - rough) * glove, height * (1 - glove) + (lumps + 0.0016 * band) * glove
        return color, rough, height

    # --- Kumaş -------------------------------------------------------------

    def knit(self, p, flat):
        """Vücuda oturan siyah örgü; göğsünde bakır biye."""
        color, rough, height = self.cloth(p, self.black * 1.35, 2, weave=330, broad=0.06)
        middle = np.where(p[:, 1] < self.j.Spine2[1], np.abs(p[:, 0]), 9)
        color, rough, height = self.embroidered(color, rough, height, self.stripe(middle, 0.0022), self.copper * 0.9, p[:, 2])
        rib = np.cos(p[:, 2] * 2 * np.pi / 0.0075) * smoothstep(self.waist + 0.15, self.waist + 0.12, p[:, 2])
        return color * (1 + 0.14 * rib)[:, None], rough - 0.10, height + 0.0005 * rib, np.zeros(len(p))

    def leggings(self, p, flat):
        """Siyah tayt: dış yanında dolgulu deri parça, kenarında sarı ve bakır çizgi."""
        hip, knee, foot = self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot
        color, rough, height = self.cloth(p, self.black * 1.35, 4, weave=330, broad=0.06)
        line = lambda k: np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[k], knee[k], hip[k]])
        side, back = np.abs(p[:, 0]) - line(0), p[:, 1] - line(1)
        half = np.interp(p[:, 2], [knee[2] + 0.02, knee[2] + 0.10, hip[2]], [0.010, 0.030, 0.052])
        far = np.where(side > -0.01, np.abs(back - 0.012) - half, 9)
        panel = smoothstep(0.0008, -0.0008, far) * (p[:, 2] > knee[2] - 0.02)
        # Dolgular aşağı bakan oklardır.
        step = 0.030
        arrow = (p[:, 2] + 0.8 * np.abs(back - 0.012)) / step
        seam = np.abs(arrow - np.round(arrow)) * step * 0.78
        hide, dull, lumps = self.hide_paint(p, far, 0.05, seed=11, tone=1.15)
        hide = hide * (1 - 0.45 * bump(seam, 0, 0.0016))[:, None]
        color, rough = lerp(color, hide, panel), rough - 0.10 + (dull - rough) * panel
        height = height * (1 - panel) + (lumps + 0.0030 * smoothstep(0, 0.010, seam) * smoothstep(0, -0.008, far)) * panel
        rim = np.where(side > -0.02, far, 9)
        color, rough, height = self.embroidered(color, rough, height, self.stripe(rim - 0.0035, 0.0030), self.yellow * 1.02, p[:, 2])
        color, rough, height = self.embroidered(color, rough, height, self.stripe(rim - 0.0095, 0.0010), self.copper * 0.9, p[:, 2])
        # Uyluğun önünden dize inen çapraz şeritler.
        slash = np.where((back < 0.03) & (far > 0.013), p[:, 2] - knee[2] - 0.185 - 1.25 * side, 9)
        for low, half, tone in ((0.0, 0.0105, self.yellow * 1.02), (0.020, 0.0024, self.copper * 0.9), (-0.022, 0.0040, self.yellow * 1.02)):
            color, rough, height = self.embroidered(color, rough, height, self.stripe(slash - low, half) * 0.7, tone, side)
        return color, rough, height, np.zeros(len(p))

    def opening(self, q):
        """Ceketin açıklığı (metre, içeride artı): önü baştan aşağı açık, yakası ensede yüksek."""
        waist, arm, neck = self.waist, self.j.LeftArm, self.j.Neck
        wide = np.interp(q[:, 2], [waist, waist + 0.12, arm[2], neck[2]], [0.052, 0.050, 0.066, 0.076])
        front = wide - np.abs(q[:, 0]) - 1.3 * np.maximum(0, q[:, 1] - (arm[1] - 0.030))
        throat = 0.076 - np.hypot(q[:, 0], q[:, 1] - neck[1] - 0.004)
        throat = np.minimum(throat, q[:, 2] - (neck[2] - 0.035) + 2 * np.maximum(0, arm[1] - q[:, 1]))
        return np.maximum(front, throat)

    def jacket(self):
        """Belin üstünde biten kısa ceket: sarı kumaş, siyah deri parçalar, bakır şeritler, sırtında ve kolunda şimşek."""
        waist, arm, neck = self.waist, self.j.LeftArm, self.j.Neck
        hem = waist + 0.062

        def canvas(p, flat):
            edge, side, (t, turned, _) = -self.opening(p), np.abs(p[:, 0]), self.on_arm(p)
            sleeve, back = t > 0.10, p[:, 1] > arm[1] + 0.02
            color, rough, height = self.cloth(p, self.yellow * 1.04, 1, broad=0.10)
            # Siyah deri: etek ucu, yan, kol ağzı.
            flank = np.where(sleeve | (p[:, 2] > arm[2] - 0.07), 9, np.abs(p[:, 1] - arm[1] - 0.006) - np.interp(p[:, 2], [hem, arm[2] - 0.07], [0.034, 0.010]))
            cuff = np.where(sleeve, (0.60 - t) * 0.25, 9)
            dark = np.minimum(np.minimum(p[:, 2] - hem - 0.030, flank), cuff)
            hide, dull, lumps = self.hide_paint(p, dark, 0.08, seed=5, tone=1.1)
            here = smoothstep(0.0008, -0.0008, dark)
            # Şimşekler: sırtta iri, önde yakanın iki yanında, kolda dışa bakan.
            spine = np.where(np.abs(p[:, 2] - hem - 0.142) < 0.107, scroll(side / 0.125, (p[:, 2] - hem) / 0.200 - 0.18, 0.125, "bolt"), -1)
            chest = self.emblem((side - 0.108) / 0.040, (p[:, 2] - hem - 0.105) / 0.060) * 0.038
            around = (turned + 100 + 180) % 360 - 180
            outer = scroll(around / 62, 0.5 - t * 1.6, 0.055, "bolt")
            bolts = np.where(sleeve, outer, np.where(back, spine, np.where(p[:, 2] < arm[2] - 0.05, chest, -1)))
            bolts = np.minimum(np.minimum(bolts, dark - 0.010), edge - 0.024)
            color, rough, height = self.embroidered(color, rough, height, bolts, self.black * 1.2, p[:, 2] + side)
            color, rough, height = lerp(color, hide, here), rough + (dull - rough) * here, height * (1 - here) + (lumps + 0.0010) * here
            # Bakır şerit: parçaların birleştiği yerde ve önün kenarında; üstünde perçinler.
            strip = np.maximum(self.stripe(dark - 0.0040, 0.0030), np.where(sleeve, -1, np.minimum(self.stripe(edge - 0.0170, 0.0036), dark)))
            on = smoothstep(-0.0003, 0.0003, strip)
            metal, shine, dents = self.brass_paint(p, 3)
            along = np.where(sleeve, np.radians(turned) * 0.05, np.where(np.abs(dark) < 0.01, side + p[:, 1], p[:, 2]))
            stud = bump(np.abs(along % 0.026 - 0.013), 0, 0.0022) * smoothstep(0.0005, 0.002, strip)
            color = lerp(color * (1 - 0.45 * bump(strip, -0.0010, 0.0012))[:, None], metal * (1 + 0.5 * stud)[:, None], on)
            return color, rough + (shine - rough) * on, height * (1 - on) + (dents + 0.0014 + 0.0012 * stud) * on, on

        jacket = self.wear("outfits", "male_casualsuit06", None, keep=self.upper("male_casualsuit06"), loose=0.010)
        near = lambda q: smoothstep(-0.075, -0.012, self.opening(q))
        self.hug(jacket, 0.0120, lambda q: np.maximum(0.55 * near(q), 0.55 * (np.abs(q[:, 0]) < arm[0] - 0.02))).trim(self.opening).cut((0, 0, hem), (0, 0, -1)).largest().even_rim()
        self.finished(jacket, canvas, weave="canvas")
        self.drape(jacket, crease=0.8, room=0.008, plain=2, wide=1.03, long=1.03, bend=1.4)
        self.let_go(jacket, 0.5)
        piping = self.ribbing(jacket, np.array([0, neck[1] - 0.06, arm[2]]), 0.014, self.dyed("black", gain=1.5), 60, thick=0.0055, weave="canvas")
        jacket.rim(0.009)
        jacket.tuck(piping, reach=0.014, gap=0.003)
        return jacket, piping

    # --- Bakır -------------------------------------------------------------

    @staticmethod
    def emblem(x, y):
        """Şimşek'in damgası: altıgenin içinde çatallı yıldırım. Artı: içerisi. x, y: -1..1."""
        out = np.maximum(bar(x, y, (0.40, 0.95), (-0.14, 0.02), 0.03, 0.24), bar(x, y, (0.14, -0.02), (-0.40, -0.95), 0.24, 0.03))
        return np.maximum(out, np.maximum(bar(x, y, (0.62, 0.40), (0.86, -0.10), 0.02, 0.07), bar(x, y, (-0.62, -0.40), (-0.86, 0.10), 0.02, 0.07)))

    def charged(self, p, edge, pattern, seed, live=None, trim=0.0060):
        """Koyu çelik levha: bakır kenar ve kabartma. live: içinden elektrik geçen yer (metre, içeride artı); kendi ışığıyla parlar."""
        color, rough, height, metal = self.forged(p, edge, seed, 0.12, trim, pattern, bright=0.10)
        if live is not None:
            hot = smoothstep(-0.0004, 0.0006, live)
            groove = bump(live, -0.0010, 0.0013)
            color = lerp(color * (1 - 0.6 * groove)[:, None], self.glow, hot)
            rough, height, metal = rough + (0.6 - rough) * hot, height - 0.0012 * hot, metal * (1 - hot)
        return color, rough, height, metal

    def shin_guard(self, p, edge, along, a, sign, length):
        """Baldırlık: aşağı bakan bakır oklar, ortasında ışıyan damar."""
        x = np.abs(a) * 0.052
        y = along - 0.35 * length
        step = 0.040
        arrow = y + 0.9 * x
        pattern = np.minimum(np.minimum(self.stripe((arrow % step) - step / 2, 0.0052), x - 0.008), edge - 0.0115)
        live = np.minimum(self.stripe(x + 0.004 * np.abs((y / 0.030) % 2 - 1) - 0.002, 0.0026), edge - 0.014)
        return self.charged(p, edge, pattern, 31 + sign, live)

    def knee_guard(self, p, edge, along, a, sign):
        mark = self.emblem(a * 0.070 / 0.034, -(along + 0.004) / 0.034) * 0.018
        return self.charged(p, edge, None, 41 + sign, np.minimum(mark, edge - 0.009))

    def arm_plate(self, p, edge, along, a):
        x = np.abs(a) * 0.045
        live = np.minimum(scroll(x / 0.034, along / 0.110 - 0.18, 0.034, "bolt") + 0.0003, edge - 0.010)
        return self.charged(p, edge, None, 61, live)

    def cap_paint(self, p, edge, along, a):
        """Omuzluk: iç içe bakır yaylar, ortasında damga."""
        x, y = a * 0.075, along - 0.004
        mark = self.emblem(x / 0.030, -y / 0.030) * 0.016
        r = np.hypot(x, y)
        pattern = np.minimum(np.maximum(self.stripe(r - 0.042, 0.0030), np.where(r > 0.050, self.stripe((r % 0.020) - 0.014, 0.0028), -1)), edge - 0.0115)
        return self.charged(p, edge, pattern, 81, np.minimum(mark, 0.036 - r), 0.0070)

    def cuff_paint(self, p, flat):
        t, _ = self.forearm(p)
        color, rough, height = self.hide_paint(p, np.minimum(np.abs(t - 0.34), np.abs(t - 0.86)) * 0.21, 0.05, seed=5, tone=1.15)
        return color, rough, height, np.zeros(len(p))

    def coil_paint(self, p, flat):
        """Bakır sargı: yan yana ince teller."""
        across = flat[:, 1] - flat[:, 1].max() / 2
        color, rough, height = self.brass_paint(p, 7)
        wire = np.abs(np.cos(across * np.pi / 0.0036))
        return color * (0.45 + 0.65 * wire)[:, None], rough, height + 0.0010 * wire, np.ones(len(p))

    def skirts(self, legs, top):
        """Kemerden sarkanlar: arkada çatallı kısa kuyruk, iki kalçada bakır kenarlı deri levha."""
        waist = self.waist
        middle = [0, self.ring_middle_at(legs, self.j.LeftUpLeg[2]), 0]
        around = lambda angle: Frame(middle, (0, 0, 1), (np.sin(np.radians(angle)), -np.cos(np.radians(angle)), 0))
        surfaces, out = [top.surface(), legs.surface()], []
        lining = lambda p, x, t, edge: (*self.cloth(p, self.black * 0.9, 7), np.zeros(len(p)))
        for name, angle, slant in (("Train1", 152, -0.30), ("Train2", 208, 0.30)):
            out += self.banner(name, around(angle), 0.066, waist - 0.040, 0.46, surfaces, self.tail_cloth, lining, 1, ragged=0.10, slant=slant, weave="canvas", count=9)
        for sign in (1, -1):
            frame = around(sign * 74)
            low, high, span = waist - 0.195, waist - 0.038, 30
            end = lambda a: low - 0.030 * np.exp(-(a / 0.22) ** 2) + 0.040 * (a / np.radians(span)) ** 2

            def leather(p, edge, along, a, seed=21 + sign):
                x = a * 0.15
                pattern = np.minimum(scroll(x / 0.062, (along - low) / 0.140 - 0.02, 0.062, "bolt"), edge - 0.016)
                return self.hide_plate(p, edge, seed, 0.10, 1.2, pattern)

            out.append(self.trail_legs(self.lame(frame, end, high, span, surfaces, 0.008, leather, count=11, rows=3, thick=0.006), waist, 0.16))
        return out

    def tail_cloth(self, p, x, t, edge):
        """Ceketin kumaşından kuyruk: siyah kenar, bakır çizgi, aşağı inen şimşek."""
        color, rough, height = self.cloth(p, self.yellow * 1.02, 1, broad=0.10)
        color = color * (1 + 0.10 * np.cos(x * 7.5) * smoothstep(0, 0.6, t))[:, None]
        bolt = np.minimum(scroll(x / 0.80, 0.98 - t * 0.46 / 0.200, 0.062, "bolt"), edge - 0.018)
        color, rough, height = self.embroidered(color, rough, height, bolt, self.black * 1.2, t * 0.46 + x * 0.06)
        color, rough, height = self.embroidered(color, rough, height, 0.0085 - edge, self.black * 1.35, t * 0.46 + x * 0.06, shine=0.1)
        color, rough, height = self.embroidered(color, rough, height, self.stripe(edge - 0.0105, 0.0016), self.copper, t * 0.46 + x * 0.06)
        return color, rough, height, np.zeros(len(p))
