"""Overture Maps (OSM) -> assets/city.bin + city.json + surface.png

Kullanım: python3 fetch_map.py && python3 build_map.py
Koordinatlar: x = doğu, z = güney (three.js), metre. Merkez: Varşova Śródmieście.
"""
import json, math, os, sys, struct, zlib, heapq, collections, time
import numpy as np, shapely, pyarrow.parquet as pq
import shapely.ops as so
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.strtree import STRtree
import mapbox_earcut as earcut
from PIL import Image, ImageDraw

SRC = os.environ.get('MAP_SRC', os.path.join(os.path.dirname(__file__), 'raw'))
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
L0, P0 = 21.016, 52.2370
KX = 111320 * math.cos(math.radians(P0)); KY = 111250
CS = 240; NX, NY = 20, 14
X0, Y0 = -CS * NX / 2, -CS * NY / 2          # y = kuzey (z = -y)
WORLD = box(X0, Y0, -X0, -Y0)
T0 = time.time()
def log(*a): print(f'[{time.time()-T0:5.1f}s]', *a, flush=True)

def proj(g):
    return shapely.transform(shapely.force_2d(g), lambda c: np.column_stack([(c[:, 0] - L0) * KX, (c[:, 1] - P0) * KY]))
def load(name, cols=None):
    t = pq.read_table(f'{SRC}/{name}.parquet', columns=cols).to_pylist()
    gs = shapely.from_wkb([r['geometry'] for r in t]); gs = proj(gs)
    ok = shapely.intersects(gs, WORLD)
    out = []
    for r, g, k in zip(t, gs, ok):
        if k: r['g'] = g; out.append(r)
    return out
def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    if hasattr(g, 'geoms'): return [p for q in g.geoms for p in polys(q)]
    return []
def lines(g):
    if g is None or g.is_empty: return []
    if g.geom_type in ('LineString', 'LinearRing'): return [LineString(g.coords)]
    if hasattr(g, 'geoms'): return [p for q in g.geoms for p in lines(q)]
    return []
def name(r): return (r.get('names') or {}).get('primary') or ''
def h32(s): return zlib.crc32(s.encode())
def ll(lon, lat): return ((lon - L0) * KX, (lat - P0) * KY)
def tri(p):
    """Poligon -> (n,2) nokta, (m,3) üçgen (saat yönünün tersi)"""
    rings = [np.asarray(p.exterior.coords)[:-1]] + [np.asarray(i.coords)[:-1] for i in p.interiors]
    rings = [r for r in rings if len(r) >= 3]
    v = np.concatenate(rings); ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    ix = earcut.triangulate_float64(v, ends).reshape(-1, 3).astype(np.int64)
    a, b, c = v[ix[:, 0]], v[ix[:, 1]], v[ix[:, 2]]
    ar = (b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1]) - (b[:, 1]-a[:, 1])*(c[:, 0]-a[:, 0])
    ix[ar < 0] = ix[ar < 0][:, ::-1]
    return v, ix[np.abs(ar) > 1e-3]

# ------------------------------------------------------------------ yollar
seg = load('segment')
WID = dict(primary=(10.5, 15), secondary=(9.6, 13.5), tertiary=(7.2, 9.5), residential=(5.6, 7),
           unclassified=(6, 7), living_street=(5, 6), service=(3.8, 4.4), pedestrian=(5, 6))
roads = []
for r in seg:
    if r['subtype'] != 'road' or r['class'] not in WID or r['g'].geom_type != 'LineString': continue
    fl = {v for f in (r['road_flags'] or []) if f['between'] is None for v in f['values']}
    if 'is_under_construction' in fl: continue
    if r['class'] == 'service' and r['subclass'] in ('parking_aisle', 'driveway'): continue
    if r['class'] == 'pedestrian' and r['g'].length < 60: continue
    one = any(a['access_type'] == 'denied' and (a['when'] or {}).get('heading') == 'backward' and not (a['when'] or {}).get('mode')
              and not (a['when'] or {}).get('vehicle') for a in (r['access_restrictions'] or []))
    w = WID[r['class']][0 if one else 1]
    if 'is_link' in fl or r['subclass'] == 'link': w = min(w, 6)
    lv = [q['value'] for q in (r['level_rules'] or [])]
    if lv and min(lv) < -1 and r['class'] in ('service', 'residential'): continue
    roads.append(dict(g=r['g'], c=r['class'], one=one, w=w, n=name(r), tun='is_tunnel' in fl, id=r['id'],
                      con=[(c['connector_id'], c['at']) for c in r['connectors']], major=r['class'] in ('primary', 'secondary', 'tertiary')))
log('yol', len(roads))

