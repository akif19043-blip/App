"""The second half in motion. Each shot is a function of time g (seconds from the start of this half).
python3 scenes.py out_dir WxH samples fps [part/parts] [from to]      frames that exist already are skipped"""
from props import *
HERE = os.path.dirname(os.path.abspath(__file__)); SHOT = json.load(open(HERE + "/shots.json")); END = SHOT[-1]["end"]
NOW = [0, 1]
def pmix(a, b, u):
    a, b = {**DOWN, **a}, {**DOWN, **b}; pick = lambda p, q, n: Vector(p[n] if n in p else q[n]).normalized(); return {n: mix(tuple(pick(a, b, n)), tuple(pick(b, a, n)), u) for n in {**a, **b}}
def cam(g, l0, t0, l1, t1, lens, shake=0, lens1=None, **k):
    a, b = NOW; u = (g - a) / (b - a); u -= .05 * sin(2 * pi * u); j = Vector((sin(g * 71), sin(g * 57 + 1), sin(g * 83 + 2))) * shake
    if k.get("focus"): k["focus"] = max(.2, (Vector(mix(l0, l1, u)) - Vector(mix(t0, t1, u))).length - .11)      # sharp on what he looks at
    T.camera(Vector(mix(l0, l1, u)) + j, Vector(mix(t0, t1, u)) + j * .7, mix(lens, lens1 or lens, u), **k)
def out(p): return tuple(G + Vector(p))
def ocam(g, l0, t0, l1, t1, lens, **k): cam(g, out(l0), out(t0), out(l1), out(t1), lens, **k)
def jit(g, seed, amp, f=31): return Vector((sin(g * f + seed * 1.7), .3 * sin(g * f * 1.13 + seed * 2.3), abs(sin(g * f * .9 + seed)))) * amp
def fall(z0, t, floor, e=.38, grav=9.0):
    """Height of a thing dropped at t = 0 from z0, with bounces."""
    v, z, h = 0.0, z0 - floor, z0 - floor; d = math.sqrt(2 * h / grav)
    if t < d: return floor + h - grav * t * t / 2
    t -= d; v = grav * d
    for _ in range(4):
        v *= e; q = 2 * v / grav
        if t < q: return floor + v * t - grav * t * t / 2
        t -= q
    return floor
PAPER = {"L": (.42, -1, .30), "R": (-.42, -1, .30)}; HIDE = {"L": (.5, -.9, -.2), "R": (-.5, -.9, -.2)}; PERCH = (1.98, -.17, .61)
FLAIL = {"upper_arm.L": (.9, -.3, .7), "forearm.L": (.5, -.3, 1), "upper_arm.R": (-.9, -.3, .7), "forearm.R": (-.5, -.3, 1), "thigh.L": (.45, -.75, -.7), "shin.L": (.2, .5, -1), "thigh.R": (-.45, -.55, -.8), "shin.R": (-.2, .6, -1)}
MINE = {"upper_arm.L": (.75, -.35, -.9), "forearm.L": (-.75, -.55, .60), "upper_arm.R": (-.75, -.35, -.9), "forearm.R": (.75, -.55, .60)}
SHRUG = {"upper_arm.L": (.8, -.25, -.7), "forearm.L": (.8, -.6, .55), "upper_arm.R": (-.8, -.25, -.7), "forearm.R": (-.8, -.6, .55)}
FLEX = {"upper_arm.L": (1, -.15, .10), "forearm.L": (.05, -.25, 1), "upper_arm.R": (-.55, -.25, -.9), "forearm.R": (.45, -.8, -.25)}
HIPS = {"upper_arm.L": (.95, .10, -.75), "forearm.L": (-.75, -.35, -.55), "upper_arm.R": (-.95, .10, -.75), "forearm.R": (.75, -.35, -.55)}

def b1(g):  # O gece uyumuyorsun.
    reset(True); peek = go(g, 1.02, 1.12) * (1 - go(g, 1.30, 1.38)); asleep(aim=breathe(g))
    if peek > .05: lid("R", "neutral", (-1, 0), 1 - .75 * peek)
    bear(loc=(2.10, .55, .90), sit=True, turn=-30, look=(0, 0), squash=.01 * sin(g * 4))
    cam(g, (-.50, -2.35, 1.75), (1.35, .75, .92), (-.05, -1.60, 1.62), (1.50, .85, .92), 33)
def b2(g):  # Sadece uyuyor gibi yapıyorsun.
    reset(True); op = keys(g, (1.45, 0), (1.62, 0), (1.80, 1), (2.60, 1), (2.70, 0), (2.92, 0), (3.02, .75), (3.35, .75)); lk = keys(g, (1.8, (1, -.3)), (2.05, (1, -.3)), (2.14, (-1, .1)), (2.38, (-1, .1)), (2.47, (.2, -.4)), (3.35, (1, -.2)))
    asleep(aim={**breathe(g), "head": (.03 * sin(g * 3), -.46, 1)}, face={"happy": .30 * go(g, 2.62, 2.75)}); lid("L", {"happy": .3 * go(g, 2.62, 2.75)}, lk, 1 - op)
    bear(loc=(2.10, .30, -2))
    cam(g, (.78, .02, 1.60), (1.68, 1.12, .98), (.98, .16, 1.52), (1.70, 1.14, .98), 40, focus=1.55, blur=3)
def b3(g):  # Ayı kalkıyor, düdüğünü takıyor
    reset(True); asleep(aim=breathe(g)); up = g >= 3.72; j = go(g, 3.60, 3.76) * (1 - hit(g, 3.76, 3.92)); on = g >= 4.52; land = ring(g, 3.92, 4, 9); p = toot(g, 5.02); tie = go(g, 4.10, 4.40) * (1 - go(g, 4.60, 4.85))
    if 4.1 < g < 4.62: lid("L", "neutral", (-1, 0), .55)
    bear(loc=(1.92, .10, .885 + .16 * j), turn=mix(-48, -24, go(g, 3.6, 3.95)), sit=not up, gear=on, blow=pop(g, 4.80, 5.0, 1.4) if on else 0, smirk=not on or g < 4.8, brow=mix(6, 16, go(g, 4.4, 4.6)), look=keys(g, (3.4, (0, -.3)), (3.55, (-1, 0)), (4.0, (-1, 0)), (4.15, (0, .8)), (4.5, (0, .8)), (4.65, (-.4, 0))),
         squash=.14 * go(g, 3.42, 3.58) * (0 if up else 1) - .12 * j + .12 * land + .05 * p, arms=pbear(pbear({}, CHEER, j), {"L": (.35, -.45, 1), "R": (-.35, -.45, 1)}, tie), head=(-8 * tie + 12 * p, 0, 9 * ring(g, 4.52, 4, 5)))
    cam(g, (.72, -1.75, 1.60), (1.72, .45, 1.08), (1.08, -1.25, 1.48), (1.84, .42, 1.12), 36, focus=None, shake=.004 * p)
