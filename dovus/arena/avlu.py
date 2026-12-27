"""Terk Edilmiş Avlu: bulutların üstünde, dağın tepesinde eski bir rüzgâr yapısı.

Dövüş alanı taş döşeli avludur. Arkasında uçurum başlar; ince bir köprü, kendi kayasının üstünde duran kapıya gider. Kapının
önünde bezden kanatlı büyük bir rüzgâr çarkı döner. Solda sivri kemerler, sağda ve uzakta rüzgâr kuleleri. Hepsi burada sayılarla kurulur.
Bayrakları, kayan bulutları ve çarkın dönüşünü oyun çizer (`src/render/wind.ts`); yerleri `json` dosyasına buradan yazılır.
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
from solid import EYE, FIGHT_Y, Paint, Place, _hash, _turned, cracks, fractal, noise, polygon, ridged, smooth

# Zeminin başı ve sonu; uçurumun kenarı (ortada) ve yanlardaki setlerin iç kenarı (metre).
NEAR, FAR = gol.NEAR, 24.5
BRINK, OUTER = 10.3, 14.5
# Oyuna giren zeminin yarısında 28 sütun vardır; uçurumun yan kenarı hep 11'incisinin üstündedir, böylece düz kesilir.
EDGE = 11 / 28
INNER = EDGE * (4.8 + 0.86 * (BRINK + 0.5))
# Soldaki ve sağdaki setin bittiği yer.
BACK = (22.7, 19.2)
# Kapının kayası: x, y, basamakların üstü. Kapı: y, açıklığın yarısı, kemerin başladığı yer, tepesi.
ROCK_AT = (0.0, 26.0, 0.80)
GATE_AT, GATE_HALF, GATE_SPRING, GATE_TOP = 25.0, 2.15, 2.65, 6.55
WHEEL, WHEEL_SIZE = (0.0, 23.7, 3.35), 1.92
# Soldaki kemerlerin başı ve yönü.
ROW_AT, ROW_WAY = (-12.2, 12.0), (0.55, 0.835)
SUN = (-0.74, -0.34, 0.56)
# Bayrak direkleri: x, y, boy.
POLES = ((-5.95, 14.4, 5.0), (6.35, 12.6, 4.45))
UP, DOWN = 42, 12


# --- Gök ve ışık ---

def sky(x, y, z):
    """Yüksek dağ göğü: tepede koyu mavi, ufukta solgun altın; rüzgârın taradığı ince bulutlar."""
    up = np.degrees(np.arcsin(np.clip(z, -1, 1)))
    t = np.clip(up / 60, 0, 1)[..., None]
    low, middle, high = (np.array(c) for c in ((1.35, 1.14, 0.90), (0.24, 0.50, 1.00), (0.045, 0.14, 0.46)))
    a, b = smooth(0.0, 0.17, t), smooth(0.10, 0.80, t)
    out = (low * (1 - a) + middle * a) * (1 - b) + high * b
    flat = 1 / np.maximum(z + 0.12, 0.12)
    u, v = x * flat, y * flat
    # Tüy bulutlar rüzgâr yönünde (sağa) uzar ve uçları kıvrılır.
    bend = fractal(u * 0.35, v * 0.5, 1.0, 5.0, 4) - 0.5
    comb = fractal(u * 0.42 + bend * 1.6, v * 2.6 + bend * 3.4, 2.0, 14.0, 6)
    fine = fractal(u * 1.4 + bend * 5, v * 9.0 + bend * 8, 1.0, 3.0, 5)
    cover = smooth(0.50, 0.74, comb + 0.16 * (fine - 0.5)) * smooth(3, 12, up) * 0.80
    lit = np.array([1.9, 1.72, 1.5]) * (1 - t) + np.array([1.2, 1.32, 1.5]) * t
    out = out * (1 - cover[..., None]) + lit * cover[..., None]
    sun = np.asarray(SUN) / np.linalg.norm(SUN)
    near = np.degrees(np.arccos(np.clip(x * sun[0] + y * sun[1] + z * sun[2], -1, 1)))
    out = out + (1.6 * np.exp(-near / 9.0))[..., None] * np.array([1.0, 0.86, 0.64])
    return np.where((up < 0)[..., None], np.array([0.46, 0.52, 0.64]), out)


world = functools.partial(gol.world, look=sky)


def lights():
    """Sabahın güneşi soldan ve biraz önden vurur; gölgeleri mavi gök doldurur."""
    lamp = bpy.data.lights.new("isik", "SUN")
    lamp.energy, lamp.color, lamp.angle = 6.6, (1.0, 0.80, 0.56), 0.014
    made = bpy.data.objects.new("isik", lamp)
    made.rotation_euler = Vector(SUN).to_track_quat("Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(made)


def haze(rgb, away, height, turn=0.0):
    """Aşağıdan yükselen bulut pusu: alçakta yoğun, yukarıda ince."""
    low = np.exp(-np.maximum(np.asarray(height, float) + 2, 0) / 9.0)
    thick = 1 - np.exp(-np.maximum(away - 14, 0) * (0.0010 + 0.0030 * low))
    thick = np.minimum(thick, 0.46)[..., None]
    warm = np.clip((0.0 - np.asarray(turn, float)) / 60, 0, 1)[..., None]
    return rgb * (1 - thick) + (np.array([0.72, 0.94, 1.28]) * (1 - warm) + np.array([1.36, 1.18, 1.02]) * warm) * thick


PLAIN = None  # Altta ova değil bulut var.
DETAIL = {"cark": 1.7}  # Çark yerin yüzüdür; levhası öbürlerinden nettir.
GRAIN = 0.6


def far(root):
    """Yalnızca gök resmine giren uzaklar: bulut denizi, ondan çıkan karlı doruklar ve kulelerin kalıntıları."""
    turn, t = np.meshgrid(np.radians(np.linspace(-80, 80, 2400)), np.linspace(0, 1, 900))
    away = 30 * (1500 / 30) ** t
    x, y = away * np.sin(turn), away * np.cos(turn)
    side = np.degrees(turn)
    cloud = Paint("bulut")
    cloud.set(Base_Color=(0.92, 0.92, 0.94), Roughness=1.0, Specular_IOR_Level=0.0, Emission_Color=(0.40, 0.62, 1.0), Emission_Strength=0.12)
    puff = lambda s, seed: 1 - ridged(x / s, y / s, 0, seed, 5)
    size = np.clip(away / 420, 0.12, 1)
    bank = fractal(x / 190, y / 120, 0, 8.0, 4) - 0.5
    top = -12 + 34 * size * bank + 30 * size * (puff(88, 3.0) - 0.45) + 11.0 * np.minimum(size * 2, 1) * (puff(25, 5.0) - 0.45) + 2.6 * (puff(7.5, 9.0) - 0.4)
    place = Place()
    place.sheet("bulut", x, y, np.minimum(top, -4.5 + 0.012 * away), cloud.material, 2, 2)
    rock = Paint("doruk")
    steep = rock.split(rock.normal)[2]
    rough = rock.add(rock.noise(0.035, 8), -0.5)
    snow = rock.mul(rock.ramp(rock.add(steep, rock.mul(rough, 0.8)), 0.50, 0.64), rock.ramp(rock.add(rock.split(rock.place)[2], rock.mul(rough, 120)), 10, 70))
    rock.set(Base_Color=rock.mix(snow, rock.mix(rock.noise(0.05, 7), (0.060, 0.052, 0.052), (0.24, 0.190, 0.160)), (0.86, 0.88, 0.92)), Roughness=0.9)
    lump = lambda middle, wide, near, deep: np.exp(-np.abs((side - middle) / wide) ** 2.4) * np.exp(-((away - near) / deep) ** 4)
    high = 225 * lump(-36, 13, 560, 150) + 120 * lump(-56, 10, 300, 90) + 215 * lump(32, 12, 520, 140) + 230 * lump(52, 13, 640, 170) + 100 * lump(-13, 6, 620, 110) + 118 * lump(13, 5, 760, 130) + 52 * lump(23, 4, 330, 60)
    crag = 0.10 + 0.95 * ridged(x / 150, y / 150, 0, 4.0, 8) ** 1.25 + 0.16 * (ridged(x / 26, y / 26, 0, 9.0, 5) - 0.5)
    place.sheet("doruk", x, y, high * crag - 26, rock.material, 2, 2)
    old = stone(root, "uzak-tas")
    b = lambda a, d: (d * math.sin(math.radians(a)), d * math.cos(math.radians(a)))
    for i, (a, d, base, half, tall, broken) in enumerate(((-21.5, 104, 1.0, 2.6, 15, False), (-25.0, 112, -2.0, 2.0, 8, True), (19.5, 128, 0.0, 2.8, 17, False), (24.0, 134, -3.0, 2.4, 12, False), (-47, 90, 2.0, 2.6, 13, False), (45, 96, 1.0, 2.6, 15, True))):
        px, py = b(a, d)
        spire(place, old, px, py, base, half * 1.9, 60.0 + i, 20)
        tower(place, old, px, py, base - 0.5, half, tall, 80.0 + i, broken, 0.3 * (-1) ** i)
    return place.build()


# --- Malzemeler ---

def stone(root, name="avlu-tasi"):
    """Güneşin ağarttığı sarı kireç taşı; `serit` kızıl kemer taşı, `cini` yeşil sır, `oyuk` karanlık yarık, altı tozlu ve likenli."""
    p = Paint(name)
    scan = lambda kind: os.path.join(root, f"asset/rock_05_2k_jpg/rock_05_{kind}_2k.jpg")
    dull = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(scan("diff"), 2.1, plain=True), dull.inputs["Color"])
    dull.inputs["Saturation"].default_value, dull.inputs["Value"].default_value = 0.55, 1.7
    pale = p.mix(0.50, dull.outputs["Color"], p.mix(p.noise(0.6, 6), (0.30, 0.190, 0.095), (0.56, 0.400, 0.230)))
    red = p.mix(p.noise(1.3, 5), (0.190, 0.065, 0.040), (0.33, 0.120, 0.068))
    rock = p.mix(p.mul(p.value("serit"), 0.88), pale, red)
    rock = _shade(p, rock, p.mul(p.value("ton"), p.math("MAXIMUM", 0.16, p.math("MULTIPLY_ADD", p.value("kenar"), 0.8, 1.0))))
    runs = p.ramp(p.noise(1.2, 6, 0.4, stretch=(2.6, 2.6, 0.26)), 0.50, 0.76)
    rock = p.mix(p.mul(runs, 0.50), rock, p.mix(1.0, rock, (0.46, 0.40, 0.36), "MULTIPLY"))
    lichen = p.mul(p.ramp(p.noise(3.2, 7, 0.6), 0.60, 0.68), p.ramp(p.noise(0.7, 3), 0.42, 0.60))
    rock = p.mix(p.mul(lichen, 0.60), rock, p.mix(p.noise(5.0, 3), (0.34, 0.26, 0.055), (0.20, 0.23, 0.10)))
    glaze = p.mix(p.noise(2.4, 4), (0.010, 0.115, 0.060), (0.075, 0.34, 0.145))
    rock = p.mix(p.value("cini"), rock, glaze)
    rock = p.mix(p.value("oyuk"), rock, (0.012, 0.011, 0.012))
    p.set(Base_Color=rock, Roughness=p.ramp(p.value("cini"), 0, 1, 0.86, 0.22), IOR=1.45, Normal=p.bump(p.photo(scan("disp"), 2.1), 0.030, 0.8))
    return p.material


def _shade(p, color, factor):
    node = p.nodes.new("ShaderNodeVectorMath")
    node.operation = "SCALE"
    p.links.new(color, node.inputs[0])
    p.links.new(factor, node.inputs["Scale"])
    return node.outputs[0]


def timber(name="eski-ahsap"):
    """Güneşte grileşmiş ahşap."""
    p = Paint(name)
    grain = p.noise(5.0, 6, 0.3, stretch=(3.0, 3.0, 0.5))
    p.set(Base_Color=p.mix(grain, (0.060, 0.038, 0.024), (0.27, 0.19, 0.125)), Roughness=0.85, Normal=p.bump(grain, 0.012, 0.9))
    return p.material


def brass():
    p = Paint("pirinc")
    worn = p.ramp(p.noise(6.0, 6), 0.42, 0.62)
    p.set(Base_Color=p.mix(worn, (0.10, 0.075, 0.035), (0.86, 0.56, 0.19)), Metallic=0.9, Roughness=p.ramp(worn, 0, 1, 0.62, 0.28))
    return p.material


def cloth():
    """Çarkın bezi: `ton` 0 krem, 1 yeşil; dikiş yerleri ve yamalar koyu."""
    p = Paint("bez")
    weave = p.noise(3.0, 5)
    plain = p.mix(p.value("ton"), p.mix(weave, (0.56, 0.46, 0.32), (0.80, 0.70, 0.53)), p.mix(weave, (0.045, 0.160, 0.060), (0.12, 0.33, 0.12)))
    p.set(Base_Color=p.mix(p.value("dikis"), plain, p.mix(1.0, plain, (0.42, 0.34, 0.26), "MULTIPLY")), Roughness=0.9, Normal=p.bump(p.noise(70, 2), 0.003, 0.6))
    return p.material


def floor(root, masks):
    """Avlu: kesme taş döşeme, ortada koyu yeşil taştan arma ve pirinç kakmalar; derzlerde ot, kenarlarda toz. `masks`: `ground_masks`."""
    p = Paint("zemin")
    shard, inlay, groove = p.split(p.picture(masks[..., :4]))[:3]
    lift, dust, moss = p.split(p.picture(masks[..., 4:8]))[:3]
    ray, crack, spare = p.split(p.picture(masks[..., 8:12]))[:3]
    scan = lambda kind: os.path.join(root, f"asset/rock_05_2k_jpg/rock_05_{kind}_2k.jpg")
    dull = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(scan("diff"), 1.7, plain=True), dull.inputs["Color"])
    dull.inputs["Saturation"].default_value, dull.inputs["Value"].default_value = 0.55, 1.45
    rock = p.mix(1.0, p.mix(0.50, dull.outputs["Color"], (0.46, 0.335, 0.205)), p.mix(lift, (0.36, 0.31, 0.27), (0.90, 0.83, 0.74)), "MULTIPLY")
    veins = p.ramp(p.noise(1.5, 9, 1.4), 0.50, 0.56)
    green = p.mix(p.noise(2.2, 7, 0.8), (0.012, 0.044, 0.028), (0.055, 0.125, 0.074))
    green = p.mix(p.mul(veins, 0.35), green, (0.22, 0.25, 0.17))
    rock = p.mix(p.mul(shard, 0.94), rock, green)
    rock = p.mix(p.mul(ray, 0.92), rock, p.mix(p.noise(1.8, 5), (0.150, 0.046, 0.028), (0.29, 0.105, 0.060)))
    rock = p.mix(p.math("MAXIMUM", groove, crack), rock, (0.040, 0.030, 0.022))
    grit = p.add(p.mul(p.noise(120, 2, 0, 0.8), 0.6), p.mul(p.noise(38, 3), 0.4))
    sand = p.mix(1.0, p.mix(p.noise(1.0, 6), (0.28, 0.195, 0.115), (0.44, 0.325, 0.205)), p.mix(p.ramp(grit, 0.40, 0.66), (0.62, 0.58, 0.54), (1, 1, 1)), "MULTIPLY")
    ground = p.mix(dust, rock, sand)
    ground = p.mix(moss, ground, p.mix(p.noise(9, 4), (0.030, 0.050, 0.010), (0.130, 0.165, 0.035)))
    metal = p.mul(inlay, p.math("SUBTRACT", 1.0, p.math("MAXIMUM", dust, moss)))
    worn = p.ramp(p.noise(5.0, 5), 0.36, 0.60)
    ground = p.mix(metal, ground, p.mix(worn, (0.20, 0.125, 0.045), (0.80, 0.53, 0.18)))
    p.set(Base_Color=ground, Metallic=p.mul(metal, 0.45), Roughness=p.ramp(metal, 0, 1, 0.84, 0.42), Emission_Color=(1.0, 0.72, 0.28), Emission_Strength=p.mul(metal, 0.08))
    bare = p.math("SUBTRACT", 1.0, p.mul(dust, 0.75))
    fine = p.bump(p.add(p.mul(p.photo(scan("disp"), 1.7), bare), p.mul(grit, 0.35)), 0.016, 0.8)
    depth = p.add(p.mul(bare, p.math("MULTIPLY_ADD", p.math("MAXIMUM", groove, crack), -0.9, 1.0)), p.add(p.mul(moss, p.mul(p.noise(48, 3), 0.9)), p.mul(inlay, -0.12)))
    p.set(Normal=p.bump(depth, 0.032, 1.0, fine))
    return p.material


# --- Zemin ---

def ground_grid(wide, tall):
    """Kameranın gezdiği yerlerden görünen zemin; satırları uzaklaştıkça seyrekleşir. Uçurumun az ötesinde biter."""
    y = np.linspace(NEAR, FAR, 6000)
    need = 1 / np.maximum(y + 0.3, 3.6) ** 1.9
    way = np.concatenate([[0], np.cumsum((need[1:] + need[:-1]) / 2)])
    y = np.interp(np.linspace(0, way[-1], tall), way, y)
    s, y = np.meshgrid(np.linspace(-1, 1, wide), y)
    half = 4.8 + 0.86 * np.maximum(y + 0.5, 0)
    side = np.abs(s)
    straight = np.where(side < EDGE, side / EDGE * INNER, INNER + (side - EDGE) / (1 - EDGE) * (half - INNER))
    return np.sign(s) * np.where(y > BRINK, straight, side * half), y


def beyond(x, y):
    """Uçurumun kenarından dışarı uzaklık (metre; eksi: avluda)."""
    side = np.abs(x)
    middle = np.minimum(y - BRINK, INNER - side)
    return np.maximum.reduce([middle, side - OUTER, y - np.where(x < 0, *BACK)])


def height(x, y):
    """Zeminin yüksekliği (metre): avlu 0, kenarın ötesi uçurum."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    return -np.minimum(np.maximum(beyond(x, y) - 0.05, 0) * 7, 16)


