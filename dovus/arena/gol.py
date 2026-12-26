"""Donmuş Göl: gölün ortasında, buzun yuttuğu eski bir tapınak.

Ortada buza oyulmuş arma, arkada kırık sivri kemer ve içinde kendi ışığıyla yanan buz kristali, yanlarda buzlu sütunlar,
sağda kıvrılırken donmuş dev bir dalga, solda gölden fışkırmış buz kıymıkları. Hepsi burada sayılarla kurulur.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import temple
from render import glow
from solid import EYE, FIGHT_Y, Paint, Place, _hash, _turned, cracks, fractal, noise, ridged, smooth

TERRACE, STAIR_AT, STAIR_HALF = 0.9, 16.4, 3.5
ARCH_AT = 21.4
CRYSTAL = (0.0, 22.6, TERRACE)
MOON = (-0.62, -0.48, 0.62)
# Buz alevli çanaklar: x, y, ağzının yüksekliği. Alevi oyun yakar (`src/render/braziers.ts`).
BOWLS, BOWL_TOP = ((-4.6, 16.2), (4.6, 16.2)), 1.72
# Sütunlar: x, y, boy, kırık mı.
COLUMNS = ((-4.7, 11.8, 4.9, False), (5.0, 11.8, 3.1, True), (-8.0, 10.6, 5.2, False), (8.1, 10.9, 4.9, False), (-11.6, 12.6, 3.6, True), (11.9, 13.2, 5.0, False), (6.4, 8.9, 0.8, True))

GLOW = (0.10, 0.62, 1.0)


# --- Gök ---

def sky(x, y, z):
    """Bir yöndeki göğün ışığı: alacakaranlık, ince bulut, yıldız ve kuzey ışığı. Yönler Blender'ındır."""
    up = np.degrees(np.arcsin(np.clip(z, -1, 1)))
    turn = np.degrees(np.arctan2(x, y))
    t = np.clip(up / 34, 0, 1)[..., None] ** 0.55
    out = np.array([0.060, 0.135, 0.245]) * (1 - t) + np.array([0.004, 0.011, 0.042]) * t
    warm = np.exp(-np.maximum(up, 0) / 4.2) * np.exp(-((turn - 8) / 34) ** 2)
    out = out + warm[..., None] * np.array([0.62, 0.25, 0.17]) * 1.15
    # İnce, yatay bulutlar ufka yakın pembeleşir.
    veil = fractal(turn / 15, up / 2.0, 2.0, 7.0, 5)
    veil = smooth(0.52, 0.74, veil) * smooth(0.5, 4, up) * smooth(20, 8, up)
    out = out + veil[..., None] * (np.array([0.050, 0.060, 0.105]) + warm[..., None] * np.array([0.55, 0.22, 0.18]))
    # Kuzey ışığı: dalgalanan perdeler. Altı yeşil, üstü mora döner.
    for foot, tall, seed, power in ((8.5, 15, 1.0, 1.0), (15.0, 20, 5.0, 0.75), (24.0, 22, 9.0, 0.5)):
        bend = foot + 7.0 * (fractal(turn / 24 + seed, 0.0, seed, 4.0, 3) - 0.5) * 2 + 2.0 * np.sin(turn / 11 + seed * 2)
        rise = np.maximum(up - bend, 0)
        rays = 0.25 + 0.95 * smooth(0.25, 0.80, fractal(turn / 1.9 + 2.5 * np.sin(turn / 17), up / 70, seed, 9.0, 4))
        body = smooth(-1.0, 0.7, up - bend) * np.exp(-rise / (tall * 0.36)) * smooth(0.34, 0.60, fractal(turn / 40, 1.0, seed + 2, 2.0, 2))
        tone = np.exp(-rise / (tall * 0.28))[..., None]
        out = out + (body * rays * power)[..., None] * (np.array([0.020, 0.52, 0.34]) * tone + np.array([0.15, 0.10, 0.46]) * (1 - tone)) * 1.15
    # Yıldızlar.
    cell = 1.15
    cx, cy = np.floor(turn / cell), np.floor(up / cell)
    px, py, size = (_hash(cx, cy, k, 3.0) for k in (1, 2, 3))
    away = np.hypot(turn / cell - cx - 0.2 - 0.6 * px, up / cell - cy - 0.2 - 0.6 * py) * cell
    star = np.exp(-(away / (0.026 + 0.030 * size ** 6)) ** 2) * (size > 0.40) * (0.10 + 1.6 * size ** 8) * smooth(5, 16, up)
    out = out + star[..., None] * np.array([0.85, 0.92, 1.0])
    ground = np.array([0.075, 0.125, 0.205])
    return np.where((up < 0)[..., None], ground, out)


