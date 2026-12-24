"""Cephe karoları: Blender'da gerçek geometri kurulur, dik kamerayla renk+AO / normal / maske olarak pişirilir.
python3 build_facades.py [katman ...]  -> raw/fac/*.png ;  --pack -> assets/fac_*.webp"""
import bpy, numpy as np, sys, os, math, random
RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'raw', 'fac'); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets'); N = 512
os.makedirs(RAW, exist_ok=True)
# malzeme: renk, kabalık, cam, boyanabilir(tint), ışıma ağırlığı
M = dict(wall=((.80, .79, .77), .85, 0, 1), wall2=((.66, .65, .63), .85, 0, 1), trim=((.88, .87, .84), .7, 0, .5), frame=((.80, .80, .78), .45, 0, 0), dframe=((.045, .047, .05), .35, 0, 0), glass=((.035, .045, .055), .06, 1, 0),
         gblue=((.045, .085, .12), .05, 1, 0), gdark=((.018, .022, .028), .05, 1, 0), span=((.10, .15, .19), .18, .55, 0), dspan=((.03, .034, .04), .2, .4, 0), alu=((.55, .56, .58), .35, 0, 0), white=((.86, .86, .86), .5, 0, 0), conc=((.52, .51, .49), .9, 0, 1), dark=((.03, .03, .03), .8, 0, 0),
         brick=((.40, .17, .11), .9, 0, .4), mortar=((.55, .50, .45), .95, 0, .3), stone=((.74, .69, .60), .8, 0, 1), wood=((.16, .085, .045), .5, 0, 0), iron=((.03, .03, .032), .4, 0, 0), awn=((.42, .05, .05), .8, 0, 0), sign=((.07, .10, .16), .4, 0, 0), signl=((.75, .74, .70), .5, 0, 0), curtain=((.62, .58, .50), .9, .75, 0),
         tile=((.46, .19, .12), .8, 0, 1), panelc=((.75, .52, .30), .8, 0, .3), plinth=((.30, .29, .28), .85, 0, 0), green=((.10, .22, .12), .5, 0, 0))
class T:
    def __init__(s, w, h, seed=1): s.w, s.h, s.b = w, h, []; s.r = random.Random(seed)
    def box(s, x0, z0, x1, z1, d0, d1, m): s.b.append((x0, z0, x1, z1, d0, d1 + len(s.b) * 7e-6, m))      # d: kameraya doğru çıkıntı
    def wall(s, holes, m='wall', d=0, th=.45):
        xs = sorted({0, s.w, *[v for h in holes for v in (h[0], h[2])]}); zs = sorted({0, s.h, *[v for h in holes for v in (h[1], h[3])]})
        for a, b in zip(xs, xs[1:]):
            for c, e in zip(zs, zs[1:]):
                if not any(h[0] - 1e-6 <= a and b <= h[2] + 1e-6 and h[1] - 1e-6 <= c and e <= h[3] + 1e-6 for h in holes): s.box(a, c, b, e, d - th, d, m)
    def win(s, x0, z0, x1, z1, rec=.20, fr='frame', gl='glass', nx=2, tr=.68, bar=.055, cur=True):
        s.box(x0, z0, x1, z1, -rec - .10, -rec - .05, gl); f = bar
        if cur and s.r.random() < .55: q = (x1 - x0) * s.r.uniform(.16, .30); s.box(x0, z0, x0 + q, z1, -rec - .06, -rec - .045, 'curtain'); s.box(x1 - q, z0, x1, z1, -rec - .06, -rec - .045, 'curtain')
        for a in ((x0, z0, x0 + f, z1), (x1 - f, z0, x1, z1), (x0, z0, x1, z0 + f), (x0, z1 - f, x1, z1)): s.box(*a, -rec - .06, -rec + .02, fr)
        for k in range(1, nx): c = x0 + (x1 - x0) * k / nx; s.box(c - f * .7, z0, c + f * .7, z1, -rec - .06, -rec + .03, fr)
        if tr: c = z0 + (z1 - z0) * tr; s.box(x0, c - f * .6, x1, c + f * .6, -rec - .06, -rec + .025, fr)
    def rail(s, x0, x1, z0, h, d, m='iron', step=.11):
        s.box(x0, z0 + h - .05, x1, z0 + h, d - .04, d, m); s.box(x0, z0 + .05, x1, z0 + .08, d - .03, d, m)
        for x in np.arange(x0, x1, step): s.box(x, z0, x + .018, z0 + h, d - .03, d - .012, m)
