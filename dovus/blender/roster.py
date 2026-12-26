"""Oyundaki dövüşçüler: vücut ölçüleri, yüz, saç, kıyafet ve renkler.

Kor    : ateş. Geniş omuzlu, sakallı; yanık deri yelek, sağ omuzda dövme demir, turuncu şalvar, altın kuşak, çizme.
Poyraz : rüzgâr. İnce, saçı tepede topuz; turkuaz ceket, lacivert pantolon.
Derya  : su. Atletik kadın; koyu mavi tunik, örgülü saçında mavi tutamlar.
Toprak : kaya. İri, yaşlı, kır sakallı; toprak rengi iş tulumu.
Şimşek : yıldırım. Çevik kadın; sarı ceket, siyah spor kıyafet, sarı kısa saç.
Ayaz   : buz. Soluk tenli, beyaz saçlı; buz rengi takım elbise.
"""
import numpy as np
from mathutils import Vector

from armor import Frame, unit
from fighters import SIDES, Fighter, lerp, rgb
from geometry import Piece, bump, smoothstep
from ornament import scroll
from wardrobe import sample


def both_eyes(**changes):
    return {f"eyes/{side}-eye-{name.replace('_', '-')}": v for side in "lr" for name, v in changes.items()}


def both_arms(**changes):
    return {f"arms/{side}-{name.replace('_', '-')}": v for side in "lr" for name, v in changes.items()}


def black_shoes(photo, p, uv):
    """Ayakkabının üstünden görünen açık renk çorap da koyu olsun."""
    return photo * np.clip(0.42 / np.maximum(photo.mean(1), 1e-3), 0.12, 1)[:, None] ** 2


def leather(photo, p, uv):
    """Koyu kahverengi, yıpranmış deri."""
    return rgb("6B4428") * np.clip(0.25 + photo.mean(1) * 1.1, 0, 1.3)[:, None]


