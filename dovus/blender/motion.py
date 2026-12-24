"""Dövüş hareketleri. Pozlar vücut ölçülerinden bağımsız hedeflerle yazılır
(el, ayak, kalça nerede?), eklemler ters kinematikle bulunur.

Yönler: f = rakibe doğru, l = dövüşçünün solu, u = yukarı. Kamera sağ taraftadır.
Açılar derece: yaw + sola döner, lean + öne eğilir, tilt + sola yatar.
"""
import copy

import numpy as np

FPS = 60


def blender(v):
    """(f, l, u) -> Blender (x, y, z)."""
    v = np.asarray(v, dtype=float)
    return np.stack([v[..., 1], -v[..., 0], v[..., 2]], axis=-1)


def rx(d):
    c, s = np.cos(np.radians(d)), np.sin(np.radians(d))
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def ry(d):
    c, s = np.cos(np.radians(d)), np.sin(np.radians(d))
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rz(d):
    c, s = np.cos(np.radians(d)), np.sin(np.radians(d))
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def unit(v):
    return v / (np.linalg.norm(v) + 1e-12)


def turn(axis, angle):
    x, y, z = unit(axis)
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


def between(a, b, t):
    """İki dönüş arasında en kısa yoldan ara değer."""
    delta = b @ a.T
    angle = np.arccos(np.clip((np.trace(delta) - 1) / 2, -1, 1))
    if angle < 1e-6:
        return a
    axis = np.array([delta[2, 1] - delta[1, 2], delta[0, 2] - delta[2, 0], delta[1, 0] - delta[0, 1]])
    return turn(axis, angle * t) @ a


def body(yaw, lean, tilt):
    return ry(tilt) @ rx(lean) @ rz(yaw)


# --- Pozlar ---------------------------------------------------------------

GUARD = dict(
    hips=(0.0, 0.0, 0.905), hip_turn=(-48, 4, 0), chest_turn=(-42, 10, 0), head_turn=(-14, 7, 0),
    lhand=(0.40, 0.07, 1.37), rhand=(0.21, -0.12, 1.39),
    lelbow=(0.1, 0.35, -1), relbow=(-0.2, -0.45, -1), lpalm=(-1, -0.15, 0), rpalm=(-1, 0.35, 0),
    lfoot=(0.27, 0.09, 0), rfoot=(-0.24, -0.13, 0), lstep=(-14, 0), rstep=(-58, 14),
    lknee=(1, -0.12, 0.1), rknee=(0.8, -0.75, 0.1), shrug=(6, 6),
)


def pose(base=GUARD, **changes):
    out = copy.deepcopy(base)
    out.update(changes)
    return {k: np.asarray(v, dtype=float) for k, v in out.items()}


def shifted(base, **offsets):
    out = pose(base)
    for key, value in offsets.items():
        out[key] = out[key] + np.asarray(value, dtype=float)
    return out


CROUCH = dict(
    GUARD, hips=(-0.06, 0, 0.475), hip_turn=(-46, 20, 0), chest_turn=(-40, 38, 0), head_turn=(-14, 14, 0),
    lhand=(0.42, 0.05, 0.86), rhand=(0.27, -0.13, 0.90), lfoot=(0.25, 0.12, 0), rfoot=(-0.22, -0.13, 0),
    rstep=(-50, 38), lknee=(1, 0.25, 0.3), rknee=(1, -0.85, 0.2),
)

BLOCK = dict(
    GUARD, hips=(-0.03, 0, 0.875), hip_turn=(-42, 4, 0), chest_turn=(-26, 13, 0), head_turn=(-10, 16, 0),
    lhand=(0.27, 0.045, 1.56), rhand=(0.25, -0.085, 1.54), lelbow=(0.35, 0.25, -1), relbow=(0.35, -0.3, -1),
    lpalm=(-1, 0, 0), rpalm=(-1, 0, 0), shrug=(14, 14),
)

