"""The two look pictures, made from the saved assets: python3 look.py faces|room|cool [draft]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + "/lib")
import toon as T, bpy
import bedroom, zeki as N

draft = "draft" in sys.argv; SP = 8 if draft else 16; OUT = HERE + "/renders/"
POSES = {
    "happy": dict(aim={"upper_arm.L": (1, -.25, .1), "forearm.L": (.5, -.2, 1), "upper_arm.R": (-1, -.25, .1), "forearm.R": (-.5, -.2, 1)}, curl={".L": 0, ".R": 0}),
    "surprised": dict(aim={"upper_arm.L": (1, -.4, -.5), "forearm.L": (.2, -.6, 1), "upper_arm.R": (-1, -.4, -.5), "forearm.R": (-.2, -.6, 1)}, curl={".L": 0, ".R": 0}),
    "scared": dict(aim={"upper_arm.L": (.8, -.8, -.4), "forearm.L": (-.35, -.5, .9), "upper_arm.R": (-.8, -.8, -.4), "forearm.R": (.35, -.5, .9)}, curl={".L": .9, ".R": .9}),
    "proud": dict(aim={"upper_arm.L": (1, .1, -.5), "forearm.L": (-1, -.35, -.75), "upper_arm.R": (-1, .1, -.5), "forearm.R": (1, -.35, -.75)}, curl={".L": .9, ".R": .9}),
    "cool": dict(turn=-12, aim={"upper_arm.R": (-.8, -.7, -.45), "forearm.R": (.55, -.5, .8)}, curl={".R": .8}),
    "sad": dict(aim={"upper_arm.L": (.35, -.1, -1), "forearm.L": (.05, -.15, -1), "upper_arm.R": (-.35, -.1, -1), "forearm.R": (-.05, -.15, -1), "head": (0, -.13, 1)}),
}
if "faces" in sys.argv:
    from PIL import Image, ImageDraw, ImageFont
    w, h = (380, 430) if draft else (760, 860); parts = []
    s = T.new_scene(w, h, SP); T.sun(); rig = N.load(HERE + "/assets/zeki.blend")
    for name, bg in (("happy", "#ffd98a"), ("surprised", "#a9e0ee"), ("scared", "#c9b8ea"), ("proud", "#b5e3b0"), ("cool", "#ffc2b0"), ("sad", "#b9cbe6")):
        T.world(bg); N.pose(rig, **POSES[name]); N.face(rig, name); T.camera((0, -6, 1.42), (0, 0, 1.44), 126); T.render(f"{OUT}part_{name}.png"); parts.append(name)
    s.render.resolution_x = w; s.render.resolution_y = 2 * h
    T.world("#cfe6fa"); N.pose(rig, turn=12); N.face(rig, "neutral"); T.camera((0, -6, 1.08), (0, 0, 1.00), 82); T.render(OUT + "part_body.png")
    sheet = Image.new("RGB", (4 * w, 2 * h)); d = ImageDraw.Draw(sheet)
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", w // 14) if os.path.exists("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf") else ImageFont.load_default(w // 14)
    def put(n, x, y, label):
        sheet.paste(Image.open(f"{OUT}part_{n}.png").convert("RGB"), (x, y)); d.text((x + w // 22, y + w // 26), label, font=font, fill="#221a2e")
    put("body", 0, 0, "Zeki")
    for i, (n, l) in enumerate((("happy", "Mutlu"), ("surprised", "Şaşkın"), ("cool", "Havalı"), ("scared", "Korkmuş"), ("proud", "Gururlu"), ("sad", "Üzgün"))): put(n, w * (1 + i % 3), h * (i // 3), l)
    sheet.save(OUT + "zeki_faces.png")
    for n in parts + ["body"]: os.remove(f"{OUT}part_{n}.png")
else:
    s = T.new_scene(*((960, 540) if draft else (1600, 900)), SP); T.world("#7fd0f5")
    bedroom.load(HERE + "/assets/bedroom.blend"); rig = N.load(HERE + "/assets/zeki.blend"); T.sun()        # the sun comes last: it looks for the walls
    if "room" in sys.argv:
        N.pose(rig, move=(.20, -.25, .034), turn=-6, aim={"upper_arm.L": (1, -.1, .05), "forearm.L": (-.30, -.15, 1), "upper_arm.R": (-1, -.1, .05), "forearm.R": (.30, -.15, 1)}, curl={".L": 1, ".R": 1}); N.face(rig, "cool")
        T.camera((-.15, -4.55, 1.05), (.05, .6, 1.17), 36); T.render(OUT + "zeki_bedroom.png")
    else:
        N.pose(rig, move=(.45, -.35, .034), turn=-14, aim={"upper_arm.R": (-.8, -.7, -.45), "forearm.R": (.55, -.5, .8)}, curl={".R": .8}); N.face(rig, "cool")
        T.camera((.05, -3.0, 1.40), (.38, -.3, 1.44), 38, focus=2.6, blur=1.8); T.render(OUT + "zeki_cool.png")
