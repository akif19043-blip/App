"""Yıldızlı Çöl: yıldırımı çağırmak için kurulmuş eski bir taş çember.

Dövüş alanı çemberin ortasıdır. Arkasında, ikiye yarılmış dev bir taşın arasında bakır halkalar ve gökten düşmüş bir taş asılı durur;
çevredeki bakır direkler yıldırımı ona taşır. Yanlarda katman katman kızıl kayalar, sağda doğal bir kaya kemeri, ufukta fırtına.
Hepsi burada sayılarla kurulur. Çakan şimşeği, direklerdeki kıvılcımı, parlak yıldızları ve süzülen kumu oyun çizer
(`src/render/storm.ts`); yerleri `json` dosyasına buradan yazılır.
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
from gol import prism
from render import glow
from solid import EYE, FIGHT_Y, Paint, Place, _hash, _turned, cracks, fractal, noise, ridged, smooth

NEAR, FAR = gol.NEAR, 44.0
MOON = (-0.60, -0.46, 0.66)
# Asılı halkaların ortası (x, y, yükseklik) ve en büyüğünün yarıçapı.
RING_AT, RING_SIZE = (0.0, 20.4, 3.65), 2.0
# Taş çember: ortası dövüş alanıdır; açılar arkaya bakan yönden.
CIRCLE = 10.4
# Ateş çanakları: x, y, ağzının yüksekliği. Alevi oyun yakar (`src/render/braziers.ts`).
BOWLS, BOWL_TOP = ((-4.3, 9.0), (4.3, 9.0)), 1.30
# Bakır direkler: x, y, tepesindeki topun yüksekliği.
RODS = ((-4.95, 18.6, 5.65), (4.95, 18.6, 5.45), (-7.55, 12.6, 4.25), (7.75, 12.4, 4.05), (-13.0, 24.5, 7.4), (12.2, 26.5, 7.8))
# Ufuktaki fırtına: çakan yerlerin yönü (yana, yukarı; derece) ve ışığının yayıldığı açı.
STORMS = ((11.5, 6.5, 6.0), (22.0, 9.0, 8.0), (-47.0, 4.5, 6.0))


def around(degrees, reach=CIRCLE):
    """Dövüş alanının çevresinde bir yer; 0 derece tam arkası, artı sağ."""
    a = math.radians(degrees)
    return reach * math.sin(a), FIGHT_Y + reach * math.cos(a)


# --- Gök ve ışık ---

# Bulut haritasının sınırları (derece) ve bir derecede kaç nokta olduğu.
CLOUD_SIDE, CLOUD_LOW, CLOUD_HIGH, CLOUD_FINE = 82, -1, 23, 20


@functools.lru_cache(1)
def _clouds():
    """Fırtına bulutları: üst üste binen kabarıklar. Dolgunluk (0-1), ay ışığı ve kalınlık haritaları."""
    turn, up = np.meshgrid(np.linspace(-CLOUD_SIDE, CLOUD_SIDE, 2 * CLOUD_SIDE * CLOUD_FINE + 1), np.linspace(CLOUD_LOW, CLOUD_HIGH, (CLOUD_HIGH - CLOUD_LOW) * CLOUD_FINE + 1))
    bend = lambda s, seed: fractal(turn / s, up / s, 0, seed, 4) - 0.5
    u, v = turn + 0.9 * bend(1.3, 2.0) + 0.30 * bend(0.35, 4.0), up + 0.9 * bend(1.3, 6.0) + 0.30 * bend(0.35, 8.0)
    dice, balls = np.random.default_rng(17), []

    def heap(x, y, r, deep, level):
        """Bir kabarık ve üstüne konmuş daha küçükleri."""
        balls.append((x, y, r, deep))
        for _ in range((0, 6, 7)[level]):
            a = dice.uniform(0.02, 0.98) * math.pi
            heap(x + r * 0.80 * math.cos(a), y + r * 0.72 * math.sin(a), r * dice.uniform(0.34, 0.56), deep + dice.uniform(0.1, 0.55) * r, level - 1)
    # Kuleler: yana, tepesinin yüksekliği, eni.
    for middle, top, wide in ((21, 13.0, 12.0), (12, 9.5, 8.0), (30, 10.5, 11.0), (40, 11.5, 11.0), (50, 8.5, 11.0), (60, 7.0, 11.0), (71, 5.0, 10.0), (-50, 7.0, 10.0), (-59, 5.5, 10.0), (-41, 4.2, 8.0), (-70, 4.0, 9.0)):
        for k in range(16):
            part = (k / 15) ** 0.8
            r = min(top * 0.36, wide * (0.20 + 0.09 * dice.uniform())) * (1 - 0.30 * part)
            heap(middle + dice.uniform(-0.62, 0.62) * wide * (1.05 - 0.75 * part), 0.2 + (top - r * 1.3) * part, r, dice.uniform(-0.5, 0.5) * r - 0.6 * part, 2)
    depth = np.full(turn.shape, -9.0)
    for x, y, r, deep in balls:
        i = slice(max(0, int((y - r - CLOUD_LOW) * CLOUD_FINE) - 14), max(0, int((y + r - CLOUD_LOW) * CLOUD_FINE) + 14))
        j = slice(max(0, int((x - r + CLOUD_SIDE) * CLOUD_FINE) - 14), max(0, int((x + r + CLOUD_SIDE) * CLOUD_FINE) + 14))
        d = r * r - (u[i, j] - x) ** 2 - (v[i, j] - y) ** 2
        depth[i, j] = np.maximum(depth[i, j], np.where(d > 0, deep + np.sqrt(np.maximum(d, 0)), -9.0))
    full = (depth > -8).astype(float)
    soft = lambda f, n: functools.reduce(lambda g, _: (g + np.roll(g, 1, 0) + np.roll(g, -1, 0) + np.roll(g, 1, 1) + np.roll(g, -1, 1)) / 5, range(n), f)
    solid_ = np.where(full > 0, depth, -0.5)
    fine, broad = soft(solid_, 26) * 0.72 + soft(solid_, 5) * 0.28, soft(solid_, 90)
    gy, gx = np.gradient(fine, 1 / CLOUD_FINE)
    size = np.sqrt(gx ** 2 + gy ** 2 + 1)
    lit = np.clip((0.62 * gx - 0.60 * gy + 0.50) / size, 0, 1)  # Ay sol üsttendir.
    lit = lit * np.clip(0.60 + 0.42 * (fine - broad), 0.20, 1.2)
    # Kenarı lif lif dağılır.
    edge = soft(full, 26) + 0.55 * (fractal(turn / 0.9, up / 0.7, 0, 12.0, 5) - 0.5)
    return smooth(0.30, 0.78, edge), soft(lit, 2), np.clip(broad, 0, 6) / 6


def _bank(turn, up, which=0):
    """Bulut haritasından okur: 0 dolgunluk, 1 ay ışığı, 2 kalınlık."""
    field = _clouds()[which]
    fx = np.clip((turn + CLOUD_SIDE) * CLOUD_FINE, 0, field.shape[1] - 1.001)
    fy = np.clip((up - CLOUD_LOW) * CLOUD_FINE, 0, field.shape[0] - 1.001)
    i, j = fy.astype(int), fx.astype(int)
    p, q = fy - i, fx - j
    return (field[i, j] * (1 - q) + field[i, j + 1] * q) * (1 - p) + (field[i + 1, j] * (1 - q) + field[i + 1, j + 1] * q) * p


def sky(x, y, z):
    """Çöl gecesi: ufukta batan günün son kızılı, tepede mor lacivert, soldan yükselen Samanyolu, sağda fırtına bulutu."""
    up = np.degrees(np.arcsin(np.clip(z, -1, 1)))
    turn = np.degrees(np.arctan2(x, y))
    t = np.clip(up / 38, 0, 1)[..., None] ** 0.6
    out = np.array([0.105, 0.078, 0.190]) * (1 - t) + np.array([0.007, 0.010, 0.046]) * t
    warm = np.exp(-np.maximum(up, 0) / 3.6) * np.exp(-((turn + 22) / 30) ** 2)
    out = out + warm[..., None] * np.array([0.95, 0.36, 0.13]) + (np.exp(-np.maximum(up, 0) / 9.0) * np.exp(-((turn + 18) / 44) ** 2))[..., None] * np.array([0.13, 0.045, 0.060])
    # Yıldızlar ve bulutlar yalnızca görünen yanda hesaplanır; arkada kalan gök düz renktir.
    seen = (np.abs(turn) < 80) & (up > -1) & (up < 56)
    out[seen] = _heavens(turn[seen], up[seen], out[seen])
    return np.where((up < 0)[..., None], np.array([0.105, 0.070, 0.085]), out)


def _heavens(turn, up, out):
    """Göğün ince işi: Samanyolu, küçük yıldızlar, fırtına bulutu."""
    # Samanyolu: ortası sıcak ve parlak, içinden karanlık toz geçer.
    slope = math.radians(33)
    along, off = (-turn - 3) * math.cos(slope) + up * math.sin(slope), (up - 3) * math.cos(slope) - (-turn - 3) * math.sin(slope)
    off = off + 2.4 * (fractal(along / 11, off / 11, 0, 4.0, 4) - 0.5) * 2
    band = np.exp(-(off / 5.6) ** 2)
    heart = np.exp(-(off / 2.9) ** 2) * (0.45 + 0.75 * np.exp(-((along - 15) / 15) ** 2))
    lump = fractal(along / 3.4, off / 2.2, 2.0, 9.0, 6)
    dust = smooth(0.50, 0.72, ridged(along / 13, off / 6.5, 1.0, 6.0, 6)) * np.exp(-((off + 0.4) / 3.0) ** 2)
    milk = (band * (0.35 + 1.1 * smooth(0.30, 0.75, lump)))[..., None] * np.array([0.075, 0.078, 0.170]) + (heart * (0.35 + 1.2 * smooth(0.35, 0.75, lump)))[..., None] * np.array([0.300, 0.190, 0.170])
    clear = smooth(1.5, 9.0, up)
    out = out + milk * ((1 - 0.88 * dust) * clear)[..., None]
    # Küçük yıldızlar; büyükleri oyun çizer.
    for cell, keep, power, seed in ((1.0, 0.50, 1.0, 3.0), (0.52, 0.62, 0.45, 5.0)):
        cx, cy = np.floor(turn / cell), np.floor(up / cell)
        px, py, size = (_hash(cx, cy, k, seed) for k in (1, 2, 3))
        away = np.hypot(turn / cell - cx - 0.2 - 0.6 * px, up / cell - cy - 0.2 - 0.6 * py) * cell
        star = np.exp(-(away / (0.036 + 0.022 * size ** 6)) ** 2) * (size > keep + 0.17 - 0.42 * band + 0.42 * (fractal(turn / 6, up / 6, 0, 3.0, 3) - 0.5) * 2) * (0.16 + 1.1 * size ** 7) * power * (1 - 0.8 * dust * band)
        tone = _hash(cx, cy, 4, seed)[..., None]
        out = out + (star * smooth(3, 12, up))[..., None] * (np.array([0.80, 0.88, 1.0]) * tone + np.array([1.0, 0.82, 0.62]) * (1 - tone))
    # Fırtına bulutu: ay soldan vurur, kabarıkların sağ altı koyudur; dibi günün son ışığıyla kızarır.
    body, lit, thick = (_bank(turn, up, k) * (up < CLOUD_HIGH) for k in range(3))
    foot = np.exp(-np.maximum(up, 0) / 3.2)[..., None]
    cloud = np.array([0.020, 0.018, 0.050]) + lit[..., None] ** 1.8 * np.array([0.42, 0.42, 0.68]) * (1 - 0.55 * foot)
    cloud = cloud * (1 - 0.35 * (thick * smooth(7, 1, up))[..., None])
    cloud = cloud + foot * (np.exp(-((turn + 10) / 36) ** 2) * (0.4 + 0.6 * lit))[..., None] * np.array([0.40, 0.14, 0.06])
    # Tepesinden rüzgârla sağa sıyrılan ince örtü.
    anvil = smooth(0.42, 0.72, fractal((turn - up * 0.8) / 10, up / 1.5, 0, 14.0, 5)) * np.exp(-((turn - 34) / 15) ** 2) * np.exp(-((up - 13.2 - 0.05 * (turn - 27)) / 1.9) ** 2)
    out = out * (1 - 0.75 * anvil[..., None]) + anvil[..., None] * np.array([0.125, 0.120, 0.235])
    # Bulutun altından inen yağmur perdeleri.
    rain = smooth(3.0, 1.2, up) * thick ** 0.5 * (0.35 + 0.65 * fractal((turn + up * 0.5) / 0.8, up / 30, 0, 8.0, 4))
    cloud = cloud * (1 - 0.6 * rain[..., None]) + rain[..., None] * np.array([0.048, 0.044, 0.088])
    return out * (1 - body[..., None]) + cloud * body[..., None]


world = functools.partial(gol.world, look=sky)


def lights():
    """Ay soldan ve önden vurur; fırtınanın moru sağ arkadan kenarları çizer; ateşler ve asılı taş kendi çevresini boyar."""
    for way, power, color, soft in ((MOON, 2.35, (0.55, 0.69, 1.0), 0.02), ((0.72, 0.66, 0.24), 0.9, (0.55, 0.42, 1.0), 0.10), ((-0.50, 0.86, 0.12), 0.8, (1.0, 0.46, 0.22), 0.10)):
        lamp = bpy.data.lights.new("isik", "SUN")
        lamp.energy, lamp.color, lamp.angle = power, color, soft
        made = bpy.data.objects.new("isik", lamp)
        made.rotation_euler = Vector(way).to_track_quat("Z", "Y").to_euler()
        bpy.context.scene.collection.objects.link(made)
    for x, y in BOWLS:
        glow((x, y, BOWL_TOP + 0.50), 0.24, 250, (1.0, 0.43, 0.14))
    x, y, z = RING_AT
    glow((x, y - 1.6, z - 0.2), 0.5, 300, (0.42, 0.50, 1.0))
    glow((x, y + 1.6, z + 0.2), 0.5, 380, (0.42, 0.50, 1.0))


def haze(rgb, away, height, turn=0.0):
    """Gecenin moru uzaklaştıkça basar; solda günün son kızılına döner."""
    low = np.exp(-np.maximum(np.asarray(height, float), 0) / 5.0)
    thick = 1 - np.exp(-np.maximum(away - 12, 0) * (0.0022 + 0.0060 * low))
    thick = np.minimum(thick, 0.55)[..., None]
    warm = np.exp(-((np.asarray(turn, float) + 24) / 26) ** 2)[..., None]
    return rgb * (1 - thick) + (np.array([0.086, 0.066, 0.160]) * (1 - warm) + np.array([0.300, 0.130, 0.100]) * warm) * thick


PLAIN = None  # Ufka kadar kum tepeleri `far` içinde kurulur.
GRAIN = 0.6
DETAIL = {"kokerbum": 1.3}


def far(root):
    """Yalnızca gök resmine giren uzaklar: kum tepeleri ve üstlerinden yükselen masa dağlar."""
    turn, t = np.meshgrid(np.radians(np.linspace(-80, 80, 2600)), np.linspace(0, 1, 900))
    away = 34 * (1500 / 34) ** t
    x, y = away * np.sin(turn), away * np.cos(turn)
    side = np.degrees(turn)
    size = np.clip(away / 300, 0.10, 1)
    dune = ridged(x / 130 + 0.4 * fractal(x / 60, y / 60, 0, 2.0, 3), y / 52, 0, 5.0, 3)
    sand = 1.3 * smooth(34, 60, away) + 10 * size * (dune - 0.42) + 1.4 * fractal(x / 9, y / 5, 0, 3.0)
    place = Place()
    skin = Paint("uzak-kum")
    skin.set(Base_Color=skin.mix(skin.noise(0.05, 6), (0.30, 0.155, 0.080), (0.46, 0.270, 0.150)), Roughness=0.95)
    place.sheet("uzak-kum", x, y, np.minimum(sand, 0.4 + away * 0.012), skin.material, 2, 2)
    rock = strata(root, "uzak-kaya", 0.10)
    # Masa dağlar: dik yamaçlı, tepesi düz; ortada halkaların arkası açık kalır.
    for i, (middle, reach, wide, tall) in enumerate(((-30, 420, 46, 38), (-19, 520, 24, 42), (-14.5, 540, 8, 33), (-43, 330, 40, 26), (-58, 280, 42, 30), (12, 560, 26, 36), (18.5, 600, 9, 46), (29, 460, 40, 29), (46, 340, 44, 31), (62, 280, 40, 27))):
        a = math.radians(middle)
        butte(place, rock, reach * math.sin(a), reach * math.cos(a), -4, wide, tall + 4, 300.0 + i * 3.7, 3.0, dense=(150, 420), steps=4, shelf=0.055)
    return place.build()


# --- Malzemeler ---

def _dull(p, root, size, saturation, bright):
    node = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(os.path.join(root, "asset/rock_05_2k_jpg/rock_05_diff_2k.jpg"), size, plain=True), node.inputs["Color"])
    node.inputs["Saturation"].default_value, node.inputs["Value"].default_value = saturation, bright
    return node.outputs["Color"]


def _shade(p, color, factor):
    node = p.nodes.new("ShaderNodeVectorMath")
    node.operation = "SCALE"
    p.links.new(color, node.inputs[0])
    p.links.new(factor, node.inputs["Scale"])
    return node.outputs[0]


def _sanded(p, rock, amount=1.0):
    """Yukarı bakan yerlere konmuş kum."""
    facing = p.add(p.split(p.normal)[2], p.mul(p.add(p.noise(2.2, 6), -0.5), 0.7))
    return p.mix(p.mul(p.ramp(facing, 0.62, 0.90), amount), rock, p.mix(p.noise(1.4, 5), (0.34, 0.185, 0.100), (0.54, 0.330, 0.190)))


def strata(root, name="katman", scale=1.0):
    """Rüzgârın oyduğu kum taşı: kızıl, sarı ve kahve katmanlar yerden yukarı dizilir. `scale`: uzak dağlarda katmanlar kalınlaşır."""
    p = Paint(name)
    bands = p.noise(1.15 * scale, 7, 0.0, 0.62, stretch=(0.055, 0.055, 1.0))
    fine = p.noise(5.2 * scale, 5, 0.0, 0.6, stretch=(0.045, 0.045, 1.0))
    rock = p.mix(p.ramp(bands, 0.30, 0.62), (0.170, 0.076, 0.050), (0.34, 0.165, 0.095))
    rock = p.mix(p.mul(p.ramp(bands, 0.56, 0.72), 0.7), rock, (0.46, 0.300, 0.190))
    rock = p.mix(p.mul(p.ramp(fine, 0.50, 0.66), 0.32), rock, p.mix(1.0, rock, (0.44, 0.36, 0.34), "MULTIPLY"))
    if scale == 1.0:
        rock = p.mix(0.42, rock, p.mix(1.0, _dull(p, root, 3.0, 0.9, 1.9), (1.0, 0.70, 0.50), "MULTIPLY"))
    rock = _shade(p, rock, p.mul(p.value("ton"), p.math("MAXIMUM", 0.18, p.math("MULTIPLY_ADD", p.value("kenar"), 0.8, 1.0))))
    rock = _sanded(p, rock, 0.85)
    rough = p.add(p.mul(p.photo(os.path.join(root, "asset/rock_05_2k_jpg/rock_05_disp_2k.jpg"), 3.0), 0.6), p.mul(fine, 0.8))
    p.set(Base_Color=rock, Roughness=0.92, Normal=p.bump(rough, 0.05 / scale ** 0.6, 0.8))
    return p.material


def stone(root):
    """Çemberin taşı: kum taşından koyu, morumsu gri. `bakir` oymalara dövülmüş bakır, `isik` onların içinde gezinen elektrik."""
    p = Paint("cember-tasi")
    rock = p.mix(0.55, p.mix(p.noise(0.9, 7), (0.082, 0.072, 0.092), (0.215, 0.180, 0.195)), _dull(p, root, 1.9, 0.25, 0.95))
    runs = p.ramp(p.noise(1.5, 6, 0.4, stretch=(2.6, 2.6, 0.24)), 0.48, 0.74)
    rock = p.mix(p.mul(runs, 0.55), rock, p.mix(1.0, rock, (0.42, 0.36, 0.42), "MULTIPLY"))
    lichen = p.mul(p.ramp(p.noise(3.6, 7, 0.6), 0.60, 0.68), p.ramp(p.noise(0.8, 3), 0.44, 0.60))
    rock = p.mix(p.mul(lichen, 0.55), rock, p.mix(p.noise(5, 3), (0.40, 0.200, 0.060), (0.30, 0.270, 0.170)))
    rock = _shade(p, rock, p.mul(p.value("ton"), p.math("MAXIMUM", 0.14, p.math("MULTIPLY_ADD", p.value("kenar"), 0.9, 1.0))))
    rock = _sanded(p, rock, 0.8)
    worn = p.ramp(p.noise(6.0, 6), 0.40, 0.62)
    metal = p.mix(worn, (0.075, 0.200, 0.160), (0.86, 0.390, 0.170))
    copper_ = p.value("bakir")
    p.set(Base_Color=p.mix(copper_, rock, metal), Metallic=p.mul(copper_, p.mul(worn, 0.6)), Roughness=p.ramp(copper_, 0, 1, 0.88, 0.45),
          Emission_Color=(0.34, 0.46, 1.0), Emission_Strength=p.mul(p.value("isik"), 0.34),
          Normal=p.bump(p.photo(os.path.join(root, "asset/rock_05_2k_jpg/rock_05_disp_2k.jpg"), 1.9), 0.030, 0.8))
    return p.material


def copper():
    """Dövme bakır: çıkıntıları parlak, kuytuları yeşil pas. `pas` pası artırır."""
    p = Paint("bakir")
    worn = p.ramp(p.math("SUBTRACT", p.noise(4.5, 7), p.mul(p.value("pas"), 0.22)), 0.38, 0.54)
    skin = p.mix(p.noise(9, 4), (0.052, 0.180, 0.140), (0.150, 0.360, 0.270))
    metal = p.mix(p.noise(14, 3), (0.62, 0.235, 0.100), (0.95, 0.47, 0.23))
    p.set(Base_Color=p.mix(worn, skin, metal), Metallic=p.mul(worn, 0.75), Roughness=p.ramp(worn, 0, 1, 0.80, 0.36),
          Emission_Color=(0.46, 0.56, 1.0), Emission_Strength=p.mul(p.value("isik"), 1.2), Normal=p.bump(p.noise(22, 3), 0.006, 0.7))
    return p.material


def star_iron():
    """Gökten düşen taş: erimiş kara demir, çatlaklarında mor beyaz ışık."""
    p = Paint("gok-tasi")
    p.set(Base_Color=p.mix(p.noise(4, 6), (0.022, 0.020, 0.028), (0.110, 0.095, 0.115)), Metallic=0.5, Roughness=0.42,
          Emission_Color=(0.42, 0.52, 1.0), Emission_Strength=p.mul(p.value("isik"), 3.2), Normal=p.bump(p.noise(7, 6), 0.05, 0.9))
    return p.material


def bolt_glass():
    """Yıldırımın kuma değdiği yerde eriyen kumdan kalan cam."""
    p = Paint("yildirim-cami")
    p.set(Base_Color=p.mix(p.ramp(p.noise(8, 6), 0.42, 0.66), (0.022, 0.030, 0.046), (0.20, 0.175, 0.155)), Roughness=0.22, IOR=1.5,
          Emission_Color=(0.32, 0.46, 1.0), Emission_Strength=p.mul(p.value("isik"), 0.16), Normal=p.bump(p.noise(16, 4), 0.012, 0.9))
    return p.material


def floor(root, masks):
    """Çemberin ortası: soluk kum taşı döşeme, lacivert yıldız taşından arma, bakır kakma; dışarı doğru rüzgârın çizdiği kum. `masks`: `ground_masks`."""
    p = Paint("zemin")
    shard, inlay, groove = p.split(p.picture(masks[..., :4]))[:3]
    lift, sand, ripple = p.split(p.picture(masks[..., 4:8]))[:3]
    ray, crack, light = p.split(p.picture(masks[..., 8:12]))[:3]
    rock = p.mix(1.0, p.mix(0.55, _dull(p, root, 1.7, 0.7, 1.7), (0.50, 0.310, 0.190)), p.mix(lift, (0.46, 0.40, 0.38), (0.98, 0.90, 0.82)), "MULTIPLY")
    # Lacivert taşın içindeki sarı kıymıklar yıldız gibi parlar.
    flecks = p.ramp(p.noise(46, 2, 0, 0.7), 0.70, 0.76)
    blue = p.mix(p.noise(2.0, 7, 1.0), (0.009, 0.014, 0.062), (0.032, 0.056, 0.185))
    blue = p.mix(p.mul(flecks, 0.8), blue, (0.80, 0.56, 0.26))
    rock = p.mix(p.mul(shard, 0.96), rock, blue)
    rock = p.mix(p.mul(ray, 0.92), rock, p.mix(p.noise(1.8, 5), (0.130, 0.040, 0.026), (0.27, 0.092, 0.050)))
    rock = p.mix(p.math("MAXIMUM", groove, crack), rock, (0.040, 0.026, 0.024))
    grit = p.add(p.mul(p.noise(120, 2, 0, 0.8), 0.6), p.mul(p.noise(38, 3), 0.4))
    dune = p.mix(p.noise(0.8, 6), (0.40, 0.215, 0.115), (0.60, 0.365, 0.205))
    dune = p.mix(1.0, dune, p.mix(p.ramp(grit, 0.40, 0.66), (0.70, 0.66, 0.64), (1, 1, 1)), "MULTIPLY")
    dune = p.mix(1.0, dune, p.mix(ripple, (0.84, 0.80, 0.82), (1.05, 1.03, 1.0)), "MULTIPLY")
    ground = p.mix(sand, rock, dune)
    metal = p.mul(inlay, p.math("SUBTRACT", 1.0, sand))
    worn = p.ramp(p.noise(5.0, 5), 0.36, 0.60)
    ground = p.mix(metal, ground, p.mix(worn, (0.085, 0.190, 0.150), (0.90, 0.420, 0.180)))
    p.set(Base_Color=ground, Metallic=p.mul(metal, 0.45), Roughness=p.math("SUBTRACT", p.ramp(metal, 0, 1, 0.88, 0.42), p.mul(shard, 0.35)),
          Emission_Color=(0.30, 0.44, 1.0), Emission_Strength=p.mul(light, 0.42))
    bare = p.math("SUBTRACT", 1.0, sand)
    scan = p.photo(os.path.join(root, "asset/rock_05_2k_jpg/rock_05_disp_2k.jpg"), 1.7)
    fine = p.bump(p.add(p.mul(scan, bare), p.mul(grit, 0.35)), 0.016, 0.8)
    depth = p.add(p.mul(bare, p.math("MULTIPLY_ADD", p.math("MAXIMUM", groove, crack), -0.9, 1.0)), p.add(p.mul(p.mul(sand, ripple), 1.1), p.mul(sand, 0.4)))
    p.set(Normal=p.bump(depth, 0.030, 1.0, fine))
    return p.material


# --- Zemin ---

def ground_grid(wide, tall):
    y = np.linspace(NEAR, FAR, 6000)
    need = 1 / np.maximum(y + 0.3, 3.6) ** 1.9
    way = np.concatenate([[0], np.cumsum((need[1:] + need[:-1]) / 2)])
    y = np.interp(np.linspace(0, way[-1], tall), way, y)
    s, y = np.meshgrid(np.linspace(-1, 1, wide), y)
    return s * (4.8 + 0.86 * np.maximum(y + 0.5, 0)), y


def height(x, y):
    """Zeminin yüksekliği (metre): çemberin içi düz, dışı kum tepeleri. En arkadaki sırt ufkun birleştiği yeri örter."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    away = np.hypot(x, y - FIGHT_Y)
    out = smooth(8.6, 21, away)
    lane = smooth(3.0, 8.0, np.abs(x) + 0.25 * np.maximum(y - 22, 0))  # Halkalara giden yol açıktır.
    crest = 1 - np.abs(2 * noise(x * 0.075 + 0.5 * fractal(x * 0.05, y * 0.05, 0, 4.0, 3), y * 0.15, 0.0, 6.0) - 1)
    dune = out * (0.25 + 0.75 * lane) * (0.25 + 1.75 * crest ** 1.6)
    ridge = 2.5 * np.exp(-((y - 37 - 2.4 * np.sin(x * 0.11 + 1.0)) / 5.0) ** 2) * (0.85 + 0.3 * noise(x * 0.10, 3.0, 0, 2.0))
    heap = 0.10 * smooth(7.5, 9.5, away) * fractal(x * 0.5, y * 0.5, 0, 9.0, 3)
    lift = np.maximum(dune, ridge) + heap
    return lift * np.clip(smooth(6.6, 8.4, np.abs(x)) + smooth(3.9, 5.6, np.abs(y - FIGHT_Y)), 0, 1)