class Person(Fighter):
    brows, lashes = "eyebrow001", "eyelashes01"
    hair, hair_photo = "short01", "dye"
    hair_gain = 1.0
    hair_cards = False  # Saç üst üste binen ince şeritlerse True; hepsi dışa baktırılır.
    strand_budget = (4200, 160, 220, None)

    def dye_hair(self, photo):
        light = photo.mean(1)
        if self.hair_contrast != 1:
            middle = light.mean()
            light = middle * (light / middle) ** self.hair_contrast
        return self.hair_color * np.clip(light * self.hair_gain, 0, 2.2)[:, None]

    def strand_pieces(self):
        out = []
        for kind, name, dye in (("hair", self.hair, self.dye_hair), ("eyebrows", self.brows, None), ("eyelashes", self.lashes, None)):
            piece, source = self.strands(kind, name)
            if kind == "hair":
                if self.hair_cards:
                    piece.face_away([0, self.j.Head[1], self.eye["l"][2]])
                self.swinging_hair(piece)
            photo = source.get(self.hair_photo if kind == "hair" else "diffuse") or source["diffuse"]
            brow = self.beard_color * (2.4 if self.rooted else 0.75)
            out.append((piece, photo, dye or (lambda texels, c=brow: np.tile(c, (len(texels), 1)))))
        if self.locks:
            out.append((self.lock_pieces(), self.lock_photo(), lambda photo: self.hair_color * photo.mean(1)[:, None] * self.hair_gain))
        return out

    def upper(self, name):
        """Takımın üst parçasının sırası (en yukarıdaki parça)."""
        garment = self.wardrobe.item("outfits", name)
        z = garment.fit(self.points)[:, 2]
        tops = [max(z[v] for i in g for v in garment.faces[i]) for g in garment.components()]
        return [int(np.argmax(tops))]

    @property
    def waist(self):
        return self.j.Hips[2] + 0.10

    def ankle_cut(self, piece, amount):
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "Leg"), getattr(self.j, side + "Foot")
            piece.cut(a + (b - a) * amount, b - a, lambda c, s=sign: c.x * s > 0 and c.z < 0.45)
        return piece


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
        boots = self.boots(flesh, pants)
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

    def stud_paint(self, p, flat):
        color, rough, height = self.brass_paint(p, 4)
        return color * 1.1, rough, height, np.ones(len(p))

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

    def boots(self, flesh, pants):
        """Topuklu ayakkabı, üstünde baldıra kadar koncu, dövme demir baldırlık, iki tokalı kayış ve dizlik."""
        shoes = self.wear("shoes", "shoes03", None, keep=[0, 1])  # Çorabı ve bağcığı almaz.
        # Topuk yerin altında kalmasın: tabanı yere çeker, bileği yerinde bırakır.
        q = shoes.points
        low = q[:, 2].min()
        q[:, 2] = np.where(q[:, 2] < 0.09, 0.09 * (q[:, 2] - low) / (0.09 - low), q[:, 2])
        shoes.points = q

        def upper(p, flat):
            color, rough, height = self.hide_paint(p, None, 0.35 + 0.4 * smoothstep(0.08, 0.02, p[:, 2]), seed=3, tone=0.8)
            sole = smoothstep(0.019, 0.016, p[:, 2])
            color = lerp(color, self.char * 1.2, sole)
            toe = (p[:, 1] - self.j.LeftToeBase[1]) + 0.022
            cap = smoothstep(0.002, -0.002, toe) * (1 - sole)
            iron, dull, dents = self.iron_paint(p, toe, 0.25, seed=5)
            color, height = self.stitched(color, height, np.where(p[:, 2] > 0.02, p[:, 2] - 0.026, 9), p[:, 1] + p[:, 0], self.hide_worn)
            return lerp(color, iron, cap), rough + 0.25 * sole * (1 - rough) + (dull - rough) * cap, height + (dents - height) * cap, cap

        layer = self.layers[shoes.region]
        layer.photo, layer.normal, layer.finish = "flat", None, upper
        shoes.rim(0.004)
        shaft_layer = self.hard(self.shaft_paint)
        strap_layer = self.hard(self.strap_paint(0.024))
        iron_layer = self.hard(lambda p, flat: (*self.iron_paint(p, None, 0.15, bright=0.35), np.ones(len(p))))
        shafts, straps, irons = (Piece(self.bones, k) for k in (shaft_layer, strap_layer, iron_layer))
        guards, cloth = [], pants.surface()
        for side, sign in SIDES:
            frame, length = self.limb(f"{side}Leg", f"{side}Foot")
            top, end = 0.40 * length, length + 0.004
            lift = [(top + 0.006, 0.003), (top - 0.002, 0.014), (top, 0.0190), (top + 0.018, 0.0185), (top + 0.022, 0.0125), (0.62 * length, 0.012), (0.80 * length, 0.013),
                    (0.92 * length, 0.011), (0.96 * length, 0.005), (end + 0.012, 0.002)]
            shaft = self.tube(shaft_layer, frame, lift, [flesh], 18, soft=1)
            shaft.hold_on(self.ground)
            leaf = lambda top, tall, wide: lambda a: top - tall * np.exp(-(a / np.radians(wide)) ** 2)
            ridge = lambda h, a: 0.007 * np.exp(-(a / np.radians(11)) ** 2)
            low, high = 0.300 * length, 0.925 * length

            def shin_guard(p, edge, along, a, sign=sign):
                pattern = np.minimum(scroll(a / np.radians(50), (along - low) / 0.115 + 0.45, 0.046), edge - 0.0125)
                fire = 0.75 * smoothstep(0.62, 0.95, along / high) * (np.abs(a) < 1.2)
                return self.forged(p, edge, 31 + sign, 0.30, 0.0065, np.where(along < 0.70 * length, pattern, -0.01), fire, 48)

            guard = self.lame(frame, leaf(low, 0.050, 26), leaf(high, -0.012, 30), 62, [shaft.surface(), cloth], 0.0065, shin_guard, count=13, rows=4, rise=ridge)
            guards.append(guard.hold_on(shaft))
            here = shaft.surface()
            around = [here, guard.surface()]
            # Dizlik diz bükülünce yarı yarıya döner; iki yanı birbirinden kopmaz.
            hip, knee = getattr(self.j, f"{side}UpLeg"), getattr(self.j, f"{side}Leg")
            joint = Frame(knee, unit(self.points_end(side) - hip), (0, -1, 0))

            def knee_guard(p, edge, along, a, sign=sign):
                r = np.hypot(a * 0.075, along + 0.004)
                pattern = np.minimum(np.maximum(0.0035 - np.abs(r - 0.030), self.emblem(a * 0.075 / 0.024, -(along + 0.004) / 0.024) * 0.010), edge - 0.010)
                return self.forged(p, edge, 41 + sign, 0.30, 0.0065, pattern)

            shield = lambda end, curve, point: lambda a: end + curve * (a / np.radians(50)) ** 2 - point * np.exp(-(a / np.radians(22)) ** 2)
            dome = lambda h, a: 0.014 * np.exp(-(h / 0.040) ** 2 - (a / 0.75) ** 2)
            cap = self.lame(joint, shield(-0.044, 0.030, 0.026), shield(0.050, -0.030, -0.018), 50, [cloth], 0.008, knee_guard, count=11, rows=4, rise=dome)
            guards.append(self.bound(cap, self.bone_weights(**{f"{side}UpLeg": 0.5, f"{side}Leg": 0.5})))
            for at in (0.56, 0.88):
                strap = self.tube(strap_layer, frame, [(at * length + h, out) for h, out in ((-0.012, -0.001), (-0.012, 0.003), (-0.010, 0.0042), (0.010, 0.0042), (0.012, 0.003), (0.012, -0.001))], around, 22, soft=0, tight=True)
                strap.hold_on(shaft)
                buckle = Piece(self.bones, iron_layer)
                angle = sign * np.radians(62)
                spot = self.spot(frame, angle, at * length, [strap.surface()], outside=False)
                out = frame.out(np.array([angle]))[0]
                self.buckle(buckle, spot, out, np.cross(frame.way, out), 0.026, 0.032)
                self.held(buckle, shaft, spot)
                irons.absorb(buckle)
                straps.absorb(strap)
            shafts.absorb(shaft)
        return [shoes, shafts, straps, irons, *guards]

    def points_end(self, side):
        return getattr(self.j, f"{side}Foot")

    def shaft_paint(self, p, flat):
        t = self.shin(p)
        color, rough, height = self.hide_paint(p, None, 0.25 + 0.3 * smoothstep(0.75, 1.0, t), seed=3, tone=0.8)
        side = np.where(p[:, 0] > 0, 1, -1)
        back = p[:, 1] - (self.j.LeftLeg[1] + (self.j.LeftFoot[1] - self.j.LeftLeg[1]) * t)
        middle = np.abs(p[:, 0]) - (self.j.LeftLeg[0] + (self.j.LeftFoot[0] - self.j.LeftLeg[0]) * t)
        seam = np.where(back > 0, middle, 9)
        for far in (seam - 0.007, seam + 0.007):
            color, height = self.stitched(color, height, far, p[:, 2], self.gold * 0.9)
        return color * (1 - 0.6 * bump(seam, 0, 0.002))[:, None], rough, height - 0.0014 * bump(seam, 0, 0.0022), np.zeros(len(p)) * side

    def strap_paint(self, tall):
        """Kayış: iki kenarında dikiş, ortasında delikler. tall: genişliği (metre)."""
        def paint(p, flat):
            # Kesit alttan başlar; üst yüzün ortası profilin ortasıdır.
            across = flat[:, 1] - flat[:, 1].max() / 2
            color, rough, height = self.hide_paint(p, np.abs(across) - tall / 2, 0.12, seed=9, tone=1.25)
            color, height = self.stitched(color, height, np.abs(across) - tall / 2 + 0.0045, flat[:, 0], self.hide_worn * 1.15, step=0.006)
            return color, rough, height, np.zeros(len(p))
        return paint

    def belt(self, sash):
        """Geniş kemer, önünde ocak ateşi kabartmalı demir toka, yanlarında perçin."""
        tall = 0.066
        frame = Frame([0, self.ring_middle(sash), self.waist + 0.018], (0, 0, 1), (0, -1, 0))
        layer = self.hard(self.strap_paint(tall))
        belt = self.band(layer, frame, tall, 0.006, [sash.surface()], 44).hold_on(sash)
        here = belt.surface()

        at = self.spot(frame, 0.0, 0, [here])
        out = np.array([0, -1, 0])

        def iron(p, flat):
            q = p - at
            plate = (np.abs(q[:, 0]) < 0.06) & (q[:, 1] < 0.03)
            r = np.hypot(q[:, 0], q[:, 2])
            color, rough, height = self.iron_paint(p, np.where(plate, r - 0.040, 9), 0.15, bright=np.where(plate, 0, 0.35))
            flame = self.emblem(q[:, 0] / 0.030, q[:, 2] / 0.030) * plate
            ring = bump(r, 0.0345, 0.0016) * plate
            gilt = np.clip(smoothstep(-0.02, 0.03, flame) + ring, 0, 1)
            color = lerp(color * (1 - 0.45 * plate * (r < 0.034))[:, None], self.brass * (1.05 + 0.2 * self.noise(p, 90))[:, None], gilt)
            return color, rough - 0.12 * gilt, height + 0.0026 * smoothstep(-0.05, 0.07, flame) + 0.0016 * ring, np.ones(len(p))

        metal = Piece(self.bones, self.hard(iron))
        self.medal(metal, at, out, (0, 0, 1), ((0.012, 0.0125), (0.030, 0.0105), (0.036, 0.0085), (0.0385, 0.0115), (0.0425, 0.0110), (0.0440, 0.006), (0.0435, -0.004)), 20, squeeze=1.0, corner=0.05)
        self.held(metal, sash, at)
        studs = Piece(self.bones, metal.region)
        angles = np.radians([s * a for a in (42, 58, 74, 90, 106) for s in (1, -1)])
        for a in angles:
            for h in (-0.017, 0.017):
                self.rivets(studs, [self.spot(frame, a, h, [here])], [frame.out(np.array([a]))[0]], 0.0052, 0.0034)
        studs.hold_on(sash)
        metal.absorb(studs)
        return belt, metal

    @staticmethod
    def ring_middle_at(piece, z):
        """Parçanın verilen boydaki kesitinin ortası (önden arkaya)."""
        q = piece.points[np.abs(piece.points[:, 2] - z) < 0.03]
        return float((q[:, 1].min() + q[:, 1].max()) / 2)

    @staticmethod
    def ring_middle(piece):
        q = piece.points
        return (q[:, 1].min() + q[:, 1].max()) / 2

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
    hair, hair_color, hair_gain = "rehmanpolanski_hair_bun_brown", rgb("29252B"), 1.5
    brows = "eyebrow002"
    wrap_color, wrap_range = rgb("2B3A48"), (0.22, 0.98)
    teal, lime, navy = rgb("1B7F7B"), rgb("A9C24C"), rgb("26344A")
    dyes = ("teal", "lime")
    fingers = 1

    def pieces(self):
        waist = self.waist

        def coat(photo, p, uv):
            light = photo.mean(1)
            trim = smoothstep(0.965, 0.985, light)
            return lerp(self.teal * (0.15 + light * 0.9)[:, None], self.lime * light[:, None], trim)

        jacket = self.wear("outfits", "mindfront_kimono", coat, keep=[0], crush=0.6, shaded=0.55, weave="linen")
        self.follow_legs(jacket, waist, 0.22)
        jacket.drop_flap()
        jacket.inflate(lambda q: 0.004 + smoothstep(waist - 0.02, waist - 0.14, q[:, 2]) * (np.abs(q[:, 0]) < 0.30) * np.where(q[:, 1] > 0, 0.040, 0.024))
        self.wide_sleeves(jacket.cut((0, 0, waist - 0.27), (0, 0, -1)), 0.94, 0.62)
        neck = self.j.Neck[2] - 0.10
        self.drape(jacket, bend=0.15, pinned=lambda q, edge: edge & (q[:, 2] > neck) | (np.abs(q[:, 2] - waist) < 0.02))
        arm = self.j.LeftArm
        jacket.soften_weights(lambda q: (np.abs(q[:, 0]) > arm[0] * 0.7) & (np.abs(q[:, 0]) < arm[0] + 0.12) & (q[:, 2] < arm[2] - 0.05) & (q[:, 2] > waist + 0.10), 6)
        belt = self.wear("outfits", "mindfront_kimono", self.dyed("lime", gain=0.95), keep=[1], weave="linen")
        # Hazır kuşağın uçları ceketin içine girer; yerlerine sallanan uçlar takılır.
        belt.inflate(lambda q: np.full(len(q), 0.006))
        q = belt.points
        knot = min(q[q[:, 2] > np.median(q[:, 2]) - 0.02], key=lambda p: p[1])
        belt.cut(knot - [0, 0, 0.035], (0, 0, -1), lambda c: c.y < 0 and abs(c.x) < 0.10)
        self.tails(belt, knot + [0, 0.012, 0], np.array([0, -1, 0]), ((-0.016, 0.33, -0.12), (0.018, 0.27, 0.18)), 0.017)
        pants = self.wear("outfits", "male_elegantsuit01", self.dyed("navy", 0.30, 0.9), keep=[1], weave="canvas")
        self.drape_trousers(pants, bend=0.2)
        pants.tuck(jacket, gap=0.024).move_with(jacket)
        jacket.rim(0.010)
        shoes = self.wear("shoes", "shoes04", black_shoes, photo="diffuse", rough=0.45)
        return [(self.skin([jacket, pants, shoes], keep=self.in_sleeve), 5200), (self.eyes(), 700), (self.teeth(), 420), (jacket, 3000), (belt, 900),
                (pants, 1500), (shoes, 1500)]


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
    hair, hair_photo, hair_color = "elvs_reverse_french_braid_bun", "diffuse", rgb("241C1E")
    brows, lashes = "eyebrow006", "eyelashes02"
    wrap_color, wrap_range, ankle_wraps = rgb("C9E4EA"), (0.30, 1.0), True
    blue, aqua, night = rgb("1F4A94"), rgb("63BECB"), rgb("1B2740")
    dyes = ("blue", "aqua")

    def dye_hair(self, photo):
        # Fotoğraftaki mor tutamlar deniz mavisine döner, gerisi koyu kahve kalır.
        violet = smoothstep(0.06, 0.25, photo[:, 2] - photo[:, 1])
        light = np.clip(photo.mean(1), 0, 1)
        return lerp(rgb("3A2A26") * (0.35 + 2.0 * light)[:, None], rgb("2FB4DC") * (0.45 + 1.1 * light)[:, None], violet)

    def pieces(self):
        waist = self.waist

        def silk(photo, p, uv):
            color = self.blue * np.clip(0.15 + photo.mean(1) * 1.35, 0, 1.7)[:, None]
            hem = smoothstep(waist - 0.235, waist - 0.24, p[:, 2])
            return lerp(color, self.aqua * 0.95, hem)

        tunic = self.wear("outfits", "toigo_halter_dress_midi", silk, rough=0.66, loose=0.008, weave="silk")
        tunic.inflate(lambda q: smoothstep(waist, waist - 0.10, q[:, 2]) * np.where(q[:, 1] > 0, 0.030, 0.014))
        self.follow_legs(tunic, waist, 0.22)
        tunic.cut((0, 0, waist - 0.265), (0, 0, -1))
        chest = self.j.Spine2[2] - 0.05
        self.drape(tunic, bend=0.06, wide=1.04, room=0.010, plain=14, crease=0.7, pinned=lambda q, edge: edge & (q[:, 2] > chest) | (np.abs(q[:, 2] - waist) < 0.03))
        # Askılar omuzda alttaki kıyafetin üstünde kalsın.
        tunic.inflate(lambda q: 0.007 * smoothstep(chest - 0.06, chest + 0.02, q[:, 2]))

        def tights(photo, p, uv):
            light = photo.mean(1)
            return lerp(self.night * (0.5 + np.minimum(light, 0.3) * 1.2)[:, None], self.aqua * 0.9, smoothstep(0.12, 0.3, photo[:, 0] - photo[:, 2]))

        under = self.wear("outfits", "female_sportsuit01_racer", tights, keep=[0], photo="diffuse", rough=0.62, weave="jersey")
        legs = self.wear("outfits", "female_sportsuit01_racer", tights, keep=[1], photo="diffuse", rough=0.62, loose=0.002, weave="jersey")
        self.ankle_cut(legs, 0.80)
        under.tuck(tunic)
        legs.tuck(tunic, reach=0.06, gap=0.016).move_with(tunic, reach=0.06)
        tunic.rim(0.008)
        sash = self.sash(waist + 0.015, 0.085, 0.010, tunic.points, self.dyed("aqua"), -0.4)
        return [(self.skin([tunic, legs, under]), 6200), (self.eyes(), 700), (self.teeth(), 420), (tunic, 2200), (under, 900), (legs, 1500), (sash, None)]


