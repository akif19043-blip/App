"""Skyline GT-R (R34) — tamamen kodla modellenir. python3 build_car.py [--render]
Her yüzey iki boyutlu bir tanım kümesi + (u,v)->xyz fonksiyonudur; paneller, farlar ve camlar bu kümede
çokgen olarak kesilir. Böylece kesim kenarları keskin, gölgeleme ise kusursuz pürüzsüz kalır."""
import tempfile, json, math, os, struct, sys
import numpy as np, shapely
from scipy.interpolate import PchipInterpolator as PCH, splprep, splev
from shapely.geometry import Polygon, LineString, Point, box
import shapely.ops as so
import mapbox_earcut as earcut
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
XF, XR, WR = 1.3325, -1.3325, .3265
MATS = ['paint', 'glass', 'black', 'gap', 'chrome', 'lens', 'tail', 'head', 'carbon', 'mesh', 'interior', 'amber', 'tyre', 'rim', 'disc', 'caliper', 'reverse', 'plate', 'badge', 'gtr']

def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polys(q)]
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Mesh:
    def __init__(s): s.P, s.N, s.UV, s.M, s.F, s.n = [], [], [], [], [], 0
    def add(s, P, N, F, mat, uv=None, mirror=True):
        P, N, F = np.asarray(P, float), np.asarray(N, float), np.asarray(F, int).reshape(-1, 3)
        if not len(F): return
        uv = np.zeros((len(P), 2)) if uv is None else np.asarray(uv, float)
        # yüz yönü normale uysun
        g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); fl = (g * N[F].mean(1)).sum(1) < 0
        F = F.copy(); F[fl] = F[fl][:, ::-1]
        for k in ((1, -1) if mirror else (1,)):
            m = np.array([1, k, 1]); s.P.append(P * m); s.N.append(N * m); s.UV.append(uv * [k, 1] if mat == 'x' else uv); s.M.append(np.full(len(F), MATS.index(mat)))
            s.F.append((F if k == 1 else F[:, ::-1]) + s.n); s.n += len(P)
    def out(s):
        N = np.vstack(s.N); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-12
        return np.vstack(s.P), N, np.vstack(s.UV), np.concatenate(s.M), np.vstack(s.F)

def grid_mesh(reg, du, dv):
    """Bölgeyi ızgara hücrelerine kırpar -> uv noktaları + üçgenler"""
    V, F, key = [], [], {}
    def vid(p):
        k = (round(p[0] * 2e4), round(p[1] * 2e4))
        if k not in key: key[k] = len(V); V.append(p)
        return key[k]
    for poly in polys(reg):
        shapely.prepare(poly); x0, y0, x1, y1 = poly.bounds
        us = np.arange(math.floor(x0 / du), math.ceil(x1 / du) + 1) * du; vs = np.arange(math.floor(y0 / dv), math.ceil(y1 / dv) + 1) * dv
        c = np.array([box(a, b, a + du, b + dv) for a in us[:-1] for b in vs[:-1]])
        ins = shapely.contains_properly(poly, c); it = shapely.intersects(poly, c) & ~ins
        for q in c[ins]:
            x, y, X, Y = q.bounds; a = [vid(p) for p in ((x, y), (X, y), (X, Y), (x, Y))]; F += [(a[0], a[1], a[2]), (a[0], a[2], a[3])]
        for q in c[it]:
            for p in polys(poly.intersection(q)):
                r = [np.asarray(p.exterior.coords)[:-1]] + [np.asarray(i.coords)[:-1] for i in p.interiors]
                v = np.vstack(r); ix = earcut.triangulate_float64(v, np.cumsum([len(a) for a in r]).astype(np.uint32)).reshape(-1, 3)
                id_ = [vid(tuple(w)) for w in v]; F += [(id_[a], id_[b], id_[c]) for a, b, c in ix if len({id_[a], id_[b], id_[c]}) == 3]
    return np.array(V).reshape(-1, 2), np.array(F, int).reshape(-1, 3)
def fnormal(fn, uv, out, e=2e-3):
    a = fn(uv[:, 0] + e, uv[:, 1]) - fn(uv[:, 0] - e, uv[:, 1]); b = fn(uv[:, 0], uv[:, 1] + e) - fn(uv[:, 0], uv[:, 1] - e)
    n = np.cross(a, b); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    o = out(uv) if callable(out) else out; n[(n * o).sum(1) < 0] *= -1
    return n
def dens(g, d=.02): return shapely.segmentize(g, d)

class Sheet:
    def __init__(s, m, fn, out, du, dv): s.m, s.fn, s.o, s.du, s.dv = m, fn, out, du, dv
    def put(s, reg, mat, inset=0., k=1., uv=None):
        reg = dens(reg, .025 * k) if k <= 1 else reg
        if LOD: reg = reg.simplify(.010)
        v, f = grid_mesh(reg, s.du * k, s.dv * k)
        if not len(f): return
        n = fnormal(s.fn, v, s.o); p = s.fn(v[:, 0], v[:, 1]) - n * inset
        s.m.add(p, n, f, mat, v if uv is None else uv(v))
    def lip(s, reg, depth, mat, base=0., direction=None, keep=None):
        """bölge sınırından içeri doğru duvar"""
        for p in polys(dens(reg, .02)):
            for r in [p.exterior, *p.interiors]:
                if LOD: r = r.simplify(.012)
                c = np.asarray(r.coords); kp = None if keep is None else keep(c); n = fnormal(s.fn, c, s.o); a = s.fn(c[:, 0], c[:, 1]) - n * base
                b = a - (n if direction is None else direction) * depth; t = np.gradient(a, axis=0); w = np.cross(t, a - b); w /= np.linalg.norm(w, axis=1)[:, None] + 1e-9
                ctr = np.asarray(p.centroid.coords[0]); cc = s.fn(np.array([ctr[0]]), np.array([ctr[1]]))[0]
                w[((cc - a) * w).sum(1) < 0] *= -1
                k = len(c); ok = [i for i in range(k - 1) if kp is None or (kp[i] and kp[i + 1])]; F = [(i, i + 1, k + i + 1) for i in ok] + [(i, k + i + 1, k + i) for i in ok]
                if not F: continue
                s.m.add(np.vstack([a, b]), np.vstack([w, w]), F, mat)

