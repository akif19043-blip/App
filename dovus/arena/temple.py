"""Yanardağ Eteği'nin taş yapıları: dövüş alanı, taç kapı, duvarlar, sütunlar, kümbetler ve zincirler.

Hepsi burada sayılarla kurulur; hazır model yoktur. Oymalar yüzeyin gerçek kabartısıdır, ışık ve gölge onlardan gelir.
Alanın ortasındaki arma oyunun logosudur: altı gücün altı kıymığı.

Uzunluklar metre. Kamera (0, 0, 1.6) noktasında ve +Y'ye bakar; dövüşçüler y = 5'tedir.
"""
import math

import bpy
import numpy as np
from mathutils import Quaternion, Vector

FIGHT = (0.0, 5.0)
FLOOR_END = 13.0
TERRACE = 0.7
LAVA = -0.42
# Sütunlardan uzanan demirler: x (içerideki ucu), y, yükseklik. Bayrakları oyun asar (`src/render/banners.ts`).
HANGERS = ((-3.35, 11.2, 3.9), (3.35, 11.2, 3.9))
PORTAL_AT, PORTAL_SCALE = 22.0, 0.78
# Dövüş alanının arkasındaki sütunlar: x, y, boy.
COLUMNS = ((-4.9, 11.2, 5.8), (4.9, 11.2, 5.8), (-10.2, 12.0, 5.8), (10.4, 12.0, 2.3))
# Taç kapının iki yanında, setin üstündeki ateş çanakları; alevlerini oyun yakar (`src/render/braziers.ts`).
BOWLS = ((-5.3, 19.7), (5.3, 19.7))


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hash2(i, j, seed=0.0):
    v = np.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453
    return v - np.floor(v)


def value_noise(x, y, seed=0.0):
    i, j = np.floor(x), np.floor(y)
    u, v = x - i, y - j
    u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    a, b = hash2(i, j, seed), hash2(i + 1, j, seed)
    c, d = hash2(i, j + 1, seed), hash2(i + 1, j + 1, seed)
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v


def fractal(x, y, seed=0.0, octaves=5):
    """0 ile 1 arası pürüz."""
    total, power, reach = 0, 0.5, 0
    for k in range(octaves):
        total = total + power * value_noise(x * 2 ** k + 17 * k, y * 2 ** k - 9 * k, seed + k)
        reach += power
        power /= 2
    return total / reach


def cracks(x, y, size, seed, width=0.012):
    """Taşın ince çatlakları: 1 çatlağın içi."""
    bend = fractal(x / size * 2.1, y / size * 2.1, seed + 3) - 0.5
    line = np.abs(fractal(x / size + bend * 0.6, y / size, seed, 4) - 0.5) * size
    return smooth(width, width * 0.2, line)


def star_lattice(x, y, step, strap):
    """Birbirine geçen şeritlerden altı köşeli yıldızlar. Şeridin yüksekliğini 0-1 verir."""
    height = np.zeros_like(x)
    for k in range(3):
        angle = k * math.pi / 3
        across = x * math.cos(angle) + y * math.sin(angle)
        along = -x * math.sin(angle) + y * math.cos(angle)
        row = np.floor(across / step)
        near = np.abs(across / step - row - 0.5) * step
        # Şerit sırayla öbürünün üstünden ve altından geçer.
        weave = 0.80 + 0.20 * np.sin(along * math.pi * math.sqrt(3) / step + math.pi * row)
        body = np.sqrt(np.clip(1 - (near / strap) ** 2, 0, 1))
        height = np.maximum(height, body * weave)
    return height


