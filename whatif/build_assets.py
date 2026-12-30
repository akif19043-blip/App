"""Rebuild assets/nico.blend and assets/bedroom.blend from the scripts in lib/."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + "/lib")
import toon as T, bpy
import bedroom, nico

os.makedirs(HERE + "/assets", exist_ok=True)
for name, make in (("nico", nico.build), ("bedroom", bedroom.build)):
    T.new_scene(); T.world("#7fd0f5"); T.sun(); make()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=f"{HERE}/assets/{name}.blend", compress=True)
    print("SAVED", name, len(bpy.context.scene.objects), "objects")
