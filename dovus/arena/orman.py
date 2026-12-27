"""Sonbahar Ormanı: köklerinin üstünde duran ulu ağaç ve köklerinin sardığı taş mühür.

Ortada yosunlu taşa oyulmuş arma, arkada ulu ağacın kök kemeri, içinde ağacın yıl halkaları gibi oyulmuş, ışıyan mühür.
Yanlarda dev gövdeler, oymalı dikili taşlar ve devrilmiş bir kütük. Hepsi burada sayılarla kurulur.
"""
import functools
import math
import os

import bpy
import numpy as np
from mathutils import Vector

import gol
import plants
import temple
from gol import ground_grid, prism
from render import glow
from solid import EYE, FIGHT_Y, Paint, Place, _hash, _turned, cracks, fractal, noise, ridged, smooth

# Ulu ağaç: x, y ve gövdenin köklerden ayrıldığı yükseklik.
TREE = (0.2, 23.6, 4.5)
SEAL, SEAL_SIZE = (0.0, 21.0, 2.35), 1.62
# Yandaki gövdeler: x, y, yarıçap.
TRUNKS = ((-8.7, 13.4, 1.05), (-14.2, 17.8, 1.45), (-6.9, 21.8, 0.80), (10.3, 14.8, 1.25), (16.2, 19.0, 1.6), (7.4, 23.4, 0.85), (-19.5, 14.0, 1.3), (20.5, 13.6, 1.2))
# Dikili taşlar: x, y, en, boy, eğim.
STONES = ((-4.95, 12.3, 1.15, 2.9, (0.03, -0.05, 0.20)), (4.75, 12.9, 1.10, 2.35, (-0.04, 0.11, -0.22)), (-3.25, 16.4, 0.90, 1.95, (0.05, 0.05, 0.12)), (3.45, 16.8, 0.95, 2.15, (0.02, -0.06, -0.14)))

GLOW = (1.0, 0.36, 0.045)
BACK_SUN = (-0.46, 0.76, 0.60)
FRONT_SUN = (-0.52, -0.50, 0.70)


# --- Gök ve ışık ---

def sky(x, y, z):
    """Yaprakların arasından görünen gök: puslu, güneşe doğru altın."""
    up = np.degrees(np.arcsin(np.clip(z, -1, 1)))
    t = np.clip(up / 60, 0, 1)[..., None] ** 0.7
    out = np.array([1.00, 0.74, 0.40]) * (1 - t) + np.array([0.26, 0.46, 0.58]) * t
    sun = np.array(BACK_SUN) / np.linalg.norm(BACK_SUN)
    near = np.clip(x * sun[0] + y * sun[1] + z * sun[2], -1, 1)
    out = out * (0.45 + 0.75 * smooth(-0.6, 0.9, near)[..., None])
    out = out + (np.exp((near - 1) * 9) * 1.5 + np.exp((near - 1) * 60) * 3)[..., None] * np.array([1.0, 0.72, 0.36])
    return np.where((up < 0)[..., None], np.array([0.12, 0.09, 0.045]), out)


world = functools.partial(gol.world, look=sky)


def lights():
    """Alçak güneş arkadan ve soldan, yaprakların içinden geçer; önden yumuşak gün ışığı. Mühür kendi çevresini boyar."""
    for way, power, color, soft in ((BACK_SUN, 13.0, (1.0, 0.66, 0.30), 0.012), (FRONT_SUN, 2.4, (1.0, 0.86, 0.64), 0.08)):
        lamp = bpy.data.lights.new("isik", "SUN")
        lamp.energy, lamp.color, lamp.angle = power, color, soft
        made = bpy.data.objects.new("isik", lamp)
        made.rotation_euler = Vector(way).to_track_quat("Z", "Y").to_euler()
        bpy.context.scene.collection.objects.link(made)
    x, y, z = SEAL
    glow((x, y - 1.7, z), 0.5, 230, GLOW)
    glow((x, y + 1.5, z + 0.6), 0.6, 520, GLOW)


def haze(rgb, away, height, turn=0.0):
    """Uzaklaştıkça basan altın pus; yere yakın daha koyudur. Güneşin olduğu yana (`turn`, derece) doğru parlar."""
    low = np.exp(-np.maximum(height, 0) / 5.0)
    thick = 1 - np.exp(-np.maximum(away - 11, 0) * (0.007 + 0.010 * low))
    thick = np.minimum(thick, 0.80)[..., None]
    sunny = np.exp(-((np.asarray(turn, float) + 27) / 30) ** 2)[..., None]
    return rgb * (1 - thick) + (np.array([0.40, 0.265, 0.115]) * (1 - sunny) + np.array([1.05, 0.60, 0.19]) * sunny) * thick


PLAIN = (0.16, 0.10, 0.05)


def far(root):
    """Yalnızca gök resmine giren uzak orman: gövdeler, taçlar ve yükselen yamaç."""
    earth = Paint("yamac")
    earth.set(Base_Color=earth.mix(earth.ramp(earth.noise(0.35, 6), 0.35, 0.7), (0.22, 0.085, 0.022), (0.34, 0.17, 0.035)), Roughness=0.95)
    turn, t = np.meshgrid(np.radians(np.linspace(-80, 80, 500)), np.linspace(0, 1, 300))
    away = 27 * (260 / 27) ** t
    slope = lambda x, y: -0.4 + 9.0 * smooth(34, 170, np.hypot(x, y)) * (0.35 + 0.65 * smooth(4, 40, np.degrees(np.abs(np.arctan2(x, y))))) * (0.6 + 0.8 * noise(x * 0.02, y * 0.02, 0, 3.0)) + 0.6 * fractal(x * 0.11, y * 0.11, 0, 5.0)
    x, y = away * np.sin(turn), away * np.cos(turn)
    place = Place()
    place.sheet("yamac", x, y, slope(x, y), earth.material, 2, 2)
    skin = bark(root, "uzak-kabuk", 0.10)
    leaf, twig = plants.leaf_material("uzak-yaprak", 0.8, 0.42), plants.stem_material()
    crowns = plants.Bunch()
    dice = np.random.default_rng(21)
    for i in range(230):
        a, d = math.radians(dice.uniform(-76, 76)), 29 * (150 / 29) ** (dice.uniform(0, 1) ** 1.15)
        tx, ty = d * math.sin(a), d * math.cos(a)
        size = dice.uniform(0.28, 0.75) * (1.5 if i % 9 == 0 else 1)
        tall, foot = dice.uniform(24, 36) * (0.8 + 0.2 * min(1, d / 60)), float(slope(np.array(tx), np.array(ty))) - 0.4
        lean = dice.normal(0, 0.9, 2)
        path = [(tx, ty, foot), (tx + lean[0] * 0.3, ty, foot + tall * 0.3), (tx + lean[0], ty + lean[1] * 0.5, foot + tall * 0.65), (tx + lean[0] * 1.4, ty + lean[1], foot + tall)]
        place.tube("govde", path, [size * 1.5, size, size * 0.62, 0.05], skin, 2, 2, seam=(math.sin(a), math.cos(a), 0), dense=(36, 18), ton=dice.uniform(0.6, 1.1), yosun=0.0)
        for k in range(3):
            h = tall * dice.uniform(0.25, 0.62)
            b = dice.uniform(0, 2 * math.pi)
            long = dice.uniform(2.0, 4.5)
            base = np.array([tx + lean[0] * h / tall, ty, foot + h])
            place.tube("dal", [base, base + [math.cos(b) * long * 0.5, math.sin(b) * long * 0.5, long * 0.35], base + [math.cos(b) * long, math.sin(b) * long, long * 0.9]], [size * 0.35, size * 0.2, 0.03], skin, 2, 2, seam=(0.1, 0.3, 1), dense=(14, 9), ton=0.7, yosun=0.0)
        hue = dice.uniform(0.50, 0.84)
        for k in range(12):
            b, h = dice.uniform(0, 2 * math.pi), (0.12 if i % 3 else 0.28) + 0.90 * ((k + dice.uniform(0, 1)) / 12)
            reach = dice.uniform(0.4, 4.2) * (1.15 - 0.75 * h)
            plants.clump(crowns, (tx + lean[0] * h + math.cos(b) * reach, ty + math.sin(b) * reach, foot + tall * h), dice.uniform(1.3, 2.7) * np.array([1.15, 1.15, 0.7]), round(330 * (40 / max(d, 40)) ** 0.7), 1000 + i * 9 + k, 0.16 + 0.0045 * d, (hue - 0.22, hue + 0.22), plants.OVAL * [1, 1.5])
        for k in range(3):
            bx, by = tx + dice.normal(0, 4.5), ty + dice.normal(0, 3.0)
            plants.clump(crowns, (bx, max(by, 27), float(slope(np.array(bx), np.array(max(by, 27)))) + 0.5), dice.uniform(0.7, 1.3) * np.array([1.9, 1.4, 1.0]), 240, 5000 + i * 3 + k, 0.13 + 0.0035 * d, (0.45, 1.0), plants.OVAL * [1, 1.5])
    crowns.made("taclar", (leaf, twig))
    return place.build()