def world(kept, wide, look=sky):
    """Göğü sahnenin ışığı yapar. `kept(en, hesap)` uzun hesabı saklar; `look`: göğü boyayan işlev."""
    high = wide // 2
    lon, lat = np.meshgrid(((np.arange(wide) + 0.5) / wide - 0.5) * 2 * np.pi, ((np.arange(high) + 0.5) / high - 0.5) * np.pi)
    data = np.ones((high, wide, 4), np.float32)
    data[..., :3] = kept(wide, lambda: look(np.sin(lon) * np.cos(lat), np.cos(lon) * np.cos(lat), np.sin(lat)).astype(np.float32))
    image = bpy.data.images.new("gok", wide, high, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(data.ravel())
    image.pack()
    made = bpy.data.worlds.new("gok")
    bpy.context.scene.world = made
    made.use_nodes = True
    nodes, links = made.node_tree.nodes, made.node_tree.links
    where, turned, photo = nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeMapping"), nodes.new("ShaderNodeTexEnvironment")
    turned.inputs["Rotation"].default_value = (0, 0, -math.pi / 2)
    photo.image = image
    links.new(where.outputs["Generated"], turned.inputs["Vector"])
    links.new(turned.outputs["Vector"], photo.inputs["Vector"])
    links.new(photo.outputs["Color"], nodes["Background"].inputs[0])


def lights():
    """Soğuk ay ışığı soldan ve önden, batan günün son ışığı arkadan; kristal ve buz alevleri kendi çevresini boyar."""
    for way, power, color, soft in ((MOON, 2.3, (0.58, 0.77, 1.0), 0.03), ((0.55, 0.90, 0.20), 1.5, (1.0, 0.56, 0.42), 0.08)):
        lamp = bpy.data.lights.new("isik", "SUN")
        lamp.energy, lamp.color, lamp.angle = power, color, soft
        made = bpy.data.objects.new("isik", lamp)
        made.rotation_euler = Vector(way).to_track_quat("Z", "Y").to_euler()
        bpy.context.scene.collection.objects.link(made)
    x, y, z = CRYSTAL
    glow((x, y - 3.4, z + 1.2), 0.5, 420, (0.16, 0.66, 1.0))
    glow((x, y + 1.8, z + 2.2), 0.6, 700, (0.16, 0.66, 1.0))
    for bx, by in BOWLS:
        glow((bx, by, BOWL_TOP + 0.55), 0.22, 260, (0.16, 0.58, 1.0))
    # Dalganın ve kıymıkların içinden geçen ışık.
    glow((14.5, 21.5, 2.2), 0.9, 1300, (0.12, 0.60, 0.95))
    glow((-13.5, 19.5, 1.8), 0.9, 1000, (0.12, 0.60, 0.95))


def haze(rgb, away, height, turn=0.0):
    """Uzaklaştıkça basan soğuk pus; yere yakın daha koyudur. Hangi yana (`turn`, derece) bakıldığı burada bir şey değiştirmez."""
    low = np.exp(-np.maximum(height, 0) / 1.8)
    thick = 1 - np.exp(-np.maximum(away - 9, 0) * (0.0045 + 0.011 * low))
    thick = np.minimum(thick, 0.26 + 0.36 * np.exp(-np.maximum(height, 0) / 11))[..., None]
    return rgb * (1 - thick) + np.array([0.050, 0.125, 0.215]) * thick


# Uzak dağların durduğu düz ova.
PLAIN = (0.55, 0.65, 0.80)


def far(root):
    """Yalnızca gök resmine giren uzaklar: karlı dağlar ve buz kuleleri. Kemerin arkası açık kalsın diye ortada alçaktır."""
    rock = Paint("dag")
    lean = rock.ramp(rock.add(rock.split(rock.normal)[2], rock.mul(rock.add(rock.noise(0.05, 7), -0.5), 0.55)), 0.50, 0.70)
    rock.set(Base_Color=rock.mix(lean, (0.045, 0.060, 0.085), (0.62, 0.72, 0.86)), Roughness=0.8)
    turn, t = np.meshgrid(np.radians(np.linspace(-78, 78, 2400)), np.linspace(0, 1, 800))
    away = 85 * (520 / 85) ** t
    x, y = away * np.sin(turn), away * np.cos(turn)
    side = np.degrees(np.abs(turn - 0.04))
    peak = ridged(x / 95, y / 95, 0.0, 4.0, 8) ** 1.35
    size = (0.36 + 0.64 * smooth(6, 34, side)) * (0.20 * smooth(110, 200, away) + 0.10 * smooth(230, 420, away)) * away
    place = Place()
    place.sheet("dag", x, y, size * peak + 1.2 * fractal(x / 9, y / 9, 0, 3.0) * smooth(85, 120, away) - 0.6, rock.material, 2, 2)
    blue = ice("kule", (0.020, 0.11, 0.22), (0.42, 0.62, 0.78), root, 0.6)
    dice = np.random.default_rng(12)
    for middle, reach, count, tall in ((-33, 74, 9, 19), (37, 92, 8, 21), (-55, 60, 5, 13), (17, 150, 5, 15), (-15, 165, 5, 13)):
        for i in range(count):
            a, d = math.radians(middle + dice.normal(0, 3.2)), reach * dice.uniform(0.92, 1.12)
            high = tall * dice.uniform(0.35, 1.0) ** 1.3
            lean_ = (dice.uniform(-0.1, 0.1), (a - math.radians(middle)) * 3.0 + dice.uniform(-0.06, 0.06), 0)
            prism(place, "kule", (d * math.sin(a), d * math.cos(a), -1), high * 0.13, [(0, 1.0), (high * 0.5, 0.86), (high * 0.82, 0.55), (high, 0.0)], 6, lean_, blue, 700 + i + int(reach), (10, 8), 0.03, isik=0.0, kar=0.0)
    return place.build()


# --- Malzemeler ---

def _snow_on(paint, root, low, high, extra=None):
    """Yukarı bakan yerlere yağmış kar: payını ve pürüzünü verir."""
    facing = paint.split(paint.normal)[2]
    ragged = paint.add(facing, paint.mul(paint.add(paint.noise(2.3, 6), -0.5), 0.75))
    cover = paint.ramp(ragged, low, high)
    if extra is not None:
        cover = paint.math("MAXIMUM", cover, extra)
    grain = paint.photo(os.path.join(root, "asset/Snow003_2K-JPG/Snow003_2K_Displacement.jpg"), 1.3)
    return cover, grain


def stone(root):
    """Koyu, mavimsi taş; oyuklarında ve kuzey yüzünde buz, üstünde kar."""
    p = Paint("buzlu-tas")
    scan = lambda kind: os.path.join(root, f"asset/rock_05_2k_jpg/rock_05_{kind}_2k.jpg")
    bare = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(scan("diff"), 1.9, plain=True), bare.inputs["Color"])
    bare.inputs["Saturation"].default_value = 0.22
    rock = p.mix(1.0, bare.outputs["Color"], (0.50, 0.66, 0.90), "MULTIPLY")
    worn = p.mul(p.value("ton"), p.math("MAXIMUM", 0.15, p.math("MULTIPLY_ADD", p.value("kenar"), 0.8, 1.0)))
    dark = p.nodes.new("ShaderNodeVectorMath")
    dark.operation = "SCALE"
    p.links.new(rock, dark.inputs[0])
    p.links.new(worn, dark.inputs["Scale"])
    # Aşağı süzülüp donmuş su: dikine uzayan yollar.
    runs = p.noise(1.0, 5, 0.3, stretch=(2.6, 2.6, 0.42))
    glaze = p.math("MULTIPLY_ADD", p.value("kenar"), -0.55, p.math("MULTIPLY_ADD", p.value("buz"), 0.5, runs))
    glaze = p.ramp(glaze, 0.45, 0.62)
    streak = p.noise(5.0, 6, 0.8, stretch=(2.0, 2.0, 0.30))
    frozen = p.mix(p.ramp(streak, 0.35, 0.75), (0.05, 0.19, 0.34), (0.42, 0.66, 0.84))
    color = p.mix(glaze, dark.outputs[0], frozen)
    snow, grain = _snow_on(p, root, 0.52, 0.72, p.value("kar"))
    p.set(
        Base_Color=p.mix(snow, color, (0.80, 0.86, 0.95)),
        Roughness=p.add(p.mul(snow, 0.5), p.ramp(glaze, 0.0, 1.0, 0.72, 0.20)),
        Emission_Color=GLOW, Emission_Strength=p.mul(p.value("isik"), 4.5),
    )
    p.shader.inputs["Subsurface Weight"].default_value = 0.0
    rough = p.bump(p.photo(scan("disp"), 1.9), 0.035, 0.8)
    wet = p.bump(streak, 0.02, 0.5, rough)
    p.set(Normal=p.bump(p.mul(snow, p.math("MULTIPLY_ADD", grain, 0.35, 0.8)), 0.05, 0.8, wet))
    return p.material


