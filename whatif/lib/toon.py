"""Cartoon look: flat two-tone shading, ink outlines, and small mesh helpers."""
import math
import bpy
import addon_utils
import numpy as np

INK = (0.022, 0.014, 0.035)
SHADE = (0.50, 0.44, 0.62)        # shadows are cooler and darker, never black
_mats = {}


def srgb(h):
    """'#rrggbb' to linear RGB."""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x < .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def mat(color, shade=True, glow=1.0):
    """Two-tone material: a flat shadow colour plus a hard-edged lit colour."""
    key = (color, shade, glow)
    m = _mats.get(key)
    try:
        if m and m.name: return m
    except ReferenceError:
        pass
    rgb = srgb(color)
    m = bpy.data.materials.new(f"toon {color}" + ("" if shade else " flat")); m.use_nodes = True
    m.diffuse_color = (*rgb, 1)
    nt = m.node_tree; nt.nodes.clear()
    out, em = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeEmission")
    if shade:
        em.inputs[0].default_value = (*[c * s for c, s in zip(rgb, SHADE)], 1)
        t, add = nt.nodes.new("ShaderNodeBsdfToon"), nt.nodes.new("ShaderNodeAddShader")
        t.component = "DIFFUSE"
        t.inputs["Color"].default_value = (*[c * (1 - s) for c, s in zip(rgb, SHADE)], 1)
        t.inputs["Size"].default_value, t.inputs["Smooth"].default_value = .90, .05
        nt.links.new(em.outputs[0], add.inputs[0]); nt.links.new(t.outputs[0], add.inputs[1])
        nt.links.new(add.outputs[0], out.inputs[0])
    else:
        em.inputs[0].default_value = (*rgb, 1); em.inputs[1].default_value = glow
        nt.links.new(em.outputs[0], out.inputs[0])
    _mats[key] = m
    return m


