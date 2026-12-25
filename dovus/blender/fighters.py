"""Dövüşçülerin ortak yapısı: vücut, yumruk, deri, giydirme ve boya.

Karakterlerin kendisi `roster.py` içindedir. Deri, saç, göz ve kumaş görüntüleri
MakeHuman'ın CC0 fotoğraflarından gelir (`wardrobe.py`).
"""
from types import SimpleNamespace

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from geometry import Noise, Piece, bump, smoothstep

SKIN, EYE = 0, 1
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

    def __init__(self, human, wardrobe):
        self.human = human
        self.wardrobe = wardrobe
        self.layers = [None, None]  # Deri ve göz ayrı boyanır; kıyafetler 2'den başlar.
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

    # --- Giydirme ---------------------------------------------------------

    def layer(self, photo, dye=None, normal=None, folds=0.0, rough=0.85, crush=1.0):
        """Yeni bir kumaş katmanı tanımlar, bölge numarasını döndürür.

        dye: (fotoğraf parlaklığı ve rengi, konum, UV) -> renk. crush: kırışık gücü.
        """
        self.layers.append(SimpleNamespace(photo=photo, dye=dye, normal=normal, folds=folds, rough=rough, crush=crush))
        return len(self.layers) - 1

    def wear(self, kind, name, dye, keep=None, photo="dye", rough=0.85, crush=1.0, loose=0.0):
        """Gardıroptan bir giysiyi bedene oturtur. keep: alınacak parçaların sırası (hepsi: None)."""
        garment = self.wardrobe.item(kind, name)
        groups = garment.components()
        parts = None if keep is None else (lambda q: [i for k in keep for i in groups[k]])
        source = garment.material
        photo = "flat" if photo == "flat" else source.get(photo) or source["diffuse"]
        region = self.layer(photo, dye, source.get("normal"), rough=rough, crush=crush)
        points = garment.fit(self.points)
        weights = garment.skinning(self.weights)
        piece = Piece.from_garment(garment, points, weights, self.bones, region, parts)
        if loose:
            piece.inflate(lambda q: np.full(len(q), loose))
        return piece

    def billow(self, piece, waist, ankle, loose):
        """Paçaları şalvar gibi bollaştırır, bilekte toplar."""
        crotch = self.j.LeftUpLeg[2] - 0.10

        def amount(q):
            shin = self.shin(q)
            leg = smoothstep(crotch + 0.12, crotch - 0.2, q[:, 2])
            gather = 1 - smoothstep(ankle - 0.13, ankle - 0.01, shin)
            folds = 1 + 0.5 * self.noise(q * [1, 1, 0.35], 14, 2)
            return loose * leg * (0.35 + 0.65 * bump(shin, 0.35, 0.55)) * gather * folds

        piece.inflate(amount)
        q = piece.points
        low = q[:, 2] < crotch
        q[low, 0] = np.sign(q[low, 0]) * np.maximum(np.abs(q[low, 0]), 0.010)
        piece.points = q
        return piece

    def skin(self, clothes, always=lambda q: np.zeros(len(q), bool)):
        """Kıyafetin altında kalan ten yüzeyleri hiç üretilmez."""
        body = Piece.from_human(self.human, self.points, self.weights, ["body"], self.bones, SKIN)
        surfaces = [c.surface() for c in clothes]
        neck = self.j.Neck[2] + 0.03
        covered = {}
        for v in body.bm.verts:
            if v.co.z > neck:
                covered[v] = False
                continue
            start = v.co - v.normal * 0.016
            hits = (s.ray_cast(start, v.normal, 0.09) for s in surfaces)
            covered[v] = any(normal is not None and normal.dot(v.normal) > 0.2 for _, normal, _, _ in hits)
        points = body.points
        forced = always(points)
        for v, f in zip(body.bm.verts, forced):
            covered[v] = covered[v] or bool(f)
        # Kenarda iki sıra ten bırakılır; eklem bükülünce boşluk görünmesin.
        for _ in range(2):
            open_verts = {v for v, c in covered.items() if not c}
            for v in open_verts:
                for e in v.link_edges:
                    other = e.other_vert(v)
                    if not forced[other.index]:
                        covered[other] = False
        drop = [f for f in body.bm.faces if all(covered[v] for v in f.verts)]
        bmesh.ops.delete(body.bm, geom=drop, context="FACES")
        body.bm.verts.index_update()
        return body

    def eyes(self):
        """Parlak kornea ayrı bir kabuktur; parlaklık pürüzsüzlükten geldiği için atılır."""
        garment = self.wardrobe.item("eyeMesh", "eyes")
        keep = [i for i, f in enumerate(garment.face_uvs) if not (garment.uvs[f][:, 0].min() > 0.86 and garment.uvs[f][:, 1].max() < 0.14)]
        weights = np.tile(self.bone_weights(Head=1), (len(garment.refs), 1))
        return Piece.from_garment(garment, garment.fit(self.points), weights, self.bones, EYE, lambda q: keep)

    def strands(self, kind, name):
        """Saç, kaş, kirpik: başa bağlı, saydam kenarlı yüzeyler."""
        garment = self.wardrobe.item(kind, name)
        weights = np.tile(self.bone_weights(Head=1), (len(garment.refs), 1))
        return Piece.from_garment(garment, garment.fit(self.points), weights, self.bones, 0), garment.material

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

    def sash(self, z, tall, thick, garment, dye, knot_side=0.35):
        """Belden dolanan kuşak: çevreyi giysiden ölçer, önde düğüm ve iki uç bırakır."""
        p = Piece(self.bones, self.layer(photo="flat", dye=dye, folds=0.002))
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

    # --- Boya -------------------------------------------------------------

    skin_photo = "skin_young_caucasian_male.jpg"
    skin_tint = (1.0, 1.0, 1.0)
    eye_photo = "eyes_brown.png"
    hair_color = rgb("1E1612")
    beard = 0.0
    wrap_color = rgb("D9CDB4")
    wrap_range = None  # Ön kolda bandajın başı ve sonu; yoksa bandaj yok.
    ankle_wraps = False

    def paint_skin(self, p, n, photo):
        """Gerçek deri fotoğrafı; sakal ve bandaj üstüne eklenir."""
        color = photo * np.array(self.skin_tint)
        light = photo.mean(1)
        # Gözenek ve kıl gibi ince ayrıntılar yüksekliğe de geçer.
        height = 0.0010 * (light - 0.6) + 0.00006 * self.noise(p, 520, 2)
        rough = 0.50 + 0.05 * self.noise(p, 12, 3)
        eye_z, eye_y = self.eye["l"][2], self.eye["l"][1]
        head = p[:, 2] > self.j.Neck[2]
        ax = np.abs(p[:, 0])
        if self.beard:
            lips = bump(ax, 0, 0.026) * bump(p[:, 2], eye_z - 0.0735, 0.0085) * (p[:, 1] < eye_y + 0.01)
            low = self.j.Neck[2] + 0.030 + 0.42 * (p[:, 1] - eye_y)  # Çene altı çizgisi arkaya yükselir.
            jaw = smoothstep(eye_z - 0.050, eye_z - 0.066, p[:, 2]) * smoothstep(low - 0.010, low + 0.014, p[:, 2])
            side = bump(p[:, 1], eye_y + 0.062, 0.017) * smoothstep(eye_z + 0.02, eye_z, p[:, 2]) * (p[:, 2] > eye_z - 0.065) * (ax > 0.05)
            front = smoothstep(eye_y + 0.080, eye_y + 0.055, p[:, 1])
            cheek = 1 - bump(ax, 0.034, 0.013) * bump(p[:, 2], eye_z - 0.056, 0.012) * 0.85
            amount = np.clip(jaw * front * cheek + side, 0, 1) * (1 - np.clip(lips * 1.5, 0, 1)) * head
            strand = self.noise(p * [1, 1, 0.22] + 0.004 * self.noise(p, 90)[:, None], 900, 2)
            grain = np.clip(0.86 + 0.55 * strand, 0, 1)
            shade = self.beard_color * (1 + 0.55 * strand)[:, None]
            color = lerp(color, shade, np.clip(amount * grain, 0, 1) * self.beard)
            height = height + 0.0007 * amount * strand
            rough = rough + 0.25 * amount
        return self._paint_wraps(p, color, rough, height)

    @property
    def beard_color(self):
        return self.hair_color

    def _bandage(self, p, turns, amount, color, rough, height):
        seam = smoothstep(0, 0.12, turns) * smoothstep(1, 0.93, turns)
        weave = self.noise(p, 900)
        cloth = self.wrap_color * (0.62 + 0.34 * seam + 0.06 * weave + 0.10 * self.noise(p, 30, 3))[:, None]
        return (lerp(color, cloth, amount), rough * (1 - amount) + 0.92 * amount,
                height * (1 - amount) + amount * (0.0018 * turns * seam + 0.00012 * weave))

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

    def paint_cloth(self, layer, p, uv, photo):
        """Kumaş: fotoğrafın dokusu boyanır; iplik ve hafif solma eklenir."""
        color = layer.dye(photo, p, uv) if layer.dye else photo
        fade = 1 + 0.05 * self.noise(p, 7, 2) + 0.05 * self.noise(p, 750)
        crease = self.noise(p * (0.4, 0.4, 2.2) + 0.03 * self.noise(p, 11)[:, None], 22, 3)
        height = layer.folds * np.clip(1 - np.abs(crease) * 2.2, -0.6, 1) + 0.00010 * self.noise(p, 800)
        rough = np.full(len(p), layer.rough) if np.isscalar(layer.rough) else layer.rough(photo)
        return color * fade[:, None], rough, height


def dyed(color, low=0.0, gain=1.0):
    """Gri fotoğrafı verilen renge boyar; dikiş ve kırışık izleri kalır."""
    return lambda photo, p, uv: color * np.clip(low + photo.mean(1) * gain, 0, 1.6)[:, None]