def ice(name, deep, pale, root, clear=0.5):
    """Kalın buz: dibi koyu mavi, kenarı beyaz; içinden ışık geçer, çatlakları süt gibi."""
    p = Paint(name)
    cloud = p.noise(0.55, 7, 0.9)
    vein = p.math("ABSOLUTE", p.add(p.noise(0.9, 7, 1.6), -0.5))
    vein = p.ramp(vein, 0.030, 0.002)
    fine = p.math("ABSOLUTE", p.add(p.noise(3.1, 5, 1.0), -0.5))
    fine = p.mul(p.ramp(fine, 0.020, 0.002), 0.45)
    milk = p.math("MAXIMUM", p.mul(p.ramp(cloud, 0.42, 0.78), 1 - clear), p.math("MAXIMUM", vein, fine))
    milk = p.math("MAXIMUM", milk, p.ramp(p.value("kenar"), 0.15, 0.9))
    snow, grain = _snow_on(p, root, 0.66, 0.86, p.value("kar"))
    color = p.mix(milk, deep, pale)
    p.set(
        Base_Color=p.mix(snow, color, (0.82, 0.88, 0.96)),
        Roughness=p.add(p.mul(snow, 0.55), p.ramp(milk, 0.0, 1.0, 0.10, 0.42)),
        Emission_Color=GLOW, Emission_Strength=p.mul(p.value("isik"), p.math("MULTIPLY_ADD", milk, 0.85, 0.30)),
        IOR=1.31, Coat_Weight=0.5, Coat_Roughness=0.08,
        Subsurface_Weight=0.55, Subsurface_Scale=0.35, Subsurface_Radius=(0.25, 0.65, 1.0),
    )
    lumps = p.bump(p.noise(1.7, 6, 0.4), 0.10, 0.6)
    p.set(Normal=p.bump(p.add(p.mul(snow, grain), p.mul(p.noise(13, 4), 0.25)), 0.03, 0.6, lumps))
    return p.material


def floor(root, masks):
    """Göl yüzeyi: rüzgârın süpürdüğü koyu buz, süt beyazı çatlaklar, yer yer kar. `masks`: `ground_masks` resmi."""
    p = Paint("gol")
    snow, crack, shine = p.split(p.picture(masks))[:3]
    cloud = p.noise(0.34, 7, 0.8)
    depth = p.mix(p.ramp(cloud, 0.30, 0.72), (0.010, 0.040, 0.080), (0.065, 0.185, 0.290))
    haze = p.ramp(p.noise(1.9, 7, 0.5), 0.45, 0.80, 0, 0.28)
    white = p.math("MAXIMUM", crack, haze)
    bubble = p.ramp(p.noise(16, 2), 0.70, 0.78, 0, 0.30)
    white = p.math("MAXIMUM", white, p.mul(bubble, p.ramp(cloud, 0.62, 0.40)))
    grain = p.photo(os.path.join(root, "asset/Snow003_2K-JPG/Snow003_2K_Displacement.jpg"), 1.5)
    tone = p.photo(os.path.join(root, "asset/Snow003_2K-JPG/Snow003_2K_Color.jpg"), 1.5, plain=True)
    snowy = p.mix(0.55, (0.70, 0.79, 0.92), tone, "MULTIPLY")
    p.set(
        Base_Color=p.mix(snow, p.mix(white, depth, (0.50, 0.70, 0.83)), snowy), IOR=1.31,
        Roughness=p.add(p.mul(snow, 0.62), p.ramp(white, 0.0, 1.0, 0.13, 0.38)),
        Emission_Color=GLOW, Emission_Strength=p.mul(shine, 1.15),
    )
    p.set(Normal=p.bump(p.add(p.mul(snow, grain), p.mul(p.noise(30, 3), 0.05)), 0.035, 0.9))
    return p.material


# --- Zemin ---

def drift(x, y):
    """Dövüş alanının dışında yükselen kar yığını (metre)."""
    away = np.maximum(smooth(8.4, 13.5, y), smooth(7.6, 12.5, np.abs(x)) * smooth(2.0, 7.0, y))
    lump = fractal(x * 0.33, y * 0.33, 1.0, 3.0, 5)
    path = 1 - smooth(5.2, 3.4, np.abs(x) + 0.5 * (noise(x * 0.6, y * 0.6, 0, 8.0) - 0.5)) * smooth(17.6, 16.2, y)
    far = smooth(24, 48, y)
    # Kar, basamakların ve setin içinden geçmez.
    away = away * (1 - smooth(STAIR_HALF + 0.5, STAIR_HALF + 0.1, np.abs(x)) * smooth(15.9, 16.3, y) * smooth(25.2, 24.4, y))
    return away * (0.05 + 0.62 * smooth(0.36, 0.78, lump)) * (0.15 + 0.85 * path) + far * 1.4 * fractal(x * 0.06, y * 0.06, 4.0, 5.0, 4)


NEAR, FAR = -3.4, 58.0


def ground_grid(wide, tall):
    """Kameranın gezdiği yerlerden görünen zemin: yakında dar, uzakta geniş; satırları uzaklaştıkça seyrekleşir."""
    y = np.linspace(NEAR, FAR, 6000)
    # Bir noktaya en yakın kameranın uzaklığı, ekrandaki boyunu belirler.
    need = 1 / np.maximum(y + 0.3, 3.6) ** 1.9
    way = np.concatenate([[0], np.cumsum((need[1:] + need[:-1]) / 2)])
    y = np.interp(np.linspace(0, way[-1], tall), way, y)
    s, y = np.meshgrid(np.linspace(-1, 1, wide), y)
    return s * (4.8 + 0.86 * np.maximum(y + 0.5, 0)), y


def carving(dx, dy):
    """Dövüş alanının ortasındaki oyma arma: kıymıkların içi ve ışıyan çizgiler. Uzaklıklar alanın ortasından."""
    away = np.hypot(dx, dy)
    shard, rim = temple.emblem(dx / 2.42, dy / 2.42)
    line = lambda distance, width: smooth(width, width * 0.45, np.abs(distance))
    spokes = np.abs(np.sin(np.arctan2(dy, dx) * 18)) * away / 18
    return shard, np.maximum.reduce([line(rim * 2.42, 0.034), line(away - 2.58, 0.026), line(away - 3.02, 0.036), line(spokes, 0.014) * (away > 2.62) * (away < 2.98)])


