"""Kabartma ve işleme desenleri: alev, kırağı, şimşek, taş oyma, dalga ve rüzgâr. Hepsi formülden çıkar, hazır resim kullanılmaz."""
import functools

import numpy as np
from mathutils.kdtree import KDTree


def curl(middle, size, start, turns, wide, way=1, count=180):
    """İçine kıvrılan dal: (x, y, yarı kalınlık) noktaları."""
    s = np.linspace(0, 1, count)
    angle = np.radians(start) + way * 2 * np.pi * turns * s
    r = size * (1 - 0.86 * s ** 0.85)
    half = wide * (0.35 + 0.65 * np.sin(np.pi * np.clip(s * 0.9 + 0.12, 0, 1)))
    end = np.exp(-((s - 1) / 0.04) ** 2) * wide * 0.55  # Dalın ucu yuvarlak bir topuzdur.
    return np.column_stack([middle[0] + r * np.cos(angle), middle[1] + r * np.sin(angle), half + end])


def tongue(root, way, length, wide, bend, count=70):
    """Alev dili: kökü dolgun, ucu sivri ve kıvrık."""
    s = np.linspace(0, 1, count)
    angle = np.radians(way) + np.radians(bend) * s
    step = length / count
    x, y = root[0] + np.cumsum(np.cos(angle)) * step, root[1] + np.cumsum(np.sin(angle)) * step
    return np.column_stack([x, y, wide * np.sin(np.pi * np.clip(0.18 + 0.82 * s, 0, 1)) ** 0.8 * (1 - s) ** 0.35])


def stroke(a, b, wide, end=None, count=60):
    """Düz çizgi; `end` verilirse öbür ucunda o kalınlığa iner."""
    s = np.linspace(0, 1, count)[:, None]
    path = np.asarray(a, dtype=float) * (1 - s) + np.asarray(b, dtype=float) * s
    return np.column_stack([path, wide + ((wide if end is None else end) - wide) * s])


def line(points, wide, end=None):
    """Köşeli çizgi."""
    ends = np.linspace(wide, wide if end is None else end, len(points))
    return np.vstack([stroke(a, b, i, j) for a, b, i, j in zip(points, points[1:], ends, ends[1:])])


def flame():
    return [curl((0.50, 0.46), 0.36, 205, 1.35, 0.052), curl((0.36, 0.93), 0.20, -80, 1.15, 0.042, -1),
            tongue((0.10, 0.02), 74, 0.42, 0.055, 38), tongue((0.84, 0.36), 62, 0.40, 0.062, 62), tongue((0.72, 0.74), 40, 0.30, 0.050, 80),
            tongue((0.16, 0.62), 118, 0.26, 0.042, -60), tongue((0.62, 0.12), -8, 0.34, 0.052, 75), tongue((0.03, 0.40), 88, 0.34, 0.050, 0)]


def frost():
    """Kırağı: ortadaki sapın iki yanına 60 derecede açılan iğneler, kenarda baklava biçiminde kristaller."""
    way = lambda angle, r: np.array([np.cos(np.radians(angle)), np.sin(np.radians(angle))]) * r
    out = [stroke((0, 0), (0, 1), 0.030)]
    for y, long in ((0.05, 0.86), (0.38, 0.52), (0.62, 0.34)):
        root = np.array([0.0, y])
        out.append(stroke(root, root + way(35, long), 0.034, 0.012))
        for t in (0.34, 0.55, 0.75):
            twig = root + way(35, long * t)
            for angle in (95, -25):
                out.append(stroke(twig, twig + way(angle, 0.30 * long * (1.05 - t)), 0.022, 0.006))
    for x, y, size in ((0.86, 0.72, 0.11), (0.46, 0.80, 0.055), (0.88, 0.22, 0.065)):
        out += [stroke((x, y - size * 1.5), (x, y + size * 1.5), size * 0.10, size * 0.10), line([(x, y - size * 1.5), (x + size * 0.8, y), (x, y + size * 1.5), (x - size * 0.8, y), (x, y - size * 1.5)], 0.018)]
    return out


def shard():
    """Kırağının levhaya dövülen sade hâli: kalın sap, üç çift dal, uçlarında baklava."""
    way = lambda angle, r: np.array([np.cos(np.radians(angle)), np.sin(np.radians(angle))]) * r
    out = [stroke((0, 0), (0, 1), 0.050)]
    for y, long in ((0.04, 0.78), (0.40, 0.56)):
        root = np.array([0.0, y])
        out.append(stroke(root, root + way(34, long), 0.062, 0.030))
        twig = root + way(34, long * 0.52)
        out += [stroke(twig, twig + way(94, 0.22 * long / 0.78), 0.044, 0.014), stroke(twig, twig + way(-26, 0.26 * long / 0.78), 0.044, 0.014)]
    return out + [stroke((0.84, 0.66), (0.84, 0.80), 0.012, 0.078), stroke((0.84, 0.94), (0.84, 0.80), 0.012, 0.078)]


