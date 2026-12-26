"""Fotoğrafı olmayan dövüş yerlerini Blender Cycles ile çeker.

    python arena/render.py <fotoğraf klasörü> <çalışma klasörü> <gece|yanardag> [ölçek] [on|zemin]

Yüzeyler gerçek taş taramalarıdır; gökyüzü gerçek fotoğraftır. Çıktılar `build.py` içindir:
  ad_gorunum.png  kameranın gördüğü kesit
  ad_isik.exr     dövüşçülerin durduğu yerden 360° ışık
  ad_on.png       varsa önde duran yapılar, saydam; oyunda ayrı durur, kamera kayınca arkadakinin önünden geçer
  ad_on.json      bu yapıların uzaklığı ve resimdeki yeri

Blender'da kamera (0, 0, 1.6) noktasındadır ve +Y'ye bakar; dövüşçüler y = 5'tedir.
"""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector, noise
from PIL import Image

import temple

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


def mountain(root, at):
    """Uzakta tepesinden lav akan yanardağ."""
    rings, spokes, wide, tall = 110, 260, 74, 40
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


def river_material(fine):
    material = bpy.data.materials.new("lav")
    nodes, links = nodes_of(material)
    shader = nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.012, 0.01, 0.01, 1)
    shader.inputs["Roughness"].default_value = 0.8
    where = nodes.new("ShaderNodeNewGeometry")
    flow = nodes.new("ShaderNodeMapping")
    flow.inputs["Scale"].default_value = (0.35 * fine, 1.1 * fine, 1)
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


def carved(root, name, bright, tint, dullness=0.9):
    """`temple.py` yüzeylerinin taşı: aşınan kenar açık, oyuk koyu; pirinç kakma ve kor çatlak ayrı."""
    material = stone(root, name, "rock_05", 2.1, bright, tint, wall=True)
    nodes, links = nodes_of(material)
    shader = nodes["Principled BSDF"]

    def value(key):
        node = nodes.new("ShaderNodeAttribute")
        node.attribute_name = key
        return node.outputs["Fac"]

    def math_node(kind, *inputs):
        node = nodes.new("ShaderNodeMath")
        node.operation = kind
        for socket, given in zip(node.inputs, inputs):
            if isinstance(given, (int, float)):
                socket.default_value = given
            else:
                links.new(given, socket)
        return node.outputs[0]

    edge = value("kenar")
    lightness = math_node("MULTIPLY", value("ton"), math_node("MAXIMUM", 0.12, math_node("MULTIPLY_ADD", edge, 0.85, 1.0)))
    seen = shader.inputs["Base Color"].links[0].from_socket
    shade = nodes.new("ShaderNodeVectorMath")
    shade.operation = "SCALE"
    links.new(seen, shade.inputs[0])
    links.new(lightness, shade.inputs["Scale"])
    metal = nodes.new("ShaderNodeMix")
    metal.data_type = "RGBA"
    links.new(value("pirinc"), metal.inputs["Factor"])
    links.new(shade.outputs[0], metal.inputs[6])
    metal.inputs[7].default_value = (0.55, 0.30, 0.09, 1)
    links.new(metal.outputs[2], shader.inputs["Base Color"])
    links.new(value("pirinc"), shader.inputs["Metallic"])
    dull = shader.inputs["Roughness"].links[0].from_socket
    links.new(math_node("MULTIPLY_ADD", value("pirinc"), -0.25, math_node("MULTIPLY", dull, dullness)), shader.inputs["Roughness"])
    shader.inputs["Emission Color"].default_value = (1.0, 0.20, 0.02, 1)
    links.new(math_node("MULTIPLY", value("kor"), 5.0), shader.inputs["Emission Strength"])
    return material


def iron_material():
    material = bpy.data.materials.new("demir")
    nodes, links = nodes_of(material)
    shader = nodes["Principled BSDF"]
    shader.inputs["Metallic"].default_value, shader.inputs["Roughness"].default_value = 0.85, 0.5
    rust = nodes.new("ShaderNodeTexNoise")
    rust.inputs["Scale"].default_value, rust.inputs["Detail"].default_value = 14, 6
    dye = nodes.new("ShaderNodeValToRGB")
    dye.color_ramp.elements[0].position, dye.color_ramp.elements[0].color = 0.42, (0.075, 0.068, 0.066, 1)
    dye.color_ramp.elements[1].position, dye.color_ramp.elements[1].color = 0.66, (0.16, 0.062, 0.026, 1)
    links.new(rust.outputs["Fac"], dye.inputs["Fac"])
    links.new(dye.outputs["Color"], shader.inputs["Base Color"])
    return material


