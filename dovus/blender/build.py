"""Dövüşçüleri üretir: python build.py <mpfb2 veri klasörü> <çıktı> <ara dosyalar> [ad...]"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fighters import ALL, HAIR, SKIN  # noqa: E402
from geometry import Noise  # noqa: E402
from makehuman import HumanData  # noqa: E402
from rig import armature, bake, export  # noqa: E402
from texture import fill_gaps, normal_map, occlusion, rasterize  # noqa: E402

PAINT_SIZE, FINAL_SIZE = 2048, 1024
MASKS = ("lips", "ears", "face", "fingernails", "toenails")


def join(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    return objects[0]


def arrays(mesh):
    mesh.calc_loop_triangles()
    count = len(mesh.loop_triangles)
    corners, verts = np.empty(count * 3, int), np.empty(count * 3, int)
    region_of = np.array([int(m.name.removeprefix("region")) for m in mesh.materials])
    mesh.loop_triangles.foreach_get("loops", corners)
    mesh.loop_triangles.foreach_get("vertices", verts)
    regions = np.empty(count, int)
    mesh.loop_triangles.foreach_get("material_index", regions)

    def uv(name):
        flat = np.empty(len(mesh.loops) * 2)
        mesh.uv_layers[name].uv.foreach_get("vector", flat)
        return flat.reshape(-1, 2)[corners].reshape(-1, 3, 2)

    points = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", points)
    normals = np.empty(len(mesh.vertices) * 3)
    mesh.vertex_normals.foreach_get("vector", normals)
    return points.reshape(-1, 3), normals.reshape(-1, 3), verts.reshape(-1, 3), region_of[regions], uv


def unwrap(obj, fighter):
    """Bütün parçaları tek dokuya yerleştirir; yüze daha çok yer ayırır."""
    mesh = obj.data
    mesh.uv_layers.active = mesh.uv_layers["UVMap"]
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")

    # Ada bul: UV'si aynı olan komşu köşeler aynı adadadır.
    uv = np.empty(len(mesh.loops) * 2)
    mesh.uv_layers.active.uv.foreach_get("vector", uv)
    uv = uv.reshape(-1, 2)
    parent = list(range(len(mesh.polygons)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    seen = {}
    for poly in mesh.polygons:
        for loop in poly.loop_indices:
            key = (mesh.loops[loop].vertex_index, round(uv[loop, 0], 5), round(uv[loop, 1], 5))
            if key in seen:
                parent[find(poly.index)] = find(seen[key])
            else:
                seen[key] = poly.index
    islands = {}
    for poly in mesh.polygons:
        islands.setdefault(find(poly.index), []).append(poly)
    chin = fighter.j.Neck[2] + 0.02
    for polys in islands.values():
        loops = [l for p in polys for l in p.loop_indices]
        z = np.mean([p.center.z for p in polys])
        scale = 1.0
        if z > chin and mesh.materials[polys[0].material_index].name == f"region{SKIN}":
            scale = 2.1
        uv[loops] = uv[loops].mean(0) + (uv[loops] - uv[loops].mean(0)) * scale
    mesh.uv_layers.active.uv.foreach_set("vector", uv.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=0.0025)
    bpy.ops.object.mode_set(mode="OBJECT")


def curvature(points, normals, triangles):
    """Çukurlar eksi, tümsekler artı; kas hatlarını belirginleştirir."""
    total, count = np.zeros(len(points)), np.zeros(len(points))
    for a, b in ((0, 1), (1, 2), (2, 0)):
        i, j = triangles[:, a], triangles[:, b]
        edge = points[j] - points[i]
        length = np.linalg.norm(edge, axis=1) + 1e-9
        np.add.at(total, i, -(normals[i] * edge).sum(1) / length)
        np.add.at(total, j, (normals[j] * edge).sum(1) / length)
        np.add.at(count, i, 1)
        np.add.at(count, j, 1)
    value = total / np.maximum(count, 1)
    for _ in range(2):
        spread, n = value.copy(), np.ones(len(points))
        for a, b in ((0, 1), (1, 2), (2, 0)):
            np.add.at(spread, triangles[:, a], value[triangles[:, b]])
            np.add.at(n, triangles[:, a], 1)
        value = spread / n
    return value


def save_image(name, pixels, path, color):
    size = pixels.shape[0]
    image = bpy.data.images.new(name, size, size)
    image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    rgba = np.ones((size, size, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(pixels, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = path
    image.file_format = "PNG"
    image.save()
    return image


def shrink(image):
    k = PAINT_SIZE // FINAL_SIZE
    return image.reshape(FINAL_SIZE, k, FINAL_SIZE, k, -1).mean(axis=(1, 3))


def paint(obj, fighter, human, folder):
    points, normals, triangles, regions, uv = arrays(obj.data)
    shade = occlusion(points, normals, triangles)
    curve = curvature(points, normals, triangles)
    values = np.concatenate([points[triangles], normals[triangles], uv("SourceUV"),
                             shade[triangles][..., None], curve[triangles][..., None]], axis=2)
    texels, owner = rasterize(uv("UVMap"), values, PAINT_SIZE)
    mask = owner >= 0
    position = texels[..., 0:3]

    sampled = {}
    for name in MASKS:
        image = bpy.data.images.load(os.path.join(human.root, "textures", f"mpfb_{name}.jpg"))
        image.colorspace_settings.name = "Non-Color"
        w, h = image.size
        data = np.empty(w * h * 4, dtype=np.float32)
        image.pixels.foreach_get(data)
        sampled[name] = data.reshape(h, w, 4)[..., 0]

    color = np.zeros((PAINT_SIZE, PAINT_SIZE, 3), dtype=np.float32)
    rough = np.full((PAINT_SIZE, PAINT_SIZE), 0.8, dtype=np.float32)
    height = np.zeros((PAINT_SIZE, PAINT_SIZE), dtype=np.float32)
    region_map = np.where(mask, regions[owner], -1)
    for region in np.unique(regions):
        here = region_map == region
        if not here.any():
            continue
        t = texels[here].astype(float)
        source = np.clip((t[:, 6:8] * 2048).astype(int), 0, 2047)
        masks = {n: s[source[:, 1], source[:, 0]] for n, s in sampled.items()}
        c, r, h = fighter.paint(region, t[:, 0:3], t[:, 3:6], masks)
        cavity = np.clip(t[:, 9], -0.35, 0.35)
        light = (0.42 + 0.58 * np.clip(t[:, 8], 0, 1)) * (1 + (0.55 if region == SKIN else 0.35) * cavity)
        color[here], rough[here], height[here] = c * light[:, None], r, h
    normal = normal_map(height, position, mask)

    pack = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], axis=2)
    images = {}
    for name, data, is_color in (("color", color, True), ("normal", normal, False), ("rough", pack, False)):
        data = shrink(fill_gaps(data.astype(np.float32), mask))
        images[name] = save_image(f"{fighter.name}_{name}", data, os.path.join(folder, f"{fighter.name}_{name}.png"), is_color)
    return images


def hair_image(fighter, folder):
    """Saç tutamları için küçük, tekrarlanan çizgili doku."""
    size = 128
    y, x = np.mgrid[0:size, 0:size] / size
    noise = Noise(4)
    streak = noise(np.stack([x * 1.0, y * 0.06, np.zeros_like(x)], axis=-1), 60, 2)
    pixels = fighter.hair_color * (1.15 + 0.75 * streak + 0.5 * y)[..., None]
    return save_image(f"{fighter.name}_hair", pixels, os.path.join(folder, f"{fighter.name}_hair.png"), True)


def material(name, images=None, hair=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shader = nodes["Principled BSDF"]
    shader.inputs["Metallic"].default_value = 0

    def texture(image):
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        return node

    if hair:
        links.new(texture(hair).outputs["Color"], shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = 0.55
        return m
    links.new(texture(images["color"]).outputs["Color"], shader.inputs["Base Color"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(texture(images["rough"]).outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], shader.inputs["Roughness"])
    bend = nodes.new("ShaderNodeNormalMap")
    links.new(texture(images["normal"]).outputs["Color"], bend.inputs["Color"])
    links.new(bend.outputs["Normal"], shader.inputs["Normal"])
    return m


def build_model(fighter, human, folder):
    objects, hair = [], []
    for i, (piece, budget) in enumerate(fighter.pieces()):
        region = piece.region
        (hair if region == HAIR else objects).append(piece.to_object(f"{fighter.name}_{i}", budget))
    body = join(objects)
    unwrap(body, fighter)
    images = paint(body, fighter, human, folder)
    for obj, mat in ((body, material(f"{fighter.name}_body", images)),
                     (join(hair), material(f"{fighter.name}_hair", hair=hair_image(fighter, folder)))):
        obj.data.materials.clear()
        obj.data.polygons.foreach_set("material_index", np.zeros(len(obj.data.polygons), int))
        obj.data.materials.append(mat)
        obj.data.uv_layers.remove(obj.data.uv_layers["SourceUV"])
    print(fighter.name, "üçgen:", [sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (body, hair[0])])
    body.name, hair[0].name = "Body", "Hair"
    return body, hair[0]


def main():
    data, out, work, *names = sys.argv[1:]
    human = HumanData(data)
    os.makedirs(out, exist_ok=True)
    os.makedirs(work, exist_ok=True)
    for kind in ALL:
        if names and kind.name not in names:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        fighter = kind(human)
        meshes = build_model(fighter, human, work)
        rig = armature(fighter, meshes)
        info = bake(fighter, rig)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, f"{fighter.name}.blend"))
        export(fighter, out, info)


if __name__ == "__main__":
    main()
