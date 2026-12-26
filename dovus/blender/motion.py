"""Dövüş hareketleri. Pozlar vücut ölçülerinden bağımsız hedeflerle yazılır
(el, ayak, kalça nerede?), eklemler ters kinematikle bulunur.

Yönler: f = rakibe doğru, l = dövüşçünün solu, u = yukarı. Kamera sağ taraftadır.
Açılar derece: yaw + sola döner, lean + öne eğilir, tilt + sola yatar.
open: sol ve sağ elin açıklığı; 0 yumruk, 1 açık el. fingers: sağ yumrukta kaç parmağın kalkık olduğu.
flip: bütün pozun kalça çevresinde öne döndüğü açı (takla).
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
    lknee=(1, -0.12, 0.1), rknee=(0.8, -0.75, 0.1), shrug=(6, 6), open=(0, 0), fingers=(0,), flip=(0,),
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
    lpalm=(1, -0.4, 0), rpalm=(1, 0.4, 0), shrug=(14, 14), open=(0.9, 0.9),
)

PARRY = dict(  # Avuçlar rakibe dönük, vuruşu karşılar.
    BLOCK, hip_turn=(-52, 2, 0), chest_turn=(-40, 4, 0), head_turn=(-14, 9, 0),
    lhand=(0.43, 0.05, 1.47), rhand=(0.33, -0.12, 1.29), lelbow=(0.1, 0.4, -1), relbow=(0, -0.5, -1),
    lpalm=(1, -0.2, 0.1), rpalm=(1, 0.2, 0.1), shrug=(10, 8), open=(1, 1),
)


# --- Yumruklar. Hepsi 5. karede uzanır, 7. karede çekilir; yalnızca görünüşleri ayrıdır. ---


def punch(g, windup, strike, back=None):
    """`windup`: gerilme, `strike`: elin uzandığı poz, `back`: toparlanma."""
    strike = pose(g, **strike)
    hold = shifted(strike, hips=(0.012, 0, 0), chest_turn=(3, 1, 0))
    return [(0, g), (2, windup), (5, strike), (7, hold), (12, back or between_poses(strike, g, 0.6)), (18, g)]


def between_poses(a, b, t):
    return {name: a[name] + (b[name] - a[name]) * t for name in a}


def punch_cross(g):
    """Kor: bütün gövdesiyle dönerek attığı ağır düz yumruk."""
    windup = shifted(g, hips=(-0.03, 0, -0.01), hip_turn=(-8, 0, 0), chest_turn=(-12, -2, 0), rhand=(-0.09, -0.05, -0.05))
    back = pose(shifted(g, hips=(0.05, 0, -0.01), chest_turn=(18, 2, 0)), rhand=(0.46, -0.10, 1.37))
    return punch(g, windup, dict(
        hips=(0.15, 0.02, 0.86), hip_turn=(8, 9, 0), chest_turn=(38, 18, 0), head_turn=(-4, 8, 0),
        rhand=(0.92, 0.02, 1.40), relbow=(0, -0.7, -0.7), rpalm=(0, 0, -1), shrug=(4, 22),
        lhand=(0.33, 0.13, 1.40), rstep=(-22, 34), rknee=(1, -0.3, 0.1), lknee=(1, 0, 0.1),
    ), back)


def punch_palm(g):
    """Poyraz: öndeki elini beline çekerken açık avcunu iter; gövdesi dik kalır."""
    windup = shifted(g, hips=(-0.04, 0, -0.01), hip_turn=(-6, 0, 0), chest_turn=(-10, 0, 0), rhand=(-0.14, -0.10, -0.02))
    return punch(g, windup, dict(
        hips=(0.13, 0.02, 0.845), hip_turn=(-8, 4, 0), chest_turn=(24, 6, 0), head_turn=(-6, 4, 0),
        rhand=(0.88, 0.01, 1.40), relbow=(0, -0.6, -0.8), rpalm=(1, 0, 0.1), shrug=(0, 14),
        lhand=(0.02, 0.26, 1.06), lelbow=(-0.9, 0.4, -0.3), lpalm=(0, 0, 1), open=(0, 1),
        lfoot=(0.40, 0.07, 0), rstep=(-30, 26), rknee=(1, -0.4, 0.1),
    ))


def punch_whip(g):
    """Derya: elini aşağıdan su savurur gibi kaldırır, tersiyle vurur."""
    windup = pose(shifted(g, hips=(-0.03, 0, -0.05), chest_turn=(-20, 12, -4)), rhand=(-0.04, -0.34, 0.92), relbow=(-0.7, -0.7, -0.2))
    return punch(g, windup, dict(
        hips=(0.14, 0.03, 0.88), hip_turn=(2, 2, 0), chest_turn=(32, 2, 6), head_turn=(-6, 2, 4),
        rhand=(0.90, 0.02, 1.44), relbow=(0, -0.8, -0.6), rpalm=(-0.5, -0.2, 1), shrug=(0, 16),
        lhand=(0.10, 0.34, 1.12), lelbow=(-0.5, 0.9, -0.2), lpalm=(0, 0.3, -1), open=(1, 1),
        rstep=(-20, 40), rknee=(1, -0.3, 0.1),
    ))


def punch_hammer(g):
    """Toprak: yumruğunu balyoz gibi yukarıdan indirir."""
    windup = pose(shifted(g, hips=(-0.03, 0, 0.02), chest_turn=(-14, -10, 0)), rhand=(0.10, -0.30, 1.80), relbow=(0.3, -1, 0.1), shrug=(6, 30))
    return punch(g, windup, dict(
        hips=(0.14, 0.01, 0.83), hip_turn=(-2, 14, 0), chest_turn=(28, 28, 0), head_turn=(-4, 10, 0),
        rhand=(0.88, 0.00, 1.34), relbow=(0.1, -1, 0.2), rpalm=(0, 1, 0), shrug=(4, 14),
        lhand=(0.26, 0.24, 1.22), rstep=(-26, 30), rknee=(1, -0.4, 0.1), lknee=(1, 0.1, 0.1),
    ))


def punch_jab(g):
    """Şimşek: öndeki sol eliyle çakar, sağ eli çenesini korur."""
    windup = shifted(g, hips=(-0.02, 0, -0.02), chest_turn=(12, 2, 0), lhand=(-0.08, 0.03, -0.03))
    return punch(g, windup, dict(
        hips=(0.17, 0, 0.885), hip_turn=(-58, 5, 0), chest_turn=(-72, 9, 0), head_turn=(-12, 6, 0),
        lhand=(0.94, 0.02, 1.42), lelbow=(0, 0.7, -0.7), lpalm=(0, 0, -1), shrug=(20, 4),
        rhand=(0.22, -0.16, 1.44), lfoot=(0.38, 0.08, 0), lstep=(-14, -8), rstep=(-50, 36), lknee=(1, 0, 0.1),
    ))


def punch_blade(g):
    """Ayaz: arkasındaki elini kılıç gibi düz uzatır, öbürünü arkasına alır."""
    windup = shifted(g, hips=(-0.02, 0, 0), chest_turn=(-8, -2, 0), lhand=(-0.06, 0, 0.02))
    return punch(g, windup, dict(
        hips=(0.12, 0.02, 0.905), hip_turn=(-4, 2, 0), chest_turn=(38, 4, 0), head_turn=(-2, 0, 0),
        rhand=(0.92, 0.00, 1.44), relbow=(0, -0.7, -0.7), rpalm=(0, 1, 0), shrug=(0, 14),
        lhand=(-0.16, 0.14, 1.02), lelbow=(-0.6, 1, -0.1), lpalm=(-1, 0, 0), open=(0.5, 1),
        rstep=(-30, 28), rknee=(1, -0.3, 0.1),
    ))


# --- Tekmeler. Hepsi 10. karede uzanır, 13. karede çekilir. ---


def kick(g, chamber, strike, fold=None):
    chamber, strike = pose(g, **chamber), pose(g, **strike)
    foot = "rfoot" if strike["rfoot"][0] > 0.8 else "lfoot"
    hold = shifted(strike, hips=(0.01, 0, 0), **{foot: (0.01, 0, 0.01)})
    fold = pose(chamber, **(fold or {}))
    resting = {"rfoot": dict(rfoot=(-0.05, -0.11, 0.05), rstep=(-40, 12)), "lfoot": dict(lfoot=(0.20, 0.09, 0.05), lstep=(-18, 12))}[foot]
    land = pose(shifted(g, hips=(0.02, 0, -0.02)), **resting)
    return [(0, g), (5, chamber), (10, strike), (13, hold), (19, fold), (26, land), (32, g)]


def kick_push(g):
    """Kor: dizini kaldırıp ayağını öne saplar."""
    return kick(g, dict(
        hips=(0.05, 0.03, 0.905), hip_turn=(-6, -8, 0), chest_turn=(-22, 4, 0), head_turn=(-10, 6, 0),
        rfoot=(0.24, -0.08, 0.50), rstep=(-8, 42), rknee=(1, -0.15, 0.75), lstep=(12, 0),
        lhand=(0.36, 0.12, 1.36), rhand=(0.17, -0.20, 1.27),
    ), dict(
        hips=(0.07, 0.05, 0.905), hip_turn=(18, -24, 0), chest_turn=(-8, -17, 0), head_turn=(-8, 0, 0),
        rfoot=(1.12, -0.02, 0.96), rstep=(0, -28), rknee=(0.2, -0.15, 1), lstep=(26, 8),
        lhand=(0.28, 0.20, 1.36), rhand=(-0.12, -0.33, 1.12), relbow=(-0.6, -0.6, -0.6),
    ), dict(rfoot=(0.34, -0.06, 0.46), rstep=(-6, 30)))


def kick_side(g):
    """Poyraz: yan döner, öndeki bacağını yandan uzatır; gövdesi geriye yatar."""
    return kick(g, dict(
        hips=(0.02, 0, 0.90), hip_turn=(-84, 0, -10), chest_turn=(-80, 0, -12), head_turn=(-18, 4, 0),
        lfoot=(0.30, 0.04, 0.62), lstep=(-80, 0), lknee=(0.7, 0.1, 1), rstep=(-88, 0), rknee=(0.6, -1, 0.1),
        lhand=(0.34, 0.06, 1.34), rhand=(0.04, -0.22, 1.24), open=(0.8, 0.8),
    ), dict(
        hips=(0.17, -0.02, 0.90), hip_turn=(-92, 0, -30), chest_turn=(-86, 0, -32), head_turn=(-20, 2, -6),
        lfoot=(1.12, 0.00, 0.94), lstep=(-88, 0), lknee=(0.2, -0.4, 1), rstep=(-104, 0), rknee=(0.3, -1, 0.1),
        lhand=(0.32, 0.05, 1.26), lelbow=(0.1, 0.9, -0.5), rhand=(-0.30, -0.24, 1.12), relbow=(0.1, 0.5, 0.8), open=(0.8, 0.8),
    ))


def kick_arc(g):
    """Derya: bacağını geniş bir yay çizerek yandan savurur."""
    return kick(g, dict(
        hips=(0.04, 0.05, 0.90), hip_turn=(-12, -4, 14), chest_turn=(-40, 2, 12), head_turn=(-12, 4, 4),
        rfoot=(0.20, -0.62, 0.62), rstep=(-40, -10), rknee=(0.6, -0.9, 0.6), lstep=(14, 4),
        lhand=(0.42, 0.18, 1.30), rhand=(-0.08, -0.42, 1.30), relbow=(-0.6, -0.8, -0.2), open=(1, 1),
    ), dict(
        hips=(0.07, 0.07, 0.905), hip_turn=(40, -10, 24), chest_turn=(-22, -8, 20), head_turn=(-8, 0, 8),
        rfoot=(1.12, 0.02, 0.98), rstep=(34, -48), rknee=(0.3, -0.7, 0.8), lstep=(46, 10), lknee=(0.9, 0.5, 0.1),
        lhand=(0.10, 0.42, 1.42), lelbow=(-0.4, 1, -0.2), rhand=(0.28, -0.46, 1.36), relbow=(-0.2, -1, -0.2), open=(1, 1),
    ), dict(rfoot=(0.36, 0.02, 0.44), rstep=(14, 10), hip_turn=(16, -4, 8)))


def kick_stomp(g):
    """Toprak: kapı kırar gibi topuğuyla iter."""
    return kick(g, dict(
        hips=(0.00, 0.06, 0.89), hip_turn=(-22, -8, 6), chest_turn=(-30, 6, 2), head_turn=(-12, 8, 0),
        rfoot=(0.26, -0.14, 0.62), rstep=(-14, 0), rknee=(1, -0.5, 0.9), lstep=(6, 0),
        lhand=(0.40, 0.34, 1.20), rhand=(0.12, -0.44, 1.18), lelbow=(0, 1, -0.3), relbow=(-0.4, -1, -0.3),
    ), dict(
        hips=(0.10, 0.06, 0.86), hip_turn=(6, -12, 2), chest_turn=(-16, 2, 0), head_turn=(-8, 6, 0),
        rfoot=(1.12, -0.04, 0.88), rstep=(-4, -62), rknee=(0.4, -0.5, 1), lstep=(18, 12), lknee=(1, 0.3, 0.1),
        lhand=(0.24, 0.46, 1.16), rhand=(-0.10, -0.52, 1.10), lelbow=(-0.3, 1, 0), relbow=(-0.6, -1, 0),
    ))


def kick_snap(g):
    """Şimşek: kırbaç gibi yandan çakar, hemen geri çeker."""
    return kick(g, dict(
        hips=(0.06, 0.04, 0.92), hip_turn=(6, -6, 12), chest_turn=(-30, 4, 10), head_turn=(-12, 6, 4),
        rfoot=(0.12, -0.34, 0.80), rstep=(0, 60), rknee=(1, -0.6, 0.8), lstep=(20, 20),
        lhand=(0.32, 0.12, 1.42), rhand=(0.18, -0.20, 1.38),
    ), dict(
        hips=(0.07, 0.06, 0.93), hip_turn=(44, -14, 24), chest_turn=(4, -12, 20), head_turn=(-6, 0, 8),
        rfoot=(1.12, -0.01, 1.02), rstep=(36, -52), rknee=(0.3, -0.6, 0.9), lstep=(50, 26), lknee=(0.9, 0.6, 0.1),
        lhand=(0.28, 0.22, 1.42), rhand=(-0.26, -0.34, 1.10), relbow=(-0.8, -0.5, -0.3),
    ))


def kick_straight(g):
    """Ayaz: elleri arkasında, dimdik dururken bacağını düz kaldırır."""
    behind = dict(lhand=(-0.15, 0.10, 0.99), lelbow=(-0.4, 1, 0), lpalm=(-1, 0, 0), rhand=(-0.17, -0.02, 1.02),
                  relbow=(-1, -0.6, 0), rpalm=(-1, 0, 0), open=(0.5, 0.5))
    return kick(g, dict(
        hips=(0.03, 0.03, 0.93), hip_turn=(-14, -6, 0), chest_turn=(-24, -4, 0), head_turn=(-10, 0, 0),
        rfoot=(0.34, -0.08, 0.40), rstep=(-10, 24), rknee=(1, -0.2, 0.6), lstep=(8, 0), **behind,
    ), dict(
        hips=(0.05, 0.04, 0.93), hip_turn=(14, -20, 0), chest_turn=(-6, -12, 0), head_turn=(-6, -4, 0),
        rfoot=(1.12, -0.02, 1.00), rstep=(0, -38), rknee=(0.2, -0.2, 1), lstep=(24, 6), **behind,
    ))


def low_kick(crouch):
    """Eğilirken tekme: çömelik kalıp sağ bacağıyla yere yakın süpürür."""
    crouch = pose(crouch)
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


def burning_knee(g):
    """Kor, ileri + Özel: arka bacağıyla ileri fırlar, yanan dizini gövdeye saplar."""
    coil = pose(
        g, hips=(-0.04, 0, 0.78), hip_turn=(-56, 16, 0), chest_turn=(-52, 26, 0), head_turn=(-14, 2, 0),
        lhand=(0.50, 0.10, 1.32), rhand=(0.30, -0.20, 1.26), lpalm=(0.4, -0.6, -0.6), lfoot=(0.30, 0.09, 0), rstep=(-40, 34),
    )
    strike = pose(
        g, hips=(0.20, 0.03, 1.00), hip_turn=(14, -16, -6), chest_turn=(-14, -6, -4), head_turn=(-6, 10, 0),
        rfoot=(0.24, -0.05, 0.72), rstep=(4, 42), rknee=(1, 0.05, 0.75), lfoot=(-0.06, 0.08, 0.10), lstep=(-6, 52), lknee=(1, 0.1, 0),
        lhand=(0.40, 0.12, 1.50), lelbow=(0.1, 0.6, -0.8), rhand=(-0.12, -0.34, 1.06), relbow=(-0.9, -0.4, -0.2), shrug=(12, 0),
    )
    hold = shifted(strike, hips=(0.03, 0, -0.03), hip_turn=(4, -2, 0), rfoot=(0.04, 0, 0.02), lfoot=(0, 0, -0.05))
    land = pose(
        shifted(g, hips=(0.04, 0, -0.08), hip_turn=(10, 6, 0), chest_turn=(12, 8, 0)), rfoot=(-0.04, -0.13, 0.10), rstep=(-34, 24),
        lfoot=(0.24, 0.09, 0),
    )
    return [(0, g), (4, coil), (9, strike), (14, hold), (20, land), (28, g)]


def fire_wall(g):
    """Kor, geri + Özel: açık avcunu yerden yukarı süpürüp önünde ateşten bir perde kaldırır."""
    gather = pose(
        g, hips=(-0.10, 0, 0.70), hip_turn=(-66, 14, 0), chest_turn=(-88, 26, -6), head_turn=(-24, 0, 0),
        rhand=(-0.22, -0.44, 0.74), relbow=(-0.8, -0.5, 0.1), rpalm=(0.2, -0.4, -1), lhand=(0.40, 0.10, 1.22),
        lfoot=(0.30, 0.11, 0), rfoot=(-0.32, -0.15, 0), rstep=(-60, 12), open=(0, 1),
    )
    sweep = pose(
        gather, hips=(0.02, 0, 0.68), hip_turn=(-30, 20, 0), chest_turn=(-24, 38, 0), head_turn=(-14, -8, 0),
        rhand=(0.44, -0.24, 0.46), relbow=(-0.4, -0.8, 0), rpalm=(0.6, 0, 1), lhand=(0.16, 0.34, 1.12),
    )
    strike = pose(
        g, hips=(0.07, 0.01, 0.86), hip_turn=(-6, 2, 0), chest_turn=(26, -4, 4), head_turn=(-2, 4, 0),
        rhand=(0.60, -0.06, 1.66), relbow=(0.2, -0.8, -0.8), rpalm=(-0.4, 0, 1), shrug=(0, 20),
        lhand=(-0.04, 0.38, 1.02), lelbow=(-0.8, 0.5, -0.2), rfoot=(-0.32, -0.14, 0), rstep=(-28, 36), rknee=(1, -0.4, 0.1), open=(0, 1),
    )
    hold = shifted(strike, rhand=(0.02, 0, 0.05), chest_turn=(4, -2, 0))
    back = pose(shifted(g, chest_turn=(16, 0, 0), hips=(0.02, 0, -0.02)), rhand=(0.42, -0.12, 1.44), open=(0, 0.4))
    return [(0, g), (7, gather), (11, sweep), (14, strike), (20, hold), (28, back), (36, g)]


def fire_pillar(g):
    """Kor, aşağı + Özel: yanan yumruğunu tepesinden yere indirir; alev rakibin altından çıkar."""
    raised = pose(
        g, hips=(-0.03, 0, 0.92), hip_turn=(-56, -6, 0), chest_turn=(-62, -12, 6), head_turn=(-16, 4, 0),
        rhand=(-0.02, -0.24, 1.94), relbow=(-0.3, -1, 0.1), rpalm=(1, 0, 0), shrug=(0, 26), lhand=(0.44, 0.12, 1.28),
        rstep=(-50, 32),
    )
    slam = pose(
        g, hips=(0.06, 0.02, 0.50), hip_turn=(-18, 26, 0), chest_turn=(12, 54, 0), head_turn=(0, -34, 0),
        rhand=(0.50, -0.04, 0.11), relbow=(-0.2, -1, 0.2), rpalm=(0, 0, -1), lhand=(0.22, 0.34, 0.84), lelbow=(-0.5, 0.8, 0.2),
        lfoot=(0.36, 0.14, 0), lknee=(1, 0.35, 0.3), rfoot=(-0.34, -0.14, 0), rstep=(-34, 58), rknee=(1, -0.4, -0.2),
    )
    hold = shifted(slam, hips=(0.01, 0, -0.02), chest_turn=(3, 2, 0))
    rise = pose(
        shifted(g, hips=(0.03, 0, -0.14), chest_turn=(20, 16, 0)), rhand=(0.44, -0.12, 0.92), lfoot=(0.32, 0.12, 0),
        rfoot=(-0.30, -0.13, 0), rstep=(-46, 34),
    )
    return [(0, g), (4, shifted(g, hips=(0, 0, -0.06), rhand=(-0.12, -0.10, -0.1))), (10, raised), (16, slam), (22, hold), (31, rise), (40, g)]


def uppercut(g):
    """Kor'un üçüncü yumruğu: dizlerinin üstünden yükselerek vurduğu yanan aparkat."""
    load = pose(
        g, hips=(0.05, 0.01, 0.76), hip_turn=(-60, 14, 0), chest_turn=(-70, 24, 0), head_turn=(-14, -4, 0),
        rhand=(0.10, -0.32, 0.84), relbow=(-0.8, -0.5, -0.4), rpalm=(-0.3, 0.4, 1), lhand=(0.34, 0.12, 1.36), rstep=(-48, 24),
    )
    strike = pose(
        g, hips=(0.17, 0.02, 0.96), hip_turn=(8, -8, 0), chest_turn=(34, -12, -6), head_turn=(4, -8, 0),
        rhand=(0.52, 0.02, 1.90), relbow=(0.5, -0.5, -1), rpalm=(-1, 0, 0.1), shrug=(0, 26),
        lhand=(0.14, 0.28, 1.26), lelbow=(-0.4, 0.8, -0.5), rfoot=(-0.18, -0.12, 0), rstep=(-14, 60), rknee=(1, -0.3, 0.1), lknee=(1, 0, 0.1),
    )
    hold = shifted(strike, hips=(0.01, 0, 0.02), rhand=(-0.05, 0.02, 0.06), chest_turn=(8, -3, 0))
    back = pose(shifted(g, hips=(0.05, 0, -0.02), chest_turn=(18, 2, 0)), rhand=(0.36, -0.08, 1.52))
    return [(0, load), (5, shifted(load, hips=(0.05, 0, 0.02), rhand=(0.14, 0.12, 0.02), chest_turn=(26, 2, 0))), (9, strike), (13, hold), (23, back), (34, g)]


def wind_pull(g):
    """Poyraz, ileri + Özel: iki eliyle havayı kavrar, ipi çeker gibi beline asılır."""
    reach = pose(
        g, hips=(0.10, 0.01, 0.82), hip_turn=(-30, 10, 0), chest_turn=(-14, 18, 0), head_turn=(-8, 0, 0),
        lhand=(0.80, 0.12, 1.36), lelbow=(0, 0.7, -0.7), lpalm=(0.4, -0.6, -0.7), rhand=(0.78, -0.12, 1.24), relbow=(0, -0.7, -0.7), rpalm=(0.4, 0.6, 0.7),
        lfoot=(0.42, 0.08, 0), rfoot=(-0.38, -0.12, 0), rstep=(-40, 30), shrug=(12, 12), open=(1, 1),
    )
    yank = pose(
        g, hips=(-0.16, 0, 0.78), hip_turn=(-72, -6, 0), chest_turn=(-82, -14, 0), head_turn=(-18, 4, 0),
        lhand=(0.20, 0.10, 1.14), lelbow=(-0.3, 0.9, -0.5), lpalm=(0, -1, 0), rhand=(-0.14, -0.30, 1.04), relbow=(-1, -0.4, 0), rpalm=(0, 1, 0),
        lfoot=(0.40, 0.08, 0), lstep=(-14, -14), rfoot=(-0.42, -0.14, 0), rstep=(-70, 0), rknee=(0.6, -1, 0.1), open=(0.1, 0.1),
    )
    hold = shifted(yank, hips=(-0.02, 0, -0.02), chest_turn=(-4, -2, 0))
    back = pose(shifted(g, hips=(-0.05, 0, -0.03), chest_turn=(-8, -4, 0)), lhand=(0.38, 0.08, 1.26), open=(0.7, 0.7))
    return [(0, g), (8, reach), (11, shifted(reach, hips=(0.02, 0, 0))), (15, yank), (21, hold), (29, back), (37, g)]