def shining(name, color, power):
    material = bpy.data.materials.new(name)
    nodes, links = nodes_of(material)
    shine = nodes.new("ShaderNodeEmission")
    shine.inputs["Color"].default_value, shine.inputs["Strength"].default_value = (*color, 1), power
    links.new(shine.outputs[0], nodes["Material Output"].inputs["Surface"])
    return material


def furnace():
    """Kapının ardındaki ateş: dipte sarı ve parlak, yukarıda koyu kızıl, dalgalı."""
    material = shining("icerisi", (1, 1, 1), 1)
    nodes, links = nodes_of(material)
    shine = nodes["Emission"]
    place, split, waves = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeTexNoise")
    waves.inputs["Scale"].default_value, waves.inputs["Detail"].default_value, waves.inputs["Distortion"].default_value = 1.6, 5, 1.2
    links.new(place.outputs["Position"], split.inputs[0])
    height = nodes.new("ShaderNodeMath")
    height.operation = "MULTIPLY_ADD"
    links.new(split.outputs["Z"], height.inputs[0])
    height.inputs[1].default_value = 0.15
    links.new(waves.outputs["Fac"], height.inputs[2])
    dye = nodes.new("ShaderNodeValToRGB")
    stops = dye.color_ramp.elements
    stops[0].position, stops[0].color = 0.56, (1.0, 0.42, 0.10, 1)
    stops[1].position, stops[1].color = 0.98, (0.16, 0.016, 0.005, 1)
    middle = stops.new(0.72)
    middle.color = (0.80, 0.15, 0.025, 1)
    links.new(height.outputs[0], dye.inputs["Fac"])
    links.new(dye.outputs["Color"], shine.inputs["Color"])
    shine.inputs["Strength"].default_value = 1.9
    return material


def panel(at, aim, size, power, color):
    """Yumuşak ışık veren levha; kamerada görünmez."""
    data = bpy.data.lights.new("levha", "AREA")
    data.shape, data.size, data.size_y = "RECTANGLE", *size
    data.energy, data.color = power, color
    obj = bpy.data.objects.new("levha", data)
    obj.location = at
    obj.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    obj.visible_camera = False
    bpy.context.scene.collection.objects.link(obj)