def ground(place, material, wide=729, tall=620):
    x, y = ground_grid(wide, tall)
    flat = np.searchsorted(y[:, 0], (NEAR, -1.0, 1.5, 4.0, 6.5, 8.8))
    rows = np.concatenate([flat, np.linspace(np.searchsorted(y[:, 0], 9.8), tall - 1, 28).astype(int)])
    return place.sheet("zemin", x, y, height(x, y), material, rows, 49, live=1.0, flipped=False)


def _segments(x, y, lines, reach):
    """Noktaların çizgi parçalarına en yakın uzaklığı; `reach`ten uzağa bakmaz."""
    out = np.full(x.shape, 9.0)
    for (ax, ay), (bx, by) in lines:
        near = (x > min(ax, bx) - reach) & (x < max(ax, bx) + reach) & (y > min(ay, by) - reach) & (y < max(ay, by) + reach)
        px, py = x[near], y[near]
        t = np.clip(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / max((bx - ax) ** 2 + (by - ay) ** 2, 1e-9), 0, 1)
        out[near] = np.minimum(out[near], np.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)))
    return out


def star_map():
    """Döşemedeki takımyıldızlar: çizgiler ve yıldızların yeri (alanın ortasından, metre). Uydurmadır, gökteki hiçbirine benzemez."""
    dice, lines, dots = np.random.default_rng(23), [], []
    for i in range(9):
        a, r = (i + 0.5) / 9 * 2 * math.pi, 4.25
        path = [(r + dice.uniform(-0.45, 0.45), a + (k - 1.9) * 0.135 + dice.uniform(-0.03, 0.03)) for k in range(4 + i % 2)]
        spots = [(q * math.cos(b), q * math.sin(b)) for q, b in path]
        lines += list(zip(spots, spots[1:]))
        if i % 3 == 0:
            q, b = path[1]
            spots.append(((q + 0.42) * math.cos(b + 0.03), (q + 0.42) * math.sin(b + 0.03)))
            lines.append((spots[1], spots[-1]))
        dots += [(sx, sy, dice.uniform(0.034, 0.066)) for sx, sy in spots]
    return lines, dots


