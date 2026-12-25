"""Fotoğrafı olmayan dövüş yerlerini Blender Cycles ile çeker.

    python arena/render.py <fotoğraf klasörü> <çalışma klasörü> <gece|yanardag> [ölçek]

Yüzeyler gerçek taş taramalarıdır; gökyüzü gerçek fotoğraftır. Çıktılar `build.py` içindir:
  ad_gorunum.png  kameranın gördüğü kesit
  ad_isik.exr     dövüşçülerin durduğu yerden 360° ışık

Blender'da kamera (0, 0, 1.6) noktasındadır ve +Y'ye bakar; dövüşçüler y = 5'tedir.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector, noise

SIDE, UP, DOWN = 72, 48, 68
WIDTH, HEIGHT = 3276, 2639


def nodes_of(material):
    material.use_nodes = True
    return material.node_tree.nodes, material.node_tree.links


def scan(root, name, kind):
    folder = os.path.join(root, "asset", f"{name}_2k_jpg")
    file = next(f for f in os.listdir(folder) if f.lower().startswith(f"{name}_{kind}_".lower()))
    image = bpy.data.images.load(os.path.join(folder, file), check_existing=True)
    if kind != "diff":
        image.colorspace_settings.name = "Non-Color"
    return image


def stone(root, name, scan_name, size, bright=1.0, tint=(1, 1, 1), wall=False):
    """Taranmış taş. `size`: bir karonun kaç metre olduğu. Tekrarı belli olmasın diye iki boyda karışır."""
    material = bpy.data.materials.new(name)
    nodes, links = nodes_of(material)
    shader = nodes["Principled BSDF"]
    where = nodes.new("ShaderNodeNewGeometry")

    def layer(kind, scale, turn):
        place = nodes.new("ShaderNodeMapping")
        place.inputs["Scale"].default_value = (1 / scale,) * 3
        place.inputs["Rotation"].default_value = (0, 0, turn)
        links.new(where.outputs["Position"], place.inputs["Vector"])
        photo = nodes.new("ShaderNodeTexImage")
        photo.image = scan(root, scan_name, kind)
        if wall:
            photo.projection, photo.projection_blend = "BOX", 0.35
        links.new(place.outputs["Vector"], photo.inputs["Vector"])
        return photo.outputs["Color"]

    patches = nodes.new("ShaderNodeTexNoise")
    patches.inputs["Scale"].default_value = 0.35
    patches.inputs["Detail"].default_value = 5
    links.new(where.outputs["Position"], patches.inputs["Vector"])
    edge = nodes.new("ShaderNodeMapRange")
    edge.inputs["From Min"].default_value, edge.inputs["From Max"].default_value = 0.46, 0.56
    links.new(patches.outputs["Fac"], edge.inputs["Value"])

    def blend(kind):
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        links.new(edge.outputs["Result"], mix.inputs["Factor"])
        links.new(layer(kind, size, 0.3), mix.inputs[6])
        links.new(layer(kind, size * 1.7, 1.4), mix.inputs[7])
        return mix.outputs[2]

    color = nodes.new("ShaderNodeMix")
    color.data_type, color.blend_type = "RGBA", "MULTIPLY"
    color.inputs["Factor"].default_value = 1
    color.inputs[7].default_value = (*[t * bright for t in tint], 1)
    links.new(blend("diff"), color.inputs[6])
    links.new(color.outputs[2], shader.inputs["Base Color"])
    links.new(blend("rough"), shader.inputs["Roughness"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.05
    bump.inputs["Strength"].default_value = 0.8
    links.new(blend("disp" if scan_name != "sandstone_cracks" else "AO"), bump.inputs["Height"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return material


def mesh_object(name, verts, faces, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def ground(material, rough=0.05):
    """Yakında düz, uzakta engebeli zemin. Sıralar uzaklaştıkça açılır."""
    rows, columns = 150, 130
    verts = []
    for r in range(rows):
        far = 0.3 * (420 ** (r / (rows - 1)))
        for c in range(columns):
            angle = math.radians(-100 + 200 * c / (columns - 1))
            x, y = far * math.sin(angle), far * math.cos(angle) - 0.2
            lift = noise.fractal(Vector((x * 0.7, y * 0.7, 3)), 1, 2, 4) * rough
            hills = noise.fractal(Vector((x * 0.05, y * 0.05, 9)), 1, 2, 4) * 1.2 * min(1, max(0, (far - 14) / 25))
            verts.append((x, y, lift * min(1, 0.35 + max(0, far - 7) / 8) + hills))
    faces = [(r * columns + c, r * columns + c + 1, (r + 1) * columns + c + 1, (r + 1) * columns + c) for r in range(rows - 1) for c in range(columns - 1)]
    return mesh_object("zemin", verts, faces, material)


def rock(material, at, size, seed, detail=5, flat=0.8):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1)
    obj = bpy.context.object
    shift = Vector((seed * 7.3, seed * 1.9, seed * 4.1))
    for v in obj.data.vertices:
        p = v.co.copy()
        crags = noise.ridged_multi_fractal(p * 0.9 + shift, 0.9, 2.1, 6, 1.0, 2.0)
        blocks = noise.cell(p * 2.3 + shift)
        v.co = p * (0.62 + 0.22 * crags + 0.10 * blocks)
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.materials.append(material)
    obj.location = at
    obj.scale = (size[0], size[1], size[2] * flat)
    obj.rotation_euler = (0, 0, seed)
    return obj


def glow(at, radius, power, color):
    data = bpy.data.lights.new("isik", "POINT")
    data.energy, data.color, data.shadow_soft_size = power, color, radius
    obj = bpy.data.objects.new("isik", data)
    obj.location = at
    bpy.context.scene.collection.objects.link(obj)


def sky(path, azimuth, power, squeeze=1.0, tint=(1, 1, 1), lift=0.0):
    """Gökyüzü fotoğrafı. `squeeze` yukarıdaki yıldızları ufka yaklaştırır; kamera yukarıyı az görür.
    `lift` fotoğrafı aşağı kaydırır; ufuktaki binalar yerin altında kalır."""
    world = bpy.data.worlds.new("gok")
    bpy.context.scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    way = nodes.new("ShaderNodeTexCoord")
    turn = nodes.new("ShaderNodeMapping")
    # Blender'da fotoğrafın ortası -X yönüdür... döndürerek +Y'ye getirilir.
    turn.inputs["Rotation"].default_value = (0, 0, math.radians(-90 - azimuth))
    turn.inputs["Scale"].default_value = (1, 1, squeeze)
    turn.inputs["Location"].default_value = (0, 0, lift)
    photo = nodes.new("ShaderNodeTexEnvironment")
    photo.image = bpy.data.images.load(path)
    dye = nodes.new("ShaderNodeMix")
    dye.data_type, dye.blend_type = "RGBA", "MULTIPLY"
    dye.inputs["Factor"].default_value = 1
    dye.inputs[7].default_value = (*tint, 1)
    links.new(way.outputs["Generated"], turn.inputs["Vector"])
    links.new(turn.outputs["Vector"], photo.inputs["Vector"])
    links.new(photo.outputs["Color"], dye.inputs[6])
    links.new(dye.outputs[2], nodes["Background"].inputs[0])
    nodes["Background"].inputs[1].default_value = power


def scatter(material, count, near, far, small, big, seed):
    """Dövüş alanının dışına serpilmiş taşlar."""
    dice = random.Random(seed)
    for i in range(count):
        for _ in range(50):
            distance, angle = dice.uniform(near, far), math.radians(dice.uniform(-68, 68))
            x, y = distance * math.sin(angle), distance * math.cos(angle)
            if y > 8.6 or abs(x) > 7.5:
                break
        size = dice.uniform(small, big) * (0.5 + distance / far)
        rock(material, (x, y, size * 0.12), (size, size * dice.uniform(0.7, 1.2), size * dice.uniform(0.6, 1)), i + seed, detail=4)


def night(root):
    sky(os.path.join(root, "asset/backstops/dikhololo_night_edit.jpg"), -62, 1.35, squeeze=1.9)
    sand = stone(root, "zemin", "sandstone_cracks", 3.4, 0.75, (1.0, 0.86, 0.74))
    cliff = stone(root, "kaya", "rock_05", 2.6, 0.9, (1.0, 0.80, 0.64), wall=True)
    ground(sand)
    scatter(cliff, 46, 9, 30, 0.25, 0.9, 3)
    for i, (x, y, w, h) in enumerate([(-15, 21, 7, 7.5), (-24, 31, 10, 11), (17, 24, 6.5, 6.2), (28, 34, 12, 10), (-7, 46, 9, 5), (9, 52, 11, 5.5)]):
        rock(cliff, (x, y, 0), (w, w * 0.7, h), 11 + i, detail=6, flat=1)
    fire = (1.0, 0.42, 0.13)
    # Bu ikisi oyundaki mangalların ışığıdır; mangalları `src/render/braziers.ts` koyar.
    for x in (-3.9, 3.9):
        glow((x, 7.9, 1.55), 0.16, 420, fire)
    glow((-2.5, -2.6, 1.6), 0.4, 520, fire)
    glow((10, 19, 1.0), 0.4, 500, fire)
    glow((-10, 16, 0.8), 0.4, 380, fire)


def lava_material(root):
    """Soğumuş siyah taş; çatlaklarından kor görünür."""
    material = stone(root, "bazalt", "rock_05", 2.4, 0.22, (0.95, 0.92, 0.95))
    nodes, links = nodes_of(material)
    shader = nodes["Principled BSDF"]
    where = nodes.new("ShaderNodeNewGeometry")
    bend = nodes.new("ShaderNodeTexNoise")
    bend.inputs["Scale"].default_value, bend.inputs["Detail"].default_value = 0.9, 6
    push = nodes.new("ShaderNodeVectorMath")
    push.operation = "MULTIPLY_ADD"
    push.inputs[1].default_value = (0.9, 0.9, 0)
    links.new(where.outputs["Position"], bend.inputs["Vector"])
    links.new(bend.outputs["Color"], push.inputs[0])
    links.new(where.outputs["Position"], push.inputs[2])
    cells = nodes.new("ShaderNodeTexVoronoi")
    cells.feature = "DISTANCE_TO_EDGE"
    cells.voronoi_dimensions = "2D"
    cells.inputs["Scale"].default_value = 0.42
    links.new(push.outputs[0], cells.inputs["Vector"])
    # Çatlaklar her yerde aynı kalınlıkta ve parlaklıkta olmasın.
    some = nodes.new("ShaderNodeTexNoise")
    some.inputs["Scale"].default_value, some.inputs["Detail"].default_value = 0.23, 3
    links.new(where.outputs["Position"], some.inputs["Vector"])
    width = nodes.new("ShaderNodeMapRange")
    width.inputs["From Min"].default_value, width.inputs["From Max"].default_value = 0.42, 0.72
    width.inputs["To Min"].default_value, width.inputs["To Max"].default_value = 0.0004, 0.055
    links.new(some.outputs["Fac"], width.inputs["Value"])
    ratio = nodes.new("ShaderNodeMath")
    ratio.operation = "DIVIDE"
    links.new(cells.outputs["Distance"], ratio.inputs[0])
    links.new(width.outputs["Result"], ratio.inputs[1])
    heat = nodes.new("ShaderNodeValToRGB")
    ramp = heat.color_ramp
    ramp.elements[0].position, ramp.elements[0].color = 0, (1.0, 0.30, 0.03, 1)
    ramp.elements[1].position, ramp.elements[1].color = 1, (0, 0, 0, 1)
    middle = ramp.elements.new(0.45)
    middle.color = (0.75, 0.07, 0.005, 1)
    links.new(ratio.outputs[0], heat.inputs["Fac"])
    links.new(heat.outputs["Color"], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = 1.5
    return material


def mountain(root):
    """Uzakta tepesinden lav akan yanardağ."""
    rings, spokes, wide, tall, at = 110, 260, 74, 40, (-14, 128)
    verts, heat = [], []
    for r in range(rings):
        part = r / (rings - 1)
        for s in range(spokes):
            angle = 2 * math.pi * s / spokes
            rough = noise.fractal(Vector((math.cos(angle) * 2.2, math.sin(angle) * 2.2, part * 3)), 0.8, 2.1, 6)
            reach = 6 + (wide - 6) * part
            height = tall * (1 - part) ** 1.7 + rough * 4.5 * min(1, part * 5 + 0.15)
            verts.append((at[0] + reach * math.cos(angle), at[1] + reach * math.sin(angle), height))
            # Aşağı indikçe kıvrılıp incelen lav yolları.
            bend = angle * 3.2 + 0.5 * noise.noise(Vector((part * 7, angle * 2, 1)))
            vein = abs(noise.noise(Vector((math.cos(bend / 3.2) * 5, math.sin(bend / 3.2) * 5, part * 1.1 + 4))))
            heat.append(max(0.0, 1 - vein / (0.055 * (1 - part) + 0.006)) * max(0.0, 1 - part * 1.5) + (1.0 if r == 0 else 0))
    faces = [(r * spokes + s, r * spokes + (s + 1) % spokes, (r + 1) * spokes + (s + 1) % spokes, (r + 1) * spokes + s) for r in range(rings - 1) for s in range(spokes)]
    material = stone(root, "dag", "rock_05", 14, 0.30, (0.95, 0.85, 0.82), wall=True)
    nodes, links = nodes_of(material)
    hot = nodes.new("ShaderNodeAttribute")
    hot.attribute_name = "lav"
    dye = nodes.new("ShaderNodeValToRGB")
    dye.color_ramp.elements[0].color = (0, 0, 0, 1)
    dye.color_ramp.elements[1].color = (1.0, 0.26, 0.03, 1)
    links.new(hot.outputs["Fac"], dye.inputs["Fac"])
    links.new(dye.outputs["Color"], nodes["Principled BSDF"].inputs["Emission Color"])
    nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2.4
    obj = mesh_object("dag", verts, faces, material)
    obj.data.attributes.new("lav", "FLOAT", "POINT").data.foreach_set("value", heat)
    glow((at[0], at[1] - 8, tall + 9), 5, 45000, (1.0, 0.32, 0.10))


def river_material():
    material = bpy.data.materials.new("lav")
    nodes, links = nodes_of(material)
    shader = nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.012, 0.01, 0.01, 1)
    shader.inputs["Roughness"].default_value = 0.8
    where = nodes.new("ShaderNodeNewGeometry")
    flow = nodes.new("ShaderNodeMapping")
    flow.inputs["Scale"].default_value = (0.35, 1.1, 1)
    crust = nodes.new("ShaderNodeTexNoise")
    crust.inputs["Scale"].default_value, crust.inputs["Detail"].default_value, crust.inputs["Distortion"].default_value = 0.7, 9, 1.6
    links.new(where.outputs["Position"], flow.inputs["Vector"])
    links.new(flow.outputs["Vector"], crust.inputs["Vector"])
    heat = nodes.new("ShaderNodeValToRGB")
    ramp = heat.color_ramp
    ramp.elements[0].position, ramp.elements[0].color = 0.44, (0, 0, 0, 1)
    ramp.elements[1].position, ramp.elements[1].color = 0.70, (1.0, 0.36, 0.05, 1)
    middle = ramp.elements.new(0.53)
    middle.color = (0.9, 0.10, 0.006, 1)
    links.new(crust.outputs["Fac"], heat.inputs["Fac"])
    links.new(heat.outputs["Color"], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = 2.2
    return material


def volcano(root):
    sky(os.path.join(root, "asset/backstops/the_sky_is_on_fire.jpg"), 60, 0.42, tint=(1.0, 0.46, 0.36), lift=0.07)
    basalt = lava_material(root)
    cliff = stone(root, "kaya", "rock_05", 3.2, 0.30, (1.0, 0.90, 0.86), wall=True)
    ground(basalt, 0.07)
    mountain(root)
    edge = [(-60, 12.6), (-30, 13.6), (-12, 12.4), (0, 13.4), (12, 12.2), (30, 14.0), (60, 13.0)]
    verts = [(x, y, 0.16) for x, y in edge] + [(x, y + 7.5 + 2 * math.sin(x), 0.16) for x, y in edge]
    n = len(edge)
    mesh_object("irmak", verts, [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)], river_material())
    scatter(cliff, 60, 9, 13, 0.25, 0.8, 5)
    for i, (x, y, w, h) in enumerate([(-17, 27, 8, 9), (-30, 36, 13, 16), (14, 30, 8, 8.5), (30, 38, 14, 15), (-14, 15, 2.6, 2.6), (13, 16.5, 2.4, 3.2)]):
        rock(cliff, (x, y, -0.3), (w, w * 0.7, h), 31 + i, detail=6, flat=1)
    glow((-3.0, -2.6, 2.6), 0.8, 900, (1.0, 0.55, 0.32))
    glow((3.5, -1.0, 3.0), 0.8, 420, (0.85, 0.60, 0.62))


def show_lights():
    """Lambalar kamerada görünmez; ışık küresinde görünsünler diye parlayan top olurlar."""
    for lamp in [o for o in bpy.data.objects if o.type == "LIGHT"]:
        radius, material = lamp.data.shadow_soft_size, bpy.data.materials.new("top")
        nodes, links = nodes_of(material)
        shine = nodes.new("ShaderNodeEmission")
        shine.inputs["Color"].default_value = (*lamp.data.color, 1)
        shine.inputs["Strength"].default_value = lamp.data.energy / (4 * math.pi ** 2 * radius ** 2)
        links.new(shine.outputs[0], nodes["Material Output"].inputs["Surface"])
        bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=lamp.location)
        bpy.context.object.data.materials.append(material)
        bpy.data.objects.remove(lamp)


def shoot(path, at, size, samples, crop, form):
    scene = bpy.context.scene
    data = bpy.data.cameras.new("kamera")
    camera = bpy.data.objects.new("kamera", data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.location, camera.rotation_euler = at, (math.pi / 2, 0, 0)
    data.type, data.panorama_type = "PANO", "EQUIRECTANGULAR"
    data.clip_start, data.clip_end = 0.05, 2000
    if crop:
        data.longitude_min, data.longitude_max = -math.radians(SIDE), math.radians(SIDE)
        data.latitude_min, data.latitude_max = -math.radians(DOWN), math.radians(UP)
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = samples, True
    scene.cycles.max_bounces = 4
    scene.cycles.sample_clamp_indirect = 4
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.file_format = form
    scene.render.image_settings.color_depth = "8" if form == "PNG" else "16"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    root, work, name = sys.argv[1:4]
    scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
    os.makedirs(work, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    {"gece": night, "yanardag": volcano}[name](root)
    samples = 32 if scale == 1 else 24
    shoot(os.path.join(work, f"{name}_gorunum.png"), (0, 0, 1.6), (round(WIDTH * scale), round(HEIGHT * scale)), samples, True, "PNG")
    show_lights()
    shoot(os.path.join(work, f"{name}_isik.exr"), (0, 5, 1.3), (512, 256), 64, False, "OPEN_EXR")


if __name__ == "__main__":
    main()
