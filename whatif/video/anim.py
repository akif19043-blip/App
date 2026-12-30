"""The film in motion. Each shot is a function of time g (seconds in the film), so any frame can be made on its own.
python3 anim.py out_dir WxH samples fps [part/parts] [from to]      frames that exist already are skipped"""
import json, os, sys, time
from shots import *

SHOT = json.load(open(HERE + "/shots.json")); END = SHOT[-1]["end"]
pi, sin, cos = math.pi, math.sin, math.cos

# ---------- timing ----------
def go(g, a, b): u = min(1, max(0, (g - a) / (b - a))); return u * u * (3 - 2 * u)                 # soft start, soft stop
def hit(g, a, b): u = min(1, max(0, (g - a) / (b - a))); return u * u * u                             # speeds up into the end
def pop(g, a, b, over=1.7):                                                                          # goes a little too far, comes back
    u = min(1, max(0, (g - a) / (b - a))) - 1; return 1 + (over + 1) * u ** 3 + over * u * u
def ring(g, a, freq=9, fade=7): return 0 if g < a else sin((g - a) * freq * 2 * pi) * math.exp(-(g - a) * fade)       # wobble after a knock
def mix(a, b, u): return a + (b - a) * u if not isinstance(a, (tuple, list)) else tuple(p + (q - p) * u for p, q in zip(a, b))
def keys(g, *ks):
    """keys(g, (time, value), ...) glides through the values."""
    if g <= ks[0][0]: return ks[0][1]
    for (a, p), (b, q) in zip(ks, ks[1:]):
        if g <= b: return mix(p, q, go(g, a, b))
    return ks[-1][1]
DOWN = {"upper_arm.L": (.75, -.05, -1), "forearm.L": (.35, -.30, -1), "upper_arm.R": (-.75, -.05, -1), "forearm.R": (-.35, -.30, -1), "head": (0, 0, 1), "spine": (0, 0, 1), "chest": (0, 0, 1), "hair": (0, 0, 1)}
def pmix(a, b, u): a, b = {**DOWN, **a}, {**DOWN, **b}; return {n: mix(tuple(Vector(a.get(n, b[n])).normalized()), tuple(Vector(b.get(n, a.get(n))).normalized()), u) for n in {**a, **b}}
def pkeys(g, *ks):
    if g <= ks[0][0]: return pmix(ks[0][1], ks[0][1], 0)
    for (a, p), (b, q) in zip(ks, ks[1:]):
        if g <= b: return pmix(p, q, go(g, a, b))
    return pmix(ks[-1][1], ks[-1][1], 0)
def cam(g, i, l0, t0, l1, t1, lens, shake=0, **k):
    s = SHOT[i]; u = (g - s["start"]) / (s["end"] - s["start"]); u = u + .10 * sin(2 * pi * u) * -1 / 1.0 * .5
    j = Vector((sin(g * 71), sin(g * 57 + 1), sin(g * 83 + 2))) * shake
    T.camera(Vector(mix(l0, l1, u)) + j, Vector(mix(t0, t1, u)) + j * .7, lens, **k)
def twist_about(objs, at, M):
    q = Matrix.Translation(at) @ M @ Matrix.Translation(-Vector(at))
    for o in objs: o.matrix_basis = q @ o.matrix_basis
def blinks(g, *at): return max([0] + [max(0, 1 - abs(g - a) / .075) for a in at])
def toot(g, *at): return max([0] + [math.exp(-(g - a) * 9) for a in at if g >= a])                  # bear puffs into the whistle

# ---------- shots ----------
def a1(g):  # Ya oyuncak ayın seni
    reset(); u = pop(g, 0, .42, 1.4); sway = sin(g * 4.6) * .05
    low = {"upper_arm.L": (.45, -.25, -1), "forearm.L": (-.55, -1, -.55), "upper_arm.R": (-.45, -.25, -1), "forearm.R": (.55, -1, -.55)}
    tilt = keys(g, (0, 0), (.5, .16), (1.0, -.10), (1.35, -.05))
    zeki((.05, -.10, .034), 8 + 3 * sin(g * 3), {**pmix(low, HOLD, u), "head": (tilt, -.10 + .05 * u, 1), "chest": (sway, .02, 1), "hair": (-tilt * 1.2 + ring(g, .4, 3, 4) * .3, 0, 1)}, face={"happy": .35 * go(g, .5, .9)}, look=(-.1, -1), blink=blinks(g, .72), squat=.18 * (1 - u) + .04 * sin(g * 5) + .04)
    bear(loc=(-.02 + sway * .5, -.53, .56 + .14 * u), turn=8 + 10 * sin(g * 4), size=1.02, arms=LIMP, head=(0, 7 * sin(g * 4.6), 0), lean=6 * ring(g, .35, 3, 4))
    cam(g, 0, (-.42, -3.35, 1.45), (.02, -.2, 1.18), (-.26, -2.75, 1.36), (.02, -.2, 1.20), 38, focus=2.6, blur=3)