def volcano(root):
    """Yanardağın eteğinde eski bir dövüş alanı. Önde duran yapıları katman katman döndürür."""
    sky(os.path.join(root, "asset/backstops/the_sky_is_on_fire.jpg"), 60, 0.50, tint=(0.72, 0.60, 0.86), lift=0.07)
    basalt = lava_material(root)
    cliff = stone(root, "kaya", "rock_05", 3.2, 0.42, (1.0, 0.90, 0.86), wall=True)
    paving, masonry, iron = carved(root, "doseme", 0.50, (1.0, 0.93, 0.90), 1.3), carved(root, "oyma", 0.62, (1.0, 0.90, 0.83)), iron_material()
    land = ground(basalt, 0.07)
    for v in land.data.vertices:  # Döşemenin ve hendeğin altında kalsın.
        v.co.z -= 1.1 if v.co.y < 18 else 0.3
    mountain(root, (-46, 132))
    verts = [(x, y, temple.LAVA) for y in (12.0, 18.6) for x in (-45, 45)]
    mesh_object("hendek", verts, [(0, 1, 3, 2)], river_material(1.0))
    river = [(x, y + 3 * math.sin(x * 0.12), -0.1) for y in (34, 52) for x in range(-90, 91, 10)]
    n = len(river) // 2
    mesh_object("irmak", river, [(i, i + 1, i + 1 + n, i + n) for i in range(n - 1)], river_material(0.5))

    temple.floor(paving)
    temple.bridge(paving)
    for x, y, size, seed in ((21, 47, 3.6, 3), (-24, 60, 4.0, 8), (33, 66, 4.4, 5)):
        temple.tomb(masonry, x, y, size, seed)
    for i, (x, y, w, h) in enumerate([(-34, 40, 10, 11), (-19, 33, 4, 3.4), (15, 34, 4.5, 4.0), (38, 44, 13, 15), (52, 60, 18, 22), (-60, 58, 16, 18)]):
        rock(cliff, (x, y, -0.6), (w, w * 0.7, h), 31 + i, detail=6, flat=1)
    dice = random.Random(4)
    for i in range(26):  # Hendekten çıkan kaya uçları.
        size = dice.uniform(0.15, 0.55)
        x = dice.uniform(2.6, 16) * dice.choice((-1, 1))
        rock(cliff, (x, dice.uniform(13.6, 17.6), temple.LAVA), (size * 1.5, size, size * 0.8), 60 + i, detail=4)

    back = [*temple.steps(masonry), *temple.portal(masonry), temple.wall(masonry, -1), temple.wall(masonry, 1)]
    for x, y in temple.BOWLS:
        back += temple.bowl(masonry, iron, x, y, temple.TERRACE)
    s, top = temple.PORTAL_SCALE, temple.TERRACE
    glare = mesh_object("isikli", [(x, temple.PORTAL_AT + 2.6, z) for z in (top - 0.2, top + 3.2) for x in (-1.6, 1.6)], [(0, 1, 3, 2)], furnace())
    back.append(glare)
    near = []
    for i, (x, y, tall) in enumerate(temple.COLUMNS):
        near += temple.column(masonry, x, y, tall, 3.0 + i * 4)
    for spot in temple.HANGERS:
        near += temple.hanger(iron, *spot)
    near += temple.chain(iron, (-4.9, 11.2, 4.5), (-10.2, 12.0, 4.6), 1.15)
    near += temple.chain(iron, (4.9, 11.2, 4.5), (10.08, 11.95, 1.72), 0.35)

    lava = (1.0, 0.30, 0.06)
    panel((0, 15.2, -0.30), (0, 15.2, 5), (26, 3.0), 1500, lava)
    panel((0, temple.PORTAL_AT + 1.9, top + 1.2 * s), (0, 10, 0.4), (1.1, 2.0), 700, (1.0, 0.42, 0.13))
    for x, y in temple.BOWLS:
        glow((x, y, temple.TERRACE + 2.1), 0.22, 460, (1.0, 0.45, 0.15))
    panel((-9, -5, 9), (1, 13, 1.5), (5, 5), 2300, (1.0, 0.88, 0.80))
    panel((17, 7, 8), (-1, 14, 1.5), (4, 4), 2200, (0.50, 0.58, 1.0))
    # Ön taşlar uzakta, kendi ışığında çekilir; sahneye gölge düşürmez.
    lane = (0, -60, 0)
    brink = temple.rubble(masonry, lane)
    bits = random.Random(9)
    for i in range(34):
        size = bits.uniform(0.035, 0.10)
        brink.append(rock(cliff, (bits.uniform(-5.4, 5.4), lane[1] + bits.uniform(-0.3, 0.3), -0.02), (size * 1.4, size, size), 200 + i, detail=4))
    panel((0, lane[1] + 3.5, 1.6), (0, lane[1], 0.1), (11, 1.2), 2600, (1.0, 0.42, 0.15))
    panel((0, lane[1] - 5, 3), (0, lane[1], 0.1), (11, 2), 700, (0.62, 0.52, 0.80))
    return {"far": [(21.0, back), (11.6, near)], "brink": (lane, brink), "haze": True}


def show_lights():
    """Lambalar kamerada görünmez; ışık küresinde görünsünler diye parlayan top olurlar."""
    for lamp in [o for o in bpy.data.objects if o.type == "LIGHT" and o.data.type == "POINT"]:
        radius, material = lamp.data.shadow_soft_size, bpy.data.materials.new("top")
        nodes, links = nodes_of(material)
        shine = nodes.new("ShaderNodeEmission")
        shine.inputs["Color"].default_value = (*lamp.data.color, 1)
        shine.inputs["Strength"].default_value = lamp.data.energy / (4 * math.pi ** 2 * radius ** 2)
        links.new(shine.outputs[0], nodes["Material Output"].inputs["Surface"])
        bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=lamp.location)
        bpy.context.object.data.materials.append(material)
        bpy.data.objects.remove(lamp)


def camera_at(at):
    data = bpy.data.cameras.new("kamera")
    camera = bpy.data.objects.new("kamera", data)
    bpy.context.scene.collection.objects.link(camera)
    bpy.context.scene.camera = camera
    camera.location, camera.rotation_euler = at, (math.pi / 2, 0, 0)
    data.clip_start, data.clip_end = 0.05, 2000
    return data