def drift_back(g):
    """Poyraz, geri + Özel: ayakları yerden kesilir, kolları açık, rüzgârın önünde geriye süzülür."""
    lift = pose(
        g, hips=(0.03, 0, 0.93), hip_turn=(-56, 8, 0), chest_turn=(-46, 14, 0), head_turn=(-14, 0, 0),
        lhand=(0.62, 0.24, 1.18), rhand=(0.30, -0.44, 1.06), lpalm=(0.6, 0, -1), rpalm=(0.6, 0, -1), lfoot=(0.34, 0.07, 0.07), lstep=(-20, 34), rfoot=(-0.16, -0.12, 0.05), rstep=(-56, 44),
    )
    sail = pose(
        g, hips=(0.0, 0, 1.03), hip_turn=(-58, -6, 0), chest_turn=(-50, -10, 0), head_turn=(-16, 8, 0),
        lhand=(0.46, 0.50, 1.40), lelbow=(-0.2, 0.6, -0.9), rhand=(0.02, -0.62, 1.30), relbow=(-0.4, -0.6, -0.9), lpalm=(0.5, 0, -1), rpalm=(0.5, 0, -1),
        lfoot=(0.32, 0.06, 0.20), lstep=(-24, 52), rfoot=(0.10, -0.10, 0.13), rstep=(-60, 56), lknee=(1, 0.1, 0.4), rknee=(1, -0.5, 0.5), shrug=(10, 10),
    )
    land = pose(
        shifted(g, hips=(-0.04, 0, -0.09), chest_turn=(0, 10, 0)), lhand=(0.50, 0.24, 1.12), rhand=(0.10, -0.38, 1.04), lpalm=(0.4, -0.4, -1), rpalm=(0.4, 0.4, -1),
        rfoot=(-0.36, -0.12, 0), rstep=(-62, 10), lfoot=(0.32, 0.08, 0.02),
    )
    return [(0, g), (4, lift), (10, sail), (15, shifted(sail, hips=(0, 0, -0.02), chest_turn=(3, 2, 0))), (20, land), (29, g)]


def twister_call(g):
    """Poyraz, aşağı + Özel: çöküp havayı yerden toplar, iki eliyle gökyüzüne kaldırır."""
    gather = pose(
        g, hips=(-0.02, 0, 0.60), hip_turn=(-56, 22, 0), chest_turn=(-50, 40, 0), head_turn=(-16, 4, 0),
        lhand=(0.44, 0.30, 0.46), lelbow=(-0.2, 1, 0), lpalm=(0, -0.3, 1), rhand=(0.30, -0.42, 0.44), relbow=(-0.4, -1, 0), rpalm=(0, 0.3, 1),
        lfoot=(0.36, 0.12, 0), lknee=(1, 0.3, 0.2), rfoot=(-0.34, -0.14, 0), rstep=(-60, 24), rknee=(0.9, -0.8, 0),
    )
    strike = pose(
        g, hips=(0.03, 0, 0.955), hip_turn=(-42, -4, 0), chest_turn=(-30, -14, 0), head_turn=(-10, -14, 0),
        lhand=(0.38, 0.27, 1.74), lelbow=(0.2, 1, -0.5), lpalm=(0, -0.3, 1), rhand=(0.24, -0.27, 1.78), relbow=(0, -1, -0.5), rpalm=(0, 0.3, 1),
        lfoot=(0.26, 0.08, 0), lstep=(-16, 22), rfoot=(-0.24, -0.11, 0), rstep=(-50, 44), shrug=(24, 24),
    )
    hold = shifted(strike, hips=(0, 0, 0.012), lhand=(0.02, 0.04, 0.03), rhand=(0.02, -0.04, 0.03))
    back = pose(shifted(g, chest_turn=(6, -2, 0)), lhand=(0.46, 0.18, 1.48), rhand=(0.24, -0.26, 1.40))
    return [(0, g), (8, gather), (11, shifted(gather, hips=(0, 0, 0.03), lhand=(0, 0, 0.06), rhand=(0, 0, 0.06))), (16, strike), (22, hold), (30, back), (38, g)]


def whirl_kick(g):
    """Poyraz'ın ikinci tekmesi: ilkinden inen ayağının üstünde sırtını dönerek çevrilir, öbür topuğunu savurur."""
    home = wound(g, -1)
    load = pose(
        g, hips=(0.10, -0.01, 0.88), hip_turn=(-112, 2, -6), chest_turn=(-124, 4, -6), head_turn=(-40, 4, 0),
        lfoot=(0.46, 0.05, 0.24), lstep=(-100, 0), rfoot=(-0.24, -0.10, 0), rstep=(-108, 6), lhand=(0.24, -0.04, 1.28), rhand=(-0.16, -0.20, 1.22),
    )
    away = pose(
        g, hips=(0.14, 0, 0.86), hip_turn=(-186, 6, 0), chest_turn=(-204, 6, 0), head_turn=(-120, 4, 0),
        lfoot=(0.30, 0.04, 0), lstep=(-190, 16), lknee=(-0.8, 0.5, 0.1), rfoot=(-0.06, 0.16, 0.22), rstep=(-196, 34), rknee=(-1, 0.3, 0.3),
        lhand=(-0.06, -0.26, 1.24), lelbow=(-0.2, -0.8, -0.8), rhand=(-0.12, 0.20, 1.24), relbow=(-0.2, 0.8, -0.8),
    )
    strike = pose(
        g, hips=(0.20, 0.02, 0.90), hip_turn=(-272, -16, 0), chest_turn=(-286, -26, 0), head_turn=(-352, 0, 0),
        rfoot=(1.12, 0.00, 1.18), rstep=(-272, 0), rknee=(0.3, 0.8, 0.6), lfoot=(0.22, 0.02, 0), lstep=(-262, 12), lknee=(0.2, 1, 0.1),
        lhand=(-0.40, 0.10, 1.10), lelbow=(-0.5, -0.3, -0.8), rhand=(0.34, 0.24, 1.10), relbow=(0.2, 0.8, -0.8),
    )
    through = pose(strike, hip_turn=(-306, -14, 0), chest_turn=(-322, -20, 0), head_turn=(-366, 2, 0), rfoot=(0.90, -0.40, 0.98), rstep=(-310, 10), rknee=(0.6, -0.2, 0.8))
    land = pose(
        shifted(home, hips=(0.04, 0, -0.04), hip_turn=(26, 4, 0), chest_turn=(20, 6, 0)), rfoot=(0.02, -0.30, 0.06), rstep=(-388, 24), lfoot=(0.26, 0.05, 0), lstep=(-352, 6),
        lhand=(0.44, 0.10, 1.26), rhand=(0.06, -0.26, 1.16),
    )
    return [(0, load), (4, away), (9, strike), (13, through), (21, land), (30, home)]


def gale(g):
    """Poyraz'ın özel hareketi: rüzgârı belinde toplar, iki avcuyla ileri iter."""
    gather = pose(
        g, hips=(-0.12, 0, 0.80), hip_turn=(-72, 6, 0), chest_turn=(-90, 10, -4), head_turn=(-18, 6, 0),
        lhand=(0.12, -0.26, 1.06), lelbow=(0.5, 0.3, -0.8), lpalm=(-0.2, -0.3, -1),
        rhand=(-0.12, -0.36, 0.98), relbow=(-0.9, -0.3, -0.2), rpalm=(0.2, 0.2, 1), rfoot=(-0.34, -0.12, 0), rstep=(-66, 0), open=(1, 1),
    )
    strike = pose(
        g, hips=(0.13, 0.02, 0.80), hip_turn=(-10, 10, 0), chest_turn=(-2, 15, 0), head_turn=(-6, 4, 0),
        lhand=(0.80, 0.11, 1.24), lelbow=(0, 0.6, -0.8), lpalm=(1, -0.2, 0.2),
        rhand=(0.80, -0.10, 1.20), relbow=(0, -0.6, -0.8), rpalm=(1, 0.2, 0.2), shrug=(14, 14), open=(1, 1),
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
        lfoot=(0.34, 0.10, 0), rfoot=(-0.38, -0.14, 0), rstep=(-72, 0), lknee=(1, 0.2, 0.2), rknee=(0.7, -1, 0.1), open=(1, 1),
    )
    scoop = pose(gather, hips=(0.02, 0, 0.62), chest_turn=(-50, 40, -4), lhand=(0.36, -0.10, 0.36), rhand=(0.18, -0.34, 0.34))
    strike = pose(
        g, hips=(0.16, 0.02, 0.66), hip_turn=(-10, 18, 0), chest_turn=(6, 26, 0), head_turn=(-4, 0, 0),
        lhand=(0.78, 0.18, 1.02), lelbow=(0, 0.7, -0.7), lpalm=(0.5, 0, 1),
        rhand=(0.82, -0.12, 0.96), relbow=(0, -0.7, -0.7), rpalm=(0.5, 0, 1), shrug=(10, 10),
        lfoot=(0.50, 0.10, 0), rfoot=(-0.50, -0.14, 0), rstep=(-34, 40), lknee=(1, 0.1, 0.1), rknee=(1, -0.4, 0), open=(1, 1),
    )
    lift = shifted(strike, hips=(0.01, 0, 0.03), chest_turn=(0, -8, 0), lhand=(-0.02, 0.06, 0.20), rhand=(-0.02, -0.04, 0.20))
    back = pose(shifted(g, hips=(0.05, 0, -0.06), chest_turn=(20, 5, 0)), lhand=(0.54, 0.12, 1.22), rhand=(0.42, -0.14, 1.18))
    return [(0, g), (8, gather), (13, scoop), (18, strike), (26, lift), (36, back), (48, g)]


def water_whip(g):
    """Derya, ileri + Özel: suyu başının arkasında toplar, kırbaç gibi ileri şaklatır."""
    gather = pose(
        g, hips=(-0.10, 0, 0.84), hip_turn=(-74, -2, 0), chest_turn=(-98, -8, 6), head_turn=(-20, 4, 0),
        rhand=(-0.40, -0.36, 1.62), relbow=(-0.6, -0.7, -0.3), rpalm=(0.3, 0.3, 1), lhand=(0.48, 0.10, 1.30), lelbow=(0, 0.7, -0.7), lpalm=(0.6, -0.8, 0),
        rfoot=(-0.34, -0.12, 0), rstep=(-68, 4), shrug=(4, 20), open=(1, 1),
    )
    strike = pose(
        g, hips=(0.15, 0.02, 0.82), hip_turn=(-8, 10, 0), chest_turn=(24, 16, 0), head_turn=(-4, 0, 0),
        rhand=(0.78, 0.02, 1.26), relbow=(0, -0.8, -0.6), rpalm=(0.2, 0.2, -1), lhand=(-0.14, 0.34, 1.02), lelbow=(-0.7, 0.7, -0.2), lpalm=(-0.4, 0.4, -1),
        lfoot=(0.44, 0.10, 0), rfoot=(-0.40, -0.12, 0), rstep=(-30, 36), rknee=(1, -0.4, 0.1), shrug=(0, 16), open=(1, 1),
    )
    hold = shifted(strike, hips=(0.02, 0, -0.01), rhand=(0.02, 0.05, -0.05), chest_turn=(6, 2, 0))
    back = pose(shifted(g, hips=(0.04, 0, -0.02), chest_turn=(18, 4, 0)), rhand=(0.46, -0.10, 1.12))
    return [(0, g), (7, gather), (10, shifted(gather, hips=(0.03, 0, 0), chest_turn=(12, 6, 0), rhand=(0.10, 0.02, 0.10))), (14, strike), (19, hold), (28, back), (37, g)]


def water_mirror(g):
    """Derya, geri + Özel: iki avcuyla önünde halkalar çizer; dönen su kalkan olur."""
    guard = pose(
        g, hips=(-0.05, 0, 0.82), hip_turn=(-50, 4, 0), chest_turn=(-40, 6, 0), head_turn=(-14, 4, 0),
        lhand=(0.56, 0.10, 1.26), rhand=(0.52, -0.08, 1.20), lelbow=(0, 0.8, -0.6), relbow=(0, -0.8, -0.6), lpalm=(1, -0.2, 0), rpalm=(1, 0.2, 0),
        lfoot=(0.34, 0.09, 0), rfoot=(-0.34, -0.12, 0), shrug=(8, 8), open=(1, 1),
    )
    def ring(t):
        s, c = np.sin(t), np.cos(t)
        return shifted(guard, lhand=(0.05 * s, 0.15 * s, 0.27 * c), rhand=(-0.05 * s, -0.15 * s, -0.27 * c), chest_turn=(6 * s, 3 * c, 3 * s), hips=(0.012 * s, 0, 0.01 * c))
    circles = [(4 + 4 * i, ring(0.4 + 1.05 * i)) for i in range(7)]
    push = pose(shifted(guard, hips=(0.05, 0, 0.01), chest_turn=(8, 4, 0)), lhand=(0.70, 0.10, 1.32), rhand=(0.68, -0.10, 1.12))
    return [(0, g)] + circles + [(30, push), (36, between_poses(push, g, 0.5)), (42, g)]


def whirlpool_call(g):
    """Derya, aşağı + Özel: çöker, avcunu yere bastırıp suyu parmağının ucunda çevirir."""
    raised = pose(
        g, hips=(-0.03, 0, 0.90), hip_turn=(-56, -4, 0), chest_turn=(-64, -6, 0), head_turn=(-16, 2, 0),
        rhand=(0.10, -0.36, 1.72), relbow=(-0.2, -1, -0.3), rpalm=(0.4, 0, -1), lhand=(0.44, 0.16, 1.16), shrug=(0, 20), open=(1, 1),
    )
    press = pose(
        g, hips=(0.02, 0.02, 0.52), hip_turn=(-30, 24, 0), chest_turn=(-6, 48, 0), head_turn=(-4, -26, 0),
        rhand=(0.44, -0.10, 0.36), relbow=(-0.2, -1, 0.3), rpalm=(0, 0, -1), lhand=(-0.10, 0.52, 0.94), lelbow=(-0.6, 0.7, -0.2), lpalm=(0, 0.2, -1),
        lfoot=(0.34, 0.14, 0), lknee=(1, 0.4, 0.3), rfoot=(-0.36, -0.14, 0), rstep=(-40, 52), rknee=(1, -0.5, -0.1), shrug=(6, 8), open=(1, 1),
    )
    stir = shifted(press, rhand=(-0.04, 0.10, 0), chest_turn=(6, 1, 0))
    back = pose(shifted(g, hips=(0.02, 0, -0.14), chest_turn=(12, 14, 0)), rhand=(0.44, -0.12, 0.92), lfoot=(0.32, 0.11, 0))
    return [(0, g), (7, raised), (15, press), (18, stir), (21, shifted(press, rhand=(0.05, -0.02, 0))), (29, back), (36, g)]


def rising_wave(g):
    """Derya'nın kombosu: yumruğun ardından kabaran dalga gibi alttan yukarı süpüren tekme."""
    load = pose(
        g, hips=(0.05, 0.02, 0.80), hip_turn=(-40, 14, 0), chest_turn=(-30, 24, 0), head_turn=(-10, 0, 0),
        rfoot=(-0.34, -0.14, 0.03), rstep=(-40, 40), lhand=(0.44, 0.20, 1.18), rhand=(0.36, -0.18, 1.12), lstep=(-6, 0), open=(1, 1),
    )
    sweep = pose(load, hips=(0.08, 0.04, 0.88), hip_turn=(-6, -4, 4), chest_turn=(-14, 4, 0), rfoot=(0.36, -0.10, 0.44), rstep=(-10, 24), rknee=(1, -0.2, 0.5))
    strike = pose(
        g, hips=(0.09, 0.05, 0.94), hip_turn=(14, -26, 4), chest_turn=(2, -24, 0), head_turn=(-6, -2, 0),
        rfoot=(0.88, 0.00, 1.42), rstep=(4, -34), rknee=(0.3, -0.2, 1), lstep=(20, 30), lknee=(1, 0.2, 0.1),
        lhand=(0.22, 0.52, 1.20), lelbow=(-0.3, 1, -0.2), rhand=(-0.26, -0.46, 1.12), relbow=(-0.7, -0.7, -0.2), open=(1, 1),
    )
    top = pose(strike, rfoot=(0.72, 0.00, 1.66), rstep=(4, -20), chest_turn=(6, -28, 0))
    fold = pose(sweep, hips=(0.06, 0.03, 0.88), rfoot=(0.30, -0.08, 0.40))
    land = pose(shifted(g, hips=(0.03, 0, -0.03)), rfoot=(-0.10, -0.12, 0.05), rstep=(-36, 16))
    return [(0, load), (5, sweep), (9, strike), (13, top), (19, fold), (25, land), (31, g)]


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


def bull_rush(g):
    """Toprak, ileri + Özel: başını eğer, kollarını açar ve boğa gibi koşup yakalamaya gider."""
    paw = pose(
        g, hips=(-0.14, 0, 0.76), hip_turn=(-40, 26, 0), chest_turn=(-30, 40, 0), head_turn=(-10, -14, 0),
        lhand=(0.24, 0.46, 0.86), lelbow=(-0.4, 1, 0.1), rhand=(-0.02, -0.50, 0.84), relbow=(-0.6, -1, 0.1), lpalm=(0.4, -0.8, 0), rpalm=(0.4, 0.8, 0),
        lfoot=(0.20, 0.16, 0), rfoot=(-0.50, -0.18, 0), rstep=(-34, 40), open=(0.7, 0.7),
    )
    stride = dict(lhand=(0.58, 0.44, 1.10), rhand=(0.54, -0.46, 1.08), lelbow=(-0.1, 1, 0), relbow=(-0.1, -1, 0), lpalm=(0.3, -1, 0), rpalm=(0.3, 1, 0), open=(1, 1), shrug=(10, 10))
    left = pose(
        g, **stride, hips=(0.02, 0, 0.80), hip_turn=(-14, 28, 0), chest_turn=(-6, 42, 0), head_turn=(-4, -18, 0),
        lfoot=(0.42, 0.13, 0.10), lstep=(-4, -8), rfoot=(-0.52, -0.13, 0.08), rstep=(-8, 60), lknee=(1, 0.1, 0.5), rknee=(1, -0.2, -0.2),
    )
    right = pose(
        left, hip_turn=(10, 28, 0), chest_turn=(4, 42, 0), lfoot=(-0.50, 0.13, 0.08), lstep=(2, 60), rfoot=(0.42, -0.13, 0.10), rstep=(-4, -8), lknee=(1, 0.2, -0.2), rknee=(1, -0.1, 0.5),
    )
    clutch = pose(
        g, hips=(0.10, 0, 0.78), hip_turn=(-10, 20, 0), chest_turn=(-4, 34, 0), head_turn=(-4, -8, 0),
        lhand=(0.60, 0.12, 1.14), rhand=(0.58, -0.10, 1.06), lelbow=(0, 1, -0.2), relbow=(0, -1, -0.2), lpalm=(0, -1, 0), rpalm=(0, 1, 0),
        lfoot=(0.42, 0.16, 0), rfoot=(-0.40, -0.18, 0), rstep=(-30, 40), shrug=(12, 12), open=(0.3, 0.3),
    )
    trip = pose(shifted(clutch, hips=(0.03, 0, -0.06), chest_turn=(0, 10, 0)), lhand=(0.46, 0.20, 0.84), rhand=(0.44, -0.20, 0.80))
    return [(0, g), (8, paw), (13, left), (18, right), (23, left), (28, right), (33, left), (38, clutch), (46, trip), (56, between_poses(trip, g, 0.6)), (64, g)]


def stone_skin(g):
    """Toprak, geri + Özel: ayaklarını açar, yumruklarını göğsünün önünde birbirine vurur, taş kesilir."""
    wide = pose(
        g, hips=(-0.02, 0, 0.78), hip_turn=(-26, 6, 0), chest_turn=(-16, 4, 0), head_turn=(-8, 4, 0),
        lhand=(0.16, 0.66, 1.34), lelbow=(-0.2, 0.8, -0.8), rhand=(0.04, -0.70, 1.30), relbow=(-0.2, -0.8, -0.8), lpalm=(0, -1, 0), rpalm=(0, 1, 0),
        lfoot=(0.24, 0.24, 0), rfoot=(-0.24, -0.26, 0), lknee=(1, 0.5, 0.1), rknee=(1, -0.6, 0.1), shrug=(12, 12),
    )
    clash = pose(
        g, hips=(0.02, 0, 0.74), hip_turn=(-18, 10, 0), chest_turn=(-6, 18, 0), head_turn=(-4, 0, 0),
        lhand=(0.34, 0.08, 1.24), lelbow=(-0.1, 1, 0), rhand=(0.34, -0.07, 1.24), relbow=(-0.1, -1, 0), lpalm=(-1, 0, 0), rpalm=(-1, 0, 0),
        lfoot=(0.24, 0.24, 0), rfoot=(-0.24, -0.26, 0), lknee=(1, 0.5, 0.1), rknee=(1, -0.6, 0.1), shrug=(18, 18),
    )
    flex = pose(clash, hips=(0, 0, 0.80), chest_turn=(-14, 2, 0), lhand=(0.24, 0.40, 1.08), rhand=(0.20, -0.44, 1.06), lelbow=(-0.3, 1, 0.2), relbow=(-0.3, -1, 0.2), shrug=(20, 20))
    return [(0, g), (6, wide), (10, clash), (15, shifted(clash, hips=(0, 0, -0.02))), (22, flex), (32, g)]


def raise_wall(g):
    """Toprak, aşağı + Özel: çömelip toprağı kavrar, iki koluyla yerden bir duvar söker."""
    grip = pose(
        g, hips=(0.0, 0, 0.52), hip_turn=(-24, 34, 0), chest_turn=(-12, 58, 0), head_turn=(-8, -20, 0),
        lhand=(0.52, 0.28, 0.34), lelbow=(0, 1, 0), rhand=(0.46, -0.30, 0.32), relbow=(0, -1, 0), lpalm=(0, -0.4, 1), rpalm=(0, 0.4, 1),
        lfoot=(0.30, 0.22, 0), rfoot=(-0.30, -0.24, 0), rstep=(-36, 34), lknee=(1, 0.5, 0.2), rknee=(1, -0.6, 0), open=(0.7, 0.7),
    )
    heave = pose(
        g, hips=(-0.03, 0, 0.88), hip_turn=(-24, -4, 0), chest_turn=(-14, -10, 0), head_turn=(-6, -2, 0),
        lhand=(0.50, 0.32, 1.46), lelbow=(0, 1, -0.3), rhand=(0.46, -0.34, 1.44), relbow=(0, -1, -0.3), lpalm=(0.2, -0.3, 1), rpalm=(0.2, 0.3, 1),
        lfoot=(0.30, 0.20, 0), rfoot=(-0.30, -0.22, 0), rstep=(-40, 16), shrug=(20, 20), open=(0.6, 0.6),
    )
    hold = shifted(heave, lhand=(0, 0, 0.05), rhand=(0, 0, 0.05), hips=(0, 0, 0.01))
    back = pose(shifted(g, chest_turn=(4, -6, 0)), lhand=(0.44, 0.28, 1.36), rhand=(0.34, -0.30, 1.32))
    return [(0, g), (9, grip), (13, shifted(grip, hips=(0, 0, 0.04), lhand=(0, 0, 0.08), rhand=(0, 0, 0.08))), (18, heave), (24, hold), (33, back), (42, g)]