def ground_masks(wide, tall):
    """Zemin dokusunun her noktasında kar, çatlak ve ışıyan oyma payı; dördüncüsü yansıma."""
    x, y = ground_grid(wide, tall)
    dx, dy = x, y - FIGHT_Y
    away = np.hypot(dx, dy)
    snow = smooth(0.50, 0.66, fractal(x * 0.42, y * 0.42, 2.0, 11.0, 6) + 0.30 * smooth(4.2, 9.0, away) - 0.13 * smooth(5.0, 2.0, away))
    snow = np.maximum(snow, smooth(0.03, 0.14, drift(x, y))) * (1 - 0.92 * smooth(3.5, 2.9, away))
    shard, carved = carving(dx, dy)
    worn = smooth(0.24, 0.52, fractal(x * 1.3, y * 1.3, 0.0, 8.0))
    net = np.maximum(cracks(x, y, 3.4, 4.0, 0.022), 0.6 * cracks(x, y, 1.5, 9.0, 0.010)) * smooth(0.30, 0.55, fractal(x * 0.5, y * 0.5, 3.0, 21.0))
    crack = np.clip(net * (1 - 0.6 * smooth(3.0, 2.4, away)) + 0.30 * shard, 0, 1)
    mirror = (1 - smooth(0.05, 0.5, snow)) * (1 - 0.65 * crack) * (1 - 0.8 * carved * worn)
    return np.stack([snow, crack, carved * worn, mirror], -1).astype(np.float32)


def height(x, y):
    """Zeminin yüksekliği (metre)."""
    snow = smooth(0.50, 0.66, fractal(x * 0.42, y * 0.42, 2.0, 11.0, 6))
    lift = drift(x, y) + 0.03 * snow * smooth(0.2, 0.9, fractal(x * 1.4, y * 1.4, 0, 15.0))
    # Dövüşçülerin bastığı yer dümdüz kalır; ayak ne batar ne havada durur.
    return lift * np.clip(smooth(6.4, 7.6, np.abs(x)) + smooth(6.6, 8.2, np.abs(y - FIGHT_Y)), 0, 1)


def ground(place, material, wide=700, tall=560, rise=height):
    """`rise`: zeminin yüksekliğini veren işlev."""
    x, y = ground_grid(wide, tall)
    flat = np.searchsorted(y[:, 0], (NEAR, -1.0, 1.5, 4.0, 6.5, 8.0))
    rows = np.concatenate([flat, np.linspace(np.searchsorted(y[:, 0], 8.6), tall - 1, 34).astype(int)])
    return place.sheet("zemin", x, y, rise(x, y), material, rows, 57, live=1.0)


# --- Parçalar ---

def prism(place, name, at, size, rows, sides, lean, material, seed, steps=(26, 14), rough=0.03, closed=False, live=0.0, fine=1.0, tip=(0, 0), **shades):
    """Düzensiz çokgen kesitli buz: levha, kıymık, kristal. `rows`: (yükseklik, genişlik payı) sırası, aşağıdan yukarıya."""
    dice = np.random.default_rng(seed)
    corners = 2 * math.pi * (np.arange(sides) + dice.uniform(-0.22, 0.22, sides)) / sides
    reach = dice.uniform(0.78, 1.10, sides)
    face = math.atan2(EYE[1] - 3 - at[1], EYE[0] - at[0])
    ring = np.stack([reach * np.cos(corners), reach * np.sin(corners)], -1)
    # İlk köşe kameranın arkasında kalsın diye halka döndürülür.
    ring = ring @ np.array([[math.cos(face - math.pi), math.sin(face - math.pi)], [-math.sin(face - math.pi), math.cos(face - math.pi)]])
    ring = np.concatenate([ring, ring[:1]])
    across = np.linspace(0, sides, sides * steps[1] + 1)
    i = np.minimum(across.astype(int), sides - 1)
    f = (across - i)[:, None]
    edge = ring[i] * (1 - f) + ring[i + 1] * f
    rows = np.asarray(rows, float)
    up = np.linspace(0, len(rows) - 1, (len(rows) - 1) * steps[0] + 1)
    j = np.minimum(up.astype(int), len(rows) - 2)
    g = up - j
    height, wide = rows[j, 0] * (1 - g) + rows[j + 1, 0] * g, rows[j, 1] * (1 - g) + rows[j + 1, 1] * g
    part = np.clip(height / max(rows[:, 0].max(), 1e-6), 0, 1)
    x = size * wide[:, None] * edge[:, 0] + (part ** 1.5)[:, None] * tip[0]
    y = size * wide[:, None] * edge[:, 1] + (part ** 1.5)[:, None] * tip[1]
    z = np.repeat(height[:, None], len(across), 1)
    lump = fractal(x * 2.2 / size ** 0.5 + seed, y * 2.2 / size ** 0.5, z * 1.6, 6.0, 4) - 0.5
    grow = 1 + rough * lump * 6 * (wide[:, None] > 0.02)
    p = np.stack([x * grow, y * grow, z + rough * size * lump * 2 * (wide[:, None] < 0.9)], -1) @ _turned(lean).T + np.asarray(at, float)
    ridge = np.maximum(smooth(0.16, 0.0, np.minimum(f[:, 0], 1 - f[:, 0]))[None], smooth(0.2, 0.0, np.minimum(g, 1 - g))[:, None] * 0.7)
    seen = None
    if not closed:
        n = len(across) - 1
        seen = (round(n * 0.17), round(n * 0.83))
    given = {"kenar": 0.75 * ridge * noise(p[..., 0] * 3, p[..., 1] * 3, p[..., 2] * 3, 2.0), **shades}
    given = {k: v(p, part[:, None]) if callable(v) else v for k, v in given.items()}
    return place.sheet(name, p[..., 0], p[..., 1], p[..., 2], material, np.arange(0, len(up), steps[0]), np.arange(0, len(across), steps[1]), seen, live, fine, **given)


def slab(place, material, x, y, size, thick, lean, seed, sink=0.0):
    """Kırılıp üst üste binmiş göl buzu."""
    base = float(height(np.array(x), np.array(y)))
    return prism(place, "levha", (x, y, base - sink), size, [(-0.3 * thick, 0.96), (thick * 0.86, 1.0), (thick, 0.94), (thick * 1.01, 0.0)], 6, lean, material, seed, (12, 14), 0.035, closed=True)