def ink():
    """Outline shell: only its inside faces are drawn, so it shows as a rim around the object."""
    m = bpy.data.materials.get("ink")
    if m: return m
    m = bpy.data.materials.new("ink"); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes.new, nt.links.new
    out, geo, mix = N("ShaderNodeOutputMaterial"), N("ShaderNodeNewGeometry"), N("ShaderNodeMixShader")
    em = N("ShaderNodeEmission"); em.inputs[0].default_value = (*INK, 1)
    L(geo.outputs["Backfacing"], mix.inputs[0]); L(N("ShaderNodeBsdfTransparent").outputs[0], mix.inputs[1])
    L(em.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
    return m


def light_patch(strength=.42):
    """Adds warm light on top of whatever is behind it: sunbeams on the floor."""
    m = bpy.data.materials.get("sunbeam")
    if m: return m
    m = bpy.data.materials.new("sunbeam"); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes.new, nt.links.new
    out, add, em = N("ShaderNodeOutputMaterial"), N("ShaderNodeAddShader"), N("ShaderNodeEmission")
    em.inputs[0].default_value, em.inputs[1].default_value = (1, .80, .42, 1), strength
    L(N("ShaderNodeBsdfTransparent").outputs[0], add.inputs[0]); L(em.outputs[0], add.inputs[1]); L(add.outputs[0], out.inputs[0])
    return m


def link(o, col=None):
    (col or bpy.context.scene.collection).objects.link(o)
    return o


def mesh(name, verts, faces, color, smooth=True, shade=True, line=.008, col=None, material=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    me.materials.append(material or mat(color, shade))
    me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
    me.update()
    o = link(bpy.data.objects.new(name, me), col)
    o["line"] = line
    return o


def outline(o, width=None):
    """Add the ink shell. Call after all other modifiers are on the object."""
    w = o.get("line", .008) if width is None else width
    if not w: return
    h = bpy.data.objects.new(o.name + " ink", o.data)
    for c in o.users_collection: c.objects.link(h)
    h.parent, h.matrix_parent_inverse, h.matrix_basis = o.parent, o.matrix_parent_inverse, o.matrix_basis
    for md in o.modifiers:
        n = h.modifiers.new(md.name, md.type)
        for p in md.bl_rna.properties:
            if not p.is_readonly:
                try: setattr(n, p.identifier, getattr(md, p.identifier))
                except Exception: pass
    for g in o.vertex_groups: 
        if g.name not in h.vertex_groups: h.vertex_groups.new(name=g.name)
    d = h.modifiers.new("ink", "DISPLACE"); d.strength, d.mid_level = w, 0
    for i in range(len(o.material_slots)):
        h.material_slots[i].link = "OBJECT"; h.material_slots[i].material = ink()
    h.visible_shadow = h.visible_diffuse = h.visible_glossy = False
    return h


def outline_all(col):
    for o in list(col.objects):
        if o.type == "MESH" and o.get("line") and not o.name.endswith(" ink"):
            outline(o)


# ---------- shapes ----------
def ellipsoid(c, r, nu=40, nv=24, warp=None):
    """Closed ellipsoid; warp(unit direction) may return a radius factor."""
    v = [(0, 0, 1)]
    for j in range(1, nv):
        a = math.pi * j / nv
        v += [(math.sin(a) * math.cos(2 * math.pi * i / nu), math.sin(a) * math.sin(2 * math.pi * i / nu), math.cos(a)) for i in range(nu)]
    v.append((0, 0, -1)); v = np.array(v)
    if warp: v = v * np.array([warp(d) for d in v])[:, None]
    v = v * np.array(r) + np.array(c)
    f = [(0, 1 + i, 1 + (i + 1) % nu) for i in range(nu)]
    for j in range(nv - 2):
        a, b = 1 + j * nu, 1 + (j + 1) * nu
        f += [(a + i, b + i, b + (i + 1) % nu, a + (i + 1) % nu) for i in range(nu)]
    a, e = 1 + (nv - 2) * nu, len(v) - 1
    f += [(a + i, e, a + (i + 1) % nu) for i in range(nu)]
    return v, f


def smooth_path(pts, n):
    """Catmull-Rom through the points (rows may hold position and radius together)."""
    p = np.array(pts, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for s in range(len(p) - 3):
        a, b, c, d = p[s:s + 4]
        for u in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out + [p[-2]])


def tube(pts, radii, seg=18, caps=True, flat=1.0):
    """Round tube along points with rounded ends. flat < 1 squeezes it."""
    p, r = np.array(pts, float), np.array(radii, float)
    if caps == "flat":                                # tiny rounded rim, for cuffs and hems
        d0 = (p[0] - p[1]) / np.linalg.norm(p[0] - p[1]); d1 = (p[-1] - p[-2]) / np.linalg.norm(p[-1] - p[-2])
        p = np.vstack([[p[0] + d0 * .006], [p[0] + d0 * .004], p, [p[-1] + d1 * .004], [p[-1] + d1 * .006]])
        r = np.concatenate([[r[0] * .6, r[0] * .96], r, [r[-1] * .96, r[-1] * .6]])
    elif caps:
        def cap(a, d, r0):
            k = [math.pi / 2 * i / 5 for i in range(1, 6)]
            return [a + d * r0 * math.sin(x) for x in k], [max(r0 * math.cos(x), 1e-4) for x in k]
        d0 = (p[0] - p[1]) / np.linalg.norm(p[0] - p[1]); d1 = (p[-1] - p[-2]) / np.linalg.norm(p[-1] - p[-2])
        a, ra = cap(p[0], d0, r[0]); b, rb = cap(p[-1], d1, r[-1])
        p, r = np.vstack([a[::-1], p, b]), np.concatenate([ra[::-1], r, rb])
    t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]
    up = np.array([0, 1, 0]) if abs(t[0][1]) < .9 else np.array([1, 0, 0])
    v = []
    for q, d, rr in zip(p, t, r):
        s = np.cross(d, up); s /= np.linalg.norm(s); up = np.cross(s, d)
        v += [q + rr * (math.cos(a) * s + flat * math.sin(a) * up) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
    n = len(p)
    f = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(n - 1) for i in range(seg)]
    f += [tuple(range(seg))[::-1], tuple((n - 1) * seg + i for i in range(seg))]
    return np.array(v), [q[::-1] for q in f]              # normals point outward


def lathe(profile, seg=40, sx=1, sy=1, c=(0, 0, 0)):
    """Spin (radius, z) pairs, listed bottom to top, around the vertical axis."""
    v = [(max(r, 1e-4) * sx * math.cos(a) + c[0], max(r, 1e-4) * sy * math.sin(a) + c[1], z + c[2])
         for r, z in profile for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
    n = len(profile)
    f = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(n - 1) for i in range(seg)]
    f += [tuple(range(seg))[::-1], tuple((n - 1) * seg + i for i in range(seg))]
    return np.array(v), f


def box(name, size, loc, color, bevel=.015, rot=(0, 0, 0), line=.008, col=None, shade=True):
    x, y, z = (s / 2 for s in size)
    v = [(i, j, k) for i in (-x, x) for j in (-y, y) for k in (-z, z)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh(name, v, f, color, smooth=False, line=line, col=col, shade=shade)
    o.location, o.rotation_euler = loc, rot
    if bevel:
        b = o.modifiers.new("bevel", "BEVEL"); b.width, b.segments = min(bevel, min(size) * .45), 3
    return o


def polygon(name, pts, loc, color, rot=(0, 0, 0), depth=0, line=0, col=None, shade=False):
    """Flat shape in the XZ plane facing -Y, or a slab when depth is given."""
    n = len(pts); v = [(x, 0, z) for x, z in pts]; f = [tuple(range(n))]
    if depth:
        v += [(x, depth, z) for x, z in pts]
        f += [tuple(range(n, 2 * n))[::-1]] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    o = mesh(name, v, f, color, smooth=False, shade=shade, line=line, col=col)
    if depth:
        import bmesh
        b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()
    if not shade and not line: o.visible_shadow = False              # flat decals never cast shadows
    o.location, o.rotation_euler = loc, rot
    return o


def star(n=5, r=1, inner=.45, turn=0):
    return [((r if i % 2 == 0 else r * inner) * math.sin(math.pi * i / n + turn), (r if i % 2 == 0 else r * inner) * math.cos(math.pi * i / n + turn)) for i in range(2 * n)]


def circle(r=1, n=36, rz=None):
    return [(r * math.cos(2 * math.pi * i / n), (rz or r) * math.sin(2 * math.pi * i / n)) for i in range(n)]


# ---------- scene ----------
def new_scene(w=1280, h=720, samples=16):
    bpy.ops.wm.read_factory_settings(use_empty=True); _mats.clear()
    setup(bpy.context.scene, w, h, samples)
    return bpy.context.scene


def setup(s, w, h, samples):
    addon_utils.enable("cycles", default_set=True)
    s.render.engine = "CYCLES"; c = s.cycles
    c.device, c.samples, c.use_adaptive_sampling, c.use_denoising = "CPU", samples, False, False
    c.max_bounces, c.transparent_max_bounces = 0, 24       # flat shading needs no bounced light
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.render.fps, s.render.use_persistent_data = 30, True
    s.render.image_settings.file_format = "PNG"
    s.view_settings.view_transform = "Standard"


def sun(rot=(math.radians(48), 0, math.radians(-32)), strength=5.7):         # 5.7 makes a lit surface show its exact colour
    li = bpy.data.lights.new("sun", "SUN"); li.energy, li.angle = strength, math.radians(.6)
    o = link(bpy.data.objects.new("sun", li)); o.rotation_euler = rot
    return o


def world(color):
    w = bpy.data.worlds.new("world"); bpy.context.scene.world = w; w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (*srgb(color), 1)
    v = w.cycles_visibility                                # a backdrop only: it must not light the scene
    v.diffuse = v.glossy = v.transmission = v.scatter = False


def camera(loc, target, lens=50):
    from mathutils import Vector
    o = bpy.context.scene.camera or link(bpy.data.objects.new("cam", bpy.data.cameras.new("cam")))
    o.data.lens, o.location = lens, loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = o
    return o


def render(path):
    import time
    t = time.time(); bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"RENDER {path.split('/')[-1]} {time.time() - t:.1f}s", flush=True)