def ground(place, material, wide=729, tall=560):
    x, y = ground_grid(wide, tall)
    flat = np.searchsorted(y[:, 0], (NEAR, -1.0, 1.5, 4.0, 6.5, 8.6, BRINK - 0.35, BRINK + 0.05, BRINK + 0.45))
    rows = np.concatenate([flat, np.linspace(np.searchsorted(y[:, 0], 11.4), tall - 1, 15).astype(int)])
    return place.sheet("zemin", x, y, height(x, y), material, rows, 57, live=1.0, flipped=False)


def ground_masks(wide, tall):
    """Zeminin payları, dörder dörder: arma, pirinç, derz, ışıma (saydamlık); açıklık, toz, ot; pusula ışınları, çatlak."""
    x, y = ground_grid(wide, tall)
    dx, dy = x, y - FIGHT_Y
    away, turn = np.hypot(dx, dy), np.arctan2(dy, dx) / (2 * math.pi)
    one = np.ones_like(x)
    line = lambda distance, width: smooth(width, width * 0.45, np.abs(distance))
    shard, rim = temple.emblem(dx / 2.30, dy / 2.30)
    # Pusula: dışa ve içe bakan sivri ışınlar.
    cell = np.abs((turn * 24) % 1 - 0.5) * 2 * (math.pi * away / 24)
    reach = np.clip((away - 2.62) / 0.52, 0, 1)
    ring = (away > 2.62) & (away < 3.14)
    ray = ring * smooth(0.0, 0.03, 0.30 * (1 - reach) - cell)
    inlay = np.maximum.reduce([line(rim * 2.30, 0.026), line(away - 2.54, 0.024), line(away - 3.22, 0.030), ring * line(0.30 * (1 - reach) - cell, 0.018)])
    worn = smooth(0.20, 0.46, fractal(x * 1.2, y * 1.2, 0.0, 8.0))
    inlay = inlay * worn * (away < 3.3)
    joint, own = np.zeros_like(x), np.full_like(x, 0.62)
    for inner, outer, count, seed in ((3.22, 3.95, 22, 1.0), (3.95, 4.75, 26, 2.0)):
        band = (away > inner) & (away <= outer)
        f = turn * count + seed * 0.37
        gap = np.minimum(np.abs(f - np.round(f)) / count * 2 * math.pi * away, np.minimum(away - inner, outer - away))
        joint, own = np.where(band, smooth(0.030, 0.008, gap), joint), np.where(band, _hash(np.floor(f + 0.5) % count, seed, 0, 5.0), own)
    bend = 0.16 * (fractal(x * 0.8, y * 0.8, 3.0, 2.0) - 0.5)
    seams, stones_, _ = temple.blocks(x + 40 + bend, y + 7 + bend * 1.3, 1.02, 1.55, 6.0)
    outside = away > 4.75
    joint, own = np.where(outside, seams, joint), np.where(outside, stones_, own)
    crack = 0.85 * cracks(x, y, 2.6, 14.0, 0.014) * smooth(0.46, 0.64, fractal(x * 0.5, y * 0.5, 3.0, 21.0)) * smooth(2.0, 3.0, away)
    lift = np.clip(0.30 + 0.60 * own + 0.25 * (fractal(x * 1.6, y * 1.6, 0, 9.0) - 0.5), 0, 1)
    edge = beyond(x, y)
    # Rüzgâr tozu taşın üstünden süpürür, kuytulara yığar: izleri sağa doğru uzar.
    sweep = fractal(x * 0.30, y * 1.05, 2.0, 11.0, 6) + 0.10 * (fractal(x * 1.6, y * 6.0, 0, 8.0, 3) - 0.5)
    dust = smooth(0.52, 0.66, sweep + 0.15 * smooth(3.6, 8.0, away) - 0.14 * smooth(3.6, 2.6, away))
    dust = np.maximum(dust * 0.85, 0.5 * joint * smooth(0.40, 0.55, sweep))
    patch = fractal(x * 0.55, y * 0.55, 6.0, 31.0, 5)
    moss = np.clip(joint + 0.5 * crack, 0, 1) * smooth(0.46, 0.60, patch + 0.10 * smooth(3.0, 7.0, away))
    moss = np.maximum(moss, smooth(0.68, 0.86, patch + 0.22 * smooth(-1.2, -0.1, edge) + 0.34 * (fractal(x * 6, y * 6, 0, 2.0, 4) - 0.5)) * smooth(3.4, 4.4, away))
    # Uçurumun duvarı çıplak taştır.
    cliff = smooth(0.02, 0.12, edge)
    moss, dust = moss * (1 - cliff), dust * (1 - cliff)
    glow = inlay * (1 - np.maximum(dust, moss)) * 0.9
    parts = [shard * 1.0, inlay, joint * (1 - 0.7 * dust), glow, lift, dust * (1 - 0.6 * moss), moss, one, ray, crack, np.zeros_like(x), one]
    return np.stack(parts, -1).astype(np.float32)