def ground_masks(wide, tall):
    """Zeminin payları, dörder dörder: arma, bakır, derz, ışıma (saydamlık); açıklık, kum, kum dalgası; şimşek kuşağı, çatlak, ışık."""
    x, y = ground_grid(wide, tall)
    dx, dy = x, y - FIGHT_Y
    away, turn = np.hypot(dx, dy), np.arctan2(dy, dx) / (2 * math.pi)
    one = np.ones_like(x)
    line = lambda distance, width: smooth(width, width * 0.45, np.abs(distance))
    shard, rim = temple.emblem(dx / 2.30, dy / 2.30)
    # Kuşak: iç içe geçen şimşek dişleri.
    tooth = np.abs(((turn * 30) % 1) * 1.6 - 0.8 * ((turn * 30) % 1 > 0.62) * 1.6 / 0.8 * 0.62)
    edge_at = 2.66 + 0.42 * np.clip(tooth, 0, 1)
    ring = (away > 2.62) & (away < 3.14)
    ray = ring * smooth(-0.012, 0.012, edge_at - away)
    inlay = np.maximum.reduce([line(rim * 2.30, 0.026), line(away - 2.54, 0.024), line(away - 3.22, 0.030), line(away - 5.10, 0.030), ring * line((edge_at - away) * 0.6, 0.016)])
    lines, dots = star_map()
    stars = np.zeros_like(x)
    for sx, sy, size in dots:
        far_ = np.hypot(dx - sx, dy - sy)
        stars = np.maximum(stars, smooth(size, size * 0.6, far_))
    paths = line(_segments(dx, dy, lines, 0.1), 0.017)
    inlay = np.maximum.reduce([inlay, paths, stars])
    worn = smooth(0.18, 0.44, fractal(x * 1.2, y * 1.2, 0.0, 8.0))
    inlay = inlay * worn
    joint, own = np.zeros_like(x), np.full_like(x, 0.62)
    for inner, outer, count, seed in ((3.22, 5.10, 18, 1.0), (5.10, 6.30, 30, 2.0), (6.30, 7.60, 34, 3.0)):
        band = (away > inner) & (away <= outer)
        f = turn * count + seed * 0.37
        gap = np.minimum(np.abs(f - np.round(f)) / count * 2 * math.pi * away, np.minimum(away - inner, outer - away))
        joint, own = np.where(band, smooth(0.030, 0.008, gap), joint), np.where(band, _hash(np.floor(f + 0.5) % count, seed, 0, 5.0), own)
    # Halkalara giden taş yol.
    lane = (np.abs(x) < 1.55 + 0.1 * noise(y * 1.3, np.sign(x), 0, 3.0)) & (away > 7.6) & (y > FIGHT_Y) & (y < 17.6)
    seams, slabs, _ = temple.blocks(x + 20, y + 0.4, 1.12, 1.45, 4.0)
    joint, own = np.where(lane, seams, joint), np.where(lane, slabs, own)
    crack = 0.9 * cracks(x, y, 2.4, 14.0, 0.014) * smooth(0.44, 0.60, fractal(x * 0.5, y * 0.5, 3.0, 21.0)) * smooth(2.0, 3.0, away)
    lift = np.clip(0.25 + 0.65 * own + 0.25 * (fractal(x * 1.6, y * 1.6, 0, 9.0) - 0.5), 0, 1)
    # Kum döşemenin üstüne diller hâlinde yürür.
    tongue = fractal(x * 0.34, y * 0.80, 2.0, 11.0, 6) + 0.10 * (fractal(x * 2.2, y * 5.0, 0, 8.0, 3) - 0.5)
    sand = smooth(0.50, 0.60, tongue + 0.34 * smooth(4.6, 8.0, away) - 0.17 * smooth(4.4, 2.8, away) - 0.20 * lane * smooth(17.6, 12, y))
    sand = np.maximum(sand, smooth(7.0, 7.9, away + 0.9 * (tongue - 0.5)) * (1 - 0.9 * lane))
    sand = np.maximum(sand, 0.75 * joint * smooth(0.42, 0.56, tongue + 0.1))
    # Rüzgârın çizdiği dalgalar: çatallanan, eğri çizgiler.
    bend = 1.0 * fractal(x * 0.40, y * 0.40, 0, 13.0, 3) + 0.42 * fractal(x * 1.7, y * 1.7, 0, 3.0, 3)
    wave = ((y * 0.90 + x * 0.30 + bend) / (0.21 + 0.012 * np.maximum(y - 8, 0))) % 1
    ripple = np.where(wave < 0.70, wave / 0.70, (1 - wave) / 0.30) * smooth(0.6, 1.0, sand)
    ripple = 0.5 + (ripple - 0.5) * smooth(26, 12, y) * smooth(0.6, 1.0, sand)
    light = np.maximum(stars, 0.42 * paths) * worn * (1 - sand)
    glow_ = np.maximum(light, 0.35 * inlay * (1 - sand)) * 0.9
    parts = [shard * 1.0, inlay, joint, glow_, lift, sand, ripple, one, ray, crack, light, one]
    return np.stack(parts, -1).astype(np.float32)


