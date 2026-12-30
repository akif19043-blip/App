"""Nico's bedroom: 5 m wide, open towards the camera (-Y). Back wall at y = 2.

build()       make it in the current scene
load(path)    bring it in from assets/bedroom.blend
Things the stories can move are separate groups: PROPS["lamp"], ["chair"], ["ball"], ["robot"] ...
"""
import math
import random
import bpy
import numpy as np
import toon as T

W, B, H = 2.6, 2.0, 2.75           # half width, back wall, height
WALL, DOTS, WOOD, WOOD2 = "#8fd0c8", "#a9ded4", "#d9975a", "#b87440"


def build(outline=False):
    """Scenery has no ink lines, so the hero stands out. T.outline(obj) adds them to a prop he uses."""
    T.STYLE = "soft"
    random.seed(7)
    col = bpy.data.collections.new("Bedroom"); bpy.context.scene.collection.children.link(col)
    props = {}

    def group(name, loc):
        e = T.link(bpy.data.objects.new(name, None), col); e.location = loc; e.empty_display_size = .1
        props[name] = e; return e

    def box(n, size, loc, c, p=None, **k):
        o = T.box(n, size, loc, c, col=col, **k); o.parent = p; return o

    def solid(n, vf, c, p=None, **k):
        o = T.mesh(n, vf[0], vf[1], c, col=col, **k); o.parent = p; return o

    def flat(n, pts, loc, c, p=None, **k):
        o = T.polygon(n, pts, loc, c, col=col, **k); o.parent = p; return o

    ball = lambda c, r: T.ellipsoid(c, r if isinstance(r, tuple) else (r,) * 3, 28, 18)
    rect = lambda w, h: [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]

    # ----- floor and walls -----
    for r in range(17):
        x = -W - random.random()
        while x < W:
            ln = random.uniform(.9, 1.6); a, b = max(x, -W), min(x + ln, W)
            if b - a > .02:
                box("plank", (b - a, .30, .04), ((a + b) / 2, B - .15 - r * .30, -.02), random.choice(["#c98a55", "#c2824d", "#d09260", "#c98a55"]), bevel=.004, line=.0035)
            x += ln
    wx0, wx1, wz0, wz1 = -.62, .62, 1.02, 2.18                                       # window hole
    walls = [("wall a", (wx0 + W, .1, H), ((wx0 - W) / 2, B + .05, H / 2)), ("wall b", (W - wx1, .1, H), ((wx1 + W) / 2, B + .05, H / 2)),
             ("wall c", (wx1 - wx0, .1, wz0), (0, B + .05, wz0 / 2)), ("wall d", (wx1 - wx0, .1, H - wz1), (0, B + .05, (H + wz1) / 2))]
    for n, s, l in walls: box(n, s, l, WALL, bevel=0, line=0)["no_sun"] = 1
    for k, c in ((-1, "#7fc3bc"), (1, "#7fc3bc")):
        box("side wall", (.1, 5.1, H), (k * (W + .05), B - 2.55, H / 2), c, bevel=0, line=0)["no_sun"] = 1
    box("ceiling", (2 * W + .2, 5.1, .1), (0, B - 2.55, H + .05), "#f6efe0", bevel=0, line=0)["no_sun"] = 1
    # Wallpaper: small suns and drops in rows.
    for i in range(13):
        for j in range(7):
            x, z = -W + .2 + i * .40 + (.2 if j % 2 else 0), .42 + j * .36
            if x > W - .06 or (wx0 - .1 < x < wx1 + .1 and wz0 - .1 < z < wz1 + .1): continue
            flat("paper", T.star(8, .062, .62) if (i + j) % 2 else T.circle(.028, 14, .044), (x, B - .002, z), DOTS, shade=True)
    for i in range(12):
        for k in (-1, 1):
            for j in range(7):
                y = B - .3 - i * .42 - (.2 if j % 2 else 0)
                flat("paper", T.star(8, .062, .62) if (i + j) % 2 else T.circle(.028, 14, .044), (k * (W - .002), y, .42 + j * .36), "#a9ded4", shade=True, rot=(0, 0, -k * math.pi / 2))
    box("skirting", (2 * W, .05, .16), (0, B - .025, .08), "#fff4e0", bevel=.01)
    for k in (-1, 1): box("skirting", (.05, 5, .16), (k * (W - .025), B - 2.5, .08), "#fff4e0", bevel=.01)
    box("rail", (2 * W, .04, .07), (0, B - .02, H - .1), "#fff4e0", bevel=.01, line=.006)

    # ----- window and the world outside -----
    flat("sky", rect(9, 6), (0, 9, 2.2), "#7fd0f5"); flat("sky low", rect(9, 1.6), (0, 8.9, 1.2), "#b9e8fa")
    flat("sun", T.circle(.42, 40), (-1.05, 8.8, 3.05), "#fff3b0"); flat("sun core", T.circle(.32, 40), (-1.05, 8.75, 3.05), "#ffd84a")
    for x, z, s in ((.75, 2.95, 1), (-.35, 2.45, .7), (1.7, 2.35, .7)):
        for dx, dz, r in ((-.3, 0, .16), (-.08, .09, .23), (.18, .05, .18), (.36, -.02, .12)):
            flat("cloud", T.circle(r * s, 30), (x + dx * s, 8.6, z + dz * s), "#ffffff")
    hill = lambda cx, w, h, z0: [(cx - w, z0)] + [(cx + w * math.sin(a), z0 + h * math.cos(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 30)] + [(cx + w, z0)]
    flat("hill", hill(-1.6, 2.4, 1.15, 0.6), (0, 8.2, 0), "#7ccf8a"); flat("hill", hill(1.9, 2.2, .85, .6), (0, 8.0, 0), "#66bf78"); flat("hill", hill(.1, 3.4, .45, .55), (0, 7.4, 0), "#56ad69")
    for x, c, r, h in ((-.95, "#ff8a5c", "#8c3b4a", .52), (.05, "#ffd166", "#4a5a9a", .66), (.92, "#f5a3b5", "#6a3f7a", .50)):
        box("house", (.62, .3, h), (x, 7, .9 + h / 2), c, line=.018, bevel=.01)
        flat("roof", [(-.42, 0), (.42, 0), (0, .36)], (x, 6.8, .9 + h), r, depth=.4, line=.018, shade=True)
        for k in (-1, 1): flat("house window", rect(.13, .16), (x + k * .15, 6.84, 1.02 + h * .5), "#fff6c9", depth=.01, line=.012)
    for x in (-1.45, .50, 1.45):
        box("trunk", (.07, .07, .4), (x, 6.6, 1.0), "#8a5a3c", line=.014, bevel=.01)
        solid("tree", ball((x, 6.6, 1.36), (.24, .2, .30)), "#3f9a5c", line=.018)
    fr = "#fffaf0"
    for s, l in (((1.40, .12, .10), (0, B - .02, wz1 + .02)), ((.10, .12, 1.22), (wx0 - .02, B - .02, 1.60)), ((.10, .12, 1.22), (wx1 + .02, B - .02, 1.60)),
                 ((.05, .06, 1.16), (0, B, 1.60)), ((1.24, .044, .05), (0, B, 1.66)), ((1.56, .24, .07), (0, B - .09, wz0 - .03))):
        box("window frame", s, l, fr, bevel=.012, line=.009)
    for k in (-1, 1):                                                                # curtains with folds
        n, m = 40, 10; v = []
        for j in range(m):
            t = j / (m - 1); z = 2.33 - 1.52 * t; pinch = 1 - .42 * math.exp(-((t - .58) / .16) ** 2)
            for i in range(n):
                u = i / (n - 1); v.append((k * (.98 - .46 * u * pinch), B - .13 - .032 * math.sin(u * 22), z))
        fc = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(m - 1) for i in range(n - 1)]
        c = T.mesh("curtain", v, fc if k < 0 else [f[::-1] for f in fc], "#ff7b6b", col=col, line=0)
        c.modifiers.new("thick", "SOLIDIFY").thickness = .012; c["line"] = .009
        tz = 2.33 - 1.52 * .58
        solid("tie", T.tube([(k * .99, B - .17, tz + .01), (k * .85, B - .19, tz - .02), (k * .71, B - .17, tz)], [.024] * 3, 10), "#ffd166", line=.006)
    solid("curtain rod", T.tube([(-1.12, B - .13, 2.36), (1.12, B - .13, 2.36)], [.018] * 2, 12), WOOD2, line=.007)
    for k in (-1, 1): solid("rod end", ball((k * 1.15, B - .13, 2.36), .042), "#ffd166", line=.007)

    # ----- bed on the right -----
    bed = group("bed", (1.72, .86, 0)); L = lambda *a, **k: box(*a, p=bed, **k)
    L("bed side", (1.24, 2.04, .20), (0, 0, .27), WOOD); L("headboard", (1.34, .09, 1.02), (0, 1.03, .52), WOOD, bevel=.05)
    L("head panel", (1.06, .04, .34), (0, .975, .76), "#e8ad72", bevel=.03, line=.006); L("footboard", (1.34, .09, .60), (0, -1.03, .31), WOOD, bevel=.04)
    L("mattress", (1.14, 1.94, .20), (0, 0, .46), "#fff7ea", bevel=.06)
    L("blanket", (1.25, 1.36, .27), (0, -.30, .47), "#4f7fd1", bevel=.09); L("blanket fold", (1.27, .24, .29), (0, .43, .475), "#ffe08a", bevel=.09)
    for i in range(4):
        for j in range(4):
            s = flat("quilt star", T.star(5, .070, .48, .3 * i), (-.42 + i * .28 + (.10 if j % 2 else -.02), -.82 + j * .31, .6075), "#ffe08a" if (i + j) % 2 else "#8fb4ee", p=bed, shade=True); s.rotation_euler = (-math.pi / 2, 0, 0)
    p = solid("pillow", T.ellipsoid((0, 0, 0), (.43, .23, .12), 40, 20, lambda d: 1 + .10 * abs(d[0] * d[1]) * 4 * (1 - abs(d[2]))), "#ffffff", bed); p.location = (-.02, .74, .67); p.rotation_euler = (math.radians(24), 0, .06)
    bear = group("teddy", (2.06, 1.42, .66)); tb = "#b9784a"                          # teddy on the bed
    solid("teddy body", ball((0, 0, .11), (.10, .085, .12)), tb, bear); solid("teddy belly", ball((0, -.045, .11), (.065, .05, .08)), "#ecc08f", bear, line=0)
    solid("teddy head", ball((0, -.01, .29), (.105, .095, .095)), tb, bear); solid("teddy snout", ball((0, -.095, .27), (.045, .035, .034)), "#ecc08f", bear, line=.005); solid("teddy nose", ball((0, -.13, .283), .013), "#2a1a24", bear, line=0)
    for k in (-1, 1):
        solid("teddy ear", ball((k * .085, 0, .375), .036), tb, bear, line=.007); solid("teddy eye", ball((k * .04, -.097, .312), .012), "#2a1a24", bear, line=0)
        solid("teddy arm", T.tube([(k * .08, -.02, .18), (k * .15, -.07, .11)], [.034, .038], 14), tb, bear, line=.007); solid("teddy leg", T.tube([(k * .06, -.05, .04), (k * .10, -.17, .03)], [.042, .045], 14), tb, bear, line=.007)

    # ----- desk on the left -----
    desk = group("desk", (-1.74, 1.56, 0)); D = lambda *a, **k: box(*a, p=desk, **k)
    D("desk top", (1.50, .74, .06), (0, 0, .70), WOOD)
    for x in (-.68, .20): D("desk leg", (.07, .62, .67), (x, 0, .335), WOOD2)
    D("drawers", (.52, .64, .60), (.46, .01, .38), WOOD)
    for i in range(3):
        D("drawer", (.44, .03, .16), (.46, -.325, .57 - i * .19), "#f0b67c", bevel=.012, line=.006); solid("knob", ball((.46, -.355, .57 - i * .19), .022), "#ffd166", desk, line=.005)
    comp = group("computer", (-1.80, 1.66, .73)); C = lambda *a, **k: box(*a, p=comp, **k)
    C("screen case", (.58, .07, .40), (0, .05, .33), "#f3efe6", bevel=.035); C("stand", (.08, .06, .14), (0, .07, .09), "#d8d2c4", line=.006); C("foot", (.26, .17, .025), (0, .04, .013), "#d8d2c4", line=.006)
    flat("screen", rect(.50, .32), (0, .012, .33), "#253a6b", p=comp); flat("game ground", rect(.50, .08), (0, .010, .21), "#58c27d", p=comp); flat("game moon", T.circle(.036), (.15, .008, .42), "#ffe08a", p=comp)
    for x, z in ((-.13, .30), (-.02, .345), (.09, .30)): flat("game block", rect(.07, .024), (x, .008, z), "#ff8a5c", p=comp)
    flat("game hero", T.circle(.020), (-.02, .006, .378), "#ff9f1c", p=comp)
    C("keyboard", (.42, .14, .022), (.0, -.20, .012), "#f3efe6", bevel=.008, line=.006)
    for i in range(9):
        for j in range(3): C("key", (.034, .030, .010), (-.168 + i * .042, -.240 + j * .040, .027), "#c9c3b5" if (i + j) % 5 else "#ff8a5c", bevel=.004, line=0)
    lamp = group("lamp", (-1.20, 1.66, .73))
    solid("lamp foot", T.lathe([(.09, 0), (.095, .012), (.07, .03), (.02, .04)], 32), "#e4485d", lamp, line=.007)
    solid("lamp arm", T.tube([(0, 0, .03), (.06, 0, .24), (-.06, -.03, .42)], [.013] * 3, 12), "#ffd166", lamp, line=.006); solid("lamp joint", ball((.06, 0, .24), .024), "#e4485d", lamp, line=.006)
    sh = solid("lamp shade", T.lathe([(.115, 0), (.118, .008), (.070, .115), (.035, .145), (.01, .15)], 36), "#e4485d", lamp); sh.location, sh.rotation_euler = (-.11, -.05, .36), (.25, .55, 0)
    b = solid("bulb", ball((0, 0, 0), .045), "#fff3b0", lamp, line=0, shade=False); b.location = (-.112, -.052, .352)
    mug = group("mug", (-2.30, 1.40, .73)); solid("mug body", T.lathe([(.045, 0), (.05, .006), (.05, .11), (.043, .112), (.042, .09)], 30), "#ffd166", mug, line=.006)
    for i, (c, x, y) in enumerate((("#e4485d", .012, .01), ("#4f7fd1", -.018, 0), ("#58c27d", .004, -.016))):
        solid("pencil", T.tube([(x, y, .05), (x * 2.6, y * 2.4, .20 + .015 * i)], [.009] * 2, 8), c, mug, line=.004)
    for i, (c, w) in enumerate((("#4f7fd1", .30), ("#ff8a5c", .27), ("#58c27d", .24))): box("desk book", (w, .20, .042), (-2.28, 1.70, .752 + i * .044), c, bevel=.006, rot=(0, 0, .12 * (i - 1)), line=.006)

    chair = group("chair", (-1.62, .83, 0)); chair.rotation_euler = (0, 0, math.radians(-24)); K = lambda *a, **k: box(*a, p=chair, **k)
    K("seat", (.44, .42, .06), (0, 0, .43), "#4f7fd1", bevel=.025); K("chair back", (.42, .05, .26), (0, -.21, .80), "#4f7fd1", bevel=.03)
    for x in (-.18, .18):
        K("chair leg", (.045, .045, .42), (x, .17, .21), WOOD2, line=.007); K("chair post", (.045, .045, .86), (x, -.19, .43), WOOD2, line=.007)

    # ----- shelves -----
    def shelf(x, z, w): 
        box("shelf", (w, .24, .045), (x, B - .12, z), WOOD, line=.008)
        for k in (-1, 1): box("bracket", (.03, .16, .10), (x + k * (w / 2 - .12), B - .09, z - .07), WOOD2, line=.006)
    shelf(-1.78, 1.52, 1.36); shelf(-1.78, 2.02, 1.36); shelf(1.72, 1.80, 1.36)
    pal = ["#e4485d", "#ffd166", "#4f7fd1", "#58c27d", "#ff8a5c", "#a06cd5", "#fff1d0", "#2f9e94"]
    def books(x, z, n):
        for i in range(n):
            w, h = random.uniform(.034, .058), random.uniform(.19, .28); c = random.choice([q for q in pal if q != books.last]); books.last = c
            box("book", (w, .16, h), (x + w / 2, B - .11, z + .024 + h / 2), c, bevel=.006, line=.006); box("book band", (w + .001, .002, .022), (x + w / 2, B - .1915, z + h * .78), "#fff7ea", bevel=0, line=0); x += w + .007
        return x
    books.last = ""
    x = books(-2.42, 1.52, 7); h = .24; box("book lean", (.045, .16, h), (x + .055, B - .11, 1.52 + .022 + h / 2), "#a06cd5", bevel=.006, rot=(0, math.radians(-17), 0), line=.006)
    globe = group("globe", (-1.66, B - .13, 1.543)); solid("globe foot", T.lathe([(.06, 0), (.06, .014), (.015, .03), (.012, .06)], 24), WOOD2, globe, line=.006); solid("globe ball", ball((0, 0, .155), .098), "#58b7e8", globe)
    for d, r in (((-.5, -.8, .35), .055), ((.45, -.85, .1), .045), ((-.1, -.9, -.45), .038), ((.35, -.7, .62), .032)):
        d = np.array(d) / np.linalg.norm(d); solid("land", T.ellipsoid(d * .083 + (0, 0, .155), (r, .024, r * .8), 16, 10), "#58c27d", globe, line=0)
    robot = group("robot", (-1.33, B - .13, 1.543)); R = lambda *a, **k: box(*a, p=robot, **k)
    R("robot body", (.13, .10, .12), (0, 0, .11), "#9fb4c7", line=.007); R("robot head", (.11, .09, .085), (0, 0, .225), "#c4d3df", line=.007); R("robot chest", (.07, .01, .045), (0, -.052, .12), "#ffd166", bevel=.004, line=.004)
    for k in (-1, 1):
        solid("robot eye", ball((k * .025, -.045, .232), .015), "#e4485d", robot, line=.004); solid("robot arm", T.tube([(k * .08, 0, .15), (k * .105, -.02, .07)], [.018] * 2, 10), "#6f879c", robot, line=.006); R("robot foot", (.05, .08, .05), (k * .036, -.005, .025), "#6f879c", line=.006)
    solid("antenna", T.tube([(0, 0, .26), (0, 0, .31)], [.006] * 2, 8), "#6f879c", robot, line=.004); solid("antenna tip", ball((0, 0, .32), .014), "#e4485d", robot, line=.004)
    rocket = group("rocket", (-2.26, B - .13, 2.043)); solid("rocket body", T.lathe([(.035, .05), (.060, .08), (.068, .16), (.056, .25), (.026, .33), (.003, .365)], 28), "#fff7ea", rocket, line=.007); solid("rocket nose", T.lathe([(.042, .29), (.026, .335), (.003, .372)], 28), "#e4485d", rocket, line=.006); solid("rocket window", T.ellipsoid((0, -.062, .20), (.028, .012, .028), 20, 12), "#58b7e8", rocket, line=.006)
    for a in range(3):
        f = flat("fin", [(.04, .13), (.11, .02), (.10, 0), (.04, .055)], (0, 0, 0), "#e4485d", p=rocket, depth=.014, line=.006, shade=True); f.rotation_euler = (0, 0, math.radians(-15 + a * 120))
    x = books(-2.06, 2.02, 5)
    cup = group("trophy", (-1.52, B - .13, 2.043)); solid("trophy cup", T.lathe([(.045, 0), (.045, .03), (.014, .04), (.012, .08), (.05, .11), (.062, .19), (.066, .195), (.05, .19)], 28), "#ffc93c", cup, line=.007)
    for k in (-1, 1): solid("trophy ear", T.tube([(k * .055, 0, .18), (k * .10, 0, .17), (k * .09, 0, .12), (k * .048, 0, .115)], [.008] * 4, 8), "#ffc93c", cup, line=.005)
    def plant(x, y, z, s, name):
        g = group(name, (x, y, z)); g.scale = (s,) * 3; solid("pot", T.lathe([(.055, 0), (.075, .10), (.085, .10), (.085, .13), (.07, .13), (.065, .11)], 28), "#ff8a5c", g, line=.007)
        for i in range(9):
            a = i * 2.4; r = .10 + .05 * (i % 3) / 2; q = T.smooth_path([[0, 0, .11, .010], [r * .5 * math.cos(a), r * .5 * math.sin(a), .24 + .02 * (i % 3), .030], [r * 1.2 * math.cos(a), r * 1.2 * math.sin(a), .25 + .04 * (i % 4), .003]], 7)
            solid("leaf", T.tube(q[:, :3], q[:, 3], 10), "#3fae6a" if i % 2 else "#58c27d", g, line=.006)
    plant(-1.24, B - .13, 2.043, .72, "small plant")
    books(1.10, 1.80, 6)
    dino = group("dino", (1.68, B - .13, 1.823)); g = "#58c27d"
    q = T.smooth_path([[.20, 0, .035, .006], [.10, 0, .06, .034], [0, 0, .09, .062], [-.07, 0, .14, .046], [-.09, 0, .21, .036]], 8); solid("dino body", T.tube(q[:, :3], q[:, 3], 18), g, dino, line=.007); solid("dino head", T.ellipsoid((-.115, 0, .245), (.062, .042, .042), 24, 14), g, dino, line=.007); solid("dino eye", ball((-.125, -.040, .262), .010), "#2a1a24", dino, line=0)
    for x in (-.04, .04): solid("dino leg", T.tube([(x, -.03, .07), (x, -.03, .022)], [.026] * 2, 12), g, dino, line=.006)
    for i in range(5): solid("dino spike", T.lathe([(.018, 0), (.001, .036)], 10, c=(.10 - i * .042, 0, [.09, .125, .152, .165, .19][i])), "#ffd166", dino, line=.004)
    clock = group("clock", (2.12, B - .12, 1.823)); solid("clock body", T.ellipsoid((0, 0, .10), (.085, .045, .085), 32, 18), "#e4485d", clock, line=.007); flat("clock face", T.circle(.062), (0, -.047, .10), "#ffffff", p=clock); flat("hand", rect(.008, .045), (0, -.049, .12), "#2a1a24", p=clock); flat("hand", rect(.034, .008), (.016, -.049, .10), "#2a1a24", p=clock)
    for k in (-1, 1): solid("clock bell", ball((k * .05, 0, .19), .028), "#ffd166", clock, line=.005); solid("clock leg", ball((k * .05, 0, .014), .016), "#ffd166", clock, line=.005)

    # ----- pictures on the walls (all drawn here) -----
    def frame(x, z, w, h, c, bg, tilt=0):
        g = group("picture", (x, B - .02, z)); g.rotation_euler = (0, tilt, 0); box("picture frame", (w, .025, h), (0, 0, 0), c, p=g, bevel=.01, line=.007); flat("picture back", rect(w - .06, h - .06), (0, -.0145, 0), bg, p=g); return g
    g = frame(1.30, 1.42, .40, .46, "#fff4e0", "#2b3a6e", .03)                          # planet
    flat("planet", T.circle(.095), (0, -.016, .0), "#ff9f1c", p=g); flat("planet ring", T.circle(.165, 40, .032), (0, -.018, 0), "#ffe08a", p=g).rotation_euler = (0, .35, 0)
    for x, z in ((-.12, .15), (.13, .13), (.10, -.15), (-.13, -.12), (.02, .17)): flat("star", T.star(4, .018, .35), (x, -.017, z), "#ffffff", p=g)
    g = frame(1.78, 1.36, .36, .30, "#ff8a5c", "#c5ecf7", -.04)                          # whale
    flat("whale", [(x, z) for x, z in T.circle(.095, 30, .058)], (-.01, -.016, -.01), "#4f7fd1", p=g); flat("tail", [(0, 0), (.06, .06), (.05, 0), (.07, -.03)], (.075, -.017, .0), "#4f7fd1", p=g); flat("whale eye", T.circle(.008), (-.06, -.018, 0), "#ffffff", p=g); flat("spout", T.star(5, .03, .4), (-.03, -.017, .075), "#ffffff", p=g)
    g = frame(2.24, 1.42, .34, .42, "#ffd166", "#ffb3a0", .05)                           # mountain
    flat("mount", [(-.12, -.13), (.12, -.13), (.02, .08)], (0, -.016, 0), "#7a4a8c", p=g); flat("snow", [(-.024, .025), (.056, .025), (.02, .08)], (0, -.018, 0), "#ffffff", p=g); flat("sun", T.circle(.030), (-.07, -.016, .10), "#fff3b0", p=g)
    n = 15                                                                              # bunting over the window
    pts = [(-1.02 + 2.04 * i / (n - 1), B - .19, 2.63 - .12 * (1 - (2 * i / (n - 1) - 1) ** 2)) for i in range(n)]
    solid("string", T.tube(pts, [.005] * n, 6), "#fff7ea", line=.003)
    for i in range(1, n - 1): flat("flag", [(-.055, 0), (.055, 0), (0, -.115)], (pts[i][0], pts[i][1] - .01, pts[i][2]), pal[i % 6], depth=.006, line=.005, shade=True)

    # ----- floor things -----
    for i, (r, c) in enumerate(((.98, "#ff8a5c"), (.82, "#fff1d0"), (.64, "#ff8a5c"), (.46, "#fff1d0"), (.28, "#ffd166"))):
        solid("rug", T.lathe([(r - .015, 0), (r, .005), (r - .005, .016 + i * .004), (r - .03, .018 + i * .004)], 72, 1, .72, (-.10, .18, 0)), c, line=.008 if i == 0 else 0)
    bl = group("ball", (1.42, -.62, .17)); solid("ball", ball((0, 0, 0), .17), "#e4485d", bl)
    solid("ball band", T.lathe([(.1705, -.028), (.1725, 0), (.1705, .028)], 48), "#fff7ea", bl, line=0); bl.rotation_euler = (.5, .35, 0)
    for i, (x, y, z, c, a) in enumerate(((-2.12, .12, .075, "#4f7fd1", .2), (-1.93, .20, .075, "#ffd166", -.3), (-2.03, .15, .225, "#e4485d", .5))): box("toy block", (.15, .15, .15), (x, y, z), c, rot=(0, 0, a), bevel=.015)
    pack = group("backpack", (.70, 1.70, 0)); pack.rotation_euler = (-.08, 0, -.15)
    solid("pack", T.ellipsoid((0, 0, .23), (.18, .12, .24), 36, 24, lambda d: 1 + .10 * (1 - abs(d[2]))), "#a06cd5", pack); solid("pack pocket", T.ellipsoid((0, -.095, .14), (.125, .06, .10), 28, 18), "#8450bd", pack, line=.007); solid("pack handle", T.tube([(-.04, 0, .46), (-.03, 0, .51), (.03, 0, .51), (.04, 0, .46)], [.012] * 4, 10), "#8450bd", pack, line=.006); solid("pack zip", T.tube([(-.08, -.148, .175), (.08, -.148, .175)], [.006] * 2, 8), "#ffd166", pack, line=.004)
    plant(-.86, 1.74, 0, 1.75, "big plant")
    basket = group("bin", (-.62, 1.30, 0)); basket.location = (-2.36, .74, 0); solid("bin", T.lathe([(.11, 0), (.145, .30), (.155, .30), (.155, .33), (.135, .33), (.12, .20)], 32), "#2f9e94", basket)
    solid("paper ball", T.ellipsoid((.02, 0, .33), (.06, .06, .055), 10, 7), "#fff7ea", basket, smooth=False, line=.006); s = solid("paper ball", T.ellipsoid((.26, -.16, .045), (.05, .05, .045), 10, 7), "#fff7ea", basket, smooth=False, line=.006)
    for x, y, a in ((-1.30, -.28, .5), (-1.08, -.40, -.2)):                                  # slippers
        g = group("slipper", (x, y, 0)); g.rotation_euler = (0, 0, a); solid("slipper sole", T.lathe([(.056, 0), (.062, .004), (.060, .024), (.02, .026)], 28, 1, 2.1), "#fff7ea", g, line=.006)
        v, f = T.ellipsoid((0, -.045, .022), (.064, .086, .052), 28, 16); solid("slipper top", (np.array([(a, min(b, .012), max(c, .02)) for a, b, c in v]), f), "#58b7e8", g, line=.006)
        solid("slipper hole", T.ellipsoid((0, .018, .034), (.046, .014, .022), 20, 10), "#2f5f9e", g, line=0)
    for k in (0, 1):                                                                  # sun through the two window panes
        for j in (0, 1):
            x0, y0 = -.52 + k * .52 + j * .32, 1.42 - j * .62
            o = T.mesh("sunbeam", [(x0, y0, .040), (x0 + .46, y0, .040), (x0 + .46 + .29, y0 - .56, .040), (x0 + .29, y0 - .56, .040)], [(0, 3, 2, 1)], "#ffffff", col=col, line=0, material=T.light_patch()); o.visible_shadow = o.visible_diffuse = False
    if outline: T.outline_all(col)
    T.STYLE = "ink"
    return col


def load(path):
    with bpy.data.libraries.load(path, link=False) as (src, dst): dst.collections = ["Bedroom"]
    bpy.context.scene.collection.children.link(dst.collections[0])
    return dst.collections[0]