def listing(g, **k):
    """He stands on the foot of the bed with the list; Zeki lies behind him."""
    asleep(aim=breathe(g), **{q: v for q, v in k.items() if q in ("face", "look")})
    for o in thing("bump").children_recursive:                                     # seen edge-on from down here the stars are only dark slivers
        if o.name.startswith("bump star"): o.hide_render = True
def b4(g):  # ve bir liste açıyor.
    reset(True); listing(g); u = pop(g, 5.98, 6.40, 1.2); w = ring(g, 6.35, 3, 5)
    bear(loc=PERCH, turn=-14, gear=True, blow=1, brow=12, look=(-.1, -.6 * go(g, 6.0, 6.3)), arms=pbear(HIDE, PAPER, go(g, 5.80, 6.0)), squash=.05 * w - .04 * go(g, 5.7, 5.95) * (g < 6), head=(6 * go(g, 6.1, 6.4), 0, 0))
    if g > 5.90: hold_list(max(.04, u), -14, tilt=-.10 * abs(w))
    if g > 6.2: lid("L", "neutral", (.4, -1), 1 - .7 * go(g, 6.25, 6.4))
    cam(g, (1.02, -2.35, 1.02), (1.72, .10, .74), (1.12, -2.05, .98), (1.76, .10, .68), 33)
def tickface(g, times): return 6 * toot(g, *times)
def b5(g):  # Küp, tamam. Masa, tamam.
    reset(True); listing(g); t = [7.36, 8.66]; n = sum(min(1, max(0, (g - q) / .13)) for q in t); bear(loc=PERCH, turn=-14, gear=True, blow=1, brow=12, look=(-.2, -.9), arms=PAPER, head=(8 + tickface(g, t), 0, 0), squash=.02 * toot(g, *t))
    hold_list(1, -14, n); k = go(g, 7.80, 8.12); thing("list").rotation_euler.x = .02 * sin(g * 5) - .05 * toot(g, *t); z = mix(.745, .56, k)
    for i, q in enumerate(t): r = thing(f"row{i}"); s = 1 + .14 * ring(g, q, 3, 8) + .06 * go(g, q - .5, q - .3) * (1 - go(g, q + .3, q + .5)); r.scale = (s, 1, s)
    cam(g, (1.72, -1.16, z + .09), (1.955, -.32, z + .03), (1.74, -1.10, z + .07), (1.955, -.32, z + .01), 46, shake=.003 * toot(g, *t))
def b6(g):  # Yatak, tamam.
    reset(True); t = 9.98; wide = go(g, 9.50, 9.66); listing(g, face={"surprised": .5 * wide}); [lid(s, {"surprised": .5}, (.5, -.7), 1 - .9 * wide) for s in "LR" if wide > .1]
    pat = abs(sin((g - 9.28) * 11)) * (1 - go(g, 9.75, 9.85)) * go(g, 9.2, 9.3); hop = .05 * pat
    bear(loc=(PERCH[0], PERCH[1], PERCH[2] + hop), turn=-14, gear=True, blow=1, brow=12, look=(-.5, -.7), arms=PAPER, squash=.06 * (1 - pat) * go(g, 9.2, 9.3) * (1 - go(g, 9.75, 9.85)), head=(tickface(g, [t]), 0, 0))
    b = thing("bed"); b.location.z = -.012 * pat; hold_list(1, -14, 2 + min(1, max(0, (g - t) / .13)), tilt=-.05 * toot(g, t)); q = 1 + .20 * ring(g, t, 3, 8) + .10 * go(g, 9.3, 9.5) * (1 - go(g, 10.3, 10.5)); thing("row2").scale = (q, 1, q)
    cam(g, (1.18, -2.00, .98), (1.70, .15, .74), (1.26, -1.78, .96), (1.72, .15, .72), 34)
def b7(g):  # Son madde: Ev.
    reset(True); listing(g); pen = go(g, 11.36, 11.84); bear(loc=PERCH, turn=-14, gear=True, blow=1, brow=mix(12, 18, go(g, 11.5, 11.7)), look=(-.2, -.9), arms=PAPER, head=(10, 0, 0))
    hold_list(1, -14, 3, pen, tilt=.012 * sin(g * 5)); s = 1 + .16 * ring(g, 11.60, 2.5, 6) + .10 * go(g, 11.2, 11.5); thing("row3").scale = (s, 1, s); z = .175
    cam(g, (1.70, -1.20, z + .27), (1.955, -.32, z + .10), (1.80, -.86, z + .06), (1.965, -.32, z + .01), 44, lens1=48, shake=.005 * toot(g, 11.58))
def bump_flies(g, t):
    b = thing("bump"); v = g - t
    if v > .8: show(("bump",), False); return
    show(("bump",)); b.matrix_basis = Matrix.Translation((.55 * v, 1.0 * v, 2.6 * v - 3.6 * v * v)) @ Matrix.Translation((0, -.3, .7)) @ Euler((-1.6 * v, .9 * v, 0)).to_matrix().to_4x4() @ Matrix.Diagonal((1, 1, 1 - .35 * min(1, v * 3), 1)) @ Matrix.Translation((0, .3, -.7))
def b8(g):  # Yataktan fırlıyorsun:
    reset(True); t = 12.50; d = .46; u = min(1, max(0, (g - t) / d)); land = ring(g, t + d, 3.2, 6)
    if g < t: k = go(g, 12.3, 12.46); asleep(aim={**breathe(g), "head": (.0, -.50 + .3 * k, 1)}, face={"scared": .8}); [lid(s, {"scared": .8}, (.5, -.6), 0) for s in "LR"]
    else:
        x, y = mix(1.55, .42, u), mix(.20, -.42, u); z = .62 * (1 - u) + 4 * .28 * u * (1 - u); a = pmix(FLAIL, {**SHRUG, "head": (0, 0, 1)}, go(g, t + d - .06, t + d + .16)); a = {k: v for k, v in a.items() if u < 1 or k.split(".")[0] not in ("thigh", "shin")}
        zeki((x, y, z), mix(-30, 14, u), {**a, "hair": (.2 * land, .5 * (1 - u) + .3 * land, 1), "chest": (0, .05, 1)}, {".L": -.1, ".R": -.1}, {"scared": 1 - .6 * go(g, t + d, t + d + .2), "surprised": .6 * go(g, t + d, t + d + .2)}, look=(.8 * u, -.3), squat=(.30 * abs(land) if u >= 1 else 0), tall=1 + .08 * (u < 1) * sin(pi * u) - .06 * abs(land)); bump_flies(g, t)
    f = max(0, g - t); bear(loc=(PERCH[0], PERCH[1], PERCH[2] + .10 * abs(ring(g, t, 3, 6))), turn=-14 - 20 * go(g, t + .1, t + .4), gear=True, blow=1 - go(g, t + .1, t + .3), brow=-10 * go(g, t, t + .15), look=(-1 * go(g, t, t + .2), .3), arms=PAPER, lean=-8 * ring(g, t, 2, 5)); hold_list(1, -14 - 20 * go(g, t + .1, t + .4), 3, 1, tilt=-.22 * abs(ring(g, t, 2.4, 4)))
    cam(g, (.18, -4.15, 1.34), (1.00, .10, 1.34), (-.02, -4.05, 1.20), (.90, .05, 1.08), 30, shake=.014 * toot(g, t + d))
