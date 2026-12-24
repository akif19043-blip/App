import * as THREE from 'three';
import { L_MAIN, L_CAST, L_FX, TIERS } from './gfx.js';
// Şehir ayrıntısı: avlu/çim haritası, 3B çim, çatı ekipmanı, balkonlar, park etmiş araçlar. Hepsi harita verisinden açılışta üretilir.
const fr = (v) => v - Math.floor(v), hs = (x, y) => fr(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };
/** meydan, istasyon ve stadyum gibi gerçekten taş kaplı yerler: [x, z, yarıçap] */
const PLAZA = [[-240, -1160, 330], [-640, 600, 250], [-1040, 800, 190], [2040, -260, 230], [-300, -480, 90]];

/** iki geçişli chamfer uzaklık dönüşümü; birim 1/3 piksel, en çok 85 piksel */
function dist(W, H, hit) {
  const d = new Uint8Array(W * H).fill(255); for (let i = 0; i < d.length; i++) if (hit(i)) d[i] = 0;
  for (let y = 1; y < H; y++) for (let x = 1, k = y * W + 1; x < W - 1; x++, k++) { let v = d[k]; if (v) { v = Math.min(v, d[k - 1] + 3, d[k - W] + 3, d[k - W - 1] + 4, d[k - W + 1] + 4); d[k] = v; } }
  for (let y = H - 2; y >= 0; y--) for (let x = W - 2, k = y * W + W - 2; x > 0; x--, k--) { let v = d[k]; if (v) { v = Math.min(v, d[k + 1] + 3, d[k + W] + 3, d[k + W + 1] + 4, d[k + W - 1] + 4); d[k] = v; } } return d;
}
/** R: çim oranı, G: yol kenarına işaretli uzaklık (128 = kenar, 1 birim = 1/6 m, yolda < 128) */
export async function zones(c) {
  const W = c.sw, H = c.sh, S = c.surf, m = c.m, q = m.surf, dr = dist(W, H, (i) => S[i] === 0), db = (await 0, dist(W, H, (i) => S[i] === 180)), di = (await 0, dist(W, H, (i) => S[i] !== 0)); await 0;
  const Z = new Uint8Array(W * H * 2), P = PLAZA.map(([x, z, r]) => [(x - m.x0) / q, (z - m.z0) / q, (r / q) ** 2]);
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) {
    const s = S[k]; let L = s === 120 ? 255 : 0; if (s === 60 && dr[k] > 8 && db[k] > 3 && !P.some(([a, b, r]) => (x - a) ** 2 + (y - b) ** 2 < r)) { const n = vn(x / 21, y / 21) * .65 + vn(x / 7 + 9, y / 7) * .35, open = Math.min(1, db[k] / 60); if (n > .40 - open * .12) { L = 255; S[k] = 120; } }
    Z[k * 2] = L; Z[k * 2 + 1] = Math.max(0, Math.min(255, 128 + (s === 0 ? -(di[k] - 1.5) : dr[k] - 1.5) / 3 * q * 6)); }
  const t = new THREE.DataTexture(Z, W, H, THREE.RGFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; c.g.U.uZone.value = t; c.zone = Z;
}