def surface(name, x, y, z, material, keep=None, **shades):
    """Izgaradan yüzey kurar. `keep` bırakılacak kareleri, `shades` malzemenin okuduğu değerleri verir."""
    rows, columns = x.shape
    index = np.arange(rows * columns).reshape(rows, columns)
    faces = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], axis=-1).reshape(-1, 4)
    if keep is not None:
        faces = faces[keep[:-1, :-1].ravel()]
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(x.size)
    mesh.vertices.foreach_set("co", np.stack([x, y, z], axis=-1).astype(np.float32).ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    mesh.update(calc_edges=True)
    for key, value in shades.items():
        mesh.attributes.new(key, "FLOAT", "POINT").data.foreach_set("value", np.broadcast_to(value, x.shape).astype(np.float32).ravel())
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def wear(depth, step):
    """Kabartıdan aşınma: çıkıntılar açık (artı), oyuklar koyu (eksi)."""
    soft = depth
    for _ in range(4):
        soft = (soft + np.roll(soft, 2, 0) + np.roll(soft, -2, 0) + np.roll(soft, 2, 1) + np.roll(soft, -2, 1)) / 5
    return np.clip((soft - depth) / (step * 1.6), -1, 1)


def grid(x0, x1, y0, y1, step):
    x, y = np.arange(x0, x1 + step / 2, step), np.arange(y0, y1 + step / 2, step)
    return np.meshgrid(x, y)


def blocks(x, z, course, length, seed=0.0, gap=0.010):
    """Kesme taş örgüsü. Derzin derinliğini, taşın kendi sayısını ve sıra numarasını verir."""
    row = np.floor(z / course)
    shifted = x + hash2(row, 3.0, seed) * length
    cell = np.floor(shifted / length)
    cut = (hash2(cell, row, seed + 1) - 0.5) * 0.35 * length  # Taşların boyu birbirini tutmaz.
    right = (hash2(cell + 1, row, seed + 1) - 0.5) * 0.35 * length
    place = shifted - cell * length
    before = place < cut
    after = place > length + right
    cell = np.where(before, cell - 1, np.where(after, cell + 1, cell))
    edge = np.minimum(np.abs(place - cut), np.abs(place - length - right))
    edge = np.minimum(edge, np.minimum(z - row * course, (row + 1) * course - z))
    joint = smooth(gap * 2.4, gap * 0.6, edge)
    return joint, hash2(cell, row, seed + 5), row


def emblem(x, y):
    """Logodaki altı kıymık (`logo/build.py`), yarıçapı 1. İçini (0-1) ve kenar çizgisine uzaklığı verir."""
    inside, edge = np.zeros(x.shape, dtype=bool), np.full(x.shape, 9.0)
    for i in range(6):
        points = [(r * math.cos(a), r * math.sin(a)) for r, a in ((r, math.radians(d + i * 60 + 90)) for r, d in ((1, 3), (0.9, 30), (1, 57), (0.60, 52), (0.24, 66), (0.52, 22)))]
        own = np.zeros(x.shape, dtype=bool)
        for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
            t = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
            edge = np.minimum(edge, np.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)))
            if ay != by:
                own ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
        inside |= own
    return inside, edge


def floor(material):
    """Kara taş döşeme; ortasında pirinç kakma arma."""
    step = 0.02
    x, y = grid(-15.5, 15.5, -2.2, FLOOR_END, step)
    joint, own, _ = blocks(x, y + 40, 1.18, 1.75, 2.0, 0.011)
    cell_tilt = (own - 0.5) * 0.018
    dx, dy = x - FIGHT[0], y - FIGHT[1]
    far, turn = np.hypot(dx, dy), np.arctan2(dy, dx)
    inside = smooth(3.02, 2.98, far)

    line = lambda distance, width: smooth(width, width * 0.7, np.abs(distance))
    shard, rim = emblem(dx / 2.42, dy / 2.42)
    brass = np.maximum.reduce([line(rim * 2.42, 0.042), line(far - 2.55, 0.05), line(far - 2.95, 0.035)])
    spokes = np.abs(np.sin(turn * 18)) * far / 18
    brass = np.maximum(brass, line(spokes, 0.018) * (far > 2.6) * (far < 2.9))
    brass = brass * smooth(0.30, 0.46, fractal(x * 1.7, y * 1.7, 8.0))  # Yer yer sökülmüş.
    joint = joint * (1 - inside) + inside * smooth(0.02, 0.008, spokes + 9 * (far < 2.6))

    crack = cracks(x, y, 2.6, 4.0, 0.016) * smooth(0.50, 0.62, fractal(x * 0.45, y * 0.45, 21.0))
    rough = fractal(x * 5, y * 5, 6.0) - 0.5
    lift = cell_tilt * (1 - inside) - 0.022 * joint - 0.020 * crack + 0.010 * rough * (1 - brass) + 0.004 * brass + 0.008 * shard * inside
    chip = smooth(0.66, 0.74, fractal(x * 1.9, y * 1.9, 31.0)) * smooth(0.0, 0.08, joint + 0.02)
    lift = lift - 0.012 * chip
    # Arka kenar kırık döküktür, lav hendeğine iner; ortada köprü sürer.
    bank = FLOOR_END - 0.45 - 0.55 * fractal(x * 0.9, x * 0 + 2.0, 12.0)
    drop = smooth(bank, bank + 0.12, y)
    lift = lift - 1.3 * drop
    # Armanın dışında, taşı yaran kor damarlar: derin, ince ve dallı.
    vein = cracks(x, y, 5.2, 47.0, 0.030) * smooth(3.0, 3.5, far) * smooth(0.36, 0.50, fractal(x * 0.30 + 5, y * 0.30, 40.0))
    lift = lift - 0.03 * vein
    hot = vein * (0.45 + 0.9 * fractal(x * 2.2, y * 2.2, 51.0)) * (1 - drop)
    return surface("doseme", x, y, lift, material, kenar=wear(-lift, step) * (1 - drop), ton=0.80 + 0.40 * own * (1 - inside) + inside * (0.62 * shard - 0.05), pirinc=brass, kor=hot)