def b9(g):  # "Neden ben?!"
    reset(True); show(("bump",), False); say = go(g, 13.44, 13.50) * (1 - go(g, 14.06, 14.16)); jaw = say * (.45 + .55 * abs(sin(g * 13))); e = go(g, 13.80, 13.92); sh = sin(g * 40) * .012 * e
    zeki((.42, -.42, .034), 22, {**pmix(MINE, SHRUG, pop(g, 13.80, 14.0, 1.4)), "head": (.10 * sin(g * 6) + sh, -.06 - .08 * e, 1), "chest": (.04 * sin(g * 7), .03, 1), "hair": (.25 * ring(g, 13.85, 4, 5) + sh * 2, 0, 1)}, {".L": .15, ".R": .15}, {"surprised": .55, "scared": .35}, look=(.75, -.10), talk=jaw, squat=.05 + .04 * sin(g * 8), tall=1 + .03 * e)
    bear(loc=(1.86, .02, .61), turn=-40, gear=True, blow=0, brow=-8, look=(-1, .2), arms=PAPER)
    cam(g, (.62, -2.95, 1.42), (.52, -.42, 1.17), (.66, -2.45, 1.38), (.52, -.42, 1.20), 40, focus=2.3, blur=3.2, shake=.005 * e)
def b10(g):  # Ayı donup kalıyor.
    reset(True); t = 15.10; drop = max(0, g - t); bl = blinks(g, 15.52) > .3
    bear(loc=(1.86, .02, .61), turn=-34, gear=True, blow=0, brow=-6 - 6 * go(g, 14.9, 15.1), look=(-.55, .05), arms=pbear(PAPER, LIMP, go(g, 15.02, 15.2) * .8), squash=.012 * sin(g * 60) * (g < 14.75), head=(0, 0, -6)); mouth("oh")
    if bl: bear_eyes(True)
    at = Vector((1.77, -.28, .86)); hold_list(1, -34 + 25 * drop, 3, 1, at=(at + Vector((0, -.25 * drop, -4.2 * drop * drop))) if g > t else None, tilt=-.9 * drop)
    cam(g, (1.02, -1.55, 1.02), (1.80, .0, .82), (1.24, -1.10, .98), (1.83, .0, .86), 38, focus=1.35, blur=3.2)
def sadbear(g, u): return dict(loc=(1.86, .02, .61), turn=-30, gear=True, blow=0, brow=-16, squash=.012 * sin(g * 5), head=(16 * u, 0, 4 * sin(g * 2.5)))
def b11(g):  # Sonra karnını gösteriyor.
    reset(True); u = go(g, 15.95, 16.2); k = go(g, 16.15, 16.42); tap = .10 * sin((g - 16.5) * 16) * go(g, 16.45, 16.55) * (1 - go(g, 16.95, 17.05))
    show(("thread",)); bear(**sadbear(g, u), look=keys(g, (15.9, (-.55, .05)), (16.1, (0, -.9)), (16.85, (0, -.9)), (17.0, (-.7, .5))), arms=pbear({"L": (.75, -.45, -.75), "R": (-.75, -.45, -.75)}, {"R": (.42, -1, -.85 + tap), "L": (.8, -.3, -.8)}, k)); mouth("frown"); aside(62 * go(g, 15.98, 16.25))
    cam(g, (1.10, -1.42, 1.02), (1.84, .0, .80), (1.30, -1.02, .92), (1.84, .0, .78), 38, focus=1.25, blur=3.2)
def b12(g):  # Düğmesi yok.
    reset(True); show(("thread",)); bear(**sadbear(g, 1), look=(-.4, -.8), arms={"L": (1, -.2, -.45), "R": (-1, -.2, -.45)}); mouth("frown"); w = thing("thread"); w.rotation_euler.z = .06 * sin(g * 4)
    s = 1 + .18 * ring(g, 17.84, 2.6, 5); w.scale = (s, 1, s); w.location = ((1 - s) * 0, 0, .088 * (1 - s))
    cam(g, (1.44, -.72, .80), (1.835, -.05, .785), (1.56, -.52, .77), (1.832, -.05, .775), 42, lens1=50, focus=.62, blur=5, shake=.004 * toot(g, 17.84))
BABY = (-.05, -.15, .034)
def b13(g):  # On yıl önce düşmüş.
    reset(); t = 19.12; sq = go(g, 18.80, t) * (1 - go(g, t + .02, t + .2)); sw = sin(g * 5) * 6; lk = go(g, t + .05, t + .25)
    zeki(BABY, 6 + sw, {"upper_arm.L": (.75, -.45, -.95), "forearm.L": (-.15 - .25 * sq, -1, -.30), "upper_arm.R": (-.75, -.45, -.95), "forearm.R": (.15 + .25 * sq, -1, -.30), "head": (.10 * sin(g * 5) * (1 - lk), -.08 - .12 * lk, 1), "chest": (.03 * sin(g * 5), .02, 1)}, {".L": .3, ".R": .3}, {"happy": 1 - lk, "surprised": .8 * lk}, look=(.3 * lk, -1 * lk), blink=sq, size=.50, buff=.42, arm=1.05, hair=.6, squat=.05 + .05 * sin(g * 10) ** 2)
    a = math.radians(6 + sw); c = Vector(BABY) + Vector((sin(a) * .21, -cos(a) * .21, 0)); r = 1 + .10 * sq
    bear(loc=(c.x, c.y, .17 + .012 * sin(g * 10) ** 2), turn=6 + sw, arms=CHEER if lk > .5 else LIMP, size=.80, squash=-.12 * sq + .05 * ring(g, t, 4, 7), brow=-14 * lk, look=(0, -1 * lk)); mouth("oh" if lk > .3 else "grin" if sq < .3 else "oh")
    if g < t: show(("worn button",)); s = thing("worn button"); s.location = (0, -.0975 - .012 * sq, .088)
    else:
        show(("thread", "button")); v = g - t; b = thing("button"); b.location = (c.x + .02 + .42 * v, c.y - .12 - .50 * v, fall(.31, max(0, v - .10), .038) + .9 * v * math.exp(-6 * v)); b.rotation_euler = (1.4 + 9 * v, 4 * v, 0)
    cam(g, (-.32, -2.35, .74), (.0, -.30, .45), (-.18, -2.00, .62), (.04, -.36, .40), 38)
