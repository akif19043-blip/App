"""Gün Batımı Sahili: denizin yarısına kadar yuttuğu eski tapınak ve ortasındaki istiridye.

Dövüş alanı kıyıdaki mozaik döşemedir. Arkada deniz başlar: sığ suda basamak taşları, batık sütunlar, solda denize uzanan
kemerler; ortada taş çanağın üstünde açılmış dev istiridye ve içinde kendi ışığıyla yanan inci. Hepsi burada sayılarla kurulur.
Denizin kımıltısını, köpüğünü ve yansımasını oyun çizer (`src/render/arena.ts`); burada yalnızca suyun derinliği verilir.
"""
import functools
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import gol
import orman
import plants
import temple
from gol import ground_grid, prism
from render import glow
from solid import EYE, FIGHT_Y, Paint, Place, _hash, _turned, cracks, fractal, noise, ridged, smooth

# Denizin yüzü (metre). `src/render/arena.ts` aynı sayıyı `json` içinden okur.
SEA = -0.16
# Kameradan bakınca güneş: sola 21 derece, ufkun hemen üstünde.
SUN_TURN, SUN_UP = -21.0, 5.0
# Taş çanak: x, y, yarıçap, ağzının yüksekliği. İstiridye arkasında, inci önündedir.
BASIN = (0.0, 22.4, 3.3, 1.10)
PEARL, PEARL_SIZE = (0.0, 21.0, 2.02), 0.66
# Sütunlar: x, y, sudan yukarı boy, yarıçap, eğim, kırık mı.
COLUMNS = (
    (-5.9, 12.6, 2.5, 0.46, (0.03, -0.05), True), (6.2, 12.9, 4.25, 0.44, (0.02, 0.055), False),
    (-10.0, 15.8, 5.0, 0.50, (0.0, -0.03), False), (10.2, 16.6, 5.3, 0.50, (0.0, 0.0), False), (13.6, 17.6, 5.3, 0.50, (0.0, 0.0), False),
    (-4.9, 21.4, 5.35, 0.50, (0, 0), False), (-7.3, 21.6, 5.35, 0.50, (0, 0), False), (4.9, 21.4, 5.35, 0.50, (0, 0), False), (7.3, 21.6, 3.1, 0.50, (0.02, 0.05), True),
)
ROCKS = (
    (-8.4, 10.7, 1.05, 0.75), (-10.6, 11.6, 1.35, 0.85), (-7.1, 10.0, 0.42, 0.7), (8.1, 10.4, 0.85, 0.75), (10.3, 11.2, 1.40, 0.9), (6.9, 10.1, 0.36, 0.7),
    (-13.6, 13.6, 1.7, 0.9), (14.2, 13.2, 1.8, 0.95), (4.5, 16.4, 0.55, 0.6), (-4.4, 16.0, 0.60, 0.6), (-15.5, 19.5, 2.0, 0.8), (17.5, 20.5, 2.2, 0.8),
)
# Sudan çıkan basamak taşları: x, y, yarıçap.
STEPS = ((0.25, 10.75, 0.80), (-0.45, 12.35, 0.74), (0.35, 13.95, 0.78), (-0.25, 15.6, 0.80), (0.15, 17.3, 0.86))

GLOW = (0.10, 0.78, 0.92)
_sun = [math.sin(math.radians(SUN_TURN)), math.cos(math.radians(SUN_TURN))]
BACK_SUN = (_sun[0], _sun[1], 0.20)
FRONT_SUN = (0.42, -0.62, 0.66)


# --- Gök ve ışık ---

def sky(x, y, z):
    """Gün batımı: ufukta altın, yukarıda mor; altından ışık vuran bulutlar."""
    up = np.degrees(np.arcsin(np.clip(z, -1, 1)))
    turn = np.degrees(np.arctan2(x, y))
    side = np.abs((turn - SUN_TURN + 180) % 360 - 180)
    toward = np.exp(-(side / 46) ** 2)[..., None]
    t = np.clip(up / 46, 0, 1)[..., None]
    low = np.array([0.60, 0.29, 0.30]) * (1 - toward) + np.array([1.30, 0.52, 0.17]) * toward
    middle = np.array([0.30, 0.20, 0.36]) * (1 - toward) + np.array([0.68, 0.30, 0.32]) * toward
    high = np.array([0.055, 0.075, 0.210])
    a, b = smooth(0.0, 0.26, t), smooth(0.16, 1.0, t)
    out = (low * (1 - a) + middle * a) * (1 - b) + high * b
    # Güneş ve çevresindeki parıltı.
    sun = np.array([_sun[0] * math.cos(math.radians(SUN_UP)), _sun[1] * math.cos(math.radians(SUN_UP)), math.sin(math.radians(SUN_UP))])
    near = np.degrees(np.arccos(np.clip(x * sun[0] + y * sun[1] + z * sun[2], -1, 1)))
    out = out + (1.1 * np.exp(-near / 7.0))[..., None] * np.array([1.0, 0.46, 0.14])
    # Bulutlar düz bir tavandadır; ufka doğru sıklaşıp incelir. Güneşe bakan kenarları yanar.
    flat = 1 / np.maximum(z + 0.10, 0.10)
    u, v = x * flat, y * flat
    thick = lambda u, v: fractal(u * 0.62 + 3, v * 1.15, 2.0, 14.0, 6) + 0.10 * (fractal(u * 2.6, v * 5.0, 1.0, 3.0, 4) - 0.5)
    body = thick(u, v)
    cover = smooth(0.49, 0.66, body) * smooth(0.2, 2.5, up)
    lit = np.clip((body - thick(u + 0.16 * _sun[0], v + 0.16 * _sun[1])) * 6 + 0.42, 0, 1) * (0.35 + 0.65 * smooth(1.1, 0.5, cover * body * 1.5))
    fire = np.array([1.25, 0.40, 0.16]) * toward + np.array([0.70, 0.27, 0.30]) * (1 - toward)
    dark = np.array([0.30, 0.14, 0.20]) * toward + np.array([0.13, 0.10, 0.19]) * (1 - toward)
    fade = np.clip(1.15 - up / 60, 0.35, 1)[..., None]
    cloud = (dark * (1 - lit[..., None]) + fire * lit[..., None]) * fade
    out = out * (1 - 0.86 * cover[..., None]) + cloud * 0.86 * cover[..., None]
    out = out + (1.6 * np.exp(-(near / 2.3) ** 2) + 8.0 * smooth(1.15, 0.70, near))[..., None] * np.array([1.0, 0.66, 0.30])
    return np.where((up < 0)[..., None], np.array([0.10, 0.09, 0.12]), out)


world = functools.partial(gol.world, look=sky)


def lights():
    """Batan güneş arkadan ve soldan; önden pembe akşam ışığı. İnci çevresini turkuaza boyar."""
    for way, power, color, soft in ((BACK_SUN, 8.5, (1.0, 0.47, 0.18), 0.02), (FRONT_SUN, 2.1, (1.0, 0.76, 0.72), 0.12)):
        lamp = bpy.data.lights.new("isik", "SUN")
        lamp.energy, lamp.color, lamp.angle = power, color, soft
        made = bpy.data.objects.new("isik", lamp)
        made.rotation_euler = Vector(way).to_track_quat("Z", "Y").to_euler()
        bpy.context.scene.collection.objects.link(made)
    x, y, z = PEARL
    glow((x, y - 1.5, z + 0.3), 0.5, 40, GLOW)
    glow((x, y + 1.0, z + 0.9), 0.35, 34, GLOW)
    for thing in bpy.data.objects:
        thing.visible_glossy = thing.type != "LIGHT" or thing.data.type != "POINT"  # Lamba denizde yansımasın.