def lathe(m, prof, mat, n=48, center=(0, 0, 0), sharp=(), mirror=False):
    """prof: (y, r) çiftleri, y ekseni etrafında"""
    prof = np.asarray(prof, float); th = np.linspace(0, 2 * np.pi, n + 1); seg = [prof[i:i + 2] for i in range(len(prof) - 1)]
    for i, s in enumerate(seg):
        d = s[1] - s[0]; nn = np.array([d[1], -d[0]]); nn = nn / (np.linalg.norm(nn) + 1e-12)
        def adj(j, oth):
            if j < 0 or j >= len(seg) or oth in sharp: return nn
            e = seg[j][1] - seg[j][0]; q = np.array([e[1], -e[0]]); q = q / (np.linalg.norm(q) + 1e-12); a = nn + q
            return a / (np.linalg.norm(a) + 1e-12) if nn @ q > .5 else nn
        na, nb = adj(i - 1, i), adj(i + 1, i + 1); P, N = [], []
        for (y, r), q in ((s[0], na), (s[1], nb)):
            P.append(np.column_stack([r * np.cos(th), np.full(n + 1, y), r * np.sin(th)])); N.append(np.column_stack([q[1] * np.cos(th), np.full(n + 1, q[0]), q[1] * np.sin(th)]))
        F = [(k, k + 1, n + 2 + k) for k in range(n)] + [(k, n + 2 + k, n + 1 + k) for k in range(n)]
        uv = np.vstack([np.column_stack([th / (2 * np.pi), np.full(n + 1, t)]) for t in (0, 1)])
        m.add(np.vstack(P) + center, np.vstack(N), F, mat, uv, mirror)
def rbox(m, c, sz, mat, r=.02, rot=None, mirror=True, seg=2):
    """yuvarlatılmış kutu"""
    sz = np.asarray(sz, float) / 2; r = min(r, sz.min() * .99); q = seg * 2 + 2
    t = np.concatenate([-1 + 0 * np.arange(seg + 1), 1 + 0 * np.arange(seg + 1)]); a = np.concatenate([np.linspace(-np.pi / 4, 0, seg + 1), np.linspace(0, np.pi / 4, seg + 1)])
    for ax in range(3):
        for sg in (1, -1):
            A, B = np.meshgrid(np.arange(q), np.arange(q), indexing='ij'); d = np.zeros((q * q, 3)); o = [(ax + 1) % 3, (ax + 2) % 3]
            d[:, ax] = sg; d[:, o[0]] = np.tan(a[A.ravel()]); d[:, o[1]] = np.tan(a[B.ravel()]); d /= np.linalg.norm(d, axis=1)[:, None]
            s = np.zeros((q * q, 3)); s[:, ax] = sg; s[:, o[0]] = t[A.ravel()]; s[:, o[1]] = t[B.ravel()]
            P = s * (sz - r) + d * r; N = d
            if rot is not None: P, N = P @ rot.T, N @ rot.T
            F = [(i * q + j, i * q + j + 1, (i + 1) * q + j + 1) for i in range(q - 1) for j in range(q - 1)] + [(i * q + j, (i + 1) * q + j + 1, (i + 1) * q + j) for i in range(q - 1) for j in range(q - 1)]
            m.add(P + c, N, F, mat, None, mirror)
def rotY(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])

# ---------------------------------------------------------------- gövde formu
OL = np.array([(2.235, 0), (2.233, .2), (2.222, .42), (2.196, .60), (2.140, .745), (2.02, .838), (1.85, .874), (1.62, .888), (1.33, .892), (1.05, .884), (.80, .868), (.45, .862), (0, .862), (-.45, .866), (-.80, .876), (-1.05, .889),
               (-1.33, .8965), (-1.62, .892), (-1.88, .882), (-2.10, .860), (-2.245, .812), (-2.322, .70), (-2.350, .50), (-2.362, .25), (-2.365, 0)])
_c = np.vstack([OL[1:4][::-1] * [1, -1], OL, OL[-4:-1][::-1] * [1, -1]])
tck, _ = splprep(_c.T, s=0, k=3); _u = np.linspace(0, 1, 6001); _p = np.array(splev(_u, tck)).T
_a = np.argmin(np.abs(_p[:3000, 1])); _b = 3000 + np.argmin(np.abs(_p[3000:, 1])); _p = _p[_a:_b + 1]; _p[0, 1] = _p[-1, 1] = 0
_s = np.r_[0, np.cumsum(np.hypot(*np.diff(_p, axis=0).T))]; SM = _s[-1]
_t = np.gradient(_p, _s, axis=0); _nn = np.column_stack([-_t[:, 1], _t[:, 0]]); _nn *= np.sign((_nn * (_p - [0, 0])).sum(1))[:, None]; _nn /= np.linalg.norm(_nn, axis=1)[:, None]
_nn[0] = (1, 0); _nn[-1] = (-1, 0)
def C(s):
    q = np.abs(s); q = np.where(q > SM, 2 * SM - q, q); sg = np.where((s < 0) | (s > SM), -1., 1.)
    return np.column_stack([np.interp(q, _s, _p[:, 0]), np.interp(q, _s, _p[:, 1]) * sg]), np.column_stack([np.interp(q, _s, _nn[:, 0]), np.interp(q, _s, _nn[:, 1]) * sg])
_if = _p[:, 0] > 1.9; _ir = _p[:, 0] < -1.95; _is = np.abs(_p[:, 0]) < 2.2
def Fy(y): return np.interp(y, _p[_if, 1], _s[_if])                    # ön görünüş y -> s
def Ry(y): return np.interp(y, _p[_ir, 1][::-1], _s[_ir][::-1])        # arka görünüş y -> s
def Sx(x): return np.interp(-np.asarray(x, float), -_p[:, 0], _s)      # yan görünüş x -> s
def fr(pts): return Polygon([(Fy(y), z) for y, z in np.asarray(dens(Polygon(pts), .015).exterior.coords)])
def rr(pts): return Polygon([(Ry(y), z) for y, z in np.asarray(dens(Polygon(pts), .015).exterior.coords)])
def sd(pts): return Polygon([(Sx(x), z) for x, z in np.asarray(dens(Polygon(pts), .015).exterior.coords)])
def sdl(pts): c = np.asarray(dens(LineString(pts), .015).coords); return LineString(np.column_stack([Sx(c[:, 0]), c[:, 1]]))
def rnd(p, r, q=6): return p.buffer(-r).buffer(r, quad_segs=q)
def rn2(p, r): return p.buffer(r, quad_segs=6, join_style='round').buffer(-r)

