"""Nico: an original hero. Skeleton for the body, shape keys for the face.

build()                      make him in the current scene
load(path)                   bring him in from assets/nico.blend
face(rig, "happy", frame)    happy, surprised, scared, proud, neutral  (blink=, look=)
pose(rig, {...}, frame)      point bones in a direction: {"upper_arm.L": (1, 0, 1)}
He faces -Y. His left side (.L) is +X.
"""
import math
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
import toon as T

SKIN, HAIR, HOODIE, TRIM, SHORTS, SHOE, SOLE = "#ffc79c", "#4b2f7a", "#ff9417", "#fff1d0", "#2c6a8c", "#e4485d", "#fff7ea"
SOCKS = {".L": "#ffd23f", ".R": "#2fb5a5"}           # never a matching pair: his trademark
SHINE, HAIR_SHINE = "#ffc06a", "#8466c4"
Z = .20                                             # leg length added below the hips
HEAD_C, HEAD_R = np.array((0, 0, 1.14 + Z)), np.array((.375, .34, .35))
SHOULDER, ARM = np.array((.150, 0, .735 + Z)), np.array((.62, 0, -.785))
HIP = np.array((.088, 0, .40 + Z))
U, F = .205, .185                                   # upper arm and forearm length
EXPRESSIONS = ["happy", "surprised", "scared", "proud", "cool", "sad", "blink", "talk", "look_x", "look_z"]


# ---------- skeleton ----------
def bones():
    b = {"root": ((0, 0, 0), (0, .15, 0), None), "hips": ((0, 0, .42 + Z), (0, 0, .52 + Z), "root"),
         "spine": ((0, 0, .52 + Z), (0, 0, .65 + Z), "hips"), "chest": ((0, 0, .65 + Z), (0, 0, .79 + Z), "spine"),
         "head": ((0, 0, .80 + Z), (0, 0, 1.30 + Z), "chest")}
    for s, k in ((".L", 1), (".R", -1)):
        m = np.array((k, 1, 1)); a = ARM / np.linalg.norm(ARM)
        e, w = SHOULDER + a * U, SHOULDER + a * (U + F)
        b["upper_arm" + s] = (SHOULDER * m, e * m, "chest"); b["forearm" + s] = (e * m, w * m, "upper_arm" + s)
        b["hand" + s] = (w * m, (w + a * .07) * m, "forearm" + s)
        for n, (base, tip) in fingers().items():
            b[n + s] = (base * m, tip * m, "hand" + s)
        k0, k1 = HIP * m, np.array((HIP[0], -.012, .345)) * m
        an = np.array((HIP[0], 0, .075)) * m
        b["thigh" + s] = (k0, k1, "hips"); b["shin" + s] = (k1, an, "thigh" + s)
        b["foot" + s] = (an, an + np.array((0, -.12, -.035)), "shin" + s)
    return b


def fingers():
    a = ARM / np.linalg.norm(ARM); w = SHOULDER + a * (U + F); fwd = np.array((0, -1, 0)); out = np.cross(fwd, a)
    p = w + a * .085
    r = {"index": (p + fwd * .030, p + fwd * .042 + a * .062), "middle": (p, p + a * .070), "ring": (p - fwd * .030, p - fwd * .040 + a * .058)}
    q = w + a * .035 + fwd * .038
    r["thumb"] = (q, q + fwd * .045 + a * .032)
    return r


def armature(col):
    ad = bpy.data.armatures.new("Nico rig"); rig = T.link(bpy.data.objects.new("Nico", ad), col)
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
    o.modifiers.new("rig", "ARMATURE").object = rig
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


BASE = dict(ew=.082, eh=.104, top=1.0, bot=1.0, tilt=0.0, iris=.057, ix=0, iz=0,      # eyes
            bz=.150, bt=0.0, ba=.020, bd=0.0,                                         # brows: height, tilt, arch, left-right difference
            mw=.080, mt=-.012, mb=-.026, mk=.030, wave=0, teeth=.0, tongue=0, mz=-.175, skew=0, clench=0)