# grafik: bağlayıcılar arası kenarlar
G = collections.defaultdict(list); NODE = {}
for i, r in enumerate(roads):
    if r['c'] in ('service', 'pedestrian'): continue
    L = r['g'].length; cs = sorted(r['con'], key=lambda c: c[1])
    for c, at in cs: NODE[c] = np.asarray(r['g'].interpolate(at * L).coords[0])
    for (a, s), (b, t) in zip(cs, cs[1:]):
        if t <= s: continue
        pen = {'primary': 1, 'secondary': 1, 'tertiary': 1.1}.get(r['c'], 2.2)
        d = (t - s) * L * pen
        G[a].append((b, d, i, s, t)); G[b].append((a, d * (3.5 if r['one'] else 1), i, t, s))
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
def route(pts):
    """Kılavuz çizgiyi izleyerek ana yollar üzerinden kapalı tur (yollar 10 m'de örneklenir)"""
    pts = np.array(pts); guide = shapely.LinearRing(pts); V, E = [], []
    for r in roads:
        if not r['major'] and r['c'] != 'residential' or r['g'].distance(guide) > 45: continue
        t = np.linspace(0, r['g'].length, max(2, int(r['g'].length / 10) + 1)); n0 = len(V)
        q = [r['g'].interpolate(x).coords[0] for x in t]; V += q
        pen = 1 if r['major'] else 1.6
        E += [(n0 + k, n0 + k + 1, pen) for k in range(len(q) - 1)]
        if r['one']: E[-len(q) + 1:] = [(a, b, -pen) for a, b, _ in E[-len(q) + 1:]]
    V = np.array(V); T = cKDTree(V); gd = shapely.distance(guide, shapely.points(V)); f = 1 + (gd / 12) ** 2
    I, J, W = [], [], []
    for a, b, p in E:
        d = math.dist(V[a], V[b]) * (f[a] + f[b]) / 2 + 1e-3
        I += [a, b]; J += [b, a]; W += [d * abs(p), d * abs(p) * (2.5 if p < 0 else 1)]
    pr = T.query_pairs(17, output_type='ndarray')
    for a, b in pr:
        d = (math.dist(V[a], V[b]) * 2.5 + 6) * (f[a] + f[b]) / 2; I += [a, b]; J += [b, a]; W += [d, d]
    M = coo_matrix((W, (I, J)), shape=(len(V),) * 2); key = {}
    from scipy.sparse import csr_matrix
    o = np.lexsort((W, J, I)); I, J, W = np.array(I)[o], np.array(J)[o], np.array(W)[o]
    k = np.r_[True, (np.diff(I) != 0) | (np.diff(J) != 0)]; M = csr_matrix((W[k], (I[k], J[k])), shape=(len(V),) * 2)
    keys = [int(np.argmin(np.hypot(*(V - p).T))) for p in pts]; out = []
    D, P = dijkstra(M, indices=keys, return_predecessors=True)
    for x in range(len(keys)):
        b = keys[(x + 1) % len(keys)]; path = []
        while b != keys[x]: path.append(b); b = P[x, b]
        out += [V[q] for q in reversed(path)]
    return np.array(out)
S = .42
def px(x, y): return ll(20.981 + x / (S * 111320 * math.cos(math.radians(52.2365))), 52.2525 - y / (S * KY))
def resample(p, step, closed=True):
    if closed: p = np.vstack([p, p[:1]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    k = np.r_[True, np.diff(d) > 1e-6]; p, d = p[k], d[k]
    n = int(round(d[-1] / step)); t = np.linspace(0, d[-1], n, endpoint=False)
    return np.column_stack([np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])])
def despike(p):
    """gidip dönen çıkıntıları temizle"""
    p = [tuple(q) for q in p]; ch = True
    while ch:
        ch = False; out = []
        for q in p:
            if len(out) >= 2 and math.dist(out[-2], q) < 0.6: out.pop(); ch = True; continue
            if out and math.dist(out[-1], q) < 0.05: continue
            out.append(q)
        p = out
    return np.array(p)
def smooth(p, sig):
    n = len(p); f = np.fft.fftfreq(n, 2.0); k = np.exp(-2 * (math.pi * f * sig) ** 2)
    return np.column_stack([np.fft.ifft(np.fft.fft(p[:, j]) * k).real for j in (0, 1)])
ROUTES = [
    dict(id='palac', name='Pałac Kultury', tr='Kültür Sarayı Turu', pts=[(870, 1062), (740, 1106), (612, 1150), (548, 1020), (508, 925), (620, 868), (700, 833), (785, 806), (830, 930), (868, 1035)]),
    dict(id='wisla', name='Mosty Wisły', tr='Vistül Köprüleri', pts=[(1150, 966), (1430, 868), (1740, 768), (1805, 742), (1720, 580), (1650, 440), (1540, 487), (1437, 556), (1355, 662), (1230, 730), (1135, 748), (1118, 708), (1055, 728), (1090, 850), (1135, 958)]),
    dict(id='stare', name='Stare Miasto', tr='Eski Şehir Gran Prix', pts=[(575, 380), (715, 306), (890, 275), (1000, 268), (1070, 230), (1255, 92), (1310, 170), (1420, 230), (1540, 350), (1645, 420), (1540, 487), (1437, 556), (1355, 662), (1230, 730), (1135, 748), (1118, 708), (920, 766), (790, 805), (738, 665), (683, 590), (680, 540), (640, 465)]),
]
tracks = []
for R in ROUTES:
    p = despike(route([px(*q) for q in R['pts']]))
    p = resample(p, 2.0); p = smooth(p, 10)
    def curv(p, h=3):
        a, b, c = np.roll(p, h, 0), p, np.roll(p, -h, 0)
        ar = np.abs((b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1]) - (b[:, 1]-a[:, 1])*(c[:, 0]-a[:, 0]))
        return 2 * ar / (np.hypot(*(b-a).T) * np.hypot(*(c-b).T) * np.hypot(*(c-a).T) + 1e-9)
    for it in range(80):
        p = resample(p, 2.0); k = curv(p)
        if k.max() < 1 / 16: break
        w = smooth(np.column_stack([k > 1 / 18] * 2).astype(float), 9)[:, :1]; w = np.clip(w * 2.5, 0, 1); p = p * (1 - w) + smooth(p, 6) * w
    # başlangıç: en uzun düzlüğün %55'i
    k = curv(resample(p, 4.0)); p = resample(p, 4.0); n = len(p); st = np.r_[k, k] < 1 / 260; best = (0, 0); run = 0
    for i, v in enumerate(st):
        run = run + 1 if v else 0
        if run > best[0] and run < n: best = (run, i)
    p = np.roll(p, -((best[1] - int(best[0] * .45)) % n), 0); log('en uzun düzlük', best[0] * 4, 'm')
    ring = shapely.LinearRing(p)
    d1 = np.roll(p, -1, 0) - p; a = np.unwrap(np.arctan2(d1[:, 1], d1[:, 0])); k = np.abs(np.roll(a, -1) - a); k = np.minimum(k, 2*math.pi-k) / 4
    log('parkur', R['id'], f'{ring.length:.0f} m', 'basit' if ring.is_simple else 'KENDİNİ KESİYOR', f'min yarıçap {1/curv(p,2).max():.1f} m')
    tracks.append(dict(R=R, p=p, ring=ring))
