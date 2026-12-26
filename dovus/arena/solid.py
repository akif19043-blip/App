"""Gerçek 3D dövüş yerleri: ayrıntılı kurulan yüzeyler, ışıklarının dokuya işlenmesi ve oyunun hafif modeli.

Her yüzey bir ızgaradır. Blender'a sık ızgara girer (kabartma ve pürüz gerçek geometridir), oyuna aynı ızgaranın
seyrek satır ve sütunları girer. İkisinin dokudaki yeri aynı olduğu için ayrıntı dokuda kalır, üçgen az olur.

Uzunluklar metre. Kamera (0, 0, 1.6) noktasında ve +Y'ye bakar; dövüşçüler y = 5'tedir.
"""
import json
import math
import struct

import bpy
import numpy as np

EYE = np.array([0.0, 0.0, 1.6])
FIGHT_Y = 5.0


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- Gürültü ---

def _hash(i, j, k, seed):
    v = np.sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 53.3) * 43758.5453
    return v - np.floor(v)


def noise(x, y, z, seed=0.0):
    """0 ile 1 arası yumuşak gürültü."""
    x, y, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float), np.asarray(z, float))
    i, j, k = np.floor(x), np.floor(y), np.floor(z)
    u, v, w = (t * t * (3 - 2 * t) for t in (x - i, y - j, z - k))
    out = 0
    for dk, sk in ((0, 1 - w), (1, w)):
        for dj, sj in ((0, 1 - v), (1, v)):
            for di, si in ((0, 1 - u), (1, u)):
                out = out + _hash(i + di, j + dj, k + dk, seed) * si * sj * sk
    return out


def fractal(x, y, z=0.0, seed=0.0, octaves=5):
    total, power, reach = 0, 0.5, 0
    for o in range(octaves):
        s = 2.03 ** o
        total = total + power * noise(np.asarray(x) * s + 17.3 * o, np.asarray(y) * s - 9.1 * o, np.asarray(z) * s + 5.7 * o, seed + o)
        reach += power
        power /= 2
    return total / reach


def ridged(x, y, z=0.0, seed=0.0, octaves=5):
    """Sırtlı gürültü: kaya ve dağ kıvrımları."""
    total, power, reach = 0, 0.5, 0
    for o in range(octaves):
        s = 2.07 ** o
        n = noise(np.asarray(x) * s + 11.9 * o, np.asarray(y) * s + 4.3 * o, np.asarray(z) * s - 7.7 * o, seed + o)
        total = total + power * (1 - np.abs(2 * n - 1)) ** 2
        reach += power
        power /= 2
    return total / reach


def cracks(x, y, size, seed, width=0.012):
    """İnce, kıvrımlı çatlak ağı: 1 çatlağın içi."""
    bend = fractal(np.asarray(x) / size * 2.1, np.asarray(y) / size * 2.1, 3.0, seed + 3) - 0.5
    line = np.abs(fractal(np.asarray(x) / size + bend * 0.6, np.asarray(y) / size, 8.0, seed, 4) - 0.5) * size
    return smooth(width, width * 0.15, line)


# --- Yüzeyler ---

