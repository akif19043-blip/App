"""Zeki: an original hero. A round head with a Z of hair, a strong build, a sleeveless hoodie.

build()                      make him in the current scene
load(path)                   bring him in from assets/zeki.blend
face(rig, "happy", frame)    happy, surprised, scared, proud, cool, sad, neutral  (blink=, look=, talk=)
pose(rig, {...}, frame)      point bones in a direction: {"upper_arm.L": (1, 0, 1)}
He faces -Y. His left side (.L) is +X.
"""
import math
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
import toon as T

SKIN, SKIN_LINE, HAIR, HAIR_SHINE, BROW = "#ffe3bd", "#d79a5f", "#0fa3a3", "#7fe3dc", "#0b4a56"
HOODIE, TRIM, PANTS, SHOE, SOLE = "#ff8a1f", "#fff1d0", "#2a4372", "#e4485d", "#fff7ea"
MARK = {".L": "#ffd23f", ".R": "#19b3a6"}           # one yellow side, one teal side: wristbands and socks never match
SY = .74                                            # the chest is flatter than it is wide
Z = .30                                             # leg length added below the hips
HEAD_C, HEAD_R = np.array((0, 0, 1.135 + Z)), np.array((.328, .314, .320))
SHOULDER, ARM = np.array((.262, 0, .722 + Z)), np.array((.62, 0, -.785))
HIP = np.array((.080, 0, .40 + Z))
U, F = .230, .215                                   # upper arm and forearm length
EXPRESSIONS = ["happy", "surprised", "scared", "proud", "cool", "sad", "blink", "talk", "look_x", "look_z"]


# ---------- skeleton ----------
def bones():
    b = {"root": ((0, 0, 0), (0, .15, 0), None), "hips": ((0, 0, .42 + Z), (0, 0, .52 + Z), "root"),
         "spine": ((0, 0, .52 + Z), (0, 0, .65 + Z), "hips"), "chest": ((0, 0, .65 + Z), (0, 0, .79 + Z), "spine"),
         "head": ((0, 0, .80 + Z), (0, 0, 1.30 + Z), "chest"),
         "hair": ((0, 0, HEAD_C[2] + HEAD_R[2] - .03), (0, 0, HEAD_C[2] + HEAD_R[2] + .27), "head")}
    for s, k in ((".L", 1), (".R", -1)):
        m = np.array((k, 1, 1)); a = ARM / np.linalg.norm(ARM)
        e, w = SHOULDER + a * U, SHOULDER + a * (U + F)
        b["upper_arm" + s] = (SHOULDER * m, e * m, "chest"); b["forearm" + s] = (e * m, w * m, "upper_arm" + s)
        b["hand" + s] = (w * m, (w + a * .07) * m, "forearm" + s)
        for n, (base, tip) in fingers().items():
            b[n + s] = (base * m, tip * m, "hand" + s)
        k0, k1 = HIP * m, np.array((HIP[0], -.012, .38)) * m
        an = np.array((HIP[0], 0, .075)) * m
        b["thigh" + s] = (k0, k1, "hips"); b["shin" + s] = (k1, an, "thigh" + s)
        b["foot" + s] = (an, an + np.array((0, -.12, -.035)), "shin" + s)
    return b


def fingers():
    a = ARM / np.linalg.norm(ARM); w = SHOULDER + a * (U + F); fwd = np.array((0, -1, 0))
    p = w + a * .100
    r = {"index": (p + fwd * .038, p + fwd * .052 + a * .072), "middle": (p, p + a * .082), "ring": (p - fwd * .038, p - fwd * .050 + a * .068)}
    q = w + a * .040 + fwd * .046
    r["thumb"] = (q, q + fwd * .052 + a * .038)
    return r


def armature(col):
    ad = bpy.data.armatures.new("Zeki rig"); rig = T.link(bpy.data.objects.new("Zeki", ad), col)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for n, (h, t, p) in bones().items():
        e = ad.edit_bones.new(n); e.head, e.tail = h, t
        if p: e.parent = ad.edit_bones[p]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in rig.pose.bones: pb.rotation_mode = "QUATERNION"
    return rig


