// Bütün malzemelerin paylaştığı GLSL parçaları. three'nin genel PBR'si yerine mobilde ucuz, tek amaçlı gölgelendiriciler.
export const VERT = `precision highp float; precision highp int;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition;
`;
export const FRAG = `precision highp float; precision highp int; precision highp sampler2DShadow; precision highp samplerCube; precision highp sampler2D; precision mediump sampler2DArray;
layout(location=0) out highp vec4 o;
uniform vec3 cameraPosition;
uniform vec3 uSunDir, uSunCol, uSkyUp, uSkyHor, uGnd, uFogCol, uFogSun; uniform float uFogDen, uNight, uWet, uTime;
uniform samplerCube uEnv; uniform sampler2D uNoise, uLampTex, uZone; uniform vec4 uWorld;
uniform sampler2DShadow uSh0, uSh1, uSh2; uniform mat4 uSM0, uSM1, uSM2;
uniform vec3 uHLp, uHLd; uniform float uHLk, uCloud;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// ---- prosedürel gürültü: değer gürültüsü, fBm ve analitik eğimli kabartma
float vn(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f); i=mod(i,4096.); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x),f.y); }
vec3 vnd(vec2 p){ vec2 i=floor(p), f=p-i, u=f*f*(3.-2.*f), d=6.*f*(1.-f); i=mod(i,4096.); float a=h21(i), b=h21(i+vec2(1.,0.)), c=h21(i+vec2(0.,1.)), e=h21(i+1.); float k=a-b-c+e; return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y, d*(vec2(b-a,c-a)+k*u.yx)); }
float fbm(vec2 p){ return texture(uNoise,p/12.).b*.72+texture(uNoise,p/2.9+.37).b*.28; } // döşenebilir gürültü dokusundan: 16 karma hesabı yerine 2 okuma
#define DET(q1,q2) (dist<(SH_Q>1?q2:q1)) // ayrıntı menzili: Orta / Yüksek+
/** çim rengi: zemin ve 3B çim aynı işlevi kullanır, geçiş görünmez */
vec3 lawn(vec2 p){ float a=fbm(p/19.), b=fbm(p*.55+7.), c=vn(p*3.1); vec3 g=mix(vec3(.052,.080,.022),vec3(.098,.118,.036),a); g=mix(g,vec3(.165,.145,.070),smoothstep(.56,.80,b)*.60); return g*(.78+.44*c); }
float ign(){ return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); }
/** bulut gölgesi: rüzgârla kayan fBm güneşi yer yer kısar */
float cloud(vec3 wp){ return uCloud<.01?1.:1.-uCloud*smoothstep(.46,.66,fbm((wp.xz+uSunDir.xz*wp.y)/210.+uTime*vec2(.013,.006))); }
/** yaprak/çim altyüzey saçılımı: ışık arkadan geçerken kalınlığa göre süzülür */
vec3 sss(vec3 N, vec3 V, vec3 tint, float thin){ vec3 H=normalize(uSunDir+N*.45); float t=pow(clamp(dot(V,-H),0.,1.),3.5)*1.9+.22*max(dot(-N,uSunDir),0.); return tint*uSunCol*t*thin*.50; }
/** Fresnel kenar ışığı: ufuk parıltısı + güneşe karşı bakarken ışık halkası */
vec3 rim(vec3 N, vec3 V, float s, float k){ float f=pow(1.-clamp(dot(N,V),0.,1.),3.2); float b=pow(max(dot(-V,uSunDir),0.),2.); return (uSkyHor*.55*(.4+.6*max(N.y+.3,0.))+uSunCol*b*(.25+.75*s)*.42)*f*k; }
float tap(sampler2DShadow s, vec3 p, float t){ return .25*(texture(s,p+vec3(t*.7,t*.3,0.))+texture(s,p+vec3(-t*.3,t*.7,0.))+texture(s,p+vec3(-t*.7,-t*.3,0.))+texture(s,p+vec3(t*.3,-t*.7,0.))); }
#if SH_Q>0
/** temas sertleştiren yumuşak gölge: engelin uzaklığı üç derinlik kademesinde kestirilir, yarı gölge ona göre açılır.
    m: x=1/genişlik(m), y=1/derinlik(m), z=en büyük yarı gölge(m), w=uzaklık ölçeği */
float soft(sampler2DShadow s, vec3 p, vec4 m, float t){
  float a=(ign()-.5)*.95+.6, c=cos(a), n=sin(a); vec2 A=vec2(c,n), B=vec2(-n,c); float W=m.z*m.x;
  float l=.25*(texture(s,p+vec3(A*W,0.))+texture(s,p-vec3(A*W,0.))+texture(s,p+vec3(B*W*.6,0.))+texture(s,p-vec3(B*W*.6,0.)));
  if(l>.999) return texture(s,p); if(l<.001) return 0.;
  float o=1e-3+2.-texture(s,p+vec3(A*W*.8,0.))-texture(s,p-vec3(A*W*.8,0.)), d=.10; vec3 z=vec3(.06,.25,.80)*m.w*m.y;
  d+=.15*(2.-texture(s,p+vec3(A*W*.8,-z.x))-texture(s,p-vec3(A*W*.8,z.x)))/o; d+=.30*(2.-texture(s,p+vec3(A*W*.8,-z.y))-texture(s,p-vec3(A*W*.8,z.y)))/o; d+=.45*(2.-texture(s,p+vec3(A*W*.8,-z.z))-texture(s,p-vec3(A*W*.8,z.z)))/o;
  if(o<.02) d=.5; // engel araması ıskaladıysa orta genişlik: komşu pikselle fark noktalanma yapmasın
  float r=max(W*min(d,1.),t*1.1), q=0.; for(int i=0;i<SH_N;i++){ float f=float(i)+.5, h=f*2.39996+a; q+=texture(s,p+vec3(vec2(cos(h),sin(h))*sqrt(f/float(SH_N))*r,0.)); }
  return q/float(SH_N);
}
#endif
float shadow(vec3 wp, vec3 N){
  float nl=dot(N,uSunDir); if(nl<=0.) return 0.;
  vec3 q=wp+N*(.05+.10*(1.-nl)); vec3 p=(uSM0*vec4(q,1.)).xyz*.5+.5; float s;
  vec2 e=abs(p.xy-.5);
  if(max(e.x,e.y)<.49 && p.z<1.)
  #if SH_Q>0
    s=soft(uSh0,p,vec4(1./190.,1./840.,.62,60.),1./SHRES);
  #else
    s=tap(uSh0,p,1./SHRES);
  #endif
  else { p=(uSM1*vec4(wp+N*.7,1.)).xyz*.5+.5; e=abs(p.xy-.5); s=(max(e.x,e.y)<.49&&p.z<1.)?tap(uSh1,p,1./SHRES):1.; }
  p=(uSM2*vec4(wp+N*.012,1.)).xyz*.5+.5; e=abs(p.xy-.5);
  if(max(e.x,e.y)<.49 && p.z<1.)
  #if SH_Q>0
    s=min(s,soft(uSh2,p,vec4(1./15.,1./24.,.085,1.6),1./1024.));
  #else
    s=min(s,tap(uSh2,p,1.6/1024.));
  #endif
  return s*cloud(wp);
}
vec3 ambient(vec3 N){ return mix(uGnd, mix(uSkyHor,uSkyUp,clamp(N.y,0.,1.)), smoothstep(-1.,.55,N.y)); }
vec3 lamps(vec3 wp, vec3 N){ if(uNight<.01) return vec3(0.); vec2 u=(wp.xz-uWorld.xy)*uWorld.zw; float l=texture(uLampTex,u+N.xz*uWorld.zw*2.).r; return vec3(1.,.66,.36)*l*l*uNight*3.4*exp(-max(wp.y-2.,0.)*.16)*(.55+.45*max(N.y,0.)); }
vec3 headl(vec3 wp, vec3 N){ if(uHLk<.01) return vec3(0.); vec3 l=wp-uHLp; float d=length(l); l/=d; float c=dot(l,uHLd); float s=smoothstep(.86,.985,c)*smoothstep(.10,-.06,l.y); return vec3(1.,.95,.86)*uHLk*s*26./(14.+d*d*.11)*(.35+.65*max(dot(N,-l),0.)); }
float ggx(vec3 N, vec3 V, vec3 L, float r){ vec3 H=normalize(V+L); float a=r*r, nh=max(dot(N,H),0.), d=nh*nh*(a*a-1.)+1.; float lh=max(dot(L,H),.05); return a*a/(max(12.566*d*d*lh*lh*(r+.5),1e-5)); }
vec3 envS(vec3 R, float r){ return textureLod(uEnv, R, r*6.).rgb; }
vec3 fog(vec3 c, vec3 wp){ vec3 v=wp-cameraPosition; float d=length(v); v/=d; float f=1.-exp(-pow(d*uFogDen,1.4)); f*=mix(1.,.62,smoothstep(10.,190.,wp.y)); return mix(c, mix(uFogCol,uFogSun,pow(max(dot(v,uSunDir),0.),6.)), f); }
`;