def kam():
    t = T(6, 6.6, 3); H = []; W = [(.93, .85, 2.07, 2.80), (3.93, .85, 5.07, 2.80), (.93, 4.15, 2.07, 6.10), (3.93, 4.15, 5.07, 6.10)]; t.wall(W)
    for i, (a, b, c, d) in enumerate(W):
        t.win(a, b, c, d)
        for q in ((a - .17, b - .05, a, d + .02), (c, b - .05, c + .17, d + .02), (a - .17, d, c + .17, d + .20)): t.box(*q, 0, .06, 'trim')
        t.box(a - .22, b - .16, c + .22, b - .03, 0, .14, 'trim'); t.box(a - .24, d + .20, c + .24, d + .30, 0, .17, 'trim')
        if i in (2, 3):
            for k in range(7): f = k / 7; t.box(a - .22 + .69 * f, d + .30 + k * .045, c + .22 - .69 * f, d + .345 + k * .045, 0, .15 - .008 * k, 'trim')
    t.box(0, 3.24, 6, 3.42, 0, .10, 'trim'); t.box(0, 3.36, 6, 3.42, 0, .18, 'trim')
    a, b, c, d = W[3]; t.box(a - .45, b - .22, c + .45, b - .04, 0, .85, 'trim'); t.rail(a - .45, c + .45, b - .04, 1.0, .85)
    for x in (0, 2.9, 5.9): t.box(x, .0, x + (.2 if x == 2.9 else .1), 3.24, 0, .05, 'wall2')
    return t
def soc():
    t = T(6, 6.6, 5); W = [(a, z, a + 1.35, z + 1.75) for z in (.95, 4.25) for a in (.82, 3.82)]; t.wall(W, 'stone')
    for a, b, c, d in W:
        t.win(a, b, c, d, .24, nx=2, tr=0); t.box(a - .12, b - .13, c + .12, b, 0, .12, 'trim')
        for q in ((a - .13, b, a, d + .13), (c, b, c + .13, d + .13), (a, d, c, d + .13)): t.box(*q, 0, .035, 'trim')
        t.box(a + .1, b - .75, c - .1, b - .22, 0, .03, 'wall2')
    for x in (0, 3): t.box(x - .17, 0, x + .17, 6.6, 0, .11, 'stone')
    t.box(5.83, 0, 6, 6.6, 0, .11, 'stone')
    for z in np.arange(0, 6.6, .55): t.box(0, z, 6, z + .012, -.02, .002, 'conc')
    return t
def blok():
    t = T(6, 6.6, 8); W = [(.55, .95, 2.45, 2.40), (3.35, .25, 5.70, 2.95), (.55, 4.25, 2.45, 5.70), (3.35, 3.55, 5.70, 6.25)]; t.wall(W)
    for i, (a, b, c, d) in enumerate(W):
        if i % 2 == 0: t.win(a, b, c, d, .12, nx=3, tr=0); t.box(a - .05, b - .07, c + .05, b, 0, .09, 'alu')
        else:
            t.box(a, b, c, d, -1.35, -1.25, 'wall2'); t.box(a + .25, b + .02, a + 1.05, b + 2.25, -1.26, -1.20, 'glass'); t.box(a + 1.25, b + .8, c - .15, b + 2.25, -1.26, -1.20, 'glass')
            for q in (a + .22, a + 1.05, a + 1.2, c - .15): t.box(q, b, q + .05, b + 2.3, -1.25, -1.16, 'frame')
            t.box(a - .02, b - .18, c + .02, b, -1.3, .22, 'conc'); t.box(a, b, c, b + 1.0, .14, .20, 'panelc'); t.box(a - .03, b + 1.0, c + .03, b + 1.06, .10, .24, 'alu')
    for z in (0, 3.3): t.box(0, z - .012, 6, z + .012, -.02, .003, 'dark')
    for x in (0, 3.0): t.box(x - .012, 0, x + .012, 6.6, -.02, .003, 'dark')
    return t
