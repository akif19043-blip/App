"""Deri ve demir parçalar: kemer, kayış, toka, perçin, kolluk, omuzluk, çizme koncu ve bunların boyası.

`fighters.py` içindeki dövüşçünün parçasıdır. Parçalar bedene ışın atılarak ölçülür; beden değişince kendiliğinden uyar.
"""
import numpy as np
from mathutils import Vector

from geometry import Piece, bump, smoothstep
from ornament import scroll

SIDES = (("Left", 1), ("Right", -1))


def unit(v):
    v = np.asarray(v, dtype=float)
    return v / (np.linalg.norm(v) + 1e-12)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def stretched(radius, angles, span=np.radians(75)):
    """Gergin kayış: kapalı bir kesitin çukurlarını düz geçer. `span`: atlayabileceği en geniş açı."""
    out = radius.copy()
    spots = radius[:, None] * np.column_stack([np.cos(angles), np.sin(angles)])
    for i in range(len(angles)):
        for j in range(len(angles)):
            wide = (angles[j] - angles[i]) % (2 * np.pi)
            if not 0 < wide <= span:
                continue
            between = np.flatnonzero(((angles - angles[i]) % (2 * np.pi) < wide) & ((angles - angles[i]) % (2 * np.pi) > 0))
            ways = np.column_stack([np.cos(angles[between]), np.sin(angles[between])])
            cross = lambda a, b: a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]
            chord = cross(spots[i], spots[j]) / (cross(spots[i], ways) + cross(ways, spots[j]) + 1e-12)
            out[between] = np.maximum(out[between], chord)
    return out


class Frame:
    """Bir eksenin çevresinde ölçü: boyu (metre), açısı (0: `front` yönü) ve eksene uzaklığı."""

    def __init__(self, origin, way, front):
        self.origin, self.way = np.asarray(origin, dtype=float), unit(way)
        front = np.asarray(front, dtype=float)
        self.front = unit(front - self.way * (front @ self.way))
        self.side = np.cross(self.way, self.front)

    def out(self, angles):
        return np.outer(np.cos(angles), self.front) + np.outer(np.sin(angles), self.side)

    def reach(self, surfaces, heights, angles, soft=1, closed=True, outside=False, far=0.32):
        """Yüzeylerin eksene uzaklığı: (boy, açı) sırası. heights: her sıranın boyu ya da her noktanınki.
        `outside`: dışarıdan bakar, en dıştaki yüzeyi bulur.
        """
        ways = self.out(angles)
        heights = np.asarray(heights, dtype=float)
        if heights.ndim == 1:
            heights = np.repeat(heights[:, None], len(angles), axis=1)
        out = np.full(heights.shape, np.nan)
        for i, row in enumerate(heights):
            for j, way in enumerate(ways):
                middle = self.origin + self.way * row[j]
                for surface in surfaces:
                    if outside:
                        spot, _, _, distance = surface.ray_cast(Vector(middle + way * far), Vector(-way), far)
                        distance = far - distance if spot is not None else np.nan
                    else:
                        spot, _, _, distance = surface.ray_cast(Vector(middle), Vector(way), far)
                        distance = distance if spot is not None else np.nan
                    out[i, j] = np.fmax(out[i, j], distance)
        for row in out:
            bad = np.isnan(row)
            if bad.any():
                row[bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), row[~bad]) if not bad.all() else np.nan
        for _ in range(soft):
            before, after = (np.roll(out, 1, 1), np.roll(out, -1, 1)) if closed else (out[:, [0, *range(len(angles) - 1)]], out[:, [*range(1, len(angles)), -1]])
            out = (before + 2 * out + after) / 4
        return out

    def place(self, heights, angles, radius):
        heights = np.asarray(heights, dtype=float)
        if heights.ndim == 1:
            heights = heights[:, None]
        return self.origin + heights[..., None] * self.way + radius[..., None] * self.out(angles)[None]

    def measure(self, p):
        """Noktaların boyu (metre), açısı (radyan) ve uzaklığı."""
        q = p - self.origin
        along = q @ self.way
        x, y = q @ self.front, q @ self.side
        return along, np.arctan2(y, x), np.hypot(x, y)