def anvil(g):
    """Toprak'ın kombosu: iten ayağını yere basarken kenetlediği iki yumruğunu tepeden indirir."""
    load = pose(
        g, hips=(0.10, 0.03, 0.88), hip_turn=(-6, -10, 0), chest_turn=(-8, -12, 0), head_turn=(-6, 6, 0),
        lhand=(0.20, 0.14, 1.56), rhand=(0.16, -0.12, 1.58), lelbow=(0.4, 1, 0.2), relbow=(0.4, -1, 0.2), rfoot=(0.52, -0.10, 0.36), rstep=(-6, -10), lstep=(10, 10), lfoot=(0.10, 0.14, 0),
    )
    top = pose(
        load, hips=(0.16, 0.02, 0.92), chest_turn=(-6, -20, 0), hip_turn=(-6, -8, 0), lhand=(0.06, 0.08, 1.94), rhand=(0.04, -0.06, 1.95), rfoot=(0.50, -0.12, 0.10), lfoot=(-0.10, 0.14, 0), lstep=(0, 34), shrug=(26, 26),
    )
    strike = pose(
        g, hips=(0.24, 0, 0.74), hip_turn=(0, 26, 0), chest_turn=(4, 50, 0), head_turn=(-2, -18, 0),
        lhand=(0.80, 0.05, 1.00), rhand=(0.80, -0.05, 1.02), lelbow=(0, 1, 0.1), relbow=(0, -1, 0.1), rfoot=(0.52, -0.14, 0), rstep=(-6, 0), lfoot=(-0.18, 0.18, 0), lstep=(4, 48),
        lknee=(1, 0.4, -0.1), rknee=(1, -0.3, 0.2), shrug=(8, 8),
    )
    low = pose(strike, hips=(0.26, 0, 0.64), chest_turn=(4, 62, 0), lhand=(0.62, 0.06, 0.52), rhand=(0.62, -0.05, 0.54))
    return [(0, load), (6, top), (11, strike), (15, low), (24, shifted(low, hips=(-0.02, 0, 0.04), chest_turn=(-4, -8, 0))), (35, g)]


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


def blink_strike(g):
    """Şimşek, ileri + Özel: top gibi toplanıp kaybolur, rakibin arkasında belirip elinin tersiyle çakar."""
    ball = pose(
        g, hips=(0.0, 0, 0.60), hip_turn=(-44, 22, 0), chest_turn=(-40, 40, 0), head_turn=(-14, -10, 0),
        lhand=(0.24, -0.06, 1.02), rhand=(0.22, 0.10, 0.98), lelbow=(0.2, 1, -0.4), relbow=(0.2, -1, -0.4), lfoot=(0.16, 0.10, 0), rfoot=(-0.18, -0.12, 0), lstep=(-14, 26), rstep=(-40, 44), shrug=(10, 10),
    )
    load = pose(
        g, hips=(0.04, 0.02, 0.86), hip_turn=(-60, 4, 0), chest_turn=(-78, 6, 0), head_turn=(-8, 0, 0),
        rhand=(0.12, 0.16, 1.38), relbow=(0.5, -0.9, 0.1), rpalm=(-1, 0, 0), lhand=(0.18, 0.24, 1.20), lfoot=(0.30, 0.10, 0), shrug=(6, 22),
    )
    strike = pose(
        g, hips=(0.15, 0.01, 0.87), hip_turn=(-14, 6, 0), chest_turn=(6, 8, 0), head_turn=(-4, 2, 0),
        rhand=(0.90, 0.02, 1.44), relbow=(-0.1, -1, 0), rpalm=(-0.6, -0.8, 0.2), lhand=(-0.04, 0.36, 1.10), lelbow=(-0.7, 0.8, -0.1),
        lfoot=(0.42, 0.11, 0), rstep=(-30, 34), rknee=(1, -0.3, 0.1), shrug=(0, 18), open=(0, 0.6),
    )
    hold = shifted(strike, chest_turn=(8, 0, 0), rhand=(-0.04, -0.12, 0.02))
    return [(0, g), (5, ball), (8, load), (12, strike), (16, hold), (25, between_poses(hold, g, 0.6)), (34, g)]


def lay_snare(g):
    """Şimşek, geri + Özel: bir dizinin üstüne iner, parmaklarını yere saplayıp elektriği toprağa verir."""
    raised = pose(
        g, hips=(0.0, 0, 0.84), hip_turn=(-40, 8, 0), chest_turn=(-56, 6, 0), head_turn=(-12, 0, 0),
        rhand=(0.04, -0.34, 1.66), relbow=(-0.1, -1, 0), rpalm=(0.5, 0.2, -1), lhand=(0.36, 0.18, 1.16), shrug=(0, 22), open=(0, 1),
    )
    stab = pose(
        g, hips=(0.02, 0.02, 0.48), hip_turn=(-26, 30, 0), chest_turn=(0, 58, 0), head_turn=(-6, -30, 0),
        rhand=(0.48, -0.06, 0.16), relbow=(-0.1, -1, 0.3), rpalm=(0.1, 0, -1), lhand=(-0.24, 0.44, 0.98), lelbow=(-0.7, 0.7, 0.1),
        lfoot=(0.34, 0.15, 0), lknee=(1, 0.4, 0.4), rfoot=(-0.36, -0.14, 0), rstep=(-36, 58), rknee=(1, -0.4, -0.3), shrug=(4, 6), open=(0, 1),
    )
    back = pose(shifted(g, hips=(0, 0, -0.14), chest_turn=(12, 16, 0)), rhand=(0.42, -0.12, 0.92))
    return [(0, g), (6, raised), (12, stab), (17, shifted(stab, hips=(0, 0, -0.01))), (23, back), (30, g)]


def call_sky(g):
    """Şimşek, aşağı + Özel: parmağını göğe uzatır, yıldırımı rakibin üstüne indirir."""
    crouch = pose(
        g, hips=(-0.02, 0, 0.74), hip_turn=(-44, 16, 0), chest_turn=(-52, 24, 0), head_turn=(-14, 0, 0),
        rhand=(0.10, -0.28, 0.92), relbow=(-0.6, -0.9, 0), lhand=(0.34, 0.18, 1.20), lfoot=(0.24, 0.14, 0), rfoot=(-0.24, -0.16, 0), open=(0, 0),
    )
    reach = pose(
        g, hips=(0.0, 0, 0.97), hip_turn=(-50, -4, 0), chest_turn=(-46, -12, 6), head_turn=(-16, -26, 0),
        rhand=(0.08, -0.16, 2.12), relbow=(0.1, -1, 0), rpalm=(1, 0, 0), lhand=(0.20, 0.42, 1.08), lelbow=(-0.3, 1, 0), lfoot=(0.20, 0.12, 0), rfoot=(-0.18, -0.13, 0), rstep=(-50, 36),
        shrug=(0, 34), open=(0, 0.5),
    )
    strike = pose(
        g, hips=(0.10, 0.01, 0.84), hip_turn=(-10, 8, 0), chest_turn=(20, 16, 0), head_turn=(-4, 0, 0),
        rhand=(0.84, 0.02, 1.16), relbow=(0, -1, 0.1), rpalm=(0, 0.2, -1), lhand=(-0.16, 0.34, 1.06), lelbow=(-0.7, 0.8, -0.1), lfoot=(0.38, 0.12, 0), rstep=(-30, 34), rknee=(1, -0.3, 0.1),
        shrug=(0, 14), open=(0, 0.5),
    )
    return [(0, g), (5, crouch), (10, reach), (13, shifted(reach, rhand=(0, 0, 0.02))), (16, strike), (22, shifted(strike, hips=(0.01, 0, -0.01))), (30, between_poses(strike, g, 0.6)), (38, g)]


def flurry(g):
    """Şimşek'in serisinin üçüncü yumruğu: kroşenin ardından sağ direkt."""
    load = pose(
        g, hips=(0.09, 0.01, 0.88), hip_turn=(-56, 6, 0), chest_turn=(-62, 9, 0), head_turn=(-12, 6, 0),
        lhand=(0.62, 0.04, 1.42), rhand=(0.18, -0.18, 1.40), rstep=(-50, 24), lstep=(-30, 16),
    )
    strike = pose(
        g, hips=(0.18, 0.02, 0.87), hip_turn=(6, 8, 0), chest_turn=(38, 14, 0), head_turn=(-4, 4, 0),
        rhand=(0.94, 0.02, 1.42), relbow=(0, -0.7, -0.7), rpalm=(0, 0, -1), shrug=(4, 20), lhand=(0.28, 0.15, 1.42), lfoot=(0.36, 0.09, 0), rstep=(-22, 38), rknee=(1, -0.3, 0.1),
    )
    hold = shifted(strike, hips=(0.01, 0, 0), chest_turn=(3, 1, 0))
    return [(0, load), (2, shifted(load, hips=(0.03, 0, 0), chest_turn=(14, 1, 0))), (5, strike), (8, hold), (15, between_poses(strike, g, 0.6)), (24, g)]


def spark(g):
    """Serinin sonu: iki avcunu birleştirip elektriği rakibin göğsüne boşaltır."""
    load = pose(
        g, hips=(0.10, 0.02, 0.82), hip_turn=(-10, 10, 0), chest_turn=(-24, 14, 0), head_turn=(-8, 2, 0),
        rhand=(0.10, -0.30, 1.06), relbow=(-0.8, -0.8, 0), lhand=(0.16, -0.06, 1.12), lelbow=(0.1, 1, -0.2), lpalm=(0.3, -0.9, 0), rpalm=(0.3, 0.9, 0), lfoot=(0.34, 0.11, 0), rstep=(-34, 30), open=(1, 1),
    )
    strike = pose(
        g, hips=(0.22, 0.01, 0.80), hip_turn=(-10, 12, 0), chest_turn=(0, 20, 0), head_turn=(-2, -4, 0),
        lhand=(0.90, 0.07, 1.30), rhand=(0.90, -0.07, 1.22), lelbow=(0, 1, -0.3), relbow=(0, -1, -0.3), lpalm=(1, 0, 0.3), rpalm=(1, 0, 0.2),
        lfoot=(0.46, 0.13, 0), rfoot=(-0.32, -0.13, 0), rstep=(-28, 40), rknee=(1, -0.3, 0), shrug=(14, 14), open=(1, 1),
    )
    hold = shifted(strike, hips=(0.02, 0, 0), lhand=(0.02, 0.03, 0.02), rhand=(0.02, -0.03, -0.01))
    return [(0, load), (3, shifted(load, hips=(-0.03, 0, -0.02), rhand=(-0.05, 0, 0), lhand=(-0.05, 0, 0))), (8, strike), (12, hold), (20, between_poses(strike, g, 0.5)), (30, g)]


def raise_spikes(g):
    """Ayaz, ileri + Özel: ayağını yere vurur, arkasındaki elini alçaktan öne süpürüp buzları diker."""
    lift = pose(
        g, hips=(-0.05, 0, 0.92), hip_turn=(-58, -4, 0), chest_turn=(-66, -4, 0), head_turn=(-16, 0, 0),
        lfoot=(0.30, 0.08, 0.34), lstep=(-10, -6), lknee=(1, 0.1, 0.8), rhand=(-0.26, -0.34, 1.02), relbow=(-0.8, -0.7, 0), rpalm=(0, 0.3, -1), lhand=(0.40, 0.14, 1.30), shrug=(0, 10), open=(1, 1),
    )
    stamp = pose(
        g, hips=(0.10, 0.01, 0.78), hip_turn=(-30, 16, 0), chest_turn=(-24, 26, 0), head_turn=(-8, -8, 0),
        lfoot=(0.46, 0.10, 0), lstep=(-12, 0), lknee=(1, 0.2, 0.1), rfoot=(-0.30, -0.12, 0), rstep=(-46, 30), rhand=(0.20, -0.34, 0.66), relbow=(-0.4, -1, 0.1), rpalm=(0.6, 0.2, -0.6), lhand=(0.10, 0.36, 1.14), open=(1, 1),
    )
    sweep = pose(
        stamp, hips=(0.14, 0.01, 0.80), hip_turn=(-6, 12, 0), chest_turn=(24, 18, 0), head_turn=(-2, -2, 0), rhand=(0.78, 0.02, 0.98), relbow=(0, -1, -0.2), rpalm=(0.3, 0.3, 1), lhand=(-0.14, 0.30, 1.08), lelbow=(-0.7, 0.8, -0.1),
        rstep=(-30, 38),
    )
    hold = shifted(sweep, rhand=(0.02, 0.02, 0.08), chest_turn=(4, -3, 0))
    return [(0, g), (6, lift), (11, stamp), (15, sweep), (22, hold), (31, between_poses(sweep, g, 0.55)), (40, g)]


def ice_mirror(g):
    """Ayaz, geri + Özel: dimdik durur, avcunu havada bir camı siler gibi gezdirir ve öne uzatır."""
    wipe = pose(
        g, hips=(-0.03, 0, 0.93), hip_turn=(-56, -1, 0), chest_turn=(-60, -4, 0), head_turn=(-16, -2, 0),
        rhand=(0.42, 0.18, 1.62), relbow=(0.1, -1, -0.4), rpalm=(1, 0, 0), lhand=(0.14, 0.26, 1.06), lelbow=(-0.6, 0.8, -0.2), open=(1, 1),
    )
    offer = pose(
        g, hips=(-0.01, 0, 0.92), hip_turn=(-34, 0, 0), chest_turn=(-14, 0, 0), head_turn=(-8, 0, 0),
        rhand=(0.62, -0.02, 1.36), relbow=(0, -0.9, -0.7), rpalm=(1, 0, 0.1), lhand=(-0.18, 0.12, 1.02), lelbow=(-0.7, 1, 0), lpalm=(-1, 0, 0), lfoot=(0.26, 0.08, 0), open=(1, 1), shrug=(0, 10),
    )
    still = shifted(offer, rhand=(0.01, 0.0, -0.02), hips=(0, 0, -0.006), chest_turn=(2, 0, 0))
    snap = pose(shifted(offer, chest_turn=(8, 4, 0)), rhand=(0.56, 0.02, 1.20), open=(1, 0))
    return [(0, g), (3, wipe), (6, offer), (15, still), (24, offer), (30, snap), (42, g)]


def call_snow(g):
    """Ayaz, aşağı + Özel: iki elini yavaşça kaldırıp karı çağırır, sonra parmaklarını üstüne serper."""
    low = pose(
        g, hips=(0, 0, 0.84), hip_turn=(-50, 8, 0), chest_turn=(-48, 14, 0), head_turn=(-14, 6, 0),
        lhand=(0.34, 0.30, 0.94), rhand=(0.20, -0.36, 0.92), lelbow=(-0.2, 1, 0), relbow=(-0.4, -1, 0), lpalm=(0.2, 0, 1), rpalm=(0.2, 0, 1), open=(1, 1),
    )
    high = pose(
        g, hips=(-0.01, 0, 0.96), hip_turn=(-50, -4, 0), chest_turn=(-42, -12, 0), head_turn=(-14, -20, 0),
        lhand=(0.26, 0.38, 1.86), rhand=(0.10, -0.46, 1.84), lelbow=(0, 1, -0.2), relbow=(-0.1, -1, -0.2), lpalm=(0.3, -0.2, 1), rpalm=(0.3, 0.2, 1), rstep=(-56, 22), shrug=(24, 24), open=(1, 1),
    )
    sprinkle = pose(
        g, hips=(0.07, 0.01, 0.88), hip_turn=(-26, 4, 0), chest_turn=(-6, 8, 0), head_turn=(-6, 0, 0),
        lhand=(0.66, 0.20, 1.42), rhand=(0.62, -0.18, 1.40), lelbow=(0, 1, -0.2), relbow=(0, -1, -0.2), lpalm=(0.3, 0, -1), rpalm=(0.3, 0, -1), lfoot=(0.34, 0.08, 0), rstep=(-44, 26), shrug=(10, 10), open=(1, 1),
    )
    return [(0, g), (5, low), (12, high), (16, sprinkle), (22, shifted(sprinkle, lhand=(0.02, 0, -0.10), rhand=(0.02, 0, -0.10))), (30, between_poses(sprinkle, g, 0.5)), (38, g)]


def ice_palm(g):
    """Ayaz'ın kombosu: tekmesini indirirken buz tutan avcunu rakibin göğsüne bastırır."""
    load = pose(
        g, hips=(0.08, 0.02, 0.92), hip_turn=(-36, -4, 0), chest_turn=(-46, -6, 0), head_turn=(-12, 2, 0),
        rfoot=(0.40, -0.09, 0.36), rstep=(-8, -8), rhand=(-0.10, -0.30, 1.32), relbow=(-0.8, -0.8, 0), rpalm=(1, 0, 0.2), lhand=(0.42, 0.12, 1.30), lstep=(-10, 12), open=(1, 1),
    )
    strike = pose(
        g, hips=(0.24, 0.01, 0.85), hip_turn=(18, 8, 0), chest_turn=(44, 14, 0), head_turn=(0, 0, 0),
        rhand=(0.94, 0.02, 1.30), relbow=(0, -0.9, -0.6), rpalm=(1, 0, 0.2), lhand=(-0.10, 0.18, 1.04), lelbow=(-0.6, 1, 0), lpalm=(-1, 0, 0), rfoot=(0.50, -0.12, 0), rstep=(-4, 0), lfoot=(-0.16, 0.12, 0),
        lstep=(10, 42), rknee=(1, -0.1, 0.2), lknee=(1, 0.3, 0), shrug=(0, 16), open=(1, 1),
    )
    hold = shifted(strike, hips=(0.015, 0, 0), rhand=(0.01, 0, 0.02))
    return [(0, load), (4, pose(shifted(load, hips=(0.06, 0, -0.02)), rfoot=(0.50, -0.10, 0.14))), (9, strike), (13, hold), (22, between_poses(strike, g, 0.55)), (32, g)]


def frost(g):
    """Ayaz'ın özel hareketi: sol eli arkada, sağ avcunda topladığı buzu yüz hizasından fırlatır."""
    gather = pose(
        g, hips=(-0.08, 0, 0.88), hip_turn=(-66, 0, 0), chest_turn=(-78, -2, 0), head_turn=(-18, 0, 0),
        lhand=(0.40, 0.02, 1.36), lelbow=(0, 0.6, -0.9), lpalm=(-0.4, -1, 0),
        rhand=(-0.02, -0.34, 1.44), relbow=(-0.9, -0.5, -0.4), rpalm=(0.2, 1, 0.3), shrug=(4, 14), rstep=(-64, 4), open=(0.3, 0.7),
    )
    curl = shifted(gather, rhand=(0.03, 0.10, -0.12), chest_turn=(-8, 0, 0), hips=(-0.02, 0, -0.02))
    strike = pose(
        g, hips=(0.12, 0.02, 0.885), hip_turn=(-6, 4, 0), chest_turn=(28, 6, 0), head_turn=(-4, 2, 0),
        rhand=(0.88, 0.00, 1.42), relbow=(0, -0.7, -0.7), rpalm=(1, 0, 0.3), shrug=(0, 18),
        lhand=(-0.16, 0.16, 1.02), lelbow=(-0.6, 1, -0.1), lpalm=(-1, 0, 0),
        lfoot=(0.34, 0.08, 0), rstep=(-30, 32), rknee=(1, -0.3, 0.1), open=(0.5, 1),
    )
    hold = shifted(strike, hips=(0.01, 0, 0), rhand=(0.01, 0, 0.02))
    back = pose(shifted(g, hips=(0.04, 0, -0.01), chest_turn=(18, 1, 0)), rhand=(0.48, -0.10, 1.34), lhand=(0.20, 0.14, 1.20))
    return [(0, g), (8, gather), (13, curl), (18, strike), (26, hold), (36, back), (48, g)]


def grab(g):
    """Tutma: iki eliyle rakibin yakasına uzanır. Boşa giderse elleri havayı kapar, öne sendeler."""
    ready = pose(shifted(g, hips=(-0.03, 0, -0.02), hip_turn=(4, 3, 0), chest_turn=(8, 4, 0)),
                 lhand=(0.32, 0.20, 1.30), rhand=(0.20, -0.24, 1.28), lpalm=(0.6, -1, 0), rpalm=(0.6, 1, 0), open=(1, 1))
    reach = pose(
        g, hips=(0.15, 0, 0.85), hip_turn=(-22, 10, 0), chest_turn=(-8, 20, 0), head_turn=(-6, 6, 0),
        lhand=(0.70, 0.13, 1.36), rhand=(0.70, -0.13, 1.36), lelbow=(0, 0.8, -0.6), relbow=(0, -0.8, -0.6), lpalm=(0.3, -1, 0), rpalm=(0.3, 1, 0),
        lfoot=(0.38, 0.09, 0), rstep=(-36, 34), rknee=(1, -0.4, 0.1), shrug=(12, 12), open=(1, 1),
    )
    clutch = pose(shifted(reach, hips=(0.02, 0, -0.02), chest_turn=(0, 6, 0)), lhand=(0.60, 0.06, 1.30), rhand=(0.58, -0.05, 1.30), open=(0.2, 0.2))
    trip = pose(shifted(clutch, hips=(0, 0, -0.05), chest_turn=(-4, 12, 0), head_turn=(0, 12, 0)), lhand=(0.50, 0.12, 1.04), rhand=(0.42, -0.14, 1.00))
    return [(0, g), (3, ready), (8, reach), (11, clutch), (19, trip), (27, between_poses(trip, g, 0.6)), (35, g)]


# --- Fırlatmalar. Atan ile tutulanın karesi aynıdır; aradaki uzaklığı oyun verir (`throw.ts`). ---

# Süreler `config.ts` içindeki THROW ve THROWS ile aynıdır.
PULL, HOLD, LAND, THROWN = 8, 0.62, 40, 60


def ease(start, end, frame):
    t = min(1.0, max(0.0, (frame - start) / (end - start)))
    return t * t * (3 - 2 * t)


def mirrored(p):
    """Pozun önden arkaya aynadaki hali: aynı görüntü, öbür yana bakan ve sağı solu değişen bir gövdeyle."""
    out = {}
    for key, value in p.items():
        value = np.array(value, dtype=float)
        other = {"l": "r", "r": "l"}.get(key[0]) if key[1:] in ("hand", "elbow", "palm", "foot", "step", "knee") else None
        if key.endswith("_turn"):
            value = np.array([-180 - value[0], -value[1], value[2]])
        elif key.endswith("step"):
            value[0] = -180 - value[0]
        elif key in ("open", "shrug"):
            value = value[::-1]
        elif key == "flip":
            value = -value
        elif other or key == "hips":
            value[0] = -value[0]
        out[other + key[1:] if other else key] = value
    return out


def carried(p, frame, lift, to, **grips):
    """Fırlatılanın pozu. `grips`: elinin veya ayağının, atanın gözünden yeri."""
    away = HOLD + (to - HOLD) * ease(lift, LAND, frame)
    p = pose(p)
    angle = np.radians(p["flip"][0])
    c, s = np.cos(angle), np.sin(angle)
    for key, (f, l, u) in grips.items():
        f, u = away - f - p["hips"][0], u - p["hips"][2]
        # Bütün poz sonradan öne dönecek; hedef önce geriye döndürülür.
        p[key] = np.array([c * f - s * u + p["hips"][0], l, s * f + c * u + p["hips"][2]])
    return p


def placed(p, frame, at, f, u, l=0.0):
    """Fırlatılanın pozunu, kalçası atanın gözünden (f, l, u) noktasında olacak şekilde bütünüyle taşır."""
    away = HOLD + (at["to"] - HOLD) * ease(at["lift"], LAND, frame)
    p = pose(p)
    move = np.array([away - f, l, u]) - p["hips"]
    return shifted(p, **{key: move for key in ("hips", "lhand", "rhand", "lfoot", "rfoot")})


def wound(p, turns):
    """Aynı poz, kendi çevresinde `turns` tur atmış olarak yazılır; aradaki kareler dönerek geçer."""
    return shifted(p, **{key: (360 * turns, 0, 0) for key in ("hip_turn", "chest_turn", "head_turn")},
                   **{key: (360 * turns, 0) for key in ("lstep", "rstep")})


def impact(g, flip=0):
    """Fırlatılanın yere çarptığı poz: düşüş hareketinin çarpma karesiyle aynıdır, oyun oradan sürdürür."""
    return shifted(knockdown(g)[3][1], flip=(flip,))


def caught(g):
    """Yakalandı: iki eliyle onu tutan kolları kavrar."""
    return pose(
        g, hips=(0.02, 0, 0.89), hip_turn=(-44, 6, 0), chest_turn=(-40, 6, 0), head_turn=(-24, 16, 0),
        lhand=(0.34, 0.20, 1.24), rhand=(0.32, -0.22, 1.22), lelbow=(-0.2, 0.8, -0.6), relbow=(-0.3, -0.8, -0.6), lpalm=(0.4, 0, -1), rpalm=(0.4, 0, -1), open=(0.8, 0.8), shrug=(16, 16),
    )


