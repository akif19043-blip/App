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


def low_kick():
    """Eğilirken tekme: çömelik kalıp sağ bacağıyla yere yakın süpürür."""
    crouch = pose(CROUCH)
    chamber = pose(
        crouch, hips=(-0.02, 0.03, 0.44), hip_turn=(-20, 12, 0), chest_turn=(-30, 30, 0), head_turn=(-12, 10, 0),
        lfoot=(0.10, 0.13, 0), lstep=(4, 30), lknee=(1, 0.5, 0.3),
        rfoot=(0.26, -0.18, 0.10), rstep=(-14, 8), rknee=(0.8, -0.5, 0.9),
        lhand=(0.38, 0.14, 0.92), rhand=(0.02, -0.34, 0.78), relbow=(-0.7, -0.6, -0.2),
    )
    strike = pose(
        chamber, hips=(0.04, 0.05, 0.42), hip_turn=(26, -6, 0), chest_turn=(-4, 8, 4), head_turn=(-6, 6, 0),
        lfoot=(-0.02, 0.14, 0), lstep=(26, 38), lknee=(0.9, 0.8, 0.3),
        rfoot=(0.96, -0.02, 0.12), rstep=(4, -46), rknee=(0.2, -0.3, 1),
        lhand=(0.32, 0.24, 0.96), rhand=(-0.36, -0.30, 0.62), relbow=(-0.8, -0.4, 0.1),
    )
    hold = shifted(strike, hip_turn=(6, 0, 0), rfoot=(0, 0.04, 0))
    fold = pose(chamber, rfoot=(0.22, -0.14, 0.05), hip_turn=(-14, 14, 0))
    return [(0, crouch), (4, chamber), (7, strike), (10, hold), (17, fold), (25, crouch)]


def air_kick(g):
    """Zıplarken tekme: bir dizi karnında, sağ bacağı ileri aşağı uzanır. Yere değince diz kırar."""
    tuck = jump(g)[1][1]
    strike = pose(
        g, hips=(0.06, 0.03, 0.98), hip_turn=(18, -20, 6), chest_turn=(-16, -4, 6), head_turn=(-8, 10, 0),
        rfoot=(0.98, -0.03, 0.62), rstep=(2, -22), rknee=(0.3, -0.15, 1),
        lfoot=(-0.02, 0.10, 0.52), lstep=(4, 62), lknee=(1, 0.25, 0.4),
        lhand=(0.32, 0.28, 1.42), rhand=(-0.34, -0.34, 1.22), relbow=(-0.8, -0.5, 0),
    )
    hold = shifted(strike, hips=(0.01, 0, 0), rfoot=(0, 0, -0.04), chest_turn=(2, 3, 0))
    land = pose(
        g, hips=(0.02, 0.01, 0.70), hip_turn=(-20, 18, 0), chest_turn=(-22, 26, 0), head_turn=(-10, 6, 0),
        rfoot=(0.24, -0.08, 0), rstep=(-14, 0), rknee=(1, -0.3, 0.2), lfoot=(-0.24, 0.12, 0), lstep=(-6, 44), lknee=(1, 0.3, 0),
        lhand=(0.40, 0.16, 1.08), rhand=(0.18, -0.26, 1.06),
    )
    return [(0, tuck), (6, strike), (18, hold), (22, land), (30, g)]


def hook(g):
    """Kombonun ikinci vuruşu: sol kroşe. Yumruktan dönen gövdeyle başlar."""
    load = pose(
        g, hips=(0.08, 0.02, 0.88), hip_turn=(-2, 7, 0), chest_turn=(30, 12, 3), head_turn=(-4, 8, 0),
        lhand=(0.27, 0.36, 1.33), lelbow=(-0.2, 1, -0.35), rhand=(0.24, -0.13, 1.42), rstep=(-28, 28),
    )
    strike = pose(
        g, hips=(0.13, 0, 0.87), hip_turn=(-62, 7, 0), chest_turn=(-66, 11, -4), head_turn=(-12, 8, 0),
        lhand=(0.80, 0.03, 1.43), lelbow=(-0.3, 1, 0.15), lpalm=(-0.2, -0.3, -1), lstep=(-46, 24), lknee=(1, -0.5, 0.1),
        rhand=(0.20, -0.20, 1.40), shrug=(22, 6), rstep=(-50, 20),
    )
    hold = shifted(strike, chest_turn=(-9, 0, 0), lhand=(-0.05, -0.15, 0))
    back = pose(shifted(g, hips=(0.05, 0, -0.01), chest_turn=(-10, 2, 0)), lhand=(0.44, 0.04, 1.36))
    return [(0, load), (3, shifted(load, chest_turn=(-6, 0, 0), lhand=(0.05, 0.02, 0.05))), (6, strike), (9, hold), (18, back), (29, g)]


