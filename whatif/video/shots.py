"""One still per shot: python3 shots.py out_dir [shot numbers]. Times (s) follow words.json."""
import os, sys
from scene import *
from mathutils import Euler

UP = {"upper_arm.L": (.75, -.10, 1), "forearm.L": (.05, -.10, 1), "upper_arm.R": (-.75, -.10, 1), "forearm.R": (-.05, -.10, 1)}
HOLD = {"upper_arm.L": (.42, -.50, -.8), "forearm.L": (-.95, -1, -.10), "upper_arm.R": (-.42, -.50, -.8), "forearm.R": (.95, -1, -.10)}
SLEEP = {"upper_arm.L": (.25, .0, -1), "forearm.L": (0, 0, -1), "upper_arm.R": (-.25, .0, -1), "forearm.R": (0, 0, -1), "head": (0, -.50, 1), "foot.L": (.1, .15, -1), "foot.R": (-.1, .15, -1)}
WALKBED = {"upper_arm.L": (1, -.25, -.15), "forearm.L": (.30, 1, -.1), "upper_arm.R": (-1, -.25, -.15), "forearm.R": (-.30, 1, -.1),
           "thigh.L": (.10, 1, .22), "shin.L": (.05, 1, -.10), "foot.L": (0, .1, -1), "thigh.R": (-.10, 1, -.25), "shin.R": (-.05, 1, .30), "foot.R": (0, .35, -1), "head": (0, -.50, 1)}

LIMP = {"L": (1, -.3, -.5), "R": (-1, -.3, -.5)}; CHEER = {"L": (1, -.2, .7), "R": (-1, -.2, .7)}; GO = {"L": (.4, -.8, .9), "R": (-.6, -.5, .8)}

def s1():  # Ya oyuncak ayın seni
    reset(); zeki((.05, -.10, .034), 8, HOLD, face="neutral", look=(-.1, -1)); bear(loc=(-.02, -.53, .70), turn=8, size=1.02, arms=LIMP)
    T.camera((-.30, -3.1, 1.40), (.02, -.2, 1.20), 38, focus=2.7, blur=3)
def s2():  # 10 yıldır gizlice eğitiyorsa?
    reset(); zeki((.05, -.10, .034), 8, HOLD, face="cool", look=(.9, .3)); bear(loc=(-.02, -.53, .70), turn=8, size=1.02, smirk=True, brow=14, look=(-1, .3), arms=LIMP)
    T.camera((-.22, -2.15, 1.02), (0, -.4, 1.16), 40, focus=1.65, blur=2.6)
def asleep(size=1.0, at=(BED.x, BED.y), lift=0, yaw=0, aim=SLEEP, face="neutral", **k):
    show(("bump",)); d = Matrix.Rotation(math.radians(yaw), 3, "Z") @ Vector((0, .70 - 1.435 * size, .72 + lift))
    return zeki(Vector((*at, 0)) + d, aim=aim, face=face, blink=1, size=size, lie=True, yaw=yaw, **k)
def s3():  # Her gece sen uyurken
    reset(True); asleep(); bear(loc=(1.84, .12, .90), turn=-52, smirk=True, brow=12, look=(-1, .2))
    T.camera((-.35, -1.35, 1.95), (1.50, 1.05, .92), 34)
def s4():  # düdüğünü takıyor
    reset(True); asleep(); bear(loc=(1.94, .16, .90), turn=-30, gear=True, brow=14, arms={"R": (.55, -1, .55), "L": (1, -.25, -.3)})
    T.camera((1.02, -1.30, 1.55), (1.74, .50, 1.13), 36, focus=1.75, blur=3.2)
def s5():  # İlk gece, bir küp kaldırıyorsun
    reset(True); zeki((.18, -.15, .034), 6, UP, {".L": .15, ".R": .15}, "neutral", blink=1, size=.62, buff=.50, arm=1.55, hair=.55); c = thing("cube"); show(("cube",)); c.location = (hand(".L") + hand(".R")) / 2 + Vector((0, -.02, .19)); c.scale = (1.7,) * 3; c.rotation_euler = (0, .10, .25)
    bear(loc=(-.56, -.30, .034), turn=38, gear=True, brow=14, arms={"L": (.4, -.8, .9)})
    T.camera((-.35, -2.95, .60), (-.12, .1, .80), 36)
def s6():  # Birinci yıl, masayı
    reset(True); zeki((-.05, -.10, .034), 4, UP, {".L": 0, ".R": 0}, "neutral", blink=1, size=.76, buff=.72, arm=1.6, hair=.42); top = (hand(".L") + hand(".R")) / 2
    move(O["desk"], (-.05 + .20 + 1.74, -.10 - 1.56, top.z + .055 - .67)); thing("chair").location.x = -2.0
    bear(loc=(-1.16, -.55, .034), turn=42, gear=True, brow=14, arms={"L": (.4, -.8, .9)})
    T.camera((-.50, -4.2, .62), (-.10, .1, 1.14), 34)
def flying(x, y, lift, yaw):
    b = thing("bed"); b.location, b.rotation_euler = (x, y, lift), (0, 0, math.radians(yaw)); asleep(at=(x, y), lift=lift, yaw=yaw, aim=WALKBED, curl={".L": .8, ".R": .8}, thigh=3.05)
def s7():  # Beşinci yıl, yatağı...
    reset(True); flying(.25, .25, .67, 62); bear(loc=(-1.30, -.80, .034), turn=48, gear=True, brow=14, arms=GO)
    T.camera((-.30, -4.35, .80), (.12, .1, 1.02), 32)