# --- Malzemeler ---

def bark(root, name="kabuk", moss=1.0):
    """Taranmış kabuk; üstü ve kuytusu yosunlu, oluklarının içi koyudur."""
    p = Paint(name)
    scan = lambda kind: os.path.join(root, f"asset/bark_brown_02_2k_jpg/bark_brown_02_{kind}_2k.jpg")
    dull = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.wrapped(scan("diff"), 1.7, plain=True), dull.inputs["Color"])
    dull.inputs["Saturation"].default_value = 0.75
    wood = p.mix(1.0, dull.outputs["Color"], (0.92, 0.72, 0.55), "MULTIPLY")
    shade = p.nodes.new("ShaderNodeVectorMath")
    shade.operation = "SCALE"
    p.links.new(wood, shade.inputs[0])
    p.links.new(p.mul(p.value("ton"), p.math("MAXIMUM", 0.18, p.math("MULTIPLY_ADD", p.value("kenar"), 0.9, 1.0))), shade.inputs["Scale"])
    facing = p.split(p.normal)[2]
    patch = p.add(p.mul(facing, 0.75), p.math("MULTIPLY_ADD", p.value("yosun"), 0.9, p.mul(p.add(p.noise(1.5, 7), -0.5), 1.5)))
    cover = p.mul(p.ramp(patch, 0.34, 0.66), moss)
    green, fluff = moss_colour(p, root)
    p.set(Base_Color=p.mix(cover, shade.outputs[0], green), Roughness=p.ramp(cover, 0, 1, 0.82, 0.97))
    rough = p.bump(p.wrapped(scan("disp"), 1.7), 0.05, 0.9)
    p.set(Normal=p.bump(p.mul(cover, fluff), 0.045, 0.9, rough))
    return p.material


def moss_colour(p, root):
    """Yosunun rengi ve tüyü."""
    scan = p.photo(os.path.join(root, "asset/aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg"), 0.9, plain=True)
    green = p.mix(p.ramp(p.noise(2.6, 5), 0.35, 0.7), (0.040, 0.075, 0.012), (0.145, 0.185, 0.022))
    return p.mix(0.35, green, scan), p.noise(42, 4, 0.0, 0.7)


def stone(root):
    """Gri, likenli eski taş; üstünde yosun, oymalarının içinde kehribar ışık."""
    p = Paint("yosunlu-tas")
    scan = lambda kind: os.path.join(root, f"asset/mossy_rock_2k_jpg/mossy_rock_{kind}_2k.jpg")
    dull = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(scan("diff"), 2.1, plain=True), dull.inputs["Color"])
    dull.inputs["Saturation"].default_value = 0.42
    rock = p.mix(1.0, dull.outputs["Color"], (1.0, 0.90, 0.74), "MULTIPLY")
    shade = p.nodes.new("ShaderNodeVectorMath")
    shade.operation = "SCALE"
    p.links.new(rock, shade.inputs[0])
    p.links.new(p.mul(p.value("ton"), p.math("MAXIMUM", 0.12, p.math("MULTIPLY_ADD", p.value("kenar"), 0.85, 1.0))), shade.inputs["Scale"])
    facing = p.split(p.normal)[2]
    patch = p.add(p.mul(facing, 0.8), p.math("MULTIPLY_ADD", p.value("yosun"), 0.9, p.mul(p.add(p.noise(1.9, 7), -0.5), 1.3)))
    cover = p.ramp(patch, 0.40, 0.68)
    green, fluff = moss_colour(p, root)
    p.set(Base_Color=p.mix(cover, shade.outputs[0], green), Roughness=0.88, Emission_Color=GLOW, Emission_Strength=p.mul(p.value("isik"), 1.5))
    rough = p.bump(p.photo(scan("disp"), 2.1), 0.03, 0.8)
    p.set(Normal=p.bump(p.mul(cover, fluff), 0.035, 0.9, rough))
    return p.material


def rotten():
    """Kütüğün çürümüş içi."""
    p = Paint("curuk")
    rings = p.noise(3.0, 6, 1.0)
    p.set(Base_Color=p.mix(rings, (0.030, 0.014, 0.007), (0.20, 0.095, 0.035)), Roughness=0.95, Normal=p.bump(rings, 0.06, 0.8))
    return p.material


def mushroom():
    """Raf mantarı: ortası kızıl kahve, kenarı krem, halkalı."""
    p = Paint("mantar")
    ring = p.value("halka")
    p.set(Base_Color=p.mix(p.ramp(ring, 0.05, 0.75), (0.80, 0.56, 0.30), (0.42, 0.13, 0.030)), Roughness=0.6, Normal=p.bump(p.math("SINE", p.mul(ring, 38.0)), 0.006, 0.6))
    return p.material


