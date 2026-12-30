"""The stage for the film: room, Zeki, coach and the props that move. Every shot starts from reset()."""
import math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path.insert(0, ROOT + "/lib")
import toon as T
import bpy, mathutils
import numpy as np
from mathutils import Matrix, Vector
import bedroom, coach, zeki as N

BED = Vector((1.72, .86, 0)); NIGHT = Vector((.82, 1.74, 0))
O = {}; base = {}


def setup(w, h, samples):
    s = T.new_scene(w, h, samples)
    col = bedroom.load(ROOT + "/assets/bedroom.blend"); O["zeki"] = N.load(ROOT + "/assets/zeki.blend"); O["sun"] = T.sun()
    O["coach"] = coach.build(); T.STYLE = "soft"
    by = lambda n: [o for o in col.objects if o.name.split(".")[0] == n]
    for o in [q for q in bpy.data.objects if q.parent and q.parent.name == "teddy"]: o.hide_render = True          # the coach takes his place
    def mk(n, loc):
        e = T.link(bpy.data.objects.new(n, None), col); e.location = loc; return e
    def box(p, *a, **k): o = T.box(*a, col=col, **k); o.parent = p; return o
    st = mk("nightstand", NIGHT)
    box(st, "ns", (.34, .34, .46), (0, 0, .27), "#d8945a"); box(st, "ns top", (.40, .40, .04), (0, 0, .52), "#c17c45"); box(st, "ns drawer", (.26, .03, .15), (0, -.17, .36), "#f0b67c", bevel=.012)
    k = T.mesh("ns knob", *T.ellipsoid((0, -.20, .36), (.02,) * 3), "#ffd166", col=col); k.parent = st
    bp = mk("bump", (0, 0, 0)); bp.parent = bpy.data.objects["bed"]                                                   # blanket over a sleeper
    box(bp, "bump blanket", (.98, 1.32, .46), (0, -.30, .665), "#4f7fd1", bevel=.20); box(bp, "bump fold", (1.0, .17, .47), (0, .30, .672), "#ffe08a", bevel=.075)
    for i in range(3):
        for j in range(3):
            q = T.polygon("bump star", T.star(5, .075, .48, .3 * i), (-.25 + i * .25, -.74 + j * .33, .900), "#ffe08a" if (i + j) % 2 else "#8fb4ee", rot=(-math.pi / 2, 0, 0), col=col, shade=True); q.parent = bp
    cube = mk("cube", (0, 0, 0)); box(cube, "cube box", (.17, .17, .17), (0, 0, 0), "#e4485d", bevel=.018)
    for r in ((0, 0, 0), (0, 0, math.pi / 2)):
        q = T.polygon("cube star", T.star(5, .055, .48), tuple(Matrix.Rotation(r[2], 3, "Z") @ Vector((0, -.087, 0))), "#ffd166", rot=r, col=col); q.parent = cube
    cr = mk("crack", (0, 0, 0)); rnd = np.random.RandomState(4)
    def burst(n, r, inner): return [((r if i % 2 == 0 else inner) * (1 + .28 * rnd.uniform(-1, 1)) * math.cos(math.pi * i / n), (r if i % 2 == 0 else inner) * (1 + .28 * rnd.uniform(-1, 1)) * math.sin(math.pi * i / n)) for i in range(2 * n)]
    for n, r, i, c, y in ((11, .31, .135, "#3f8f86", 0), (9, .20, .125, "#2c4f55", -.004)): q = T.polygon("crack hole", burst(n, r, i), (0, y, 0), c, col=col); q.parent = cr
    for i in range(12):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(.20, .36); q = T.mesh("chip", *T.ellipsoid((0, 0, 0), (.022, .018, .018), 6, 4), "#8fd0c4", smooth=False, col=col); q.parent = cr; q.location = (r * math.cos(a), -rnd.uniform(.05, .22), r * math.sin(a))
    O.update(desk=[bpy.data.objects[n] for n in ("desk", "computer", "lamp", "mug")] + by("desk book"), frame=by("window frame"), curtain=by("curtain"), tie=by("tie"),
             beam=by("sunbeam"), sky={c: by(n) for n, c in (("sky", "#1d2a5e"), ("sky low", "#33437f"), ("sun", "#5b68a0"), ("sun core", "#fbf4cf"), ("cloud", "#46558f"), ("hill", "#274a63"))})
    li = bpy.data.lights.new("night lamp", "POINT"); li.color = (1, .72, .42); li.shadow_soft_size = .12; O["lamp"] = T.link(bpy.data.objects.new("night lamp", li), col); O["lamp"].location = (-1.31, 1.50, 1.02)
    O["day"] = {o: o.data.materials[0] for l in O["sky"].values() for o in l}
    for o in col.objects: base[o] = (o.matrix_basis.copy(), o.hide_render)
    bpy.data.objects["backpack"].location.x = .36; base[bpy.data.objects["backpack"]] = (bpy.data.objects["backpack"].matrix_basis.copy(), False)
    c = bpy.data.objects["clock"]; c.location = NIGHT + Vector((0, -.02, .54)); c.scale = (1.35,) * 3; bpy.context.view_layer.update(); base[c] = (c.matrix_basis.copy(), False)
    pic = min((o for o in col.objects if o.name.split(".")[0] == "picture"), key=lambda o: o.location.x)           # clears the wall for the clock
    pic.location, pic.rotation_euler = (2.478, .45, 1.50), (0, .03, -math.pi / 2); bpy.context.view_layer.update(); base[pic] = (pic.matrix_basis.copy(), False)
    return s


