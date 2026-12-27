"""Gerçek 3D dövüş yerlerini kurar, ışıklarını dokulara işler ve oyunun dosyalarını yazar.

    python arena/bake.py <yüzey taramaları> <çalışma klasörü> <gol|orman|sahil|avlu|gece> <bölüm> [ölçek] [örnek]

Bölümler ayrı ayrı çalışır; uzun sürenler yan yana koşabilir:
  gok     gök ve uzak dağlar (resim)
  zemin   zeminin dokusu
  yapi    yapıların dokusu
  yaprak  varsa bitkiler: saydam levhaların resmi
  isik    dövüşçüleri aydınlatan ışık küresi ve seçim ekranındaki küçük resim
  oyun    öbürleri bitince: pus, renk ve `public/arenas/` dosyaları (`<çalışma klasörü>/oyun` içine)
          sonuna yüzey adları yazılırsa (yapi 1 32 basamak,sutun) yalnızca onlar yeniden işlenir
  bak     dokusuz hızlı deneme çekimi: ... bak 1 12 "x,z" ["x,z" ...] (oyundaki kameranın yeri)

Yerin kendisi `arena/<ad>.py` içindedir: yüzeyler, malzemeler, ışıklar, pus.
"""
import importlib
import json
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image

import build
import render
import solid

# Gök resminin açıları; yüksekteki bir yer `UP` ve `DOWN` ile aşağıyı daha çok gösterebilir (toplamları hep 54).
SIDE, UP, DOWN = 72, 48, 6
SKY = (2880, 1080)
STONES, GROUND = (3072, 2048), (2048, 2048)
# Bitki levhaları: resmin eni ve en çok boyu; bakış ekseninde bir metre ötedeki bir metre kaç piksel.
LEAVES, LEAF_PIXELS = (2048, 1536), 1250


def camera(at=(0, 0, 1.6), wide=None):
    data = render.camera_at(at)
    if wide:
        data.type, data.panorama_type = "PANO", "EQUIRECTANGULAR"
        side, up, down = wide
        data.longitude_min, data.longitude_max = -math.radians(side), math.radians(side)
        data.latitude_min, data.latitude_max = -math.radians(down), math.radians(up)
    return data


def kept(path, make):
    """Uzun hesabı saklar. Yan yana çalışan bölümler yarım dosya okumasın diye tek hamlede yerine koyar."""
    if not os.path.exists(path):
        part = f"{path}.{os.getpid()}.npy"
        np.save(part, make())
        os.replace(part, path)
    return np.load(path)


def furnish(place, root, scale, work, only=()):
    """Zemini ve yapıları sahneye koyar; doku yerleri hazırdır."""
    size = tuple(round(v * scale) for v in GROUND)
    masks = kept(os.path.join(work, f"paylar_{size[0]}.npy"), lambda: place.ground_masks(*size))
    floor = solid.Place()
    place.ground(floor, place.floor(root, masks))
    floor.build()
    floor.sheets[0].spot = (0, 0, *size)
    solid.write_uv(floor, *size)
    built = solid.Place()
    place.build(built, root)
    built.build()
    big = tuple(round(v * scale) for v in STONES)
    # Diziliş saklanır: küçük bir düzeltmeden sonra yalnızca değişen yüzey yeniden işlenebilsin.
    spots = kept(os.path.join(work, f"dizilis_{big[0]}_{len(built.sheets)}.npy"), lambda: solid.pack(built.sheets, *big))
    for sheet, spot in zip(built.sheets, spots):
        sheet.spot = tuple(int(v) for v in spot)
    solid.write_uv(built, *big, only)
    layers = place.foliage() if hasattr(place, "foliage") else []
    return floor, built, masks, layers