def floor(root, masks):
    """Orman zemini: toprak, yosun, eski döşeme taşları ve üstüne dökülmüş yapraklar. `masks`: `ground_masks`."""
    p = Paint("zemin")
    covered, curled, shine = p.split(p.picture(masks[..., :4]))[:3]
    slab, groove, lift = p.split(p.picture(masks[..., 4:8]))[:3]
    painted = p.picture(masks[..., 8:12])
    soil_scan = os.path.join(root, "asset/forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg")
    soil = p.mix(1.0, p.photo(soil_scan, 1.6, plain=True), p.mix(p.ramp(p.noise(0.5, 6), 0.35, 0.7), (0.30, 0.19, 0.11), (0.62, 0.38, 0.20)), "MULTIPLY")
    green, fluff = moss_colour(p, root)
    mossy = p.ramp(p.add(p.noise(0.42, 7, 0.4), p.mul(p.noise(3.0, 5), 0.25)), 0.60, 0.78)
    # Tek tek seçilemeyen eski yapraklar: toprağın üstünde kızıl ve altın lekeler.
    litter = p.mix(p.ramp(p.noise(9.0, 3), 0.35, 0.65), (0.30, 0.085, 0.018), (0.46, 0.22, 0.040))
    soil = p.mix(p.mul(p.ramp(p.noise(17.0, 2, 0.6), 0.50, 0.60), 0.70), soil, litter)
    soil = p.mix(mossy, soil, green)
    rock_scan = lambda kind: os.path.join(root, f"asset/mossy_rock_2k_jpg/mossy_rock_{kind}_2k.jpg")
    dull = p.nodes.new("ShaderNodeHueSaturation")
    p.links.new(p.photo(rock_scan("diff"), 1.7, plain=True), dull.inputs["Color"])
    dull.inputs["Saturation"].default_value = 0.38
    rock = p.mix(1.0, dull.outputs["Color"], p.mix(lift, (0.45, 0.40, 0.33), (1.0, 0.90, 0.75)), "MULTIPLY")
    rock = p.mix(p.math("MAXIMUM", groove, p.mul(p.ramp(p.noise(1.1, 7), 0.52, 0.74), 0.75)), rock, p.mix(groove, green, (0.030, 0.028, 0.012)))
    ground = p.mix(slab, soil, rock)
    p.set(Base_Color=p.mix(covered, ground, painted), Roughness=0.9, Emission_Color=GLOW, Emission_Strength=p.mul(shine, 0.80))
    depth = p.add(p.mul(slab, p.math("MULTIPLY_ADD", groove, -0.8, 1.0)), p.mul(covered, p.math("MULTIPLY_ADD", curled, 0.5, 0.35)))
    fine = p.bump(p.add(p.mul(p.photo(rock_scan("disp"), 1.7), slab), p.mul(fluff, 0.4)), 0.02, 0.7)
    p.set(Normal=p.bump(depth, 0.045, 1.0, fine))
    return p.material


# --- Zemin ---

def path_half(y):
    """Dövüş alanından mühre giden taş yolun yarı eni."""
    return 1.55 + 0.35 * (noise(y * 0.7, 0, 0, 4.0) - 0.5) * 2