def show(names, on=True):
    for n in names:
        for o in bpy.data.objects[n].children_recursive:
            if o.hide_render == on: o.hide_render = not on


def reset(night=False):
    for o, (m, h) in base.items():                                             # touch only what moved: much faster
        if o.matrix_basis != m: o.matrix_basis = m.copy()
        if o.hide_render != h: o.hide_render = h
    show(("bump", "cube", "crack"), False)
    if O["sun"].data.energy != (1.7 if night else 2.7): O["sun"].data.energy = 1.7 if night else 2.7
    if O.get("night") == night: return
    O["night"] = night; sun = O["sun"].data; sun.energy, sun.color = (1.7, (.58, .70, 1)) if night else (2.7, (1, .92, .80))
    T.world("#1d2a5e" if night else "#7fd0f5", .78 if night else 1.0, (.52, .62, 1.0) if night else (.88, .90, 1.0))
    O["lamp"].data.energy = 16 if night else 0
    for c, l in O["sky"].items():
        for o in l: o.data.materials[0] = T.mat(c, shade=False) if night else O["day"][o]
    for o in O["beam"]: o.hide_render = night; base[o] = (base[o][0], night)


def zeki(loc, turn=0, aim=None, curl=None, face="neutral", look=(0, 0), blink=0, talk=0, size=1.0, buff=1.0, lie=0, twist=None, thigh=1.0, arm=1.0, hair=1.0, yaw=0, squat=0.0, tall=1.0, knees=0.0):
    """size: how big he is. buff: 1 is today's muscle, lower is skinnier. thigh, arm: how far they stretch.
    hair: below 1 it is pressed flat. lie: on his back, yaw degrees round.
    squat: 0 stands, 1 deep, feet stay put. tall: squash and stretch. knees: -1 out, 1 together."""
    aim = dict(aim or {})
    if squat or knees:
        a = squat * math.radians(66); loc = Vector(loc) - Vector((0, 0, .625 * (1 - math.cos(a)) * size))
        for s, k in ((".L", 1), (".R", -1)):
            w = .32 * squat * k * (1 - .5 * abs(knees)) - .16 * knees * k
            aim.setdefault("thigh" + s, (w, -math.sin(a), -math.cos(a))); aim.setdefault("shin" + s, (-w, math.sin(a), -math.cos(a))); aim.setdefault("foot" + s, (.1 * k, -1, -.29))
    r = O["zeki"]; pb = r.pose.bones
    r.rotation_euler = (math.radians(-90), 0, math.radians(yaw)) if lie else (0, 0, math.radians(turn)); r.location, r.scale = loc, (size * tall ** -.5, size * tall ** -.5, size * tall)
    for b in pb: b.scale = (1, 1, 1); b.bone.inherit_scale = "NONE" if b.name.split(".")[0] in ("upper_arm", "forearm", "hand", "head", "shin", "foot") else "FULL"
    N.pose(r, aim=aim, curl=curl, twist=twist)
    for s in (".L", ".R"):
        for n in ("upper_arm", "forearm"): pb[n + s].scale = (buff, arm, buff)
        pb["thigh" + s].scale = (1, thigh, 1)
    pb["hair"].scale = (1 + .25 * (1 - hair), hair, 1 + .25 * (1 - hair))
    pb["chest"].scale = (.5 + .5 * buff, 1, .5 + .5 * buff)
    for o in r.children:                                                       # under the blanket the hood strings stay hidden
        if o.name.startswith("cord"): o.hide_render = bool(lie) if o.hide_render != bool(lie) else o.hide_render
    for o in r.children:                                                       # shut eyes: only the lash line is left, no white slivers
        if o.name.split(".")[0] in ("eye", "iris", "pupil", "glint", "glint2") and o.hide_render != (blink > .93): o.hide_render = blink > .93
    N.face(r, face, look=look, blink=blink, talk=talk); bpy.context.view_layer.update()
    return r


def hand(s): return O["zeki"].matrix_world @ O["zeki"].pose.bones["middle" + s].head


def move(objs, by):
    for o in objs: o.location = o.location + Vector(by)
def bear(**k): coach.act(O["coach"], **k)
def thing(n): return bpy.data.objects[n]
