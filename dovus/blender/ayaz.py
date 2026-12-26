"""Ayaz: buz. Soluk tenli, beyaz saçlı; kürk yakalı buz beyazı uzun ceket, mavi çelik göğüslük, omuzlarında kristaller."""
import numpy as np

from armor import Frame, unit
from fighters import SIDES, lerp, rgb
from geometry import Piece, bump, smoothstep
from ornament import scroll
from person import Person, both_arms


class Ayaz(Person):
    name, height = "ayaz", 1.84
    targets = {
        "macrodetails/caucasian-male-young": 1.0,
        "macrodetails/universal-male-young-averagemuscle-averageweight": 0.5,
        "macrodetails/universal-male-young-maxmuscle-minweight": 0.5,
        "macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions": 0.9,
        "head/head-diamond": 0.4, "chin/chin-height-incr": 0.25, "cheek/l-cheek-bones-incr": 0.6, "cheek/r-cheek-bones-incr": 0.6,
        "torso/measure-shoulder-dist-incr": 0.35, "torso/torso-vshape-incr": 0.35,
        **both_arms(upperarm_shoulder_muscle_incr=0.4),
    }
    skin_photo, skin_tint = "skin_young_caucasian_male2.jpg", (0.93, 0.98, 1.05)
    eye_photo = "eyes_ice.png"
    hair, hair_color, hair_gain = "culturalibre_hair_02", rgb("CBDAE4"), 0.92
    brows = "eyebrow003"
    brawn, matte, carved = 0.8, 0.9, 0.7
    rooted, locks, brow_gain, brow_light, lash_light = True, 60, 1.3, 0.95, 0.30
    hair_rough, hair_relief, hair_contrast = 0.62, 1.0, 1.4
    embers = True
    ice, deep = rgb("BBD0DE"), rgb("1E3854")
    dyes = ("ice", "deep")
    # Deri lacivert, demir mavi çelik, süsler gümüştür; tozun yerine kar bulaşır.
    hide, hide_worn, char = rgb("263445"), rgb("71869C"), rgb("0D131B")
    iron, iron_bright, iron_hot, brass = rgb("A2BCD0"), rgb("EDF6FB"), rgb("5FA0CC"), rgb("BECDD8")
    dust, silver, glow = rgb("DDE8EF"), rgb("C6D4DE"), np.array([0.05, 0.52, 1.0])

    @property
    def beard_color(self):
        return rgb("9FB0BA")

    def pieces(self):
        self.ground = self.body_piece()
        flesh = self.ground.surface()
        pants = self.trousers()
        coat = self.coat(pants)
        plate = self.cuirass(flesh, coat)
        roll, self.fur_path = self.fur(coat, np.array([0, self.j.Neck[1] - 0.08, self.j.LeftArm[2] - 0.02]), 44, self.fur_size, self.fur_paint)
        boots = self.boots(flesh, pants.surface(), self.shoes("shoes03", self.shoe_paint(tone=1.0)), self.shin_guard, self.knee_guard)
        skirts = self.skirts(pants)
        tops = [q[q[:, 2] > self.waist - 0.05] for q in (piece.points for piece in skirts)]
        sash = self.sash(self.waist + 0.015, 0.105, 0.010, np.vstack([coat.points, pants.points, *tops]), self.dyed("deep", gain=1.1), ends=False, weave="silk", fitted=True)
        belt, metal = self.belt(sash, 0.054, size=1.08, corner=0.0, sides=18, studs=(48, 70, 92))
        cuffs = self.cuffs([coat.surface(), flesh], self.cuff_paint, start=0.30, end=0.90, rim=0.0085, body=0.0045, at=(0.40, 0.80))
        guards = [self.arm_guard(side, 150 if sign > 0 else 105, [cuffs[0].surface()], self.arm_plate, 0.30, 0.88) for side, sign in SIDES]
        skin = self.skin([coat, pants, *boots[:2]], always=lambda q: self.shin(q) > 0.44, keep=lambda q: (self.opening(q) > -0.05) & (q[:, 2] > self.waist + 0.16)).move_with(coat, reach=0.04)
        return [(skin, 4800), (self.eyes(), 700), (self.teeth(), 420), (pants, 1700), (coat, 3000), (plate, None), (roll, None), (sash, None), (belt, None), (metal, None),
                (boots[0], 1400), *((piece, None) for piece in (*boots[1:], *cuffs, *guards, *self.shoulders(coat), *skirts))]

    # --- Ten ---------------------------------------------------------------

    def paint_skin(self, p, opened, photo):
        """Boynuna kadar çıkan örme içlik, deri eldiven, elmacık kemiğinde kırağı izi."""
        color, rough, height = super().paint_skin(p, opened, photo)
        eye = self.eye["r"]
        # Kırağı şakaktan elmacık kemiğine iner.
        q = np.column_stack([p[:, 1] - eye[1] - 0.030, p[:, 2] - eye[2] + 0.012])
        turned = np.column_stack([q @ [0.80, 0.60], q @ [-0.60, 0.80]])
        rime = scroll(turned[:, 1] / 0.026, turned[:, 0] / 0.075 + 0.02, 0.026, "frost")
        here = (p[:, 0] < 0) * smoothstep(0.046, 0.030, np.hypot(q[:, 0], q[:, 1] * 1.25)) * (p[:, 1] < eye[1] + 0.075) * (np.hypot(p[:, 0] - eye[0], p[:, 2] - eye[2]) > 0.018)
        mark = smoothstep(-0.0010, 0.0004, rime) * here
        color = lerp(color, np.array([0.80, 0.93, 1.0]), 0.62 * mark)
        # Dudak ve göz altı soğuktan morarmıştır.
        cold = bump(np.abs(p[:, 0]), 0, 0.026) * bump(p[:, 2], eye[2] - 0.0735, 0.0075) * (p[:, 1] < eye[1] + 0.01)
        color = lerp(color, color * [0.80, 0.90, 1.12], np.clip(cold, 0, 1))
        # İçlik.
        low = self.j.Neck[2] + 0.030 + 0.30 * (p[:, 1] - self.j.Neck[1])
        t, _ = self.forearm(p)
        inner = smoothstep(low + 0.001, low - 0.001, p[:, 2]) * (t < 0.8)
        rib = np.cos(np.arctan2(p[:, 0], self.j.Neck[1] - p[:, 1]) * 44)
        knit = self.deep * (0.62 + 0.20 * rib + 0.12 * self.noise(p, 60, 2))[:, None]
        roll = bump(p[:, 2] - low, -0.006, 0.006)
        color, rough = lerp(color, knit * (1 + 0.5 * roll)[:, None], inner), rough + (0.90 - rough) * inner
        height = height * (1 - inner) + inner * (0.0007 * rib + 0.0016 * roll)
        # Eldiven: parmak ve el üstünde dikiş.
        glove = smoothstep(0.85, 0.87, t)
        hide, dull, lumps = self.hide_paint(opened, None, 0.10, seed=6, tone=0.95)
        worn = np.clip(self.noise(opened, 60, 2) * 0.6 + 0.10, 0, 1)[:, None]
        hide = hide + (self.hide_worn - hide) * 0.35 * worn
        color, rough, height = lerp(color, hide, glove), rough + (dull - rough) * glove, height * (1 - glove) + lumps * glove
        return color, rough, height + 0.0009 * bump(t, 0.90, 0.016)

    # --- Kumaş -------------------------------------------------------------

    def trousers(self):
        waist, hip, knee, foot = self.waist, self.j.LeftUpLeg, self.j.LeftLeg, self.j.LeftFoot

        def paint(p, flat):
            color, rough, height = self.cloth(p, self.deep * 1.35, 3)
            line = lambda k: np.interp(p[:, 2], [foot[2], knee[2], hip[2]], [foot[k], knee[k], hip[k]])
            side, back = np.abs(p[:, 0]) - line(0), p[:, 1] - line(1)
            far = np.where(side > 0, np.abs(back - 0.008), 9)
            stripe = np.maximum(self.stripe(far - 0.016, 0.0016), self.stripe(far, 0.0042))
            color, rough, height = self.embroidered(color, rough, height, stripe, self.silver * 0.92, p[:, 2])
            # Dizden aşağısı kırağı tutmuştur.
            rime = smoothstep(knee[2] + 0.10, knee[2] - 0.12, p[:, 2] + 0.10 * self.noise(p, 15, 3)) * (0.35 + 0.4 * smoothstep(-0.2, 0.5, self.noise(p, 90, 2)))
            return lerp(color, rgb("C9DCE8"), 0.42 * rime), rough, height, np.zeros(len(p))

        pants = self.wear("outfits", "male_worksuit01", None, keep=[0], loose=0.002)
        self.ankle_cut(pants.cut((0, 0, waist), (0, 0, 1)), 0.47)
        self.drape_trousers(self.billow(pants, waist, 0.47, 0.008, belly=0.02), bend=0.4)
        return self.hug(self.finished(pants, paint, weave="wool"), 0.004, lambda q: smoothstep(0.16, 0.31, self.shin(q)) * (q[:, 2] < knee[2]))

    def opening(self, q):
        """Ceketin açıklığı (metre, içeride artı): boyundan göğsün altına inen derin V."""
        waist, arm, neck = self.waist, self.j.LeftArm, self.j.Neck
        wide = np.interp(q[:, 2], [waist + 0.11, waist + 0.18, waist + 0.29, neck[2]], [-0.01, 0.034, 0.082, 0.100])
        front = wide - np.abs(q[:, 0]) - 1.3 * np.maximum(0, q[:, 1] - (arm[1] - 0.035))
        throat = 0.092 - np.hypot(q[:, 0], q[:, 1] - neck[1] - 0.004)
        throat = np.minimum(throat, q[:, 2] - (neck[2] - 0.045) + 2 * np.maximum(0, arm[1] - q[:, 1]))
        return np.maximum(front, throat)

    def coat(self, pants):
        """Buz beyazı yün ceket: gövdesi baklava dikişli, önü gümüş işlemeli, kolu kolluğun içine girer."""
        waist, arm = self.waist, self.j.LeftArm

        def wool(p, flat):
            edge = -self.opening(p)
            color, rough, height = self.cloth(p, self.ice * 1.04, 1, broad=0.07)
            side, t = np.abs(p[:, 0]), self.on_arm(p)[0]
            body = np.where(t > 0.12, 0, 1) * smoothstep(0.030, 0.034, edge)
            # Baklava dikiş: içi dolgulu, dikişi çökük.
            cell = 0.044
            u, v = (p[:, 2] * 0.8 + (side + 0.5 * p[:, 1])) / cell, (p[:, 2] * 0.8 - (side + 0.5 * p[:, 1])) / cell
            far = np.minimum(np.abs(u - np.round(u)), np.abs(v - np.round(v))) * cell * 0.7
            quilt = body * smoothstep(0.0, 0.016, far)
            height = height + 0.0042 * quilt - 0.0006 * body * bump(far, 0, 0.0014)
            color = color * (1 - body * (0.20 * bump(far, 0, 0.0035) + 0.22 * bump(far, 0, 0.0012)))[:, None]
            # Önün kenarında gümüş bant ve kırağı işlemesi.
            along = p[:, 2] + 0.4 * side
            band = np.maximum(self.stripe(edge - 0.030, 0.0018), self.stripe(edge - 0.036, 0.0008))
            band = np.where(p[:, 1] < arm[1] + 0.03, band, -1)
            # Kolda yukarıdan aşağı inen işleme ve pazı bandı.
            a = self.on_arm(p)[1]
            rime = np.where((t > 0.30) & (t < 1.25), scroll((((a + 100) + 180) % 360 - 180) / 38, t * 1.9, 0.030, "frost"), -1)
            ring = np.maximum(self.stripe((t - 0.42) * 0.26, 0.0022), self.stripe((t - 0.45) * 0.26, 0.0009))
            pattern = np.maximum(np.maximum(band, rime), np.where(t > 0.12, ring, -1))
            color, rough, height = self.embroidered(color, rough, height, pattern, self.silver * 0.82, along)
            # Bele ve dirseğe doğru gölgeli mavi; omuzda kar beyazı.
            shade = 0.30 * smoothstep(0.16, 0.0, p[:, 2] - waist) + 0.22 * smoothstep(0.6, 1.2, t) * (t > 0)
            return lerp(color, color * [0.62, 0.78, 0.94], shade), rough, height, np.zeros(len(p))

        coat = self.wear("outfits", "male_casualsuit02", None, keep=self.upper("male_casualsuit02"), loose=0.009).subdivide()
        near = lambda q: smoothstep(-0.10, -0.02, self.opening(q)) * (np.abs(q[:, 0]) < arm[0] - 0.02)
        # Bele oturur, omuzda bol kalır.
        fitted = lambda q: np.maximum(0.9 * near(q), 0.85 * smoothstep(waist + 0.24, waist + 0.06, q[:, 2]) * (np.abs(q[:, 0]) < 0.26))
        self.hug(coat, 0.0150, fitted).trim(self.opening).cut((0, 0, waist + 0.005), (0, 0, -1)).largest().even_rim()
        self.finished(coat, wool, weave="wool")
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "ForeArm"), getattr(self.j, side + "Hand")
            coat.cut(a + (b - a) * 0.62, b - a, lambda c, s=sign: c.x * s > 0.30)
        self.drape(coat, crease=0.8, room=0.010, plain=2, wide=1.03, long=1.03, bend=0.8, pinned=lambda q, edge: edge)
        self.let_go(coat, 0.8)
        return coat.rim(0.010).tuck(pants)

    # --- Kürk --------------------------------------------------------------

    def fur_size(self, q):
        """Ensede ve omuzda dolgun, göğse indikçe incelir."""
        return np.interp(q[:, 2], [self.waist + 0.10, self.waist + 0.22, self.j.LeftArm[2], self.j.Neck[2] - 0.03], [0.007, 0.017, 0.031, 0.036])

    def fur_paint(self, p, flat):
        tuft = self.noise(p * [1, 1, 0.5], 210, 2)
        color = np.array([0.90, 0.95, 0.98]) * (0.84 + 0.30 * tuft + 0.10 * self.noise(p, 40))[:, None]
        return color, np.full(len(p), 0.95), 0.0022 * tuft, np.zeros(len(p))

    def lock_pieces(self):
        return self.fur_locks(super().lock_pieces(), self.fur_path, 540, length=0.030, wide=0.020)

    # --- Çelik -------------------------------------------------------------

    @staticmethod
    def emblem(x, y):
        """Ayaz'ın damgası: altı kollu kar tanesi. Artı: içerisi. x, y: -1..1."""
        r, a = np.hypot(x, y), np.arctan2(x, y)
        a = np.abs((a + np.pi / 6) % (np.pi / 3) - np.pi / 6)
        u, v = r * np.cos(a), r * np.sin(a)
        out = np.minimum(0.075 - v, 0.98 - u)
        for at, long in ((0.36, 0.26), (0.62, 0.22)):
            s = np.clip((u - at) * 0.5 + v * 0.866, 0, long)
            out = np.maximum(out, 0.060 - np.hypot(u - at - 0.5 * s, v - 0.866 * s))
        return np.maximum(out, 0.16 - r)

    def frosted(self, p, edge, pattern, seed, cold=0.0, trim=0.0065):
        """Mavi çelik: gümüş kenar, kırağı kabartması; `cold` olan yer buz tutmuş, çatlakları içten ışır."""
        color, rough, height, metal = self.forged(p, edge, seed, 0.25, trim, pattern, bright=0.22)
        # Kırağılı çelik mattır; kendi rengi de görünür.
        metal = metal * 0.80
        cold = np.clip(np.asarray(cold) * np.ones(len(p)), 0, 1)
        if cold.any():
            far = self.noise.cracks(p + seed + 0.006 * self.noise(p, 50, 2)[:, None], 52)
            shell = smoothstep(0.40, 0.60, cold + 0.35 * self.noise(p, 30, 3))
            color = lerp(color, lerp(rgb("5E9CC6") * np.ones((len(p), 3)), rgb("DDF1FB"), smoothstep(0.05, 0.6, far) * 0.8), 0.85 * shell)
            vein = shell * smoothstep(0.075, 0.020, far)
            color = lerp(color, self.glow, vein)
            rough, height, metal = rough + (0.16 - rough) * shell, height + 0.0012 * shell * smoothstep(0, 0.15, far), metal * (1 - shell)
        return color, rough, height, metal

    def shin_guard(self, p, edge, along, a, sign, length):
        pattern = np.minimum(scroll(a / np.radians(48), (along - 0.300 * length) / 0.105 + 0.30, 0.050, "shard"), edge - 0.0125)
        return self.frosted(p, edge, pattern, 31 + sign, 0.95 * smoothstep(0.62, 0.98, along / (0.925 * length)))

    def knee_guard(self, p, edge, along, a, sign):
        return self.frosted(p, edge, np.minimum(self.emblem(a * 0.075 / 0.030, -(along + 0.004) / 0.030) * 0.016, edge - 0.009), 41 + sign)

    def cuff_paint(self, p, flat):
        t, _ = self.forearm(p)
        color, rough, height = self.hide_paint(p, np.minimum(np.abs(t - 0.30), np.abs(t - 0.90)) * 0.26, 0.05, seed=5, tone=1.05)
        return color, rough, height, np.zeros(len(p))

    def arm_plate(self, p, edge, along, a):
        pattern = np.minimum(scroll(a / np.radians(46), along / 0.085 + 0.1, 0.042, "shard"), edge - 0.0115)
        return self.frosted(p, edge, pattern, 61, 0.9 * smoothstep(0.10, 0.02, along))

    def cuirass(self, flesh, coat):
        """Ceketin açık önünde görünen çelik göğüslük; ortasında kar tanesi."""
        arm, waist = self.j.LeftArm, self.waist
        frame = Frame([0, self.j.Spine2[1] - 0.02, 0], (0, 0, 1), (0, -1, 0))
        middle = arm[2] - 0.085

        def steel(p, edge, along, a):
            x, y = p[:, 0], along - middle
            star = self.emblem(x / 0.044, y / 0.044) * 0.022
            rime = scroll(x / 0.085, (along - waist) / 0.150, 0.085, "shard")
            pattern = np.where(np.hypot(x, y) < 0.056, np.maximum(star, self.stripe(np.hypot(x, y) - 0.051, 0.0018)), np.minimum(rime, np.hypot(x, y) - 0.062))
            return self.frosted(p, edge, np.minimum(pattern, edge - 0.012), 71, 0)

        high = lambda a: arm[2] + 0.004 - 0.030 * np.exp(-(a / 0.28) ** 2)
        crease = lambda h, a: 0.007 * np.exp(-(a / 0.10) ** 2)
        plate = self.lame(frame, waist + 0.085, high, 46, [flesh], 0.0055, steel, count=17, rows=6, soft=3, rise=crease)
        return plate.hold_on(coat).soften_weights(lambda q: np.ones(len(q), bool), times=8)

    def ice_paint(self, p, flat):
        """Kristal: kökü derin mavi ve içten ışıklı, ucu süt beyazı; içinde çatlak düzlemleri."""
        rise = flat[:, 1]
        rise = np.clip(rise / 0.09, 0, 1.2)
        far = self.noise.cracks(p + 3, 38)
        color = lerp(lerp(rgb("3C86BE") * np.ones((len(p), 3)), rgb("A8D8F0"), smoothstep(0.1, 0.6, rise)), rgb("F2FBFF"), smoothstep(0.45, 1.0, rise + 0.3 * self.noise(p, 40, 2)))
        color = lerp(color, rgb("F6FCFF"), 0.55 * smoothstep(0.10, 0.02, far))
        color = lerp(color, self.glow, smoothstep(0.34, 0.12, rise + 0.10 * self.noise(p, 60)) * 0.95)
        return color, 0.13 + 0.10 * smoothstep(0.10, 0.02, far), 0.0005 * smoothstep(0, 0.2, far), np.zeros(len(p))

    def shoulders(self, coat):
        """Sağ omuzda iri, sol omuzda küçük kristalli çelik omuzluk."""
        steel = lambda seed, wide: lambda p, edge, along, a: self.frosted(p, edge, np.minimum(scroll(a / np.radians(wide * 0.62), along / 0.125 + 0.45, 0.062, "shard"), edge - 0.0135), seed, 0.0, 0.0075)
        iced = lambda seed: lambda p, edge, along, a: self.frosted(p, edge, None, seed, 0.9, 0.0075)
        rng = np.random.default_rng(5)
        out = []
        for side, plates, spots in (
                ("Right", ((0.058, 0.128, 84, 0.014, 0.016, 1.0, iced(2)), (-0.070, 0.082, 104, 0.026, 0.020, 0.62, steel(1, 104))),
                 ((-0.030, -34, 0.085, 0.034), (-0.012, -14, 0.135, 0.046), (0.000, 8, 0.165, 0.050), (0.012, 28, 0.110, 0.042), (0.034, -4, 0.105, 0.040), (0.040, 24, 0.070, 0.030), (0.036, -30, 0.075, 0.032), (-0.040, 14, 0.070, 0.030))),
                ("Left", ((0.046, 0.108, 80, 0.014, 0.014, 1.0, iced(3)), (-0.062, 0.070, 98, 0.025, 0.016, 0.62, steel(4, 98))),
                 ((-0.008, -16, 0.060, 0.028), (0.008, 6, 0.085, 0.034), (0.026, 24, 0.055, 0.026)))):
            frame, made = self.shoulder(side, [coat.surface()], plates)
            crown = made[-1].surface()
            crystals = Piece(self.bones, self.hard(self.ice_paint))
            for along, angle, tall, wide in spots:
                a = np.radians(angle)
                at = self.spot(frame, a, along, [crown], outside=False)
                way = frame.out(np.array([a * 1.5]))[0] + frame.way * (0.35 + 6 * along) + rng.normal(0, 0.10, 3)
                self.crystal(crystals, at, way, tall, wide, rng.uniform(0, 1))
            out += [*made, self.bound(crystals, self.bone_weights(**{f"{side}Arm": 0.62, f"{side}Shoulder": 0.38}))]
        return out

    # --- Etek --------------------------------------------------------------

    def skirts(self, pants):
        """Ceketin uçları: önde iki sallanan parça, iki yanda bacakla giden geniş etek, arkada kuyruk. Uçları buz tutmuş, yırtık."""
        waist = self.waist
        middle = [0, self.ring_middle_at(pants, waist - 0.05), 0]
        around = lambda angle: Frame(middle, (0, 0, 1), (np.sin(np.radians(angle)), -np.cos(np.radians(angle)), 0))
        surface = pants.surface()
        out = []
        for name, angle, span, length, tongues, over, slant in (("Train1", 180, 0.120, 0.62, 5, None, 0), ("Coat2", 98, 0.150, 0.56, 6, pants, 0.12), ("Coat3", -98, 0.150, 0.56, 6, pants, -0.12),
                                                                ("Panel4", 0, 0.070, 0.50, 3, None, 0)):
            cloth = lambda p, x, t, edge, span=span, length=length, front=angle == 0: self.tail_cloth(p, x, t, edge, span, length, front)
            lining = lambda p, x, t, edge: (*self.cloth(p, self.deep * 0.62, 7), np.zeros(len(p)))
            out += self.banner(name, around(angle), span, waist - 0.018, length, [surface], cloth, lining, tongues, ragged=0.14, over=over, gap=0.015 if over else 0.008, slant=slant, weave="wool", count=17 if over else 13, flare=0.05)
        return out

    def tail_cloth(self, p, x, t, edge, span, length, front):
        """Eteğin kumaşı: gümüş şerit, uçtan yukarı tırmanan kırağı işlemesi, donmuş kenar."""
        tone = self.deep * 1.15 if front else self.ice * 1.02
        color, rough, height = self.cloth(p, tone, 1, broad=0.08)
        fold = np.cos(x * 7.5) * smoothstep(0, 0.6, t)
        color = color * (1 + 0.10 * fold)[:, None]
        side = (1 - np.abs(x)) * span
        line = np.maximum(self.stripe(np.minimum(side, edge + 0.004) - 0.0135, 0.0022), self.stripe(np.minimum(side, edge + 0.004) - 0.0085, 0.0009))
        size = span * 0.80
        rime = np.minimum(scroll(x / 0.80, 0.98 - t * length / (size * 1.9), size, "frost"), side - 0.020)
        rime = np.where(front | (t > 0.42), rime, -1)
        color, rough, height = self.embroidered(color, rough, height, np.maximum(line, rime), self.silver * (0.95 if front else 0.80), x * span * 0.6 + t * length)
        # Donmuş uç: kumaş maviye döner, kenarında ince buz parlar.
        cold = smoothstep(0.50, 1.0, t + 0.16 * self.noise(p, 13, 3))
        color = lerp(color, rgb("8FBAD6") * (1 + 0.3 * self.noise(p, 40, 2))[:, None], 0.55 * cold)
        rime = smoothstep(0.030, 0.0, edge + 0.010 * self.noise(p, 60, 2)) * smoothstep(0.5, 0.75, t)
        color = lerp(color, rgb("F0FAFF"), 0.85 * rime)
        return color, rough + (0.30 - rough) * 0.8 * rime, height + 0.0010 * rime * (1 + self.noise(p, 120)), np.zeros(len(p))
