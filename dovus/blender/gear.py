"""Dövüşçülerin ortak donanımı: ayakkabı, çizme koncu, baldırlık, dizlik, kayış, kemer, kolluk, omuzluk, kristal, yaka.

Biçimler ve ölçüler burada, renk ve desenler dövüşçünün kendi dosyasındadır (`kor.py`, `ayaz.py`...).
"""
import numpy as np
from mathutils import Vector

from armor import Frame, mix, unit
from geometry import MORPH, Piece, bump, smoothstep

SIDES = (("Left", 1), ("Right", -1))


class Gear:
    # --- Ayak ve bacak -----------------------------------------------------

    def shoes(self, name, paint, keep=(0, 1)):
        """Tabanı yere basan ayakkabı. keep: çorabı ve bağcığı almaz."""
        shoes = self.wear("shoes", name, None, keep=keep)
        # Topuk yerin altında kalmasın: tabanı yere çeker, bileği yerinde bırakır.
        q = shoes.points
        low = q[:, 2].min()
        q[:, 2] = np.where(q[:, 2] < 0.09, 0.09 * (q[:, 2] - low) / (0.09 - low), q[:, 2])
        shoes.points = q
        layer = self.layers[shoes.region]
        layer.photo, layer.normal, layer.finish = "flat", None, paint
        return shoes.rim(0.004)

    def boots(self, flesh, cloth, shoes, guard, knee, straps=(0.56, 0.88), top=0.40, low=0.300, high=0.925, crest=0.050, span=62, end=None):
        """Ayakkabının üstünde baldıra kadar koncu, baldırlığı, tokalı kayışları ve dizliği.

        cloth: içine giren paça. guard: (yer, kenara uzaklık, boy, açı, yan, bacağın boyu) -> levhanın boyası; knee: (yer, kenara uzaklık, boy, açı, yan). None ise o parça yoktur.
        Boylar dizden bileğe orandır. crest: baldırlığın tepesindeki sivri ucun boyu (metre).
        shoes: None ise ayak çıplaktır, koncu bileğin üstünde (`end`) biter.
        """
        shaft_layer = self.hard(self.shaft_paint)
        strap_layer = self.hard(self.strap_paint(0.024))
        iron_layer = self.hard(lambda p, flat: (*self.iron_paint(p, None, 0.15, bright=0.35), np.ones(len(p))))
        shafts, belts, irons = (Piece(self.bones, k) for k in (shaft_layer, strap_layer, iron_layer))
        guards = []
        for side, sign in SIDES:
            frame, length = self.limb(f"{side}Leg", f"{side}Foot")
            start, bottom = top * length, length + 0.004
            lift = [(start + 0.006, 0.003), (start - 0.002, 0.014), (start, 0.0190), (start + 0.018, 0.0185), (start + 0.022, 0.0125), (0.62 * length, 0.012), (0.80 * length, 0.013),
                    (0.92 * length, 0.011), (0.96 * length, 0.005), (bottom + 0.012, 0.002)]
            if end:
                lift = [*lift[:6], ((0.62 + end) / 2 * length, 0.012), (end * length - 0.014, 0.011), (end * length - 0.012, 0.0145), (end * length - 0.002, 0.0145), (end * length, 0.011), (end * length - 0.003, 0.002)]
            shaft = self.tube(shaft_layer, frame, lift, [flesh], 18, soft=1)
            shaft.hold_on(self.ground)
            around = [shaft.surface()]
            if guard:
                leaf = lambda top, tall, wide: lambda a: top - tall * np.exp(-(a / np.radians(wide)) ** 2)
                ridge = lambda h, a: 0.007 * np.exp(-(a / np.radians(11)) ** 2)
                paint = lambda p, edge, along, a, sign=sign, length=length: guard(p, edge, along, a, sign, length)
                plate = self.lame(frame, leaf(low * length, crest, 26), leaf(high * length, -0.012, 30), span, [shaft.surface(), cloth], 0.0065, paint, count=13, rows=4, rise=ridge)
                guards.append(plate.hold_on(shaft))
                around.append(plate.surface())
            if knee:
                guards.append(self.knee(side, sign, cloth, knee))
            for at in straps:
                strap = self.tube(strap_layer, frame, [(at * length + h, out) for h, out in ((-0.012, -0.001), (-0.012, 0.003), (-0.010, 0.0042), (0.010, 0.0042), (0.012, 0.003), (0.012, -0.001))], around, 22, soft=0, tight=True)
                strap.hold_on(shaft)
                buckle = Piece(self.bones, iron_layer)
                angle = sign * np.radians(62)
                spot = self.spot(frame, angle, at * length, [strap.surface()], outside=False)
                out = frame.out(np.array([angle]))[0]
                self.buckle(buckle, spot, out, np.cross(frame.way, out), 0.026, 0.032)
                self.held(buckle, shaft, spot)
                irons.absorb(buckle)
                belts.absorb(strap)
            shafts.absorb(shaft)
        return [*([shoes] if shoes else []), shafts, *((belts, irons) if straps else ()), *guards]

    def knee(self, side, sign, cloth, paint, wide=50, tall=0.050, lift=0.008):
        """Dizlik: diz bükülünce yarı yarıya döner; iki yanı birbirinden kopmaz."""
        hip, knee = getattr(self.j, f"{side}UpLeg"), getattr(self.j, f"{side}Leg")
        joint = Frame(knee, unit(getattr(self.j, f"{side}Foot") - hip), (0, -1, 0))
        shield = lambda end, curve, point: lambda a: end + curve * (a / np.radians(50)) ** 2 - point * np.exp(-(a / np.radians(22)) ** 2)
        dome = lambda h, a: 0.014 * np.exp(-(h / 0.040) ** 2 - (a / 0.75) ** 2)
        cap = self.lame(joint, shield(0.006 - tall, 0.030, 0.026), shield(tall, -0.030, -0.018), wide, [cloth], lift, lambda p, edge, along, a: paint(p, edge, along, a, sign), count=11, rows=4, rise=dome)
        return self.bound(cap, self.bone_weights(**{f"{side}UpLeg": 0.5, f"{side}Leg": 0.5}))

    def shaft_paint(self, p, flat):
        """Çizme koncu: arkasında çift dikişli birleşme yeri."""
        t = self.shin(p)
        color, rough, height = self.hide_paint(p, None, 0.25 + 0.3 * smoothstep(0.75, 1.0, t), seed=3, tone=0.8)
        back = p[:, 1] - (self.j.LeftLeg[1] + (self.j.LeftFoot[1] - self.j.LeftLeg[1]) * t)
        middle = np.abs(p[:, 0]) - (self.j.LeftLeg[0] + (self.j.LeftFoot[0] - self.j.LeftLeg[0]) * t)
        seam = np.where(back > 0, middle, 9)
        for far in (seam - 0.007, seam + 0.007):
            color, height = self.stitched(color, height, far, p[:, 2], self.thread)
        return color * (1 - 0.6 * bump(seam, 0, 0.002))[:, None], rough, height - 0.0014 * bump(seam, 0, 0.0022), np.zeros(len(p))

    def shoe_paint(self, cap=True, seed=3, tone=0.8):
        """Deri ayakkabı: kalın taban, kenarında dikiş, istenirse demir burun."""
        def paint(p, flat):
            color, rough, height = self.hide_paint(p, None, 0.35 + 0.4 * smoothstep(0.08, 0.02, p[:, 2]), seed=seed, tone=tone)
            sole = smoothstep(0.019, 0.016, p[:, 2])
            color = mix(color, self.char * 1.2, sole)
            toe = (p[:, 1] - self.j.LeftToeBase[1]) + 0.022
            tip = smoothstep(0.002, -0.002, toe) * (1 - sole) * cap
            iron, dull, dents = self.iron_paint(p, toe, 0.25, seed=5)
            color, height = self.stitched(color, height, np.where(p[:, 2] > 0.02, p[:, 2] - 0.026, 9), p[:, 1] + p[:, 0], self.hide_worn)
            return mix(color, iron, tip), rough + 0.25 * sole * (1 - rough) + (dull - rough) * tip, height + (dents - height) * tip, tip
        return paint

    # --- Kayış ve kemer ----------------------------------------------------

    @property
    def thread(self):
        """Deri dikişinin ipi."""
        return self.hide_worn * 1.2

    def strap_paint(self, tall):
        """Kayış: iki kenarında dikiş. tall: genişliği (metre)."""
        def paint(p, flat):
            # Kesit alttan başlar; üst yüzün ortası profilin ortasıdır.
            across = flat[:, 1] - flat[:, 1].max() / 2
            color, rough, height = self.hide_paint(p, np.abs(across) - tall / 2, 0.12, seed=9, tone=1.25)
            color, height = self.stitched(color, height, np.abs(across) - tall / 2 + 0.0045, flat[:, 0], self.hide_worn * 1.15, step=0.006)
            return color, rough, height, np.zeros(len(p))
        return paint

    def belt(self, under, tall=0.066, high=0.018, size=1.0, studs=(42, 58, 74, 90, 106), corner=0.05, sides=20, squeeze=1.0, thick=0.006):
        """Geniş kemer; önünde dövüşçünün damgasını taşıyan toka, yanlarında perçin. under: sarıldığı parça, size: tokanın büyüklüğü."""
        frame = Frame([0, self.ring_middle(under), self.waist + high], (0, 0, 1), (0, -1, 0))
        layer = self.hard(self.strap_paint(tall))
        belt = self.band(layer, frame, tall, thick, [under.surface()], 44).hold_on(under)
        here = belt.surface()
        at = self.spot(frame, 0.0, 0, [here])
        out = np.array([0, -1, 0])

        def iron(p, flat):
            q = p - at
            plate = (np.abs(q[:, 0]) < 0.06 * size) & (q[:, 1] < 0.03)
            r = np.hypot(q[:, 0], q[:, 2] / squeeze) / size
            color, rough, height = self.iron_paint(p, np.where(plate, r - 0.040, 9), 0.15, bright=np.where(plate, 0, 0.35))
            mark = self.emblem(q[:, 0] / (0.030 * size), q[:, 2] / (0.030 * size * squeeze)) * plate
            ring = bump(r, 0.0345, 0.0016) * plate
            gilt = np.clip(smoothstep(-0.02, 0.03, mark) + ring, 0, 1)
            color = mix(color * (1 - 0.45 * plate * (r < 0.034))[:, None], self.brass * (1.05 + 0.2 * self.noise(p, 90))[:, None], gilt)
            return color, rough - 0.12 * gilt, height + 0.0026 * smoothstep(-0.05, 0.07, mark) + 0.0016 * ring, np.ones(len(p))

        metal = Piece(self.bones, self.hard(iron))
        profile = ((0.012, 0.0125), (0.030, 0.0105), (0.036, 0.0085), (0.0385, 0.0115), (0.0425, 0.0110), (0.0440, 0.006), (0.0435, -0.004))
        self.medal(metal, at, out, (0, 0, 1), [(r * size, h) for r, h in profile], sides, squeeze=squeeze, corner=corner)
        self.held(metal, under, at)
        heads = Piece(self.bones, metal.region)
        for a in np.radians([s * a for a in studs for s in (1, -1)]):
            for h in (-0.258 * tall, 0.258 * tall):
                self.rivets(heads, [self.spot(frame, a, h, [here])], [frame.out(np.array([a]))[0]], 0.0052, 0.0034)
        if studs:
            heads.hold_on(under)
        metal.absorb(heads)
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

    # --- Kol ve omuz -------------------------------------------------------

    def cuffs(self, under, paint, start=0.20, end=0.86, rim=0.0095, body=0.0065, strap=None, at=(0.33, 0.73)):
        """Ön kolu saran kolluk ve kayışları. under: üstüne oturduğu yüzeyler. start, end: dirsekten bileğe oran; rim, body: kenarın ve gövdenin kalınlığı (metre)."""
        hide, strap_layer = self.hard(paint), self.hard(strap or self.strap_paint(0.016))
        cuffs, straps = Piece(self.bones, hide), Piece(self.bones, strap_layer)
        for side, sign in SIDES:
            frame, length = self.limb(f"{side}ForeArm", f"{side}Hand")
            a, b = start * length, end * length
            profile = [(a + 0.004, 0.000), (a, rim - 0.003), (a + 0.003, rim), (a + 0.012, rim), (a + 0.016, body), (a + (b - a) * 0.35, body), (a + (b - a) * 0.70, body),
                       (b - 0.014, body), (b - 0.011, rim), (b - 0.002, rim), (b, rim - 0.003), (b - 0.004, 0.0)]
            cuff = self.tube(hide, frame, profile, under, 18).hold_on(self.ground)
            here = cuff.surface()
            for t in at:
                belt = self.tube(strap_layer, frame, [(t * length + h, out) for h, out in ((-0.009, -0.001), (-0.009, 0.0030), (-0.007, 0.0044), (0.007, 0.0044), (0.009, 0.0030), (0.009, -0.001))], [here], 18, soft=0, tight=True)
                straps.absorb(belt.hold_on(self.ground))
            cuffs.absorb(cuff)
        return [cuffs, straps] if at else [cuffs]

    def arm_guard(self, side, turned, under, paint, start=0.22, end=0.84, wide=62, lift=0.006, point=0.030):
        """Kolluğun dış yüzünde, dirseğe doğru sivrilen levha. turned: hangi yana baktığı (derece); under: üstüne oturduğu yüzeyler."""
        frame, length = self.limb(f"{side}ForeArm", f"{side}Hand")
        a = np.radians(turned)
        frame = Frame(frame.origin, frame.way, frame.out(np.array([a]))[0])
        low = lambda a: start * length + 0.030 * (np.abs(a) / np.radians(wide)) ** 1.6 - point * np.exp(-(a / np.radians(24)) ** 2)
        high = lambda a: end * length - 0.012 * (np.abs(a) / np.radians(wide)) ** 2
        ridge = lambda h, a: 0.004 * np.exp(-(a / np.radians(12)) ** 2)
        return self.lame(frame, low, high, wide, under, lift, paint, count=11, rows=3, rise=ridge).hold_on(self.ground)

    def shoulder(self, side, under, plates, up=0.62, thick=0.007):
        """Omuzda üst üste binen levhalar; en üstteki en son. Döndürdüğü: ekseni ve levhalar.

        plates: (alt, üst; omuzdan dirseğe metre, yarım genişlik; derece, yükseklik, dirseğe bakan ucun sivriliği, kolla dönme payı, boya).
        """
        sign = dict(SIDES)[side]
        frame, _ = self.limb(f"{side}Arm", f"{side}ForeArm")
        frame = Frame(frame.origin, frame.way, np.array([sign * up, 0.0, np.sqrt(1 - up ** 2)]))
        out = []
        for low, high, wide, lift, point, share, paint in plates:
            # Yanlara doğru daralır; köşesi kalmaz.
            tall = high - low
            end = lambda a, high=high, wide=wide, point=point, tall=tall: high + point * np.exp(-(a / np.radians(24)) ** 2) - 0.42 * tall * (np.abs(a) / np.radians(wide)) ** 2.6
            begin = lambda a, low=low, wide=wide, tall=tall: low + 0.30 * tall * (np.abs(a) / np.radians(wide)) ** 2.6
            ridge = lambda h, a, m=(low + high) / 2, tall=tall: 0.005 * np.exp(-(a / np.radians(10)) ** 2) + 0.010 * np.exp(-((h - m) / (0.45 * tall)) ** 2 - (a / 0.9) ** 2)
            plate = self.lame(frame, begin, end, wide, under, lift, paint, count=15, rows=2, thick=thick, rim=0.007, raised=0.003, soft=4, rise=ridge)
            out.append(self.bound(plate, self.bone_weights(**{f"{side}Arm": share, f"{side}Shoulder": 1 - share})))
        return frame, out

    def crystal(self, piece, at, way, tall, wide, turned=0.0, sides=6):
        """Kökü dar, gövdesi köşeli, ucu eğik kesilmiş buz ya da taş kristali. Yüzleri düzdür."""
        way = unit(way)
        side = unit(np.cross(way, [0.3, 1, 0.2]))
        up = np.cross(side, way)
        turn = turned + np.linspace(0, 2 * np.pi, sides, endpoint=False)
        ring = lambda t, r, tilt=0.0: [at + way * tall * (t + tilt * np.cos(a - turned)) + (side * np.cos(a) + up * np.sin(a) * 0.8) * wide / 2 * r for a in turn]
        rings = [ring(-0.15, 0.62), ring(0.30, 0.90), ring(0.62, 1.0, 0.10), ring(0.97, 0.10, 0.03)]
        old = set(piece.bm.faces)
        grid = piece.add_strip(rings, self.bone_weights(Hips=1))
        cap = piece.bm.faces.new(grid[-1])
        cap.normal_update()
        if cap.normal.dot(Vector(way)) < 0:
            cap.normal_flip()
        for loop in cap.loops:
            loop[piece.uv].uv = loop[piece.source_uv].uv = (0.0, tall)
        for f in set(piece.bm.faces) - old:
            f.smooth = False
        return piece

    # --- Kürk --------------------------------------------------------------

    def fur(self, piece, near, count, radius, paint, around=8):
        """Açık kenarı dönen kürk. radius: (kenardaki yerler) -> kalınlığı (metre). Tellerin oturacağı yerleri de döndürür."""
        edge, inward, normals, weights = self.rim_path(piece, near, count)
        r = np.asarray(radius(edge), dtype=float)
        turn = np.linspace(0, 2 * np.pi, around, endpoint=False)
        middle = edge + normals * (r * 0.45)[:, None] + inward * (r * 0.35)[:, None]
        rings = np.zeros((count + 1, around, 3))
        for i in range(count + 1):
            k = i % count
            rings[i] = middle[k] + r[k] * (np.outer(np.cos(turn), normals[k]) + np.outer(np.sin(turn), inward[k]))
        lumps = 1 + 0.22 * self.noise(rings.reshape(-1, 3), 45, 2).reshape(count + 1, around)
        lumps[-1] = lumps[0]
        centre = np.vstack([middle, middle[:1]])[:, None]
        roll = Piece(self.bones, self.hard(paint, glows=False, weave="wool"))
        roll.add_strip(centre + (rings - centre) * lumps[..., None], np.repeat(np.vstack([weights, weights[:1]])[:, None], around, axis=1))
        return roll, (middle, r, normals, inward, weights)

    def fur_locks(self, piece, path, number, length=0.036, wide=0.017):
        """Kürkün telleri: saç tutamlarının resmini kullanan, dışa taranmış küçük yapraklar. piece: saç tutamlarının parçası."""
        middle, r, normals, inward, weights = path
        rng = np.random.default_rng(23)
        share = np.append(0, np.cumsum(r + 0.004))
        for _ in range(number):
            k = int(np.clip(np.searchsorted(share, rng.uniform(0, share[-1])) - 1, 0, len(r) - 1))
            a = rng.uniform(-1.9, 1.9)
            n = normals[k] * np.cos(a) + inward[k] * np.sin(a)
            along = unit(middle[(k + 1) % len(r)] - middle[k - 1])
            # Teller kürkün yüzünden dışa ve biraz aşağı yatar.
            way = unit(n * 0.55 + (inward[k] * np.sign(np.sin(a)) - normals[k] * 0.1) * 0.55 + along * rng.normal(0, 0.45) + [0, 0, -0.25])
            side = unit(np.cross(way, n))
            size = np.clip(r[k] / 0.030, 0.22, 1.1) * rng.uniform(0.7, 1.3)
            root = middle[k] + n * r[k] * 0.80 + along * rng.uniform(-0.5, 0.5) * 0.02
            spots = [root + way * length * size * t - normals[k] * 0.006 * size * t ** 2 for t in (0, 0.5, 1)]
            self.leaf(piece, spots, side * wide * size / 2, n, weights[k], int(rng.integers(4)))
        piece.bm.normal_update()
        return piece

    @staticmethod
    def leaf(piece, spots, half, out, weights, slot):
        """Tek tutam: kökten uca uzanan yaprak. half: yarı eni, out: baktığı yön, slot: resimdeki dört tutamdan hangisi."""
        grid, steps = [], len(spots) - 1
        for i, spot in enumerate(spots):
            pair = [piece.bm.verts.new(spot + half * s * (1 - 0.4 * (i / steps) ** 2)) for s in (-1, 1)]
            for v in pair:
                for bone in np.flatnonzero(weights > 1e-3):
                    v[piece.deform][int(bone)] = float(weights[bone])
            grid.append(pair)
        for i in range(steps):
            corners = (grid[i][0], grid[i][1], grid[i + 1][1], grid[i + 1][0])
            f = piece.bm.faces.new(corners)
            f.smooth = True
            f.normal_update()
            if f.normal.dot(Vector(out)) < 0:
                f.normal_flip()
            place = dict(zip(corners, ((0, i / steps), (1, i / steps), (1, (i + 1) / steps), (0, (i + 1) / steps))))
            for loop in f.loops:
                x, y = place[loop.vert]
                loop[piece.uv].uv = loop[piece.source_uv].uv = ((slot + 0.04 + 0.92 * x) / 4, y)
        return [v for pair in grid for v in pair]

    def beard_locks(self, piece, number, length=0.026, wide=0.011):
        """Yüzden çıkan gerçek sakal telleri: çenede uzun, yanakta kısa. Ağız oynayınca birlikte oynar."""
        rng = np.random.default_rng(11)
        points = self.points
        eye_y, eye_z = self.eye["l"][1], self.eye["l"][2]
        layers = [(piece.bm.verts.layers.float_vector.get(MORPH + name) or piece.bm.verts.layers.float_vector.new(MORPH + name), shift) for name, shift in self.faces.items()]
        corners = [(f, rng.dirichlet(np.ones(len(f)))) for f, _ in self.human.groups["body"] if points[f[0], 2] > self.j.Neck[2] and points[f[0], 1] < eye_y + 0.10 for _ in range(6)]
        spots = np.array([share @ points[f] for f, share in corners])
        grows = self.bearded(spots)
        order = [i for i in rng.permutation(len(spots)) if grows[i] > 0.45]
        chosen = []
        for i in order:
            if len(chosen) == number:
                break
            if all(np.linalg.norm(spots[i] - spots[k]) > 0.0038 for k in chosen):
                chosen.append(i)
        for i in chosen:
            f, share = corners[i]
            root = spots[i]
            normal = np.array(self.ground.surface().find_nearest(Vector(root))[1])
            chin = smoothstep(0.040, 0.010, abs(root[0])) * smoothstep(eye_z - 0.085, eye_z - 0.100, root[2])
            lip = smoothstep(0.034, 0.020, abs(root[0])) * smoothstep(eye_z - 0.078, eye_z - 0.070, root[2]) * (root[1] < eye_y + 0.02)
            way = np.array([np.sign(root[0]) * (0.9 * lip + 0.1), 0.25 * (1 - chin) * (1 - lip), -1.0 + 0.5 * lip])
            way = unit(way - normal * (way @ normal) * 0.8 + normal * 0.22 + rng.normal(0, 0.13, 3))
            tall = length * (0.55 + 0.75 * chin - 0.10 * lip) * rng.uniform(0.75, 1.25)
            side = unit(np.cross(way, normal))
            path = [root - normal * 0.0008 + way * tall * t + np.array([0, 0, -0.18 * tall * t ** 2]) for t in (0, 0.35, 0.7, 1)]
            for v in self.leaf(piece, path, side * wide * rng.uniform(0.7, 1.2) / 2, normal, self.bone_weights(Head=1), int(rng.integers(4))):
                for layer, shift in layers:
                    v[layer] = Vector(share @ shift[f])
        piece.bm.normal_update()
        return piece

    # --- Boya --------------------------------------------------------------

    def gloved(self, color, rough, height, opened, start, end=9.0, thread=None, tone=1.0):
        """Deri eldiven. start, end: başladığı ve bittiği yer (dirsek 0, bilek 1); `end` verilirse parmaklar açıkta kalır."""
        t, _ = self.forearm(opened)
        far = np.minimum(t - start, end - t) * 0.24
        here = smoothstep(-0.0006, 0.0006, far)
        hide, dull, lumps = self.hide_paint(opened, far, 0.08, seed=6, tone=tone)
        hide = hide * (1 - 0.35 * smoothstep(0.0, 0.7, self.noise(opened, 60, 2)))[:, None]
        hide, lumps = self.stitched(hide, lumps, far - 0.006, opened[:, 1], self.thread if thread is None else thread)
        band = bump(far, 0.0015, 0.0025)
        return mix(color, hide * (1 + 0.5 * band)[:, None], here), rough + (dull - rough) * here, height * (1 - here) + (lumps + 0.0016 * band) * here

    def cloth(self, p, tone, seed=0.0, weave=260, broad=0.16, rise=0.00016):
        """Formülle dokunmuş kumaş: iplik, yer yer solma, geniş kırışık. Döndürdüğü: renk, pürüz, yükseklik."""
        q = p + seed
        thread = self.noise(q * [weave * 1.6, weave * 0.25, weave * 0.25]) + self.noise(q * [weave * 0.25, weave * 0.25, weave * 1.6])
        fold = self.noise(q * [1, 1, 0.45] + 0.02 * self.noise(q, 14)[:, None], 26, 3)
        color = tone * (1 + 0.03 * thread + broad * self.noise(q, 11, 3) + 0.08 * fold)[:, None]
        return color, 0.86 + 0.05 * self.noise(q, 40, 2), rise * thread + 0.0011 * fold

    def embroidered(self, color, rough, height, pattern, tone, along, shine=0.34):
        """Kumaşa sırma işler: iplikleri tek tek görünür, kenarı çöküktür. pattern: içeride artı (metre); along: ipliklerin yönündeki yer (metre)."""
        here = smoothstep(-0.0003, 0.0004, pattern)
        thread = 0.5 + 0.5 * np.cos(along * 2 * np.pi / 0.0016)
        color = mix(color * (1 - 0.40 * bump(pattern, -0.0006, 0.0012))[:, None], tone * (0.80 + 0.30 * thread)[:, None], here)
        return color, rough - shine * here, height + (0.0007 + 0.0002 * thread) * here

    @staticmethod
    def stripe(far, half):
        """Uzaklığı `far` olan çizginin içi artı (metre)."""
        return half - np.abs(far)

    def stud_paint(self, p, flat):
        color, rough, height = self.brass_paint(p, 4)
        return color * 1.1, rough, height, np.ones(len(p))