class Toprak(Person):
    name, height = "toprak", 1.90
    targets = {
        "macrodetails/caucasian-male-old": 0.45, "macrodetails/caucasian-male-young": 0.55,
        "macrodetails/universal-male-young-maxmuscle-maxweight": 0.55,
        "macrodetails/universal-male-young-maxmuscle-averageweight": 0.45,
        "macrodetails/proportions/male-young-maxmuscle-maxweight-idealproportions": 0.4,
        "head/head-rectangular": 0.5, "chin/chin-width-incr": 0.6, "nose/nose-scale-horiz-incr": 0.4,
        "neck/neck-scale-horiz-incr": 0.6,
    }
    skin_photo, skin_tint = "skin_old_caucasian_male.jpg", (0.88, 0.80, 0.74)
    eye_photo = "eyes_grey.png"
    hair, hair_color, hair_gain = "short04", rgb("8D8883"), 1.25
    beard, brows = 1.0, "eyebrow011"
    wrap_color, wrap_range = rgb("7A5B3C"), (0.45, 1.02)
    earth, moss, rag = rgb("8A5A33"), rgb("5F6B45"), rgb("B9A37E")
    dyes = ("earth", "moss")

    @property
    def beard_color(self):
        return rgb("8B857E")

    def pieces(self):
        def canvas(photo, p, uv):
            color = self.earth * np.clip(0.12 + photo.mean(1) * 1.05, 0, 1.4)[:, None]
            dust = smoothstep(0.75, 0.15, p[:, 2]) * (0.5 + 0.5 * self.noise(p, 9, 3))
            knee = smoothstep(0.10, 0.05, np.abs(p[:, 2] - self.j.LeftLeg[2])) * (p[:, 1] < self.j.LeftLeg[1])
            return lerp(color, rgb("A98F6C"), np.clip(0.55 * dust + 0.25 * knee, 0, 1))

        def shirt(photo, p, uv):
            stain = 0.5 + 0.5 * self.noise(p, 8, 3)
            return self.moss * np.clip(0.15 + photo.mean(1) * 0.95, 0, 1.3)[:, None] * (0.86 + 0.18 * stain)[:, None]

        overall = self.wear("outfits", "male_worksuit01", canvas, keep=[0], loose=0.005, weave="canvas")
        self.drape_trousers(self.billow(overall, self.waist, 0.95, 0.022), bend=0.6)
        top = self.wear("outfits", "male_worksuit01", shirt, keep=[1], weave="jersey")
        self.drape(top, wide=1.05, bend=0.12)
        top.tuck(overall)
        buttons = self.wear("outfits", "male_worksuit01", None, keep=[2, 3], photo="diffuse", rough=0.35, loose=0.004)
        boots = self.wear("shoes", "shoes01", leather, photo="diffuse", rough=0.5)
        rag = self.pocket_rag(overall, 105, self.j.Hips[2] + 0.02, self.dyed("rag"))
        return [(self.skin([overall, top, boots]), 5200), (self.eyes(), 700), (self.teeth(), 420), (overall, 3300), (top, 1500),
                (buttons, None), (boots, 1500), (rag, None)]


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
    hair, hair_color, hair_gain = "short01", rgb("E8C465"), 1.35
    brows, lashes = "eyebrow007", "eyelashes02"
    wrap_color, wrap_range = rgb("232326"), (0.55, 1.35)
    yellow, black = rgb("D9A21E"), rgb("202024")
    dyes = ("yellow", "black")
    fingers = 3

    @property
    def beard_color(self):
        return rgb("1A1310")

    def pieces(self):
        def sport(photo, p, uv):
            light, red = photo.mean(1), photo[:, 0] - photo[:, 2]
            # Fotoğraftaki açık renkli yazı görünmesin.
            return lerp(self.black * (0.5 + np.minimum(light, 0.3) * 1.4)[:, None], self.yellow, smoothstep(0.12, 0.3, red))

        def coat(photo, p, uv):
            # Fotoğrafta yaka ve astar koyudur; boyanınca leke gibi durur. Yalnızca dikişleri kalsın.
            broad = sample(self.wardrobe.blurry("outfit_male_casualsuit05_dye.jpg"), uv)[:, :3].mean(1)
            return self.yellow * np.clip(0.05 + 0.80 * photo.mean(1) / np.maximum(broad, 0.05), 0.2, 1.25)[:, None]

        jacket = self.wear("outfits", "male_casualsuit05", coat, keep=[0], loose=0.006, weave="canvas", shaded=0.35)
        self.follow_legs(jacket, self.j.Hips[2] + 0.04, 0.16)
        neck = self.j.Neck[2] - 0.08
        self.drape(self.cut_sleeves(jacket, 0.72), bend=0.4, shape=0.6, pinned=lambda q, edge: edge & (q[:, 2] > neck))
        shirt = self.wear("outfits", "female_casualsuit01", self.dyed("black", 0.4, 0.8), keep=[0], photo="solid", rough=0.7, weave="jersey")
        legs = self.wear("outfits", "female_sportsuit01_racer", sport, keep=[1], photo="diffuse", rough=0.55, weave="jersey")
        shirt.tuck(jacket)
        legs.tuck(jacket, reach=0.06, gap=0.016).move_with(jacket, reach=0.06)
        jacket.rim(0.008)
        shoes = self.wear("shoes", "shoes04", black_shoes, photo="diffuse", rough=0.45)
        skin = self.skin([jacket, shirt, legs, shoes])
        shirt.drop_covered([jacket])
        legs.drop_covered([jacket])
        return [(skin, 5200), (self.eyes(), 700), (self.teeth(), 420), (jacket, 3000), (shirt, 900),
                (legs, 1300), (shoes, 1400)]


