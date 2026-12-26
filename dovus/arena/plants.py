"""Yaprak, dal, eğrelti, ot ve sarmaşık. Hepsi sayılarla kurulur; oyuna saydam levhaların resmi olarak girer (`bake.py yaprak`).

Uzunluklar metre, yönler Blender'ındır.
"""
import math

import bpy
import numpy as np

from solid import noise

# Yaprağın dış çizgisi: (boyuna, enine). İlk nokta sapın bağlandığı yerdir.
OVAL = np.array([(0, 0), (0.25, 0.20), (0.55, 0.25), (1, 0), (0.55, -0.25), (0.25, -0.20)])
MAPLE = np.array([(0, 0), (0.10, 0.30), (0.36, 0.52), (0.46, 0.20), (0.74, 0.32), (1, 0), (0.74, -0.32), (0.46, -0.20), (0.36, -0.52), (0.10, -0.30)])
BLADE = np.array([(0, 0.006), (0.35, 0.015), (0.65, 0.011), (1, 0), (0.65, -0.011), (0.35, -0.015), (0, -0.006)])
SLIM = np.array([(0, 0), (0.3, 0.10), (0.7, 0.08), (1, 0), (0.7, -0.08), (0.3, -0.10)])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Bunch:
    """Bir levhaya girecek bitkiler: tek ağda bütün yapraklar ve saplar."""

    def __init__(self):
        self.verts, self.faces, self.tones, self.kinds, self.base = [], [], [], [], 0

    def _add(self, verts, faces, tone, kind):
        self.verts.append(verts)
        self.faces.append(faces + self.base)
        self.tones.append(tone)
        self.kinds.append(np.full(len(faces), kind, np.int32))
        self.base += len(verts)

    def leaves(self, at, forward, up, size, tone, outline=MAPLE, fold=0.35, curl=0.25):
        """`tone`: her yaprağın renk sırası (0 kızıl, 0,5 turuncu, 0,8 altın, 1 yeşil)."""
        at, size, tone = np.asarray(at, float), np.broadcast_to(size, len(at)), np.broadcast_to(tone, len(at))
        forward = unit(np.asarray(forward, float))
        side = unit(np.cross(np.asarray(up, float), forward))
        up = np.cross(forward, side)
        u, v = outline[:, 0], outline[:, 1]
        lift = fold * np.abs(v) - curl * u ** 2
        k = len(outline)
        points = at[:, None] + size[:, None, None] * (u[None, :, None] * forward[:, None] + v[None, :, None] * side[:, None] + lift[None, :, None] * up[:, None])
        fan = np.stack([np.zeros(k - 2, int), np.arange(1, k - 1), np.arange(2, k)], -1)
        faces = (fan[None] + (np.arange(len(at)) * k)[:, None, None]).reshape(-1, 3)
        self._add(points.reshape(-1, 3), faces, np.repeat(tone, k), 0)

    def stem(self, path, radius, sides=5):
        path, radius = np.asarray(path, float), np.broadcast_to(radius, len(path))
        along = unit(np.gradient(path, axis=0))
        side = unit(np.cross(along, [0.13, 0.21, 0.97]))
        up = np.cross(side, along)
        a = np.arange(sides) / sides * 2 * math.pi
        points = path[:, None] + radius[:, None, None] * (np.cos(a)[None, :, None] * side[:, None] + np.sin(a)[None, :, None] * up[:, None])
        i, j = np.meshgrid(np.arange(len(path) - 1), np.arange(sides), indexing="ij")
        a, b, c, d = i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j
        faces = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
        self._add(points.reshape(-1, 3), faces, np.zeros(points.shape[0] * sides), 1)

    def made(self, name, materials):
        """`materials`: yaprak ve sap malzemesi."""
        verts, faces, kinds = np.concatenate(self.verts), np.concatenate(self.faces), np.concatenate(self.kinds)
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(len(verts))
        mesh.vertices.foreach_set("co", verts.astype(np.float32).ravel())
        mesh.loops.add(faces.size)
        mesh.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
        mesh.polygons.add(len(faces))
        mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3))
        for m in materials:
            mesh.materials.append(m)
        mesh.polygons.foreach_set("material_index", kinds)
        mesh.update(calc_edges=True)
        mesh.attributes.new("ton", "FLOAT", "POINT").data.foreach_set("value", np.concatenate(self.tones).astype(np.float32))
        made = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(made)
        self.object, self.points = made, verts
        return made


