"""Dövüş yerlerini 360° görüntülerden hazırlar.

    python arena/build.py <fotoğraf klasörü> <çekim klasörü> <çıktı> [ad...]

`RENDERED` içindekiler fotoğraf değildir; önce `render.py` ile çekilir.

Her yer için üç dosya yazar:
  ad.webp        kameranın gördüğü kesit (gökyüzü, uzak ve zemin birlikte)
  ad-kucuk.webp  seçim ekranındaki küçük resim
  ad-on.webp     varsa önde duran yapılar (saydam)
  ad.json        dövüşçüleri aydınlatan küçük ışık küresi ve güneş
"""
import base64
import json
import os
import sys

import bpy
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

# Görüntünün kesiti: bakış yönünün iki yanı ve yukarısı/aşağısı (derece).
SIDE, UP, DOWN = 72, 48, 68
PIXELS_PER_DEGREE = 22.75
ENV = (128, 64)
LUMA = np.array([0.2126, 0.7152, 0.0722])
THUMB = (320, 180)

# azimuth: fotoğrafta kameranın baktığı yön (0 = görüntünün ortası, sağa artı).
# wall: zeminin bitip arkadaki görüntünün dikildiği uzaklık (metre).
ARENAS = {
    "orman": {"photo": "asset/backstops/autumn_hockey.jpg", "light": "asset/hdris/autumn_hockey_2k.hdr", "azimuth": 0, "wall": 13},
    "sahil": {"photo": "asset/backstops/the_sky_is_on_fire.jpg", "light": "asset/hdris/the_sky_is_on_fire_2k.hdr", "azimuth": -104, "wall": 16},
    "gol": {"photo": "asset/backstops/winter_lake_01.jpg", "light": "asset/hdris/winter_lake_01_2k.hdr", "azimuth": 25, "wall": 40},
    "avlu": {"photo": "asset/backstops/abandoned_tank_farm_02.jpg", "light": "asset/hdris/abandoned_tank_farm_02_2k.hdr", "azimuth": -92, "wall": 20},
}

# Çekim klasöründeki `ad_gorunum.png` ve `ad_isik.exr` kullanılır. Dövüşçülere vuran ana ışık (ateş) burada yazar:
# yönü, rengi ve gücü. `gain` çevreden gelen yumuşak ışığı artırır; karanlıkta dövüşçüler seçilsin.
RENDERED = {
    "gece": {"wall": 17, "sun": (-0.5, 0.6, 0.62), "sunColor": (1.0, 0.66, 0.42), "sunPower": 7.5, "shadow": 0.6, "gain": 11.0},
    "yanardag": {"wall": 40, "lava": True, "sun": (-0.4, 0.75, 0.5), "sunColor": (1.0, 0.64, 0.44), "sunPower": 3.6, "shadow": 0.6, "gain": 2.5},
}