class Armor:
    # --- Parçalar ----------------------------------------------------------

    def body_piece(self):
        """Ölçü almak için çıplak beden."""
        return Piece.from_human(self.human, self.points, self.weights, ["body"], self.bones, 0)

    def limb(self, joint, end, front=(0, -1, 0)):
        """Kol ya da bacak parçasının ekseni ve boyu. joint, end: kemik adları (LeftForeArm, LeftHand gibi)."""
        a, b = getattr(self.j, joint), getattr(self.j, end)
        return Frame(a, b - a, front), float(np.linalg.norm(b - a))

    def tube(self, layer, frame, profile, surfaces, count=18, soft=1, turn=0.0, tight=False):
        """Kolu ya da bacağı saran kapalı parça. profile: (boy, deriden yükseklik) sırası, metre. tight: çukurları düz geçer."""
        piece = Piece(self.bones, layer)
        angles = turn + np.linspace(0, 2 * np.pi, count, endpoint=False)
        heights, lift = np.array(profile, dtype=float).T
        radius = frame.reach(surfaces, heights, angles, soft)
        if tight:
            radius = np.array([stretched(row, angles) for row in radius])
        piece.add_strip(frame.place(heights, angles, radius + lift[:, None]), self.bone_weights(Hips=1))
        return piece

    def plate(self, layer, frame, profile, angles, surfaces, thick=0.004, soft=2, rise=None, round_off=0.0):
        """Bedene oturan, kenarı kalın levha. rise(boy, açı): levhanın kendi biçimi, metre.
        round_off: iki uçta boyunun ne kadar kısaldığı (0-1); köşesi sivri kalmaz.
        """
        piece = Piece(self.bones, layer)
        heights, lift = np.array(profile, dtype=float).T
        near = np.abs(angles - angles.mean()) / np.abs(angles - angles.mean()).max()
        heights = heights[0] + (heights - heights[0])[:, None] * (1 - round_off * near ** 3)
        radius = frame.reach(surfaces, heights, angles, soft, closed=False)
        # Biçim boy yönünde de düzgün olsun; kasın yumrusu demire geçmesin.
        for _ in range(soft * 2):
            radius[1:-1] = (radius[:-2] + 2 * radius[1:-1] + radius[2:]) / 4
        radius = radius + lift[:, None]
        if rise:
            radius = radius + rise(heights, np.broadcast_to(angles, heights.shape))
        edge = np.radians(1.0)
        angles = np.concatenate([[angles[0] - edge * 0.2], angles, [angles[-1] + edge * 0.2]])
        radius = np.column_stack([radius[:, 0] - thick, radius, radius[:, -1] - thick])
        heights = np.column_stack([heights[:, 0], heights, heights[:, -1]])
        piece.add_strip(frame.place(heights, angles, radius), self.bone_weights(Hips=1), closed=False)
        self._outward(piece, frame)
        return piece

    def lame(self, frame, low, high, span, surfaces, lift, paint, count=11, rows=3, thick=0.005, rim=0.006, raised=0.0026, soft=3, rise=None):
        """Kenarı kalın ve kıvrık levha; ortası `frame.front` yönündedir.

        low, high: boyunun iki ucu (metre) ya da (açı) -> boy. span: yarım genişliği (derece). lift: yüzeyden yüksekliği.
        paint: (yer, kenara uzaklık, boy, açı) -> renk, pürüz, yükseklik, metal payı.
        """
        end = np.radians(span)
        low, high = (v if callable(v) else (lambda a, v=v: np.full(np.shape(a), float(v))) for v in (low, high))

        def finish(p, flat):
            along, a, far = frame.measure(p)
            edge = np.min([along - low(a), high(a) - along, (end - np.abs(a)) * far], axis=0)
            return paint(p, edge, along, a)

        angles = np.linspace(-end, end, count)
        a, b = low(angles), high(angles)
        rows = [(0, 0.5 * thick, -thick), (0, 0, raised * 0.5), (0, rim * 0.45, raised), (0, rim * 1.1, 0.0)] \
            + [(t, 0, 0.0) for t in np.linspace(0, 1, rows + 2)[1:-1]] \
            + [(1, -rim * 1.1, 0.0), (1, -rim * 0.45, raised), (1, 0, raised * 0.5), (1, -0.5 * thick, -thick)]
        heights = np.array([a + (b - a) * t + off for t, off, _ in rows])
        radius = frame.reach(surfaces, heights, angles, soft, closed=False)
        # Kasın yumrusu ve kumaşın kırışığı demire geçmesin.
        for _ in range(soft * 2):
            radius[1:-1] = (radius[:-2] + 2 * radius[1:-1] + radius[2:]) / 4
        radius += lift + np.array([up for _, _, up in rows])[:, None]
        if rise:
            radius += rise(heights, np.broadcast_to(angles, heights.shape))
        tip = np.radians(0.3)
        angles = np.concatenate([[-end - tip], angles, [end + tip]])
        radius = np.column_stack([radius[:, 0] - thick, radius, radius[:, -1] - thick])
        heights = np.column_stack([heights[:, 0], heights, heights[:, -1]])
        piece = Piece(self.bones, self.hard(finish))
        piece.add_strip(frame.place(heights, angles, radius), self.bone_weights(Hips=1), closed=False)
        self._outward(piece, frame)
        return piece

    def banner(self, name, frame, span, top, length, surfaces, paint, lining, tongues=3, ragged=0.22, flare=0.05, count=13, rows=8, sway=0.5, over=None, slant=0.0, weave=None, gap=0.008):
        """Belden sarkan, ucu yırtık kumaş: önü ve içi iki ayrı parça. İki kemikle sallanır; `over` verilirse o parçaya (pantolona) yapışık gider.

        name: `sway.ts` içindeki kumaş türü ve sırası. gap: altındakine uzaklığı (metre). slant: bir yanının öbüründen ne kadar kısa olduğu (0-1, eksi: öbür yan). span: yarım genişliği (metre). paint: (yer, yandan uzaklık -1..1, boyunca 0..1, uca uzaklık; metre) -> renk, pürüz, yükseklik, metal.
        """
        across = np.linspace(-1, 1, count)
        wide = float(frame.reach(surfaces, [top], np.array([0.0]), 0, outside=True)[0, 0])
        number = int(name[-1])
        rng = np.random.default_rng(number * 7 + 3)
        # Uçtaki yırtık diller: her biri başka boyda.
        cell = (across + 1) / 2 * tongues
        tall = rng.uniform(0.25, 1.0, tongues + 1)
        notch = np.abs((cell % 1) - 0.5) * 2
        torn = ragged * (notch ** 1.3 * 0.75 + 0.25 * tall[np.minimum(cell.astype(int), tongues)]) + abs(slant) * (0.5 + 0.5 * np.sign(slant) * across) ** 1.5
        steps = np.linspace(0, 1, rows)
        base = frame.place([top], np.array([0.0]), np.array([[wide]]))[0, 0]
        out, side = frame.front, frame.side
        reach = np.array([frame.reach(surfaces, [top - min(length * t, 0.16)], across * span / wide, 1, closed=False, outside=True)[0] for t in steps])
        reach = np.maximum.accumulate(reach, axis=0)

        def place(back):
            grid = np.zeros((rows, count, 3))
            for i, t in enumerate(steps):
                half = span * (1 + flare * 4 * t)
                angle = across * half / wide
                fold = 0.007 * smoothstep(0, 0.6, t) * np.cos(across * 7.5 + number * 1.7) + 0.004 * t * np.cos(across * 17)
                r = reach[i] + gap + flare * t + fold - back * (1 - np.abs(across) ** 6) * (0 < i < rows - 1)
                grid[i] = frame.origin + np.outer(np.cos(angle) * r, out) + np.outer(np.sin(angle) * r, side) + np.outer(top - length * t * (1 - torn * smoothstep(0.25, 1, t)), frame.way)
            return grid

        front = place(0.0)
        middle = lambda t: base - frame.way * length * t + out * (0.008 + flare * t)
        weights = np.repeat(self.swing_weights(name, middle, sway, steps)[:, None], count, axis=1) if over is None else self.bone_weights(Hips=1)

        def finish(p, flat, dye):
            q = p - base
            t = np.clip(-(q @ frame.way) / length, 0, 1)
            x = np.arctan2((p - frame.origin) @ side, (p - frame.origin) @ out) * wide / (span * (1 + flare * 4 * t))
            end = length * (1 - np.interp(x, across, torn)) + (q @ frame.way)
            return dye(p, x, t, np.minimum(end, (1 - np.abs(x)) * span))

        pieces = []
        for grid, dye in ((front, paint), (place(0.0035), lining)):
            layer = self.hard(lambda p, flat, dye=dye: finish(p, flat, dye), shaded=0.15 if dye is lining else 0.5, glows=dye is not lining, weave=weave)
            piece = Piece(self.bones, layer)
            piece.add_strip(grid, weights, closed=False)
            self._outward(piece, frame)
            if dye is lining:
                self.layers[layer].size = 0.45
                for f in piece.bm.faces:
                    f.normal_flip()
                piece.bm.normal_update()
            pieces.append(piece if over is None else piece.hold_on(over).soften_weights(lambda q: np.ones(len(q), bool), times=3))
        return pieces

    def swing_weights(self, name, middle, sway, steps, parent="Hips"):
        """Sallanan kumaşa iki kemik ekler, her sırasının kemik paylarını döndürür. middle(t): kumaşın orta çizgisi, 0 bağlandığı yer, 1 uç."""
        upper = self.sway_bone(f"{name}Up", middle(0), middle(sway), parent)
        lower = self.sway_bone(f"{name}Low", middle(sway), middle(1), f"Sway{name}Up")
        weights = np.zeros((len(steps), len(self.bones)))
        for i, t in enumerate(steps):
            loose, late = smoothstep(0.02, 0.35, t), smoothstep(sway - 0.22, sway + 0.22, t)
            weights[i, [self.bones.index("mixamorig:" + parent), upper, lower]] = 1 - loose, loose * (1 - late), loose * late
        return weights

    def trail_legs(self, piece, waist, drop):
        """Belden sarkan sert parça: yukarısı kalçada durur, aşağısı bacakla gider."""
        layer = piece.deform
        hips, legs = self.bones.index("mixamorig:Hips"), [self.bones.index(f"mixamorig:{s}UpLeg") for s, _ in SIDES]
        for v in piece.bm.verts:
            t = float(smoothstep(waist, waist - drop, v.co.z)) * 0.92
            right = float(smoothstep(0.07, -0.07, v.co.x))
            v[layer].clear()
            v[layer][hips], v[layer][legs[0]], v[layer][legs[1]] = 1 - t, t * (1 - right), t * right
        return piece

    def ring(self, piece, at, out, size, thick=0.0035, sides=12):
        """Kayışların bağlandığı demir halka."""
        out = unit(out)
        up = unit(np.cross(out, [1, 0, 0] if abs(out[0]) < 0.8 else [0, 1, 0]))
        side = np.cross(up, out)
        rings = []
        for a in np.linspace(0, 2 * np.pi, sides, endpoint=False):
            way = side * np.cos(a) + up * np.sin(a)
            rings.append([at + way * (size + thick * np.cos(b)) + out * thick * np.sin(b) for b in np.linspace(0, 2 * np.pi, 5, endpoint=False)])
        piece.add_strip([*rings, rings[0]], self.bone_weights(Hips=1))
        return piece

    def spike(self, piece, at, way, tall, wide, bend=(0, 0, 0), sides=6, flat=0.62):
        """Kökü geniş, ucu sivri ve kıvrık demir diken."""
        way, bend = unit(way), np.asarray(bend, dtype=float)
        side = unit(np.cross(way, [0, 1, 0.3]))
        up = np.cross(side, way)
        turn = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        rings = []
        for t, r in ((-0.12, 1.12), (0.05, 1.0), (0.35, 0.72), (0.68, 0.40), (0.90, 0.16), (1.0, 0.02)):
            middle = at + way * tall * t + bend * tall * max(t, 0) ** 2
            rings.append([middle + (side * np.cos(a) + up * np.sin(a) * flat) * wide / 2 * r for a in turn])
        piece.add_strip(rings, self.bone_weights(Hips=1))
        return piece

    @staticmethod
    def _outward(piece, frame):
        """Levhanın yüzleri eksenden dışa baksın."""
        total = 0.0
        for f in piece.bm.faces:
            q = np.array(f.calc_center_median()) - frame.origin
            total += f.normal.dot(Vector(q - frame.way * (q @ frame.way))) * f.calc_area()
        if total < 0:
            for f in piece.bm.faces:
                f.normal_flip()
            piece.bm.normal_update()

    def band(self, layer, frame, tall, thick, surfaces, count=48, tight=True, profile=((-0.5, -0.1), (-0.5, 0.7), (-0.42, 1.0), (0.42, 1.0), (0.5, 0.7), (0.5, -0.1))):
        """Gövdeyi saran kemer ya da kayış. frame.way: kayışın genişliği yönü."""
        piece = Piece(self.bones, layer)
        angles = np.linspace(0, 2 * np.pi, count, endpoint=False)
        across, lift = np.array(profile, dtype=float).T
        radius = frame.reach(surfaces, across * tall, angles, 1, outside=True)
        if tight:
            radius = np.array([stretched(row, angles) for row in radius])
        piece.add_strip(frame.place(across * tall, angles, radius + lift[:, None] * thick), self.bone_weights(Hips=1))
        return piece

    def hug(self, piece, gap, share):
        """Parçayı bedene yaklaştırır. gap: deriden uzaklığı (metre), share(yerler): ne kadar uyacağı, 0-1."""
        q, amount = piece.points, share(piece.points)
        surface = self.ground.surface()
        for i in np.flatnonzero(amount > 0):
            near, normal, _, _ = surface.find_nearest(Vector(q[i]))
            q[i] += (np.array(near) + np.array(normal) * gap - q[i]) * amount[i]
        piece.points = q
        return piece

    def let_go(self, piece, share):
        """Kol kemiğinin payının bir kısmını omuza ve gövdeye verir; sert giysi kolla birlikte çekilmez. share: kolda kalan."""
        index = lambda name: self.bones.index("mixamorig:" + name)
        chest = index("Spine2")
        for side, _ in SIDES:
            arm, shoulder = index(side + "Arm"), index(side + "Shoulder")
            for v in piece.bm.verts:
                have = v[piece.deform].get(arm, 0)
                if have:
                    v[piece.deform][arm] = have * share
                    v[piece.deform][shoulder] = v[piece.deform].get(shoulder, 0) + have * (1 - share) * 0.5
                    v[piece.deform][chest] = v[piece.deform].get(chest, 0) + have * (1 - share) * 0.5
        return piece

    @staticmethod
    def bound(piece, weights):
        """Bütün parçayı aynı kemiklere bağlar; sert kalır."""
        for v in piece.bm.verts:
            v[piece.deform].clear()
            for bone in np.flatnonzero(weights):
                v[piece.deform][int(bone)] = float(weights[bone])
        return piece

    def held(self, piece, outer, spot):
        """Sert parça eğilmez: bütün köşeleri, `outer` üstünde `spot` noktasının kemik paylarını alır."""
        near, _, index, _ = outer.surface().find_nearest(Vector(spot))
        for v in piece.bm.verts:
            piece.share(v, outer, near, index)
        return piece

    def arm_share(self, piece):
        """Her köşede üst kol kemiğinin payı."""
        arms = [self.bones.index(f"mixamorig:{side}Arm") for side, _ in SIDES]
        return np.array([sum(v[piece.deform].get(i, 0) for i in arms) for v in piece.bm.verts])

    def spot(self, frame, angle, height, surfaces, outside=True):
        """Eksenin çevresinde, verilen açıda en dıştaki yüzeyin yeri."""
        radius = frame.reach(surfaces, [height], np.array([angle]), 0, outside=outside)
        return frame.place([height], np.array([angle]), radius)[0, 0]

    def buckle(self, piece, at, out, along, wide, tall, thick=0.0045):
        """Çerçeve toka ve dili. along: kayışın gittiği yön."""
        out, along = unit(out), unit(along)
        along = unit(along - out * (along @ out))
        up = np.cross(out, along)
        turn = np.linspace(0, 2 * np.pi, 12, endpoint=False) + np.pi / 12
        square = lambda v: np.sign(v) * np.abs(v) ** 0.45
        shape = np.outer(square(np.cos(turn)), along * wide / 2) + np.outer(square(np.sin(turn)), up * tall / 2)
        rings = []
        for q in (*shape, shape[0]):
            way = unit(q)
            rings.append([at + q + way * thick, at + q + out * thick * 1.7, at + q - way * thick, at + q - out * thick * 0.6])
        piece.add_strip(rings, self.bone_weights(Hips=1))
        half = tall * 0.09
        tongue = [[at + along * wide / 2 * t + up * half * s + out * h for s, h in ((-1, 0.001), (-0.6, thick * 2.4), (0.6, thick * 2.4), (1, 0.001))]
                  for t in (-1.05, 0.0, 1.12)]
        piece.add_strip(tongue, self.bone_weights(Hips=1))
        return piece

    def medal(self, piece, at, out, up, profile, sides=16, squeeze=1.0, corner=0.0):
        """Yuvarlak ya da köşeli kabartma. profile: içten dışa (yarıçap, yükseklik); corner: köşelerin ne kadar sivri olduğu."""
        out = unit(out)
        up = unit(np.asarray(up) - out * (np.asarray(up) @ out))
        side = np.cross(up, out)
        turn = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        shape = 1 + corner * np.cos(turn * 4)
        rings = [[at + (side * np.cos(a) + up * np.sin(a) * squeeze) * r * k + out * h for a, k in zip(turn, shape)] for r, h in profile]
        grid = piece.add_strip(rings, self.bone_weights(Hips=1))
        cap = piece.bm.faces.new(grid[0])
        cap.normal_update()
        if cap.normal.dot(Vector(out)) < 0:
            cap.normal_flip()
        cap.smooth = True
        for loop, a in zip(cap.loops, turn):
            loop[piece.uv].uv = loop[piece.source_uv].uv = (np.cos(a) * profile[0][0], np.sin(a) * profile[0][0])
        piece.bm.normal_update()
        return piece

    def rivets(self, piece, spots, outs, size=0.0045, high=0.0030):
        """Perçin başları."""
        for at, out in zip(spots, outs):
            up = [0, 0, 1] if abs(unit(out)[2]) < 0.9 else [0, 1, 0]
            self.medal(piece, np.asarray(at), out, up, ((size * 0.55, high), (size, high * 0.35), (size * 1.05, -0.001)), sides=6)
        return piece

    # --- Boya --------------------------------------------------------------

    hide, hide_worn, char = (np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) for h in ("3B2417", "8C5E3A", "15100E"))
    iron, iron_bright, iron_hot = (np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) for h in ("6F6A68", "B9B2AC", "B5774A"))
    brass = np.array([0xB8, 0x86, 0x3A]) / 255

    def hide_paint(self, p, edge=None, burnt=0.0, seed=0.0, tone=1.0):
        """Kalın deri: gözenek, kırışık, sürtünen yerde açılan renk, yanık lekeler. edge: kenara uzaklık (metre)."""
        q = p + seed
        broad, fine = self.noise(q, 9, 3), self.noise(q, 55, 2)
        color = self.hide * tone * (1 + 0.22 * broad + 0.10 * fine)[:, None]
        # Çatlak ağı: iki gürültünün sıfır çizgileri.
        crack = np.minimum(np.abs(self.noise(q + 0.02 * self.noise(q, 24)[:, None], 62)), np.abs(self.noise(q + 4, 88)))
        line = smoothstep(0.09, 0.015, crack)
        pebble = self.noise(q, 330)
        near = 9 + 0 * broad if edge is None else np.abs(edge)
        wear = np.clip(smoothstep(0.014, 0.0, near) * (0.75 + 0.8 * fine) + 0.75 * smoothstep(0.30, 0.75, self.noise(q + 8, 17, 3)), 0, 1)
        color = mix(color, self.hide_worn * (0.85 + 0.25 * fine)[:, None], 0.72 * wear)
        scorch = np.clip(burnt * 1.0 + 0.9 * self.noise(q + 2, 7, 3), 0, 1) * (np.asarray(burnt) > 0)
        color = mix(color, self.char * (1 + 0.35 * pebble)[:, None], 0.88 * smoothstep(0.35, 0.75, scorch))
        color = color * (1 - 0.45 * line * (0.4 + 0.6 * scorch))[:, None]
        rough = 0.50 + 0.10 * fine + 0.16 * wear + 0.24 * scorch - 0.05 * pebble
        height = 0.00012 * pebble - 0.00055 * line * (0.5 + scorch) + 0.0007 * self.noise(q, 26, 2)
        return color, rough, height

    def stitched(self, color, height, far, along, thread, step=0.0075, wide=0.0011):
        """Deriye dikiş: yanı çökük, iplikler tek tek. far: dikiş çizgisine uzaklık, along: çizgi boyunca yer (metre)."""
        far = np.abs(far)
        groove = bump(far, 0, wide * 2.4)
        beat = np.cos(along * 2 * np.pi / step)
        lace = bump(far, 0, wide * 1.25) * smoothstep(-0.45, 0.05, beat)
        color = mix(color * (1 - 0.45 * groove)[:, None], thread, np.clip(lace * 1.3, 0, 1))
        return color, height - 0.0008 * groove + 0.0014 * lace

    def hide_plate(self, p, edge, seed=0.0, burnt=0.15, tone=1.15, pattern=None, thread=None):
        """Kalın deri levha: kenarında pirinç şerit, içinde dikiş, istenirse preslenmiş desen."""
        color, rough, height = self.hide_paint(p, edge - 0.005, burnt, seed, tone)
        along = p[:, 2] + 0.8 * p[:, 0] + 0.5 * p[:, 1]
        color, height = self.stitched(color, height, edge - 0.0125, along, self.hide_worn * 1.2 if thread is None else thread)
        if pattern is not None:
            groove = bump(pattern, 0, 0.0014)
            inside = smoothstep(0, 0.002, pattern)
            color = mix(color * (1 - 0.55 * groove)[:, None], self.hide_worn * 0.85, 0.35 * inside)
            height = height + 0.0013 * inside - 0.0010 * groove
        gold, dull, bumps = self.brass_paint(p, seed)
        band = smoothstep(0.0052, 0.0044, edge)
        color = mix(color * (1 - 0.6 * bump(edge, 0.0056, 0.0012))[:, None], gold, band)
        return color, rough + (dull - rough) * band, height * (1 - band) + (bumps + 0.0009) * band, band

    def brass_paint(self, p, seed=0.0):
        """Eskimiş pirinç: çukurları kararmış, tepeleri parlak."""
        old = self.noise(p + seed, 38, 3)
        fine = self.noise(p + seed, 150, 2)
        color = mix(self.brass * [0.42, 0.36, 0.34], self.brass * 1.18, smoothstep(-0.35, 0.35, old + 0.5 * fine))
        return color, 0.40 - 0.10 * fine + 0.14 * smoothstep(0.1, -0.4, old), 0.00035 * old + 0.00015 * fine

    def crust_paint(self, p, amount, scale=34, seed=0.0, thin=0.10):
        """Kor çatlakları: kabuk kabuk kararmış yüzeyin arasından sızan ateş. amount: nerede ne kadar (0-1).

        Döndürdüğü: çatlağın payı ve rengi, çevresindeki yanığın payı. Bu renk oyunda kendi ışığıyla parlar (`outfits.ts`).
        """
        q = p + seed + 0.010 * np.stack([self.noise(p + k, 40, 2) for k in (1.0, 5.0, 9.0)], axis=1)
        far = self.noise.cracks(q, scale)
        width = np.maximum(thin * np.clip(amount, 0, 1) * np.clip(0.75 + 0.9 * self.noise(p + 3, 22, 2), 0.05, 1.6), 1e-4)
        fire = smoothstep(width, width * 0.35, far) * (amount > 0.04)
        core = smoothstep(width * 0.55, 0, far)
        color = mix(np.array([0.93, 0.16, 0.02]), np.array([1.0, 0.62, 0.14]), core)
        return fire, color, np.clip(smoothstep(width * 4 + 0.10, width, far) * np.clip(amount * 1.6, 0, 1), 0, 1)

    def forged(self, p, edge, seed=0.0, heat=0.25, trim=0.0075, pattern=None, fire=0.0, scale=34, bright=0.0):
        """Dövme levha: kenarında pirinç şerit, üstünde kabartma desen, içinden sızan kor.

        pattern: kabartma, artı değer içeride (metre). fire: kor çatlaklarının payı.
        """
        color, rough, height = self.iron_paint(p, edge - trim, heat, seed, bright)
        gold, dull, bumps = self.brass_paint(p, seed)
        band = smoothstep(trim + 0.0005, trim - 0.0005, edge)
        groove = bump(edge, trim + 0.0004, 0.0013)
        raise_ = band * 0.0011
        if pattern is not None:
            inside = smoothstep(-0.0004, 0.0005, pattern)
            groove = np.maximum(groove, bump(pattern, -0.0009, 0.0011) * (1 - band))
            band = np.maximum(band, inside)
            raise_ = np.maximum(raise_, 0.0017 * smoothstep(-0.0008, 0.0018, pattern))
        color = mix(color, gold, band) * (1 - 0.62 * groove)[:, None]
        rough = rough + (dull - rough) * band + 0.15 * groove
        height = height * (1 - band) + bumps * band + raise_ - 0.0011 * groove
        metal = np.ones(len(p))
        if np.any(np.asarray(fire) > 0):
            hot, glow, burnt = self.crust_paint(p, fire * (1 - 0.8 * band), scale, seed)
            color = mix(mix(color, self.char * 1.3, 0.80 * burnt), glow, hot)
            rough = rough + (0.85 - rough) * np.maximum(0.7 * burnt, hot)
            height = height - 0.0018 * smoothstep(0, 1, np.maximum(hot, 0.5 * burnt))
            metal = metal * (1 - np.maximum(hot, 0.85 * burnt))
        return color, rough, height, metal

    def iron_paint(self, p, edge=None, heat=0.0, seed=0.0, bright=0.0):
        """Dövme demir: çekiç izleri, karanlık çukur, parlak kenar, ateşte renk değiştiren yerler."""
        q = p + seed
        # Çekiç izi: birbirine yaslanan sığ çukurlar.
        dents = np.abs(self.noise(q, 58)) + 0.6 * np.abs(self.noise(q + 3, 93))
        scale = self.noise(q, 21, 3)
        near = 9 + 0 * scale if edge is None else np.abs(edge)
        rub = np.clip(smoothstep(0.0045, 0.0005, near) + bright, 0, 1) * np.clip(0.9 + 0.7 * self.noise(q, 120), 0, 1)
        color = self.iron * (0.80 + 0.22 * scale + 0.35 * (dents - 0.45))[:, None]
        tint = np.clip(heat * (0.8 + 0.8 * scale), 0, 1)
        color = mix(color, self.iron_hot * (0.9 + 0.3 * (dents - 0.4))[:, None], 0.75 * tint)
        color = mix(color, self.iron_bright, 0.85 * rub)
        scratch = smoothstep(0.55, 0.75, self.noise(q * [1, 1, 0.12] + 0.05 * scale[:, None], 420))
        color = color * (1 + 0.25 * scratch)[:, None]
        rough = np.clip(0.46 + 0.16 * scale - 0.12 * rub + 0.06 * self.noise(q, 160) - 0.10 * scratch, 0.26, 0.8)
        return np.clip(color, 0.02, 1), rough, 0.0021 * dents - 0.00025 * scratch