def roll_x(g): return keys(g, (19.80, -.75), (20.90, .42), (21.45, .52))
def b14(g):  # Yuvarlanmış...
    reset(); u = (g - 19.8) / 1.04; x = mix(-.95, .30, u ** .9); b = thing("button"); show(("button", "gap")); hop = .05 * abs(sin(u * 9)) * (1 - u); b.location = (x, -1.05 + .04 * sin(u * 5), .037 + hop); b.rotation_mode = "QUATERNION"
    b.rotation_quaternion = Euler((math.pi / 2, 0, .10 * sin(u * 9))).to_quaternion() @ Euler((0, 0, -x / .036)).to_quaternion(); thing("ball").location.x = 4
    zeki((BABY[0] - .30, BABY[1] + .55, BABY[2]), 30, {"upper_arm.L": (.5, -1, .1), "forearm.L": (.3, -1, .2), "upper_arm.R": (-.5, -1, .1), "forearm.R": (-.2, -1, .2), "head": (0, -.25, 1)}, face="surprised", look=(1, -.7), size=.50, buff=.42, hair=.6, squat=.35)
    show(("thread",)); bear(loc=(-.02 + .10 * u, -.62, .02 + .04 * abs(sin(g * 16))), turn=30, brow=-16, look=(.9, -.8), arms={"L": (.8, -1, .2), "R": (-.6, -.8, .5)}, lean=14); mouth("oh")
    cam(g, (-.72, -1.88, .15), (-.62, -.95, .20), (.42, -1.86, .16), (.36, -.92, .20), 34, focus=.85, blur=4.5)
def b15(g):  # ve yerdeki çatlaktan
    reset(); show(("button", "gap", "thread")); thing("ball").location.x = 4; t = 21.62; b = thing("button"); q = go(g, 20.84, 21.25); wob = math.radians(15) * sin((g - 21.2) * 17) * go(g, 21.15, 21.3) * (1 - .6 * go(g, 21.3, t)); v = max(0, g - t); x = mix(.40, .60, q)
    b.rotation_mode = "XYZ"; b.location = (x + .05 * v, -1.02, .040 - 2.6 * v * v); b.rotation_euler = (math.pi / 2 + wob, -x / .036 + 5 * v, 0); reach = go(g, 21.15, 21.55)
    bear(loc=(mix(.02, .26, go(g, 20.9, 21.5)), -.80, .034 * (1 - q) + .03 * abs(sin(g * 14)) * (1 - reach)), turn=52, brow=-18, look=(.35, -1), arms={"L": (.5, -1, -.1 - .3 * reach), "R": (-.3, -1, -.15 - .3 * reach)}, lean=22 * reach, head=(12 * reach, 0, 0)); mouth("oh")
    if g > t + .22: b.location.z = -.3
    cam(g, (.80, -2.02, .66), (.50, -.95, .13), (.78, -1.76, .52), (.54, -.98, .09), 38)
def b16(g):  # evin altına kaçmış.
    outside(); l = O["lamp"]; l.location = out((.36, -.55, .27)); l.data.energy = 5; show(("button", "home gap")); t = 22.27; v = max(0, g - t); b = thing("button"); z = fall(.30, v, .034, .42, 7); up = go(g, t + .55, t + .75); b.location = out((.28 + .10 * min(1, v * 1.4), -.40, z)); b.rotation_euler = ((1 - up) * (1.3 + 8 * v) + up * 1.05, (1 - up) * 3 * v, 0)
    glint(G + Vector((.36, -.46, .07)), g, 22.92, .8); b.location.z += .012 * up
    ocam(g, (-.20, -1.80, .15), (.30, -.35, .16), (.16, -1.22, .17), (.36, -.38, .09), 40, focus=None)
def b17(g):  # Yani on yıldır,
    reset(True); u = go(g, 23.44, 23.72); sq = .5 + .5 * sin((g - 23.7) * 12)
    zeki((.42, -.42, .034), 6, {**pmix(SHRUG, FLEX, u), "head": (.10 * u, -.05, 1), "chest": (.02 * sin(g * 5), .03, 1), "hair": (.15 * ring(g, 23.7, 3, 5), 0, 1)}, {".L": .95 * u, ".R": .2}, {"surprised": .55 * u, "happy": .2 * u}, look=(mix(.6, 1, u), mix(-.2, .35, u)), blink=blinks(g, 24.25), arm=1 + .04 * u * sq, buff=1 + (.12 + .12 * sq) * u, twist={"head": 26 * u}, squat=.05)
    bear(loc=(1.96, .02, .61), turn=-52, gear=True, blow=0, brow=-14, look=(-1, .2)); mouth("frown"); show(("thread",))
    cam(g, (.34, -3.00, 1.30), (.74, -.40, 1.18), (.40, -2.70, 1.28), (.76, -.40, 1.20), 38, focus=2.5, blur=4)
def b18(g):  # tek bir düğme için çalışıyorsun.
    reset(True); show(("thread",)); nod = 9 * sin((g - 25.2) * 11) * go(g, 25.15, 25.3) * (1 - go(g, 26.0, 26.2)); one = go(g, 24.50, 24.75) * (1 - go(g, 25.05, 25.3)); sh = go(g, 25.35, 25.55)
    zeki((.62, .02, .034), 46, {**pmix(FLEX, HIPS, go(g, 24.6, 25.1)), "head": (0, -.05 - .06 * go(g, 25.2, 25.4), 1)}, {".L": .6, ".R": .6}, {"cool": go(g, 24.7, 25.0)}, look=(.1, -.5), blink=blinks(g, 25.5), squat=.03)
    bear(loc=(1.62, -.10, .61), turn=-22, gear=True, blow=0, brow=-14, look=keys(g, (24.45, (-.9, .4)), (24.9, (-.9, .4)), (25.1, (0, -.4)), (25.3, (-.6, .3))), arms=pbear({"L": (.75, -.45, -.75), "R": (-.75, -.45, -.75)}, {"R": (-.25, -1, .75), "L": (.75, -.45, -.75)}, one) if one > 0 else pbear({}, {"L": (-.35, -1, -.15), "R": (.35, -1, -.15)}, sh), head=(10 * sh + nod, 0, 6 * sin(g * 3)), squash=.02 * sin(g * 11) * sh); mouth("frown" if g < 25.3 else "grin")
    cam(g, (1.18, -2.75, 1.22), (1.10, .0, 1.08), (1.24, -2.45, 1.14), (1.14, .0, 1.04), 36)
def b19(g):  # Derin bir nefes alıyorsun.
    outside(); q = go(g, 26.55, 27.35) * (1 - go(g, 27.50, 27.90)); blow = go(g, 27.46, 27.56) * (1 - go(g, 27.82, 27.95))
    zeki(out((-.30, -3.0, 0)), 4, {**pmix({"upper_arm.L": (.6, .0, -1), "forearm.L": (.3, -.35, -1), "upper_arm.R": (-.6, .0, -1), "forearm.R": (-.3, -.35, -1)}, {"upper_arm.L": (.95, .25, -.75), "forearm.L": (.55, -.35, -.9), "upper_arm.R": (-.95, .25, -.75), "forearm.R": (-.55, -.35, -.9)}, q), "head": (0, .10 * q - .10 * blow, 1), "chest": (0, .10 * q - .06 * blow, 1), "hair": (.04 * sin(g * 3), 0, 1)}, {".L": .5 + .4 * q, ".R": .5 + .4 * q}, {"cool": .5 * (1 - q), "surprised": .30 * blow}, look=(0, .1), blink=min(1, 1.1 * q) if q > .15 else 0, tall=1 + .035 * q, squat=.04 * (1 - q))
    pb = O["zeki"].pose.bones["chest"]; pb.scale = (1 + .16 * q, 1 + .02 * q, 1 + .22 * q); bpy.context.view_layer.update()
    bear(loc=out((.69, -1.36, FOOT + .15)), turn=-12, gear=True, blow=0, brow=8, look=(-.6, 0), arms=pbear({}, CHEER, .5 + .5 * sin(g * 8)))
    ocam(g, (-.55, -5.60, 1.05), (-.12, -2.6, 1.16), (-.45, -5.15, 1.05), (-.14, -2.6, 1.20), 34, focus=None)
