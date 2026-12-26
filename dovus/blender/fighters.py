"""Dövüşçülerin ortak yapısı: vücut, yumruk, deri, giydirme ve boya.

Karakterlerin kendisi kendi dosyalarındadır (`kor.py`, `ayaz.py`...); listesi `roster.py` içindedir.
Deri, saç, göz ve kumaş görüntüleri MakeHuman'ın CC0 fotoğraflarından gelir (`wardrobe.py`).
"""
from types import SimpleNamespace

import bmesh
import numpy as np

from armor import Armor
from detail import Detail
from drape import drape
from geometry import Noise, Piece, bump, nowhere, smoothstep
from hands import COUNT, CURL, OPEN, STRAIGHT, bend_fingers

SKIN, EYE = 0, 1
SIDES = (("Left", 1), ("Right", -1))


def pair(name, amount):
    return {name.format(side): amount for side in ("left", "right")}


# Yüz ifadeleri: MakeHuman'ın yüz kası hedefleri ve payları. Oyunda birbirine karıştırılır.
FACES = {
    "blink": pair("eye-{}-closure", 1.0),
    "pain": {**pair("eye-{}-closure", 0.62), **pair("eyebrows-{}-down", 0.75), **pair("nose-{}-elevation", 0.7),
             "mouth-open": 0.35, "mouth-upward-retraction": 0.75, "mouth-retraction": 0.35},
    "fierce": {**pair("eye-{}-slit", 0.35), **pair("eyebrows-{}-down", 1.0), **pair("nose-{}-elevation", 0.6),
               "mouth-parling": 1.0, "mouth-retraction": 0.6, "mouth-upward-retraction": 0.45},
    "smile": {**pair("eye-{}-slit", 0.3), **pair("eyebrows-{}-up", 0.2), "mouth-corner-puller": 0.9, "mouth-part-later": 0.35},
    "gasp": {**pair("eye-{}-slit", 0.3), **pair("eyebrows-{}-inner-up", 0.8), "mouth-open": 0.55},
}