def finisher(g):
    """Kombonun son vuruşu: arka bacakla yüksek döner tekme."""
    load = pose(
        g, hips=(0.03, 0.02, 0.88), hip_turn=(-60, 5, 0), chest_turn=(-68, 9, 0), head_turn=(-12, 8, 0),
        lhand=(0.40, 0.08, 1.38), rhand=(0.18, -0.20, 1.36), rstep=(-50, 30),
    )
    swing = pose(
        g, hips=(0.07, 0.06, 0.92), hip_turn=(2, -8, 14), chest_turn=(-20, -2, 10), head_turn=(-8, 4, 4),
        rfoot=(0.22, -0.52, 0.72), rstep=(-46, -20), rknee=(0.7, -0.8, 0.7), lstep=(24, 6), lknee=(1, 0.3, 0.1),
        lhand=(0.32, 0.18, 1.38), rhand=(0.02, -0.38, 1.20), relbow=(-0.6, -0.6, -0.5),
    )
    strike = pose(
        g, hips=(0.14, 0.08, 0.93), hip_turn=(50, -16, 30), chest_turn=(14, -14, 24), head_turn=(-4, 0, 10),
        rfoot=(0.93, 0.02, 1.47), rstep=(40, -56), rknee=(0.3, -0.7, 0.8), lstep=(56, 14), lknee=(0.8, 0.7, 0.1),
        lhand=(0.24, 0.26, 1.40), rhand=(-0.30, -0.30, 1.12), relbow=(-0.8, -0.4, -0.4),
    )
    through = pose(strike, hip_turn=(74, -12, 24), chest_turn=(40, -8, 18), rfoot=(0.80, 0.38, 1.24), rstep=(74, -46))
    fold = pose(
        g, hips=(0.08, 0.05, 0.90), hip_turn=(34, -2, 8), chest_turn=(12, 4, 6), rfoot=(0.34, 0.12, 0.46),
        rstep=(30, 10), rknee=(1, 0.1, 0.6), lstep=(34, 4), lhand=(0.34, 0.14, 1.36), rhand=(0.10, -0.24, 1.28),
    )
    land = pose(shifted(g, hips=(0.03, 0, -0.03), chest_turn=(12, 3, 0), hip_turn=(14, 0, 0)), rfoot=(-0.08, -0.12, 0.05), rstep=(-34, 14))
    return [(0, load), (5, swing), (10, strike), (14, through), (21, fold), (30, land), (38, g)]


def ember(g):
    """Kor'un özel hareketi: geriye gerilir, ileri atılıp yanan yumruğunu saplar."""
    gather = pose(
        g, hips=(-0.12, 0, 0.74), hip_turn=(-64, 10, 0), chest_turn=(-86, 16, 0), head_turn=(-22, 8, 0),
        rhand=(-0.30, -0.36, 1.00), relbow=(-0.9, -0.2, -0.1), lhand=(0.46, 0.10, 1.28),
        lfoot=(0.28, 0.10, 0), rfoot=(-0.36, -0.14, 0), rstep=(-62, 10),
    )
    leap = pose(
        g, hips=(0.04, 0, 0.86), hip_turn=(-40, 20, 0), chest_turn=(-46, 28, 0), head_turn=(-14, 4, 0),
        rhand=(-0.16, -0.36, 1.16), relbow=(-0.9, -0.3, 0), lhand=(0.44, 0.16, 1.24),
        lfoot=(0.46, 0.09, 0.15), lstep=(-8, -16), lknee=(1, 0, 0.5), rfoot=(-0.50, -0.12, 0.10), rstep=(-24, 58),
    )
    strike = pose(
        g, hips=(0.12, 0.02, 0.76), hip_turn=(14, 14, 0), chest_turn=(42, 24, 0), head_turn=(-2, 4, 0),
        rhand=(0.98, 0.01, 1.22), relbow=(0, -0.7, -0.7), rpalm=(0, 0, -1), shrug=(0, 22),
        lhand=(0.10, 0.36, 1.06), lelbow=(-0.8, 0.5, -0.2),
        lfoot=(0.50, 0.10, 0), lstep=(-6, 0), lknee=(1, 0.05, 0.2), rfoot=(-0.52, -0.12, 0), rstep=(-22, 52), rknee=(1, -0.3, 0),
    )
    hold = shifted(strike, hips=(0.03, 0, -0.01), chest_turn=(5, 1, 0))
    rise = pose(shifted(g, hips=(0.06, 0, -0.07), chest_turn=(24, 8, 0)), rhand=(0.50, -0.12, 1.26), lfoot=(0.38, 0.10, 0), rfoot=(-0.34, -0.13, 0))
    return [(0, g), (7, gather), (10, shifted(gather, hips=(-0.02, 0, -0.03), chest_turn=(-4, 2, 0))), (14, leap),
            (18, strike), (26, hold), (37, rise), (50, g)]


def gale(g):
    """Poyraz'ın özel hareketi: rüzgârı belinde toplar, iki yumruğuyla ileri iter."""
    gather = pose(
        g, hips=(-0.12, 0, 0.80), hip_turn=(-72, 6, 0), chest_turn=(-90, 10, -4), head_turn=(-18, 6, 0),
        lhand=(0.12, -0.26, 1.06), lelbow=(0.5, 0.3, -0.8), lpalm=(-0.2, -0.3, -1),
        rhand=(-0.12, -0.36, 0.98), relbow=(-0.9, -0.3, -0.2), rpalm=(0.2, 0.2, 1), rfoot=(-0.34, -0.12, 0), rstep=(-66, 0),
    )
    strike = pose(
        g, hips=(0.13, 0.02, 0.80), hip_turn=(-10, 10, 0), chest_turn=(-2, 15, 0), head_turn=(-6, 4, 0),
        lhand=(0.80, 0.11, 1.24), lelbow=(0, 0.6, -0.8), lpalm=(0, -1, 0),
        rhand=(0.80, -0.10, 1.20), relbow=(0, -0.6, -0.8), rpalm=(0, 1, 0), shrug=(14, 14),
        lfoot=(0.46, 0.09, 0), rfoot=(-0.42, -0.12, 0), rstep=(-30, 34), rknee=(1, -0.4, 0.1), lknee=(1, 0.05, 0.1),
    )
    hold = shifted(strike, hips=(0.02, 0, 0), chest_turn=(0, 2, 0))
    back = pose(shifted(g, hips=(0.04, 0, -0.03), chest_turn=(16, 5, 0)), lhand=(0.52, 0.07, 1.24), rhand=(0.40, -0.12, 1.20))
    return [(0, g), (8, gather), (13, shifted(gather, hips=(-0.02, 0, -0.02), chest_turn=(-5, 1, 0))), (18, strike), (26, hold),
            (36, back), (48, g)]