# --- Parçalar ---

def pointed(half):
    """İki merkezli sivri kemer: merkezin kayması, yay yarıçapı, tepenin açısı."""
    shift = 0.38 * half
    return shift, half + shift, math.acos(shift / (half + shift))


def arcade(place, rock, start, way, seed, bays, half=1.0, pier=0.36, spring=2.2, top=4.5, deep=0.70, foot=-0.4, gate=False):
    """Sivri kemerli duvar. `bays`: her gözün üst kenarının ne kadar yıkık olduğu. `gate`: çinili çerçeve ve rüzgâr yarıkları."""
    way = np.asarray(way, float) / np.linalg.norm(way)
    front = np.array([way[1], -way[0]])
    front = front if front @ (EYE[:2] - np.asarray(start)) > 0 else -front
    step, side = 2 * (half + pier), half + pier
    shift, big, peak = pointed(half)
    legs, bow = spring - foot, big * peak
    q = np.linspace(0, 2 * (legs + bow), 640 if gate else 440)
    on_leg = (q < legs) | (q > legs + 2 * bow)
    hand = np.where(q < legs + bow, -1.0, 1.0)
    phi = np.clip(np.where(hand < 0, q - legs, legs + 2 * bow - q) / big, 0, peak)
    iu = hand * (big * np.cos(phi) - shift)
    iz = np.where(on_leg, foot + np.minimum(q, 2 * (legs + bow) - q), spring + big * np.sin(phi))
    ang = np.arctan2(iz - spring, iu)
    c, s_ = np.cos(ang), np.sin(ang)
    far_ = np.minimum(side / np.maximum(np.abs(c), 1e-6), (top - spring) / np.maximum(s_, 1e-6))
    ou, oz = np.where(on_leg, hand * side, c * far_), np.where(on_leg, iz, spring + s_ * far_)
    count = 220 if gate else 120
    at = np.linspace(0, 1, count)
    e = np.clip((at - 0.24) / 0.62, 0, 1)
    back = np.interp(at, (0, 0.24, 0.86, 1), (deep, 0, 0, deep))
    face = (at > 0.24) & (at < 0.86)
    columns = [int(round(v * (count - 1))) for v in ((0, 0.24, 0.40, 0.55, 0.70, 0.86, 1) if gate else (0, 0.24, 0.5, 0.86, 1))]
    arc = 15 if gate else 13
    rows = np.searchsorted(q, np.concatenate([[0, legs * 0.45], legs + 2 * bow * np.linspace(0, 1, arc), [legs + 2 * bow + legs * 0.55]])).tolist() + [len(q) - 1]
    wedge_wide = 0.52 if gate else 0.36
    for i, ruin in enumerate(bays):
        base = np.asarray(start, float) + way * step * (i + 0.5)
        crest = spring + big * math.sin(peak)
        rim_u, rim_z = ou.copy(), oz.copy()
        # Dış kenar, içtekinden çıkan ışın boyunca kısalır; yüzey kendi üstüne katlanmaz.
        for _ in range(12 if ruin else 0):
            rag = ruin * (0.25 + fractal((rim_u + i * step) * 0.55, np.full_like(rim_u, 2.0), np.zeros_like(rim_u), seed, 4)) * 1.8
            bow_at = spring + np.sqrt(np.maximum(big ** 2 - (np.minimum(np.abs(rim_u), half) + shift) ** 2, 0))
            limit = np.maximum(top - np.floor(rag / 0.42) * 0.42, np.maximum(bow_at + 0.34, spring + 0.5))
            part = np.where(on_leg | (oz <= iz + 1e-6), 1.0, np.clip((limit - iz) / np.maximum(oz - iz, 1e-6), 0.12, 1.0))
            rim_u, rim_z = iu + (ou - iu) * (0.5 * part + 0.5 * (rim_u - iu) / np.where(np.abs(ou - iu) < 1e-6, 1, ou - iu)), iz + (oz - iz) * (0.5 * part + 0.5 * (rim_z - iz) / np.where(np.abs(oz - iz) < 1e-6, 1, oz - iz))
        u, z = iu[:, None] * (1 - e) + rim_u[:, None] * e, iz[:, None] * (1 - e) + rim_z[:, None] * e
        ring = np.hypot(np.abs(u) + shift, z - spring) - big
        wedge = (z > spring) & (ring < wedge_wide)
        angle = np.arctan2(z - spring, np.abs(u) + shift) / (0.30 / (big + wedge_wide / 2))
        seams = smooth(0.030, 0.010, np.abs(angle - np.round(angle)) * 0.30)
        joint, own, _ = temple.blocks(u + i * step + 30, z + 5, 0.42, 0.90, seed)
        cut = np.where(wedge, np.maximum(seams, smooth(0.030, 0.010, np.abs(ring - wedge_wide + 0.02))), joint) * face
        chip = smooth(0.58, 0.76, fractal((u + i * step) * 1.3, z * 1.3, back, seed + 4))
        capital = np.exp(-((z - spring + 0.10) / 0.07) ** 2) * (np.abs(u) > half - 0.05)
        cornice = 0.10 * face * smooth(top - 0.34, top - 0.28, z) * (ruin < 0.2)
        relief = 0.050 * wedge * face - 0.028 * cut + cornice + 0.07 * capital * face - 0.06 * chip * (1 if not gate else 0.5) + 0.03 * (own - 0.5) * face
        band, slot = np.zeros_like(u), np.zeros_like(u)
        if gate:
            inset = np.minimum(side - np.abs(u), top - 0.40 - z)
            zigzag = np.abs(((np.where(side - np.abs(u) < top - 0.40 - z, z, u) / 0.22) % 1) - 0.5) * 2
            frame = (inset > 0.14) & (inset < 0.36) & face & (z > 0.9)
            band = frame * (np.abs((inset - 0.14) / 0.22 - 0.2 - 0.6 * zigzag) > 0.17)
            relief = relief + 0.035 * frame * (1 - band)
            bars = np.abs(((u / 0.46) + 0.5) % 1 - 0.5) * 0.46
            slot = ((bars < 0.12) & (np.abs(u) < 1.36) & (z > crest + 0.24) & (z < crest + 0.24 + 0.40) & face) * 1.0
            relief = relief - 0.16 * slot
        v = -back + relief
        x, y = base[0] + way[0] * u + front[0] * v, base[1] + way[1] * u + front[1] * v
        stripe = wedge * (np.floor(np.abs(angle)) % 2)
        place.sheet("kemer", x, y, z, rock, rows, columns, None, 0.0, 1.25 if gate else 1.0, kenar=np.clip(temple.wear(-relief, 0.02), -1, 1),
                    ton=0.76 + 0.38 * np.where(wedge, 0.55, own), serit=stripe * 1.0, cini=band * 1.0, oyuk=slot)