# --- Parçalar ---

def butte(place, rock, x, y, base, wide, tall, seed, neck=1.0, dense=(210, 300), rows=15, columns=17, steps=None, cap=1.0, shelf=0.13, name="kaya"):
    """Katmanlı kaya: sert katmanlar raf gibi dışarıda kalır. `neck` 1'den küçükse beli incelir (mantar kaya), büyükse masa dağdır."""
    layers = steps or 7
    rugged = 1.8 if neck < 1 else 1.0  # İnce belli kayalar torna işi gibi yuvarlak durmasın.

    def ledge(h):
        """Her katmanın yumuşak altı oyulur, sert üstü taşar."""
        f = h * layers + 0.55 * np.sin(h * 7 + seed) + 0.25 * np.sin(h * 23 + seed * 2)
        k = np.floor(f)
        return (0.35 + 0.65 * _hash(k, seed, 0, 7.0)) * smooth(0.10, 0.75, f - k) * smooth(1.0, 0.90, f - k)

    def shape(a, t):
        c, s = np.cos(a), np.sin(a)
        h = np.minimum(t / 0.90, 1)
        lobes = 0.62 + 0.62 * ridged(c * 0.8 + seed, s * 0.8, h * 0.30, 2.0, 5) ** 0.8
        flute = (0.10 if neck < 2 else 0.20) * (fractal(c * 4.2 + seed, s * 4.2, h * 0.6, 5.0, 4) - 0.5) * 2
        rag = 0.09 * (fractal(c * 9, s * 9, h * 7 + seed, 3.0, 5) - 0.5) * 2
        # Yukarıdan aşağı inen derin yarıklar ve kopmuş bloklar.
        split = 0.16 * smooth(0.80, 0.97, ridged(c * 2.6 + 0.10 * np.sin(h * 11 + seed), s * 2.6, h * 0.25 + seed, 9.0, 3))
        block = 0.09 * np.floor(3 * fractal(c * 2.4, s * 2.4, np.floor(h * layers * 1.6) * 1.7 + seed, 6.0, 2)) / 3
        return (lobes + flute + rag * rugged + (block - split) * rugged) * (1 - shelf / 2 + shelf * ledge(h))

    def radius(t):
        h = np.minimum(t / 0.90, 1)
        if neck < 1:
            body = neck + (1 - neck) * (smooth(0.30, 0.0, h) * 1.15 + cap * smooth(0.52, 0.74, h))
        else:
            body = 1.0 + 0.9 * np.maximum(0.42 - h, 0) ** 1.4 * (1 if neck < 2 else 2.0) + 0.05 * (1 - h)
        return wide * body * np.where(t > 0.90, np.sqrt(np.maximum(1 - (t - 0.90) / 0.10, 0)), 1)
    place.lathe(name, (x, y, base), radius, lambda t: tall * np.minimum(t / 0.90, 1) + 0.05 * tall * smooth(0.90, 1.0, t), rock, rows, columns, dense=dense, shape=shape,
                ton=lambda a, t: 0.80 + 0.35 * noise(np.cos(a) * 2, np.sin(a) * 2, t * 5, seed), kenar=lambda a, t: np.clip((shape(a, t) - 0.98) * 1.9, -0.75, 0.5))