def bolt():
    """Şimşek: yana doğru inen, keskin köşeli iri bir kol ve yanında küçüğü."""
    big = lambda points, widths: np.vstack([stroke(p, q, i, j) for p, q, i, j in zip(points, points[1:], widths, widths[1:])])
    return [big([(0.12, 1.02), (0.40, 0.60), (0.22, 0.56), (0.58, 0.20), (0.44, 0.17), (0.74, -0.10)], (0.012, 0.085, 0.060, 0.075, 0.050, 0.006)),
            big([(0.74, 0.98), (0.88, 0.74), (0.78, 0.71), (0.98, 0.44)], (0.008, 0.050, 0.038, 0.005))]


def carve():
    """Taş oyma: iç içe köşeli kıvrımlar ve basamaklar."""
    w = 0.040
    return [line([(0.0, 0.08), (0.80, 0.08), (0.80, 0.62), (0.26, 0.62), (0.26, 0.26), (0.60, 0.26), (0.60, 0.44), (0.44, 0.44)], w), line([(0.0, 0.26), (0.09, 0.26), (0.09, 0.78), (0.96, 0.78), (0.96, 0.08)], w),
            line([(0.0, 0.94), (0.28, 0.94), (0.40, 0.86)], w * 0.8), line([(0.52, 0.94), (0.96, 0.94)], w * 0.8)]


def wave():
    """Dalga: tepesi kıvrılan iri dalgalar, altında iç içe yaylar, aralarında damla."""
    arc = lambda x, y, r, a, b, wide: np.column_stack([x + r * np.cos(np.radians(np.linspace(a, b, 90))), y + r * np.sin(np.radians(np.linspace(a, b, 90))), wide * np.sin(np.pi * np.linspace(0.08, 0.95, 90)) ** 0.5])
    out = [curl((0.60, 0.52), 0.26, -60, 1.25, 0.050), curl((0.14, 0.98), 0.22, 200, 1.15, 0.042, -1)]
    out += [arc(0.18, 0.10, r, -8, 150, 0.030) for r in (0.62, 0.47, 0.32)]
    out += [arc(0.98, 0.72, r, 95, 215, 0.026) for r in (0.34, 0.22)]
    return out + [tongue((0.34, 0.74), 60, 0.16, 0.040, 10), tongue((0.90, 0.30), 100, 0.12, 0.034, 0), tongue((0.02, 0.44), 88, 0.16, 0.036, 0)]


def gust():
    """Rüzgâr: uzun kuyruklu sarmallar; kuyruk sarmalın tepesinden geriye savrulur."""
    out = []
    for x, y, r, way, tail, rise in ((0.56, 0.26, 0.25, -1, 0.56, 0.24), (0.44, 0.76, 0.18, 1, 0.56, -0.16), (0.90, 0.58, 0.085, -1, 0.34, 0.10), (0.10, 0.98, 0.07, 1, 0.30, 0.06)):
        out.append(curl((x, y), r, 90, 1.45, 0.038 * (r / 0.25) ** 0.4, way))
        s = np.linspace(0, 1, 120)
        out.append(np.column_stack([x + way * tail * s, y + r + rise * s ** 2, 0.026 * (1 - s) ** 0.7 + 0.003]))
    return out


def bar(x, y, a, b, wide, end=None):
    """İki nokta arasındaki kalın çizgi; içeride artı. Damgalar bununla çizilir. end: öbür ucundaki kalınlığı."""
    a, d = np.asarray(a, dtype=float), np.subtract(b, a).astype(float)
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1)
    return wide + ((wide if end is None else end) - wide) * t - np.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t)


@functools.cache
def branch(kind):
    """Desenin bir boyu: yarısı (x: 0 orta, 1 kenar; y: 0-1, uç uca eklenir)."""
    return np.vstack([p + [0, k, 0] for p in {"flame": flame, "frost": frost, "shard": shard, "bolt": bolt, "carve": carve, "wave": wave, "gust": gust}[kind]() for k in (-1, 0, 1)])


def _far(points, x, y):
    """Noktaların desene uzaklığı; içeride eksi."""
    tree = KDTree(len(points))
    for i, (a, b, half) in enumerate(points.tolist()):
        tree.insert((a, b, -half), i)
    tree.balance()
    # Yakın noktalar birlikte sorulur.
    grid = np.round(np.column_stack([x, y]) / 0.006).astype(np.int64)
    _, first, where = np.unique(grid @ [1, 1 << 24], return_index=True, return_inverse=True)
    out = np.empty(len(first))
    for k, i in enumerate(first):
        q = (float(x[i]), float(y[i]), 0.0)
        out[k] = min(np.hypot(q[0] - co[0], q[1] - co[1]) + co[2] for co, _, _ in tree.find_n(q, 3))
    return out[where.ravel()]


def scroll(x, y, size, kind="flame"):
    """Ortadan iki yana açılan desen. x: ortadan uzaklık (1: desenin kenarı), y: boyunca yer (1: bir tekrar).

    size: bir birimin kaç metre ettiği. Döndürdüğü: kenara uzaklık, içeride artı (metre).
    """
    x, y = np.abs(np.asarray(x, dtype=float)), np.asarray(y, dtype=float) % 1
    out = np.full(len(x), -1.0)
    here = x < 1.15
    if here.any():
        out[here] = -_far(branch(kind), x[here], y[here]) * size
    return out
