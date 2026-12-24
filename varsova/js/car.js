import * as THREE from 'three';
import { L_MAIN, L_SELF, L_CCAST, L_REFL, L_FX } from './gfx.js';
import * as A from './assets.js';

const MATS = ['paint', 'glass', 'black', 'gap', 'chrome', 'lens', 'tail', 'head', 'carbon', 'mesh', 'interior', 'amber', 'tyre', 'rim', 'disc', 'caliper', 'reverse', 'plate', 'badge', 'gtr'];
//            r    g    b   metal | kabalık vernik
const DEF = { paint: [0, 0, 0, .0, .34, 1], glass: [.008, .010, .012, 0, .03, 0], black: [.012, .012, .013, 0, .38, 0], gap: [.002, .002, .002, 0, 1, 0], chrome: [.72, .73, .75, 1, .16, 0], lens: [.02, .02, .02, 0, .02, 0], tail: [.42, .004, .006, 0, .14, .6], head: [.80, .82, .86, .6, .12, 0], carbon: [.014, .014, .016, 0, .32, .6], mesh: [.010, .010, .011, 0, .6, 0], interior: [.018, .018, .020, 0, .8, 0], amber: [.75, .22, .02, 0, .2, .5], tyre: [.013, .013, .014, 0, .82, 0], rim: [.30, .30, .32, 1, .26, .3], disc: [.42, .41, .40, 1, .34, 0], caliper: [.62, .40, .035, .2, .34, .6], reverse: [.8, .8, .8, 0, .2, 0], plate: [.8, .8, .8, 0, .4, 0], badge: [.7, .7, .7, 1, .2, 0], gtr: [.5, .02, .02, 0, .3, .5] };
export const COLORS = [['Bayside Blue', '#0a2b8a', .55], ['Midnight Purple', '#2a0f4f', .75], ['White Pearl', '#c3c8cc', .10], ['Super Black', '#07080a', .35], ['Active Red', '#a90812', .25], ['Millennium Jade', '#7f8f76', .70], ['Sonic Silver', '#8b9197', .85], ['Lightning Yellow', '#d8a406', .20], ['Biało-Czerwony', '#c4102a', .15], ['Wisła Turkuaz', '#04737c', .60]];
export const RIMS = [['Gümüş', '#8d9094'], ['Bronz', '#6b4522'], ['Siyah', '#0c0c0e'], ['Beyaz', '#d8d8d8'], ['Altın', '#a87a1e']];
const lin = (h) => new THREE.Color().setStyle(h).toArray();