def tide(g):
    """Derya'nın özel hareketi: suyu arkasından alçakta toplar, eğilip iki avcuyla ileri süpürür."""
    gather = pose(
        g, hips=(-0.14, 0, 0.70), hip_turn=(-78, 14, 0), chest_turn=(-104, 22, -8), head_turn=(-20, 6, 0),
        lhand=(-0.12, -0.34, 0.72), lelbow=(0.4, 0.2, -1), lpalm=(0.3, 0, 1),
        rhand=(-0.38, -0.42, 0.78), relbow=(-0.8, -0.4, -0.2), rpalm=(0.3, 0, 1),
        lfoot=(0.34, 0.10, 0), rfoot=(-0.38, -0.14, 0), rstep=(-72, 0), lknee=(1, 0.2, 0.2), rknee=(0.7, -1, 0.1),
    )
    scoop = pose(gather, hips=(0.02, 0, 0.62), chest_turn=(-50, 40, -4), lhand=(0.36, -0.10, 0.36), rhand=(0.18, -0.34, 0.34))
    strike = pose(
        g, hips=(0.16, 0.02, 0.66), hip_turn=(-10, 18, 0), chest_turn=(6, 26, 0), head_turn=(-4, 0, 0),
        lhand=(0.78, 0.18, 1.02), lelbow=(0, 0.7, -0.7), lpalm=(0.5, 0, 1),
        rhand=(0.82, -0.12, 0.96), relbow=(0, -0.7, -0.7), rpalm=(0.5, 0, 1), shrug=(10, 10),
        lfoot=(0.50, 0.10, 0), rfoot=(-0.50, -0.14, 0), rstep=(-34, 40), lknee=(1, 0.1, 0.1), rknee=(1, -0.4, 0),
    )
    lift = shifted(strike, hips=(0.01, 0, 0.03), chest_turn=(0, -8, 0), lhand=(-0.02, 0.06, 0.20), rhand=(-0.02, -0.04, 0.20))
    back = pose(shifted(g, hips=(0.05, 0, -0.06), chest_turn=(20, 5, 0)), lhand=(0.54, 0.12, 1.22), rhand=(0.42, -0.14, 1.18))
    return [(0, g), (8, gather), (13, scoop), (18, strike), (26, lift), (36, back), (48, g)]


def quake(g):
    """Toprak'ın özel hareketi: iki yumruğunu başının üstüne kaldırıp yere indirir."""
    raise_up = pose(
        g, hips=(-0.04, 0, 0.93), hip_turn=(-34, -8, 0), chest_turn=(-28, -20, 0), head_turn=(-12, -14, 0),
        lhand=(-0.02, 0.10, 1.92), lelbow=(0.6, 0.9, 0.2), lpalm=(0, -1, 0),
        rhand=(-0.04, -0.12, 1.92), relbow=(0.6, -0.9, 0.2), rpalm=(0, 1, 0), shrug=(34, 34),
        lfoot=(0.34, 0.14, 0), rfoot=(-0.26, -0.16, 0), lstep=(-14, 0), rstep=(-56, 24),
    )
    strike = pose(
        g, hips=(0.10, 0, 0.50), hip_turn=(-24, 42, 0), chest_turn=(-14, 74, 0), head_turn=(-8, 30, 0),
        lhand=(0.66, 0.10, 0.10), lelbow=(0.2, 1, 0.1), lpalm=(0, -1, 0),
        rhand=(0.64, -0.13, 0.10), relbow=(0.2, -1, 0.1), rpalm=(0, 1, 0), shrug=(-6, -6),
        lfoot=(0.42, 0.18, 0), rfoot=(-0.30, -0.18, 0), lstep=(-10, 0), rstep=(-46, 44), lknee=(1, 0.6, 0.2), rknee=(1, -0.9, 0.1),
    )
    hold = shifted(strike, hips=(0, 0, -0.02), chest_turn=(0, 3, 0))
    rise = pose(shifted(g, hips=(0.02, 0, -0.14), chest_turn=(12, 26, 0), head_turn=(0, 8, 0)),
                lhand=(0.48, 0.16, 0.92), rhand=(0.36, -0.20, 0.94), lfoot=(0.36, 0.14, 0), rfoot=(-0.28, -0.16, 0))
    return [(0, g), (10, raise_up), (17, shifted(raise_up, hips=(-0.02, 0, 0.01), chest_turn=(0, -5, 0))), (22, strike),
            (30, hold), (42, rise), (55, g)]