class Sheet:
    """Bir ızgara yüzey. `rows` ve `columns`: oyuna giren satır ve sütunlar. `seen`: dokuda yeri olan sütunların maskesi."""

    def __init__(self, name, x, y, z, material, rows, columns, seen, shades, live, fine, flipped):
        self.name, self.points, self.material = name, np.stack(np.broadcast_arrays(x, y, z), axis=-1).astype(np.float64), material
        height, width = self.points.shape[:2]
        self.rows, self.columns = _picked(rows, height), _picked(columns, width)
        self.seen, self.shades, self.live, self.fine = seen, shades, live, fine
        first, last = seen if seen else (0, width - 1)
        self.first, self.last = first, last
        self.columns = np.unique(np.concatenate([[first], self.columns[(self.columns > first) & (self.columns < last)], [last]]))
        self.flipped = self._inside_out() if flipped is None else flipped

    def _inside_out(self):
        """Yüzey ışığı ters yandan mı alır? Kapalı parça dışına, açık yüzey kameraya bakmalı."""
        p = self.points
        out = np.cross(p[:-1, 1:] - p[:-1, :-1], p[1:, :-1] - p[:-1, :-1])
        # Desen ek yerinde birkaç santim tutmayabilir; yine de kapalıdır.
        closed = np.linalg.norm(p[:, 0] - p[:, -1], axis=1).mean() < 0.05 * np.linalg.norm(np.ptp(p.reshape(-1, 3), axis=0))
        toward = p[:-1, :-1] - p.reshape(-1, 3).mean(0) if closed else EYE - p[:-1, :-1]
        return float((out * toward).sum()) < 0

    def lengths(self):
        """Dokudaki dikdörtgenin gerçek boyu ve eni."""
        shown = self.points[:, self.first:self.last + 1]
        across = np.linalg.norm(np.diff(shown, axis=1), axis=-1).sum(1)
        along = np.linalg.norm(np.diff(shown, axis=0), axis=-1).sum(0)
        return float(np.percentile(across, 85)), float(np.percentile(along, 85))

    def away(self):
        return max(2.5, float(np.linalg.norm(self.points.reshape(-1, 3) - EYE, axis=1).min()))


def _picked(which, count):
    """Sayı verilirse eşit aralıklı o kadar sıra; dizi verilirse kendisi."""
    if np.ndim(which) == 0:
        return np.unique(np.round(np.linspace(0, count - 1, int(which))).astype(int))
    return np.unique(np.asarray(which, int))