HE = PCH(*np.array([(-2.4, .972), (-2.2, .976), (-1.8, .976), (-1.33, .966), (-.7, .938), (0, .918), (.8, .899), (1.0, .888), (1.33, .876), (1.6, .856), (1.85, .829), (2.0, .803), (2.1, .776), (2.3, .72)]).T)
HC = PCH(*np.array([(-2.4, 1.012), (-2.3, 1.014), (-1.7, 1.012), (-1, .985), (0, .95), (.8, .945), (1.2, .916), (1.5, .890), (1.8, .856), (2.0, .822), (2.12, .784), (2.3, .71)]).T)
def H(x, y):
    e, c = HE(x), HC(x); a = np.clip(np.abs(y) / .80, 0, 1.2); z = e + (c - e) * (1 - a ** 2.4)
    w = sst(2.14, 1.8, x); by = .33 + .10 * np.clip((1.9 - x) / 1.1, 0, 1)
    z = z + .015 * w * sst(by + .035, by - .015, np.abs(y))                       # kaput kabartısı
    return z + .010 * sst(1.7, 1.4, x) * sst(.7, 1.0, x) * np.exp(-((np.abs(y) - .74) / .07) ** 2)
RT = .035
ZB = PCH(*np.array([(0, .135), (Fy(.6), .135), (Sx(1.8), .165), (Sx(1.6), .18), (Sx(.9), .165), (Sx(-.9), .175), (Sx(-1.65), .22), (Sx(-2.0), .245), (SM, .25)]).T)
PF = PCH(*np.array([(.10, .02), (.135, .000), (.165, .004), (.185, .026), (.23, .018), (.30, .003), (.40, 0), (.50, .004), (.565, .018), (.592, .034), (.605, .048), (.66, .054), (.72, .068), (.77, .090), (.85, .13)]).T)
PS = PCH(*np.array([(.10, .040), (.15, .018), (.18, .008), (.235, .008), (.262, .032), (.30, .038), (.42, .028), (.58, .015), (.70, .004), (.752, .000), (.772, .011), (.82, .026), (.90, .048), (1.0, .080)]).T)
PR = PCH(*np.array([(.15, .10), (.24, .065), (.30, .030), (.37, .006), (.46, 0), (.56, .003), (.605, .014), (.628, .040), (.645, .062), (.70, .066), (.80, .072), (.88, .082), (.915, .078), (.945, .060), (1.0, .058)]).T)
def ins(s, z):
    s = np.where(s > SM, 2 * SM - s, np.abs(s)); x = np.interp(s, _s, _p[:, 0]); y = np.interp(s, _s, _p[:, 1])
    wf = sst(1.72, 2.06, x); wr = sst(-1.86, -2.20, x); i = PF(z) * wf + PR(z) * wr + PS(z) * (1 - wf - wr)
    for xc in (XF, XR):   # çamurluk dudağı ve şişkinliği
        r = np.hypot(x - xc, z - WR); i = i - .011 * sst(.45, .372, r) * sst(.30, .34, r) - .012 * sst(.62, .36, r) * sst(.80, .62, z)
    return i
def ztop(s):
    c, n = C(s); q = c - n * .085; return H(q[:, 0], q[:, 1])
_ss = np.linspace(0, SM, 800); _zt = ztop(_ss)
def ZT(s): return np.interp(np.where(s > SM, 2 * SM - s, np.abs(s)), _ss, _zt)
def body(s, q):
    s, q = np.asarray(s, float), np.asarray(q, float); zt = ZT(s); c, n = C(s); lim = zt - RT; th = np.clip((q - lim) / RT, 0, np.pi / 2)
    z = np.where(q > lim, lim + RT * np.sin(th), q); i = ins(s, np.minimum(q, lim)) + RT * (1 - np.cos(th))
    p = c - n * i[:, None]; return np.column_stack([p, z])
def bout(uv): c, n = C(uv[:, 0]); return np.column_stack([n, np.full(len(uv), .35)])
QT = np.pi / 2 * RT
def body_dom():
    s = np.linspace(0, SM, 500); return Polygon(np.vstack([np.column_stack([s, ZB(s)]), np.column_stack([s, ZT(s) - RT + QT])[::-1]]))
def top_ring():
    s = np.linspace(0, SM, 400); p = body(s, ZT(s) - RT + QT); return Polygon(np.vstack([p[:, :2], [[p[-1, 0], 0], [p[0, 0], 0]]])).buffer(0)

# ---------------------------------------------------------------- kabin
def spl(pts):
    pts = np.array(pts, float); c = np.vstack([pts[1:3][::-1] * [1, -1], pts, pts[-3:-1][::-1] * [1, -1]]); d = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
    f = PCH(d, c); t = np.linspace(d[2], d[-3], 2000); return f(t), (t - t[0]) / (t[-1] - t[0])
BB, bt = spl([(.825, 0), (.812, .28), (.765, .54), (.685, .700), (.56, .752), (.2, .770), (-.3, .774), (-.8, .768), (-1.15, .750), (-1.44, .705), (-1.60, .60), (-1.665, .34), (-1.68, 0)])
RF, rt = spl([(.055, 0), (.048, .24), (.022, .45), (-.03, .540), (-.11, .572), (-.35, .586), (-.6, .586), (-.8, .580), (-.95, .560), (-1.03, .51), (-1.07, .40), (-1.085, .22), (-1.09, 0)])
def HR(x, y): return 1.360 - .050 * np.clip((x + .42) / .5, 0, 2) ** 2.2 - .058 * np.clip((-.42 - x) / .66, 0, 2) ** 2.2 - .050 * (np.abs(y) / .56) ** 2.6
def cab(a, q):
    a, q = np.asarray(a, float), np.asarray(q, float); m = np.where(a > 1, 2 - a, np.abs(a)); sg = np.where((a < 0) | (a > 1), -1., 1.)
    B = np.column_stack([np.interp(m, bt, BB[:, k]) for k in (0, 1)]); R = np.column_stack([np.interp(m, rt, RF[:, k]) for k in (0, 1)])
    R2 = R - (R - [-.45, 0]) * [.075, .085]; zb = H(B[:, 0], B[:, 1]) - .012; z2 = HR(R2[:, 0], R2[:, 1]); z1 = z2 - .030
    t = np.clip(q, None, 1); d = R - B; o = np.column_stack([d[:, 1] * 0 + np.sign(m * 0 + 1) * 0, d[:, 1] * 0])
    dirv = B - [-.45, 0]; dirv = dirv / np.linalg.norm(dirv, axis=1)[:, None]; bul = 4 * t * (1 - t) * .022
    p1 = B + d * t[:, None] + dirv * bul[:, None]; zz = zb + (z1 - zb) * t
    w = np.clip(q - 1, 0, 1)[:, None]; ctl = R + d * .035; zc = z1 + (z1 - zb) * .045
    p2 = R * (1 - w) ** 2 + 2 * w * (1 - w) * ctl + R2 * w ** 2; z_ = z1 * (1 - w[:, 0]) ** 2 + 2 * w[:, 0] * (1 - w[:, 0]) * zc + z2 * w[:, 0] ** 2
    p = np.where(q[:, None] <= 1, p1, p2); z = np.where(q <= 1, zz, z_); return np.column_stack([p[:, 0], p[:, 1] * sg, z])
