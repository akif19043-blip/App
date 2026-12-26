"""Dövüşçüleri üretir: python build.py <mpfb2 verisi> <ara3d verisi> <çıktı> <ara dosyalar> [ad...]"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from drape import wrinkles  # noqa: E402
from fighters import EYE, SKIN  # noqa: E402
from geometry import MORPH, smoothstep  # noqa: E402
from makehuman import HumanData  # noqa: E402
from rig import armature, bake, export  # noqa: E402
from roster import ALL  # noqa: E402
from texture import fill_gaps, frames, normal_map, occlusion, rasterize, turned  # noqa: E402
from wardrobe import Wardrobe, sample  # noqa: E402

COLOR_SIZE, DETAIL_SIZE = 2048, 1024
# Oyundaki malzemenin (`src/render/surface.ts`) her köşeden okuduğu dört sayı: ten mi, içinden ışıyabilir mi, göz mü, dokuması ne kadar.
KIND = "_KIND"
HAIR_SIZE = 1024
# Deri fotoğrafının ince ayrıntısı bu kadar güçlenir; oyunda dövüşçü uzaktan görünür.
SKIN_DETAIL = 1.35
WARM = np.array([0.82, 1.08, 1.16])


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


def moved(mesh, name):
    """Bir biçimin köşeleri ne kadar kaydırdığı."""
    shift = np.empty(len(mesh.vertices) * 3)
    mesh.attributes[MORPH + name].data.foreach_get("vector", shift)
    return shift.reshape(-1, 3)


def in_mouth(uv):
    """Ağzın içi ve dil görünmez; dokuda az yer kaplasın."""
    x, y = uv
    return (x < 0.16 and 0.52 < y < 0.66) or (0.72 < x < 0.95 and y < 0.14) or (0.24 < x < 0.46 and 0.12 < y < 0.38)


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

    source = np.empty(len(mesh.loops) * 2)
    mesh.uv_layers["SourceUV"].uv.foreach_get("vector", source)
    source = source.reshape(-1, 2)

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
        region = mesh.materials[polys[0].material_index].name
        if z > chin and region == f"region{SKIN}":
            scale = 2.4
        elif region == f"region{EYE}":
            scale = 3.0
        if region == f"region{SKIN}" and in_mouth(source[loops].mean(0)):
            scale = 0.3
        layer = fighter.layers[int(region.removeprefix("region"))]
        if layer:
            scale = layer.size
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
    tall, wide = pixels.shape[:2]
    image = bpy.data.images.new(name, wide, tall)
    image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    rgba = np.ones((tall, wide, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(pixels, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = path
    image.file_format = "PNG"
    image.save()
    return image


def ember(color):
    """Kendi ışığıyla parlayan yerin payı: çok doygun ateş ya da buz rengi. `src/render/surface.ts` ile aynı ölçü."""
    linear = np.clip(color, 0, 1) ** 2.2
    return smoothstep(0.55, 0.80, np.abs(linear[:, 0] - linear[:, 2]))


def glows(fighter, region):
    """Bu katmandaki çok doygun renk oyunda kendi ışığıyla parlar mı?"""
    layer = fighter.layers[region]
    return fighter.embers and (region == SKIN or bool(layer and layer.finish and layer.glows))


def kinds(mesh, fighter):
    """Her köşenin ne olduğu; bir köşe tek katmandadır."""
    names = [int(m.name.removeprefix("region")) for m in mesh.materials]
    out = np.zeros((len(mesh.vertices), 4), dtype=np.float32)
    for polygon in mesh.polygons:
        region = names[polygon.material_index]
        layer = fighter.layers[region]
        out[list(polygon.vertices)] = (region == SKIN, glows(fighter, region), region == EYE, bool(layer and layer.weave))
    mesh.attributes.new(KIND, "FLOAT_COLOR", "POINT").data.foreach_set("color", out.ravel())


def shrink(image, size):
    k = image.shape[0] // size
    return image.reshape(size, k, size, k, -1).mean(axis=(1, 3)) if k > 1 else image


def metres(corners, uv):
    """Giysinin kendi dokusunda bir birimin kaç metre ettiği."""
    a, b = corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]
    s, t = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    flat = np.abs(s[:, 0] * t[:, 1] - s[:, 1] * t[:, 0]).sum()
    return np.sqrt(np.linalg.norm(np.cross(a, b), axis=1).sum() / max(flat, 1e-9))


def paint(obj, fighter, folder):
    """Fotoğrafları yeni yerleşime taşır; gölge, kırışık ve boya ekler."""
    points, normals, triangles, regions, uv = arrays(obj.data)
    # Avuç içi yumrukta kapkara boyanmasın: gölge kapalı ve açık elin ortalamasıdır.
    opened = points + sum(moved(obj.data, name) for name in ("open_left", "open_right"))
    shade = (occlusion(points, normals, triangles) + occlusion(opened, normals, triangles)) / 2
    curve = curvature(points, normals, triangles)
    source, target = uv("SourceUV"), uv("UVMap")
    values = np.concatenate([points[triangles], normals[triangles], source,
                             shade[triangles][..., None], curve[triangles][..., None], opened[triangles]], axis=2)
    size = COLOR_SIZE
    texels, owner = rasterize(target, values, size)
    mask = owner >= 0
    color = np.zeros((size, size, 3), dtype=np.float32)
    rough = np.full((size, size), 0.8, dtype=np.float32)
    height = np.zeros((size, size), dtype=np.float32)
    bend = np.zeros((size, size, 2), dtype=np.float32)
    dyes = np.zeros((size, size, 2), dtype=np.float32)
    right, up = frames(points[triangles], target, normals[triangles])
    region_map = np.where(mask, regions[owner], -1)
    images = fighter.wardrobe
    for region in np.unique(regions):
        here = region_map == region
        if not here.any():
            continue
        t = texels[here].astype(float)
        p, st = t[:, 0:3], t[:, 6:8]
        cavity = np.clip(t[:, 9], -0.35, 0.35)
        light = (0.45 + 0.55 * np.clip(t[:, 8], 0, 1))[:, None]
        if region == SKIN:
            photo, broad = (sample(i, st)[:, :3] for i in (images.image(fighter.skin_photo), images.blurry(fighter.skin_photo)))
            c, r, h = fighter.paint_skin(p, t[:, 10:13], broad + (photo - broad) * SKIN_DETAIL)
            # Işık tenin içinden geçer: gölgeler gri değil, sıcak olur.
            light = light ** WARM * (1 + fighter.carved * cavity)[:, None]
        elif region == EYE:
            c = sample(images.image(fighter.eye_photo), st)[:, :3]
            r, h = np.full(len(p), 0.08), np.zeros(len(p))
            # Göz kapağının gölgesi.
            light = 0.62 + 0.38 * light
        else:
            layer = fighter.layers[region]
            photo = np.full((len(p), 3), 0.85) if layer.photo == "flat" else sample(images.image(layer.photo), st)[:, :3]
            depth = np.zeros(len(p))
            if layer.draped:
                # Renk haritasının dört pikseli bir normal pikselidir; kırışık onun ayrıntısında okunur.
                rows, columns = np.nonzero(here)
                _, first, where = np.unique(rows // 2 * size + columns // 2, return_index=True, return_inverse=True)
                n = t[:, 3:6] / np.linalg.norm(t[:, 3:6], axis=1, keepdims=True)
                way, deep = wrinkles(layer.draped, p[first], n[first])
                depth, way = deep[where] * layer.crease, way[where]
                axes = right[owner[here]], up[owner[here]]
                out = np.maximum((way * n).sum(1), 0.3)
                bend[here] += np.stack([(way * axis).sum(1) for axis in axes], axis=1) / out[:, None] * layer.crease
            mine = np.unique(owner[here])
            c, r, h, dyes[here] = fighter.paint_cloth(layer, p, st * metres(points[triangles[mine]], source[mine]), st, photo, depth)
            if layer.finish:  # Işık girmeyen yer parlamaz.
                r = r + (1 - r) * 0.7 * smoothstep(0.75, 0.25, t[:, 8])
            light = 1 + (light * (1 + 0.30 * cavity)[:, None] - 1) * layer.shaded
        if glows(fighter, region):
            light = light + (1 - light) * ember(c)[:, None]
        if region > EYE:
            if layer.normal:
                slope = (sample(images.image(layer.normal), st)[:, :2] * 2 - 1) * layer.crush
                bend[here] += turned(slope, source, target, owner[here])
        color[here], rough[here], height[here] = c * light, r, h
    normal = normal_map(height, texels[..., 0:3], mask) * 2 - 1
    normal[..., :2] += bend * np.maximum(normal[..., 2:], 0.3)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    # Oyun pürüzü yeşilden okur; kırmızı ve mavi, kıyafet renginin nerede değişeceğini söyler.
    # İkisi birden doluysa orası demir ya da pirinçtir.
    pack = np.stack([dyes[..., 0], rough, dyes[..., 1]], axis=2)
    made = {}
    for name, data, is_color, final in (("color", color, True, COLOR_SIZE), ("normal", normal * 0.5 + 0.5, False, DETAIL_SIZE),
                                        ("rough", pack, False, DETAIL_SIZE)):
        data = shrink(fill_gaps(data.astype(np.float32), mask), final)
        made[name] = save_image(f"{fighter.name}_{name}", data, os.path.join(folder, f"{fighter.name}_{name}.png"), is_color)
    return made


def strand_atlas(fighter, pieces, folder):
    """Saç, kaş ve kirpik fotoğraflarını saydamlığıyla tek görüntüde toplar."""
    size = HAIR_SIZE
    atlas = np.zeros((size, size * 3 // 2, 4), dtype=np.float32)
    half = size // 2
    slots = [(0, 0, size, size), (size, 0, half, half), (size, half, half, half)]
    if len(pieces) > 3:  # Tutamlar kirpiklerin yerini paylaşır.
        slots[2:] = [(size, half, half, half // 2), (size, half + half // 2, half, half // 2)]
    for number, ((piece, photo, dye), (x0, y0, w, h)) in enumerate(zip(pieces, slots)):
        loops = [loop[piece.uv] for f in piece.bm.faces for loop in f.loops]
        uv = np.array([l.uv for l in loops])
        low, high = np.maximum(uv.min(0) - 0.004, 0), np.minimum(uv.max(0) + 0.004, 1)
        y, x = np.mgrid[0:h, 0:w]
        st = low + (np.stack([x, y], axis=-1).reshape(-1, 2) + 0.5) / [w, h] * (high - low)
        image = fighter.wardrobe.image(photo) if isinstance(photo, str) else photo
        texels = sample(image, st, smooth=2 * max((high - low) * 1024 / [w, h]) if isinstance(photo, str) else 1)
        texels[:, :3] = dye(texels[:, :3])
        texels = texels.reshape(h, w, 4)
        if number == 1:
            texels[..., 3] = np.clip(texels[..., 3] * fighter.brow_gain, 0, 1)
        # Saydam yerler saç rengini alsın; kenarda açık çizgi kalmasın.
        solid = texels[..., 3] > 0.35
        texels[..., :3] = fill_gaps(texels[..., :3] * solid[..., None], solid, 24)
        empty = texels[..., :3].sum(2) == 0
        texels[empty, :3] = texels[solid][:, :3].mean(0) if solid.any() else 0
        atlas[y0:y0 + h, x0:x0 + w] = texels
        placed = (uv - low) / (high - low) * [w, h] + [x0, y0]
        for l, (a, b) in zip(loops, placed):
            l.uv = (a / atlas.shape[1], b / size)
    # Saydamlık 16 basamağa iner; gözle fark edilmez, dosya küçülür.
    atlas[..., 3] = np.round(np.clip(atlas[..., 3], 0, 1) * 15) / 15
    image = bpy.data.images.new(f"{fighter.name}_hair", atlas.shape[1], size, alpha=True)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(np.clip(atlas, 0, 1).ravel())
    image.filepath_raw = os.path.join(folder, f"{fighter.name}_hair.png")
    image.file_format = "PNG"
    image.save()
    return image, strand_relief(fighter, atlas, folder)


def strand_relief(fighter, atlas, folder):
    """Saç tellerinin kabartısı: açık tel yüksekte, koyu ara çukurda."""
    if not fighter.hair_relief:
        return None
    half = atlas.reshape(atlas.shape[0] // 2, 2, atlas.shape[1] // 2, 2, 4).mean(axis=(1, 3))
    light = half[..., :3].mean(2) / max(float(half[..., :3][half[..., 3] > 0.5].mean()), 1e-3)
    light = np.clip(light, 0, 2) * fighter.hair_relief
    slope = [(np.roll(light, 1, axis) - np.roll(light, -1, axis)) / 2 for axis in (1, 0)]
    normal = np.stack([*slope, np.ones_like(light)], axis=2)
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    return save_image(f"{fighter.name}_hair_normal", normal * 0.5 + 0.5, os.path.join(folder, f"{fighter.name}_hair_normal.png"), False)


def material(name, images=None, hair=None, relief=None, rough=0.5):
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
        photo = texture(hair)
        links.new(photo.outputs["Color"], shader.inputs["Base Color"])
        links.new(photo.outputs["Alpha"], shader.inputs["Alpha"])
        shader.inputs["Roughness"].default_value = rough
        if relief:
            bend = nodes.new("ShaderNodeNormalMap")
            links.new(texture(relief).outputs["Color"], bend.inputs["Color"])
            links.new(bend.outputs["Normal"], shader.inputs["Normal"])
        return m
    links.new(texture(images["color"]).outputs["Color"], shader.inputs["Base Color"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(texture(images["rough"]).outputs["Color"], split.inputs["Color"])
    links.new(split.outputs["Green"], shader.inputs["Roughness"])
    bend = nodes.new("ShaderNodeNormalMap")
    links.new(texture(images["normal"]).outputs["Color"], bend.inputs["Color"])
    links.new(bend.outputs["Normal"], shader.inputs["Normal"])
    return m


def shape_keys(obj):
    """Köşelerde taşınan biçimleri (yüz ifadesi, açık el) Blender'ın biçim anahtarına çevirir."""
    mesh = obj.data
    rest = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", rest)
    obj.shape_key_add(name="Basis")
    for name in [a.name.removeprefix(MORPH) for a in mesh.attributes if a.name.startswith(MORPH)]:
        shift = moved(mesh, name)
        mesh.attributes.remove(mesh.attributes[MORPH + name])
        key = obj.shape_key_add(name=name)
        key.data.foreach_set("co", rest + shift.ravel())
        key.value = 0