SIDE = (-2.02, -1.42)
def lift_edge(a):
    """Tips the house up: its left edge rises, the right edge stays down."""
    h = thing("home"); piv = Vector((1.6, 0, 0)); R = Matrix.Rotation(a, 4, "Y"); h.matrix_basis = Matrix.Translation(G + Vector((0, 0, FOOT)) + piv) @ R @ Matrix.Translation(-piv) @ Matrix.Diagonal((.8, .8, .8, 1))
GRIP = {"upper_arm.L": (.40, -.72, -.75), "forearm.L": (.05, -.85, -.70), "upper_arm.R": (-.40, -.72, -.75), "forearm.R": (-.05, -.85, -.70)}; CURL = {"upper_arm.L": (.45, -.45, -.9), "forearm.L": (.05, -1, .28), "upper_arm.R": (-.45, -.45, -.9), "forearm.R": (-.05, -1, .28)}
def b20(g):  # Çömeliyorsun.
    outside(); s = pop(g, 28.10, 28.60, 1.1); d = go(g, 28.45, 28.62); zeki(out((*SIDE, 0)), 58, {**pmix({}, GRIP, go(g, 28.15, 28.6)), "head": (0, -.02 - .10 * s, 1), "chest": (0, -.22 * s, 1), "hair": (0, .3 * ring(g, 28.55, 3, 5), 1)}, {".L": .15 + .5 * d, ".R": .15 + .5 * d}, {"cool": .6 * (1 - s), "neutral": 0}, look=(-.1, -.5 * s), squat=.95 * s, blink=blinks(g, 28.75))
    bear(loc=out((.69, -1.36, FOOT + .15)), turn=-40, gear=True, blow=0, brow=8, look=(-1, 0))
    ocam(g, (-2.55, -5.6, .95), (-1.25, -1.1, .98), (-2.45, -5.1, .80), (-1.30, -1.1, .85), 32)
def b21(g):  # Ve itiyorsun.
    outside(); u = go(g, 29.30, 30.20); tr = go(g, 29.15, 29.35); a = math.radians(9.5) * hit(g, 29.45, 30.45) * 1.25 + math.radians(.35) * sin(g * 50) * tr; lift_edge(a); sh = .010 * sin(g * 55) * tr
    zeki(out((SIDE[0] + sh, SIDE[1], 0)), 58, {**pmix(GRIP, CURL, go(g, 29.6, 30.5)), "head": (sh * 2, -.16 + .10 * u, 1), "chest": (sh * 2, -.22 + .12 * u, 1), "hair": (sh * 5, .1, 1)}, {".L": .75, ".R": .75}, {"sad": .75 * tr, "surprised": 0}, look=(0, -.2), blink=.80 * tr, squat=mix(.95, .55, u), buff=1 + .08 * tr)
    ocam(g, (-2.45, -4.45, .72), (-1.45, -1.25, .82), (-2.35, -4.15, .62), (-1.45, -1.25, .92), 34, shake=.010 * tr)
def tremor(g, amp):
    for i, o in enumerate(o for o in bpy.data.collections["Bedroom"].objects if o.name.split(".")[0] in ("book", "book band", "book lean", "globe", "robot", "rocket", "trophy", "small plant", "clock", "mug", "computer", "lamp", "picture", "dino")):
        k = i // 2 if o.name.startswith("book") else i; o.matrix_basis = Matrix.Translation(jit(g, k, amp)) @ base[o][0] @ Matrix.Rotation(amp * 4 * sin(g * 27 + k), 4, "Y")
def b22(g):  # Raflar titriyor.
    reset(True); am = .010 + .012 * go(g, 30.35, 30.8); tremor(g, am); bear(loc=(0, 0, -3)); r = 2.0 * am * sin(g * 9)
    for i, n in enumerate(("trophy", "globe")): t = 30.66 + .14 * i; v = max(0, g - t); o = thing(n); o.matrix_basis = Matrix.Translation((.10 * v, -.75 * v, -4.2 * max(0, v - .12) ** 2)) @ o.matrix_basis @ Matrix.Rotation(-2.8 * v, 4, "X")
    cam(g, (-1.18, -.62, 1.62), (-1.72, 1.9, 1.86), (-1.24, -.34, 1.66), (-1.72, 1.9, 1.84), 34, shake=.014)
def b23(g):  # Dinozor düşüyor.
    reset(True); tremor(g, .012); t, hitb = 31.62, 31.92; v = max(0, g - t); B = (1.66, 1.20, .61); w = ring(g, hitb, 4, 5); d = thing("dino"); z0 = 1.823; top = B[2] + .50
    slide = go(g, 31.28, t); p = Vector((1.68, 1.87 - .20 * slide, z0)); rot = 0
    if g > t: u = min(1, v / (hitb - t)); p = Vector((1.68, 1.67 - .47 * u, z0 + .06 * u - (z0 + .06 - top) * u * u)); rot = 1.8 * u
    if g > hitb: q = g - hitb; p = Vector((1.68 - .9 * q, 1.20 - 1.0 * q, max(.70, top + 1.7 * q - 4.8 * q * q))); rot = 1.8 + 9 * q
    d.matrix_basis = Matrix.Translation(p) @ Matrix.Rotation(rot, 4, "X"); dz = go(g, hitb, hitb + .1)
    show(("thread",)); bear(loc=B, turn=-10 + 8 * sin(g * 9), gear=True, blow=0, brow=-12, look=(0, 1 - 1.4 * dz) if g < hitb + .1 else (.7 * cos(g * 16), .7 * sin(g * 16)), arms=pbear(LIMP, CHEER, .5 + .5 * sin(g * 19)), squash=.24 * abs(w) * dz, head=(-10 * (1 - dz), 12 * w, 0), lean=6 * sin(g * 13)); mouth("oh")
    cam(g, (1.12, -1.30, 1.28), (1.66, 1.35, 1.32), (1.20, -1.05, 1.24), (1.66, 1.35, 1.14), 34, shake=.012 + .02 * toot(g, hitb))
