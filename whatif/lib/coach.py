"""The teddy who trains you at night. Same bear as the toy on the bed, but he can act.

c = build(); act(c, sit=True, gear=True, wink=True, smirk=True, look=(x, z), arms={"L": (dx, dy, dz), "R": ...}, blow=True)
He stands on z = 0, faces -Y and is about 0.48 m tall."""
import math
import bpy
import numpy as np
from mathutils import Vector
import toon as T

FUR, CREAM, DARK, RED, STEEL = "#b9784a", "#ecc08f", "#2a1a24", "#e4485d", "#ffd23f"


def build():
    T.STYLE = "ink"
    col = bpy.data.collections.new("Coach"); bpy.context.scene.collection.children.link(col)
    def empty(n, loc, p=None):
        e = T.link(bpy.data.objects.new(n, None), col); e.location, e.parent = loc, p; e.empty_display_size = .05; return e
    def put(n, vf, c, p, line=.0075, shade=True):
        o = T.mesh(n, vf[0], vf[1], c, col=col, line=line, shade=shade); o.parent = p; return o
    ball = lambda c, r: T.ellipsoid(c, r if isinstance(r, tuple) else (r,) * 3, 32, 20)
    root = empty("coach", (0, 0, 0)); body = empty("coach body", (0, 0, .09), root)
    put("c body", ball((0, 0, .085), (.105, .088, .122)), FUR, body); put("c belly", ball((0, -.040, .080), (.072, .056, .086)), CREAM, body, 0)
    head = empty("coach head", (0, 0, .185), body)
    put("c head", ball((0, -.005, .085), (.122, .108, .108)), FUR, head)
    put("c snout", ball((0, -.092, .058), (.054, .042, .040)), CREAM, head, .005); put("c nose", ball((0, -.134, .076), (.019, .013, .013)), DARK, head, 0)
    for k in (-1, 1): put("c ear", ball((k * .098, .005, .178), (.043, .026, .043)), FUR, head); put("c ear in", ball((k * .098, -.016, .178), (.025, .012, .025)), CREAM, head, 0)
    P = dict(root=root, body=body, head=head)
    surf = lambda x, z: -.005 - .108 * math.sqrt(max(.01, 1 - (x / .122) ** 2 - ((z - .085) / .108) ** 2))
    for s, k in (("L", 1), ("R", -1)):
        ex, ez = k * .046, .108; y = surf(ex, ez)
        P["eye" + s] = put("c eye", ball((0, 0, 0), (.0215, .009, .027)), "#ffffff", empty("eye" + s, (ex, y - .002, ez), head), .004, False)
        pu = empty("pupil" + s, (ex, y - .010, ez), head); P["pupil" + s] = pu
        P["dot" + s] = put("c pupil", ball((0, 0, 0), (.0125, .005, .0155)), DARK, pu, 0, False); P["shine" + s] = put("c shine", ball((.004, -.005, .006), .0042), "#ffffff", pu, 0, False)
        a = np.linspace(-1, 1, 9)
        P["wink" + s] = put("c wink", T.tube([(ex + .025 * u, y - .008, ez - .010 * (1 - u * u) * -1 - .004) for u in a], [.0045] * 9, 8), DARK, head, 0, False)
        b = empty("brow" + s, (k * .047, surf(ex, .145) - .006, .147), head); P["brow" + s] = b
        put("c brow", T.tube([(-.026, 0, -.002), (0, -.003, .004), (.026, 0, -.002)], [.0055, .0085, .0055], 10), "#6b3f22", b, 0)
        sh = empty("arm" + s, (k * .088, -.012, .135), body); P["arm" + s] = sh
        put("c arm", T.tube([(0, 0, 0), (0, .045, 0), (0, .105, 0)], [.034, .036, .041], 16), FUR, sh)
        hp = empty("leg" + s, (k * .058, 0, .012), body); P["leg" + s] = hp
        put("c leg", T.tube([(0, 0, .02), (0, 0, -.035), (0, -.006, -.058)], [.044, .046, .044], 16), FUR, hp); put("c foot", ball((0, -.026, -.066), (.045, .064, .034)), FUR, hp); put("c sole", ball((0, -.082, -.062), (.028, .012, .022)), CREAM, hp, 0)
    def smile(side, up):
        u = np.linspace(-1, 1, 13); return T.tube([(.032 * t, -.132 + .024 * t * t, .044 - up * .010 * (1 - t * t) + side * .009 * t) for t in u], [.0032] * 13, 8)
    P["smile"] = put("c smile", smile(0, 1), DARK, head, 0, False); P["smirk"] = put("c smirk", smile(1, 1), DARK, head, 0, False)
    P["band"] = put("c band", T.lathe([(.96, -.016), (1.035, -.016), (1.035, .016), (.96, .016)], 48, 1, .885, (0, 0, 0)), RED, empty("band", (0, -.005, .160), head), .005)
    P["band"].scale = (.093, .093, 1)
    P["whistle"] = w = empty("whistle", (0, 0, 0), head)
    y0 = -.152
    P["w1"] = put("c whistle", ball((0, y0 - .034, .034), (.017, .026, .026)), STEEL, w, .0055); P["w2"] = put("c whistle pipe", T.box("tmp", (.024, .044, .017), (0, 0, 0), STEEL, col=col) and T.tube([(0, y0 + .016, .046), (0, y0 - .034, .046)], [.0125] * 2, 14), STEEL, w, .0055); bpy.data.objects.remove(bpy.data.objects["tmp"])
    P["w3"] = put("c whistle hole", ball((0, y0 - .030, .060), (.009, .010, .004)), DARK, w, 0)
    P["w1"].name = "c whistle ball"
    q = [(-.070, -.030, -.004), (-.062, -.085, -.020), (-.030, -.135, .004), (0, y0 - .040, .022), (.030, -.135, .004), (.062, -.085, -.020), (.070, -.030, -.004)]
    P["cord"] = put("c cord", T.tube(T.smooth_path(q, 5), [.0052] * len(T.smooth_path(q, 5)), 8), "#2c6a8c", w, 0)
    T.outline_all(col)
    P["col"] = col
    return P


