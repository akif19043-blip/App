"""Kabartma ve işleme desenleri: alev biçiminde kıvrılan dallar. Hepsi formülden çıkar, hazır resim kullanılmaz."""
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


@functools.cache
def branch():
    """Desenin bir boyu: yarısı (x: 0 orta, 1 kenar; y: 0-1, uç uca eklenir)."""
    parts = [curl((0.50, 0.46), 0.36, 205, 1.35, 0.052), curl((0.36, 0.93), 0.20, -80, 1.15, 0.042, -1),
             tongue((0.10, 0.02), 74, 0.42, 0.055, 38), tongue((0.84, 0.36), 62, 0.40, 0.062, 62), tongue((0.72, 0.74), 40, 0.30, 0.050, 80),
             tongue((0.16, 0.62), 118, 0.26, 0.042, -60), tongue((0.62, 0.12), -8, 0.34, 0.052, 75), tongue((0.03, 0.40), 88, 0.34, 0.050, 0)]
    return np.vstack([p + [0, k, 0] for p in parts for k in (-1, 0, 1)])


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


def scroll(x, y, size):
    """Ortadan iki yana açılan alev dalları. x: ortadan uzaklık (1: desenin kenarı), y: boyunca yer (1: bir tekrar).

    size: bir birimin kaç metre ettiği. Döndürdüğü: kenara uzaklık, içeride artı (metre).
    """
    x, y = np.abs(np.asarray(x, dtype=float)), np.asarray(y, dtype=float) % 1
    out = np.full(len(x), -1.0)
    here = x < 1.15
    if here.any():
        out[here] = -_far(branch(), x[here], y[here]) * size
    return out