def b24(g):  # Pencereden bulutlar geçiyor.
    reset(True); tremor(g, .006); v = g - 32.30; dn = .9 * v + 2.6 * v * v
    for n, l in O["sky"].items():
        if n in ("hill", "sky low"):
            for o in l: o.location.z -= dn
    for o in bpy.data.collections["Bedroom"].objects:
        if o.name.split(".")[0] in ("house", "roof", "house window", "trunk", "tree"): o.location.z -= dn
    for i in range(6): show((f"puff{i}",)); p = thing(f"puff{i}"); p.location = ((-.95, .75, .1, -.6, .95, -.1)[i], 5.6 + .1 * i, 4.6 + i * 1.15 - 4.6 * max(0, v - .12)); p.scale = (1.0 + .15 * (i % 3),) * 3
    wv = go(g, 32.95, 33.15); show(("thread",)); bear(loc=(-.30, 1.86, 1.03 + .015 * abs(sin(g * 12))), turn=mix(168, 40, go(g, 32.62, 32.9)), gear=True, blow=0, brow=-12, look=keys(g, (32.9, (.5, .3)), (33.2, (.9, .9)), (33.95, (.9, -.6))), arms=pbear(LIMP, CHEER, .5 + .5 * sin(g * 17)), head=(-6, 0, 8 * sin(g * 7)), size=.95); mouth("oh" if g < 33.3 else "grin")
    cam(g, (.28, -.55, 1.66), (.0, 2.0, 1.62), (.20, -.15, 1.66), (.0, 2.0, 1.62), 34, shake=.009)
HOLD_Z = 1.565
def under(g, z=None, tilt=0, x=0.0):
    """Zeki stands under the house and holds it up."""
    h = thing("home"); h.location = G + Vector((x, 0, z if z is not None else HOLD_Z)); h.rotation_euler = (0, tilt, 0)
def b25(g):  # Evi kaldırıyorsun!
    outside(); u = pop(g, 34.20, 34.78, 1.35); sq = mix(.85, .02, min(1, u)) + .10 * abs(ring(g, 34.8, 2, 4)); wob = .035 * ring(g, 34.75, 1.6, 2.0) + .006 * sin(g * 30); cheer = go(g, 35.0, 35.3)
    show([f"low cloud{i}" for i in range(4)]); z0 = 0
    zeki(out((0, 0, 0)), 0, {**UP, "head": (wob, .05 * u, 1), "chest": (-wob, .02, 1), "hair": (0, .35, 1)}, {".L": -.1, ".R": -.1}, {"sad": 1 - go(g, 34.5, 34.8), "happy": go(g, 34.6, 34.9)}, look=(0, 0), blink=.8 * (1 - go(g, 34.5, 34.75)), squat=min(1, max(0, sq)), buff=1.0, arm=mix(1.0, 1.54, min(1, u)), hair=.7)
    hz = ((hand(".L") + hand(".R")) / 2).z + .045; under(g, hz + max(0, u - 1) * .5, wob)
    for i in range(4): c = thing(f"low cloud{i}"); c.location.x += (g - 34) * (.10 if i % 2 else -.10); k = pop(g, 34.45 + .06 * i, 34.9 + .06 * i, 1.2); c.scale = tuple(v * k for v in base[c][0].to_scale())
    show(("thread",)); bear(loc=out((.69, -1.36, hz + .15)), turn=0, gear=True, blow=0, brow=-6, arms=pbear(LIMP, CHEER, .5 + .5 * sin(g * 14)), look=(-.2, -.6)); mouth("oh")
    ocam(g, (-1.0, -6.6, .75), (0, 0, 2.05), (-1.5, -9.8, 1.05), (0, 0, 2.63), 31, shake=.028 * toot(g, 34.75))
def holding(g, **k):
    s = .5 + .5 * sin(g * 6); a = {**UP, "head": (0, 0, 1), "chest": (.01 * sin(g * 9), .02, 1), "hair": (0, .35, 1), **k.pop("aim", {})}
    zeki(out((0, 0, 0)), k.pop("turn", 0), a, {".L": -.1, ".R": -.1}, squat=.03 + .02 * s, arm=1.54, hair=.7, **k); hz = ((hand(".L") + hand(".R")) / 2).z + .045; under(g, hz, .004 * sin(g * 8)); return hz
def b26(g):  # Ayı aşağı atlıyor,
    outside(); hz = holding(g, face={"happy": .5, "surprised": .3 * go(g, 36.5, 36.7)}, look=keys(g, (36.2, (.8, 0)), (36.4, (.9, .5)), (36.95, (.7, -1))), aim={"head": (.12, -.10, 1)}); t, d = 36.42, .50; u = min(1, max(0, (g - t) / d)); z0 = hz + .15; j = go(g, 36.2, 36.38); land = ring(g, t + d, 4, 7)
    z = z0 if g < t else z0 * (1 - u * u) + .30 * 4 * u * (1 - u) * .6
    bear(loc=out((.69, -1.40 - .45 * u, max(.0, z))), turn=-14, gear=True, blow=0, brow=10, look=(0, -.9 if u < 1 else .2), arms=pbear(HIDE, {"L": (1, -.1, .9), "R": (-1, -.1, .9)}, go(g, t - .02, t + .12) * (1 - go(g, t + d, t + d + .15))), squash=.18 * j * (g < t) - .14 * sin(pi * u) + .22 * abs(land), lean=10 * sin(pi * u)); show(("thread",)); mouth("oh" if 0 < u < 1 else "grin")
    ocam(g, (.55, -4.95, .95), (.38, -.8, 1.46), (.62, -4.75, .80), (.42, -.8, .92), 34, shake=.010 * toot(g, t + d))
def b27(g):  # düğmesini kapıyor...
    outside(); O["sun"].data.energy = 2.4; hz = holding(g, face="neutral", look=(.4, -1)); show(("thread", "button")); t = 37.52; run = go(g, 37.10, t); upx = pop(g, 37.66, 37.90, 1.3); b = thing("button")
    bear(loc=out((mix(1.35, .60, run), mix(-1.55, -1.28, run), .05 * abs(sin(g * 17)) * (1 - run) + .07 * min(1, upx) + .03 * abs(sin(g * 12)) * go(g, 37.9, 38.0))), turn=mix(-62, -8, go(g, 37.45, 37.75)), gear=True, blow=0, brow=mix(-10, 4, upx), look=(mix(-.6, .1, upx), mix(-.9, -.5, upx)), lean=26 * go(g, 37.3, t) * (1 - min(1, upx)), arms=pbear({"L": (.5, -.9, -.6), "R": (-.4, -1, -.75)}, {"L": (-.25, -1, .22), "R": (.25, -1, .22)}, min(1, upx)), squash=-.08 * sin(pi * min(1, upx)), head=(6 * upx, 0, 5 * sin(g * 12) * upx)); mouth("grin" if g > t else "oh")
    p = (hands_of_bear("L") + hands_of_bear("R")) / 2; rest = G + Vector((.42, -1.50, .020)); k = go(g, t, t + .08); b.location = rest.lerp(p + Vector((0, -.035, -.012)), k); b.rotation_euler = (mix(.35, pi / 2, min(1, upx)), 0, .3 * sin(g * 9) * upx); b.scale = (1 + .55 * k,) * 3
    glint(b.location + Vector((-.05, -.05, .045)), g, 37.90, 1.1)
    ocam(g, (.40, -2.85, .30), (.62, -1.2, .26), (.46, -2.55, .34), (.60, -1.2, .38), 36)