def shard(place, material, x, y, size, tall, lean, seed, glow=0.0, live=0.0, base=None, fine=1.0):
    dice = np.random.default_rng(seed + 90)
    at = (x, y, float(drift(np.array(x), np.array(y))) - 0.35 if base is None else base)
    rows = [(0, 1.0), (tall * 0.42, dice.uniform(0.86, 1.0)), (tall * dice.uniform(0.74, 0.84), dice.uniform(0.58, 0.76)), (tall, 0.0)]
    tip = dice.uniform(-0.4, 0.4, 2) * size
    return prism(place, "kiymik", at, size, rows, 6, lean, material, seed, (30, 14), 0.03, live=live, fine=fine, tip=tip,
                 isik=lambda p, t: glow * (0.25 + 0.75 * smooth(0.75, 0.0, t)) * np.ones(p.shape[:2]))


def icicles(place, material, along, seed, count, longest):
    """Bir kenardan sarkan buz saçakları. `along(t)`: kenarın noktası."""
    dice = np.random.default_rng(seed)
    for t in np.sort(dice.uniform(0, 1, count)):
        at = np.asarray(along(t), float) + dice.uniform(-0.03, 0.03, 3)
        tall = longest * dice.uniform(0.18, 1.0) ** 1.4 + 0.10
        thick = 0.022 + 0.045 * tall
        wave = dice.uniform(0, 6)
        place.lathe("sacak", at + [0, 0, 0.04], lambda u: thick * (1 - u) ** 0.75 * (1 + 0.16 * np.sin(u * tall * 30 + wave)), lambda u: -tall * u, material,
                    [0, 14, 39], 4, dense=(40, 29), kenar=0.35, isik=0.0)


def column(place, material, pale, x, y, tall, broken, seed):
    """Sekizgen kaide, bilezikli gövde, geçme yıldızlı kuşak, kademeli başlık. Kırık olanın tepesi parçalıdır."""
    base = float(drift(np.array(x), np.array(y))) * 0.4 - 0.1
    ring = lambda z, at, size: size * np.sqrt(np.clip(1 - ((z - at) / (size * 1.15)) ** 2, 0, 1))
    middle = math.atan2(EYE[1] - 3 - y, EYE[0] - x)
    turns = 241
    z = np.concatenate([np.linspace(0, tall, round(tall / 0.016)), np.full(14, tall)])
    close = np.concatenate([np.ones(len(z) - 14), np.linspace(0.98, 0.0, 14)])
    a = middle + np.linspace(-math.pi, math.pi, turns)
    a, z = np.meshgrid(a, z)
    close = close[:, None]
    octagon = math.cos(math.pi / 8) / np.cos((a - middle) % (math.pi / 4) - math.pi / 8)
    round_ = [1.4 * np.cos(a) + 5, 1.4 * np.sin(a) + 5]
    r = np.where(z < 0.50, 0.60 * octagon, 0.375)
    r = r + (z >= 0.50) * (ring(z, 0.58, 0.11) + ring(z, 0.80, 0.06) + ring(z, 2.30, 0.05) + ring(z, 3.05, 0.05))
    band = (z > 2.36) & (z < 2.99)
    lattice = temple.star_lattice((a - middle) * 0.40, z, 0.21, 0.032)
    r = r + band * (-0.02 + 0.045 * lattice) + (~band) * (z > 0.95) * 0.018 * np.abs(np.sin((a - middle) * 8)) ** 0.6
    if not broken:
        crown = np.clip((z - (tall - 0.85)) / 0.85, 0, 1)
        tier = np.minimum(np.floor(crown * 3), 2)
        cup = np.abs((((a - middle) / (2 * np.pi) * 16 + 0.5 * (tier % 2)) % 1) * 2 - 1)
        r = r + (crown > 0) * (0.10 * tier + 0.10 * smooth(-0.05, 0.05, crown * 3 - tier - 0.9 * (1 - cup ** 1.7)))
    chip = 0.09 * smooth(0.58, 0.74, fractal(round_[0] * 1.2, round_[1] * 1.2, z * 1.2, seed)) + 0.02 * (fractal(round_[0] * 5, round_[1] * 5, z * 5, seed + 2) - 0.5)
    # Buz, gövdenin dibinde kalınlaşır.
    swell = 0.10 * smooth(1.3, 0.1, z) * fractal(round_[0], round_[1], z * 0.6, seed + 5)
    r = (r - chip + swell) * close
    crumble = 0.0
    if broken:
        crumble = 0.9 * fractal(np.cos(a) * 1.1 + 3, np.sin(a) * 1.1 + 3, 0, seed) * smooth(tall - 1.0, tall, z) * min(1, tall / 1.5)
        crumble = crumble + 0.10 * (fractal(np.cos(a) * r * 6, np.sin(a) * r * 6, 2.0, seed + 1) - 0.5) * (close < 0.985)
    depth = r / np.maximum(close, 0.2)
    marks = [0, 0.02, 0.50, 0.58, 0.72, 0.95, 2.30, 3.05]
    marks = [m for m in marks if m == 0 or m < tall - 1.0] + ([tall - 0.55, tall] if broken else [tall - 0.87, tall - 0.58, tall - 0.30, tall])
    level = z[:, 0]
    rows = [int(np.argmin(np.abs(level[:-14] - m))) for m in marks] + [len(level) - 7, len(level) - 1]
    sides = 17
    seen = (round(turns * 0.17), round(turns * 0.83))
    # En alt satır kara gömülür.
    place.sheet("sutun", x + r * np.cos(a), y + r * np.sin(a), base + z - crumble - 0.12 * (z < 0.01), material, rows, sides, seen,
                kenar=np.clip(temple.wear(-depth, 0.02) * 0.8, -1, 1), ton=0.80 + 0.3 * noise(z / 1.2, 0, 0, seed), buz=0.25 * smooth(1.4, 0.0, z) + 0.12 * band, kar=0.0, isik=0.0)
    if not broken:
        rim = lambda t: (x + 0.62 * math.cos(middle - 1.5 + 3.0 * t), y + 0.62 * math.sin(middle - 1.5 + 3.0 * t), base + tall - 0.10)
        icicles(place, pale, rim, int(seed * 3 + 1), 7, 0.75)
    return base + tall