def curt(g='gblue', sp='span', fr='alu', fins=0):
    t = T(6, 6.6, 11); t.box(0, 0, 6, 6.6, -.3, -.12, g)
    for z in (0, 3.3): t.box(0, z, 6, z + .75, -.14, -.075, sp); t.box(0, z - .03, 6, z + .03, -.1, .02, fr); t.box(0, z + .72, 6, z + .77, -.1, -.01, fr)
    for x in np.arange(0, 6.01, 1.5): t.box(x - .035, 0, x + .035, 6.6, -.1, .03 if not fins else fins, fr)
    for x in np.arange(.75, 6, 1.5): t.box(x - .012, 0, x + .012, 6.6, -.1, -.05, fr)
    return t
def dark():
    t = curt('gdark', 'dspan', 'dframe'); [t.box(0, z, 6, z + .10, -.05, .22, 'dframe') for z in (.68, 3.98)]; return t
def strip():
    t = T(6, 6.6, 13); 
    for z in (0, 3.3):
        t.box(0, z, 6, z + 1.15, -.3, 0, 'conc'); t.box(0, z + 1.12, 6, z + 1.2, 0, .07, 'alu'); t.box(0, z + 2.95, 6, z + 3.3, -.3, 0, 'conc'); t.box(0, z + 1.15, 6, z + 2.95, -.28, -.18, 'glass')
        for x in np.arange(0, 6.01, 1.0): t.box(x - .03, z + 1.15, x + .03, z + 2.95, -.2, -.08, 'alu')
        for x in (.0, 3.0): t.box(x - .15, z + 1.15, x + .15, z + 2.95, -.2, -.02, 'conc')
        t.box(0, z + 2.3, 6, z + 2.34, -.2, -.1, 'alu')
        for x in (1.5, 4.5): t.box(x - .008, z, x + .008, z + 1.1, -.01, .002, 'dark')
    t.box(5.85, 1.15, 6, 2.95, -.2, -.02, 'conc'); t.box(5.85, 4.45, 6, 6.25, -.2, -.02, 'conc'); return t
def brick():
    t = T(6, 6.6, 17); W = [(a, z, a + 1.2, z + 1.8) for z in (.9, 4.2) for a in (.9, 3.9)]; t.wall(W, 'mortar', -.012)
    for j, z in enumerate(np.arange(0, 6.6, .0825 * 1.0)):
        for i in range(-1, 24):
            x = i * .26 + (.13 if j % 2 else 0); a, b = max(0, x + .006), min(6, x + .254)
            if b <= a or any(b > w[0] and a < w[2] and z + .075 > w[1] and z < w[3] for w in W): continue
            t.box(a, z + .006, b, z + .076, -.05, t.r.uniform(-.003, .004), ('brick', 'brick', 'brick', 'wood')[t.r.randrange(4)] if t.r.random() < .25 else 'brick')
    for a, b, c, d in W: t.win(a, b, c, d, .22, nx=2); t.box(a - .12, d, c + .12, d + .26, -.05, .02, 'trim'); t.box(a - .1, b - .12, c + .1, b, -.05, .09, 'trim')
    return t