def s8():  # içindeyken!
    reset(True); flying(.25, .25, .67, 62); bear(loc=(-.66, .74, 1.69), turn=26, gear=True, brow=14, arms=CHEER)
    T.camera((.86, -1.55, 2.42), (-.24, .45, 1.74), 36)
SIT = {"thigh.L": (.18, -1, 0), "shin.L": (0, -1, 0), "thigh.R": (.22, -1, 0), "shin.R": (.1, -1, 0), "foot.L": (0, -1, 0), "foot.R": (0, -1, 0)}
def s9():  # Bu sabah alarmı susturuyorsun
    reset(); show(("bump",)); zeki((1.46, 1.34, -.05), 0, {**SIT, "upper_arm.R": (-1, .10, -.12), "forearm.R": (-1, .75, -.42), "head": (.10, -.05, 1)}, face="sad", blink=.75, look=(-.6, -.4)); bear(loc=(2.12, 1.34, .66), sit=True, turn=-22, look=(-1, 0))
    T.camera((.62, -1.15, 1.30), (1.22, 1.5, 1.08), 33)
def s10():  # Saat duvara gömülüyor
    reset(); show(("bump",)); zeki((1.80, 1.30, -.05), -28, {**SIT, "upper_arm.R": (-1, -.25, -.20), "forearm.R": (-.45, -.5, 1)}, {".R": 0}, face="surprised", look=(-1, .1)); bear(loc=(2.3, 1.0, -2))
    show(("crack",)); thing("crack").location = (1.22, 1.985, 1.40); c = thing("clock"); c.location = (1.22, 1.985, 1.23); c.scale = (1.55,) * 3; c.rotation_euler = (.10, .32, .12)
    T.camera((.80, -.72, 1.38), (1.44, 1.8, 1.32), 40)
def drawn(open_):
    """0 the curtains are shut and hang straight, 1 they are tied back."""
    for o in O["curtain"]:
        me = o.data
        key = "points of " + o.name
        if key not in O: O[key] = np.array([v.co for v in me.vertices])
        c = O[key].copy(); k = np.sign(c[:, 0].mean()); m, n = 10, 40; t, u = np.repeat(np.arange(m) / (m - 1), n), np.tile(np.arange(n) / (n - 1), m)
        pinch = 1 - .42 * open_ * np.exp(-((t - .58) / .16) ** 2); c[:, 0] = k * (.98 - (2.12 - 1.66 * open_) * u * pinch)
        me.vertices.foreach_set("co", c.ravel()); me.update()

def s11():  # Perdeyi açıyorsun
    reset(); drawn(.5); [setattr(o, "hide_render", True) for o in O["tie"]]
    zeki((-.02, 1.30, .0), -150, {"upper_arm.L": (1, -.55, .30), "forearm.L": (.35, -1, .30), "upper_arm.R": (-1, -.55, .30), "forearm.R": (-.35, -1, .30), "head": (0, -.02, 1)}, {".L": .9, ".R": .9}, face="happy", twist={"head": 78})
    bear(loc=(2.0, 1.30, .62), sit=True, turn=-30, look=(-1, 0))
    T.camera((-1.55, -1.05, 1.42), (.10, 1.6, 1.40), 32)
def s12():  # Pencere elinde kalıyor
    reset(); zeki((.32, .55, .034), -10, {"upper_arm.R": (-1, -.35, .10), "forearm.R": (-.45, -.35, 1), "upper_arm.L": (.9, -.2, -.6), "forearm.L": (.45, -.7, .75)}, {".R": .9, ".L": 0}, face="surprised", look=(-1, 0))
    g = hand(".R"); q = Matrix.Translation(g + Vector((-.60, -.02, .06))) @ Euler((0, -.10, .10)).to_matrix().to_4x4() @ Matrix.Translation((0, -1.98, -1.60))
    for o in O["frame"]: o.matrix_basis = q @ o.matrix_basis
    bear(loc=(2.0, 1.30, .62), sit=True, turn=-30, look=(-1, 0))
    T.camera((-.25, -2.55, 1.42), (-.16, .8, 1.36), 30)
def s13():  # Ayı göz kırpıyor
    reset(); bear(loc=(2.00, 1.20, .60), sit=True, turn=-16, gear=True, wink=True, smirk=True, brow=8, look=(-.4, 0))
    T.camera((1.66, -.02, .98), (1.97, 1.2, .86), 48, focus=1.22, blur=2.6)
def s14():  # Yarın bacak günü
    reset(); zeki((.30, .30, .034), -14, {"upper_arm.L": (.8, -.8, -.4), "forearm.L": (-.35, -.5, .9), "upper_arm.R": (-.8, -.8, -.4), "forearm.R": (.35, -.5, .9), "thigh.L": (-.03, -.25, -1), "shin.L": (.22, .25, -1), "thigh.R": (.03, -.25, -1), "shin.R": (-.22, .25, -1)}, {".L": .9, ".R": .9}, "scared", look=(.6, -1))
    bear(loc=(1.36, -.17, .61), turn=-48, gear=True, smirk=True, brow=14, look=(-.8, -.4), arms={"R": (-.35, -1, -.35), "L": (.9, -.1, -.6)})
    T.camera((.50, -3.35, .95), (.62, .3, .98), 34)

SHOTS = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13, s14]
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); pick = [int(a) for a in sys.argv[2:]] or range(1, 15)
    setup(*((640, 360) if "small" in os.environ.get("SIZE", "") else (960, 540)), 6)
    for i in pick: SHOTS[i - 1](); T.render(f"{out}/s{i:02d}.png")