def bluff(place, rock, x, y, base, wide, tall, seed, layers=6, name="kaya"):
    """Yakındaki masa kaya: her katmanı dik bir duvar, üstü düz bir basamak. Oyuna giren köşeler basamakların kenarındadır."""
    dice = np.random.default_rng(int(seed * 10))
    thick = np.cumsum(dice.uniform(0.6, 1.5, layers))
    tops = thick / thick[-1]
    points, floor_ = [], 0.0
    for k, top in enumerate(tops):
        reach = 1 + 0.46 * (1 - (k + 0.5) / layers) ** 1.5 + dice.uniform(-0.03, 0.03)
        points += [(reach, floor_, k), (reach * 0.985, (floor_ + top) / 2, k), (reach * 0.97, top - 0.014, k), (reach * 0.935, top, k)]
        floor_ = top
    points += [(0.45, 1.012, layers - 1), (0.0, 1.02, layers - 1)]
    points = np.array(points)
    n = 8
    at = np.linspace(0, len(points) - 1, n * (len(points) - 1) + 1)
    r, h = (np.interp(at, range(len(points)), points[:, i]) for i in (0, 1))
    pick = lambda v, t: np.interp(t * (len(at) - 1), range(len(at)), v)
    own = lambda t: points[np.clip(np.floor(t * (len(points) - 1) + 1e-6).astype(int), 0, len(points) - 1), 2]

    def shape(a, t):
        c, s_, high, k = np.cos(a), np.sin(a), pick(h, t), own(t)
        lobes = 0.62 + 0.62 * ridged(c * 0.8 + seed, s_ * 0.8, high * 0.20, 2.0, 5) ** 0.8
        flute = 0.10 * (fractal(c * 4.2 + seed, s_ * 4.2, high * 0.5, 5.0, 4) - 0.5) * 2
        split = 0.12 * smooth(0.80, 0.97, ridged(c * 2.6 + 0.06 * np.sin(high * 9 + seed), s_ * 2.6, high * 0.25 + seed, 9.0, 3))
        block = 0.12 * np.floor(3 * fractal(c * 2.4, s_ * 2.4, k * 1.7 + seed, 6.0, 2)) / 3
        rag = 0.035 * (fractal(c * 11, s_ * 11, high * 14 + seed, 3.0, 5) - 0.5) * 2
        return lobes + flute + block + rag - split

    def edge(a, t):
        f = (t * (len(points) - 1)) % 4 / 4  # Katmanın içinde aşağıdan yukarı.
        return np.clip((shape(a, t) - 1.0) * 1.6 + 0.35 * smooth(0.45, 0.70, f) - 0.55 * smooth(0.10, 0.0, f), -0.75, 0.6)
    place.lathe(name, (x, y, base), lambda t: wide * pick(r, t), lambda t: tall * pick(h, t), rock, np.arange(0, len(at), n), 21, dense=(len(at), 300), shape=shape,
                ton=lambda a, t: 0.80 + 0.30 * noise(np.cos(a) * 2, np.sin(a) * 2, own(t) * 2.3, seed), kenar=edge)


def strokes(kind, seed):
    """Dikili taşların önündeki oyma: 0 dallanan yıldırım, 1 yıldızlar, 2 ayın evreleri. Çizgiler ve halkalar (yana, yukarı; taşın boyunun payı)."""
    dice = np.random.default_rng(int(seed))
    if kind == 0:
        path = [(dice.uniform(-0.10, 0.10) + 0.12 * (-1) ** k, 0.90 - 0.095 * k) for k in range(8)]
        lines = list(zip(path, path[1:]))
        for k in (1, 3, 4):
            a, side = path[k], 1 if path[k][0] > 0 else -1
            b = (a[0] + side * 0.11, a[1] - 0.075)
            lines += [(a, b), (b, (b[0] + side * 0.05, b[1] - 0.075))]
        return lines, [(0, 0.90, 0.07)]
    if kind == 1:
        spots = [(dice.uniform(-0.24, 0.24), 0.88 - 0.085 * k) for k in range(8)]
        return [(spots[k], spots[k + 1]) for k in range(7) if k != 3], [(u, h, 0.030 + 0.022 * (k % 3 == 0)) for k, (u, h) in enumerate(spots)]
    return [((0, 0.26), (0, 0.36)), ((0, 0.92), (0, 0.97))], [(0, 0.42 + 0.115 * k, 0.050 + 0.028 * (1 - abs(k - 2) / 2)) for k in range(5)]


def menhir(place, rock, x, y, wide, tall, deep, lean, seed, kind, slant=0.0, name="dikilitas", fine=1.25, faces=(0.0, 2.5)):
    """Dikili taş: önü çembere bakar, üstünde bakır dövülmüş oyma. `slant`: tepesinin yana eğimi. `faces`: önünün baktığı yer."""
    base = float(height(x, y)) - 0.35
    tall = tall + 0.35
    corner = np.array([(-wide * 0.46, deep), (-wide / 2, 0.06), (-wide * 0.44, 0), (wide * 0.44, 0), (wide / 2, 0.06), (wide * 0.46, deep)])
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(corner, axis=0), axis=1))])
    at = np.linspace(0, lengths[-1], 280)
    across, back = np.interp(at, lengths, corner[:, 0]), np.interp(at, lengths, corner[:, 1])
    t, cap = np.linspace(0, 1, 380), 16
    e = across / (wide / 2)
    top = tall * (1 + slant * e - 0.05 * np.abs(e) ** 3) - 0.35 * smooth(0.45, 0.85, fractal(across * 1.7 + seed, seed, 0, 3.0, 3)) * (0.35 + 0.65 * np.abs(e))
    z = np.concatenate([t[:, None] * top, np.repeat(top[None], cap, 0)])
    b = np.concatenate([np.repeat(back[None], len(t), 0), np.maximum(back[None], np.linspace(0, deep, cap)[:, None])])
    s, e = np.repeat(across[None], len(z), 0), np.repeat(e[None], len(z), 0)
    body = (np.arange(len(z)) < len(t))[:, None]
    face = np.repeat(((at > lengths[2]) & (at < lengths[3]))[None], len(z), 0) & body
    high = z / tall
    taper = 1 - 0.16 * high ** 1.4 + 0.05 * (fractal(high * 2.2, seed, 0, 5.0, 3) - 0.5)
    lines, rings = strokes(kind, seed)
    u, h = s / tall, high
    inner = 0.9 * wide / tall / 0.36
    cut = smooth(0.0062, 0.0034, _segments(u, h, [((ax * inner, ay), (bx * inner, by)) for (ax, ay), (bx, by) in lines], 0.03))
    for ru, rh, r in rings:
        d = np.hypot(u - ru * inner, h - rh)
        cut = np.maximum(cut, smooth(0.0056, 0.0030, np.abs(d - r)))
        cut = np.maximum(cut, smooth(r * 0.62, r * 0.50, d) * (r < 0.045 or kind == 2))
        if kind == 2:  # Ayın karanlık yanı oyulmaz.
            shift = (rh - 0.42) / 0.115 - 2
            cut = np.where((d < r * 0.62) & (np.hypot(u - r * 0.62 * shift, h - rh) > r * 0.62) & (shift != 0), 0, cut)
    cut = cut * face * (high > 0.12)
    chip = smooth(0.56, 0.74, fractal(s * 1.5, z * 1.5, seed, 4.0))
    lump = fractal(s * 1.3, z * 0.9, b * 1.6, seed, 5) - 0.5
    relief = 0.13 * lump - 0.022 * cut - 0.10 * chip * (0.25 + 0.75 * np.abs(e) ** 3) + 0.03 * (fractal(s * 6, z * 6, b * 6, seed, 3) - 0.5)
    side = np.where(np.abs(e) > 0.9, np.sign(s) * relief * 0.7, 0)
    light = cut * smooth(0.50, 0.66, fractal(s * 1.6, z * 1.1, 0, seed + 5)) * (1 - chip)
    turn = -math.atan2(x - faces[0], y - faces[1])
    p = np.stack([s * taper + side, b - deep / 2 - relief * (b < deep * 0.9), z], -1) @ _turned((lean[0], lean[1], turn)).T + np.array([x, y, base])
    rows = [round(v * (len(t) - 1)) for v in (0, 0.10, 0.28, 0.46, 0.64, 0.82, 1.0)] + [len(z) - 1]
    columns = [int(np.argmin(np.abs(at - v))) for v in (*lengths[:3], (lengths[2] + lengths[3]) / 2, *lengths[3:])]
    place.sheet(name, p[..., 0], p[..., 1], p[..., 2], rock, rows, columns, None, 1.0, fine, False,
                kenar=np.clip(temple.wear(-relief, 0.03) * 0.8 + 0.25 * smooth(0.86, 1.0, np.abs(e)) * body, -1, 1), ton=0.86 + 0.4 * noise(s * 1.5, z * 1.2, 0, seed), bakir=cut * (1 - 0.7 * chip), isik=light)