def a2(g):  # 10 yıldır gizlice eğitiyorsa?
    reset(); away = go(g, 1.62, 1.86) * (1 - go(g, 2.52, 2.66)); sus = go(g, 2.62, 2.78); sly = 1.98 <= g < 2.60
    zeki((.05, -.10, .034), 8 - 5 * away, {**HOLD, "head": (.16 * away - .06 * sus, -.05 - .10 * sus, 1), "hair": (-.15 * away + .2 * ring(g, 2.62, 3, 5), 0, 1), "chest": (.03 * sin(g * 4), .02, 1)}, face={"cool": .9 * away, "surprised": .30 * sus}, look=(mix(-.1, 1, away), mix(-1, .4, away)), blink=blinks(g, 1.66), squat=.05 + .03 * sin(g * 5), twist={"head": -14 * away})
    k = go(g, 1.98, 2.12) * (1 - go(g, 2.56, 2.62))
    bear(loc=(-.02, -.53, .70), turn=8 - 6 * k, size=1.02, smirk=sly, brow=16 * k, look=(0 - .5 * k, .8 * k), arms=pbear(LIMP, {"L": (.6, -.8, .3), "R": (-1, -.3, -.5)}, k * go(g, 2.1, 2.3)), head=(-10 * k, 12 * k, 14 * k))
    cam(g, 1, (-.26, -2.35, 1.04), (0, -.4, 1.18), (-.18, -1.85, 1.03), (0, -.4, 1.12), 40, focus=1.6, blur=2.6)
def pbear(a, b, u): return {s: mix(tuple(Vector(a.get(s, coach.REST[s])).normalized()), tuple(Vector(b.get(s, coach.REST[s])).normalized()), u) for s in ("L", "R")}
def breathe(g, amt=1.0):
    b = thing("bump"); q = 1 + .035 * amt * sin(g * 4.4); b.matrix_basis = Matrix.Translation((0, 0, .56 * (1 - q))) @ Matrix.Diagonal((1, 1, q, 1))
    return {**SLEEP, "head": (.05 * sin(g * 2.2), -.50 - .035 * sin(g * 4.4), 1)}
def a3(g):  # Her gece sen uyurken
    reset(True); asleep(aim=breathe(g)); up = g > 3.62; j = go(g, 3.62, 3.78) * (1 - hit(g, 3.78, 3.92)); land = ring(g, 3.92, 4, 9)
    crouch = .16 * go(g, 3.48, 3.60) * (0 if up else 1)
    look = keys(g, (3.10, (0, -.2)), (3.3, (-1, 0)), (3.46, (-1, 0)), (3.56, (0, .3)), (3.95, (.0, 0)), (4.08, (-1, .1)))
    bear(loc=(1.84, .12, .885 + .20 * j), turn=mix(-52, -28, go(g, 3.62, 3.9)), sit=not up, smirk=g > 3.95, brow=12 * go(g, 3.9, 4.05), look=look, squash=crouch - .14 * j + .12 * land, arms=pbear({}, CHEER, j), head=(0, 0, 10 * sin(g * 3)))
    cam(g, 2, (-.42, -1.25, 1.98), (1.45, 1.05, .92), (-.10, -1.28, 1.80), (1.56, .85, .96), 34)