if '--routes' in sys.argv:
    im = Image.open(f'{SRC}/ov.png'); d = ImageDraw.Draw(im)
    for t, c in zip(tracks, ((255, 0, 80), (0, 255, 255), (160, 80, 255))):
        q = [((x/KX+L0-20.981)*S*111320*math.cos(math.radians(52.2365)), (52.2525-(y/KY+P0))*KY*S) for x, y in t['p']]
        d.line(q + q[:1], fill=c, width=5); d.ellipse([q[0][0]-9, q[0][1]-9, q[0][0]+9, q[0][1]+9], fill=(255, 255, 255))
    im.save(f'{SRC}/ov_routes.png'); sys.exit()

HALF = 7.0
corr = so.unary_union([t['ring'].buffer(HALF + .6) for t in tracks])

# ------------------------------------------------------------------ bina, su, yeşil
bld = load('building'); part = load('building_part')
wat = load('water'); lu = load('land_use'); land = load('land'); inf = load('infrastructure')
river = so.unary_union([p for r in wat if r['class'] in ('river', 'canal') for p in polys(r['g'])]).intersection(WORLD.buffer(50))
river = so.unary_union([p for p in polys(river) if p.area > 3000]).simplify(1.0)
pond = so.unary_union([p for r in wat if r['class'] in ('pond', 'water', 'basin', 'lake', 'reservoir', 'reflecting_pool') for p in polys(r['g'].buffer(0)) if p.area > 60]).simplify(.4).difference(river.buffer(1))
allb = so.unary_union([shapely.make_valid(r['g']) for r in bld if not r['is_underground']])
maj = so.unary_union([r['g'].buffer(r['w'] / 2) for r in roads if r['major'] or r['tun']])
mino = so.unary_union([r['g'].buffer(r['w'] / 2) for r in roads if not (r['major'] or r['tun'] or r['c'] == 'pedestrian')]).difference(allb.buffer(.6))
road = so.unary_union([maj, mino, corr]).buffer(2.5, quad_segs=4).buffer(-4.0, quad_segs=4).buffer(1.5, quad_segs=4)
road = road.simplify(.12).intersection(WORLD)
road = so.unary_union([p for p in polys(road) if p.area > 60])
main = so.unary_union([maj, corr])
bridge = road.intersection(river).buffer(3.2, join_style='mitre').intersection(road.buffer(3.2)).intersection(river.buffer(.5))
ground = WORLD.difference(river.difference(bridge)).difference(pond)
ground = so.unary_union([p for p in polys(ground) if p.area > 20])
log('yol/köprü poligonları', f'{road.area/1e6:.2f} km²', len(polys(bridge)))
gsel = {'grass', 'park', 'garden', 'meadow', 'flowerbed', 'cemetery', 'allotments', 'pitch'}
GP = [shapely.make_valid(r['g']) for r in lu if r['class'] in gsel] + [shapely.make_valid(r['g']) for r in land if r['class'] in ('wood', 'forest', 'scrub', 'grassland', 'grass', 'shrubbery')]
GP = [p for g in GP for p in polys(g)]
FP = [r['g'].buffer(1.5) for r in seg if r['class'] in ('footway', 'path', 'cycleway', 'pedestrian', 'steps') and r['g'].geom_type == 'LineString']
OLD = box(*ll(21.0075, 52.2462), *ll(21.0165, 52.2530))
CP = [p for r in lu if r['class'] in ('plaza', 'pedestrian') for p in polys(r['g'])] + [OLD]
BP = [p for r in bld if not r['is_underground'] for p in polys(shapely.make_valid(r['g']))]
TG, TF, TC, TB = STRtree(GP), STRtree(FP), STRtree(CP), STRtree(BP)
def cell(ij):
    i, j = ij; b = box(X0 + i * CS, Y0 + j * CS, X0 + (i + 1) * CS, Y0 + (j + 1) * CS); pad = b.buffer(6, join_style='mitre')
    un = lambda T, L: so.unary_union([L[k] for k in T.query(pad, 'intersects')]).intersection(pad)
    rd = road.intersection(pad.buffer(6)); bb = un(TB, BP); gr = ground.intersection(pad)
    g = un(TG, GP).difference(so.unary_union([un(TF, FP), rd.buffer(3, quad_segs=2), bb.buffer(.4)])).intersection(gr).buffer(-.6).buffer(.6, quad_segs=3).simplify(.5)
    g = so.unary_union([p for p in polys(g) if p.area > 40])
    c = un(TC, CP).intersection(gr).difference(rd).difference(g).simplify(.4).difference(rd)
    inner = bb.difference(main.buffer(1).intersection(pad)).buffer(-1.0).simplify(.5)
    p = gr.difference(rd).difference(g).difference(c).difference(inner)
    return [q.intersection(b) for q in (g, c.difference(inner), p)]
import multiprocessing as mp
with mp.get_context('fork').Pool(4) as pool: CE = pool.map(cell, [(i, j) for i in range(NX) for j in range(NY)], chunksize=8)
green = MultiPolygon([p for c in CE for p in polys(c[0]) if p.area > 1]); log('yeşil', f'{green.area/1e6:.2f} km²')

# ------------------------------------------------------------------ çizgiler
cnt = collections.Counter()
for r in roads:
    if r['c'] in ('service', 'pedestrian'): continue
    for c, at in r['con']: cnt[c] += 1 if at in (0.0, 1.0) else 2
junc = [Point(NODE[c]).buffer(11) for c, n in cnt.items() if n >= 3 and c in NODE]
jz = so.unary_union(junc)
def strip(a, b, n, w):
    q = n * w / 2; return np.array([a - q, b - q, b + q, a + q])
marks = []      # (dörtgen, tür)
def dash(ls, off, w, on, gap):
    for l in lines(ls.difference(jz)):
        l = l.simplify(.15)
        if off: l = l.offset_curve(off)
        for l in lines(l):
            s = 0; L = l.length
            while s + .5 < L:
                e = min(s + (on if gap else 12), L); a, b = (np.array(l.interpolate(t).coords[0]) for t in (s, e)); d = b - a; n = np.hypot(*d)
                if n > .3: d /= n; marks.append((strip(a, b, np.array([-d[1], d[0]]), w), 0))
                s = e + gap