def lintel(place, rock, a, b, high, deep, seed, name="atki"):
    """İki dikili taşın üstüne yatan taş: `a`, `b` alt yüzünün iki ucu (x, y, z)."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    long = float(np.linalg.norm(b - a))
    way = (b - a) / long
    front = np.array([way[1], -way[0], 0]) / math.hypot(way[0], way[1])
    front = front if front[:2] @ (EYE[:2] - a[:2]) > 0 else -front
    rise = np.cross(front, way)
    rise = rise if rise[2] > 0 else -rise
    corner = np.array([(-0.5, 0), (0.5, 0.0), (0.54, 0.08), (0.50, 0.92), (0.44, 1.0), (-0.5, 1.0), (-0.5, 0)]) * [deep, high]
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(corner, axis=0), axis=1))])
    at = np.linspace(0, lengths[-1], 150)
    f, u = np.interp(at, lengths, corner[:, 0]), np.interp(at, lengths, corner[:, 1])
    n = max(90, round(long / 0.02))
    s = np.linspace(0, long, n)[:, None] * np.ones(150)
    lump = fractal(s * 1.2, u * 1.2, f * 1.2, seed, 5) - 0.5
    chip = smooth(0.56, 0.74, fractal(s * 1.5 + 3, u * 1.5, f, seed + 2))
    fore = (f > deep * 0.45) * (u > high * 0.1) * (u < high * 0.9)
    zig = np.abs(((s / 0.44) % 1) - 0.5) * 2
    cut = smooth(0.024, 0.011, np.abs(u - high * (0.36 + 0.28 * zig))) * fore * (s > 0.25) * (s < long - 0.25)
    grow = 1 + 0.20 * lump - 0.10 * chip
    close = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 6, 0, 1)[:, None]
    s = np.where(np.arange(n)[:, None] < n / 2, np.maximum(s, s[6]), np.minimum(s, s[-7])) + 0.10 * lump
    f, u = f * grow * close - 0.020 * cut * 0.5, high / 2 + (u - high / 2) * grow * close
    p = a + way * s[..., None] + front * f[..., None] + rise * u[..., None]
    rows = [0, 6, *np.linspace(6, n - 7, 6)[1:-1].astype(int), n - 7, n - 1]
    made = place.sheet(name, p[..., 0], p[..., 1], p[..., 2], rock, rows, [int(np.argmin(np.abs(at - v))) for v in lengths], None, 1.0, 1.1,
                       kenar=np.clip(-0.6 * chip + 0.5 * lump, -1, 1), ton=0.95, bakir=cut * (1 - chip), isik=cut * smooth(0.45, 0.62, fractal(s * 1.4, u, 0, seed + 5)) * (1 - chip))
    return made


def hoop(place, metal, at, size, lean, wide, thick, seed, rows=41, name="halka", arc=(0, 2 * math.pi)):
    """Bakır halka: yassı bir kuşak, önü bölmeli. Dik durur ve öne bakar; `lean` onu döndürür."""
    corner = np.array([(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5), (-0.5, -0.5)]) * [thick, wide]
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(corner, axis=0), axis=1))])
    b = np.linspace(0, lengths[-1], 61)
    r, d = np.interp(b, lengths, corner[:, 0]), np.interp(b, lengths, corner[:, 1])
    a = np.linspace(*arc, 24 * (rows - 1) + 1)[:, None] * np.ones(61)
    tick = np.abs(((a / (2 * math.pi) * 72) % 1) - 0.5) * 2
    long_ = (np.floor(a / (2 * math.pi) * 72) % 6 == 0)
    fore = np.broadcast_to(d < -0.49 * wide, a.shape)
    cut = (tick < 0.22) * fore * (long_ | (r > 0)) * 1.0
    grow = size + r - 0
    p = np.stack([grow * np.cos(a), d + 0.012 * cut, grow * np.sin(a)], -1) @ _turned(lean).T + np.asarray(at, float)
    beat = smooth(0.52, 0.70, fractal(np.cos(a) * 2 + seed, np.sin(a) * 2, 0, seed, 4))
    return place.sheet(name, p[..., 0], p[..., 1], p[..., 2], metal, np.arange(0, len(a), 24), [int(np.argmin(np.abs(b - v))) for v in lengths], None, 1.0, 1.5,
                       pas=0.4 + 0.6 * cut + 0.4 * (r < 0), isik=0.5 * beat * cut)


def rod(place, rock, metal, x, y, top, seed, fine=1.0):
    """Yıldırım direği: taş yuva, boğumlu bakır gövde, sarmal, tepesinde top ve onu tutan üç kol."""
    base = float(height(x, y))
    prism(place, "yuva", (x, y, base - 0.15), 0.34, [(0, 1.15), (0.34, 1.0), (0.42, 0.72), (0.44, 0.0)], 6, (0, 0, seed), rock, int(seed * 7) + 3, (10, 10), 0.03, closed=True, ton=0.95, bakir=0.0, isik=0.0)
    tall = top - base - 0.30
    knots = lambda h: sum(np.exp(-((h - k) / 0.012) ** 2) for k in (0.16, 0.40, 0.62, 0.66, 0.90))
    coil = lambda h: (h > 0.67) * (h < 0.885)
    place.lathe("direk", (x, y, base + 0.24), lambda t: 0.072 - 0.026 * t + 0.030 * knots(t) + 0.050 * coil(t), lambda t: tall * t, metal,
                [round(v * 399) for v in (0, 0.14, 0.16, 0.18, 0.60, 0.64, 0.68, 0.88, 0.90, 0.92, 1.0)], 9, dense=(400, 61), fine=fine,
                shape=lambda a, t: 1 + 0.16 * coil(t) * np.sin(a + t * 2 * math.pi * 74), pas=lambda a, t: 0.35 + 0.5 * coil(t) * (np.sin(a + t * 2 * math.pi * 74) < 0) + 0.5 * smooth(0.2, 0.0, t), isik=lambda a, t: 0.6 * smooth(0.90, 1.0, t))
    place.lathe("top", (x, y, top - 0.13), lambda t: 0.135 * np.sin(np.clip(t, 0.02, 1) * math.pi), lambda t: 0.27 * (0.5 - 0.5 * np.cos(t * math.pi)), metal, 7, 9, dense=(50, 60), pas=0.0, isik=0.35, fine=fine)
    hoop(place, metal, (x, y, top + 0.10), 0.36, (math.pi / 2 + 0.05, 0.04, seed), 0.07, 0.035, seed, 17, "tac")
    for k in range(3):
        a = seed + k * 2 * math.pi / 3 - math.pi / 2
        c, s = math.cos(a), math.sin(a)
        place.tube("kol", [(x + 0.05 * c, y + 0.05 * s, top - 0.55), (x + 0.30 * c, y + 0.30 * s, top - 0.36), (x + 0.37 * c, y + 0.37 * s, top + 0.08), (x + 0.29 * c, y + 0.29 * s, top + 0.40)], [0.026, 0.028, 0.026, 0.004], metal, 6, 5, seam=(0.1, 0.9, 0.2), dense=(60, 30), pas=0.3, isik=0.0, fine=fine)


def cable(place, metal, a, b, sag, thick=0.020):
    """Direkten direğe sarkan örgülü bakır tel."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, 7)
    path = a + (b - a) * t[:, None] - np.array([0, 0, 1]) * (sag * 4 * t * (1 - t))[:, None]
    place.tube("tel", path, thick, metal, 12, 4, seam=(0.05, 1, 0.1), dense=(160, 24), shape=lambda q, s: 1 + 0.18 * np.sin(q * 3 + s * 60), pas=0.9, isik=0.0)


def dais(place, rock):
    """Halkaların altındaki üç basamaklı yuvarlak set."""
    x, y, _ = RING_AT
    profile = np.array([(4.7, -0.6), (4.7, 0.20), (4.62, 0.24), (4.1, 0.24), (4.1, 0.44), (4.02, 0.48), (3.5, 0.48), (3.5, 0.68), (3.42, 0.72), (0.0, 0.72)])
    n = 14
    t = np.linspace(0, len(profile) - 1, n * (len(profile) - 1) + 1)
    r, h = np.interp(t, range(len(profile)), profile[:, 0]), np.interp(t, range(len(profile)), profile[:, 1])
    pick = lambda v, u: np.interp(u * (len(t) - 1), range(len(t)), v)

    def cell(a, u):
        step = np.floor(pick(h, u) / 0.245 + 0.05)
        f = (a * 13 / math.pi + 0.5 * (step % 2)) % 1
        return smooth(0.022, 0.008, np.minimum(f, 1 - f)) * (pick(r, u) > 2.0), _hash(np.floor(a * 13 / math.pi + 0.5 * (step % 2)), step, 0, 4.0)
    chip = lambda a, u: smooth(0.58, 0.74, fractal(np.cos(a) * 7, np.sin(a) * 7, pick(h, u) * 3, 5.0))
    place.lathe("set", (x, y, 0), lambda u: pick(r, u), lambda u: pick(h, u), rock, [i * n for i in range(len(profile))], 33, dense=(len(t), 721), fine=0.7,
                shape=lambda a, u: 1 - 0.006 * cell(a, u)[0] - 0.014 * chip(a, u), ton=lambda a, u: 0.95 + 0.4 * cell(a, u)[1], kenar=lambda a, u: -0.6 * cell(a, u)[0] + 0.3 * chip(a, u), bakir=0.0, isik=0.0)