def bolt(g):
    """Şimşek'in özel hareketi: yere çöküp fırlar, bacağını uzatıp uçar."""
    load = pose(
        g, hips=(-0.10, 0, 0.62), hip_turn=(-40, 24, 0), chest_turn=(-44, 38, 0), head_turn=(-14, 6, 0),
        lhand=(0.34, 0.16, 0.92), rhand=(-0.26, -0.34, 0.86), relbow=(-0.9, -0.3, 0.2),
        lfoot=(0.22, 0.10, 0), rfoot=(-0.30, -0.13, 0), rstep=(-40, 44), lknee=(1, 0.1, 0.2),
    )
    leap = pose(
        g, hips=(0.02, 0.02, 0.98), hip_turn=(-10, 0, 0), chest_turn=(-24, 8, 0), head_turn=(-10, 4, 0),
        rfoot=(0.34, -0.10, 0.72), rstep=(-6, 20), rknee=(1, -0.1, 0.8),
        lfoot=(-0.18, 0.06, 0.34), lstep=(-6, 60), lknee=(1, 0.1, 0),
        lhand=(0.30, 0.24, 1.36), rhand=(-0.16, -0.40, 1.16), relbow=(-0.8, -0.5, -0.2),
    )
    strike = pose(
        g, hips=(0.10, 0.04, 1.00), hip_turn=(20, -26, 6), chest_turn=(-14, -10, 4), head_turn=(-8, 0, 0),
        rfoot=(1.02, -0.02, 1.14), rstep=(4, -24), rknee=(0.2, -0.2, 1),
        lfoot=(0.06, 0.08, 0.52), lstep=(6, 64), lknee=(1, 0.3, 0.5),
        lhand=(0.24, 0.32, 1.40), rhand=(-0.40, -0.30, 1.26), relbow=(-0.8, -0.4, 0.1),
    )
    hold = shifted(strike, hips=(0.02, 0, -0.03), rfoot=(0.01, 0, -0.03), lfoot=(0, 0, -0.05))
    land = pose(
        g, hips=(0.06, 0.01, 0.72), hip_turn=(-10, 20, 0), chest_turn=(-14, 26, 0), head_turn=(-8, 4, 0),
        rfoot=(0.34, -0.08, 0), rstep=(-10, 0), rknee=(1, -0.2, 0.2), lfoot=(-0.30, 0.12, 0), lstep=(-6, 48), lknee=(1, 0.3, 0),
        lhand=(0.40, 0.18, 1.06), rhand=(0.16, -0.28, 1.08),
    )
    return [(0, g), (6, load), (9, leap), (13, strike), (20, hold), (28, land), (45, g)]


def frost(g):
    """Ayaz'ın özel hareketi: sol eli arkada, sağ avcunda topladığı buzu yüz hizasından fırlatır."""
    gather = pose(
        g, hips=(-0.08, 0, 0.88), hip_turn=(-66, 0, 0), chest_turn=(-78, -2, 0), head_turn=(-18, 0, 0),
        lhand=(0.40, 0.02, 1.36), lelbow=(0, 0.6, -0.9), lpalm=(-0.4, -1, 0),
        rhand=(-0.02, -0.34, 1.44), relbow=(-0.9, -0.5, -0.4), rpalm=(0.2, 1, 0.3), shrug=(4, 14), rstep=(-64, 4),
    )
    curl = shifted(gather, rhand=(0.03, 0.10, -0.12), chest_turn=(-8, 0, 0), hips=(-0.02, 0, -0.02))
    strike = pose(
        g, hips=(0.12, 0.02, 0.885), hip_turn=(-6, 4, 0), chest_turn=(28, 6, 0), head_turn=(-4, 2, 0),
        rhand=(0.88, 0.00, 1.42), relbow=(0, -0.7, -0.7), rpalm=(1, 0, 0.3), shrug=(0, 18),
        lhand=(-0.16, 0.16, 1.02), lelbow=(-0.6, 1, -0.1), lpalm=(-1, 0, 0),
        lfoot=(0.34, 0.08, 0), rstep=(-30, 32), rknee=(1, -0.3, 0.1),
    )
    hold = shifted(strike, hips=(0.01, 0, 0), rhand=(0.01, 0, 0.02))
    back = pose(shifted(g, hips=(0.04, 0, -0.01), chest_turn=(18, 1, 0)), rhand=(0.48, -0.10, 1.34), lhand=(0.20, 0.14, 1.20))
    return [(0, g), (8, gather), (13, curl), (18, strike), (26, hold), (36, back), (48, g)]


def hit_head(g):
    """Başa darbe: baş ve göğüs geriye savrulur."""
    snap = pose(
        g, hips=(-0.09, 0, 0.885), hip_turn=(-56, -6, 0), chest_turn=(-66, -20, 6), head_turn=(-46, -30, 6),
        lhand=(0.30, 0.20, 1.16), rhand=(0.00, -0.38, 1.10), relbow=(-0.8, -0.6, -0.3), lelbow=(0.2, 0.8, -0.6),
        rstep=(-55, 4),
    )
    bend = pose(shifted(g, hips=(-0.05, 0, -0.03), chest_turn=(-8, 6, 0), head_turn=(-8, 8, 0)),
                lhand=(0.33, 0.14, 1.20), rhand=(0.12, -0.24, 1.18))
    return [(0, g), (3, snap), (7, shifted(snap, chest_turn=(3, 5, 0), head_turn=(6, 8, 0))), (15, bend), (24, g)]


def hit_body(g):
    """Karna darbe: iki büklüm olur, elleri karnına gider."""
    snap = pose(
        g, hips=(-0.17, 0, 0.835), hip_turn=(-50, 26, 0), chest_turn=(-44, 52, 0), head_turn=(-20, 40, 0),
        lhand=(0.22, 0.10, 0.98), rhand=(0.16, -0.10, 0.94), lelbow=(-0.2, 0.9, -0.3), relbow=(-0.5, -0.8, -0.2),
        lpalm=(-1, 0, 0), rpalm=(-1, 0, 0), rstep=(-52, 24), shrug=(14, 14),
    )
    sink = shifted(snap, hips=(-0.02, 0, -0.035), chest_turn=(2, 7, 0), head_turn=(4, 12, 0))
    rise = pose(shifted(g, hips=(-0.07, 0, -0.03), hip_turn=(0, 8, 0), chest_turn=(-2, 20, 0), head_turn=(0, 10, 0)),
                lhand=(0.28, 0.12, 1.12), rhand=(0.16, -0.16, 1.06))
    return [(0, g), (3, snap), (8, sink), (16, rise), (24, g)]


