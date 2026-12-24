import * as THREE from 'three';
import { L_MAIN, L_GROUND, L_CAST, L_SELF, L_FX, TIERS } from './gfx.js';
import * as A from './assets.js';
import { zones, Grass, roofs, balconies } from './detail.js';

const TY = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array, f4: Float32Array };
export class City {
  constructor(g) { this.g = g; this.scene = g.scene; this.near = []; }
  async load(onp) {
    const g = this.g, mob = Math.min(screen.width, screen.height) < 500, an = Math.min(g.r.capabilities.getMaxAnisotropy(), 4);
    const [{ m, b }, fc, fn, fm, gc, gn, noi, wat, tc, ta, surf] = await Promise.all([A.pack('city', onp), ...['fac_col', 'fac_nrm', 'fac_msk', 'gnd_col', 'gnd_nrm', 'noise', 'water', 'tree_col', 'tree_a'].map((n) => A.image(n + '.webp')), A.image('surface.png')]);
    this.m = m; this.b = {}; for (const [k, [o, n, t]] of Object.entries(m.bufs)) this.b[k] = new TY[t](b, o, n);
    const S = 512; this.fCol = A.array(fc, fm, 1, S, true, an); this.fNrm = A.array(fn, fm, 0, S, false, an); this.gCol = A.array(gc, null, 0, S, true, an * 2); this.gNrm = A.array(gn, null, 0, S, false, an);
    g.U.uNoise.value = A.tex(noi); this.wTex = A.tex(wat); const tt = A.pixels(tc), aa = A.pixels(ta), d = new Uint8Array(tt.length); for (let y = 0, H = tc.height, W = tc.width; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, q = ((H - 1 - y) * W + x) * 4; d[q] = tt[s]; d[q + 1] = tt[s + 1]; d[q + 2] = tt[s + 2]; d[q + 3] = aa[s]; }
    this.tTex = new THREE.DataTexture(d, tc.width, tc.height); this.tTex.colorSpace = THREE.SRGBColorSpace; this.tTex.generateMipmaps = true; this.tTex.minFilter = THREE.LinearMipmapLinearFilter; this.tTex.magFilter = THREE.LinearFilter; this.tTex.needsUpdate = true;
    const px = A.pixels(surf); this.sw = surf.width; this.sh = surf.height; this.surf = new Uint8Array(this.sw * this.sh); for (let i = 0; i < this.surf.length; i++) this.surf[i] = px[i * 4]; this.surfImg = surf;
    g.U.uWorld.value.set(m.x0, m.z0, 1 / (m.cs * m.nx), 1 / (m.cs * m.ny));
    await zones(this); await 0; this.ground(); await 0; this.buildings(); await 0; this.b.lamps = this.offRoad(this.b.lamps, 3, 2.5); this.b.trees = this.offRoad(this.b.trees, 2, 2.5); this.lampMap(); this.flora(); this.lampsMesh(); this.water(); this.landmarks(); this.walls(); this.nRoof = roofs(this); this.nBal = balconies(this); this.grass = new Grass(this);
  }
  /** 0 yol, 60 kaldırım, 120 çim, 180 bina, 240 su */
  surface(x, z) { const i = ((x - this.m.x0) / this.m.surf) | 0, j = ((z - this.m.z0) / this.m.surf) | 0; return i < 0 || j < 0 || i >= this.sw || j >= this.sh ? 60 : this.surf[j * this.sw + i]; }
  nearRiver(x, z) { for (const r of [0, 45, 90, 150]) for (let i = 0; i < 12; i++) if (this.surface(x + Math.cos(i * .5236) * r, z + Math.sin(i * .5236) * r) === 240) return true; return false; }
  /** sphere: yerel koordinatta. L_CAST istenirse yalnız derinlik yazan bir kardeş ağ eklenir */
  _mesh(geo, mat, layers, sphere, pos) {
    const mk = (mt, ls) => { const o = new THREE.Mesh(geo, mt); if (pos) o.position.copy(pos); o.updateMatrix(); o.matrixAutoUpdate = false; if (sphere) geo.boundingSphere = sphere; else o.frustumCulled = false; o.layers.disableAll(); ls.forEach((l) => o.layers.enable(l)); this.scene.add(o); return o; };
    const o = mk(mat, layers.filter((l) => l !== L_CAST)); if (layers.includes(L_CAST)) o.caster = mk(mat.depth, [L_CAST]); return o;
  }