def height(x, y):
    """Zeminin yüksekliği (metre). Dövüş alanı dümdüzdür; kenarlar kabarır."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    out = np.clip(smooth(6.4, 9.5, np.abs(x)) + smooth(8.0, 11.0, y), 0, 1)
    lane = 1 - smooth(path_half(y) + 1.4, path_half(y) + 0.2, np.abs(x)) * smooth(24, 20, y)
    mound = 0.55 * smooth(0.30, 0.80, fractal(x * 0.22, y * 0.22, 1.0, 13.0, 4)) + 0.10 * fractal(x * 0.9, y * 0.9, 2.0, 14.0, 4)
    return out * lane * mound + 0.9 * smooth(24, 56, y) * noise(x * 0.07, y * 0.07, 0, 5.0)


ground = functools.partial(gol.ground, rise=height)

LEAF_TONES = np.array([(0.115, 0.020, 0.010), (0.40, 0.065, 0.012), (0.66, 0.20, 0.018), (0.74, 0.40, 0.035), (0.30, 0.15, 0.045)])


def fallen(x, y, count=24000):
    """Yere dökülmüş yapraklar, tek tek: payı, yüksekliği ve rengi. Dövüş alanında seyrek, kıyısında yığılıdır."""
    tall, wide = x.shape
    cover, lift, color = np.zeros((tall, wide), np.float32), np.zeros((tall, wide), np.float32), np.zeros((tall, wide, 3), np.float32)
    dice = np.random.default_rng(5)
    level = y[:, 0]
    ly = 0.2 + 25 * dice.uniform(0, 1, count * 3) ** 1.35
    lx = dice.uniform(-1, 1, count * 3) * (4.8 + 0.86 * (ly + 0.5))
    away = np.hypot(lx, ly - FIGHT_Y)
    heap = fractal(lx * 0.55, ly * 0.55, 0, 6.0, 4)
    want = (0.10 + 0.32 * smooth(5.0, 7.5, away) + 0.95 * smooth(0.36, 0.66, heap)) * (0.16 + 0.84 * smooth(2.4, 4.4, away)) * (0.45 + 0.55 * smooth(0.2, 1.6, np.abs(lx) - 1.2 * (ly > 8)))
    keep = np.flatnonzero(dice.uniform(0, 1, count * 3) < want)[:count]
    for i in keep:
        size = dice.uniform(0.055, 0.115)
        r0, r1 = np.searchsorted(level, (ly[i] - size, ly[i] + size))
        half = 4.8 + 0.86 * max(ly[i] + 0.5, 0)
        c0, c1 = (np.clip((v / half + 1) / 2 * (wide - 1), 0, wide - 1).astype(int) for v in (lx[i] - size, lx[i] + size))
        if r1 - r0 < 2 or c1 - c0 < 2:
            continue
        box = np.s_[r0:r1 + 1, c0:c1 + 2]
        dx, dy = x[box] - lx[i], y[box] - ly[i]
        a = dice.uniform(0, 2 * math.pi)
        u, v = (dx * math.cos(a) + dy * math.sin(a)) / size, (-dx * math.sin(a) + dy * math.cos(a)) / size
        turn, far_ = np.arctan2(v, u), np.hypot(u, v)
        if i % 3:
            edge = 0.42 + 0.50 * np.abs(np.cos(turn * 2.5)) ** 0.8 * (0.75 + 0.25 * np.cos(turn))
        else:
            edge = 0.34 + 0.60 * np.abs(np.cos(turn)) ** 3
        inside = smooth(edge + 0.10, edge - 0.10, far_)
        pick = dice.choice(5, p=(0.16, 0.26, 0.27, 0.16, 0.15))
        tone = LEAF_TONES[pick] * dice.uniform(0.55, 1.15)
        vein = 1 - 0.30 * smooth(0.10, 0.02, np.abs(v)) + 0.25 * (far_ / np.maximum(edge, 0.1)) * dice.uniform(0.2, 1)
        cover[box] = np.maximum(cover[box], inside)
        lift[box] = lift[box] * (1 - inside) + inside * (0.35 + 0.65 * np.clip(far_ / np.maximum(edge, 0.1), 0, 1))
        color[box] = color[box] * (1 - inside[..., None]) + inside[..., None] * tone * vein[..., None]
    return cover, lift, color


def ground_masks(wide, tall):
    """Zeminin payları: yaprak, yaprak yüksekliği, ışıyan oyma, oyma (saydamlık); taş, derz, taşın açıklığı; yaprak rengi."""
    x, y = ground_grid(wide, tall)
    dx, dy = x, y - FIGHT_Y
    away = np.hypot(dx, dy)
    shard, carved = gol.carving(dx, dy)
    worn = smooth(0.22, 0.50, fractal(x * 1.3, y * 1.3, 0.0, 8.0))
    # Armanın çevresinde halka halka dizilmiş taşlar, arkaya giden yol ve yer yer batık döşeme.
    turn = np.arctan2(dy, dx) / (2 * math.pi)
    joint, own = np.zeros_like(x), np.full_like(x, 0.6)
    for inner, outer, count, seed in ((3.10, 3.72, 26, 1.0), (3.72, 4.42, 30, 2.0)):
        ring = (away > inner) & (away <= outer)
        f = turn * count + seed * 0.37
        gap = np.minimum(np.abs(f - np.round(f)) / count * 2 * math.pi * away, np.minimum(away - inner, outer - away))
        joint = np.where(ring, smooth(0.030, 0.008, gap), joint)
        own = np.where(ring, _hash(np.floor(f + 0.5) % count, seed, 0, 5.0), own)
    bend = 0.35 * (fractal(x * 0.8, y * 0.8, 3.0, 2.0) - 0.5)
    seams, stones_, _ = temple.blocks(x + 40 + bend, y + 7 + bend * 1.3, 0.82, 1.15, 3.0)
    outside = away > 4.42
    joint, own = np.where(outside, seams, joint), np.where(outside, stones_, own)
    lane = smooth(0.10, -0.10, np.abs(x) - path_half(y) - 0.5 * (stones_ - 0.5)) * (y > 8) * smooth(21, 19, y)
    sunk = smooth(0.40, 0.52, own + 0.55 * (fractal(x * 0.5, y * 0.5, 0, 31.0) - 0.5) * 2 - 0.10 * (away - 4.4) * (y < 9))
    slab = np.maximum.reduce([(away <= 3.72).astype(float), ((away <= 4.42) & (own > 0.22)).astype(float), outside * lane * (own > 0.14), outside * sunk * smooth(8.2, 5.2, away) * (y < 9.6)])
    crack = 0.8 * cracks(x, y, 2.6, 4.0, 0.016) * smooth(0.45, 0.65, fractal(x * 0.5, y * 0.5, 3.0, 21.0))
    groove = np.clip(np.maximum.reduce([joint, carved, crack * (away > 0)]), 0, 1)
    lift = np.clip(0.35 + 0.5 * own - 0.30 * shard * (away < 2.5) + 0.25 * (fractal(x * 1.6, y * 1.6, 0, 9.0) - 0.5), 0, 1)
    cover, rise, color = fallen(x, y)
    # Dövüşçülerin bastığı ışıyan çizgilerin üstü çoğunlukla açıktır.
    shine = carved * worn * (1 - cover)
    parts = [cover, rise, shine, shine, slab, groove, lift, np.ones_like(x), color[..., 0], color[..., 1], color[..., 2], np.ones_like(x)]
    return np.stack(parts, -1).astype(np.float32)


# --- Parçalar ---

def _grooves(a, s, seed, across=2.4, along=0.55):
    """Kabuğun boyuna uzayan sırtları (gerçek kabartma)."""
    c, d = np.cos(a) * across, np.sin(a) * across
    return ridged(c + 5, d + 5, s * along * 0.55, seed, 4)


def trunk(place, skin, x, y, r, seed, tall=17.0, roots=5):
    """Dev gövde ve yere yayılan kökleri."""
    dice = np.random.default_rng(int(seed))
    base = float(height(x, y)) - 0.35
    middle = math.atan2(EYE[1] - 3 - y, EYE[0] - x)
    z = np.concatenate([np.linspace(0, 3.2, 230), np.linspace(3.2, tall, 330)[1:]])
    a, z = np.meshgrid(middle + np.linspace(-math.pi, math.pi, 301), z)
    ways = middle + np.linspace(-1.9, 1.9, roots) + dice.normal(0, 0.16, roots)
    sizes = dice.uniform(0.7, 1.15, roots)
    flare = 0
    for way, size in zip(ways, sizes):
        d = (a - way + math.pi) % (2 * math.pi) - math.pi
        flare = flare + size * np.exp(-(d / (0.24 + 0.10 * z)) ** 2) * np.exp(-z / (0.70 + 0.35 * r)) * 1.05
    ridge = _grooves(a, z / r, seed, 2.6, 0.55)
    body = r * (1 - 0.018 * z) * (1 + 0.16 * (fractal(np.cos(a) * 1.2 + 3, np.sin(a) * 1.2 + 3, z * 0.22, seed, 3) - 0.5) * 2) + r * flare
    bend = 0.35 * np.sin(z * 0.21 + seed) * smooth(1, 8, z)
    full = body + 0.24 * r ** 0.5 * (ridge - 0.45)
    marks = [0, 0.45, 0.9, 1.4, 2.0, 2.8, 3.9, 5.4, 7.2, 9.6, 12.5, tall]
    rows = [int(np.argmin(np.abs(z[:, 0] - m))) for m in marks]
    n = a.shape[1]
    place.sheet("govde", x + bend + full * np.cos(a), y + full * np.sin(a), base + z, skin, rows, 21, (round(n * 0.18), round(n * 0.82)),
                en=a * r, boy=z, ton=0.62 + 0.5 * noise(np.cos(a) * 1.5, np.sin(a) * 1.5, z * 0.4, seed), kenar=np.clip((ridge - 0.52) * 2.0, -0.9, 0.7), yosun=0.55 * smooth(2.6, 0.2, z) + 0.1)
    for i, (way, size) in enumerate(zip(ways, sizes)):
        if abs((way - middle + math.pi) % (2 * math.pi) - math.pi) > 1.75:
            continue
        reach = r * dice.uniform(2.0, 3.1) * size
        steps = np.array([0.75, 1.25, 1.75, 2.6, 3.4]) / 3.4 * (reach + r)
        turn = way + np.cumsum(dice.normal(0, 0.16, 5))
        px, py = x + steps * np.cos(turn), y + steps * np.sin(turn)
        # Kökler dövüş alanına girmez.
        py = np.maximum(py, 8.7 + 0.15 * np.arange(5)[::-1])
        ground_ = np.array([float(height(u, v)) for u, v in zip(px, py)])
        thick = r * size * np.array([0.40, 0.34, 0.27, 0.19, 0.06])
        lift = np.array([r * 0.80, r * 0.42, 0.16, 0.05, -0.10]) + thick * 0.45
        root(place, skin, np.column_stack([px, py, ground_ + lift]), thick, seed * 7 + i, (12, 9))


def root(place, skin, path, thick, seed, pick=(16, 11), seam=(0, 0.55, -1), moss=0.12, name="kok", twist=1.6, dense=None):
    """Boğumlu kök."""
    path, thick = np.asarray(path, float), np.asarray(thick, float)
    mean = float(thick.mean())
    long = float(np.linalg.norm(np.diff(path, axis=0), axis=1).sum())

    def shape(a, s):
        knot = fractal(np.cos(a + s * twist * 0.4) * 1.3 + 4, np.sin(a + s * twist * 0.4) * 1.3 + 4, s * 0.7 / max(mean, 0.15) * 0.4, seed, 4)
        return 1 + 0.50 * (knot - 0.5) + 0.42 * (_grooves(a + s * twist * 0.25, s, seed, 1.9, 1.0) - 0.45)
    return place.tube(name, path, thick, skin, pick[0], pick[1], seam, dense or (max(60, round(long / 0.022)), 120), shape,
                      ton=lambda a, s, p: 0.60 + 0.5 * noise(p[..., 0] * 1.4, p[..., 1] * 1.4, p[..., 2] * 1.4, seed),
                      kenar=lambda a, s, p: np.clip((_grooves(a + s * twist * 0.25, s, seed, 1.9, 1.0) - 0.50) * 1.8, -0.9, 0.7),
                      yosun=lambda a, s, p: moss - 0.25 + 0.5 * fractal(p[..., 0] * 0.8, p[..., 1] * 0.8, p[..., 2] * 0.8, seed + 2, 3) + 0.15 * smooth(1.2, 0.1, p[..., 2]))


def great_tree(place, skin):
    """Köklerinin üstünde duran ulu ağaç: gövde havada biter, kökleri kemer gibi iner."""
    x, y, foot = TREE
    r, tall, seed = 2.05, 15.0, 33.0
    middle = -math.pi / 2
    a, z = np.meshgrid(middle + np.linspace(-math.pi, math.pi, 381), np.linspace(0, tall, 520))
    ridge = _grooves(a, z / r, seed, 3.2, 0.55)
    swell = 0.62 * np.exp(-z / 1.3) + 0.22 * np.abs(np.sin(a * 3.5 + 0.8)) * np.exp(-z / 2.6)
    body = r * (1 - 0.012 * z) * (1 + swell) * (1 + 0.15 * (fractal(np.cos(a) * 1.4 + 3, np.sin(a) * 1.4 + 3, z * 0.2, seed, 3) - 0.5) * 2) + 0.24 * (ridge - 0.45)
    # Ön yüzün alt kenarı kemer gibi yukarı kıvrılır.
    lip = 0.9 * np.exp(-((a - middle) / 0.55) ** 2) * smooth(1.6, 0, z)
    rows = [int(round(v / tall * 519)) for v in (0, 0.5, 1.1, 1.9, 2.9, 4.2, 6, 8.5, 11.5, tall)]
    n = a.shape[1]
    place.sheet("govde", x + body * np.cos(a), y + body * np.sin(a), foot - 0.9 + z + lip, skin, rows, 25, (round(n * 0.18), round(n * 0.82)), en=a * r, boy=z,
                ton=0.66 + 0.45 * noise(np.cos(a) * 1.5, np.sin(a) * 1.5, z * 0.4, seed), kenar=np.clip((ridge - 0.52) * 2.0, -0.9, 0.7), yosun=0.25, fine=1.1)
    # Kökler: gövdeden çıkıp kemer çizerek yere iner, sonra yerde uzar. (x, y, z, yarıçap)
    paths = (
        ((-1.0, 22.0, 5.9, 0.85), (-1.75, 21.3, 4.7, 0.80), (-2.35, 20.6, 3.1, 0.62), (-2.75, 19.9, 1.35, 0.55), (-3.9, 18.7, 0.42, 0.42), (-5.6, 17.6, 0.22, 0.26), (-7.2, 17.3, -0.1, 0.10)),
        ((1.3, 22.0, 5.9, 0.85), (1.95, 21.2, 4.6, 0.78), (2.40, 20.5, 2.9, 0.62), (2.95, 19.8, 1.25, 0.52), (4.3, 18.9, 0.42, 0.40), (5.9, 18.2, 0.25, 0.25), (7.6, 18.0, -0.1, 0.10)),
        ((-1.9, 23.0, 5.6, 0.90), (-3.3, 22.4, 4.4, 0.75), (-4.5, 21.6, 2.6, 0.58), (-5.6, 20.9, 0.9, 0.48), (-7.6, 20.2, 0.35, 0.32), (-9.6, 20.0, -0.1, 0.12)),
        ((2.2, 23.0, 5.6, 0.90), (3.7, 22.5, 4.3, 0.74), (4.8, 21.9, 2.5, 0.56), (6.2, 21.2, 0.8, 0.46), (8.2, 20.7, 0.3, 0.30), (10.2, 20.2, -0.1, 0.12)),
        ((-2.0, 24.6, 5.2, 0.8), (-3.6, 25.2, 3.4, 0.62), (-5.0, 25.4, 1.2, 0.5), (-6.8, 25.0, 0.1, 0.35)),
        ((2.4, 24.6, 5.2, 0.8), (4.0, 25.4, 3.2, 0.62), (5.2, 25.6, 1.1, 0.5), (7.0, 25.4, 0.1, 0.35)),
        ((0.0, 25.3, 5.0, 0.9), (0.2, 26.2, 3.0, 0.7), (0.4, 26.9, 0.0, 0.6)),
        # Kemerin içinden sarkan ince kökler ve mührü tutan iki pençe.
        ((-0.9, 21.6, 5.3, 0.30), (-1.35, 20.95, 4.25, 0.24), (-1.75, 20.7, 3.2, 0.19), (-1.95, 20.7, 1.9, 0.16), (-1.75, 20.5, 0.75, 0.16), (-1.9, 19.9, 0.2, 0.10)),
        ((1.1, 21.6, 5.3, 0.32), (1.30, 20.95, 4.35, 0.26), (1.78, 20.7, 3.4, 0.20), (2.0, 20.7, 2.1, 0.17), (1.85, 20.5, 0.8, 0.17), (2.2, 19.7, 0.2, 0.10)),
        ((-2.2, 21.4, 4.9, 0.34), (-3.2, 20.7, 3.4, 0.30), (-3.5, 20.2, 1.9, 0.26), (-4.6, 19.4, 0.55, 0.22), (-6.0, 18.9, 0.1, 0.12)),
        ((2.6, 21.5, 4.8, 0.32), (3.3, 20.9, 3.3, 0.30), (3.9, 20.3, 1.7, 0.26), (5.0, 19.8, 0.45, 0.22), (6.4, 19.3, 0.05, 0.12)),
    )
    for i, points in enumerate(paths):
        points = np.array(points)
        big = points[:, 3].max() > 0.5
        # Yerde uzayan uçlar toprağın üstüne oturur.
        flat = points[:, 2] < 0.6
        points[flat, 2] += [float(height(u, v)) for u, v in points[flat, :2]]
        root(place, skin, points[:, :3], points[:, 3], 50.0 + i, (17 if big else 13, 11 if big else 8), seam=(0.0, 1.0, -0.35), moss=0.10, twist=1.0 + 0.4 * (i % 3))


def seal(place, rock):
    """Ayakta duran yuvarlak mühür: ortasında arma, çevresinde ağacın yıl halkaları gibi oyuklar."""
    x, y, z = SEAL
    rho, a = np.meshgrid(np.concatenate([[1.0, 1.0], np.linspace(1.0, 0.0, 300)]), np.linspace(-math.pi, math.pi, 721), indexing="ij")
    side = np.zeros_like(rho)
    side[0] = 1
    u, v = rho * np.cos(a), rho * np.sin(a)
    wave = 0.030 * (fractal(np.cos(a) * 1.6 + 4, np.sin(a) * 1.6 + 4, rho * 1.5, 6.0, 3) - 0.5) * 2
    rings = np.abs(((rho + wave) / 0.062) % 1 - 0.5) * 2
    band = (rho > 0.60) & (rho < 0.90)
    shard, rim = temple.emblem(u / 0.52, v / 0.52)
    line = lambda d, w: smooth(w, w * 0.4, np.abs(d))
    cut = np.maximum.reduce([smooth(0.30, 0.08, rings) * band, line(rim * 0.52, 0.020), line(rho - 0.575, 0.012), line(rho - 0.925, 0.012)])
    chip = smooth(0.60, 0.74, fractal(u * 3.2, v * 3.2, 0, 17.0)) * smooth(0.70, 1.0, rho)
    relief = 0.05 * (rho > 0.92) - 0.060 * cut + 0.03 * shard - 0.10 * chip + 0.02 * (fractal(u * 7, v * 7, 0, 3.0) - 0.5)
    size = SEAL_SIZE * (1 - 0.03 * chip)
    light = cut * smooth(0.18, 0.45, fractal(u * 2.2, v * 2.2, 1.0, 8.0)) * (1 - chip) * (1.0 - 0.35 * band)
    rows = np.searchsorted(-rho[:, 0], (-1.0, -0.92, -0.60, -0.3, 0)).tolist()
    place.sheet("muhur", x + size * u, y - relief + side * 0.55 * (rho == 1), z + size * v, rock, [0, 1, *rows[1:4], len(rho) - 1], 37, None, 1.0, 2.0, False,
                kenar=np.clip(temple.wear(-relief, 0.02), -1, 1), ton=0.95, yosun=0.35 * smooth(0.2, -0.9, v) + 0.25 * chip, isik=light * 1.5)


def standing(place, rock, x, y, wide, tall, lean, seed, kind):
    """Oymalı dikili taş. `kind`: 0 kafes ve halka, 1 dalga."""
    base = float(height(x, y)) - 0.3
    tall = tall + 0.3
    deep = 0.42
    corner = np.array([(-wide / 2, deep), (-wide / 2, 0), (wide / 2, 0), (wide / 2, deep)])
    lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(corner, axis=0), axis=1))])
    at = np.linspace(0, lengths[-1], 260)
    across, back = np.interp(at, lengths, corner[:, 0]), np.interp(at, lengths, corner[:, 1])
    front = (at > lengths[1]) & (at < lengths[2])
    t = np.linspace(0, 1, 330)
    cap = 16
    e = across / (wide / 2)
    top = tall * (1 - 0.13 * np.abs(e) ** 2.4) - 0.55 * smooth(0.45, 0.85, fractal(across * 1.6 + seed, seed, 0, 3.0, 3)) * (0.3 + 0.7 * np.abs(e))
    z = np.concatenate([t[:, None] * top, np.repeat(top[None], cap, 0)])
    b = np.concatenate([np.repeat(back[None], len(t), 0), np.maximum(back[None], np.linspace(0, deep, cap)[:, None])])
    s = np.repeat(across[None], len(z), 0)
    e = np.repeat(e[None], len(z), 0)
    face = np.repeat(front[None], len(z), 0) & (np.arange(len(z)) < len(t))[:, None]
    taper = 1 - 0.10 * (z / tall) ** 1.5
    # Oymalar: çerçeve, kafes kuşağı, halkalar.
    line = lambda d, w: smooth(w, w * 0.4, np.abs(d))
    inner = np.abs(s) < wide * 0.36
    high = z / tall
    ring = np.hypot(s, z - tall * 0.70)
    rings = line((ring % 0.085) - 0.0425, 0.013) * (ring < wide * 0.33) * (ring > 0.05)
    star = temple.star_lattice(s + 0.01, z, 0.30 if kind == 0 else 0.22, 0.034)
    lattice = star * inner * (high > 0.16) * (high < 0.47)
    wave_ = line(((z + 0.10 * np.sin(s * 9)) % 0.15) - 0.075, 0.016) * inner * (high > 0.16) * (high < 0.47)
    frame = line(np.abs(s) - wide * 0.41, 0.016) * (high > 0.10) * (high < 0.90) + line(high - 0.515, 0.006) * inner
    cut = np.clip((rings + frame + (wave_ if kind else 0)) * face, 0, 1)
    chip = smooth(0.58, 0.76, fractal(s * 1.7, z * 1.7, seed, 4.0))
    relief = face * (0.035 * lattice * (kind == 0) - 0.035 * cut) - 0.09 * chip * (0.35 + 0.65 * np.abs(e) ** 3) + 0.05 * (fractal(s * 2.1, z * 2.1, b * 2, seed) - 0.5) - 0.05 * np.abs(e) ** 6 * face
    light = cut * smooth(0.36, 0.62, fractal(s * 1.5, z * 1.5, 0, seed + 5)) * (1 - chip) * face
    local = np.stack([s * taper + (~face) * np.sign(s) * -0.02 * chip, b - relief * face, z], -1)
    p = local @ _turned(lean).T + np.array([x, y, base])
    rows = [round(v * (len(t) - 1)) for v in (0, 0.12, 0.3, 0.5, 0.7, 0.85, 1.0)] + [len(z) - 1]
    columns = [int(np.argmin(np.abs(at - v))) for v in (lengths[0], lengths[1], lengths[1] + wide * 0.25, lengths[1] + wide * 0.5, lengths[1] + wide * 0.75, lengths[2], lengths[3])]
    place.sheet("dikilitas", p[..., 0], p[..., 1], p[..., 2], rock, rows, columns, None, 1.0, 1.35,
                kenar=np.clip(temple.wear(-relief, 0.02), -1, 1), ton=0.95 + 0.4 * noise(s * 1.5, z * 1.2, 0, seed), yosun=0.45 * smooth(0.45, 0.0, high) + 0.3 * smooth(0.8, 1.0, high) + 0.2 * chip, isik=light)


def boulder(place, rock, x, y, size, seed, flat=0.7, sink=0.3, base=None, **shades):
    """Yarısı toprağa gömülü, yosunlu kaya. `base`: yerin yüksekliği, verilmezse ormanınki."""
    base = float(height(x, y)) if base is None else base
    def shape(a, t):
        c, d, h = np.cos(a) * np.sin(t * math.pi * 0.62), np.sin(a) * np.sin(t * math.pi * 0.62), np.cos(t * math.pi * 0.62)
        return 0.74 + 0.50 * ridged(c * 1.1 + seed, d * 1.1, h * 1.1, 2.0, 5) + 0.12 * fractal(c * 4, d * 4, h * 4 + seed, 5.0)
    place.lathe("kaya", (x, y, base - sink * size), lambda t: size * np.sin((1 - t) * math.pi * 0.62), lambda t: size * flat * (np.cos((1 - t) * math.pi * 0.62) + 0.35), rock, 8, 13, dense=(90, 170),
                shape=lambda a, t: shape(a, 1 - t), ton=lambda a, t: 0.7 + 0.4 * noise(np.cos(a) * 2, np.sin(a) * 2, t * 3, seed), kenar=lambda a, t: np.clip((shape(a, 1 - t) - 1.05) * 2.5, -0.8, 0.7), isik=0.0, **{"yosun": 0.15, **shades})


def fallen_tree(place, skin):
    """Sağda devrilmiş, içi oyulmuş kütük ve üstündeki mantarlar."""
    path = np.array([(5.35, 10.15, 0.50), (7.6, 10.75, 0.60), (10.4, 11.4, 0.72), (14.5, 12.0, 0.95)])
    path[:, 2] += [float(height(u, v)) * 0.7 for u, v in path[:, :2]]
    thick = np.array([0.52, 0.50, 0.56, 0.62])
    made = root(place, skin, path, thick, 91.0, (15, 13), seam=(0.0, 0.8, -0.75), moss=0.24, name="kutuk", twist=0.25)
    # Kesik ucun içi: ağızdan içeri doğru daralan oyuk.
    rim = made.points[0]
    middle, inward = rim.mean(0), np.array([0.96, 0.26, 0.02])
    t = np.linspace(0, 1, 40)[:, None, None]
    lip = 1 - 0.18 * smooth(0, 0.12, t)
    hole = middle + (rim[None] - middle) * lip * (1 - 0.25 * t) + inward * (1.3 * smooth(0.10, 1, t)) + 0.03 * (fractal(rim[None, :, 0] * 6, rim[None, :, 2] * 6, t[..., 0] * 5, 3.0)[..., None] - 0.5)
    inside = place.sheet("oyuk", hole[..., 0], hole[..., 1], hole[..., 2], rotten(), [0, 5, 39], 13)
    inside.flipped = not inside.flipped  # Oyuğun görünen yanı içidir.
    # Kütüğün ön yüzüne dizilmiş raf mantarları.
    cap = mushroom()
    dice = np.random.default_rng(4)
    points = made.points
    for i in range(11):
        row, turn = int(dice.uniform(0.06, 0.62) * len(points)), int(dice.uniform(0.50, 0.66) * points.shape[1])
        spot, size = points[row, turn], dice.uniform(0.07, 0.15)
        place.lathe("mantar", spot + [0, 0.02, 0], lambda t: size * np.sqrt(np.clip(1 - t ** 2, 0, 1)), lambda t: size * 0.42 * t - 0.01, cap, [0, 9, 19], 9, lean=(dice.uniform(0.1, 0.35), dice.uniform(-0.2, 0.2), 0), dense=(20, 61),
                    shape=lambda a, t: 1 + 0.10 * np.sin(a * 3 + i) + 0.04 * np.sin(a * 7), fine=1.3, halka=lambda a, t: t)


def build(place, root_):
    """Bütün yapıları yere koyar."""
    skin, rock = bark(root_), stone(root_)
    great_tree(place, skin)
    seal(place, rock)
    for i, (x, y, r) in enumerate(TRUNKS):
        trunk(place, skin, x, y, r, 3.0 + i * 5, roots=5 if abs(x) < 12 else 4)
    for i, (x, y, wide, tall, lean) in enumerate(STONES):
        standing(place, rock, x, y, wide, tall, lean, 3.0 + i * 7, i % 2)
    fallen_tree(place, skin)
    # Mührün önündeki yassı basamaklar.
    for i, (y, size, top) in enumerate(((18.5, 2.35, 0.20), (19.5, 2.15, 0.42), (20.6, 2.2, 0.66))):
        prism(place, "basamak", (0.05 * (-1) ** i, y, -0.25), size, [(0, 1.0), (top + 0.19, 1.0), (top + 0.25, 0.97), (top + 0.255, 0.0)], 9, (0.02, 0.015 * (-1) ** i, 0.2 * i), rock, 61 + i, (14, 18), 0.018, closed=True, ton=0.9, yosun=0.12, isik=0.0)
    for i, (x, y, size, flat) in enumerate(((-6.4, 10.6, 0.62, 0.7), (-10.8, 11.2, 0.95, 0.65), (4.1, 14.6, 0.48, 0.7), (-5.9, 15.2, 0.75, 0.75), (7.0, 16.2, 0.85, 0.7), (12.9, 15.4, 1.0, 0.7), (-3.9, 10.9, 0.30, 0.7), (-11.9, 14.6, 1.1, 0.8), (3.9, 11.4, 0.26, 0.8), (-2.55, 18.2, 0.42, 0.7), (2.9, 18.5, 0.46, 0.7))):
        boulder(place, rock, x, y, size, 5.0 + i * 3.3, flat)


# --- Bitkiler ---

def foliage():
    """Saydam levhalara girecek bitkiler: (ad, uzaklık, öbek, asıldığı yan). Yan 1 ise üstten sarkar, 0 ise yerden çıkar."""
    leaf, twig = plants.leaf_material(), plants.stem_material()
    foot = lambda x, y: (x, y, float(height(x, y)) - 0.03)
    layers = []

    def layer(name, away, hung):
        bunch = plants.Bunch()
        layers.append((name, away, bunch, hung))
        return bunch

    # Üst köşelerden sarkan yakın dallar.
    b = layer("dal-sol", 10.2, 1)
    for i, (x, z, way, long) in enumerate(((-9.2, 5.9, (1, -0.05, -0.10), 3.6), (-8.6, 5.2, (1, 0.1, -0.22), 2.6), (-6.6, 6.2, (1, 0, -0.12), 2.9))):
        plants.bough(b, (x, 10.2 + 0.2 * i, z), way, long, 100 + i, 0.125, (0.20, 0.70))
    b = layer("dal-sag", 10.6, 1)
    for i, (x, z, way, long) in enumerate(((9.6, 6.0, (-1, 0, -0.10), 3.7), (9.4, 5.1, (-1, 0.1, -0.20), 2.5), (7.2, 6.4, (-1, 0, -0.15), 2.6))):
        plants.bough(b, (x, 10.6 + 0.2 * i, z), way, long, 120 + i, 0.125, (0.35, 0.86))
    b = layer("dal-orta-sol", 15.0, 1)
    for i, (x, z, way, long) in enumerate(((-9.0, 6.6, (1, 0, 0.05), 4.6), (-8.4, 5.4, (1, 0, -0.08), 3.2), (-9.4, 7.8, (1, 0.1, 0.0), 5.2), (-9.4, 6.4, (-1, 0, 0.02), 4.0))):
        plants.bough(b, (x, 15.0 + 0.2 * i, z), way, long, 140 + i, 0.15, (0.45, 0.88), 0.06)
    b = layer("dal-orta-sag", 16.2, 1)
    for i, (x, z, way, long) in enumerate(((10.6, 7.0, (-1, 0, 0.03), 4.8), (10.2, 5.8, (-1, 0, -0.06), 3.4), (11.0, 8.4, (-1, 0.1, 0.0), 5.4), (11.2, 6.6, (1, 0, 0.02), 4.0))):
        plants.bough(b, (x, 16.2 + 0.2 * i, z), way, long, 160 + i, 0.15, (0.15, 0.66), 0.06)
    # Ulu ağacın kendi dalları.
    b = layer("tac", 20.8, 1)
    for i, (x, z, way, long) in enumerate(((-1.6, 8.4, (-1, -0.1, 0.02), 6.0), (1.9, 8.6, (1, -0.1, 0.02), 6.0), (-1.4, 10.2, (-1, 0, 0.15), 7.0), (1.6, 10.4, (1, 0, 0.12), 7.0), (-0.6, 9.4, (-0.5, -0.8, -0.05), 3.6), (0.9, 9.6, (0.5, -0.8, -0.05), 3.6))):
        plants.bough(b, (x, 21.4, z), way, long, 180 + i, 0.19, (0.40, 0.82), 0.12)
    # Kök kemerinden sarkan sarmaşıklar.
    b = layer("sarmasik", 20.2, 1)
    for i, (x, z, long) in enumerate(((-2.25, 4.6, 1.5), (-1.75, 4.95, 0.9), (-1.1, 4.95, 0.7), (0.3, 5.0, 0.8), (1.0, 5.0, 1.1), (1.9, 4.7, 0.8), (2.5, 4.3, 1.7), (-3.0, 4.3, 2.0), (3.2, 4.0, 1.2), (-0.5, 5.1, 0.6))):
        plants.vine(b, (x, 20.2, z), long, 200 + i, 0.10)
    # Yerdekiler, arkadan öne.
    b = layer("cali-arka", 18.6, 0)
    for i, (x, y) in enumerate(((-6.2, 18.8), (-8.8, 19.2), (-11.0, 18.0), (6.6, 19.0), (9.0, 18.6), (12.4, 18.4), (4.6, 20.0), (-4.9, 20.2))):
        plants.clump(b, np.add(foot(x, y), (0, 0, 0.45)), (0.95, 0.7, 0.62), 420, 220 + i, 0.12, (0.30, 0.95), plants.OVAL * [1, 1.4])
    b = layer("egrelti-arka", 14.2, 0)
    for i, (x, y, size) in enumerate(((-6.9, 14.0, 0.85), (-5.0, 14.4, 0.6), (5.6, 14.3, 0.75), (8.3, 13.9, 0.9), (-10.8, 13.8, 0.95), (12.3, 14.2, 0.95), (3.3, 14.4, 0.5), (-3.7, 14.8, 0.5), (-14.0, 14.0, 1.0), (15.0, 14.0, 1.0))):
        plants.fern(b, foot(x, y), size, 240 + i, (0.70, 0.95))
    b = layer("ot", 12.4, 0)
    for i, (x, y) in enumerate(((-5.8, 12.0), (-4.2, 12.1), (4.0, 12.6), (5.6, 12.5), (-7.4, 12.2), (-9.8, 12.0), (3.1, 12.8), (-3.0, 12.6))):
        plants.grass(b, foot(x, y), 0.55, 170, 0.34, 260 + i)
        if i % 2 == 0:
            plants.fern(b, foot(x + 0.5, y + 0.2), 0.55, 270 + i)
    b = layer("on-sol", 9.6, 0)
    for i, (x, y, size) in enumerate(((-7.6, 9.6, 0.80), (-9.6, 9.8, 1.0), (-5.9, 9.8, 0.50), (-11.4, 9.8, 1.0))):
        plants.fern(b, foot(x, y), size, 300 + i, (0.70, 0.94))
        plants.grass(b, foot(x + 0.7, y), 0.42, 130, 0.30, 310 + i)
    b = layer("on-sag", 9.5, 0)
    for i, (x, y, size) in enumerate(((6.4, 9.3, 0.55), (8.7, 9.6, 0.9), (10.8, 9.8, 1.0), (4.7, 9.6, 0.36))):
        plants.fern(b, foot(x, y), size, 320 + i, (0.68, 0.92))
        plants.grass(b, foot(x - 0.6, y), 0.42, 130, 0.30, 330 + i)
    for name, _, bunch, _ in layers:
        bunch.made(name, (leaf, twig))
    shade_screen(leaf, twig)
    return layers


def shade_screen(leaf, twig):
    """Güneşle yer arasında, görüntünün dışında duran yapraklar: ışık yere ve gövdelere parça parça düşer."""
    dice = np.random.default_rng(77)
    way = np.array(BACK_SUN) / np.linalg.norm(BACK_SUN)
    b = plants.Bunch()
    for i in range(46):
        at = np.array([dice.uniform(-15, 15), dice.uniform(1, 24), 0]) + way * dice.uniform(24, 30)
        plants.clump(b, at, dice.uniform(0.9, 2.3) * np.array([1.2, 1.2, 0.6]), 420, 400 + i, 0.30, (0.4, 0.8))
    made = b.made("golgelik", (leaf, twig))
    made.visible_camera = made.visible_glossy = made.visible_diffuse = False


# Oyunun dövüşçülere vuracağı ışık: gün önden ve soldan. `gain` çevreden gelen yumuşak ışığı artırır.
_length = math.sqrt(sum(v * v for v in FRONT_SUN))
# Süzülen ışık demetleri, oyunun yönleriyle: üst ve alt ucun x ve yüksekliği, z, iki uçtaki en, güç.
BEAMS = [[-8.5, 9.5, -2.6, 0.1, -13.5, 0.7, 2.0, 0.24], [-5.6, 10.0, 0.6, 0.1, -15.2, 0.5, 1.5, 0.22], [-12.5, 9.5, -7.0, 0.2, -11.0, 0.8, 1.9, 0.22], [-1.0, 11.0, 5.2, 0.2, -13.0, 0.6, 1.8, 0.17], [3.2, 11.0, 9.0, 0.3, -11.5, 0.7, 2.0, 0.2], [-9.5, 9.0, -4.0, 0.1, -6.2, 0.35, 1.1, 0.1]]
GAME = {"nature": "forest", "beams": BEAMS, "wall": 62, "sun": [round(FRONT_SUN[0] / _length, 3), round(FRONT_SUN[2] / _length, 3), round(-FRONT_SUN[1] / _length, 3)], "sunColor": [1.0, 0.87, 0.68], "sunPower": 5.0, "shadow": 0.5, "gain": 1.5}
