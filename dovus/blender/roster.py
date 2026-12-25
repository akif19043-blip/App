"""Oyundaki dövüşçüler: vücut ölçüleri, yüz, saç, kıyafet ve renkler.

Kor    : ateş. Geniş omuzlu, sakallı; turuncu şalvar, altın kuşak.
Poyraz : rüzgâr. İnce, saçı tepede topuz; turkuaz ceket, lacivert pantolon.
Derya  : su. Atletik kadın; koyu mavi tunik, örgülü saçında mavi tutamlar.
Toprak : kaya. İri, yaşlı, kır sakallı; toprak rengi iş tulumu.
Şimşek : yıldırım. Çevik kadın; sarı ceket, siyah spor kıyafet, sarı kısa saç.
Ayaz   : buz. Soluk tenli, beyaz saçlı; buz rengi takım elbise.
"""
import numpy as np

from fighters import SIDES, Fighter, lerp, rgb
from geometry import smoothstep
from wardrobe import sample


def both_eyes(**changes):
    return {f"eyes/{side}-eye-{name.replace('_', '-')}": v for side in "lr" for name, v in changes.items()}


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
    strand_budget = (4200, 160, 220)

    def dye_hair(self, photo):
        return self.hair_color * np.clip(photo.mean(1) * self.hair_gain, 0, 2.2)[:, None]

    def strand_pieces(self):
        out = []
        for kind, name, dye in (("hair", self.hair, self.dye_hair), ("eyebrows", self.brows, None), ("eyelashes", self.lashes, None)):
            piece, source = self.strands(kind, name)
            if kind == "hair":
                if self.hair_cards:
                    piece.face_away([0, self.j.Head[1], self.eye["l"][2]])
                self.swinging_hair(piece)
            photo = source.get(self.hair_photo if kind == "hair" else "diffuse") or source["diffuse"]
            brow = self.beard_color * 0.75
            out.append((piece, photo, dye or (lambda texels, c=brow: np.tile(c, (len(texels), 1)))))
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
    name, height = "kor", 1.80
    targets = {
        "macrodetails/caucasian-male-young": 0.75,
        "macrodetails/african-male-young": 0.25,
        "macrodetails/universal-male-young-maxmuscle-averageweight": 1.0,
        "macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions": 0.75,
        "head/head-square": 0.5, "chin/chin-width-incr": 0.4, "chin/chin-prominent-incr": 0.35,
        "nose/nose-hump-incr": 0.4, "neck/neck-scale-horiz-incr": 0.35,
    }
    skin_photo, skin_tint = "skin_middleage_caucasian_male.jpg", (0.86, 0.78, 0.72)
    hair, hair_color, hair_gain, hair_cards = "short01", rgb("2A1D16"), 1.7, True
    beard, brows = 0.95, "eyebrow010"
    wrap_range, ankle_wraps = (0.35, 1.35), True
    orange, gold, dark = rgb("C04A1A"), rgb("CF963A"), rgb("2C2728")
    dyes = ("orange", "gold")

    def pieces(self):
        waist = self.waist

        def trousers(photo, p, uv):
            color = self.orange * np.clip(0.25 + photo.mean(1) * 0.95, 0, 1.3)[:, None]
            hip, knee, foot = self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot
            line = lambda k: np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[k], knee[k], hip[k]])
            outside, off = np.abs(p[:, 0]) > line(0), np.abs(p[:, 1] - line(1))
            color = lerp(color, self.gold * 0.95, smoothstep(0.033, 0.031, off) * outside)
            color = lerp(color, self.dark, smoothstep(0.026, 0.024, off) * outside)
            return lerp(color, self.dark, smoothstep(0.735, 0.74, self.shin(p)))

        pants = self.wear("outfits", "male_worksuit01", trousers, keep=[0], loose=0.004, weave="linen")
        self.ankle_cut(pants.cut((0, 0, waist), (0, 0, 1)), 0.80)
        self.drape_trousers(self.billow(pants, waist, 0.80, 0.045)).rim(0.010)

        def shirt(photo, p, uv):
            color = self.dark * np.clip(0.2 + photo.mean(1) * 0.9, 0, 1.2)[:, None]
            arm, elbow = self.j.LeftArm, self.j.LeftForeArm
            q = np.column_stack([np.abs(p[:, 0]), p[:, 1:]]) - arm
            along = q @ (elbow - arm) / np.dot(elbow - arm, elbow - arm)
            on_arm = np.linalg.norm(q - along[:, None] * (elbow - arm), axis=1) < 0.085  # Gövdenin yanı boyanmasın.
            neck = np.linalg.norm((p - self.j.Neck - [0, -0.035, -0.02]) * [1, 1, 1.4], axis=1)
            trim = smoothstep(0.335, 0.345, along) * on_arm + smoothstep(0.105, 0.102, neck)
            return lerp(color, self.orange, np.clip(trim, 0, 1))

        top = self.cut_sleeves(self.wear("outfits", "male_casualsuit06", shirt, keep=self.upper("male_casualsuit06"), photo="flat", loose=0.006, weave="jersey"), 0.44, fitted=True)
        self.drape(top.cut((0, 0, waist + 0.01), (0, 0, -1)), wide=1.05, bend=0.12).rim(0.008)
        top.tuck(pants)
        sash = self.sash(waist + 0.02, 0.125, 0.012, np.vstack([top.points, pants.points]), self.dyed("gold", gain=1.05))
        clothes = [pants, top]
        return [(self.skin(clothes), 6000), (self.eyes(), 700), (self.teeth(), 420), (pants, 3000), (top, 1500), (sash, None)]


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