def tower(place, rock, x, y, base, half, tall, seed, broken=False, spin=0.0, fine=1.0):
    """Rüzgâr kulesi: dört köşe gövde, tepesinde rüzgârı içeri alan uzun yarıklar, çini kuşak, alçak külah."""
    middle = math.atan2(EYE[1] - 3 - y, EYE[0] - x) + spin
    k = half / 1.2
    n = max(170, round(tall / k / 0.030))
    z = np.concatenate([np.linspace(0, tall, n), np.full(12, tall)])
    close = np.concatenate([np.ones(n), np.linspace(0.97, 0.0, 12)])
    square = polygon(4, middle + math.pi / 4)
    room = (tall - 2.75 * k, tall - 0.75 * k)
    whole = not broken

    def local(a):
        near = (a - middle - math.pi / 4) % (math.pi / 2) - math.pi / 4
        return np.tan(near)

    def pattern(a, h):
        u = local(a)
        cell = np.floor((a - middle - math.pi / 4) / (math.pi / 2))
        joint, own, _ = temple.blocks(u * half + 20 + cell * 7, h + 9, 0.44 * k, 0.86 * k, seed)
        slot = whole * (np.abs((u * 2.0 + 0.5) % 1 - 0.5) < 0.24) * (np.abs(u) < 0.80) * (h > room[0] + 0.12 * k) * (h < room[1])
        belt = whole * (h > room[0] - 0.42 * k) * (h < room[0] - 0.08 * k)
        diamond = np.abs((u * 4) % 1 - 0.5) * 2 + np.abs((h - room[0] + 0.25 * k) / (0.17 * k))
        return joint, own, slot * 1.0, belt * (np.abs(diamond - 0.62) > 0.22), belt * 1.0

    def shape(a, t):
        h = z[np.round(t * (len(z) - 1)).astype(int)]
        joint, own, slot, tile, belt = pattern(a, h)
        out = 1.0 - 0.055 * np.clip(h / tall, 0, 1) - 0.018 * joint + 0.012 * (own - 0.5) - 0.12 * slot + 0.05 * belt - 0.012 * tile
        if whole:
            out = out + 0.11 * smooth(room[1] + 0.02 * k, room[1] + 0.10 * k, h) * (h < tall - 0.42 * k)
            out = np.where(h >= tall - 0.42 * k, 0.80 * (tall - h) / (0.42 * k) + 0.24, out)
        chip = smooth(0.60, 0.76, fractal(np.cos(a) * 2 + 5, np.sin(a) * 2 + 5, h * 0.9 / k, seed))
        c = close[np.round(t * (len(z) - 1)).astype(int)]
        return square(a, t) * (out - 0.05 * chip) * c

    def tall_at(t):
        return z[np.round(t * (len(z) - 1)).astype(int)]

    marks = [0, 0.4 * tall] + ([room[0] - 0.44 * k, room[0], room[0] + 0.10 * k, room[1], room[1] + 0.10 * k, tall - 0.43 * k, tall - 0.41 * k, tall] if whole else [0.75 * tall, tall])
    rows = [int(np.argmin(np.abs(z[:n] - m))) for m in marks] + [len(z) - 1]
    columns = [180 + d for d in (-115, -80, -45, -22, 0, 22, 45, 80, 115)]
    shade = lambda pick: lambda a, t: pattern(a, tall_at(t))[pick]
    made = dict(ton=lambda a, t: 0.80 + 0.34 * pattern(a, tall_at(t))[1], kenar=lambda a, t: np.clip(-0.7 * pattern(a, tall_at(t))[0] + 0.5 * smooth(0.90, 0.99, np.abs(local(a))), -1, 1), oyuk=shade(2), cini=shade(3), serit=0.0)
    drop = lambda t: tall_at(t)
    if broken:
        # Yıkık tepe: köşelerden birine doğru basamak basamak iner.
        a = middle + np.linspace(-math.pi, math.pi, 361)
        fall = np.floor(3.0 * k * smooth(0.35, 0.75, fractal(np.cos(a) * 1.1 + 3, np.sin(a) * 1.1 + 3, 0, seed, 3)) / (0.44 * k)) * 0.44 * k
        drop = lambda t: tall_at(t) - fall[None] * smooth(tall - 2.6 * k, tall, tall_at(t))
        columns = np.linspace(65, 295, 21).round().astype(int).tolist()
        rows = sorted({*rows, *[int(np.argmin(np.abs(z[:n] - m))) for m in (tall * 0.6, tall * 0.88)]})
    place.lathe("kule", (x, y, base), lambda t: half * math.sqrt(2) * np.ones_like(t), drop, rock, rows, columns, middle, (0, 0, 0), (len(z), 361), shape, 0.0, fine, **made)


