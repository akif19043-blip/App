"""Puts the words on the cover. python3 words.py cover_blank.png out.png "SEN|UYURKEN"
The words are always the same size, colour and place, so every language only changes the text."""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FONT = "/usr/share/fonts/opentype/inter/InterDisplay-Black.otf"
YELLOW, WHITE, INK = "#ffd23f", "#ffffff", "#22103a"


def word(im, text, at, size, color, tilt, anchor="ls", maxw=None):
    """Slightly turned word with a thick dark edge and a soft drop."""
    f = ImageFont.truetype(FONT, size)
    while maxw and f.getlength(text) > maxw: size -= 2; f = ImageFont.truetype(FONT, size)
    a = Image.new("RGBA", im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(a); e = max(4, size // 9)
    d.text((at[0] + e // 2, at[1] + e * .9), text, font=f, fill=INK, stroke_width=e, stroke_fill=INK, anchor=anchor)
    d.text(at, text, font=f, fill=color, stroke_width=e, stroke_fill=INK, anchor=anchor)
    im.alpha_composite(a.rotate(tilt, Image.BICUBIC, center=at))


def cover(src, out, lines):
    im = Image.open(src).convert("RGBA").resize((1280, 720), Image.LANCZOS)
    for k, t in enumerate(lines): word(im, t, (44, (142, 262)[k]), 124, (WHITE, YELLOW)[k], 3, maxw=(470, 490)[k])
    for t, at, s in (("Z", (905, 212), 66), ("Z", (966, 160), 50), ("z", (1012, 122), 38)): word(im, t, at, s, WHITE, -10)
    im.convert("RGB").save(out, optimize=True)


if __name__ == "__main__": cover(sys.argv[1], sys.argv[2], sys.argv[3].split("|"))