def cout(uv): p = cab(uv[:, 0], uv[:, 1]); return p - [-.45, 0, .85]
def Ax(x, q):  # yan görünüşte x (q yüksekliğinde) -> a
    a = np.linspace(.12, .93, 900); xx = cab(a, np.full(900, q))[:, 0]; return float(np.interp(-x, -xx, a))
def cw(pts): return Polygon([(Ax(x, q), q) for x, q in np.asarray(dens(Polygon(pts), .03).exterior.coords)])

# ================================================================ kurulum
LOD = 0
def build(lod=0):
    global LOD; LOD = lod
    m = Mesh(); K = (1, 3.6)[lod]; hi = lod == 0
    B = Sheet(m, body, bout, .045 * K, .030 * K); dom = body_dom()
    arch = [sd([(xc + r * math.cos(t), WR + .004 + r * math.sin(t) * 1.0) for t in np.linspace(0, 2 * np.pi, 72)[:-1]]) for xc, r in ((XF, .352), (XR, .356))]
    arch = [so.unary_union([a, box(a.centroid.x - .30, 0, a.centroid.x + .30, .30)]) for a in arch]; arch = [Polygon(a.exterior) for a in arch]
    # --- ön
    intake = rn2(rnd(fr([(-.5, .195), (.50, .195), (.560, .24), (.560, .425), (.53, .455), (-.47, .455)]), .018), .02).intersection(dom)
    duct = rnd(fr([(.625, .235), (.785, .245), (.815, .30), (.800, .375), (.635, .385), (.615, .33)]), .022)
    slit = rnd(fr([(-.3, .614), (.335, .614), (.365, .634), (.355, .680), (-.3, .686)]), .010).intersection(dom)
    lamp = rnd(Polygon([(Fy(.40), .622), (Fy(.60), .628), (Fy(.74), .642), (Fy(.81), .660), (Sx(1.93), .688), (Sx(1.83), .728), (Sx(1.80), .782), (Sx(1.90), .780), (Fy(.82), .774), (Fy(.72), .760), (Fy(.55), .736), (Fy(.41), .716)]), .010)
    # --- arka
    t1, t2 = (.660, .795, .086), (.438, .795, .069)
    ci = lambda c, r, n=40: rr([(c[0] + r * math.cos(t), c[1] + r * math.sin(t)) for t in np.linspace(0, 2 * np.pi, n)[:-1]])
    plate = rr([(-.27, .435), (.27, .435), (.27, .565), (-.27, .565)]).intersection(dom)
    diff = rnd(rr([(-.5, .20), (.56, .20), (.50, .325), (-.5, .325)]), .02).intersection(dom)
    refl = rnd(rr([(.60, .415), (.74, .415), (.74, .455), (.60, .455)]), .012)
    open_ = [intake, duct, slit, lamp, ci(t1, t1[2]), ci(t2, t2[2]), diff, refl, *arch]
    # --- panel aralıkları
    G = .0035; W = lambda l: l.buffer(G, cap_style='flat')
    gaps = []
    if hi:
        gaps += [W(sdl([(.735, 1.0), (.735, .60), (.70, .40), (.69, .270)])), W(sdl([(-.545, 1.0), (-.56, .75), (-.60, .55), (-.62, .40), (-.60, .270)])), W(sdl([(.69, .270), (-.60, .270)])),
                 W(sdl([(1.665, .50), (1.76, .585), (1.86, .655), (1.90, .70)])), W(LineString([(Fy(.41), .60), (Fy(.0), .60)])), W(LineString([(Fy(.41), .60), (Fy(.41), .64)])),
                 W(sdl([(-1.69, .47), (-1.78, .60), (-2.02, .632)])), W(LineString([(Sx(-2.02), .632), (SM, .632)])),
                 W(LineString([(Ry(.545), .632), (Ry(.555), .70), (Ry(.555), 1.05)])), W(sdl([(-1.93, .70), (-1.93, .75)]))]
        gaps += [W(sd([(-1.52, .74), (-1.38, .74), (-1.38, .87), (-1.52, .87)]).buffer(.008).exterior)]
    gap = so.unary_union(gaps).intersection(dom) if gaps else Polygon()
    handle = rnd(sd([(-.30, .735), (-.49, .735), (-.49, .775), (-.30, .775)]), .015)
    B.put(dom.difference(so.unary_union(open_ + [gap, handle, plate])), 'paint')
    if hi:
        B.put(gap, 'gap', .006); B.lip(handle, .022, 'paint'); B.put(handle, 'paint', .022)
        for p in (intake, duct, slit): B.lip(p, .05, 'black')
        for p in (lamp,): B.lip(p, .075, 'black')
        for p in arch: B.lip(p, .055, 'paint', keep=lambda c: c[:, 1] > ZB(c[:, 0]) - .004)
        for c in (t1, t2): B.lip(ci(c, c[2]), .03, 'paint')
        B.lip(diff, .06, 'black')
    else:
        for p in arch: B.lip(p, .05, 'black', keep=lambda c: c[:, 1] > ZB(c[:, 0]) - .004)
    B.put(plate, 'paint', .0)
    # ön hava girişleri
    B.put(intake.buffer(.004), 'mesh', .075, 2, lambda v: v * 26); B.put(duct.buffer(.004), 'mesh', .055, 2, lambda v: v * 26); B.put(slit.buffer(.004), 'mesh', .035, 2, lambda v: v * 26)
    if hi:
        ic = fr([(-.5, .225), (.44, .225), (.44, .40), (-.5, .40)]).intersection(dom); B.put(ic, 'chrome', .058, 1, lambda v: v * 40)
        for z in (.31,): B.put(intake.intersection(box(-1, z - .006, 3, z + .006)), 'paint', .03)
    # farlar
    B.put(lamp.buffer(.003), 'black', .07); B.put(lamp, 'lens', .001)
    n0 = lambda s_, z_: (body(np.array([s_]), np.array([z_]))[0], fnormal(body, np.array([[s_, z_]]), bout)[0])
    def puck(s_, z_, r, mat, dep, dome=.0, n=24, fwd=None):
        p, nn = n0(s_, z_); nn = nn if fwd is None else np.asarray(fwd, float); nn = nn / np.linalg.norm(nn); c = p - nn * dep
        a = np.cross(nn, [0, 0, 1]); a /= np.linalg.norm(a); b = np.cross(a, nn); R = 4 if hi else 2; P, N, F = [c + nn * dome], [nn], []
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        for k in range(1, R + 1):
            q = k / R; rad = (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b); P += list(c + rad * r * q + nn * dome * (1 - q * q)); N += list(nn + rad * (2 * dome * q / r))
        F += [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        for k in range(R - 1): F += [x for i in range(n) for x in ((1 + k * n + i, 1 + (k + 1) * n + i, 1 + (k + 1) * n + (i + 1) % n), (1 + k * n + i, 1 + (k + 1) * n + (i + 1) % n, 1 + k * n + (i + 1) % n))]
        N = np.array(N); m.add(P, N / np.linalg.norm(N, axis=1)[:, None], F, mat); return c, nn, a, b
    def ring(c, nn, a, b, r0, r1, h, mat, n=28):
        t = np.linspace(0, 2 * np.pi, n + 1); q = 5; P, N = [], []
        for k in range(q):
            f = k / (q - 1); r = r0 + (r1 - r0) * f; z = h * math.sin(math.pi * f); s = -h * math.pi * math.cos(math.pi * f) / (r1 - r0)
            d = np.cos(t)[:, None] * a + np.sin(t)[:, None] * b; P.append(c + d * r + nn * z); N.append(nn + d * s)
        F = [x for k in range(q - 1) for i in range(n) for x in ((k * (n + 1) + i, k * (n + 1) + i + 1, (k + 1) * (n + 1) + i + 1), (k * (n + 1) + i, (k + 1) * (n + 1) + i + 1, (k + 1) * (n + 1) + i))]
        N = np.vstack(N); m.add(np.vstack(P), N / np.linalg.norm(N, axis=1)[:, None], F, mat)
    f = (1, .12, .02)
    c = puck(Fy(.690), .700, .040, 'head', .045, .016, fwd=f); ring(*c, .040, .050, .008, 'chrome')
    c = puck(Fy(.560), .680, .033, 'head', .050, .004, fwd=f); ring(*c, .033, .042, .012, 'chrome')
    puck(Fy(.458), .668, .024, 'chrome', .045, -.012, fwd=f)
    p, nn = n0(Sx(1.93), .738); rbox(m, p - nn * .035, (.10, .03, .045), 'amber', .01, None)
    # arka lambalar: kırmızı halka + orta göbek
    for c, r in ((t1, t1[2]), (t2, t2[2])):
        B.put(ci(c, r + .003), 'black', .028)
        k = puck(Ry(c[0]), c[1], r * .93, 'tail', .024, .014, 32 if hi else 16, fwd=(-1, .10 if c is t1 else .03, .06))
        ring(k[0] + k[1] * .010, *k[1:], r * .36, r * .52, .010, 'chrome', 28 if hi else 14); ring(k[0] + k[1] * .002, *k[1:], r * .93, r * 1.0, .012, 'black', 32 if hi else 16)
    B.put(refl, 'tail', .003)
    # difüzör + egzoz + plaka
    B.put(diff.buffer(.004), 'carbon', .055)
    if hi:
        for y in (.0, .16, .32): rbox(m, (-2.20, y, .255), (.22, .008, .11), 'carbon', .003)
    # --- üst yüzey: kaput, çamurluk, bagaj
    T = Sheet(m, lambda x, y: np.column_stack([x, y, H(x, y)]), np.array([0, 0, 1.]), .05 * K, .045 * K)
    ringp = top_ring(); s = np.linspace(0, SM, 400); foot = Polygon(np.vstack([BB, [[-1.68, 0], [.825, 0]]])).buffer(-.02)
    top = ringp.difference(foot)
    gt = Polygon()
    if hi:
        hood = LineString([(.80, 0), (.80, .52), (.745, .655), (.95, .690), (1.45, .690), (1.80, .655), (1.985, .610), (2.055, .52), (2.090, .36), (2.105, 0)])
        trunk = LineString([(-1.69, .0), (-1.68, .50), (-1.72, .60), (-1.90, .600), (-2.4, .575)])
        gt = so.unary_union([l.buffer(G, cap_style='flat') for l in (hood, trunk)]).intersection(top)
        cowl = Polygon([(.795, 0), (.795, .52), (.77, .65), (.70, .72), (.86, 0)])
        T.put(gt, 'gap', .006)
    T.put(top.difference(gt), 'paint')
    # --- kabin
    Cb = Sheet(m, cab, cout, .02 * K, .10 * K); cd = box(0, 0, 1, 2)
    aA = Ax(.42, .5); ws = Polygon([(0, .045), (Ax(.695, .05) - .004, .045), (Ax(.0, .93) - .018, .955), (0, .965)])
    dw = cw([(.52, .09), (.14, .62), (-.07, .93), (-.545, .935), (-.525, .06), (.49, .055)]); qw = cw([(-.60, .06), (-.62, .935), (-.82, .93), (-.96, .74), (-1.17, .17), (-1.13, .07)])
    dw, qw, ws = rnd(dw, .006), rnd(qw, .006), rnd(ws, .004).union(ws.intersection(box(0, 0, .02, 2)))
    bl = Polygon([(1, .10), (Ax(-1.56, .10) + .015, .10), (Ax(-1.06, .93) + .030, .95), (1, .965)])
    bl = rnd(bl, .006).union(bl.intersection(box(.98, 0, 1, 2)))
    rub = so.unary_union([p.buffer(.0055) for p in (dw, qw)] + [ws.buffer(.004), bl.buffer(.005), cw([(-.50, .06), (-.50, .94), (-.66, .94), (-.64, .06)])]).intersection(cd)
    gl = so.unary_union([dw, qw, ws, bl]); dg = Polygon()
    if hi: dg = LineString([(Ax(.66, 0), 0), (Ax(.56, .09), .09), (Ax(.09, .70), .70), (Ax(-.08, .985), .985), (Ax(-.55, .99), .99), (Ax(-.60, .9), .9), (Ax(-.57, 0), 0)]).buffer(.0016, cap_style='flat').difference(rub)
    Cb.put(cd.difference(so.unary_union([rub, dg])), 'paint'); Cb.put(rub.difference(gl), 'black', .002); Cb.put(gl, 'glass', .004)
    if hi: Cb.put(dg, 'gap', .005)
    R2 = RF - (RF - [-.45, 0]) * [.075, .085]; rf = Polygon(np.vstack([R2, [[R2[-1, 0], 0], [R2[0, 0], 0]]]))
    Sheet(m, lambda x, y: np.column_stack([x, y, HR(x, y)]), np.array([0, 0, 1.]), .06 * K, .06 * K).put(rf, 'paint')
    # --- ön dil, marşpiyel, taban
    sl = np.linspace(0, float(Sx(1.80)), 40 if hi else 14)
    def strip(sl, fn, mat):
        rows = fn(sl); n = len(sl); P = np.vstack(rows); R = len(rows); t = np.gradient(np.stack(rows), axis=1); w = np.gradient(np.stack(rows), axis=0); N = np.cross(t.reshape(-1, 3), w.reshape(-1, 3)); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9
        c_ = P.mean(0); 
        if (N * (P - [0, 0, .12])).sum() < 0: N = -N
        m.add(P, N, [x for k in range(R - 1) for i in range(n - 1) for x in ((k * n + i, k * n + i + 1, (k + 1) * n + i + 1), (k * n + i, (k + 1) * n + i + 1, (k + 1) * n + i))], mat)
    def lipf(s_):
        c, n = C(s_); w = .030 * sst(float(Sx(1.80)), float(Fy(.55)), s_) + .004; f = lambda o, z: np.column_stack([c + n * o[:, None], np.full(len(s_), z)])
        return [f(-.03 - 0 * w, .142), f(w - .012, .140), f(w, .133), f(w, .118), f(w - .010, .112), f(-.10 + 0 * w, .110)]
    strip(sl, lipf, 'carbon')
    sf = np.linspace(0, SM, 160 if hi else 60); q = body(sf, ZB(sf)); fl = Polygon(np.vstack([q[:, :2], [[q[-1, 0], 0], [q[0, 0], 0]]])).buffer(-.004)
    fl = fl.difference(so.unary_union([box(xc - .37, .60, xc + .37, 1) for xc in (XF, XR)]))
    zfl = lambda x: np.interp(x, [-2.4, -1.6, -.9, 1.6, 2.3], [.262, .22, .165, .165, .15])
    Sheet(m, lambda x, y: np.column_stack([x, y, zfl(x)]), np.array([0, 0, -1.]), .3, .2).put(fl, 'gap')
    for xc in (XF, XR):  # davlumbaz
        t = np.linspace(-.25, np.pi + .25, 16); y0, y1 = .58, .86; P = np.vstack([np.column_stack([xc + .385 * np.cos(t), np.full(16, y), WR + .385 * np.sin(t)]) for y in (y0, y1)]); N = np.tile(np.column_stack([-np.cos(t), 0 * t, -np.sin(t)]), (2, 1))
        m.add(P, N, [x for i in range(15) for x in ((i, i + 1, 17 + i), (i, 17 + i, 16 + i))], 'gap')
        D = np.vstack([[[xc, y0, WR]], np.column_stack([xc + .39 * np.cos(t), np.full(16, y0), WR + .39 * np.sin(t)])]); m.add(D, np.tile([0, 1., 0], (17, 1)), [(0, i + 1, i + 2) for i in range(15)], 'gap')
    # --- aynalar
    rbox(m, (.52, .905, .985), (.125, .185, .115), 'paint', .045, None, True, 4 if hi else 1); rbox(m, (.455, .908, .985), (.004, .150, .085), 'chrome', .002); rbox(m, (.55, .80, .948), (.07, .10, .03), 'black', .012)
    # --- arka kanat
    def foil(yc, span, xc, zc, ch, th, ang, mat, camber=.02, nn=14):
        t = np.linspace(0, 2 * np.pi, nn * 2 + 1)[:-1]; xx = np.cos(t) * .5; zz = np.sin(t) * .5 * (1 - .55 * (xx + .5) ** 1.0 * 0) * (1 - (np.abs(xx - .12) * .9) ** 3) ; pr = np.column_stack([xx * ch, zz * th + camber * (1 - (2 * xx) ** 2) * -1])
        ca, sa = math.cos(ang), math.sin(ang); pr = pr @ np.array([[ca, sa], [-sa, ca]]).T; pr2 = np.vstack([pr, pr[:1]]); tn = np.gradient(pr2, axis=0); tn[0] = tn[-1] = (pr2[1] - pr2[-2]); no = np.column_stack([tn[:, 1], -tn[:, 0]]); ys = np.linspace(yc - span, yc + span, 7); k = len(pr2)
        P = np.vstack([np.column_stack([xc + pr2[:, 0], np.full(k, y), zc + pr2[:, 1]]) for y in ys]); N = np.tile(np.column_stack([no[:, 0], 0 * no[:, 0], no[:, 1]]), (7, 1))
        F = [x for a in range(6) for i in range(k - 1) for x in ((a * k + i, a * k + i + 1, (a + 1) * k + i + 1), (a * k + i, (a + 1) * k + i + 1, (a + 1) * k + i))]; m.add(P, N, F, mat, None, False)
        for y, sg in ((yc - span, -1), (yc + span, 1)):
            e = np.column_stack([xc + pr[:, 0], np.full(len(pr), y), zc + pr[:, 1]]); m.add(np.vstack([[[xc, y, zc]], e]), np.tile([0, sg, 0], (len(e) + 1, 1)), [(0, i + 1, (i + 1) % len(e) + 1) for i in range(len(e))], mat, None, False)
    q = 14 if hi else 5
    foil(0, .770, -2.18, 1.300, .285, .036, -.10, 'paint', nn=q); foil(0, .50, -2.15, 1.180, .155, .018, -.16, 'carbon', .012, nn=q)
    rbox(m, (-2.18, .777, 1.280), (.31, .014, .10), 'paint', .006); rbox(m, (-2.155, .515, 1.150), (.17, .030, .30), 'paint', .013, rotY(.10)); 
    # --- iç mekân
    I = 'interior'
    for a in ((.36, 0),):
        rbox(m, (-.28, a[0], .50), (.50, .50, .16), I, .06); rbox(m, (-.58, a[0], .82), (.15, .48, .66), I, .06, rotY(-.22)); rbox(m, (-.70, a[0], 1.16), (.09, .26, .16), I, .04, rotY(-.22))
    rbox(m, (-1.05, .32, .74), (.16, .58, .50), I, .05, rotY(-.35)); rbox(m, (.50, 0, .84), (.36, 1.40, .19), I, .05, None, False); rbox(m, (0, 0, .45), (1.3, .20, .22), I, .04, None, False); rbox(m, (-.4, 0, .30), (2.3, 1.45, .04), I, .01, None, False); rbox(m, (-1.45, 0, .93), (.55, 1.25, .03), I, .01, None, False)
    if hi:   # sağdan direksiyon (JDM)
        th = np.linspace(0, 2 * np.pi, 25); ph = np.linspace(0, 2 * np.pi, 9); R = rotY(-1.15); P, N = [], []
        for t in th:
            for p_ in ph: d = np.array([math.cos(t), math.sin(t), 0]); nn = d * math.cos(p_) + np.array([0, 0, math.sin(p_)]); P.append(R @ (d * .175 + nn * .014)); N.append(R @ nn)
        m.add(np.array(P) + (.20, -.36, .93), N, [x for i in range(24) for j in range(8) for x in ((i * 9 + j, i * 9 + j + 1, (i + 1) * 9 + j + 1), (i * 9 + j, (i + 1) * 9 + j + 1, (i + 1) * 9 + j))], 'black', None, False)
        rbox(m, (.26, -.36, .90), (.10, .09, .06), 'black', .02, None, False)
    # --- egzoz, plaka, rozet
    ex = Mesh(); lathe(ex, [(-.10, .040), (.09, .052), (.10, .049), (.09, .045), (-.05, .042)], 'chrome', 24 if hi else 10); P, N, U, M_, F = ex.out(); Rz = np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.]])
    m.add(P @ Rz.T + (-2.30, -.50, .285), N @ Rz.T, F, 'chrome', U, False)
    m.add([(-2.21, -.5 + .044 * math.cos(t), .285 + .044 * math.sin(t)) for t in np.linspace(0, 2 * np.pi, 13)[:-1]], np.tile([-1., 0, 0], (12, 1)), [(0, i, i + 1) for i in range(1, 11)], 'gap', None, False)
    def quad(fn, c, w, h, mat, off, nrm):   # yüzeye oturan çıkartma
        u = np.linspace(-1, 1, 9); P, U = [], []
        for b in (-1, 1):
            for a in u: P.append(fn(c[0] + a * w / 2, c[1] + b * h / 2) + np.asarray(nrm, float) * off); U.append(((a + 1) / 2, (b + 1) / 2))
        m.add(P, np.tile(nrm, (18, 1)).astype(float), [x for i in range(8) for x in ((i, i + 1, 10 + i), (i, 10 + i, 9 + i))], mat, U, False)
    rear = lambda y, z: body(np.array([np.sign(1) * Ry(abs(y))]), np.array([z]))[0] * [1, 1 if y >= 0 else -1, 1]
    front = lambda y, z: body(np.array([Fy(abs(y))]), np.array([z]))[0] * [1, 1 if y >= 0 else -1, 1]
    quad(lambda y, z: rear(-y, z), (0, .500), .52, .114, 'plate', .012, (-1, 0, 0)); quad(lambda y, z: np.array([2.262, y, z]), (0, .505), .52, .114, 'plate', .0, (1, 0, 0))
    quad(lambda y, z: rear(-y, z), (.17, .885), .17, .034, 'gtr', .004, (-1, 0, .1)); quad(lambda y, z: rear(-y, z), (-.10, .885), .22, .024, 'badge', .004, (-1, 0, .1))
    if hi: quad(lambda y, z: front(y, z), (0, .650), .15, .040, 'gtr', -.014, (1, 0, 0))
    return m

