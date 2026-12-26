"""İskeleti kurar, hareketleri işler ve GLB olarak yazar."""
import json
import os

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

from motion import FPS, Solver, clips, mirrored, sample
from slim import slim


def armature(fighter, meshes):
    data = bpy.data.armatures.new("Armature")
    obj = bpy.data.objects.new("Armature", data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (head, tail, _) in fighter.joints.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = Vector(head), Vector(tail)
    for name, (_, _, parent) in fighter.joints.items():
        if parent:
            data.edit_bones[name].parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for mesh in meshes:
        mesh.parent = obj
        mesh.modifiers.new("Armature", "ARMATURE").object = obj
    return obj


def bake(fighter, rig):
    bpy.context.scene.render.fps = FPS
    solver = Solver(fighter)
    rest = {b.name: b.matrix_local.to_3x3() for b in rig.data.bones}
    order = [b.name for b in rig.data.bones if ":Sway" not in b.name]
    order.sort(key=lambda n: len(rig.data.bones[n].parent_recursive))
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
    rig.animation_data_create()
    info = {}
    for clip, (keys, meta) in clips(fighter.name).items():
        action = bpy.data.actions.new(clip)
        rig.animation_data.action = action
        solver.missed = 0
        frames = sample(keys)
        turned = meta.get("mirror", len(frames))
        frames[turned:] = [mirrored(p) for p in frames[turned:]]
        last = {}
        hands = np.round([p["open"] for p in frames], 2)
        if hands.any():
            meta["open"] = hands.T.tolist()
        raised = np.round([p["fingers"][0] for p in frames], 2)
        if raised.any():
            meta["fingers"] = raised.tolist()
        for frame, p in enumerate(frames):
            turns, places = solver.solve(p)
            world = {n: Matrix(turns[n.split(":")[1]].tolist()) @ rest[n] for n in order}
            for name in order:
                bone = rig.pose.bones[name]
                parent = bone.parent
                if parent:
                    base = world[parent.name] @ (rest[parent.name].inverted() @ rest[name])
                else:
                    base = rest[name]
                q = (base.inverted() @ world[name]).to_quaternion()
                if name in last and last[name].dot(q) < 0:
                    q = Quaternion((-q.w, -q.x, -q.y, -q.z))
                last[name] = q
                bone.rotation_quaternion = q
                bone.keyframe_insert("rotation_quaternion", frame=frame)
                if not parent:
                    offset = Vector(places["Hips"].tolist()) - rig.data.bones[name].head_local
                    bone.location = rest[name].inverted() @ offset
                    bone.keyframe_insert("location", frame=frame)
        track = rig.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 0, action)
        track.mute = True
        rig.animation_data.action = None
        info[clip] = {"frames": len(frames) - 1, **meta}
        if solver.missed > 0.03:
            print(f"  {clip}: hedefe {solver.missed * 100:.0f} cm yetişmiyor")
    return info


def export(fighter, folder, info):
    path = os.path.join(folder, f"{fighter.name}.glb")
    for track in bpy.data.objects["Armature"].animation_data.nla_tracks:
        track.mute = False
    # Pürüz görüntüsünün mavisi metal değil, kıyafet renginin payıdır. Metal girişine bağlanmazsa dışa
    # aktarıcı kırmızı ve maviyi siler. Nerenin metal olduğunu oyun kendisi bulur (`src/render/outfits.ts`).
    tree = bpy.data.materials[f"{fighter.name}_body"].node_tree
    split = next(n for n in tree.nodes if n.type == "SEPARATE_COLOR")
    tree.links.new(split.outputs["Blue"], tree.nodes["Principled BSDF"].inputs["Metallic"])
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_animation_mode="NLA_TRACKS",
        export_force_sampling=True, export_optimize_animation_size=True, export_image_format="WEBP",
        export_image_quality=82, export_yup=True, export_skins=True, export_def_bones=False,
        export_tangents=False, export_attributes=True, export_vertex_color="NONE", export_influence_nb=4, export_morph_animation=False)
    slim(path)
    with open(os.path.join(folder, f"{fighter.name}.json"), "w") as f:
        # Kısa kalsın diye her hareket bir satır.
        f.write("{\n" + ",\n".join(f'  "{clip}": {json.dumps(about)}' for clip, about in info.items()) + "\n}")
        f.write("\n")
    print(fighter.name, f"{os.path.getsize(path) / 1e6:.2f} MB")