def a4(g):  # düdüğünü takıyor
    reset(True); t = [4.86, 5.08]; p = toot(g, *t); asleep(aim={**breathe(g), "head": (.05 * ring(g, 4.88, 6, 6), -.50, 1)}, face={"sad": .5 * go(g, 4.88, 4.96)}); u = pop(g, 4.42, 4.70, 1.6)
    bear(loc=(1.94, .16, .90 + .03 * p), turn=-30, gear=True, smirk=g < 4.6, blow=min(1.05, u), brow=mix(4, 16, go(g, 4.7, 4.86)), squash=.07 * p - .05 * go(g, 4.70, 4.84) * (g < 4.86), head=(-10 * go(g, 4.7, 4.84) + 14 * p, 0, 4 * sin(g * 60) * p), arms=pbear({"R": (.35, -1, -.55), "L": (.8, -.3, -.7)}, {"R": (.55, -1, .55), "L": (1, -.25, .1)}, u))
    cam(g, 3, (1.00, -1.42, 1.55), (1.72, .50, 1.13), (1.12, -1.10, 1.50), (1.78, .50, 1.13), 36, shake=.004 * p, focus=1.75, blur=3.2)
FRONT = {"upper_arm.L": (.45, -1, -.35), "forearm.L": (.02, -1, .15), "upper_arm.R": (-.45, -1, -.35), "forearm.R": (-.02, -1, .15)}
REACH = {"upper_arm.L": (.25, -.75, -.8), "forearm.L": (.05, -.7, -.9), "upper_arm.R": (-.25, -.75, -.8), "forearm.R": (-.05, -.7, -.9)}
def coach_calls(g, loc, turn, beats, size=1.0, hop=.05):
    """The bear drills: arm down on every beat, whistle, little hop."""
    p = toot(g, *beats); bear(loc=(loc[0], loc[1], loc[2] + hop * p), turn=turn, gear=True, brow=14, size=size, squash=-.06 * p + .03 * sin(g * 7), arms=pbear({"L": (.4, -.8, .9), "R": (-.8, -.4, -.6)}, {"L": (.6, -.9, 0), "R": (-.8, -.5, .5)}, p), head=(8 * p, 0, 0))
def a5(g):  # İlk gece, bir küp kaldırıyorsun
    reset(True); sz = .62; up = pop(g, 6.52, 6.98, 1.1); fr = go(g, 6.20, 6.56); sq = keys(g, (5.36, .15), (5.80, .95), (6.15, 1.0), (6.62, .25), (6.75, .30), (7.0, .06)); tr = go(g, 6.6, 6.9) * .035
    walk = 1 - go(g, 5.36, 5.62); shake = sin(g * 62) * tr
    p = pkeys(g, (5.36, FRONT), (5.80, REACH), (6.12, REACH), (6.52, FRONT), (6.98, UP)); p = {**p, "head": (shake + .05 * sin(g * 3), -.12 * (1 - up), 1), "chest": (shake * 1.5, -.30 * sq, 1), "hair": (shake * 3, 0, 1)}
    zeki((.18 + shake * .2, -.15 + .10 * walk, .034), 6, p, {".L": .15, ".R": .15}, {"sad": .35 * go(g, 6.45, 6.7) * (1 - go(g, 6.9, 7.1)), "happy": .25 * go(g, 6.95, 7.1)}, blink=1, size=sz, buff=.50, arm=1 + .55 * go(g, 6.4, 6.95), hair=mix(1, .55, go(g, 6.62, 6.95)), squat=sq, tall=1 - .05 * ring(g, 6.98, 4, 6))
    c = thing("cube"); show(("cube",)); held = (hand(".L") + hand(".R")) / 2 + Vector(mix((0, -.05, .0), (0, -.02, .19), go(g, 6.62, 6.98)))
    c.location = Vector((.20, -.62, .20)).lerp(held, go(g, 6.10, 6.24)); c.scale = (1.7,) * 3; c.rotation_euler = (0, .10 * up + shake * 2, .25 * up)
    coach_calls(g, (-.56, -.30, .034), 38, (5.55, 6.10, 6.62))
    cam(g, 4, (-.45, -3.10, .62), (-.10, .0, .56), (-.28, -2.75, .55), (-.10, .1, .86), 36)
