"""5-second test: a red rubber ball drops onto a wooden floor and bounces three times.

python3 ball_test.py stills 1 20 21   -> render only those frames (into stills/)
python3 ball_test.py all              -> render every missing frame, then build the MP4
"""
import math, os, random, subprocess, sys, time, wave
import bpy                             # must come first: it makes addon_utils importable
import addon_utils
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FPS, FRAMES, W, H = 30, 150, 1280, 720
R = 0.36                              # ball radius (m)
G = 7.0                               # a little softer than real gravity, reads better
PEAKS = [1.25, 0.62, 0.26]            # height of the three bounces
DROP = 2.05                           # first fall starts above the picture
CONTACT = 0.085                       # seconds the ball stays squashed on the floor
SQUASH = [0.17, 0.12, 0.07, 0.03]     # how flat it gets at each landing


def timeline():
    """List of (start, end, kind, value), plus the landing times."""
    t = math.sqrt(2 * DROP / G)
    segs, hits = [(0, t, "fall", DROP)], [t]
    for i, p in enumerate(PEAKS):
        segs.append((t, t + CONTACT, "hit", SQUASH[i])); t += CONTACT
        d = 2 * math.sqrt(2 * p / G)
        segs.append((t, t + d, "air", p)); t += d
        hits.append(t)
    segs.append((t, t + CONTACT, "hit", SQUASH[3])); t += CONTACT
    segs.append((t, 1e9, "rest", 0))
    return segs, hits


SEGS, HITS = timeline()


def ball_at(t):
    """Height of the ball's lowest point, and its vertical scale."""
    for a, b, kind, v in SEGS:
        if t < b:
            u = t - a
            if kind == "fall":
                z, speed = v - G * u * u / 2, G * u
            elif kind == "air":
                v0 = math.sqrt(2 * G * v)
                z, speed = v0 * u - G * u * u / 2, abs(v0 - G * u)
            elif kind == "hit":
                return 0.0, 1 - v * math.sin(math.pi * u / (b - a))
            else:
                return 0.0, 1.0
            return max(z, 0), 1 + 0.012 * speed * min(1, z / 0.25)
    raise ValueError(t)


def x_at(t):
    """Travels right, then rolls gently to a stop."""
    x0, v, roll = -1.55, 0.78, HITS[-1]
    if t < roll:
        return x0 + v * t
    k = 1.7
    return x0 + v * roll + v / k * (1 - math.exp(-k * (t - roll)))