def leaf_material(name="yaprak", bright=1.0, through=0.5):
    """İnce yaprak: önü ışığı yansıtır, arkasından gelen ışık içinden geçip parlar."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.remove(nodes["Principled BSDF"])
    tone, ramp = nodes.new("ShaderNodeAttribute"), nodes.new("ShaderNodeValToRGB")
    tone.attribute_name = "ton"
    stops = ((0.0, (0.115, 0.020, 0.010)), (0.28, (0.40, 0.065, 0.012)), (0.52, (0.66, 0.20, 0.018)), (0.74, (0.74, 0.40, 0.035)), (0.86, (0.42, 0.38, 0.045)), (1.0, (0.095, 0.150, 0.022)))
    while len(ramp.color_ramp.elements) < len(stops):
        ramp.color_ramp.elements.new(0.5)
    for element, (at, color) in zip(ramp.color_ramp.elements, stops):
        element.position, element.color = at, (*(min(1, c * bright) for c in color), 1)
    front, back, both = nodes.new("ShaderNodeBsdfDiffuse"), nodes.new("ShaderNodeBsdfTranslucent"), nodes.new("ShaderNodeMixShader")
    links.new(tone.outputs["Fac"], ramp.inputs[0])
    links.new(ramp.outputs[0], front.inputs[0])
    links.new(ramp.outputs[0], back.inputs[0])
    both.inputs[0].default_value = through
    links.new(front.outputs[0], both.inputs[1])
    links.new(back.outputs[0], both.inputs[2])
    links.new(both.outputs[0], nodes["Material Output"].inputs["Surface"])
    return m


def stem_material(name="sap", color=(0.045, 0.028, 0.016)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.85
    return m


def wander(start, toward, length, dice, sag=0.2, bend=0.35, step=0.12):
    """Kıvrıla kıvrıla uzayan, ucu ağırlığıyla sarkan dal yolu."""
    count = max(5, round(length / step))
    way = unit(np.asarray(toward, float))
    points = [np.asarray(start, float)]
    drift = dice.normal(0, 1, 3)
    for i in range(count):
        drift = 0.75 * drift + 0.5 * dice.normal(0, 1, 3)
        way = unit(way + bend * drift * 0.16 + np.array([0, 0, -sag * 0.16 * (i / count)]))
        points.append(points[-1] + way * length / count)
    return np.array(points)


def bough(bunch, start, toward, length, seed, leaf=0.12, tone=(0.25, 0.85), thick=0.035, sag=0.5, dense=1.0, outline=MAPLE, flat=0.45):
    """Yapraklı dal: ana dal, yan dallar, ince sürgünler. `flat`: sürgünler ne kadar yatay yayılır."""
    dice = np.random.default_rng(seed)
    spots, ways = [], []

    def grow(p, d, long, r, level):
        path = wander(p, d, long, dice, sag * (1 + 0.4 * level), 0.45, 0.10 if level < 2 else 0.055)
        t = np.linspace(0, 1, len(path))
        bunch.stem(path, r * (1 - 0.8 * t) + 0.002, 5 if level == 0 else 3)
        way = unit(np.gradient(path, axis=0))
        if level < 2:
            count = max(3, round(long * (5.5 if level == 0 else 7.0) * dense))
            for i, at in enumerate(np.linspace(0.16 if level == 0 else 0.22, 0.98, count)):
                k = min(len(path) - 1, round(at * (len(path) - 1)))
                side = unit(np.cross(way[k], [0, 0, 1])) * (1 if i % 2 else -1)
                turn = side + dice.normal(0, 1, 3) * np.array([0.35, 0.35, 1 - flat]) * 0.6
                grow(path[k], unit(way[k] * dice.uniform(0.5, 1.1) + turn), long * dice.uniform(0.26, 0.46) * (1.15 - 0.6 * at) + 0.10, r * 0.42 * (1 - 0.6 * at), level + 1)
        else:
            use = np.arange(1, len(path))
            for sign in (-1, 1):
                spots.append(path[use])
                ways.append(way[use] * 0.55 + sign * unit(np.cross(way[use], [0, 0, 1])) + dice.normal(0, 0.30, (len(use), 3)) + [0, 0, -0.35])
            spots.append(path[-1:])
            ways.append(way[-1:] + [0, 0, -0.3])
    grow(start, toward, length, thick, 0)
    at, way = np.concatenate(spots), np.concatenate(ways)
    n = len(at)
    # Yakın yapraklar yakın renktedir; ton lekeler hâlinde değişir.
    blot = noise(at[:, 0] * 1.7, at[:, 1] * 1.7, at[:, 2] * 1.7, seed)
    shade = np.clip(tone[0] + (tone[1] - tone[0]) * np.clip(0.5 + (blot - 0.5) * 1.4 + dice.normal(0, 0.16, n), 0, 1), 0, 1)
    bunch.leaves(at + unit(way) * 0.02, way, dice.normal(0, 0.40, (n, 3)) + [0, 0, 1], leaf * dice.uniform(0.65, 1.2, n), shade, outline)
    return n


def clump(bunch, centre, reach, count, seed, leaf=0.2, tone=(0.3, 0.8), outline=MAPLE):
    """Uzaktan görünen yaprak öbeği: yumuşak bir bulut. `reach`: üç eksende yarıçap."""
    dice = np.random.default_rng(seed)
    way = unit(dice.normal(0, 1, (count, 3)))
    at = np.asarray(centre, float) + way * np.asarray(reach, float) * dice.uniform(0.25, 1.0, count)[:, None] ** 0.6
    keep = noise(at[:, 0] * 0.9, at[:, 1] * 0.9, at[:, 2] * 1.3, seed) > 0.36
    at, way = at[keep], way[keep]
    n = len(at)
    blot = noise(at[:, 0] * 0.5, at[:, 1] * 0.5, at[:, 2] * 0.7, seed + 3)
    shade = np.clip(tone[0] + (tone[1] - tone[0]) * (blot + dice.normal(0, 0.15, n)), 0, 1)
    bunch.leaves(at, dice.normal(0, 1, (n, 3)) + [0, 0, -0.5], way * 0.6 + dice.normal(0, 0.5, (n, 3)) + [0, 0, 0.7], leaf * dice.uniform(0.6, 1.3, n), shade, outline)


def fern(bunch, at, size, seed, tone=(0.80, 1.0)):
    """Eğrelti: yerden kavis çizerek açılan yelpaze yapraklar."""
    dice = np.random.default_rng(seed)
    count = int(dice.integers(9, 14))
    for i in range(count):
        a = 2 * math.pi * (i + dice.uniform(-0.3, 0.3)) / count
        out, long = np.array([math.cos(a), math.sin(a), 0]), size * dice.uniform(0.7, 1.1)
        t = np.linspace(0, 1, 26)[:, None]
        rise = dice.uniform(0.85, 1.35)
        path = np.asarray(at, float) + out * long * (0.16 * t + 0.62 * t ** 2.0) + np.array([0, 0, 1]) * long * rise * (1.30 * t - 0.72 * t ** 2.6)
        bunch.stem(path, 0.006 * size * (1 - 0.8 * t[:, 0]) + 0.0015, 3)
        way = unit(np.gradient(path, axis=0))
        k = np.arange(4, 26)
        part = t[k, 0]
        wide = size * 0.27 * np.sin(math.pi * np.clip(part * 0.93 + 0.10, 0, 1)) ** 0.8 * (1.1 - 0.5 * part)
        side = unit(np.cross(way[k], [0, 0, 1]))
        shade = dice.uniform(*tone)
        for sign in (-1, 1):
            bunch.leaves(path[k], side * sign + way[k] * 0.35 + [0, 0, -0.10], np.cross(side, way[k]) + [0, 0, 0.4], wide, np.clip(shade + dice.normal(0, 0.04, len(k)), 0, 1), SLIM * [1, 1.15], 0.15, 0.35)


def grass(bunch, at, tall, count, reach, seed, tone=(0.72, 1.0)):
    """Ot öbeği."""
    dice = np.random.default_rng(seed)
    a, d = dice.uniform(0, 2 * math.pi, count), reach * dice.uniform(0, 1, count) ** 0.6
    foot = np.asarray(at, float) + np.stack([d * np.cos(a), d * np.sin(a), np.zeros(count)], -1)
    lean = np.stack([np.cos(a), np.sin(a), np.zeros(count)], -1) * dice.uniform(0.1, 0.9, count)[:, None] + dice.normal(0, 0.25, (count, 3)) * [1, 1, 0]
    size = tall * dice.uniform(0.35, 1.1, count) * (1.1 - 0.5 * d / reach)
    shade = np.clip(dice.uniform(*tone, count), 0, 1)
    bunch.leaves(foot, lean + [0, 0, 1], np.stack([np.cos(a), np.sin(a), np.full(count, 0.2)], -1), size, shade, BLADE, 0.1, 0.55)


def vine(bunch, top, length, seed, leaf=0.075, tone=(0.70, 1.0)):
    """Yukarıdan sarkan sarmaşık."""
    dice = np.random.default_rng(seed)
    path = wander(top, (0, 0, -1), length, dice, 0.9, 0.35, 0.06)
    bunch.stem(path, 0.006, 3)
    n = len(path)
    for sign in (-1, 1):
        way = np.stack([np.full(n, sign * 1.0), dice.normal(-0.5, 0.5, n), np.full(n, -0.7)], -1) + dice.normal(0, 0.35, (n, 3))
        bunch.leaves(path, way, dice.normal(0, 0.4, (n, 3)) + [0, -1, 0.5], leaf * dice.uniform(0.6, 1.25, n) * np.linspace(1.1, 0.6, n), np.clip(dice.uniform(*tone, n), 0, 1), OVAL * [1, 1.5])