REST = {"L": (.75, -.45, -.75), "R": (-.75, -.45, -.75)}


def act(P, loc=(0, 0, 0), turn=0, sit=False, gear=False, wink=False, smirk=False, look=(0, 0), brow=0, arms=None, lean=0, head=(0, 0, 0), size=1.0, blow=None, squash=0.0):
    """blow: 0 the whistle hangs on his chest, 1 it is in his mouth. squash: + flat, - tall."""
    blow = blow if blow is not None else float(gear and not smirk)
    r = math.radians
    P["whistle"].location = (0, .030 * (1 - blow), -.066 * (1 - blow))
    P["root"].location, P["root"].rotation_euler, P["root"].scale = loc, (0, 0, r(turn)), (size * (1 + squash * .5), size * (1 + squash * .5), size * (1 - squash))
    P["body"].location.z = .030 if sit else .09; P["body"].rotation_euler = (r(lean), 0, 0); P["head"].rotation_euler = [r(v) for v in head]
    def hide(n, v):                                                           # the part and its ink line
        i = bpy.data.objects.get(P[n].name + " ink")
        for o in (P[n], i):
            if o and o.hide_render != v: o.hide_render = v
    for s, k in (("L", 1), ("R", -1)):
        P["leg" + s].rotation_euler = (r(-78), 0, r(k * 16)) if sit else (0, 0, r(k * 10))
        P["arm" + s].rotation_mode = "QUATERNION"; P["arm" + s].rotation_quaternion = Vector((0, 1, 0)).rotation_difference(Vector({**REST, **(arms or {})}[s]).normalized())
        shut = wink and s == "R"
        for n in ("eye", "dot", "shine"): hide(n + s, shut)
        hide("wink" + s, not shut)
        base = P["eye" + s].parent.location; P["pupil" + s].location = (base.x + look[0] * .0085, base.y - .008, base.z + look[1] * .010)
        P["brow" + s].rotation_euler = (0, r(-k * brow), 0)
    mouth = gear and blow > .6
    hide("smile", smirk or mouth); hide("smirk", not smirk or mouth)
    for n in ("band", "w1", "w2", "w3", "cord"): hide(n, not gear)
