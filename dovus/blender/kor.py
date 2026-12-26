"""Kor: ateş. Geniş omuzlu, sakallı; yanık deri yelek, omzunda ve göğsünde dövme demir, turuncu şalvar, işlemeli önlük, çizme."""
import numpy as np
from mathutils import Vector

from armor import Frame, unit
from fighters import SIDES, lerp, rgb
from geometry import Piece, bump, smoothstep
from ornament import scroll
from person import Person, both_arms


class Kor(Person):
    """Demirci ocağından çıkmış dövüşçü: yanık deri yelek, tek omuzda dövme demir, tokalı kemer, demirli kolluk, çizme."""
    name, height = "kor", 1.80
    targets = {
        "macrodetails/caucasian-male-young": 0.75,
        "macrodetails/african-male-young": 0.25,
        "macrodetails/universal-male-young-maxmuscle-averageweight": 1.0,
        "macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions": 0.75,
        "head/head-square": 0.5, "chin/chin-width-incr": 0.4, "chin/chin-prominent-incr": 0.35,
        "nose/nose-hump-incr": 0.4, "neck/neck-scale-horiz-incr": 0.75, "neck/neck-scale-depth-incr": 0.35,
        "torso/measure-shoulder-dist-incr": 0.55, "torso/torso-vshape-incr": 0.45, "torso/torso-muscle-pectoral-incr": 0.5,
        "torso/torso-muscle-dorsi-incr": 0.5, "torso/torso-scale-depth-incr": 0.2,
        **both_arms(upperarm_muscle_incr=0.6, upperarm_shoulder_muscle_incr=0.7, lowerarm_muscle_incr=0.55,
                    upperarm_scale_depth_incr=0.35, upperarm_scale_horiz_incr=0.35, lowerarm_scale_depth_incr=0.3, lowerarm_scale_horiz_incr=0.3),
    }
    skin_photo, skin_tint = "skin_middleage_caucasian_male.jpg", (0.86, 0.78, 0.72)
    hair, hair_color, hair_gain, hair_cards = "short01", rgb("2A1D16"), 1.7, True
    beard, brows = 0.95, "eyebrow010"
    wrap_range, wrap_color = (0.72, 1.35), rgb("9A8565")
    brawn, veins, matte, carved = 1.6, 1.5, 1.0, 0.95
    rooted, locks, brow_gain = True, 70, 0.95
    hair_rough, hair_relief, hair_contrast = 0.78, 1.2, 1.5
    embers = True
    orange, gold, dark = rgb("C04A1A"), rgb("CF963A"), rgb("2C2728")
    dyes = ("orange", "gold")

    def pieces(self):
        self.ground = self.body_piece()
        flesh = self.ground.surface()
        pants = self.trousers()
        vest, piping = self.vest(pants)
        boots = self.boots(flesh, pants.surface(), self.shoes("shoes03", self.shoe_paint()), self.shin_guard, self.knee_guard)
        skirts = self.skirts(pants)
        sash = self.sash(self.waist + 0.02, 0.120, 0.010, np.vstack([vest.points, pants.points]), self.dyed("gold", gain=0.80), ends=False)
        belt, metal = self.belt(sash)
        clothes = [pants, vest, *boots]
        # Yeleğin açıklıklarının kenarında ten biraz içeride de sürsün; kol kalkınca boşluk görünmesin.
        ankle = lambda q: (q[:, 2] > 0.035) & (q[:, 2] < 0.15) & (q[:, 1] > self.j.LeftFoot[1] - 0.05)
        inner = lambda q: (self.opening(q) > -0.08) & (q[:, 2] > self.waist + 0.10) | ankle(q)
        foot = lambda q: (self.shin(q) > 0.44) & ~ankle(q)
        # Yeleğin altındaki ten yelekle birlikte gider; omuz oynayınca kenardan taşmaz.
        skin = self.skin(clothes, always=foot, keep=inner).move_with(vest, reach=0.03)
        # Yelekten kola geçişte ten birden değil, yavaş yavaş kola katılır; kol kalkınca koltuk altı katlanmaz.
        skin.soften_weights(lambda q: (np.abs(self.opening(q) - 0.045) < 0.055) & (np.abs(q[:, 0]) > 0.10) & (q[:, 2] > self.waist + 0.10), times=12)
        return [(skin, 6600), (self.eyes(), 700), (self.teeth(), 420), (pants, 2400), (vest, 2200), (piping, None), (sash, None),
                (belt, None), (metal, None), (boots[0], 1500), *((boot, None) for boot in boots[1:]), *self.bracers(flesh), *self.pauldron(flesh, vest, piping), *skirts]

    def paint_skin(self, p, opened, photo):
        """Sol üst kolda alev dövmesi, sağ yanağında eski bir yara izi."""
        color, rough, height = super().paint_skin(p, opened, photo)
        t, a, _ = self.on_arm(p)
        mine = (p[:, 0] > 0) & (t > -0.1) & (t < 0.95)
        ragged = 0.010 * self.noise(p, 130, 2)
        ink = np.zeros(len(p))
        for low, high in ((0.735, 0.775), (0.80, 0.812)):
            ink = np.maximum(ink, smoothstep(low - 0.008, low + 0.008, t + ragged) * smoothstep(high + 0.008, high - 0.008, t + ragged))
        # Diller pazı bandından omuza yükselir; biri uzun, biri kısa.
        cell = a / 45.0
        for shift, tall, wide in ((0.0, 0.50, 0.42), (0.5, 0.30, 0.30)):
            number = np.floor(cell + shift + 0.5)
            x = cell + shift - number
            s = np.clip((0.735 - t) / (tall * (0.85 + 0.25 * np.sin(number * 2.3))), 0, 1.2)
            middle = 0.30 * s ** 2 * np.sin(s * 3.0 + number) + 0.12 * np.sin(s * 7 + number)
            half = wide * np.clip(1 - s, 0, 1) ** 0.8 * np.clip(0.75 + 0.8 * s, 0, 1)
            hollow = np.where(tall > 0.4, 0.42 * wide * np.clip(1 - s / 0.62, 0, 1) ** 0.9, 0)
            off = np.abs(x - middle) + ragged
            ink = np.maximum(ink, smoothstep(0.03, -0.03, off - half) * smoothstep(-0.03, 0.03, off - hollow) * (t < 0.745) * (s < 1))
        ink = ink * mine * np.clip(0.82 + 0.5 * self.noise(p, 60, 2), 0, 1)
        color = lerp(color, color * [0.20, 0.25, 0.28] + [0.010, 0.016, 0.020], 0.86 * ink)
        # Dövmenin içi kor gibi çatlaktır; oyunda kendi ışığıyla parlar.
        fire, glow, _ = self.crust_paint(p, 1.1 * smoothstep(0.55, 0.95, ink), 62, 2, 0.11)
        color, height = lerp(color, glow, fire), height - 0.0007 * fire
        # Yara kaşın ucundan elmacık kemiğine iner; göz çukurunu atlar.
        eye = self.eye["r"]
        s = (eye[2] + 0.036 - p[:, 2]) / 0.080
        off = p[:, 0] - (eye[0] - 0.014 + 0.018 * s) + 0.0014 * self.noise(p, 110)
        scar = bump(off, 0, 0.0013) * smoothstep(0, 0.12, s) * smoothstep(1, 0.85, s) * (np.abs(s - 0.42) > 0.10) * (p[:, 1] < eye[1] + 0.03)
        color = lerp(color, color * 0.55 + [0.40, 0.30, 0.27], scar * 0.55)
        # Bilek, çizmenin içinde kalan koyu çoraptır; ayak bükülünce aradan görünür.
        sock = smoothstep(0.46, 0.44, p[:, 2])
        color = lerp(color, self.char * 1.5, sock)
        # Yumruğa yakın bandaj yanıp kararmıştır.
        t, _ = self.forearm(p)
        singed = smoothstep(1.05, 1.45, t + 0.22 * self.noise(p + 5, 34, 3)) * (t > 0.72) * (t < 1.45)
        color = lerp(color, self.char * 1.8, 0.62 * singed)
        return color, lerp(rough[:, None], 0.95 + 0 * rough[:, None], sock)[:, 0], height - 0.0007 * scar

    def trousers(self):
        """Dar kesim değil, çizmenin üstünde toplanan bol pantolon; dizinde deri yama."""
        waist, hip, knee, foot = self.waist, self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot

        def paint(photo, p, uv):
            light = photo.mean(1)
            # Hazır kumaşın bel altındaki siyah etiketi görünmesin.
            light = np.where((np.abs(uv[:, 0] - 0.098) < 0.02) & (np.abs(uv[:, 1] - 0.542) < 0.013), 0.85, light)
            color = self.orange * np.clip(0.16 + light * 0.86, 0, 1.0)[:, None] * [0.96, 0.90, 0.88]
            # Ateşe yaklaşan paçalar kararmıştır; is yukarı doğru alev gibi tırmanır.
            soot = smoothstep(knee[2] + 0.17, knee[2] - 0.10, p[:, 2] + 0.09 * self.noise(p * [1, 1, 0.35], 16, 3))
            return lerp(color, self.char * 1.8, 0.82 * soot)

        def patches(p, color, rough, height):
            """Deri parçalar: dış yanda uzun şerit, dizde yama. Kenarlarında altın dikiş."""
            line = lambda k: np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[k], knee[k], hip[k]])
            side, back = np.abs(p[:, 0]) - line(0), p[:, 1] - line(1)
            stripe = np.where(side > 0, np.abs(back - 0.008) - 0.030, 9)
            high = p[:, 2] - knee[2] - 0.012
            cap = np.where(back < 0, (np.hypot(side / 0.062, high / 0.088) - 1) * 0.066, 9)
            far = np.minimum(stripe, cap)
            hide, dull, lumps = self.hide_paint(p, far, 0.10 + 0.25 * smoothstep(0.9, 0.5, p[:, 2]), seed=11, tone=0.92)
            around = np.where(cap < stripe, 0.075 * np.arctan2(high, side), p[:, 2])
            hide, lumps = self.stitched(hide, lumps, far + 0.0065, around, self.gold)
            here = smoothstep(0.0012, -0.0012, far)
            rim = bump(far, 0.0015, 0.0022)
            color = lerp(color * (1 - 0.45 * rim)[:, None], hide, here)
            return color, rough + (dull - rough) * here, height * (1 - here) + (lumps + 0.0022) * here, here

        pants = self.wear("outfits", "male_worksuit01", paint, keep=[0], loose=0.004, weave="linen")
        self.ankle_cut(pants.cut((0, 0, waist), (0, 0, 1)), 0.47)
        self.drape_trousers(self.billow(pants, waist, 0.47, 0.030, belly=0.02))
        self.layers[pants.region].patches = patches
        # Paça çizmenin içine girer.
        return self.hug(pants, 0.004, lambda q: smoothstep(0.16, 0.31, self.shin(q)) * (q[:, 2] < knee[2]))

    def opening(self, q):
        """Yelekte kesilecek yer artı (metre): önde V, boyun ve kol evi."""
        waist, arm, neck = self.waist, self.j.LeftArm, self.j.Neck
        side = np.abs(q[:, 0])
        wide = np.interp(q[:, 2], [waist + 0.13, waist + 0.20, waist + 0.32, neck[2]], [-0.01, 0.032, 0.070, 0.092])
        front = wide - side - 1.3 * np.maximum(0, q[:, 1] - (arm[1] - 0.035))
        throat = 0.080 - np.hypot(q[:, 0], q[:, 1] - neck[1] - 0.005)
        throat = np.minimum(throat, q[:, 2] - (neck[2] - 0.030) + 2 * np.maximum(0, arm[1] - q[:, 1]))
        # Kol evi: omuzda dik iner, koltuk altında yana açılır.
        reach = arm[0] - 0.050 + 13 * np.maximum(0, arm[2] - 0.030 - q[:, 2]) ** 2
        return np.maximum(np.maximum(front, throat), side - reach)

    def vest(self, pants):
        """Önü göğse kadar açık, kolsuz deri yelek ve kenarını dönen turuncu biye."""
        waist, arm, neck = self.waist, self.j.LeftArm, self.j.Neck
        opening = self.opening

        def leather(p, flat):
            edge = opening(p)
            low = p[:, 2] - waist
            burnt = 0.55 * smoothstep(0.14, 0.03, low) + 0.35 * smoothstep(0.02, 0.0, np.abs(edge)) + 0.12
            color, rough, height = self.hide_paint(p, edge, burnt)
            side = np.abs(p[:, 0])
            # Dikişler: kenar boyunca, yanlarda ve sırtta kürek kemiğinin altında.
            along = p[:, 2] + 0.7 * p[:, 1]
            flank = np.where(low < arm[2] - waist - 0.13, p[:, 1] - arm[1] - 0.004, 9)
            chest = np.where(p[:, 1] < arm[1], p[:, 2] - (arm[2] - 0.135 - 0.25 * side), 9)
            yoke = np.where(p[:, 1] > arm[1] + 0.02, p[:, 2] - (arm[2] - 0.05 + 0.20 * side), 9)
            for far, way in ((edge + 0.020, along), (flank - 0.008, p[:, 2]), (flank + 0.008, p[:, 2]), (chest, side), (yoke, side)):
                color, height = self.stitched(color, height, far, way, self.gold * 0.95)
            seam = np.minimum(np.minimum(np.abs(flank), np.abs(chest - 0.007)), np.abs(yoke - 0.007))
            color = color * (1 - 0.6 * bump(seam, 0, 0.0018))[:, None]
            return color, rough, height - 0.0014 * bump(seam, 0, 0.0022), np.zeros(len(p))

        vest = self.wear("outfits", "male_casualsuit06", None, keep=self.upper("male_casualsuit06"), loose=0.011)
        vest.trim(lambda q: self.arm_share(vest) - 0.55).subdivide()
        near = lambda q: smoothstep(-0.075, -0.012, opening(q))
        self.hug(vest, 0.0085, lambda q: 0.35 + 0.60 * near(q)).trim(opening).cut((0, 0, waist + 0.01), (0, 0, -1)).largest().even_rim()
        layer = self.layers[vest.region]
        layer.photo, layer.normal, layer.finish = "flat", None, leather
        self.drape(vest, crease=0.8, room=0.007, plain=2, wide=1.05, long=1.05, bend=2.0)
        self.let_go(vest, 0.5)
        front = np.array([0, neck[1] - 0.10, arm[2]])
        piping = self.ribbing(vest, front, 0.011, self.dyed("orange", gain=1.0), 60, thick=0.0045, weave="canvas")
        vest.rim(0.009).tuck(pants)
        vest.tuck(piping, reach=0.014, gap=0.003)
        return vest, piping

    def skirts(self, pants):
        """Kemerden sarkanlar: önde ve arkada ucu yanık, işlemeli kumaş; iki kalçada üst üste ikişer deri levha."""
        waist = self.waist
        middle = [0, self.ring_middle_at(pants, waist - 0.05), 0]
        around = lambda angle: Frame(middle, (0, 0, 1), (np.sin(np.radians(angle)), -np.cos(np.radians(angle)), 0))
        surface = pants.surface()
        out = []
        for name, angle, span, length, tongues in (("Panel1", 0, 0.088, 0.47, 3), ("Train2", 180, 0.105, 0.38, 4)):
            cloth = lambda p, x, t, edge, span=span, length=length: self.burnt_cloth(p, x, t, edge, span, length)
            lining = lambda p, x, t, edge: (self.orange * [0.34, 0.30, 0.34] * (1.0 + 0.4 * self.noise(p, 30, 2))[:, None], np.full(len(p), 0.92), 0.0004 * self.noise(p, 300), np.zeros(len(p)))
            out += self.banner(name, around(angle), span, waist - 0.022, length, [surface], cloth, lining, tongues)
        for sign in (1, -1):
            frame = around(sign * 66)
            round_ = lambda low, end: lambda a: low + 0.030 * (a / np.radians(end)) ** 2
            for low, high, span, lift, seed in ((waist - 0.225, waist - 0.090, 28, 0.007, 21), (waist - 0.130, waist - 0.020, 32, 0.016, 23)):
                def leather(p, edge, along, a, low=low, high=high, seed=seed):
                    x = a * 0.17 / 0.066
                    pattern = np.minimum(scroll(x, (along - low) / 0.11 + 0.35, 0.066), (edge - 0.018)) if seed == 21 else None
                    return self.hide_plate(p, edge, seed + sign, 0.35, 0.95, pattern)
                plate = self.lame(frame, round_(low, span), high, span, [surface], lift, leather, count=9, rows=2, thick=0.006)
                out.append(self.trail_legs(plate, waist, 0.16))
                # Alttaki levhanın köşelerinde perçin.
                studs = Piece(self.bones, self.hard(self.stud_paint))
                here = plate.surface()
                for k in (-0.72, 0.72):
                    a = np.radians(span) * k
                    self.rivets(studs, [self.spot(frame, a, low + 0.036, [here])], [frame.out(np.array([a]))[0]], 0.0058, 0.0040)
                out.append(self.trail_legs(studs, waist, 0.16))
        return [(piece, None) for piece in out]

    def burnt_cloth(self, p, x, t, edge, span, length):
        """Turuncu kumaş: altın işleme, iki yanında şerit; ucuna doğru kararır, yırtığın kenarı kor gibi yanar."""
        weave = self.noise(np.column_stack([x * span * 420, t * length * 60, 0 * t])) + self.noise(np.column_stack([x * span * 60, t * length * 420, 0 * t + 5]))
        fold = np.cos(x * 7.5) * smoothstep(0, 0.6, t)
        color = self.orange * (0.86 + 0.07 * weave + 0.12 * fold + 0.16 * self.noise(p, 14, 3))[:, None]
        rough, height = np.full(len(p), 0.86), 0.00016 * weave
        size = span * 0.72
        pattern = scroll(x / 0.72, t * length / (size * 1.55) + 0.2, size)
        side = (1 - np.abs(x)) * span
        line = np.maximum(smoothstep(0.0028, 0.0020, np.abs(side - 0.0125)), smoothstep(0.0012, 0.0006, np.abs(side - 0.0075)))
        gold = np.maximum(smoothstep(-0.0003, 0.0004, pattern), line)
        thread = 0.5 + 0.5 * np.cos((x * span * 0.6 + t * length) * 2 * np.pi / 0.0016)
        color = lerp(color * (1 - 0.45 * bump(pattern, -0.0006, 0.0012))[:, None], self.gold * (0.80 + 0.30 * thread)[:, None], gold)
        rough, height = rough - 0.34 * gold, height + (0.0007 + 0.0002 * thread) * gold
        ash = smoothstep(0.42, 0.98, t + 0.16 * self.noise(p, 13, 3))
        color = lerp(color, self.char * (1.2 + 0.5 * self.noise(p, 40, 2))[:, None], 0.90 * ash)
        # Yanan kenar: en dışta kül, hemen içinde kor.
        ember = bump(edge + 0.0025 * self.noise(p, 90, 2), 0.0040, 0.0028) * smoothstep(0.55, 0.75, t) * smoothstep(-0.25, 0.25, self.noise(p, 30, 2))
        color = lerp(color, np.array([1.0, 0.40, 0.05]), smoothstep(0.35, 0.75, ember))
        return color, rough + 0.10 * ash, height, np.zeros(len(p))

    @property
    def thread(self):
        return self.gold * 0.9

    def shin_guard(self, p, edge, along, a, sign, length):
        """Baldırlık: üstünde alev dalları, bileğe doğru kor çatlakları."""
        pattern = np.minimum(scroll(a / np.radians(50), (along - 0.300 * length) / 0.115 + 0.45, 0.046), edge - 0.0125)
        fire = 0.75 * smoothstep(0.62, 0.95, along / (0.925 * length)) * (np.abs(a) < 1.2)
        return self.forged(p, edge, 31 + sign, 0.30, 0.0065, np.where(along < 0.70 * length, pattern, -0.01), fire, 48)

    def knee_guard(self, p, edge, along, a, sign):
        """Dizlik: ortasında damgası."""
        r = np.hypot(a * 0.075, along + 0.004)
        pattern = np.minimum(np.maximum(0.0035 - np.abs(r - 0.030), self.emblem(a * 0.075 / 0.024, -(along + 0.004) / 0.024) * 0.010), edge - 0.010)
        return self.forged(p, edge, 41 + sign, 0.30, 0.0065, pattern)

    @staticmethod
    def emblem(x, y):
        """Kor'un damgası: üç dilli ateş. Artı: içerisi. x, y: -1..1."""
        def tongue(x, y, wide, tall, lean):
            t = np.clip((y + 0.80) / tall, 0, 1)
            middle = lean * np.sin(t * np.pi * 0.9) + 0.55 * lean * t
            half = wide * np.sqrt(np.clip(t * 5, 0, 1)) * (1 - t) ** 0.85
            return np.where((t > 0) & (t < 1), half - np.abs(x - middle), -1)
        big = tongue(x, y, 0.34, 1.70, 0.10)
        left, right = tongue(x + 0.42, y - 0.06, 0.20, 1.05, -0.20), tongue(x - 0.42, y - 0.06, 0.20, 1.20, 0.20)
        return np.maximum(np.maximum(big, left), right)

    def bracers(self, flesh):
        """Deri kolluk, üstünde dört demir dilim ve iki kayış. Dilimlerin arasında kor yanar."""
        hide = self.hard(lambda p, flat: self.bracer_paint(p))
        strap = self.hard(self.strap_paint(0.016))
        iron = self.hard(lambda p, flat: (*self.iron_paint(p, self.bar_edge(flat), 0.35, seed=7), np.ones(len(p))))
        cuffs, straps, irons = (Piece(self.bones, k) for k in (hide, strap, iron))
        for side, sign in SIDES:
            frame, length = self.limb(f"{side}ForeArm", f"{side}Hand")
            start, end = 0.20 * length, 0.86 * length
            cuff = self.tube(hide, frame, [(start + 0.004, 0.000), (start, 0.0065), (start + 0.003, 0.0095), (start + 0.012, 0.0095), (start + 0.016, 0.0070), (0.38 * length, 0.0065),
                                           (0.55 * length, 0.0065), (0.72 * length, 0.0070), (end - 0.014, 0.0070), (end - 0.011, 0.0092), (end - 0.002, 0.0092), (end, 0.006), (end - 0.004, 0.0)], [flesh], 18)
            cuff.hold_on(self.ground)
            here = cuff.surface()
            # Demirler kameraya bakan yandadır; sol kolda bu, kolun iç yanıdır.
            outer = np.radians(150 if sign > 0 else 105)
            for k in (-1.5, -0.5, 0.5, 1.5):
                middle = outer + k * np.radians(40)
                half = np.radians(15)
                bar = self.plate(iron, frame, [(start + 0.026, -0.002), (start + 0.024, 0.0035), (start + 0.030, 0.0055), (0.5 * (start + end), 0.0060), (end - 0.030, 0.0050), (end - 0.024, 0.0032), (end - 0.026, -0.002)],
                                 middle + np.linspace(-half, half, 4), [here], thick=0.005, soft=0, rise=lambda h, a, m=middle: 0.0035 * np.cos((a - m) / half * 1.2))
                irons.absorb(bar.hold_on(self.ground))
            for at in (0.33, 0.73):
                belt = self.tube(strap, frame, [(at * length + h, out) for h, out in ((-0.009, -0.001), (-0.009, 0.0070), (-0.007, 0.0084), (0.007, 0.0084), (0.009, 0.0070), (0.009, -0.001))], [here], 18, soft=0, tight=True)
                straps.absorb(belt.hold_on(self.ground))
            cuffs.absorb(cuff)
        # Sol pazıda dar deri bant.
        frame, length = self.limb("LeftArm", "LeftForeArm")
        ring = self.tube(strap, frame, [(0.84 * length + h, out) for h, out in ((-0.009, 0.0), (-0.009, 0.0035), (0.0, 0.0050), (0.009, 0.0035), (0.009, 0.0))], [flesh], 18, tight=True)
        straps.absorb(ring.hold_on(self.ground))
        return [(cuffs, None), (straps, None), (irons, None)]

    def bracer_paint(self, p):
        t, _ = self.forearm(p)
        color, rough, height = self.hide_paint(p, np.minimum(np.abs(t - 0.20), np.abs(t - 0.86)) * 0.26, 0.2, seed=5)
        # İki kayışın arası: demirlerin altındaki kor tabakası.
        coal = smoothstep(0.35, 0.40, t) * smoothstep(0.71, 0.66, t)
        fire, glow, burnt = self.crust_paint(p, 1.2 * coal, 72, 5, 0.17)
        color = lerp(lerp(color, self.char, 0.85 * coal), glow, fire)
        return color, lerp(rough[:, None], 0.9 + 0 * rough[:, None], coal)[:, 0], height - 0.0012 * fire + 0.0010 * coal * (1 - burnt), np.zeros(len(p))

    @staticmethod
    def bar_edge(flat):
        return np.minimum(flat[:, 0], 9)

    def pauldron(self, flesh, vest, piping):
        """Arkadaki (kameraya bakan) omuzda üst üste binen üç dövme demir levha ve göğsü çapraz geçen kayış."""
        side, sign = "Right", -1
        frame, length = self.limb(f"{side}Arm", f"{side}ForeArm")
        up = np.array([sign * 0.62, 0.0, 0.78])
        frame = Frame(frame.origin, frame.way, up)
        body = [flesh]

        def iron(p, flat):
            along, angle, far = frame.measure(p)
            edge = np.minimum(0.058 - along, along + 0.100)
            pattern = np.minimum(scroll(angle / np.radians(62), (along + 0.075) / 0.118 + 0.30, 0.062), edge - 0.014)
            return self.forged(p, edge, 1, 0.30, 0.008, pattern)

        def ember(p, edge, along, a):
            return self.forged(p, edge, 2, 0.35, 0.007, None, 0.95 * np.clip(0.75 + 0.8 * self.noise(p, 12, 2), 0, 1), 40)

        layer = self.hard(iron)
        ridge = lambda h, a: 0.010 * np.exp(-(a / np.radians(9)) ** 2) * smoothstep(0.055, 0.01, h) * smoothstep(-0.085, -0.03, h)
        plates = []
        lower = []
        for (low, high), wide, lift, share in (((0.074, 0.150), 84, 0.010, {"RightArm": 1.0}), ((0.032, 0.104), 94, 0.017, {"RightArm": 0.85, "RightShoulder": 0.15}),
                                               ((-0.088, 0.058), 108, 0.025, {"RightArm": 0.60, "RightShoulder": 0.40})):
            top = low < 0
            weights = self.bone_weights(**share)
            if top:
                # En üst levhanın boyna bakan kenarı yukarı kalkar; boynu korur.
                rows = [(low, 0.004), (low - 0.010, 0.030), (low - 0.006, 0.034), (low + 0.002, 0.031), (low + 0.018, 0.020),
                        *((low + (high - low) * t, lift + 0.004 * t) for t in (0.36, 0.54, 0.74)),
                        (high - 0.011, lift + 0.005), (high - 0.009, lift + 0.0085), (high - 0.002, lift + 0.0085), (high, lift + 0.006), (high - 0.003, lift - 0.001)]
                plate = self.plate(layer, frame, rows, np.radians(np.linspace(-wide, wide, 17)), body, thick=0.007, soft=3, rise=ridge)
                plates.append(self.bound(plate, weights))
                crown = plate.surface()
            else:
                # Alttaki levhaların ortası dirseğe doğru sivrilir, iki ucu kısalır.
                point = lambda a, high=high, wide=wide: high + 0.020 * np.exp(-(a / np.radians(24)) ** 2) - 0.022 * (np.abs(a) / np.radians(wide)) ** 3
                plate = self.lame(frame, low, point, wide, body, lift, ember, count=17, rows=2, thick=0.007, rim=0.007, raised=0.003, soft=4)
                lower.append(self.bound(plate, weights))
                high = high - 0.020
            # Levhayı kayışa bağlayan perçinler.
            for a in np.radians([-wide * 0.72, wide * 0.72]):
                at = self.spot(frame, a, high - 0.026, [plate.surface()], outside=False)
                studs = self.rivets(Piece(self.bones, layer), [at], [frame.out(np.array([a]))[0]], 0.0062, 0.0042)
                plates.append(self.bound(studs, weights))
        # Tepede üç kısa, kıvrık diken.
        for along, tall, wide in ((-0.052, 0.046, 0.030), (-0.012, 0.064, 0.036), (0.028, 0.048, 0.030)):
            at = self.spot(frame, 0.02, along, [crown], outside=False)
            thorn = self.spike(Piece(self.bones, self.hard(lambda p, flat: (*self.iron_paint(p, None, 0.45, 3, 0.25), np.ones(len(p))))), at, frame.front + 0.35 * frame.way, tall, wide, bend=-0.35 * frame.way)
            lower.append(self.bound(thorn, self.bone_weights(RightArm=0.60, RightShoulder=0.40)))
        irons = Piece(self.bones, layer)
        for plate in plates:
            irons.absorb(plate)
        guard = self.breast_guard(flesh, vest, piping)

        # Kayış omuzdan karşı koltuk altına iner, sırttan döner.
        over, under = np.array([sign * 0.095, 0.0, self.j.RightArm[2] + 0.03]), np.array([-sign * 0.155, 0.0, self.j.RightArm[2] - 0.225])
        way = unit(np.cross(under - over, [0, 1, 0]))
        strap_frame = Frame((over + under) / 2 + [0, self.j.Spine1[1] - 0.01, 0], way, (0, -1, 0))
        strap = self.band(self.hard(self.strap_paint(0.040)), strap_frame, 0.040, 0.0048, [flesh, vest.surface(), guard.surface()], 52)
        strap.hold_on(vest)
        here = strap.surface()
        at = self.spot(strap_frame, 0.62, 0, [here])
        out = np.array(here.find_nearest(Vector(at))[1])
        buckle = Piece(self.bones, self.hard(lambda p, flat: (*self.iron_paint(p, None, 0.1, bright=0.35), np.ones(len(p)))))
        self.buckle(buckle, at, out, np.cross(way, out), 0.046, 0.054, 0.006)
        self.held(buckle, vest, at)
        return [(irons, None), *((piece, None) for piece in lower), (guard, None), (strap, None), (buckle, None)]

    def breast_guard(self, flesh, vest, piping):
        """Sağ göğsü örten kabartmalı demir levha; omuzluğun kayışı onu da tutar."""
        arm = self.j.RightArm
        angle = np.radians(-36)
        frame = Frame([0, self.j.Spine2[1] - 0.045, 0], (0, 0, 1), (np.sin(angle), -np.cos(angle), 0))
        low = lambda a: arm[2] - 0.170 + 0.035 * (np.abs(a) / 0.6) ** 2.2 - 0.016 * np.exp(-((a - 0.05) / 0.22) ** 2)
        high = lambda a: arm[2] - 0.004 - 0.045 * smoothstep(-0.05, -0.60, a) - 0.010 * smoothstep(0.1, 0.6, a)

        def iron(p, edge, along, a):
            # Desen levhanın ortasından iki yana açılır.
            pattern = np.minimum(scroll(a / 0.52, (along - arm[2] + 0.170) / 0.125 + 0.32, 0.085), edge - 0.0135)
            return self.forged(p, edge, 51, 0.25, 0.0075, pattern)

        dome = lambda h, a: 0.011 * np.exp(-((h - arm[2] + 0.085) / 0.055) ** 2 - (a / 0.45) ** 2)
        plate = self.lame(frame, low, high, 32, [flesh, vest.surface(), piping.surface()], 0.0140, iron, count=15, rows=6, thick=0.006, soft=3, rise=dome)
        # Yelek göğüsle birlikte gerilir; levha da onunla gider, yoksa kol açılınca içine gömülür.
        plate.hold_on(vest).soften_weights(lambda q: np.ones(len(q), bool), times=8)
        return plate