def arch(place, name, material, middle, y, foot, half, spring, radius, face, deep, seed, start=0.0, end=1.0, rows=26, glow=0.0, pale=None):
    """Sivri kemer: iki ayak ve iki yay. Kesiti çerçeve gibi oymalı; `start`-`end` arası ayaktadır, uçları kırıktır."""
    top = math.sqrt(radius ** 2 - (radius - half) ** 2)
    bend = math.acos((radius - half) / radius)
    legs, bow = spring, radius * bend
    whole = 2 * (legs + bow)

    def path(s):
        """İç kenarın yolu: x, z ve dışa bakan yön."""
        mirror = s > whole / 2
        d = np.where(mirror, whole - s, s)
        turn = np.clip((d - legs) / radius, 0, bend)
        px = np.where(d < legs, -half, radius - half - radius * np.cos(turn))
        pz = np.where(d < legs, d, spring + radius * np.sin(turn))
        nx, nz = np.where(d < legs, -1.0, -np.cos(turn)), np.where(d < legs, 0.0, np.sin(turn))
        sign = np.where(mirror, -1.0, 1.0)
        return px * sign, pz, nx * sign, nz

    # Kesit: dış yandan öne, ön yüzde kuşaklar, iç yüzden arkaya. (dışa, öne)
    section = [(face, -deep), (face, 0.0)]
    count = 150
    across = np.linspace(0, 1, count)
    points = np.array([(face, -deep * 0.8), (face, 0), (0, 0), (0, -deep)])
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    at = across * lengths[-1]
    out, fore = np.interp(at, lengths, points[:, 0]), np.interp(at, lengths, points[:, 1])
    s = np.linspace(start * whole, end * whole, round((end - start) * whole / 0.018))
    ragged = lambda flip: 0.55 * fractal(np.arange(count) * 0.05 + flip * 9, 0.0, 0.0, seed + flip, 4)
    s = s[:, None] * np.ones(count)
    if start > 0:
        s = s + ragged(1) * smooth(start * whole + 1.2, start * whole, s)
    if end < 1:
        s = s - ragged(2) * smooth(end * whole - 1.2, end * whole, s)
    out, fore = np.broadcast_to(out, s.shape).copy(), np.broadcast_to(fore, s.shape).copy()
    front = (at > lengths[1]) & (at < lengths[2])
    e = out / face
    course = 0.52
    joint = smooth(0.018, 0.006, np.abs(s / course - np.round(s / course)) * course)
    own = noise(np.floor(s / course) * 3.7, 0.5, 0.5, seed)
    relief = np.zeros_like(s)
    relief += front * (e > 0.80) * 0.10 - front * (e > 0.74) * (e < 0.80) * 0.05
    zig = np.abs(((s / 0.36) % 1) * 2 - 1) * 0.16 * 1.0
    relief += front * (e > 0.52) * (e < 0.74) * (-0.03 + 0.06 * smooth(0.035, 0.02, np.abs((e - 0.63) * face - (zig - 0.08))))
    relief += front * (e > 0.12) * (e < 0.52) * (-0.05 + 0.075 * temple.star_lattice(s, out, 0.40, 0.050))
    relief += front * (e <= 0.12) * 0.06
    relief -= 0.014 * joint + 0.05 * smooth(0.60, 0.76, fractal(s * 1.3, out * 1.6, fore, seed + 4)) - 0.012 * (own - 0.5)
    px, pz, nx, nz = path(s)
    x, z = middle + px + nx * out, foot + pz + nz * out
    inner = at >= lengths[2]
    x, z = x - nx * relief * inner * 0.3, z - nz * relief * inner * 0.3
    yy = y - fore - np.where(front, relief, 0)
    columns = [int(np.argmin(np.abs(at - v))) for v in (lengths[0], lengths[1], lengths[1] + face * 0.2, lengths[2], lengths[3])]
    light = glow * inner[None] * np.ones_like(s) + front * glow * 0.9 * (temple.star_lattice(s, out, 0.40, 0.050) < 0.05) * (e > 0.12) * (e < 0.52)
    place.sheet(name, x, yy, z, material, rows, columns, kenar=np.clip(temple.wear(-relief, 0.02), -1, 1), ton=0.75 + 0.45 * own, buz=0.22 * smooth(0.45, 0.7, noise(s * 0.6, out, 0, seed + 7)), kar=0.0, isik=light, fine=1.05)
    # Kırık uçların kesit yüzü.
    for flag, row in ((start > 0, 0), (end < 1, -1)):
        if not flag:
            continue
        loop = np.stack([x[row], yy[row], z[row]], -1)
        centre = loop.mean(0)
        t = np.linspace(0, 1, 12)[:, None, None]
        cap = loop[None] * (1 - t) + centre * t
        cap = cap + 0.06 * (fractal(cap[..., 0] * 4, cap[..., 1] * 4, cap[..., 2] * 4, seed)[..., None] - 0.5) * smooth(0, 0.3, t)
        place.sheet("kirik", cap[..., 0], cap[..., 1], cap[..., 2], material, 2, columns, ton=0.9, kenar=0.2, buz=0, kar=0, isik=0)
    if pale is not None:
        def under(t):
            v = whole * (0.5 + (t - 0.5) * 0.62)
            if not start * whole + 0.7 < v < end * whole - 0.7:
                v = whole * 0.40
            ax, az, bx, bz = (float(np.asarray(q)) for q in path(np.array(v)))
            return middle + ax + bx * 0.04, y - 0.10, foot + az + bz * 0.04
        icicles(place, pale, under, int(seed) + 31, 15, 1.0)