def baked(made, size, samples, path, glossy, only=()):
    """Işığı dokuya işler: düz ışık değerleri (boy, en, 3), alttan yukarı. `only` verilirse öbür yüzeyler eski kalır."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces, scene.cycles.sample_clamp_indirect = samples, False, 4, 3
    image = bpy.data.images.new("islenen", *size, float_buffer=True, is_data=True)
    for slot in made.object.material_slots:
        nodes = slot.material.node_tree.nodes
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        nodes.active = node
    bpy.context.view_layer.objects.active = made.object
    made.object.select_set(True)
    settings = scene.render.bake
    settings.view_from, settings.margin, settings.margin_type, settings.use_clear = "ACTIVE_CAMERA", 4, "EXTEND", True
    settings.use_pass_glossy = glossy
    bpy.ops.object.bake(type="COMBINED")
    data = np.empty(size[0] * size[1] * 4, np.float32)
    image.pixels.foreach_get(data)
    data = data.reshape(size[1], size[0], 4)[..., :3]
    if only:
        fresh, data = data, np.load(path).astype(np.float32)
        for sheet in made.sheets:
            if sheet.name in only:
                x, y, a, b = sheet.spot
                data[y - 2:y + b + 2, x - 2:x + a + 2] = fresh[y - 2:y + b + 2, x - 2:x + a + 2]
    np.save(path, data.astype(np.float16))


def cleaned(rgb):
    """Az örnekle işlenen dokunun kumunu Blender'ın temizleyicisiyle alır."""
    scene, (h, w) = bpy.context.scene, rgb.shape[:2]
    image = bpy.data.images.new("kumlu", w, h, float_buffer=True, is_data=True)
    data = np.ones((h, w, 4), np.float32)
    data[..., :3] = rgb
    image.pixels.foreach_set(data.ravel())
    image.pack()
    tree = bpy.data.node_groups.new("temiz", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    source, clean, out = tree.nodes.new("CompositorNodeImage"), tree.nodes.new("CompositorNodeDenoise"), tree.nodes.new("NodeGroupOutput")
    source.image = image
    tree.links.new(source.outputs["Image"], clean.inputs["Image"])
    tree.links.new(clean.outputs[0], out.inputs[0])
    scene.compositing_node_group, scene.render.compositor_device = tree, "CPU"
    render.shoot(os.path.join(bpy.app.tempdir, "temiz.exr"), (w, h), 1)
    scene.compositing_node_group = None
    return render.pixels(os.path.join(bpy.app.tempdir, "temiz.exr"))[::-1, :, :3]


def picture(place, root, work, scale, samples):
    place.far(root)
    if place.PLAIN:
        wide = solid.Paint("ova")
        wide.set(Base_Color=place.PLAIN, Roughness=0.8)
        bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, -0.02))
        bpy.context.object.data.materials.append(wide.material)
    up, down = getattr(place, "UP", UP), getattr(place, "DOWN", DOWN)
    camera(wide=(SIDE, up, down))
    size = tuple(round(v * scale) for v in SKY)
    path = os.path.join(work, "gok.exr")
    render.shoot(path, size, samples)
    rgb = render.pixels(path)[..., :3]
    away = render.distances(os.path.join(work, "uzak.exr"), size, False)
    tilt = np.radians(up - (np.arange(size[1]) + 0.5) * (up + down) / size[1])[:, None]
    # Göğün kendi pusu vardır; yalnızca dağlar ve ova puslanır.
    turn = ((np.arange(size[0]) + 0.5) / size[0] * 2 - 1) * SIDE
    land = place.haze(rgb, away, solid.EYE[2] + away * np.sin(tilt), turn)
    np.save(os.path.join(work, "gok.npy"), np.where((away > 3e3)[..., None], rgb, land).astype(np.float16))