def spire(place, rock, x, y, top, size, seed, deep=7.0, rows=9):
    """Bulutların içinden yükselen sarp kaya; tepesi düzdür."""
    def shape(a, t):
        c, s = np.cos(a), np.sin(a)
        h = (1 - t) * deep / size
        return 0.80 + 0.42 * ridged(c * 0.9 + seed, s * 0.9, h * 0.35, 2.0, 6) + 0.10 * fractal(c * 5, s * 5, h * 2 + seed, 5.0)
    profile = lambda t: size * np.where(t > 0.90, (1 - t) / 0.10, 0.92 + 0.35 * np.maximum(1 - t / 0.90, 0) ** 1.3)
    place.lathe("sivri", (x, y, top - deep), profile, lambda t: deep * np.minimum(t / 0.90, 1.0), rock, rows, 17, dense=(150, 260), shape=shape,
                ton=lambda a, t: 0.55 + 0.35 * noise(np.cos(a) * 3, np.sin(a) * 3, t * 7, seed), kenar=lambda a, t: np.clip((shape(a, t) - 1.02) * 2.6, -0.8, 0.6), serit=0.0, cini=0.0, oyuk=0.0)


def dais(place, rock):
    """Kapının kayası ve üstündeki iki basamaklı yuvarlak sahanlık."""
    x, y, top = ROCK_AT
    profile = np.array([(4.9, -9), (4.5, -4.5), (5.1, -1.0), (5.2, 0.24), (5.3, 0.26), (5.3, 0.36), (4.95, 0.36), (4.95, 0.58), (4.6, 0.58), (4.6, top), (0, top)])
    n = 14
    t = np.linspace(0, len(profile) - 1, n * (len(profile) - 1) + 1)
    r, h = np.interp(t, range(len(profile)), profile[:, 0]), np.interp(t, range(len(profile)), profile[:, 1])
    pick = lambda v, u: np.interp(u * (len(t) - 1), range(len(t)), v)
    crag = lambda u: smooth(0.1, -1.0, pick(h, u))

    def cell(a, u):
        f = (a * 16 / math.pi + 0.5 * (pick(r, u) < 4.97)) % 1
        return smooth(0.03, 0.01, np.minimum(f, 1 - f)) * (pick(h, u) > 0.2), _hash(np.floor(a * 16 / math.pi + 0.5 * (pick(r, u) < 4.97)), np.round(pick(h, u) * 5), 0, 4.0)
    place.lathe("sahanlik", (x, y, 0), lambda u: pick(r, u), lambda u: pick(h, u), rock, [i * n for i in range(len(profile))], 41, dense=(len(t), 721), fine=0.55,
                shape=lambda a, u: 1 - 0.010 * cell(a, u)[0] - crag(u) * (0.30 - 0.42 * ridged(np.cos(a) * 1.3, np.sin(a) * 1.3, pick(h, u) * 0.25, 2.0, 6)),
                ton=lambda a, u: 0.72 + 0.35 * cell(a, u)[1] - 0.15 * crag(u), kenar=lambda a, u: -0.6 * cell(a, u)[0], serit=0.0, cini=0.0, oyuk=0.0)