def a6(g):  # Birinci yıl, masayı
    reset(True); u = pop(g, 8.10, 8.42, 1.5); sq = mix(.85, .04, u) + .04 * sin(g * 30) * (g < 8.1); lean = .10 * ring(g, 8.30, 2.2, 2.2); tr = .012 * sin(g * 55)
    zeki((-.05, -.10, .034), 4, {**UP, "head": (tr * 3 - lean, 0, 1), "chest": (lean, .02, 1), "hair": (lean, 0, 1)}, {".L": 0, ".R": 0}, {"sad": .45 * go(g, 7.7, 8.05) * (1 - go(g, 8.15, 8.4)), "happy": .35 * go(g, 8.3, 8.5)}, blink=1, size=.76, buff=.72, arm=mix(1.38, 1.6, u), hair=.42, squat=sq)
    top = (hand(".L") + hand(".R")) / 2; d = Vector((.20 + 1.69 + (top.x + .05) * .8, -.10 - 1.56, top.z + .055 - .67)); move(O["desk"], d); at = Vector((top.x, top.y, top.z))
    for i, o in enumerate(O["desk"][1:]):                                              # things on it jump when he shoves
        b = abs(ring(g, 8.34 + .02 * (i % 3), 2.3, 3.6)) * (.10 if i < 3 else .05); o.location.z += b; o.rotation_euler.y += b * (1.6 if i % 2 else -1.6)
    twist_about(O["desk"], at, Matrix.Rotation(-lean * 1.1 + tr, 4, "Y")); thing("chair").location.x = -2.0
    coach_calls(g, (-1.16, -.55, .034), 42, (7.45, 8.08, 8.50))
    cam(g, 5, (-.62, -4.00, .62), (-.12, .1, .98), (-.42, -4.35, .60), (-.08, .1, 1.20), 34, shake=.012 * toot(g, 8.36))
STEP = .33
def carry(g, still=1.0):
    """Walks off with the bed, asleep in it."""
    L = mix(.30, .67, pop(g, 9.02, 9.50, 1.3)); w = go(g, 9.35, 9.6); ph = (g - 9.35) / STEP * pi; bob = .035 * abs(sin(ph)) * w; roll = .035 * sin(ph) * w * still
    d = go(g, 9.35, 9.7) * .15 + max(0, g - 9.55) * .34; x, y = -.02 + .88 * d, .42 - .47 * d; lift = L + bob
    b = thing("bed"); b.location, b.rotation_euler = (x, y, lift), (0, 0, math.radians(62)); aim = dict(WALKBED); aim["head"] = (.06 * sin(ph), -.50 + .05 * sin(2 * ph), 1); aim["hair"] = (.2 * sin(ph + 1), -.3, 1)
    for s, q in ((".L", ph), (".R", ph + pi)):
        sw, kn = .30 * sin(q) * w, max(0, cos(q)) * .75 * w; aim["thigh" + s] = (.08 if s == ".L" else -.08, 1, -sw); aim["shin" + s] = (0, 1, kn - sw * .3); aim["foot" + s] = (0, .1 + kn * .6, -1)
    asleep(at=(x, y), lift=lift, yaw=62, aim=aim, curl={".L": .8, ".R": .8}, thigh=(.72 + L - .38) / .32, face={"happy": .25 + .2 * sin(g * 4)})
    breathe(g, .8); return Vector((x, y, lift)), ph, w
def a7(g):  # Beşinci yıl, yatağı...
    reset(True); at, ph, w = carry(g); h = abs(sin(ph + .4)) * w
    p = toot(g, 9.0, 9.68, 10.01); bear(loc=(-1.34 + .30 * go(g, 9.35, 10.25), -.80, .034 + .07 * h), turn=mix(40, 66, w), gear=True, brow=14, squash=-.05 * h + .03 * (1 - h) * w, arms=pbear(GO, {"L": (.7, -.9, -.1), "R": (-.5, -.4, .9)}, p), head=(8 * p, 0, 8 * sin(ph) * w))
    cam(g, 6, (-.62, -4.10, .62), (.0, .1, .84), (-.10, -4.35, .82), (.22, .1, 1.06), 32, shake=.010 * w * toot((g - 9.35) % STEP, 0))