def cards(place, layers, work, scale, samples):
    """Her bitki katmanını kameranın yerinden saydam çeker, dolu yerlerini tek resme dizer.

    Levha, bakış yönüne dik durur; kamera yerindeyken görüntü gerçek bitkinin aynısıdır. Yerin `DETAIL` sözlüğü bir katmanı daha net çektirir.
    """
    side, up, down = 1.25, 0.78, -0.24
    data = camera()
    data.type, data.sensor_fit, data.angle_x, data.shift_y = "PERSP", "HORIZONTAL", 2 * math.atan(side), (up + down) / 2 / (2 * side)
    for thing in bpy.data.objects:
        thing.visible_camera = False
    scene, pieces = bpy.context.scene, []
    scene.render.use_border = scene.render.use_crop_to_border = True
    for name, away, bunch, hung in layers:
        per = LEAF_PIXELS * scale * getattr(place, "DETAIL", {}).get(name, 1)
        size = (round(2 * side * per), round((up - down) * per))
        across, high = (bunch.points[:, 0] / bunch.points[:, 1], (bunch.points[:, 2] - solid.EYE[2]) / bunch.points[:, 1])
        left, right = max(0, math.floor((across.min() + side) * per) - 4), min(size[0], math.ceil((across.max() + side) * per) + 4)
        low, top = max(0, math.floor((high.min() - down) * per) - 4), min(size[1], math.ceil((high.max() - down) * per) + 4)
        scene.render.border_min_x, scene.render.border_max_x = left / size[0], right / size[0]
        scene.render.border_min_y, scene.render.border_max_y = low / size[1], top / size[1]
        bunch.object.visible_camera = True
        path = os.path.join(work, f"levha_{name}.exr")
        render.shoot(path, size, samples, True)
        bunch.object.visible_camera = False
        seen = render.pixels(path)
        alpha = np.clip(seen[..., 3], 0, 1)
        tilt = down + (low + seen.shape[0] - np.arange(seen.shape[0]) - 0.5)[:, None] / per
        turn = np.degrees(np.arctan((left + np.arange(seen.shape[1]) + 0.5) / per - side))
        rgb = place.haze(spread(seen[..., :3], alpha), np.full(alpha.shape, away), np.broadcast_to(solid.EYE[2] + away * tilt, alpha.shape), turn)
        whole = np.dstack([render.developed(rgb), np.round(alpha * 255).astype(np.uint8)])
        # Boş sütunlardan bölünür: soldaki ve sağdaki öbek ayrı levha olur.
        full = np.convolve((alpha > 0.05).any(0), np.ones(9), "same") > 0
        edges = np.flatnonzero(np.diff(np.concatenate([[0], full, [0]])))
        for a, b in zip(edges[::2], edges[1::2]):
            rows = np.flatnonzero((alpha[:, a:b] > 0.05).any(1))
            if len(rows) < 6 or b - a < 6:
                continue
            c, d = rows[0], rows[-1] + 1
            y = low + seen.shape[0]
            pieces.append((whole[c:d, a:b], {
                "far": away, "left": (left + a) / per - side, "right": (left + b) / per - side,
                "top": down + (y - c) / per, "bottom": down + (y - d) / per, "hung": hung,
            }))
    scene.render.use_border = scene.render.use_crop_to_border = False
    wide, tall = (round(v * scale) for v in LEAVES)
    shrink = 1.0
    while not (spots := solid._shelves([(math.ceil(p.shape[1] * shrink), math.ceil(p.shape[0] * shrink)) for p, _ in pieces], wide, tall, 8)):
        shrink *= 0.97
    print("levha", len(pieces), "küçültme", round(shrink, 2))
    atlas = np.zeros((tall, wide, 4), np.uint8)
    for (piece, card), (x, y, w, h) in zip(pieces, spots):
        # Renk ve saydamlık ayrı küçülür; saydam yerlerin rengi zaten komşusunundur.
        part = np.dstack([np.asarray(Image.fromarray(piece[..., :3]).resize((w, h), Image.LANCZOS)), np.asarray(Image.fromarray(piece[..., 3]).resize((w, h), Image.LANCZOS))])
        atlas[tall - y - h:tall - y, x:x + w] = part
        card["uv"] = [x / wide, y / tall, (x + w) / wide, (y + h) / tall]
    Image.fromarray(atlas, "RGBA").save(os.path.join(work, "yaprak.png"))
    with open(os.path.join(work, "yaprak.json"), "w") as f:
        json.dump([{k: [round(n, 5) for n in v] if isinstance(v, list) else round(v, 5) for k, v in card.items()} for _, card in pieces], f)