def pkin():
    t = T(6, 6.6, 19); W = [(a, z, a + .95, z + 2.15) for z in (.65, 3.95) for a in (.275, 1.775, 3.275, 4.775)]; t.wall(W, 'stone', -.18)
    for a, b, c, d in W: t.win(a, b, c, d, .40, nx=2, tr=.7, bar=.05); t.box(a - .02, b - .55, c + .02, b - .08, -.2, -.12, 'wall2'); t.box(a + .25, b - .45, c - .25, b - .18, -.2, -.08, 'trim')
    for x in np.arange(0, 6.01, 1.5): t.box(x - .20, 0, x + .20, 6.6, -.2, .14, 'stone'); t.box(x - .09, 0, x + .09, 6.6, .1, .20, 'trim')
    for z in np.arange(0, 6.6, .825): t.box(0, z, 6, z + .012, .0, .142, 'conc')
    return t
def church():
    t = T(6, 6.6, 23); W = [(2.25, .9, 3.75, 4.7)]; t.wall([(2.25, .9, 3.75, 5.45)], 'wall')
    for k in range(12): f = k / 12; w = .75 * math.sqrt(max(0, 1 - f * f)); t.box(2.25, 4.7 + k * .0625, 3 - w, 4.77 + k * .0625, -.45, 0, 'wall'); t.box(3 + w, 4.7 + k * .0625, 3.75, 4.77 + k * .0625, -.45, 0, 'wall')
    t.box(2.2, .9, 3.8, 5.5, -.5, -.38, 'glass')
    for x in (2.6, 3.0, 3.4): t.box(x - .02, .9, x + .02, 5.45, -.4, -.33, 'iron')
    for z in np.arange(1.3, 5.4, .55): t.box(2.25, z, 3.75, z + .035, -.4, -.33, 'iron')
    for q in ((2.05, .75, 2.25, 4.8), (3.75, .75, 3.95, 4.8), (2.0, .70, 4.0, .9)): t.box(*q, 0, .10, 'trim')
    for x in (0, 5.55): t.box(x, 0, x + .45, 6.6, 0, .22, 'trim')
    return t
def vert():
    t = T(6, 6.6, 29); t.box(0, 0, 6, 6.6, -.45, -.35, 'glass')
    for z in (0, 3.3): t.box(0, z, 6, z + .55, -.4, -.22, 'white')
    for x in np.arange(0, 6.01, .75): t.box(x - .11, 0, x + .11, 6.6, -.4, .10, 'white')
    return t
def shop():
    t = T(6, 4.2, 31); t.box(0, 0, 6, .35, -.3, 0, 'plinth'); t.box(0, 3.35, 6, 4.2, -.3, 0, 'wall'); t.box(0, 4.05, 6, 4.2, 0, .16, 'trim')
    for x0, k in ((.25, 0), (3.25, 1)):
        t.box(x0, .35, x0 + 2.5, 3.0, -.42, -.34, 'glass'); t.box(x0, 3.0, x0 + 2.5, 3.6, -.1, .07, ('sign', 'green')[k]); t.box(x0 + .35, 3.17, x0 + 1.9, 3.42, .07, .10, 'signl')
        for x in (x0, x0 + 1.6, x0 + 2.44): t.box(x, .1, x + .07, 3.0, -.36, -.24, 'dframe')
        t.box(x0, .35, x0 + 2.5, .43, -.36, -.24, 'dframe'); t.box(x0, 2.35, x0 + 2.5, 2.41, -.36, -.26, 'dframe'); t.box(x0 + 1.67, .02, x0 + 2.44, .6, -.4, -.33, 'glass'); t.box(x0 + 1.8, .9, x0 + 1.84, 1.7, -.3, -.22, 'alu')
    for x in (0, 2.75, 5.75): t.box(x, 0, x + (.5 if x == 2.75 else .25), 3.6, -.3, .04, 'wall')
    for i in range(13): t.box(.25, 3.02 - i * .045, 2.75, 3.06 - i * .045, 0, .10 + i * .07, 'awn')
    return t
