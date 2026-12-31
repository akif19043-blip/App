"""The cover picture without words. python3 cover.py out.png WxH samples"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "video"))
from shots import *


def cover(arm=1.62, hair=1.0, cam=((.10, -3.05, .86), (.12, 0, 1.38), 30), at=.62, bed=(.42, .56), tilt=5, bear_at=(-.52, -1.05, .30), size=1.45, night=True):
    """Fast asleep he holds his bed over his head while the coach blows the whistle. The left top corner stays free for the words."""
    reset(night); zeki((at, -.10, .034), -6, {**UP, "upper_arm.L": (.9, -.10, .75), "upper_arm.R": (-.9, -.10, .75), "head": (0, -.04, 1)}, {".L": 0, ".R": 0}, {"happy": .45}, blink=1, arm=arm, hair=hair, buff=1.2)
    top = (hand(".L") + hand(".R")) / 2; b = thing("bed"); b.location, b.rotation_euler = (top.x + bed[0], top.y + bed[1], top.z - .13), (0, math.radians(-tilt), math.radians(72))
    bear(loc=bear_at, turn=26, size=size, gear=True, brow=14, look=(.7, .5), arms={"L": (.5, -.7, .9), "R": (-1, -.3, -.4)}); T.camera(*cam)


if __name__ == "__main__":
    setup(*map(int, sys.argv[2].split("x")), int(sys.argv[3])); cover(); bpy.context.scene.view_settings.exposure = .38; T.render(os.path.abspath(sys.argv[1]))