def spread(rgb, alpha):
    """Saydam yerler en yakın yaprağın rengini alır; kenarlarda koyu çizgi kalmaz."""
    levels = [(rgb, alpha[..., None])]
    while min(levels[-1][0].shape[:2]) > 2:
        c, a = levels[-1]
        c, a = (np.pad(v, ((0, v.shape[0] % 2), (0, v.shape[1] % 2), (0, 0)), "edge") for v in (c, a))
        levels.append(tuple((v[::2, ::2] + v[1::2, ::2] + v[::2, 1::2] + v[1::2, 1::2]) / 4 for v in (c, a)))
    out = levels[-1][0] / np.maximum(levels[-1][1], 1e-4)
    for c, a in levels[-2::-1]:
        out = np.repeat(np.repeat(out, 2, 0), 2, 1)[:c.shape[0], :c.shape[1]]
        out = c + out * (1 - a)
    return out


def probe(place, work, samples):
    """Küçük resim ve ışık küresi; ışığı oyunun okuyacağı düzende."""
    data = camera()
    data.type, data.sensor_fit, data.angle = "PERSP", "HORIZONTAL", math.radians(62)
    bpy.context.scene.camera.rotation_euler = (math.radians(94), 0, 0)
    path = os.path.join(work, "kucuk.exr")
    render.shoot(path, (640, 360), samples)
    rgb = render.pixels(path)[..., :3]
    away = render.distances(os.path.join(work, "uzak2.exr"), (640, 360), False)
    np.save(os.path.join(work, "kucuk.npy"), np.where((away > 3e3)[..., None], rgb, place.haze(rgb, away, np.full(away.shape, 1.6), np.linspace(-31, 31, 640))).astype(np.float16))
    render.show_lights()
    camera((0, solid.FIGHT_Y, 1.3), (180, 90, 90))
    render.shoot(os.path.join(work, "isik.exr"), (512, 256), samples)