class Place:
    """Bir yerin bütün yüzeyleri."""

    def __init__(self):
        self.sheets = []

    def sheet(self, name, x, y, z, material, rows=2, columns=2, seen=None, live=0.0, fine=1.0, flipped=None, **shades):
        """`live`: oyunda parlayıp sönme gücü. `fine`: dokudaki netliği (1 olağan). `flipped`: ışığı aldığı yanı elle seçer."""
        made = Sheet(name, x, y, z, material, rows, columns, seen, shades, live, fine, flipped)
        self.sheets.append(made)
        return made

    def lathe(self, name, at, radius, height, material, rows, sides, turn=None, lean=(0, 0, 0), dense=(96, 160), shape=None, live=0.0, fine=1.0, closed=None, **shades):
        """Ekseni çevresinde dönen yüzey: sütun, buz kıymığı, sarkıt, kaya.

        `radius` ve `height`: 0-1 arası boy boyunca dizi veren işlevler. `shape(açı, boy)`: yarıçapı çarpar.
        `lean`: x, y, z çevresinde dönüş (radyan). Yalnızca kameraya bakan yanı dokuya girer.
        """
        t = np.linspace(0, 1, dense[0]) if np.ndim(dense[0]) == 0 else np.asarray(dense[0], float)
        middle = math.atan2(EYE[1] - 3 - at[1], EYE[0] - at[0]) if turn is None else turn
        a = middle + np.linspace(-math.pi, math.pi, dense[1])
        a, t = np.meshgrid(a, t)
        r = radius(t)
        if shape is not None:
            r = r * shape(a, t)
        p = np.stack([r * np.cos(a), r * np.sin(a), height(t) * np.ones_like(a)], axis=-1)
        p = p @ _turned(lean).T + np.asarray(at, float)
        # Kameranın gezdiği yerlerden hiç görünmeyen arka yüz dokuda yer tutmaz.
        if closed is None:
            half = round((dense[1] - 1) * 0.32)
            seen = ((dense[1] - 1) // 2 - half, (dense[1] - 1) // 2 + half)
        else:
            seen = None if closed else ((dense[1] - 1) // 4, (dense[1] - 1) * 3 // 4)
        given = {k: (v(a, t) if callable(v) else v) for k, v in shades.items()}
        return self.sheet(name, p[..., 0], p[..., 1], p[..., 2], material, rows, sides, seen, live, fine, **given)

    def tube(self, name, path, radius, material, rows, sides, seam=(0, 1, -0.6), dense=(240, 96), shape=None, seen=0.33, live=0.0, fine=1.0, **shades):
        """Bir yol boyunca uzayan boru: kök, dal, kütük.

        `path`: aradan geçilecek noktalar, `radius`: her noktadaki yarıçap. `seam`: yüzeyin hiç görünmeyen yanı; yola koşut olmamalı.
        `shape(açı, metre)`: yarıçapı çarpar. `seen`: dokuya giren payın yarısı. Kabuk deseni için `en` ve `boy` (metre) yazılır.
        """
        line, thick = curve(np.column_stack([np.asarray(path, float), np.broadcast_to(radius, len(path))]), dense[0])
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        way = np.gradient(line, axis=0)
        way /= np.linalg.norm(way, axis=1, keepdims=True)
        back = np.asarray(seam, float) - (way @ np.asarray(seam, float))[:, None] * way
        back /= np.linalg.norm(back, axis=1, keepdims=True)
        side = np.cross(way, back)
        a, s = np.meshgrid(np.linspace(0, 2 * math.pi, dense[1]), length)
        r = thick[:, None] * (1 if shape is None else shape(a, s))
        p = line[:, None] + r[..., None] * (np.cos(a)[..., None] * back[:, None] + np.sin(a)[..., None] * side[:, None])
        first = round((dense[1] - 1) * (0.5 - seen))
        given = {k: (v(a, s, p) if callable(v) else v) for k, v in shades.items()}
        return self.sheet(name, p[..., 0], p[..., 1], p[..., 2], material, rows, sides, (first, dense[1] - 1 - first), live, fine, en=a * float(thick.mean()), boy=s, **given)

    # --- Blender'a kurma ---

    def build(self):
        """Sık ızgaraları tek nesnede toplar. Doku yerleri `pack` sonrası yazılır."""
        materials = []
        for sheet in self.sheets:
            if sheet.material not in materials:
                materials.append(sheet.material)
        keys = sorted({k for s in self.sheets for k in s.shades})
        verts, faces, slots, values, base = [], [], [], {k: [] for k in keys}, 0
        for sheet in self.sheets:
            h, w = sheet.points.shape[:2]
            index = np.arange(h * w).reshape(h, w) + base
            quad = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], axis=-1).reshape(-1, 4)
            faces.append(quad[:, ::-1] if sheet.flipped else quad)
            verts.append(sheet.points.reshape(-1, 3))
            slots.append(np.full((h - 1) * (w - 1), materials.index(sheet.material), np.int32))
            for k in keys:
                values[k].append(np.broadcast_to(np.asarray(sheet.shades.get(k, 0.0), np.float32), (h, w)).ravel())
            base += h * w
        faces = np.concatenate(faces)
        mesh = bpy.data.meshes.new("yer")
        mesh.vertices.add(base)
        mesh.vertices.foreach_set("co", np.concatenate(verts).astype(np.float32).ravel())
        mesh.loops.add(faces.size)
        mesh.loops.foreach_set("vertex_index", faces.ravel())
        mesh.polygons.add(len(faces))
        mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4))
        for m in materials:
            mesh.materials.append(m)
        mesh.polygons.foreach_set("material_index", np.concatenate(slots))
        mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), bool))
        mesh.update(calc_edges=True)
        for k in keys:
            mesh.attributes.new(k, "FLOAT", "POINT").data.foreach_set("value", np.concatenate(values[k]))
        self.object = bpy.data.objects.new("yer", mesh)
        bpy.context.scene.collection.objects.link(self.object)
        return self.object

    def triangles(self):
        return sum(2 * (len(s.rows) - 1) * (len(s.columns) - 1) for s in self.sheets)