def hit_leg(g):
    """Bacağa darbe: öndeki ayağı altından kayar, dizi büküldüğü için öne ve yana çöker."""
    snap = pose(
        g, hips=(-0.03, -0.05, 0.76), hip_turn=(-58, 14, -12), chest_turn=(-52, 30, 8), head_turn=(-22, 26, 6),
        lfoot=(0.02, 0.20, 0.10), lstep=(-34, 44), lknee=(0.9, 0.7, 0.1), rstep=(-58, 26), rknee=(0.8, -0.8, 0.1),
        lhand=(0.38, 0.36, 0.98), rhand=(0.04, -0.48, 0.98), lelbow=(0.1, 0.9, -0.4), relbow=(-0.4, -0.7, -0.6),
    )
    sink = shifted(snap, hips=(0.01, -0.01, -0.05), chest_turn=(0, 6, 2), lfoot=(0.03, 0, -0.06), rhand=(0, 0, -0.03))
    step = pose(shifted(g, hips=(-0.02, -0.02, -0.07), hip_turn=(0, 8, -4), chest_turn=(-4, 12, 3)),
                lfoot=(0.18, 0.12, 0.03), lstep=(-18, 16), lhand=(0.38, 0.20, 1.18), rhand=(0.10, -0.26, 1.20))
    return [(0, g), (3, snap), (8, sink), (16, step), (24, g)]


def block_hit(g):
    guard = pose(BLOCK)
    jolt = shifted(BLOCK, hips=(-0.055, 0, -0.02), chest_turn=(-6, -7, 0), head_turn=(0, 6, 0),
                   lhand=(-0.07, 0, -0.02), rhand=(-0.07, 0, -0.02))
    return [(0, guard), (2, jolt), (6, shifted(jolt, hips=(0.01, 0, 0))), (14, guard)]


def lying_down(g):
    """Sırtüstü, bir dizi bükük."""
    return pose(
        g, hips=(-0.20, 0, 0.135), hip_turn=(-14, -86, 0), chest_turn=(-12, -88, 0), head_turn=(-26, -84, 0),
        lhand=(-0.48, 0.52, 0.09), rhand=(-0.42, -0.58, 0.09), lelbow=(-0.2, 0.9, 0.1), relbow=(-0.3, -0.9, 0.1),
        lpalm=(0, 0, 1), rpalm=(0, 0, 1),
        lfoot=(0.36, 0.17, 0.00), rfoot=(0.71, -0.20, 0.17), lstep=(8, 0), rstep=(-34, -66),
        lknee=(0.35, 0.1, 1), rknee=(0.1, -0.5, 1), shrug=(0, 0),
    )


def knockdown(g):
    snap = hit_head(g)[1][1]
    airborne = pose(
        g, hips=(-0.24, 0, 0.66), hip_turn=(-40, -42, 0), chest_turn=(-40, -58, 0), head_turn=(-30, -44, 0),
        lhand=(0.10, 0.42, 1.10), rhand=(0.02, -0.52, 1.02), lelbow=(-0.4, 0.8, -0.4), relbow=(-0.4, -0.8, -0.4),
        lfoot=(0.40, 0.10, 0.16), rfoot=(0.30, -0.14, 0.04), lstep=(-10, -34), rstep=(-30, -24),
        lknee=(0.6, 0.1, 0.8), rknee=(0.6, -0.3, 0.8), shrug=(0, 0),
    )
    lying = lying_down(g)
    impact = shifted(lying, hips=(0, 0, 0.02), lfoot=(0.10, 0, 0.18), rfoot=(-0.04, 0, 0.16), head_turn=(0, 14, 0),
                     lhand=(0.1, 0, 0.12), rhand=(0.1, 0, 0.12), lstep=(0, -30))
    bounce = shifted(lying, hips=(-0.01, 0, 0.055), chest_turn=(0, 7, 0), lfoot=(0.04, 0, 0.05), head_turn=(0, 10, 0))
    return [(0, g), (4, snap), (13, airborne), (22, impact), (28, bounce), (35, lying), (45, lying)]


def rise(g):
    """Yerden kalkma: oturur, sağ eline dayanır, öndeki ayağının üstünde doğrulur."""
    lying = lying_down(g)
    sit = pose(
        g, hips=(-0.17, 0, 0.17), hip_turn=(-24, -34, 0), chest_turn=(-30, 4, 0), head_turn=(-18, 16, 0),
        lhand=(0.30, 0.22, 0.62), rhand=(-0.44, -0.34, 0.07), lelbow=(0.2, 0.8, -0.5), relbow=(-0.9, -0.5, 0.2),
        rpalm=(0, 0, -1), lfoot=(0.34, 0.14, 0), rfoot=(0.36, -0.22, 0.02), lstep=(-6, 0), rstep=(-40, -10),
        lknee=(0.4, 0.2, 1), rknee=(0.3, -0.7, 0.9), shrug=(4, 14),
    )
    lift = pose(
        g, hips=(-0.02, 0, 0.40), hip_turn=(-40, 30, 0), chest_turn=(-44, 48, 0), head_turn=(-16, 18, 0),
        lhand=(0.38, 0.12, 0.76), rhand=(-0.16, -0.34, 0.20), relbow=(-0.9, -0.5, 0), rpalm=(-0.3, 0, -1),
        lfoot=(0.26, 0.12, 0), rfoot=(-0.18, -0.16, 0), lstep=(-12, 10), rstep=(-46, 44), lknee=(1, 0.2, 0.4), rknee=(1, -0.7, 0),
    )
    stand = pose(shifted(g, hips=(0.01, 0, -0.10), chest_turn=(0, 12, 0)), lhand=(0.40, 0.10, 1.20), rhand=(0.18, -0.18, 1.18))
    return [(0, lying), (9, sit), (17, lift), (23, stand), (28, g)]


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
        rhand=(-0.27, -0.30, 1.76), relbow=(-0.9, -0.6, -0.6), rpalm=(-0.6, 0.8, 0), shrug=(4, 10),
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


