"""Seçim ekranındaki yüz resimlerini çeker.

    python portraits.py <build.py'nin çalışma klasörü> <çıktı> [ad...]
"""
import math
import os
import sys

import bpy
from mathutils import Vector
from PIL import Image

SIZE = (400, 400)
# Arkadan vuran ışığın rengi: dövüşçünün gücü.
RIM = {
    "kor": (1.0, 0.32, 0.08), "poyraz": (0.25, 1.0, 0.72), "derya": (0.15, 0.55, 1.0),
    "toprak": (1.0, 0.62, 0.25), "simsek": (1.0, 0.85, 0.2), "ayaz": (0.55, 0.85, 1.0),
}


def lamp(at, target, size, power, color):
    data = bpy.data.lights.new("lamp", "AREA")
    data.size, data.energy, data.color = size, power, color
    obj = bpy.data.objects.new("lamp", data)
    obj.location = at
    obj.rotation_euler = (target - at).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)


def shoot(work, out, name):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(work, f"{name}.blend"))
    scene = bpy.context.scene
    rig = bpy.data.objects["Armature"]
    for track in rig.animation_data.nla_tracks:
        track.mute = track.name != "idle"
    scene.frame_set(10)
    rig.update_tag()  # Yoksa baş, dinlenme pozundaki yerinde okunur ve resim kayar.
    bpy.context.view_layer.update()
    bone = rig.pose.bones["mixamorig:Head"]
    # Yüzün ortası: baş kemiğinin biraz yukarısı ve önü.
    face = rig.matrix_world @ (bone.head + (bone.tail - bone.head).normalized() * 0.085)
    aim = face + Vector((0.0, -0.05, -0.035))

    world = bpy.data.worlds.new("studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.30, 0.31, 0.34, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    scene.world = world
    lamp(aim + Vector((-0.9, -1.3, 0.8)), aim, 0.7, 26, (1.0, 0.95, 0.88))
    lamp(aim + Vector((0.9, 0.9, 0.5)), aim, 0.5, 60, RIM[name])
    lamp(aim + Vector((-1.0, 0.9, 0.3)), aim, 0.5, 34, RIM[name])

    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = 85
    turn = -0.42
    camera.location = aim + Vector((math.sin(turn), -math.cos(turn), 0.05)) * 1.02
    camera.rotation_euler = (aim - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 72
    scene.cycles.use_denoising = True
    scene.cycles.transparent_max_bounces = 16
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.view_settings.view_transform = "Standard"
    png = os.path.join(work, f"{name}_portrait.png")
    scene.render.filepath = png
    bpy.ops.render.render(write_still=True)
    Image.open(png).save(os.path.join(out, f"{name}.webp"), quality=82, method=6)


if __name__ == "__main__":
    work, out, *names = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    for name in names or RIM:
        shoot(work, out, name)