SPAR = dict(  # Poyraz'ın daha yan ve alçak duruşu
    GUARD, hips=(-0.02, 0, 0.87), hip_turn=(-60, 2, 0), chest_turn=(-54, 5, 0), head_turn=(-16, 4, 0),
    lhand=(0.46, 0.05, 1.27), rhand=(0.12, -0.17, 1.24), lfoot=(0.33, 0.07, 0), rfoot=(-0.29, -0.11, 0),
)


def punch(g):
    windup = shifted(g, hips=(-0.03, 0, -0.01), hip_turn=(-8, 0, 0), chest_turn=(-12, -2, 0), rhand=(-0.09, -0.05, -0.05))
    strike = pose(
        g, hips=(0.15, 0.02, 0.875), hip_turn=(6, 8, 0), chest_turn=(34, 15, 0), head_turn=(-4, 8, 0),
        rhand=(0.92, 0.02, 1.40), relbow=(0, -0.7, -0.7), rpalm=(0, 0, -1), shrug=(4, 20),
        lhand=(0.33, 0.13, 1.40), rstep=(-22, 34), rknee=(1, -0.3, 0.1), lknee=(1, 0, 0.1),
    )
    hold = shifted(strike, hips=(0.012, 0, 0), chest_turn=(3, 1, 0))
    back = pose(shifted(g, hips=(0.05, 0, -0.01), chest_turn=(18, 2, 0)), rhand=(0.46, -0.10, 1.37))
    return [(0, g), (2, windup), (5, strike), (7, hold), (12, back), (18, g)]


def kick(g):
    chamber = pose(
        g, hips=(0.05, 0.03, 0.905), hip_turn=(-6, -8, 0), chest_turn=(-22, 4, 0), head_turn=(-10, 6, 0),
        rfoot=(0.24, -0.08, 0.50), rstep=(-8, 42), rknee=(1, -0.15, 0.75), lstep=(12, 0),
        lhand=(0.36, 0.12, 1.36), rhand=(0.17, -0.20, 1.27),
    )
    strike = pose(
        g, hips=(0.13, 0.05, 0.905), hip_turn=(18, -24, 0), chest_turn=(-8, -17, 0), head_turn=(-8, 0, 0),
        rfoot=(1.12, -0.02, 0.96), rstep=(0, -28), rknee=(0.2, -0.15, 1), lstep=(26, 8),
        lhand=(0.28, 0.20, 1.36), rhand=(-0.12, -0.33, 1.12), relbow=(-0.6, -0.6, -0.6),
    )
    hold = shifted(strike, hips=(0.01, 0, 0), rfoot=(0.01, 0, 0.01))
    fold = pose(chamber, rfoot=(0.34, -0.06, 0.46), rstep=(-6, 30))
    land = pose(shifted(g, hips=(0.02, 0, -0.02)), rfoot=(-0.05, -0.11, 0.05), rstep=(-40, 12))
    return [(0, g), (5, chamber), (10, strike), (13, hold), (19, fold), (26, land), (32, g)]


def hit(g):
    snap = pose(
        g, hips=(-0.09, 0, 0.885), hip_turn=(-56, -6, 0), chest_turn=(-66, -20, 6), head_turn=(-46, -30, 6),
        lhand=(0.30, 0.20, 1.16), rhand=(0.00, -0.38, 1.10), relbow=(-0.8, -0.6, -0.3), lelbow=(0.2, 0.8, -0.6),
        rstep=(-55, 4),
    )
    bend = pose(shifted(g, hips=(-0.05, 0, -0.03), chest_turn=(-8, 6, 0), head_turn=(-8, 8, 0)),
                lhand=(0.33, 0.14, 1.20), rhand=(0.12, -0.24, 1.18))
    return [(0, g), (3, snap), (7, shifted(snap, chest_turn=(3, 5, 0), head_turn=(6, 8, 0))), (15, bend), (24, g)]


def block_hit(g):
    guard = pose(BLOCK)
    jolt = shifted(BLOCK, hips=(-0.055, 0, -0.02), chest_turn=(-6, -7, 0), head_turn=(0, 6, 0),
                   lhand=(-0.07, 0, -0.02), rhand=(-0.07, 0, -0.02))
    return [(0, guard), (2, jolt), (6, shifted(jolt, hips=(0.01, 0, 0))), (14, guard)]