for r in roads:
    if not r['major'] or r['g'].length < 14: continue
    w, g = r['w'], r['g']
    if r['one']:
        n = max(1, round(w / 3.3))
        for k in range(1, n): dash(g, -w / 2 + w * k / n, .14, 3, 5)
    else:
        n = max(1, round(w / 2 / 3.3))
        if w > 11: dash(g, .14, .13, 0, 0); dash(g, -.14, .13, 0, 0)
        else: dash(g, 0, .14, 4, 4)
        for sgn in (1, -1):
            for k in range(1, n): dash(g, sgn * w / 2 * k / n, .14, 3, 5)
mj = [r for r in roads if r['c'] in ('primary', 'secondary', 'tertiary', 'residential')]; tree = STRtree([r['g'] for r in mj])
nz = 0
for x in inf:
    if x['class'] != 'crossing' or x['g'].geom_type != 'Point': continue
    i = tree.nearest(x['g']); r = mj[i]
    if r['g'].distance(x['g']) > 1.2: continue
    s = r['g'].project(x['g']); a, b = (np.array(r['g'].interpolate(max(0, min(r['g'].length, s + e))).coords[0]) for e in (-1, 1))
    d = b - a; m = np.hypot(*d)
    if m < .5: continue
    d /= m; n = np.array([-d[1], d[0]]); c = np.array(r['g'].interpolate(s).coords[0]); nz += 1
    k = int(r['w'] / 2 / 1.0)
    for j in range(-k, k + 1): marks.append((strip(c + n * j - d * 1.8, c + n * j + d * 1.8, n, .5), 0))
log('çizgi', len(marks), 'yaya geçidi', nz)
rails = []
for r in seg:
    if r['subtype'] == 'rail' and r['class'] == 'tram' and not any('is_tunnel' in (f['values'] or []) for f in (r['rail_flags'] or [])):
        rails.append(r['g'])
