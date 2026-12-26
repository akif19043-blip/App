"""Vücuttan parça kesme, kıyafet şişirme ve saç yapma yardımcıları."""
import heapq

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, center, width):
    return np.exp(-(((np.asarray(x, dtype=float) - center) / width) ** 2))


def nowhere(q):
    return np.zeros(len(q), bool)


class Noise:
    """Tekrarlanabilir 3B gürültü (yaklaşık -1..1)."""

    def __init__(self, seed):
        rng = np.random.default_rng(seed)
        self.table = rng.uniform(-1, 1, (32, 32, 32))

    def __call__(self, p, scale=1.0, octaves=1):
        p = np.asarray(p, dtype=float) * scale
        total, amplitude, norm = 0.0, 1.0, 0.0
        for _ in range(octaves):
            total = total + self._sample(p) * amplitude
            norm += amplitude
            amplitude *= 0.5
            p = p * 2.03 + 7.1
        return total / norm

    def cracks(self, p, scale):
        """Çatlamış kabuğun çizgilerine uzaklık: 0 çatlak, büyüdükçe parçanın içi. Parçalar yaklaşık 1/scale metre."""
        q = np.asarray(p, dtype=float) * scale
        cell = np.floor(q).astype(int)
        near, second = np.full(len(q), 9.0), np.full(len(q), 9.0)
        for step in np.ndindex(3, 3, 3):
            at = cell + step - 1
            i = at & 31
            spot = np.stack([self.table[(i[:, 0] + k) & 31, i[:, 1], (i[:, 2] + 2 * k) & 31] for k in (0, 7, 13)], axis=1)
            far = np.linalg.norm(at + 0.5 + 0.48 * spot - q, axis=1)
            second = np.minimum(second, np.maximum(near, far))
            near = np.minimum(near, far)
        return second - near

    def _sample(self, p):
        base = np.floor(p).astype(int)
        f = p - base
        f = f * f * f * (f * (f * 6 - 15) + 10)
        out = 0.0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1])
                    w = w * (f[..., 2] if dz else 1 - f[..., 2])
                    i = (base + [dx, dy, dz]) & 31
                    out = out + w * self.table[i[..., 0], i[..., 1], i[..., 2]]
        return out


MORPH = "morph_"  # Yüz ve el biçimleri, ağ sadeleşirken bu adla köşelerde taşınır.