def wheel(lod=0):
    """merkez orijinde, dış yüz +y"""
    m = Mesh(); hi = lod == 0; n = 56 if hi else 20; W = .1225
    lathe(m, [(-W + .01, .232), (-W - .004, .252), (-W, .290), (-W + .018, .318), (-W + .05, .3255), (W - .05, .3255), (W - .018, .318), (W, .290), (W + .004, .252), (W - .010, .232)], 'tyre', n)
    lathe(m, [(W - .010, .236), (W - .004, .232), (W - .010, .226), (W - .035, .216), (.02, .205), (-W + .02, .205), (-W + .01, .232)], 'rim', n)
    # 6 kollu dövme jant yüzü
    face = Point(0, 0).buffer(.217, quad_segs=24 if hi else 6); win = []
    for k in range(6):
        a = k * math.pi / 3; c, s = math.cos(a), math.sin(a)
        w = Polygon([(.082, -.012), (.082, .012), (.118, .042), (.196, .068), (.203, .035), (.206, 0), (.203, -.035), (.196, -.068), (.118, -.042)]); w = rnd(w, .008, 4)
        win.append(Polygon([(x * c - y * s, x * s + y * c) for x, y in w.exterior.coords]))
    win = so.unary_union(win)
    def fz(x, y): r = np.hypot(x, y); return W - .018 - .030 * np.clip(1 - r / .20, 0, 1) ** 1.3 + .010 * np.exp(-(r / .035) ** 4)
    S = Sheet(m, lambda x, y: np.column_stack([x, fz(x, y), y]), np.array([0, 1., 0]), .022 if hi else .08, .022 if hi else .08); m_add = m.add
    m.add = lambda P, N, F, mat, uv=None, mirror=True: m_add(P, N, F, mat, uv, False)
    S.put(face.difference(win), 'rim'); 
    if hi:
        S.lip(win, .034, 'rim')
        for k in range(5):
            a = k * 2 * math.pi / 5 + .3; c = (.057 * math.cos(a), W - .036, .057 * math.sin(a)); lathe(m, [(0, .0105), (.012, .0095), (.0125, .001)], 'chrome', 8, c)
        lathe(m, [(0, .031), (.004, .029), (.006, .001)], 'black', 20, (0, W - .040, 0))
    lathe(m, [(W - .075, .175), (W - .069, .175), (W - .069, .09), (W - .055, .085), (W - .055, .001)], 'disc', 36 if hi else 14)
    return m