def bridge(place, rock):
    """Avludan kapıya giden ince köprü: iki yanında alçak korkuluk, yer yer dökülmüş."""
    profile = np.array([(-1.42, -1.6), (-1.42, 0.36), (-1.38, 0.40), (-1.12, 0.40), (-1.08, 0.36), (-1.08, 0.0), (1.08, 0.0), (1.08, 0.36), (1.12, 0.40), (1.38, 0.40), (1.42, 0.36), (1.42, -1.6)])
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(profile, axis=0), axis=1))])
    at = np.linspace(0, lengths[-1], 330)
    u, h = np.interp(at, lengths, profile[:, 0]), np.interp(at, lengths, profile[:, 1])
    y = np.concatenate([np.full(6, BRINK - 0.25), np.linspace(BRINK - 0.25, 21.4, 634)])[:, None] * np.ones(330)
    part = (y - BRINK) / (20.7 - BRINK)
    rise = 0.34 * smooth(0, 1, part) + 0.30 * np.sin(np.clip(part, 0, 1) * math.pi)
    x = np.broadcast_to(u, y.shape)
    block = np.floor(y / 0.86)
    gone = _hash(block, np.sign(x), 0, 12.0) < 0.30
    wall_ = np.broadcast_to(h, y.shape)
    z = np.where((np.abs(x) > 1.05) & (wall_ > 0.02), np.where(gone, 0.02 + wall_ * 0.18, wall_), wall_)
    seam = smooth(0.030, 0.010, np.abs(y / 0.86 - np.round(y / 0.86)) * 0.86) * (np.abs(x) > 1.05)
    joint, own, _ = temple.blocks(x + 9, y + 3, 0.62, 0.80, 8.0)
    inside = np.abs(x) < 1.05
    joint, own = np.where(inside, joint, seam), np.where(inside, own, _hash(block, np.sign(x), 1, 3.0))
    z = z + rise - 0.020 * joint - 0.05 * smooth(0.58, 0.75, fractal(x * 1.4, y * 1.4, 0, 6.0))
    # Avluya dayanan başı kapalıdır.
    z = -1.6 + (z + 1.6) * np.clip(np.arange(640) / 6, 0, 1)[:, None]
    rows = np.unique(np.concatenate([[0, 6], np.linspace(0, 639, 12)[1:], *[[v - 2, v + 2] for v in np.searchsorted(y[:, 0], np.arange(12, 25) * 0.86)]]).round().clip(0, 639)).astype(int)
    columns = [int(np.argmin(np.abs(at - v))) for v in lengths]
    place.sheet("kopru", x, y, z, rock, rows, columns, None, 0.0, 0.5, False, kenar=np.clip(-0.7 * joint, -1, 1), ton=0.74 + 0.36 * own, serit=0.0, cini=0.0, oyuk=0.0)


def parapet(place, rock, start, end, seed, tall=0.46, ruin=0.35, thick=0.40):
    """Uçurumun kenarındaki alçak duvar: iki sıra taş, üstünde kapak; yer yer eksik."""
    start, end = np.asarray(start, float), np.asarray(end, float)
    long = float(np.linalg.norm(end - start))
    way = (end - start) / long
    front = np.array([way[1], -way[0]])
    right = front @ (EYE[:2] - start) > 0
    front = front if right else -front
    profile = np.array([(0, -0.35), (0, 0.70), (0.05, 0.72), (0.05, 1.0), (-1.0, 1.0), (-1.0, -0.35)])
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(profile, axis=0) * [thick, tall], axis=1))])
    at = np.linspace(0, lengths[-1], 90)
    fore, up = np.interp(at, lengths, profile[:, 0]), np.interp(at, lengths, profile[:, 1])
    n = max(80, round(long / 0.018))
    s = np.linspace(0, long, n)[:, None] * np.ones(90)
    size = long / max(1, round(long / 0.72))
    block = np.floor(np.clip(s / size, 0, long / size - 1e-6))
    luck = _hash(block, 1.0, 0, seed)
    left = np.where(luck < ruin * 0.45, 0.10, np.where(luck < ruin, 0.62, 1.0))
    z = np.where(up > 0, up * left * tall, up)
    seam = smooth(0.026, 0.008, np.abs(s / size - np.round(s / size)) * size)
    chip = smooth(0.58, 0.76, fractal(s * 1.6, up * 0.8, fore, seed + 3))
    # Eksik taşın kapağı da yoktur; dışarı taşan yüz sıfıra iner.
    f = np.where(left < 1, np.minimum(fore, 0), fore) * np.where(fore < 0, thick, 1) - 0.022 * seam - 0.05 * chip
    # İki uç kapalıdır.
    close = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / 6, 0, 1)[:, None]
    s = np.where(np.arange(n)[:, None] < n / 2, np.maximum(s, s[6]), np.minimum(s, s[-7]))
    f, z = -0.5 * thick + (f + 0.5 * thick) * close, -0.35 + (z + 0.35) * close
    x, y = start[0] + way[0] * s + front[0] * f, start[1] + way[1] * s + front[1] * f
    edges = np.searchsorted(s[:, 0], np.arange(1, round(long / size)) * size)
    rows = np.unique(np.concatenate([[0, 6], edges - 1, edges + 1, [n - 7, n - 1]]).clip(0, n - 1))
    place.sheet("korkuluk", x, y, z - 0.03 * chip * (up > 0.5), rock, rows, [int(np.argmin(np.abs(at - v))) for v in lengths], flipped=bool(right), kenar=np.clip(-0.7 * seam - 0.4 * chip + 0.35 * (up > 0.97), -1, 1),
                ton=0.76 + 0.36 * _hash(block, 2.0, 0, seed), serit=0.0, cini=0.0, oyuk=0.0)


def pole(place, wood, metal, x, y, tall, seed):
    """Bayrak direği: taş yuva, hafif eğik ahşap, tepesinde pirinç topuz."""
    base = float(height(x, y))
    place.tube("direk", [(x, y, base - 0.2), (x + 0.01, y, base + tall * 0.5), (x + 0.05, y, base + tall)], [0.060, 0.050, 0.036], wood, 4, 7, seam=(0, 1, 0), dense=(120, 40))
    place.lathe("topuz", (x + 0.05, y, base + tall - 0.03), lambda t: np.interp(t, (0, 0.2, 0.3, 0.55, 0.75, 1), (0.03, 0.045, 0.030, 0.085, 0.05, 0.0)), lambda t: 0.34 * t, metal, [0, 12, 22, 30, 39], 9, dense=(40, 60), closed=True)


def rubble(place, rock, spots, seed):
    """Dökülmüş kesme taşlar: x, y, boy."""
    dice = np.random.default_rng(seed)
    for i, (x, y, size) in enumerate(spots):
        lean = (dice.uniform(-0.35, 0.35), dice.uniform(-0.35, 0.35), dice.uniform(0, 3))
        prism(place, "moloz", (x, y, float(height(x, y)) - 0.12 * size), size, [(0, 1.0), (0.95 * size, 0.97), (1.05 * size, 0.88), (1.06 * size, 0.0)], 4, lean, rock, seed * 31 + i, (12, 18), 0.022, closed=True,
              ton=dice.uniform(0.8, 1.08), serit=float(i % 5 == 1), cini=0.0, oyuk=0.0)


def drum(place, rock, x, y, r, tall, lean, seed):
    """Devrilmiş ya da kırık kısa sütun parçası."""
    facets = polygon(8, 0.2, 0.25)
    place.lathe("tambur", (x, y, float(height(x, y)) - 0.05), lambda t: r * np.interp(t, (0, 0.05, 0.86, 0.90, 1), (0.93, 1, 0.97, 0.93, 0)), lambda t: tall * np.minimum(t / 0.90, 1), rock, [0, 4, 40, 72, 76, 89], 17, dense=(90, 181), closed=True, lean=lean,
                shape=lambda a, t: facets(a, t) * (1 - 0.10 * smooth(0.60, 0.75, fractal(np.cos(a) * 2, np.sin(a) * 2, t * 2, seed))), ton=0.95, kenar=lambda a, t: 0.3 * smooth(0.80, 0.90, t) * (t < 0.92), serit=0.0, cini=0.0, oyuk=0.0)