def a8(g):  # içindeyken!
    reset(True); at, ph, w = carry(g, .5); h = abs(sin(ph)); up = Matrix.Rotation(math.radians(62), 3, "Z") @ Vector((0, 1.03, 1.02))
    bear(loc=at + up + Vector((0, 0, .10 * h)), turn=26 + 10 * sin(ph), gear=True, brow=14, squash=-.08 * h + .05 * (1 - h), arms=pbear(CHEER, {"L": (.4, -.2, 1), "R": (-.4, -.2, 1)}, h), head=(0, 8 * sin(ph), 0))
    a = Vector((at.x, at.y, .67)) - Vector((.25, .25, .67)); cam(g, 7, Vector((.95, -1.75, 2.42)) + a, Vector((-.22, .45, 1.72)) + a, Vector((.72, -1.35, 2.36)) + a, Vector((-.30, .48, 1.76)) + a, 36)
BUZZ = 12.50
def a9(g):  # Bu sabah alarmı susturuyorsun
    reset(); show(("bump",)); buzz = g < BUZZ; k = sin(g * 95) * buzz; raise_ = go(g, 11.95, 12.30); slam = hit(g, 12.40, BUZZ); nod = keys(g, (11.25, .10), (11.50, -.03), (11.78, .16), (12.0, .05), (12.4, -.02), (12.5, .12))
    out = {"upper_arm.R": (-1, .10, -.12), "forearm.R": (-1, .75, -.42)}; rest = {"upper_arm.R": (-.55, -.2, -1), "forearm.R": (.1, -1, -.2)}; high = {"upper_arm.R": (-1, .10, .85), "forearm.R": (-.35, .35, 1)}
    p = pmix(pmix(rest, high, raise_), out, slam); p = {**p, **SIT, "head": (nod - .12 * slam, -.18 + .10 * raise_ - .06 * slam, 1), "chest": (.04 - .16 * slam, 0, 1), "hair": (.15 * ring(g, BUZZ, 4, 5) + .05 * sin(g * 95) * buzz, 0, 1), "upper_arm.L": (.6, -.3, -1), "forearm.L": (-.3, -1, -.3)}
    zeki((1.46, 1.34, -.05), 0, p, {".R": .1 + .4 * raise_ * (1 - slam)}, face={"sad": 1 - .4 * raise_}, blink=mix(.95, .62, go(g, 11.4, 11.9)), look=(-.6 * go(g, 11.8, 12.1), -.4))
    c = thing("clock"); sq = go(g, BUZZ - .02, BUZZ + .03) * .45 * (1 - .35 * go(g, BUZZ + .05, BUZZ + .2)); c.location = c.location + Vector((.012 * k, 0, .012 * abs(sin(g * 47)) * buzz)); c.rotation_euler.y += .10 * k; c.scale = (1.35 * (1 + .4 * sq), 1.35 * (1 + .4 * sq), 1.35 * (1 - sq))
    bear(loc=(2.12, 1.34, .66), sit=True, turn=-22, look=(-1, .1), smirk=g > 12.62, brow=8 * go(g, 12.6, 12.7))
    cam(g, 8, (.52, -1.30, 1.32), (1.24, 1.5, 1.08), (.70, -.98, 1.28), (1.18, 1.5, 1.06), 33, shake=.022 * toot(g, BUZZ))