def shrine(place, rock, metal):
    """Yarılmış dev taşın iki yarısı, aralarında iç içe üç bakır halka ve ortalarında gökten düşen taş."""
    x, y, z = RING_AT
    menhir(place, rock, x - 3.05, y + 0.25, 1.55, 6.1, 1.0, (0.0, -0.075, 0), 61.0, 0, 0.10, "yarik", 1.5, (x - 2.0, 0.0))
    menhir(place, rock, x + 3.05, y + 0.25, 1.55, 5.7, 1.0, (0.0, 0.085, 0), 64.0, 0, -0.13, "yarik", 1.5, (x + 2.0, 0.0))
    hoop(place, metal, RING_AT, RING_SIZE, (0, 0, 0), 0.22, 0.12, 1.0, 45)
    hoop(place, metal, RING_AT, RING_SIZE * 0.84, (0.0, 0.0, 1.02), 0.15, 0.08, 2.0, 37)
    hoop(place, metal, RING_AT, RING_SIZE * 0.70, (1.12, 0.35, 0.0), 0.13, 0.07, 3.0, 33)
    # Halkayı taşlara bağlayan kollar ve gök taşını tutan mil.
    for side in (-1, 1):
        for up in (-0.75, 0.75):
            a = math.atan2(up, math.sqrt(RING_SIZE ** 2 - up ** 2))
            place.tube("mil", [(x + side * RING_SIZE * math.cos(a), y, z + up), (x + side * (RING_SIZE + 0.35), y + 0.05, z + up * 1.12), (x + side * (RING_SIZE + 0.95), y + 0.15, z + up * 1.2)], 0.055, metal, 4, 6, seam=(0, 1, 0.1), dense=(50, 40), pas=0.5, isik=0.0)
    place.tube("mil", [(x, y, z - RING_SIZE), (x, y, z), (x, y, z + RING_SIZE)], 0.032, metal, 3, 5, seam=(0, 1, 0), dense=(60, 30), pas=0.3, isik=0.0)
    shape = lambda a, t: 0.78 + 0.42 * ridged(np.cos(a) * np.sin(t * math.pi) * 1.2 + 4, np.sin(a) * np.sin(t * math.pi) * 1.2, np.cos(t * math.pi) * 1.2, 6.0, 5)
    veins = lambda a, t: cracks(np.cos(a) * np.sin(t * math.pi) * 1.4 + a * 0.4, np.cos(t * math.pi) * 1.4, 0.9, 5.0, 0.020)
    place.lathe("gok-tasi", (x, y, z - 0.50), lambda t: 0.52 * np.sin(np.clip(t, 0.01, 1) * math.pi), lambda t: 0.5 - 0.52 * np.cos(t * math.pi), star_iron(), 11, 15, dense=(140, 200), shape=lambda a, t: shape(a, t) - 0.05 * veins(a, t), live=1.0, fine=1.8, isik=veins)


def fulgurite(place, glass, x, y, tall, seed):
    """Yıldırım camı: kumdan dallanarak çıkan eğri büğrü borular."""
    dice = np.random.default_rng(int(seed))
    base = float(height(x, y))
    def branch(at, way, long, thick, depth):
        path = [np.asarray(at, float)]
        for k in range(3):
            path.append(path[-1] + long / 3 * (np.asarray(way) + dice.normal(0, 0.26, 3)))
        place.tube("cam", path, np.linspace(thick, thick * 0.45, 4), glass, 6, 6, seam=(0.1, 1, 0.15), dense=(80, 50), shape=lambda a, s: 0.72 + 0.6 * ridged(np.cos(a) * 1.6 + seed, np.sin(a) * 1.6, s * 5, 3.0, 3), live=1.0,
                   isik=lambda a, s, p: smooth(0.45, 0.70, fractal(np.cos(a) * 2, np.sin(a) * 2, s * 4, seed)) * 0.8)
        for k in range(depth):
            branch(path[1 + k], np.asarray(way) * 0.7 + np.array([(-1) ** k * dice.uniform(0.5, 0.9), dice.uniform(-0.3, 0.1), 0.35]), long * 0.55, thick * 0.55, 0)
    branch((x, y, base - 0.12), (dice.uniform(-0.15, 0.15), 0, 1.0), tall, 0.062, 2)


# Kokerbum: çölde yetişen, gövdesi dallandıkça ikiye ayrılan ağaç. x, y, boy, tohum.
TREES = ((10.9, 17.6, 4.7, 4), (-12.6, 15.4, 3.4, 9))


def limbs(x, y, tall, seed):
    """Ağacın gövdesi ve dalları: (yol, kalınlıklar) ve tepelerin yeri."""
    dice, out, tips = np.random.default_rng(seed), [], []
    base = float(height(x, y)) - 0.15
    def grow(at, way, long, thick, level):
        way = np.asarray(way, float) / np.linalg.norm(way)
        bend = way + np.array([0, 0, 0.55])
        path = [at, at + way * long * 0.5, at + (way * 0.5 + bend / np.linalg.norm(bend) * 0.5) * long]
        out.append((path, [thick, thick * 0.86, thick * 0.80]))
        if level == 0:
            tips.append(path[-1])
            return
        turn = dice.uniform(0, math.pi)
        for side in (-1, 1):
            grow(path[-1] - way * thick * 0.5, way * 1.0 + side * 0.62 * np.array([math.cos(turn), 0.55 * math.sin(turn), 0.10]), long * dice.uniform(0.58, 0.74), thick * 0.66, level - 1)
    grow(np.array([x, y, base]), (0.05, 0, 1), tall * 0.42, tall * 0.075, 3)
    return out, tips


def bark():
    """Kokerbumun kâğıt gibi soyulan altın rengi kabuğu."""
    p = Paint("kokerbum-kabuk")
    flake = p.noise(3.0, 6, 0.8, stretch=(1.0, 1.0, 0.45))
    p.set(Base_Color=p.mix(p.ramp(flake, 0.40, 0.60), (0.30, 0.175, 0.085), (0.62, 0.450, 0.265)), Roughness=0.8, Normal=p.bump(flake, 0.03, 0.9))
    return p.material


def bowl(place, rock, metal, x, y):
    """Taş ayak üstünde bakır ateş çanağı."""
    base = float(height(x, y))
    prism(place, "canak-ayak", (x, y, base - 0.1), 0.30, [(0, 1.25), (0.22, 1.15), (0.28, 0.80), (0.82, 0.66), (0.90, 0.92), (0.98, 0.90), (1.0, 0.0)], 6, (0, 0, 0.3), rock, 71 + round(x), (12, 12), 0.02, closed=True, fine=0.8, ton=1.0, bakir=0.0, isik=0.0)
    profile = np.array([(0.10, 0.86), (0.30, 0.92), (0.46, 1.08), (0.52, 1.27), (0.55, BOWL_TOP), (0.49, BOWL_TOP), (0.40, 1.16), (0.0, 1.12)])
    t = np.linspace(0, len(profile) - 1, 12 * (len(profile) - 1) + 1)
    r, h = np.interp(t, range(len(profile)), profile[:, 0]), np.interp(t, range(len(profile)), profile[:, 1])
    pick = lambda v, u: np.interp(u * (len(t) - 1), range(len(t)), v)
    zig = lambda a: np.abs(((a / math.pi * 9) % 1) - 0.5) * 2
    place.lathe("canak", (x, y, base), lambda u: pick(r, u), lambda u: pick(h, u), metal, np.arange(0, len(t), 12), 15, dense=(len(t), 181), fine=0.9,
                shape=lambda a, u: 1 + 0.02 * smooth(0.05, 0.02, np.abs(pick(h, u) - 1.12 - 0.08 * zig(a))) * (pick(r, u) > 0.4), pas=lambda a, u: 0.2 + 0.7 * smooth(0.05, 0.02, np.abs(pick(h, u) - 1.12 - 0.08 * zig(a))), isik=0.0)


# Dikili taşlar: açı, en, boy, oyma, tepesinin eğimi. Komşu ikisinin üstünde yatan taş olabilir.
STONES = ((-24, 1.25, 3.75, 1, 0.0), (-39, 1.20, 3.75, 0, 0.0), (-55, 1.30, 3.5, 2, 0.10), (-70, 1.15, 3.0, 1, -0.12), (24, 1.25, 3.75, 2, 0.0), (39, 1.25, 3.0, 1, 0.16), (54, 1.20, 3.7, 0, 0.0), (68, 1.25, 3.7, 2, 0.0))