def haze(rgb, away, height, turn=0.0):
    """Deniz pusu: güneşe doğru altın, yanlarda mor."""
    low = np.exp(-np.maximum(height, 0) / 6.0)
    thick = 1 - np.exp(-np.maximum(away - 13, 0) * (0.0035 + 0.0060 * low))
    thick = np.minimum(thick, 0.72)[..., None]
    sunny = np.exp(-((np.asarray(turn, float) - SUN_TURN) / 24) ** 2)[..., None]
    return rgb * (1 - thick) + (np.array([0.33, 0.20, 0.25]) * (1 - sunny) + np.array([0.98, 0.42, 0.17]) * sunny) * thick


PLAIN = None  # Uzakta ova yok, deniz var.
GRAIN = 0.6


def far(root):
    """Yalnızca gök resmine giren uzaklar: açık deniz, sarp adalar ve suyun ortasında kalmış sütunlar."""
    water = Paint("acik-deniz")
    waves = water.add(water.noise(0.55, 5, 0.6, stretch=(0.45, 1.0, 1)), water.mul(water.noise(0.11, 3, 0.4, stretch=(0.35, 1.0, 1)), 1.6))
    water.set(Base_Color=(0.012, 0.050, 0.070), Roughness=0.16, IOR=1.33, Normal=water.bump(waves, 0.55, 0.75))
    bpy.ops.mesh.primitive_plane_add(size=9000, location=(0, 4000, SEA))
    bpy.context.object.data.materials.append(water.material)
    rock = Paint("ada")
    lean = rock.ramp(rock.add(rock.split(rock.normal)[2], rock.mul(rock.add(rock.noise(0.08, 7), -0.5), 0.6)), 0.55, 0.80)
    bands = rock.noise(0.10, 6, 0.4, stretch=(0.25, 0.25, 2.2))
    rock.set(Base_Color=rock.mix(lean, rock.mix(bands, (0.11, 0.075, 0.065), (0.34, 0.24, 0.19)), (0.060, 0.075, 0.030)), Roughness=0.9)
    turn, t = np.meshgrid(np.radians(np.linspace(-78, 78, 2600)), np.linspace(0, 1, 520))
    away = 95 * (560 / 95) ** t
    x, y = away * np.sin(turn), away * np.cos(turn)
    side = np.degrees(turn)
    lump = lambda middle, wide, near, deep: np.exp(-((side - middle) / wide) ** 4) * np.exp(-((away - near) / deep) ** 4)
    size = 74 * lump(43, 17, 330, 90) + 40 * lump(66, 9, 210, 60) + 52 * lump(-60, 13, 290, 80) + 26 * lump(24.5, 1.7, 190, 14) + 34 * lump(-37.5, 2.2, 230, 18) + 17 * lump(-10.5, 1.0, 250, 14) + 20 * lump(10.5, 1.5, 300, 18) + 13 * lump(13.2, 0.8, 270, 10)
    cliff = 0.22 + 0.62 * ridged(x / 62, y / 62, 0, 4.0, 7) + 0.52 * ridged(x / 15, y / 15, 0, 9.0, 6)
    place = Place()
    place.sheet("ada", x, y, size * cliff - 1.5 + 0.8 * fractal(x / 7, y / 7, 0, 3.0), rock.material, 2, 2)
    old = stone(root, "uzak-tas")
    dice = np.random.default_rng(31)
    for i, (a, d) in enumerate(((27.5, 74), (30.0, 78), (32.4, 82), (34.6, 86), (17.0, 96), (18.7, 99), (-30.5, 92), (-32.2, 95), (-48.0, 70), (-51.0, 73))):
        tall = 9.5 if i in (0, 1, 2, 4, 8) else dice.uniform(3.0, 7.5)
        column(place, old, d * math.sin(math.radians(a)), d * math.cos(math.radians(a)), tall, 0.85, (dice.uniform(-0.04, 0.04), dice.uniform(-0.05, 0.05)), tall != 9.5, 70.0 + i)
    b = lambda a, d: (d * math.sin(math.radians(a)), d * math.cos(math.radians(a)))
    entablature(place, old, b(26.6, 72.5), b(33.2, 83.5), 9.4, 41.0, (1, 1), 1.7)
    return place.build()


# --- Malzemeler ---

def _shade(p, color, factor):
    node = p.nodes.new("ShaderNodeVectorMath")
    node.operation = "SCALE"
    p.links.new(color, node.inputs[0])
    p.links.new(factor, node.inputs["Scale"])
    return node.outputs[0]


def stone(root, name="kirec-tasi"):
    """Tuzun ağarttığı kireç taşı. Su çizgisine yakın yeri ıslak ve koyu, en altı yosun ve midye kabukludur."""
    p = Paint(name)
    scan = lambda kind: os.path.join(root, f"asset/rock_05_2k_jpg/rock_05_{kind}_2k.jpg")
    dull = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(scan("diff"), 2.3, plain=True), dull.inputs["Color"])
    dull.inputs["Saturation"].default_value, dull.inputs["Value"].default_value = 0.35, 2.3
    pale = p.mix(0.55, dull.outputs["Color"], p.mix(p.noise(0.7, 6), (0.36, 0.29, 0.22), (0.66, 0.58, 0.47)))
    worn = p.mul(p.value("ton"), p.math("MAXIMUM", 0.14, p.math("MULTIPLY_ADD", p.value("kenar"), 0.8, 1.0)))
    rock = _shade(p, pale, worn)
    # Yağmurun ve tuzun bıraktığı dikine izler.
    runs = p.ramp(p.noise(1.3, 6, 0.4, stretch=(2.8, 2.8, 0.30)), 0.50, 0.74)
    rock = p.mix(p.mul(runs, 0.55), rock, p.mix(1.0, rock, (0.42, 0.36, 0.30), "MULTIPLY"))
    # Sırlı çini kuşaklar.
    tile = p.mix(p.noise(2.2, 4), (0.010, 0.11, 0.17), (0.035, 0.40, 0.42))
    rock = p.mix(p.value("cini"), rock, tile)
    over = p.math("MULTIPLY_ADD", p.add(p.noise(1.1, 5), -0.5), 1.1, p.add(p.split(p.place)[2], -SEA))
    wet = p.ramp(over, 1.25, 0.55)
    weed = p.ramp(over, 0.62, 0.28)
    rock = p.mix(wet, rock, p.mix(1.0, rock, (0.50, 0.44, 0.40), "MULTIPLY"))
    rock = p.mix(p.mul(weed, 0.88), rock, p.mix(p.noise(5.0, 4), (0.012, 0.020, 0.008), (0.060, 0.085, 0.018)))
    shells = p.mul(p.ramp(p.noise(21.0, 2), 0.63, 0.70), p.ramp(over, 0.80, 0.45))
    p.set(
        Base_Color=p.mix(shells, rock, (0.62, 0.58, 0.52)), IOR=1.45,
        Roughness=p.math("MAXIMUM", p.ramp(wet, 0.0, 1.0, 0.80, 0.24), p.mul(shells, 0.7)),
        Emission_Color=GLOW, Emission_Strength=p.mul(p.value("isik"), 1.8),
    )
    rough = p.bump(p.photo(scan("disp"), 2.3), 0.030, 0.8)
    p.set(Normal=p.bump(p.add(p.mul(shells, 1.0), p.mul(p.mul(weed, p.noise(26, 4)), 0.8)), 0.022, 0.9, rough))
    return p.material