export class CarKit {
  constructor(g) { this.g = g; }
  async load(onp) {
    const { m, b } = await A.pack('r34', onp), g = this.g; this.parts = {};
    for (const [k, p] of Object.entries(m.parts)) {
      const pos = new Int16Array(b, p.p[0], p.p[1]), n = pos.length / 3, mid = new Uint8Array(n), idx = p.w === 4 ? new Uint32Array(b, p.i[0], p.i[1]) : new Uint16Array(b, p.i[0], p.i[1]); const op = [], tr = [];
      for (const [name, s, c] of p.g) { const id = MATS.indexOf(name), t = name === 'glass' || name === 'lens'; for (let i = s; i < s + c; i++) { mid[idx[i]] = id; (t ? tr : op).push(idx[i]); } }
      const P4 = new Int16Array(n * 4); const ao = new Uint8Array(b, p.a[0], p.a[1]), N4 = new Int8Array(b, p.n[0], p.n[1]).slice(); for (let i = 0; i < n; i++) { P4[i * 4] = pos[i * 3]; P4[i * 4 + 1] = pos[i * 3 + 1]; P4[i * 4 + 2] = pos[i * 3 + 2]; P4[i * 4 + 3] = mid[i]; N4[i * 4 + 3] = ao[i] >> 1; }
      const at = { aP: new THREE.BufferAttribute(P4, 4), aN: new THREE.BufferAttribute(N4, 4, true), uv: new THREE.BufferAttribute(new Float32Array(b, p.u[0], p.u[1]), 2) };
      const mk = (ix) => { if (!ix.length) return null; const e = new THREE.BufferGeometry(); for (const q in at) e.setAttribute(q, at[q]); e.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1)); return e; };
      this.parts[k] = { op: mk(op), tr: mk(tr) };
    }
    this.decal = this._decal(); const M = [], M2 = []; for (const k of MATS) { const d = DEF[k]; M.push(new THREE.Vector4(d[0], d[1], d[2], d[3])); M2.push(new THREE.Vector4(d[4], d[5], 0, 0)); }
    this.M = M; const VS = `in vec4 aP,aN; in vec2 uv; 
      #ifdef INST
      in vec4 i0,i1,i2,iC,iS;
      #else
      uniform vec4 iC,iS;
      #endif
      out vec3 wp,N0,lp; out vec2 vu; out float ao; flat out int id; flat out vec4 vC,vS;
      void main(){ vec3 p=aP.xyz*1e-4; lp=p; id=int(aP.w+.5); vu=uv; ao=aN.w; vC=iC; vS=iS;
      #ifdef INST
        mat4 m=mat4(i0.x,i1.x,i2.x,0., i0.y,i1.y,i2.y,0., i0.z,i1.z,i2.z,0., i0.w,i1.w,i2.w,1.);
      #else
        mat4 m=modelMatrix;
      #endif
        wp=(m*vec4(p,1.)).xyz; N0=mat3(m)*aN.xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`;
    const FS = `in vec3 wp,N0,lp; in vec2 vu; in float ao; flat in int id; flat in vec4 vC,vS; uniform vec4 uM[20], uM2[20]; uniform sampler2D uDec; uniform samplerCube uCarEnv; uniform vec3 uRim; uniform float uSpin;
      vec3 E(vec3 R, float r){ return textureLod(uCarEnv,R,r*6.).rgb; }
      void main(){ vec3 V=normalize(cameraPosition-wp), N=normalize(N0); if(dot(N,V)<0.&&id>1) N=-N; vec4 m=uM[id], q=uM2[id]; vec3 alb=m.rgb; float met=m.a, ro=q.x, coat=q.y; vec3 em=vec3(0.); float a=ao*1.98;
        if(id==0){ alb=vC.rgb; float fl=vC.a; met=fl*.62; vec3 fk=vec3(h21(floor(lp.xz*900.)),h21(floor(lp.xy*900.+7.)),h21(floor(lp.yz*900.+3.)))-.5; float d=length(cameraPosition-wp); N=normalize(N+fk*.10*fl*smoothstep(9.,1.5,d)); ro=mix(.42,.30,fl); }
        else if(id==13) alb=uRim;
        else if(id==17||id==19||id==18){ vec4 t=texture(uDec,id==17?vec2(vu.x,vu.y*.4+.6):(id==19?vec2(vu.x*.5,vu.y*.28+.28):vec2(vu.x,vu.y*.25))); if(id==18&&t.a<.5) discard; alb=t.rgb; if(id==18){alb=vec3(.75);met=1.;ro=.2;} if(id==17) em=t.rgb*uNight*.35; }
        else if(id==8){ vec2 w=floor(lp.xz*160.); float c=mod(w.x+w.y,2.); ro=.25+.2*c; alb*=.6+c; }
        else if(id==9){ vec2 u=fract(vu); float gr=step(.22,u.x)*step(.22,u.y); alb=mix(vec3(.05),vec3(.002),gr); }
        else if(id==12){ if(length(lp.xy)>.318){ float t=step(.80,fract(vu.x*36.+abs(lp.z)*3.)); alb*=1.-.5*t; } }
        else if(id==7) em=vec3(1.,.96,.88)*vS.y*(9.+16.*uNight);
        else if(id==6) em=vec3(1.,.03,.02)*(vS.x*7.5+vS.y*1.1);
        else if(id==11) em=vec3(1.,.35,.02)*vS.z*5.;
        else if(id==15) alb=mix(alb,vec3(.6,.4,.03),0.);
        
        #if SH_Q>0
          // toz + parmak izi: eteklerde kir birikir, vernik pürüzlülüğü yer yer değişir
          float gm=fbm(lp.xy*7.+lp.z*3.), dirt=(1.-smoothstep(.10,.38,lp.y))*smoothstep(.40,.90,gm)*(id==0||id==8||id==13||id==12?1.:0.)*(1.-uWet*.6); alb=mix(alb,vec3(.23,.19,.15),dirt*.28); met*=1.-dirt*.4; ro=clamp(ro+(gm-.5)*.05+dirt*.22,.05,1.); coat*=1.-dirt*.45;
          if(id==12){ vec3 g=vnd(vec2(atan(lp.y,lp.x)*18.,lp.z*46.)); N=normalize(N+vec3(g.yz,0.)*.05); ro=clamp(ro+(g.x-.5)*.3,.3,1.); }
        #endif
        vec3 F0=mix(vec3(.04),alb,met), dif=alb*(1.-met); float nv=max(dot(N,V),0.); vec3 R=reflect(-V,N); float s=shadow(wp,normalize(N0)); float nl=max(dot(N,uSunDir),0.);
        float occ=a*a; vec3 am=ambient(N); vec3 L=(am+E(N,1.)*.35)*a+uSunCol*nl*s*.78+lamps(wp,N)*(.4+.6*a)+(1.-vS.w)*headl(wp,N); vec3 c=dif*L;
        float fs=pow(1.-nv,5.); vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*fs; vec3 e=E(R,ro); c+=e*F*occ; c+=uSunCol*ggx(N,V,uSunDir,max(ro,.12))*nl*s*F; c+=lamps(wp,N)*F*1.2;
        if(coat>0.){ vec3 Ng=normalize(N0); if(dot(Ng,V)<0.) Ng=-Ng;
        #if SH_Q>0
          { float dd=smoothstep(7.,1.5,length(cameraPosition-wp)); if(dd>.01){ vec3 g=vnd(lp.xz*85.+lp.y*60.); Ng=normalize(Ng+vec3(g.y,g.z,-g.y)*.0045*dd); } } // vernikte portakal kabuğu
        #endif
        float f=coat*(.045+.955*pow(1.-max(dot(Ng,V),0.),5.)); vec3 R2=reflect(-V,Ng); c=c*(1.-f)+E(R2,.0)*f*mix(occ,1.,.35); c+=uSunCol*ggx(Ng,V,uSunDir,.10)*max(dot(Ng,uSunDir),0.)*s*coat*.045; }
        if(uWet>.4&&N0.y>.3&&(id==0||id==1)){ vec2 g=lp.xz*70.; vec2 k=floor(g); float h=h21(k); float dd=length(fract(g)-.5-.3*(vec2(h,fract(h*7.))-.5)); float dr=smoothstep(.32*h,.0,dd)*step(.55,h); c+=E(normalize(R+vec3(h-.5,.5,fract(h*13.)-.5)),.1)*dr*.35; }
        if(id==6||id==11){ vec3 tn=id==6?vec3(1.,.05,.03):vec3(1.,.38,.04); c+=sss(N,V,tn,.6)*s+tn*(am*.10+uSunCol*max(dot(N,uSunDir)*.5+.5,0.)*.05*s); } // far camı plastiğinde ışık saçılımı
        c+=rim(N,V,s,id==0?.55:.22)*(id==0?mix(vec3(1.),alb*3.,.35):vec3(1.))*occ;
        c+=em; float al=1.;
      #ifdef GLASS
        float f=(id==5?.05:.09)+.91*pow(1.-nv,5.); c=E(R,.0)*f+uSunCol*ggx(N,V,uSunDir,.08)*nl*s*.05; al=id==5?.10:mix(.62,1.,f); c+=vec3(.004,.006,.007)*al; if(id==5) c+=vec3(1.,.96,.9)*vS.y*(.25+.8*uNight);
      #endif
        o=vec4(mix(c,fog(c,wp),1.),al); }`;
    const U = () => ({ uM: { value: M }, uM2: { value: M2 }, uDec: { value: this.decal }, uCarEnv: { value: null }, uRim: { value: new THREE.Vector3(...lin(RIMS[0][1])) }, iC: { value: new THREE.Vector4() }, iS: { value: new THREE.Vector4() }, uSpin: { value: 0 } });
    this.mat = (inst, glass, un = U()) => { const t = g.mat(VS, FS, { uniforms: un, defines: { ...(inst ? { INST: 1 } : {}), ...(glass ? { GLASS: 1 } : {}) }, side: glass ? THREE.FrontSide : THREE.DoubleSide, premul: glass, transparent: glass, depthWrite: !glass }); return t; }; this.U = U;
  }
  _decal() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.clearRect(0, 0, 512, 256); x.fillStyle = '#e9e9e6'; x.fillRect(0, 0, 512, 102); x.fillStyle = '#0b3ea8'; x.fillRect(6, 6, 50, 90); x.fillStyle = '#fff'; x.font = 'bold 26px Arial'; x.textAlign = 'center'; x.fillText('PL', 31, 86); x.fillStyle = '#ffd400'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.fillRect(29 + Math.cos(a) * 15, 34 + Math.sin(a) * 15, 4, 4); }
    x.strokeStyle = '#111'; x.lineWidth = 5; x.strokeRect(3, 3, 506, 96); x.fillStyle = '#0a0a0a'; x.font = 'bold 82px "Arial Narrow",Arial'; x.fillText('WA R34GT', 284, 81, 430);
    x.fillStyle = '#17181a'; x.fillRect(0, 112, 256, 72); x.font = 'italic 900 64px Arial'; x.fillStyle = '#d9dadd'; x.fillText('GT-R', 118, 170, 190); x.fillStyle = '#e01020'; x.fillRect(216, 122, 16, 52); x.font = '900 54px Arial'; x.fillStyle = '#ddd'; x.fillText('S K Y L I N E', 256, 245, 500);
    const t = new THREE.Texture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  /** oyuncu arabası: tam detay */
  player() {
    const g = this.g, u = this.U(), root = new THREE.Group(), body = new THREE.Group(); root.add(body); this.pu = u; const add = (geo, mat, par, lay, cast, ro) => { const o = new THREE.Mesh(geo, mat); o.frustumCulled = false; o.layers.set(lay); o.renderOrder = ro; par.add(o); if (cast) { const d = new THREE.Mesh(cast, mat.depth); d.frustumCulled = false; d.layers.set(L_CCAST); par.add(d); } return o; };
    const mO = this.mat(false, false, u), mG = this.mat(false, true, u); add(this.parts.body0.op, mO, body, L_SELF, this.parts.body1.op, 1); add(this.parts.body0.tr, mG, body, L_SELF, null, 960); const lod = [add(this.parts.body1.op, mO, body, L_REFL, null, 1), add(this.parts.body1.tr, mG, body, L_REFL, null, 960)], full = body.children.filter((o) => o.layers.mask === 1 << L_SELF), W = [];
    for (let i = 0; i < 4; i++) { const h = new THREE.Group(), s = new THREE.Group(), left = i % 2 === 0; h.position.set(i < 2 ? 1.3325 : -1.3325, .3265, left ? -.755 : .755); if (!left) h.rotation.y = 0; const fl = new THREE.Group(); fl.scale.z = left ? 1 : -1; h.add(fl); fl.add(s); add(this.parts.wheel0.op, mO, s, L_SELF, this.parts.wheel1.op, 2); add(this.parts.caliper.op, mO, fl, L_SELF, null, 2); add(this.parts.wheel1.op, mO, s, L_REFL, null, 2); root.add(h); W.push({ h, s, left }); }
    g.scene.add(root); return { root, body, W, u, mats: [mO, mG], simple(v) { full.forEach((o) => o.visible = !v); lod.forEach((o) => v ? o.layers.enable(L_SELF) : o.layers.disable(L_SELF)); } };
  }
  /** rakipler / trafik: tek çağrıda örneklenmiş gövdeler ve tekerler */
  fleet(part, max, wheel = 'wheel1', cast = true) {
    const g = this.g, u = this.U(); const mk = (geo, mat, n, ro, cast) => { const e = new THREE.InstancedBufferGeometry(); e.index = geo.index; for (const k in geo.attributes) e.setAttribute(k, geo.attributes[k]); const A_ = {}; for (const k of ['i0', 'i1', 'i2', 'iC', 'iS']) { A_[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); A_[k].setUsage(THREE.DynamicDrawUsage); e.setAttribute(k, A_[k]); } e.instanceCount = 0; const o = new THREE.Mesh(e, mat); o.frustumCulled = false; o.layers.set(L_MAIN); o.renderOrder = ro; g.scene.add(o); let d; if (cast) { let ce = e; if (cast.isBufferGeometry) { ce = new THREE.InstancedBufferGeometry(); ce.index = cast.index; for (const k in cast.attributes) ce.setAttribute(k, cast.attributes[k]); for (const k in A_) ce.setAttribute(k, A_[k]); Object.defineProperty(ce, 'instanceCount', { get: () => Math.min(e.instanceCount, e.cap ?? 1e9), set() { } }); } d = new THREE.Mesh(ce, mat.depth); d.frustumCulled = false; d.layers.set(L_CCAST); g.scene.add(d); } return { e, A: A_, o, d }; };
    const mO = this.mat(true, false, u), P = this.parts[part]; const B = mk(P.op, mO, max, 3, cast && this.parts[part === 'traffic' ? 'traffic' : 'body2'].op), G = P.tr ? mk(P.tr, this.mat(true, true, u), max, 961) : null, W = mk(this.parts[wheel].op, mO, max * 4, 4, cast && this.parts.wheel2.op); if (G) { for (const k in B.A) G.e.setAttribute(k, B.A[k]); }
    const m = new THREE.Matrix4(), w = new THREE.Matrix4(), t = new THREE.Matrix4(), q = new THREE.Matrix4(); const put = (T, i, M, c, s) => { const e = M.elements; T.A.i0.setXYZW(i, e[0], e[4], e[8], e[12]); T.A.i1.setXYZW(i, e[1], e[5], e[9], e[13]); T.A.i2.setXYZW(i, e[2], e[6], e[10], e[14]); T.A.iC.setXYZW(i, ...c); T.A.iS.setXYZW(i, ...s); };
    return { u, max, cap: (n) => { B.e.cap = n; W.e.cap = n * 4; }, set: (list) => { let n = 0; for (const c of list) { if (n >= max) break; m.makeRotationFromEuler(new THREE.Euler(c.roll || 0, -c.a, c.pitch || 0, 'YXZ')); m.setPosition(c.x, c.y || 0, c.z); const S = [c.brake ? 1 : 0, c.lights ?? 0, 0, 1]; put(B, n, m, c.col, S); for (let k = 0; k < 4; k++) { const l = k % 2 === 0; w.makeTranslation(k < 2 ? 1.3325 : -1.3325, .3265, l ? -.755 : .755); if (k < 2) w.multiply(t.makeRotationY(-(c.steer || 0))); if (!l) w.multiply(t.makeScale(1, 1, -1)); w.multiply(q.makeRotationZ(-(c.spin || 0))); w.premultiply(m); put(W, n * 4 + k, w, c.col, S); } n++; } B.e.instanceCount = n; if (G) G.e.instanceCount = n; W.e.instanceCount = n * 4; for (const T of [B, W]) for (const k in T.A) T.A[k].needsUpdate = true; for (const o of [B.o, B.d, G?.o, W.o, W.d]) if (o) o.visible = n > 0; } };
  }
  /** yakındakiler ayrıntılı, uzaktakiler sade gövdeyle çizilir */
  fleetLod(near, far, max, dist) {
    const a = this.fleet(near, 4, 'wheel1', true), b = this.fleet(far, max, 'wheel2', false), N = [], F = [];
    return { env: (t) => { a.u.uCarEnv.value = b.u.uCarEnv.value = t; }, set: (list, x = 0, z = 0) => { N.length = F.length = 0; for (const c of list) { const d = Math.hypot(c.x - x, c.z - z); c.near = d < dist + (c.near ? 3 : 0) && N.length < 4; (c.near ? N : F).push(c); } a.set(N); b.set(F); } };
  }
  static color(i) { const c = COLORS[i % COLORS.length]; return [...lin(c[1]), c[2]]; }
  static rim(i) { return lin(RIMS[i % RIMS.length][1]); }
}

