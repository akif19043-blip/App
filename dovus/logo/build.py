"""Oyunun logosunu ve Android simgelerinin kaynağını üretir.

    python logo/build.py <@fontsource/barlow-condensed/files klasörü>

public/logo.svg    menüdeki logo (arma + ad)
logo/icon.svg      uygulama simgesi (yalnızca arma)
android/.../ic_launcher_foreground.xml   telefondaki simge ve açılış resmi

Arma: altı gücün rengini taşıyan altı kıymık, ortada birbirine vuran iki yumruğun
bıraktığı yıldız biçimli boşluk. Harfler Barlow Condensed (OFL) yazı tipinden çizgiye çevrilir.
"""
import math
import os
import re
import sys

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
# Ateş, yıldırım, toprak, rüzgâr, su, buz
COLORS = ["#F2571E", "#FFC928", "#A8703A", "#22B79C", "#2A7BE0", "#CFEBFA"]


def emblem(cx, cy, r):
    """Altıgenin altı kıymığı; her biri dışta geniş, içte sivri ve hafif dönüktür."""
    out = []
    for i, color in enumerate(COLORS):
        def at(radius, degrees):
            a = math.radians(degrees + i * 60 - 90)
            return f"{cx + radius * math.cos(a):.2f} {cy + radius * math.sin(a):.2f}"

        points = [at(r, 3), at(r * 0.9, 30), at(r, 57), at(r * 0.60, 52), at(r * 0.24, 66), at(r * 0.52, 22)]
        out.append(f'<path fill="{color}" d="M{" L".join(points)}Z"/>')
        shade = [at(r, 57), at(r * 0.60, 52), at(r * 0.24, 66), at(r * 0.52, 22), at(r * 0.72, 40)]
        out.append(f'<path fill="#000" fill-opacity=".22" d="M{" L".join(shade)}Z"/>')
    return "".join(out)


def letters(folder, text, size, x, y):
    fonts = [TTFont(os.path.join(folder, f"barlow-condensed-{part}-800-italic.woff2")) for part in ("latin", "latin-ext")]
    out = []
    for char in text:
        font = next(f for f in fonts if ord(char) in f.getBestCmap())
        glyphs, name = font.getGlyphSet(), font.getBestCmap()[ord(char)]
        scale = size / font["head"].unitsPerEm
        pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, y)))
        out.append(pen.getCommands())
        x += glyphs[name].width * scale
    return "".join(out), x


def android_icon():
    """Android'in vektör resmi. Telefon simgeyi daireye kırpar; arma ortadaki güvenli alanda kalır."""
    paths = []
    for path in re.findall(r"<path [^>]*/>", emblem(54, 54, 30)):
        value = dict(re.findall(r'([\w-]+)="([^"]*)"', path))
        alpha = f' android:fillAlpha="{value["fill-opacity"]}"' if "fill-opacity" in value else ""
        color = "#000000" if value["fill"] == "#000" else value["fill"]
        paths.append(f'    <path android:fillColor="{color}"{alpha} android:pathData="{value["d"]}" />')
    return ('<?xml version="1.0" encoding="utf-8"?>\n<!-- logo/build.py üretir. -->\n'
            '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" '
            'android:viewportWidth="108" android:viewportHeight="108">\n' + "\n".join(paths) + "\n</vector>\n")


def main():
    folder = sys.argv[1]
    path, end = letters(folder, "ALTI GÜÇ", 168, 178, 152)
    width = round(end + 14)
    with open(os.path.join(HERE, "../public/logo.svg"), "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 194"><title>Altı Güç</title>{emblem(86, 97, 82)}'
                f'<path fill="#0d0a08" fill-opacity=".55" transform="translate(5 6)" d="{path}"/><path fill="#fff" d="{path}"/></svg>\n')
    with open(os.path.join(HERE, "icon.svg"), "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{emblem(256, 256, 250)}</svg>\n')
    with open(os.path.join(HERE, "../android/app/src/main/res/drawable/ic_launcher_foreground.xml"), "w") as f:
        f.write(android_icon())


if __name__ == "__main__":
    main()