def tugged(g):
    """Öne çekildi: dengesi bozulur, topukları kalkar."""
    return pose(
        caught(g), hips=(0.10, 0, 0.90), hip_turn=(-40, 16, 0), chest_turn=(-36, 24, 0), head_turn=(-26, 4, 0),
        lfoot=(0.20, 0.10, 0), rfoot=(-0.22, -0.12, 0.02), lstep=(-14, 20), rstep=(-44, 42),
    )


SHOULDER = {"lift": 16, "turn": 16, "to": -1.5}


def throw_shoulder(g):
    """Kor: yakasından çeker, sırtını dönüp altına girer, omzunun üstünden yere vurur."""
    end = mirrored(pose(g))
    grip = pose(
        g, hips=(0.08, 0, 0.86), hip_turn=(-26, 8, 0), chest_turn=(-12, 14, 0), head_turn=(-8, 4, 0),
        lhand=(0.60, 0.11, 1.34), rhand=(0.60, -0.12, 1.34), lelbow=(0, 0.8, -0.6), relbow=(0, -0.8, -0.6), lpalm=(0.3, -1, 0), rpalm=(0.3, 1, 0),
        lfoot=(0.32, 0.09, 0), open=(0.25, 0.25), shrug=(10, 10),
    )
    haul = pose(
        grip, hips=(-0.05, 0, 0.83), hip_turn=(-44, -2, 0), chest_turn=(-34, -4, 0), lhand=(0.38, 0.12, 1.30), rhand=(0.38, -0.16, 1.26),
        lfoot=(0.27, 0.06, 0), lstep=(-30, 0), rstep=(-66, 10),
    )
    pivot = pose(
        grip, hips=(0.05, 0, 0.76), hip_turn=(-106, -2, 0), chest_turn=(-92, -6, 0), head_turn=(-104, -4, 0),
        lhand=(0.24, -0.26, 1.28), rhand=(0.26, -0.14, 1.30), lelbow=(0.2, -0.8, -0.8), relbow=(-0.8, -0.6, -0.5), lpalm=(0, 0.6, -1), rpalm=(1, 0.3, 0),
        lfoot=(0.25, -0.02, 0.02), rfoot=(-0.10, -0.02, 0.05), lstep=(-76, 12), rstep=(-116, 10), lknee=(0.6, -1, 0.1), rknee=(-0.3, -1, 0.2),
    )
    load = pose(
        pivot, hips=(0.10, 0.02, 0.66), hip_turn=(-172, -26, 0), chest_turn=(-184, -44, 0), head_turn=(-178, -26, 0),
        lhand=(-0.14, -0.24, 1.14), rhand=(-0.20, -0.10, 1.10), lelbow=(-0.5, -0.9, -0.6), relbow=(-0.6, 0.7, -0.8), lpalm=(0.2, 0.6, 1), rpalm=(0.2, -0.6, 1),
        lfoot=(0.20, -0.17, 0), rfoot=(0.08, 0.17, 0), lstep=(-158, 6), rstep=(-194, 6), lknee=(-1, -0.4, 0.2), rknee=(-1, 0.4, 0.2),
    )
    heave = pose(
        load, hips=(0.12, 0.02, 0.86), hip_turn=(-178, -44, 0), chest_turn=(-190, -74, 0), head_turn=(-184, -52, 0),
        lhand=(-0.52, -0.22, 0.92), rhand=(-0.54, -0.08, 0.88), rfoot=(0.06, 0.17, 0), lstep=(-158, 18), rstep=(-194, 14),
    )
    slam = pose(
        heave, hips=(0.08, 0.02, 0.75), hip_turn=(-184, -52, 0), chest_turn=(-204, -92, 0), head_turn=(-190, -58, 0),
        lhand=(-0.62, -0.18, 0.44), rhand=(-0.58, 0.02, 0.44), lfoot=(0.22, -0.16, 0), rfoot=(-0.20, 0.14, 0), rstep=(-180, 0), lstep=(-150, 26),
    )
    settle = shifted(slam, hips=(0, 0, -0.05), chest_turn=(4, 8, 0), head_turn=(0, 14, 0), lhand=(0.06, 0, 0.08), rhand=(0.06, 0, 0.08))
    straighten = pose(
        shifted(end, hips=(0.02, 0, -0.05), hip_turn=(-14, -8, 0), chest_turn=(-14, -22, 0), head_turn=(0, -4, 0)),
        lhand=(-0.34, -0.18, 1.02), rhand=(-0.44, 0.10, 1.06),
    )
    return [(0, grip), (PULL, haul), (12, pivot), (16, load), (24, heave), (32, between_poses(heave, slam, 0.75)), (LAND, slam), (45, settle), (53, straighten), (THROWN, end)]


def thrown_shoulder(g):
    """Omuzdan atılan: öne çekilir, atanın sırtında havalanır, takla atıp sırtüstü yere çarpar."""
    lift, to = SHOULDER["lift"], SHOULDER["to"]
    at = lambda p, frame, **grips: carried(p, frame, lift, to, **grips)
    loaded = pose(
        tugged(g), hips=(0.26, 0, 1.00), hip_turn=(-24, 16, 0), chest_turn=(-20, 34, 0), head_turn=(-16, 10, 0), flip=(16,),
        lfoot=(0.04, 0.13, 0.20), rfoot=(-0.10, -0.14, 0.16), lstep=(-10, 44), rstep=(-30, 48), lhand=(0.62, 0.24, 1.20),
    )
    over = pose(
        loaded, hips=(-0.02, -0.06, 1.32), hip_turn=(-16, 14, 0), chest_turn=(-12, 34, 0), head_turn=(-12, 26, 0), flip=(100,),
        lfoot=(-0.06, 0.17, 0.52), rfoot=(-0.22, -0.18, 0.58), lstep=(-10, 40), rstep=(-24, 46), lknee=(1, 0.3, 0), rknee=(1, -0.4, 0),
        lhand=(0.34, 0.50, 1.74), lelbow=(-0.3, 0.8, 0), lpalm=(0.4, 0, -1), open=(1, 0.8),
    )
    tumbling = pose(
        over, hips=(0.16, -0.10, 1.34), hip_turn=(-16, -8, 0), chest_turn=(-12, 6, 0), flip=(178,), lfoot=(0.02, 0.18, 0.60), rfoot=(-0.12, -0.18, 0.66), lhand=(0.22, 0.58, 1.72),
    )
    falling = pose(
        over, hips=(0.02, -0.06, 1.00), hip_turn=(-14, -26, 0), chest_turn=(-12, -20, 0), head_turn=(-16, 8, 0), flip=(252,),
        lfoot=(0.10, 0.18, 0.24), rfoot=(0.24, -0.18, 0.30), lstep=(0, 20), rstep=(-28, 10), lknee=(1, 0.2, 0.3), rknee=(1, -0.4, 0.4),
        lhand=(0.10, 0.62, 1.42),
    )
    return [(0, caught(g)), (PULL, tugged(g)), (lift, at(loaded, lift, rhand=(-0.12, -0.22, 1.16))), (24, at(over, 24, rhand=(-0.50, -0.20, 0.94))),
            (28, at(tumbling, 28, rhand=(-0.56, -0.22, 0.76))), (32, at(falling, 32, rhand=(-0.62, -0.22, 0.60))), (LAND, impact(g, 360))]


PINWHEEL = {"lift": 16, "turn": 18, "to": -1.5}


def throw_pinwheel(g):
    """Poyraz: bileğini kapar, yana çekilip yol verir; elini başının üstünden çevirip rakibi rüzgâr gülü gibi döndürür."""
    end = mirrored(pose(g))
    grip = pose(
        g, hips=(0.04, 0.04, 0.86), hip_turn=(-40, 4, 0), chest_turn=(-24, 6, 0), head_turn=(-12, 4, 0),
        lhand=(0.60, 0.02, 1.22), rhand=(0.56, -0.16, 1.18), lelbow=(0, 0.8, -0.6), relbow=(0, -0.8, -0.6), lpalm=(0.2, -1, 0), rpalm=(0.2, 1, 0), open=(0.3, 0.3),
    )
    lead = pose(
        grip, hips=(-0.09, 0.16, 0.82), hip_turn=(-66, -4, 0), chest_turn=(-54, -10, 0), head_turn=(-20, 6, 0),
        lhand=(0.40, -0.10, 1.12), rhand=(0.34, -0.26, 1.10), rfoot=(-0.24, 0.10, 0), rstep=(-80, 6),
    )
    lifted = pose(
        lead, hips=(0.02, 0.18, 0.88), hip_turn=(-100, 0, 0), chest_turn=(-92, -6, 0), head_turn=(-78, -8, 0),
        lhand=(0.16, -0.18, 1.68), rhand=(0.10, -0.28, 1.66), lelbow=(0.6, 0.2, -0.6), relbow=(-0.6, -0.2, -0.6), lpalm=(0, -1, 0), rpalm=(0, -1, 0),
        lfoot=(0.26, 0.16, 0), rfoot=(-0.18, 0.20, 0), lstep=(-60, 10), rstep=(-110, 4), lknee=(0.7, -0.8, 0.1), rknee=(-0.5, -0.9, 0.1),
    )
    over = pose(
        lifted, hips=(-0.04, 0.20, 0.84), hip_turn=(-134, -2, 0), chest_turn=(-142, -4, 0), head_turn=(-132, 0, 0),
        lhand=(-0.38, -0.18, 1.56), rhand=(-0.42, -0.10, 1.50), lelbow=(-0.2, -0.6, -0.8), relbow=(-0.2, 0.7, -0.6), rfoot=(-0.30, 0.18, 0), rstep=(-140, 0), lstep=(-90, 14),
    )
    cast = pose(
        over, hips=(-0.10, 0.12, 0.74), hip_turn=(-146, -10, 0), chest_turn=(-160, -24, 0), head_turn=(-158, -20, 0),
        lhand=(-0.66, -0.10, 0.96), rhand=(-0.10, 0.40, 1.42), lpalm=(-0.3, 0, -1), rpalm=(-0.4, 0.6, 0.6), relbow=(0.4, 0.8, -0.4),
        lfoot=(0.28, 0.10, 0), rfoot=(-0.36, 0.10, 0), rstep=(-168, 0), lstep=(-112, 22), open=(1, 1),
    )
    hush = pose(
        cast, hips=(-0.08, 0.06, 0.70), chest_turn=(-154, -20, 0), lhand=(-0.56, -0.04, 0.86), rhand=(0.18, 0.40, 1.46),
    )
    straighten = between_poses(hush, end, 0.65)
    return [(0, grip), (PULL, lead), (16, lifted), (24, over), (32, cast), (LAND, hush), (47, shifted(hush, hips=(0, 0, 0.02))), (54, straighten), (THROWN, end)]


def thrown_pinwheel(g):
    """Bileğinden çevrilen: parmak ucuna kalkar, kolları ve bacakları açık halde pervane gibi döner."""
    at = lambda p, frame, **grips: carried(p, frame, PINWHEEL["lift"], PINWHEEL["to"], **grips)
    drawn = pose(tugged(g), hips=(0.10, -0.06, 0.90), lhand=(0.20, 0.36, 1.20))
    tiptoe = pose(
        drawn, hips=(0.16, -0.16, 0.99), hip_turn=(-34, 14, 0), chest_turn=(-30, 26, 0), head_turn=(-20, 10, 0), flip=(12,),
        lfoot=(0.10, 0.00, 0.10), rfoot=(-0.24, -0.26, 0.14), lstep=(-14, 46), rstep=(-34, 54), lhand=(0.10, 0.44, 1.30), open=(1, 0.8),
    )
    spread = dict(
        hip_turn=(-20, 0, 0), chest_turn=(-20, 6, 0), head_turn=(-16, 14, 0), lelbow=(-0.2, 0.8, 0), lpalm=(0.4, 0, -1), open=(1, 0.8),
        lknee=(1, 0.2, 0.2), rknee=(1, -0.3, 0.2), lstep=(-6, 34), rstep=(-24, 40),
    )
    legs = lambda h, front, back: dict(lfoot=(front, 0.02 - 0.12, h - 0.80), rfoot=(back, -0.44, h - 0.76))
    rolling = pose(tiptoe, **spread, hips=(0.06, -0.26, 1.34), flip=(84,), lhand=(0.24, 0.34, 1.78), **legs(1.34, 0.34, -0.42))
    upside = pose(tiptoe, **spread, hips=(0.02, -0.28, 1.46), flip=(168,), lhand=(0.20, 0.36, 1.90), **legs(1.46, 0.44, -0.40))
    falling = pose(tiptoe, **spread, hips=(0.00, -0.18, 1.08), flip=(246,), lhand=(0.10, 0.44, 1.52), **legs(1.08, 0.42, -0.10))
    return [(0, caught(g)), (PULL, drawn), (16, at(tiptoe, 16, rhand=(0.14, -0.26, 1.62))), (22, at(rolling, 22, rhand=(-0.26, -0.18, 1.52))),
            (27, at(upside, 27, rhand=(-0.56, -0.14, 1.20))), (33, falling), (LAND, impact(g, 360))]


BREAKER = {"lift": 16, "turn": 28, "to": -1.5}


def throw_breaker(g):
    """Derya: yakasından tutup geriye yatar, ayağını karnına dayar; rakip bir dalganın üstündeymiş gibi arkasına aşar."""
    end = mirrored(pose(g))
    grip = pose(
        g, hips=(0.06, 0, 0.84), hip_turn=(-30, 6, 0), chest_turn=(-14, 8, 0), head_turn=(-8, 4, 0),
        lhand=(0.60, 0.13, 1.32), rhand=(0.60, -0.13, 1.32), lelbow=(0, 0.8, -0.6), relbow=(0, -0.8, -0.6), lpalm=(0.3, -1, 0), rpalm=(0.3, 1, 0), open=(0.25, 0.25), shrug=(8, 8),
    )
    sink = pose(
        grip, hips=(0.10, 0, 0.62), hip_turn=(-12, -14, 0), chest_turn=(-6, -8, 0), head_turn=(-4, 0, 0), lhand=(0.44, 0.14, 1.18), rhand=(0.44, -0.14, 1.18),
        lfoot=(0.36, 0.13, 0), lstep=(4, 0), rfoot=(0.30, -0.12, 0.34), rstep=(-6, -30), rknee=(0.6, -0.5, 1), lknee=(1, 0.5, 0.5),
    )
    sit = pose(
        sink, hips=(0.24, 0, 0.20), hip_turn=(-4, -46, 0), chest_turn=(-2, -34, 0), head_turn=(0, -8, 0), lhand=(0.32, 0.16, 1.02), rhand=(0.32, -0.16, 1.02),
        lfoot=(0.62, 0.16, 0), lstep=(6, -10), rfoot=(0.44, -0.06, 0.78), rstep=(0, -62), rknee=(-0.2, -0.6, 1), lknee=(0.3, 0.4, 1),
    )
    crest = pose(
        sit, hips=(0.34, 0, 0.16), hip_turn=(0, -88, 0), chest_turn=(0, -80, 0), head_turn=(0, -58, 0), lhand=(-0.08, 0.18, 0.80), rhand=(-0.08, -0.18, 0.80),
        rfoot=(0.20, -0.04, 1.00), rstep=(0, -96), lfoot=(0.64, 0.20, 0.10), rknee=(-1, -0.2, 0.2),
    )
    spill = pose(
        crest, hips=(0.38, 0, 0.19), hip_turn=(0, -100, 0), chest_turn=(0, -90, 0), head_turn=(0, -70, 0), lhand=(-0.36, 0.22, 0.62), rhand=(-0.36, -0.22, 0.62),
        rfoot=(-0.02, -0.04, 0.96), rstep=(0, -120), lfoot=(0.66, 0.20, 0.36), lstep=(4, -50), open=(0.8, 0.8),
    )
    settle = pose(
        spill, hips=(0.40, 0, 0.18), hip_turn=(-10, -60, 0), chest_turn=(-14, -46, 0), head_turn=(-30, -30, 0), lhand=(0.30, 0.40, 0.56), rhand=(0.02, -0.40, 0.12), relbow=(-0.6, -0.8, 0.2), rpalm=(0, 0, -1),
        rfoot=(0.82, -0.12, 0.10), rstep=(-10, -20), rknee=(0.4, -0.3, 1), lfoot=(0.84, 0.14, 0.04), lstep=(-10, -10), lknee=(0.4, 0.3, 1),
    )
    rock = pose(
        settle, hips=(0.36, 0, 0.30), hip_turn=(-44, -6, 0), chest_turn=(-50, 0, 0), head_turn=(-90, -4, 0), lhand=(0.60, 0.10, 0.66), rhand=(0.12, -0.34, 0.24),
        rfoot=(0.42, -0.24, 0), rstep=(-40, 10), rknee=(0.6, -0.8, 1), lfoot=(0.66, 0.14, 0), lstep=(-30, 0), lknee=(0.6, 0.2, 1),
    )
    gather = pose(
        rock, hips=(0.20, 0, 0.46), hip_turn=(-92, 4, 0), chest_turn=(-104, 0, 0), head_turn=(-150, 0, 0), lhand=(0.34, -0.20, 0.82), rhand=(-0.16, -0.24, 0.80), relbow=(-0.8, -0.6, 0),
        lfoot=(0.46, 0.12, 0), lstep=(-60, 10), rfoot=(-0.04, -0.16, 0), rstep=(-110, 0), lknee=(0.8, -0.8, 0.4), rknee=(-0.6, -1, 0.3),
    )
    surge = pose(shifted(end, hips=(0.05, 0, -0.16), hip_turn=(14, 2, 0), chest_turn=(16, -4, 0)), lhand=(0.10, -0.22, 1.00), rhand=(-0.34, -0.10, 0.96))
    return [(0, grip), (PULL, sink), (15, sit), (22, crest), (28, spill), (35, settle), (41, rock), (47, gather), (54, surge), (THROWN, end)]


def thrown_breaker(g):
    """Ayakla aşırılan: öne kapaklanır, atanın ayağının üstünde yükselir, takla atıp arkasına düşer."""
    at = lambda p, frame, f, u, **grips: carried(placed(p, frame, BREAKER, f, u), frame, BREAKER["lift"], BREAKER["to"], **grips)
    bent = pose(
        tugged(g), hips=(0.02, 0, 0.90), hip_turn=(-34, 34, 0), chest_turn=(-28, 50, 0), head_turn=(-16, 24, 0), lhand=(0.40, 0.24, 1.00), rhand=(0.38, -0.24, 1.00),
    )
    toppling = pose(
        bent, hips=(0.10, 0, 0.94), hip_turn=(-20, 30, 0), chest_turn=(-16, 40, 0), head_turn=(-10, 20, 0), flip=(22,),
        lfoot=(-0.10, 0.12, 0.18), rfoot=(-0.24, -0.14, 0.22), lstep=(-8, 50), rstep=(-24, 54), lhand=(0.44, 0.26, 1.16), rhand=(0.44, -0.26, 1.16), open=(1, 1),
    )
    riding = pose(
        toppling, hip_turn=(-10, 10, 0), chest_turn=(-8, 22, 0), head_turn=(-6, 0, 0), flip=(84,), hips=(0, 0, 1.30),
        lfoot=(-0.14, 0.16, 0.52), rfoot=(-0.30, -0.18, 0.56), lhand=(0.44, 0.40, 1.60), rhand=(0.40, -0.42, 1.58), lknee=(1, 0.3, 0), rknee=(1, -0.3, 0),
    )
    crossing = pose(
        riding, hip_turn=(-10, 0, 0), chest_turn=(-8, 8, 0), head_turn=(-8, 20, 0), flip=(158,), hips=(0, 0, 1.36), lfoot=(-0.02, 0.18, 0.58), rfoot=(-0.18, -0.20, 0.62),
        lhand=(0.40, 0.46, 1.70), rhand=(0.36, -0.48, 1.66),
    )
    falling = pose(
        crossing, hip_turn=(-14, -26, 0), chest_turn=(-12, -20, 0), head_turn=(-16, 8, 0), flip=(246,), hips=(0, 0, 0.94),
        lfoot=(0.10, 0.18, 0.20), rfoot=(0.22, -0.18, 0.26), lhand=(0.16, 0.60, 1.30), rhand=(0.10, -0.62, 1.28), lknee=(1, 0.2, 0.3), rknee=(1, -0.4, 0.4), lstep=(0, 20), rstep=(-28, 10),
    )
    return [(0, caught(g)), (PULL, bent), (16, at(toppling, 16, 0.52, 0.94)), (22, at(riding, 22, 0.20, 1.24)), (28, at(crossing, 28, -0.50, 1.44)), (34, at(falling, 34, -1.26, 0.98)), (LAND, impact(g, 360))]


BOULDER = {"lift": 16, "to": 1.5}


def throw_boulder(g):
    """Toprak: belinden ve göğsünden kavrar, başının üstüne kaldırır, bir an tutar ve önüne çarpar."""
    grip = pose(
        g, hips=(0.06, 0, 0.80), hip_turn=(-26, 14, 0), chest_turn=(-14, 22, 0), head_turn=(-8, 6, 0),
        lhand=(0.60, 0.16, 1.26), rhand=(0.58, -0.18, 1.10), lelbow=(0, 0.9, -0.5), relbow=(0, -0.9, -0.5), lpalm=(0.6, -0.8, 0), rpalm=(0.6, 0.8, 0), open=(0.5, 0.5), shrug=(6, 6),
    )
    squat = pose(
        grip, hips=(0.06, 0, 0.60), hip_turn=(-30, 22, 0), chest_turn=(-22, 34, 0), head_turn=(-10, 2, 0),
        lhand=(0.52, 0.18, 1.02), rhand=(0.48, -0.18, 0.76), lpalm=(0.3, -0.4, 1), rpalm=(0.3, 0.4, 1), lfoot=(0.32, 0.20, 0), rfoot=(-0.24, -0.22, 0),
    )
    heave = pose(
        squat, hips=(0.08, 0, 0.78), hip_turn=(-40, 4, 0), chest_turn=(-38, 4, 0), head_turn=(-14, -10, 0),
        lhand=(0.52, 0.12, 1.46), rhand=(0.30, -0.18, 1.30), lpalm=(0, 0, 1), rpalm=(0, 0, 1), lelbow=(0.3, 0.6, -1), relbow=(0, -0.7, -1),
    )
    aloft = pose(
        heave, hips=(0.02, 0, 0.90), hip_turn=(-58, -4, 0), chest_turn=(-66, -6, 0), head_turn=(-34, -18, 0),
        lhand=(0.34, 0.04, 2.00), rhand=(-0.22, -0.06, 1.98), lelbow=(0.7, 0.3, 0), relbow=(-0.8, -0.5, 0), shrug=(34, 34), open=(1, 1),
    )
    strain = shifted(aloft, hips=(-0.03, 0, -0.03), chest_turn=(0, -5, 0), lhand=(-0.04, 0, -0.03), rhand=(-0.04, 0, -0.03))
    hurl = pose(
        aloft, hips=(0.18, 0, 0.82), hip_turn=(-30, 20, 0), chest_turn=(-20, 36, 0), head_turn=(-10, 14, 0),
        lhand=(0.92, 0.12, 1.36), rhand=(0.80, -0.14, 1.36), lelbow=(0.2, 0.9, 0), relbow=(0.2, -0.9, 0), lpalm=(0.6, 0, -1), rpalm=(0.6, 0, -1), lfoot=(0.52, 0.18, 0), rstep=(-40, 26),
    )
    slam = pose(
        hurl, hips=(0.24, 0, 0.62), hip_turn=(-26, 40, 0), chest_turn=(-14, 74, 0), head_turn=(-8, 46, 0), lhand=(1.02, 0.16, 0.42), rhand=(0.94, -0.18, 0.40), rstep=(-40, 38), lknee=(1, 0.2, 0.2),
    )
    settle = shifted(slam, hips=(0, 0, -0.04), chest_turn=(0, 6, 0), head_turn=(0, 6, 0), lhand=(-0.04, 0, -0.04), rhand=(-0.04, 0, -0.04))
    straighten = pose(shifted(g, hips=(0.08, 0, -0.04), hip_turn=(2, 12, 0), chest_turn=(4, 22, 0)), lhand=(0.46, 0.24, 0.98), rhand=(0.34, -0.28, 0.96), lfoot=(0.36, 0.16, 0.02))
    return [(0, grip), (PULL, squat), (16, heave), (23, aloft), (30, strain), (35, hurl), (LAND, slam), (45, settle), (53, straighten), (THROWN, pose(g))]