/** Temas gölgesi, duman, lastik izi, yağmur, kıvılcım */
export class Fx {
  constructor(g, city) {
    this.g = g; const mk = (ge, m, ro, lay = L_FX) => { const o = new THREE.Mesh(ge, m); o.frustumCulled = false; o.layers.set(lay); o.renderOrder = ro; g.scene.add(o); return o; };
    const quad = (n) => { const e = new THREE.InstancedBufferGeometry(); e.index = city.quad.index; e.setAttribute('position', city.quad.attributes.position); e.instanceCount = n; return e; };
    // temas gölgesi
    this.sN = 40; const se = quad(0); this.sA = new THREE.InstancedBufferAttribute(new Float32Array(this.sN * 4), 4); se.setAttribute('aI', this.sA); this.sO = mk(se, g.mat(`in vec3 position; in vec4 aI; out vec2 v; void main(){ float c=cos(aI.z),s=sin(aI.z); vec2 p=position.xy*vec2(2.75,1.28); v=p; vec3 w=vec3(aI.x+c*p.x-s*p.y,aI.w+.02,aI.y+s*p.x+c*p.y); vec4 q=viewMatrix*vec4(w,1.); q.xyz*=.997; gl_Position=projectionMatrix*q; }`, `in vec2 v; void main(){ vec2 d=abs(v)-vec2(1.98,.66); float r=length(max(d,0.)); float a=1.-smoothstep(.0,.55,r); float w=0.; for(int i=0;i<4;i++){ vec2 c=vec2(i<2?1.33:-1.33,i%2==0?.76:-.76); vec2 e=(v-c)*vec2(1.,1.7); w=max(w,exp(-dot(e,e)*14.)); } o=vec4(0.,0.,0.,max(a*a*.80,w*.92)); }`, { mul: true, transparent: true, depthWrite: false }), 55);
    // parçacıklar
    this.pN = 260; const pe = quad(this.pN); this.p0 = new THREE.InstancedBufferAttribute(new Float32Array(this.pN * 4), 4); this.p1 = new THREE.InstancedBufferAttribute(new Float32Array(this.pN * 4), 4); this.p2 = new THREE.InstancedBufferAttribute(new Float32Array(this.pN * 4), 4); for (const [k, a] of [['a0', this.p0], ['a1', this.p1], ['a2', this.p2]]) { a.setUsage(THREE.DynamicDrawUsage); pe.setAttribute(k, a); } this.pi = 0; this.p1.array.fill(-99);
    this.pO = mk(pe, g.mat(`in vec3 position; in vec4 a0,a1,a2; out vec2 v; out vec3 wp; out vec4 k; void main(){ float t=uTimeV-a1.w; float L=a2.x, f=clamp(t/L,0.,1.); vec3 w=a0.xyz+a1.xyz*(1.-exp(-t*1.6))/1.6; float sp=a2.z; w.y+=sp>.5?-4.9*t*t:t*.55; float s=sp>.5?.035:a0.w*(1.+f*4.5); vec4 p=viewMatrix*vec4(w,1.); float q=a1.w*9.+t*.6; vec2 e=mat2(cos(q),sin(q),-sin(q),cos(q))*position.xy; if(sp>.5){ vec3 vv=mat3(viewMatrix)*(a1.xyz-vec3(0.,9.8*t,0.)); vec2 d=normalize(vv.xy+1e-4); e=d*position.x*min(8.,length(vv)*.9)+vec2(-d.y,d.x)*position.y*.45; } p.xy+=e*s; v=position.xy; wp=w; k=vec4(t>=0.&&t<L?a2.y*(1.-f)*(1.-f)*min(1.,t*14.):0.,sp,f,a2.w); if(k.x<=0.) p=vec4(0.,0.,9.,1.); gl_Position=projectionMatrix*p; }`.replace('void main', 'uniform float uTimeV; void main'),
      `in vec2 v; in vec3 wp; in vec4 k; void main(){ float r=length(v); if(k.y>.5){ float a=max(0.,1.-r)*k.x; o=vec4(vec3(1.,.55,.18)*a*9.,0.); return; } float n=texture(uNoise,v*.22+k.w).b; float a=smoothstep(1.,.15,r+(n-.5)*.9)*k.x; if(a<.004) discard; float s=shadow(wp,vec3(0.,1.,0.)); vec3 c=vec3(.78)*(ambient(vec3(0.,1.,0.))+uSunCol*.45*s+lamps(wp,vec3(0.,1.,0.)))+headl(wp,vec3(0.,1.,0.))*.6; o=vec4(fog(c,wp)*a,a); }`, { premul: true, transparent: true, depthWrite: false, uniforms: { uTimeV: g.U.uTime } }), 970);
    // lastik izi
    this.kN = 1400; const ke = new THREE.BufferGeometry(); this.kP = new THREE.BufferAttribute(new Float32Array(this.kN * 4 * 4), 4); this.kP.setUsage(THREE.DynamicDrawUsage); ke.setAttribute('aP', this.kP); const I = new Uint16Array(this.kN * 6); for (let i = 0; i < this.kN; i++) I.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6); ke.setIndex(new THREE.BufferAttribute(I, 1)); this.ki = 0; this.last = {};
    this.kO = mk(ke, g.mat(`in vec4 aP; out float a; void main(){ a=aP.w; vec4 p=viewMatrix*vec4(aP.xyz,1.); p.xyz*=.9975; gl_Position=projectionMatrix*p; }`, `in float a; void main(){ if(a<.01) discard; o=vec4(0.,0.,0.,a*.62*(1.-.6*uWet)); }`, { mul: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 56);
    // yağmur
    this.rN = 1100; const re = quad(this.rN), R = new Float32Array(this.rN * 3); for (let i = 0; i < R.length; i++) R[i] = Math.random(); re.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 3)); this.rU = { uV: { value: new THREE.Vector3() } };
    this.rO = mk(re, g.mat(`in vec3 position, aR; uniform vec3 uV; uniform float uTimeV; out float a; out vec2 v; void main(){ vec3 B=vec3(26.,15.,26.); vec3 c=cameraPosition; vec3 w=aR*B+vec3(0.,-uTimeV*13.*(0.8+aR.x*.4),0.); w=mod(w-c,B)-B*.5+c; vec3 d=(vec3(0.,13.,0.)+uV)*.028; vec4 p0=viewMatrix*vec4(w,1.), p1=viewMatrix*vec4(w+d,1.); vec4 p=position.y>0.?p1:p0; vec2 n=normalize(vec2(-(p1.y-p0.y),p1.x-p0.x)+1e-5); p.xy+=n*position.x*(.006-.0012*p.z*.2); a=(1.-smoothstep(-2.5,-.6,max(p0.z,p1.z)))*smoothstep(-14.,-6.,p.z)*.8; v=position.xy; gl_Position=projectionMatrix*p; if(max(p0.z,p1.z)>-.5) gl_Position=vec4(0.,0.,9.,1.); }`,
      `in float a; in vec2 v; void main(){ float k=clamp(a,0.,1.)*max(0.,1.-v.x*v.x)*.20; vec3 c=uSkyHor*1.25+vec3(1.,.7,.42)*uNight*.12; o=vec4(c*k,k*.5); }`, { premul: true, transparent: true, depthWrite: false, uniforms: { ...this.rU, uTimeV: g.U.uTime } }), 980); this.rO.visible = false;
  }
  shadows(list) { let n = 0; for (const c of list) { if (n >= this.sN) break; this.sA.setXYZW(n++, c.x, c.z, c.a, c.y || 0); } this.sO.geometry.instanceCount = n; this.sA.needsUpdate = true; }
  puff(x, y, z, vx, vy, vz, size, life, alpha, spark = 0) { const i = this.pi = (this.pi + 1) % this.pN; this.p0.setXYZW(i, x, y, z, size); this.p1.setXYZW(i, vx, vy, vz, this.g.U.uTime.value); this.p2.setXYZW(i, life, alpha, spark, Math.random()); this.p0.needsUpdate = this.p1.needsUpdate = this.p2.needsUpdate = true; }
  skid(key, x, z, nx, nz, k) { const w = .115, L = this.last[key]; const c = [x - nx * w, z - nz * w, x + nx * w, z + nz * w, k]; if (L && k > .02) { const d = Math.hypot(x - L.x, z - L.z); if (d < .35) return; if (d < 5) { const i = this.ki = (this.ki + 1) % this.kN, p = this.kP, y = .012; p.setXYZW(i * 4, L.c[0], y, L.c[1], L.c[4]); p.setXYZW(i * 4 + 1, L.c[2], y, L.c[3], L.c[4]); p.setXYZW(i * 4 + 2, c[2], y, c[3], k); p.setXYZW(i * 4 + 3, c[0], y, c[1], k); p.clearUpdateRanges(); p.addUpdateRange(i * 16, 16); p.needsUpdate = true; } } if (k <= .02) this.last[key] = null; else this.last[key] = { x, z, c }; }
}