# Rüzgârda sağa yatmış ağaç: gövdenin yolu ve kalınlığı.
TREE = ([(-8.9, 11.4, -0.2), (-8.75, 11.4, 0.7), (-8.1, 11.35, 1.7), (-7.0, 11.3, 2.55), (-5.9, 11.3, 3.05)], [0.34, 0.24, 0.19, 0.14, 0.07])
LIMBS = (([(-8.0, 11.35, 1.8), (-7.6, 11.3, 2.7), (-6.7, 11.3, 3.4), (-5.9, 11.3, 3.75)], [0.12, 0.09, 0.06, 0.03]), ([(-8.6, 11.4, 1.1), (-8.7, 11.35, 2.1), (-8.2, 11.3, 3.0), (-7.4, 11.3, 3.7)], [0.13, 0.10, 0.07, 0.035]))


def build(place, root):
    """Bütün yapıları yere koyar."""
    rock, wood, metal = stone(root), timber(), brass()
    arcade(place, rock, ROW_AT, ROW_WAY, 21.0, (0.0, 0.0, 0.12, 0.9), half=1.12, pier=0.36, spring=2.15, top=4.55, deep=0.75)
    arcade(place, rock, (-GATE_HALF - 1.0, GATE_AT), (1, 0), 31.0, (0.0,), half=GATE_HALF, pier=1.0, spring=GATE_SPRING, top=GATE_TOP, deep=1.25, foot=ROCK_AT[2] - 0.2, gate=True)
    for i, side in enumerate((-1, 1)):
        tower(place, rock, side * 3.92, GATE_AT + 0.75, ROCK_AT[2] - 0.2, 0.76, 6.95 if side < 0 else 6.3, 41.0 + i, False, -0.12 * side, 1.2)
    for i in range(5):
        tower(place, rock, (i - 2) * 1.24, GATE_AT + 0.35, GATE_TOP - 0.04, 0.24, 0.5, 45.0 + i, True, 0.0)
    dais(place, rock)
    bridge(place, rock)
    # Çarkın taş ayağı.
    prism(place, "ayak", (0, WHEEL[1] + 0.42, ROCK_AT[2] - 0.1), 0.40, [(0, 1.3), (0.25, 1.25), (0.32, 0.86), (2.05, 0.66), (2.35, 0.85), (2.72, 0.80), (2.74, 0.0)], 4, (0, 0, 0.78), rock, 51, (14, 16), 0.012, closed=True, ton=0.95, serit=0.0, cini=0.0, oyuk=0.0)
    tower(place, rock, 11.4, 16.2, -0.1, 1.45, 5.7, 61.0, True, -0.35, 1.1)
    arcade(place, rock, (6.5, 18.5), (0.90, -0.44), 23.0, (0.95,), half=1.05, pier=0.42, spring=2.15, top=4.2, deep=0.7)
    for i, (x, y, base, half, tall, broken, spin) in enumerate(((-12.0, 38.0, 0.6, 1.3, 7.8, False, 0.35), (10.8, 43.0, -0.6, 1.4, 9.6, False, -0.3), (-24.0, 40.0, -0.6, 1.5, 9.4, True, 0.2), (17.4, 47.0, 0.6, 1.3, 7.2, True, -0.2))):
        spire(place, rock, x, y, base, half * 2.0, 5.0 + i * 2.7)
        tower(place, rock, x, y, base - 0.4, half, tall, 71.0 + i, broken, spin)
    for start, end, seed, tall, ruin in (((-INNER, BRINK + 0.1), (-1.5, BRINK + 0.1), 3.0, 0.40, 0.60), ((1.5, BRINK + 0.1), (INNER, BRINK + 0.1), 5.0, 0.40, 0.55), ((-INNER, BRINK + 0.2), (-INNER - 0.05, BACK[0] - 0.4), 7.0, 0.46, 0.35), ((INNER, BRINK + 0.2), (INNER + 0.05, BACK[1] - 0.4), 8.0, 0.46, 0.45)):
        parapet(place, rock, start, end, seed, tall, ruin)
    for x in (-1.48, 1.48):
        prism(place, "baba", (x, BRINK + 0.05, -0.2), 0.34, [(0, 1.0), (0.98, 0.95), (1.02, 1.18), (1.14, 1.18), (1.30, 0.5), (1.38, 0.0)], 4, (0, 0, 0.78), rock, 56 + round(x), (12, 16), 0.012, closed=True, ton=1.0, serit=0.0, cini=0.0, oyuk=0.0)
    for i, (x, y, tall) in enumerate(POLES):
        pole(place, wood, metal, x, y, tall, i)
    rubble(place, rock, ((8.0, 12.6, 0.42), (8.7, 13.0, 0.55), (7.5, 13.4, 0.36), (9.4, 12.2, 0.32), (8.4, 11.6, 0.26), (6.9, 11.7, 0.22), (10.8, 12.9, 0.60), (11.6, 12.0, 0.42), (-7.2, 14.4, 0.36), (-6.6, 13.6, 0.26), (-11.0, 11.6, 0.34), (7.4, 10.7, 0.20)), 9)
    drum(place, rock, 9.9, 11.3, 0.42, 1.0, (0.0, 1.45, 0.35), 3.0)
    drum(place, rock, -10.4, 12.7, 0.40, 0.75, (0, 0, 0), 5.0)
    for i, (x, y, size) in enumerate(((-9.9, 11.2, 0.55), (-12.3, 11.4, 0.95), (12.9, 11.6, 0.95), (-7.9, 10.8, 0.30))):
        orman.boulder(place, rock, x, y, size, 4.0 + i * 3.1, 0.75, base=0.0, serit=0.0, cini=0.0, oyuk=0.0)
    skin = orman.bark(root, "govde", 0.15)
    ridges = lambda a, s: 1 + 0.10 * np.sin(a * 3 + s * 2.2) + 0.10 * (fractal(np.cos(a) * 2, np.sin(a) * 2, s * 1.1, 5.0) - 0.5)
    for j, (path, thick) in enumerate((TREE, *LIMBS)):
        place.tube("agac", path, thick, skin, 14 if j == 0 else 9, 9 if j == 0 else 7, seam=(0, 1, 0.1), dense=(260, 80), shape=ridges, yosun=0.05, kenar=0.0, ton=1.0, isik=0.0)
    # Kemerlerden dışarı uzanan eski çatı kirişleri.
    for i, s in enumerate((0.9, 2.0, 3.1, 4.3, 5.4, 6.7)):
        x, y = ROW_AT[0] + 0.55 * s, ROW_AT[1] + 0.835 * s
        place.tube("kiris", [(x - 0.5, y + 0.33, 4.30), (x + 0.25, y - 0.16, 4.24), (x + 0.94 + 0.1 * (i % 2), y - 0.62, 4.16)], 0.075, wood, 3, 6, seam=(0, 0.3, 1), dense=(60, 40))


# --- Çark ve bitkiler ---