def curve(points, count):
    """Noktalardan geçen yumuşak yol; eşit aralıklı `count` nokta. İlk üç sütun yer, sonuncusu yarıçaptır."""
    p = np.concatenate([[2 * points[0] - points[1]], points, [2 * points[-1] - points[-2]]])
    t = np.linspace(0, 1, 24, endpoint=False)[:, None]
    parts = [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p, p[1:], p[2:], p[3:])]
    fine = np.concatenate([*parts, points[-1:]])
    way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine[:, :3], axis=0), axis=1))])
    even = np.stack([np.interp(np.linspace(0, way[-1], count), way, fine[:, k]) for k in range(4)], -1)
    return even[:, :3], np.maximum(even[:, 3], 0)


def _turned(angles):
    (cx, sx), (cy, sy), (cz, sz) = ((math.cos(a), math.sin(a)) for a in angles)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return rz @ ry @ rx


def polygon(sides, phase=0.0, soft=0.0):
    """Düzgün çokgen kesit; `soft` köşeyi yuvarlar. Köşeleri birim çemberin üstündedir."""
    step = 2 * math.pi / sides

    def shape(a, t):
        near = (a - phase) % step - step / 2
        flat = math.cos(step / 2) / np.cos(near)
        return flat * (1 - soft) + soft
    return shape


# --- Malzeme yazmayı kısaltan yardımcılar ---