def stairs(place, material):
    """Kemere çıkan basamaklar ve üstündeki set."""
    count, tread, high = 5, 0.44, TERRACE / 5
    path = [(STAIR_AT, z, 1, 0, 1) for z in np.linspace(-0.4, -0.01, 8)]
    marks = [0]
    for k in range(count):
        marks.append(len(path))
        path += [(STAIR_AT + k * tread, (k + t) * high, 1, k + 1, (1 - t) * high) for t in np.linspace(0, 1, 14)]
        marks.append(len(path) - 1)
        path += [(STAIR_AT + (k + t) * tread, (k + 1) * high, 0, k + 1, t * tread) for t in np.linspace(0.03, 1, 24)]
    marks.append(len(path) - 1)
    path += [(y, TERRACE, 0, count, 1) for y in np.linspace(STAIR_AT + count * tread + 0.05, 24.6, 60)]
    marks.append(len(path) - 1)
    path = np.array(path)
    x, row = np.meshgrid(np.linspace(-STAIR_HALF, STAIR_HALF, 420), np.arange(len(path)))
    y, z, upright, number, nose = (path[row, i] for i in range(5))
    slab_ = (x + 20 + noise(number * 5.1, 2.0, 4.0) * 1.3) / 1.4
    own = noise(np.floor(slab_) * 3.3, number * 2.7, 6.0)
    joint = smooth(0.018, 0.005, np.abs(slab_ - np.round(slab_)) * 1.4)
    bite = 0.018 * smooth(0.52, 0.75, fractal(x * 2.3, number * 7.0, 13.0)) * smooth(0.12, 0.0, nose)
    deep = 0.02 * joint + bite + 0.014 * fractal(x * 6, y * 6 + z * 6, 15.0)
    heap = smooth(0.46, 0.74, fractal(x * 0.9, y * 0.9, 2.0, 5.0)) * (1 - upright)
    place.sheet("basamak", x, y + deep * upright, z - deep * (1 - upright), material, marks, 5,
                kenar=0.7 * smooth(0.045, 0.0, nose) - 0.8 * joint, ton=0.8 + 0.4 * own, buz=0.12 * upright, kar=heap * 0.9, isik=0.0)
    for side in (-1, 1):
        # Setin yanı ve ön yüzü; ucu kara gömülür.
        gx, gz = np.meshgrid(np.linspace(STAIR_HALF - 0.05, 9.5, 300), np.linspace(-0.3, TERRACE, 80))
        joint, own, _ = temple.blocks(gx, gz + 3, 0.40, 0.95, 6.0 + side)
        out = 0.03 * own - 0.03 * joint + 0.03 * (fractal(gx * 4, gz * 4, 17.0 + side) - 0.5) + 0.07 * smooth(TERRACE - 0.16, TERRACE - 0.12, gz)
        place.sheet("set", side * gx, 17.9 - out, gz, material, 2, 4, kenar=temple.wear(-out, 0.03), ton=0.7 + 0.5 * own, buz=0.1, kar=0.0, isik=0.0)
        tx, ty = np.meshgrid(np.linspace(STAIR_HALF - 0.05, 9.5, 160), np.linspace(17.85, 24.6, 120))
        lump = 0.30 * smooth(0.40, 0.75, fractal(tx * 0.6, ty * 0.6, side, 3.0)) * smooth(17.9, 19.2, ty)
        place.sheet("ust", side * tx, ty, TERRACE + lump, material, 6, 6, kenar=0.0, ton=0.95, buz=0.0, kar=smooth(0.0, 0.05, lump + 0.02), isik=0.0, fine=0.8)


def bowl(place, stone_, x, y):
    """Taş ayak üstünde çanak; içinde buz alevi yanar."""
    base = 0.0
    profile = [(0.46, -0.1), (0.46, 0.20), (0.34, 0.26), (0.24, 0.60), (0.24, 0.95), (0.34, 1.12), (0.52, 1.34), (0.62, 1.60), (0.62, 1.68), (0.54, 1.68), (0.40, 1.52), (0.0, 1.46)]
    profile = np.array(profile)
    t = np.linspace(0, len(profile) - 1, 12 * (len(profile) - 1) + 1)
    r, h = np.interp(t, range(len(profile)), profile[:, 0]), np.interp(t, range(len(profile)), profile[:, 1])
    spread = lambda u: np.interp(u * (len(t) - 1), range(len(t)), r)
    rise = lambda u: np.interp(u * (len(t) - 1), range(len(t)), h)
    corner = lambda a, u: 1 + 0.035 * np.cos((a) * 8) * (rise(u) < 1.2)
    place.lathe("canak", (x, y, base), spread, rise, stone_, np.arange(0, len(t), 12), 12, dense=(len(t), 121), shape=corner,
                kenar=lambda a, u: 0.5 * smooth(1.5, 1.7, rise(u)), ton=0.8, buz=0.15, kar=0.0, isik=lambda a, u: 1.6 * smooth(0.52, 0.30, spread(u)) * (rise(u) > 1.4))


def wave(place, material, pale):
    """Tam kıvrılırken donmuş dalga: içbükey yüz, öne sarkan tepe, sırtından inen kar."""
    x0, x1 = 7.0, 25.0
    curve = np.array([(-2.4, -0.3), (-0.9, 0.35), (0.25, 1.35), (0.75, 2.6), (0.45, 3.8), (-0.45, 4.65), (-1.55, 4.95), (-2.35, 4.60), (-2.55, 4.15), (-2.25, 4.55), (-1.4, 5.25), (-0.2, 5.35), (1.4, 4.6), (3.4, 2.6), (6.0, 0.2)])
    t = np.arange(len(curve))
    fine = np.linspace(0, len(curve) - 1, 330)
    # Köşeleri yumuşatan eğri.
    soft = np.stack([np.interp(fine, t, curve[:, k]) for k in (0, 1)], -1)
    kernel = np.hanning(33) / np.hanning(33).sum()
    pad = np.pad(soft, ((16, 16), (0, 0)), "edge")
    soft = np.stack([np.convolve(pad[:, k], kernel, "valid") for k in (0, 1)], -1)
    s, row = np.meshgrid(np.linspace(0, 1, 560), np.arange(len(fine)))
    x = x0 + (x1 - x0) * s
    grow = smooth(-0.02, 0.42, s) * (1 - 0.35 * smooth(0.65, 1.0, s)) * (0.86 + 0.28 * noise(s * 5, 0, 0, 2.0))
    lean = 1.0 * s ** 2 * 5
    y = 17.5 + lean + soft[row, 0] * (0.35 + 0.65 * grow) * 1.30
    z = soft[row, 1] * grow * 1.22
    u = fine[row]
    # Akarken donmuş su yolları: yukarı doğru birbirine yaklaşan oluklar.
    flute = ridged(x * 1.1 + 0.35 * z, u * 0.16, 0.0, 6.0, 5)
    push = (flute - 0.45) * 0.34 * grow * smooth(0.5, 2.0, u) * smooth(14, 11, u)
    lip = smooth(1.3, 0.0, np.abs(u - 8.0))
    fringe = lip * 0.55 * fractal(x * 1.7, 1.0, 0.0, 12.0, 4) * grow
    y = y - push
    z = z - fringe
    rows = np.searchsorted(fine, (0, 0.8, 1.5, 2.2, 2.9, 3.6, 4.3, 5.0, 5.7, 6.4, 7.0, 7.6, 8.1, 8.7, 9.4, 10.2, 11, 12, 13)).tolist() + [len(fine) - 1]
    deep = smooth(0.8, 2.4, u) * smooth(6.6, 4.2, u)
    place.sheet("dalga", x, y, z, material, rows, 44, flipped=False, fine=1.1, kenar=np.clip((flute - 0.62) * 2.2, -1, 1) + 0.5 * lip, kar=smooth(9.4, 10.8, u) * 0.9, isik=deep * 0.17 * smooth(0.02, 0.2, s) * (0.5 + noise(x * 0.6, z * 0.6, 0, 3.0)))
    tip = int(np.argmin(np.abs(fine - 8.1)))
    edge = lambda q: (x[tip, 0] + (x1 - x0) * (0.14 + 0.72 * q), np.interp(0.14 + 0.72 * q, s[0], y[tip]) - 0.02, np.interp(0.14 + 0.72 * q, s[0], z[tip]) + 0.05)
    icicles(place, pale, edge, 77, 26, 1.5)