def ground():
    t = T(6, 4.2, 37); W = [(.8, .95, 2.2, 3.25), (3.55, 0, 5.45, 3.35)]; t.wall(W, 'wall', 0)
    for z in np.arange(.55, 3.9, .42): t.box(0, z, 6, z + .035, -.05, .003, 'dark') if False else [t.box(a, z, b, z + .03, -.02, .004, 'conc') for a, b in ((0, .62), (2.38, 3.35), (5.65, 6))]
    t.win(*W[0], .25, nx=2); a, b, c, d = W[1]; t.box(a, 0, c, d, -.45, -.36, 'wood')
    for k in range(2):
        for z in (.25, 1.15, 2.05): x = a + .12 + k * .95; t.box(x, z, x + .72, z + .75, -.4, -.32, 'wood')
    t.box((a + c) / 2 - .02, 0, (a + c) / 2 + .02, 2.9, -.4, -.31, 'dark'); t.box(a, 2.85, c, d, -.40, -.33, 'glass')
    for q in ((a - .2, 0, a, d + .2), (c, 0, c + .2, d + .2), (a, d, c, d + .2)): t.box(*q, 0, .12, 'trim')
    t.box(0, 0, 3.35, .5, 0, .07, 'plinth'); t.box(5.65, 0, 6, .5, 0, .07, 'plinth'); t.box(0, 3.98, 6, 4.2, 0, .2, 'trim'); return t
def blank():
    t = T(6, 6.6, 41); t.box(0, 0, 6, 6.6, -.3, 0, 'wall'); [t.box(0, z, 6, z + .015, -.02, .002, 'conc') for z in (0, 3.3)]; return t
def tiles():
    t = T(3, 3, 43)
    for j in range(12):
        for i in range(15): x = i * .2; z = j * .25; [t.box(x + .01 + k * .02, z, x + .19 - k * .02, z + .27, -.1, .012 + .012 * k + t.r.uniform(-.004, .004), 'tile') for k in range(4)]
    t.box(0, 0, 3, 3, -.2, -.05, 'dark'); return t
def bitum():
    t = T(6, 6, 47); t.box(0, 0, 6, 6, -.3, 0, 'conc'); [t.box(x, 0, x + .10, 6, 0, .008, 'conc') for x in np.arange(0, 6, 1)]
    return t
L = [kam, soc, blok, curt, dark, strip, brick, pkin, church, vert, shop, ground, blank, tiles, bitum]