def bridge(material):
    step = 0.03
    x, y = grid(-2.1, 2.1, FLOOR_END - 1.2, 17.2, step)
    joint, own, _ = blocks(y + 7, x + 20, 0.84, 1.1, 5.0, 0.012)
    edge = smooth(1.95 - 0.12 * fractal(y * 2, y * 0, 3.0), 2.08, np.abs(x))
    lift = 0.02 + (own - 0.5) * 0.02 - 0.024 * joint + 0.012 * (fractal(x * 5, y * 5, 9.0) - 0.5) - 1.2 * edge
    return surface("kopru", x, y, lift, material, kenar=wear(-lift, step), ton=0.8 + 0.4 * own, pirinc=0, kor=0)


def steps(material):
    """Taç kapıya çıkan basamaklar ve üstündeki set."""
    count, tread, high = 5, 0.42, TERRACE / 5
    # Basamağın yan kesiti: y, z, dik yüz mü, basamağın sayısı, burnuna uzaklık.
    path = [(17.0, z, 1, 0, 1) for z in np.linspace(LAVA, -0.02, 16)]
    for k in range(count):
        path += [(17.0 + k * tread, (k + t) * high, 1, k + 1, (1 - t) * high) for t in np.linspace(0, 1, 10)]
        path += [(17.0 + (k + t) * tread, (k + 1) * high, 0, k + 1, t * tread) for t in np.linspace(0.03, 1, 18)]
    path.append((PORTAL_AT + 1.5, TERRACE, 0, count, 1))
    path = np.array(path)
    parts = []
    x, row = np.meshgrid(np.arange(-4.4, 4.41, 0.022), np.arange(len(path)))
    y, z, upright, number, nose = (path[row, i] for i in range(5))
    slab = (x + 20 + hash2(number, 2.0, 4.0) * 1.3) / 1.3
    own = hash2(np.floor(slab), number, 6.0)
    joint = smooth(0.020, 0.006, np.abs(slab - np.round(slab)) * 1.3)
    bite = 0.05 * smooth(0.52, 0.75, fractal(x * 2.3, number * 7.0, 13.0)) * smooth(0.12, 0.0, nose)
    deep = 0.02 * joint + bite + 0.016 * fractal(x * 6, y * 6 + z * 6, 15.0) + 0.012 * own
    edge = 0.75 * smooth(0.045, 0.0, nose) - 0.9 * joint - 0.7 * smooth(0.05, 0.0, high - nose) * upright * (number > 0)
    parts.append(surface("basamak", x, y + deep * upright, z - deep * (1 - upright), material, kenar=edge, ton=0.85 + 0.45 * own + 0.2 * (1 - upright), pirinc=0, kor=0))
    # Setin merdiven dışındaki ön yüzü.
    for side in (-1, 1):
        gx, gz = grid(4.4, 17.0, LAVA, TERRACE, 0.03)
        joint, own, _ = blocks(gx, gz + 3, 0.40, 0.95, 6.0 + side)
        out = 0.03 * own - 0.03 * joint + 0.03 * (fractal(gx * 4, gz * 4, 17.0 + side) - 0.5) + 0.07 * smooth(TERRACE - 0.16, TERRACE - 0.12, gz)
        parts.append(surface("set", side * gx, 18.3 - out, gz, material, kenar=wear(-out, 0.03), ton=0.7 + 0.5 * own, pirinc=0, kor=0))
        tx, ty = grid(4.3, 17.0, 18.2, PORTAL_AT + 1.5, 0.08)
        parts.append(surface("ust", side * tx, ty, TERRACE + 0.02 * fractal(tx, ty, 3.0), material, kenar=0, ton=0.95, pirinc=0, kor=0))
    return parts