def load_hdr(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    data = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    return data.reshape(h, w, 4)[::-1, :, :3]  # Üst satır gökyüzü.


def linear(srgb):
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


def crop(photo, azimuth):
    w, h = photo.size
    per = w / 360
    middle = w / 2 + azimuth * per
    left, right = round(middle - SIDE * per), round(middle + SIDE * per)
    top, bottom = round((90 - UP) * per), round((90 + DOWN) * per)
    wide = Image.new("RGB", (w * 3, bottom - top))
    band = photo.crop((0, top, w, bottom))
    for i in range(3):
        wide.paste(band, (i * w, 0))
    out = wide.crop((left + w, 0, right + w, bottom - top))
    scale = min(1, PIXELS_PER_DEGREE / per)
    return out.resize((round(2 * SIDE * per * scale), round((UP + DOWN) * per * scale)), Image.LANCZOS)


def thumbnail(shown):
    w, h = shown.size
    per = w / (2 * SIDE)
    width = 62 * per
    top = (UP - 24) * per
    height = width * THUMB[1] / THUMB[0]
    return shown.crop((round((w - width) / 2), round(top), round((w + width) / 2), round(top + height))).resize(THUMB, Image.LANCZOS)


def directions(w, h):
    """Her pikselin yönü: x sağ, y yukarı, -z kameranın baktığı yön."""
    lon = ((np.arange(w) + 0.5) / w - 0.5) * 2 * np.pi
    lat = (0.5 - (np.arange(h) + 0.5) / h) * np.pi
    lon, lat = np.meshgrid(lon, lat)
    return np.stack([np.sin(lon) * np.cos(lat), np.sin(lat), -np.cos(lon) * np.cos(lat)], axis=2), np.cos(lat)


def rgbe(rgb):
    """Parlaklığı 8 bite sığmayan ışığı renk + ortak üs olarak yazar."""
    peak = rgb.max(axis=2)
    exponent = np.where(peak > 1e-9, np.floor(np.log2(np.maximum(peak, 1e-9))) + 1, -128)
    data = np.zeros((*peak.shape, 4), dtype=np.uint8)
    data[..., :3] = np.clip(rgb * (256 / np.exp2(exponent))[..., None], 0, 255)
    data[..., 3] = np.where(peak > 1e-9, exponent + 128, 0)
    return base64.b64encode(data.tobytes()).decode()


def light(hdr, shown, azimuth):
    """Güneşi ışık küresinden ayırır: küre yumuşak ışığı, güneş gölgeyi verir."""
    h, w = hdr.shape[:2]
    hdr = np.roll(hdr, -round(azimuth / 360 * w), axis=1)
    way, area = directions(w, h)
    area = area * (np.pi / h) * (2 * np.pi / w)
    glow = hdr @ LUMA
    limit = max(np.quantile(glow, 0.985), 1e-6) * 1.6
    above = np.maximum(glow - limit, 0) * (way[..., 1] > 0)
    extra = hdr * (above / np.maximum(glow, 1e-9))[..., None]
    total = (extra * area[..., None]).sum((0, 1))
    soft = hdr - extra
    sun = (way * (above * area)[..., None]).sum((0, 1))
    sun /= np.linalg.norm(sun) + 1e-9

    # Fotoğraf ile ışığı aynı parlaklığa getir: karakter yere ait görünsün.
    floor_hdr = np.median(glow[round(h * 0.6):round(h * 0.8), w // 3:w * 2 // 3])
    lum = linear(np.asarray(shown, dtype=np.float32) / 255) @ LUMA
    rows = lum.shape[0]
    at = lambda e: round((UP + e) / (UP + DOWN) * rows)
    floor_photo = np.median(lum[at(18):at(54), lum.shape[1] // 4:lum.shape[1] * 3 // 4])
    k = float(floor_photo / max(floor_hdr, 1e-9))
    kw, kh = w // ENV[0], h // ENV[1]
    small = soft[:kh * ENV[1], :kw * ENV[0]].reshape(ENV[1], kh, ENV[0], kw, 3).mean(axis=(1, 3))
    power = float(total @ LUMA) * k
    sky = float((soft @ LUMA * area * np.maximum(way[..., 1], 0)).sum()) * k
    color = total / max(total.max(), 1e-9)
    if sun[1] < 0.35 or power * sun[1] < 0.15 * sky:
        # Bulutlu veya güneşi ufukta olan yerde gölgeyi gökyüzünün parlak yanı verir.
        side = float(np.clip((soft @ LUMA * way[..., 0] * area).sum() / (soft @ LUMA * area).sum() * 4, -0.6, 0.6))
        sun = np.array([side, 1.0, 0.45]) / np.linalg.norm([side, 1.0, 0.45])
        upper = (soft * (area * np.maximum(way @ sun, 0) ** 4)[..., None]).sum((0, 1))
        color, power = upper / upper.max(), 0.45 * sky
    # three.js'in ışık küresi düzeni: altı ilk satır, ortası +x yönü.
    small = np.roll(small * k, -ENV[0] // 4, axis=1)[::-1]
    return small, {
        "sun": [round(float(v), 3) for v in sun],
        "sunColor": [round(float(v), 3) for v in color],
        "sunPower": round(power, 3),
        "shadow": round(float(min(0.75, 0.15 + power * sun[1] / (power * sun[1] + sky))), 3),
    }


def write(out, name, shown, hdr, azimuth, fixed, front=None):
    shown.save(os.path.join(out, f"{name}.webp"), quality=76, method=6)
    thumbnail(shown).save(os.path.join(out, f"{name}-kucuk.webp"), quality=74, method=6)
    env, info = light(hdr, shown, azimuth)
    fixed = dict(fixed)
    env = env * fixed.pop("gain", 1.0)
    info.update(fixed)
    with open(os.path.join(out, f"{name}.json"), "w") as f:
        json.dump({"side": SIDE, "up": UP, "down": DOWN, **info, "envSize": ENV, "env": rgbe(env)}, f, indent=2)
        f.write("\n")
    # Önde duran yapılar varsa saydam resimleri ayrı dosyadır.
    if front:
        front.save(os.path.join(out, f"{name}-on.webp"), quality=84, method=6)
    print(name, shown.size, os.path.getsize(os.path.join(out, f"{name}.webp")) // 1024, "KB", info, "ortalama ışık", round(float(env.mean()), 3))


def main():
    root, work, out, *names = sys.argv[1:]
    for name in names or [*ARENAS, *RENDERED]:
        if name in RENDERED:
            shown = Image.open(os.path.join(work, f"{name}_gorunum.png")).convert("RGB")
            fixed, front = RENDERED[name], None
            if os.path.exists(os.path.join(work, f"{name}_on.json")):
                with open(os.path.join(work, f"{name}_on.json")) as f:
                    fixed = {**fixed, **json.load(f)}
                front = Image.open(os.path.join(work, f"{name}_on.png"))
            write(out, name, shown, load_hdr(os.path.join(work, f"{name}_isik.exr")), 0, fixed, front)
            continue
        spec = ARENAS[name]
        photo = Image.open(os.path.join(root, spec["photo"])).convert("RGB")
        write(out, name, crop(photo, spec["azimuth"]), load_hdr(os.path.join(root, spec["light"])), spec["azimuth"], {"wall": spec["wall"]})


if __name__ == "__main__":
    main()
