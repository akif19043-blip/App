import * as THREE from 'three';
import { VERT, FRAG } from './glsl.js';

// ---- ışık/hava ön ayarları. sun: pusula açısı, yükseklik. (gökyüzü dokusu ölçeği 4 ya da .4)
export const SKIES = {
  gunbatimi: { ad: 'Gün batımı', az: 257, el: 11, sun: [4.7, 2.45, 1.05], up: [.38, .43, .62], hor: [.80, .55, .45], gnd: [.29, .23, .20], fog: [.62, .43, .38], fogS: [2.1, 1.05, .46], den: .00098, night: .35, wet: 0, scale: 4, exp: .90, disc: 34 },
  gunduz: { ad: 'Öğle', az: 214, el: 44, sun: [4.6, 4.25, 3.65], up: [.42, .58, .92], hor: [.62, .72, .86], gnd: [.30, .28, .25], fog: [.56, .68, .84], fogS: [1.1, 1.05, .95], den: .00072, night: 0, wet: 0, scale: 4, exp: .74, disc: 80 },
  gece: { ad: 'Gece, ıslak zemin', az: 150, el: 40, sun: [.045, .058, .095], up: [.030, .038, .066], hor: [.078, .064, .066], gnd: [.046, .035, .029], fog: [.050, .036, .034], fogS: [.05, .036, .034], den: .0012, night: 1, wet: .85, scale: .4, exp: 1.75, disc: 0 },
  yagmur: { ad: 'Sağanak yağmur', az: 230, el: 48, sun: [.25, .27, .30], up: [.60, .66, .74], hor: [.52, .57, .63], gnd: [.20, .20, .20], fog: [.44, .48, .53], fogS: [.46, .50, .55], den: .0019, night: .45, wet: 1, rain: 1, scale: 4, exp: 1.02, disc: 0 },
};
export const TIERS = [
  { ad: 'Düşük', pr: 1, msaa: 0, sh: 1024, refl: 0, dyn: 0, bloom: 3, mb: 0, tree: 70, far: 1100 },
  { ad: 'Orta', pr: 1.35, msaa: 2, sh: 1536, refl: 0, dyn: 128, bloom: 4, mb: 0, tree: 95, far: 1600 },
  { ad: 'Yüksek', pr: 1.75, msaa: 4, sh: 2048, refl: .4, dyn: 128, bloom: 4, mb: 1, tree: 130, far: 2400 },
  { ad: 'Ultra', pr: 2, msaa: 4, sh: 2048, refl: .55, dyn: 256, bloom: 5, mb: 1, tree: 170, far: 3200 },
];
export const L_MAIN = 0, L_GROUND = 1, L_SELF = 2, L_CAST = 3, L_FX = 4, L_CCAST = 5, L_REFL = 6;   // katmanlar