def build_model(fighter, folder):
    body = join([p.to_object(f"{fighter.name}_{i}", budget) for i, (p, budget) in enumerate(fighter.pieces())])
    unwrap(body, fighter)
    images = paint(body, fighter, folder)
    kinds(body.data, fighter)
    strands = fighter.strand_pieces()
    atlas, relief = strand_atlas(fighter, strands, folder)
    hair = join([p.to_object(f"{fighter.name}_hair{i}", budget) for i, ((p, _, _), budget) in enumerate(zip(strands, fighter.strand_budget))])
    for obj, mat in ((body, material(f"{fighter.name}_body", images)), (hair, material(f"{fighter.name}_hair", hair=atlas, relief=relief, rough=fighter.hair_rough))):
        obj.data.materials.clear()
        obj.data.polygons.foreach_set("material_index", np.zeros(len(obj.data.polygons), int))
        obj.data.materials.append(mat)
        obj.data.uv_layers.remove(obj.data.uv_layers["SourceUV"])
        shape_keys(obj)
    print(fighter.name, "üçgen:", [sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (body, hair)])
    for obj, name in ((body, "Body"), (hair, "Hair")):
        obj.name = obj.data.name = name
    return body, hair


def main():
    data, photos, out, work, *names = sys.argv[1:]
    human, wardrobe = HumanData(data), Wardrobe(photos)
    os.makedirs(out, exist_ok=True)
    os.makedirs(work, exist_ok=True)
    for kind in ALL:
        if names and kind.name not in names:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        fighter = kind(human, wardrobe)
        meshes = build_model(fighter, work)
        rig = armature(fighter, meshes)
        info = bake(fighter, rig)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, f"{fighter.name}.blend"))
        export(fighter, out, info)


if __name__ == "__main__":
    main()
