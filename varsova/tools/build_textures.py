"""Zemin dokuları, bulutlu gökyüzleri ve ağaç impostorları. python3 build_textures.py ground|sky|tree"""
import numpy as np, sys, os, math
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, map_coordinates
D = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(D, '..', 'assets'); RAW = os.path.join(D, 'raw')
rng = np.random.default_rng(5)
def fbm(n, o=6, base=4, p=.5, seed=0):
    r = np.random.default_rng(seed); a = np.zeros((n, n)); amp = 1
    for k in range(o):
        m = base * 2 ** k
        if m > n: break
        g = r.random((m, m)); g = np.pad(g, 2, mode='wrap'); t = (np.arange(n) + .5) / n * m + 1.5; y, x = np.meshgrid(t, t, indexing='ij'); a += amp * (map_coordinates(g, [y, x], order=3) - .5); amp *= p
    return a / np.abs(a).max()
def nrm(h, s):
    gx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * s; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s; l = np.sqrt(gx * gx + gy * gy + 1); return gx / l * .5 + .5, gy / l * .5 + .5
def ground():
    n = 512; C, Q = [], []
    def out(col, h, s, rough): x, y = nrm(h, s); C.append(np.clip(col, 0, 1)); Q.append(np.dstack([x, y, np.clip(rough, 0, 1)]))
    g3 = lambda a, c: np.dstack([a * k for k in c])
    # asfalt: agrega taneleri + zift
    w = rng.random((n, n)); ag = gf(w, .8, mode='wrap'); ag = (ag - ag.min()) / np.ptp(ag); big = fbm(n, 6, 3, .55, 2); st = np.clip((ag - .55) * 3.2, 0, 1); base = .285 + .05 * big + .16 * st * (.6 + .4 * rng.random((n, n))) - .05 * (ag < .35)
    cr = np.abs(fbm(n, 5, 3, .6, 9)); crack = np.clip(1 - cr / .010, 0, 1) * (fbm(n, 3, 2, .5, 12) > .25); base = base * (1 - .45 * gf(crack, .5, mode='wrap'))
    out(g3(base, (1, .995, .985)), ag * .8 - crack * .7, 1.5, .80 + .10 * big - .10 * st)
    # kaldırım: 50 cm beton plaka (tile = 2 m)
    y, x = np.mgrid[0:n, 0:n] / n * 4; fx, fy = x % 1, y % 1; e = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); id_ = (x.astype(int) * 7 + y.astype(int) * 13) % 16; v = np.random.default_rng(3).random(16)[id_]
    j = np.clip(e / .022, 0, 1); f = fbm(n, 7, 6, .65, 4); a = (.56 + .07 * (v - .5) + .05 * f + .03 * rng.normal(0, 1, (n, n)) * .6) * (.55 + .45 * j); out(g3(a, (1, .985, .95)), np.clip(e / .035, 0, 1) * 1.2 + f * .12, 1.6, .82 - .06 * f + .1 * (1 - j))
    # çim
    f = fbm(n, 8, 4, .75, 6); b = rng.random((n, n)); b = gf(b, (1.6, .5), mode='wrap'); b = (b - b.min()) / np.ptp(b); c = np.dstack([.20 + .10 * b + .05 * f, .30 + .16 * b + .05 * f, .095 + .06 * b]); out(c, b * 1.6 + f, 2.2, np.full((n, n), .95))
    # granit küp taş (tile = 2 m, 20 taş)
    m = 20; y, x = np.mgrid[0:n, 0:n] / n * m; row = y.astype(int); x2 = x + .5 * (row % 2) + .10 * np.sin(y * 2 * np.pi / 5); fx, fy = x2 % 1, y % 1; e = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)); v = np.random.default_rng(8).random((64, 64))[row % 20, (x2.astype(int)) % 20]
    dome = np.clip(e / .26, 0, 1) ** .6; a = (.30 + .16 * v + .05 * fbm(n, 7, 8, .7, 5)) * (.42 + .58 * np.clip(e / .1, 0, 1)); out(g3(a, (1, .96, .92)), dome * 2.6, 1.5, .62 + .25 * (1 - dome))
    A = np.vstack(C); B = np.vstack(Q)
    Image.fromarray((A * 255).astype(np.uint8)).save(f'{OUT}/gnd_col.webp', quality=88, method=6); Image.fromarray((B * 255).astype(np.uint8)).save(f'{OUT}/gnd_nrm.webp', quality=88, method=6)
    # büyük ölçekli değişim + su dalgası normali (R: leke, G: su birikintisi, B: -)
    p = fbm(512, 6, 5, .5, 21); l = fbm(512, 7, 4, .6, 22); Image.fromarray((np.dstack([l * .5 + .5, p * .5 + .5, fbm(512, 6, 16, .6, 23) * .5 + .5]) * 255).astype(np.uint8)).save(f'{OUT}/noise.webp', quality=92)
    h = sum(np.sin(2 * np.pi * (np.mgrid[0:256, 0:256][0] / 256 * a + np.mgrid[0:256, 0:256][1] / 256 * b) + ph) / math.hypot(a, b) ** 1.1 for a, b, ph in [(rng.integers(-14, 15) or 1, rng.integers(-14, 15), rng.random() * 6.3) for _ in range(46)]); x, y = nrm(h, 1.1); Image.fromarray((np.dstack([x, y, np.ones_like(x)]) * 255).astype(np.uint8)).save(f'{OUT}/water.webp', quality=92)