def rgb(hex_color):
    return np.array([int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def lerp(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


class Fighter(Detail, Armor):
    name = ""
    height = 1.8
    targets = {}
    people = "caucasian"  # Yüz ifadelerinin hangi yüz tipine göre okunacağı.
    fingers = 0  # Bitirişinde sağ elinin kaç parmağını tek tek kaldırdığı.
    embers = False  # Üstünde kendi ışığıyla parlayan yer var mı (kor çatlağı, buz)?
    dust = rgb("6E5C48")  # Dizden aşağıya bulaşan toz.
    dyes = ()  # Kıyafetin oyunda değişebilen iki rengi: ana renk ve ikinci renk (sınıftaki adları).

    def __init__(self, human, wardrobe):
        self.human = human
        self.wardrobe = wardrobe
        self.layers = [None, None]  # Deri ve göz ayrı boyanır; kıyafetler 2'den başlar.
        points, scale = human.shape(self.targets, self.height)
        joints = human.joints(points)
        self.noise = Noise(sum(map(ord, self.name)))
        weights, names = self._weights(human)
        # Parmaklar yumruk halinde sabitlenir: kemik sayısı yarıdan aza iner. Açık el, yüz ifadeleri
        # gibi bir biçimdir; oyun yumrukla arasını karıştırır.
        self.faces = {name: human.expression(self.people, units, scale) for name, units in FACES.items()}
        fists, self.palms = bend_fingers(points, joints, weights, names, CURL)
        opened, _ = bend_fingers(points, joints, weights, names, OPEN)
        side = {"left": points[:, 0] > 0, "right": points[:, 0] <= 0}
        self.morphs = {**self.faces, **{f"open_{s}": (opened - fists) * here[:, None] for s, here in side.items()}}
        for i, finger in enumerate(COUNT[:self.fingers], 1):
            raised, _ = bend_fingers(points, joints, weights, names, {**CURL, finger: STRAIGHT})
            self.morphs[f"finger_{i}"] = (raised - fists) * side["right"][:, None]
        points = fists

        self.bones = [n for n in names if not ("Hand" in n and not n.endswith("Hand"))]
        self.weights = np.zeros((len(points), len(self.bones)))
        for i, n in enumerate(names):
            target = n if n in self.bones else n[: n.index("Hand") + 4]
            self.weights[:, self.bones.index(target)] += weights[:, i]
        self.weights /= np.maximum(self.weights.sum(1, keepdims=True), 1e-9)

        self.joints = {n: joints[n] for n in self.bones}
        self.j = SimpleNamespace(**{n.split(":")[1]: joints[n][0] for n in self.bones})
        points = self.points = self.muscled(points)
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

    def sway_bone(self, name, head, tail, parent):
        """Kuşak ucu, saç, geniş kol gibi sallanan kısmın kemiği. Hareketlerde yeri yoktur; oyun sallar (`sway.ts`)."""
        bone = f"mixamorig:Sway{name}"
        self.bones.append(bone)
        self.weights = np.pad(self.weights, ((0, 0), (0, 1)))
        self.joints[bone] = (np.asarray(head), np.asarray(tail), f"mixamorig:{parent}")
        return len(self.bones) - 1

    def bone_weights(self, **amounts):
        w = np.zeros(len(self.bones))
        for name, amount in amounts.items():
            w[self.bones.index("mixamorig:" + name)] = amount
        return w

    # --- Giydirme ---------------------------------------------------------

    def layer(self, photo, dye=None, normal=None, folds=0.0, rough=0.85, crush=1.0, shaded=1.0, weave=None):
        """Yeni bir kumaş katmanı tanımlar, bölge numarasını döndürür.

        dye: (fotoğraf parlaklığı ve rengi, konum, UV) -> renk. crush: hazır kırışıkların gücü.
        shaded: girinti gölgesinin gücü. Sallanan geniş kumaşta azdır; gölge kumaşla birlikte gezmesin.
        weave: kumaşın dokuması (`WEAVES`); yoksa kumaş değildir.
        """
        self.layers.append(SimpleNamespace(photo=photo, dye=dye, normal=normal, folds=folds, rough=rough, crush=crush,
                                           shaded=shaded, weave=weave, draped=None, crease=1.0, seams=None, pulled=None, fade=1.0, finish=None, glows=True, patches=None, size=1.0))
        return len(self.layers) - 1

    def hard(self, finish, shaded=1.0, glows=True, weave=None, size=1.0):
        """Deri ya da demir katmanı. finish: (konum, kendi dokusundaki yeri; metre) -> renk, pürüz, yükseklik, metal payı.

        glows: çok doygun rengi kendi ışığıyla parlayabilir. weave: formülle boyanan kumaşsa dokuması. size: dokuda kapladığı yer.
        """
        region = self.layer(photo="flat", shaded=shaded, weave=weave)
        layer = self.layers[region]
        layer.finish, layer.glows, layer.size = finish, glows, size
        return region

    def finished(self, piece, finish, glows=False, weave=None, size=1.0):
        """Hazır giysinin fotoğrafı yerine formülle boyanması."""
        layer = self.layers[piece.region]
        layer.photo, layer.normal, layer.finish, layer.glows, layer.weave, layer.size = "flat", None, finish, glows, weave, size
        return piece

    def dyed(self, color, low=0.0, gain=1.0):
        """Gri fotoğrafı, adı verilen renge boyar; dikiş ve kırışık izleri kalır."""
        return lambda photo, p, uv: getattr(self, color) * np.clip(low + photo.mean(1) * gain, 0, 1.6)[:, None]

    def drape(self, piece, crease=1.0, room=0.005, plain=0, **how):
        """Kumaşı bedene döker (`drape.py`). crease: ince kırışıkların gücü. room: bedene en az bu kadar uzak (metre).
        plain: bedenin girinti çıkıntısı kumaşa geçmesin diye önce kaç kez yumuşatılacağı.
        """
        body = Piece.from_human(self.human, self.points, self.weights, ["body"], self.bones, SKIN)
        body.smooth(plain).inflate(lambda q: np.full(len(q), room))
        layer = self.layers[piece.region]
        layer.draped, layer.crease = drape(piece, body, **how), crease
        body.bm.free()
        return piece

    def wear(self, kind, name, dye, keep=None, photo="dye", rough=0.85, crush=1.0, loose=0.0, shaded=1.0, weave=None):
        """Gardıroptan bir giysiyi bedene oturtur. keep: alınacak parçaların sırası (hepsi: None)."""
        garment = self.wardrobe.item(kind, name)
        groups = garment.components()
        parts = None if keep is None else (lambda q: [i for k in keep for i in groups[k]])
        source = garment.material
        photo = "flat" if photo == "flat" else source.get(photo) or source["diffuse"]
        region = self.layer(photo, dye, source.get("normal"), rough=rough, crush=crush, shaded=shaded, weave=weave)
        points = garment.fit(self.points)
        weights = garment.skinning(self.weights)
        piece = Piece.from_garment(garment, points, weights, self.bones, region, parts)
        if loose:
            piece.inflate(lambda q: np.full(len(q), loose))
        return piece

    def billow(self, piece, waist, ankle, loose, belly=0.35):
        """Paçaları şalvar gibi bollaştırır, bilekte toplar. belly: en bol yer; dizde 0, bilekte 1."""
        crotch = self.j.LeftUpLeg[2] - 0.10

        def amount(q):
            shin = self.shin(q)
            leg = smoothstep(crotch + 0.12, crotch - 0.2, q[:, 2])
            gather = 1 - smoothstep(ankle - 0.13, ankle - 0.01, shin)
            folds = 1 + 0.5 * self.noise(q * [1, 1, 0.35], 14, 2)
            return loose * leg * (0.35 + 0.65 * bump(shin, belly, 0.55)) * gather * folds

        piece.inflate(amount)
        q = piece.points
        low = q[:, 2] < crotch
        q[low, 0] = np.sign(q[low, 0]) * np.maximum(np.abs(q[low, 0]), 0.010)
        piece.points = q
        return piece

    def drape_trousers(self, piece, **how):
        """Pantolonu döker. Ağ dikişi yerinde kalır; sarkarsa bacaklar açılınca perde gibi durur."""
        crotch = self.j.LeftUpLeg[2] - 0.10
        seam = lambda q: bump(q[:, 0], 0, 0.07) * bump(q[:, 2], crotch - 0.02, 0.10)
        self.drape(piece, pinned=lambda q, edge: edge | (np.abs(q[:, 0]) < 0.035) & (q[:, 2] > crotch - 0.05), still=seam, **how)
        return piece.soften_weights(lambda q: (np.abs(q[:, 0]) < 0.10) & (q[:, 2] < crotch + 0.12) & (q[:, 2] > crotch - 0.20))

    def in_sleeve(self, q):
        """Geniş kol ağzının içinden görünen üst kol; teni üretilsin diye."""
        seen = np.zeros(len(q), bool)
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "Arm"), getattr(self.j, side + "ForeArm")
            seen |= ((q - a) @ (b - a) / ((b - a) @ (b - a)) > 0.60) & (q[:, 0] * sign > abs(a[0]) + 0.02)
        return seen

    def skin(self, clothes, always=nowhere, keep=nowhere):
        """Kıyafetin altında kalan ten yüzeyleri hiç üretilmez. `always`: örtülü sayılır, `keep`: örtülü de olsa üretilir."""
        body = Piece.from_human(self.human, self.points, self.weights, ["body"], self.bones, SKIN, morphs=self.morphs)
        neck = self.j.Neck[2] + 0.03
        # Dizden bele kadar herkes pantolonludur. Pantolon ceketin altında içeri itilince ten ondan dışarıda kalırdı.
        knee, belt = self.j.LeftLeg[2], self.waist - 0.03
        trousers = lambda q: (q[:, 2] > knee) & (q[:, 2] < belt) & (np.abs(q[:, 0]) < 0.28)
        return body.drop_covered(clothes, lambda q: always(q) | trousers(q), lambda q: q[:, 2] > neck, keep)

    def eyes(self):
        """Parlak kornea ayrı bir kabuktur; parlaklık pürüzsüzlükten geldiği için atılır."""
        garment = self.wardrobe.item("eyeMesh", "eyes")
        keep = [i for i, f in enumerate(garment.face_uvs) if not (garment.uvs[f][:, 0].min() > 0.86 and garment.uvs[f][:, 1].max() < 0.14)]
        weights = np.tile(self.bone_weights(Head=1), (len(garment.refs), 1))
        # Kapak kapanırken göz biraz geri çekilir; kapağın içinden dışarı taşmaz.
        back = np.tile([0, 0.0035, 0], (len(garment.refs), 1))
        return Piece.from_garment(garment, garment.fit(self.points), weights, self.bones, EYE, lambda q: keep,
                                  {"blink": back, "pain": back * 0.7})

    def strands(self, kind, name):
        """Saç, kaş, kirpik: başa bağlı, saydam kenarlı yüzeyler."""
        garment = self.wardrobe.item(kind, name)
        return self.on_head(garment, 0), garment.material

    def on_head(self, garment, region, keep=None):
        """Başa bağlı parça. Yüz ifadesini yüzle birlikte yapar."""
        weights = np.tile(self.bone_weights(Head=1), (len(garment.refs), 1))
        faces = {name: garment.follow(shift) for name, shift in self.faces.items()}
        return Piece.from_garment(garment, garment.fit(self.points), weights, self.bones, region, keep, faces)

    def teeth(self):
        """Ağız açılınca görünen dişler."""
        garment = self.wardrobe.item("teeth", "teeth_base")
        gum = rgb("5A2624")
        dye = lambda photo, p, uv: lerp(gum, photo * [0.86, 0.82, 0.76], smoothstep(0.25, 0.5, photo.mean(1)))
        return self.on_head(garment, self.layer(garment.material["diffuse"], dye, rough=0.85, shaded=0))

    ponytail = False  # Saçı enseden aşağı sarkan at kuyruğuysa True.

    def swinging_hair(self, piece):
        """Saçın kafadan uzak kısmı sallanır: kısa saçın tepesi, topuzun tamamı, at kuyruğu."""
        if self.ponytail:
            return self.swinging_tail(piece)
        middle = np.array([0, self.j.Head[1], self.eye["l"][2]])
        far = piece.points[np.argmax(np.linalg.norm(piece.points - middle, axis=1) * (piece.points[:, 2] > middle[2]))]
        sway = self.sway_bone("Hair", middle, far, "Head")
        head = self.bones.index("mixamorig:Head")
        scalp = Piece.from_human(self.human, self.points, self.weights, ["body"], self.bones, SKIN).surface()
        for v in piece.bm.verts:
            w = float(smoothstep(0.012, 0.055, scalp.find_nearest(v.co)[3])) * 0.9
            v[piece.deform][head], v[piece.deform][sway] = 1 - w, w
        return piece

    def swinging_tail(self, piece):
        """At kuyruğu iki kemikle sallanır: bağlandığı yer başla, ucu geriden gelir."""
        q = piece.points
        back = q[:, 1] > self.j.Neck[1] + 0.05
        root = np.array([0, q[back & (np.abs(q[:, 2] - self.eye["l"][2]) < 0.02), 1].max() - 0.015, self.eye["l"][2] + 0.01])
        tip = np.array([0, q[np.argmin(q[:, 2]), 1], q[:, 2].min()])
        middle = (root + tip) / 2
        upper = self.sway_bone("PonyUp", root, middle, "Head")
        lower = self.sway_bone("PonyLow", middle, tip, "SwayPonyUp")
        head = self.bones.index("mixamorig:Head")
        for v in piece.bm.verts:
            t = (root[2] - v.co.z) / (root[2] - tip[2])
            loose = float(smoothstep(0.02, 0.30, t)) * float(smoothstep(root[1] - 0.05, root[1] - 0.02, v.co.y))
            late = float(smoothstep(0.35, 0.65, t))
            v[piece.deform].clear()
            v[piece.deform][head], v[piece.deform][upper], v[piece.deform][lower] = 1 - loose, loose * (1 - late), loose * late
        return piece

    def swinging_hem(self, piece, waist, drop):
        """Ceketin ve eteğin ucu, bacakları izlerken biraz da geriden gelir."""
        layer = piece.deform
        for side, sign in SIDES:
            hip = getattr(self.j, side + "UpLeg")
            sway = self.sway_bone(f"Hem{side}", hip, hip - [0, 0, drop + 0.08], side + "UpLeg")
            leg = self.bones.index(f"mixamorig:{side}UpLeg")
            for v in piece.bm.verts:
                share = v[layer].get(leg, 0)
                if share > 0 and v.co.z < waist and abs(v.co.x) < 0.30:
                    loose = share * 0.75 * float(smoothstep(waist - drop * 0.3, waist - drop, v.co.z))
                    v[layer][leg], v[layer][sway] = share - loose, loose

    def follow_legs(self, piece, waist, drop):
        """Etek ucu bacakları yarı yarıya izler, beli kalçadan kopmaz."""
        layer = piece.deform
        hips = self.bones.index("mixamorig:Hips")
        legs = [self.bones.index(f"mixamorig:{s}UpLeg") for s, _ in SIDES]
        for v in piece.bm.verts:
            if v.co.z > waist or abs(v.co.x) > 0.30:
                continue
            t = float(smoothstep(waist, waist - drop, v.co.z)) * 0.92
            right = float(smoothstep(0.07, -0.07, v.co.x))
            v[layer].clear()
            v[layer][hips] = 1 - t
            v[layer][legs[0]] = t * (1 - right)
            v[layer][legs[1]] = t * right
        self.swinging_hem(piece, waist, drop)

    def wide_sleeves(self, piece, length, width):
        """Kimono kolu: koltuk altında gövdeye, gerisinde üst kola bağlıdır; sarkan kısmı sallanır.

        Dirseğe bağlanmaz: dirsek bükülünce bol kumaş dişli dişli açılır.

        length: omuzdan dirseğe olan boyun katı. width: kumaşın ne kadar sarkacağı (1: olduğu gibi).
        """
        layer = piece.deform
        for side, sign in SIDES:
            shoulder, elbow = getattr(self.j, side + "Arm"), getattr(self.j, side + "ForeArm")
            size = np.linalg.norm(elbow - shoulder)
            way = (elbow - shoulder) / size
            down = np.cross(way, [0, sign, 0])  # Dinlenirken kumaşın sarktığı yön: koldan gövdeye ve aşağı.
            down *= -np.sign(down[2]) / np.linalg.norm(down)
            sway = self.sway_bone(f"Sleeve{side}", elbow, elbow + down * 0.2, side + "Arm")
            torso = abs(shoulder[0]) * 0.86
            bone = lambda name, side=side: self.bones.index(f"mixamorig:{side}{name}")
            piece.cut(shoulder + way * size * length, way, lambda c, s=sign: c.x * s > torso + 0.02 and c.z > self.waist - 0.14)
            ends = piece.distances([v for v in piece.bm.verts if v.is_boundary and abs((np.array(v.co) - shoulder) @ way - size * length) < 1e-3])
            places = []
            for v in piece.bm.verts:
                p = np.array(v.co)
                along = (p - shoulder) @ way
                off = p - shoulder - way * along
                out = p[0] * sign - torso
                if out <= 0 or p[2] < self.waist - 0.14:
                    continue
                arm = float(smoothstep(0, 1, out / (out + max(np.linalg.norm(off) - 0.04, 0.012))))
                # Sarkan kumaş gövdeye yakındır ama kolundur; kol ağzına kumaş üstünden uzaklığı bunu gösterir.
                arm = max(arm, 1 - float(smoothstep(0.05, 0.13, ends.get(v, 1))))
                droop = max(off @ down, 0) * width
                hang = arm * 0.85 * float(smoothstep(0.03, 0.12, droop))
                high = float(smoothstep(shoulder[2] - 0.22, shoulder[2] - 0.04, p[2]))
                fresh = {bone("Arm"): arm - hang, sway: hang, bone("Shoulder"): (1 - arm) * high,
                         self.bones.index("mixamorig:Spine2"): (1 - arm) * (1 - high)}
                mix, old = float(smoothstep(0, 0.03, out)), dict(v[layer])
                v[layer].clear()
                for index in {*old, *fresh}:
                    v[layer][index] = old.get(index, 0) * (1 - mix) + fresh.get(index, 0) * mix
                places.append((v, p + down * (droop - max(off @ down, 0)) * arm))
            for v, p in places:
                v.co = p
        return piece

    def cut_sleeves(self, piece, amount, fitted=False):
        """Kolu omuzdan dirseğe `amount` oranında bırakır. `fitted`: kola yapışan, dar kol."""
        for side, sign in SIDES:
            a, b = getattr(self.j, side + "Arm"), getattr(self.j, side + "ForeArm")
            if fitted:
                way = (b - a) / np.linalg.norm(b - a)
                piece.cut(a + (b - a) * amount, way, lambda c, a=a, way=way: np.linalg.norm(np.cross(np.array(c) - a, way)) < 0.10)
                continue
            low = abs(a[0]) + 0.10  # Koltuk altının altında gövdenin yanını kesmesin.
            piece.cut(a + (b - a) * amount, b - a, lambda c, s=sign, z=a[2]: c.x * s > (0.17 if c.z > z - 0.08 else low))
        return piece

    def sash(self, z, tall, thick, garment, dye, knot_side=0.35, weave="linen", knot=True, ends=True, fitted=False):
        """Belden dolanan kuşak: çevreyi giysiden ölçer, önde düğüm ve iki uç bırakır.

        knot: False ise uçlar alttan sarkar, ends: False ise hiç sarkmaz. fitted: belin girintisine uyar, düz silindir olmaz.
        """
        p = Piece(self.bones, self.layer(photo="flat", dye=dye, folds=0.002, weave=weave))
        around = 40
        angles = np.linspace(0, 2 * np.pi, around, endpoint=False)
        slab = lambda middle, half: garment[(np.abs(garment[:, 2] - middle) < half) & (np.abs(garment[:, 0]) < 0.3)]
        center = np.array([0, slab(z, tall * 0.35)[:, 1].mean()])

        def reach(ring_points):
            radius = np.zeros(around)
            for i, a in enumerate(angles):
                d = np.array([np.cos(a), np.sin(a)])
                local = ring_points[:, :2] - center
                facing = (local @ d) / np.maximum(np.linalg.norm(local, axis=1), 1e-9)
                near = facing > 0.985
                radius[i] = (local[near] @ d).max() if near.any() else np.nan
            bad = np.isnan(radius)
            radius[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), radius[~bad])
            return (np.roll(radius, 1) + radius * 2 + np.roll(radius, -1)) / 4

        radius = reach(slab(z, tall * 0.35))
        levels = np.array([-0.5, -0.17, 0.17, 0.5])
        fits = np.array([reach(slab(z + h * tall, max(tall * 0.2, 0.014))) for h in levels]) if fitted else None

        profile = [(-0.5, 0.2), (-0.46, 0.85), (-0.15, 1.05), (0.15, 0.95), (0.46, 0.8), (0.5, 0.2)]
        rings = []
        for h, out in profile:
            r = (radius if fits is None else np.array([np.interp(h, levels, row) for row in fits.T])) + thick * out
            tilt = 0.012 * np.sin(angles)
            rings.append(np.stack([center[0] + np.cos(angles) * r, center[1] + np.sin(angles) * r,
                                   z + h * tall + tilt], axis=1))
        weights = self.bone_weights(Hips=0.6, Spine=0.4)
        p.add_strip(rings, weights)

        if not ends:
            return p
        # Düğüm önde, hafif yandadır.
        a = -np.pi / 2 + knot_side
        k = int(round(a % (2 * np.pi) / (2 * np.pi) * around)) % around
        out = np.array([np.cos(a), np.sin(a), 0])
        side = np.array([-out[1], out[0], 0])
        base = np.array([*center, z]) + out * (radius[k] + thick)
        if not knot:
            base -= [*out[:2] * 0.006, tall * 0.40]
            self.tails(p, base, out, ((-0.020, 0.27, -0.10), (0.026, 0.22, 0.16)))
            return p
        turn = np.linspace(0, 2 * np.pi, 8, endpoint=False)
        blob = [base + out * (0.004 + 0.022 * np.sin(v)) + (np.outer(np.cos(turn), side) * 0.034
                + np.outer(np.sin(turn), [0, 0, 1]) * tall * 0.5) * np.cos(v) for v in np.linspace(0, np.pi / 2, 4)]
        p.add_strip(blob, self.bone_weights(Hips=1))
        self.tails(p, base, out, ((-0.018, 0.30, -0.10), (0.022, 0.24, 0.16)))
        return p

    def pocket_rag(self, garment, angle, z, dye):
        """Arka cepten sarkan bez. angle: önden arkaya, dövüşçünün sağından dolanan açı (derece)."""
        out = np.array([-np.sin(np.radians(angle)), -np.cos(np.radians(angle)), 0])
        inside = np.array([0, self.j.Hips[1], z])
        spot, *_ = garment.surface().ray_cast(inside + out * 0.4, -out)
        piece = Piece(self.bones, self.layer(photo="flat", dye=dye, folds=0.002, weave="linen"))
        self.tails(piece, np.array(spot) - out * 0.008, out, ((-0.012, 0.30, -0.06), (0.020, 0.23, 0.10)))
        return piece

    def tails(self, piece, base, out, shapes, width=0.027):
        """Belden sarkan, sallanan kumaş uçları. shapes: her uç için (yana kayma, boy, eğim)."""
        side = np.array([-out[1], out[0], 0])
        for number, (shift, length, lean) in enumerate(shapes, 1):
            def middle(t):
                return (base + side * (shift + lean * t * length) - np.array([0, 0, length * t])
                        + out * (0.012 + 0.03 * np.sin(t * 2.4)))

            upper = self.sway_bone(f"Tail{number}Up", middle(0), middle(0.5), "Hips")
            lower = self.sway_bone(f"Tail{number}Low", middle(0.5), middle(1), f"SwayTail{number}Up")
            hips = self.bones.index("mixamorig:Hips")
            strip, grade = [], []
            for t in np.linspace(0, 1, 7):
                w, d = width * (1 + 0.3 * t), 0.004
                strip.append([middle(t) - side * w + out * d, middle(t) + side * w + out * d,
                              middle(t) + side * w - out * d, middle(t) - side * w - out * d])
                row = np.zeros(len(self.bones))
                loose, late = smoothstep(0, 0.3, t), smoothstep(0.3, 0.7, t)
                row[[hips, upper, lower]] = 1 - loose, loose * (1 - late), loose * late
                grade.append(np.tile(row, (4, 1)))
            piece.add_strip(strip, np.array(grade))

    def hairline(self, p):
        """Saç bölgesinin içinde artı değer (metre)."""
        eye_z = self.eye["l"][2]
        front, back = self.eye["l"][1] - 0.02, self.eye["l"][1] + 0.19
        depth = np.clip((p[:, 1] - front) / (back - front), 0, 1)
        line = np.interp(depth, [0, 0.2, 0.36, 0.44, 0.56, 0.64, 0.8, 1],
                         [0.060, 0.056, 0.034, 0.008, 0.012, -0.045, -0.07, -0.075])
        return p[:, 2] - (eye_z + line)

    # --- Boya -------------------------------------------------------------

    skin_photo = "skin_young_caucasian_male.jpg"
    skin_tint = (1.0, 1.0, 1.0)
    eye_photo = "eyes_brown.png"
    hair_color = rgb("1E1612")
    beard = 0.0
    wrap_color = rgb("D9CDB4")
    wrap_range = None  # Ön kolda bandajın başı ve sonu; yoksa bandaj yok.
    ankle_wraps = False

    def paint_skin(self, p, opened, photo):
        """Gerçek deri fotoğrafı; sakal ve bandaj üstüne eklenir. `opened`: el açıkken aynı noktaların yeri."""
        color = photo * np.array(self.skin_tint)
        light = photo.mean(1)
        eye_z, eye_y = self.eye["l"][2], self.eye["l"][1]
        head = p[:, 2] > self.j.Neck[2]
        ax = np.abs(p[:, 0])
        # Ten tek renk değildir: iri lekeler, kan toplayan ve güneş gören yerler.
        color = color * (1 + 0.05 * self.noise(p, 34, 3) + 0.025 * self.noise(p, 210, 2))[:, None]
        blood = 0.35 * np.clip(self.noise(p + 3, 16, 2), 0, 1) + self.flushed(p, ax, eye_z, eye_y)
        color = color * (1 - np.clip(blood, 0, 1)[:, None] * [-0.04, 0.13, 0.12])
        # Gözenek ve kıl gibi ince ayrıntılar yüksekliğe de geçer.
        pores = np.clip(self.noise(p, 430) * 1.6 - 0.35, 0, 1)
        height = 0.0009 * (light - 0.6) - 0.00010 * pores + 0.00004 * self.noise(p, 640)
        color = color * (1 - 0.06 * pores)[:, None]
        # Ter: ışığı parlak yansıtan ıslak yerler ve üstündeki damlalar.
        wet = smoothstep(-0.30, 0.45, self.noise(p, 15, 3) + self.sweaty(p, ax, eye_z, eye_y))
        drops = smoothstep(0.62, 0.74, self.noise(p, 230)) * wet
        rough = 0.54 - 0.19 * wet + 0.05 * self.noise(p, 90, 2) - 0.12 * drops + 0.06 * pores
        height = height + 0.00012 * drops
        if self.matte:
            # Ter tek parça parlamaz: gözeneklerin arasında küçük benekler kalır.
            patch = np.clip(0.5 + 1.1 * self.noise(p, 75, 3), 0, 1)
            dull = 0.66 - 0.17 * wet * patch - 0.10 * drops + 0.05 * self.noise(p, 90, 2) + 0.05 * pores
            rough = rough + (dull - rough) * self.matte
            line = self.worried(p, ax, eye_z, eye_y)
            height = height - self.matte * (0.00030 * line + 0.00007 * pores)
            color = color * (1 - 0.16 * self.matte * line)[:, None]
        color, rough, height = self.paint_arms(p, color, rough, height)
        if self.beard:
            amount = self.bearded(p) * head
            strand = self.noise(p * [1, 1, 0.22] + 0.004 * self.noise(p, 90)[:, None], 900, 2)
            grain = np.clip(0.86 + 0.55 * strand, 0, 1)
            shade = self.beard_color * (1 + 0.55 * strand)[:, None]
            color = lerp(color, shade, np.clip(amount * grain, 0, 1) * self.beard)
            height = height + 0.0007 * amount * strand
            rough = rough + 0.25 * amount
        color, rough, height = self.paint_roots(p, color, rough, height, eye_z, eye_y)
        return self._paint_wraps(opened, color, rough, height)

    def flushed(self, p, ax, eye_z, eye_y):
        """Kanın yüzeye yakın olduğu yerler: burun, yanak, kulak, dirsek, diz, parmak."""
        face = smoothstep(eye_y + 0.045, eye_y + 0.005, p[:, 1]) * bump(p[:, 2], eye_z - 0.038, 0.020)
        warm = face * (0.8 * bump(ax, 0, 0.018) + 0.6 * bump(ax, 0.042, 0.018))
        warm = warm + 0.7 * smoothstep(0.062, 0.072, ax) * bump(p[:, 2], eye_z - 0.012, 0.035) * smoothstep(self.j.Neck[2] + 0.02, self.j.Neck[2] + 0.05, p[:, 2])
        for side, _ in SIDES:
            for name, size in (("ForeArm", 0.055), ("Leg", 0.07), ("Hand", 0.02), ("ToeBase", 0.07)):
                warm = warm + 0.55 * np.exp(-((p - getattr(self.j, side + name)) ** 2).sum(1) / size ** 2)
        return warm

    def sweaty(self, p, ax, eye_z, eye_y):
        """Çok terleyen yerler artı, az terleyenler eksi."""
        front = smoothstep(eye_y + 0.09, eye_y + 0.03, p[:, 1])
        face = front * (bump(p[:, 2], eye_z + 0.045, 0.028) + bump(ax, 0, 0.014) * bump(p[:, 2], eye_z - 0.03, 0.03))
        neck = bump(p[:, 2], self.j.Neck[2] - 0.02, 0.09)
        return 0.55 * face + 0.35 * neck - 0.12

    @property
    def beard_color(self):
        return self.hair_color

    def _bandage(self, p, turns, amount, color, rough, height):
        seam = smoothstep(0, 0.12, turns) * smoothstep(1, 0.93, turns)
        weave = self.noise(p, 900)
        dirt = 0.22 * smoothstep(-0.1, 0.5, self.noise(p + 7, 26, 3))
        cloth = self.wrap_color * (0.50 + 0.44 * seam + 0.08 * weave + 0.10 * self.noise(p, 30, 3) - dirt)[:, None]
        return (lerp(color, cloth, amount), rough * (1 - amount) + 0.92 * amount,
                height * (1 - amount) + amount * (0.0018 * turns * seam + 0.00012 * weave))

    def bearded(self, p):
        """Yüzün neresinde sakal çıkar? 0-1."""
        eye_y, eye_z, ax = self.eye["l"][1], self.eye["l"][2], np.abs(p[:, 0])
        lips = bump(ax, 0, 0.026) * bump(p[:, 2], eye_z - 0.0735, 0.0085) * (p[:, 1] < eye_y + 0.01)
        low = self.j.Neck[2] + 0.030 + 0.42 * (p[:, 1] - eye_y)  # Çene altı çizgisi arkaya yükselir.
        jaw = smoothstep(eye_z - 0.050, eye_z - 0.066, p[:, 2]) * smoothstep(low - 0.010, low + 0.014, p[:, 2])
        side = bump(p[:, 1], eye_y + 0.062, 0.017) * smoothstep(eye_z + 0.02, eye_z, p[:, 2]) * (p[:, 2] > eye_z - 0.065) * (ax > 0.05)
        front = smoothstep(eye_y + 0.080, eye_y + 0.055, p[:, 1])
        cheek = 1 - bump(ax, 0.034, 0.013) * bump(p[:, 2], eye_z - 0.056, 0.012) * 0.85
        return np.clip(jaw * front * cheek + side, 0, 1) * (1 - np.clip(lips * 1.5, 0, 1))

    def _paint_wraps(self, p, color, rough, height):
        """Ön kola, ele ve bileğe sarılı bez bandaj."""
        if self.wrap_range:
            t, _ = self.forearm(p)
            low, high = self.wrap_range
            edge = 0.012 * self.noise(p, 60)
            here = smoothstep(low - 0.01, low + 0.01, t + edge) * (1 - smoothstep(high - 0.01, high + 0.01, t + edge))
            turns = (t * 7.5 + np.arctan2(p[:, 1], np.abs(p[:, 0])) * 0.45) % 1
            color, rough, height = self._bandage(p, turns, here, color, rough, height)
        if self.ankle_wraps:
            t = self.shin(p)
            here = smoothstep(0.80, 0.82, t) * smoothstep(0.075, 0.095, p[:, 2] - 0.02 * (p[:, 1] < self.j.LeftFoot[1] - 0.04))
            color, rough, height = self._bandage(p, (p[:, 2] * 45) % 1, here, color, rough, height)
        return color, rough, height

    def paint_cloth(self, layer, p, flat, uv, photo, depth):
        """Kumaş: dokuma, kırışık gölgesi, solma ve kir. `flat`: kumaş düzken noktanın yeri (metre).

        Oyunda değişebilen iki rengin payını da verir.
        """
        if layer.finish:
            return self.paint_hard(layer, p, flat, depth)
        color = layer.dye(photo, p, uv) if layer.dye else photo
        shares = self.shares(lambda: layer.dye(photo, p, uv), color) if layer.dye else np.zeros((len(p), 2))
        rough = np.full(len(p), layer.rough) if np.isscalar(layer.rough) else layer.rough(photo)
        crease = self.noise(p * (0.4, 0.4, 2.2) + 0.03 * self.noise(p, 11)[:, None], 22, 3)
        fold = layer.folds * np.clip(1 - np.abs(crease) * 2.2, -0.6, 1)
        if layer.pulled:
            fold = fold + layer.pulled(p)
        depth = depth + fold
        thread, bumps = self.threads(layer.weave, flat)
        if layer.seams:
            # Dikiş: içe çökük çizgi, iki yanında ilmek, çevresinde büzülen kumaş.
            far, along = layer.seams(p)
            line = bump(far, 0, 0.0013)
            stitch = bump(far, 0.0042, 0.0008) * (np.cos(along * 2 * np.pi / 0.0055) > -0.2)
            pucker = self.noise(np.column_stack([along * 130, far * 25, np.full(len(p), 4.5)])) * smoothstep(0.016, 0.002, far)
            bumps = bumps - 0.0008 * line + 0.0003 * stitch + 0.0005 * pucker
            thread = thread - 0.35 * line + 0.30 * stitch + 0.10 * pucker
        # Kırışığın dibine ışık girmez; sürtünen tepesi solar.
        deep = np.clip(-depth / 0.007, 0, 1)
        worn = np.clip(depth / 0.007, 0, 1) if layer.weave else 0 * depth
        light = (1 + 0.09 * self.noise(p, 6, 3) + thread) * (1 - 0.42 * deep + 0.14 * layer.fade * worn)
        color = color * light[:, None]
        if layer.weave:
            grey = color.mean(1, keepdims=True)
            color = color + (grey - color) * (0.10 + 0.14 * worn)[:, None]
            dirt = smoothstep(0.50, 0.03, p[:, 2]) * np.clip(0.50 + 0.75 * self.noise(p, 13, 3), 0, 1) * 0.32
            color = lerp(color, self.dust, dirt)
            shares = shares * (1 - dirt)[:, None]
            rough = rough + 0.05 * self.noise(p, 40, 2)
        height = fold + bumps
        if layer.patches:
            under = color, rough, height
            color, rough, height, here = layer.patches(p, *under)
            shares = lerp(shares, self.shares(lambda: layer.patches(p, *under)[0], color), here)
        return color, rough, height, np.clip(shares, 0, 1)

    def shares(self, paint, color):
        """Oyunda değişebilen iki rengin payı: o renk siyah olsaydı ne kadar kararırdı."""
        out = np.zeros((len(color), 2))
        for k, name in enumerate(self.dyes):
            known = getattr(self, name)
            setattr(self, name, known * 0)
            out[:, k] = 1 - paint().sum(1) / np.maximum(color.sum(1), 1e-6)
            setattr(self, name, known)
        return np.clip(out, 0, 1)

    def paint_hard(self, layer, p, flat, depth):
        """Deri ve demir. Metalde iki pay da 1 olur; oyun metali buradan anlar (`outfits.ts`)."""
        color, rough, height, metal = layer.finish(p, flat)
        shares = self.shares(lambda: layer.finish(p, flat)[0], color)
        deep = np.clip(-depth / 0.007, 0, 1)
        dirt = (1 - metal) * smoothstep(0.40, 0.02, p[:, 2]) * np.clip(0.45 + 0.75 * self.noise(p, 13, 3), 0, 1) * 0.30
        color = lerp(color * (1 - 0.35 * deep)[:, None], self.dust, dirt)
        shares = np.clip(shares * (1 - dirt - metal)[:, None], 0, 1) + metal[:, None]
        return color, rough + 0.12 * dirt, height, np.clip(shares, 0, 1)

    def threads(self, weave, flat):
        """Dokumanın rengi ve yüksekliği (metre). İplikler gerçeğinden kalındır; oyunda dövüşçü uzaktan görünür."""
        if not weave:
            return 0.0, 0.0
        along, across, amount, rise = WEAVES[weave]
        place = lambda a, b, seed: np.column_stack([flat[:, 0] * a, flat[:, 1] * b, np.full(len(flat), seed)])
        warp, weft = self.noise(place(across, along, 3.5)), self.noise(place(along, across, 9.5))
        return amount * (warp + weft), rise * (warp + weft)


# Dokuma: metredeki ilmek sayısı (iplik boyunca, ipliğe dik), renk oynaması, kabarıklık (metre).
WEAVES = {
    "linen": (14, 260, 0.055, 0.00014),  # Kalınlığı değişen, seçilen iplikler.
    "canvas": (45, 330, 0.045, 0.00014),
    "jersey": (30, 420, 0.035, 0.00007),  # Tişört.
    "wool": (90, 380, 0.030, 0.00008),
    "silk": (10, 420, 0.030, 0.00003),
}