def b28(g):  # ve sana ilk kez sarılıyor.
    outside(); t = 39.10; h = go(g, 38.75, t); happy = go(g, 39.35, 39.75); sq = .06 * ring(g, t, 3, 5); sway = .03 * sin((g - t) * 3.2) * happy
    hz = holding(g, face={"surprised": .8 * go(g, t - .05, t + .1) * (1 - happy), "happy": .75 * happy}, look=keys(g, (38.4, (.7, -.9)), (39.4, (.7, -.8)), (39.8, (.5, -.5))), blink=1.0 * go(g, 39.75, 39.95) if g > 39.75 else blinks(g, 38.6), aim={"head": (.10 + .16 * happy + sway, -.10, 1), "chest": (sway + .03 * sq, .02, 1)})
    show(("worn button",)); squeeze = .05 * sin((g - t) * 7) * happy; z = mix(.02, .60, h) + .25 * sin(pi * h)
    bear(loc=out((mix(1.0, .335 + sway * .5, h), mix(-.60, -.17, h), z)), turn=mix(-40, -58, h), gear=True, blow=0, brow=-10 * (1 - happy) - 4, look=(-.4, .6), arms=pbear({"L": (.8, -.8, .5), "R": (-.6, -.9, .5)}, {"L": (-.30, -1, .05 + squeeze), "R": (-.05, -1, .25)}, h), head=(-4, -16 * happy - 60 * sway, 10 * happy), squash=-.05 * sin(pi * h) + squeeze * .4); mouth("grin")
    if happy > .4: bear_eyes(True)
    ocam(g, (1.0, -4.05, .92), (.34, -.10, .88), (.72, -2.70, 1.06), (.14, -.10, 1.10), 36)
def b29(g):  # Evi yavaşça yerine bırakıyorsun.
    outside(); u = go(g, 40.75, 42.25); a = math.radians(11) * (1 - u); lift_edge(a); t = 42.27; tip = go(g, 42.38, 42.6)
    p = pmix(pmix(CURL, GRIP, u), {"upper_arm.L": (.5, -.6, -.55), "forearm.L": (.2, -1, .35), "upper_arm.R": (-.6, .0, -1), "forearm.R": (-.3, -.35, -1)}, tip); pat = .10 * sin((g - 42.6) * 18) * go(g, 42.5, 42.6)
    zeki(out((*SIDE, 0)), 58, {**p, "forearm.L": tuple(Vector(p["forearm.L"]) + Vector((0, 0, pat))), "head": (.05 * tip, -.10 - .10 * u + .16 * tip, 1), "chest": (0, -.12 - .10 * u + .22 * tip, 1), "hair": (0, .05 * sin(g * 4), 1)}, {".L": mix(.7, .05, tip), ".R": .5}, {"cool": .55 * u, "happy": .45 * tip}, look=(0, -.6 + .4 * tip), blink=blinks(g, 41.3, 42.55), squat=mix(mix(.40, .95, u), .05, tip))
    show(("worn button",)); bear(loc=out((-2.60, -1.95, .035 * abs(sin(g * 5)))), turn=48, gear=True, blow=0, brow=6, look=(.4, .3), arms={"L": (.55, -.9, mix(.6, -.3, u)), "R": (-.55, -.9, mix(.6, -.3, u))}, head=(0, 0, 5 * sin(g * 3))); mouth("grin" if u > .9 else "oh")
    ocam(g, (-2.75, -5.3, .85), (-1.35, -1.1, 1.05), (-2.65, -4.9, .80), (-1.45, -1.1, .90), 32, shake=.006 * toot(g, t))
SPOT = (.36, -.86, 0)
def proud(g):  # he stands on the rug, hands on hips; the two next shots keep his last pose, whatever frame a render starts from
    zeki((-.42, -.35, .034), 22, {**HIPS, "head": (.08 * sin(g * 5), -.06, 1), "chest": (.03 * sin(g * 5), .02, 1)}, {".L": .8, ".R": .8}, {"happy": .7, "cool": .3}, look=(.6, -.8), squat=.05 + .03 * sin(g * 9))
def b30(g):  # Tam o anda, düdüğü
    reset(True); show(("gap", "worn button")); thing("ball").location.x = 4; thing("bump"); h = abs(sin((g - 42.85) * 8.5)); off = 43.62; w = go(g, off, off + .10)
    bear(loc=(SPOT[0], SPOT[1], .10 * h * (1 - go(g, 43.7, 43.85))), turn=14 + 10 * sin(g * 6), gear=True, blow=0, brow=mix(6, -12, w), look=keys(g, (43.6, (0, .2)), (43.78, (.8, -.6))), arms=pbear(CHEER, {"L": (.8, -.9, .1), "R": (-.8, -.7, .4)}, go(g, 43.68, 43.85)), squash=.10 * (1 - h) - .04, head=(0, 8 * sin(g * 8), 0)); mouth("grin" if g < 43.7 else "oh")
    proud(g)
    if g > off: no_whistle(); loose(g - off, Vector((SPOT[0] + .05, SPOT[1] - .16, .30)), Vector((.60, -1.02, .04)), .60)
    cam(g, (.55, -3.60, .95), (.0, -.60, .84), (.62, -3.05, .72), (.10, -.66, .74), 32)
def loose(v, a, b, T1):
    show(("whistle loose",)); w = thing("whistle loose"); u = min(1, v / T1); w.location = a.lerp(b, u); w.location.z = mix(a.z, b.z, u * u) + .10 * 4 * u * (1 - u) * (u < 1); w.rotation_euler = (3.5 * v, 6 * v, 2 * v)
def b31(g):  # çatlaktan aşağı düşüyor.
    reset(True); show(("gap", "worn button")); thing("ball").location.x = 4; proud(1316 / 30); t = 44.74; reach = go(g, 44.05, 44.5); A, B2 = Vector((.44, -1.03, .20)), Vector((.60, -1.02, .034))
    no = go(g, 44.95, 45.2); bear(loc=(mix(.20, .30, reach), -.84, 0), turn=50, gear=True, blow=0, brow=-16, look=(.35, -1), arms={"L": (.5, -1, -.15 - .3 * reach), "R": (-.3, -1, -.15 - .3 * reach)}, lean=20 * reach - 6 * no, head=(14 * reach, 0, 0), squash=.05 * ring(g, t + .15, 3, 5)); no_whistle(); mouth("oh")
    show(("whistle loose",)); w = thing("whistle loose"); u = min(1, (g - 43.9) / .30); hop = min(1, max(0, (g - 44.2) / .26)); v = max(0, g - t); w.location = A.lerp(B2, u) if u < 1 else B2 + Vector((.02 * hop, 0, .07 * 4 * hop * (1 - hop))); w.location.z -= 3.0 * v * v
    w.rotation_euler = (.3 + 2.5 * (1 - u), .35 * sin((g - 44.46) * 18) * (hop >= 1) * (1 - go(g, 44.5, t + .1)) + 4 * (1 - u) + 1.3 * go(g, t - .05, t + .2), .4)
    if g > t + .28: show(("whistle loose",), False)
    cam(g, (.84, -1.98, .62), (.50, -.95, .13), (.80, -1.78, .56), (.48, -.94, .15), 38, shake=.004 * toot(g, t + .3))