WALL = 13.16
def a10(g):  # Saat duvara gömülüyor
    reset(); show(("bump",)); hitx = g >= WALL; rec = go(g, WALL + .03, WALL + .22); own = go(g, 13.80, 13.98)
    swat = {"upper_arm.R": (-1, -.55, -.75), "forearm.R": (-1, -.35, -.35)}; after = {"upper_arm.R": (-1, -.25, -.20), "forearm.R": (-.45, -.5, 1)}
    p = pmix(pmix(swat, after, pop(g, WALL, WALL + .28, 1.2)), {"upper_arm.R": (-.75, -.75, -.40), "forearm.R": (-.05, -.35, 1)}, own); p = {**p, **SIT, "head": (.10 * rec - .16 * own + .02 * sin(g * 5), .05 * rec - .10 * own, 1), "hair": (.4 * ring(g, WALL + .02, 4, 5), 0, 1), "chest": (.05 * rec, 0, 1), "upper_arm.L": (.6, -.3, -1), "forearm.L": (-.3, -1, -.3)}
    zeki((1.80, 1.30, -.05), -28, p, {".R": .35 * (1 - rec) + .35 * own * (.5 + .5 * sin(g * 30))}, face={"sad": 1 - rec, "surprised": rec * (1 - .15 * own)}, look=(mix(-1, -.75, own), mix(.1, -.9, own)), blink=.55 * (1 - rec), tall=1 + .05 * ring(g, WALL + .05, 4, 6)); bear(loc=(2.3, 1.0, -2))
    end = Vector((1.22, 1.985, 1.23)); u = hit(g, 12.92, WALL) if g > 12.92 else 0; c = thing("clock"); c.scale = (1.55,) * 3; sp = 1 - u; j = ring(g, WALL, 11, 5)
    c.location = Vector((.96, .55, .86)).lerp(end, u); c.rotation_euler = (.10 + 5 * sp, .32 + 7 * sp + .25 * j, .12 + 3 * sp)
    if hitx:
        show(("crack",)); k = thing("crack"); k.location = (1.22, 1.985, 1.40); q = pop(g, WALL, WALL + .12, 2.0); k.scale = (q, 1, q); v = g - WALL
        for i, o in enumerate(o for o in k.children if o.name.startswith("chip")):                      # bits of wall fly and fall
            b = o.location; o.location = (b.x * (1 + 2.2 * v), b.y - .9 * v * (1 + i % 3 * .4), b.z * (1 + 1.5 * v) + (.9 + .2 * (i % 4)) * v - 4.4 * v * v); o.rotation_euler = (v * 9 + i, v * 7, 0)
    cam(g, 9, (.74, -.86, 1.38), (1.42, 1.8, 1.30), (.84, -.60, 1.38), (1.45, 1.8, 1.32), 40, shake=.040 * toot(g, WALL))
def a11(g):  # Perdeyi açıyorsun
    reset(); u = pop(g, 14.72, 15.08, 1.2); drawn(mix(0, .92, u)); O["sun"].data.energy = mix(1.25, 2.7, min(1, u)); [setattr(o, "hide_render", True) for o in O["tie"] if not o.hide_render]
    shut = {"upper_arm.L": (.22, -1, .05), "forearm.L": (-.12, -1, .25), "upper_arm.R": (-.22, -1, .05), "forearm.R": (.12, -1, .25)}; wide = {"upper_arm.L": (1, -.45, .30), "forearm.L": (.55, -1, .30), "upper_arm.R": (-1, -.45, .30), "forearm.R": (-.55, -1, .30)}
    pull = go(g, 14.50, 14.70) * (1 - go(g, 14.72, 14.9)); hd = go(g, 14.95, 15.2)
    zeki((-.02, 1.28 - .05 * pull, 0), -150, {**pmix(shut, wide, u), "head": (.06 * sin(g * 5), -.04 + .10 * pull, 1), "chest": (0, .10 * pull - .08 * u, 1), "hair": (0, .3 * ring(g, 15.0, 4, 5) + .2 * pull, 1)}, {".L": .9, ".R": .9}, face={"happy": mix(.35, 1, u)}, look=(.4, .2), blink=blinks(g, 14.62) + .5 * go(g, 14.95, 15.05) * (1 - go(g, 15.12, 15.25)), twist={"head": 78 - 22 * hd}, tall=1 - .04 * pull + .04 * ring(g, 15.0, 3, 6), squat=.10 * pull)
    bear(loc=(2.0, 1.30, .62), sit=True, turn=-30, look=(-1, 0))
    cam(g, 10, (-1.68, -1.12, 1.44), (.08, 1.6, 1.38), (-1.42, -.88, 1.40), (.10, 1.6, 1.40), 32)