def nacre():
    """Sedef: krem, pembe ve su yeşili arasında dönen parlak kabuk."""
    p = Paint("sedef")
    drift = p.add(p.mul(p.noise(0.55, 5, 1.2), 0.9), p.mul(p.value("halka"), 0.26))
    tone = p.mix(p.ramp(drift, 0.30, 0.55), (0.66, 0.34, 0.32), (0.80, 0.66, 0.52))
    tone = p.mix(p.ramp(drift, 0.55, 0.85), tone, (0.34, 0.50, 0.56))
    tone = p.mix(p.value("dis"), tone, p.mix(p.value("halka"), (0.20, 0.095, 0.080), (0.55, 0.34, 0.25)))
    tone = _shade(p, tone, p.math("MAXIMUM", 0.16, p.math("MULTIPLY_ADD", p.value("kenar"), 1.05, 0.88)))
    p.set(Base_Color=tone, Roughness=0.30, Coat_Weight=0.6, Coat_Roughness=0.12, Emission_Color=GLOW, Emission_Strength=p.mul(p.value("isik"), 0.16),
          Normal=p.bump(p.add(p.value("halka"), p.mul(p.noise(9, 4), 0.3)), 0.02, 0.5))
    return p.material


def pearl():
    p = Paint("inci")
    glint = p.noise(1.4, 4, 1.5)
    p.set(Base_Color=(0.75, 0.90, 0.92), Roughness=0.12, Emission_Color=p.mix(glint, (0.12, 0.72, 0.86), (0.72, 0.98, 1.0)), Emission_Strength=1.7)
    return p.material


def clay():
    """Pişmiş toprak: testiler ve deniz yıldızları. `boya` 1 ise kıyısı koyu bezeli."""
    p = Paint("toprak")
    base = p.mix(p.noise(3.0, 6), (0.30, 0.095, 0.035), (0.56, 0.22, 0.085))
    base = p.mix(p.value("boya"), base, (0.022, 0.050, 0.070))
    crust = p.ramp(p.noise(2.0, 6), 0.58, 0.70)
    p.set(Base_Color=p.mix(p.mul(crust, 0.7), base, (0.55, 0.47, 0.38)), Roughness=0.62, Normal=p.bump(p.noise(38, 4), 0.006, 0.8))
    return p.material


def palm_skin():
    """Palmiye gövdesi: üst üste binen kuru pulların halkaları."""
    p = Paint("palmiye")
    ring = p.value("halka")
    p.set(Base_Color=p.mix(ring, (0.045, 0.028, 0.018), p.mix(p.noise(4.0, 5), (0.20, 0.13, 0.085), (0.34, 0.25, 0.17))), Roughness=0.9,
          Normal=p.bump(p.add(p.mul(ring, 0.6), p.noise(18, 4, 0, 0.7, stretch=(1, 1, 0.3))), 0.02, 0.9))
    return p.material


def floor(root, masks):
    """Kıyı: mozaik, eski döşeme taşları, kum; denizin altı suyun içinden görünür. `masks`: `ground_masks`."""
    p = Paint("zemin")
    tiled, tile_high, shine = p.split(p.picture(masks[..., :4]))[:3]
    slab, groove, lift = p.split(p.picture(masks[..., 4:8]))[:3]
    painted = p.picture(masks[..., 8:12])
    through = p.picture(masks[..., 12:16])
    sandy, wet, spare = p.split(p.picture(masks[..., 16:20]))[:3]
    grain = p.add(p.mul(p.noise(150, 2, 0, 0.8), 0.6), p.mul(p.noise(46, 3), 0.4))
    sand = p.mix(p.noise(0.8, 6), (0.40, 0.27, 0.175), (0.60, 0.44, 0.30))
    sand = p.mix(p.ramp(grain, 0.40, 0.66), p.mix(1.0, sand, (0.66, 0.62, 0.58), "MULTIPLY"), sand)
    grit = p.ramp(p.noise(34, 2), 0.71, 0.75)
    sand = p.mix(p.mul(grit, 0.8), sand, p.mix(p.noise(9, 1), (0.10, 0.07, 0.06), (0.80, 0.70, 0.62)))
    scan = lambda kind: os.path.join(root, f"asset/rock_05_2k_jpg/rock_05_{kind}_2k.jpg")
    dull = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(scan("diff"), 1.9, plain=True), dull.inputs["Color"])
    dull.inputs["Saturation"].default_value, dull.inputs["Value"].default_value = 0.40, 1.9
    rock = p.mix(1.0, p.mix(0.45, dull.outputs["Color"], (0.40, 0.33, 0.26)), p.mix(lift, (0.52, 0.47, 0.42), (1.0, 0.95, 0.86)), "MULTIPLY")
    rock = p.mix(p.mul(groove, 0.85), rock, (0.050, 0.038, 0.030))
    ground = p.mix(slab, sand, rock)
    ground = p.mix(tiled, ground, painted)
    ground = p.mix(sandy, ground, sand)
    ground = p.mix(wet, ground, p.mix(1.0, ground, (0.46, 0.41, 0.38), "MULTIPLY"))
    # Suyun içinden geçen ışık: dipten gelen renk soğur, suyun kendi rengi eklenir.
    sunk = p.mix(1.0, ground, through, "MULTIPLY")
    lost = p.mix(1.0, (1, 1, 1), through, "SUBTRACT")
    p.set(Base_Color=p.mix(1.0, sunk, p.mix(1.0, lost, (0.010, 0.085, 0.105), "MULTIPLY"), "ADD"), Roughness=0.85,
          Emission_Color=GLOW, Emission_Strength=p.mul(shine, 0.40))
    bare = p.math("SUBTRACT", 1.0, sandy)
    depth = p.add(p.mul(p.mul(slab, bare), p.math("MULTIPLY_ADD", groove, -0.9, 1.0)), p.add(p.mul(p.mul(tiled, tile_high), p.mul(bare, 0.25)), p.mul(sandy, 0.6)))
    fine = p.bump(p.add(p.mul(p.photo(scan("disp"), 1.9), slab), p.mul(grain, 0.35)), 0.016, 0.8)
    p.set(Normal=p.bump(depth, 0.035, 1.0, fine))
    return p.material


# --- Zemin ---

def shore(x, y):
    """Su çizgisine uzaklık (metre; artı: denizde) ve orada kıyının dikliği."""
    middle = smooth(5.2, 3.4, np.abs(x))
    line = 9.35 * middle + 11.15 * (1 - middle) + 0.55 * (fractal(x * 0.45, 3.0, 0.0, 6.0, 4) - 0.5)
    return y - line, 0.50 * middle + 0.075 * (1 - middle)


def dune(x, y):
    """İki yandaki kum tepecikleri (metre)."""
    return smooth(6.8, 11.5, np.abs(x)) * smooth(10.4, 7.6, y) * (0.25 + 0.55 * fractal(x * 0.3, y * 0.3, 1.0, 3.0, 4))