def skin(o, rig, weights):
    """weights: a bone name, or a function (x, y, z) -> {bone: weight}."""
    co = [v.co.copy() for v in o.data.vertices]
    for i, c in enumerate(co):
        for n, w in ({weights: 1} if isinstance(weights, str) else weights(c)).items():
            if w > 1e-4:
                (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([i], w, "REPLACE")
    o.parent = rig
    m = o.modifiers.new("rig", "ARMATURE"); m.object = rig; m.use_deform_preserve_volume = True      # joints do not pinch
    return o


def step(x, a, b):
    u = min(1, max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u)


def along(chain, joints, blend):
    """Weights down a limb: joints are distances from its start, blended over +-blend."""
    def f(origin, d):
        def g(c):
            s = float(np.dot(np.array(c) - origin, d)); w, left = {}, 1.0
            for n, j in zip(chain, joints):
                k = step(s, j - blend, j + blend); w[n] = left * (1 - k); left *= k
            w[chain[-1]] = w.get(chain[-1], 0) + left
            return w
        return g
    return f


def torso(c):
    z = c[2] - Z; a, b = step(z, .47, .57), step(z, .60, .70)
    return {"hips": 1 - a, "spine": a * (1 - b), "chest": a * b}


# ---------- face ----------
def on_head(x, z, lift):
    """Point on the front of the head, lifted a little off the skin."""
    q = max(.02, 1 - (x / HEAD_R[0]) ** 2 - (z / HEAD_R[2]) ** 2)
    p = np.array((x, -HEAD_R[1] * math.sqrt(q), z)); n = p / HEAD_R ** 2
    return HEAD_C + p + n / np.linalg.norm(n) * lift


BASE = dict(ew=.096, eh=.112, top=1.0, bot=1.0, tilt=0.0, iris=.050, ix=0, iz=0,      # eyes
            bz=.150, bt=0.0, ba=.020, bd=0.0,                                         # brows: height, tilt, arch, left-right difference
            mw=.080, mt=-.012, mb=-.026, mk=.030, wave=0, teeth=.0, tongue=0, mz=-.175, skew=0, clench=0)
FACES = {
    "neutral": {},
    "happy": dict(eh=.114, bot=.74, iris=.056, bz=.172, ba=.030, mw=.125, mt=-.020, mb=-.120, mk=.040, teeth=.030, tongue=.050, mz=-.135),
    "surprised": dict(ew=.102, eh=.128, iris=.032, bz=.212, ba=.036, mw=.050, mt=.045, mb=-.075, mk=-.004, tongue=.030, mz=-.190),
    "scared": dict(ew=.100, eh=.124, iris=.024, bz=.178, bt=.42, ba=.010, mw=.112, mt=.030, mb=-.034, mk=-.026, wave=.008, teeth=.090, clench=.0045, mz=-.170),
    "proud": dict(top=.30, bot=.80, tilt=.10, iris=.048, bz=.132, bt=-.20, ba=.022, bd=.034, mw=.098, mt=-.020, mb=-.040, mk=.046, skew=.022, mz=-.160),
    "cool": dict(top=.14, bot=.86, iris=.050, iz=-.012, bz=.118, bt=-.04, ba=.006, bd=.030, mw=.060, mt=-.008, mb=-.022, mk=.016, skew=.012, mz=-.165),
    "sad": dict(top=.66, tilt=-.32, iris=.060, iz=-.014, bz=.158, bt=.50, ba=.004, mw=.066, mt=.004, mb=-.012, mk=-.034, mz=-.158),
    "blink": dict(top=-.42, bot=.50, bz=.140),
    "talk": dict(mw=.070, mt=.004, mb=-.075, mk=.012, teeth=.018, tongue=.030),
    "look_x": dict(ix=.030), "look_z": dict(iz=.034),
}
EX = .116                                            # distance of each eye from the middle
RINGS = [0.0, .35, .7, 1.0]


def eye_shape(P, s, w, h, cx, cz, grow=0.0, n=40):
    """Ellipse cut by the eyelids of side s."""
    pts = []
    for q in RINGS:
        for i in range(n):
            a = 2 * math.pi * i / n
            x, z = cx + q * (w + grow) * math.cos(a), cz + q * (h + grow) * math.sin(a)
            hi = P["top"] * P["eh"] + P["tilt"] * x * s + grow * 2.1; lo = -P["bot"] * P["eh"] * (1 - .55 * max(0, 1 - P["bot"]) * 2 * (1 - (x / (P["ew"] + .01)) ** 2)) - grow * .6
            pts.append((s * EX + x, .012 + max(min(z, hi), min(lo, hi - .004))))
    return pts


EYE = {                                              # colour, lift, width, height, grow, dx, dz
    "lash": ("#22162e", .0030, lambda P: P["ew"], lambda P: P["eh"], .0085, 0, 0),
    "eye": ("#ffffff", .0055, lambda P: P["ew"], lambda P: P["eh"], 0, 0, 0),
    "iris": ("#0d3f47", .0080, lambda P: P["iris"], lambda P: P["iris"] * 1.12, 0, 0, 0),
    "pupil": ("#1a1024", .0105, lambda P: P["iris"] * .62, lambda P: P["iris"] * .70, 0, 0, 0),
    "glint": ("#ffffff", .0130, lambda P: P["iris"] * .27, lambda P: P["iris"] * .30, 0, .019, .024),
    "glint2": ("#4fc4c4", .0130, lambda P: P["iris"] * .15, lambda P: P["iris"] * .17, 0, -.020, -.026)}


def eye_points(name, s, P):
    _, lift, w, h, grow, dx, dz = EYE[name]
    cx, cz = (P["ix"] - s * .008 + dx * P["iris"] / .05, P["iz"] + dz * P["iris"] / .05) if name not in ("eye", "lash") else (0, 0)
    return [on_head(x, z, lift) for x, z in eye_shape(P, s, w(P), h(P), cx, cz, grow)]


def eye_params(val):
    """The eye numbers for a blend of expressions. The blink comes last: it closes whatever is there."""
    P = {k: BASE[k] + sum(v * (FACES[e].get(k, BASE[k]) - BASE[k]) for e, v in val.items() if e != "blink") for k in ("ew", "eh", "top", "bot", "tilt", "iris", "ix", "iz")}
    q = min(1, max(0, val["blink"]))
    for k in ("top", "bot", "tilt"): P[k] += q * (FACES["blink"].get(k, BASE[k]) - P[k])
    return P


def disc_faces(n=40):
    f = []
    for j in range(len(RINGS) - 1):
        f += [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for i in range(n)]
    return f


def mouth_shape(P, part, n=33, m=7):
    g = .009 if part == "ring" else 0; w = P["mw"] + g; pts = []
    for j in range(m):
        for i in range(n):
            u = -1 + 2 * i / (n - 1); r = math.sqrt(max(0, 1 - abs(u) ** 2.6))
            mid = P["mk"] * u * u + P["skew"] * u + P["wave"] * math.sin(u * 14)
            top, bot = mid + P["mt"] * r + g * r, mid + P["mb"] * r - g * r
            if part == "teeth": bot = max(bot, top - P["teeth"] * r)
            if part == "clench": c = (top + bot) / 2; top, bot = c + P["clench"] * r, c - P["clench"] * r
            if part == "tongue":
                k = P["tongue"] * max(0, 1 - (u / .72) ** 2); top = min(top, bot + k)
            pts.append((w * u, P["mz"] + top + (bot - top) * j / (m - 1)))
    return pts


def brow_path(P, s, n=11):
    pts = []
    for i in range(n):
        u = -1 + 2 * i / (n - 1)                      # -1 is the inner end
        z = P["bz"] - P["bt"] * .062 * u + P["ba"] * (1 - u * u) + (P["bd"] if s > 0 else 0)
        pts.append(on_head(s * (EX + .074 * u), z, .012))
    return pts


def face_part(name, make, faces, color, rig, col, line=0.0, shade=False):
    """One mesh whose shape keys hold every expression."""
    o = T.mesh(name, make({**BASE}), faces, color, shade=shade, line=line, col=col)
    o.shape_key_add(name="neutral")
    for e in EXPRESSIONS:
        k = o.shape_key_add(name=e)
        for d, v in zip(k.data, make({**BASE, **FACES[e]})): d.co = v
        if e.startswith("look"): k.slider_min = -1
        k.value = 0
    o.data.shape_keys.name = "face " + name
    return skin(o, rig, "head")


def build_face(rig, col):
    df = disc_faces()
    for s, t in ((1, ".L"), (-1, ".R")):
        for name, (color, *_) in EYE.items(): face_part(name + t, lambda P, name=name: eye_points(name, s, P), df, color, rig, col)
        rad = [.010, .015, .018, .020, .020, .020, .019, .018, .016, .013, .009]
        if s < 0: rad = rad
        mk = lambda P, s=s: T.tube(brow_path(P, s), rad, 12, flat=1)[0]
        face_part("brow" + t, mk, T.tube(brow_path(BASE, s), rad, 12)[1], BROW, rig, col, .005, True)
    n, m = 33, 7
    mf = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(m - 1) for i in range(n - 1)]
    for part, color, lift in (("ring", "#22162e", .003), ("mouth", "#7c1f33", .0055), ("tongue", "#ef6a74", .0075), ("teeth", "#ffffff", .0095), ("clench", "#22162e", .0115)):
        face_part("mouth " + part, lambda P, part=part, lift=lift: [on_head(x, z, lift) for x, z in mouth_shape(P, part)], mf, color, rig, col)