class Wheel:
    """Rüzgâr çarkı: sekiz bez kanat, ahşap kollar, çember, pirinç göbek. Oyuna saydam levha olarak girer ve orada döner."""

    def __init__(self):
        made = Place()
        canvas, wood, metal = cloth(), timber("cark-ahsap"), brass()
        cx, cy, cz = WHEEL
        size = WHEEL_SIZE
        spot = lambda r, a, out=0.0: (cx + r * np.sin(a), cy + out, cz + r * np.cos(a))
        whole = np.linspace(0, 2 * math.pi, 241)
        for r, thick in ((size, 0.040), (size * 0.62, 0.022)):
            b, a = np.meshgrid(np.linspace(0, 2 * math.pi, 17), whole)
            made.sheet("cember", *spot(r + thick * np.cos(b), a, thick * np.sin(b)), wood, 2, 2, flipped=False)
        for i in range(8):
            a0 = i * math.pi / 4
            r, b = np.meshgrid(np.linspace(0.05, size + 0.02, 60), np.linspace(0, 2 * math.pi, 13), indexing="ij")
            x, y, z = spot(r, a0, -0.03)
            made.sheet("kol", x + 0.030 * np.cos(b) * math.cos(a0), y + 0.030 * np.sin(b), z - 0.030 * np.cos(b) * math.sin(a0), wood, 2, 2, flipped=False)
            u, v = np.meshgrid(np.linspace(0, 1, 60), np.linspace(0, 1, 40), indexing="ij")
            r = size * (0.20 + 0.76 * u)
            spread_ = 0.60 * v * (0.80 + 0.20 * u)
            belly = 0.16 * np.sin(v * math.pi * 0.85) * np.sin(np.clip(u * 1.05, 0, 1) * math.pi) ** 0.6 + 0.05 * v + 0.012 * np.sin(u * 40 + v * 6) * v
            x, y, z = spot(r * (1 - 0.05 * np.sin(v * math.pi)), a0 + spread_, -0.03 + belly)
            hem = np.maximum.reduce([v < 0.05, v > 0.93, u < 0.03, u > 0.965, np.abs(u - 0.52) < 0.012]) * 1.0
            stripe = (np.abs(u - 0.76) < 0.05) * 1.0
            made.sheet("kanat", x, y, z, canvas, 2, 2, ton=np.abs((i % 2) - stripe), dikis=hem)
        dome = np.linspace(0, math.pi / 2, 24)
        b, d = np.meshgrid(whole, dome)
        made.sheet("gobek", *spot(0.27 * np.sin(d) * (1 + 0.04 * np.cos(b * 8)), b, -0.10 - 0.13 * np.cos(d)), metal, 2, 2)
        self.object = made.build()
        self.points = np.concatenate([s.points.reshape(-1, 3) for s in made.sheets])
        # Gölgesi duvara işlenirse çark dönerken yerinde kalırdı.
        self.object.visible_shadow = self.object.visible_diffuse = self.object.visible_glossy = False


def foliage():
    """Saydam levhalar: çark, ağacın tepesi, kemerlerden sarkan sarmaşık, duvar dibindeki otlar. (ad, uzaklık, öbek, asıldığı yan; 2 döner)"""
    leaf, twig = plants.leaf_material(bright=0.80, through=0.35), plants.stem_material(color=(0.075, 0.055, 0.035))
    layers = []
    b = plants.Bunch()
    for i, (x, z, wide, tall, count) in enumerate(((-6.0, 3.35, 1.15, 0.30, 2300), (-7.2, 3.05, 1.0, 0.26, 1800), (-5.7, 4.0, 1.0, 0.26, 1900), (-7.2, 3.95, 0.95, 0.26, 1700), (-8.1, 3.35, 0.7, 0.22, 1000), (-4.9, 3.15, 0.75, 0.18, 1000))):
        plants.clump(b, (x, 11.3, z), (wide, 0.45, tall), count, 40 + i, 0.105, (0.86, 1.0), plants.OVAL * [1, 0.7])
    layers.append(("agac", 11.3, b, 0))
    for i, (s, y_top, count, length) in enumerate(((1.35, 4.45, 7, 1.5), (3.9, 4.45, 6, 1.1), (6.4, 4.35, 8, 1.7))):
        b = plants.Bunch()
        x, y = ROW_AT[0] + 0.55 * s + 0.12, ROW_AT[1] + 0.835 * s - 0.08
        for k in range(count):
            plants.vine(b, (x + 0.13 * (k - count / 2), y, y_top + 0.05), length * (0.55 + 0.45 * math.sin(k * 2.1 + i)), 90 + i * 20 + k, 0.10, (0.84, 1.0))
        layers.append((f"sarmasik-{i}", y, b, 1))
    # Sağdaki yıkık kuleden sarkanlar.
    b = plants.Bunch()
    for k in range(18):
        plants.vine(b, (10.05 + 0.08 * k, 14.55 - 0.03 * k, 3.75 + 0.5 * math.sin(k * 1.3)), 1.9 * (0.55 + 0.45 * math.sin(k * 1.9 + 1)), 170 + k, 0.13, (0.88, 1.0))
    layers.append(("sarmasik-kule", 14.6, b, 1))
    for name, away, spots in (("ot-sol", 10.0, ((-4.6, 10.0, 0.34), (-2.6, 10.05, 0.26), (-6.4, 9.9, 0.42), (-8.3, 9.9, 0.5))), ("ot-sag", 10.05, ((2.9, 10.05, 0.30), (4.9, 10.0, 0.40), (6.8, 9.95, 0.46), (8.9, 10.0, 0.5)))):
        b = plants.Bunch()
        for i, (x, y, tall) in enumerate(spots):
            for k in range(3):
                plants.grass(b, (x + 0.34 * (k - 1), y, -0.02), tall * (1.0, 0.8, 0.6)[(k + i) % 3], 230, 0.34, 800 + 7 * i + k + (100 if x > 0 else 0), (0.83, 0.96))
        layers.append((name, away, b, 0))
    for name, _, bunch, _ in layers:
        bunch.made(name, (leaf, twig))
    return [("cark", WHEEL[1], Wheel(), 2), *layers]


# --- Oyunun çizdikleri (oyunun yönleriyle: x, yukarı, z = 5 - y) ---

GREEN, OCHRE = (0.050, 0.230, 0.085), (0.620, 0.290, 0.040)
# Bayraklar: tutunduğu yer (x, yukarı, z), uzunluk, yükseklik, ucunun payı, renk.
FLAGS = [
    [POLES[0][0] + 0.06, POLES[0][2] - 0.52, FIGHT_Y - POLES[0][1], 2.5, 0.72, 0.30, *GREEN], [POLES[0][0] + 0.05, POLES[0][2] - 1.32, FIGHT_Y - POLES[0][1], 1.5, 0.34, 0.15, *OCHRE],
    [POLES[1][0] + 0.06, POLES[1][2] - 0.55, FIGHT_Y - POLES[1][1], 2.7, 0.76, 0.30, *OCHRE], [POLES[1][0] + 0.05, POLES[1][2] - 1.42, FIGHT_Y - POLES[1][1], 1.6, 0.36, 0.15, *GREEN],
]
# İpe dizili küçük flamalar: iki uç (x, yukarı, z), sarkma, kaç tane.
STRINGS = [
    [-7.4, 4.45, round(FIGHT_Y - 19.2, 2), -3.2, 6.2, round(FIGHT_Y - GATE_AT + 0.1, 2), 0.70, 13],
    [3.2, 6.1, round(FIGHT_Y - GATE_AT + 0.1, 2), 10.4, 4.7, round(FIGHT_Y - 15.0, 2), 1.0, 19],
]
# Kayan bulut perdeleri: ortası (x, yukarı, z), en, boy, hız, güç.
MISTS = [[0, -1.6, -9.5, 34, 2.8, 0.030, 0.55], [0, -1.4, -23.0, 80, 5.0, 0.016, 0.60], [0, -1.6, -36.0, 130, 8.0, 0.009, 0.55]]
_length = math.sqrt(sum(v * v for v in SUN))
GAME = {"nature": "high", "flags": [[round(v, 3) for v in f] for f in FLAGS], "strings": STRINGS, "mists": MISTS, "wall": 62, "sun": [round(SUN[0] / _length, 3), round(SUN[2] / _length, 3), round(-SUN[1] / _length, 3)], "sunColor": [1.0, 0.90, 0.76], "sunPower": 4.6, "shadow": 0.55, "gain": 1.15}