/** kameranın önünde sarmal ızgarada yaşayan çim; köşe gölgelendirici çim olmayan yerde demeti yok eder */
export class Grass {
  constructor(c) {
    this.c = c; const p = [], ix = []; for (let b = 0; b < 6; b++) { const a = b * 2.4, r = .06 + .19 * fr(b * .618), w = .011, k = p.length / 3, x = Math.cos(a) * r, z = Math.sin(a) * r, u = Math.cos(a * 1.7) * w, v = Math.sin(a * 1.7) * w; p.push(x - u, 0, z - v, x + u, 0, z + v, x, 1 - .35 * fr(b * .37), z); ix.push(k, k + 1, k + 2); }
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.u = { uC: { value: new THREE.Vector4() } };
    const mt = c.g.mat(`in vec3 position; in vec2 aI; uniform vec4 uC, uWorld; uniform sampler2D uZone; uniform float uTime; out vec3 wp; out float h; out vec2 rp;
      float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
      void main(){ vec2 b=aI+floor((uC.xy-aI)/uC.z+.5)*uC.z; vec2 id=floor(b*4.+.5); float r=h1(id), r2=h1(id+71.3); vec2 q=b+(vec2(r,r2)-.5)*uC.w; float d=length(q-cameraPosition.xz); rp=q;
        float z=textureLod(uZone,(q-uWorld.xy)*uWorld.zw,0.).r, k=smoothstep(.62,.9,z)*(1.-smoothstep(uC.z*.55,uC.z*.95,d)); float a=r*6.28, c=cos(a), s=sin(a); vec3 p=position; p.xz=mat2(c,s,-s,c)*p.xz; h=p.y;
        float H=(.055+.12*r2*r2+.05*r)*k; float wd=sin(uTime*1.7+q.x*.6+q.y*.4)*.25+(r-.5)*.9; wp=vec3(q.x+p.x*(1.+d*.05)+wd*H*h*h,.105+p.y*H,q.y+p.z*(1.+d*.05)+(r2-.5)*H*h*h); gl_Position=k<.05?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      `in vec3 wp; in float h; in vec2 rp; void main(){ vec3 V=normalize(cameraPosition-wp), N=normalize(vec3((h21(floor(rp*4.))-.5)*.4,1.,(h21(floor(rp.yx*4.))-.5)*.4)); vec3 alb=lawn(rp)*1.38*(.78+.55*h); float s=shadow(wp,vec3(0.,1.,0.)); vec3 k=alb*(ambient(N)*(.78+.22*h)+uSunCol*max(dot(N,uSunDir),0.)*s+lamps(wp,N)+headl(wp,N)); k+=sss(N,V,alb*vec3(1.3,1.4,.5),.8*h)*s; o=vec4(fog(k,wp),1.); }`, { uniforms: this.u, side: THREE.DoubleSide });
    this.o = c._mesh(g, mt, [L_FX]); this.o.renderOrder = 12;
  }
  update(x, z, fx, fz) {
    const n = TIERS[this.c.g.tier].grass; if (n !== this.n) { this.n = n; const a = new Float32Array(n * n * 2), S = this.S = n * .30; for (let i = 0; i < n * n; i++) { a[i * 2] = (i % n) * .30; a[i * 2 + 1] = ((i / n) | 0) * .30; } this.geo.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 2)); this.geo.instanceCount = n * n; this.o.visible = n > 0; }
    if (n) this.u.uC.value.set(x + fx * this.S * .42, z + fz * this.S * .42, this.S, .3);
  }
}

const boxGeo = () => { const q = new THREE.BoxGeometry(1, 1, 1); q.translate(0, .5, 0); q.deleteAttribute('uv'); return q; };
/** çatı: baca, klima santrali, merdiven kulesi, anten, havalandırma, güneş paneli */
export function roofs(c) {
  const { b, m } = c, H = b.bh, nB = H.length / 18, out = []; let bp = 0, bv = 0, bi = 0;
  for (let k = 0; k < nB; k++) {
    const o = k * 18, n = H[o + 10] + H[o + 11] + H[o + 12] + H[o + 13], nv = H[o + 14], ni = H[o + 15], ox = m.x0 + ((H[o] / m.ny) | 0) * m.cs, oz = -(m.z0 + (H[o] % m.ny) * m.cs), fl = H[o + 3], flat = fl >> 4 & 1, st = fl & 15, hg = (H[o + 2] - H[o + 1]) / 50, pitched = !flat && H[o + 7] > H[o + 9] + 24;
    const T = []; let A = 0; for (let i = 0; i < ni; i += 3) { const p = [0, 1, 2].map((j) => { const s = (bv + b.bi[bi + i + j]) * 3; return [ox + b.bv[s] / 50, b.bv[s + 2] / 50, oz - b.bv[s + 1] / 50]; }), a = Math.abs((p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) - (p[2][0] - p[0][0]) * (p[1][2] - p[0][2])) / 2; A += a; T.push([p, a]); }
    if (A > 45 && hg > 5 && hg < 130 && st !== 8) {
      let e = 0, ang = 0; for (let i = 0; i < H[o + 10]; i++) { const j = (i + 1) % H[o + 10], dx = b.bp[(bp + j) * 2] - b.bp[(bp + i) * 2], dy = b.bp[(bp + j) * 2 + 1] - b.bp[(bp + i) * 2 + 1], l = Math.hypot(dx, dy); if (l > e) { e = l; ang = Math.atan2(-dy, dx); } } ang = fr(ang / Math.PI) * .98 + .01;
      const N = Math.min(pitched ? 4 : 9, 1 + Math.floor(A / (pitched ? 90 : 75))); for (let q = 0; q < N; q++) { let r = hs(k, q + 3) * A, t = 0; while (t < T.length - 1 && r > T[t][1]) r -= T[t++][1]; let u = .2 + .6 * hs(k + 5, q), v = .2 + .6 * hs(k, q + 9); if (u + v > .92) { u *= .5; v *= .5; } const [p0, p1, p2] = T[t][0], at = (i) => p0[i] + (p1[i] - p0[i]) * u + (p2[i] - p0[i]) * v; const R = hs(k + 1, q * 7), ty = pitched ? 0 : q === 0 && A > 130 ? 2 : R < .30 ? 0 : R < .58 ? 1 : R < .72 ? 3 : R < .90 ? 4 : 5; out.push(at(0), at(2), at(1) - (pitched ? .5 : .05), ty + ang); }
    } bp += n; bv += nv; bi += ni; }
  const mt = c.g.mat(`in vec3 position,normal; in vec4 aI; out vec3 wp,N0,lp; flat out int ty; flat out float r; void main(){ ty=int(aI.w); float a=fract(aI.w)*3.14159, c=cos(a), s=sin(a); r=fract(sin(dot(aI.xy,vec2(12.98,78.23)))*4375.5); float r2=fract(r*37.7);
        vec3 S=ty==0?vec3(.55,1.5+r*.7,.55+r2*1.1):ty==1?vec3(1.4+r*1.4,1.1+r2*.5,1.2+r2):ty==2?vec3(3.2,2.7,4.+r*2.):ty==3?vec3(.06,3.5+r*3.,.06):ty==4?vec3(.7,.6+r*.4,.7):vec3(3.4,.35,1.7); lp=position*S; vec3 p=lp; if(ty==5) p.y+=position.z*.9+.45; wp=vec3(aI.x+c*p.x+s*p.z,aI.z+p.y,aI.y-s*p.x+c*p.z); N0=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z); gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
    `in vec3 wp,N0,lp; flat in int ty; flat in float r; void main(){ vec3 N=normalize(N0),V=normalize(cameraPosition-wp); float n=vn(lp.xz*3.+lp.y*4.); vec3 a; float ro=.7; if(ty==0){ a=mix(vec3(.30,.13,.09),vec3(.42,.40,.37),step(.5,r)); vec2 q=vec2(lp.x+lp.z,lp.y)*vec2(4.,13.); q.x+=.5*mod(floor(q.y),2.); a*=.72+.28*step(.1,min(fract(q.x),fract(q.y))*2.); if(lp.y>1.4) a*=.7; } else if(ty==2){ a=vec3(.44,.43,.41); } else if(ty==5){ a=vec3(.018,.026,.055); ro=.15; } else { a=vec3(.46,.48,.50); ro=.42; if(N.y<.5) a*=.78+.22*smoothstep(.2,.45,abs(fract(lp.y*9.)-.5)*2.); else if(ty==1){ float d=length(fract(lp.xz*.8)-.5); a*=d<.36?.18:1.; } }
      a*=.7+.5*n; a*=.65+.35*smoothstep(0.,.5,lp.y); float s=shadow(wp,N); vec3 k=a*(ambient(N)+uSunCol*max(dot(N,uSunDir),0.)*s+lamps(wp,N)); k+=envS(reflect(-V,N),ro)*(.03+.4*pow(1.-max(dot(N,V),0.),5.))*(1.-ro*.6); o=vec4(fog(k,wp),1.); }`);
  const I = c._inst(boxGeo(), 'aI', 4, 1500, mt, [L_MAIN]); I.o.renderOrder = 11; c.roofO = I.o; c.scatter(new Float32Array(out), 4, 60, 0, (T) => { I.r = T.det * 2.2; return [I]; }); return out.length / 4;
}

/** panel bloklarda ve tarihi cephelerde gerçek çıkma balkon; dokudaki yerlerine oturur */
export function balconies(c) {
  const { b, m } = c, H = b.bh, nB = H.length / 18, out = []; let bp = 0;
  for (let k = 0; k < nB; k++) {
    const o = k * 18, st = H[o + 3] & 15, gf = H[o + 3] >> 5 & 1, z0 = H[o + 1], ev = H[o + 2], hg = (ev - z0) / 50, h = H[o + 16], n0 = H[o + 10], n = n0 + H[o + 11] + H[o + 12] + H[o + 13];
    if ((st === 0 || st === 2) && hg > 7) {
      const ox = m.x0 + ((H[o] / m.ny) | 0) * m.cs, oz = -(m.z0 + (H[o] % m.ny) * m.cs), G0 = gf && st !== 2 ? Math.min(ev, z0 + 210) : z0, F = Math.max(1, Math.round((ev - G0) / 50 / 3.3)), fh = (ev - G0) / 50 / F, uo = (h & 1) * .5, col = (h & 255) % 5;
      for (let a = 0; a < n0; a++) { const i0 = (bp + a) * 2, i1 = (bp + (a + 1) % n0) * 2, x0 = ox + b.bp[i0] / 50, y0 = oz - b.bp[i0 + 1] / 50, dx = (b.bp[i1] - b.bp[i0]) / 50, dz = -(b.bp[i1 + 1] - b.bp[i0 + 1]) / 50, L = Math.hypot(dx, dz), bays = Math.round(L / 3); if (bays < 2) continue; const nx = -dz / L, nz = dx / L, ux = dx / L, uz = dz / L, us = bays / 2, ph = st === 2 ? .754 : .75, code = (st === 2 ? col : 8) + .005 + .99 * fr(Math.atan2(nz, nx) / 6.283185 + 1);
        for (let q = 0; q < us + 1; q++) { const s = (q + ph - uo) / us * L; if (s < 1.3 || s > L - 1.3) continue; for (let f = st === 2 ? 1 : 1; f < F; f += st === 2 ? 1 : 2) out.push(x0 + ux * s, y0 + uz * s, G0 / 50 + f * fh + (st === 2 ? .07 : .63), code); } }
    } bp += n; }
  // birim: x duvar boyunca (-.5..5), z dışarı (0..1). a: 0 döşeme, 1 korkuluk
  const P = [], N = [], A = [], X = []; const quad = (v, n, t) => { const k = P.length / 3; for (const p of v) { P.push(...p); N.push(...n); A.push(t); } X.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad([[-.5, 0, 0], [.5, 0, 0], [.5, 0, 1], [-.5, 0, 1]], [0, -1, 0], 0); quad([[-.5, .15, 0], [-.5, .15, 1], [.5, .15, 1], [.5, .15, 0]], [0, 1, 0], 0); quad([[-.5, 0, 1], [.5, 0, 1], [.5, .15, 1], [-.5, .15, 1]], [0, 0, 1], 0); quad([[-.5, 0, 0], [-.5, 0, 1], [-.5, .15, 1], [-.5, .15, 0]], [-1, 0, 0], 0); quad([[.5, 0, 1], [.5, 0, 0], [.5, .15, 0], [.5, .15, 1]], [1, 0, 0], 0);
  quad([[-.5, .15, 1], [.5, .15, 1], [.5, 1.15, 1], [-.5, 1.15, 1]], [0, 0, 1], 1); quad([[-.5, .15, 0], [-.5, .15, 1], [-.5, 1.15, 1], [-.5, 1.15, 0]], [-1, 0, 0], 1); quad([[.5, .15, 1], [.5, .15, 0], [.5, 1.15, 0], [.5, 1.15, 1]], [1, 0, 0], 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(X);
  const mt = c.g.mat(`in vec3 position,normal; in float aA; in vec4 aI; out vec3 wp,N0,lp; out float rl; flat out int ty; void main(){ ty=int(aI.w); float a=fract(aI.w)*6.28319; vec2 n=vec2(cos(a),sin(a)), t=vec2(n.y,-n.x); lp=position*(ty>7?vec3(2.1,1.,.85):vec3(2.55,1.,1.05)); rl=aA; wp=vec3(aI.x+t.x*lp.x+n.x*lp.z,aI.z+lp.y,aI.y+t.y*lp.x+n.y*lp.z); N0=vec3(t.x*normal.x+n.x*normal.z,normal.y,t.y*normal.x+n.y*normal.z); gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
    `in vec3 wp,N0,lp; in float rl; flat in int ty; void main(){ vec3 N=normalize(N0),V=normalize(cameraPosition-wp); vec3 a=vec3(.46,.45,.43); if(rl>.5){ if(ty>7){ float u=(lp.x+lp.z)*9.5, fw=fwidth(u); float p=max(step(fract(u),.22),step(1.08,lp.y)); if(fw<.45&&p<.5) discard; if(fw>=.45&&lp.y<1.08&&ign()>.3) discard; a=vec3(.035); } else { a=ty==0?vec3(.55,.36,.18):ty==1?vec3(.50,.47,.40):ty==2?vec3(.20,.30,.36):ty==3?vec3(.42,.17,.12):vec3(.30,.36,.24); a*=.80+.2*smoothstep(.0,.05,abs(fract(lp.x*1.6)-.5)); if(lp.y>1.09) a=vec3(.45); } }
      if(dot(N,V)<0.) N=-N; a*=.72+.45*fbm(lp.xy*1.7+wp.y+wp.x); if(rl<.5&&N.y<-.5) a*=.75; float s=shadow(wp,N); vec3 k=a*(ambient(N)+uSunCol*max(dot(N,uSunDir),0.)*s+lamps(wp,N)); o=vec4(fog(k,wp),1.); }`, { side: THREE.DoubleSide });
  const I = c._inst(g, 'aI', 4, 1600, mt, [L_MAIN, L_CAST]); I.o.renderOrder = 11; c.balO = I.o; c.scatter(new Float32Array(out), 4, 40, 0, (T) => { I.r = c.g.U.uDet.value = T.det; return [I]; }); return out.length / 4;
}

const PCOL = [[.50, .51, .53], [.035, .035, .04], [.60, .60, .58], [.09, .11, .15], [.26, .03, .03], [.04, .09, .22], [.20, .20, .21], [.06, .13, .09], [.33, .30, .24]];
/** sokak kenarına park etmiş araçlar (serbest sürüşte çarpılabilir) */
export class Parked {
  constructor(city, edges) {
    this.c = city; const L = this.L = [], G = this.G = new Map(), done = new Set(); let n = 0;
    for (const e of edges) { if (done.has(e) || e.w > 11 || e.L < 34) continue; done.add(e); if (e.rev) done.add(e.rev); for (const sd of [-1, 1]) for (let d = 13 + hs(++n, 1) * 6, j = 0; d < e.L - 13; d += 5.6 + hs(n, ++j) * 1.5) {
      if (vn(n * 3.1, d / 17) < .47) continue; let k = 1; while (k < e.P.length - 1 && e.P[k][2] < d) k++; const A = e.P[k - 1], B = e.P[k], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, tx = (B[0] - A[0]) / l, tz = (B[1] - A[1]) / l, t = d - A[2], of = (e.w / 2 + 1.35) * sd, x = A[0] + tx * t - tz * of, z = A[1] + tz * t + tx * of, S = (u, v) => city.surface(x + tx * u - tz * v, z + tz * u + tx * v);
      let ok = true; for (const u of [-2.4, 0, 2.4]) { const p = S(u, sd * .5), q = S(u, sd * 1.4), r = S(u, -sd * .1); if (p !== 60 && p !== 120 || q === 180 || q === 0 || r === 180) ok = false; } if (!ok) continue; const key = Math.floor(x / 30) * 4096 + Math.floor(z / 30); let a = G.get(key); if (!a) G.set(key, a = []); if (a.some((c) => Math.hypot(c.x - x, c.z - z) < 5)) continue;
      const c = { x, z, y: .12, a: Math.atan2(tz, tx) + (sd > 0 && !e.one ? 0 : e.one ? 0 : Math.PI) + (hs(n, d) - .5) * .05, col: [...PCOL[(hs(d, n) * PCOL.length) | 0], .3], steer: (hs(n, d + 3) - .5) * .5, spin: hs(d, 2) * 6 }; a.push(c); L.push(c); } }
    this.lx = 1e9; this.vis = [];
  }
  /** pist: yarışta pist üzerindekiler kalkar */
  setTrack(t) { this.t = t; this.lx = 1e9; if (t) for (const c of this.L) { const p = t.project(c.x, c.z); c.off = Math.abs(p.lat) < 13; } }
  near(x, z, fx, fz, r, max) { const R = []; const k = Math.ceil(r / 30), cx = Math.floor(x / 30), cz = Math.floor(z / 30); for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) for (const c of this.G.get((cx + i) * 4096 + cz + j) || []) { if (this.t && c.off) continue; const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); if (d > r || d > 14 && (dx * fx + dz * fz) / d < -.1) continue; c.d = d; R.push(c); } R.sort((a, b) => a.d - b.d); R.length = Math.min(R.length, max); return R; }
  draw(fleet, cam, tier) { const e = cam.matrixWorld.elements, x = e[12], z = e[14], a = Math.atan2(-e[10], -e[8]); if (Math.hypot(x - this.lx, z - this.lz) < 6 && Math.abs(Math.sin(a - this.la)) < .12 && this.lt === tier) return; this.lx = x; this.lz = z; this.la = a; this.lt = tier; fleet.set(this.vis = this.near(x, z, -e[8], -e[10], [45, 75, 110, 150][tier], [4, 9, 18, 30][tier])); fleet.cap([1, 3, 4, 6][tier]); }
  hit(x, z, r) { let b = null; const cx = Math.floor(x / 30), cz = Math.floor(z / 30); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of this.G.get((cx + i) * 4096 + cz + j) || []) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > 16) continue; const ca = Math.cos(c.a), sa = Math.sin(c.a), u = Math.max(-1.4, Math.min(1.4, dx * ca + dz * sa)), px = dx - ca * u, pz = dz - sa * u, d = Math.hypot(px, pz), R = r + .86; if (d < R && (!b || R - d > b.d)) b = { nx: px / (d || 1), nz: pz / (d || 1), d: R - d }; } return b; }
}