def build(place, root):
    """Bütün yapıları yere koyar."""
    rock, layered, metal, glass = stone(root), strata(root), copper(), bolt_glass()
    dice = np.random.default_rng(3)
    for i, (a, wide, tall, kind, slant) in enumerate(STONES):
        x, y = around(a)
        menhir(place, rock, x, y, wide, tall, 0.62, (dice.uniform(-0.03, 0.03), dice.uniform(-0.035, 0.035) * (tall < 3.7), 0), 11.0 + i * 3, kind, slant)
    for first, second, seed in ((-41.5, -21.5, 5.0), (51.5, 70.5, 8.0)):
        (ax, ay), (bx, by) = around(first), around(second)
        lintel(place, rock, (ax, ay, 3.62), (bx, by, 3.62), 0.62, 0.74, seed)
    # Sağdaki yatan taş düşmüş, ikiye kırılmış.
    lintel(place, rock, (4.9, 12.35, 0.0), (6.65, 11.75, 0.62), 0.56, 0.70, 12.0)
    lintel(place, rock, (7.6, 11.0, -0.12), (8.7, 11.1, 0.02), 0.52, 0.66, 14.0)
    dais(place, rock)
    shrine(place, rock, metal)
    for i, (x, y, top) in enumerate(RODS):
        rod(place, rock, metal, x, y, top, 0.4 + i * 1.7, 1.0 if i < 4 else 0.8)
    tip = lambda i: (RODS[i][0], RODS[i][1], RODS[i][2] - 0.42)
    x, y, z = RING_AT
    cable(place, metal, tip(0), (x - 3.2, y + 0.2, 5.5), 0.35)
    cable(place, metal, tip(1), (x + 3.2, y + 0.2, 5.1), 0.35)
    cable(place, metal, tip(2), tip(0), 0.9)
    cable(place, metal, tip(3), tip(1), 0.9)
    cable(place, metal, tip(4), tip(0), 1.6)
    cable(place, metal, tip(5), tip(1), 1.8)
    for bx, by in BOWLS:
        bowl(place, rock, metal, bx, by)
    # Kayalar: solda duvar gibi masa kayalar, sağda mantar kaya ve doğal kemer.
    for i, (bx, by, wide, tall, neck, cap) in enumerate(((-15.5, 25.0, 4.4, 8.8, 1.0, 1), (-21.0, 30.0, 5.2, 11.5, 1.0, 1), (-10.6, 21.6, 1.55, 5.2, 0.46, 0.9), (-17.0, 17.4, 2.5, 5.0, 1.0, 1), (14.2, 25.5, 1.9, 6.4, 0.46, 1.0), (24.5, 27.0, 5.0, 10.0, 1.0, 1), (18.6, 18.6, 2.0, 4.6, 0.56, 0.8))):
        if neck == 1:
            bluff(place, layered, bx, by, float(height(bx, by)) - 0.6, wide, tall + 0.6, 5.0 + i * 4.3)
        else:
            butte(place, layered, bx, by, float(height(bx, by)) - 0.6, wide, tall + 0.6, 5.0 + i * 4.3, neck, cap=cap, rows=27, columns=21)
    foot = lambda px, py: (px, py, float(height(px, py)) - 1.0)
    lumps = lambda a, s: 0.72 + 0.42 * ridged(np.cos(a) * 0.9 + s * 0.16, np.sin(a) * 0.9, s * 0.30, 8.0, 5) + 0.10 * (fractal(np.cos(a) * 4, np.sin(a) * 4, s * 0.9, 4.0, 4) - 0.5) * 2
    place.tube("kemer", [foot(12.6, 33.0), (13.0, 33.0, 3.4), (14.6, 33.2, 6.6), (17.6, 33.4, 8.0), (20.6, 33.4, 6.9), (22.4, 33.2, 3.8), foot(23.0, 33.0)], [2.3, 1.55, 1.25, 1.05, 1.25, 1.75, 2.6], layered, 27, 13, seam=(0.0, 1.0, 0.12), dense=(420, 140), shape=lumps,
               ton=0.95, kenar=lambda a, s, p: np.clip((lumps(a, s) - 0.95) * 1.6, -0.7, 0.5))
    for i, (bx, by, size) in enumerate(((-6.0, 10.4, 0.42), (-9.6, 13.6, 0.75), (-11.2, 11.2, 0.85), (-5.4, 16.6, 0.45), (6.3, 14.6, 0.40), (9.9, 13.2, 0.70), (11.8, 11.8, 0.95), (7.2, 9.9, 0.26), (-8.0, 9.9, 0.30), (13.6, 15.2, 1.1), (5.7, 21.6, 0.7), (-6.4, 22.4, 0.9))):
        orman.boulder(place, layered, bx, by, size, 4.0 + i * 3.1, 0.75, base=float(height(bx, by)), yosun=0.0)
    fulgurite(place, glass, -5.75, 9.7, 0.80, 5)
    fulgurite(place, glass, 6.2, 10.3, 0.95, 8)
    fulgurite(place, glass, -2.9, 16.2, 0.8, 12)
    skin = bark()
    for x, y, tall, seed in TREES:
        for path, thick in limbs(x, y, tall, seed)[0]:
            place.tube("agac", path, thick, skin, 4, 6, seam=(0.05, 1, 0.1), dense=(50, 40), shape=lambda a, s: 1 + 0.10 * (fractal(np.cos(a) * 2, np.sin(a) * 2, s * 2, 5.0, 3) - 0.5))


# --- Bitkiler ---

def rosette(bunch, at, size, count, seed, lean=0.0, tone=(0.2, 0.9)):
    """Etli, sivri yapraklardan oluşan top: kokerbumun dal ucu ya da yerdeki sarısabır."""
    dice = np.random.default_rng(seed)
    a, up = dice.uniform(0, 2 * math.pi, count), dice.uniform(0.05, 1.0, count) ** 0.8
    way = np.stack([np.cos(a) * (1.05 - up * 0.8), np.sin(a) * (1.05 - up * 0.8), 0.15 + up], -1)
    bunch.leaves(np.asarray(at, float) + way * size * 0.10, way, np.stack([np.cos(a), np.sin(a), np.full(count, 0.3)], -1), size * dice.uniform(0.75, 1.1, count), dice.uniform(*tone, count), plants.BLADE * [1, 1.7], 0.35, 0.30)


def succulent():
    """Mumlu gri yeşil yaprak; uçları kızarır."""
    m = plants.stem_material("sarisabir", (0.20, 0.27, 0.17))
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.5
    return m


def foliage():
    """Saydam levhalar: kokerbumların tepesi, taş diplerindeki sarısabırlar ve kuru otlar. (ad, uzaklık, öbek, asıldığı yan)"""
    fleshy, dry, twig = succulent(), plants.leaf_material("kuru-ot", 0.85, 0.35), plants.stem_material(color=(0.10, 0.07, 0.04))
    layers = []
    for i, (x, y, tall, seed) in enumerate(TREES):
        b = plants.Bunch()
        for k, at in enumerate(limbs(x, y, tall, seed)[1]):
            rosette(b, at, 0.115 * tall, 46, 60 + 20 * i + k)
        b.made(f"kokerbum-{i}", (fleshy, twig))
        layers.append(("kokerbum", y, b, 0))
    for name, y, spots in (("sabir-on", 10.4, ((-5.1, 0.42), (5.35, 0.36), (8.6, 0.55), (-8.9, 0.50))), ("sabir-arka", 15.2, ((-7.7, 0.55), (4.9, 0.5), (-2.4, 0.36), (9.3, 0.7)))):
        b = plants.Bunch()
        for k, (x, size) in enumerate(spots):
            rosette(b, (x, y, float(height(x, y)) - 0.03), size, 40, 200 + k + round(y))
        b.made(name, (fleshy, twig))
        layers.append((name, y, b, 0))
    for name, y, spots in (("ot-on", 9.7, ((-6.9, 0.40), (-3.0, 0.24), (3.15, 0.26), (6.6, 0.42), (-9.0, 0.5), (8.7, 0.5))), ("ot-arka", 13.6, ((-5.0, 0.42), (-9.0, 0.6), (5.3, 0.45), (8.4, 0.5), (1.9, 0.26), (-1.95, 0.30)))):
        b = plants.Bunch()
        for k, (x, tall) in enumerate(spots):
            for j in range(2):
                plants.grass(b, (x + 0.30 * j, y, float(height(x, y)) - 0.03), tall * (1.0, 0.7)[j], 150, 0.24, 400 + 9 * k + j + round(y), (0.42, 0.62))
        b.made(name, (dry, twig))
        layers.append((name, y, b, 0))
    return layers


# --- Oyunun çizdikleri (oyunun yönleriyle: x, yukarı, z = 5 - y) ---

def _seen_stars():
    """Oyunun titrettiği parlak yıldızlar: yana, yukarı (derece), boy. Bulutun ve kızıllığın içine düşmez."""
    dice, out = np.random.default_rng(41), []
    while len(out) < 190:
        turn, up, luck = dice.uniform(-66, 66), 4.5 + 38 * dice.uniform(0, 1) ** 1.25, dice.uniform(0, 1)
        slope = math.radians(33)
        off = (up - 3) * math.cos(slope) - (-turn - 3) * math.sin(slope)
        if _bank(np.array([turn]), np.array([up]))[0] > 0.02 or luck > 0.55 + 0.45 * math.exp(-(off / 6) ** 2):
            continue
        out.append([round(turn, 2), round(up, 2), round(0.05 + 0.14 * dice.uniform(0, 1) ** 4, 3)])
    return out


def _arcs():
    """Kıvılcımların iki ucu (x, yukarı, z), kalınlığı ve ne sıklıkta göründüğü (0-1)."""
    out = []
    for i, (x, y, top) in enumerate(RODS):
        for k in range(2):
            a = 0.4 + i * 1.7 + k * 2.4
            out.append([x, top, FIGHT_Y - y, x + 0.35 * math.cos(a), top + 0.26, FIGHT_Y - y + 0.35 * math.sin(a), 0.030 if i < 4 else 0.045, 0.45])
    x, y, z = RING_AT
    for a, r in ((2.5, 1.0), (0.9, 1.0), (4.0, 0.84), (5.6, 0.84), (1.7, 0.70)):
        out.append([x + 0.45 * math.cos(a), z + 0.42 * math.sin(a), FIGHT_Y - y + 0.35, x + RING_SIZE * r * math.cos(a + 0.2), z + RING_SIZE * r * math.sin(a + 0.2), FIGHT_Y - y + 0.15, 0.050, 0.50])
    # Yandaki direklerden halkaya uzun kıvılcım: arada bir.
    for i, side in ((0, -1), (1, 1)):
        px, py, top = RODS[i]
        out.append([px, top, FIGHT_Y - py, x + side * RING_SIZE * 0.72, z + RING_SIZE * 0.70, FIGHT_Y - y + 0.12, 0.055, 0.16])
    return [[round(v, 3) for v in arc] for arc in out]


# Yere yakın süzülen kum perdeleri: ortası (x, yukarı, z), en, boy, hız, güç.
SANDS = [[0, 0.30, -5.4, 26, 0.75, 0.90, 0.22], [0, 0.45, -11.5, 44, 1.1, 0.70, 0.30], [0, 1.3, -21.0, 70, 2.2, 0.50, 0.34]]
_length = math.sqrt(sum(v * v for v in MOON))
GAME = {"nature": "desert", "storms": [list(s) for s in STORMS], "stars": _seen_stars(), "arcs": _arcs(), "mists": SANDS, "wall": 62,
        "sun": [round(MOON[0] / _length, 3), round(MOON[2] / _length, 3), round(-MOON[1] / _length, 3)], "sunColor": [0.86, 0.90, 1.0], "sunPower": 3.6, "shadow": 0.55, "gain": 3.0}