def thrown_boulder(g):
    """Başın üstüne kaldırılan: sırtüstü havada çırpınır, düz iner."""
    at = lambda p, frame, f, u: placed(p, frame, BOULDER, f, u)
    lying = lying_down(g)
    hoisted = pose(
        tugged(g), hips=(0.06, 0, 1.00), hip_turn=(-40, -14, 0), chest_turn=(-38, -20, 0), head_turn=(-24, 6, 0), lhand=(0.34, 0.34, 1.40), rhand=(0.28, -0.40, 1.36),
        lfoot=(0.30, 0.12, 0.20), rfoot=(0.04, -0.14, 0.16), lstep=(-14, 10), rstep=(-34, 30), open=(1, 1),
    )
    tipped = pose(
        hoisted, hips=(0, 0, 1.50), hip_turn=(-26, -58, 0), chest_turn=(-24, -62, 0), head_turn=(-22, -30, 0), lhand=(-0.24, 0.50, 1.96), rhand=(-0.20, -0.52, 1.90),
        lfoot=(0.62, 0.14, 1.16), rfoot=(0.40, -0.18, 0.86), lstep=(-4, -40), rstep=(-24, -20), lknee=(0.4, 0.1, 1), rknee=(0.4, -0.4, 1),
    )
    flat = pose(
        lying, lhand=(-0.40, 0.44, 0.46), rhand=(-0.50, -0.46, 0.40), lelbow=(-0.3, 0.9, -0.3), relbow=(-0.3, -0.9, -0.3), head_turn=(-20, -66, 0),
        lfoot=(0.44, 0.16, 0.30), rfoot=(0.60, -0.20, -0.12), lstep=(0, -60), rstep=(-20, -50), open=(1, 1),
    )
    kicking = pose(flat, lfoot=(0.62, 0.14, 0.00), rfoot=(0.40, -0.20, 0.34), lhand=(-0.52, 0.46, 0.38), rhand=(-0.34, -0.46, 0.48))
    dropping = shifted(impact(g), lfoot=(0, 0, 0.10), rfoot=(0, 0, 0.10), lhand=(0.10, 0, 0.22), rhand=(0.10, 0, 0.22))
    return [(0, caught(g)), (PULL, tugged(g)), (16, hoisted), (20, at(tipped, 20, 0.22, 1.62)), (24, at(flat, 24, -0.18, 2.10)), (30, at(kicking, 30, -0.20, 2.07)), (35, at(dropping, 35, 0.92, 1.44)), (LAND, impact(g))]


FLASH = {"lift": 16, "to": 1.5}


def throw_flash(g):
    """Şimşek: çekip bırakır, yere çöker ve bir tur dönerek ayaklarını biçer; rakip daha düşmeden ayağa kalkar."""
    grip = pose(
        g, hips=(0.06, 0, 0.87), hip_turn=(-34, 6, 0), chest_turn=(-20, 10, 0), head_turn=(-8, 4, 0),
        lhand=(0.60, 0.12, 1.34), rhand=(0.58, -0.13, 1.32), lelbow=(0, 0.8, -0.6), relbow=(0, -0.8, -0.6), lpalm=(0.3, -1, 0), rpalm=(0.3, 1, 0), open=(0.25, 0.25),
    )
    yank = pose(
        grip, hips=(-0.04, 0, 0.74), hip_turn=(-56, 2, 0), chest_turn=(-60, 6, 0), head_turn=(-14, 4, 0), lhand=(0.36, 0.14, 1.14), rhand=(0.30, -0.20, 1.12),
        lfoot=(0.14, 0.08, 0), lstep=(-30, 24), rfoot=(-0.26, -0.14, 0), rstep=(-60, 30),
    )
    low = dict(lknee=(1, 0.4, 0.5), open=(1, 1))
    coil = pose(
        yank, **low, hips=(-0.02, 0, 0.46), hip_turn=(-30, 16, 0), chest_turn=(-50, 24, 0), head_turn=(-10, 0, 0), lhand=(0.24, 0.34, 0.60), rhand=(-0.16, -0.40, 0.70),
        lfoot=(0.10, 0.10, 0), lstep=(0, 40), rfoot=(-0.34, -0.50, 0.02), rstep=(-40, 0), rknee=(0.4, -0.6, 1),
    )
    reap = pose(
        coil, hips=(0.00, 0, 0.40), hip_turn=(48, 10, 0), chest_turn=(20, 22, 0), head_turn=(8, 4, 0), lhand=(0.02, 0.44, 0.40), rhand=(0.20, -0.30, 0.66),
        lfoot=(0.06, 0.12, 0), lstep=(80, 44), rfoot=(0.84, -0.16, 0.05), rstep=(60, -10), rknee=(0, -0.4, 1), lknee=(0.5, 1, 0.5),
    )
    through = pose(
        reap, hips=(-0.02, 0, 0.42), hip_turn=(150, 6, 0), chest_turn=(116, 16, 0), head_turn=(90, 8, 0), lhand=(-0.34, 0.24, 0.44), rhand=(0.36, 0.20, 0.72),
        lfoot=(0.02, 0.06, 0), lstep=(180, 44), rfoot=(0.24, 0.66, 0.06), rstep=(150, -4), rknee=(0, 0.4, 1), lknee=(-1, 0.4, 0.5), lelbow=(-0.6, 0.6, -0.4), relbow=(0.6, -0.4, -0.6),
    )
    around = pose(
        through, hips=(-0.04, 0, 0.56), hip_turn=(250, 6, 0), chest_turn=(228, 12, 0), head_turn=(230, 4, 0), lhand=(0.02, -0.34, 0.90), rhand=(-0.20, 0.34, 0.92),
        lfoot=(0.08, 0.00, 0), lstep=(276, 30), rfoot=(-0.40, 0.20, 0.03), rstep=(240, 20), rknee=(-0.6, -0.6, 0.6), lknee=(0.2, -1, 0.3), lelbow=(0.4, -0.6, -0.6), relbow=(-0.4, 0.6, -0.6),
    )
    home = wound(g, 1)
    spring = pose(shifted(home, hips=(0, 0, 0.05), chest_turn=(4, -4, 0)), lhand=(0.34, 0.20, 1.20), rhand=(0.10, -0.26, 1.18), lfoot=(0.20, 0.08, 0.03), rfoot=(-0.18, -0.11, 0.05))
    glance = pose(home, hips=(-0.02, 0, 0.93), hip_turn=(306, 0, 0), chest_turn=(300, -4, 0), head_turn=(344, 14, 0), lhand=(0.24, 0.16, 1.02), rhand=(0.02, -0.24, 1.00), open=(0.4, 0.4))
    return [(0, grip), (PULL, yank), (12, coil), (16, reap), (21, through), (27, around), (33, spring), (40, glance), (50, glance), (THROWN, home)]


def thrown_flash(g):
    """Ayakları biçilen: olduğu yerde geriye doğru fırıl fırıl döner, sırtüstü düşer."""
    at = lambda p, frame, f, u: placed(p, frame, FLASH, f, u)
    swept = pose(
        tugged(g), hips=(0.04, 0, 0.92), hip_turn=(-40, -10, 0), chest_turn=(-38, -8, 0), head_turn=(-24, 18, 0), lhand=(0.40, 0.40, 1.36), rhand=(0.24, -0.46, 1.36),
        lfoot=(0.34, 0.22, 0.14), rfoot=(0.20, -0.02, 0.10), lstep=(0, -10), rstep=(-20, -10), open=(1, 1), lknee=(0.7, 0.2, 0.7), rknee=(0.7, -0.2, 0.7),
    )
    tucked = dict(
        hip_turn=(-30, 6, 0), chest_turn=(-28, 22, 0), head_turn=(-20, 16, 0), lelbow=(-0.2, 0.9, 0), relbow=(-0.2, -0.9, 0), lknee=(1, 0.3, 0.4), rknee=(1, -0.3, 0.4), lstep=(-6, 10), rstep=(-24, 14),
    )
    limbs = lambda h: dict(hips=(0, 0, h), lhand=(0.16, 0.56, h + 0.40), rhand=(0.10, -0.58, h + 0.36), lfoot=(0.28, 0.16, h - 0.62), rfoot=(0.10, -0.18, h - 0.68))
    spun = lambda h, flip: pose(swept, **tucked, **limbs(h), flip=(flip,))
    return [(0, caught(g)), (PULL, tugged(g)), (16, swept), (21, at(spun(1.2, -100), 21, 0.98, 1.20)), (26, at(spun(1.2, -204), 26, 1.14, 1.36)), (31, at(spun(1.2, -292), 31, 1.34, 1.22)),
            (36, at(shifted(spun(1.2, -346), hip_turn=(0, -50, 0), chest_turn=(0, -60, 0), head_turn=(0, -50, 0)), 36, 1.52, 0.74)), (LAND, impact(g, -360))]


GLIDE = {"lift": 16, "to": 1.5}


def throw_glide(g):
    """Ayaz: bir eli arkasındadır. Yakasından tek eliyle tutar, buzda kayar gibi bacağını arkaya savurup rakibin ayağını alır."""
    grip = pose(
        g, hips=(0.04, 0, 0.91), hip_turn=(-50, 2, 0), chest_turn=(-44, 4, 0), head_turn=(-14, 0, 0),
        lhand=(0.60, 0.02, 1.36), lelbow=(0, 0.7, -0.7), lpalm=(0.3, -1, 0), open=(0.2, 0.5),
    )
    draw = pose(grip, hips=(0.02, 0, 0.93), chest_turn=(-50, -2, 0), head_turn=(-14, -8, 0), lhand=(0.44, 0.04, 1.40), lfoot=(0.26, 0.10, 0))
    step = pose(
        draw, hips=(0.16, 0.02, 0.88), hip_turn=(-30, 6, 0), chest_turn=(-34, 8, 0), head_turn=(-10, 2, 0), lhand=(0.52, 0.04, 1.44),
        lfoot=(0.30, 0.12, 0), rfoot=(0.62, -0.24, 0.10), rstep=(-10, -16), rknee=(0.8, -0.3, 0.6),
    )
    reap = pose(
        step, hips=(0.24, 0.02, 0.89), hip_turn=(-28, 30, 0), chest_turn=(-34, 34, 0), head_turn=(-8, 10, 0), lhand=(0.90, 0.02, 1.24), rhand=(0.18, -0.05, 1.10),
        rfoot=(0.24, -0.20, 0.42), rstep=(-16, 50), rknee=(0.8, -0.3, 0), lknee=(1, 0.1, 0.1),
    )
    arabesque = pose(
        reap, hips=(0.20, 0.02, 0.89), hip_turn=(-34, 54, 0), chest_turn=(-40, 46, 0), head_turn=(-10, 16, 0), lhand=(1.10, 0.05, 1.04), lpalm=(0.4, 0, -1), open=(0.9, 0.5), rhand=(0.20, -0.05, 1.14), relbow=(-0.6, -0.9, 0.4),
        rfoot=(-0.68, -0.14, 1.08), rstep=(-24, 120), rknee=(0.5, -0.3, -1),
    )
    held = shifted(arabesque, hips=(0.01, 0, 0), hip_turn=(0, 4, 0), chest_turn=(0, 3, 0), lhand=(-0.02, 0, -0.06), rfoot=(0, 0, 0.04))
    lower = pose(
        reap, hips=(0.14, 0, 0.90), hip_turn=(-46, 14, 0), chest_turn=(-46, 14, 0), head_turn=(-14, 14, 0), lhand=(0.62, 0.10, 1.06), lpalm=(0.4, 0, -1), open=(1, 0.5), rhand=(-0.02, -0.05, 1.06),
        rfoot=(-0.20, -0.12, 0.26), rstep=(-40, 60), rknee=(0.8, -0.4, 0),
    )
    flick = pose(g, hips=(0.03, 0, 0.93), lhand=(0.42, 0.16, 1.10), lpalm=(0, 0, -1), head_turn=(-16, 10, 0), rfoot=(-0.18, -0.09, 0.04))
    return [(0, grip), (PULL, draw), (14, step), (20, reap), (28, arabesque), (36, held), (44, lower), (52, flick), (THROWN, pose(g))]


def thrown_glide(g):
    """Ayağı alınan: ayakları yukarı kalkar, havada boylu boyunca yatar, sırtüstü düşer."""
    at = lambda p, frame, f, u: placed(p, frame, GLIDE, f, u)
    stretched = pose(
        tugged(g), hips=(0.04, 0, 0.93), hip_turn=(-44, 2, 0), chest_turn=(-42, 0, 0), head_turn=(-26, -10, 0), lhand=(0.24, 0.24, 1.38), rhand=(0.24, -0.20, 1.38), lpalm=(0.4, 0, -1), rpalm=(0.4, 0, -1),
    )
    tipping = pose(
        stretched, hips=(0.02, 0, 0.94), hip_turn=(-38, -20, 0), chest_turn=(-36, -26, 0), head_turn=(-24, 0, 0), lhand=(0.14, 0.40, 1.44), rhand=(0.18, -0.34, 1.44),
        lfoot=(0.40, 0.12, 0.18), rfoot=(0.02, -0.14, 0.03), lstep=(-10, -16), rstep=(-34, 24), lknee=(0.7, 0.1, 0.8), open=(1, 1),
    )
    level = pose(
        tipping, hips=(0, 0, 1.06), hip_turn=(-26, -74, 0), chest_turn=(-24, -70, 0), head_turn=(-22, -46, 0), lhand=(-0.10, 0.60, 1.44), rhand=(-0.06, -0.58, 1.42), lelbow=(-0.4, 0.8, -0.2), relbow=(-0.4, -0.8, -0.2),
        lfoot=(0.20, 0.12, 1.90), rfoot=(0.42, -0.18, 1.72), lstep=(-2, -84), rstep=(-24, -70), lknee=(0.3, 0.1, 1), rknee=(0.3, -0.4, 1),
    )
    sinking = pose(
        level, hips=(0, 0, 0.72), hip_turn=(-18, -86, 0), chest_turn=(-16, -84, 0), head_turn=(-24, -64, 0), lhand=(-0.30, 0.62, 0.98), rhand=(-0.26, -0.62, 0.96), lfoot=(0.42, 0.15, 1.40), rfoot=(0.66, -0.20, 1.12),
    )
    return [(0, caught(g)), (PULL, stretched), (16, tipping), (23, at(level, 23, 1.26, 1.06)), (32, at(sinking, 32, 1.54, 0.74)), (LAND, impact(g))]


def dash(g):
    """Öne atılma: arka ayağıyla iter, alçaktan süzülür."""
    push = pose(
        shifted(g, hips=(0.06, 0, -0.10), hip_turn=(6, 10, 0), chest_turn=(6, 14, 0)), lfoot=(0.42, 0.09, 0.05), lstep=(-12, -14),
        rfoot=(-0.34, -0.13, 0), rstep=(-40, 44), rknee=(1, -0.4, 0),
    )
    glide = pose(shifted(push, hips=(0.03, 0, 0.0)), lfoot=(0.40, 0.09, 0), lstep=(-14, 0), rfoot=(-0.30, -0.13, 0.05), rstep=(-40, 52))
    gather = pose(shifted(g, hips=(0.03, 0, -0.05), chest_turn=(2, 6, 0)), rfoot=(-0.20, -0.13, 0.03), rstep=(-50, 24))
    return [(0, g), (3, push), (8, glide), (13, gather), (16, g)]


def back_dash(g):
    """Geriye atılma: ön ayağıyla iter, gövdesini rakibin elinden kaçırır."""
    push = pose(
        shifted(g, hips=(-0.07, 0, -0.08), hip_turn=(-4, -6, 0), chest_turn=(-6, -12, 0)), lfoot=(0.34, 0.09, 0), lstep=(-14, 30),
        rfoot=(-0.40, -0.13, 0.05), rstep=(-56, -4),
    )
    glide = pose(shifted(push, hips=(-0.02, 0, 0.01)), lfoot=(0.28, 0.09, 0.06), lstep=(-14, 14), rfoot=(-0.38, -0.13, 0), rstep=(-56, 6))
    gather = pose(shifted(g, hips=(-0.03, 0, -0.05), chest_turn=(0, 2, 0)), lfoot=(0.24, 0.09, 0.02), rfoot=(-0.28, -0.13, 0))
    return [(0, g), (3, push), (9, glide), (14, gather), (18, g)]


def hit_head(g):
    """Başa darbe: baş ve göğüs geriye savrulur."""
    snap = pose(
        g, hips=(-0.09, 0, 0.885), hip_turn=(-56, -6, 0), chest_turn=(-66, -20, 6), head_turn=(-46, -30, 6),
        lhand=(0.30, 0.20, 1.16), rhand=(0.00, -0.38, 1.10), relbow=(-0.8, -0.6, -0.3), lelbow=(0.2, 0.8, -0.6),
        rstep=(-55, 4), open=(0.6, 0.6),
    )
    bend = pose(shifted(g, hips=(-0.05, 0, -0.03), chest_turn=(-8, 6, 0), head_turn=(-8, 8, 0)),
                lhand=(0.33, 0.14, 1.20), rhand=(0.12, -0.24, 1.18))
    return [(0, g), (3, snap), (7, shifted(snap, chest_turn=(3, 5, 0), head_turn=(6, 8, 0))), (15, bend), (24, g)]


def hit_body(g):
    """Karna darbe: iki büklüm olur, elleri karnına gider."""
    snap = pose(
        g, hips=(-0.17, 0, 0.835), hip_turn=(-50, 26, 0), chest_turn=(-44, 52, 0), head_turn=(-20, 40, 0),
        lhand=(0.22, 0.10, 0.98), rhand=(0.16, -0.10, 0.94), lelbow=(-0.2, 0.9, -0.3), relbow=(-0.5, -0.8, -0.2),
        lpalm=(-1, 0, 0), rpalm=(-1, 0, 0), rstep=(-52, 24), shrug=(14, 14), open=(0.8, 0.8),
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
        lhand=(0.38, 0.36, 0.98), rhand=(0.04, -0.48, 0.98), lelbow=(0.1, 0.9, -0.4), relbow=(-0.4, -0.7, -0.6), open=(0.8, 0.8),
    )
    sink = shifted(snap, hips=(0.01, -0.01, -0.05), chest_turn=(0, 6, 2), lfoot=(0.03, 0, -0.06), rhand=(0, 0, -0.03))
    step = pose(shifted(g, hips=(-0.02, -0.02, -0.07), hip_turn=(0, 8, -4), chest_turn=(-4, 12, 3)),
                lfoot=(0.18, 0.12, 0.03), lstep=(-18, 16), lhand=(0.38, 0.20, 1.18), rhand=(0.10, -0.26, 1.20))
    return [(0, g), (3, snap), (8, sink), (16, step), (24, g)]


def block_hit(guard):
    guard = pose(guard)
    jolt = shifted(guard, hips=(-0.055, 0, -0.02), chest_turn=(-6, -7, 0), head_turn=(0, 6, 0),
                   lhand=(-0.07, 0, -0.02), rhand=(-0.07, 0, -0.02))
    return [(0, guard), (2, jolt), (6, shifted(jolt, hips=(0.01, 0, 0))), (14, guard)]


def lying_down(g):
    """Sırtüstü, bir dizi bükük."""
    return pose(
        g, hips=(-0.20, 0, 0.135), hip_turn=(-14, -86, 0), chest_turn=(-12, -88, 0), head_turn=(-26, -84, 0),
        lhand=(-0.48, 0.52, 0.09), rhand=(-0.42, -0.58, 0.09), lelbow=(-0.2, 0.9, 0.1), relbow=(-0.3, -0.9, 0.1),
        lpalm=(0, 0, 1), rpalm=(0, 0, 1),
        lfoot=(0.36, 0.17, 0.00), rfoot=(0.71, -0.20, 0.17), lstep=(8, 0), rstep=(-34, -66),
        lknee=(0.35, 0.1, 1), rknee=(0.1, -0.5, 1), shrug=(0, 0), open=(0.7, 0.7),
    )


def knockdown(g):
    snap = hit_head(g)[1][1]
    airborne = pose(
        g, hips=(-0.24, 0, 0.66), hip_turn=(-40, -42, 0), chest_turn=(-40, -58, 0), head_turn=(-30, -44, 0),
        lhand=(0.10, 0.42, 1.10), rhand=(0.02, -0.52, 1.02), lelbow=(-0.4, 0.8, -0.4), relbow=(-0.4, -0.8, -0.4),
        lfoot=(0.40, 0.10, 0.16), rfoot=(0.30, -0.14, 0.04), lstep=(-10, -34), rstep=(-30, -24),
        lknee=(0.6, 0.1, 0.8), rknee=(0.6, -0.3, 0.8), shrug=(0, 0), open=(1, 1),
    )
    lying = lying_down(g)
    impact = shifted(lying, hips=(0, 0, 0.02), lfoot=(0.10, 0, 0.18), rfoot=(-0.04, 0, 0.16), head_turn=(0, 14, 0),
                     lhand=(0.1, 0, 0.12), rhand=(0.1, 0, 0.12), lstep=(0, -30))
    bounce = shifted(lying, hips=(-0.01, 0, 0.055), chest_turn=(0, 7, 0), lfoot=(0.04, 0, 0.05), head_turn=(0, 10, 0))
    return [(0, g), (4, snap), (13, airborne), (22, impact), (28, bounce), (35, lying), (45, lying)]


def dizzy(g):
    """Maçı kaybetti ama düşmedi: darbeyle savrulur, sonra kolları sarkık, gövdesi daireler çizerek sallanır."""
    snap = hit_head(g)[1][1]
    slump = pose(
        g, hips=(-0.02, 0, 0.83), hip_turn=(-50, 10, 0), chest_turn=(-50, 22, 0), head_turn=(-36, 26, 0),
        lhand=(0.24, 0.26, 0.80), rhand=(0.06, -0.38, 0.78), lelbow=(-0.3, 0.7, -0.3), relbow=(-0.7, -0.5, -0.3),
        lpalm=(-1, -0.4, 0), rpalm=(-0.4, 1, 0), lfoot=(0.24, 0.13, 0), rfoot=(-0.22, -0.15, 0), open=(0.55, 0.55), shrug=(-6, -6),
    )

    def reel(t):
        """Gövde ayakların üstünde döner; baş geriden gelir, dizler çözülüp toparlanır."""
        s, c, late_s, late_c = np.sin(t), np.cos(t), np.sin(t - 0.9), np.cos(t - 0.9)
        return dict(hips=(0.09 * c, 0.07 * s, -0.03 - 0.03 * np.cos(2 * t)), hip_turn=(5 * s, 5 * c, 4 * s),
                    chest_turn=(9 * s, 16 * c, 16 * s), head_turn=(14 * late_s, 20 * late_c, 24 * late_s),
                    lhand=(0.12 * late_c, 0.09 * late_s, 0.03 * late_c), rhand=(0.12 * late_c, 0.09 * late_s, -0.03 * late_c))

    turning = swaying(slump, 100, reel)
    return [(0, g), (3, snap), (9, shifted(snap, hips=(-0.02, 0, -0.03), chest_turn=(4, 8, 0), head_turn=(6, 14, 0)))] + [
        (28 + at, p) for at, p in turning]