# ---------- body ----------
BOLT = [(-.105, -.05), (.085, -.05), (.135, .105), (.075, .105), (.190, .290), (-.105, .150), (-.030, .142)]


def build(outline=True):
    T.STYLE = "ink"
    col = bpy.data.collections.new("Zeki"); bpy.context.scene.collection.children.link(col)
    rig = armature(col); M = lambda n, vf, c, **k: T.mesh(n, vf[0], vf[1], c, col=col, **k)
    head = lambda o: skin(o, rig, "head")
    head(M("head", T.ellipsoid(HEAD_C, HEAD_R, 72, 48), SKIN, line=.0145))
    bolt = T.polygon("bolt", BOLT, (0, 0, 0), HAIR, depth=.120, line=.0145, col=col, shade=True)      # his Z of hair
    c, sn = math.cos(-.10), math.sin(-.10)
    for v in bolt.data.vertices:
        x, y, z = v.co; v.co = (c * x + sn * z, y - .072, -sn * x + c * z + HEAD_C[2] + HEAD_R[2] - .012)
    bv = bolt.modifiers.new("round", "BEVEL"); bv.width, bv.segments = .024, 4
    skin(bolt, rig, "hair")
    g = [(-.052, .040), (-.030, .098), (-.012, .124)]
    (lambda o: skin(o, rig, "hair"))(M("bolt shine", T.tube([(c * x + sn * z, -.080, -sn * x + c * z + HEAD_C[2] + HEAD_R[2] - .012) for x, z in g], [.004, .0075, .003], 10), HAIR_SHINE, line=0, shade=False))
    build_face(rig, col)

    # Chest wide, waist narrow. Heights below are before the legs' extra length Z.
    prof = [(.140, .405), (.162, .412), (.166, .44), (.165, .50), (.186, .56), (.222, .63), (.246, .69), (.240, .735), (.180, .778), (.085, .808)]
    skin(M("hoodie", T.lathe([tuple(p) for p in T.smooth_path(prof, 5)], 56, 1, SY, (0, 0, Z)), HOODIE, line=.0125), rig, torso)
    def front(x, z, lift):                                                    # a point on the chest
        q = np.interp(z, [p[1] for p in prof], [p[0] for p in prof]); return (x, -SY * math.sqrt(max(1e-4, q * q - x * x)) - lift, z + Z)
    skin(M("hem", T.lathe([(.12, .394), (.172, .398), (.178, .415), (.176, .436), (.12, .44)], 48, 1, SY, (0, 0, Z)), TRIM, line=.011), rig, "hips")
    r0 = lambda z: np.interp(z, [p[1] for p in prof], [p[0] for p in prof])
    skin(M("stripe", T.lathe([(r0(z) + .0045, z) for z in np.linspace(.500, .550, 7)], 64, 1, SY, (0, 0, Z)), TRIM, line=0), rig, torso)
    ring = [(.112 * math.cos(a), .010 + .090 * math.sin(a), .795 + Z + .020 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 40)]
    skin(M("hood", T.tube(ring, [.036] * 40, 16, caps=False), HOODIE, line=.0105), rig, "chest")
    skin(M("hood back", T.ellipsoid((0, .125, .735 + Z), (.125, .070, .090), 32, 20), HOODIE, line=.0105), rig, "chest")
    skin(M("neck", T.tube([(0, .01, .74 + Z), (0, .01, .86 + Z)], [.070, .070], 20), SKIN, line=0), rig, "chest")
    for s in (1, -1):
        skin(M("cord", T.tube([(s * .040, -.112, .785 + Z), (s * .050, -.172, .745 + Z), (s * .048, -.203, .695 + Z), (s * .046, -.200, .630 + Z)], [.0090] * 4, 8), TRIM, line=.006), rig, "chest")
        skin(M("cord tip", T.tube([(s * .046, -.200, .632 + Z), (s * .046, -.197, .606 + Z)], [.0115] * 2, 8), HAIR, line=.006), rig, "chest")
    skin(M("pelvis", T.ellipsoid((0, 0, .388 + Z), (.162, .124, .070), 40, 20), PANTS, line=.010), rig, "hips")

    a, fg = ARM / np.linalg.norm(ARM), fingers()
    for s, k in ((".L", 1), (".R", -1)):
        m = np.array((k, 1, 1)); d, o = a * m, SHOULDER * m; tag = MARK[s]
        W = along(["upper_arm" + s, "forearm" + s], [U], .095)(o, d)

        def limb(name, s0, s1, r, color, seg=26, line=.0125, W=W, o=o, d=d, caps=True):
            t = np.linspace(s0, s1, 30); rr = np.interp(t, np.linspace(s0, s1, len(r)), r)
            return skin(M(name + s, T.tube([o + d * q for q in t], rr, seg, caps), color, line=line), rig, W)

        L0 = U + F
        ctl = [(0, .064), (.05, .068), (.11, .072), (.17, .062), (U, .050), (U + .05, .062), (U + .10, .063), (U + .16, .048), (L0, .040)]
        path = T.smooth_path([[*(o + d * q), r] for q, r in ctl], 6)
        skin(M("arm" + s, T.tube(path[:, :3], path[:, 3], 26), SKIN, line=.0125), rig, W)
        turn = np.array((0, -1, 0)); out = np.cross(d, turn) * k                 # muscles sit on the front and outside of the arm

        def muscle(name, at, off, r, bone):
            v, f = T.ellipsoid((0, 0, 0), r, 28, 18); R = np.array([d, turn, np.cross(d, turn)]).T
            return skin(M(name + s, (v @ R.T + o + d * at + off, f), SKIN, line=.0085), rig, bone)
        muscle("deltoid", .020, np.array((k * .010, 0, .012)), (.092, .084, .082), "upper_arm" + s)
        muscle("biceps", .135, turn * .034, (.074, .056, .056), "upper_arm" + s)
        for nm, at, rad, half, bn in (("deltoid line", .100, .085, 40, "upper_arm"),):
            q = np.radians(np.linspace(-half, half, 12)); pts = [o + d * (at + .016 * math.cos(x * 1.5)) + rad * (math.cos(x) * turn + math.sin(x) * np.cross(d, turn)) for x in q]
            skin(M(nm + s, T.tube(pts, .0012 + .0042 * np.sin(np.linspace(.15, math.pi - .15, 12)), 8), SKIN_LINE, line=0, shade=False), rig, bn + s)
        skin(M("elbow" + s, T.ellipsoid(o + d * U, (.056,) * 3, 28, 18), SKIN, line=.0125), rig, "forearm" + s)   # keeps a bent elbow round
        limb("band", L0 - .075, L0 - .020, [.056, .053], tag, caps="flat", line=.0105)
        limb("band line", L0 - .056, L0 - .040, [.0590, .0585], TRIM, caps="flat", line=0)
        w = o + d * L0
        skin(M("palm" + s, T.ellipsoid((0, 0, 0), (.062, .070, .044), 28, 18), SKIN, line=.0105), rig, "hand" + s)
        palm = next(q for q in col.objects if q.name.startswith("palm" + s)); R = Vector((1, 0, 0)).rotation_difference(Vector(d)).to_matrix()
        for v in palm.data.vertices: v.co = R @ v.co + Vector(w + d * .058)
        for f, (p, q) in fg.items():
            skin(M(f + s, T.tube([p * m, (p * .5 + q * .5) * m, q * m], [.027, .0285, .0255], 14), SKIN, line=.0095), rig, f + s)

        h = HIP * m; dl = np.array((0, 0, -1)); kn = HIP[2] - .38; bottom = HIP[2] - .150
        L = along(["thigh" + s, "shin" + s], [kn], .05)(h, dl)
        limb("trousers", -.005, bottom, [.082, .094, .092, .082, .076, .074, .072], PANTS, W=L, o=h, d=dl, caps="flat")
        limb("cuff", bottom - .035, bottom + .004, [.0785, .0785], "#3a5a92", W=L, o=h, d=dl, line=.0105, caps="flat")
        limb("sock", bottom - .02, HIP[2] - .070, [.050, .050], tag, W=L, o=h, d=dl, line=.010, caps="flat")
        fc = np.array((HIP[0] * k, -.044, .058))
        sv, sf = T.ellipsoid(fc, (.080, .126, .062), 36, 22, lambda q: 1.10 if q[1] < 0 else 1); sv[:, 2] = np.maximum(sv[:, 2], .018)
        skin(T.mesh("shoe" + s, sv, sf, SHOE, line=.0115, col=col), rig, "foot" + s)
        v2, f2 = T.lathe([(.072, 0), (.083, .004), (.086, .024), (.078, .034)], 36, 1.0, 1.56, (HIP[0] * k, -.052, 0))
        skin(T.mesh("sole" + s, v2, f2, SOLE, line=.0105, col=col), rig, "foot" + s)
    if outline: T.outline_all(col)
    return rig


