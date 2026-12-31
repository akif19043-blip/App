"""core.py -- scene plumbing, cel-shading materials and numpy mesh helpers.

Everything is an emission shader: light, shadow, rim and fog are computed in the
material (shadows with the Raycast node), so Cycles needs no light bounces and a
handful of samples. That is what makes CPU-only rendering practical.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector

INK = '#14101f'

# sky_top, sky_low, light tint, shadow tint, fog colour, fog near/far/max, rim
LOOKS = {
    'gunduz':   dict(sky=('#2f86e8', '#bfe6ff'), light='#ffffff', shade='#8b87c9', fog='#bfe0ff', fog_rng=(25, 160, .75), rim='#ffffff', sun=(-.55, -.62, .75), disc='#fffbe0'),
    'gunbatimi':dict(sky=('#3b2a78', '#ff9a4d'), light='#ffe0b8', shade='#6a4a9a', fog='#ff9d66', fog_rng=(14, 120, .85), rim='#ffc46b', sun=(-.8, -.45, .5), disc='#fff0b0'),
    'gece':     dict(sky=('#070a24', '#2b3a80'), light='#a9b8f5', shade='#2f3670', fog='#28347a', fog_rng=(10, 110, .85), rim='#8fd0ff', sun=(.6, -.55, .7), disc='#eef4ff', stars=1),
    'uzay':     dict(sky=('#03040f', '#0c1030'), light='#dfe6ff', shade='#3b3a78', fog='#0c1030', fog_rng=(40, 400, .5), rim='#7fc4ff', sun=(-.6, -.6, .65), disc='#ffffff', stars=1),
    'mor':      dict(sky=('#1b0f4a', '#e86aa8'), light='#ffe3f4', shade='#5b3d9e', fog='#c45fae', fog_rng=(12, 130, .85), rim='#ffb0e6', sun=(-.7, -.5, .6), disc='#ffe6f7', stars=1),
    'zehir':    dict(sky=('#04282b', '#4fd6a0'), light='#e8fff0', shade='#1f5f6b', fog='#35a58c', fog_rng=(10, 100, .85), rim='#a8ffd8', sun=(.65, -.5, .65), disc='#e6ffe6'),
    'alarm':    dict(sky=('#1a0308', '#5a0b16'), light='#ffc9b8', shade='#5c1b3a', fog='#5a0b16', fog_rng=(8, 70, .7), rim='#ff5a4a', sun=(-.5, -.6, .75), disc='#ff8a70'),
    'soguk':    dict(sky=('#5f7fae', '#dfeaf5'), light='#f4f8ff', shade='#7f8fc4', fog='#dfe9f5', fog_rng=(8, 80, .9), rim='#ffffff', sun=(.5, -.65, .7), disc='#ffffff'),
    'ic':       dict(sky=('#2a2f4e', '#3a4066'), light='#fff3e0', shade='#7470ae', fog='#3a4066', fog_rng=(20, 120, .5), rim='#ffe9c4', sun=(-.5, -.62, .8), disc='#ffffff'),
}
LOOK = {}


def lin(c, a=None):
    """'#rrggbb' or an sRGB triple -> linear rgb(a)."""
    if isinstance(c, str):
        c = c.lstrip('#')
        c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    out = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c[:3]]
    return tuple(out) if a is None else (*out, a)


def reset(look, size, samples, overrides=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import addon_utils
    addon_utils.enable('cycles')
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    cy = sc.cycles
    cy.device = 'CPU'
    cy.samples = samples
    cy.use_adaptive_sampling = False
    cy.use_denoising = False
    cy.max_bounces = 0
    cy.transparent_max_bounces = 10
    cy.pixel_filter_type = 'BLACKMAN_HARRIS'
    sc.render.use_persistent_data = True
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.image_settings.compression = 5
    sc.view_settings.view_transform = 'Standard'
    LOOK.clear()
    LOOK.update(LOOKS[look])
    LOOK.update(overrides or {})
    LOOK['L'] = Vector(LOOK['sun']).normalized()
    _MATS.clear()
    _world()
    return sc


class G:
    """Tiny node-graph helper."""
    def __init__(self, tree):
        self.t = tree
        tree.nodes.clear()

    def n(self, kind, **props):
        node = self.t.nodes.new('ShaderNode' + kind)
        for k, v in props.items():
            setattr(node, k, v)
        return node

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif v is not None:
            sock.default_value = (*v, 1) if sock.type == 'RGBA' and len(v) == 3 else v

    def math(self, op, a, b=None, clamp=False):
        m = self.n('Math', operation=op, use_clamp=clamp)
        self.put(m.inputs[0], a)
        if b is not None:
            self.put(m.inputs[1], b)
        return m.outputs[0]

    def vec(self, op, a, b=None, c=None):
        m = self.n('VectorMath', operation=op)
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.put(m.inputs[i], v)
        return m.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH', 'DISTANCE') else m.outputs[0]

    def step(self, v, lo, hi, a=0.0, b=1.0):
        r = self.n('MapRange')
        for i, x in enumerate((v, lo, hi, a, b)):
            self.put(r.inputs[i], x)
        return r.outputs[0]

    def mix(self, f, a, b, blend='MIX'):
        m = self.n('Mix', data_type='RGBA', blend_type=blend)
        self.put(m.inputs[0], f)
        for i, c in ((6, a), (7, b)):
            self.put(m.inputs[i], (*c, 1) if isinstance(c, tuple) and len(c) == 3 else c)
        return m.outputs[2]


def _world():
    w = bpy.data.worlds.new('W')
    bpy.context.scene.world = w
    w.use_nodes = True
    g = G(w.node_tree)
    co = g.n('TexCoord').outputs['Generated']
    sep = g.n('SeparateXYZ')
    g.put(sep.inputs[0], co)
    top, low = LOOK['sky']
    col = g.mix(g.step(sep.outputs[2], -.02, .55), lin(low), lin(top))
    if LOOK.get('stars'):
        v = g.n('TexVoronoi', feature='F1')
        g.put(v.inputs['Vector'], co)
        v.inputs['Scale'].default_value = 90
        size = g.n('Separate' + 'Color')
        g.put(size.inputs[0], v.outputs['Color'])
        r = g.math('MULTIPLY', size.outputs[0], .13)
        s = g.math('LESS_THAN', v.outputs['Distance'], r)
        s = g.math('MULTIPLY', s, g.step(sep.outputs[2], -.05, .25))
        s = g.math('MULTIPLY', s, g.math('GREATER_THAN', size.outputs[1], .55))
        col = g.mix(s, col, (1., 1., 1.))
    if LOOK.get('disc_dir'):
        d = g.vec('DOT_PRODUCT', co, Vector(LOOK['disc_dir']).normalized())
        r = LOOK.get('disc_size', .035)
        col = g.mix(g.step(d, 1 - r * 14, 1 - r * .3, 0, .55), col, lin(LOOK['disc']))
        col = g.mix(g.step(d, 1 - r * .31, 1 - r * .3), col, lin(LOOK['disc']))
    bg = g.n('Background')
    g.put(bg.inputs[0], col)
    out = g.n('OutputWorld')
    g.t.links.new(bg.outputs[0], out.inputs[0])


_MATS = {}


def toon(color, rim=.0, gloss=.0, glow=.0, alpha=1.0, shadow=True, face=None,
         windows=None, stripes=None, noise=None, fog=True, light=None, wrap=0.0, soft=0.0):
    """Two-tone cel material.

    glow     1 = ignores lighting (screens, energy, lamps); >1 feeds the bloom
    face     (image, radius): decal projected on the front of a head
    windows  dict(on, off, sx, sz, ratio): procedural window grid for buildings
    stripes  (colour2, axis, period, duty): painted bands in object space
    soft     0..1 lightens the shadow tone
    wrap     pushes the light/shadow edge round the back (faces stay readable)
    noise    (colour2, scale, threshold): flat blotches, for grass/rock/ground
    """
    key = None
    if face is None:
        key = repr((color, rim, gloss, glow, alpha, shadow, windows, stripes, noise, fog, light, wrap, soft))
        if key in _MATS:
            return _MATS[key]
    m = bpy.data.materials.new('toon')
    m.use_nodes = True
    g = G(m.node_tree)
    geo = g.n('NewGeometry')
    N, P = geo.outputs['Normal'], geo.outputs['Position']
    base = lin(color)
    obj = g.n('TexCoord').outputs['Object']
    lit_extra = face_f = None
    if noise:
        c2, scale, thr = noise
        t = g.n('TexNoise')
        g.put(t.inputs['Vector'], P)
        t.inputs['Scale'].default_value = scale
        t.inputs['Detail'].default_value = 1.5
        base = g.mix(g.step(t.outputs[0], thr, thr + .015), base, lin(c2))
    if stripes:
        c2, axis, period, duty = stripes
        s = g.n('SeparateXYZ')
        g.put(s.inputs[0], obj)
        f = g.math('FLOORED_MODULO', s.outputs[axis], period)
        base = g.mix(g.math('LESS_THAN', f, period * duty), base, lin(c2))
    if windows:
        w = dict(on='#ffd98a', off='#26305c', sx=1.6, sz=1.9, ratio=.4)
        w.update(windows)
        s, sn = g.n('SeparateXYZ'), g.n('SeparateXYZ')
        g.put(s.inputs[0], obj)
        g.put(sn.inputs[0], N)
        horiz = g.mix(g.math('GREATER_THAN', g.math('ABSOLUTE', sn.outputs[0]), .5),
                      s.outputs[0], s.outputs[1])
        cell = []
        inside = g.math('LESS_THAN', g.math('ABSOLUTE', sn.outputs[2]), .5)
        for v, per, duty in ((horiz, w['sx'], .58), (s.outputs[2], w['sz'], .6)):
            q = g.math('DIVIDE', v, per)
            cell.append(g.math('FLOOR', q))
            fr = g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', q), .5))
            inside = g.math('MULTIPLY', inside, g.math('LESS_THAN', fr, duty / 2))
        comb = g.n('CombineXYZ')
        g.put(comb.inputs[0], cell[0])
        g.put(comb.inputs[1], cell[1])
        oi = g.n('ObjectInfo')
        g.put(comb.inputs[2], oi.outputs['Random'])
        wn = g.n('TexWhiteNoise', noise_dimensions='3D')
        g.put(wn.inputs['Vector'], comb.outputs[0])
        on = g.math('MULTIPLY', inside, g.math('LESS_THAN', wn.outputs['Value'], w['ratio']))
        base = g.mix(inside, base, lin(w['off']))
        base = g.mix(on, base, lin(w['on']))
        lit_extra = on
    if face:
        img, r = face
        s = g.n('SeparateXYZ')
        g.put(s.inputs[0], obj)
        uv = g.n('CombineXYZ')
        g.put(uv.inputs[0], g.step(s.outputs[0], -r, r))
        g.put(uv.inputs[1], g.step(s.outputs[2], -r, r))
        t = g.n('TexImage', extension='CLIP', interpolation='Linear')
        t.image = img
        t.name = 'FACE'
        g.put(t.inputs[0], uv.outputs[0])
        front = g.math('LESS_THAN', s.outputs[1], 0.0)
        face_f = g.math('MULTIPLY', t.outputs['Alpha'], front)
        base = g.mix(face_f, base, t.outputs['Color'])

    # lit surfaces stay below white so that only glowing things reach the bloom
    tint_l, tint_s = tuple(.87 * x for x in lin(light or LOOK['light'])), lin(LOOK['shade'])
    if soft:
        tint_s = tuple(lerp(a, b, soft) for a, b in zip(tint_s, tint_l))
    if glow:
        col = base
    else:
        L = LOOK['L']
        lit = g.step(g.vec('DOT_PRODUCT', N, tuple(L)), .02 - wrap, .06 - wrap)
        if shadow:
            rc = g.n('Raycast')
            g.put(rc.inputs['Position'], g.vec('MULTIPLY_ADD', N, (.055,) * 3, P))
            rc.inputs['Direction'].default_value = L
            rc.inputs['Length'].default_value = 60
            lit = g.math('SUBTRACT', lit, rc.outputs['Is Hit'], clamp=True)
        shade = g.mix(1.0, base, tint_s, 'MULTIPLY')
        shade = g.mix(.16, shade, tint_s)
        col = g.mix(lit, shade, g.mix(1.0, base, tint_l, 'MULTIPLY'))
        if gloss:
            h = (L + Vector((0, -1, .25))).normalized()
            s = g.step(g.vec('DOT_PRODUCT', N, tuple(h)), 1 - .06 * gloss, 1 - .06 * gloss + .01, 0, .4)
            if face_f is not None:             # never let the shine wash out the eyes
                s = g.math('MULTIPLY', s, g.math('SUBTRACT', 1.0, face_f))
            col = g.mix(g.math('MULTIPLY', s, lit), col, (1., 1., 1.))
        if rim:
            back = Vector((-L.x, .55, .35)).normalized()
            f = g.math('SUBTRACT', 1.0, g.math('ABSOLUTE', g.vec('DOT_PRODUCT', N, geo.outputs['Incoming'])))
            f = g.math('MULTIPLY', g.step(f, .62, .68), g.step(g.vec('DOT_PRODUCT', N, tuple(back)), .15, .2))
            col = g.mix(g.math('MULTIPLY', f, rim), col, lin(LOOK['rim']))
        if lit_extra is not None:
            col = g.mix(lit_extra, col, base)
    if fog and not glow:
        near, far, mx = LOOK['fog_rng']
        d = g.n('CameraData').outputs['View Distance']
        f = g.step(d, near, far, 0, mx)
        col = g.mix(f, col, lin(LOOK['fog']))
    em = g.n('Emission')
    g.put(em.inputs[0], col)
    em.inputs[1].default_value = glow if glow else 1.0
    sh = em.outputs[0]
    if alpha < 1:
        tr, mx = g.n('BsdfTransparent'), g.n('MixShader')
        mx.inputs[0].default_value = alpha
        g.t.links.new(tr.outputs[0], mx.inputs[1])
        g.t.links.new(sh, mx.inputs[2])
        sh = mx.outputs[0]
    out = g.n('OutputMaterial')
    g.t.links.new(sh, out.inputs[0])
    if key:
        _MATS[key] = m
    return m


def ink(color=INK):
    key = 'ink' + color
    if key in _MATS:
        return _MATS[key]
    m = bpy.data.materials.new('ink')
    m.use_nodes = True
    g = G(m.node_tree)
    geo, em, tr, mx = g.n('NewGeometry'), g.n('Emission'), g.n('BsdfTransparent'), g.n('MixShader')
    near, far, top = LOOK['fog_rng']
    f = g.step(g.n('CameraData').outputs['View Distance'], near, far, 0, top)
    g.put(em.inputs[0], g.mix(f, lin(color), lin(LOOK['fog'])))
    ln = g.t.links.new
    ln(geo.outputs['Backfacing'], mx.inputs[0])
    ln(em.outputs[0], mx.inputs[1])
    ln(tr.outputs[0], mx.inputs[2])
    out = g.n('OutputMaterial')
    ln(mx.outputs[0], out.inputs[0])
    _MATS[key] = m
    return m


# ---------------------------------------------------------------- geometry

def obj(name, verts, faces, mat, line=0.0, smooth=True, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    if line:
        outline(o, line)
    return o


def outline(o, w):
    o.data.materials.append(ink())
    s = o.modifiers.new('ink', 'SOLIDIFY')
    s.thickness, s.offset = w, 1
    s.use_flip_normals, s.use_rim = True, False
    s.material_offset = len(o.data.materials) - 1
    o['line'] = w


def move(o, verts):
    o.data.vertices.foreach_set('co', np.asarray(verts, 'f').ravel())
    o.data.update()


def box(size, loc, mat, line=0.0, rot=(0, 0, 0), taper=1.0):
    """Box standing on loc (origin at the centre of its base)."""
    x, y, z = size[0] / 2, size[1] / 2, size[2]
    k = taper
    v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0),
         (-x * k, -y * k, z), (x * k, -y * k, z), (x * k, y * k, z), (-x * k, y * k, z)]
    f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return obj('box', v, f, mat, line, False, loc, rot)


def ball_geo(seg=32, ring=20):
    v = [(0, 0, 1)]
    for i in range(1, ring):
        a = math.pi * i / ring
        v += [(math.sin(a) * math.cos(2 * math.pi * j / seg), math.sin(a) * math.sin(2 * math.pi * j / seg), math.cos(a))
              for j in range(seg)]
    v.append((0, 0, -1))
    f = [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)]
    for i in range(ring - 2):
        a, b = 1 + i * seg, 1 + (i + 1) * seg
        f += [(a + j, b + j, b + (j + 1) % seg, a + (j + 1) % seg) for j in range(seg)]
    a, e = 1 + (ring - 2) * seg, len(v) - 1
    f += [(a + j, e, a + (j + 1) % seg) for j in range(seg)]
    return np.array(v, float), f


def ball(r, loc, mat, line=0.0, seg=32, ring=20, rot=(0, 0, 0)):
    v, f = ball_geo(seg, ring)
    r = (r, r, r) if np.isscalar(r) else r
    return obj('ball', v * np.array(r), f, mat, line, True, loc, rot)


def rock(r, loc, mat, seed=0, line=0.0, squash=.8, facets=True):
    rnd = np.random.RandomState(seed)
    v, f = ball_geo(9, 6)
    v = v * (1 + rnd.uniform(-.24, .24, (len(v), 1))) * r * np.array([1, 1, squash])
    return obj('rock', v, f, mat, line, not facets, loc, (0, 0, rnd.uniform(0, 6)))


def cyl(r, h, loc, mat, line=0.0, seg=24, r2=None, rot=(0, 0, 0), smooth=True):
    r2 = r if r2 is None else r2
    a = [2 * math.pi * i / seg for i in range(seg)]
    v = [(r * math.cos(t), r * math.sin(t), 0) for t in a] + [(r2 * math.cos(t), r2 * math.sin(t), h) for t in a]
    f = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
    f += [tuple(reversed(range(seg))), tuple(range(seg, 2 * seg))]
    o = obj('cyl', v, f, mat, line, smooth, loc, rot)
    if smooth:
        for p in list(o.data.polygons)[-2:]:
            p.use_smooth = False
        o.data.polygons[-1].use_smooth = False
    return o


def plane(size, loc, mat, rot=(0, 0, 0)):
    x, y = size[0] / 2, size[1] / 2
    return obj('plane', [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)], [(0, 1, 2, 3)], mat, 0, False, loc, rot)


def ring(r, w, loc, mat, seg=48, rot=(0, 0, 0)):
    v, f = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for q in (r - w / 2, r + w / 2):
            v.append((q * math.cos(a), q * math.sin(a), 0))
        j = (i + 1) % seg
        f.append((2 * i, 2 * i + 1, 2 * j + 1, 2 * j))
    return obj('ring', v, f, mat, 0, False, loc, rot)


def loft_faces(rings, seg):
    f = []
    for i in range(rings - 1):
        a, b = i * seg, (i + 1) * seg
        f += [(a + j, a + (j + 1) % seg, b + (j + 1) % seg, b + j) for j in range(seg)]
    f.append(tuple(reversed(range(seg))))
    f.append(tuple(range((rings - 1) * seg, rings * seg)))
    return f


def loft(pts, radii, side, seg=16, cap=(True, True)):
    """Tube through pts. radii (K,) or (K,2) = (along `side`, across). Rounded caps."""
    p = np.asarray(pts, float)
    r = np.asarray(radii, float)
    if r.ndim == 1:
        r = np.stack([r, r], 1)
    d = np.gradient(p, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
    P, R, D = list(p), list(r), list(d)
    for end, on in ((0, cap[0]), (-1, cap[1])):
        if not on:
            continue
        sgn = -1 if end == 0 else 1
        extra = []
        for a in (.45, .8, .97):
            h = a
            extra.append((p[end] + sgn * d[end] * r[end].min() * h, r[end] * math.sqrt(1 - h * h), d[end]))
        if end == 0:
            for e in extra:
                P.insert(0, e[0]); R.insert(0, e[1]); D.insert(0, e[2])
        else:
            for e in extra:
                P.append(e[0]); R.append(e[1]); D.append(e[2])
    P, R, D = np.array(P), np.array(R), np.array(D)
    s = np.asarray(side, float)
    out = []
    ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    c, sn = np.cos(ang)[:, None], np.sin(ang)[:, None]
    for q, rr, dd in zip(P, R, D):
        x = s - dd * s.dot(dd)
        n = np.linalg.norm(x)
        x = x / n if n > 1e-4 else np.array([1., 0, 0])
        s = x                                   # carry the frame along: no twisting
        y = np.cross(dd, x)
        out.append(q + x * rr[0] * c + y * rr[1] * sn)
    return np.concatenate(out)


def bez(a, b, c, n):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c


def ease(x):
    x = min(1., max(0., x))
    return x * x * (3 - 2 * x)


def lerp(a, b, t):
    return a + (b - a) * t