def build(place, root):
    """Bütün yapıları yere koyar. Zemin ayrı yerdedir (`ground`)."""
    rock = stone(root)
    blue = ice("buz", (0.030, 0.17, 0.33), (0.60, 0.80, 0.92), root)
    clear = ice("kristal", (0.008, 0.20, 0.48), (0.36, 0.76, 0.98), root, 0.75)

    tops = {}
    for i, (x, y, tall, broken) in enumerate(COLUMNS):
        tops[i] = column(place, rock, blue, x, y, tall, broken, 3.0 + i * 4)
    stairs(place, rock)
    arch(place, "kemer", rock, 0.0, ARCH_AT, TERRACE, 2.15, 2.5, 3.1, 0.95, 1.25, 5.0, 0.0, 0.72, 30, 0.10, blue)
    # Yıkılan ayaktan kalan.
    arch(place, "kutuk", rock, 0.0, ARCH_AT, TERRACE, 2.15, 2.5, 3.1, 0.95, 1.25, 5.0, 0.87, 1.0, 9, 0.10)
    # Soldaki iki sütunu bağlayan kemer sağlam, sağdaki kopuktur.
    arch(place, "yan-kemer", rock, -6.35, 11.5, tops[0] - 0.05, 1.05, 0.12, 1.35, 0.42, 0.62, 12.0, 0.0, 1.0, 16, 0.0, blue)
    for x, y in BOWLS:
        bowl(place, rock, x, y)

    x, y, z = CRYSTAL
    for i, (dx, dy, size, tall, lean) in enumerate(((0, 0, 0.62, 4.1, (0.03, 0.05, 0)), (-0.72, -0.15, 0.36, 2.5, (0.05, -0.30, 0)), (0.70, -0.1, 0.40, 2.9, (0.04, 0.27, 0)), (-0.30, -0.62, 0.27, 1.6, (0.30, -0.12, 0)), (0.42, -0.66, 0.22, 1.2, (0.34, 0.20, 0)), (1.25, 0.1, 0.24, 1.3, (0.0, 0.55, 0)), (-1.25, 0.1, 0.22, 1.2, (0.0, -0.58, 0)))):
        shard(place, clear, x + dx, y + dy, size, tall, lean, 200 + i, glow=0.8, live=1.0, base=z - 0.15, fine=1.5)

    # Soldaki dev kıymıklar: gölden dışa doğru fışkırmış.
    for i, (sx, sy, size, tall, lean) in enumerate((
        (-10.6, 16.5, 0.95, 6.4, (0.05, -0.42, 0)), (-12.4, 17.4, 1.20, 8.0, (-0.05, -0.62, 0)), (-9.4, 17.6, 0.75, 4.4, (0.10, -0.18, 0)), (-14.6, 16.8, 1.05, 6.8, (0.0, -0.88, 0)),
        (-11.6, 15.0, 0.60, 3.2, (0.28, -0.52, 0)), (-13.4, 15.2, 0.70, 3.8, (0.22, -0.80, 0)), (-9.9, 15.3, 0.42, 2.1, (0.30, -0.20, 0)), (-16.8, 18.6, 1.3, 8.4, (0.0, -0.75, 0)), (-8.2, 16.2, 0.36, 1.7, (0.2, 0.2, 0)),
    )):
        shard(place, blue, sx, sy, size, tall, lean, 40 + i, glow=0.16)
    wave(place, blue, blue)
    # Sütun diplerinde ve kıyıda üst üste binmiş buz levhaları.
    for i, (sx, sy, size, thick, lean) in enumerate((
        (-6.3, 10.2, 0.85, 0.26, (0.45, 0.25, 0.3)), (-5.3, 9.5, 0.55, 0.20, (-0.30, 0.42, 1.0)), (-9.7, 9.9, 1.05, 0.30, (0.50, -0.35, 0.2)), (6.9, 10.3, 0.80, 0.26, (0.55, -0.20, 0.7)), (4.0, 10.9, 0.50, 0.18, (0.35, 0.40, 0.1)),
        (9.7, 9.7, 1.00, 0.30, (0.42, 0.45, 0.4)), (-3.6, 13.6, 0.62, 0.20, (0.48, 0.1, 0.9)), (3.5, 13.9, 0.70, 0.22, (0.40, -0.30, 0.2)), (-7.4, 13.4, 1.10, 0.34, (0.62, 0.2, 0.0)), (7.6, 13.8, 1.05, 0.32, (0.55, -0.42, 0.5)),
        (10.4, 15.4, 0.90, 0.30, (0.35, 0.5, 1.2)), (-12.6, 10.9, 0.90, 0.28, (0.4, -0.5, 0.8)), (13.4, 11.2, 1.10, 0.30, (0.5, 0.35, 0.3)), (-5.9, 15.6, 0.55, 0.20, (0.5, 0.5, 0.2)), (6.1, 15.4, 0.50, 0.18, (0.6, -0.3, 0.9)),
    )):
        slab(place, blue, sx, sy, size, thick, lean, 300 + i, 0.05)
    dice = np.random.default_rng(8)
    for i in range(20):
        sx = dice.uniform(4.2, 12) * (1 if i % 2 else -1)
        sy = dice.uniform(8.9, 14.5)
        size = dice.uniform(0.14, 0.34)
        slab(place, blue, sx, sy, size, size * dice.uniform(0.4, 0.9), tuple(dice.uniform(-0.4, 0.5, 3)), 400 + i, 0.02)


# Oyunun dövüşçülere vuracağı ışık: ay önden ve soldan. `gain` çevreden gelen yumuşak ışığı artırır.
_length = math.sqrt(sum(v * v for v in MOON))
GAME = {"wall": 62, "sun": [round(MOON[0] / _length, 3), round(MOON[2] / _length, 3), round(-MOON[1] / _length, 3)], "sunColor": [0.72, 0.86, 1.0], "sunPower": 3.8, "shadow": 0.5, "gain": 2.8}
