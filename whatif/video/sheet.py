"""One page with every shot, its time and the words over it: python3 sheet.py stills_dir out.jpg. Also writes shots.json."""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); W = json.load(open(HERE + "/words.json")); L = W["lines"]
CUTS = [(0, 0), (0, 4), (1, 0), (1, 4), (2, 0), (3, 0), (4, 0), (4, 3), (5, 0), (5, 4), (6, 0), (6, 2), (7, 0), (7, 3)]          # line, word that starts each shot
flat = [(i, j) for i, l in enumerate(L) for j in range(len(l))]; idx = [flat.index(c) for c in CUTS] + [len(flat)]
word = lambda k: L[flat[k][0]][flat[k][1]]
start = [0.0] + [round(word(k)["start"] - .06, 3) for k in idx[1:-1]] + [round(W["length"] + .55, 3)]
shots = [dict(shot=i + 1, start=start[i], end=start[i + 1], words=" ".join(word(k)["text"] for k in range(idx[i], idx[i + 1]))) for i in range(14)]
json.dump(shots, open(HERE + "/shots.json", "w"), ensure_ascii=False, indent=1)
for s in shots: print(f"{s['shot']:2d} {s['start']:6.2f} {s['end'] - s['start']:5.2f} s  {s['words']}")
w, h, cap, gap = 780, 439, 62, 14; page = Image.new("RGB", (2 * w + 3 * gap, 7 * (h + cap + gap) + gap), "#fff8ea"); d = ImageDraw.Draw(page)
f = lambda n: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", n)
for i, s in enumerate(shots):
    x, y = gap + (i % 2) * (w + gap), gap + (i // 2) * (h + cap + gap)
    page.paste(Image.open(f"{sys.argv[1]}/s{i + 1:02d}.png").convert("RGB").resize((w, h), Image.LANCZOS), (x, y))
    d.rounded_rectangle((x + 10, y + 10, x + 72, y + 60), 12, fill="#ff8a1f"); d.text((x + 41, y + 35), str(i + 1), font=f(30), fill="white", anchor="mm")
    d.text((x + 4, y + h + 10), s["words"], font=f(23), fill="#2a1a3e"); d.text((x + w - 4, y + h + 14), f"{s['start']:.1f} sn", font=f(18), fill="#8a7a9a", anchor="ra")
page.save(sys.argv[2], quality=90)