def material(name, color, rough, spec=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = spec
    return m, m.node_tree, b


def wood():
    m, nt, b = material("wood", (.4, .2, .08), .42)
    N, L = nt.nodes.new, nt.links.new
    tc, info, mp = N("ShaderNodeTexCoord"), N("ShaderNodeObjectInfo"), N("ShaderNodeMapping")
    off = N("ShaderNodeVectorMath"); off.operation = "SCALE"
    off.inputs[0].default_value = (37, 53, 11)
    L(info.outputs["Random"], off.inputs["Scale"])
    L(tc.outputs["Object"], mp.inputs["Vector"]); L(off.outputs[0], mp.inputs["Location"])
    mp.inputs["Scale"].default_value = (1.1, 13, 1)
    ns = N("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 2.2; ns.inputs["Detail"].default_value = 6
    ns.inputs["Distortion"].default_value = .7
    L(mp.outputs[0], ns.inputs["Vector"])
    ramp = N("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = .3, .72
    ramp.color_ramp.elements[0].color = (.23, .095, .032, 1)
    ramp.color_ramp.elements[1].color = (.52, .27, .105, 1)
    fac = next(o for o in ns.outputs if o.type == "VALUE")
    L(fac, ramp.inputs[0])
    hsv = N("ShaderNodeHueSaturation"); rng = N("ShaderNodeMapRange")
    rng.inputs["To Min"].default_value, rng.inputs["To Max"].default_value = .74, 1.2
    L(info.outputs["Random"], rng.inputs["Value"]); L(rng.outputs[0], hsv.inputs["Value"])
    L(ramp.outputs[0], hsv.inputs["Color"]); L(hsv.outputs[0], b.inputs["Base Color"])
    bump = N("ShaderNodeBump"); bump.inputs["Strength"].default_value = .06
    L(fac, bump.inputs["Height"]); L(bump.outputs[0], b.inputs["Normal"])
    return m


def box(name, size, loc, mat, bevel=0.0):
    x, y, z = (s / 2 for s in size)
    v = [(i, j, k) for i in (-x, x) for j in (-y, y) for k in (-z, z)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); o.location = loc
    bpy.context.collection.objects.link(o)
    if bevel:
        md = o.modifiers.new("bevel", "BEVEL"); md.width, md.segments = bevel, 2
    return o


def area(name, loc, target, size, power, color):
    li = bpy.data.lights.new(name, "AREA"); li.size, li.energy, li.color = size, power, color
    o = bpy.data.objects.new(name, li); o.location = loc
    bpy.context.collection.objects.link(o); aim(o, target)


def aim(o, target):
    from mathutils import Vector
    o.rotation_euler = (Vector(target) - Vector(o.location)).to_track_quat("-Z", "Y").to_euler()


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable("cycles", default_set=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    c = s.cycles
    c.device, c.samples, c.use_adaptive_sampling = "CPU", 24, True
    c.use_denoising, c.denoiser, c.max_bounces = True, "OPENIMAGEDENOISE", 3
    c.adaptive_threshold, c.adaptive_min_samples = .04, 8
    c.denoising_quality = c.denoising_prefilter = "FAST"
    c.caustics_reflective = c.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = W, H, 100
    s.render.fps, s.frame_start, s.frame_end = FPS, 1, FRAMES
    s.render.use_motion_blur, s.render.motion_blur_shutter = True, .35
    s.render.use_persistent_data = True
    s.render.image_settings.file_format = "PNG"
    s.view_settings.view_transform = "Standard"

    world = bpy.data.worlds.new("w"); s.world = world; world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value, bg.inputs[1].default_value = (.75, .85, 1, 1), .35

    random.seed(4); wd = wood()
    for r in range(26):
        x = -5.5 - random.random() * 2
        while x < 5.5:
            ln = random.uniform(1.5, 2.6)
            box("plank", (ln - .006, .214, .04), (x + ln / 2, -3.4 + r * .22, -.02), wd, .005)
            x += ln
    box("under", (14, 8, .02), (0, 0, -.06), material("dark", (.03, .015, .008), .9)[0])
    box("wall", (14, .1, 6), (0, 2.35, 3), material("wall", (.50, .66, .66), .9)[0])
    box("skirting", (14, .05, .2), (0, 2.28, .1), material("skirt", (.85, .83, .78), .5)[0], .012)

    # The empty squashes, the ball inside it rolls, so the flat side always faces the floor.
    squash = bpy.data.objects.new("squash", None); s.collection.objects.link(squash)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=R)
    ball = bpy.context.object; ball.parent = squash
    for p in ball.data.polygons: p.use_smooth = True
    red, _, rb = material("rubber", (.68, .018, .014), .34)
    rb.inputs["Coat Weight"].default_value = .15
    ball.data.materials.append(red)
    # Raised moulded seam: makes the rolling visible.
    bpy.ops.mesh.primitive_torus_add(major_radius=R * .997, minor_radius=.011,
                                     major_segments=128, rotation=(math.radians(24), .5, 0))
    seam = bpy.context.object; seam.parent = ball
    for p in seam.data.polygons: p.use_smooth = True
    seam.data.materials.append(material("seam", (.36, .008, .008), .45)[0])

    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    for f in range(0, FRAMES + 2):
        t = max(0, (f - 1) / FPS)
        z, sz = ball_at(t)
        squash.scale = (1 / math.sqrt(sz), 1 / math.sqrt(sz), sz)
        squash.location = (x_at(t), 0, z + R * sz)
        ball.rotation_euler = (0, (x_at(t) - x_at(0)) / R, 0)
        squash.keyframe_insert("location", frame=f); squash.keyframe_insert("scale", frame=f)
        ball.keyframe_insert("rotation_euler", frame=f)

    area("key", (-3, -3.2, 4.6), (0, 0, .3), 1.5, 400, (1, .90, .76))
    area("fill", (4, -3.5, 2.6), (0, 0, .6), 3, 45, (.8, .9, 1))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); s.collection.objects.link(cam)
    cam.data.lens, cam.location = 38, (.25, -4.9, 1.45); aim(cam, (.25, 0, .82)); s.camera = cam
    return s


def sound(path):
    """Soft rubber thumps, one per landing, quieter each time."""
    sr = 44100; a = np.zeros(sr * FRAMES // FPS); rng = np.random.default_rng(1)
    for h, vol in zip(HITS, (.8, .5, .3, .12)):
        t = np.arange(int(.35 * sr)) / sr
        f = 85 + 90 * np.exp(-t * 28)
        body = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 15)
        slap = np.convolve(rng.standard_normal(t.size), np.ones(14) / 14, "same") * np.exp(-t * 90)
        i = int(h * sr); a[i:i + t.size] += vol * (body + .7 * slap) * np.minimum(1, t / .002)
    a = np.clip(a * .8, -1, 1)
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((a * 32767).astype("<i2").tobytes())


def render(s, frames, folder):
    os.makedirs(folder, exist_ok=True); times = []
    for f in frames:
        out = os.path.join(folder, f"{f:04d}.png")
        if os.path.exists(out): continue
        s.frame_set(f); s.render.filepath = out + ".part.png"
        t = time.time(); bpy.ops.render.render(write_still=True); times.append(time.time() - t)
        os.replace(out + ".part.png", out)
        print(f"FRAME {f} {times[-1]:.2f}s", flush=True)
    if times: print(f"AVERAGE {sum(times) / len(times):.2f}s over {len(times)} frames", flush=True)


if __name__ == "__main__":
    print("landings (s):", [round(h, 2) for h in HITS], flush=True)
    scene = build()
    if sys.argv[1] == "stills":
        render(scene, map(int, sys.argv[2:]), os.path.join(HERE, "stills"))
    else:
        fr = os.path.join(HERE, "frames"); render(scene, range(1, FRAMES + 1), fr)
        wav = os.path.join(HERE, "bounce.wav"); sound(wav)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", fr + "/%04d.png",
                        "-i", wav, "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-c:a", "aac",
                        "-b:a", "192k", "-movflags", "+faststart", os.path.join(HERE, "test_ball.mp4")], check=True)
        print("DONE")