def caliper():
    m = Mesh(); 
    for a in np.linspace(-.42, .42, 5): rbox(m, (-.158 * math.cos(a), .056, .158 * math.sin(a)), (.062, .075, .075), 'caliper', .012, rotY(a), False, 2)
    return m

def ao(meshes, n=192):
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    P = np.vstack([a[0] for a in meshes]); F, o = [], 0
    for a in meshes: F.append(a[4][~np.isin(a[3], [MATS.index('glass'), MATS.index('lens')])] + o); o += len(a[0])
    q = 9.; gnd = np.array([[-q, -q, 0], [q, -q, 0], [q, q, 0], [-q, q, 0]]); F.append(np.array([[0, 1, 2], [0, 2, 3]]) + len(P))
    R = RayMeshIntersector(trimesh.Trimesh(np.vstack([P, gnd]), np.vstack(F), process=False)); P0, N0 = meshes[0][0], meshes[0][1]
    k = np.arange(n) + .5; ph = np.arccos(1 - 2 * k / n); th = math.pi * (1 + 5 ** .5) * k; D = np.column_stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)])
    acc = np.zeros(len(P0)); wt = np.zeros(len(P0))
    for d in D:
        c = N0 @ d; i = np.where(c > .05)[0]
        if not len(i): continue
        loc = P0[i] + N0[i] * .006 + d * .004; tri = R.intersects_first(loc, np.tile(d, (len(i), 1))); hit = tri >= 0
        gnd_hit = tri >= sum(len(f) for f in F[:-1]); vis = np.where(hit, np.where(gnd_hit, .38, 0.), 1.); acc[i] += c[i] * vis; wt[i] += c[i]
    return np.clip(acc / (wt + 1e-9), 0, 1)