def portal(material):
    """Taç kapı: iç içe kuşaklar, mukarnaslı sivri kemer ve içinden ışık gelen kapı."""
    step = 0.0125
    x, z = grid(-3.3, 3.3, 0, 8.4, step)
    ax = np.abs(x)
    edge = np.minimum(3.3 - ax, 8.4 - z)
    side = 3.3 - ax < 8.4 - z
    along = np.where(side, z, x)
    out = np.zeros_like(x)  # Artı: öne çıkar.
    bulge = lambda a, b: np.sqrt(np.clip(1 - ((edge - (a + b) / 2) / ((b - a) / 2)) ** 2, 0, 1))
    band = lambda a, b: (edge >= a) & (edge < b)

    out += 0.13 * bulge(0.0, 0.26) - 0.07 * band(0.26, 0.34)
    stars = star_lattice(x, z, 0.39, 0.052)
    out += band(0.34, 1.14) * (-0.055 + 0.075 * stars) - 0.07 * band(1.14, 1.22)
    rope = np.sin(along * 2 * math.pi / 0.30 + (edge - 1.35) * 14)
    out += bulge(1.22, 1.48) * (0.075 + 0.03 * rope) - 0.07 * band(1.48, 1.55)
    wave = np.abs(((along / 0.34) % 1) * 2 - 1) * 0.24
    zigzag = np.maximum(smooth(0.035, 0.022, np.abs(edge - 1.58 - wave)), smooth(0.035, 0.022, np.abs(edge - 1.82 + wave)))
    out += band(1.55, 1.86) * (-0.05 + 0.06 * zigzag) - 0.06 * band(1.86, 1.92)

    # Sivri kemer: iki daire yayının kesişimi.
    half, spring, radius = 1.18, 3.7, 2.55
    rise = np.clip(z - spring, 0, None)
    span = np.where(z < spring, half, np.sqrt(np.clip(radius ** 2 - rise ** 2, 0, None)) - (radius - half))
    niche = (ax < span) & (edge > 1.92)
    panel = (edge > 1.92) & ~niche
    out += panel * (-0.02 + 0.045 * star_lattice(x, z - 0.1, 0.25, 0.034))
    rim = smooth(0.13, 0.09, np.abs(ax - span - 0.075)) * (edge > 1.92) * (z > 0)
    out += rim * 0.05
    for bx in (-0.93, 0.93):
        far = np.hypot(x - bx, z - 5.95) / 0.17
        out = np.where(far < 1, 0.17 * np.sqrt(np.clip(1 - far ** 2, 0, 1)) + 0.03, out)

    deep = np.full_like(x, 0.95)
    tier_height, tiers = 0.34, 6
    level = np.clip(np.floor((z - spring) / tier_height), 0, tiers - 1)
    part = np.clip((z - spring) / tier_height - level, 0, 1)
    count = 8 - level
    width = np.sqrt(np.clip(radius ** 2 - (level * tier_height) ** 2, 0, None)) - (radius - half)
    place = np.abs((((x / np.maximum(width, 0.05) + 1) / 2 * count + 0.5 * (level % 2)) % 1) * 2 - 1)
    here, above = 0.95 * (1 - level / tiers) ** 0.8, 0.95 * np.clip(1 - (level + 1) / tiers, 0, 1) ** 0.8
    scoop = smooth(-0.04, 0.05, part - 0.92 * (1 - place ** 1.7))
    muqarnas = here + (above - here) * scoop - 0.05 * (1 - scoop) * place ** 2
    deep = np.where(z > spring, muqarnas, deep)
    deep = np.where((z > spring - 0.26) & (z < spring), 0.95 - 0.07 * (0.6 + 0.4 * np.sin(x * 40)), deep)
    out = np.where(niche, -deep, out)

    # Kapı: iki yanı sütunceli, üstü basık kemer.
    door_half, door_top = 0.74, 2.45
    arch = door_top + 0.30 * np.sqrt(np.clip(1 - (x / door_half) ** 2, 0, 1))
    door = (ax < door_half) & (z < arch)
    frame = niche & ~door & (z < 3.3)
    out = np.where(frame, out + 0.10 * smooth(0.20, 0.14, np.maximum(ax - door_half, z - arch)) + 0.05 * smooth(3.12, 3.16, z), out)

    joint, own, _ = blocks(x, z, 0.52, 1.05, 7.0, 0.006)
    chips = smooth(0.62, 0.72, fractal(x * 2.2, z * 2.2, 23.0)) * 0.05 + cracks(x, z, 2.2, 14.0, 0.014) * 0.03
    out = out - 0.012 * joint - chips * (~niche) + 0.012 * (fractal(x * 9, z * 9, 19.0) - 0.5)
    keep = ~door & (z < 8.4 - 1.5 * smooth(1.0, 3.3, x) * fractal(x * 1.3, x * 0 + 4, 9.0) - 0.15 * fractal(x * 3, x * 0, 2.0))
    s = PORTAL_SCALE
    obj = surface("kapi", x * s, PORTAL_AT - out * s, z * s + TERRACE, material, keep, kenar=wear(-out, step), ton=0.85 + 0.35 * own, pirinc=0, kor=0)
    # Kalınlığı: iki yan yüz.
    sides = []
    for sign in (-1, 1):
        gy, gz = grid(-0.05, 1.7, 0, 8.4 if sign < 0 else 7.3, 0.04)
        joint, own, _ = blocks(gy, gz, 0.52, 1.0, 8.0)
        sides.append(surface("yan", np.full_like(gy, sign * 3.3) * s - sign * 0.02 * joint, PORTAL_AT + gy * s, gz * s + TERRACE, material, kenar=-joint * 0.5, ton=0.8 + 0.4 * own, pirinc=0, kor=0))
    return [obj, *sides]


