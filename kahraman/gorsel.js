/* Pota Kahramanları — görüntü altyapısı: HDR çizim, ışık taşması, renk ayarı, zemin yansıması, gökyüzü, ortam ışığı ve ortak malzeme. */
const Gorsel = (() => {
  'use strict';
  const T = THREE, { min, max, round } = Math;
  const TON = 'vec3 gt(vec3 x){const float m=.22,a=1.03,l=.4,c=1.22;float l0=(1.-m)*l/a,S0=m+l0,S1=m+a*l0,C=a/(1.-S1);vec3 w0=1.-smoothstep(vec3(0.),vec3(m),x),w2=step(vec3(m+l0),x),w1=1.-w0-w2;return m*pow(max(x,0.)/m,vec3(c))*w0+(m+a*(x-m))*w1+(1.-(1.-S1)*exp(-C*(x-S0)))*w2;}';
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', TON + 'vec3 CustomToneMapping(vec3 color){return gt(color*toneMappingExposure);}');
  const GUN = new T.Vector3(-.36, .1, -1).normalize(), uG = { gunY: { value: GUN }, gunR: { value: new T.Color(1.5, .62, .26) } };

  /* ───── Ortak malzeme: köşe başına pürüz, ışıma ve tür (1 metal, 2 kumaş, 3 ten) ───── */
  function malzeme(o = {}, rim = .5) {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: .75, ...o }); m.userData.aura = { value: new T.Color(0, 0, 0) }; m.userData.rim = { value: rim };
    m.onBeforeCompile = s => {
      s.uniforms.aura = m.userData.aura; s.uniforms.rimG = m.userData.rim; s.uniforms.gunY = uG.gunY; s.uniforms.gunR = uG.gunR;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 mz;varying vec3 vMz;varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMz=mz;vB=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMz;varying vec3 vB;uniform vec3 aura,gunY,gunR;uniform float rimG;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nif(vMz.z>1.5&&vMz.z<2.5){vec2 q=vec2(vB.x+vB.z,vB.y)*74.;float f=max(fwidth(q.x),fwidth(q.y));vec2 g=fract(q+vec2(step(.5,fract(q.y*.5))*.5,0.))-.5;diffuseColor.rgb*=1.-.2*smoothstep(.34,.2,length(g))*(1.-smoothstep(.25,.8,f));}')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vMz.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=(vMz.z>.5&&vMz.z<1.5)?.92:0.;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{totalEmissiveRadiance+=diffuseColor.rgb*vMz.y;vec3 wn=inverseTransformDirection(normal,viewMatrix);float fr=1.-saturate(dot(normal,normalize(vViewPosition)));float r3=fr*fr*fr;totalEmissiveRadiance+=gunR*rimG*r3*smoothstep(-.35,.8,dot(wn,gunY));totalEmissiveRadiance+=aura*(r3*1.6+.05);if(vMz.z>2.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(.13,.045,.02)*(1.+fr);}');
    }; m.customProgramCacheKey = () => 'pk1'; return m;
  }

  /* ───── İnsan malzemesi: renk dokusu + normal/pürüz dokusu, ten altı ışıma, saç telleri. mz.z türü: 2 kumaş, 3 ten, 4 ayakkabı, 5 göz, 6 saç, 13 saç kartı ───── */
  function malzemeInsan(o = {}, rim = .45) {
    const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: .8, side: T.DoubleSide, ...o }); m.userData.aura = { value: new T.Color(0, 0, 0) }; m.userData.rim = { value: rim };
    m.onBeforeCompile = s => {
      s.uniforms.aura = m.userData.aura; s.uniforms.rimG = m.userData.rim; s.uniforms.gunY = uG.gunY; s.uniforms.gunR = uG.gunR;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 mz;varying float vTur;varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTur=mz.z;vB=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTur;varying vec3 vB;uniform vec3 aura,gunY,gunR;uniform float rimG;')
        .replace('#include <map_fragment>', `diffuseColor*=vec4(texture2D(map,vMapUv).rgb,1.);bool sacK=vTur>12.5,ten=vTur>2.5&&vTur<3.5,kum=vTur<2.5,sacD=vTur>5.5;
if(sacK){float al=texture2D(map,vec2(((vMapUv.x*2816.-2048.)*2.+2304.)/2816.,vMapUv.y)).g;al=(al-.42)/max(fwidth(al),.06)+.5;if(al<.5)discard;}
if(kum){vec2 q=vec2(vB.x+vB.z,vB.y)*230.;float f=max(fwidth(q.x),fwidth(q.y));vec2 g=fract(q+vec2(step(.5,fract(q.y*.5))*.5,0.))-.5;diffuseColor.rgb*=1.-.22*smoothstep(.36,.2,length(g))*(1.-smoothstep(.25,.8,f));}`)
        .replace('#include <roughnessmap_fragment>', 'vec4 nrT=texture2D(normalMap,vNormalMapUv);float roughnessFactor=clamp(nrT.b*(ten?1.02:1.),.34,1.);if(vTur>4.5&&!sacD)roughnessFactor=.12;if(sacD)roughnessFactor=clamp(nrT.b,.42,.8);if(sacK)roughnessFactor=.95;if(kum)roughnessFactor=.72;if(vTur>3.5&&vTur<4.5)roughnessFactor=.42;')
        .replace('#include <normal_fragment_maps>', '{vec3 mN;mN.xy=(nrT.xy*2.-1.)*normalScale;if(sacK||(vTur>4.5&&!sacD))mN.xy=vec2(0.);mN.z=sqrt(max(0.,1.-dot(mN.xy,mN.xy)));normal=normalize(tbn*mN);if(sacK)normal=normalize(normal+normalize(vViewPosition)*.8);}')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{vec3 wn=inverseTransformDirection(normal,viewMatrix);float fr=1.-saturate(dot(normal,normalize(vViewPosition)));float r3=fr*fr*fr;totalEmissiveRadiance+=gunR*rimG*r3*smoothstep(-.35,.8,dot(wn,gunY))*(sacK?.12:sacD?.4:ten?.7:1.);totalEmissiveRadiance+=aura*(r3*1.5+.012);if(ten)totalEmissiveRadiance+=diffuseColor.rgb*vec3(.1,.03,.015)*(1.+fr);}');
    }; m.customProgramCacheKey = () => 'pi1'; return m;
  }

  /* ───── Tam ekran geçişler ───── */
  const ucgen = new T.BufferGeometry(); ucgen.setAttribute('position', new T.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)); const q = new T.Mesh(ucgen), sc = new T.Scene(), k0 = new T.Camera(); q.frustumCulled = false; sc.add(q);
  const VS = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', gm = (f, un, ek = {}) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + f, uniforms: un, depthTest: false, depthWrite: false, toneMapped: false, ...ek });
  const asagi = gm('uniform sampler2D t;uniform vec2 p;uniform float e;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=texture2D(t,u+p).rgb+texture2D(t,u-p).rgb+texture2D(t,u+vec2(p.x,-p.y)).rgb+texture2D(t,u+vec2(-p.x,p.y)).rgb;c/=8.;if(e>0.){c=min(c,vec3(9.));float l=max(c.r,max(c.g,c.b));c*=max(l-e,0.)/(l+.0001);}gl_FragColor=vec4(c,1.);}', { t: { value: null }, p: { value: new T.Vector2() }, e: { value: 0 } });
  const yukari = gm('uniform sampler2D t;uniform vec2 p;uniform float g;void main(){vec3 c=texture2D(t,u+vec2(-2.*p.x,0.)).rgb+texture2D(t,u+vec2(2.*p.x,0.)).rgb+texture2D(t,u+vec2(0.,2.*p.y)).rgb+texture2D(t,u+vec2(0.,-2.*p.y)).rgb;c+=2.*(texture2D(t,u+p).rgb+texture2D(t,u-p).rgb+texture2D(t,u+vec2(p.x,-p.y)).rgb+texture2D(t,u+vec2(-p.x,p.y)).rgb);gl_FragColor=vec4(c/12.*g,1.);}', { t: { value: null }, p: { value: new T.Vector2() }, g: { value: 1 } }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
  const son = gm(`uniform sampler2D t,b;uniform float bl,vur,flas,poz;uniform vec2 m;uniform vec3 fr;${TON}
void main(){vec2 d=u-m;vec3 c;if(vur>.004){c=vec3(0.);for(int i=0;i<8;i++){float s=1.-vur*.13*float(i)/7.;c.r+=texture2D(t,m+d*(s+vur*.012)).r;c.g+=texture2D(t,m+d*s).g;c.b+=texture2D(t,m+d*(s-vur*.012)).b;}c/=8.;}else c=texture2D(t,u).rgb;
c+=texture2D(b,u).rgb*bl;c*=poz;vec2 w=(u-.5)*vec2(1.05,1.);c*=1.-.42*smoothstep(.32,.86,length(w));c=gt(c);float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,1.1),0.);c+=mix(vec3(-.006,.004,.02),vec3(.014,.004,-.01),smoothstep(0.,.8,l));c=mix(c,fr,flas);
c=clamp(c,0.,1.);c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, b: { value: null }, bl: { value: .62 }, vur: { value: 0 }, flas: { value: 0 }, poz: { value: 1.06 }, m: { value: new T.Vector2(.5, .5) }, fr: { value: new T.Color('#fff') } });

  let rend, dunya, kam, hdr, zincir = [], yan, tip, ornek = 0, W = 0, H = 0; const A = { yansi: true, bloom: true, golge: true }, yk = new T.PerspectiveCamera(), yM = new T.Matrix4(), uY = { tR: { value: null }, mR: { value: yM }, gR: { value: 0 } }, bos = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); bos.needsUpdate = true; uY.tR.value = bos;
  const gec = (m, h, sil = true) => { q.material = m; rend.setRenderTarget(h); const a = rend.autoClear; rend.autoClear = sil; rend.render(sc, k0); rend.autoClear = a; }, hd = (w, h, o = {}) => new T.WebGLRenderTarget(max(1, round(w)), max(1, round(h)), { type: tip, depthBuffer: false, ...o });
  function kur(r, d, k) { rend = r; dunya = d; kam = k; const gl = r.getContext(); const f = r.extensions.has('EXT_color_buffer_float'), y = r.extensions.has('EXT_color_buffer_half_float'); tip = f || y ? T.HalfFloatType : T.UnsignedByteType; if (f) { const s = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES); ornek = s && s.length ? min(4, s[0]) : 0; } yk.layers.set(2); r.info.autoReset = false; }
  function boyut(w, h) { W = w; H = h; if (hdr) hdr.dispose(); zincir.forEach(z => z.dispose()); if (yan) yan.dispose(); hdr = hd(w, h, { depthBuffer: true, samples: A.ornek ?? ornek }); zincir = []; let a = w / 2, b = h / 2; for (let i = 0; i < 6 && min(a, b) > 6; i++) { zincir.push(hd(a, b)); a /= 2; b /= 2; } const o = min(.5, 620 / max(w, h)); yan = hd(w * o, h * o, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); }
  const v1 = new T.Vector3(), v2 = new T.Vector3();
  function yansiCiz() { kam.updateMatrixWorld(); v1.setFromMatrixPosition(kam.matrixWorld); kam.getWorldDirection(v2).add(v1); yk.position.set(v1.x, -v1.y, v1.z); yk.up.set(0, 1, 0).applyQuaternion(kam.quaternion); yk.up.y *= -1; yk.lookAt(v2.x, -v2.y, v2.z); yk.updateMatrixWorld(); yk.projectionMatrix.copy(kam.projectionMatrix); yk.projectionMatrixInverse.copy(kam.projectionMatrixInverse); yM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(yk.projectionMatrix).multiply(yk.matrixWorldInverse); const s = rend.shadowMap.autoUpdate; rend.shadowMap.autoUpdate = false; rend.setRenderTarget(yan); rend.clear(); rend.render(dunya, yk); rend.shadowMap.autoUpdate = s; }
  function ciz() {
    rend.info.reset(); if (A.yansi) { yansiCiz(); uY.tR.value = yan.texture; } else uY.tR.value = bos; uY.gR.value = A.yansi ? 1 : 0;
    rend.setRenderTarget(hdr); rend.clear(); rend.render(dunya, kam); let b = bos;
    if (A.bloom && zincir.length > 2) { let k = hdr; zincir.forEach((z, i) => { asagi.uniforms.t.value = k.texture; asagi.uniforms.p.value.set(1 / k.width, 1 / k.height); asagi.uniforms.e.value = i ? 0 : .95; gec(asagi, z); k = z; }); for (let i = zincir.length - 1; i > 0; i--) { yukari.uniforms.t.value = zincir[i].texture; yukari.uniforms.p.value.set(.5 / zincir[i].width, .5 / zincir[i].height); yukari.uniforms.g.value = .85; gec(yukari, zincir[i - 1], false); } b = zincir[0].texture; }
    son.uniforms.t.value = hdr.texture; son.uniforms.b.value = b; gec(son, null);
  }

  /* ───── Gökyüzü: bir kez doku olarak pişirilir ───── */
  const GOK = `vec3 s(float r,float g,float b){return pow(vec3(r,g,b)/255.,vec3(2.2));}float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}float fbm(vec3 p){float a=.5,r=0.;for(int i=0;i<6;i++){r+=a*n3(p);p=p*2.03+7.1;a*=.5;}return r;}
vec3 gok(vec3 d){float h=max(d.y,0.);vec3 g=normalize(vec3(-.36,.035,-1.));float a=.5+.5*dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(g.x,0.,g.z)));a=a*a;vec3 z=s(16.,38.,92.),o=mix(s(46.,72.,136.),s(112.,92.,152.),a),p=mix(s(132.,108.,152.),s(232.,128.,112.),a),y=mix(s(188.,120.,126.),s(255.,116.,52.)*1.05,a);vec3 c=mix(y,p,smoothstep(0.,.1,h));c=mix(c,o,smoothstep(.05,.26,h));c=mix(c,z,smoothstep(.2,.7,h));float k=max(dot(d,g),0.);c+=s(255.,120.,50.)*(pow(k,12.)*.3+pow(k,120.)*.7);c+=s(255.,205.,140.)*smoothstep(.9988,.9995,k)*3.2;
vec3 q=vec3(d.xz/(h+.16)*1.15,2.3);float n=fbm(q+vec3(fbm(q*1.7)*.6)),n2=fbm(q+vec3(-g.x,-g.z*-1.,0.)*.0+vec3(g.x,g.z,0.)*.16+vec3(fbm(q*1.7)*.6)),b=smoothstep(.5,.74,n)*smoothstep(.015,.12,h)*(1.-smoothstep(.62,.98,h));float il=clamp((n-n2)*5.+.42,0.,1.);vec3 bk=mix(mix(s(70.,74.,118.),s(120.,84.,112.),a),mix(s(206.,150.,150.),s(255.,158.,96.)*1.55,a),il);c=mix(c,bk,b*.86);
vec3 yz=floor(d*190.);float yl=h3(yz+3.);c+=vec3(.9,.95,1.)*step(.9975,yl)*smoothstep(.35,.8,h)*(1.-b)*1.1;return c;}`;
  let gokRT; const gokKur = () => new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec3 y;void main(){y=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 y;uniform sampler2D t;void main(){vec3 d=normalize(y);gl_FragColor=vec4(texture2D(t,vec2(atan(d.x,d.z)/6.2831853+.5,acos(clamp(d.y,-1.,1.))/-3.1415927+1.)).rgb,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const gokG = gokKur();
  function gokPisir() { gokRT = hd(2048, 1024, { wrapS: T.RepeatWrapping }); gec(gm(`${GOK}void main(){float a=(u.x-.5)*6.2831853,b=(1.-u.y)*3.1415927;gl_FragColor=vec4(gok(vec3(sin(a)*sin(b),cos(b),cos(a)*sin(b))),1.);}`, {}), gokRT); rend.setRenderTarget(null); gokG.uniforms.t.value = gokRT.texture; }
  function ortam() {   // PBR malzemelerin yansıttığı küçük dünya
    const s = new T.Scene(), g = new T.Mesh(new T.SphereGeometry(60, 32, 20), gokKur()); g.material.uniforms.t.value = gokRT.texture; g.material.vertexShader = g.material.vertexShader.replace('p.xyww', 'p'); s.add(g); const e = (c, k, x, y, z, w, h, d) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; for (const [x, z] of [[-8, -12], [8, -12], [-8, 12], [8, 12]]) e('#fff1d6', 26, x, 9, z, 3, 1.4, .1); e('#c98a4e', .55, 0, -2, 0, 40, 40, .1); e('#6fb7ff', 1.2, 0, 22, 14, 20, 6, .1);
    const p = new T.PMREMGenerator(rend), r = p.fromScene(s, .02); p.dispose(); dunya.environment = r.texture; return r.texture;
  }
  /* Gölgelendiricileri önceden derle: ilk smaçta takılma olmasın */
  function isit() { rend.setRenderTarget(hdr); rend.compile(dunya, kam); rend.setRenderTarget(null); }
  return { malzeme, malzemeInsan, kur, boyut, ciz, isit, gokPisir, ortam, gokG, A, uY, son, GUN, TON, yansit: o => { o.traverse(m => m.layers.enable(2)); return o; } };
})();