def far(part, ratio, drop=()):
    """uzak LOD: malzeme başına QEM sadeleştirme, normaller en yakın kaynak köşeden"""
    import fast_simplification as fs
    from scipy.spatial import cKDTree
    P, N, U, M, F, A = [np.asarray(v) for v in part]; O = [[] for _ in range(6)]; off = 0
    for k in np.unique(M):
        if MATS[k] in drop: continue
        f = F[M == k]; vi, inv = np.unique(f, return_inverse=True); p = P[vi]; q, w = np.unique(np.round(p, 4), axis=0, return_inverse=True); g = w.ravel()[inv.reshape(-1, 3)]; g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
        r = ratio.get(MATS[k], ratio['*']); a, h = (q, g) if len(g) < 40 or r >= 1 else fs.simplify(q.astype('f4'), g.astype('i4'), target_reduction=1 - r, agg=5); a = np.asarray(a, float); h = np.asarray(h)
        c = a[h]; fn = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]); fn /= np.linalg.norm(fn, axis=1)[:, None] + 1e-12; T = cKDTree(np.hstack([p, N[vi] * .12])); _, j = T.query(np.hstack([c.reshape(-1, 3), np.repeat(fn, 3, 0) * .12])); key, ix = np.unique(np.column_stack([h.ravel(), j]), axis=0, return_inverse=True); s = vi[key[:, 1]]
        O[0].append(a[key[:, 0]]); O[1].append(N[s]); O[2].append(U[s]); O[3].append(np.full(len(h), k)); O[4].append(ix.reshape(-1, 3) + off); O[5].append(A[s]); off += len(key)
    r = [np.concatenate(v) for v in O]; print('uzak LOD', len(r[4]), 'üçgen'); return tuple(r)