def load(path):
    with bpy.data.libraries.load(path, link=False) as (src, dst): dst.collections = ["Zeki"]
    bpy.context.scene.collection.children.link(dst.collections[0])
    return next(o for o in dst.collections[0].objects if o.type == "ARMATURE")


# ---------- acting ----------
def face(rig, name="neutral", frame=None, blink=0.0, look=(0, 0), talk=0.0, amount=1.0):
    val = {e: 0.0 for e in EXPRESSIONS}; val.update(blink=blink, talk=talk, look_x=look[0], look_z=look[1])
    for n, a in (name if isinstance(name, dict) else {name: amount}).items():      # {"happy": .4, "scared": .6} blends
        if n in val: val[n] = a
    done = set()
    for o in rig.children:
        sk = getattr(o.data, "shape_keys", None)
        if not sk or sk.name in done: continue
        done.add(sk.name)
        for e, v in val.items():
            sk.key_blocks[e].value = v
            if frame is not None: sk.key_blocks[e].keyframe_insert("value", frame=frame)
    if frame is None: exact_eyes(rig, val)


def shut_arc(s, P, n=40):
    """A closed eye: one soft arc, thickest in the middle, on the lash mesh."""
    w = P["ew"] * .98; pts = []
    for q in RINGS:
        for i in range(n):
            t = 2 * math.pi * i / n; u = q * math.cos(t); pts.append((s * EX + w * u, .012 - .44 * P["eh"] + .034 * (1 - u * u) + .0115 * q * math.sin(t) * (1 - .35 * u * u)))
    return [on_head(x, z, EYE["lash"][1]) for x, z in pts]