def knockdown(g):
    snap = hit(g)[1][1]
    airborne = pose(
        g, hips=(-0.24, 0, 0.66), hip_turn=(-40, -42, 0), chest_turn=(-40, -58, 0), head_turn=(-30, -44, 0),
        lhand=(0.10, 0.42, 1.10), rhand=(0.02, -0.52, 1.02), lelbow=(-0.4, 0.8, -0.4), relbow=(-0.4, -0.8, -0.4),
        lfoot=(0.40, 0.10, 0.16), rfoot=(0.30, -0.14, 0.04), lstep=(-10, -34), rstep=(-30, -24),
        lknee=(0.6, 0.1, 0.8), rknee=(0.6, -0.3, 0.8), shrug=(0, 0),
    )
    lying = pose(
        g, hips=(-0.20, 0, 0.135), hip_turn=(-14, -86, 0), chest_turn=(-12, -88, 0), head_turn=(-26, -84, 0),
        lhand=(-0.48, 0.52, 0.09), rhand=(-0.42, -0.58, 0.09), lelbow=(-0.2, 0.9, 0.1), relbow=(-0.3, -0.9, 0.1),
        lpalm=(0, 0, 1), rpalm=(0, 0, 1),
        lfoot=(0.36, 0.17, 0.00), rfoot=(0.71, -0.20, 0.17), lstep=(8, 0), rstep=(-34, -66),
        lknee=(0.35, 0.1, 1), rknee=(0.1, -0.5, 1), shrug=(0, 0),
    )
    impact = shifted(lying, hips=(0, 0, 0.02), lfoot=(0.10, 0, 0.18), rfoot=(-0.04, 0, 0.16), head_turn=(0, 14, 0),
                     lhand=(0.1, 0, 0.12), rhand=(0.1, 0, 0.12), lstep=(0, -30))
    bounce = shifted(lying, hips=(-0.01, 0, 0.055), chest_turn=(0, 7, 0), lfoot=(0.04, 0, 0.05), head_turn=(0, 10, 0))
    return [(0, g), (4, snap), (13, airborne), (22, impact), (28, bounce), (35, lying), (45, lying)]


def jump(g):
    push = pose(
        g, hips=(0.02, 0, 0.965), hip_turn=(-40, 8, 0), chest_turn=(-36, 6, 0), head_turn=(-12, 0, 0),
        lhand=(0.36, 0.14, 1.56), rhand=(0.20, -0.22, 1.50), lfoot=(0.14, 0.09, 0.05), rfoot=(-0.18, -0.12, 0.02),
        lstep=(-14, 48), rstep=(-40, 55),
    )
    tuck = pose(
        g, hips=(0, 0, 0.98), hip_turn=(-38, 20, 0), chest_turn=(-34, 26, 0), head_turn=(-12, 14, 0),
        lhand=(0.44, 0.18, 1.30), rhand=(0.18, -0.34, 1.26), lfoot=(0.20, 0.12, 0.42), rfoot=(-0.14, -0.13, 0.34),
        lstep=(-14, 30), rstep=(-34, 46), lknee=(1, 0.1, 0.6), rknee=(1, -0.4, 0.4),
    )
    reach = pose(
        g, hips=(0, 0, 0.935), chest_turn=(-40, 14, 0), lhand=(0.40, 0.18, 1.22), rhand=(0.10, -0.32, 1.16),
        lfoot=(0.24, 0.10, 0.03), rfoot=(-0.20, -0.13, 0.03), lstep=(-14, 18), rstep=(-50, 26),
    )
    return [(0, push), (14, tuck), (26, tuck), (40, reach), (42, reach)]


