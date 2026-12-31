"""New things for the second half: the list, the button, the floor crack, faces for the bear, and the house seen from outside."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "video"))
from anim import *
import anim

G = Vector((100, 0, 0)); FOOT = .30                       # the garden is far away from the room; the house rests on stones this high
rect = lambda w, h, x=0, z=0: [(x - w / 2, z - h / 2), (x + w / 2, z - h / 2), (x + w / 2, z + h / 2), (x - w / 2, z + h / 2)]
ROW, TOP = .185, -.125


def build():
    col = bpy.data.collections.new("Second"); bpy.context.scene.collection.children.link(col); T.STYLE = "ink"
    def mk(n, p=None, loc=(0, 0, 0)):
        e = T.link(bpy.data.objects.new(n, None), col); e.location = loc; e.parent = p; return e
    def flat(p, n, pts, c, y=0, **k): o = T.polygon(n, pts, (0, y, 0), c, col=col, **k); o.parent = p; return o
    def solid(p, n, vf, c, **k): o = T.mesh(n, vf[0], vf[1], c, col=col, **k); o.parent = p; return o
    def box(p, n, s, l, c, **k): o = T.box(n, s, l, c, col=col, **k); o.parent = p; return o
    # ----- the list: hangs down from z = 0 -----
    li = mk("list"); pg = mk("page", li); o = flat(pg, "paper", rect(.36, 1, 0, -.5), "#efe4cc", depth=.004, line=.006)
    ro = mk("roll", li); solid(ro, "roll body", T.tube([(-.18, 0, 0), (.18, 0, 0)], [.022] * 2, 18), "#f1e2bd", line=.006)
    for i in range(4):
        r = mk(f"row{i}", li, (0, -.003, TOP - i * ROW)); flat(r, "tick box", rect(.066, .066, -.105, 0), "#4a3a4e"); flat(r, "tick box in", rect(.050, .050, -.105, 0), "#ffffff", -.001)
        ic = lambda pts, c, y: flat(r, "icon", pts, c, -.001 * y)
        if i == 0: ic(rect(.125, .125, .055, 0), "#2a1a24", 1); ic(rect(.110, .110, .055, 0), "#e4485d", 2); ic([(x + .055, z) for x, z in T.star(5, .043, .48)], "#ffd166", 3)
        if i == 1:
            for x, w, z, h in ((.055, .200, .048, .034), (-.030, .028, -.012, .110), (.115, .072, -.012, .110)): ic(rect(w, h, x, z), "#2a1a24", 1)
            for x, w, z, h in ((.055, .186, .048, .020), (-.030, .015, -.005, .106), (.115, .058, -.005, .106)): ic(rect(w, h, x, z), "#d9975a", 2)
            for z in (.018, -.020): ic(rect(.030, .008, .115, z), "#ffd166", 3)
        if i == 2:
            for a, b, x, z in ((.205, .050, .055, -.012), (.022, .125, -.043, .005), (.022, .085, .153, -.018)): ic(rect(a, b, x, z), "#2a1a24", 1)
            ic(rect(.010, .113, -.043, .005), "#d9975a", 2); ic(rect(.010, .073, .153, -.018), "#d9975a", 2); ic(rect(.180, .036, .055, -.012), "#d9975a", 2)
            ic(rect(.130, .052, .083, .025), "#2a1a24", 1); ic(rect(.118, .040, .083, .025), "#4f7fd1", 3); ic(rect(.052, .036, -.008, .028), "#2a1a24", 1); ic(rect(.042, .026, -.008, .028), "#ffffff", 3)
        if i == 3:
            ic(rect(.128, .092, .055, -.026), "#2a1a24", 1); ic([(-.032, .012), (.142, .012), (.055, .090)], "#2a1a24", 1); ic(rect(.114, .080, .055, -.026), "#fff1d0", 2); ic([(-.010, .021), (.120, .021), (.055, .078)], "#e4485d", 3)
            ic(rect(.028, .050, .055, -.041), "#b87440", 3); [ic(rect(.022, .022, .055 + k * .035, -.020), "#ffc93c", 3) for k in (-1, 1)]
        t = mk(f"tick{i}", r, (-.105, -.006, 0)); flat(t, "tick", [(-.034, .004), (-.012, -.030), (.046, .044), (.034, .054), (-.012, -.008), (-.024, .014)], "#1f9d55")
    nx = mk("next", li, (0, -.003, TOP)); flat(nx, "tick box", rect(.066, .066, -.105, 0), "#4a3a4e"); flat(nx, "tick box in", rect(.050, .050, -.105, 0), "#ffffff", -.001)      # the new list: his whistle
    for g, c, y in ((1.0, "#2a1a24", -.001), (.84, "#ffc93c", -.002)): o = flat(nx, "icon", [(.040 + x, -.012 + z) for x, z in T.circle(.050 * g, 30)], c, y); o = flat(nx, "icon", rect(.105 * g, .040 * g - .002, .085, .018), c, y - .0004)
    flat(nx, "icon", [(.040 + x, -.012 + z) for x, z in T.circle(.017, 20)], "#2a1a24", -.004)
    c = mk("ring", bpy.data.objects["row3"], (.060, -.008, .008))                                       # red pen round the house, drawn bit by bit
    for i in range(90):
        a, b = 2.1 - i * .078, 2.1 - (i + 1) * .078; q = lambda a, r: ((r + .0025 * (2.1 - a)) * math.cos(a), .86 * (r + .0025 * (2.1 - a)) * math.sin(a))
        flat(c, f"pen{i:02d}", [q(a, .098), q(a, .107), q(b - .01, .107), q(b - .01, .098)][::-1], "#e4263c")
    # ----- the button -----
    b = mk("button"); solid(b, "button rim", T.lathe([(.030, -.006), (.036, -.004), (.036, .004), (.030, .007), (.025, .004), (.001, .004)], 36), "#e4485d", line=.004)
    for x in (-.0085, .0085):
        for y in (-.0085, .0085): solid(b, "button hole", T.ellipsoid((x, y, .0045), (.0042, .0042, .0015), 12, 6), "#3a1420", line=0)
    bd = O["coach"]["body"]; hd = O["coach"]["head"]
    bb = mk("worn button", bd, (0, -.0975, .088)); bb.rotation_euler = (math.radians(84), 0, 0); [setattr(q, "parent", bb) for q in [dup(o, col) for o in list(b.children)]]
    th = mk("thread", bd, (0, 0, 0)); solid(th, "patch", T.ellipsoid((0, -.0935, .088), (.027, .004, .027), 24, 8), "#d9a26c", line=0)
    for k in (-1, 1): solid(th, "stitch", T.tube([(-k * .011, -.0985, .099), (0, -.1005, .088), (k * .011, -.0985, .077)], [.0024] * 3, 8), "#8a2030", line=0)
    solid(th, "loose thread", T.tube(T.smooth_path([(.004, -.100, .086), (.014, -.110, .078), (.010, -.114, .062), (.020, -.112, .050), (.015, -.108, .036)], 6), [.0020] * len(T.smooth_path([(0, 0, 0)] * 5, 6)), 8), "#8a2030", line=0)
    u = np.linspace(-1, 1, 13); arc = lambda w, h, z, y=-.132: T.tube([(w * t, y + .024 * t * t, z + h * (1 - t * t)) for t in u], [.0034] * 13, 8)
    m = mk("frown", hd); solid(m, "frown line", arc(.026, .011, .028), "#2a1a24", line=0, shade=False)
    m = mk("oh", hd); solid(m, "oh hole", T.ellipsoid((0, -.126, .036), (.013, .008, .016), 20, 12), "#5a1524", line=0, shade=False)
    m = mk("grin", hd); solid(m, "grin hole", T.ellipsoid((0, -.122, .040), (.030, .012, .017), 24, 14, lambda d: 1 - .55 * max(0, d[2])), "#7c1f33", line=.003, shade=False); solid(m, "grin tongue", T.ellipsoid((0, -.130, .031), (.015, .006, .007), 16, 8), "#ef6a74", line=0, shade=False)
    w = mk("whistle loose"); [setattr(q, "parent", w) for q in [dup(O["coach"][n], col) for n in ("w1", "w2", "w3")]]
    for q in w.children: q.matrix_parent_inverse = Matrix.Translation((0, .186, -.036))
    # ----- crack in the floor -----
    rnd = np.random.RandomState(8); cr = mk("gap", None, (.62, -1.02, .0025)); n = 15; xs = np.linspace(-.34, .34, n); mid = np.cumsum(rnd.uniform(-1, 1, n)) * .009; mid -= mid.mean(); wd = .050 * np.sqrt(np.clip(1 - (xs / .345) ** 2, 0, 1)) * rnd.uniform(.72, 1.2, n) + .001; tooth = np.where(np.arange(n) % 2, .010, -.006)
    for k, c, z in ((1.45, "#7a4a28", 0), (1.0, "#1a0f1c", .0012)): o = flat(cr, "gap", [(x * (1 + .04 * (k > 1)), a + t - v * k) for x, a, v, t in zip(xs, mid, wd, tooth)] + [(x * (1 + .04 * (k > 1)), a + t + v * k) for x, a, v, t in list(zip(xs, mid, wd, tooth))[::-1]], c); o.rotation_euler = (-math.pi / 2, 0, 0); o.location = (0, 0, z)
    # ----- low clouds that pass the window -----
    for i in range(6):
        e = mk(f"puff{i}")
        for k, (c, y, g) in enumerate((("#6f80bd", .02, 1.10), ("#c9d4f7", 0, 1.0))):
            for j in range(6): a = rnd.uniform(.22, .40); flat(e, "puff bit", [((x + (-.75 + j * .3)) * 1.0, z + .10 * math.sin(j * 2.1 + i)) for x, z in T.circle(a * g, 28)], c, y)
    # ----- outside -----
    T.STYLE = "soft"; out = mk("outside", None, G)
    solid(out, "lawn", T.lathe([(.001, -.02), (30, -.02), (30, 0), (.001, 0)], 48), "#4d9a5e", line=0)
    solid(out, "dirt", T.lathe([(.001, .006), (1.80, .006), (1.9, 0)], 40, 1, .80), "#8a5a3c", line=0)
    for i in range(16): a = i * 2.39; r = 1.6 * math.sqrt((i + .5) / 16); solid(out, "pebble", T.ellipsoid((r * math.cos(a), .78 * r * math.sin(a), .012), (.05 + .02 * (i % 3), .04, .025), 10, 6), "#a87a56" if i % 2 else "#6d452d", smooth=False, line=0)
    for x in (-1.28, 1.28):
        for y in (-.92, .92): solid(out, "stone", T.ellipsoid((x, y, .10), (.22, .19, .20), 9, 6), "#9aa3b5", smooth=False, line=0)
    for x, y, s in ((-7, 9, 1.5), (-4.2, 12, 1.2), (5.2, 10, 1.6), (8.5, 12, 1.3), (-10.5, 12, 1.7), (3.3, 14, 1.1)):
        box(out, "o trunk", (.35 * s, .35 * s, 1.6 * s), (x, y, .8 * s), "#6d452d", line=0); solid(out, "o tree", T.ellipsoid((x, y, 2.3 * s), (1.0 * s, .9 * s, 1.25 * s), 28, 18), "#357f4e", line=0); solid(out, "o tree", T.ellipsoid((x + .5 * s, y - .2, 1.9 * s), (.7 * s, .7 * s, .8 * s), 24, 14), "#3f9a5c", line=0)
    for x, w, h in ((-9, 13, 3.4), (8, 15, 4.2), (0, 12, 2.4)): o = flat(out, "o hill", [(x + w * math.sin(a), h * math.cos(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 30)], "#274a63" if x else "#2f5a6b"); o.location.y = 24 - (x == 0)
    for i in range(46): o = flat(out, "o star", T.star(4, rnd.uniform(.06, .15), .35), "#fff6c9"); o.location = (rnd.uniform(-19, 19), 27, rnd.uniform(4.5, 17))
    o = flat(out, "o halo", T.circle(1.75, 44), "#3a4a8c"); o.location = (-7.6, 26.5, 10.2); o = flat(out, "o moon", T.circle(1.3, 44), "#fbf4cf"); o.location = (-7.6, 26.4, 10.2)
    for i in range(24): a = rnd.uniform(0, 6.28); r = rnd.uniform(2.6, 5.5); solid(out, "tuft", T.lathe([(.05, 0), (.001, .16)], 6, 1, .6, (r * math.cos(a), r * math.sin(a) * .9, 0)), "#3f8a52", line=0)
    h = mk("home", None, G + Vector((0, 0, FOOT))); h.scale = (.8,) * 3                                                     # origin: middle of the underside
    box(h, "h slab", (4.0, 3.2, .18), (0, 0, .09), "#b87440", line=.020, bevel=.03)
    box(h, "h wall", (3.6, 2.8, 2.1), (0, 0, 1.22), "#ffe9c4", line=.020, bevel=.03)
    o = flat(h, "h gable", [(-1.80, 0), (1.80, 0), (0, 1.32)], "#ffe9c4", depth=2.8, line=.020, shade=True); o.location = (0, -1.40, 2.26)
    for k in (-1, 1): o = box(h, "h roof", (2.50, 3.4, .16), (k * 1.02, 0, 2.94), "#e4485d", line=.020, bevel=.03, rot=(0, k * math.atan2(1.32, 1.80), 0))
    box(h, "h chimney", (.42, .42, 1.0), (.98, .3, 3.35), "#c9785a", line=.020); box(h, "h chimney top", (.54, .54, .14), (.98, .3, 3.88), "#fff4e0", line=.020)
    box(h, "h door frame", (.94, .10, 1.62), (.86, -1.40, .99), "#fff4e0", line=.014); box(h, "h door", (.78, .10, 1.50), (.86, -1.43, .95), "#4f7fd1", line=.012); solid(h, "h knob", T.ellipsoid((.60, -1.51, .93), (.045,) * 3), "#ffd166", line=.010)
    box(h, "h step", (1.0, .30, .10), (.86, -1.62, .13), "#d9975a", line=.014)
    def win(x, z, w, t): 
        box(h, "h win frame", (w + .16, .10, t + .16), (x, -1.40, z), "#fff4e0", line=.014); flat(h, "h glass", rect(w, t, x, z), "#ffd76a", -1.456)
        for a in (rect(.045, t, x, z), rect(w, .045, x, z)): flat(h, "h bar", a, "#fff4e0", -1.460)
        for k in (-1, 1): flat(h, "h curtain", [(x + k * w / 2, z + t / 2), (x + k * w * .12, z + t / 2), (x + k * w * .36, z - t * .05), (x + k * w * .30, z - t / 2), (x + k * w / 2, z - t / 2)][::k], "#ff7b6b", -1.458)
    win(-.72, 1.42, 1.10, .92)
    o = flat(h, "h attic", T.circle(.30, 32), "#fff4e0", -1.42); o.location.z = 2.70; o = flat(h, "h attic glass", T.circle(.23, 32), "#ffd76a", -1.425); o.location.z = 2.70
    cg = mk("home gap", h, (.35, -.35, -.004)); o = flat(cg, "glow", [(p[0], p[1]) for p in [(v.co.x, v.co.z) for v in cr.children[1].data.vertices]], "#ffd76a"); o.rotation_euler = (math.pi / 2, 0, 0)
    for i, (x, y, z, s) in enumerate(((-3.6, 1.6, 4.9, 1.5), (3.5, 2.2, 5.5, 1.7), (-2.3, -1.9, 4.35, .95), (2.7, -1.7, 4.1, .85))):
        e = mk(f"low cloud{i}", None, G + Vector((x, y, z))); e.scale = (s,) * 3
        for j in range(5): solid(e, "lc", T.ellipsoid(((-.8 + j * .4), .1 * (j % 2), .16 * math.sin(j * 1.1 + .4)), (.42, .34, .30 + .06 * (j % 2)), 26, 16), "#dfe6fb", line=0)
    T.STYLE = "ink"; bpy.context.view_layer.update(); T.outline_all(col)
    for o in col.objects:
        kids = o.type == "MESH"; base[o] = (o.matrix_basis.copy(), kids and top_of(o) not in ("outside", "home"))
        if kids: o.hide_render = base[o][1]
    return col


def top_of(o):
    while o.parent: o = o.parent
    return o.name
def dup(o, col):
    c = bpy.data.objects.new(o.name + " copy", o.data); col.objects.link(c); c["line"] = o.get("line", 0); return c


def hands_of_bear(s): bpy.context.view_layer.update(); return O["coach"]["arm" + s].matrix_world @ Vector((0, .125, 0))
def hold_list(u, turn, ticks=0, pen=0.0, at=None, tilt=0):
    """The list between his paws. u: how far it is unrolled (1 = .84 m). ticks: 2.4 = two done, the third 40% popped in."""
    li = thing("list"); p = at or (hands_of_bear("L") + hands_of_bear("R")) / 2; li.location = p + Vector((0, 0, .025)); li.rotation_euler = (tilt, 0, math.radians(turn)); L = max(.02, .84 * u)
    show(("list",)); thing("page").scale = (1, 1, L); r = thing("roll"); r.location.z = -L; r.scale = (1, max(.35, 1.9 - 1.3 * u), max(.35, 1.9 - 1.3 * u))
    show(("next",), False)
    for i in range(4):
        if L < -TOP + i * ROW + .075: show((f"row{i}",), False)
        s = min(1, max(0, ticks - i)); t = thing(f"tick{i}")
        if s <= 0: show((f"tick{i}",), False)
        else: s = 1 + 1.6 * (1 - s) ** 2; t.scale = (s, 1, s)
    for o in thing("ring").children:
        if int(o.name[3:5]) >= pen * 90 and not o.hide_render: o.hide_render = True
def mouth(kind):
    """frown, oh, grin instead of his usual smile"""
    P = O["coach"]
    for n in ("smile", "smirk"):
        for o in (P[n], bpy.data.objects.get(P[n].name + " ink")):
            if o: o.hide_render = True
    show((kind,))
def aside(deg):
    """He pushes the whistle to his side, so the belly shows."""
    O["coach"]["whistle"].rotation_euler = (0, 0, math.radians(deg))
def bear_eyes(shut):
    P = O["coach"]
    for s in "LR":
        for n, v in (("eye", shut), ("dot", shut), ("shine", shut), ("wink", not shut)):
            for o in (P[n + s], bpy.data.objects.get(P[n + s].name + " ink")):
                if o: o.hide_render = v
def no_whistle():
    P = O["coach"]
    for n in ("w1", "w2", "w3", "cord"):
        for o in (P[n], bpy.data.objects.get(P[n].name + " ink")):
            if o: o.hide_render = True
def lid(side, name, look, blink):
    """One eye on its own: side L or R."""
    val = {e: 0.0 for e in N.EXPRESSIONS}; val.update(blink=blink, look_x=look[0], look_z=look[1]); val.update(name if isinstance(name, dict) else {name: 1.0} if name in val else {}); P = N.eye_params(val)
    shut = P["top"] * P["eh"] < -P["bot"] * P["eh"] * (1 - 1.1 * max(0, 1 - P["bot"])) + .006
    for o in O["zeki"].children:
        n, _, s = o.name.partition(".")
        if n in N.EYE and s == side:
            k = o.data.shape_keys.key_blocks["now"]; k.data.foreach_set("co", np.array(N.shut_arc(1 if side == "L" else -1, P) if shut and n == "lash" else N.eye_points(n, 1 if side == "L" else -1, P), dtype=np.float32).ravel()); o.data.update()
            if n != "lash": o.hide_render = shut
def glint(at, g, t, size=1.0):
    q = pop(g, t, t + .14, 2.2) * (1 - go(g, t + .30, t + .48)) if g > t else 0
    if q > .01: show(("glint",)); s = thing("glint"); s.scale = (q * size,) * 3; s.location = at; s.rotation_euler = (0, 2.2 * (g - t), 0)
def outside():
    """Night in the garden, a little brighter so the faces read."""
    reset(True); O["sun"].data.energy = 3.0
def ready2(w, h, samples): anim.ready(w, h, samples); build()