def wall(material, side):
    """Taç kapının yanındaki yıkık duvar: sağır sivri kemerler, üst sıraları dökülmüş."""
    step = 0.02
    s = PORTAL_SCALE
    x, z = grid(0, 13.5, 0, 5.2, step)
    joint, own, row = blocks(x, z, 0.46, 0.98, 10.0 + side, 0.010)
    bay = (x % 2.7) - 1.35
    rise = np.clip(z - 1.9, 0, None)
    span = np.where(z < 1.9, 0.80, np.sqrt(np.clip(1.7 ** 2 - rise ** 2, 0, None)) - 0.90)
    inset = np.abs(bay) < span
    out = 0.035 * own - 0.028 * joint + 0.035 * (fractal(x * 4, z * 4, 5.0 + side) - 0.5)
    out = np.where(inset, out * 0.6 - 0.30, out) + 0.06 * smooth(0.11, 0.07, np.abs(np.abs(bay) - span - 0.09)) * (z < 3.3)
    out += 0.10 * smooth(3.52, 3.56, z) * smooth(3.80, 3.76, z)
    lattice = star_lattice(x, z, 0.30, 0.04) * (z > 3.86) * (z < 4.5)
    out += 0.05 * lattice
    # Yıkık çizgi taşları bütün bütün götürür.
    high = 5.4 - 3.4 * fractal(np.floor(x / 0.49) * 0.21 + 3 * side, row * 0 + 6.0, 33.0) * smooth(0.5, 3.0, x) - 1.1 * smooth(8, 13, x)
    keep = (row + 0.5) * 0.46 < high
    return surface("duvar", side * (x + 3.3) * s, PORTAL_AT + 0.45 - out, z * s + TERRACE, material, keep, kenar=wear(-out, step), ton=0.7 + 0.5 * own, pirinc=0, kor=0)