def idle(g, seconds=1.6):
    n = int(seconds * FPS)
    breathe = shifted(g, hips=(0.006, 0, -0.018), chest_turn=(2, 1.6, 0), lhand=(0.012, 0, -0.022),
                      rhand=(-0.006, 0, -0.018), shrug=(3, 3))
    return [(0, g), (n // 2, breathe), (n, g)]


def walk(g, frames, stride, direction):
    """Ayak yerdeyken tam olarak yürüyüş hızı kadar geriye kayar; zemin kaymaz."""
    planted = 0.58
    half = stride * planted / 2

    def foot(phase, center, side):
        phase %= 1
        if phase < planted:
            return np.array([center + direction * (half - 2 * half * phase / planted), side, 0]), 0.0
        s = (phase - planted) / (1 - planted)
        smooth = s * s * (3 - 2 * s)
        return np.array([center + direction * (-half + 2 * half * smooth), side, 0.085 * np.sin(np.pi * s)]), np.sin(np.pi * s)

    keys = []
    for i in range(0, frames + 1, 2):
        t = i / frames
        left, up_l = foot(t, 0.09, 0.085)
        right, up_r = foot(t + 0.5, -0.05, -0.115)
        sway = np.sin(2 * np.pi * t)
        p = pose(shifted(g, hips=(0.03 * direction, 0, -0.018 + 0.016 * np.cos(4 * np.pi * t)),
                         hip_turn=(14 + 7 * sway * direction, 3 * direction, 0),
                         chest_turn=(8 - 5 * sway * direction, 3 * direction, 0),
                         lhand=(0.03 * sway, 0, 0), rhand=(-0.03 * sway, 0, 0)),
                 lfoot=left, rfoot=right, lstep=(-12, 4 + 22 * up_l), rstep=(-34, 8 + 24 * up_r),
                 rknee=(1, -0.45, 0.1))
        keys.append((i, p))
    return keys


def win_roar(g):
    """Kor: yumruğunu kaldırır, göğsünü gerer."""
    down = pose(
        g, hips=(0, 0, 0.93), hip_turn=(-58, 0, 0), chest_turn=(-62, 4, 0), head_turn=(-50, 8, 0),
        lhand=(0.24, 0.36, 0.98), rhand=(0.10, -0.42, 0.98), lfoot=(0.20, 0.12, 0), rfoot=(-0.20, -0.10, 0),
        rstep=(-74, 0), lstep=(-34, 0),
    )
    up = pose(
        down, hips=(0, 0, 0.945), chest_turn=(-66, -9, 0), head_turn=(-54, -14, 0),
        rhand=(-0.12, -0.24, 2.00), relbow=(-0.8, -0.6, 0), rpalm=(-0.3, 1, 0), shrug=(4, 34),
        lhand=(0.22, 0.30, 1.02), lelbow=(0.6, 0.8, -0.2), lpalm=(-0.6, -0.6, 0.5),
    )
    return [(0, g), (14, down), (26, up), (56, shifted(up, chest_turn=(0, 2, 0), rhand=(0, 0, -0.03))), (86, up)], 26


def win_salute(g):
    """Poyraz: yumruklarını göğsünde birleştirip selam verir."""
    stand = pose(
        g, hips=(0, 0, 0.945), hip_turn=(-62, 0, 0), chest_turn=(-62, 0, 0), head_turn=(-48, 0, 0),
        lhand=(0.24, -0.19, 1.24), rhand=(0.06, -0.31, 1.24), lelbow=(0.7, 0.5, -0.5), relbow=(-0.7, -0.4, -0.5),
        lpalm=(-0.6, 0.6, 0), rpalm=(0.6, 0.6, 0),
        lfoot=(0.12, 0.06, 0), rfoot=(-0.13, -0.05, 0), rstep=(-82, 0), lstep=(-44, 0),
    )
    bow = shifted(stand, chest_turn=(0, 17, 0), head_turn=(0, 20, 0), hip_turn=(0, 6, 0), hips=(-0.03, 0, -0.006),
                  lhand=(0.05, -0.03, -0.05), rhand=(0.05, -0.03, -0.05))
    return [(0, g), (18, stand), (34, bow), (46, bow), (62, stand), (92, shifted(stand, chest_turn=(0, 1.5, 0))),
            (122, stand)], 62


def clips(name):
    """Hareket adı -> (kareler, bilgi). Bilgi oyuna clips.json olarak gider."""
    g = pose(SPAR if name == "poyraz" else GUARD)
    win, win_loop = (win_salute if name == "poyraz" else win_roar)(g)
    breathe = lambda base: idle(pose(base))
    return {
        "idle": (idle(g), {"loop": 0}),
        "walk": (walk(g, 26, 1.17, 1), {"loop": 0, "stride": 1.17}),
        "back": (walk(g, 28, 0.98, -1), {"loop": 0, "stride": 0.98}),
        "crouch": (breathe(CROUCH), {"loop": 0}),
        "block": (breathe(BLOCK), {"loop": 0}),
        "blockHit": (block_hit(g), {}),
        "jump": (jump(g), {}),
        "punch": (punch(g), {"strike": [5, 8]}),
        "kick": (kick(g), {"strike": [10, 14]}),
        "hit": (hit(g), {}),
        "knockdown": (knockdown(g), {}),
        "win": (win, {"loop": win_loop}),
    }


def sample(keys):
    """Anahtar pozları taşma yapmayan yumuşak eğriyle (PCHIP) her kareye yayar."""
    times = np.array([k for k, _ in keys], dtype=float)
    names = list(keys[0][1])
    flat = np.array([np.concatenate([p[n] for n in names]) for _, p in keys])
    step = np.diff(times)[:, None]
    slope = np.diff(flat, axis=0) / step
    tangent = np.zeros_like(flat)
    if len(keys) > 2:
        a, b = slope[:-1], slope[1:]
        w1, w2 = 2 * step[1:] + step[:-1], step[1:] + 2 * step[:-1]
        same = a * b > 0
        with np.errstate(divide="ignore", invalid="ignore"):
            mean = (w1 + w2) / (w1 / a + w2 / b)
        tangent[1:-1] = np.where(same, mean, 0)
    if np.allclose(flat[0], flat[-1]) and len(keys) > 6 and np.ptp(np.diff(times)) == 0:
        tangent[0] = tangent[-1] = (slope[0] + slope[-1]) / 2  # Döngünün eki belli olmasın.
    out = []
    for frame in range(int(times[-1]) + 1):
        i = min(np.searchsorted(times, frame, side="right") - 1, len(times) - 2)
        h = times[i + 1] - times[i]
        t = (frame - times[i]) / h
        value = ((2 * t**3 - 3 * t**2 + 1) * flat[i] + (t**3 - 2 * t**2 + t) * h * tangent[i]
                 + (-2 * t**3 + 3 * t**2) * flat[i + 1] + (t**3 - t**2) * h * tangent[i + 1])
        p, at = {}, 0
        for n in names:
            size = len(keys[0][1][n])
            p[n] = value[at:at + size]
            at += size
        out.append(p)
    return out


# --- İskelet çözümü --------------------------------------------------------


class Solver:
    """Bir pozdan her kemiğin dünya dönüşünü ve kalça konumunu bulur."""

    def __init__(self, fighter):
        self.rest = {n.split(":")[1]: (h, t) for n, (h, t, _) in fighter.joints.items()}
        self.parents = {n.split(":")[1]: (p or "").split(":")[-1] for n, (_, _, p) in fighter.joints.items()}
        self.scale = fighter.height / 1.8
        self.missed = 0.0
        self.palms = {}
        for side, palm in fighter.palms.items():
            along = unit(self.rest[side + "Hand"][1] - self.rest[side + "Hand"][0])
            self.palms[side] = unit(palm - along * (palm @ along))

    def head(self, name):
        return self.rest[name][0]

    def limb(self, start, target, pole, upper, lower, end, hinge):
        """İki kemikli ters kinematik. Dönüş: üst ve alt kemiğin dünya dönüşü."""
        a_rest, b_rest = self.head(lower) - self.head(upper), self.head(end) - self.head(lower)
        a, b = np.linalg.norm(a_rest), np.linalg.norm(b_rest)
        to = target - start
        distance = np.linalg.norm(to)
        reach = np.clip(distance, abs(a - b) + 0.02, (a + b) * 0.998)
        self.missed = max(self.missed, distance - reach)
        axis = unit(to)
        side = unit(pole - axis * (pole @ axis))
        cos = np.clip((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1)
        joint = start + a * (axis * cos + side * np.sqrt(1 - cos * cos))
        finish = start + axis * reach
        bend = -np.cross(axis, side)

        def fit(rest, now):
            r1 = unit(rest)
            r2 = unit(hinge - r1 * (hinge @ r1))
            n1 = unit(now)
            n2 = unit(bend - n1 * (bend @ n1))
            return np.stack([n1, n2, np.cross(n1, n2)], 1) @ np.stack([r1, r2, np.cross(r1, r2)], 1).T

        return fit(a_rest, joint - start), fit(b_rest, finish - joint)

    def solve(self, p):
        s = self.scale
        turns, places = {}, {}
        turns["Hips"], chest, head = body(*p["hip_turn"]), body(*p["chest_turn"]), body(*p["head_turn"])
        for i, name in enumerate(("Spine", "Spine1", "Spine2"), 1):
            turns[name] = between(turns["Hips"], chest, i / 3)
        turns["Neck"], turns["Head"] = between(chest, head, 0.5), head
        # `hips` iki bacağın ortasıdır; kemik biraz yukarıda başlar.
        middle = (self.head("LeftUpLeg") + self.head("RightUpLeg")) / 2
        places["Hips"] = blender(p["hips"]) * s + turns["Hips"] @ (self.head("Hips") - middle)

        def place(name):
            parent = self.parents[name]
            places[name] = places[parent] + turns[parent] @ (self.head(name) - self.head(parent))
            return places[name]

        for name in ("Spine", "Spine1", "Spine2", "Neck", "Head"):
            place(name)
        for side, sign, key, lift in (("Left", 1, "l", p["shrug"][0]), ("Right", -1, "r", p["shrug"][1])):
            place(side + "Shoulder")
            target = blender(p[key + "hand"]) * s
            turns[side + "Shoulder"] = chest @ ry(-sign * lift)
            start = place(side + "Arm")
            upper, lower, end = side + "Arm", side + "ForeArm", side + "Hand"
            hinge = np.cross(self.head(lower) - self.head(upper), self.head(end) - self.head(lower))
            turns[upper], turns[lower] = self.limb(start, target, blender(p[key + "elbow"]), upper, lower, end, unit(hinge))
            place(lower)
            place(end)
            along = turns[lower] @ unit(self.head(end) - self.head(lower))
            hand_rest = unit(self.rest[end][1] - self.rest[end][0])
            now = turns[lower] @ hand_rest
            swing = turn(np.cross(now, along) + 1e-9, np.arccos(np.clip(now @ along, -1, 1)))
            hand = swing @ turns[lower]
            palm, want = hand @ self.palms[side], blender(p[key + "palm"])
            want = unit(want - along * (want @ along))
            twist = np.arctan2(np.cross(palm, want) @ along, palm @ want)
            twist = np.clip(twist, -1.9, 1.9)
            turns[end] = turn(along, twist) @ hand
            turns[lower] = turn(along, twist * 0.5) @ turns[lower]

            start = place(side + "UpLeg")
            yaw, pitch = p[key + "step"]
            foot = rz(yaw) @ rx(pitch)
            ball = blender(p[key + "foot"]) * s
            ball[2] += self.head(side + "ToeBase")[2]
            ankle = ball + foot @ (self.head(side + "Foot") - self.head(side + "ToeBase"))
            upper, lower, end = side + "UpLeg", side + "Leg", side + "Foot"
            turns[upper], turns[lower] = self.limb(start, ankle, blender(p[key + "knee"]), upper, lower, end, np.array([1.0, 0, 0]))
            place(lower)
            place(end)
            turns[end] = foot
            grounded = p[key + "foot"][2] < 0.02
            turns[side + "ToeBase"] = rz(yaw) @ rx(min(pitch, 0) if grounded else pitch)
            place(side + "ToeBase")
        return turns, places