def finish(place, name, root, work, scale):
    """Pus, film eğrisi, sıkıştırma ve oyunun modeli."""
    out = os.path.join(work, "oyun")
    os.makedirs(out, exist_ok=True)
    floor, built, masks, layers = furnish(place, root, scale, work)
    load = lambda key: np.load(os.path.join(work, f"{key}.npy")).astype(np.float32)
    # Film eğrisi `shoot` ayarlarıyla gelir.
    scene = bpy.context.scene
    scene.view_settings.view_transform, scene.view_settings.look = "AgX", "AgX - Medium High Contrast"

    def shown(rgb, made, size):
        at = solid.texel_points(made, *size)
        if made is built:
            rgb = solid.unburied(rgb, made, at, place.height)
        away = np.nan_to_num(np.linalg.norm(at - solid.EYE, axis=-1))
        turn = np.degrees(np.arctan2(at[..., 0], at[..., 1]))
        return render.developed(place.haze(rgb, away, np.nan_to_num(at[..., 2]), np.nan_to_num(turn))[::-1])

    def softened(key):
        """Temizleyici, kum tanesi gibi ince dokuyu da siler; `GRAIN` kadarı geri konur."""
        rgb, share = load(key), getattr(place, "GRAIN", 0)
        return cleaned(rgb) * (1 - share) + rgb * share

    ground_size, stone_size = (tuple(round(v * scale) for v in size) for size in (GROUND, STONES))
    # Zeminin saydamlığı yansımadır: altından aynalanmış yapılar görünür.
    base = shown(softened("zemin"), floor, ground_size)
    clear = np.round(255 * (1 - 0.8 * masks[::-1, :, 3])).astype(np.uint8)
    Image.fromarray(np.dstack([base, clear])).save(os.path.join(out, f"{name}-zemin.webp"), quality=84, alpha_quality=70, method=6)
    Image.fromarray(shown(softened("yapi"), built, stone_size)).save(os.path.join(out, f"{name}-yapi.webp"), quality=84, method=6)
    Image.fromarray(render.developed(render.bloom(load("gok"), 0.06))).save(os.path.join(out, f"{name}.webp"), quality=84, method=6)
    Image.fromarray(render.developed(render.bloom(load("kucuk"), 0.10))).resize(build.THUMB, Image.LANCZOS).save(os.path.join(out, f"{name}-kucuk.webp"), quality=78, method=6)
    meshes = {"zemin": solid.game_mesh(floor, *ground_size), "yapi": solid.game_mesh(built, *stone_size)}
    solid.write_glb(os.path.join(out, f"{name}.glb"), meshes)

    probe_light = build.load_hdr(os.path.join(work, "isik.exr"))
    h, w = probe_light.shape[:2]
    small = probe_light.reshape(build.ENV[1], h // build.ENV[1], build.ENV[0], w // build.ENV[0], 3).mean(axis=(1, 3))
    given = dict(place.GAME)
    if layers:
        Image.open(os.path.join(work, "yaprak.png")).save(os.path.join(out, f"{name}-yaprak.webp"), quality=82, alpha_quality=85, method=6, exact=True)
        with open(os.path.join(work, "yaprak.json")) as f:
            given["leaves"] = json.load(f)
    small = np.roll(small * given.pop("gain"), -build.ENV[0] // 4, axis=1)[::-1]
    with open(os.path.join(out, f"{name}.json"), "w") as f:
        json.dump({"side": SIDE, "up": getattr(place, "UP", UP), "down": getattr(place, "DOWN", DOWN), "solid": True, **given, "envSize": build.ENV, "env": build.rgbe(small)}, f, indent=2)
        f.write("\n")
    print("üçgen", {k: len(m[3]) for k, m in meshes.items()}, "ışık", round(float(small.mean()), 3))
    for file in sorted(os.listdir(out)):
        print(file, os.path.getsize(os.path.join(out, file)) // 1024, "KB")


def main():
    root, work, name, part = sys.argv[1:5]
    scale = float(sys.argv[5]) if len(sys.argv) > 5 else 1
    samples = int(sys.argv[6]) if len(sys.argv) > 6 else 64
    os.makedirs(work, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    place = importlib.import_module(name)
    if part == "oyun":
        finish(place, name, root, work, scale)
        return
    place.world(lambda wide, make: kept(os.path.join(work, f"{name}_gok_{wide}.npy"), make), 4096 if part == "gok" else 2048)
    place.lights()
    if part == "gok":
        picture(place, root, work, scale, samples)
        return
    if part in ("isik", "bak"):
        place.far(root)
        # Uzaktakiler zemin ve yapılar işlenirken yoktur; burada da gölge düşürmesinler ki ışık aynı olsun.
        for thing in bpy.data.objects:
            thing.visible_shadow = False
    only = tuple(sys.argv[7].split(",")) if part == "yapi" and len(sys.argv) > 7 else ()
    floor, built, _, layers = furnish(place, root, 0.5 if part in ("isik", "bak") else scale, work, only)
    if part == "isik":
        probe(place, work, samples)
    elif part == "yaprak":
        cards(place, layers, work, scale, samples)
    elif part == "bak":
        for i, (x, z) in enumerate(tuple(map(float, c.split(","))) for c in sys.argv[7:] or ["0,5"]):
            data = camera((x, solid.FIGHT_Y - z, 1.6))
            data.type, data.sensor_fit, data.angle = "PERSP", "VERTICAL", math.radians(35)
            bpy.context.scene.camera.rotation_euler = (math.pi / 2 - math.atan2(0.35, z), 0, 0)
            size, path = (round(740 * scale), round(360 * scale)), os.path.join(work, f"bak_{i}")
            render.shoot(path + ".exr", size, samples)
            rgb = render.pixels(path + ".exr")[..., :3]
            away = render.distances(path + "_uzak.exr", size, False)
            tilt = math.radians(17.5) * (1 - 2 * (np.arange(size[1]) + 0.5) / size[1])[:, None] - math.atan2(0.35, z)
            rgb = np.where((away > 3e3)[..., None], rgb, place.haze(rgb, away, 1.6 + away * np.sin(tilt)))
            Image.fromarray(render.developed(render.bloom(rgb, 0.08))).save(path + ".png")
    else:
        camera()
        made, size = (floor, GROUND) if part == "zemin" else (built, STONES)
        baked(made, tuple(round(v * scale) for v in size), samples, os.path.join(work, f"{part}.npy"), part == "yapi", only)


if __name__ == "__main__":
    main()