class Paint:
    """Blender malzemesinin düğümlerini hesap yapar gibi yazmak için."""

    def __init__(self, name):
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.nodes, self.links = self.material.node_tree.nodes, self.material.node_tree.links
        self.shader = self.nodes["Principled BSDF"]
        geometry = self.nodes.new("ShaderNodeNewGeometry")
        self.place, self.normal = geometry.outputs["Position"], geometry.outputs["Normal"]

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.links.new(value, socket)
        elif isinstance(value, (tuple, list)):
            socket.default_value = (*value, 1) if len(value) == 3 and len(socket.default_value) == 4 else value
        else:
            socket.default_value = value

    def set(self, **inputs):
        for name, value in inputs.items():
            self.put(self.shader.inputs[name.replace("_", " ")], value)

    def math(self, kind, *inputs, clamp=False):
        node = self.nodes.new("ShaderNodeMath")
        node.operation, node.use_clamp = kind, clamp
        for socket, given in zip(node.inputs, inputs):
            self.put(socket, given)
        return node.outputs[0]

    def add(self, a, b): return self.math("ADD", a, b)
    def mul(self, a, b): return self.math("MULTIPLY", a, b)

    def ramp(self, value, a, b, to_a=0.0, to_b=1.0):
        node = self.nodes.new("ShaderNodeMapRange")
        node.interpolation_type = "SMOOTHSTEP"
        for key, given in (("Value", value), ("From Min", a), ("From Max", b), ("To Min", to_a), ("To Max", to_b)):
            self.put(node.inputs[key], given)
        return node.outputs["Result"]

    def mix(self, factor, a, b, kind="MIX"):
        node = self.nodes.new("ShaderNodeMix")
        node.data_type, node.blend_type = "RGBA", kind
        self.put(node.inputs["Factor"], factor)
        self.put(node.inputs[6], a)
        self.put(node.inputs[7], b)
        return node.outputs[2]

    def value(self, key):
        node = self.nodes.new("ShaderNodeAttribute")
        node.attribute_name = key
        return node.outputs["Fac"]

    def split(self, vector):
        """Yönün x, y, z'si ya da rengin kırmızı, yeşil, mavisi."""
        node = self.nodes.new("ShaderNodeSeparateXYZ")
        self.links.new(vector, node.inputs[0])
        return node.outputs

    def scaled(self, scale, turn=0.0):
        node = self.nodes.new("ShaderNodeMapping")
        node.inputs["Scale"].default_value = scale if np.ndim(scale) else (scale,) * 3
        node.inputs["Rotation"].default_value = (0, 0, turn)
        self.links.new(self.place, node.inputs["Vector"])
        return node.outputs["Vector"]

    def noise(self, scale, detail=5.0, bend=0.0, rough=0.5, stretch=(1, 1, 1)):
        node = self.nodes.new("ShaderNodeTexNoise")
        self.links.new(self.scaled(stretch), node.inputs["Vector"])
        for key, given in (("Scale", scale), ("Detail", detail), ("Distortion", bend), ("Roughness", rough)):
            node.inputs[key].default_value = given
        return node.outputs["Fac"]

    def photo(self, image, size, turn=0.0, plain=False):
        """Taranmış yüzey; `size` bir karonun kaç metre olduğudur."""
        image = bpy.data.images.load(image, check_existing=True)
        if not plain:
            image.colorspace_settings.name = "Non-Color"
        node = self.nodes.new("ShaderNodeTexImage")
        node.image, node.projection, node.projection_blend = image, "BOX", 0.3
        self.links.new(self.scaled(1 / size, turn), node.inputs["Vector"])
        return node.outputs["Color"]

    def wrapped(self, image, size, plain=False):
        """Boruya sarılan tarama: resmin dikine yönü borunun boyuna gider (`Place.tube`: `en`, `boy`)."""
        image = bpy.data.images.load(image, check_existing=True)
        if not plain:
            image.colorspace_settings.name = "Non-Color"
        node, where = self.nodes.new("ShaderNodeTexImage"), self.nodes.new("ShaderNodeCombineXYZ")
        self.put(where.inputs[0], self.mul(self.value("en"), 1 / size))
        self.put(where.inputs[1], self.mul(self.value("boy"), 1 / size))
        node.image = image
        self.links.new(where.outputs[0], node.inputs["Vector"])
        return node.outputs["Color"]

    def picture(self, data):
        """Yüzeyin kendi doku yerine serilen sayılar (boy, en, 4)."""
        image = bpy.data.images.new("paylar", data.shape[1], data.shape[0], alpha=True, float_buffer=True, is_data=True)
        image.alpha_mode = "CHANNEL_PACKED"
        image.pixels.foreach_set(data.astype(np.float32).ravel())
        image.pack()
        where, node = self.nodes.new("ShaderNodeUVMap"), self.nodes.new("ShaderNodeTexImage")
        where.uv_map, node.image, node.extension = "doku", image, "EXTEND"
        self.links.new(where.outputs[0], node.inputs["Vector"])
        return node.outputs["Color"]

    def bump(self, height, distance, strength=1.0, over=None):
        node = self.nodes.new("ShaderNodeBump")
        node.inputs["Distance"].default_value, node.inputs["Strength"].default_value = distance, strength
        self.put(node.inputs["Height"], height)
        if over is not None:
            self.links.new(over, node.inputs["Normal"])
        return node.outputs["Normal"]


# --- Dokuya dizme ---

def pack(sheets, wide, tall, gap=6):
    """Her yüzeye dokuda, kameraya yakınlığı kadar yer verir. Dikdörtgenleri raflara dizer; sığana dek küçültür."""
    sizes = []
    for s in sheets:
        across, along = s.lengths()
        per = s.fine / s.away()
        sizes.append((max(across * per, 1e-3), max(along * per, 1e-3)))
    low, high = 20.0, 4000.0
    best = None
    for _ in range(26):
        k = (low + high) / 2
        spots = _shelves([(min(wide - gap, max(4, math.ceil(a * k))), min(tall - gap, max(4, math.ceil(b * k)))) for a, b in sizes], wide, tall, gap)
        if spots:
            best, low = spots, k
        else:
            high = k
    return np.array(best)  # Her yüzeyin x, y, en, boyu (piksel; y aşağıdan yukarı).