nr = 0
for g in rails:
    for l in lines(g.simplify(.08)):
        for off in (.72, -.72):
            for q in lines(l.offset_curve(off)):
                c = np.asarray(q.coords)
                for a, b in zip(c, c[1:]):
                    L = math.dist(a, b)
                    if L < .2: continue
                    m = max(1, int(L // 60) + 1); d = (b - a) / L
                    for k in range(m): marks.append((strip(a + (b-a)*k/m, a + (b-a)*(k+1)/m, np.array([-d[1], d[0]]), .09), 1)); nr += 1
log('tramvay rayı', nr)

# ------------------------------------------------------------------ zemin parçaları
prep = {}
def cells(g):
    x0, y0, x1, y1 = g.bounds
    for i in range(max(0, int((x0 - X0) // CS)), min(NX - 1, int((x1 - X0) // CS)) + 1):
        for j in range(max(0, int((y0 - Y0) // CS)), min(NY - 1, int((y1 - Y0) // CS)) + 1): yield i, j
chunk = [dict(gv=[], gi=[], n=0, curb=[], skirt=[], wall=[]) for _ in range(NX * NY)]
def q16(v, i, j):  # parça içi u16 (1/250 m)
    return np.clip(np.round((v - [X0 + i * CS, Y0 + j * CS]) * 250 + 1000), 0, 65535).astype(np.uint16)
def add(c, v, ix, mat):
    c['gv'].append(np.column_stack([v, np.full(len(v), mat, np.uint16)])); c['gi'].append(ix + c['n']); c['n'] += len(v)
for k, c in enumerate(CE):
    for mat, g in ((2, c[0]), (3, c[1]), (1, c[2])):
        for p in polys(g):
            if p.area < .05: continue
            v, ix = tri(p)
            if len(ix): add(chunk[k], q16(v, k // NY, k % NY), ix, mat)
for mat, g in ((0, road),):
    ps = polys(g); st = STRtree(ps); shapely.prepare(ps)
    for i in range(NX):
        for j in range(NY):
            b = box(X0 + i * CS, Y0 + j * CS, X0 + (i + 1) * CS, Y0 + (j + 1) * CS)
            for k in st.query(b, 'intersects'):
                for p in polys(ps[k].intersection(b)):
                    if p.area < .05: continue
                    v, ix = tri(p)
                    if len(ix): add(chunk[i * NY + j], q16(v, i, j), ix, mat)
for q, t in marks:
    c = q.mean(0); i, j = int((c[0] - X0) // CS), int((c[1] - Y0) // CS)
    if 0 <= i < NX and 0 <= j < NY:
        ar = (q[1]-q[0])[0]*(q[2]-q[0])[1]-(q[1]-q[0])[1]*(q[2]-q[0])[0]
        add(chunk[i * NY + j], q16(q, i, j), np.array([[0, 1, 2], [0, 2, 3]] if ar > 0 else [[0, 2, 1], [0, 3, 2]]), 4 + t)
def segs(ls, key, maxlen=60):
    for l in lines(ls):
        c = np.asarray(l.coords)
        for a, b in zip(c, c[1:]):
            m = (a + b) / 2; i, j = int((m[0] - X0) // CS), int((m[1] - Y0) // CS)
            if 0 <= i < NX and 0 <= j < NY and math.dist(a, b) > .05:
                chunk[i * NY + j][key].append(np.concatenate([q16(np.array([a]), i, j)[0], q16(np.array([b]), i, j)[0]]))
grid = shapely.MultiLineString([[(X0 + i * CS, Y0), (X0 + i * CS, -Y0)] for i in range(NX + 1)] + [[(X0, Y0 + j * CS), (-X0, Y0 + j * CS)] for j in range(NY + 1)])
def oriented(g):
    return shapely.MultiPolygon([shapely.geometry.polygon.orient(p) for p in polys(g)])
def bnd(g): return shapely.MultiLineString([r for p in polys(oriented(g)) for r in [p.exterior, *p.interiors]])
rb = bnd(road)
segs(rb.difference(river).difference(WORLD.boundary.buffer(.5)).difference(grid.buffer(.01)), 'curb')
gb = bnd(ground).difference(WORLD.boundary.buffer(.5)).difference(grid.buffer(.01))
brz = bridge.buffer(.3)
segs(gb.difference(brz), 'skirt'); 
bedge = gb.intersection(brz); segs(bedge, 'wall')
log('zemin üçgen', sum(sum(len(i) for i in c['gi']) for c in chunk), 'köşe', sum(c['n'] for c in chunk))

# ------------------------------------------------------------------ binalar
roof_v, B = [], []
sub = collections.defaultdict(list)
for p in part: sub[p['building_id']].append(p)
S_KAM, S_SOC, S_BLOK, S_CURT, S_DARK, S_STRIP, S_BRICK, S_PKIN, S_CHURCH, S_VERT = range(10)
def col(s, d=None):
    if s and s.startswith('#') and len(s) == 7: return tuple(int(s[i:i+2], 16) for i in (1, 3, 5))
    return d
KAM = [(232, 214, 178), (222, 190, 140), (214, 170, 130), (205, 196, 180), (190, 150, 120), (226, 205, 190), (200, 205, 190), (235, 228, 214), (210, 160, 115), (180, 175, 165)]
SOC = [(214, 206, 190), (200, 192, 176), (222, 214, 200), (190, 184, 172)]
BLK = [(226, 222, 214), (214, 200, 180), (205, 212, 214), (230, 214, 190), (200, 200, 198)]
PKiN = [r for r in bld if name(r) == 'Pałac Kultury i Nauki'][0]
STAD = [r for r in bld if r['class'] == 'stadium' and r['g'].area > 60000]
log('stadyum', [(name(r), r['g'].area, r['height']) for r in STAD])
old = shapely.prepare(OLD) or OLD
mainp = main.buffer(.8); shapely.prepare(mainp)
def style(r, H, area):
    h = h32(r['id']); mat = r['facade_material']; c = r['class']; x, y = r['g'].centroid.coords[0]
    if r is PKiN or r.get('building_id') == PKiN['id']: return S_PKIN, (222, 206, 172)
    if r['subtype'] == 'religious' or c in ('church', 'cathedral', 'chapel'): return (S_BRICK if mat == 'brick' else S_CHURCH), (226, 212, 186)
    if mat == 'glass': return (S_CURT, S_DARK)[h % 2], (255, 255, 255)
    if mat == 'brick': return S_BRICK, (255, 235, 225)
    if H > 48: return (S_CURT, S_DARK, S_VERT, S_CURT)[h % 4], (255, 255, 255)
    if OLD.contains(Point(x, y)): return S_KAM, KAM[h % len(KAM)]
    if c in ('office', 'commercial', 'retail', 'hotel') or r['subtype'] in ('commercial', 'civic', 'medical'):
        if H > 20: return (S_STRIP, S_CURT, S_VERT, S_SOC)[h % 4], SOC[h // 7 % 4]
        return (S_STRIP, S_SOC, S_KAM)[h % 3], SOC[h // 7 % 4]
    if H > 26 and (r['subtype'] == 'residential' or c == 'apartments'): return S_BLOK, BLK[h % len(BLK)]
    if H > 14: return ((S_KAM, S_SOC, S_KAM, S_BLOK) if x < 1100 else (S_KAM, S_BLOK, S_BRICK, S_KAM))[h % 4], (KAM + SOC)[h // 5 % 14]
    return (S_KAM, S_BLOK, S_SOC)[h % 3], BLK[h % len(BLK)]
RED = [(150, 74, 52), (160, 86, 60), (138, 66, 50), (120, 60, 48)]
def emit(r, g, z0, H, rs, rh, st, tint, rcol):
    h = h32(r['id'])
    for p in polys(g):
        p = shapely.make_valid(p.simplify(.35 if p.area > 80 else .15))
        for p in polys(p):
            if p.area < 5: continue
            if mainp.intersects(p):
                q = p.difference(mainp).buffer(-.5, join_style='mitre').buffer(.5, join_style='mitre')
                for p2 in polys(q):
                    if p2.area > 25: one(r, p2, z0, H, 'flat', 0, st, tint, rcol, h)
            else: one(r, p, z0, H, rs, rh, st, tint, rcol, h)
def one(r, p, z0, H, rs, rh, st, tint, rcol, h):
    p = shapely.geometry.polygon.orient(p); cx, cy = p.centroid.coords[0]
    i, j = int((cx - X0) // CS), int((cy - Y0) // CS)
    if not (0 <= i < NX and 0 <= j < NY): return
    eave = max(z0 + .3, H - rh) if rs != 'flat' else H
    V, I = [], []
    def put(v2, z, ix):
        n = sum(len(a) for a in V); V.append(np.column_stack([v2, np.broadcast_to(z, len(v2))])); I.append(np.asarray(ix) + n)
    if rs == 'flat':
        v, ix = tri(p); put(v, H, ix)
    elif rs == 'pyramidal':
        c = np.asarray(p.exterior.coords)[:-1]; n = len(c)
        put(np.vstack([c, [[cx, cy]]]), np.r_[np.full(n, eave), H], [(k, (k + 1) % n, n) for k in range(n)])
    elif rs in ('dome', 'onion', 'round') and p.area < 8000:
        c = np.asarray(p.exterior.coords)[:-1]; n = len(c); R = 6; m = np.array([cx, cy]); prof = []
        for k in range(R):
            a = k / R * math.pi / 2; s = math.cos(a); zz = math.sin(a)
            if rs == 'onion': s = [1, 1.18, 1.05, .6, .25, .1][k]; zz = [0, .2, .42, .62, .75, .85][k]
            prof.append(np.column_stack([m + (c - m) * s, np.full(n, eave + (H - eave) * zz)]))
        V.append(np.vstack(prof + [[[cx, cy, H]]]))
        I.append(np.array([t for k in range(R - 1) for e in range(n) for t in ((k*n+e, k*n+(e+1) % n, (k+1)*n+(e+1) % n), (k*n+e, (k+1)*n+(e+1) % n, (k+1)*n+e))] + [((R-1)*n+e, (R-1)*n+(e+1) % n, R*n) for e in range(n)]))
    else:      # kırma/beşik çatı: içe ofset halka
        mr = p.minimum_rotated_rectangle; e = np.asarray(mr.exterior.coords); w = min(math.dist(e[0], e[1]), math.dist(e[1], e[2]))
        d = min(w * .42, 5.5 if rs != 'mansard' else 2.2); inn = p.buffer(-d, join_style='mitre')
        while (inn.is_empty or len(polys(inn)) != 1) and d > .8: d *= .7; inn = p.buffer(-d, join_style='mitre')
        if inn.is_empty or len(polys(inn)) != 1 or len(p.interiors): v, ix = tri(p); put(v, H, ix); eave = H
        else:
            inn = polys(inn)[0].simplify(.2); ring = Polygon(p.exterior, [inn.exterior]); v, ix = tri(ring); ne = len(p.exterior.coords) - 1
            put(v, np.r_[np.full(ne, eave), np.full(len(v) - ne, H)], ix); v, ix = tri(inn); put(v, H, ix)
    V = np.vstack(V); I = np.vstack(I).astype(np.uint16)
    B.append(dict(i=i, j=j, z0=z0, eave=eave, st=st, tint=tint, rcol=rcol, rings=[np.asarray(q.coords)[:-1] for q in [p.exterior, *p.interiors]], V=V, I=I, h=h, poly=p, flat=rs == 'flat', gf=z0 < 1))
def hgt(r, area):
    if r['height']: return r['height']
    if r['num_floors']: return r['num_floors'] * 3.25 + 1.2
    c = r['class']
    if c in ('garage', 'garages', 'outbuilding', 'shed', 'service', 'kiosk', 'roof', 'carport'): return 3.2
    if area < 60: return 3.5
    return 7 + h32(r['id']) % 9
for r in bld:
    if r['is_underground'] or any(r is q for q in STAD): continue
    g = r['g']; a = g.area; H = hgt(r, a)
    ps = [p for p in sub.get(r['id'], []) if not p['is_underground'] and (p['height'] or p['num_floors'])]
    st, tint = style(r, H, a); tint = col(r['facade_color'], tint)
    if ps:
        cov = so.unary_union([shapely.make_valid(p['g']) for p in ps])
        for p in ps:
            ph = p['height'] or hgt(p, p['g'].area); z0 = p['min_height'] or 0; rs = p['roof_shape'] or 'flat'
            q = dict(p); s2, t2 = (st, tint) if st in (S_PKIN, S_CHURCH, S_BRICK) else style({**r, 'height': ph}, max(ph, H), a)
            t2 = col(p['facade_color'], t2 if s2 != st else tint)
            if s2 in (S_CURT, S_DARK, S_VERT): t2 = tuple(int(150 + .41 * c) for c in t2)
            rh = p['roof_height'] or (min(4, (ph - z0) * .5) if rs != 'flat' else 0)
            if rs in ('skillion', 'round', 'saltbox'): rs = 'flat'
            emit(p, p['g'], z0, ph, rs, min(rh, ph - z0), s2, t2, col(p['roof_color'], (110, 108, 106)))
        if cov.area < a * .75: emit(r, g.difference(cov.buffer(.2)), 0, min(H, 15), 'flat', 0, st, tint, (110, 108, 106))
        continue
    h = h32(r['id']); rs = r['roof_shape']; rh = r['roof_height']
    tiled = st in (S_KAM, S_CHURCH) and H < 24 and a < 1600 and (OLD.contains(g.centroid) or h % 5 < 2)
    if rs is None: rs = 'hipped' if tiled else 'flat'
    if rs in ('skillion', 'round', 'saltbox'): rs = 'flat'
    if st == S_CHURCH and H < 16 and a > 200: H = 20
    if rs != 'flat': rh = rh or 3.6; H = H + (0 if r['height'] else rh * .7)
    emit(r, g, r['min_height'] or 0, H, rs, min(rh or 0, H * .6), st, tint, col(r['roof_color'], RED[h % 4] if rs != 'flat' else (96 + h % 40,) * 3))
log('bina gövdesi', len(B), 'duvar', sum(len(q) for b in B for q in b['rings']), 'çatı üçgen', sum(len(b['I']) for b in B))
if STAD: stad = max(STAD, key=lambda r: r['g'].area)['g']
sc = stad.centroid.coords[0]; sr = stad.minimum_rotated_rectangle; e = np.asarray(sr.exterior.coords); l1, l2 = math.dist(e[0], e[1]), math.dist(e[1], e[2])
ax = (e[1] - e[0]) if l1 > l2 else (e[2] - e[1]); stadium = dict(x=sc[0], z=-sc[1], a=max(l1, l2) / 2, b=min(l1, l2) / 2, rot=math.atan2(ax[1], ax[0]))
log('stadyum', stadium)

# ------------------------------------------------------------------ ağaç & lamba
solid = so.unary_union([b['poly'] for b in B if b['z0'] < 3] + [stad]).buffer(.8)
rng = np.random.default_rng(7)
pts = np.array([r['g'].coords[0] for r in land if r['class'] == 'tree' and r['g'].geom_type == 'Point'])
wood = so.unary_union([p for r in land if r['class'] in ('wood', 'forest') for p in polys(shapely.make_valid(r['g']))]).intersection(WORLD)
ex = []
for p in polys(wood):
    n = int(p.area / 110); x0, y0, x1, y1 = p.bounds; q = rng.uniform((x0, y0), (x1, y1), (int(n * 2.2) + 1, 2))
    ex.append(q[shapely.contains_xy(p, q[:, 0], q[:, 1])][:n])
pts = np.vstack([pts] + ex)
P = shapely.points(pts); bad = shapely.union_all([road.buffer(1.0), solid, river]); shapely.prepare(bad); keep = ~shapely.intersects(bad, P)
rn = road.buffer(45); shapely.prepare(rn); nr_ = shapely.intersects(rn, P); keep &= nr_ | (rng.random(len(pts)) < .45)
pts = pts[keep]; key = np.unique((pts // 3.6).astype(int), axis=0, return_index=True)[1]; trees = pts[np.sort(key)]
lamps = np.array([r['g'].coords[0] for r in inf if r['class'] == 'street_lamp' and r['g'].geom_type == 'Point'])
# lambasız ana yollara lamba ekle
lt = STRtree(shapely.points(lamps)); add_l = []
for r in roads:
    if not r['major'] or r['g'].length < 30: continue
    for s in np.arange(15, r['g'].length, 34):
        a, b = (np.array(r['g'].interpolate(t).coords[0]) for t in (s - 1, s)); d = (b - a) / (np.hypot(*(b - a)) + 1e-9)
        q = b + np.array([d[1], -d[0]]) * (r['w'] / 2 + 1.0)
        if not len(lt.query(Point(q).buffer(22), 'intersects')): add_l.append(q)
add_l = np.array(add_l); k = np.unique((add_l // 16).astype(int), axis=0, return_index=True)[1]; lamps = np.vstack([lamps, add_l[k]])
P = shapely.points(lamps); bad = shapely.union_all([road.buffer(.35), river.difference(bridge), solid]); shapely.prepare(bad)
rn2 = road.buffer(9); shapely.prepare(rn2); lamps = lamps[~shapely.intersects(bad, P) & shapely.intersects(rn2, P)]
_, k = shapely.STRtree([road]).nearest(shapely.points(lamps)) if False else (0, 0)
npx = np.array([so.nearest_points(road_b, Point(q))[0].coords[0] for road_b in [rb] for q in lamps]) if len(lamps) < 9000 else lamps
ang = np.arctan2(-(npx - lamps)[:, 1], (npx - lamps)[:, 0])
sigs = np.array([r['g'].coords[0] for r in inf if r['class'] == 'traffic_signals' and r['g'].geom_type == 'Point'])
log('ağaç', len(trees), 'lamba', len(lamps), 'sinyal', len(sigs))

# ------------------------------------------------------------------ çarpışma
wall = []
def addseg(c, closed=True):
    c = np.asarray(c); n = len(c)
    for k in range(n if closed else n - 1): wall.append((*c[k], *c[(k + 1) % n]))
low = so.unary_union([b['poly'] for b in B if b['z0'] < 2 and b['poly'].area > 12]).simplify(.4)
for p in polys(low):
    addseg(np.asarray(p.exterior.coords)[:-1])
t = np.linspace(0, 2 * math.pi, 49)[:-1]; co, si = math.cos(stadium['rot']), math.sin(stadium['rot'])
addseg([(sc[0] + stadium['a'] * math.cos(a) * co - stadium['b'] * math.sin(a) * si, sc[1] + stadium['a'] * math.cos(a) * si + stadium['b'] * math.sin(a) * co) for a in t])
for l in lines(so.linemerge(bnd(ground).difference(WORLD.boundary.buffer(.5)))): addseg(l.simplify(.4).coords, False)
bx = WORLD.buffer(-4).exterior.coords; addseg(np.asarray(bx)[:-1])
wall = np.array(wall); wall = wall[(np.abs(wall[:, [0, 2]]) < -X0).all(1) & (np.abs(wall[:, [1, 3]]) < -Y0).all(1)]
log('duvar parçası', len(wall))

# ------------------------------------------------------------------ yüzey haritası (2 m/piksel): R=tür
RS = 2; im = Image.new('L', (int(CS * NX / RS), int(CS * NY / RS)), 60); d = ImageDraw.Draw(im)
def paint(g, v):
    for p in polys(g):
        d.polygon([((x - X0) / RS, (-Y0 - y) / RS) for x, y in p.exterior.coords], fill=v)
def paint2(g, v):  # delikli
    m = Image.new('1', im.size, 0); dd = ImageDraw.Draw(m)
    for p in polys(g):
        dd.polygon([((x - X0) / RS, (-Y0 - y) / RS) for x, y in p.exterior.coords], fill=1)
        for q in p.interiors: dd.polygon([((x - X0) / RS, (-Y0 - y) / RS) for x, y in q.coords], fill=0)
    im.paste(v, mask=m)
paint2(green, 120); paint2(road, 0)
paint2(river.difference(bridge), 240); paint(pond, 240)
for b in B:
    if b['z0'] < 3: paint(b['poly'], 180)
im.save(f'{OUT}/surface.png', optimize=True)

# ------------------------------------------------------------------ trafik ağı (serbest sürüş)
nodes, edges, nid = [], [], {}
def node(c):
    if c not in nid: nid[c] = len(nodes); nodes.append(NODE[c])
    return nid[c]
for r in roads:
    if not r['major']: continue
    L = r['g'].length; cs = sorted(r['con'], key=lambda c: c[1])
    for (a, s), (b, t) in zip(cs, cs[1:]):
        if (t - s) * L < 1: continue
        c = np.asarray(so.substring(r['g'], s * L, t * L).simplify(.6).coords)
        if WORLD.buffer(-15).contains(LineString(c)): edges.append((node(a), node(b), r['one'], r['w'], c))
names = [dict(n=k, x=round(float(v[0])), z=round(-float(v[1]))) for k, v in {}.items()]
lab = collections.defaultdict(list)
for r in roads:
    if r['n'] and r['c'] in ('primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified'):
        for s in np.arange(min(20, r['g'].length / 2), r['g'].length, 60): lab[r['n']].append(r['g'].interpolate(s).coords[0])

# ------------------------------------------------------------------ köprü ayakları, pilon, yarış çizgisi
piers = []
for r in inf:
    if r['class'] != 'bridge_support': continue
    g = r['g'].buffer(1.0) if r['g'].geom_type != 'Polygon' else r['g']
    if not g.intersects(river) or g.area > 900: continue
    e = np.asarray(g.minimum_rotated_rectangle.exterior.coords); a, b = e[1] - e[0], e[2] - e[1]; c = (e[0] + e[2]) / 2
    piers.append([c[0], -c[1], np.hypot(*a), np.hypot(*b), math.atan2(a[1], a[0])])
A, Bq = np.array(ll(21.0313, 52.24065)), np.array(ll(21.0375, 52.24328)); pc = A + (Bq - A) * .60
pylon = dict(x=pc[0], z=-pc[1], rot=math.atan2(*(Bq - A)[::-1]), span=170)
log('köprü ayağı', len(piers))
from scipy.sparse import diags, vstack as spv, eye
from scipy.optimize import lsq_linear
def raceline(p, lim):
    n = len(p); t = np.roll(p, -1, 0) - np.roll(p, 1, 0); t /= np.hypot(*t.T)[:, None]; nn = np.column_stack([-t[:, 1], t[:, 0]])
    h = 3; import scipy.sparse as sp
    I = sp.eye(n, format='csr'); R = lambda k: sp.csr_matrix((np.ones(n), (np.arange(n), (np.arange(n) + k) % n)), shape=(n, n)); D2 = R(h) - 2 * I + R(-h); D1 = (R(1) - I) * .35
    A = sp.vstack([D2 @ sp.diags(nn[:, 0]), D2 @ sp.diags(nn[:, 1]), D1, I * .004]).tocsr(); b = np.r_[-(D2 @ p[:, 0]), -(D2 @ p[:, 1]), np.zeros(2 * n)]
    return lsq_linear(A, b, bounds=(-lim, lim), max_iter=60, lsmr_tol='auto').x
for t in tracks: t['off'] = raceline(t['p'], HALF - 1.75); log('yarış çizgisi', t['R']['id'], f"{np.abs(t['off']).max():.1f} m")

# ------------------------------------------------------------------ yazım
blob = bytearray(); meta = {}
def put(key, a, dt):
    a = np.asarray(a).astype(dt).ravel()
    while len(blob) % 4: blob.append(0)
    meta[key] = [len(blob), len(a), np.dtype(dt).str[1:]]; blob.extend(a.tobytes())
ch = []; off = [0, 0]; GV, GI, CU, SK, WA = [], [], [], [], []; o = dict(v=0, i=0, c=0, s=0, w=0)
for c in chunk:
    gv = np.vstack(c['gv']) if c['gv'] else np.zeros((0, 3), np.uint16); gi = np.vstack(c['gi']) if c['gi'] else np.zeros((0, 3), int)
    cu, sk, wa = (np.array(c[k]).reshape(-1, 4) for k in ('curb', 'skirt', 'wall'))
    ch.append([o['v'], len(gv), o['i'], gi.size, o['c'], len(cu), o['s'], len(sk), o['w'], len(wa)])
    GV.append(gv); GI.append(gi); CU.append(cu); SK.append(sk); WA.append(wa)
    o['v'] += len(gv); o['i'] += gi.size; o['c'] += len(cu); o['s'] += len(sk); o['w'] += len(wa)
put('gv', np.vstack(GV), '<u2'); put('gi', np.vstack(GI), '<u4'); put('curb', np.vstack(CU), '<u2'); put('skirt', np.vstack(SK), '<u2'); put('bedge', np.vstack(WA), '<u2')
put('chunks', ch, '<u4')
B.sort(key=lambda b: b['i'] * NY + b['j'])
bh, bp, bv, bi = [], [], [], []; np_, nv, ni = 0, 0, 0
for b in B:
    rl = [len(q) for q in b['rings']][:1 + 3]; pts_ = np.vstack(b['rings'][:4])
    bh.append([b['i'] * NY + b['j'], round(b['z0'] * 50), round(b['eave'] * 50), b['st'] | (b['flat'] << 4) | (b['gf'] << 5), *[int(c) for c in b['tint'][:3]], *[int(c) for c in b['rcol'][:3]],
               *(rl + [0] * (4 - len(rl))), len(b['V']), b['I'].size, b['h'] & 0xffff, 0])
    bp.append(np.clip(np.round((pts_ - [X0 + b['i'] * CS, Y0 + b['j'] * CS]) * 50), -32768, 32767))
    bv.append(np.column_stack([np.clip(np.round((b['V'][:, :2] - [X0 + b['i'] * CS, Y0 + b['j'] * CS]) * 50), -32768, 32767), np.round(b['V'][:, 2] * 50)])); bi.append(b['I'].ravel())
put('bh', bh, '<u2'); put('bp', np.vstack(bp), '<i2'); put('bv', np.vstack(bv), '<i2'); put('bi', np.concatenate(bi), '<u2')
put('trees', trees * [1, -1], '<f4'); put('lamps', np.column_stack([lamps * [1, -1], ang]), '<f4'); put('sigs', sigs * [1, -1], '<f4')
put('wall', wall * [1, -1, 1, -1], '<f4')
put('nodes', np.array(nodes) * [1, -1], '<f4'); eh = []; ep = []; k = 0
for a, b, on, w, c in edges: eh.append([a, b, int(on), round(w * 10), k, len(c)]); ep.append(c * [1, -1]); k += len(c)
put('eh', eh, '<u4'); put('ep', np.vstack(ep), '<f4')
tm = []
for t in tracks:
    put('t_' + t['R']['id'], np.column_stack([t['p'] * [1, -1], t['off']]), '<f4'); tm.append(dict(id=t['R']['id'], name=t['R']['name'], tr=t['R']['tr'], len=round(t['ring'].length)))
co_ = zlib.compressobj(9, zlib.DEFLATED, -15); z = co_.compress(bytes(blob)) + co_.flush()
import base64; json.dump(base64.b64encode(z).decode(), open(f'{OUT}/city.bin.json', 'w'))
json.dump(dict(x0=X0, z0=-(-Y0), cs=CS, nx=NX, ny=NY, raw=len(blob), bufs=meta, tracks=tm, half=HALF, piers=np.round(piers, 2).tolist(), pylon=pylon, stadium=stadium, surf=RS,
               names=[[n, *[round(c) for p in v for c in (p[0], -p[1])]] for n, v in lab.items()]),
          open(f'{OUT}/city.json', 'w'), ensure_ascii=False, separators=(',', ':'))
log('city.bin', len(blob) // 1024, 'KB ->', len(z) // 1024, 'KB')