def sky():
    """2048x512 üst yarıküre, HDR -> sRGB + RGBM alfa yerine ayrı ölçek; güneş diski çalışma anında eklenir"""
    W, Hh = 2048, 512; v, u = np.mgrid[0:Hh, 0:W]; el = (1 - (v + .5) / Hh) * math.pi / 2; az = (u + .5) / W * 2 * math.pi; d = np.dstack([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)])
    N = 1024; f1, f2 = fbm(N, 8, 3, .56, 31), fbm(N, 8, 5, .58, 32)
    def smp(f, x, y): return map_coordinates(f, [(y * N) % N, (x * N) % N], order=1, mode='grid-wrap')
    P = {'gunbatimi': dict(sun=(.0, 9), zen=(.115, .20, .42), hor=(1.02, .56, .30), glow=(3.2, 1.35, .42), cov=.13, lit=(1.65, .82, .46), shd=(.25, .21, .31), cl=.92),
         'gunduz': dict(sun=(.0, 42), zen=(.09, .21, .55), hor=(.62, .78, .98), glow=(1.7, 1.55, 1.25), cov=.15, lit=(1.45, 1.42, 1.36), shd=(.50, .56, .66), cl=.95),
         'gece': dict(sun=(.0, 35), zen=(.006, .010, .024), hor=(.105, .070, .060), glow=(.05, .06, .09), cov=.06, lit=(.060, .052, .058), shd=(.030, .024, .028), cl=.9),
         'yagmur': dict(sun=(.0, 30), zen=(.24, .27, .32), hor=(.50, .54, .58), glow=(.25, .25, .25), cov=-.85, lit=(.62, .66, .71), shd=(.22, .25, .30), cl=1.0)}
    for k, p in P.items():
        a, e = p['sun'][0], math.radians(p['sun'][1]); s = np.array([math.cos(e) * math.cos(a), math.sin(e), math.cos(e) * math.sin(a)]); mu = np.clip((d * s).sum(-1), -1, 1)
        h = np.exp(-np.sin(el) * 4.2)[..., None]; c = np.array(p['zen']) * (1 - h) + np.array(p['hor']) * h * (1 - .45 * (1 - np.clip(mu * .5 + .5, 0, 1))[..., None])
        c = c + np.array(p['glow']) * (np.exp((mu - 1) * 9)[..., None] * .32 + np.exp((mu - 1) * 60)[..., None] * .55) * np.exp(-np.sin(el) * 1.2)[..., None]
        t = 1 / (np.sin(el) + .085); x, y = d[..., 0] * t * .19, d[..., 2] * t * .19; wx = smp(f2, x * .7, y * .7) * .05
        den = smp(f1, x + wx, y + wx) + .45 * smp(f2, x * 2.7, y * 2.7) + .2 * smp(f1, x * 7, y * 7); a_ = np.clip((den - p['cov'] - .06) / (.42 if k != 'yagmur' else 1.1), 0, 1); a_ = a_ * a_ * (3 - 2 * a_) * p['cl']
        den2 = smp(f1, x + wx + s[0] * .012, y + wx + s[2] * .012) + .45 * smp(f2, x * 2.7 + s[0] * .012, y * 2.7 + s[2] * .012); L = np.clip(.62 + (den - den2) * 3.0 - a_ * .45, 0, 1)[..., None]
        silver = (np.exp((mu - 1) * 14) * (1 - a_) * a_ * 2.6)[..., None]; cl = np.array(p['shd']) * (1 - L) + np.array(p['lit']) * L + np.array(p['glow']) * silver * (.5 if k != 'yagmur' else .05)
        fade = np.clip(np.sin(el) / .10, 0, 1)[..., None] ** .8; A = a_[..., None] * (.25 + .75 * fade); c = c * (1 - A) + cl * A
        if k == 'gece':
            st = np.zeros((Hh, W)); q = np.random.default_rng(4); n = 2600; st[(q.random(n) ** .8 * Hh * .9).astype(int), q.integers(0, W, n)] = q.random(n) ** 5 * 1.3; c = c + (gf(st, .45) * 2)[..., None] * (1 - a_[..., None]) * np.clip(np.sin(el) * 2 - .1, 0, 1)[..., None]
        sc = 4.0 if k != 'gece' else .4; c = np.clip(c / sc, 0, 1) ** (1 / 2.2) + (np.random.default_rng(1).random(c.shape) - .5) / 255
        Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/sky_{k}.webp', quality=93, method=6)
    W2 = Image.new('RGB', (1024, 1024)); [W2.paste(Image.open(f'{OUT}/sky_{k}.webp').resize((1024, 256)), (0, 256 * i)) for i, k in enumerate(P)]; W2.save(f'{RAW}/sky.png')