def pack(parts, path):
    """tek .bin: her parça için malzemeye göre gruplanmış indeksler"""
    blob = bytearray(); meta = {}
    def put(a, dt):
        while len(blob) % 4: blob.append(0)
        a = np.asarray(a).astype(dt); o = len(blob); blob.extend(a.tobytes()); return [o, a.size]
    for name, (P, N, U, M, F, A) in parts.items():
        P3 = np.column_stack([P[:, 0], P[:, 2], -P[:, 1]]); N3 = np.column_stack([N[:, 0], N[:, 2], -N[:, 1]])   # three.js: x ileri, y yukarı
        o = np.argsort(M, kind='stable'); F, M = F[o], M[o]; gr = []
        for k in np.unique(M): i = np.where(M == k)[0]; gr.append([MATS[k], int(i[0]) * 3, len(i) * 3])
        meta[name] = dict(p=put(np.round(P3 * 10000), '<i2'), n=put(np.column_stack([np.round(N3 * 127), np.zeros(len(N3))]), '<i1'), u=put(U, '<f4'), a=put(np.round(A * 255), '<u1'), i=put(F, '<u4' if len(P) > 65535 else '<u2'), w=4 if len(P) > 65535 else 2, g=gr)
    import zlib; c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(bytes(blob)) + c.flush(); import base64; json.dump(base64.b64encode(z).decode(), open(path + '.bin.json', 'w')); json.dump(dict(raw=len(blob), parts=meta), open(path + '.json', 'w'), separators=(',', ':')); print(path, len(blob) // 1024, '->', len(z) // 1024, 'KB')

def main():
    parts = {}
    w0 = wheel(0).out(); cal = caliper().out(); w1 = wheel(1).out()
    def placed(o):
        r = []
        for x in (XF, XR):
            for y in (.755, -.755): s = np.sign(y); r.append((o[0] * [1, s, 1] + (x, y, WR), o[1] * [1, s, 1], o[2], o[3], o[4]))
        return r
    for lod, w in ((0, w0), (1, w1)):
        b = build(lod).out(); a = ao([b] + placed(w), 160 if lod == 0 else 96); parts[f'body{lod}'] = (*b, a); print('gövde', lod, len(b[0]), 'köşe', len(b[4]), 'üçgen')
        wa = np.clip(np.hypot(w[0][:, 0], w[0][:, 2]) / .22, .35, 1) * np.where(w[0][:, 1] < .04, .35, 1); parts[f'wheel{lod}'] = (*w, wa); print('teker', lod, len(w[4]))
    # trafik: LOD1'den türetilmiş sıradan coupé (kanatsız, yüksek tavanlı, kısa burunlu)
    P, N, U, M, F, A = [np.array(v) for v in parts['body1']]; drop = [MATS.index(k) for k in ('carbon', 'gtr', 'badge', 'chrome')]
    q = P[F].mean(1); k = ~np.isin(M, drop) & ~((q[:, 2] > 1.025) & (q[:, 0] < -1.95)); P = P.copy(); z = P[:, 2]
    P[:, 2] = np.where(z < .93, z * 1.05 + .02, .9965 + (z - .93) * 1.26); P[:, 0] = np.where(P[:, 0] > 1.6, 1.6 + (P[:, 0] - 1.6) * .80, np.where(P[:, 0] < -1.6, -1.6 + (P[:, 0] + 1.6) * .72, P[:, 0])); P[:, 1] *= .97
    parts['traffic'] = (P, N, U, M[k], F[k], A)
    small = ('interior', 'amber', 'badge', 'gtr', 'mesh', 'chrome'); rt = {'*': .22, 'paint': .36, 'glass': .8, 'tail': .4, 'head': .3, 'plate': 1, 'carbon': .5, 'black': .16, 'gap': .3}
    parts['body2'] = far(parts['body1'], rt, small); parts['traffic1'] = parts['traffic']; parts['traffic'] = far(parts['traffic'], {**rt, 'interior': .12}, small[1:]); w2 = far(parts['wheel1'], {'*': .30, 'tyre': .22, 'rim': .28}, ('disc',)); parts['wheel2'] = w2; del parts['traffic1']
    parts['caliper'] = (*cal, np.full(len(cal[0]), .7)); pack(parts, f'{OUT}/r34')
    np.savez(os.path.join(tempfile.gettempdir(), 'car.npz') if '--render' in sys.argv else os.devnull, **{f'{k}_{i}': v for k, p in parts.items() for i, v in enumerate(p)}) if '--render' in sys.argv else None
if __name__ == '__main__': main()