FACES = {
    "neutral": {},
    "happy": dict(eh=.108, bot=.72, iris=.062, bz=.172, ba=.030, mw=.125, mt=-.020, mb=-.120, mk=.040, teeth=.030, tongue=.050, mz=-.135),
    "surprised": dict(ew=.092, eh=.124, iris=.036, bz=.212, ba=.036, mw=.050, mt=.045, mb=-.075, mk=-.004, tongue=.030, mz=-.190),
    "scared": dict(ew=.090, eh=.118, iris=.027, bz=.178, bt=.42, ba=.010, mw=.112, mt=.030, mb=-.034, mk=-.026, wave=.008, teeth=.090, clench=.0045, mz=-.170),
    "proud": dict(top=.30, bot=.80, tilt=.10, iris=.048, bz=.132, bt=-.20, ba=.022, bd=.034, mw=.098, mt=-.020, mb=-.040, mk=.046, skew=.022, mz=-.160),
    "cool": dict(top=.16, bot=.88, iris=.056, iz=-.012, bz=.118, bt=-.04, ba=.006, bd=.030, mw=.060, mt=-.008, mb=-.022, mk=.016, skew=.012, mz=-.165),
    "sad": dict(top=.66, tilt=-.32, iris=.060, iz=-.014, bz=.158, bt=.50, ba=.004, mw=.066, mt=.004, mb=-.012, mk=-.034, mz=-.158),
    "blink": dict(top=-.42, bot=.50, bz=.140),
    "talk": dict(mw=.070, mt=.004, mb=-.075, mk=.012, teeth=.018, tongue=.030),
    "look_x": dict(ix=.030), "look_z": dict(iz=.034),
}
EX = .128                                            # distance of each eye from the middle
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
        pts.append(on_head(s * (EX + .066 * u), z, .012))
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
        def patch(name, color, lift, w, h, grow=0, dx=0, dz=0):
            def make(P):
                ww, hh = w(P), h(P)
                cx, cz = (P["ix"] - s * .008 + dx * P["iris"] / .05, P["iz"] + dz * P["iris"] / .05) if name != "eye" and name != "lash" else (0, 0)
                return [on_head(x, z, lift) for x, z in eye_shape(P, s, ww, hh, cx, cz, grow)]
            face_part(name + t, make, df, color, rig, col)
        patch("lash", "#22162e", .0030, lambda P: P["ew"], lambda P: P["eh"], .0085)
        patch("eye", "#ffffff", .0055, lambda P: P["ew"], lambda P: P["eh"])
        patch("iris", "#2a9d74", .0080, lambda P: P["iris"], lambda P: P["iris"] * 1.12)
        patch("pupil", "#1a1024", .0105, lambda P: P["iris"] * .62, lambda P: P["iris"] * .70)
        patch("glint", "#ffffff", .0130, lambda P: P["iris"] * .27, lambda P: P["iris"] * .30, dx=.019, dz=.024)
        patch("glint2", "#c9f2de", .0130, lambda P: P["iris"] * .15, lambda P: P["iris"] * .17, dx=-.020, dz=-.026)
        rad = [.010, .015, .018, .020, .020, .020, .019, .018, .016, .013, .009]
        if s < 0: rad = rad
        mk = lambda P, s=s: T.tube(brow_path(P, s), rad, 12, flat=1)[0]
        face_part("brow" + t, mk, T.tube(brow_path(BASE, s), rad, 12)[1], HAIR, rig, col, .005, True)
    n, m = 33, 7
    mf = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(m - 1) for i in range(n - 1)]
    for part, color, lift in (("ring", "#22162e", .003), ("mouth", "#7c1f33", .0055), ("tongue", "#ef6a74", .0075), ("teeth", "#ffffff", .0095), ("clench", "#22162e", .0115)):
        face_part("mouth " + part, lambda P, part=part, lift=lift: [on_head(x, z, lift) for x, z in mouth_shape(P, part)], mf, color, rig, col)