def float_up(g):
    """Sıcak hava kaldırır: parmak ucunda yükselir, çırpınır, balon gibi sırtüstü asılı kalır."""
    startle = pose(
        g, hips=(0.0, 0, 0.93), hip_turn=(-54, -4, 0), chest_turn=(-56, -8, 0), head_turn=(-34, 26, 0),
        lhand=(0.24, 0.52, 1.30), rhand=(-0.16, -0.60, 1.30), lelbow=(-0.3, 0.6, -0.8), relbow=(-0.6, -0.5, -0.8), lpalm=(0, 0, -1), rpalm=(0, 0, -1),
        lfoot=(0.16, 0.10, 0.05), rfoot=(-0.16, -0.12, 0.05), lstep=(-16, 52), rstep=(-46, 54), shrug=(14, 14), open=(1, 1),
    )
    flap = lambda up, step: shifted(
        startle, hips=(-0.02, 0, 0.01), hip_turn=(4, -6, 5 * step), chest_turn=(4, -4, 6 * step), head_turn=(0, 6, 0), lhand=(0.05, 0.04, 0.30 * up), rhand=(-0.05, -0.04, 0.30 * up),
        lfoot=(0.17 * step + 0.06, 0, 0.10 + 0.05 * step), rfoot=(-0.17 * step + 0.10, 0, 0.10 - 0.05 * step))
    tip = pose(
        g, hips=(0.0, 0, 0.76), hip_turn=(-46, -38, 0), chest_turn=(-48, -46, 0), head_turn=(-34, -8, 0),
        lhand=(-0.10, 0.66, 1.24), rhand=(-0.34, -0.66, 1.14), lelbow=(-0.5, 0.5, -0.8), relbow=(-0.6, -0.5, -0.8), lpalm=(0.3, 0, -1), rpalm=(0.3, 0, -1),
        lfoot=(0.60, 0.18, 0.34), rfoot=(0.46, -0.20, 0.16), lstep=(-24, -20), rstep=(-50, -8), lknee=(0.5, 0.2, 1), rknee=(0.4, -0.5, 1), open=(1, 1), shrug=(10, 10),
    )
    # Göbeği yukarıda; kolları ve bacakları iki yanında gevşekçe sallanır.
    balloon = pose(
        g, hips=(0.02, 0, 0.62), hip_turn=(-38, -80, 0), chest_turn=(-38, -76, 0), head_turn=(-34, -52, 0),
        lhand=(-0.36, 0.72, 0.62), rhand=(-0.48, -0.70, 0.56), lelbow=(-0.5, 0.5, -0.7), relbow=(-0.6, -0.5, -0.7), lpalm=(0, 0, 1), rpalm=(0, 0, 1),
        lfoot=(0.76, 0.34, 0.52), rfoot=(0.66, -0.40, 0.36), lstep=(10, -46), rstep=(-52, -40), lknee=(0.4, 0.3, 1), rknee=(0.3, -0.4, 1), open=(0.9, 0.9), shrug=(6, 6),
    )

    def bob(t):
        s, c, d = np.sin(t), np.cos(t), np.sin(2 * t)
        return dict(hip_turn=(0, 5 * s, 7 * c), chest_turn=(0, 5 * s, 9 * c), head_turn=(0, 9 * s, 8 * c), hips=(0, 0, 0.012 * s),
                    lhand=(0.04 * c, 0, 0.13 * s), rhand=(0.04 * s, 0, -0.13 * s), lfoot=(-0.07 * d, 0, 0.11 * c), rfoot=(0.07 * d, 0, -0.11 * c))

    return [(0, startle), (9, flap(1, 1)), (18, flap(-0.2, -1)), (27, flap(1, 1)), (36, flap(0, -0.4)), (52, tip)] + [
        (72 + at, p) for at, p in swaying(balloon, 84, bob)]


def whirled(g):
    """Topaç: rüzgârda parmak ucunda döner; kolları iki yana savrulur. Dönmeyi oyun yapar."""
    top = pose(
        g, hips=(0.0, 0, 1.0), hip_turn=(0, -3, 0), chest_turn=(0, -5, 0), head_turn=(8, -12, 6),
        lhand=(-0.04, 0.74, 1.46), rhand=(0.04, -0.74, 1.34), lelbow=(-0.6, 0, -0.8), relbow=(0.6, 0, -0.8), lpalm=(0, 0, -1), rpalm=(0, 0, -1),
        lfoot=(0.05, 0.05, 0.03), rfoot=(-0.05, -0.06, 0.02), lstep=(-6, 52), rstep=(-14, 48), lknee=(1, 0, 0), rknee=(1, -0.2, 0), open=(1, 1), shrug=(12, 12),
    )
    lurch = lambda t: dict(hips=(0.03 * np.cos(t), 0.03 * np.sin(t), 0), hip_turn=(0, 3 * np.cos(t), 3 * np.sin(t)), chest_turn=(0, 7 * np.cos(t), 7 * np.sin(t)),
                           head_turn=(0, 10 * np.cos(t - 0.6), 10 * np.sin(t - 0.6)), lhand=(0, 0, 0.10 * np.sin(t)), rhand=(0, 0, -0.10 * np.sin(t)))
    return swaying(top, 32, lurch)


def staggering(g):
    """Topaç durdu: başı döner, öne düşecek gibi adımlar atar, geri sendeler, ayakları dolanır."""
    base = pose(
        g, hips=(0, 0, 0.86), hip_turn=(-28, 6, 0), chest_turn=(-26, 10, 0), head_turn=(-20, 12, 0), open=(0.9, 0.9), shrug=(6, 6),
        lhand=(0.30, 0.58, 1.10), rhand=(0.12, -0.62, 1.06), lelbow=(-0.3, 0.6, -0.8), relbow=(-0.5, -0.5, -0.8), lpalm=(0.2, 0, -1), rpalm=(0.2, 0, -1),
        lfoot=(0.12, 0.10, 0), rfoot=(-0.12, -0.10, 0), rstep=(-34, 10),
    )
    forward = pose(shifted(base, hips=(0.04, 0.02, -0.05), hip_turn=(6, 10, 6), chest_turn=(12, 20, 14), head_turn=(10, 24, 22), lhand=(0.16, 0.02, 0.10), rhand=(-0.10, 0, -0.16)),
                   lfoot=(0.24, 0.13, 0), rfoot=(-0.26, -0.10, 0), rstep=(-34, 34))
    pass_by = pose(shifted(base, hips=(0.0, -0.05, -0.02), chest_turn=(-6, 2, -14), head_turn=(-6, 6, -20), lhand=(0, 0, 0.18), rhand=(0, 0, 0.10)),
                   lfoot=(0.16, 0.10, 0), rfoot=(-0.08, -0.16, 0.12), rstep=(-34, 30))
    back = pose(shifted(base, hips=(-0.05, -0.03, -0.04), hip_turn=(-6, -8, -4), chest_turn=(-14, -20, -10), head_turn=(-14, -22, -18), lhand=(-0.04, 0.02, 0.34), rhand=(0.06, 0, 0.22)),
                lfoot=(0.30, 0.10, 0), rfoot=(-0.26, -0.14, 0), lstep=(-14, -14))
    crossed = pose(shifted(base, hips=(-0.03, 0.03, -0.02), chest_turn=(8, -8, 10), head_turn=(10, -16, 24), lhand=(0.02, 0, 0.26), rhand=(-0.08, 0, 0.30)),
                   lfoot=(0.06, -0.10, 0.02), rfoot=(-0.10, 0.02, 0), lstep=(-30, 10), rstep=(-10, 20))
    return [(0, base), (8, shifted(forward, hips=(-0.02, 0, 0.03), lfoot=(-0.08, 0, 0.09))), (16, forward), (24, pass_by), (33, back), (42, crossed),
            (52, shifted(crossed, hips=(-0.08, 0, -0.03), hip_turn=(0, -10, 0), chest_turn=(0, -16, 6)))]


def swept(g):
    """Gelgit: dalga ayaklarını yerden keser, sırtında götürür; su çekilirken alçalıp yere bırakılır."""
    struck = pose(
        g, hips=(-0.14, 0, 0.92), hip_turn=(-40, -20, 0), chest_turn=(-44, 6, 0), head_turn=(-30, 26, 0), open=(1, 1), shrug=(12, 12),
        lhand=(0.48, 0.44, 1.32), rhand=(0.34, -0.56, 1.26), lelbow=(-0.2, 0.7, -0.6), relbow=(-0.4, -0.7, -0.6), lpalm=(0.6, 0, -1), rpalm=(0.6, 0, -1),
        lfoot=(0.42, 0.14, 0.30), rfoot=(0.26, -0.16, 0.20), lstep=(-14, -10), rstep=(-40, 0), lknee=(0.7, 0.2, 0.8), rknee=(0.6, -0.4, 0.8),
    )
    ride = pose(
        g, hips=(-0.04, 0, 0.80), hip_turn=(-36, -68, 0), chest_turn=(-38, -56, 0), head_turn=(-34, -26, 0), open=(1, 1), shrug=(14, 14),
        lhand=(-0.24, 0.66, 1.36), rhand=(-0.38, -0.68, 1.28), lelbow=(-0.5, 0.5, -0.6), relbow=(-0.6, -0.5, -0.6), lpalm=(0.2, 0, 1), rpalm=(0.2, 0, 1),
        lfoot=(0.66, 0.26, 0.96), rfoot=(0.60, -0.30, 0.74), lstep=(0, -40), rstep=(-44, -36), lknee=(0.4, 0.3, 1), rknee=(0.3, -0.4, 1),
    )
    flail = lambda way, down=0.0: shifted(
        ride, hips=(0, 0, 0.05 * way - down), hip_turn=(4 * way, 4 * way, 8 * way), chest_turn=(5 * way, 6 * way, 10 * way), head_turn=(8 * way, 8 * way, 8 * way),
        lhand=(0.14 * way, 0, 0.20 * way - down), rhand=(-0.14 * way, 0, -0.20 * way - down), lfoot=(-0.10 * way, 0, 0.16 * way - down), rfoot=(0.10 * way, 0, -0.16 * way - down))
    # Çekilen sığ suyun üstünde: ayakları Derya'ya dönük.
    shallow = pose(
        ride, hips=(-0.14, 0, 0.26), hip_turn=(-20, -82, 0), chest_turn=(-20, -78, 0), head_turn=(-28, -58, 0),
        lhand=(-0.52, 0.62, 0.36), rhand=(-0.50, -0.64, 0.30), lelbow=(-0.3, 0.8, -0.2), relbow=(-0.4, -0.8, -0.2), lpalm=(0, 0, 1), rpalm=(0, 0, 1),
        lfoot=(0.44, 0.24, 0.24), rfoot=(0.62, -0.26, 0.20), lstep=(8, -30), rstep=(-38, -54), lknee=(0.3, 0.2, 1), rknee=(0.2, -0.4, 1), shrug=(4, 4), open=(0.8, 0.8),
    )
    drift = lambda way: shifted(shallow, hips=(0, 0, 0.02 * way), hip_turn=(3 * way, 2 * way, 5 * way), chest_turn=(3 * way, 3 * way, 6 * way), head_turn=(0, 5 * way, 9 * way),
                                lhand=(0.05 * way, 0, 0.09 * way), rhand=(-0.05 * way, 0, -0.06 * way), lfoot=(0, 0, 0.05 * way), rfoot=(0, 0, -0.05 * way))
    return [(0, struck), (9, flail(1)), (19, flail(-1)), (29, flail(1, 0.05)), (39, flail(-0.8, 0.12)), (52, flail(0.5, 0.30)), (66, drift(-1)), (80, drift(1)),
            (94, drift(-1)), (108, drift(0.6)), (118, shallow)]


# Bahçıvan'da rakibin gömüldüğü derinlik; `config.ts` içindeki `depth` ile aynıdır (metre, 1.8 boyunda).
SUNK = 0.9


def planted(g):
    """Bahçıvan: beline kadar gömülür, kollarıyla yere dayanıp çıkmaya çalışır, pes edip başındaki çiçeğe bakar."""
    startle = pose(
        g, hips=(0, 0, 0.90), hip_turn=(-40, 0, 0), chest_turn=(-44, 12, 0), head_turn=(-30, 36, 0), open=(1, 1), shrug=(18, 18),
        lhand=(0.28, 0.56, 1.42), rhand=(0.04, -0.62, 1.40), lelbow=(-0.3, 0.6, -0.8), relbow=(-0.6, -0.5, -0.8), lpalm=(0.2, 0, -1), rpalm=(0.2, 0, -1),
        lfoot=(0.08, 0.10, 0), rfoot=(-0.08, -0.10, 0),
    )
    # Elleri yerin üstünde durur.
    rest = pose(
        startle, hips=(0, 0, 0.88), hip_turn=(-40, 4, 0), chest_turn=(-42, 16, 0), head_turn=(-34, 10, 0), shrug=(16, 16),
        lhand=(0.36, 0.42, SUNK + 0.06), rhand=(0.24, -0.50, SUNK + 0.06), lelbow=(-0.5, 0.9, 0.3), relbow=(-0.8, -0.8, 0.3), lpalm=(0, 0, -1), rpalm=(0, 0, -1),
    )
    heave = shifted(rest, hips=(0, 0, 0.055), chest_turn=(0, -8, 5), head_turn=(0, -14, 8), shrug=(-14, -14))
    slump = shifted(rest, hips=(0, 0, -0.01), chest_turn=(0, 8, 0), head_turn=(0, 14, 0), shrug=(4, 4))
    # Başında bir şey bitiyor: gözünü yukarı kaldırır, dinler, bir daha bakar.
    peek = shifted(rest, chest_turn=(0, -8, 0), head_turn=(10, -30, 14))
    other = shifted(rest, chest_turn=(0, -8, 0), head_turn=(-12, -30, -12))
    sigh = shifted(rest, hips=(0, 0, 0.012), chest_turn=(0, -3, 0), shrug=(5, 5), head_turn=(0, 4, 0))
    return [(0, startle), (14, shifted(startle, head_turn=(0, 8, 0), lhand=(0, 0.02, 0.12), rhand=(0, -0.02, 0.12))), (32, rest), (40, heave), (47, rest), (55, shifted(heave, chest_turn=(0, 0, -10), head_turn=(0, 0, -16))),
            (63, slump), (76, slump), (90, peek), (106, peek), (120, other), (134, other), (150, slump), (182, sigh), (214, slump)]


def jolted(g):
    """Yıldırım çarptı: kolları bacakları gerilir, zangır zangır titrer."""
    star = pose(
        g, hips=(0, 0, 0.94), hip_turn=(-44, -4, 0), chest_turn=(-46, -8, 0), head_turn=(-34, -8, 0), open=(1, 1), shrug=(24, 24),
        lhand=(0.32, 0.56, 1.50), rhand=(-0.08, -0.66, 1.48), lelbow=(-0.3, 0.3, -0.9), relbow=(-0.5, -0.3, -0.9), lpalm=(0.5, 0, -1), rpalm=(0.5, 0, -1),
        lfoot=(0.20, 0.18, 0.05), rfoot=(-0.18, -0.20, 0.05), lstep=(-10, 44), rstep=(-46, 46),
    )
    shake = lambda way: shifted(star, hips=(0.012 * way, 0, 0.012 * way), chest_turn=(3 * way, 2 * way, 3 * way), head_turn=(4 * way, 4 * way, -6 * way),
                                lhand=(0, 0.02 * way, 0.07 * way), rhand=(0, 0.02 * way, -0.07 * way), lfoot=(0.02 * way, 0, 0), rfoot=(-0.02 * way, 0, 0))
    return [(at, shake(1 if at % 4 == 0 else -1)) for at in range(0, 17, 2)]


def slipping(g):
    """Buz Pisti: ayakları altından kayar, kolları yel değirmeni gibi döner, sonunda havalanır."""
    base = pose(
        g, hips=(0, 0, 0.82), hip_turn=(-40, 6, 0), chest_turn=(-42, 12, 0), head_turn=(-30, 16, 0), open=(1, 1), shrug=(12, 12),
        lelbow=(-0.2, 0.7, -0.7), relbow=(-0.5, -0.6, -0.7), lpalm=(0.3, 0, -1), rpalm=(0.3, 0, -1), lknee=(1, 0.3, 0.2), rknee=(1, -0.5, 0.1),
    )

    def scramble(i, lean, wide):
        """i: kaçıncı adım. Ayaklar sırayla öne ve arkaya fırlar."""
        way = 1 if i % 2 == 0 else -1
        turn = i * 1.9
        return pose(
            shifted(base, hips=(-0.02 * way, 0.02 * way, 0.02 * (i % 3) - 0.03), hip_turn=(6 * way, lean * 0.4, 5 * way), chest_turn=(8 * way, lean, 9 * way), head_turn=(4 * way, lean * 0.5, 10 * way)),
            lfoot=(wide * way + 0.02, 0.12, 0.05 if way > 0 else 0), rfoot=(-wide * way, -0.13, 0 if way > 0 else 0.05), lstep=(-14, -14 * way), rstep=(-40, 14 * way),
            lhand=(0.20 + 0.32 * np.cos(turn), 0.52, 1.20 + 0.36 * np.sin(turn)), rhand=(0.06 + 0.32 * np.cos(turn + 2.6), -0.58, 1.18 + 0.36 * np.sin(turn + 2.6)))

    keys = [(0, scramble(0, 0, 0.14))]
    for i, (at, lean, wide) in enumerate([(7, 14, 0.24), (13, -14, 0.30), (19, 22, 0.32), (25, -20, 0.34), (31, 12, 0.36), (37, -10, 0.30), (43, 30, 0.36), (50, 34, 0.40)], 1):
        keys.append((at, scramble(i, lean, wide)))
    # Son bir an toparlar gibi olur; sonra iki ayağı birden öne fırlar.
    calm = shifted(base, hips=(0, 0, -0.06), chest_turn=(0, 8, 0), lhand=(0.24, 0.46, 1.10) - base["lhand"], rhand=(0.10, -0.54, 1.08) - base["rhand"])
    fly = pose(
        base, hips=(-0.16, 0, 0.78), hip_turn=(-38, -40, 0), chest_turn=(-40, -44, 0), head_turn=(-30, -14, 0),
        lhand=(0.02, 0.56, 1.50), rhand=(-0.14, -0.62, 1.44), lfoot=(0.52, 0.14, 0.44), rfoot=(0.46, -0.16, 0.26), lstep=(-10, -34), rstep=(-34, -26), lknee=(0.6, 0.2, 0.8), rknee=(0.6, -0.4, 0.8),
    )
    return keys + [(59, calm), (65, calm), (74, fly), (80, shifted(fly, hips=(-0.03, 0, -0.10)))]


def rise(g):
    """Yerden kalkma: oturur, sağ eline dayanır, öndeki ayağının üstünde doğrulur."""
    lying = lying_down(g)
    sit = pose(
        g, hips=(-0.17, 0, 0.17), hip_turn=(-24, -34, 0), chest_turn=(-30, 4, 0), head_turn=(-18, 16, 0),
        lhand=(0.30, 0.22, 0.62), rhand=(-0.44, -0.34, 0.07), lelbow=(0.2, 0.8, -0.5), relbow=(-0.9, -0.5, 0.2),
        rpalm=(0, 0, -1), lfoot=(0.34, 0.14, 0), rfoot=(0.36, -0.22, 0.02), lstep=(-6, 0), rstep=(-40, -10),
        lknee=(0.4, 0.2, 1), rknee=(0.3, -0.7, 0.9), shrug=(4, 14), open=(0.5, 1),
    )
    lift = pose(
        g, hips=(-0.02, 0, 0.40), hip_turn=(-40, 30, 0), chest_turn=(-44, 48, 0), head_turn=(-16, 18, 0),
        lhand=(0.38, 0.12, 0.76), rhand=(-0.16, -0.34, 0.20), relbow=(-0.9, -0.5, 0), rpalm=(-0.3, 0, -1),
        lfoot=(0.26, 0.12, 0), rfoot=(-0.18, -0.16, 0), lstep=(-12, 10), rstep=(-46, 44), lknee=(1, 0.2, 0.4), rknee=(1, -0.7, 0), open=(0.2, 1),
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


# --- Bekleyişler: `t` döngüde 0'dan 2 pi'ye gider, duruşa eklenecek kaymayı verir. ---


def swaying(g, frames, motion):
    return [(i, shifted(g, **motion(2 * np.pi * i / frames))) for i in range(0, frames + 1, 4)]


def idle_weave(t):
    """Kor: yumrukları yanağında, omuzlarını sağa sola sallar."""
    s, c, d = np.sin(t), np.cos(t), np.cos(2 * t)
    return dict(hips=(0.012 * s, 0.022 * s, 0.012 * d - 0.014), chest_turn=(6 * s, 2 * d, 4 * s), head_turn=(0, 0, 3 * s),
                lhand=(0.022 * c, 0.02 * s, 0.018 * d), rhand=(-0.02 * c, 0.02 * s, -0.018 * d), shrug=(3 * s, -3 * s))


def idle_breeze(t):
    """Poyraz: öndeki açık eli havada yavaşça daire çizer."""
    s, c = np.sin(t), np.cos(t)
    return dict(hips=(0.016 * s, 0, 0.01 * c - 0.01), chest_turn=(3 * s, 1.5 * s, 0), lhand=(0.045 * c - 0.045, 0.02 * s, 0.055 * s),
                rhand=(0.02 - 0.02 * c, 0, -0.03 * s))


def idle_wave(t):
    """Derya: ağırlığını bir ayağından öbürüne geçirir, elleri dalga gibi iner çıkar."""
    s, late = np.sin(t), np.sin(t + 2.4)
    return dict(hips=(0.03 * s, 0.01 * s, 0.014 * np.cos(2 * t) - 0.02), hip_turn=(4 * s, 0, 0), chest_turn=(8 * s, 2 * s, 4 * np.cos(t)),
                lhand=(0.04 * s, 0.03 * np.cos(t), 0.07 * s), rhand=(0.03 * late, 0.03 * np.cos(t + 2.4), 0.07 * late))


def idle_heave(t):
    """Toprak: ağır ağır, omuzlarını kaldırarak soluk alır."""
    s = np.sin(t)
    return dict(hips=(0, 0.008 * np.cos(t), 0.012 * s - 0.012), chest_turn=(1.5 * s, -3 * s, 0), head_turn=(0, 2 * s, 0),
                lhand=(0.01 * s, 0.015 * s, 0.03 * s), rhand=(0.01 * s, -0.015 * s, 0.03 * s), shrug=(8 * s, 8 * s))


def idle_bounce(t):
    """Şimşek: yerinde duramaz, parmak uçlarında seker."""
    s, hop, up = np.sin(t), np.sin(2 * t), max(0, np.sin(2 * t))
    return dict(hips=(0.014 * s, 0.012 * s, 0.024 * hop), chest_turn=(4 * s, 1.5 * hop, 0), lfoot=(0, 0, 0.03 * up), rfoot=(0, 0, 0.034 * up),
                lstep=(0, 12 * up), rstep=(0, 10 * up), lhand=(0.02 * s, 0, 0.022 * hop), rhand=(-0.02 * s, 0, 0.022 * hop))


def idle_still(t):
    """Ayaz: neredeyse kıpırdamaz; yalnızca öndeki eli hafifçe yükselir."""
    s = np.sin(t)
    return dict(hips=(0, 0, 0.004 * s - 0.004), chest_turn=(1.2 * s, -1.2 * s, 0), head_turn=(2 * s, 0, 1.5 * s),
                lhand=(0.008 * s, 0, 0.022 * s), shrug=(1.5 * s, 1.5 * s))


def tired(g):
    """Canı azalınca: öne çöker, kolları düşer, derin derin solur."""
    slump = pose(shifted(g, hips=(-0.03, 0, -0.10), hip_turn=(0, 12, 0), chest_turn=(4, 30, 0), head_turn=(0, 14, 0)),
                 lhand=(0.36, 0.14, 0.98), rhand=(0.20, -0.18, 0.90), lelbow=(0, 0.6, -1), relbow=(-0.4, -0.7, -1),
                 lpalm=(-1, -0.3, 0), rpalm=(-1, 0.3, 0), open=(0.45, 0.45), shrug=(-6, -6))
    gulp = shifted(slump, hips=(0.006, 0, 0.022), chest_turn=(0, -9, 0), head_turn=(0, -7, 0), shrug=(19, 19),
                   lhand=(0.01, 0.01, 0.035), rhand=(0.01, -0.01, 0.035))
    return [(0, slump), (20, gulp), (54, slump)]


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
        lhand=(0.22, 0.30, 1.02), lelbow=(0.6, 0.8, -0.2), lpalm=(-0.6, -0.6, 0.5), open=(0.7, 0),
    )
    return [(0, g), (14, down), (26, up), (56, shifted(up, chest_turn=(0, 2, 0), rhand=(0, 0, -0.03))), (86, up)], 26


def win_salute(g):
    """Poyraz: yumruğunu açık avcuna yaslayıp selam verir."""
    stand = pose(
        g, hips=(0, 0, 0.945), hip_turn=(-62, 0, 0), chest_turn=(-62, 0, 0), head_turn=(-48, 0, 0),
        lhand=(0.28, -0.21, 1.24), rhand=(0.10, -0.33, 1.24), lelbow=(0.7, 0.5, -0.5), relbow=(-0.7, -0.4, -0.5),
        lpalm=(-0.6, 0.6, 0), rpalm=(0.6, 0.6, 0),
        lfoot=(0.12, 0.06, 0), rfoot=(-0.13, -0.05, 0), rstep=(-82, 0), lstep=(-44, 0), open=(1, 0),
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
        rstep=(-76, 0), lstep=(-38, 0), open=(0.5, 0.5),
    )
    return pose(g, **{**base, **changes})