def column(material, x, y, tall, seed):
    """Sekizgen kaide, burma yivli gövde, mukarnas başlık. Kısa olanı kırıktır."""
    broken = tall < 4
    turn = np.linspace(0, 2 * np.pi, 361)
    up = np.arange(0, tall + 0.006, 0.0125)
    a, z = np.meshgrid(turn, up)
    octagon = 1 / np.cos((a + np.pi / 8) % (np.pi / 4) - np.pi / 8)
    shaft = 0.36 + 0.020 * np.abs(np.sin(a * 7 + z * 2.3)) ** 0.7 + 0.012 * star_lattice(a * 0.4, z, 0.20, 0.03) * (z > 2.3) * (z < 3.1)
    radius = np.where(z < 0.42, 0.56 * octagon * 0.96, shaft)
    ring = lambda at, size: size * np.sqrt(np.clip(1 - ((z - at) / (size * 1.1)) ** 2, 0, 1))
    radius += ring(0.50, 0.11) + ring(0.70, 0.07) + ring(2.22, 0.055) + ring(3.18, 0.055)
    if not broken:
        crown = np.clip((z - (tall - 0.95)) / 0.95, 0, 1)
        tier = np.floor(crown * 3)
        cup = np.abs(((a / (2 * np.pi) * 16 + 0.5 * (tier % 2)) % 1) * 2 - 1)
        radius += (crown > 0) * (0.10 * tier + 0.10 * smooth(-0.05, 0.05, crown * 3 - tier - 0.9 * (1 - cup ** 1.7)))
        radius += ring(tall - 1.0, 0.07)
    drum = np.abs((z / 1.36) % 1 - 0.0)
    joint = smooth(0.012, 0.004, np.minimum(drum, 1 - drum) * 1.36)
    # Pürüz çepeçevre dolanır; iki ucu birbirini tutsun diye açı yerine çember kullanılır.
    round_x, round_y = 1.3 * np.cos(a) + 5, 1.3 * np.sin(a) + 5
    around = lambda fine, more: fractal(round_x * fine + z * 0.31 * fine, round_y * fine + z * fine, more)
    chip = 0.07 * smooth(0.60, 0.74, around(1.3, seed)) + 0.03 * cracks(round_x * 0.36 + z * 0.12, round_y * 0.36 + z, 1.6, seed + 6, 0.012)
    radius -= 0.018 * joint + chip - 0.014 * (around(6.0, seed + 2) - 0.5)
    keep = z < tall - (0.75 * fractal(np.cos(a) * 1.4 + 3, np.sin(a) * 1.4 + 3, seed) if broken else 0)
    side = surface("sutun", x + radius * np.cos(a), y + radius * np.sin(a), z, material, keep, kenar=wear(-radius, 0.0125) * 0.8, ton=0.9 + 0.25 * hash2(np.floor(z / 1.36), seed), pirinc=0, kor=0)
    gx, gy = grid(-0.5, 0.5, -0.5, 0.5, 0.02)
    far = np.hypot(gx, gy)
    at = tall - (0.75 * fractal(gx * 3 + 3, gy * 3 + 3, seed) + 0.03 if broken else 0.0)
    cap = surface("tepe", x + gx, y + gy, at + 0 * gx, material, far < (0.36 if broken else 0.5), kenar=0, ton=1.1, pirinc=0, kor=0)
    return [side, cap]


def tomb(material, x, y, size, seed):
    """Uzaktaki kümbet: silindir gövde, konik külah."""
    turn = np.linspace(0, 2 * np.pi, 241)
    up = np.linspace(0, 1, 260)
    a, t = np.meshgrid(turn, up)
    bay = np.abs(((a / (2 * np.pi) * 12) % 1) * 2 - 1)
    body = t < 0.58
    wide = np.where(body, 1.0 + 0.10 * (t < 0.07) + 0.07 * (t > 0.54), 1.13 * np.clip(1 - (t - 0.58) / 0.42, 0, 1))
    arch = (bay < 0.62 * np.sqrt(np.clip(1 - np.clip((t - 0.34) / 0.14, 0, 1) ** 2, 0, 1))) & (t > 0.10) & body
    wide = wide - 0.055 * arch - 0.03 * (~body) * (np.abs(bay - 1) < 0.12)
    wide = wide * (1 - 0.05 * smooth(0.55, 0.8, fractal(a * 2, t * 9, seed)))
    return surface("kumbet", x + size * wide * np.cos(a), y + size * wide * np.sin(a), t * size * 3.5, material, kenar=0, ton=0.9 + 0.2 * hash2(np.floor(t * 34), seed), pirinc=0, kor=0)


def chain(material, a, b, sag, link=0.115):
    """İki nokta arasında sarkan demir zincir."""
    a, b = np.array(a, float), np.array(b, float)
    count = max(4, round(np.linalg.norm(b - a) * 1.06 / (link * 1.32)))
    made = []
    at = lambda t: a + (b - a) * t - np.array([0, 0, 4 * sag * t * (1 - t)])
    for i in range(count):
        t = (i + 0.5) / count
        way = at(min(1, t + 0.5 / count)) - at(max(0, t - 0.5 / count))
        bpy.ops.mesh.primitive_torus_add(major_segments=16, minor_segments=6, major_radius=link * 0.5, minor_radius=link * 0.13, location=at(t))
        ring = bpy.context.object
        ring.scale = (1.55, 1, 1)
        quat = Vector(way).to_track_quat("X", "Z")
        ring.rotation_mode = "QUATERNION"
        ring.rotation_quaternion = quat @ Quaternion((1, 0, 0), math.pi / 2 * (i % 2) + 0.2)
        ring.data.materials.append(material)
        ring.data.polygons.foreach_set("use_smooth", [True] * len(ring.data.polygons))
        made.append(ring)
    return made