def turned_out(g, **changes):
    """Zafer duruşu: kameraya dönük, rahat ayakta."""
    base = dict(
        hips=(0, 0, 0.94), hip_turn=(-60, 0, 0), chest_turn=(-62, 0, 0), head_turn=(-50, 0, 0),
        lhand=(0.22, 0.30, 0.92), rhand=(0.06, -0.40, 0.92), lfoot=(0.17, 0.11, 0), rfoot=(-0.17, -0.09, 0),
        rstep=(-76, 0), lstep=(-38, 0),
    )
    return pose(g, **{**base, **changes})


def win_flow(g):
    """Derya: bir eli belinde, diğeriyle suyu savurur gibi yana açılır."""
    sweep = turned_out(g, chest_turn=(-84, 6, 4), rhand=(-0.30, -0.36, 1.06), relbow=(-0.8, -0.5, -0.3),
                       lhand=(0.12, 0.17, 1.02), lelbow=(0.3, 1, 0.1), lpalm=(-0.2, -1, 0))
    done = turned_out(g, hips=(0.02, 0.02, 0.935), hip_turn=(-62, 0, 5), chest_turn=(-54, -5, -4), head_turn=(-46, -8, -4),
                      rhand=(0.46, -0.52, 1.30), relbow=(-0.2, -0.8, -0.5), rpalm=(0, 0, 1),
                      lhand=(0.12, 0.17, 1.02), lelbow=(0.3, 1, 0.1), lpalm=(-0.2, -1, 0))
    return [(0, g), (16, sweep), (34, done), (64, shifted(done, chest_turn=(0, 2, 0), rhand=(0, 0, -0.02))), (94, done)], 34


def win_stand(g):
    """Toprak: ellerini birbirine çırpar, sonra göğsünde kavuşturur."""
    open_up = turned_out(g, lhand=(0.40, 0.14, 1.20), rhand=(0.26, -0.44, 1.20), lpalm=(-0.5, -1, 0), rpalm=(0.3, 1, 0))
    clap = turned_out(g, lhand=(0.36, -0.16, 1.20), rhand=(0.31, -0.24, 1.20), lpalm=(-0.5, -1, 0), rpalm=(0.5, 1, 0))
    folded = turned_out(g, hips=(0, 0, 0.945), chest_turn=(-64, -6, 0), head_turn=(-50, -8, 0),
                        lhand=(0.10, -0.36, 1.22), lelbow=(1, 0.5, -0.5), lpalm=(-0.6, -0.6, 0),
                        rhand=(0.26, 0.00, 1.15), relbow=(0.4, -1, -0.5), rpalm=(-0.6, 0.6, 0), shrug=(6, 6))
    return [(0, g), (12, open_up), (18, clap), (26, open_up), (32, clap), (52, folded),
            (84, shifted(folded, chest_turn=(0, 2, 0))), (116, folded)], 52


def win_point(g):
    """Şimşek: iki kez zıplar, parmağıyla göğü gösterir."""
    down = turned_out(g, hips=(0, 0, 0.82), chest_turn=(-60, 14, 0), lhand=(0.26, 0.34, 0.98), rhand=(0.06, -0.42, 0.98))
    air = turned_out(g, hips=(0, 0, 1.06), lfoot=(0.14, 0.10, 0.16), rfoot=(-0.14, -0.09, 0.16), lstep=(-38, 40), rstep=(-70, 40),
                     lhand=(0.28, 0.38, 1.42), rhand=(0.02, -0.46, 1.46))
    done = turned_out(g, hips=(0.01, 0, 0.93), hip_turn=(-58, 0, -5), chest_turn=(-60, -8, 5), head_turn=(-52, -10, 6),
                      rhand=(-0.04, -0.34, 2.00), relbow=(-0.5, -0.9, 0), rpalm=(0.4, 1, 0), shrug=(0, 30),
                      lhand=(0.12, 0.17, 1.01), lelbow=(0.3, 1, 0.1), lpalm=(-0.2, -1, 0), lfoot=(0.24, 0.16, 0))
    return [(0, g), (9, down), (17, air), (25, down), (33, air), (42, down), (56, done),
            (86, shifted(done, chest_turn=(0, 2, 0), rhand=(0, 0, -0.02))), (116, done)], 56


def win_cuffs(g):
    """Ayaz: papyonunu düzeltir, ellerini arkasında kavuşturur."""
    tie = turned_out(g, head_turn=(-50, -10, 0), rhand=(0.17, -0.13, 1.46), relbow=(0, -1, -0.6), rpalm=(-1, 0.3, 0),
                     lhand=(0.21, -0.07, 1.46), lelbow=(0.6, 0.8, -0.6), lpalm=(-1, -0.3, 0))
    still = turned_out(g, hips=(0, 0, 0.95), chest_turn=(-62, -6, 0), head_turn=(-46, -4, 3),
                       lhand=(-0.14, 0.08, 0.96), lelbow=(-0.3, 1, 0), lpalm=(-1, 0, 0),
                       rhand=(-0.16, -0.02, 0.99), relbow=(-1, -0.6, 0), rpalm=(-1, 0, 0), lfoot=(0.12, 0.07, 0), rfoot=(-0.12, -0.05, 0))
    return [(0, g), (20, tie), (27, shifted(tie, lhand=(0.01, 0.02, 0), rhand=(-0.01, -0.02, 0))), (34, tie), (62, still),
            (96, shifted(still, chest_turn=(0, 1.5, 0))), (130, still)], 62


# Maç başındaki tanıtım duruşları. Hepsi 84 karedir ve dövüş duruşunda biter.