  ground() {
    const { m, b, g } = this, C = b.chunks, CS = m.cs; const f = (k) => ({ value: k });
    this.gMat = g.mat(`in vec4 aP; out vec3 wp; flat out int mat;
      void main(){ mat=int(aP.w+.5); wp=vec3((aP.x-1000.)/250., aP.z/64.-8., -(aP.y-1000.)/250.)+modelMatrix[3].xyz; vec4 v=viewMatrix*vec4(wp,1.); if(mat==4||mat==5) v.xyz*=.9982; gl_Position=projectionMatrix*v; }`,
    `in vec3 wp; flat in int mat; uniform sampler2DArray uC,uN; uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflK,uReflD,uMS;
      void main(){ vec3 V=normalize(cameraPosition-wp); float dist=length(cameraPosition-wp); vec3 N=vec3(0.,1.,0.), alb; float ro=.9, cov=1., gk=mat==2?1.:0., por=1.; vec4 nz=texture(uNoise,wp.xz/61.), n2=texture(uNoise,wp.zx/13.7+.3);
        if(mat>=6){ N=normalize(cross(dFdx(wp),dFdy(wp))); if(dot(N,V)<0.) N=-N; }
        if(mat==8){ vec2 t=normalize(vec2(-N.z,N.x)+1e-5); float u=dot(wp.xz,t), fw=fwidth(u); float p=fract(u/.13); float pat=(wp.y>1.02||wp.y<.24&&wp.y>.18||p<.26||fract(u/2.6)<.03)?1.:0.; pat=mix(pat,.42,smoothstep(.03,.12,fw)); cov=pat; if(uMS>.5?pat<.1:pat<fract(52.9829*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*.98+.01) discard; alb=vec3(.055,.065,.06); ro=.5; por=0.; }
        else if(mat==7){ vec2 t=vec2(-N.z,N.x); vec2 u=vec2(dot(wp.xz,t),wp.y); alb=vec3(.36,.34,.31)*(.7+.5*nz.r)*(smoothstep(.0,.03,abs(fract(u.y/1.2)-.5)*1.2-.0)*.25+.75); alb*=mix(.45,1.,smoothstep(-5.,-2.,wp.y)); }
        else if(mat==6){ alb=vec3(.46,.45,.43)*(.8+.4*n2.r); ro=.7; }
        else if(mat==5){ alb=vec3(.30,.27,.25); ro=.28; por=0.; }
        else { int l=mat==4?0:mat; float sc=l==0?2.3:(l==2?2.6:2.); vec2 uv=wp.xz/sc; vec4 c=texture(uC,vec3(uv,float(l))); vec3 q=texture(uN,vec3(uv,float(l))).rgb; alb=c.rgb; ro=q.b; if(l==1) alb*=.60; if(l==3) alb*=.85; vec2 nn=(q.rg*2.-1.)*(1.-smoothstep(25.,110.,dist)*.8)*(l==0?.42:1.); N=normalize(vec3(nn.x,1.,-nn.y));
          
        #if SH_Q>0
          float nr=1.-smoothstep(22.,70.,dist);
          if(l==0&&nr>.01){ // aşınma, çatlak ve yağ lekesi: albedo + normal + pürüzlülük birlikte değişir
            float zone=fbm(wp.xz/23.); vec2 wq=wp.xz+vec2(vn(wp.xz*.7),vn(wp.zx*.7+9.))*1.7; vec3 cd=vnd(wq*.55); vec2 wj=wq+vec2(vn(wp.xz*6.),vn(wp.zx*6.+3.))*.16; cd=vnd(wj*.8); float cw=abs(cd.x-.5)/max(length(cd.yz),.35); float ck=(1.-smoothstep(.004,.016,cw))*smoothstep(.56,.68,zone)*smoothstep(.38,.56,vn(wp.xz*1.3+40.))*(mat==4?.35:1.)*exp(-dist*.05); float oil=smoothstep(.60,.78,fbm(wp.xz*.42+31.)); vec3 g1=vnd(wp.xz*11.), g2=vnd(wp.xz*37.+5.);
            nn+=(-(g1.yz*.055+g2.yz*.030)+cd.yz*ck*.35*sign(cd.x-.5))*nr*vec2(1.,-1.); N=normalize(vec3(nn.x,1.,-nn.y)); alb*=1.-(ck*.45+oil*.24)*nr; ro=clamp(ro+(g1.x-.5)*.16+ck*.2-oil*.34*nr,.2,1.); }
          else if((l==1||l==3)&&nr>.01){ vec3 g1=vnd(wp.xz*7.); float st=fbm(wp.xz*.6+3.); N=normalize(N+vec3(-g1.y,0.,-g1.z)*.05*nr); alb*=mix(1.,.72+.5*st,nr); ro=clamp(ro+(st-.5)*.35,.2,1.); }
        #endif
          if(l==0){ alb*=.62+.42*nz.r+.22*n2.b; float seam=smoothstep(.62,.66,nz.g)*.16; alb*=1.-seam; }
          vec2 zn=texture(uZone,(wp.xz-uWorld.xy)*uWorld.zw).rg; float rd=(zn.g*255.-128.)/6.;
          vec2 dq=fwidth(uv)*512.; float ld=max(0.,.5*log2(max(dq.x*dq.y,1e-6)));
          if(l==2) alb=lawn(wp.xz)*(.55+1.9*dot(c.rgb,vec3(.4)))*2.0;
          else if(l==1&&(zn.r>.05||rd>4.)){ // kaldırımın gerisi: çim avlu, asfalt otopark ya da taş
            float e=fbm(wp.xz*1.3)-.5, lw=smoothstep(.40,.60,zn.r+e*.45), ya=smoothstep(.50,.53,vn(wp.xz/34.+3.)+e*.05)*smoothstep(4.2,4.6,rd);
            if(ya>.01){ vec3 a=textureLod(uC,vec3(uv,0.),ld).rgb*(.75+.5*nz.r); vec2 pk=mat2(.94,.342,-.342,.94)*wp.xz; vec2 pf=fract(pk/vec2(2.6,11.)); float ln=(1.-smoothstep(.018,.03,abs(pf.x-.5)))*step(pf.y,.44)*step(.45,vn(floor(pk/vec2(26.,11.))+.5)); a=mix(a,vec3(.42),ln*.65*(.5+c.r)); alb=mix(alb,a,ya); ro=mix(ro,.86,ya); N=normalize(mix(N,vec3(0.,1.,0.),ya*.6)); }
            if(lw>.01){ vec3 a=lawn(wp.xz)*(.55+1.9*dot(textureLod(uC,vec3(uv,2.),ld).rgb,vec3(.4)))*2.; vec2 n3=textureLod(uN,vec3(uv,2.),ld).rg*2.-1.; a=mix(a,vec3(.13,.10,.07),(1.-lw)*.8); alb=mix(alb,a,lw); ro=mix(ro,.95,lw); N=normalize(mix(N,vec3(n3.x,1.,-n3.y),lw)); gk=lw; }
            } if(l==1&&DET(25.,45.)){ float curb=smoothstep(1.4,.2,abs(rd))*(1.-gk)*(1.-smoothstep(SH_Q>1?30.:15.,SH_Q>1?45.:25.,dist)); alb*=1.-.22*curb; float gum=step(.93,h21(floor(wp.xz*5.)))*(1.-smoothstep(.10,.16,length(fract(wp.xz*5.)-.5)))*(1.-smoothstep(8.,18.,dist)); alb*=1.-.35*gum*(1.-gk); }
          #if SH_Q>0
          else if(l==0&&mat==0&&DET(45.,90.)){ // yama, rögar, oluk kiri
            vec2 g=mat2(.94,.342,-.342,.94)*wp.xz, i=floor(g/vec2(9.,13.)); vec4 rr=vec4(h21(i),h21(i+37.),h21(i+91.),h21(i+13.)); vec2 p=g-(i+.5)*vec2(9.,13.)-(rr.xy-.5)*vec2(4.,5.), hs=vec2(.5+rr.z*1.1,.9+rr.w*2.6); vec2 q=abs(p)-hs; float sd=max(q.x,q.y)+(vn(wp.xz*5.)-.5)*.05, on=step(.52,h21(i+5.))*(1.-smoothstep(SH_Q>1?60.:30.,SH_Q>1?90.:45.,dist)); float pt=1.-smoothstep(-.01,.02,sd); alb=mix(alb,alb*.66+.004,pt*on); ro=mix(ro,.80,pt*on); alb*=1.-.55*on*(1.-smoothstep(.02,.05,abs(sd)));
            vec2 im=floor(g/19.), mc=g-(im+.5)*19.-(vec2(h21(im+3.),h21(im+8.))-.5)*11.; float mr=length(mc); if(mr<.42&&rd<-1.1){ float rg=smoothstep(.31,.33,mr)*(1.-smoothstep(.37,.39,mr)); float wf=step(.5,fract(mc.x*9.+.5*step(.5,fract(mc.y*9.))))*(1.-step(.31,mr)); alb=mix(alb,vec3(.085,.08,.075)*(.7+.6*wf),1.-smoothstep(.38,.42,mr)); alb*=1.-.6*rg; ro=mix(ro,.38,1.-smoothstep(.36,.42,mr)); }
            float gut=smoothstep(-1.5,-.1,rd)*(.35+.65*fbm(wp.xz*1.1)); alb*=mix(vec3(1.),vec3(.60,.55,.48),gut*.75); }
          #endif
          if(l==1||l==3) alb*=.72+.5*nz.r;
          if(mat==4){ float w=smoothstep(.16,.42,n2.r*.6+c.r+.12); alb=mix(alb,vec3(.74,.74,.71)*(.8+.2*nz.r),w*.92); ro=.55; } }
        float wet=uWet*por, pud=0.; if(mat<=6&&gk<.5){ pud=wet*smoothstep(.50,.66,nz.g*.72+n2.g*.30+(mat==0?.05:-.04)); alb*=mix(1.,.46,wet); ro=mix(ro,.32,wet*.85); ro=mix(ro,.045,pud); N=normalize(mix(N,vec3(0.,1.,0.),max(pud*.97,wet*.35))); }
        float s=shadow(wp,vec3(0.,1.,0.)); float nl=max(dot(N,uSunDir),0.); vec3 L=ambient(N)+uSunCol*nl*s+lamps(wp,N)+headl(wp,N); vec3 c=alb*L; if(gk>.01){ float bl=fbm(wp.xz*2.6); vec3 Ng=normalize(vec3((bl-.5)*.7,.8,(vn(wp.zx*5.)-.5)*.7)); c*=mix(1.,.62+.6*bl,gk); c+=sss(Ng,V,alb*vec3(1.35,1.5,.55),.55+.6*bl)*s*.8*gk; c+=rim(Ng,V,s,.10)*alb*2.; }
        float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y);
        c+=uSunCol*ggx(N,V,uSunDir,clamp(ro,.12,1.))*nl*s*fr*mix(mix(mat==1||mat==3?.55:.8,2.6,uWet),.12,gk); float gl=1.-smoothstep(.1,.75,ro); vec3 e=envS(R,ro);
        if(uReflK>.5&&wet>.01){ vec4 p=uReflM*vec4(wp,1.); vec2 u=p.xy/p.w; vec2 dn=N.xz*.10/(1.+dist*.02); float bl=(ro*.06+.002)*(1.+min(dist,60.)*.01); float j=(h21(gl_FragCoord.xy)-.5); vec3 a=vec3(0.); for(int i=-2;i<=2;i++) a+=min(texture(uRefl,clamp(u+dn+vec2(0.,(float(i)+j)*bl),.002,.998)).rgb,vec3(9.)); a/=5.; e=a; }
        c+=e*fr*gl*mix(.55,1.,wet)*(.35+.65*max(s,uWet)); if(uWet>.01) c+=e*gl*wet*.055;
        if(uReflD>.01&&mat<=6&&gk<.5){ vec4 p=uReflM*vec4(wp,1.); vec2 u=p.xy/p.w+N.xz*.055; float j=ign()-.5; vec3 a=vec3(0.); for(int i=-3;i<=3;i++) a+=min(textureLod(uRefl,clamp(u+vec2(j*.003,(float(i)+j*.5)*(.006+.010*ro)),.002,.998),1.6+ro).rgb,vec3(5.)); float f2=.045+.75*pow(1.-max(dot(vec3(0.,1.,0.),V),0.),4.); c+=a/7.*f2*uReflD*(1.15-ro*.75)*(mat==0||mat==4?1.:.5); }
        o=vec4(fog(c,wp),uMS>.5?cov:1.); }`, { uniforms: { uC: f(this.gCol), uN: f(this.gNrm) }, side: THREE.DoubleSide }); this.gMat.alphaToCoverage = true;
    this.chunks = [];
    for (let i = 0; i < m.nx; i++) for (let j = 0; j < m.ny; j++) {
      const k = i * m.ny + j, [v0, vn, i0, inn, c0, cn, s0, sn, w0, wn] = C.subarray(k * 10, k * 10 + 10), ox = m.x0 + i * CS; // z = -(Y0 + j*cs)
      const zz = -(m.z0 + j * CS); const nv = vn + cn * 6 + sn * 8 + wn * 12, P = new Uint16Array(nv * 4), I = new Uint32Array(inn + cn * 12 + sn * 12 + wn * 24); let p = 0, q = inn;
      const Y = [8, 8.13, 8.11, 8.13, 8.0, 8.0], put = (x, y, h, t) => { P[p++] = x; P[p++] = y; P[p++] = Math.round(h * 64); P[p++] = t; };
      for (let a = 0; a < vn; a++) { const o = (v0 + a) * 3, t = b.gv[o + 2]; put(b.gv[o], b.gv[o + 1], Y[t], t); }
      I.set(b.gi.subarray(i0, i0 + inn)); const quad = (a, c, d, e) => { I[q++] = a; I[q++] = c; I[q++] = d; I[q++] = a; I[q++] = d; I[q++] = e; };
      for (let a = 0; a < cn; a++) { const o = (c0 + a) * 4, [x0, y0, x1, y1] = b.curb.subarray(o, o + 4); let dx = x1 - x0, dy = y1 - y0; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const nx = dy * 62, ny = -dx * 62, n = p / 4, cl = (v) => Math.max(0, Math.min(65535, v)); put(x0, y0, 8, 6); put(x1, y1, 8, 6); put(x0, y0, 8.145, 6); put(x1, y1, 8.145, 6); put(cl(x0 + nx), cl(y0 + ny), 8.145, 6); put(cl(x1 + nx), cl(y1 + ny), 8.145, 6); quad(n, n + 1, n + 3, n + 2); quad(n + 2, n + 3, n + 5, n + 4); }
      const wall = (arr, o, lo, hi, t) => { const [x0, y0, x1, y1] = arr.subarray(o, o + 4), n = p / 4; put(x0, y0, lo, t); put(x1, y1, lo, t); put(x1, y1, hi, t); put(x0, y0, hi, t); quad(n, n + 1, n + 2, n + 3); };
      for (let a = 0; a < sn; a++) { const o = (s0 + a) * 4; wall(b.skirt, o, 2.9, 8.13, 7); wall(b.skirt, o, 8.13, 9.2, 8); }
      for (let a = 0; a < wn; a++) { const o = (w0 + a) * 4; wall(b.bedge, o, 6.2, 8.13, 7); wall(b.bedge, o, 8.13, 9.25, 8); }
      if (!q) { this.chunks.push(null); continue; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('aP', new THREE.BufferAttribute(P.subarray(0, p), 4)); geo.setIndex(new THREE.BufferAttribute(p / 4 < 65536 ? new Uint16Array(I.subarray(0, q)) : I.subarray(0, q), 1));
      const o = this._mesh(geo, this.gMat, [L_GROUND], new THREE.Sphere(new THREE.Vector3(CS / 2, 0, -CS / 2), CS * .74), new THREE.Vector3(ox, 0, zz)); o.renderOrder = 50; this.chunks.push({ x: ox + CS / 2, z: zz - CS / 2, g: o });
    }
  }

  buildings() {
    const { m, b, g } = this, CS = m.cs, H = b.bh, nB = H.length / 18, f = (k) => ({ value: k });
    this.bMat = g.mat(`in vec4 aP; in vec4 aN; in vec2 aU; in vec4 aT; out vec3 wp; out vec3 n; out vec2 uv; flat out vec4 tint; flat out int lay; out float hy;
      void main(){ wp=aP.xyz*.02+modelMatrix[3].xyz; n=aN.xyz; uv=aU/64.; tint=aT; lay=int(aP.w+.5); hy=aN.w; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
    `in vec3 wp; in vec3 n; in vec2 uv; flat in vec4 tint; flat in int lay; in float hy; uniform sampler2DArray uC,uN; uniform float uDet;
      void main(){ vec3 V=normalize(cameraPosition-wp); float dist=length(cameraPosition-wp); vec3 G=n; int l=lay; vec2 u=uv; vec3 T,B; bool roof=l>=13;
        if(roof){ G=normalize(cross(dFdx(wp),dFdy(wp))); if(G.y<0.) G=-G; T=normalize(vec3(-G.z,0.,G.x)+vec3(1e-4,0.,0.)); B=cross(G,T); if(B.y<0.){B=-B;} u=l==13?vec2(dot(wp,T),dot(wp,B))/3.:wp.xz/6.; } else { G=normalize(n); T=normalize(vec3(G.z,0.,-G.x)); B=vec3(0.,1.,0.); }
        // pencere girintisi: pencere bölgesinde doku bakış yönünde kaydırılır, kasa gölgesi oluşur
        float rev=0., hole=0.; vec2 u0=u; vec3 Vt=vec3(dot(V,T),dot(V,B),max(dot(V,G),.12)); vec2 sc=l==10||l==11?vec2(6.,4.2):vec2(6.,6.6);
        #if SH_Q>0
          bool deep=l!=3&&l!=4&&l<12; if(deep&&DET(80.,120.)){ float hz=textureLod(uN,vec3(u,float(l)),4.).a; hole=smoothstep(.40,.52,hz)*(1.-smoothstep(SH_Q>1?80.:55.,SH_Q>1?120.:80.,dist)); if(hole>.01){ vec2 off=Vt.xy/Vt.z/sc*(l==7?.34:.20); off=clamp(off,-.022,.022)*hole; u=u0-off; float h2=textureLod(uN,vec3(u,float(l)),4.).a; rev=hole*(1.-smoothstep(.22,.50,h2)); } }
        #endif
        vec4 c=texture(uC,vec3(u,float(l))), q=texture(uN,vec3(u,float(l))); float gl=q.a, ro=q.b; vec3 alb=c.rgb*mix(vec3(1.),mix(vec3(dot(tint.rgb*tint.rgb,vec3(.3,.6,.1))),tint.rgb*tint.rgb,.42)*1.02,c.a); alb*=1.-.42*rev; if(l==3||l==4||l==9) alb*=mix(vec3(1.),tint.rgb,.6);
        vec2 nn=q.rg*2.-1.; float nf=1.-smoothstep(60.,260.,dist); vec3 N=normalize(G+(T*nn.x+B*nn.y)*nf); vec4 nz=texture(uNoise,vec2(dot(wp.xz,T.xz),wp.y)/47.); 
        #if SH_Q>0
          float nb=1.-smoothstep(35.,110.,dist); if(!roof&&nb>.01&&gl<.5){ vec2 q2=vec2(dot(wp.xz,T.xz),wp.y); vec3 g=vnd(q2*9.), g3=vnd(q2*vec2(1.7,.16)+hy*3.); float stain=smoothstep(.52,.86,g3.x)*fbm(q2*.5); N=normalize(N-(T*g.y+B*g.z)*.055*nb*(1.-gl)); alb*=1.-.55*stain*nb; ro=clamp(ro+(g.x-.5)*.2+stain*.2,.15,1.); }
        #endif
        #if SH_Q>0
          if(!roof&&l<12&&DET(70.,140.)&&gl<.5){ float ab=textureLod(uN,vec3(u0+vec2(0.,.085),float(l)),3.).a, un=vn(vec2(dot(wp.xz,T.xz)*7.,wp.y*.35)); alb*=1.-.34*smoothstep(.25,.8,ab)*smoothstep(.35,.8,un)*(1.-smoothstep(SH_Q>1?90.:45.,SH_Q>1?140.:70.,dist)); } // pencere altı akıntısı
          if(roof&&l==13){ alb=mix(alb,vec3(dot(alb,vec3(.33)))*vec3(1.25,.92,.78),.45)*(.75+.45*fbm(wp.xz*.5)); }
          if(roof&&l==14){ vec2 rq=wp.xz/vec2(1.05,7.); alb*=.86+.14*smoothstep(.0,.05,abs(fract(rq.x)-.5)); alb*=.72+.5*fbm(wp.xz*.35); ro=mix(ro,.35,smoothstep(.62,.75,fbm(wp.xz*.16+4.))*.6); }
        #endif
        if(l==2){ vec2 pf=vec2(fract(u0.x),fract(u0.y*2.)); if(pf.x>.548&&pf.x<.962&&pf.y>.05&&pf.y<.41){ int bc=int(tint.a*255.+.5)%5; vec3 pc=bc==0?vec3(.55,.36,.18):bc==1?vec3(.50,.47,.40):bc==2?vec3(.20,.30,.36):bc==3?vec3(.42,.17,.12):vec3(.30,.36,.24); alb=mix(vec3(.11,.105,.10),pc*(.55+.5*c.g),smoothstep(-6.,2.,dist-uDet)); } }
        alb*=.74+.52*nz.r; alb*=1.-.35*smoothstep(3.5,0.,wp.y)*(1.-gl)*(.5+nz.g);
        float ao=roof?1.:mix(.42,1.,smoothstep(-1.,13.,wp.y)); float s=shadow(wp,G); s*=1.-.6*rev; vec3 L=ambient(N)*ao*(1.-.5*rev)+uSunCol*max(dot(N,uSunDir),0.)*s+lamps(wp,N)+headl(wp,N); vec3 col=alb*L*(1.-gl*.4); if(!roof) col+=uSunCol*ggx(N,V,uSunDir,clamp(ro,.3,1.))*max(dot(N,uSunDir),0.)*s*(1.-gl)*.05;
        vec3 room=vec3(0.); float rk=0.;
        #if SH_Q>0
          if(gl>.85&&l!=8&&DET(60.,150.)){ // camın arkasında gerçek derinlikte oda (kutu izdüşümü)
            vec2 cell=l==10?vec2(3.,4.2):vec2(3.,3.3); vec2 pm=u0*sc, ci=floor(pm/cell); vec3 p=vec3(fract(pm/cell),0.); vec3 rd=-vec3(Vt.xy/cell,Vt.z/(l==10?6.:4.2)); vec3 iv=1./(rd+vec3(1e-5)); float tx=((rd.x>0.?1.:0.)-p.x)*iv.x, ty=((rd.y>0.?1.:0.)-p.y)*iv.y, tz=-1.*iv.z; float t=min(min(tx,ty),tz); vec3 hp=p+rd*t; hp.z=-hp.z; float hr=h21(ci+tint.xy*61.); vec3 wc=mix(vec3(.55,.50,.42),mix(vec3(.42,.48,.52),vec3(.58,.42,.32),fract(hr*7.)),.5);
            room=t==ty?(rd.y>0.?vec3(.66):vec3(.20,.13,.08)):(t==tz?wc*(.75+.25*step(.42,abs(hp.x-.5)))*(hp.y<.34&&abs(hp.x-.35-.3*hr)<.24?.35:1.):wc*.85); room*=(1.-.72*hp.z); rk=1.-smoothstep(SH_Q>1?90.:40.,SH_Q>1?150.:60.,dist); float bl=step(.70,fract(hr*13.))*step(1.-fract(hr*29.)*.8,p.y); if(l==10){ // vitrin: raflar, ürünler, tavan armatürü
              vec2 sp=t==tz?hp.xy*vec2(7.,6.):hp.zy*vec2(9.,6.); vec2 si=floor(sp), sf=fract(sp); float g1=h21(si+hr*50.), g2=h21(si.yx+hr*31.); vec3 pr=mix(vec3(.55,.12,.10),mix(vec3(.12,.25,.42),vec3(.65,.55,.25),step(.6,g2)),step(.35,g2)); if(t!=ty&&hp.y<.62) room=mix(vec3(.10,.09,.08),pr*(.5+.6*g1),step(.12,sf.x)*step(.16,sf.y)*step(sf.y,.55+.35*g1))*(1.-.5*hp.z); if(t==ty&&rd.y>0.) room+=vec3(1.6)*step(abs(hp.x-.5),.06)*step(.3,fract(hp.z*3.)); bl=0.; }
            room=mix(room,vec3(.60,.57,.50),bl); }
        #endif
        if(gl>.02){ vec2 id=floor(u*(l==3||l==4?vec2(4.,2.):(l==5?vec2(6.,2.):(l==7?vec2(4.,2.):(l==9?vec2(8.,2.):vec2(2.,2.)))))); float h=h21(id+tint.xy*37.+floor(tint.a*255.)), h2=h21(id.yx*1.7+tint.zy*51.); vec3 M=normalize(G+(T*(h-.5)+B*(h2-.5))*.035); vec3 R=reflect(-V,M); float up=R.y; float fr=.06+.94*pow(1.-max(dot(M,V),0.),5.); fr=max(fr,(l==3||l==4)?.34:.16);
          vec3 e=envS(vec3(R.x,abs(R.y)+.02,R.z),.10); float can=smoothstep(-.10,.42,up+(wp.y-14.)/70.); e=mix(ambient(vec3(0.,.1,0.))*.42,e,can); col=mix(col,room*(ambient(G)*.22+uSunCol*.030*s)*ao,rk*gl*.85); col+=e*fr*gl; col+=uSunCol*ggx(M,V,uSunDir,.13)*s*gl*.10;
          float on=(l==10?.95:(l==3||l==4||l==5?.24:.33)); if(l==11) on=.3; float lit=step(h,on*uNight*1.02); vec3 lc=mix(vec3(1.,.62,.28),vec3(.86,.93,1.),step(.62,h2)*(l>=3&&l<=5?1.:.35)); if(l==10) lc=mix(lc,vec3(1.,.9,.75),.6); float br=(.14+1.15*h2*h2)*(l==10?1.7:1.); float tex=.45+c.r*2.2; col+=lc*lit*br*gl*mix(vec3(min(tex,1.5)),room*2.6,rk)*uNight*(l==10?1.1:.95); }
        if(l==10&&uNight>.3&&gl<.5){ float sg=step(.74,fract(u.y))*step(fract(u.y),.86); col+=c.rgb*sg*uNight*1.3; }
        if(l==7&&uNight>.3) col+=alb*vec3(.55,.35,.75)*uNight*.55*smoothstep(0.,120.,wp.y)*(1.-gl);
        o=vec4(fog(col,wp),1.); }`, { uniforms: { uC: f(this.fCol), uN: f(this.fNrm) } });
    const hdr = []; let bp = 0, bv = 0, bi = 0; const by = new Map(), tall = [];
    for (let k = 0; k < nB; k++) { const o = k * 18, n = H[o + 10] + H[o + 11] + H[o + 12] + H[o + 13], e = { o, c: H[o], bp, bv, bi, n }; bp += n; bv += H[o + 14]; bi += H[o + 15]; hdr.push(e); if (!by.has(e.c)) by.set(e.c, []); by.get(e.c).push(e); if (H[o + 2] > 45 * 50) tall.push(e); }
    const P = new Int16Array(4 * 60000), N = new Int8Array(4 * 60000), U = new Uint16Array(2 * 60000), T = new Uint8Array(4 * 60000), I = new Uint32Array(200000); this.lights = [];
    const build = (list, cx, cz) => {
      let v = 0, q = 0; const vert = (x, y, z, l, nx, ny, nz, u, w, t) => { P[v * 4] = x; P[v * 4 + 1] = y; P[v * 4 + 2] = z; P[v * 4 + 3] = l; N[v * 4] = nx * 127; N[v * 4 + 1] = ny * 127; N[v * 4 + 2] = nz * 127; N[v * 4 + 3] = 0; U[v * 2] = u * 64; U[v * 2 + 1] = w * 64; T[v * 4] = t[0]; T[v * 4 + 1] = t[1]; T[v * 4 + 2] = t[2]; T[v * 4 + 3] = t[3]; return v++; };
      for (const e of list) {
        const o = e.o, z0 = H[o + 1], ev = H[o + 2], fl = H[o + 3], st = fl & 15, flat = fl >> 4 & 1, gf = fl >> 5 & 1, h = H[o + 16], t = [H[o + 4], H[o + 5], H[o + 6], h & 255], rt = [H[o + 7], H[o + 8], H[o + 9], h & 255], hgt = (ev - z0) / 50; let base = e.bp;
        const shop = gf && hgt > 7 && st !== 7 && st !== 8 && st !== 2 && !(st === 3 || st === 4), G0 = shop ? Math.min(ev, z0 + 210) : z0, fls = Math.max(1, Math.round((ev - G0) / 50 / (st === 8 ? 6.6 : 3.3))) * (st === 8 ? 2 : 1), small = hgt < 4.6, corn = (st === 0 || st === 1 || st === 7) && hgt > 9 && !small;
        for (let r = 0; r < 4; r++) {
          const n = H[o + 10 + r]; for (let a = 0; a < n; a++) {
            const i0 = (base + a) * 2, i1 = (base + (a + 1) % n) * 2, x0 = b.bp[i0] + cx, y0 = -b.bp[i0 + 1] + cz, x1 = b.bp[i1] + cx, y1 = -b.bp[i1 + 1] + cz, dx = (x1 - x0) / 50, dz = (y1 - y0) / 50, L = Math.hypot(dx, dz); if (L < .05) continue; const nx = -dz / L, nz = dx / L;
            let ly = st, bays = Math.round(L / 3); if (small || bays < 1 || (st === 8 && L < 5)) ly = st === 6 ? 12 : (st === 3 || st === 4 || st === 9 ? st : 12); let us = bays < 1 || ly === 12 ? L / 6 : bays / 2; const uo = ly === 12 ? 0 : (h & 1) * .5, vt = fls / 2;
            const w = (lo, hi, l, u0, u1, v0, v1) => { const k = v; vert(x0, lo, y0, l, nx, 0, nz, u0, v0, t); vert(x1, lo, y1, l, nx, 0, nz, u1, v0, t); vert(x1, hi, y1, l, nx, 0, nz, u1, v1, t); vert(x0, hi, y0, l, nx, 0, nz, u0, v1, t); I[q++] = k; I[q++] = k + 1; I[q++] = k + 2; I[q++] = k; I[q++] = k + 2; I[q++] = k + 3; };
            if (shop) { const sl = bays >= 1 ? ((h >> 3) + (a >> 1)) % 5 < 3 ? 10 : 11 : 12; w(z0, G0, sl, 0, sl === 12 ? L / 6 : Math.max(.5, Math.round(L / 3) / 2), 0, 1); }
            if (ev > G0 + 10) w(G0, ev, ly, uo, uo + us, 0, vt);
            if (corn && r === 0 && L > 1.2) { const e_ = 22, ox = nx * e_, oz = nz * e_, k = v, c2 = [Math.min(255, t[0] + 14), Math.min(255, t[1] + 14), Math.min(255, t[2] + 14), t[3]]; const V = (x, y, z, ny) => vert(x, y, z, 12, nx * (1 - Math.abs(ny)), ny, nz * (1 - Math.abs(ny)), x / 300 + 20, y / 300, c2); V(x0, ev - 45, y0, -.6); V(x1, ev - 45, y1, -.6); V(x1 + ox, ev - 18, y1 + oz, -.6); V(x0 + ox, ev - 18, y0 + oz, -.6); V(x0 + ox, ev - 18, y0 + oz, 0); V(x1 + ox, ev - 18, y1 + oz, 0); V(x1 + ox, ev + 14, y1 + oz, 0); V(x0 + ox, ev + 14, y0 + oz, 0); V(x0 + ox, ev + 14, y0 + oz, .9); V(x1 + ox, ev + 14, y1 + oz, .9); V(x1, ev + 14, y1, .9); V(x0, ev + 14, y0, .9); for (let s = 0; s < 12; s += 4) { I[q++] = k + s; I[q++] = k + s + 1; I[q++] = k + s + 2; I[q++] = k + s; I[q++] = k + s + 2; I[q++] = k + s + 3; } }
          } base += n;
        }
        const nv = H[o + 14], ni = H[o + 15], k = v, rl = flat ? 14 : (rt[0] > rt[2] + 24 ? 13 : 14); for (let a = 0; a < nv; a++) { const s = (e.bv + a) * 3; vert(b.bv[s] + cx, b.bv[s + 2], -b.bv[s + 1] + cz, rl, 0, 1, 0, 0, 0, rt); } for (let a = 0; a < ni; a++) I[q++] = k + b.bi[e.bi + a];
      }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('aP', new THREE.BufferAttribute(P.slice(0, v * 4), 4)); ge.setAttribute('aN', new THREE.BufferAttribute(N.slice(0, v * 4), 4, true)); ge.setAttribute('aU', new THREE.BufferAttribute(U.slice(0, v * 2), 2)); ge.setAttribute('aT', new THREE.BufferAttribute(T.slice(0, v * 4), 4, true)); ge.setIndex(new THREE.BufferAttribute(v < 65536 ? Uint16Array.from(I.subarray(0, q)) : I.slice(0, q), 1)); return ge;
    };
    let tri = 0; for (const [c, list] of by) {
      const i = (c / m.ny) | 0, j = c % m.ny, ox = m.x0 + i * CS, oz = -(m.z0 + j * CS); const ge = build(list, 0, 0); tri += ge.index.count / 3; let top = 0; for (const e of list) top = Math.max(top, H[e.o + 2] / 50);
      const o = this._mesh(ge, this.bMat, [L_MAIN, L_CAST], new THREE.Sphere(new THREE.Vector3(CS / 2, top / 2, -CS / 2), Math.hypot(CS * .78, top / 2)), new THREE.Vector3(ox, 0, oz)); o.renderOrder = 10; const ch = this.chunks[c]; if (ch) { ch.b = o; ch.top = top; } else this.chunks[c] = { x: ox + CS / 2, z: oz - CS / 2, b: o, top };
    }
    // ufuk çizgisi: uzak parçalar kapansa da kuleler görünür
    this.sky = []; const g4 = new Map(); for (const e of tall) { if (!g4.has(e.c)) g4.set(e.c, []); g4.get(e.c).push(e); }
    for (const [c, list] of g4) { const i = (c / m.ny) | 0, j = c % m.ny, ox = m.x0 + i * CS, oz = -(m.z0 + j * CS); const o = this._mesh(build(list, 0, 0), this.bMat, [L_MAIN], new THREE.Sphere(new THREE.Vector3(CS / 2, 90, -CS / 2), 260), new THREE.Vector3(ox, 0, oz)); o.visible = false; this.chunks[c].far = o; for (const e of list) if (H[e.o + 2] > 90 * 50) this.lights.push([ox + b.bp[e.bp * 2] / 50, H[e.o + 2] / 50 + 2, oz - b.bp[e.bp * 2 + 1] / 50]); }
    this.stats = { bina: nB, ucgen: tri };
  }

  lampMap() {
    const { m, b, g } = this, W = m.cs * m.nx / 2, H = m.cs * m.ny / 2, d = new Uint8Array(W * H), R = 13; const K = []; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const r = Math.hypot(x, y) / R; K.push(r < 1 ? 235 * Math.pow(1 - r, 1.25) : 0); }
    for (let i = 0; i < b.lamps.length; i += 3) { const a = b.lamps[i + 2], x = ((b.lamps[i] + Math.cos(a) * 2 - m.x0) / 2) | 0, y = ((b.lamps[i + 1] + Math.sin(a) * 2 - m.z0) / 2) | 0; for (let v = -R, k = 0; v <= R; v++) for (let u = -R; u <= R; u++, k++) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < W && Y < H) { const j = Y * W + X; d[j] = Math.min(255, Math.hypot(d[j], K[k])); } } }
    const t = new THREE.DataTexture(d, W, H, THREE.RedFormat); t.unpackAlignment = 1; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; g.U.uLampTex.value = t;
  }

  /** Sabit nesne bulutundan yakındakileri örnek arabelleğine toplar: şehir boyunca birkaç çizim çağrısı yeter */
  scatter(src, stride, cell, max, meshes) { const G = new Map(), n = src.length / stride; for (let i = 0; i < n; i++) { const k = Math.floor(src[i * stride] / cell) * 4096 + Math.floor(src[i * stride + 1] / cell); let a = G.get(k); if (!a) G.set(k, a = []); a.push(i); } const s = { src, stride, cell, G, meshes, lx: 1e9, lz: 1e9, la: 0 }; this.near.push(s); return s; }
  /** yarış pisti üzerinde kalan ağaç, lamba ve sinyalleri gizler (null: hepsi geri gelir) */
  clearTrack(t, half) {
    const G = new Set(); if (t) for (let i = 0; i < t.n; i++) { const x = t.X[i], z = t.Z[i]; for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) G.add(Math.floor(x / 5 + a) * 8192 + Math.floor(z / 5 + c)); }
    for (const s of this.near) { s.lx = 1e9; s.skip = null; if (!t) continue; const n = s.src.length / s.stride, K = s.skip = new Uint8Array(n); for (let k = 0; k < n; k++) { const x = s.src[k * s.stride], z = s.src[k * s.stride + 1]; if (G.has(Math.floor(x / 5) * 8192 + Math.floor(z / 5)) && Math.abs(t.project(x, z).lat) < half) K[k] = 1; } }
  }
  /** yol ortasında kalmış nesneleri ayıklar */
  offRoad(src, st, r) { const o = []; for (let i = 0; i < src.length; i += st) { const x = src[i], z = src[i + 1]; let n = 0; for (const [a, c] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) n += this.surface(x + a, z + c) === 0; if (n < 5) for (let k = 0; k < st; k++) o.push(src[i + k]); } return new src.constructor(o); }
  update(cam, force) {
    const e = cam.matrixWorld.elements, x = e[12], z = e[14], fx = -e[8], fz = -e[10], a = Math.atan2(fz, fx), T = TIERS[this.g.tier], cs = Math.cos(cam.fov * cam.aspect * .5 * Math.PI / 180 + .35);
    for (const c of this.chunks) { if (!c) continue; const d = Math.hypot(c.x - x, c.z - z); const v = d < T.far * .62; if (c.g) c.g.visible = v; if (c.b) { c.b.visible = v; if (c.far) c.far.visible = !v; } }
    this.grass.update(x, z, fx, fz);
    for (const s of this.near) {
      let da = Math.abs(a - s.la); if (da > Math.PI) da = Math.PI * 2 - da; if (!force && Math.hypot(x - s.lx, z - s.lz) < s.cell * .35 && da < .16) continue; s.lx = x; s.lz = z; s.la = a; const M = s.meshes(T); const cnt = M.map(() => 0), R = M[M.length - 1].r, c = Math.ceil(R / s.cell), cx = Math.floor(x / s.cell), cz = Math.floor(z / s.cell);
      for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) { const gx = (cx + i + .5) * s.cell - x, gz = (cz + j + .5) * s.cell - z, gd = Math.hypot(gx, gz); if (gd > R + s.cell) continue; if (gd > s.cell * 2.2 && (gx * fx + gz * fz) / gd < -.15) continue; const L = s.G.get((cx + i) * 4096 + cz + j); if (!L) continue; for (const k of L) { if (s.skip && s.skip[k]) continue; const o = k * s.stride, d = Math.hypot(s.src[o] - x, s.src[o + 1] - z); for (let q = 0; q < M.length; q++) if (d < M[q].r) { const m = M[q]; if (cnt[q] < m.max) { m.arr.set(s.src.subarray(o, o + s.stride), cnt[q]++ * s.stride); } break; } } }
      M.forEach((m, q) => { m.o.geometry.instanceCount = cnt[q]; m.o.visible = cnt[q] > 0; m.at.needsUpdate = true; m.at.clearUpdateRanges(); m.at.addUpdateRange(0, cnt[q] * s.stride); });
    }
  }
  _inst(geo, name, stride, max, mat, layers) { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const arr = new Float32Array(max * stride), at = new THREE.InstancedBufferAttribute(arr, stride); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, at); g.instanceCount = 0; return { o: this._mesh(g, mat, layers), arr, at, max }; }

  flora() {
    const { b, g } = this, n = b.trees.length / 2, src = new Float32Array(n * 4); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { src[i * 4] = b.trees[i * 2]; src[i * 4 + 1] = b.trees[i * 2 + 1]; src[i * 4 + 2] = .72 + rnd() * .62; src[i * 4 + 3] = rnd(); }
    this.treeSrc = src;
    // yakın: gövde + kameraya dönen yaprak kümeleri (küresel normal)  uzak: tek impostor
    const pos = [], uv = [], ex = [], idx = []; const card = (cx, cy, cz, sz, t) => { const k = pos.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(cx, cy, cz); ex.push(a * sz, c * sz, t); uv.push(a * .5 + .5, c * .5 + .5); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, c = (i + 1) / 6 * 6.2832, k = pos.length / 3; for (const [t, y, r] of [[a, 0, .17], [c, 0, .17], [c, 3.4, .10], [a, 3.4, .10]]) { pos.push(Math.cos(t) * r, y, Math.sin(t) * r); ex.push(0, 0, 0); uv.push(0, 0); } idx.push(k + 1, k, k + 2, k + 2, k, k + 3); }
    s = 99; for (let i = 0; i < 22; i++) { const t = (i + .5) / 22, y = 2.5 + t * 4.4, R = 2.05 * Math.pow(Math.sin(Math.PI * Math.min(1, .16 + .84 * t)), .75) * (.45 + .55 * rnd()), a = i * 2.4 + rnd(); card(Math.cos(a) * R, y, Math.sin(a) * R, 1.25 + rnd() * .65, 1 + rnd() * .99); }
    const nr = new THREE.BufferGeometry(); nr.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); nr.setAttribute('aE', new THREE.Float32BufferAttribute(ex, 3)); nr.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); nr.setIndex(idx);
    const fr = new THREE.BufferGeometry(); fr.setAttribute('position', new THREE.Float32BufferAttribute([-4, 0, 0, 4, 0, 0, 4, 8, 0, -4, 8, 0], 3)); fr.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); fr.setIndex([0, 1, 2, 0, 2, 3]);
    const F = `in vec3 wp; in vec3 N0; in vec2 uv; in float hv; uniform sampler2D uT; void main(){ vec4 c=texture(uT,uv); #ifdef NEAR
        if(uv.x>1.5){ float bk=vn(vec2(atan(N0.z,N0.x)*7.,wp.y*2.2))*.6+vn(vec2(atan(N0.z,N0.x)*19.,wp.y*7.))*.4; c=vec4(vec3(.115,.095,.075)*(.45+1.1*bk),1.); }
        #endif
        if(c.a<CUT) discard; vec3 N=normalize(N0), V=normalize(cameraPosition-wp); vec3 alb=c.rgb*mix(vec3(.86,.92,.80),vec3(1.22,1.10,.80),hv); float s=mix(shadow(wp+uSunDir*1.5+N*.5,normalize(N*.3+uSunDir)),1.,.12); float w=max(dot(N,uSunDir)*.6+.4,0.); float thin=.35+.65*clamp(dot(N,normalize(N0))*.4+vn(vuv*23.)*.8,0.,1.);
        vec3 L=ambient(N)*(.55+.45*smoothstep(1.5,7.,wp.y))+uSunCol*w*s*.85+lamps(wp,N)*.8+headl(wp,N); vec3 k=alb*L*1.25; if(uv.x<=1.5){ k+=sss(N,V,alb*vec3(1.5,1.65,.45),thin)*(.35+.65*s); k+=rim(N,V,s,.14)*(alb*3.+.05); } o=vec4(fog(k,wp),1.); }`.replace('{ vec4 c=texture(uT,uv); #ifdef', '{ vec4 c=texture(uT,uv);\n#ifdef');
    const mk = (near) => g.mat(near ? `in vec3 position; in vec3 aE; in vec2 uv; in vec4 aI; out vec3 wp; out vec3 N0; out vec2 vuv; out float hv; uniform float uTime;
      void main(){ float s=aI.z, a=aI.w*6.2832, c=cos(a), n=sin(a); vec3 p=position; p.xz=mat2(c,n,-n,c)*p.xz; hv=fract(aI.w*7.3); vec3 ctr=vec3(0.,4.4,0.); N0=normalize(p-ctr+vec3(0.,.6,0.)); vec3 w=vec3(aI.x,0.12,aI.y)+p*s; vuv=vec2(2.); if(aE.z<.5) N0=normalize(vec3(p.x,.02,p.z));
        if(aE.z>.5){ float sw=sin(uTime*1.3+aI.x+p.y)*.06; w.x+=sw; vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float q=aE.z*40.; vec2 e=mat2(cos(q),sin(q),-sin(q),cos(q))*aE.xy; vec3 off=(R*e.x+U*e.y); w+=off*s; N0=normalize(N0+off*.35); vuv=vec2(.5+uv.x*.5, uv.y*.5); } wp=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`
      : `in vec3 position; in vec2 uv; in vec4 aI; out vec3 wp; out vec3 N0; out vec2 vuv; out float hv; void main(){ vec3 d=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]); d=normalize(d+1e-5); hv=fract(aI.w*7.3); float fl=hv>.5?-1.:1.; wp=vec3(aI.x,.12,aI.y)+(d*position.x*fl+vec3(0.,position.y,0.))*aI.z; vec3 b=vec3(-d.z,0.,d.x); N0=normalize(d*position.x*fl*.35+vec3(0.,(position.y-4.)*.25,0.)+vec3(viewMatrix[0][2],viewMatrix[1][2]+.3,viewMatrix[2][2])*.6); float k=floor(fract(aI.w*3.1)*3.); vuv=vec2(k==1.?.5:0.,k==2.?0.:.5)+uv*.5; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      F.replaceAll('in vec2 uv', 'in vec2 vuv').replaceAll('uv)', 'vuv)').replaceAll('uv.x', 'vuv.x'), { uniforms: { uT: { value: this.tTex } }, defines: near ? { NEAR: 1, CUT: '.45' } : { CUT: '.42' }, side: THREE.DoubleSide, depthFs: near ? 'in vec2 vuv; uniform sampler2D uT; void main(){ if(vuv.x<1.5&&texture(uT,vuv).a<.45) discard; o=vec4(1.); }' : undefined });
    this.tN = this._inst(nr, 'aI', 4, 900, mk(true), [L_MAIN, L_CAST]); this.tF = this._inst(fr, 'aI', 4, 9000, mk(false), [L_MAIN]); this.tN.o.renderOrder = 60; this.tF.o.renderOrder = 61;
    this.scatter(src, 4, 40, 0, (T) => { this.tN.r = T.tree; this.tF.r = Math.min(T.far * .5, 850); return [this.tN, this.tF]; });
    this.tGrid = new Map(); for (let i = 0; i < n; i++) { const k = Math.floor(src[i * 4] / 8) * 4096 + Math.floor(src[i * 4 + 1] / 8); let a = this.tGrid.get(k); if (!a) this.tGrid.set(k, a = []); a.push(i); }
  }

  lampsMesh() {
    const { b, g } = this; const P = [], N = [], E = [], I = []; const tube = (x0, y0, x1, y1, r0, r1, n = 5) => { const k = P.length / 3, l = Math.hypot(x1 - x0, y1 - y0), tx = (x1 - x0) / l, ty = (y1 - y0) / l; for (const [x, y, r] of [[x0, y0, r0], [x1, y1, r1]]) for (let i = 0; i < n; i++) { const a = i / n * 6.2832, c = Math.cos(a), s = Math.sin(a); P.push(x - ty * c * r, y + tx * c * r, s * r); N.push(-ty * c, tx * c, s); E.push(0); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(k + i, k + n + i, k + n + j, k + i, k + n + j, k + j); } };
    tube(0, 0, 0, 1.1, .13, .11); tube(0, 1.1, 0, 7.6, .075, .055); tube(0, 7.6, .5, 8.5, .05, .045); tube(.5, 8.5, 2.1, 8.72, .045, .04);
    const box = (x0, y0, z0, x1, y1, z1, e) => { const f = [[0, 1, 0, 1], [0, -1, 0, 1], [1, 0, 0, 1], [-1, 0, 0, 1], [0, 0, 1, 1], [0, 0, -1, 1]]; for (const [nx, ny, nz] of f) { const k = P.length / 3, C = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], S = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], n = [nx, ny, nz], u = [ny ? 1 : nz, nx ? 1 : 0, 0].map((v, i) => i === 0 ? (nx ? 0 : 1) : i === 1 ? (nx ? 1 : 0) : 0), w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(...[0, 1, 2].map((i) => C[i] + (n[i] + u[i] * a + w[i] * c) * S[i])); N.push(...n); E.push(ny < 0 ? e : 0); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); } }; box(1.9, 8.66, -.16, 2.75, 8.78, .16, 1);
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); ge.setAttribute('aE', new THREE.Float32BufferAttribute(E, 1)); ge.setIndex(I);
    const m = g.mat(`in vec3 position; in vec3 normal; in float aE; in vec3 aI; out vec3 wp,N0; out float e; void main(){ float c=cos(aI.z), s=sin(aI.z); mat3 R=mat3(c,0.,s, 0.,1.,0., -s,0.,c); wp=vec3(aI.x,.1,aI.y)+R*position; N0=R*normal; e=aE; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`,
      `in vec3 wp,N0; in float e; void main(){ vec3 N=normalize(N0),V=normalize(cameraPosition-wp); float s=shadow(wp,N); vec3 c=vec3(.085,.09,.095)*(ambient(N)+uSunCol*max(dot(N,uSunDir),0.)*s+lamps(wp,N))+envS(reflect(-V,N),.45)*.10; c+=vec3(1.,.72,.42)*e*uNight*14.; o=vec4(fog(c,wp),1.); }`, { side: THREE.DoubleSide });
    this.lM = this._inst(ge, 'aI', 3, 700, m, [L_MAIN, L_CAST]);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); this.quad = q;
    const gm = g.mat(`in vec3 position; in vec3 aI; out vec2 v; out float k; void main(){ vec3 w=vec3(aI.x+cos(aI.z)*2.3,8.72,aI.y+sin(aI.z)*2.3); vec4 p=viewMatrix*vec4(w,1.); float d=length(p.xyz); float s=.75+d*.012; p.xy+=position.xy*s; p.z+=.5; v=position.xy; k=1./(1.+d*.004); gl_Position=projectionMatrix*p; }`,
      `in vec2 v; in float k; void main(){ float r=length(v); float a=max(0.,1.-r); a=a*a*a*(1.+6.*exp(-r*r*60.)); o=vec4(vec3(1.,.62,.32)*a*uNight*k*1.2,0.); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); gm.blending = THREE.CustomBlending; gm.blendSrc = THREE.OneFactor; gm.blendDst = THREE.OneFactor; this.glowMat = gm;
    this.lG = this._inst(q, 'aI', 3, 1600, gm, [L_MAIN]); this.lG.o.renderOrder = 950;
    this.scatter(b.lamps, 3, 40, 0, (T) => { this.lM.r = Math.min(260, T.far * .2); return [this.lM]; }); this.scatter(b.lamps, 3, 60, 0, (T) => { this.lG.r = this.g.U.uNight.value > .3 ? 650 : 1; return [this.lG]; });
    // trafik ışıkları
    const sg = new THREE.BufferGeometry(); P.length = N.length = E.length = I.length = 0; tube(0, 0, 0, 3.3, .06, .06); box(-.02, 2.5, -.16, .22, 3.5, .16, 0); for (let i = 0; i < 3; i++) { const k = P.length / 3; for (let a = 0; a < 8; a++) { P.push(.235, 3.32 - i * .32 + Math.cos(a * .785) * .11, Math.sin(a * .785) * .11); N.push(1, 0, 0); E.push(i + 1); } for (let a = 1; a < 7; a++) I.push(k, k + a, k + a + 1); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); sg.setAttribute('aE', new THREE.Float32BufferAttribute(E, 1)); sg.setIndex(I.slice()); const sm = g.mat(m.vertexShader.split('cameraPosition;\n')[1].replace('float e;', 'float e; flat out float ph;').replace('e=aE;', 'e=aE; ph=fract(aI.x*.137+aI.y*.071)*24.;'),
      `in vec3 wp,N0; in float e; flat in float ph; void main(){ vec3 N=normalize(N0); vec3 c=vec3(.03)*(ambient(N)+uSunCol*max(dot(N,uSunDir),0.)+lamps(wp,N)); if(e>.5){ float t=mod(uTime+ph,24.); float st=t<11.?1.:(t<13.?2.:3.); vec3 k=e<1.5?vec3(1.,.05,.02):(e<2.5?vec3(1.,.55,.02):vec3(.05,1.,.35)); c=k*(abs(e-st)<.5?5.:.05); } o=vec4(fog(c,wp),1.); }`, { side: THREE.DoubleSide });
    const S = new Float32Array(b.sigs.length / 2 * 3); for (let i = 0; i < b.sigs.length / 2; i++) { S[i * 3] = b.sigs[i * 2]; S[i * 3 + 1] = b.sigs[i * 2 + 1]; let best = 1e9, a = 0; for (let k = 0; k < 16; k++) { const t = k / 16 * 6.283; for (let r = 2; r < 14; r += 2) if (this.surface(S[i * 3] + Math.cos(t) * r, S[i * 3 + 1] + Math.sin(t) * r) === 0) { if (r < best) { best = r; a = t; } break; } } S[i * 3 + 2] = a + 1.57; if (this.surface(S[i * 3], S[i * 3 + 1]) === 0) { S[i * 3] -= Math.cos(a) * 9; S[i * 3 + 1] -= Math.sin(a) * 9; } }
    this.sM = this._inst(sg, 'aI', 3, 200, sm, [L_MAIN]); this.scatter(S, 3, 60, 0, () => { this.sM.r = 260; return [this.sM]; });
  }

  water() {
    const { m, g } = this, W = 3200; const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute([-W, -4.6, -W, -W, -4.6, W, W, -4.6, W, W, -4.6, -W], 3)); ge.setIndex([0, 1, 2, 0, 2, 3]);
    const mt = g.mat(`in vec3 position; out vec3 wp; void main(){ wp=position; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`, `in vec3 wp; uniform sampler2D uT,uRefl; uniform mat4 uReflM; uniform float uReflW; void main(){ vec3 V=normalize(cameraPosition-wp); float d=length(cameraPosition-wp); vec2 a=texture(uT,wp.xz/17.+uTime*vec2(.012,.02)).rg+texture(uT,wp.zx/41.-uTime*vec2(.009,.006)).rg-1.; vec3 N=normalize(vec3(a.x*.30,1.+d*.004,a.y*.30)); float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.02; float ch=vn(wp.xz*.9+uTime*vec2(.5,.7))+.5*vn(wp.zx*2.3-uTime*.8); N=normalize(N+vec3(ch-.75,0.,.75-ch)*.10*exp(-d*.02)); vec3 e=envS(R,.12); if(uReflW>.5){ vec4 p=uReflM*vec4(wp,1.); vec2 u=p.xy/p.w; vec3 q=vec3(0.); for(int i=0;i<4;i++) q+=min(texture(uRefl,clamp(u+N.xz*vec2(.10,.16)/(1.+d*.004)+vec2(0.,(float(i)-1.5+ign())*.006),.002,.998)).rgb,vec3(8.)); e=mix(e,q*.25,.92); }
      vec3 c=mix(vec3(.030,.045,.040)*(uSkyUp+uSkyHor),e,fr); c+=vec3(.05,.13,.10)*uSunCol*pow(max(dot(-V,uSunDir),0.),2.)*smoothstep(.6,1.3,ch)*.10; c+=uSunCol*ggx(N,V,uSunDir,.20)*.35; o=vec4(fog(c,wp),1.); }`, { uniforms: { uT: { value: this.wTex } } });
    const o = this._mesh(ge, mt, [L_MAIN]); o.renderOrder = 70; this.waterM = o; g.water = o;
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  }

  /** ortak basit malzeme: köşe rengi + ışıma */
  plain(geoms, layers = [L_MAIN, L_CAST], side) {
    this.pMat ||= g_plain(this.g); let nv = 0, ni = 0; for (const q of geoms) { nv += q.p.length / 3; ni += q.i.length; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 4), I = new Uint32Array(ni); let a = 0, b = 0;
    for (const q of geoms) { P.set(q.p, a * 3); N.set(q.n, a * 3); for (let k = 0; k < q.p.length / 3; k++) C.set(q.c.length > 4 ? q.c.slice(k * 4, k * 4 + 4) : q.c, (a + k) * 4); for (let k = 0; k < q.i.length; k++) I[b + k] = q.i[k] + a; a += q.p.length / 3; b += q.i.length; }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(P, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(N, 3)); ge.setAttribute('aC', new THREE.BufferAttribute(C, 4)); ge.setIndex(new THREE.BufferAttribute(I, 1)); ge.computeBoundingSphere(); const o = this._mesh(ge, this.pMat, layers, ge.boundingSphere); return o;
  }
  landmarks() {
    const { m } = this, q = [], S = m.stadium, co = Math.cos(S.rot), si = Math.sin(S.rot), n = 108, W = (r, a, y) => { const x = S.a * r * Math.cos(a), z = S.b * r * Math.sin(a); return [S.x + x * co - z * si, y, S.z - (x * si + z * co)]; };
    const ring = (r0, y0, r1, y1, col, gap = 0) => { const p = [], nn = [], c = [], I = []; for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 1 - gap) / n * 6.28319, k = p.length / 3, A = [W(r0, a, y0), W(r0, b, y0), W(r1, b, y1), W(r1, a, y1)], u = A[1].map((v, j) => v - A[0][j]), v = A[3].map((t, j) => t - A[0][j]); let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const L = Math.hypot(...N); N = N.map((t) => t / L); const cx = A[0][0] - S.x, cz = A[0][2] - S.z; if (N[0] * cx + N[2] * cz < 0 && Math.abs(N[1]) < .9) N = N.map((t) => -t); if (Math.abs(N[1]) > .9 && N[1] < 0) N = N.map((t) => -t); for (const t of A) { p.push(...t); nn.push(...N); c.push(...(typeof col === 'function' ? col(i) : col)); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); } q.push({ p, n: nn, c, i: I }); };
    const RW = (i) => { const h = Math.sin(i * 12.9) * 43758.5 % 1; return Math.abs(h) < .55 ? [.62, .035, .045, .10] : [.80, .80, .80, .10]; };
    ring(1, 0, 1, 5, [.34, .34, .35, 0]); ring(1, 5, .97, 5.2, [.5, .5, .5, 0]); ring(.93, 5, 1.0, 13, [.06, .07, .08, .25]); for (let k = 0; k < 4; k++) ring(.965 + k * .017, 13 + k * 6.3, .98 + k * .017, 18.9 + k * 6.3, (i) => RW(i * 3 + k * 7 + (k % 2)), .10); ring(1.03, 38.6, .52, 45, [.80, .81, .82, .05]); ring(.52, 45, .16, 40, [.86, .87, .88, .06]);
    for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283, A = W(1.03, a, 38), B = W(1.0, a, 52); bar(q, A, B, .5, [.78, .78, .8, 0]); bar(q, B, W(.16, a, 47), .18, [.7, .7, .72, 0]); } bar(q, [S.x, 40, S.z], [S.x, 98, S.z], 1.6, [.82, .82, .84, .1]);
    // Świętokrzyski köprüsü: A pilon + askı halatları
    const p = m.pylon, dx = Math.cos(p.rot), dz = -Math.sin(p.rot), nx = -dz, nz = dx, at = (s, t, y) => [p.x + dx * s + nx * t, y, p.z + dz * s + nz * t], w = [.86, .86, .84, .12]; for (const t of [-1, 1]) { bar(q, at(0, t * 17, -5), at(0, t * 14, 14), 3.0, w); bar(q, at(0, t * 14, 14), at(0, t * 1.6, 70), 2.6, w); } bar(q, at(0, 0, 66), at(0, 0, 90), 3, w); bar(q, at(0, -14.6, 9), at(0, 14.6, 9), 1.6, w); for (let i = 1; i <= 12; i++) for (const t of [-1, 1]) for (const s of [-1, 1]) bar(q, at(0, 0, 58 + i * 2.2), at(s * i * 13.5, t * 11.5, .6), .17, [.75, .75, .76, 0], 3);
    // Poniatowski köprüsü kuleleri ve köprü ayakları
    for (const [x, z, a, b, r] of m.piers) boxr(q, x, -5, z, a, 3.4, b, r, [.36, .33, .29, 0]);
    this.plain(q); this.lights.push([S.x, 99, S.z], at(0, 0, 91));
    const L = new Float32Array(this.lights.flatMap(([x, y, z]) => [x, y, z])); const gi = new THREE.InstancedBufferGeometry(); gi.index = this.quad.index; gi.setAttribute('position', this.quad.attributes.position); gi.setAttribute('aI', new THREE.InstancedBufferAttribute(L, 3));
    const rm = this.g.mat(`in vec3 position; in vec3 aI; out vec2 v; out float b; void main(){ vec4 p=viewMatrix*vec4(aI,1.); p.xy+=position.xy*(2.2+length(p.xyz)*.006); v=position.xy; b=.35+.65*step(0.,sin(cameraPosition.x*0.+aI.x*.7)); gl_Position=projectionMatrix*p; }`, `in vec2 v; in float b; void main(){ float r=max(0.,1.-length(v)); o=vec4(vec3(1.,.04,.02)*r*r*r*3.*uNight*(.55+.45*sin(uTime*2.6)),0.); }`, { transparent: true, depthWrite: false }); rm.blending = THREE.CustomBlending; rm.blendSrc = THREE.OneFactor; rm.blendDst = THREE.OneFactor; this._mesh(gi, rm, [L_MAIN]).renderOrder = 951;
  }
  // ------------------------------------------------------------ çarpışma
  walls() { const W = this.b.wall, G = this.wGrid = new Map(); this.wC = 16; for (let i = 0; i < W.length; i += 4) this.addSeg(G, W, i); this.dyn = null; }
  addSeg(G, W, i) { const c = this.wC, x0 = Math.floor(Math.min(W[i], W[i + 2]) / c), x1 = Math.floor(Math.max(W[i], W[i + 2]) / c), z0 = Math.floor(Math.min(W[i + 1], W[i + 3]) / c), z1 = Math.floor(Math.max(W[i + 1], W[i + 3]) / c); if ((x1 - x0) * (z1 - z0) > 4000) return; for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 65536 + z; let a = G.get(k); if (!a) G.set(k, a = []); a.push(i); } }
  setBarriers(W) { if (!W) { this.dyn = null; return; } this.dyn = { W, G: new Map() }; for (let i = 0; i < W.length; i += 4) this.addSeg(this.dyn.G, W, i); }
  /** daire-duvar teması: en derin temas {nx,nz,d} ya da null */
  hit(x, z, r, cam) {
    let best = null; const c = this.wC, sets = this.dyn ? [[this.dyn.W, this.dyn.G]] : [[this.b.wall, this.wGrid]];
    for (const [W, G] of sets) for (let gx = Math.floor((x - r) / c); gx <= Math.floor((x + r) / c); gx++) for (let gz = Math.floor((z - r) / c); gz <= Math.floor((z + r) / c); gz++) { const L = G.get(gx * 65536 + gz); if (!L) continue; for (const i of L) { const ax = W[i], az = W[i + 1], dx = W[i + 2] - ax, dz = W[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9))), px = x - ax - dx * t, pz = z - az - dz * t, d = Math.hypot(px, pz); if (d < r && (!best || r - d > best.d)) best = { nx: px / (d || 1), nz: pz / (d || 1), d: r - d }; } }
    if (!this.dyn && this.parked && !cam) { const q = this.parked.hit(x, z, r); if (q && (!best || q.d > best.d)) best = q; }
    if (!this.dyn) { const L = this.tGrid.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); if (L) for (const i of L) { const px = x - this.treeSrc[i * 4], pz = z - this.treeSrc[i * 4 + 1], d = Math.hypot(px, pz), R = r + .22; if (d < R && (!best || R - d > best.d)) best = { nx: px / (d || 1), nz: pz / (d || 1), d: R - d }; } }
    return best;
  }
}
function g_plain(g) { return g.mat(`in vec3 position,normal; in vec4 aC; out vec3 wp,N0; out vec4 c; void main(){ wp=(modelMatrix*vec4(position,1.)).xyz; N0=mat3(modelMatrix)*normal; c=aC; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.); }`, `in vec3 wp,N0; in vec4 c; void main(){ vec3 N=normalize(N0),V=normalize(cameraPosition-wp); if(dot(N,V)<0.) N=-N; float gn=fbm(wp.xz*.35+wp.y*.8); vec3 g=vnd(wp.xy*5.+wp.z*5.); N=normalize(N+(g-.5)*.06*exp(-length(cameraPosition-wp)*.03)); float s=shadow(wp,N); vec3 k=c.rgb*(.80+.40*gn)*(ambient(N)+uSunCol*max(dot(N,uSunDir),0.)*s+lamps(wp,N)+headl(wp,N)); k+=rim(N,V,s,.12); k+=envS(reflect(-V,N),.25+.35*gn)*(.03+.25*pow(1.-max(dot(N,V),0.),5.)); k+=c.rgb*c.a*uNight*3.; o=vec4(fog(k,wp),1.); }`, { side: THREE.DoubleSide }); }
export function bar(q, A, B, r, c, n = 4) { const d = B.map((v, i) => v - A[i]), L = Math.hypot(...d), t = d.map((v) => v / L); let u = Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let s = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]; const sl = Math.hypot(...s); s = s.map((v) => v / sl); u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]; const p = [], N = [], I = []; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.28319, b = (i + 1.5) / n * 6.28319, k = p.length / 3, e = (x, P) => P.map((v, j) => v + (s[j] * Math.cos(x) + u[j] * Math.sin(x)) * r / 2), m = (a + b) / 2, nn = s.map((v, j) => v * Math.cos(m) + u[j] * Math.sin(m)); p.push(...e(a, A), ...e(b, A), ...e(b, B), ...e(a, B)); for (let j = 0; j < 4; j++) N.push(...nn); I.push(k, k + 1, k + 2, k, k + 2, k + 3); } q.push({ p, n: N, c, i: I }); }
export function boxr(q, x, y, z, a, h, b, r, c) { const co = Math.cos(r), s = Math.sin(r), p = [], N = [], I = []; for (const [nx, ny, nz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const k = p.length / 3, u = nx ? [0, 1, 0] : [1, 0, 0], w = nx ? [0, 0, 1] : ny ? [0, 0, 1] : [0, 1, 0]; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = (nx + u[0] * i + w[0] * j) * a / 2, Y = (ny + u[1] * i + w[1] * j) * h / 2 + h / 2, Z = (nz + u[2] * i + w[2] * j) * b / 2; p.push(x + X * co + Z * s, y + Y, z - X * s + Z * co); N.push(nx * co + nz * s, ny, -nx * s + nz * co); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); } q.push({ p, n: N, c, i: I }); }