def win_flow(g):
    """Derya: bir eli belinde, diğeriyle suyu savurur gibi yana açılır."""
    sweep = turned_out(g, chest_turn=(-84, 6, 4), rhand=(-0.30, -0.36, 1.06), relbow=(-0.8, -0.5, -0.3),
                       lhand=(0.12, 0.17, 1.02), lelbow=(0.3, 1, 0.1), lpalm=(-0.2, -1, 0), open=(0.7, 1))
    done = turned_out(g, hips=(0.02, 0.02, 0.935), hip_turn=(-62, 0, 5), chest_turn=(-54, -5, -4), head_turn=(-46, -8, -4),
                      rhand=(0.46, -0.52, 1.30), relbow=(-0.2, -0.8, -0.5), rpalm=(0, 0, 1),
                      lhand=(0.12, 0.17, 1.02), lelbow=(0.3, 1, 0.1), lpalm=(-0.2, -1, 0), open=(0.7, 1))
    return [(0, g), (16, sweep), (34, done), (64, shifted(done, chest_turn=(0, 2, 0), rhand=(0, 0, -0.02))), (94, done)], 34


def win_stand(g):
    """Toprak: ellerini birbirine çırpar, sonra göğsünde kavuşturur."""
    open_up = turned_out(g, lhand=(0.40, 0.14, 1.20), rhand=(0.26, -0.44, 1.20), lpalm=(-0.5, -1, 0), rpalm=(0.3, 1, 0), open=(1, 1))
    clap = turned_out(g, lhand=(0.36, -0.16, 1.20), rhand=(0.31, -0.24, 1.20), lpalm=(-0.5, -1, 0), rpalm=(0.5, 1, 0), open=(1, 1))
    folded = turned_out(g, hips=(0, 0, 0.945), chest_turn=(-64, -6, 0), head_turn=(-50, -8, 0),
                        lhand=(0.10, -0.36, 1.22), lelbow=(1, 0.5, -0.5), lpalm=(-0.6, -0.6, 0),
                        rhand=(0.26, 0.00, 1.15), relbow=(0.4, -1, -0.5), rpalm=(-0.6, 0.6, 0), shrug=(6, 6))
    return [(0, g), (12, open_up), (18, clap), (26, open_up), (32, clap), (52, folded),
            (84, shifted(folded, chest_turn=(0, 2, 0))), (116, folded)], 52


def win_point(g):
    """Şimşek: iki kez zıplar, açık elini göğe uzatır."""
    down = turned_out(g, hips=(0, 0, 0.82), chest_turn=(-60, 14, 0), lhand=(0.26, 0.34, 0.98), rhand=(0.06, -0.42, 0.98))
    air = turned_out(g, hips=(0, 0, 1.06), lfoot=(0.14, 0.10, 0.16), rfoot=(-0.14, -0.09, 0.16), lstep=(-38, 40), rstep=(-70, 40),
                     lhand=(0.28, 0.38, 1.42), rhand=(0.02, -0.46, 1.46), open=(0, 0))
    done = turned_out(g, hips=(0.01, 0, 0.93), hip_turn=(-58, 0, -5), chest_turn=(-60, -8, 5), head_turn=(-52, -10, 6),
                      rhand=(-0.04, -0.34, 2.00), relbow=(-0.5, -0.9, 0), rpalm=(0.4, 1, 0), shrug=(0, 30),
                      lhand=(0.12, 0.17, 1.01), lelbow=(0.3, 1, 0.1), lpalm=(-0.2, -1, 0), lfoot=(0.24, 0.16, 0), open=(0.6, 1))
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
    open_up = turned_out(g, chest_turn=(-54, 6, 0), lhand=(0.38, 0.08, 1.24), rhand=(0.16, -0.40, 1.20), lpalm=(-0.6, -1, 0), rpalm=(0, 1, 0), open=(1, 0))
    smack = turned_out(g, chest_turn=(-48, 10, 0), head_turn=(-42, 6, 0), lhand=(0.36, -0.06, 1.22), rhand=(0.31, -0.15, 1.22),
                       lpalm=(-0.6, -1, 0), rpalm=(0.5, 1, 0), open=(0.8, 0))
    call = pose(shifted(g, hips=(-0.03, 0, 0.02), chest_turn=(4, -6, 0), head_turn=(4, -8, 0)),
                lhand=(0.56, 0.05, 1.28), lpalm=(-0.3, 0, 1), rhand=(0.10, -0.34, 1.02), relbow=(-0.8, -0.7, -0.4), open=(1, 0))
    curl = pose(call, lhand=(0.40, 0.06, 1.42), lpalm=(-1, 0, 0.2), open=(0.25, 0))
    return [(0, open_up), (9, open_up), (14, smack), (23, open_up), (28, smack), (36, smack), (48, call), (55, curl), (61, call),
            (67, curl), (84, g)]


def enter_breath(g):
    """Poyraz: ellerini bel hizasında geniş bir daireyle açar, göğsünde birleştirip nefesini aşağı indirir."""
    calm = turned_out(g, open=(1, 1), lhand=(0.22, 0.06, 0.98), rhand=(0.18, -0.20, 0.98), lpalm=(0, 0, 1), rpalm=(0, 0, 1))
    wide = turned_out(g, open=(1, 1), hips=(0, 0, 0.90), chest_turn=(-62, -5, 0), head_turn=(-50, -5, 0), lhand=(0.36, 0.50, 1.08), rhand=(-0.12, -0.60, 1.08),
                      lelbow=(-0.1, 0.4, -1), relbow=(-0.3, -0.4, -1), lpalm=(0.3, 0.3, 1), rpalm=(0.3, -0.3, 1))
    joined = turned_out(g, open=(1, 1), hips=(0, 0, 0.93), chest_turn=(-62, 2, 0), lhand=(0.28, -0.14, 1.20), rhand=(0.24, -0.20, 1.20),
                        lelbow=(0.4, 0.8, -0.8), relbow=(-0.4, -0.8, -0.8), lpalm=(-0.4, -1, 0), rpalm=(0.4, 1, 0))
    press = turned_out(g, open=(1, 1), hips=(0, 0, 0.86), chest_turn=(-60, 5, 0), lhand=(0.32, 0.10, 0.94), rhand=(0.20, -0.28, 0.94),
                       lelbow=(-0.1, 0.9, -0.4), relbow=(-0.4, -0.9, -0.4), lpalm=(0, 0, -1), rpalm=(0, 0, -1))
    return [(0, calm), (8, calm), (24, wide), (40, joined), (47, joined), (60, press), (68, press), (84, g)]


def enter_wave(g):
    """Derya: kollarını dalga gibi bir yandan öbür yana geçirir."""
    left = turned_out(g, open=(1, 1), hips=(0.03, 0.02, 0.90), hip_turn=(-56, 0, 4), chest_turn=(-40, 4, 6),
                      lhand=(0.60, 0.26, 1.40), rhand=(0.42, 0.00, 1.22), lpalm=(0.2, 0, -1), rpalm=(0.2, 0, 1))
    dip = turned_out(g, open=(1, 1), hips=(0, 0, 0.82), chest_turn=(-58, 16, 0), lhand=(0.38, 0.06, 0.92), rhand=(0.24, -0.22, 0.88),
                     lpalm=(0, 0, 1), rpalm=(0, 0, 1))
    right = turned_out(g, open=(1, 1), hips=(-0.03, -0.02, 0.90), hip_turn=(-66, 0, -4), chest_turn=(-86, 2, -6), head_turn=(-56, 0, 0),
                       lhand=(0.16, -0.26, 1.26), rhand=(-0.16, -0.56, 1.46), relbow=(-0.5, -0.6, -0.6), lpalm=(0, 0, 1), rpalm=(0, 0, -1))
    return [(0, left), (8, left), (22, dip), (36, right), (42, right), (54, dip), (66, shifted(left, hips=(0, 0, -0.02))), (84, g)]


def enter_stomp(g):
    """Toprak: ayağını yere vurur, boynunu iki yana kütletir."""
    stand = turned_out(g, open=(0, 0), hips=(0, 0, 0.93), lhand=(0.26, 0.34, 0.98), rhand=(0.02, -0.44, 0.98), lfoot=(0.20, 0.16, 0), rfoot=(-0.20, -0.14, 0))
    raised = pose(stand, hips=(0.02, 0.07, 0.94), hip_turn=(-56, -6, 6), chest_turn=(-58, -6, 0),
                  rfoot=(-0.04, -0.20, 0.42), rstep=(-60, 14), rknee=(1, -0.5, 0.8), lhand=(0.34, 0.40, 1.24), rhand=(-0.02, -0.52, 1.24))
    stomp = pose(stand, hips=(-0.01, 0, 0.80), chest_turn=(-58, 18, 0), head_turn=(-48, 12, 0), lfoot=(0.24, 0.18, 0), rfoot=(-0.24, -0.20, 0),
                 lhand=(0.36, 0.34, 0.94), rhand=(0.08, -0.48, 0.92), lelbow=(-0.1, 1, 0), relbow=(-0.5, -1, 0), lknee=(1, 0.4, 0.1), rknee=(0.8, -0.9, 0.1))
    crack = lambda tilt: turned_out(g, open=(0.4, 0.4), hips=(0, 0, 0.91), lhand=(0.26, 0.34, 0.94), rhand=(0.02, -0.44, 0.94), head_turn=(-50, 2, tilt),
                                    lfoot=(0.24, 0.18, 0), rfoot=(-0.24, -0.20, 0), shrug=(10, 10))
    return [(0, stand), (6, stand), (17, raised), (23, stomp), (32, stomp), (44, crack(26)), (50, crack(26)), (59, crack(-26)),
            (65, crack(-26)), (84, g)]


def enter_hop(g):
    """Şimşek: yerinde hoplayarak ellerini silkeler, iki hızlı yumruk savurur."""
    low = pose(shifted(g, hips=(0, 0, -0.05)), lhand=(0.34, 0.20, 1.04), rhand=(0.10, -0.32, 1.04), lpalm=(0, 0, -1), rpalm=(0, 0, -1),
               lstep=(-14, 20), rstep=(-46, 30), open=(0.9, 0.9))
    high = pose(shifted(low, hips=(0, 0, 0.13), lhand=(0.02, 0.03, 0.12), rhand=(-0.02, -0.03, 0.12)),
                lfoot=(0.22, 0.09, 0.10), rfoot=(-0.20, -0.13, 0.10), lstep=(-14, 46), rstep=(-46, 50))
    left = pose(shifted(g, hips=(0.04, 0, -0.02), chest_turn=(-14, 4, 0)), lhand=(0.80, 0.02, 1.40), lpalm=(0, 0, -1), lelbow=(0, 0.7, -0.7))
    right = punch_cross(g)[2][1]
    return [(0, low), (7, high), (14, low), (21, high), (28, low), (35, high), (42, low), (50, g), (54, left), (59, g), (64, right),
            (70, shifted(g, chest_turn=(10, 2, 0))), (84, g)]


def enter_bow(g):
    """Ayaz: eli göğsünde kısa bir reverans yapar, sonra duruşunu alır."""
    still = turned_out(g, open=(0.6, 0.9), hips=(0, 0, 0.95), lhand=(-0.14, 0.08, 0.96), lelbow=(-0.3, 1, 0), lpalm=(-1, 0, 0),
                       rhand=(0.18, -0.10, 1.24), relbow=(0.1, -1, -0.5), rpalm=(-1, 0.3, 0), lfoot=(0.12, 0.07, 0), rfoot=(-0.12, -0.05, 0))
    bow = shifted(still, hips=(-0.05, 0, -0.02), hip_turn=(6, 16, 0), chest_turn=(12, 38, 0), head_turn=(14, 34, 0), rhand=(0.10, 0.03, -0.17),
                  lhand=(0, 0, 0.02))
    offer = turned_out(g, open=(0.6, 1), hips=(0.01, 0, 0.94), chest_turn=(-50, 0, 0), head_turn=(-34, -4, 0), lhand=(-0.12, 0.10, 0.98), lelbow=(-0.3, 1, 0),
                       rhand=(0.56, -0.16, 1.14), relbow=(-0.2, -0.8, -0.6), rpalm=(0, 0.2, 1), lfoot=(0.14, 0.07, 0), rfoot=(-0.14, -0.06, 0))
    return [(0, still), (10, still), (26, bow), (36, bow), (50, still), (60, offer), (68, offer), (84, g)]


# Bitirişler. Anları `src/game/config.ts` içindeki FINALES ile aynıdır.


def finale_hot_air(g):
    """Kor, Sıcak Hava: yere yumruk atar, avuçlarıyla rakibi yükseltir, ellerini çırpıp ateşi söndürür."""
    coil = pose(
        g, hips=(-0.05, 0, 0.90), hip_turn=(-60, -4, 0), chest_turn=(-74, -8, 0), head_turn=(-20, 4, 0),
        rhand=(-0.12, -0.34, 1.78), relbow=(-0.9, -0.5, -0.3), rpalm=(0, 0.5, -1), shrug=(0, 24), lhand=(0.44, 0.14, 1.16), open=(1, 0),
    )
    slam = pose(
        g, hips=(0.06, 0, 0.47), hip_turn=(-22, 40, 0), chest_turn=(12, 76, 0), head_turn=(-6, 14, 0),
        rhand=(0.56, -0.04, 0.065), relbow=(-0.3, -0.9, 0.5), rpalm=(-1, 0, 0.2), shrug=(0, 10),
        lhand=(-0.02, 0.46, 0.86), lelbow=(-0.8, 0.5, 0.3), lpalm=(-0.4, -1, 0), open=(0.8, 0),
        lfoot=(0.36, 0.16, 0), lstep=(-8, 0), lknee=(1, 0.3, 0.6), rfoot=(-0.42, -0.14, 0), rstep=(-28, 62), rknee=(1, -0.35, -0.5),
    )
    press = shifted(slam, hips=(0.01, 0, -0.015), chest_turn=(2, 3, 0), head_turn=(0, -8, 0), lhand=(-0.04, 0.02, 0.05))
    scoop = pose(
        g, hips=(0.0, 0, 0.70), hip_turn=(-44, 20, 0), chest_turn=(-42, 30, 0), head_turn=(-16, 2, 0),
        lhand=(0.46, 0.20, 0.82), rhand=(0.38, -0.28, 0.80), lelbow=(-0.3, 0.8, -0.4), relbow=(-0.5, -0.8, -0.4), lpalm=(0, 0, 1), rpalm=(0, 0, 1), open=(1, 1),
        lfoot=(0.32, 0.13, 0), rfoot=(-0.32, -0.16, 0), rstep=(-52, 24), lknee=(1, 0.2, 0.3), rknee=(1, -0.7, 0.1),
    )
    raise_up = pose(
        g, hips=(0.0, 0, 0.92), hip_turn=(-50, 0, 0), chest_turn=(-50, -8, 0), head_turn=(-20, -20, 0),
        lhand=(0.52, 0.24, 1.52), rhand=(0.42, -0.34, 1.50), lelbow=(0, 0.7, -0.8), relbow=(-0.3, -0.8, -0.8), lpalm=(-0.1, 0, 1), rpalm=(-0.1, 0, 1),
        open=(1, 1), shrug=(12, 12),
    )
    nudge = shifted(raise_up, lhand=(0.01, 0, 0.07), rhand=(0.01, 0, 0.07), chest_turn=(0, -3, 0), head_turn=(0, -3, 0), hips=(0, 0, 0.012))
    apart = pose(
        raise_up, chest_turn=(-54, -8, 0), head_turn=(-22, -14, 0), lhand=(0.40, 0.46, 1.42), rhand=(0.18, -0.56, 1.42),
        lelbow=(-0.2, 0.8, -0.6), relbow=(-0.6, -0.6, -0.6), lpalm=(-0.3, -1, 0), rpalm=(0.3, 1, 0),
    )
    clap = pose(
        g, hips=(0.01, 0, 0.88), hip_turn=(-48, 4, 0), chest_turn=(-46, 8, 0), head_turn=(-18, -6, 0), open=(1, 1), shrug=(8, 8),
        lhand=(0.40, 0.025, 1.24), rhand=(0.37, -0.165, 1.24), lelbow=(-0.1, 0.35, -1), relbow=(-0.3, -0.35, -1), lpalm=(-0.3, -1, 0), rpalm=(0.3, 1, 0),
    )
    # Tozunu silkeler gibi avuçlarını birbirine sürter.
    wipe = lambda way: shifted(clap, hips=(0, 0, 0.02), chest_turn=(-3, -6, 0), head_turn=(-8, 2, 0), lhand=(-0.06, 0, -0.08 + 0.05 * way), rhand=(-0.06, 0, -0.08 - 0.05 * way))
    rest = turned_out(g, head_turn=(-34, 6, 0))
    return [(0, g), (15, coil), (22, shifted(coil, hips=(-0.01, 0, 0.01), rhand=(-0.02, 0, 0.03))), (30, slam), (35, press), (60, press), (78, scoop),
            (86, scoop), (140, raise_up), (154, nudge), (168, raise_up), (186, apart), (196, clap), (203, shifted(clap, lhand=(0, 0.01, 0), rhand=(0, -0.01, 0))),
            (210, wipe(1)), (217, wipe(-1)), (224, wipe(1)), (242, rest), (250, rest)]


def finale_top(g):
    """Poyraz, Topaç: rüzgârı iki eliyle çevirip salar, parmağıyla yönetir; tek parmağını kaldırınca rüzgâr durur."""
    gather = pose(
        g, hips=(-0.10, 0, 0.80), hip_turn=(-78, 6, 0), chest_turn=(-98, 12, 0), head_turn=(-20, 4, 0),
        lhand=(0.02, -0.30, 1.16), lelbow=(0.5, 0, -1), lpalm=(0.3, 0, -1), rhand=(-0.20, -0.42, 0.90), relbow=(-0.8, -0.4, -0.2), rpalm=(0.3, 0, 1), rstep=(-66, 0),
    )
    sweep = pose(
        g, hips=(0.06, 0.02, 0.84), hip_turn=(-30, 8, 0), chest_turn=(-8, 10, 0), head_turn=(-12, 2, 0),
        lhand=(0.50, 0.40, 1.46), lelbow=(-0.1, 0.8, -0.6), lpalm=(0.4, -1, 0.2), rhand=(0.66, -0.16, 1.06), relbow=(-0.1, -0.8, -0.6), rpalm=(0.4, 0.2, 1),
        rfoot=(-0.38, -0.12, 0), rstep=(-40, 26), shrug=(8, 8),
    )
    # Sağ eliyle havada daire çizer; rakip onunla birlikte döner.
    lead = pose(
        g, hips=(0, 0, 0.90), hip_turn=(-56, 0, 0), chest_turn=(-52, -2, 0), head_turn=(-22, -4, 0), open=(1, 0), fingers=(1,),
        rhand=(0.40, -0.34, 1.52), relbow=(-0.2, -0.7, -0.8), rpalm=(0.6, 0.4, -0.6), lhand=(-0.12, 0.10, 0.98), lelbow=(-0.4, 1, 0), lpalm=(-1, 0, 0), shrug=(0, 8),
        lfoot=(0.22, 0.08, 0), rfoot=(-0.20, -0.08, 0), rstep=(-66, 4),
    )
    ring = lambda t: shifted(lead, rhand=(0.10 * np.cos(t), 0.05 * np.cos(t), 0.09 * np.sin(t)), chest_turn=(2 * np.cos(t), 0, 1.5 * np.sin(t)), head_turn=(0, 2 * np.sin(t), 2 * np.cos(t)))
    circles = [(44 + 7 * i, ring(-np.pi / 2 * i)) for i in range(11)]
    halt = pose(
        lead, hips=(-0.03, 0, 0.935), hip_turn=(-50, 0, 0), chest_turn=(-40, -5, 0), head_turn=(-24, -6, 0),
        rhand=(0.20, -0.25, 1.64), relbow=(0.55, -0.05, -0.85), rpalm=(1, -0.2, 0), shrug=(0, 10), rfoot=(-0.18, -0.06, 0), lfoot=(0.13, 0.07, 0),
    )
    watch = shifted(halt, head_turn=(4, 2, 12), chest_turn=(0, 2, 2), rhand=(-0.01, 0, -0.03))
    # Parmağını usulca indirir, rakip de onunla devrilir.
    lower = pose(halt, head_turn=(-22, 6, 0), rhand=(0.50, -0.26, 1.16), relbow=(-0.3, -0.8, -0.5), rpalm=(0, 0.2, -1), chest_turn=(-50, 4, 0), shrug=(0, 4))
    rest = turned_out(g, head_turn=(-34, 0, 0))
    return [(0, g), (12, gather), (19, shifted(gather, hips=(-0.02, 0, -0.02), chest_turn=(-6, 0, 0))), (28, sweep), (34, shifted(sweep, chest_turn=(4, 2, 0)))] + circles + [
        (127, shifted(lead, rhand=(0.04, 0, -0.14))), (134, halt), (160, halt), (172, watch), (192, watch), (204, lower), (218, lower), (240, rest)]


def finale_ebb(g):
    """Derya, Gelgit: suyu yerden kaldırıp iter, avuçlarını çevirip geri çağırır, rakibi yere bırakır."""
    gather = pose(
        g, hips=(-0.12, 0, 0.66), hip_turn=(-72, 16, 0), chest_turn=(-92, 28, -6), head_turn=(-20, 6, 0),
        lhand=(0.04, -0.32, 0.56), lelbow=(0.4, 0.2, -1), lpalm=(0.3, 0, 1), rhand=(-0.24, -0.46, 0.60), relbow=(-0.8, -0.4, -0.2), rpalm=(0.3, 0, 1),
        lfoot=(0.34, 0.12, 0), rfoot=(-0.36, -0.14, 0), rstep=(-70, 0), lknee=(1, 0.2, 0.2), rknee=(0.7, -1, 0.1),
    )
    raise_up = pose(
        g, hips=(0.02, 0, 0.92), hip_turn=(-46, -2, 0), chest_turn=(-44, -10, 0), head_turn=(-16, -10, 0),
        lhand=(0.40, 0.26, 1.76), rhand=(0.26, -0.40, 1.74), lelbow=(-0.2, 0.8, -0.5), relbow=(-0.5, -0.7, -0.5), lpalm=(0.6, 0, 1), rpalm=(0.6, 0, 1), shrug=(22, 22),
    )
    shove = pose(
        g, hips=(0.14, 0.02, 0.72), hip_turn=(-14, 14, 0), chest_turn=(-4, 20, 0), head_turn=(-6, 0, 0),
        lhand=(0.80, 0.16, 1.20), lelbow=(0, 0.7, -0.7), lpalm=(1, 0, 0.3), rhand=(0.80, -0.14, 1.16), relbow=(0, -0.7, -0.7), rpalm=(1, 0, 0.3), shrug=(10, 10),
        lfoot=(0.48, 0.10, 0), rfoot=(-0.46, -0.14, 0), rstep=(-34, 38), lknee=(1, 0.1, 0.1), rknee=(1, -0.4, 0),
    )
    far = shifted(shove, hips=(0.02, 0, 0.02), lhand=(0.01, 0.10, 0.10), rhand=(0.01, -0.10, 0.10), chest_turn=(0, -4, 0))
    # Avuçlar göğe döner: su geri gelir.
    beckon = pose(far, hips=(0.08, 0, 0.78), lhand=(0.70, 0.18, 1.16), rhand=(0.68, -0.20, 1.12), lpalm=(-0.4, 0, 1), rpalm=(-0.4, 0, 1), chest_turn=(-10, 12, 0))
    draw = pose(
        g, hips=(-0.12, 0, 0.80), hip_turn=(-52, 4, 0), chest_turn=(-54, -2, 0), head_turn=(-18, 14, 0),
        lhand=(0.30, 0.16, 1.06), rhand=(0.16, -0.30, 1.04), lelbow=(-0.4, 0.8, -0.5), relbow=(-0.7, -0.7, -0.5), lpalm=(-0.6, 0, 1), rpalm=(-0.6, 0, 1),
        lfoot=(0.32, 0.09, 0), rfoot=(-0.34, -0.13, 0), rstep=(-56, 8), rknee=(0.7, -0.9, 0.1),
    )
    press = pose(
        g, hips=(-0.02, 0, 0.84), hip_turn=(-50, 6, 0), chest_turn=(-48, 14, 0), head_turn=(-22, 30, 0),
        lhand=(0.40, 0.20, 0.92), rhand=(0.30, -0.30, 0.90), lelbow=(-0.2, 0.9, -0.2), relbow=(-0.5, -0.9, -0.2), lpalm=(0, 0, -1), rpalm=(0, 0, -1),
        lfoot=(0.20, 0.10, 0), rfoot=(-0.24, -0.12, 0),
    )
    rest = turned_out(g, head_turn=(-26, 22, 0), open=(0.8, 0.8))
    return [(0, g), (14, gather), (19, shifted(gather, hips=(0, 0, -0.03))), (32, raise_up), (46, shove), (58, shove), (96, far), (108, beckon), (134, shifted(beckon, hips=(-0.12, 0, 0.02), lhand=(-0.20, 0, 0), rhand=(-0.22, 0, 0), chest_turn=(-22, -6, 0))),
            (158, draw), (170, press), (184, press), (208, rest)]