def hanger(iron, x, y, z):
    """Sütundan içeri uzanan demir çubuk, ucunda topuz ve altında dayanak."""
    root = math.copysign(4.55, x)
    made = []
    for a, b, thick in (((root, y, z), (x, y, z), 0.028), ((root, y, z - 0.55), (x + (root - x) * 0.45, y, z), 0.018)):
        a, b = Vector(a), Vector(b)
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=thick, depth=(b - a).length, location=(a + b) / 2)
        rod = bpy.context.object
        rod.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
        made.append(rod)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.06, location=(x, y, z))
    made.append(bpy.context.object)
    for rod in made:
        rod.data.materials.append(iron)
        rod.data.polygons.foreach_set("use_smooth", [True] * len(rod.data.polygons))
    return made


def rubble(material, at):
    """Ekranın dibinden kayan ön taşlar: devrilmiş kesme taşlar. `at`: sıranın ortası; oyun bunları kendi yerleştirir."""
    dice = np.random.default_rng(5)
    made = []
    for x, size, turn, lean in ((-4.75, 0.26, 0.5, 0.22), (-2.5, 0.21, -0.4, -0.30), (-0.62, 0.15, 0.9, 0.12), (1.72, 0.22, 0.3, 0.34), (3.1, 0.15, -0.7, -0.2), (4.6, 0.27, -0.3, -0.18)):
        u, v = np.meshgrid(np.linspace(0, 2 * np.pi, 161), np.linspace(-np.pi / 2, np.pi / 2, 81))
        power = lambda c: np.sign(c) * np.abs(c) ** 0.28  # Köşeleri aşınmış küp.
        px, py, pz = power(np.cos(v)) * power(np.cos(u)), power(np.cos(v)) * power(np.sin(u)), power(np.sin(v))
        worn = 1 - 0.30 * smooth(0.5, 0.8, fractal(px * 1.6 + pz + 9, py * 1.6 + 7 + pz * 0.6, float(dice.integers(90)))) - 0.05 * fractal(px * 7 + 20, py * 5 + pz * 6 + 20, 3.0)
        px, py, pz = px * worn * size * 0.95, py * worn * size * 0.7, pz * worn * size * 0.55
        c, s = math.cos(turn), math.sin(turn)
        px, py = px * c - py * s, px * s + py * c
        c, s = math.cos(lean), math.sin(lean)
        px, pz = px * c - pz * s, px * s + pz * c
        made.append(surface("moloz", at[0] + x + px, at[1] + py, at[2] + pz, material, kenar=0, ton=0.8, pirinc=0, kor=0))
    return made


def bowl(stone_material, iron, x, y, base):
    """Taş ayak üstünde demir ateş çanağı."""
    turn = np.linspace(0, 2 * np.pi, 121)
    up = np.linspace(0, 1.25, 120)
    a, z = np.meshgrid(turn, up)
    octagon = 1 / np.cos((a + np.pi / 8) % (np.pi / 4) - np.pi / 8)
    radius = np.where(z < 0.22, 0.46, np.where(z > 1.08, 0.40, 0.30 + 0.05 * np.cos(z * 4))) * octagon
    foot = surface("ayak", x + radius * np.cos(a), y + radius * np.sin(a), base + z, stone_material, kenar=0.2 * (z > 1.08), ton=0.95, pirinc=0, kor=0)
    profile = np.array([(0.02, 1.24), (0.25, 1.27), (0.42, 1.40), (0.54, 1.60), (0.57, 1.62), (0.53, 1.62), (0.40, 1.46), (0.02, 1.42)])
    a, k = np.meshgrid(turn, np.arange(len(profile)))
    dish = surface("canak", x + profile[k, 0] * np.cos(a), y + profile[k, 0] * np.sin(a), base + profile[k, 1], iron)
    return [foot, dish]