def render(i):
    t = L[i](); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; names = list(M); V, F, MI = [], [], []
    for ox in (-1, 0, 1):
        for oz in (-1, 0, 1):
            for x0, z0, x1, z1, d0, d1, m in t.b:
                if ox and not (x0 + ox * t.w < t.w + 1.2 and x1 + ox * t.w > -1.2): continue
                if oz and not (z0 + oz * t.h < t.h + 1.2 and z1 + oz * t.h > -1.2): continue
                X0, X1, Z0, Z1 = x0 + ox * t.w, x1 + ox * t.w, z0 + oz * t.h, z1 + oz * t.h; d1 += (ox * 3 + oz) * 3e-6; k = len(V)
                V += [(X0, -d0, Z0), (X1, -d0, Z0), (X1, -d0, Z1), (X0, -d0, Z1), (X0, -d1, Z0), (X1, -d1, Z0), (X1, -d1, Z1), (X0, -d1, Z1)]
                q = [(4, 5, 6, 7), (0, 4, 7, 3), (5, 1, 2, 6), (7, 6, 2, 3), (0, 1, 5, 4)]; F += [tuple(k + a for a in f) for f in q]; MI += [names.index(m)] * 5
    me = bpy.data.meshes.new('f'); me.from_pydata(V, [], F); mats = [bpy.data.materials.new(n) for n in names]; [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index', np.array(MI, np.int32)); me.update()
    sc.collection.objects.link(bpy.data.objects.new('f', me))
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = t.w; co = bpy.data.objects.new('c', c); co.location = (t.w / 2, -8, t.h / 2); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.render.resolution_x = sc.render.resolution_y = N
    sc.render.pixel_aspect_y = t.h / t.w if t.h >= t.w else 1; sc.render.pixel_aspect_x = 1 if t.h >= t.w else t.w / t.h
    if t.h > t.w: c.ortho_scale = t.h
    sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'PNG'; sc.cycles.pixel_filter_type = 'BOX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1
    for ps in ('col', 'nrm', 'msk', 'mk2'):
        for n, m in zip(names, mats):
            m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); C, ro, gl, ti = M[n]
            if ps == 'col':
                b = nt.nodes.new('ShaderNodeBsdfDiffuse'); no = nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 2.2; no.inputs['Detail'].default_value = 7; g = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(g.outputs['Position'], no.inputs['Vector'])
                mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .80 if gl < .5 else 1; mr.inputs['To Max'].default_value = 1.16 if gl < .5 else 1; nt.links.new(no.outputs[0], mr.inputs['Value'])
                vm = nt.nodes.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; vm.inputs[0].default_value = C; nt.links.new(mr.outputs[0], vm.inputs['Scale']); nt.links.new(vm.outputs[0], b.inputs[0]); nt.links.new(b.outputs[0], o.inputs[0])
            else:
                e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(e.outputs[0], o.inputs[0])
                if ps == 'nrm':
                    g = nt.nodes.new('ShaderNodeNewGeometry'); a = nt.nodes.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5, -.5, .5); a.inputs[2].default_value = (.5, .5, .5); nt.links.new(g.outputs['Normal'], a.inputs[0]); nt.links.new(a.outputs[0], e.inputs[0])
                else: e.inputs[0].default_value = (ro, gl, ti, 1)
        if ps == 'mk2': continue
        sc.cycles.samples = 48 if ps == 'col' else 8; sc.cycles.max_bounces = 2 if ps == 'col' else 0; sc.cycles.use_denoising = ps == 'col'
        sc.render.filepath = f'{RAW}/{i:02d}_{ps}.png'; bpy.ops.render.render(write_still=True)

def pack():
    from PIL import Image
    n = len(L); A, B, C = (Image.new('RGB', (N, N * n)) for _ in range(3)); rng = np.random.default_rng(1)
    for i in range(n):
        im = {k: np.asarray(Image.open(f'{RAW}/{i:02d}_{k}.png').convert('RGB')).astype(float) / 255 for k in ('col', 'nrm', 'msk')}
        c = np.clip(im['col'], 0, 1) ** (1 / 2.2); g = rng.normal(0, .012, c.shape[:2] + (1,)) * (1 - im['msk'][:, :, 1:2]); A.paste(Image.fromarray((np.clip(c + g, 0, 1) * 255).astype(np.uint8)), (0, N * i))
        # kamera: x=sağ, z=yukarı -> normal.x, normal.z
        nn = im['nrm']; q = np.dstack([nn[:, :, 0], nn[:, :, 2], im['msk'][:, :, 0]]); B.paste(Image.fromarray((q * 255).astype(np.uint8)), (0, N * i))
        C.paste(Image.fromarray((np.dstack([im['msk'][:, :, 1], im['msk'][:, :, 2], im['msk'][:, :, 1] * 0]) * 255).astype(np.uint8)), (0, N * i))
    A.save(f'{OUT}/fac_col.webp', quality=86, method=6); B.save(f'{OUT}/fac_nrm.webp', quality=88, method=6); C.save(f'{OUT}/fac_msk.webp', quality=80, method=6)
    W = Image.new('RGB', (5 * 300, 3 * 300)); [W.paste(A.crop((0, N * i, N, N * i + N)).resize((300, 300)), (i % 5 * 300, i // 5 * 300)) for i in range(n)]; W.save(f'{RAW}/sheet.png')
if __name__ == '__main__':
    if '--pack' in sys.argv: pack()
    else: [render(int(a)) for a in sys.argv[1:]]