YANK = 15.52
def a12(g):  # Pencere elinde kalıyor
    reset(); [setattr(o, "hide_render", True) for o in O["tie"] if not o.hide_render]; drawn(.92); u = pop(g, YANK, YANK + .24, 1.3); pre = go(g, 15.34, YANK); oh = go(g, 15.80, 15.98); w = ring(g, YANK + .2, 2.2, 3.0)
    A = {"upper_arm.R": (-1, .75, .10), "forearm.R": (-.9, 1, .35), "upper_arm.L": (.9, -.1, -.8), "forearm.L": (.5, -.6, -.2)}; B = {"upper_arm.R": (-1, -.35, .10 + .10 * w), "forearm.R": (-.45, -.35, 1), "upper_arm.L": mix((.8, -.2, -.8), (.9, -.2, -.6), oh), "forearm.L": mix((.4, -.7, -.2), (.45, -.7, .85), oh)}
    zeki((.32, mix(1.0, .55, min(1, u)), .034), mix(-26, -10, u), {**pmix(A, B, u), "head": (.10 * oh * sin(g * 6) - .06 * w, -.03, 1), "chest": (.10 * pre * (1 - u) + .08 * w, 0, 1), "hair": (.35 * ring(g, YANK + .12, 3.5, 4), 0, 1)}, {".R": .9, ".L": .6 * (1 - oh)}, face={"happy": 1 - go(g, YANK + .05, YANK + .22), "surprised": go(g, YANK + .10, YANK + .28)}, look=(keys(g, (15.34, 0), (YANK, 0), (15.72, -1), (16.05, -1), (16.16, .1)), 0), blink=blinks(g, 16.10), squat=.10 * abs(w) + .03, tall=1 + .03 * w)
    gr = hand(".R"); fin = Matrix.Translation(gr + Vector((-.60, -.02, .06 + .0))) @ Euler((.05 * w, -.10 + .16 * w, .10)).to_matrix().to_4x4() @ Matrix.Translation((0, -1.98, -1.60)); lo, ro, _ = fin.decompose(); f = min(1.0, max(0, u)); f = 1 if g > YANK + .24 else f
    q = Matrix.Translation(Vector((0, 0, 0)).lerp(lo, f)) @ mathutils.Quaternion().slerp(ro, f).to_matrix().to_4x4(); rat = Matrix.Translation((0, 0, .012 * sin(g * 90) * pre * (g < YANK)))
    for o in O["frame"]: o.matrix_basis = q @ rat @ o.matrix_basis
    if g > YANK and g < YANK + .75:
        show(("crack",)); k = thing("crack"); k.location = (0, 1.9, 1.75); v = g - YANK
        for i, o in enumerate(k.children):
            if not o.name.startswith("chip"): o.hide_render = True; continue
            b = o.location; o.location = (b.x * (2.4 + 1.5 * v), b.y - 1.6 * v, b.z * 2.2 + .8 * v - 4.6 * v * v); o.rotation_euler = (v * 9 + i, v * 7, 0)
    bear(loc=(2.0, 1.30, .62), sit=True, turn=-30, look=(-1, 0), smirk=g > 16.1, brow=10 * go(g, 16.1, 16.2))
    cam(g, 11, (-.10, -2.35, 1.42), (-.06, .9, 1.38), (-.28, -2.62, 1.42), (-.18, .8, 1.36), 30, shake=.022 * toot(g, YANK))
def a13(g):  # Ayı göz kırpıyor
    reset(); wk = 17.14 <= g < 17.50; k = go(g, 17.04, 17.16) * (1 - .4 * go(g, 17.48, 17.62)); turn = go(g, 16.66, 16.86)
    bear(loc=(2.00, 1.20, .60 + .012 * abs(sin(g * 6))), sit=True, turn=mix(-52, -16, turn), gear=True, wink=wk, smirk=True, blow=0, brow=mix(3, 12, k), look=(mix(-.8, -.35, turn), 0), head=(4 * k, -13 * k, 0), squash=.05 * ring(g, 17.14, 4, 8) + .012 * sin(g * 6), arms=pbear({}, {"R": (-.75, -.7, .55)}, pop(g, 17.12, 17.34, 1.4) * (1 - 0)))
    s = thing("glint"); q = pop(g, 17.16, 17.28, 2.2) * (1 - go(g, 17.38, 17.52)) if g > 17.16 else 0
    if q > .01: show(("glint",)); s.scale = (q,) * 3; s.location = O["coach"]["eyeR"].matrix_world.translation + Vector((-.075, -.03, .055)); s.rotation_euler = (0, 2.2 * (g - 17.16), 0)
    cam(g, 12, (1.64, -.10, .98), (1.97, 1.2, .86), (1.70, .16, .96), (1.97, 1.2, .87), 48, focus=1.15, blur=2.6)