def b32(g):  # Ayı sana bakıyor.
    reset(True); show(("gap", "worn button")); thing("ball").location.x = 4; proud(1316 / 30); u = go(g, 46.05, 46.55); sm = g > 46.75
    bear(loc=(.30, -.84, 0), turn=mix(40, -6, u), gear=True, blow=0, smirk=sm, brow=mix(-14, -4, u), look=(mix(.35, -.15, u), mix(-1, .65, u)), head=(mix(14, -8, u), 0, 6 * go(g, 46.6, 46.8)), squash=.01 * sin(g * 5), arms=pbear({}, {"L": (.35, -1, -.35), "R": (-.35, -1, -.35)}, go(g, 46.5, 46.75))); no_whistle(); mouth("frown") if not sm else None
    if .3 < blinks(g, 46.02, 46.68): bear_eyes(True)
    cam(g, (.24, -1.82, .52), (.30, -.84, .28), (.24, -1.52, .47), (.30, -.84, .30), 40, focus=.82, blur=4.5)
def b33(g):  # Sen ayıya bakıyorsun.
    reset(True); thing("ball").location.x = 4; u = go(g, 47.45, 47.85); tw = max(0, sin(g * 34)) * .5 * go(g, 48.25, 48.35) * (1 - go(g, 48.8, 48.9)); f = {"cool": .70 * u, "sad": .55 * u}; lk = keys(g, (47.1, (.1, .1)), (47.5, (.1, .1)), (47.8, (.75, -.95)), (48.95, (.75, -.95)))
    zeki((-.42, -.35, .034), 16, {**DOWN, "head": (.05 * u, -.05 - .10 * u, 1), "chest": (0, .02 - .04 * u, 1), "hair": (.02 * sin(g * 3), 0, 1)}, {".L": .3, ".R": .3}, f, look=lk, blink=blinks(g, 48.05), squat=.03 + .01 * sin(g * 4)); lid("L", f, lk, max(tw, blinks(g, 48.05))); bear(loc=(0, 0, -3))
    cam(g, (.02, -2.50, 1.20), (-.38, -.40, 1.22), (-.06, -2.05, 1.22), (-.38, -.40, 1.26), 42, focus=1.8, blur=3.4)
def b34(g):  # "Bir on yıl daha?"
    reset(True); show(("gap", "worn button")); thing("ball").location.x = 4; un = pop(g, 49.45, 49.90, 1.1); wag = 12 * abs(sin((g - 49.6) * 9)) * go(g, 49.6, 49.7) * (1 - go(g, 50.3, 50.5)); t = 50.42; f = hit(g, t, t + .62); bounce = ring(g, t + .62, 3, 7); pull = go(g, 49.10, 49.4)
    L = (.40, -1.36, .0); bear(loc=(L[0], L[1], .02 * abs(ring(g, t + .62, 3, 6)) + .16 * go(g, 49.0, 49.12) * 0), turn=-26, gear=True, blow=0, smirk=True, brow=4 + wag, look=(-.7, .8), arms=pbear(HIDE, PAPER, pull), head=(-6, 0, 5 * sin(g * 6)), size=1.0); no_whistle()
    if g > 49.12: hold_list(max(.04, un * .30), -26); [show((f"row{i}",), False) for i in range(4)]; show(("next",), un > .82); thing("list").location += Vector((.02, -.05, 0))
    stare = go(g, 50.05, 50.2); z = zeki((-.42, -.35, .034), 16, {**pmix(DOWN, {"upper_arm.L": (.5, -.05, -1), "forearm.L": (.15, -.05, -1), "upper_arm.R": (-.5, -.05, -1), "forearm.R": (-.15, -.05, -1)}, stare), "head": (0, -.10 * (1 - stare), 1), "hair": (0, .3 * f + .2 * bounce, 1)}, {".L": .2, ".R": .2}, {"cool": .5 * (1 - stare), "surprised": .7 * stare * (1 - f), "sad": .25 * f}, look=(.75 * (1 - stare), -.9 * (1 - stare)), blink=1 if g > t + .5 else blinks(g, 49.6))
    z.rotation_euler.x = -math.radians(86) * f + math.radians(5) * abs(bounce) * (g > t + .62); z.location.z = .034 + .17 * f; bpy.context.view_layer.update()
    cam(g, *(((.10, -2.75, .46), (.36, -1.30, .33), (.16, -2.50, .42), (.36, -1.30, .31)) if NOW[0] < 50 else ((.30, -4.05, .92), (-.06, -.35, .66), (.36, -4.05, .80), (-.04, -.35, .54))), 36, shake=.016 * toot(g, t + .62))
def b35(g): b34(g)

ACT2 = [v for k, v in sorted(((int(k[1:]), v) for k, v in globals().items() if k[0] == "b" and k[1:].isdigit()))]
def draw(g):
    i = next((i for i, s in enumerate(SHOT) if g < s["end"] - 1e-6), len(SHOT) - 1); NOW[:] = SHOT[i]["start"], SHOT[i]["end"]; thing("button").rotation_mode = "XYZ"; thing("button").scale = (1, 1, 1); aside(0 if i < 11 else 62); O["lamp"].data.energy = 0 if O.get("night") is False else 16; ACT2[i](g)

if __name__ == "__main__":
    out_dir, size, sp, fps = sys.argv[1], [int(v) for v in sys.argv[2].split("x")], int(sys.argv[3]), int(sys.argv[4]); os.makedirs(out_dir, exist_ok=True); want = None
    part, parts = [int(v) for v in (sys.argv[5] if len(sys.argv) > 5 else "1/1").split("/")]; n = round(END * fps)
    if len(sys.argv) > 6 and sys.argv[6] == "at": todo = [round(float(v) * fps) for v in sys.argv[7:]]
    else: a, b = (float(v) for v in sys.argv[6:8]) if len(sys.argv) > 7 else (0, END); todo = [f for f in range(n) if a <= f / fps < b]
    cut = [len(todo) * i // parts for i in range(parts + 1)]; ready2(*size, sp)
    mine = [f for f in todo[cut[part - 1]:cut[part]] if not os.path.exists(f"{out_dir}/f{f:05d}.png")]
    for s in SHOT:                                                     # some shots keep what an earlier shot left standing: play every earlier shot's last frame first
        if mine and s["end"] * fps <= mine[0] + 1e-6: draw((math.ceil(s["end"] * fps - 1e-6) - 1) / fps)
    for f in todo[cut[part - 1]:cut[part]]:
        p = f"{out_dir}/f{f:05d}.png"
        if os.path.exists(p): continue
        t = time.time(); draw(f / fps); t2 = time.time(); T.render(out_dir + f"/.part{part}.png"); os.replace(out_dir + f"/.part{part}.png", p); print(f"FRAME {f} pose {t2 - t:.2f} total {time.time() - t:.2f}", flush=True)
    print("PART DONE", flush=True)