def enter_fists(g):
    """Kor: yumruğunu iki kez avucuna vurur, eliyle rakibini çağırır."""
    open_up = turned_out(g, chest_turn=(-54, 6, 0), lhand=(0.38, 0.08, 1.24), rhand=(0.16, -0.40, 1.20), lpalm=(-0.6, -1, 0), rpalm=(0, 1, 0))
    smack = turned_out(g, chest_turn=(-48, 10, 0), head_turn=(-42, 6, 0), lhand=(0.36, -0.06, 1.22), rhand=(0.31, -0.15, 1.22),
                       lpalm=(-0.6, -1, 0), rpalm=(0.5, 1, 0))
    call = pose(shifted(g, hips=(-0.03, 0, 0.02), chest_turn=(4, -6, 0), head_turn=(4, -8, 0)),
                lhand=(0.56, 0.05, 1.28), lpalm=(-0.3, 0, 1), rhand=(0.10, -0.34, 1.02), relbow=(-0.8, -0.7, -0.4))
    curl = pose(call, lhand=(0.40, 0.06, 1.42), lpalm=(-1, 0, 0.2))
    return [(0, open_up), (9, open_up), (14, smack), (23, open_up), (28, smack), (36, smack), (48, call), (55, curl), (61, call),
            (67, curl), (84, g)]


def enter_breath(g):
    """Poyraz: ellerini bel hizasında geniş bir daireyle açar, göğsünde birleştirip nefesini aşağı indirir."""
    calm = turned_out(g, lhand=(0.22, 0.06, 0.98), rhand=(0.18, -0.20, 0.98), lpalm=(0, 0, 1), rpalm=(0, 0, 1))
    wide = turned_out(g, hips=(0, 0, 0.90), chest_turn=(-62, -5, 0), head_turn=(-50, -5, 0), lhand=(0.36, 0.50, 1.08), rhand=(-0.12, -0.60, 1.08),
                      lelbow=(-0.1, 0.4, -1), relbow=(-0.3, -0.4, -1), lpalm=(0.3, 0.3, 1), rpalm=(0.3, -0.3, 1))
    joined = turned_out(g, hips=(0, 0, 0.93), chest_turn=(-62, 2, 0), lhand=(0.28, -0.14, 1.20), rhand=(0.24, -0.20, 1.20),
                        lelbow=(0.4, 0.8, -0.8), relbow=(-0.4, -0.8, -0.8), lpalm=(-0.4, -1, 0), rpalm=(0.4, 1, 0))
    press = turned_out(g, hips=(0, 0, 0.86), chest_turn=(-60, 5, 0), lhand=(0.32, 0.10, 0.94), rhand=(0.20, -0.28, 0.94),
                       lelbow=(-0.1, 0.9, -0.4), relbow=(-0.4, -0.9, -0.4), lpalm=(0, 0, -1), rpalm=(0, 0, -1))
    return [(0, calm), (8, calm), (24, wide), (40, joined), (47, joined), (60, press), (68, press), (84, g)]


def enter_wave(g):
    """Derya: kollarını dalga gibi bir yandan öbür yana geçirir."""
    left = turned_out(g, hips=(0.03, 0.02, 0.90), hip_turn=(-56, 0, 4), chest_turn=(-40, 4, 6),
                      lhand=(0.60, 0.26, 1.40), rhand=(0.42, 0.00, 1.22), lpalm=(0.2, 0, -1), rpalm=(0.2, 0, 1))
    dip = turned_out(g, hips=(0, 0, 0.82), chest_turn=(-58, 16, 0), lhand=(0.38, 0.06, 0.92), rhand=(0.24, -0.22, 0.88),
                     lpalm=(0, 0, 1), rpalm=(0, 0, 1))
    right = turned_out(g, hips=(-0.03, -0.02, 0.90), hip_turn=(-66, 0, -4), chest_turn=(-86, 2, -6), head_turn=(-56, 0, 0),
                       lhand=(0.16, -0.26, 1.26), rhand=(-0.16, -0.56, 1.46), relbow=(-0.5, -0.6, -0.6), lpalm=(0, 0, 1), rpalm=(0, 0, -1))
    return [(0, left), (8, left), (22, dip), (36, right), (42, right), (54, dip), (66, shifted(left, hips=(0, 0, -0.02))), (84, g)]


def enter_stomp(g):
    """Toprak: ayağını yere vurur, boynunu iki yana kütletir."""
    stand = turned_out(g, hips=(0, 0, 0.93), lhand=(0.26, 0.34, 0.98), rhand=(0.02, -0.44, 0.98), lfoot=(0.20, 0.16, 0), rfoot=(-0.20, -0.14, 0))
    raised = pose(stand, hips=(0.02, 0.07, 0.94), hip_turn=(-56, -6, 6), chest_turn=(-58, -6, 0),
                  rfoot=(-0.04, -0.20, 0.42), rstep=(-60, 14), rknee=(1, -0.5, 0.8), lhand=(0.34, 0.40, 1.24), rhand=(-0.02, -0.52, 1.24))
    stomp = pose(stand, hips=(-0.01, 0, 0.80), chest_turn=(-58, 18, 0), head_turn=(-48, 12, 0), lfoot=(0.24, 0.18, 0), rfoot=(-0.24, -0.20, 0),
                 lhand=(0.36, 0.34, 0.94), rhand=(0.08, -0.48, 0.92), lelbow=(-0.1, 1, 0), relbow=(-0.5, -1, 0), lknee=(1, 0.4, 0.1), rknee=(0.8, -0.9, 0.1))
    crack = lambda tilt: turned_out(g, hips=(0, 0, 0.91), lhand=(0.26, 0.34, 0.94), rhand=(0.02, -0.44, 0.94), head_turn=(-50, 2, tilt),
                                    lfoot=(0.24, 0.18, 0), rfoot=(-0.24, -0.20, 0), shrug=(10, 10))
    return [(0, stand), (6, stand), (17, raised), (23, stomp), (32, stomp), (44, crack(26)), (50, crack(26)), (59, crack(-26)),
            (65, crack(-26)), (84, g)]