# ---------- body ----------
def hair_edge(d):
    """Thick cap of hair: outside the head above the hairline, sinking into it below."""
    az = abs(math.atan2(d[0], -d[1]))                 # 0 at the front, pi at the back
    edge = np.interp(az, [0, .55, .95, 1.25, 1.55, 1.9, 2.4, math.pi], [.74, .70, .50, -.02, .02, -.30, -.52, -.58])
    edge += .016 * math.sin(az * 7)
    lump = .018 * math.sin(math.atan2(d[1], d[0]) * 7) * (1 - abs(d[2]))
    return .90 + (.215 + lump) * step(d[2], edge - .085, edge + .085)


def build(outline=True):
    col = bpy.data.collections.new("Nico"); bpy.context.scene.collection.children.link(col)
    rig = armature(col); M = lambda n, vf, c, **k: T.mesh(n, vf[0], vf[1], c, col=col, **k)
    head = lambda o: skin(o, rig, "head")
    head(M("head", T.ellipsoid(HEAD_C, HEAD_R, 64, 40), SKIN, line=0.0145))
    head(M("nose", T.ellipsoid(on_head(0, -.075, .008), (.026, .026, .021), 20, 12), "#f29a70", line=0))
    for s in (1, -1):
        e = HEAD_C + np.array((s * .372, .015, -.035))
        head(M("ear", T.ellipsoid(e, (.036, .050, .068), 24, 16), SKIN, line=0.0120))
        head(M("ear in", T.ellipsoid(e + np.array((s * .016, -.022, 0)), (.024, .032, .044), 20, 12), "#d98962", line=0))
        cheek = [on_head(s * .232 + .042 * math.cos(a) * q, -.125 + .026 * math.sin(a) * q, .002) for q in RINGS for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
        head(T.mesh("cheek", cheek, disc_faces(), "#f59a7c", shade=False, line=0, col=col))
    head(M("hair", T.ellipsoid(HEAD_C, HEAD_R, 256, 220, hair_edge), HAIR, line=0.0145))
    # A big wave of hair swept to his left: his silhouette from far away.
    for i, (x, y, z, dx, dy, dz, r) in enumerate((
            (-.17, -.17, .285, .30, -.10, .085, .080), (-.08, -.12, .330, .33, -.09, .120, .085),
            (-.02, .00, .355, .30, -.04, .135, .085), (-.05, .13, .335, .27, .04, .110, .080),
            (-.21, -.04, .285, .10, -.05, .130, .070), (-.16, .20, .250, .10, .08, .100, .065))):
        a = HEAD_C + np.array((x, y, z)); d = np.array((dx, dy, dz)); up = np.array((0, 0, 1))
        p = T.smooth_path([[*(a - d * .12), r * .8], [*(a + d * .35 + up * .035), r], [*(a + d * .75 + up * .03), r * .62], [*(a + d * 1.05 + up * .075), .006]], 8)
        head(M("hair lock", T.tube(p[:, :3], p[:, 3], 18), HAIR, line=0.0120))
        if i in (0, 1, 2, 4):                          # a brush stroke of shine along the lock
            nn = np.array((-.45, -.62, .64)); q = p[7:19]; w = np.sin(np.linspace(0, math.pi, len(q)))
            head(M("hair shine", T.tube(q[:, :3] + nn * q[:, 3:] * .985, .0015 + .0085 * w, 10), HAIR_SHINE, line=0, shade=False))
    build_face(rig, col)

    body = [(.150, .405), (.192, .412), (.200, .440), (.198, .50), (.190, .58), (.176, .66), (.150, .73), (.112, .785), (.07, .815)]
    skin(M("hoodie", T.lathe([tuple(p) for p in T.smooth_path(body, 4)], 48, 1, .84, (0, 0, Z)), HOODIE, line=0.0137), rig, torso)
    skin(M("hem", T.lathe([(.14, .392), (.203, .396), (.209, .415), (.207, .436), (.15, .44)], 48, 1, .84, (0, 0, Z)), TRIM, line=0.0120), rig, "hips")
    ring = [(.135 * math.cos(a), .012 + .120 * math.sin(a), .800 + Z + .018 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 40)]
    skin(M("hood", T.tube(ring, [.040] * 40, 16, caps=False), HOODIE, line=0.0120), rig, "chest")
    skin(M("hood back", T.ellipsoid((0, .135, .745 + Z), (.135, .075, .085), 32, 20), HOODIE, line=0.0120), rig, "chest")
    for s in (1, -1):
        skin(M("cord", T.tube([(s * .045, -.128, .775 + Z), (s * .052, -.162, .73 + Z), (s * .048, -.172, .675 + Z)], [.0085] * 3, 8), TRIM, line=0.0056), rig, "chest")
    def front(x, z, lift=.004):
        r = np.interp(z, [p[1] for p in body], [p[0] for p in body]); return (x, -.84 * math.sqrt(max(1e-4, r * r - x * x)) - lift, z + Z)
    n = 13; pk = []
    for j in range(5):
        for i in range(n):
            u = -1 + 2 * i / (n - 1); z = .462 + .085 * j / 4; pk.append(front(u * (.115 - .042 * (j / 4) ** 2), z, .009))
    skin(T.mesh("pocket", pk, [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(4) for i in range(n - 1)], "#f08c0a", line=0.0056, col=col), rig, torso)
    for i in range(9):
        u = -.80 + 1.6 * i / 8; skin(M("stitch", T.tube([front((u - .06) * .066, .535, .013), front((u + .06) * .066, .535, .013)], [.0030] * 2, 6), SHINE, line=0, shade=False), rig, torso)
    # A band around the chest.
    r0 = lambda z: np.interp(z, [p[1] for p in body], [p[0] for p in body])
    skin(M("stripe", T.lathe([(r0(z) + .004, z) for z in np.linspace(.578, .628, 6)], 64, 1, .84, (0, 0, Z)), TRIM, line=0), rig, torso)

    skin(M("pelvis", T.ellipsoid((0, 0, .395 + Z), (.172, .145, .072), 40, 20), SHORTS, line=0.0120), rig, "hips")
    a = ARM / np.linalg.norm(ARM); fg = fingers()
    for s, k in ((".L", 1), (".R", -1)):
        m = np.array((k, 1, 1)); d, o = a * m, SHOULDER * m
        W = along(["upper_arm" + s, "forearm" + s], [U], .065)(o, d)
        def limb(name, s0, s1, r, color, seg=22, line=0.0122, W=W, o=o, d=d, caps=True):
            t = np.linspace(s0, s1, 22); rr = np.interp(t, np.linspace(s0, s1, len(r)), r)
            return skin(M(name + s, T.tube([o + d * q for q in t], rr, seg, caps), color, line=line), rig, W)
        limb("sleeve", -.030, U + F - .035, [.066, .064, .058, .056, .058], HOODIE)
        limb("cuff", U + F - .040, U + F - .012, [.058, .058], TRIM, line=0.0145, caps="flat")
        side = np.array((-.55 * 1, -.80, .22)); side -= d * np.dot(side, d); side /= np.linalg.norm(side)
        for a0, a1 in ((.035, .115), (.135, .165), (.225, .300)):                 # satin strips on the sleeve
            t = np.linspace(a0, a1, 9); rr = np.interp(t, [-.03, .06, .16, .26, .36], [.066, .064, .058, .056, .058])
            skin(M("sleeve shine" + s, T.tube([o + d * q + side * (r * .985) for q, r in zip(t, rr)], .0055 * np.sin(np.linspace(.25, math.pi - .25, 9)) + .001, 8), SHINE, line=0, shade=False), rig, W)
        w = o + d * (U + F)
        skin(M("wrist" + s, T.tube([w - d * .03, w + d * .03], [.032, .034], 16), SKIN, line=0.0102), rig, "hand" + s)
        skin(M("palm" + s, T.ellipsoid((0, 0, 0), (.050, .058, .034), 28, 18), SKIN, line=0.0102), rig, "hand" + s)
        palm = [ob for ob in col.objects if ob.name.startswith("palm" + s)][0]
        R = Vector((1, 0, 0)).rotation_difference(Vector(d)).to_matrix()
        for v in palm.data.vertices: v.co = R @ v.co + Vector(w + d * .055)
        for f, (p, q) in fg.items():
            skin(M(f + s, T.tube([p * m, (p * .5 + q * .5) * m, q * m], [.0215, .0225, .0205], 14), SKIN, line=0.0094), rig, f + s)
        h, kn = HIP * m, .255
        dl = np.array((0, 0, -1)); L = along(["thigh" + s, "shin" + s], [kn], .04)(h, dl)
        limb("leg", 0, .50, [.066, .060, .052, .050], SKIN, W=L, o=h, d=dl)
        limb("shorts", -.005, .238, [.082, .087, .090], SHORTS, W=L, o=h, d=dl, caps="flat")
        limb("short hem", .234, .250, [.092, .092], "#24566f", W=L, o=h, d=dl, line=0.0145, caps="flat")
        limb("sock top", .362, .382, [.062, .062], TRIM, W=L, o=h, d=dl, line=0.0110, caps="flat")
        limb("sock", .375, .515, [.058, .056], SOCKS[s], W=L, o=h, d=dl, line=0.0145, caps="flat")
        fc = np.array((HIP[0] * k, -.040, .052))
        def shoe(d3): return 1 + (.10 if d3[1] < 0 else 0)
        sv, sf = T.ellipsoid(fc, (.074, .112, .056), 36, 22, shoe); sv[:, 2] = np.maximum(sv[:, 2], .016)
        skin(T.mesh("shoe" + s, sv, sf, SHOE, line=0.0120, col=col), rig, "foot" + s)
        v2, f2 = T.lathe([(.066, 0), (.076, .004), (.079, .020), (.072, .030)], 36, 1.0, 1.52, (HIP[0] * k, -.046, 0))
        skin(T.mesh("sole" + s, v2, f2, SOLE, line=0.0102, col=col), rig, "foot" + s)
        for i in range(2):
            yy = -.075 - i * .030; zz = .108 - i * .012
            skin(M("lace" + s, T.tube([(HIP[0] * k - .028, yy, zz - .008), (HIP[0] * k, yy, zz), (HIP[0] * k + .028, yy, zz - .008)], [.006] * 3, 8), SOLE, line=0.0042), rig, "foot" + s)
    if outline: T.outline_all(col)
    return rig


def load(path):
    with bpy.data.libraries.load(path, link=False) as (src, dst): dst.collections = ["Nico"]
    bpy.context.scene.collection.children.link(dst.collections[0])
    return next(o for o in dst.collections[0].objects if o.type == "ARMATURE")


# ---------- acting ----------
def face(rig, name="neutral", frame=None, blink=0.0, look=(0, 0), talk=0.0, amount=1.0):
    val = {e: 0.0 for e in EXPRESSIONS}; val.update(blink=blink, talk=talk, look_x=look[0], look_z=look[1])
    if name in val: val[name] = amount
    done = set()
    for o in rig.children:
        sk = getattr(o.data, "shape_keys", None)
        if not sk or sk.name in done: continue
        done.add(sk.name)
        for e, v in val.items():
            sk.key_blocks[e].value = v
            if frame is not None: sk.key_blocks[e].keyframe_insert("value", frame=frame)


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
