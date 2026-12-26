"""Kumaşı bedene döker: Blender'ın kumaş hesabı gerçek kırışık verir.

Hesap yalnızca model üretilirken çalışır. Oyunda kumaşın iri biçimi modele, ince kırışığı dokuya işlenmiştir.
"""
from types import SimpleNamespace

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

FRAMES = 26


def edges_of(mesh):
    edges = np.empty(len(mesh.edges) * 2, int)
    mesh.edges.foreach_get("vertices", edges)
    return edges.reshape(-1, 2)


def blurred(values, edges, times):
    """Komşuların ortalamasıyla yumuşatır."""
    count = np.bincount(edges.ravel(), minlength=len(values)).reshape(-1, 1)
    for _ in range(times):
        total = np.stack([np.bincount(edges[:, 0], values[edges[:, 1], k], len(values))
                          + np.bincount(edges[:, 1], values[edges[:, 0], k], len(values)) for k in range(values.shape[1])], axis=1)
        values = (values + total / np.maximum(count, 1)) / 2
    return values


def normals_of(points, triangles):
    a, b, c = (points[triangles[:, k]] for k in range(3))
    face = np.cross(b - a, c - a)
    out = np.stack([sum(np.bincount(triangles[:, k], face[:, axis], len(points)) for k in range(3)) for axis in range(3)], axis=1)
    return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-12)


def place(bm, name):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def drape(piece, body, wide=1.03, long=1.08, bend=0.3, edge=0.010, held=0.03, pinned=lambda q, edge: edge, shape=1.0,
          still=lambda q: np.zeros(len(q))):
    """Parçayı `body` üstüne döker; iri biçimini değiştirir, ince kırışıklarını döndürür.

    wide, long: kumaşın enine ve boyuna ne kadar bol kesildiği. Bolluk kırışığa döner.
    pinned: (yerler, kenarda mı) -> yerinde dikili olanlar; `held` metre öteye kadar tutar.
    shape: modelin biçimi dökülen kumaşa ne kadar uyar. still: ince kırışığın silineceği yerler (0-1).
    """
    count = len(piece.bm.verts)
    bm = piece.bm.copy()
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    while np.mean([e.calc_length() for e in bm.edges]) > edge:
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True)
    bm.verts.index_update()
    start = np.array([v.co for v in bm.verts])
    holds = pinned(start, np.array([v.is_boundary for v in bm.verts]))
    pinning = {v.index: 1 - far / held for v, far in piece.distances([v for v, h in zip(bm.verts, holds) if h]).items() if far < held}
    cloth, solid = place(bm, "cloth"), place(body.bm, "solid")
    bm.free()

    solid.modifiers.new("solid", "COLLISION")
    solid.collision.thickness_outer = 0.002
    solid.collision.cloth_friction = 8
    cloth.shape_key_add(name="Basis")
    cut = cloth.shape_key_add(name="cut")
    middle = start.mean(0)
    cut.data.foreach_set("co", (middle + (start - middle) * [wide, wide, long]).ravel())
    cut.value = 0
    pins = cloth.vertex_groups.new(name="pins")
    for v, amount in pinning.items():
        pins.add([v], amount, "REPLACE")
    modifier = cloth.modifiers.new("cloth", "CLOTH")
    modifier.point_cache.frame_end = FRAMES
    s, c = modifier.settings, modifier.collision_settings
    s.quality, s.mass, s.air_damping = 6, 0.25, 2
    s.tension_stiffness = s.compression_stiffness = 10
    s.shear_stiffness, s.bending_stiffness = 3, bend
    s.vertex_group_mass, s.rest_shape_key = pins.name, cut
    c.collision_quality, c.distance_min, c.use_self_collision = 3, 0.002, False
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, FRAMES
    for frame in range(1, FRAMES + 1):
        scene.frame_set(frame)
    done = bpy.data.meshes.new_from_object(cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    scene.frame_set(1)

    fine = np.empty(len(done.vertices) * 3)
    done.vertices.foreach_get("co", fine)
    fine = fine.reshape(-1, 3)
    done.calc_loop_triangles()
    triangles = np.empty(len(done.loop_triangles) * 3, int)
    done.loop_triangles.foreach_get("vertices", triangles)
    triangles = triangles.reshape(-1, 3)
    edges = edges_of(done)
    broad = blurred(fine, edges, round((0.016 / edge) ** 2 * 4))
    plain, calm = normals_of(broad, triangles), still(broad)[:, None]
    normals = normals_of(fine, triangles) * (1 - calm) + plain * calm
    # Kırışığın dibi eksi, tepesi artı (metre).
    depth = ((fine - broad) * plain).sum(1) * (1 - calm[:, 0])
    piece.points = start[:count] + (broad[:count] - start[:count]) * shape
    if shape < 1:
        fine = start + (fine - start) * shape
    for obj in (cloth, solid):
        bpy.data.objects.remove(obj)
    return SimpleNamespace(tree=BVHTree.FromPolygons(fine.tolist(), triangles.tolist()), points=fine, triangles=triangles, normals=normals, depth=depth)


def wrinkles(folds, points, normals, reach=0.03):
    """Verilen noktalarda kumaşın gerçek yönünü ve kırışık derinliğini okur."""
    found = [folds.tree.find_nearest(p, reach)[2] for p in points.tolist()]
    here = np.array([i is not None for i in found])
    corners = folds.triangles[[i or 0 for i in found]]
    a, b, c = (folds.points[corners[:, k]] for k in range(3))
    u, v, w = b - a, c - a, points - a
    uu, uv, vv, wu, wv = ((x * y).sum(1) for x, y in ((u, u), (u, v), (v, v), (w, u), (w, v)))
    below = np.maximum(uu * vv - uv * uv, 1e-18)
    s, t = np.clip((vv * wu - uv * wv) / below, 0, 1), np.clip((uu * wv - uv * wu) / below, 0, 1)
    share = np.stack([1 - s - t, s, t], axis=1)
    way = (folds.normals[corners] * share[..., None]).sum(1)
    way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-12
    here &= (way * normals).sum(1) > 0.35
    # Derin kıvrımın dik duvarı ışığı ayna gibi yansıtır; eğim yaklaşık 38 derecede durur, daha dik yer düzleşir.
    slope = np.clip((way * normals).sum(1), -1, 1)[:, None]
    flat = way - slope * normals
    steep = np.linalg.norm(flat, axis=1, keepdims=True)
    tilt = 0.66 * np.clip((slope - 0.35) / 0.44, 0, 1) ** 0.7
    way = np.where(slope < 0.79, np.sqrt(1 - (tilt * 0.93) ** 2) * normals + flat * tilt * 0.93 / np.maximum(steep, 1e-9), way)
    return np.where(here[:, None], way, normals), np.where(here, (folds.depth[corners] * share).sum(1), 0)