def enter_hop(g):
    """Şimşek: yerinde hoplayarak ellerini silkeler, iki hızlı yumruk savurur."""
    low = pose(shifted(g, hips=(0, 0, -0.05)), lhand=(0.34, 0.20, 1.04), rhand=(0.10, -0.32, 1.04), lpalm=(0, 0, -1), rpalm=(0, 0, -1),
               lstep=(-14, 20), rstep=(-46, 30))
    high = pose(shifted(low, hips=(0, 0, 0.13), lhand=(0.02, 0.03, 0.12), rhand=(-0.02, -0.03, 0.12)),
                lfoot=(0.22, 0.09, 0.10), rfoot=(-0.20, -0.13, 0.10), lstep=(-14, 46), rstep=(-46, 50))
    left = pose(shifted(g, hips=(0.04, 0, -0.02), chest_turn=(-14, 4, 0)), lhand=(0.80, 0.02, 1.40), lpalm=(0, 0, -1), lelbow=(0, 0.7, -0.7))
    right = punch(g)[2][1]
    return [(0, low), (7, high), (14, low), (21, high), (28, low), (35, high), (42, low), (50, g), (54, left), (59, g), (64, right),
            (70, shifted(g, chest_turn=(10, 2, 0))), (84, g)]


def enter_bow(g):
    """Ayaz: eli göğsünde kısa bir reverans yapar, sonra duruşunu alır."""
    still = turned_out(g, hips=(0, 0, 0.95), lhand=(-0.14, 0.08, 0.96), lelbow=(-0.3, 1, 0), lpalm=(-1, 0, 0),
                       rhand=(0.18, -0.10, 1.24), relbow=(0.1, -1, -0.5), rpalm=(-1, 0.3, 0), lfoot=(0.12, 0.07, 0), rfoot=(-0.12, -0.05, 0))
    bow = shifted(still, hips=(-0.05, 0, -0.02), hip_turn=(6, 16, 0), chest_turn=(12, 38, 0), head_turn=(14, 34, 0), rhand=(0.10, 0.03, -0.17),
                  lhand=(0, 0, 0.02))
    offer = turned_out(g, hips=(0.01, 0, 0.94), chest_turn=(-50, 0, 0), head_turn=(-34, -4, 0), lhand=(-0.12, 0.10, 0.98), lelbow=(-0.3, 1, 0),
                       rhand=(0.56, -0.16, 1.14), relbow=(-0.2, -0.8, -0.6), rpalm=(0, 0.2, 1), lfoot=(0.14, 0.07, 0), rfoot=(-0.14, -0.06, 0))
    return [(0, still), (10, still), (26, bow), (36, bow), (50, still), (60, offer), (68, offer), (84, g)]


HEAVY = dict(  # Toprak'ın geniş ve ağır duruşu
    GUARD, hips=(-0.01, 0, 0.875), hip_turn=(-40, 6, 0), chest_turn=(-32, 14, 0),
    lhand=(0.42, 0.12, 1.30), rhand=(0.25, -0.18, 1.30), lfoot=(0.28, 0.14, 0), rfoot=(-0.27, -0.18, 0),
)

# Özel hareketin kolun veya bacağın uzandığı kareleri.
STRIKES = {quake: [22, 30], bolt: [13, 20]}

STYLES = {
    "kor": (GUARD, ember, win_roar, enter_fists),
    "poyraz": (SPAR, gale, win_salute, enter_breath),
    "derya": (SPAR, tide, win_flow, enter_wave),
    "toprak": (HEAVY, quake, win_stand, enter_stomp),
    "simsek": (GUARD, bolt, win_point, enter_hop),
    "ayaz": (SPAR, frost, win_cuffs, enter_bow),
}


def clips(name):
    """Hareket adı -> (kareler, bilgi). Bilgi oyuna public/models/*.json olarak gider."""
    guard, special, cheer, entrance = STYLES[name]
    g = pose(guard)
    win, win_loop = cheer(g)
    breathe = lambda base: idle(pose(base))
    return {
        "idle": (idle(g), {"loop": 0}),
        "walk": (walk(g, 26, 1.17, 1), {"loop": 0, "stride": 1.17}),
        "back": (walk(g, 28, 0.98, -1), {"loop": 0, "stride": 0.98}),
        "crouch": (breathe(CROUCH), {"loop": 0}),
        "block": (breathe(BLOCK), {"loop": 0}),
        "blockHit": (block_hit(g), {"snap": 2}),
        "jump": (jump(g), {}),
        "punch": (punch(g), {"strike": [5, 8]}),
        "kick": (kick(g), {"strike": [10, 14]}),
        "lowKick": (low_kick(), {"strike": [7, 10]}),
        "airKick": (air_kick(g), {"strike": [6, 18]}),
        "hook": (hook(g), {"strike": [6, 9]}),
        "finisher": (finisher(g), {"strike": [10, 14]}),
        "special": (special(g), {"strike": STRIKES.get(special, [18, 26])}),
        "hitHead": (hit_head(g), {"snap": 3}),
        "hitBody": (hit_body(g), {"snap": 3}),
        "hitLeg": (hit_leg(g), {"snap": 3}),
        "knockdown": (knockdown(g), {"snap": 4, "impact": 22}),
        "rise": (rise(g), {}),
        "entrance": (entrance(g), {}),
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