def _shelves(sizes, wide, tall, gap):
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0]))
    # Boş alanın üst çizgisi: soldan sağa (x, y, en).
    line = [[0, 0, wide]]
    spots = [None] * len(sizes)
    for i in order:
        w, h = sizes[i][0] + gap, sizes[i][1] + gap
        found = None
        for start in range(len(line)):
            x = line[start][0]
            if x + w > wide:
                break
            y, k, left = 0, start, w
            while left > 0:
                y = max(y, line[k][1])
                left -= line[k][2] - (x - line[k][0] if k == start else 0)
                k += 1
            if y + h <= tall and (found is None or y < found[1]):
                found = (x, y)
        if not found:
            return None
        x, y = found
        spots[i] = (x + gap // 2, y + gap // 2, sizes[i][0], sizes[i][1])
        fresh = []
        for a, b, c in line:
            if a < x:
                fresh.append([a, b, min(c, x - a)])
            if a + c > x + w:
                start = max(a, x + w)
                fresh.append([start, b, a + c - start])
        fresh.append([x, y + h, w])
        fresh.sort()
        line = []
        for part in fresh:
            if line and line[-1][1] == part[1] and line[-1][0] + line[-1][2] == part[0]:
                line[-1][2] += part[2]
            else:
                line.append(part)
    return spots


def places_uv(sheet, wide, tall):
    """Sık ızgaranın her köşesinin dokudaki yeri. Görünmeyen sütunlar dokunun dışında kalır."""
    h, w = sheet.points.shape[:2]
    x, y, a, b = sheet.spot
    column = (np.arange(w) - sheet.first) / (sheet.last - sheet.first)
    u = (x + 0.5 + column * (a - 1)) / wide
    v = (y + 0.5 + np.arange(h) / (h - 1) * (b - 1)) / tall
    u, v = np.meshgrid(u, v)
    hidden = (column < -1e-9) | (column > 1 + 1e-9)
    return u, v, hidden


def write_uv(place, wide, tall, only=()):
    """`only`: yalnızca bu addaki yüzeyler dokuya işlensin."""
    parts = []
    for sheet in place.sheets:
        u, v, hidden = places_uv(sheet, wide, tall)
        uv = np.stack([u, v], axis=-1)
        corner = np.stack([uv[:-1, :-1], uv[:-1, 1:], uv[1:, 1:], uv[1:, :-1]], axis=2)
        out = hidden[:-1] | hidden[1:]
        corner[:, out] = -3.0
        if only and sheet.name not in only:
            corner[:] = -3.0
        corner = corner.reshape(-1, 4, 2)
        parts.append((corner[:, ::-1] if sheet.flipped else corner).reshape(-1, 2))
    layer = place.object.data.uv_layers.new(name="doku")
    layer.data.foreach_set("uv", np.concatenate(parts).astype(np.float32).ravel())


def texel_points(place, wide, tall):
    """Dokunun her noktasının gerçek yeri; boş yerler NaN. Pus ve gölgeleme için."""
    out = np.full((tall, wide, 3), np.nan, np.float32)
    for sheet in place.sheets:
        x, y, a, b = sheet.spot
        shown = sheet.points[:, sheet.first:sheet.last + 1]
        h, w = shown.shape[:2]
        fi, fj = np.linspace(0, h - 1, b), np.linspace(0, w - 1, a)
        i, j = np.minimum(fi.astype(int), h - 2), np.minimum(fj.astype(int), w - 2)
        di, dj = (fi - i)[:, None, None], (fj - j)[None, :, None]
        g = lambda p, q: shown[np.ix_(p, q)]
        out[y:y + b, x:x + a] = (g(i, j) * (1 - di) + g(i + 1, j) * di) * (1 - dj) + (g(i, j + 1) * (1 - di) + g(i + 1, j + 1) * di) * dj
    return out


def unburied(rgb, place, at, height):
    """Zemine gömülü yerler siyah işlenir; hafif modelde birkaç santim görünebildikleri için üstlerindeki renkle dolar."""
    for sheet in place.sheets:
        x, y, a, b = sheet.spot
        p = at[y:y + b, x:x + a]
        shown = p[..., 2] > height(p[..., 0], p[..., 1]) + 0.03
        if shown.all():
            continue
        # Her sütunda en yakın açık satır.
        row = np.arange(b)[:, None] * np.ones(a, int)
        under = np.where(shown, row, -10 ** 6)
        above = np.where(shown, row, 10 ** 6)
        under, above = np.maximum.accumulate(under, 0), np.minimum.accumulate(above[::-1], 0)[::-1]
        near = np.where(row - under <= above - row, under, above)
        near = np.where((near < 0) | (near >= b), row, near)
        part = rgb[y:y + b, x:x + a]
        rgb[y:y + b, x:x + a] = np.take_along_axis(part, near[..., None], 0)
    return rgb


# --- Oyunun modeli ---

def game_mesh(place, wide, tall):
    """Seyrek ızgaralar: köşe, doku yeri, parlama payı, üçgen. Oyunun yönleriyle: x sağ, y yukarı, dövüş çizgisi z = 0."""
    points, uvs, live, faces, base = [], [], [], [], 0
    for sheet in place.sheets:
        u, v, _ = places_uv(sheet, wide, tall)
        pick = np.ix_(sheet.rows, sheet.columns)
        p = sheet.points[pick]
        h, w = p.shape[:2]
        points.append(np.stack([p[..., 0], p[..., 2], FIGHT_Y - p[..., 1]], axis=-1).reshape(-1, 3))
        uvs.append(np.stack([u[pick], 1 - v[pick]], axis=-1).reshape(-1, 2))
        live.append(np.full(h * w, sheet.live))
        index = np.arange(h * w).reshape(h, w) + base
        a, b, c, d = index[:-1, :-1].ravel(), index[:-1, 1:].ravel(), index[1:, 1:].ravel(), index[1:, :-1].ravel()
        tri = np.concatenate([np.stack([a, b, c], -1), np.stack([a, c, d], -1)])
        base += h * w
        faces.append(tri)
    points, uvs, live, faces = np.concatenate(points), np.concatenate(uvs), np.concatenate(live), np.concatenate(faces)
    # Uçta tek noktaya inen dörtgenlerin boş üçgenleri.
    p = points[faces]
    area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    faces = faces[area > 1e-7]
    used, faces = np.unique(faces, return_inverse=True)
    return points[used], uvs[used], live[used], faces.reshape(-1, 3)


def write_glb(path, meshes):
    """`meshes`: ad -> (köşe, doku yeri, parlama, üçgen). Resimler ayrı dosyadır; malzemeyi oyun verir."""
    data, views, accessors, nodes, made = bytearray(), [], [], [], []

    def store(array, kind, target, **more):
        while len(data) % 4:
            data.append(0)
        views.append({"buffer": 0, "byteOffset": len(data), "byteLength": array.nbytes, "target": target})
        code = {np.dtype(np.float32): 5126, np.dtype(np.uint16): 5123, np.dtype(np.uint32): 5125}[array.dtype]
        accessors.append({"bufferView": len(views) - 1, "componentType": code, "count": len(array), "type": kind, **more})
        data.extend(array.tobytes())
        return len(accessors) - 1

    for name, (points, uvs, live, faces) in meshes.items():
        points = points.astype(np.float32)
        small = len(points) < 65536
        index = store(faces.astype(np.uint16 if small else np.uint32).ravel(), "SCALAR", 34963)
        attributes = {
            "POSITION": store(points, "VEC3", 34962, min=points.min(0).tolist(), max=points.max(0).tolist()),
            "TEXCOORD_0": store(uvs.astype(np.float32), "VEC2", 34962),
            "_LIVE": store(live.astype(np.float32), "SCALAR", 34962),
        }
        made.append({"name": name, "primitives": [{"attributes": attributes, "indices": index}]})
        nodes.append({"name": name, "mesh": len(made) - 1})
    while len(data) % 4:
        data.append(0)
    text = json.dumps({
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": made,
        "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(data)}],
    }, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(data)))
        f.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
        f.write(struct.pack("<II", len(data), 0x004E4942) + bytes(data))
