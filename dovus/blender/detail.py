"""Yakından görünen ince ayrıntılar: kas, damar, dirsek, saç dibi, kaş, saç tutamı, dikiş ve yaka.

`fighters.py` içindeki dövüşçünün parçasıdır. Her ayrıntının gücü sınıfta bir sayıdır; 0 ya da False ise hiç yapılmaz.
"""
import functools

import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

from drape import blurred
from geometry import Piece, bump, smoothstep
from makehuman import BODY_VERTS
from wardrobe import sample

SIDES = (("Left", 1), ("Right", -1))

# Kolda yer: boyu (0 omuz, 1 dirsek, 2 bilek) ve çevresi (derece; 0 ön, 90 gövdeye bakan yan, 180 arka).
# Damarlar: geçtiği (boy, çevre) noktaları ve kalınlığı.
VEINS = (
    (((0.30, -50), (0.60, -36), (0.95, -28)), 1.0),
    (((0.62, -36), (0.80, -12), (0.96, 8)), 0.8),
    (((0.45, 66), (0.75, 58), (0.96, 44)), 0.7),
    (((1.03, -24), (1.20, -34), (1.50, -52)), 1.0),
    (((1.03, 8), (1.22, 16), (1.50, 30)), 0.8),
    (((1.10, -28), (1.28, -4), (1.50, 4)), 0.7),
    (((1.05, 48), (1.25, 66), (1.50, 78)), 0.8),
    (((1.12, 150), (1.30, 128), (1.50, 122)), 0.7),
)


def turn(a):
    """Açı farkını -180..180 arasına getirir."""
    return (a + 180) % 360 - 180


def cloud(points):
    tree = KDTree(len(points))
    for i, p in enumerate(points.tolist()):
        tree.insert(p, i)
    tree.balance()
    return tree


def nearest(tree, p, grid=0.0009):
    """Her noktanın ağaçtaki en yakın noktası ve uzaklığı. Birbirine `grid` metreden yakın noktalar birlikte sorulur."""
    _, first, where = np.unique(np.round(p / grid).astype(np.int64) @ [1, 1 << 20, 1 << 40], return_index=True, return_inverse=True)
    found = [tree.find(q) for q in p[first].tolist()]
    return np.array([f[1] for f in found])[where.ravel()], np.array([f[2] for f in found])[where.ravel()]