def height(x, y):
    """Zeminin yüksekliği (metre): döşeme 0, kıyı denize iner, deniz düzdür."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    out, steep = shore(x, y)
    return np.maximum(np.minimum(0, SEA - out * steep), SEA) + dune(x, y)


ground = functools.partial(gol.ground, rise=height)

CREAM, NAVY, TEAL, GOLD, CLAY = (np.array(c) for c in ((0.84, 0.76, 0.62), (0.014, 0.060, 0.170), (0.025, 0.340, 0.380), (0.62, 0.34, 0.070), (0.42, 0.115, 0.045)))


def scroll(u, v):
    """Kıvrılan dalga bezemesi: `u` boyunca yinelenir, `v` 0 dip, 1 tepe. Dalganın içinde 1."""
    u = u % 1.0
    dx, dy = (u - 0.52) * 1.15, v - 0.52
    far_, turn = np.hypot(dx, dy), np.arctan2(dy, dx) / (2 * math.pi)
    curl = (((far_ / 0.30 - turn) % 1) < 0.52) & (far_ < 0.44)
    body = v < 0.10 + 0.62 * np.clip(1 - u / 0.42, 0, 1) ** 1.6
    return (curl | body).astype(float)


def design(x, y):
    """Mozaiğin deseni: ortada altı kıymık, çevresinde balık pulu ve dalga kuşağı. Renk ve ışıma payı."""
    away, turn = np.hypot(x, y), np.arctan2(y, x)
    shard, rim = temple.emblem(x / 2.20, y / 2.20)
    # Balık pulları.
    row = np.floor(y / 0.20)
    px, py = (x / 0.40 + 0.5 * (row % 2)) % 1 - 0.5, y / 0.20 - row
    scale = np.abs(np.hypot(px * 2, 1 - py) - 0.92) < 0.17
    color = np.where(scale[..., None], CREAM * 0.55 + TEAL * 0.35, CREAM)
    deep = np.clip(away / 2.1, 0, 1)[..., None]
    color = np.where(shard[..., None], NAVY * (1 - deep) + TEAL * deep, color)
    line = np.abs(rim * 2.20) < 0.030
    color = np.where(line[..., None], np.array([0.06, 0.62, 0.66]), color)
    band = (away > 2.46) & (away < 3.00)
    wave = scroll(turn * 24 / (2 * math.pi), (away - 2.46) / 0.54)
    color = np.where(band[..., None], np.where(wave[..., None] > 0.5, NAVY * 0.6 + TEAL * 0.4, CREAM * 1.05), color)
    for inner, outer, tone in ((2.34, 2.46, CLAY), (3.00, 3.06, GOLD), (3.06, 3.18, CLAY)):
        color = np.where(((away >= inner) & (away <= outer))[..., None], tone, color)
    return color, line * 1.0


def mosaic(x, y, size=0.058):
    """Halka halka dizilmiş küçük taşlar: her taş, ortasındaki noktanın desenini alır. Renk, yükseklik (derzde 0), ışıma."""
    away, turn = np.hypot(x, y), np.arctan2(y, x) / (2 * math.pi) % 1
    ring = np.floor(away / size)
    count = np.maximum(np.round(2 * math.pi * (ring + 0.5)), 3)
    cell = np.floor(turn * count)
    r, a = (ring + 0.5) * size, (cell + 0.5) / count * 2 * math.pi
    color, shine = design(r * np.cos(a), r * np.sin(a))
    own = _hash(cell, ring, 1.0, 5.0)
    gap = np.minimum(np.abs(away / size - ring - 0.5), np.abs(turn * count - cell - 0.5))
    high = smooth(0.48, 0.36, gap)
    color = color * (0.68 + 0.52 * own)[..., None]
    color = color * high[..., None] + np.array([0.16, 0.125, 0.10]) * (1 - high[..., None])
    return color, high * (0.8 + 0.2 * _hash(cell, ring, 2.0, 7.0)), shine * high


def ground_masks(wide, tall):
    """Zeminin payları, dörder dörder: mozaik, taşının yüksekliği, ışıma, suyun derinliği (saydamlık); döşeme, derz, açıklık;
    mozaiğin rengi; suyun geçirdiği ışık; kum, ıslaklık."""
    x, y = ground_grid(wide, tall)
    dx, dy = x, y - FIGHT_Y
    away = np.hypot(dx, dy)
    one = np.ones_like(x)
    color, high, shine = mosaic(dx, dy)
    # Yer yer dökülmüş taşlar.
    lost = smooth(0.635, 0.68, fractal(x * 0.9 + 5, y * 0.9, 0, 12.0, 5) + 0.05 * smooth(2.0, 3.2, away))
    tiled = (away < 3.18) * (1 - lost)
    turn = np.arctan2(dy, dx) / (2 * math.pi)
    joint, own = np.zeros_like(x), np.full_like(x, 0.5)
    for inner, outer, count, seed in ((3.18, 3.80, 24, 1.0), (3.80, 4.50, 28, 2.0)):
        ring = (away > inner) & (away <= outer)
        f = turn * count + seed * 0.37
        gap = np.minimum(np.abs(f - np.round(f)) / count * 2 * math.pi * away, np.minimum(away - inner, outer - away))
        joint = np.where(ring, smooth(0.028, 0.008, gap), joint)
        own = np.where(ring, _hash(np.floor(f + 0.5) % count, seed, 0, 5.0), own)
    bend = 0.20 * (fractal(x * 0.8, y * 0.8, 3.0, 2.0) - 0.5)
    seams, stones_, _ = temple.blocks(x + 40 + bend, y + 7 + bend * 1.3, 0.92, 1.45, 3.0)
    outside = away > 4.50
    joint, own = np.where(outside, seams, joint), np.where(outside, stones_, own)
    crack = 0.8 * cracks(x, y, 2.8, 4.0, 0.014) * smooth(0.45, 0.65, fractal(x * 0.5, y * 0.5, 3.0, 21.0))
    slab = np.where(outside, (own > 0.10) * smooth(8.6, 7.2, np.abs(x)), one)
    groove = np.clip(np.maximum(joint, crack), 0, 1)
    lift = np.clip(0.30 + 0.60 * own + 0.25 * (fractal(x * 1.6, y * 1.6, 0, 9.0) - 0.5), 0, 1)
    out, steep = shore(x, y)
    # Kum rüzgârla döşemenin üstüne yayılır; mozaiğin ortası açık kalır.
    heap = fractal(x * 0.42, y * 0.42, 2.0, 11.0, 6) + 0.10 * (fractal(x * 2.4, y * 5.5, 0, 8.0, 3) - 0.5)
    sandy = smooth(0.50, 0.62, heap + 0.17 * smooth(3.9, 7.5, away) - 0.16 * smooth(3.7, 2.9, away) - 0.10 * smooth(2.6, 1.6, away) + 0.35 * smooth(4.4, 6.0, np.abs(x)) * smooth(7.0, 9.0, y))
    sandy = np.maximum(sandy, 0.55 * smooth(0.5, 1.0, groove) * smooth(0.40, 0.55, heap))
    sandy = np.maximum(sandy, smooth(0.01, 0.08, dune(x, y)))
    # Deniz: su çizgisinden sonra. Kayaların ve sütunların çevresi de kıyı sayılır; köpük orada da kımıldar.
    deep = out * steep
    round_ = [(sx, sy, r * 0.98) for sx, sy, r in STEPS] + [(rx, ry, size * 0.92) for rx, ry, size, _ in ROCKS if ry > 11] + [(c[0], c[1], c[3] * 1.05) for c in COLUMNS] + [(BASIN[0], BASIN[1], BASIN[2] * 1.02)]
    for ox, oy, r in round_:
        deep = np.where(out > 0.3, np.minimum(deep, np.maximum((np.hypot(x - ox, y - oy) - r) * 0.22, -0.02)), deep)
    # Döşemede kalmış su birikintileri.
    pool = fractal(x * 0.55 + 9, y * 0.75, 0, 17.0, 5) - 0.16 * smooth(0.02, 0.10, dune(x, y)) - 0.05 * smooth(6.0, 9.0, away)
    pool = -0.12 + 0.17 * smooth(0.52, 0.64, pool) * (1 - 0.35 * joint * (away > 3.18))
    deep = np.where(out < -0.2, np.maximum(deep, pool), deep)
    code = np.clip((deep + 0.12) / 0.42, 0, 1)
    wet = np.clip(np.maximum(smooth(-0.115, -0.03, deep), 0.35 * smooth(0.40, 0.55, fractal(x * 0.7, y * 0.7, 5.0, 19.0))), 0, 1)
    # Suyun kendisi uzaklaştıkça derinleşir; taş döşeme sığ yerde görünür.
    real = np.maximum(out, 0) * 0.12 + 0.10 * np.maximum(out - 5, 0)
    through = np.exp(-real[..., None] * np.array([3.0, 1.15, 1.0])) * np.where(out > 0, 0.92, 1)[..., None]
    sandy = np.where(out > 0, sandy * 0.6 + 0.4 * smooth(4.0, 6.0, np.abs(x)), sandy)
    parts = [tiled, high, shine * tiled * (1 - sandy), code, slab, groove, lift, one, color[..., 0], color[..., 1], color[..., 2], one, through[..., 0], through[..., 1], through[..., 2], one, sandy, wet, np.zeros_like(x), one]
    return np.stack(parts, -1).astype(np.float32)


# --- Parçalar ---

def column(place, rock, x, y, tall, r0, lean, broken, seed, fine=1.0):
    """Yivli sütun: üst üste oturan taşlardan gövde, çini kuşak, istiridye başlık. Dibi suyun altındadır."""
    middle = math.atan2(EYE[1] - 3 - y, EYE[0] - x)
    turns, foot = 261, SEA - 0.5
    z = np.concatenate([np.linspace(foot, tall, round((tall - foot) / 0.016 / (r0 / 0.5))), np.full(14, tall)])
    close = np.concatenate([np.ones(len(z) - 14), np.linspace(0.98, 0.0, 14)])[:, None]
    a, z = np.meshgrid(middle + np.linspace(-math.pi, math.pi, turns), z)
    k = r0 / 0.5
    drum = np.floor((z - 0.35 * k) / (1.12 * k))
    seam = np.abs((z - 0.35 * k) / (1.12 * k) - np.round((z - 0.35 * k) / (1.12 * k))) * 1.12 * k
    shift = [(_hash(drum, axis, 0, seed) - 0.5) * 0.045 * k for axis in (1.0, 2.0)]
    twist = (_hash(drum, 3.0, 0, seed) - 0.5) * 0.10
    flute = np.abs(np.sin((a + twist - middle) * 10))
    r = r0 * (1 - 0.13 * np.clip(z / (5.5 * k), 0, 1.2) ** 1.4) * (0.90 + 0.10 * flute ** 0.55) - 0.014 * k * smooth(0.020 * k, 0.006 * k, seam)
    band = (z > 1.55 * k) & (z < 2.05 * k)
    wave = scroll((a - middle) * 8 / math.pi, (z / k - 1.60) / 0.40)
    r = np.where(band, r0 * 0.98 + 0.022 * k * np.where((z > 1.60 * k) & (z < 2.0 * k), wave, 1.3), r)
    tile = band * (z > 1.60 * k) * (z < 2.0 * k) * (1 - wave)
    if not broken:
        # Başlık: açılan istiridye dilimleri ve üstünde köşeli tabla.
        crown = np.clip((z - (tall - 0.92 * k)) / (0.70 * k), 0, 1)
        rib = np.abs(np.cos((a - middle) * 6))
        bell = r0 * (0.88 + 0.74 * crown ** 1.7) * (0.90 + 0.13 * rib ** 0.6 * smooth(0, 0.25, crown))
        near = (a - middle + math.pi / 4) % (math.pi / 2) - math.pi / 4
        square = r0 * 1.42 / np.cos(near)
        r = np.where(z > tall - 0.92 * k, bell, r)
        r = np.where(z > tall - 0.21 * k, square + 0.03 * k * (z > tall - 0.10 * k), r)
        r = r + 0.05 * k * np.exp(-((z - (tall - 0.96 * k)) / (0.035 * k)) ** 2)
    c, s = np.cos(a), np.sin(a)
    chip = 0.10 * k * smooth(0.58, 0.74, fractal(c * 1.5 + 5, s * 1.5 + 5, z * 1.2 / k, seed)) + 0.02 * k * (fractal(c * 6 + 5, s * 6 + 5, z * 5 / k, seed + 2) - 0.5)
    r = (r - chip) * close
    crumble = 0.0
    if broken:
        crumble = 1.0 * k * fractal(c * 1.1 + 3, s * 1.1 + 3, 0, seed) * smooth(tall - 1.0, tall, z) * min(1, tall / 1.5) + 0.10 * (fractal(c * r * 6, s * r * 6, 2.0, seed + 1) - 0.5) * (close < 0.985)
    level = z[:, 0]
    marks = [foot, 0.1, 0.9 * k, 1.55 * k, 2.05 * k, 3.1 * k, 4.2 * k]
    marks = [m for m in marks if m < tall - 1.1 * k] + ([tall - 0.6 * k, tall] if broken else [tall - 0.92 * k, tall - 0.55 * k, tall - 0.23 * k, tall - 0.20 * k, tall])
    rows = [int(np.argmin(np.abs(level[:-14] - m))) for m in marks] + [len(level) - 1]
    local = np.stack([r * c + shift[0], r * s + shift[1], z - crumble], -1) @ _turned((*lean, 0)).T
    seen = (round(turns * 0.17), round(turns * 0.83))
    place.sheet("sutun", x + local[..., 0], y + local[..., 1], local[..., 2], rock, rows, 17, seen, 0.0, fine,
                kenar=np.clip(temple.wear(-r / np.maximum(close, 0.2), 0.02) * 0.8, -1, 1), ton=0.85 + 0.30 * _hash(drum, 5.0, 0, seed), cini=tile, isik=0.0)


def _capped(place, name, material, x, y, z, row, columns, seed, **shades):
    """Kırık ucun kesit yüzü: kenar halkasını ortasına kapatır."""
    loop = np.stack([x[row], y[row], z[row]], -1)
    t = np.linspace(0, 1, 12)[:, None, None]
    cap = loop[None] * (1 - t) + loop.mean(0) * t
    cap = cap + 0.08 * (fractal(cap[..., 0] * 4, cap[..., 1] * 4, cap[..., 2] * 4, seed)[..., None] - 0.5) * smooth(0, 0.3, t)
    place.sheet(name, cap[..., 0], cap[..., 1], cap[..., 2], material, 2, columns, **shades)


def entablature(place, rock, start, end, z, seed, broken=(0, 0), size=1.0):
    """Sütunların taşıdığı kiriş: iki düz kuşak, dalga bezemeli çini friz, öne taşan saçak. `broken`: kırık uçlar."""
    start, end = np.asarray(start, float), np.asarray(end, float)
    long = float(np.linalg.norm(end - start))
    way = (end - start) / long
    front = np.array([way[1], -way[0]])
    if front @ (EYE[:2] - start) < 0:
        front = -front
    # Kesit (öne, yukarı): arka alttan öne, yukarı, saçak, arka üst.
    points = np.array([(-0.42, 0), (0.42, 0), (0.42, 0.20), (0.46, 0.21), (0.46, 0.40), (0.40, 0.42), (0.40, 0.76), (0.62, 0.80), (0.66, 0.94), (-0.42, 0.98)]) * size
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    count = 190
    at = np.linspace(0, lengths[-1], count)
    fore, up = np.interp(at, lengths, points[:, 0]), np.interp(at, lengths, points[:, 1])
    s = np.linspace(0, long, max(60, round(long / 0.02 / size)))[:, None] * np.ones(count)
    ragged = lambda flip: 0.9 * size * fractal(at / size * 1.1 + flip * 9, 0.0, 0.0, seed + flip, 4)
    if broken[0]:
        s = s + ragged(1) * smooth(1.6 * size, 0, s)
    if broken[1]:
        s = s - ragged(2) * smooth(long - 1.6 * size, long, s)
    fore, up = np.broadcast_to(fore, s.shape), np.broadcast_to(up, s.shape)
    frieze = np.broadcast_to((at > lengths[5]) & (at < lengths[6]), s.shape)
    wave = scroll(s / (0.52 * size), (up / size - 0.44) / 0.30)
    joint = smooth(0.018, 0.006, np.abs(s / (1.7 * size) - np.round(s / (1.7 * size))) * 1.7 * size)
    chip = smooth(0.58, 0.74, fractal(s * 1.3 / size, up * 1.7 / size, fore, seed + 4))
    relief = 0.03 * size * frieze * wave - 0.012 * joint - 0.07 * size * chip
    f = fore + relief
    x, y = start[0] + way[0] * s + front[0] * f, start[1] + way[1] * s + front[1] * f
    zz = z + up - 0.05 * size * chip * (at > lengths[7]) + 0.03 * size * (fractal(s * 2, at, 0, seed) - 0.5)
    rows = max(3, round(long / size / 1.1))
    columns = [int(np.argmin(np.abs(at - v))) for v in lengths[[0, 1, 4, 5, 6, 7, 8, 9]]]
    given = {"kenar": np.clip(temple.wear(-relief, 0.02), -1, 1), "ton": 0.85 + 0.25 * _hash(np.floor(s / (1.7 * size)), 1.0, 0, seed), "cini": frieze * (1 - wave) * (up > 0.44 * size) * (up < 0.74 * size), "isik": 0.0}
    place.sheet("kiris", x, y, zz, rock, rows, columns, **given)
    for flag, row in ((broken[0], 0), (broken[1], -1)):
        if flag:
            _capped(place, "kirik", rock, x, y, zz, row, columns, seed, ton=0.95, kenar=0.15, cini=0.0, isik=0.0)


def arcade(place, rock, start, way, seed, bays, half=1.35, pier=0.55, spring=2.5, top=5.0, deep=0.95):
    """Denize uzanan kemerli duvar. `bays`: her gözün üst kenarının ne kadarının yıkık olduğu."""
    way = np.asarray(way, float) / np.linalg.norm(way)
    front = np.array([way[1], -way[0]])
    front = front if front @ (EYE[:2] - np.asarray(start)) > 0 else -front
    step = 2 * (half + pier)
    foot = SEA - 0.4
    legs, bow = spring - foot, math.pi * half
    q = np.linspace(0, 2 * legs + bow, 420)
    turn = np.clip((q - legs) / half, 0, math.pi)
    iz = np.where(q < legs, foot + q, np.where(q > legs + bow, foot + 2 * legs + bow - q, spring + half * np.sin(turn)))
    iu = -half * np.cos(turn)
    side = half + pier
    c, s_ = np.cos(turn), np.sin(turn)
    far_ = np.minimum(side / np.maximum(np.abs(c), 1e-6), (top - spring) / np.maximum(s_, 1e-6))
    on_leg = (q < legs) | (q > legs + bow)
    ou = np.where(on_leg, np.sign(iu) * side, -c * far_)
    oz = np.where(on_leg, iz, spring + s_ * far_)
    count = 110
    e = np.clip((np.linspace(0, 1, count) - 0.26) / 0.60, 0, 1)
    back = np.interp(np.linspace(0, 1, count), (0, 0.26, 0.86, 1), (deep, 0, 0, deep))
    face = (np.linspace(0, 1, count) > 0.26) & (np.linspace(0, 1, count) < 0.86)
    columns = [int(round(v * (count - 1))) for v in (0, 0.26, 0.5, 0.86, 1)]
    rows = np.searchsorted(q, np.concatenate([[0, legs * 0.4], legs + bow * np.linspace(0, 1, 11), [legs + bow + legs * 0.6]])).tolist() + [len(q) - 1]
    for i, ruin in enumerate(bays):
        base = np.asarray(start, float) + way * step * (i + 0.5)
        u = iu[:, None] * (1 - e) + ou[:, None] * e
        z = iz[:, None] * (1 - e) + oz[:, None] * e
        # Üst kenar: silme ya da yıkık.
        rag = ruin * (0.25 + fractal((u + i * step) * 0.55, 2.0, 0.0, seed, 4)) * 1.9
        z = np.where(z > spring + half, np.minimum(z, np.maximum(top - rag, spring + half + 0.12)), z)
        ring = np.hypot(u, z - spring) - half
        wedge = (z > spring) & (ring < 0.52)
        seams = smooth(0.020, 0.006, np.abs(np.arctan2(z - spring, u) / 0.20 - np.round(np.arctan2(z - spring, u) / 0.20)) * 0.20 * (half + 0.2))
        joint, own, _ = temple.blocks(u + i * step + 30, z + 5, 0.46, 0.98, seed)
        cut = np.where(wedge, np.maximum(seams, smooth(0.030, 0.010, np.abs(ring - 0.50))), joint) * face
        chip = smooth(0.56, 0.74, fractal((u + i * step) * 1.2, z * 1.2, back, seed + 4))
        cornice = 0.10 * face * smooth(top - 0.42, top - 0.36, z) * (ruin < 0.2)
        relief = 0.045 * wedge * face - 0.030 * cut + cornice - 0.07 * chip + 0.03 * (own - 0.5) * face
        v = -back + relief
        x, y = base[0] + way[0] * u + front[0] * v, base[1] + way[1] * u + front[1] * v
        place.sheet("kemer", x, y, z - 0.25 * chip * (z > spring + half + 0.1) * ruin, rock, rows, columns, kenar=np.clip(temple.wear(-relief, 0.02), -1, 1), ton=0.78 + 0.35 * np.where(wedge, 0.5, own), cini=0.0, isik=0.0)


def basin(place, rock):
    """İstiridyenin taş çanağı: dik yüzünde dalga kabartması, ağzı dışa taşar; su oradan dökülür."""
    x, y, size, top = BASIN
    profile = np.array([(1.0, SEA - 0.4), (1.0, 0.10), (1.03, 0.14), (1.03, 0.74), (1.0, 0.78), (1.0, 0.84), (1.09, 0.92), (1.09, top), (1.0, top), (0.93, top - 0.10), (0.0, top - 0.10)])
    t = np.linspace(0, len(profile) - 1, 16 * (len(profile) - 1) + 1)
    r, h = np.interp(t, range(len(profile)), profile[:, 0]) * size, np.interp(t, range(len(profile)), profile[:, 1])
    pick = lambda v, u: np.interp(u * (len(t) - 1), range(len(t)), v)
    wall = lambda u: (pick(h, u) > 0.16) & (pick(h, u) < 0.72) & (pick(r, u) > size)
    wave = lambda a, u: scroll(a * 15 / math.pi + 0.5, (pick(h, u) - 0.19) / 0.50)
    place.lathe("canak", (x, y, 0), lambda u: pick(r, u), lambda u: pick(h, u), rock, [0, 16, 48, 80, 96, 112, 128, 144, 160], 33, dense=(len(t), 721), fine=1.15,
                shape=lambda a, u: 1 + wall(u) * 0.016 * wave(a, u) - 0.012 * smooth(0.60, 0.74, fractal(a * 6, pick(h, u) * 2, 0, 5.0)),
                kenar=lambda a, u: 0.25 * wall(u) * (wave(a, u) - 0.4), ton=0.95, cini=lambda a, u: wall(u) * (1 - wave(a, u)), isik=lambda a, u: 0.35 * (pick(r, u) < size * 0.92))


def oyster(place, shell):
    """Açılmış istiridye: arka kapağı menteşesinden yelpaze gibi ayağa kalkar, ön kapağı incinin altında çanak olur."""
    x, y, _, top = BASIN
    ribs, size = 13, 4.15
    phi, rho = np.meshgrid(np.linspace(-1.80, 1.80, 1041), np.concatenate([np.linspace(0.05, 1, 330), np.linspace(1, 1.012, 10)[1:]]))
    fan = phi / 3.60 * ribs
    rib = np.abs(np.cos(fan * math.pi)) ** 0.75
    edge = size * (1 - 0.10 * np.abs(phi / 1.80) ** 2.5) * (0.955 + 0.055 * rib)
    out = np.minimum(rho, 1)
    grow = np.abs((rho * 15 + 0.35 * np.sin(phi * 3)) % 1 - 0.5) * 2
    bowl = 1.75 * np.sin(np.clip(out * 0.80, 0, 1) * math.pi) - 1.15 * out ** 3.2
    lip = smooth(1.0, 1.012, rho)
    back = bowl - (0.30 * out ** 0.8) * (rib - 0.5) - 0.018 * grow * out + 0.22 * lip + 0.05 * (fractal(phi * 3, rho * 5, 0, 5.0) - 0.5)
    px, pz = edge * out * np.sin(phi * 0.98), edge * out * np.cos(phi * 0.98)
    # Dilimlerin dibi menteşede toplanır, biraz öne eğiktir.
    hinge = 0.16 * np.exp(-(rho / 0.10) ** 2)
    rows = np.searchsorted(rho[:330, 0], (0.05, 0.16, 0.30, 0.46, 0.62, 0.78, 0.90, 0.97)).tolist() + [329, rho.shape[0] - 1]
    columns = np.round((np.arange(ribs * 4 + 1) / (ribs * 4)) * 1040).astype(int)
    light = np.exp(-((rho - 0.10) / 0.34) ** 2) * (0.35 + 0.65 * (1 - rib)) + 0.35 * smooth(0.90, 1.0, rho) * (rho <= 1)
    place.sheet("istiridye", x + px, y + 0.35 + back - hinge, top + 0.32 + pz * 0.97, shell, rows, columns, None, 1.0, 1.35,
                halka=grow, kenar=np.clip((rib - 0.55) * 1.3 - 0.25 * (1 - grow), -0.9, 0.6), isik=light, dis=0.0)
    phi, rho = np.meshgrid(np.linspace(-1.45, 1.45, 841), np.linspace(0.30, 1.0, 200))
    rib = np.abs(np.cos(phi / 2.90 * 11 * math.pi)) ** 0.75
    grow = np.abs((rho * 18 + 0.35 * np.sin(phi * 3)) % 1 - 0.5) * 2
    reach = 3.45 * rho * (0.95 + 0.05 * rib) * (1 - 0.06 * np.abs(phi / 1.45) ** 2)
    up = top - 0.42 + 1.02 * rho ** 2.6 + 0.13 * rho * (rib - 0.5) - 0.012 * grow
    columns = np.round(np.arange(45) / 44 * 840).astype(int)
    place.sheet("on-kapak", x + reach * np.sin(phi), y + 0.35 - reach * np.cos(phi), up, shell, [0, 90, 140, 175, 199], columns, None, 0.0, 1.2,
                halka=grow, kenar=np.clip((rib - 0.55) * 1.2 - 0.3 * (1 - grow), -0.9, 0.5), isik=0.0, dis=1.0)


def boulder(place, rock, x, y, size, flat, seed):
    orman.boulder(place, rock, x, y, size, seed, flat, base=float(height(x, y)), cini=0.0)


def step_stone(place, rock, x, y, size, seed):
    """Sudan bir karış çıkan yuvarlak basamak taşı."""
    prism(place, "basamak", (x, y, SEA - 0.30), size, [(0, 1.05), (0.33, 1.0), (0.39, 0.95), (0.395, 0.0)], 9, (0.015, 0.02 * (-1) ** seed, 0.7 * seed), rock, 500 + seed, (12, 16), 0.02, closed=True, ton=0.95, cini=0.0, isik=0.0)


def broken_edge(place, rock):
    """Döşemenin denize bakan kıyısı: yerinden oynamış, yana yatmış taşlar."""
    dice = np.random.default_rng(14)
    for i, x in enumerate(np.linspace(-4.7, 4.7, 10)):
        size = dice.uniform(0.42, 0.66)
        y = 9.45 + dice.uniform(-0.10, 0.45) + 0.25 * (abs(x) > 3.5)
        lean = (dice.uniform(-0.16, 0.05), dice.uniform(-0.10, 0.10), dice.uniform(-0.5, 0.5))
        prism(place, "doseme", (x + dice.uniform(-0.15, 0.15), y, SEA - 0.30), size, [(0, 1.0), (0.34, 1.0), (0.40, 0.95), (0.405, 0.0)], 5, lean, rock, 540 + i, (12, 18), 0.022, closed=True, ton=dice.uniform(0.75, 1.0), cini=0.0, isik=0.0)


def fallen_column(place, rock):
    """Sağda suya devrilmiş sütun."""
    path = np.array([(7.6, 13.3, 0.16), (9.0, 14.0, 0.10), (10.4, 14.7, 0.02), (11.8, 15.4, -0.10)])
    flutes = lambda a, s: (0.90 + 0.10 * np.abs(np.sin(a * 10 + 0.9 * np.floor(s / 1.15))) ** 0.55) * (1 - 0.05 * smooth(0.03, 0.01, np.abs(s / 1.15 - np.round(s / 1.15)) * 1.15)) * (1 - 0.16 * smooth(0.60, 0.74, fractal(np.cos(a) * 1.5 + 4, np.sin(a) * 1.5 + 4, s * 1.1, 8.0)))
    made = place.tube("devrik", path, [0.46, 0.45, 0.44, 0.43], rock, 9, 13, seam=(0.0, 0.7, -0.8), shape=flutes, dense=(260, 181),
                      kenar=lambda a, s, p: np.clip((flutes(a, s) - 0.94) * 7, -0.9, 0.5), ton=0.92, cini=0.0, isik=0.0)
    p = made.points
    _capped(place, "kirik", rock, p[..., 0], p[..., 1], p[..., 2], 0, 13, 6.0, ton=0.95, kenar=0.1, cini=0.0, isik=0.0)


def jar(place, material, at, size, lean, seed):
    """Dar boyunlu iki kulplu testi (kulpsuz sade gövde)."""
    profile = np.array([(0.0, 0.0), (0.10, 0.02), (0.20, 0.16), (0.33, 0.42), (0.36, 0.66), (0.28, 0.88), (0.13, 1.00), (0.10, 1.12), (0.16, 1.22), (0.15, 1.25), (0.08, 1.20)]) * size
    t = np.linspace(0, 1, 160)
    pick = lambda k, u: np.interp(u * (len(profile) - 1), range(len(profile)), profile[:, k])
    ring = lambda u: ((pick(1, u) / size % 0.24) < 0.05) * (pick(1, u) > 0.3 * size) * (pick(1, u) < 0.95 * size)
    place.lathe("testi", at, lambda u: pick(0, u), lambda u: pick(1, u), material, np.linspace(0, 159, 11).round().astype(int), 13, dense=(160, 121), lean=lean, fine=1.2, closed=False,
                shape=lambda a, u: 1 + 0.02 * (fractal(a * 2, u * 6, 0, seed) - 0.5), boya=lambda a, u: ring(u) * 1.0 + scroll(a * 4, (pick(1, u) / size - 0.53) / 0.18) * (pick(1, u) > 0.53 * size) * (pick(1, u) < 0.71 * size) * 0.9)


def starfish(place, material, at, size, lean, seed):
    arm = lambda a: 0.36 + 0.64 * np.abs(np.cos((a + seed) * 2.5)) ** 3.0
    place.lathe("yildiz", at, lambda t: size * np.cos(t * math.pi / 2), lambda t: size * 0.20 * np.sin(t * math.pi / 2), material, [0, 14, 29], 21, dense=(30, 241), lean=lean, closed=True, fine=1.2,
                shape=lambda a, t: arm(a) * (1 - t) + 0.36 * t, boya=0.0)


# Palmiyeler: dip (x, y), tepesi (x, y, z), kalınlık.
PALMS = (((-9.3, 11.2), (-7.7, 11.5, 5.35), 0.20), ((11.7, 13.8), (10.1, 13.9, 6.0), 0.23), ((-14.8, 17.2), (-13.0, 17.0, 7.0), 0.25))


def palm_trunk(place, skin, foot, top, thick):
    base = float(height(*foot))
    fx, fy = foot
    tx, ty, tz = top
    path = [(fx, fy, base - 0.3), (fx + 0.15 * (tx - fx), fy, base + 0.22 * tz), (fx + 0.50 * (tx - fx), 0.5 * (fy + ty), base + 0.58 * tz), (tx, ty, tz)]
    ring = lambda s: (s / 0.13) % 1
    place.tube("palmiye", path, [thick * 1.45, thick, thick * 0.82, thick * 0.9], skin, 13, 9, seam=(0, 1, -0.1), dense=(420, 72),
               shape=lambda a, s: 0.92 + 0.13 * ring(s) + 0.03 * np.sin(a * 6 + np.floor(s / 0.13) * 2.1), halka=lambda a, s, p: ring(s))


def build(place, root):
    """Bütün yapıları yere koyar."""
    rock = stone(root)
    for i, (x, y, tall, r, lean, broken) in enumerate(COLUMNS):
        column(place, rock, x, y, tall, r, lean, broken, 3.0 + i * 4)
    entablature(place, rock, (-8.2, 21.65), (-2.7, 21.35), 5.33, 11.0, (0, 1))
    entablature(place, rock, (3.7, 21.4), (6.1, 21.5), 5.33, 12.0, (1, 1))
    entablature(place, rock, (9.4, 16.4), (15.6, 18.2), 5.28, 13.0, (1, 0))
    basin(place, rock)
    oyster(place, nacre())
    x, y, z = PEARL
    place.lathe("inci", (x, y, z), lambda t: PEARL_SIZE * np.sin(t * math.pi), lambda t: -PEARL_SIZE * np.cos(t * math.pi), pearl(), 11, 21, dense=(80, 161), live=1.0, fine=1.3)
    arcade(place, rock, (-10.9, 20.4), (-0.80, 0.60), 21.0, (0.55, 0.0, 0.1, 0.0, 1.0))
    broken_edge(place, rock)
    for i, (sx, sy, size) in enumerate(STEPS):
        step_stone(place, rock, sx, sy, size, i)
    fallen_column(place, rock)
    for i, (rx, ry, size, flat) in enumerate(ROCKS):
        boulder(place, rock, rx, ry, size, flat, 4.0 + i * 3.1)
    pot = clay()
    jar(place, pot, (-5.75, 9.35, 0.02), 0.62, (0.25, 1.30, 0.5), 3.0)
    jar(place, pot, (-6.45, 9.75, -0.18), 0.72, (-0.22, -0.18, 0.0), 5.0)
    jar(place, pot, (5.55, 9.75, -0.05), 0.55, (0.5, -1.15, 0.2), 7.0)
    for i, (sx, sy, sz, size, lean) in enumerate(((-7.0, 9.35, 0.22, 0.15, (0.7, -0.2, 0)), (4.55, 9.15, 0.06, 0.13, (0.15, 0.05, 0)), (7.8, 9.55, 0.42, 0.17, (0.9, 0.2, 0)), (-3.4, 9.2, 0.07, 0.10, (0.1, 0, 0)))):
        starfish(place, pot, (sx, sy, sz), size, lean, i * 1.1)
    bark = palm_skin()
    for foot, top, thick in PALMS:
        palm_trunk(place, bark, foot, top, thick)


# --- Bitkiler ---

def frond(bunch, start, toward, length, seed, droop=1.0, tone=(0.86, 1.0)):
    """Palmiye yaprağı: kavis çizip sarkan sap ve iki yanında ince uzun yapraklar."""
    dice = np.random.default_rng(seed)
    t = np.linspace(0, 1, 62)[:, None]
    way = plants.unit(np.array([toward[0], toward[1], 0.0]))
    path = np.asarray(start, float) + way * length * (t - 0.22 * t ** 2.4 * droop) + np.array([0, 0, 1]) * length * (toward[2] * t - 0.62 * droop * t ** 2.1)
    bunch.stem(path, 0.022 * (1 - 0.85 * t[:, 0]) + 0.002, 4)
    along = plants.unit(np.gradient(path, axis=0))
    k = np.arange(6, 62)
    part = t[k, 0]
    long = length * 0.27 * np.sin(math.pi * np.clip(0.16 + 0.80 * part, 0, 1)) ** 0.7
    side = plants.unit(np.cross(along[k], [0, 0, 1]))
    up = np.cross(side, along[k])
    shade = dice.uniform(*tone)
    for sign in (-1, 1):
        lay = side * sign + along[k] * (0.45 + 0.5 * part[:, None]) + [0, 0, -0.55 * droop] + dice.normal(0, 0.07, (len(k), 3))
        bunch.leaves(path[k], lay, up + side * sign * 0.5, long * dice.uniform(0.85, 1.12, len(k)), np.clip(shade + dice.normal(0, 0.03, len(k)), 0, 1), plants.SLIM * [1, 0.62], 0.25, 0.30)


def foliage():
    """Saydam levhalar: palmiye tepeleri ve kum otları. (ad, uzaklık, öbek, asıldığı yan)"""
    leaf, twig = plants.leaf_material(through=0.42), plants.stem_material(color=(0.10, 0.085, 0.030))
    layers = []
    for i, (_, (x, y, z), thick) in enumerate(PALMS):
        b = plants.Bunch()
        dice = np.random.default_rng(60 + i)
        size = 2.6 + 3.0 * (thick - 0.2) * 8
        for k in range(15):
            a = 2 * math.pi * (k + dice.uniform(-0.3, 0.3)) / 15
            high = dice.uniform(0.0, 0.85) if k % 3 else dice.uniform(-0.35, 0.05)
            # Levhası dar kalsın diye öne ve arkaya az uzanır.
            frond(b, (x, y, z), (math.cos(a), 0.45 * math.sin(a), high), size * dice.uniform(0.85, 1.1), 700 + i * 20 + k, dice.uniform(0.85, 1.25))
        layers.append((f"palmiye-{i}", y, b, 1))
    foot = lambda x, y: (x, y, float(height(x, y)) - 0.03)
    for name, away, spots in (("ot-sol", 9.3, ((-7.9, 9.3, 0.62), (-8.8, 9.5, 0.75), (-10.2, 9.6, 0.85), (-11.4, 9.7, 0.9))), ("ot-sag", 9.2, ((7.4, 9.2, 0.55), (9.0, 9.4, 0.75), (10.4, 9.6, 0.9), (11.6, 9.7, 0.9)))):
        b = plants.Bunch()
        for i, (x, y, tall) in enumerate(spots):
            plants.grass(b, foot(x, y), tall, 190, 0.30, 800 + i + (100 if x > 0 else 0), (0.74, 0.93))
        layers.append((name, away, b, 0))
    for name, _, bunch, _ in layers:
        bunch.made(name, (leaf, twig))
    return layers


# Çanağın ağzından dökülen sular, oyunun yönleriyle: ortasının x ve z'si, yarıçap, açının başı ve sonu (derece; 0 kameraya doğru), üst, alt, güç.
FALLS = [[BASIN[0], round(FIGHT_Y - BASIN[1], 2), round(BASIN[2] * 1.11, 2), a, b, BASIN[3], SEA, power] for a, b, power in ((-58, -36, 0.8), (-15, 15, 1.0), (36, 58, 0.8))]
_length = math.sqrt(sum(v * v for v in FRONT_SUN))
GAME = {"nature": "sea", "level": SEA, "falls": FALLS, "low": [SUN_TURN, SUN_UP], "wall": 62, "sun": [round(FRONT_SUN[0] / _length, 3), round(FRONT_SUN[2] / _length, 3), round(-FRONT_SUN[1] / _length, 3)], "sunColor": [1.0, 0.80, 0.70], "sunPower": 4.4, "shadow": 0.5, "gain": 1.5}