class Piece:
    """Tek bir parça (ten, pantolon, kuşak...). Ağırlık ve UV'yi korur."""

    def __init__(self, bones, region):
        self.bm = bmesh.new()
        self.bones = bones
        self.region = region
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.source_uv = self.bm.loops.layers.uv.new("SourceUV")
        self.deform = self.bm.verts.layers.deform.verify()

    @classmethod
    def from_human(cls, human, points, weights, groups, bones, region, keep=None, morphs={}):
        """morphs: biçim adı -> her köşenin kayması (metre)."""
        piece = cls(bones, region)
        layers = piece.morph_layers(morphs)
        bm, made = piece.bm, {}
        faces = [f for g in groups for f in human.groups[g]]
        if keep is not None:
            faces = [f for f in faces if keep[f[0]].all()]
        for face, uvs in faces:
            for v in face:
                if v not in made:
                    made[v] = bm.verts.new(points[v])
                    for bone in np.nonzero(weights[v])[0]:
                        made[v][piece.deform][int(bone)] = float(weights[v, bone])
                    for layer, shift in layers:
                        made[v][layer] = shift[v]
            f = bm.faces.new([made[v] for v in face])
            f.smooth = True
            for loop, t in zip(f.loops, uvs):
                loop[piece.uv].uv = human.uvs[t]
                loop[piece.source_uv].uv = human.uvs[t]
        bm.normal_update()
        return piece

    @classmethod
    def from_garment(cls, garment, points, weights, bones, region, parts=None, morphs={}):
        """parts: köşe konumlarını alıp kalacak yüzlerin sırasını döndürür."""
        piece = cls(bones, region)
        layers = piece.morph_layers(morphs)
        bm, made = piece.bm, {}
        for i in (range(len(garment.faces)) if parts is None else parts(points)):
            face, uvs = garment.faces[i], garment.face_uvs[i]
            for v in face:
                if v not in made:
                    made[v] = bm.verts.new(points[v])
                    for bone in np.nonzero(weights[v] > 1e-3)[0]:
                        made[v][piece.deform][int(bone)] = float(weights[v, bone])
                    for layer, shift in layers:
                        made[v][layer] = shift[v]
            corners = list(dict.fromkeys(made[v] for v in face))
            if len(corners) < 3 or bm.faces.get(corners):
                continue
            f = bm.faces.new(corners)
            f.smooth = True
            for loop, t in zip(f.loops, uvs):
                loop[piece.uv].uv = garment.uvs[t]
                loop[piece.source_uv].uv = garment.uvs[t]
        bm.normal_update()
        return piece

    def morph_layers(self, morphs):
        return [(self.bm.verts.layers.float_vector.new(MORPH + name), shift) for name, shift in morphs.items()]

    @property
    def points(self):
        return np.array([v.co for v in self.bm.verts]).reshape(-1, 3)

    @points.setter
    def points(self, values):
        for v, co in zip(self.bm.verts, values):
            v.co = co
        self.bm.normal_update()

    @property
    def normals(self):
        return np.array([v.normal for v in self.bm.verts]).reshape(-1, 3)

    def cut(self, origin, normal, where=lambda p: True):
        """Düzlemin `normal` tarafında kalanı temiz bir kenarla keser."""
        faces = [f for f in self.bm.faces if where(f.calc_center_median())]
        # Sıra her üretimde aynı kalsın diye küme değil, sözlük.
        verts = dict.fromkeys(v for f in faces for v in f.verts)
        edges = dict.fromkeys(e for f in faces for e in f.edges)
        bmesh.ops.bisect_plane(
            self.bm, geom=[*verts, *edges, *faces], plane_co=Vector(origin),
            plane_no=Vector(normal), clear_outer=True, dist=1e-5)
        self.bm.normal_update()
        return self

    def trim(self, field):
        """`field` değerinin artı olduğu yeri siler; kenar, değerin sıfır olduğu çizgidir. field: yerler -> metre."""
        self.bm.verts.index_update()
        value = dict(zip(self.bm.verts, np.asarray(field(self.points), dtype=float)))
        fresh = set()
        for e in list(self.bm.edges):
            a, b = e.verts
            if (value[a] > 0) == (value[b] > 0):
                continue
            t = min(max(value[a] / (value[a] - value[b]), 0.02), 0.98)
            made = bmesh.utils.edge_split(e, a, t)[1]
            value[made] = 0.0
            fresh.add(made)
        for f in list(self.bm.faces):
            corners = [v for v in f.verts if v in fresh]
            if len(corners) == 2:
                bmesh.utils.face_split(f, *corners)
        gone = [f for f in self.bm.faces if max(value[v] for v in f.verts) > 0]
        bmesh.ops.delete(self.bm, geom=gone, context="FACES")
        self.bm.normal_update()
        self.bm.verts.index_update()
        return self

    def even_rim(self, times=4):
        """Açık kenarların dişlerini yumuşatır; kesik makasla değil, usta elinden çıkmış gibi durur."""
        near = {}
        for e in self.bm.edges:
            if e.is_boundary:
                for v in e.verts:
                    near.setdefault(v, []).append(e.other_vert(v))
        for _ in range(times):
            fresh = {v: v.co * 0.5 + (a.co + b.co) * 0.25 for v, (a, b) in ((v, n) for v, n in near.items() if len(n) == 2)}
            for v, co in fresh.items():
                v.co = co
        self.bm.normal_update()
        return self

    def largest(self):
        """En büyük bağlı parçayı bırakır, kesikten kalan kırıntıları siler."""
        left, groups = set(self.bm.faces), []
        for first in self.bm.faces:
            if first not in left:
                continue
            left.remove(first)
            group = [first]
            for f in group:
                for e in f.edges:
                    for other in e.link_faces:
                        if other in left:
                            left.remove(other)
                            group.append(other)
            groups.append(group)
        keep = set(max(groups, key=len))
        bmesh.ops.delete(self.bm, geom=[f for f in self.bm.faces if f not in keep], context="FACES")
        self.bm.verts.index_update()
        return self

    def smooth(self, times, factor=0.5):
        inner = [v for v in self.bm.verts if not v.is_boundary]
        for _ in range(times):
            bmesh.ops.smooth_vert(self.bm, verts=inner, factor=factor,
                                  use_axis_x=True, use_axis_y=True, use_axis_z=True)
        self.bm.normal_update()
        return self

    def subdivide(self):
        bmesh.ops.subdivide_edges(self.bm, edges=list(self.bm.edges), cuts=1,
                                  use_grid_fill=True, smooth=0.6)
        self.bm.normal_update()
        return self

    def face_away(self, middle):
        """Bütün yüzeyleri `middle` noktasından dışa baktırır; saç tutamlarının iç yüzü kara görünmesin."""
        middle = Vector(middle)
        inward = [f for f in self.bm.faces if f.normal.dot(f.calc_center_median() - middle) < 0]
        bmesh.ops.reverse_faces(self.bm, faces=inward)
        self.bm.normal_update()
        return self

    def inflate(self, amount):
        """Yüzeyi dışa kaydırır; `amount` konumlardan metre döndürür."""
        p = self.points
        self.points = p + self.normals * np.asarray(amount(p)).reshape(-1, 1)
        return self

    def tuck(self, outer, reach=0.035, gap=0.006):
        """Üstüne giyilen `outer` parçasına girişen yüzeyi onun altına iter."""
        surface = outer.surface()
        for v in self.bm.verts:
            near, normal, _, distance = surface.find_nearest(v.co, reach)
            if near is None:
                continue
            above = (v.co - near).dot(normal)
            sideways = (v.co - near - normal * above).length
            if above > -gap and sideways < 0.004:
                v.co = near - normal * gap
        self.bm.normal_update()
        return self

    def drop_covered(self, outers, always=nowhere, bare=nowhere, keep=nowhere, sink=0.007):
        """Üstüne giyilenlerin altında kalan yüzeyi siler; hareket ederken dışarı taşmaz.

        always: örtülü sayılır, bare: açık sayılır, keep: örtülü de olsa silinmez.
        Silinmeyen örtülü yüzey `sink` metre içeri çekilir.
        """
        surfaces = [o.surface() for o in outers]
        points = self.points
        forced = always(points)
        hidden, covered = {}, {}
        for v, f, b, k in zip(self.bm.verts, forced, bare(points), keep(points)):
            hits = (s.ray_cast(v.co - v.normal * 0.016, v.normal, 0.09) for s in surfaces)
            hidden[v] = not b and bool(f or any(normal is not None and normal.dot(v.normal) > 0.2 for _, normal, _, _ in hits))
            covered[v] = hidden[v] and not k
        # Kenarda iki sıra bırakılır; eklem bükülünce boşluk görünmesin.
        for _ in range(2):
            for v in {v for v, c in covered.items() if not c}:
                for e in v.link_edges:
                    other = e.other_vert(v)
                    if not forced[other.index]:
                        covered[other] = False
        for v, normal in [(v, v.normal.copy()) for v, h in hidden.items() if h]:
            v.co -= normal * sink
        bmesh.ops.delete(self.bm, geom=[f for f in self.bm.faces if all(covered[v] for v in f.verts)], context="FACES")
        self.bm.normal_update()
        self.bm.verts.index_update()
        return self

    def move_with(self, outer, reach=0.05):
        """Örtülen yerler üstündeki `outer` parçasıyla birlikte hareket eder; eklem bükülünce dışarı çıkmaz."""
        surface = outer.surface()
        for v in self.bm.verts:
            near, normal, index, _ = surface.find_nearest(v.co, reach)
            if near is None or ((v.co - near) - normal * (v.co - near).dot(normal)).length > 0.004:
                continue
            self.share(v, outer, near, index)
        return self

    def hold_on(self, outer):
        """Kemik paylarını en yakın `outer` yüzeyinden alır; üstüne takılan parça onunla birlikte bükülür."""
        surface = outer.surface()
        for v in self.bm.verts:
            near, _, index, _ = surface.find_nearest(v.co)
            self.share(v, outer, near, index)
        return self

    def share(self, v, outer, near, index):
        """`v` köşesine, `outer` parçasının `index` numaralı yüzündeki `near` noktasının kemik paylarını verir."""
        corners = [(1 / ((c.co - near).length + 1e-4), c[outer.deform]) for c in outer.bm.faces[index].verts]
        total, mix = sum(share for share, _ in corners), {}
        for share, bones in corners:
            for bone, weight in bones.items():
                mix[bone] = mix.get(bone, 0) + weight * share / total
        v[self.deform].clear()
        for bone, weight in sorted(mix.items(), key=lambda item: -item[1])[:4]:
            v[self.deform][bone] = weight

    def soften_weights(self, where, times=4):
        """Kemik paylarını komşularla karıştırır; `where` içindeki kumaş eklemde köşe yapmaz."""
        verts = [v for v, w in zip(self.bm.verts, where(self.points)) if w]
        for _ in range(times):
            fresh = []
            for v in verts:
                near = [v, *(e.other_vert(v) for e in v.link_edges)]
                mix = {}
                for n in near:
                    for bone, w in n[self.deform].items():
                        mix[bone] = mix.get(bone, 0) + w / len(near)
                fresh.append(mix)
            for v, mix in zip(verts, fresh):
                v[self.deform].clear()
                for bone, w in mix.items():
                    v[self.deform][bone] = w
        return self

    def drop_flap(self, reach=0.045, margin=0.035):
        """Önü üst üste binen ceketin içte kalan katını siler; iki kat birbirinin içinden çıkmasın."""
        points, normals = self.points, self.normals
        body = np.abs(points[:, 0]) < 0.30
        side = {s: [v for v, n, b in zip(self.bm.verts, normals, body) if b and n[0] * s > 0.93] for s in (1, -1)}
        near = {s: self.distances(starts) for s, starts in side.items()}
        # Köşe, kumaş üstünden hangi yan dikişe yakınsa o kattandır.
        left = {v: near[1].get(v, 9) < near[-1].get(v, 9) for v in self.bm.verts}
        front = {v: n[1] < -0.25 and b for v, n, b in zip(self.bm.verts, normals, body)}
        sheets = {}
        for which in (True, False):
            faces = [[v.index for v in f.verts] for f in self.bm.faces if all(left[v] == which and front[v] for v in f.verts)]
            sheets[which] = BVHTree.FromPolygons(points.tolist(), faces)
        heights, double = {True: [], False: []}, {}
        for v in self.bm.verts:
            if not front[v]:
                continue
            for way in (1, -1):
                hit = sheets[not left[v]].ray_cast(v.co, v.normal * way, reach)
                if hit[0] is not None:
                    double[v] = True
                    heights[left[v]].append(way * hit[3])
        inner = np.median(heights[True] or [0]) > np.median(heights[False] or [0])
        hidden = [v for v in double if left[v] == inner]
        open_edge = self.distances([v for v in self.bm.verts if left[v] == inner and v not in double])
        gone = {v for v in hidden if open_edge.get(v, 9) > margin}
        for v in hidden:
            v.co -= v.normal * 0.010
        bmesh.ops.delete(self.bm, geom=[f for f in self.bm.faces if all(v in gone for v in f.verts)], context="FACES")
        self.bm.normal_update()
        self.bm.verts.index_update()
        return self

    def distances(self, starts):
        """Her köşenin `starts` köşelerine yüzey üstünden uzaklığı."""
        self.bm.verts.index_update()
        found = {v: 0.0 for v in starts}
        queue = [(0.0, v.index, v) for v in starts]
        heapq.heapify(queue)
        while queue:
            far, _, v = heapq.heappop(queue)
            if far > found[v]:
                continue
            for e in v.link_edges:
                other, there = e.other_vert(v), far + e.calc_length()
                if there < found.get(other, np.inf):
                    found[other] = there
                    heapq.heappush(queue, (there, other.index, other))
        return found

    def rim(self, depth=0.012):
        """Açık kenarları içe kıvırır; kumaş kâğıt gibi ince görünmesin."""
        edges = [e for e in self.bm.edges if e.is_boundary]
        around = {v: v.normal.copy() for e in edges for v in e.verts}
        made = bmesh.ops.extrude_edge_only(self.bm, edges=edges)["geom"]
        new = [g for g in made if isinstance(g, bmesh.types.BMVert)]
        for v in new:
            source = min((e.other_vert(v) for e in v.link_edges), key=lambda o: (o.co - v.co).length)
            v.co -= around.get(source, v.normal) * depth
        fresh, added = set(new), {g for g in made if isinstance(g, bmesh.types.BMFace)}
        for f in added:
            f.smooth = True
            edge = next(e for e in f.edges if not fresh.intersection(e.verts))
            old = next(g for g in edge.link_faces if g not in added)
            # Kıvrım, dikişin yalnızca kendi tarafındaki komşusunun rengini alsın.
            for layer in (self.uv, self.source_uv):
                known = {l.vert: l[layer].uv.copy() for l in old.loops}
                for loop in f.loops:
                    v = loop.vert
                    if v in fresh:
                        v = next(o for e in v.link_edges for o in [e.other_vert(v)] if o in edge.verts)
                    loop[layer].uv = known[v]
        self.bm.normal_update()
        return self

    def add_strip(self, rings, weights, closed=True):
        """Halkalardan yüzey örer. rings: (R, N, 3), weights: (R, N, B) veya (B,)."""
        rings = np.asarray(rings)
        r, n = rings.shape[:2]
        weights = np.broadcast_to(weights, (r, n, len(self.bones)))
        grid = []
        for i in range(r):
            row = []
            for j in range(n):
                v = self.bm.verts.new(rings[i, j])
                for bone in np.nonzero(weights[i, j] > 1e-3)[0]:
                    v[self.deform][int(bone)] = float(weights[i, j, bone])
                row.append(v)
            grid.append(row)
        # Dokudaki yeri kumaşın üstündeki gerçek uzaklıktır (metre).
        around = np.append(0, np.cumsum(np.linalg.norm(np.roll(rings, -1, 1) - rings, axis=2).mean(0)))
        along = np.append(0, np.cumsum(np.linalg.norm(np.diff(rings, axis=0), axis=2).mean(1)))
        faces = []
        for i in range(r - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                f = self.bm.faces.new((grid[i][j], grid[i][k], grid[i + 1][k], grid[i + 1][j]))
                faces.append(f)
                f.smooth = True
                for loop, (a, b) in zip(f.loops, ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))):
                    loop[self.uv].uv = loop[self.source_uv].uv = (around[b], along[a])
        # Yüzler dışa bakmalı; halkaların sırası her parçada aynı değil.
        middle = rings.mean(axis=1)
        facing = 0.0
        for f, i in zip(faces, np.repeat(np.arange(r - 1), len(faces) // (r - 1))):
            f.normal_update()
            facing += f.normal.dot(Vector(np.array(f.calc_center_median()) - (middle[i] + middle[i + 1]) / 2))
        if facing < 0:
            bmesh.ops.reverse_faces(self.bm, faces=faces)
        self.bm.normal_update()
        return grid

    def absorb(self, other):
        """`other` parçasını içine alır; ikisi aynı katmanda olmalı."""
        made = {}
        for v in other.bm.verts:
            fresh = made[v] = self.bm.verts.new(v.co)
            for bone, weight in v[other.deform].items():
                fresh[self.deform][bone] = weight
        for f in other.bm.faces:
            fresh = self.bm.faces.new([made[v] for v in f.verts])
            fresh.smooth = f.smooth
            for mine, theirs in zip(fresh.loops, f.loops):
                mine[self.uv].uv = theirs[other.uv].uv
                mine[self.source_uv].uv = theirs[other.source_uv].uv
        other.bm.free()
        self.bm.normal_update()
        return self

    def surface(self):
        self.bm.faces.ensure_lookup_table()
        return BVHTree.FromBMesh(self.bm)

    def to_object(self, name, triangles=None):
        for f in self.bm.faces:
            f.material_index = self.region
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        # Bölge numarası, birleştirmede kaybolmasın diye geçici malzemelerle taşınır.
        for i in range(self.region + 1):
            label = f"region{i}"
            mesh.materials.append(bpy.data.materials.get(label) or bpy.data.materials.new(label))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for bone in self.bones:
            obj.vertex_groups.new(name=bone)
        count = sum(len(p.vertices) - 2 for p in mesh.polygons)
        if triangles and count > triangles:
            modifier = obj.modifiers.new("Decimate", "DECIMATE")
            modifier.ratio = triangles / count
            modifier.use_collapse_triangulate = True
            graph = bpy.context.evaluated_depsgraph_get()
            reduced = bpy.data.meshes.new_from_object(obj.evaluated_get(graph))
            obj.modifiers.clear()
            obj.data = reduced
        return obj