def exact_eyes(rig, val):
    """Mixing shape keys tears the lid line when two expressions both move the lids, so the eyes are drawn afresh for the blend."""
    P = eye_params(val); shut = P["top"] * P["eh"] < -P["bot"] * P["eh"] * (1 - 1.1 * max(0, 1 - P["bot"])) + .006
    for o in rig.children:
        n, _, side = o.name.partition(".")
        if n not in EYE or side not in ("L", "R"): continue
        kb = o.data.shape_keys.key_blocks; now = kb.get("now") or o.shape_key_add(name="now", from_mix=False)
        for k in kb[1:]: k.value = 0
        now.data.foreach_set("co", np.array(shut_arc(1 if side == "L" else -1, P) if shut and n == "lash" else eye_points(n, 1 if side == "L" else -1, P), dtype=np.float32).ravel()); now.value = 1; o.data.update()
        if n != "lash" and o.hide_render != shut: o.hide_render = shut                 # shut eyes: only the lash line is left


REST = {}


def pose(rig, aim=None, curl=None, move=(0, 0, 0), turn=0, frame=None, twist=None):
    """aim: {bone: direction}. curl: {".L": 0..1} closes a hand; or per finger {"index.L": 1}.
    turn: degrees he turns around. Bones not named go back to rest (arms hang down)."""
    full = {"upper_arm.L": (.75, -.05, -1), "forearm.L": (.35, -.30, -1), "upper_arm.R": (-.75, -.05, -1), "forearm.R": (-.35, -.30, -1)}
    full.update(aim or {}); twist = twist or {}
    pbs = rig.pose.bones
    for pb in pbs: pb.rotation_quaternion, pb.location = (1, 0, 0, 0), (0, 0, 0)
    pbs["root"].rotation_quaternion = Quaternion((0, 0, 1), math.radians(turn))
    rest = pbs["root"].bone.matrix_local.to_3x3()
    pbs["root"].location = rest.inverted() @ Vector(move)
    face_dir = Quaternion((0, 0, 1), math.radians(turn))          # directions turn with him
    full = {n: face_dir @ Vector(d) for n, d in full.items()}
    for n in bones():
        if n not in full: continue
        bpy.context.view_layer.update()
        pb = pbs[n]; now = pb.matrix.to_3x3(); d0 = now.col[1].normalized()
        q = d0.rotation_difference(Vector(full[n]).normalized())
        if n in twist: q = Quaternion(Vector(full[n]).normalized(), math.radians(twist[n])) @ q
        pb.matrix = Matrix.Translation(pb.head) @ (q.to_matrix() @ now).to_4x4()
    for s, k in ((".L", 1), (".R", -1)):
        for f in ("index", "middle", "ring", "thumb"):
            c = (curl or {}).get(f + s, (curl or {}).get(s, .12)); pb = pbs[f + s]
            m = pb.bone.matrix_local.to_3x3()
            a = ARM / np.linalg.norm(ARM) * np.array((k, 1, 1))
            palm_axis = Vector((0, 1, 0)) if f != "thumb" else Vector(a)      # fingers fold toward the body
            ax = m.inverted() @ palm_axis
            pb.rotation_quaternion = Quaternion(ax, math.radians((115 if f != "thumb" else -70) * c * k * 1))
    bpy.context.view_layer.update()
    if frame is not None:
        for pb in pbs:
            pb.keyframe_insert("rotation_quaternion", frame=frame)
        pbs["root"].keyframe_insert("location", frame=frame)