class Detail:
    brawn = 0.0  # Kas hatlarının ne kadar belirginleştiği.
    veins = 0.0  # Kollardaki damar ve dirsek kırışığı.
    carved = 0.45  # Kasların arasındaki çukurun ne kadar koyulaştığı.
    matte = 0.0  # Derinin ne kadar mat olduğu; ter yalnızca benek benek parlar.
    rooted = False  # Saç ve kaşın dibi deriye de boyanır; kenarı bıçak gibi kesilmez.
    locks = 0  # Alın ve şakak çizgisine eklenen saç tutamı.
    hair_rough = 0.5
    hair_relief = 0.0  # Saç tellerinin kabartısı; parlaklığı tellere böler.
    hair_contrast = 1.0  # Açık ve koyu tellerin farkı.
    brow_gain = 1.0  # İnce kaş tellerinin dolgunluğu.

    # --- Vücut ------------------------------------------------------------

    def muscled(self, points):
        """Kasların arasındaki çukuru derinleştirir, tepesini yükseltir. Yüz, el ve ayak değişmez."""
        if not self.brawn:
            return points
        body, faces = points[:BODY_VERTS], self.human.groups["body"]
        edges = np.unique(np.sort([(f[i], f[i - 1]) for f, _ in faces for i in range(len(f))], axis=1), axis=0)
        t, _, r = self.on_arm(body)
        arm = smoothstep(0.05, 0.35, t) * (1 - smoothstep(1.62, 1.85, t)) * (r < 0.12)
        z = body[:, 2]
        trunk = smoothstep(self.j.LeftFoot[2] + 0.05, self.j.LeftFoot[2] + 0.12, z) * (1 - smoothstep(self.j.Neck[2] + 0.01, self.j.Neck[2] + 0.05, z))
        amount = np.where(t > 0.05, arm, 0.55 * trunk * (np.abs(body[:, 0]) < 0.33))
        shift = (body - blurred(body, edges, 5)) * amount[:, None] * self.brawn
        out = points.copy()
        out[:BODY_VERTS] += blurred(shift, edges, 1)
        return out

    def on_arm(self, p):
        """Koldaki yer: boyu, çevresi (derece) ve eksene uzaklığı (metre). Kolda olmayanın boyu -9'dur."""
        t, turned, r = np.full(len(p), -9.0), np.zeros(len(p)), np.full(len(p), 9.0)
        for side, sign in SIDES:
            joints = [getattr(self.j, side + name) for name in ("Arm", "ForeArm", "Hand")]
            for k in (0, 1):
                a, b = joints[k], joints[k + 1]
                length = np.linalg.norm(b - a)
                way = (b - a) / length
                s = (p - a) @ way / length
                off = p - a - np.outer(s * length, way)
                far = np.linalg.norm(off, axis=1)
                front = np.array([0, -1, 0]) + way * way[1]
                front /= np.linalg.norm(front)
                inner = np.cross(way, front) * sign
                here = (p[:, 0] * sign > 0) & (far < 0.12) & (far < r) & (s > 0 if k else s <= 1.08)
                t, r = np.where(here, s + k, t), np.where(here, far, r)
                turned = np.where(here, np.degrees(np.arctan2(off @ inner, off @ front)), turned)
        return t, turned, r

    def paint_arms(self, p, color, rough, height):
        """Kol: kaslar arasındaki çizgiler, deri altındaki damarlar, dirsek kırışıkları."""
        t, a, r = self.on_arm(p)
        here = np.flatnonzero((t > 0.2) & (t < 1.75))
        if not self.veins or not len(here):
            return color, rough, height
        q, t, a, r = p[here], t[here], a[here], r[here]
        across = lambda middle: np.radians(np.abs(turn(a - middle))) * r  # Yay uzunluğu, metre.
        upper = smoothstep(0.28, 0.42, t) * (1 - smoothstep(0.84, 0.97, t))
        lower = smoothstep(1.06, 1.16, t)
        # Pazının iki yanı, arka kolun ortası ve ön koldaki uzun kasların arası.
        groove = upper * (bump(across(-74 + 8 * np.sin(t * 5)), 0, 0.0075) + 0.8 * bump(across(80), 0, 0.0080))
        groove = groove + 0.7 * upper * smoothstep(0.50, 0.72, t) * bump(across(180), 0, 0.0085)
        groove = groove + 0.8 * lower * (bump(across(-62), 0, 0.0070) + bump(across(118), 0, 0.0070) + 0.8 * bump(across(20), 0, 0.0065))
        rise = -0.0016 * groove
        shade = 0.13 * groove
        # Damar kıvrılarak gider, yer yer derine iner.
        blue = np.zeros(len(q))
        for number, (path, thick) in enumerate(VEINS):
            at, middle = np.array(path, dtype=float).T
            side = np.where(q[:, 0] > 0, 0, 40) + number * 11.0
            line = np.column_stack([t * 5, side, side])
            wander = 11 * self.noise(line, 1, 2)
            shows = smoothstep(at[0] - 0.02, at[0] + 0.08, t) * (1 - smoothstep(at[-1] - 0.10, at[-1] + 0.02, t))
            shows = shows * np.clip(0.75 + 0.9 * self.noise(line + 5, 0.8), 0.15, 1)
            off = across(np.interp(t, at, middle) + wander)
            rise = rise + 0.00085 * thick * shows * bump(off, 0, 0.0021 * thick)
            blue = np.maximum(blue, thick * shows * bump(off, 0, 0.0026 * thick))
        # Dirseğin arkası: kemik çıkıntısı üstünde buruşan, koyu, kuru deri.
        elbow = np.zeros(len(q))
        lines = np.zeros(len(q))
        for side, sign in SIDES:
            top, joint, hand = (getattr(self.j, side + name) for name in ("Arm", "ForeArm", "Hand"))
            up, down = (top - joint) / np.linalg.norm(top - joint), (hand - joint) / np.linalg.norm(hand - joint)
            out = -(up + down) / np.linalg.norm(up + down)
            near = np.linalg.norm(q - joint - out * 0.045, axis=1)
            mine = np.exp(-(near / 0.030) ** 2) * (q[:, 0] * sign > 0)
            s = (q - joint) @ ((down - up) / np.linalg.norm(down - up))
            s = s + 0.004 * self.noise(q, 60, 2) + 3.0 * np.abs(near) ** 2
            lines = lines + mine * np.clip(np.cos(s * 2 * np.pi / 0.0085), 0, 1) ** 3
            elbow = elbow + mine
        rise = rise - 0.00075 * lines * self.veins
        color, rough, height = color.copy(), rough.copy(), height.copy()
        color[here] *= (1 - np.clip(shade + 0.22 * lines + 0.10 * elbow, 0, 0.6))[:, None] ** [0.8, 1.1, 1.1]
        color[here] *= 1 - self.veins * blue[:, None] * [0.13, 0.06, 0.0]
        rough[here] += 0.10 * elbow
        height[here] += rise * self.veins
        return color, rough, height

    def worried(self, p, ax, eye_z, eye_y):
        """Alın ve kaş arası çizgileri: 0-1."""
        front = smoothstep(eye_y + 0.035, eye_y + 0.005, p[:, 1])
        wave = 0.0022 * self.noise(p, 45, 2) + 0.10 * ax ** 1.5
        lines = sum(share * bump(p[:, 2] - eye_z - up + wave, 0, 0.0011) for up, share in ((0.036, 0.7), (0.046, 1.0), (0.056, 0.6)))
        broken = np.clip(0.7 + 0.9 * self.noise(p + 9, 40), 0, 1)
        lines = lines * broken * smoothstep(0.046, 0.030, ax)
        frown = bump(ax + 0.0012 * self.noise(p, 90), 0.0085, 0.0011) * bump(p[:, 2], eye_z + 0.017, 0.007)
        return front * np.clip(lines + 0.8 * frown, 0, 1)

    # --- Saç ve kaş -------------------------------------------------------

    @functools.cached_property
    def ears(self):
        """Kulak köşeleri."""
        shift = np.abs(sum(self.human._target(f"ears/{side}-ear-trans-backward") for side in "lr")).sum(1)
        return np.flatnonzero(shift > shift.max() * 0.7)

    def grown(self, kind, name, photo, step=0.0014):
        """Saç ya da kaş yüzeyinden sık noktalar ve oradaki dolgunluk (0 saydam, 1 dolu)."""
        garment = self.wardrobe.item(kind, name)
        image, points = self.wardrobe.image(garment.material.get(photo) or garment.material["diffuse"]), garment.fit(self.points)
        spots, uvs = [], []
        for face, corners in zip(garment.faces, garment.face_uvs):
            for k in range(1, len(face) - 1):
                p, t = points[[face[0], face[k], face[k + 1]]], garment.uvs[[corners[0], corners[k], corners[k + 1]]]
                n = int(np.ceil(np.linalg.norm(p - np.roll(p, 1, 0), axis=1).max() / step))
                i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
                i, j = i[i + j <= n] / max(n, 1), j[i + j <= n] / max(n, 1)
                share = np.stack([1 - i - j, i, j], axis=1)
                spots.append(share @ p)
                uvs.append(share @ t)
        return np.concatenate(spots), sample(image, np.concatenate(uvs), smooth=4)[:, 3]

    @functools.cached_property
    def scalp(self):
        body = Piece.from_human(self.human, self.points, self.weights, ["body"], self.bones, 0)
        surface = body.surface()
        body.bm.free()
        return surface

    @functools.cached_property
    def hair_cloud(self):
        """Saçın dolu yerlerinin deriye düşen izi."""
        spots, full = self.grown("hair", self.hair, self.hair_photo)
        spots = [self.scalp.find_nearest(p)[0] for p in spots[full > 0.42].tolist()]
        return cloud(np.array(spots))

    @functools.cached_property
    def brow_cloud(self):
        spots, full = self.grown("eyebrows", self.brows, "diffuse", 0.0006)
        return cloud(spots[full > 0.22])

    @functools.cached_property
    def head_cloud(self):
        """Baştaki köşeler ve kulak olup olmadıkları."""
        index = np.flatnonzero(self.points[:BODY_VERTS, 2] > self.j.Neck[2])
        return cloud(self.points[index]), np.isin(index, self.ears)

    def paint_roots(self, p, color, rough, height, eye_z, eye_y):
        """Saçın dibi: saçın altında koyu, kenarında kısa ve seyrek teller. Kaşın altı da dolar."""
        if not self.rooted:
            return color, rough, height
        color, rough, height = color.copy(), rough.copy(), height.copy()
        here = np.flatnonzero(p[:, 2] > self.j.Neck[2] - 0.08)
        q = p[here]
        _, far = nearest(self.hair_cloud, q)
        tree, ears = self.head_cloud
        ear = ears[nearest(tree, q)[0]]
        # Alında kısa, şakakta ve ensede uzun geçiş: ustura gibi değil, kısaltılmış saç gibi.
        front = smoothstep(eye_y + 0.055, eye_y + 0.020, q[:, 1])
        reach = 0.024 - 0.011 * front
        ragged = far - 0.003 + 0.0045 * self.noise(q, 120, 2) + 0.003 * self.noise(q, 420)
        amount = np.clip(1 - ragged / reach, 0, 1) ** 0.8 * ~ear
        strand = self.noise(q * [1, 1, 0.20] + 0.003 * self.noise(q, 90)[:, None], 950, 2)
        grain = np.clip(amount * 1.25 + 1.0 * strand - 0.16, 0, 1) * smoothstep(0.05, 0.35, amount)
        shade = self.hair_color * (0.8 * self.hair_gain + 0.5 * strand)[:, None]

        brow = nearest(self.brow_cloud, q)[1]
        brow = smoothstep(0.0022, 0.0002, brow + 0.0008 * self.noise(q, 300)) * (np.abs(q[:, 2] - eye_z) < 0.05)
        lash = self.noise(q * [0.30, 1, 1] + 0.002 * self.noise(q, 120)[:, None], 1000, 2)
        thick = np.clip(brow * 1.1 + 0.9 * lash - 0.18, 0, 1) * smoothstep(0, 0.2, brow)
        for cover, tone, tel in ((grain * 0.93, shade, strand), (thick * 0.80, self.beard_color * (1.25 + 0.4 * lash)[:, None], lash)):
            color[here] = color[here] + (tone - color[here]) * cover[:, None]
            rough[here] += (0.74 - rough[here]) * cover
            height[here] += 0.0004 * cover * tel
        return color, rough, height

    def lock_pieces(self):
        """Saç çizgisine dikilen tutamlar: kökü deride, ucu sivri. Saçın kenarını kırar."""
        rng = np.random.default_rng(7)
        skin, tree = self.scalp, self.hair_cloud
        head, ears = self.head_cloud
        points = self.points[:BODY_VERTS]
        eye_z, eye_y = self.eye["l"][2], self.eye["l"][1]
        # Saça birkaç milimetre uzaktaki deri noktaları: alındaki saç çizgisi.
        faces = [f for f, _ in self.human.groups["body"] if points[f[0], 2] > self.j.Neck[2] and points[f[0], 1] < eye_y + 0.13]
        ring = []
        for f in faces:
            corners = points[f]
            for _ in range(10):
                share = rng.dirichlet(np.ones(len(f)))
                ring.append(share @ corners)
        ring = np.array(ring)
        near = [tree.find(p) for p in ring.tolist()]
        far = np.array([n[2] for n in near])
        ok = (far > 0.0015) & (far < 0.006) & ~ears[[head.find(p)[1] for p in ring.tolist()]] & (ring[:, 1] < eye_y + 0.032)
        ring = ring[ok]
        order, chosen = rng.permutation(len(ring)), []
        for i in order:
            if all(np.linalg.norm(ring[i] - ring[k]) > 0.0052 for k in chosen):
                chosen.append(i)
            if len(chosen) == self.locks:
                break
        piece = Piece(self.bones, 0)
        weights = self.bone_weights(Head=1)
        for i in chosen:
            root = ring[i]
            _, normal, _, _ = skin.find_nearest(root)
            normal = np.array(normal)
            back = np.array(tree.find(root)[0]) - root
            back -= normal * (back @ normal)
            back /= np.linalg.norm(back) + 1e-9
            front = smoothstep(eye_y + 0.045, eye_y + 0.015, root[1])
            # Alında yana ve geriye taranır, şakakta aşağı iner.
            way = front * (back + np.array([0.9, 0, 0.1]) * smoothstep(0.050, 0.025, abs(root[0]))) + (1 - front) * (np.array([0, 0.45, -0.9]) - 0.1 * back)
            way = way - normal * (way @ normal) + rng.normal(0, 0.12 + 0.16 * front, 3)
            way /= np.linalg.norm(way)
            length = (0.030 * front + 0.017 * (1 - front)) * rng.uniform(0.6, 1.4)
            width = (0.0075 * front + 0.0060 * (1 - front)) * rng.uniform(0.8, 1.2)
            lift = 0.0036 * front + 0.0014
            side = np.cross(way, normal)
            side /= np.linalg.norm(side)
            begin = root - way * 0.003 * front - way * 0.006 * (1 - front)
            slot, rows = int(rng.integers(4)), 4
            grid = []
            for t in np.linspace(0, 1, rows):
                middle = begin + way * length * t
                spot, up, _, _ = skin.find_nearest(Vector(middle))
                middle = np.array(spot) + np.array(up) * (0.0006 + lift * np.sin(t * np.pi * 0.62))
                half = side * width / 2 * (1 - 0.35 * t)
                grid.append([piece.bm.verts.new(middle - half), piece.bm.verts.new(middle + half)])
            for pair in grid:
                for v in pair:
                    for bone in np.flatnonzero(weights):
                        v[piece.deform][int(bone)] = 1.0
            for k in range(rows - 1):
                f = piece.bm.faces.new((grid[k][0], grid[k][1], grid[k + 1][1], grid[k + 1][0]))
                f.smooth = True
                low, high = k / (rows - 1), (k + 1) / (rows - 1)
                for loop, (x, y) in zip(f.loops, ((0, low), (1, low), (1, high), (0, high))):
                    loop[piece.uv].uv = loop[piece.source_uv].uv = ((slot + 0.04 + 0.92 * x) / 4, y)
        piece.bm.normal_update()
        return piece.face_away([0, self.j.Head[1], eye_z])

    def lock_photo(self, wide=512, tall=256):
        """Dört ayrı tutamın resmi: dipte geniş, uçta birleşen teller."""
        rng = np.random.default_rng(11)
        out = np.zeros((tall, wide, 4), dtype=np.float32)
        x = np.arange(wide // 4) / (wide // 4)
        v = (np.arange(tall) + 0.5)[:, None] / tall
        for slot in range(4):
            tip = rng.uniform(0.35, 0.65)
            alpha, tone = np.zeros((tall, wide // 4)), np.full((tall, wide // 4), 0.8)
            for _ in range(24):
                root, end, top = rng.uniform(0.08, 0.92), tip + rng.normal(0, 0.11), rng.uniform(0.6, 1.0)
                line = root + (end - root) * v ** 1.3 + 0.03 * np.sin(v * rng.uniform(2, 5) + rng.uniform(0, 6))
                thick = 0.032 * np.sqrt(np.clip(1 - v / top, 0, 1)) + 1e-6
                here = np.clip(1.5 - np.abs(x - line) / thick, 0, 1) * (v < top)
                new = here > alpha
                tone = np.where(new, rng.uniform(0.62, 1.1), tone)
                alpha = np.maximum(alpha, here)
            part = out[:, slot * (wide // 4):(slot + 1) * (wide // 4)]
            part[..., :3], part[..., 3] = tone[..., None], alpha
        return out

    # --- Kıyafet ----------------------------------------------------------

    def openings(self, piece):
        """Parçanın açık kenarları: her biri sıralı köşe listesi."""
        left = dict.fromkeys(e for e in piece.bm.edges if e.is_boundary)
        loops = []
        while left:
            edge = left.popitem()[0]
            first, at = edge.verts
            chain = [first, at]
            while at is not first:
                step = next((e for e in at.link_edges if e in left), None)
                if step is None:
                    break
                del left[step]
                at = step.other_vert(at)
                chain.append(at)
            loops.append(chain[:-1] if chain[0] is chain[-1] else chain)
        return loops

    def rim_path(self, piece, near, count):
        """Açık kenar boyunca eşit aralıklı `count` yer: yeri, kumaşın içine doğru yön, yüzeyin yönü ve kemik payları."""
        loop = min(self.openings(piece), key=lambda l: np.linalg.norm(np.mean([v.co for v in l], axis=0) - near))
        bones = len(self.bones)
        edge = np.array([v.co for v in loop])
        inward = []
        for v in loop:
            ways = [np.array(e.other_vert(v).co - v.co) for e in v.link_edges if not e.is_boundary] or [np.zeros(3)]
            inward.append(np.mean([w / (np.linalg.norm(w) + 1e-9) for w in ways], axis=0))
        weights = np.zeros((len(loop), bones))
        for i, v in enumerate(loop):
            for bone, w in v[piece.deform].items():
                weights[i, bone] = w
        normals = np.array([v.normal for v in loop])
        # Eşit aralıklı `count` noktaya indir ve kenarın dişlerini yumuşat.
        far = np.append(0, np.cumsum(np.linalg.norm(np.roll(edge, -1, 0) - edge, axis=1)))
        at = np.linspace(0, far[-1], count, endpoint=False)

        def even(values, soft):
            values = np.vstack([values, values[:1]])
            out = np.stack([np.interp(at, far, values[:, k]) for k in range(values.shape[1])], axis=1)
            for _ in range(soft):
                out = (np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0)) / 4
            return out

        edge, inward, normals, weights = even(edge, 2), even(np.array(inward), 3), even(normals, 2), even(weights, 1)
        normals /= np.linalg.norm(normals, axis=1, keepdims=True)
        inward -= normals * (inward * normals).sum(1, keepdims=True)
        inward /= np.linalg.norm(inward, axis=1, keepdims=True)
        return edge, inward, normals, weights / weights.sum(1, keepdims=True)

    def ribbing(self, piece, near, wide, dye, count, thick=0.0034, weave="jersey"):
        """Yaka ya da kol ağzına dikili, kalın, çift kat şerit. near: ağzın yaklaşık ortası."""
        edge, inward, normals, weights = self.rim_path(piece, near, count)
        surface, bones = piece.surface(), len(self.bones)
        rings = []
        for back, lift in ((1.0, -0.0010), (0.97, thick * 0.75), (0.5, thick * 1.15), (0.06, thick), (-0.05, thick * 0.1), (0.05, -thick * 1.4)):
            row = []
            for e, d, n in zip(edge, inward, normals):
                q, up = e + d * wide * back, n
                if back > 0.3:
                    spot, normal, _, _ = surface.find_nearest(q)
                    up = np.array(normal) if np.dot(normal, n) > 0.3 else n
                    q = np.array(spot)
                row.append(q + up * lift)
            rings.append(row)
        band = Piece(self.bones, self.layer(photo="flat", dye=dye, weave=weave))
        band.add_strip(rings, np.broadcast_to(weights, (len(rings), count, bones)))
        # `add_strip` yüzleri gövdeye göre çevirir; şerit ağzın dışına bakmalı.
        band.bm.normal_update()
        outer = sum(f.normal.dot(Vector(normals[np.argmin(np.linalg.norm(edge - np.array(f.calc_center_median()), axis=1))])) for f in band.bm.faces)
        if outer < 0:
            for f in band.bm.faces:
                f.normal_flip()
            band.bm.normal_update()
        return band