def tree():
    import bpy; from mathutils import Vector
    N = 512; ims = []
    for var in range(4):
        bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; r = np.random.default_rng(50 + var); V, F, MI = [], [], []
        def tube(a, b, r0, r1, n=8):
            a, b = np.array(a, float), np.array(b, float); d = (b - a) / np.linalg.norm(b - a); x = np.cross(d, [0, .3, 1]); x /= np.linalg.norm(x); y = np.cross(d, x); k = len(V)
            for c, q in ((a, r0), (b, r1)): V.extend([tuple(c + q * (math.cos(t) * x + math.sin(t) * y)) for t in np.linspace(0, 2 * np.pi, n + 1)[:-1]])
            F.extend([(k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + n + i) for i in range(n)]); MI.extend([0] * n)
        def leaf(c, s, nn):
            nn = nn / np.linalg.norm(nn); x = np.cross(nn, r.normal(size=3)); x /= np.linalg.norm(x); y = np.cross(nn, x); k = len(V); f = nn * .16; V.extend([tuple(c + s * q) for q in (-y, x * .34 - y * .55 + f, x * .46 + y * .02 + f, x * .26 + y * .58 + f, y, -x * .26 + y * .58 + f, -x * .46 + y * .02 + f, -x * .34 - y * .55 + f)]); m = 1 + int(r.random() < .35); F.extend([(k, k + 1, k + 2, k + 3, k + 4), (k, k + 4, k + 5, k + 6, k + 7)]); MI.extend([m, m])
        if var < 3:   # tile: 8 x 8 m ; taç küreleri
            wd, h0, h1 = ((3.1, 2.0, 7.6), (2.4, 1.6, 7.8), (3.5, 2.2, 6.9))[var]; tube((0, 0, 0), (.05, 0, h0 + 1), .17, .12); tube((.05, 0, h0 + 1), (0, .1, h1 * .75), .12, .05); bl = []
            for i in range(64):
                z = r.uniform(h0 + .3, h1 - .5); t = (z - h0) / (h1 - h0); R = wd * math.sin(math.pi * min(1, .14 + .86 * t ** .75)) ** .7 * (.15 + .72 * r.random() ** .55); a = r.uniform(0, 6.28); c = np.array([R * math.cos(a), R * math.sin(a), z]); bl.append((c, r.uniform(.75, 1.30))); tube((0, 0, max(h0, z - R * .55)), c, .045, .012, 5)
            for c, q in bl:
                for _ in range(1000): u = r.normal(size=3); u /= np.linalg.norm(u); p = c + u * q * (r.random() ** .45) * r.uniform(.8, 1.15) * [1, 1, .85]; leaf(p, r.uniform(.055, .10), u + r.normal(size=3) * .7 + [0, 0, .5])
        else:         # yaprak kümesi kartı
            for i in range(26): a = r.uniform(0, 6.28); L = r.uniform(1.4, 3.4); c = np.array([L * math.cos(a), r.uniform(-.3, .3), 4 + L * math.sin(a)]); tube((0, 0, 4), c, .05, .02, 5); [leaf(np.array([0, 0, 4.]) + (c - [0, 0, 4]) * r.uniform(.2, 1.08) + r.normal(size=3) * .38, r.uniform(.13, .23), r.normal(size=3) * .6 + [0, -1, .3]) for _ in range(150)]
        me = bpy.data.meshes.new('t'); me.from_pydata([tuple(map(float, v)) for v in V], [], F); ob = bpy.data.objects.new('t', me); sc.collection.objects.link(ob)
        for n, c, tr in (('bark', (.13, .10, .075), 0), ('l1', (.095, .150, .038), .5), ('l2', (.140, .190, .052), .5)):
            m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .6; b.inputs['Specular IOR Level'].default_value = .15
            if tr: x = nt.nodes.new('ShaderNodeBsdfTranslucent'); x.inputs[0].default_value = (c[0] * 1.5, c[1] * 1.5, c[2], 1); mx = nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .35; nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(x.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs[0])
            me.materials.append(m)
        me.polygons.foreach_set('material_index', np.array(MI, np.int32)); me.update()
        c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 8; co = bpy.data.objects.new('c', c); co.location = (0, -20, 4); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
        w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.1
        l = bpy.data.lights.new('s', 'SUN'); l.energy = 2.2; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.5, .1, 0); sc.collection.objects.link(lo)
        sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.max_bounces = 3; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = N; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = f'{RAW}/tree{var}.png'; bpy.ops.render.render(write_still=True); ims.append(np.asarray(Image.open(sc.render.filepath)).astype(float) / 255)
    A = np.vstack([np.hstack(ims[:2]), np.hstack(ims[2:])]); rgb, a = A[..., :3], A[..., 3]     # kenar rengini yay (mip'te siyah hale olmasın)
    acc, w = rgb * a[..., None], a.copy()
    for s in (1, 2, 4, 8, 16, 32): b = np.dstack([gf(rgb[..., k] * a, s) for k in range(3)]); g = gf(a, s)[..., None]; m = np.clip(1 - w, 0, 1)[..., None] * (g > 1e-3); acc += m * b / np.maximum(g, 1e-3); w = np.maximum(w, (g[..., 0] > 1e-3) * 1.)
    Image.fromarray((np.clip(acc, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/tree_col.webp', quality=86, method=6); Image.fromarray((a * 255).astype(np.uint8)).save(f'{OUT}/tree_a.webp', quality=86, method=6); Image.fromarray((A * 255).astype(np.uint8)).save(f'{RAW}/tree.png')
for a in sys.argv[1:]: globals()[a]()