def a14(g):  # Yarın bacak günü
    reset(); t = 18.18; fear = go(g, t - .02, t + .16); kn = sin(g * 34) * fear; p = toot(g, 17.86, t)
    A = {"upper_arm.L": (.8, -.2, -1), "forearm.L": (.3, -.8, -.5), "upper_arm.R": (-.8, -.2, -1), "forearm.R": (-.3, -.8, -.5)}; B = {"upper_arm.L": (.8, -.8, -.4), "forearm.L": (-.35, -.5, .9), "upper_arm.R": (-.8, -.8, -.4), "forearm.R": (.35, -.5, .9)}
    jump = go(g, t, t + .10) * (1 - hit(g, t + .10, t + .22)); lk = keys(g, (17.72, (1, -.3)), (t, (1, -.3)), (t + .2, (.1, -1)), (18.62, (.1, -1)), (18.72, (.9, -.5)), (19.05, (.9, -.5)), (19.14, (0, 0)))
    zeki((.30, .30, .034 + .13 * jump), -14 + 8 * (1 - fear), {**pmix(A, B, pop(g, t, t + .22, 1.3)), "head": (.05 * (1 - fear) + .012 * kn, -.10 * go(g, t + .1, t + .25) * (1 - go(g, 18.62, 18.75)), 1), "chest": (.02 * kn, .03, 1), "hair": (.10 * kn, .3 * ring(g, t + .2, 4, 5), 1)}, {".L": .9 * fear + .1, ".R": .9 * fear + .1}, face={"surprised": .45 * (1 - fear), "scared": fear}, look=lk, blink=blinks(g, 17.95, 19.09), squat=.10 + .12 * fear * (1 - jump) + .10 * abs(ring(g, t + .22, 3, 6)), knees=(.55 + .45 * kn) * fear, tall=1 + .08 * jump - .06 * abs(ring(g, t + .22, 3, 8)))
    ha = sin(g * 26) * go(g, 18.72, 18.84); bear(loc=(1.36, -.17, .61 + .05 * p + .012 * abs(ha)), turn=-48, gear=True, smirk=True, blow=0 if g > 18.05 else go(g, 17.72, 17.82), brow=14, look=(-.8, -.4), squash=.03 * ha, arms=pbear({"R": (-.35, -1, .3), "L": (.9, -.1, -.6)}, {"R": (-.35, -1, -.45), "L": (.9, -.1, -.3)}, go(g, t - .1, t)), head=(4 * ha, 0, 0))
    cam(g, 13, (.42, -3.05, .98), (.62, .3, 1.04), (.52, -3.45, .92), (.62, .3, .98), 34, shake=.012 * toot(g, t + .22))

ACT = [a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14]
def draw(g): ACT[next(i for i, s in enumerate(SHOT) if g < s["end"] - 1e-6 or i == 13)](g)

def ready(w, h, samples):
    setup(w, h, samples)
    col = bpy.data.collections["Bedroom"]; e = T.link(bpy.data.objects.new("glint", None), col)                # the sparkle on his wink
    for r, c, y in ((.052, "#ff9f1c", 0), (.040, "#fff6c9", -.004)): q = T.polygon("glint star", T.star(4, r, .28), (0, y, 0), c, col=col); q.parent = e; q.hide_render = True; base[q] = (q.matrix_basis.copy(), True)
    base[e] = (e.matrix_basis.copy(), False)

if __name__ == "__main__":
    out, size, sp, fps = sys.argv[1], [int(v) for v in sys.argv[2].split("x")], int(sys.argv[3]), int(sys.argv[4]); os.makedirs(out, exist_ok=True)
    part, parts = [int(v) for v in (sys.argv[5] if len(sys.argv) > 5 else "1/1").split("/")]; n = round(END * fps); a, b = (float(v) for v in sys.argv[6:8]) if len(sys.argv) > 7 else (0, END)
    todo = [f for f in range(n) if a <= f / fps < b]; cut = [len(todo) * i // parts for i in range(parts + 1)]; ready(*size, sp)
    for f in todo[cut[part - 1]:cut[part]]:
        p = f"{out}/f{f:05d}.png"
        if os.path.exists(p): continue
        t = time.time(); draw(f / fps); t2 = time.time(); T.render(out + f"/.part{part}.png"); os.replace(out + f"/.part{part}.png", p); print(f"FRAME {f} pose {t2 - t:.2f} total {time.time() - t:.2f}", flush=True)
    print("PART DONE", flush=True)