def finale_garden(g):
    """Toprak, Bahçıvan: ayağını yere vurur, rakibi gömer; başındaki çiçeği inceler ve beğenip başını sallar."""
    lift = pose(
        g, hips=(-0.04, 0.05, 0.90), hip_turn=(-42, -8, 5), chest_turn=(-36, -4, 0), head_turn=(-12, 6, 0),
        rfoot=(0.22, -0.16, 0.50), rstep=(-14, 6), rknee=(1, -0.3, 0.7), lfoot=(0.02, 0.12, 0), lstep=(-20, 0),
        lhand=(0.34, 0.44, 1.34), rhand=(0.10, -0.54, 1.30), lelbow=(-0.2, 0.9, -0.5), relbow=(-0.5, -0.9, -0.5),
    )
    stomp = pose(
        g, hips=(0.08, 0, 0.70), hip_turn=(-22, 18, 0), chest_turn=(-16, 34, 0), head_turn=(-8, 0, 0),
        rfoot=(0.42, -0.14, 0), rstep=(-10, 0), rknee=(1, -0.4, 0.2), lfoot=(-0.28, 0.18, 0), lstep=(26, 24), lknee=(1, 0.6, 0.1),
        lhand=(0.20, 0.48, 0.92), rhand=(0.26, -0.46, 0.86), lelbow=(-0.5, 0.9, 0), relbow=(-0.5, -0.9, 0), shrug=(-4, -4),
    )
    rooted = pose(  # Elleri belinde izler.
        g, hips=(0, 0, 0.915), hip_turn=(-46, 0, 0), chest_turn=(-44, 2, 0), head_turn=(-20, 16, 0),
        lfoot=(0.16, 0.18, 0), rfoot=(-0.10, -0.18, 0), lstep=(-10, 0), rstep=(-52, 0),
        lhand=(0.20, 0.22, 1.03), rhand=(-0.12, -0.24, 1.03), lelbow=(0.1, 1, 0.1), relbow=(-0.5, -1, 0.1), lpalm=(-0.6, -0.8, 0), rpalm=(0.3, 1, 0), open=(0.4, 0.4),
    )
    lean = pose(  # Çeneyi tutup eğilerek bakar.
        rooted, hips=(-0.02, 0, 0.90), chest_turn=(-40, 20, 0), head_turn=(-16, 18, 8), rhand=(0.27, -0.14, 1.36), relbow=(0.1, -0.35, -1), rpalm=(-1, 0.2, 0.2), open=(0.4, 0.3), shrug=(4, 6),
    )
    nod = lambda deep: shifted(lean, hips=(0, 0, 0.02), chest_turn=(-4, -10, 0), head_turn=(-6, deep, -8), rhand=(-0.06, -0.02, 0.03))
    proud = pose(  # Beğendi: başparmağı yerine açık eliyle çiçeği gösterir.
        rooted, chest_turn=(-54, -4, 0), head_turn=(-40, 4, 0), rhand=(0.46, -0.44, 1.18), relbow=(-0.2, -0.8, -0.6), rpalm=(0.2, 0, 1), open=(0.4, 1),
    )
    return [(0, g), (13, lift), (20, shifted(lift, hips=(-0.01, 0, 0.02), rfoot=(0, 0, 0.05))), (30, stomp), (42, shifted(stomp, hips=(0, 0, -0.01))), (62, rooted), (92, rooted), (112, lean), (138, shifted(lean, head_turn=(0, -2, -14))),
            (148, nod(-6)), (156, nod(26)), (164, nod(-8)), (172, nod(26)), (180, nod(-6)), (196, proud), (220, proud)]


def finale_late_thunder(g):
    """Şimşek, Geç Gelen Gök Gürültüsü: ışık gibi geçip arkasını döner, parmaklarıyla üçe kadar sayar, kulaklarını kapatır."""
    load = pose(
        g, hips=(-0.12, 0, 0.60), hip_turn=(-40, 30, 0), chest_turn=(-40, 48, 0), head_turn=(-14, 8, 0),
        lhand=(0.34, 0.16, 0.80), rhand=(-0.36, -0.32, 0.86), relbow=(-0.9, -0.3, 0.3), lfoot=(0.24, 0.10, 0), rfoot=(-0.36, -0.12, 0), rstep=(-30, 52), lknee=(1, 0.1, 0.2),
    )
    dash = pose(
        g, hips=(0.10, 0, 0.76), hip_turn=(-14, 34, 0), chest_turn=(-10, 52, 0), head_turn=(-6, 12, 0),
        lhand=(-0.34, 0.30, 1.10), rhand=(-0.36, -0.32, 1.02), lelbow=(-0.8, 0.5, 0.3), relbow=(-0.8, -0.5, 0.3), lpalm=(0, 0, 1), rpalm=(0, 0, 1), open=(1, 1),
        lfoot=(0.52, 0.08, 0.10), lstep=(-6, -14), lknee=(1, 0.1, 0.4), rfoot=(-0.52, -0.10, 0.24), rstep=(-10, 74), rknee=(1, -0.1, 0),
    )
    skid = pose(
        g, hips=(-0.14, 0, 0.58), hip_turn=(-58, 14, 0), chest_turn=(-54, 18, 0), head_turn=(-24, 6, 0),
        lhand=(0.24, 0.46, 0.92), rhand=(-0.34, -0.40, 1.10), lelbow=(-0.1, 0.9, -0.3), relbow=(-0.8, -0.6, 0.2), open=(0.8, 0.8),
        lfoot=(0.52, 0.10, 0), lstep=(-16, -8), lknee=(1, 0.2, 0.5), rfoot=(-0.34, -0.14, 0), rstep=(-70, 8), rknee=(0.8, -0.8, 0.3),
    )
    cool = turned_out(g, hips=(0, 0, 0.94), hip_turn=(-62, 0, -4), chest_turn=(-64, -4, 3), head_turn=(-52, -2, -4), open=(1, 0),
                      lhand=(0.12, 0.17, 1.01), lelbow=(0.3, 1, 0.1), lpalm=(-0.2, -1, 0), rhand=(0.02, -0.42, 1.10), relbow=(-0.5, -0.9, -0.4))
    show = pose(cool, rhand=(-0.30, -0.26, 1.60), relbow=(-0.7, -0.2, -0.9), rpalm=(0.35, -1, 0), shrug=(0, 8), fingers=(1,), head_turn=(-52, -4, 4))
    count = lambda n: [(shifted(pose(show, fingers=(n - 1,)), rhand=(-0.01, 0.02, -0.07), hips=(0, 0, -0.02), head_turn=(0, 4, 0))), pose(show, fingers=(n,)), shifted(pose(show, fingers=(n,)), rhand=(0, 0, -0.015))]
    ears = pose(  # Kulaklarını kapatıp omuzlarını kısar.
        cool, hips=(0, 0, 0.86), chest_turn=(-62, 10, 0), head_turn=(-54, 18, 0), lhand=(0.20, 0.12, 1.47), rhand=(0.02, -0.17, 1.47), lelbow=(0.75, 0.55, 0.05), relbow=(-0.55, -0.85, 0.05),
        lpalm=(-0.8, -0.5, 0), rpalm=(0.8, 0.5, 0), shrug=(26, 26), open=(0.9, 0.9), lfoot=(0.13, 0.08, 0), rfoot=(-0.13, -0.07, 0),
    )
    boom = shifted(ears, hips=(0, 0, -0.06), chest_turn=(0, 7, 0), head_turn=(0, 7, 0))
    glance = pose(cool, head_turn=(-104, 4, 6), chest_turn=(-76, -2, 3))
    one, two, three = count(1), count(2), count(3)
    return [(0, g), (14, load), (22, shifted(load, hips=(-0.03, 0, -0.03))), (26, dash), (32, shifted(dash, hips=(0.03, 0, 0))), (38, skid), (48, shifted(skid, hips=(0.02, 0, 0.01))), (66, cool), (72, cool),
            (78, pose(show, rhand=(-0.24, -0.36, 1.36), fingers=(0,))), (84, one[1]), (100, one[2]), (104, two[0]), (108, two[1]), (124, two[2]), (128, three[0]), (132, three[1]), (143, three[2]),
            (155, ears), (162, ears), (165, boom), (174, ears), (182, ears), (196, glance), (206, glance), (216, cool)]


def finale_rink(g):
    """Ayaz, Buz Pisti: parmağını şıklatıp yeri dondurur, düşen rakibin önüne süzülür ve selam verir."""
    raised = pose(
        g, hips=(0, 0, 0.94), hip_turn=(-60, -2, 0), chest_turn=(-58, -5, 0), head_turn=(-22, -4, 0),
        rhand=(0.34, -0.36, 1.56), relbow=(-0.1, -0.7, -1), rpalm=(-0.6, 0.6, 0), lhand=(-0.14, 0.08, 0.98), lelbow=(-0.3, 1, 0), lpalm=(-1, 0, 0), open=(0.5, 0.75), shrug=(0, 10),
        lfoot=(0.16, 0.07, 0), rfoot=(-0.15, -0.06, 0),
    )
    snap = shifted(raised, hips=(0, 0, -0.02), rhand=(0.09, 0.03, -0.09), chest_turn=(6, 4, 0), head_turn=(0, 4, 0))
    snap["open"] = np.array([0.5, 0.0])
    stand = pose(raised, rhand=(-0.16, -0.02, 1.00), relbow=(-1, -0.6, 0), rpalm=(-1, 0, 0), head_turn=(-24, 2, 0), open=(0.5, 0.5), shrug=(0, 0))
    tilt = shifted(stand, head_turn=(2, 4, 12), chest_turn=(0, 2, 2))
    wince = shifted(stand, head_turn=(-22, 6, -8), shrug=(12, 12), hips=(-0.02, 0, -0.01))
    push = pose(
        g, hips=(0.05, 0, 0.80), hip_turn=(-40, 14, 0), chest_turn=(-36, 20, 0), head_turn=(-14, 2, 0), open=(0.9, 0.9),
        lhand=(0.36, 0.44, 1.10), rhand=(-0.24, -0.52, 1.08), lelbow=(-0.1, 0.9, -0.4), relbow=(-0.7, -0.7, -0.2), lpalm=(0, 0, -1), rpalm=(0, 0, -1),
        lfoot=(0.18, 0.06, 0), rfoot=(-0.42, -0.14, 0), rstep=(-60, 24),
    )
    # Tek ayak üstünde süzülür; öbür bacağı arkada, kolları iki yanda.
    glide = pose(
        g, hips=(0.03, 0.02, 0.93), hip_turn=(-26, 22, 0), chest_turn=(-22, 24, 0), head_turn=(-14, -4, 0), open=(0.9, 0.9),
        lhand=(0.30, 0.66, 1.44), rhand=(0.02, -0.72, 1.36), lelbow=(-0.4, 0.4, -0.7), relbow=(-0.5, -0.4, -0.7), lpalm=(0, 0, -1), rpalm=(0, 0, -1), shrug=(6, 6),
        lfoot=(0.06, 0.03, 0), lstep=(-10, 0), lknee=(1, 0.1, 0), rfoot=(-0.66, -0.16, 0.56), rstep=(-30, 96), rknee=(0.6, -0.6, -0.4),
    )
    twirl = pose(
        glide, hips=(0.0, 0, 0.96), hip_turn=(-40, 0, 0), chest_turn=(-40, -4, 0), head_turn=(-30, -8, 0),
        lhand=(0.26, 0.10, 1.26), rhand=(0.18, -0.24, 1.26), lelbow=(0.1, 0.9, -0.3), relbow=(-0.3, -0.9, -0.3), lpalm=(-1, 0, 0), rpalm=(-1, 0, 0),
        lfoot=(0.02, 0.02, 0.02), lstep=(-20, 30), rfoot=(-0.02, -0.12, 0.36), rstep=(-50, 40), rknee=(1, -0.8, 0.2),
    )
    still = turned_out(g, open=(0.6, 0.9), hips=(0, 0, 0.95), lhand=(-0.14, 0.08, 0.96), lelbow=(-0.3, 1, 0), lpalm=(-1, 0, 0), head_turn=(-34, 0, 0),
                       rhand=(0.18, -0.10, 1.24), relbow=(0.1, -1, -0.5), rpalm=(-1, 0.3, 0), lfoot=(0.12, 0.07, 0), rfoot=(-0.12, -0.05, 0))
    bow = shifted(still, hips=(-0.05, 0, -0.02), hip_turn=(6, 18, 0), chest_turn=(14, 42, 0), head_turn=(8, 36, 0), rhand=(0.11, 0.03, -0.19), lhand=(0, 0, 0.02))
    return [(0, g), (16, raised), (22, shifted(raised, rhand=(-0.02, 0, 0.03))), (26, snap), (32, shifted(snap, rhand=(0.01, 0, -0.02))), (52, stand), (68, stand), (84, tilt), (104, tilt), (120, stand), (130, wince), (134, wince),
            (141, push), (150, glide), (160, glide), (170, twirl), (182, twirl), (192, pose(still, hips=(0, 0, 0.91))), (202, still), (216, bow), (226, bow), (242, still)]


FORGE = dict(  # Kor: alçak ve sağlam, ayakları geniş basar
    GUARD, hips=(-0.01, 0, 0.862), chest_turn=(-42, 13, 0), head_turn=(-14, 10, 0),
    lhand=(0.40, 0.08, 1.33), rhand=(0.22, -0.14, 1.34), lfoot=(0.31, 0.10, 0), rfoot=(-0.28, -0.16, 0),
)
HEAVY = dict(  # Toprak: geniş, ağır
    GUARD, hips=(-0.01, 0, 0.865), hip_turn=(-36, 7, 0), chest_turn=(-28, 16, 0), head_turn=(-12, 10, 0),
    lhand=(0.42, 0.20, 1.22), rhand=(0.26, -0.26, 1.20), lelbow=(0, 0.8, -0.7), relbow=(-0.3, -0.9, -0.7),
    lfoot=(0.28, 0.16, 0), rfoot=(-0.27, -0.20, 0),
)
BREEZE = dict(  # Poyraz: yan ve alçak, eller açık
    GUARD, hips=(-0.03, 0, 0.855), hip_turn=(-62, 2, 0), chest_turn=(-56, 4, 0), head_turn=(-16, 4, 0),
    lhand=(0.52, 0.05, 1.32), rhand=(0.14, -0.18, 1.18), lpalm=(0.5, -1, 0.1), rpalm=(0.3, 0.8, 0.5), open=(1, 1),
    lfoot=(0.35, 0.07, 0), rfoot=(-0.30, -0.11, 0),
)
WAVE = dict(  # Derya: ağırlık arkada, bir eli alçakta bir eli yüksekte
    GUARD, hips=(-0.06, 0, 0.87), hip_turn=(-56, 2, 0), chest_turn=(-56, 2, -3), head_turn=(-16, 4, 0),
    lhand=(0.48, 0.10, 1.14), rhand=(0.10, -0.26, 1.46), lelbow=(0.1, 0.5, -1), relbow=(-0.5, -0.8, -0.5),
    lpalm=(0.4, -0.2, 1), rpalm=(0.8, 0.3, -0.6), open=(1, 1), lfoot=(0.30, 0.07, 0), rfoot=(-0.27, -0.11, 0), lstep=(-14, 8),
)
SPRING = dict(  # Şimşek: dik, dar, topukları havada
    GUARD, hips=(0.01, 0, 0.91), hip_turn=(-50, 3, 0), chest_turn=(-46, 7, 0), head_turn=(-14, 5, 0),
    lhand=(0.37, 0.08, 1.42), rhand=(0.23, -0.13, 1.40), lfoot=(0.22, 0.08, 0), rfoot=(-0.18, -0.11, 0), lstep=(-14, 10), rstep=(-50, 28),
)
PRIDE = dict(  # Ayaz: dimdik, bir eli arkasında
    GUARD, hips=(-0.01, 0, 0.93), hip_turn=(-58, -1, 0), chest_turn=(-56, -3, 0), head_turn=(-18, -2, 0),
    lhand=(0.50, 0.06, 1.24), lelbow=(0.1, 0.4, -1), lpalm=(0.5, -0.3, 0.8), rhand=(-0.17, -0.05, 1.02), relbow=(-1, -0.7, 0),
    rpalm=(-1, 0, 0), open=(1, 0.5), lfoot=(0.24, 0.07, 0), rfoot=(-0.20, -0.09, 0), rstep=(-66, 6),
)

# Özel hareketin kolun veya bacağın uzandığı kareleri.
STRIKES = {quake: [22, 30], bolt: [13, 20]}

# Dövüşçünün kendi güçleri ve kombosu: adı -> hareketi, uzandığı kareler. Adlar `config.ts` içindeki saldırılarla aynıdır.
POWERS = {
    "kor": {
        "knee": (burning_knee, [9, 14]), "firewall": (fire_wall, [14, 20]), "pillar": (fire_pillar, [16, 22]),
        "uppercut": (uppercut, [9, 13]),
    },
    "poyraz": {
        "pull": (wind_pull, [15, 21]), "drift": (drift_back, [4, 20]), "twister": (twister_call, [16, 22]), "whirlkick": (whirl_kick, [9, 13]),
    },
    "derya": {
        "whip": (water_whip, [14, 19]), "backwash": (water_mirror, [4, 30]), "whirlpool": (whirlpool_call, [15, 21]), "swell": (rising_wave, [9, 13]),
    },
    "toprak": {
        "charge": (bull_rush, [18, 38]), "stoneskin": (stone_skin, [10, 15]), "rampart": (raise_wall, [18, 24]), "anvil": (anvil, [11, 15]),
    },
    "simsek": {
        "blink": (blink_strike, [12, 16]), "snare": (lay_snare, [12, 17]), "skybolt": (call_sky, [16, 22]), "flurry": (flurry, [5, 8]), "spark": (spark, [8, 12]),
    },
    "ayaz": {
        "spikes": (raise_spikes, [15, 22]), "glass": (ice_mirror, [6, 24]), "snow": (call_snow, [16, 22]), "icepalm": (ice_palm, [9, 13]),
    },
}

# Bitirişler ve sesiyle efektinin beklediği kareler.
FINALES = {
    "kor": (finale_hot_air, {"slam": 30, "clap": 196}),
    "poyraz": (finale_top, {"gust": 28, "halt": 134}),
    "derya": (finale_ebb, {"rise": 30, "hit": 46, "turn": 108}),
    "toprak": (finale_garden, {"stomp": 30, "bloom": 96}),
    "simsek": (finale_late_thunder, {"dash": 24, "one": 84, "two": 108, "three": 132, "strike": 162}),
    "ayaz": (finale_rink, {"snap": 26, "slip": 48, "glide": 140}),
}

# Her dövüşçünün atışı: adı, hareketi ve kareleri.
THROWS = {
    "kor": ("shoulder", throw_shoulder, SHOULDER),
    "poyraz": ("pinwheel", throw_pinwheel, PINWHEEL),
    "derya": ("breaker", throw_breaker, BREAKER),
    "toprak": ("boulder", throw_boulder, BOULDER),
    "simsek": ("flash", throw_flash, FLASH),
    "ayaz": ("glide", throw_glide, GLIDE),
}
# Hangi atışta tutulanın başına ne geldiği. Herkes herkese atılabildiği için hepsi her dövüşçüde vardır.
HELD = {"shoulder": thrown_shoulder, "pinwheel": thrown_pinwheel, "breaker": thrown_breaker, "boulder": thrown_boulder, "flash": thrown_flash, "glide": thrown_glide}

# Dövüş duruşu, blok, bekleyiş (süresi kare), yumruk, tekme, özel hareket, zafer, tanıtım.
STYLES = {
    "kor": (FORGE, BLOCK, (idle_weave, 92), punch_cross, kick_push, ember, win_roar, enter_fists),
    "poyraz": (BREEZE, PARRY, (idle_breeze, 128), punch_palm, kick_side, gale, win_salute, enter_breath),
    "derya": (WAVE, PARRY, (idle_wave, 136), punch_whip, kick_arc, tide, win_flow, enter_wave),
    "toprak": (HEAVY, BLOCK, (idle_heave, 148), punch_hammer, kick_stomp, quake, win_stand, enter_stomp),
    "simsek": (SPRING, BLOCK, (idle_bounce, 48), punch_jab, kick_snap, bolt, win_point, enter_hop),
    "ayaz": (PRIDE, PARRY, (idle_still, 160), punch_blade, kick_straight, frost, win_cuffs, enter_bow),
}


def clips(name):
    """Hareket adı -> (kareler, bilgi). Bilgi oyuna public/models/*.json olarak gider."""
    guard, block, (waiting, frames), punching, kicking, special, cheer, entrance = STYLES[name]
    g, crouch = pose(guard), pose(CROUCH, open=guard["open"])
    win, win_loop = cheer(g)
    perform, moments = FINALES[name]
    _, throwing, at = THROWS[name]
    return {
        "idle": (swaying(g, frames, waiting), {"loop": 0}),
        "tired": (tired(g), {"loop": 0}),
        "walk": (walk(g, 26, 1.17, 1), {"loop": 0, "stride": 1.17}),
        "back": (walk(g, 28, 0.98, -1), {"loop": 0, "stride": 0.98}),
        "dash": (dash(g), {}),
        "backdash": (back_dash(g), {}),
        "crouch": (idle(crouch), {"loop": 0}),
        "block": (idle(pose(block)), {"loop": 0}),
        "blockHit": (block_hit(block), {"snap": 2}),
        "jump": (jump(g), {}),
        "punch": (punching(g), {"strike": [5, 8]}),
        "kick": (kicking(g), {"strike": [10, 14]}),
        "lowKick": (low_kick(crouch), {"strike": [7, 10]}),
        "airKick": (air_kick(g), {"strike": [6, 18]}),
        "hook": (hook(g), {"strike": [6, 9]}),
        "finisher": (finisher(g), {"strike": [10, 14]}),
        "grab": (grab(g), {"strike": [8, 11]}),
        # `mirror`: oyun dövüşçüyü bu karede aynalar; hareket de o kareden sonra aynanın tersine yazılır.
        "throw": (throwing(g), {**({"mirror": at["turn"]} if "turn" in at else {}), "moments": {"lift": at["lift"], "land": LAND}}),
        **{kind: (held(g), {}) for kind, held in HELD.items()},
        "special": (special(g), {"strike": STRIKES.get(special, [18, 26])}),
        **{power: (move(g), {"strike": strike}) for power, (move, strike) in POWERS.get(name, {}).items()},
        "hitHead": (hit_head(g), {"snap": 3}),
        "hitBody": (hit_body(g), {"snap": 3}),
        "hitLeg": (hit_leg(g), {"snap": 3}),
        "knockdown": (knockdown(g), {"snap": 4, "impact": 22}),
        "rise": (rise(g), {}),
        "entrance": (entrance(g), {}),
        "win": (win, {"loop": win_loop}),
        "dizzy": (dizzy(g), {"snap": 3, "loop": 28}),
        "float": (float_up(g), {"loop": 72}),
        "spin": (whirled(g), {"loop": 0}),
        "reel": (staggering(g), {}),
        "adrift": (swept(g), {}),
        "buried": (planted(g), {"loop": 150}),
        "jolt": (jolted(g), {"loop": 0}),
        "slip": (slipping(g), {}),
        "finale": (perform(g), {"moments": moments}),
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
        if p["flip"][0]:
            over, center = rx(p["flip"][0]), blender(p["hips"]) * s
            turns = {name: over @ now for name, now in turns.items()}
            places = {name: center + over @ (at - center) for name, at in places.items()}
        return turns, places