class Ayaz(Person):
    name, height = "ayaz", 1.84
    targets = {
        "macrodetails/caucasian-male-young": 1.0,
        "macrodetails/universal-male-young-averagemuscle-averageweight": 0.5,
        "macrodetails/universal-male-young-maxmuscle-minweight": 0.5,
        "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions": 0.9,
        "head/head-diamond": 0.4, "chin/chin-height-incr": 0.25, "cheek/l-cheek-bones-incr": 0.6, "cheek/r-cheek-bones-incr": 0.6,
    }
    skin_photo, skin_tint = "skin_young_caucasian_male2.jpg", (0.96, 0.99, 1.04)
    eye_photo = "eyes_ice.png"
    hair, hair_color, hair_gain = "culturalibre_hair_05", rgb("DCE8F0"), 1.5
    brows = "eyebrow003"
    ice, deep = rgb("BBD0DE"), rgb("1E3854")
    dyes = ("ice", "deep")

    @property
    def beard_color(self):
        return rgb("9FB0BA")

    def pieces(self):
        def suit(photo, p, uv):
            light = photo.mean(1)
            return lerp(self.deep * (0.6 + light * 1.6)[:, None], self.ice * np.clip(0.15 + light, 0, 1.15)[:, None],
                        smoothstep(0.30, 0.55, light))

        def trousers(photo, p, uv):
            return self.deep * np.clip(0.75 + photo.mean(1) * 1.3, 0, 1.6)[:, None]

        name = "toigo_suit_with_dinner_jacket"
        jacket = self.wear("outfits", name, suit, keep=[0], photo="diffuse", rough=0.7, weave="wool")
        self.follow_legs(jacket, self.j.Hips[2] + 0.04, 0.16)
        # Düğme ve cepler ceketin üstünde ayrı durur; biçimi değişmez, yalnızca kırışır.
        self.drape(jacket, wide=1.02, long=1.03, bend=1.5, shape=0.0, crease=0.6)
        pants = self.wear("outfits", name, trousers, keep=[1], photo="diffuse", rough=0.75, weave="wool")
        self.drape_trousers(pants, bend=0.2)
        pants.tuck(jacket, gap=0.024)
        pants.move_with(jacket)
        details = self.wear("outfits", name, suit, keep=range(2, 16), photo="diffuse", rough=0.6)
        shoes = self.wear("shoes", "shoes04", black_shoes, photo="diffuse", rough=0.3)
        return [(self.skin([jacket, pants, shoes, details]), 4600), (self.eyes(), 700), (self.teeth(), 420), (jacket, 3200), (pants, 1400),
                (details, 1300), (shoes, 1400)]


ALL = (Kor, Poyraz, Derya, Toprak, Simsek, Ayaz)