export class Gfx {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.info.autoReset = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping;
    const gl = r.getContext(); this.gl = gl; this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.cam = new THREE.PerspectiveCamera(60, 1, .25, 3600); this.cam.layers.set(L_MAIN); this.cam.layers.enable(L_GROUND); this.cam.layers.enable(L_SELF); this.cam.layers.enable(L_FX);
    this.tier = 2; this.scale = 1; this.auto = true;
    const f = (v) => ({ value: v }), V = () => new THREE.Vector3();
    const e2 = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); e2.needsUpdate = true;
    this.U = { uSunDir: f(V()), uSunCol: f(V()), uSkyUp: f(V()), uSkyHor: f(V()), uGnd: f(V()), uFogCol: f(V()), uFogSun: f(V()), uFogDen: f(.001), uNight: f(0), uWet: f(0), uTime: f(0), uEnv: f(null), uNoise: f(null), uLampTex: f(e2), uWorld: f(new THREE.Vector4()),
      uSh0: f(null), uSh1: f(null), uSh2: f(null), uSM0: f(new THREE.Matrix4()), uSM1: f(new THREE.Matrix4()), uSM2: f(new THREE.Matrix4()), uHLp: f(V()), uHLd: f(new THREE.Vector3(1, 0, 0)), uHLk: f(0), uRefl: f(e2), uReflM: f(new THREE.Matrix4()), uReflK: f(0) };
    this.mats = []; this.sh = [];
    this.focus = V(); this.fx = { blur: 0, shake: 0, fade: 0, desat: 0 }; this.ema = 16.7; this.bad = 0; this.good = 0; this.hold = 3;
    this._post(); this._sky();
  }
  /** paylaşılan uniform'larla malzeme */
  mat(vs, fs, opt = {}) {
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT + vs, fragmentShader: FRAG.replaceAll('SHRES', 'float(SH_RES)') + fs, uniforms: { ...this.U, ...(opt.uniforms || {}) }, side: opt.side ?? THREE.FrontSide, transparent: !!opt.transparent, depthWrite: opt.depthWrite ?? true, blending: opt.blending ?? THREE.NormalBlending, defines: { SH_RES: TIERS[this.tier].sh, ...(opt.defines || {}) } });
    if (opt.premul) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
    if (opt.mul) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.ZeroFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
    this.mats.push(m);
    const d = m.depth = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT + vs, uniforms: m.uniforms, side: THREE.DoubleSide, defines: { ...(opt.defines || {}) }, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.6, polygonOffsetUnits: 3, fragmentShader: 'precision highp float; layout(location=0) out vec4 o;' + (opt.depthFs || 'void main(){ o=vec4(1.); }') }); void d; return m;
  }
  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(w, h, { type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    return t;
  }
  _sky() {
    const U = this.skyU = { ...this.U, uSky: { value: null }, uRot: { value: 0 }, uScale: { value: 4 }, uDisc: { value: 0 } };
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: U,
      vertexShader: VERT + `in vec3 position; out vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `precision highp float; layout(location=0) out highp vec4 o; in vec3 d; uniform sampler2D uSky; uniform float uRot,uScale,uDisc; uniform vec3 uSunDir,uFogCol,uFogSun,uGnd,uSunCol;
      void main(){ vec3 v=normalize(d); float a=atan(v.z,v.x)-uRot; float el=asin(clamp(v.y,0.,1.)); vec2 u=vec2(fract(a/6.2831853), 1.-(1.-el/1.5707963)); u.y=el/1.5707963;
        vec3 c=pow(textureLod(uSky,u,0.).rgb,vec3(2.2))*uScale; float s=dot(v,uSunDir); c+=uSunCol*uDisc*smoothstep(.99975,.99990,s); c+=uSunCol*step(.01,uDisc)*(pow(max(s,0.),900.)*1.1);
        vec3 f=mix(uFogCol,uFogSun,pow(max(s,0.),6.)); c=mix(f,c,smoothstep(-.005,.16,v.y)); c=mix(c,uGnd,smoothstep(0.,-.12,v.y)); o=vec4(c,1.); }` });
    this.sky = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m); this.sky.frustumCulled = false; this.sky.renderOrder = 900; this.sky.layers.set(L_MAIN); this.scene.add(this.sky);
    this.envRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.envCam = new THREE.CubeCamera(.1, 10, this.envRT);
    this.skyScene = new THREE.Scene(); this.sky2 = new THREE.Mesh(this.sky.geometry, m); this.sky2.frustumCulled = false; this.skyScene.add(this.sky2);
    this.dynRT = [0].map(() => new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); this.dynCam = new THREE.CubeCamera(.6, 420, this.dynRT[0]); this.dynCam.children.forEach((c) => { c.layers.set(L_MAIN); c.layers.enable(L_GROUND); c.layers.disable(L_SELF); }); this.dynFace = 0;
  }
  setSky(key, tex) {
    const s = SKIES[key], U = this.U; this.cond = s; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.colorSpace = THREE.NoColorSpace;
    const a = s.az * Math.PI / 180, e = s.el * Math.PI / 180; U.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    for (const [k, v] of [['uSunCol', s.sun], ['uSkyUp', s.up], ['uSkyHor', s.hor], ['uGnd', s.gnd], ['uFogCol', s.fog], ['uFogSun', s.fogS]]) U[k].value.fromArray(v);
    U.uFogDen.value = s.den; U.uNight.value = s.night; U.uWet.value = s.wet; this.skyU.uSky.value = tex; this.skyU.uScale.value = s.scale; this.skyU.uDisc.value = s.disc; this.skyU.uRot.value = Math.atan2(U.uSunDir.value.z, U.uSunDir.value.x);
    this.envCam.update(this.r, this.skyScene); U.uEnv.value = this.envRT.texture; this.dynReady = 0; this.shPos = null; this.shFar = null; this.comp.uniforms.uExp.value = s.exp; this.comp.uniforms.uNightK.value = s.night;
  }
  // ------------------------------------------------------------ gölgeler
  _shadows() {
    const n = TIERS[this.tier].sh; this.sh.forEach((s) => { s.rt.depthTexture.dispose(); s.rt.dispose(); });
    this.sh = [[n, 95], [n, 620], [1024, 7.5]].map(([res, ext], i) => {
      const d = new THREE.DepthTexture(res, res, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
      const rt = new THREE.WebGLRenderTarget(res, res, { depthBuffer: true, depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const c = new THREE.OrthographicCamera(-ext, ext, ext, -ext, 0, 1); c.layers.set(i === 2 ? L_CCAST : L_CAST);
      this.U['uSh' + i].value = d; return { rt, c, ext, res };
    });
    this.mats.forEach((m) => { m.defines.SH_RES = n; m.needsUpdate = true; }); this.shPos = this.shFar = null;
  }
  _shadowPass(i, p, depth) {
    const s = this.sh[i], c = s.c, d = this.U.uSunDir.value, r = this.r; c.far = depth * 2; c.up.set(0, 1, 0); c.position.copy(p).addScaledVector(d, depth); c.lookAt(p);
    c.updateMatrixWorld(); const t = 2 * s.ext / s.res, v = new THREE.Vector3(c.position.x, c.position.y, c.position.z).applyMatrix4(new THREE.Matrix4().extractRotation(c.matrixWorldInverse)); // texel'e oturt
    const rx = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), uy = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1); c.position.addScaledVector(rx, Math.round(v.x / t) * t - v.x).addScaledVector(uy, Math.round(v.y / t) * t - v.y);
    c.updateProjectionMatrix(); c.updateMatrixWorld(); this.U['uSM' + i].value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    r.setRenderTarget(s.rt); r.clear(true, true, false); r.render(this.scene, c);
  }
  shadows(p) {
    
    const first = !this.shFar; if (!this.shPos || this.shPos.distanceTo(p) > 14) { this.shPos = p.clone(); const f = this.lookAhead || p; this._shadowPass(0, new THREE.Vector3(f.x, 0, f.z), 420); }
    else if (!first && this.shFar.distanceTo(p) > 90) this.shFar = null;
    if (!this.shFar) { this.shFar = p.clone(); this._shadowPass(1, new THREE.Vector3(p.x, 0, p.z), 1500); }
    this._shadowPass(2, new THREE.Vector3(p.x, .5, p.z), 12);
  }
  // ------------------------------------------------------------ yansımalar
  dynEnv(p) {
    const T = TIERS[this.tier]; if (!T.dyn) return this.envRT.texture; const rt = this.dynRT[0]; if (rt.width !== T.dyn) { rt.setSize(T.dyn, T.dyn); this.dynReady = 0; }
    const c = this.dynCam, r = this.r; c.position.set(p.x, 1.15, p.z); c.updateMatrixWorld(true); if (c.coordinateSystem !== r.coordinateSystem) { c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); c.updateMatrixWorld(true); }
    const n = this.dynReady < 6 ? 6 : 1; this.tick = (this.tick || 0) + 1; if (n === 1 && T.dyn < 200 && this.tick & 1) return rt.texture; this.onEnvPass?.(true); for (let i = 0; i < n; i++) { const f = this.dynFace = (this.dynFace + 1) % 6; rt.texture.generateMipmaps = f === 5 || n === 6 && i === 5; r.setRenderTarget(rt, f); r.clear(true, true, false); const rk = this.U.uReflK.value; this.U.uReflK.value = 0; r.render(this.scene, c.children[f]); this.U.uReflK.value = rk; this.dynReady++; }
    this.onEnvPass?.(false); return rt.texture;
  }
  planar() {
    const T = TIERS[this.tier]; const on = T.refl && this.U.uWet.value > .3; this.U.uReflK.value = on ? 1 : 0; if (!on) return;
    const w = Math.max(64, Math.round(this.w * T.refl)), h = Math.max(64, Math.round(this.h * T.refl)); if (!this.reflRT) this.reflRT = this.rt(w, h, { depthBuffer: true }); else if (this.reflRT.width !== w || this.reflRT.height !== h) this.reflRT.setSize(w, h);
    const c = this.cam, v = this.vcam ||= new THREE.PerspectiveCamera(); const p = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld), m = new THREE.Matrix4().extractRotation(c.matrixWorld), l = new THREE.Vector3(0, 0, -1).applyMatrix4(m).add(p), u = new THREE.Vector3(0, 1, 0).applyMatrix4(m);
    v.position.set(p.x, -p.y, p.z); v.up.set(u.x, -u.y, u.z); v.lookAt(l.x, -l.y, l.z); v.near = c.near; v.far = 520; v.fov = c.fov; v.aspect = c.aspect; v.updateProjectionMatrix(); v.updateMatrixWorld(); v.layers.set(L_MAIN); v.layers.enable(L_REFL);
    this.U.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); this.U.uReflK.value = 0; this.r.setRenderTarget(this.reflRT); this.r.clear(true, true, false); this.r.render(this.scene, v); this.U.uRefl.value = this.reflRT.texture; this.U.uReflK.value = 1;
  }
  // ------------------------------------------------------------ son işlem
  _post() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.q); this.qc = new THREE.Camera();
    const vs = `in vec3 position; out vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`, P = `precision highp float; layout(location=0) out highp vec4 o; in vec2 v; uniform sampler2D t; uniform vec2 px;\n`;
    const M = (fs, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: P + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false });
    this.down = M(`uniform float th; void main(){ vec3 c=texture(t,v).rgb*4.; c+=texture(t,v+px*vec2(1,1)).rgb+texture(t,v+px*vec2(-1,1)).rgb+texture(t,v+px*vec2(1,-1)).rgb+texture(t,v+px*vec2(-1,-1)).rgb; c/=8.; if(th>0.){ c=min(c,vec3(24.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th*.7,th*2.4,l); } o=vec4(c,1.); }`, { th: { value: 0 } });
    this.up = M(`uniform sampler2D b; uniform float k; void main(){ vec3 c=vec3(0.); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c+=texture(t,v+px*vec2(i,j)).rgb*(i==0?2.:1.)*(j==0?2.:1.); o=vec4(texture(b,v).rgb+c/16.*k,1.); }`, { b: { value: null }, k: { value: .85 } });
    this.comp = M(`uniform sampler2D b; uniform float uExp,uBlur,uFade,uNightK,uDesat,uT,uBloom; uniform vec2 uC;
      vec3 aces(vec3 x){ const mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), c=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(c*x,0.,1.); }
      void main(){ vec2 d=v-uC; float r=dot(d,d); vec3 c;
        #ifdef MB
        if(uBlur>.003 && r>.03){ float k=uBlur*smoothstep(.03,.40,r); c=vec3(0.); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); for(int i=0;i<7;i++) c+=texture(t,uC+d*(1.-k*(float(i)+j)/7.)).rgb; c/=7.; } else
        #endif
        c=texture(t,v).rgb;
        c+=texture(b,v).rgb*uBloom; c*=uExp*1.55; c=aces(c);
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.10-uDesat); c=mix(c,c*c*(3.-2.*c),.22); c+=vec3(-.006,.0,.012)*(1.-l)*(1.-uNightK*.5); c*=1.-.30*smoothstep(.12,.62,dot(v-.5,v-.5)*1.2);
        c=pow(max(c,0.),vec3(1./2.2)); c+=(fract(sin(dot(v+uT,vec2(12.9898,78.233)))*43758.5453)-.5)/160.; o=vec4(c*(1.-uFade),1.); }`, { b: { value: null }, uExp: { value: 1 }, uBlur: { value: 0 }, uFade: { value: 0 }, uNightK: { value: 0 }, uDesat: { value: 0 }, uT: { value: 0 }, uBloom: { value: .115 }, uC: { value: new THREE.Vector2(.5, .5) } });
  }
  _draw(m, rt, src) { this.q.material = m; if (src) m.uniforms.t.value = src; this.r.setRenderTarget(rt); this.r.render(this.qs, this.qc); }
  setTier(t) { this.tier = t; this._shadows(); this.mbDefine(); this.resize(true); this.onTier?.(TIERS[t]); }
  mbDefine() { const on = TIERS[this.tier].mb; if (on) this.comp.defines = { MB: 1 }; else this.comp.defines = {}; this.comp.needsUpdate = true; }
  resize(force) {
    const c = this.r.domElement, W = innerWidth, H = innerHeight, T = TIERS[this.tier], pr = Math.min(devicePixelRatio || 1, T.pr); const cw = Math.round(W * pr), ch = Math.round(H * pr), w = Math.max(64, Math.round(cw * this.scale)), h = Math.max(64, Math.round(ch * this.scale));
    if (!force && this.w === w && this.h === h && this.cw === cw && this.ch === ch) return; if (this.cw !== cw || this.ch !== ch) { this.r.setPixelRatio(1); this.r.setSize(cw, ch, false); } this.cw = cw; this.ch = ch; this.w = w; this.h = h; this.cam.aspect = W / H; this.cam.updateProjectionMatrix();
    this.main?.dispose(); this.main = this.rt(w, h, { depthBuffer: true, samples: this.hdr ? T.msaa : 0 }); this.mips?.forEach((m) => m.dispose()); this.mips = []; let a = w >> 1, b = h >> 1; for (let i = 0; i <= T.bloom; i++) { this.mips.push(this.rt(Math.max(2, a), Math.max(2, b))); a >>= 1; b >>= 1; }
  }
  render(dt) {
    const r = this.r, U = this.U; r.info.reset(); U.uTime.value += dt; this.scene.updateMatrixWorld(); this.shadows(this.focus);
    this.carEnv = this.dynEnv(this.focus); this.onEnv?.(this.carEnv); this.planar();
    r.setRenderTarget(this.main); r.clear(true, true, false); r.render(this.scene, this.cam);
    const n = this.mips.length; let src = this.main; for (let i = 0; i < n; i++) { this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.th.value = i === 0 ? 1.15 / this.cond.exp : 0; this._draw(this.down, this.mips[i], src.texture); src = this.mips[i]; }
    this.ups ||= []; for (let i = n - 2; i >= 0; i--) { const m = this.mips[i]; let u = this.ups[i]; if (!u || u.width !== m.width || u.height !== m.height) { u?.dispose(); u = this.ups[i] = this.rt(m.width, m.height); } this.up.uniforms.px.value.set(1 / src.width, 1 / src.height); this.up.uniforms.b.value = m.texture; this._draw(this.up, u, src.texture); src = u; }
    const C = this.comp.uniforms; C.b.value = src.texture; C.uBlur.value = this.fx.blur; C.uFade.value = this.fx.fade; C.uDesat.value = this.fx.desat; C.uT.value = (U.uTime.value * 7) % 1; this._draw(this.comp, null, this.main.texture);
  }
  /** 60 FPS bekçisi: önce çözünürlük, yetmezse kalite kademesi düşer */
  govern(ms) {
    if (!this.auto || ms > 250) return; this.ema += (ms - this.ema) * .06; this.hold -= ms / 1000; if (this.hold > 0) return;
    if (this.ema > 18.2) { if (this.scale > .68) { this.scale = Math.max(.65, this.scale - (this.ema > 24 ? .16 : .08)); this.resize(); } else if (this.tier > 0) { this.scale = .85; this.setTier(this.tier - 1); } this.hold = 1.6; this.ema = 16.7; this.good = 0; this.drops = (this.drops || 0) + 1; }
    else if (this.ema < 17.1 && this.scale < 1 && (this.drops || 0) < 6) { this.good += 1; if (this.good > 420) { this.scale = Math.min(1, this.scale + .05); this.resize(); this.good = 0; this.hold = 2; } }
  }
}