def shoot(path, size, samples, clear=False):
    """Çeker ve düz ışık değerleriyle (EXR) yazar. `clear`: gökyüzü saydam kalır."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = samples, samples > 1
    scene.cycles.max_bounces = 4
    scene.cycles.sample_clamp_indirect = 4
    scene.render.film_transparent = clear
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "16"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def pixels(path):
    image = bpy.data.images.load(path, check_existing=False)
    w, h = image.size
    data = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(h, w, 4)[::-1]


def developed(rgb):
    """Düz ışığı, Blender'ın film eğrisiyle ekranda görünen renge çevirir."""
    h, w = rgb.shape[:2]
    image = bpy.data.images.new("film", w, h, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    data = np.ones((h, w, 4), dtype=np.float32)
    data[..., :3] = rgb
    image.pixels.foreach_set(data[::-1].ravel())
    settings = bpy.context.scene.render.image_settings
    settings.file_format, settings.color_mode, settings.color_depth = "PNG", "RGB", "8"
    path = os.path.join(bpy.app.tempdir, "film.png")
    image.save_render(path, scene=bpy.context.scene)
    bpy.data.images.remove(image)
    return np.asarray(Image.open(path).convert("RGB"))


def distances(path, size, clear):
    """Her noktanın kameraya uzaklığı. Bütün yüzeyler uzaklığını gösteren bir malzemeyle bir kez çekilir."""
    material = bpy.data.materials.new("uzaklik")
    nodes, links = nodes_of(material)
    shine, ray = nodes.new("ShaderNodeEmission"), nodes.new("ShaderNodeCameraData")
    links.new(ray.outputs["View Distance"], shine.inputs["Strength"])
    links.new(shine.outputs[0], nodes["Material Output"].inputs["Surface"])
    layer = bpy.context.view_layer
    layer.material_override = material
    background = bpy.context.scene.world.node_tree.nodes["Background"].inputs[1]
    kept, background.default_value = background.default_value, 0
    shoot(path, size, 1, clear)
    layer.material_override, background.default_value = None, kept
    far = pixels(path)[..., 0]
    return np.where(far < 0.01, 1e4, far)


def blurred(light, radius):
    h, w = light.shape[:2]
    fy, fx = np.meshgrid(np.fft.fftfreq(h), np.fft.rfftfreq(w), indexing="ij")
    soft = np.exp(-2 * (np.pi * radius) ** 2 * (fx ** 2 + fy ** 2))
    return np.stack([np.fft.irfft2(np.fft.rfft2(light[..., c]) * soft, s=(h, w)) for c in range(3)], axis=-1)


def bloom(rgb, amount=0.10):
    """Lavın ve ateşin çevresine taşan parıltı."""
    step = 4
    h, w = rgb.shape[0] // step * step, rgb.shape[1] // step * step
    small = rgb[:h, :w].reshape(h // step, step, w // step, step, 3).mean(axis=(1, 3))
    hot = np.minimum(np.maximum(small - 0.9, 0), 6)
    spread = sum(blurred(hot, rgb.shape[1] / step * part) for part in (0.004, 0.012, 0.035))
    up = np.asarray([np.asarray(Image.fromarray(spread[..., c].astype(np.float32)).resize((rgb.shape[1], rgb.shape[0]), Image.BICUBIC)) for c in range(3)])
    return rgb + amount * np.maximum(np.moveaxis(up, 0, -1), 0)


HAZE_NEAR, HAZE_FAR = np.array([0.20, 0.080, 0.058]), np.array([0.115, 0.070, 0.110])


def hazed(rgb, far, tilt):
    """Uzaklaştıkça artan sıcak pus; yere yakın yoğun, yukarıda seyrek. `tilt`: yukarı bakışın tanjantı."""
    height = np.clip(tilt * np.minimum(far, 120), 0, None)
    thick = 1 - np.exp(-np.maximum(far - 9, 0) / 62 * np.exp(-height / 26))
    thick = np.where(far > 9e3, 0.45 * thick, np.minimum(thick, 0.80))  # Gökyüzünün bulutları görünsün.
    color = HAZE_NEAR + (HAZE_FAR - HAZE_NEAR) * np.clip(tilt * 2.6, 0, 1)[..., None]
    return rgb + (color - rgb) * thick[..., None]


# Önde duran yapılar düz bir levhaya çekilir. Sınırlar bakışın tanjantıdır.
CARD_PIXELS, CARD_LOW, CARD_HIGH = 1500, -0.16, 0.42


BRINK_WIDE, BRINK_LOW, BRINK_HIGH = 5.4, -0.02, 0.34


def brink_strip(work, name, lane, objects, wide, samples):
    """Ön taşların uzun şeridi; netlik dövüşçülerde olduğu için bulanıktır."""
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.visible_camera = o in objects
    data = camera_at((lane[0], lane[1] - 6, (BRINK_LOW + BRINK_HIGH) / 2))
    data.type, data.sensor_fit, data.ortho_scale = "ORTHO", "HORIZONTAL", 2 * BRINK_WIDE
    size = (wide, round(wide * (BRINK_HIGH - BRINK_LOW) / (2 * BRINK_WIDE)))
    path = os.path.join(work, f"{name}_dip.exr")
    shoot(path, size, samples, True)
    seen = np.clip(pixels(path), 0, 40)  # Saydamlığı renge çarpılmış gelir; bulanıklık kenarda koyu iz bırakmaz.
    edge = 12
    padded = np.pad(seen, ((edge, edge), (edge, edge), (0, 0)), "edge")
    soft = wide / 1500
    rgb, alpha = blurred(padded[..., :3], soft), blurred(np.repeat(padded[..., 3:], 3, -1), soft)[..., 0]
    rgb, alpha = rgb[edge:-edge, edge:-edge], np.clip(alpha[edge:-edge, edge:-edge], 0, 1)
    rgb = developed(np.maximum(rgb, 0) / np.maximum(alpha, 1e-3)[..., None] * 0.4)  # Önde, gölgede.
    return np.dstack([rgb, (alpha * 255).round().astype(np.uint8)])


def cards(work, name, layers, brink, scale, samples):
    """Önde duran her katmanı saydam çeker; dolu yerlerini tek resimde alt alta toplar."""
    everything = [o for o in bpy.data.objects if o.type == "MESH"]
    data = camera_at((0, 0, 1.6))
    data.type, data.sensor_fit = "PERSP", "HORIZONTAL"
    per, side = CARD_PIXELS * scale, 1.0
    size = (round(2 * side * per), round((CARD_HIGH - CARD_LOW) * per))
    data.angle_x = 2 * math.atan(side)
    data.shift_y = (CARD_HIGH + CARD_LOW) / 2 / (2 * side)
    tilt = CARD_HIGH - (np.arange(size[1]) + 0.5) / per
    strips = []
    cover = {o for o in everything if o.name.startswith(("doseme", "kopru"))}  # Önündeki döşemenin örttüğü yer resme girmez.
    for index, (away, objects) in enumerate(layers):
        shown = set(objects)
        for o in everything:
            o.visible_camera = o in shown or o in cover
            o.is_holdout = o in cover
        shoot(os.path.join(work, f"{name}_on{index}.exr"), size, samples, True)
        far = distances(os.path.join(work, f"{name}_on{index}_uzak.exr"), size, True)
        picture = pixels(os.path.join(work, f"{name}_on{index}.exr"))
        alpha = np.clip(picture[..., 3], 0, 1)
        rgb = picture[..., :3] / np.maximum(alpha, 1e-3)[..., None]
        rgb = developed(hazed(rgb, np.where(far > 9e3, away, far), np.broadcast_to(tilt[:, None], far.shape)))
        # Saydam yerler komşusunun rengini alsın; kenarda koyu çizgi kalmasın.
        solid = alpha > 0.5
        for _ in range(6):
            grown = np.zeros((*solid.shape, 4), np.float32)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                grown[..., :3] += np.roll(rgb * solid[..., None], (dy, dx), (0, 1))
                grown[..., 3] += np.roll(solid, (dy, dx), (0, 1))
            edge = ~solid & (grown[..., 3] > 0)
            rgb = np.where(edge[..., None], grown[..., :3] / np.maximum(grown[..., 3:], 1), rgb).astype(np.uint8)
            solid = solid | edge
        columns = (alpha > 0.02).any(0)
        spans, start = [], None
        for x in range(len(columns) + 1):
            full = x < len(columns) and columns[max(0, x - 6):x + 7].any()
            if full and start is None:
                start = x
            elif not full and start is not None:
                spans.append((start, x))
                start = None
        for left, right in spans:
            rows = np.flatnonzero((alpha[:, left:right] > 0.02).any(1))
            top, bottom = max(0, rows[0] - 3), min(size[1], rows[-1] + 4)
            image = np.dstack([rgb[top:bottom, left:right], (alpha[top:bottom, left:right] * 255).round().astype(np.uint8)])
            place = {"far": away, "left": left / per - side, "right": right / per - side, "top": CARD_HIGH - top / per, "bottom": CARD_HIGH - bottom / per}
            strips.append((image, place))
    for o in cover:
        o.is_holdout = False
    wide = max(image.shape[1] for image, _ in strips)
    if brink:
        strips.append((brink_strip(work, name, *brink, wide, samples), {"left": -BRINK_WIDE, "right": BRINK_WIDE, "bottom": 0, "top": BRINK_HIGH - BRINK_LOW}))
    for o in everything:
        o.visible_camera = True
    # Raflara diz: genişten dara.
    strips.sort(key=lambda strip: -strip[0].shape[1])
    shelf = [0, 0, 0]  # x, y, rafın boyu
    spots = []
    for image, _ in strips:
        h, w = image.shape[:2]
        if shelf[0] + w > wide:
            shelf = [0, shelf[1] + shelf[2] + 4, 0]
        spots.append((shelf[0], shelf[1]))
        shelf = [shelf[0] + w + 4, shelf[1], max(shelf[2], h)]
    tall = shelf[1] + shelf[2]
    atlas = Image.new("RGBA", (wide, tall))
    for (image, place), (x, y) in zip(strips, spots):
        atlas.paste(Image.fromarray(image, "RGBA"), (x, y))
        h, w = image.shape[:2]
        place["uv"] = [x / wide, 1 - (y + h) / tall, (x + w) / wide, 1 - y / tall]
    atlas.save(os.path.join(work, f"{name}_on.png"))
    with open(os.path.join(work, f"{name}_on.json"), "w") as f:
        places = [{k: [round(n, 5) for n in v] if isinstance(v, list) else round(v, 5) for k, v in place.items()} for _, place in strips]
        json.dump({"front": [p for p in places if "far" in p], "brink": next((p for p in places if "far" not in p), None)}, f)


def main():
    root, work, name = sys.argv[1:4]
    scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
    os.makedirs(work, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = {"gece": night, "yanardag": volcano}[name](root) or {}
    samples = 32 if scale == 1 else 24
    part = sys.argv[5] if len(sys.argv) > 5 else ""  # `on`: yalnızca önde duran yapılar. `zemin`: yalnızca kalanı.
    if "far" in scene and part != "zemin":
        cards(work, name, scene["far"], scene.get("brink"), scale, samples)
    for _, objects in scene.get("far", []):
        for o in objects:
            o.visible_camera = False
    if part == "on":
        return
    data = camera_at((0, 0, 1.6))
    data.type, data.panorama_type = "PANO", "EQUIRECTANGULAR"
    data.longitude_min, data.longitude_max = -math.radians(SIDE), math.radians(SIDE)
    data.latitude_min, data.latitude_max = -math.radians(DOWN), math.radians(UP)
    size = (round(WIDTH * scale), round(HEIGHT * scale))
    shoot(os.path.join(work, f"{name}_gorunum.exr"), size, samples)
    rgb = pixels(os.path.join(work, f"{name}_gorunum.exr"))[..., :3]
    if scene.get("haze"):
        far = distances(os.path.join(work, f"{name}_uzak.exr"), size, False)
        tilt = np.tan(np.radians(UP - (np.arange(size[1]) + 0.5) * (UP + DOWN) / size[1]))
        # Bulutların sarısı mor havada yeşile döner; yeşili kırmızıyla mavinin altında tut.
        open_sky = far > 9e3
        rgb[..., 1] = np.where(open_sky, np.minimum(rgb[..., 1], 0.36 * rgb[..., 0] + 0.36 * rgb[..., 2]), rgb[..., 1])
        rgb = bloom(hazed(rgb, far, np.broadcast_to(tilt[:, None], far.shape)))
    Image.fromarray(developed(rgb)).save(os.path.join(work, f"{name}_gorunum.png"))

    for o in bpy.data.objects:
        o.visible_camera = True
    show_lights()
    data = camera_at((0, 5, 1.3))
    data.type, data.panorama_type = "PANO", "EQUIRECTANGULAR"
    shoot(os.path.join(work, f"{name}_isik.exr"), (512, 256), 64)


if __name__ == "__main__":
    main()
