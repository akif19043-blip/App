// Bütün malzemelerin paylaştığı GLSL parçaları. three'nin genel PBR'si yerine mobilde ucuz, tek amaçlı gölgelendiriciler.
export const VERT = `precision highp float; precision highp int;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition;
`;
export const FRAG = `precision highp float; precision highp int; precision highp sampler2DShadow; precision highp samplerCube; precision highp sampler2D; precision mediump sampler2DArray;
layout(location=0) out highp vec4 o;
uniform vec3 cameraPosition;
uniform vec3 uSunDir, uSunCol, uSkyUp, uSkyHor, uGnd, uFogCol, uFogSun; uniform float uFogDen, uNight, uWet, uTime;
uniform samplerCube uEnv; uniform sampler2D uNoise, uLampTex; uniform vec4 uWorld;
uniform sampler2DShadow uSh0, uSh1, uSh2; uniform mat4 uSM0, uSM1, uSM2;
uniform vec3 uHLp, uHLd; uniform float uHLk;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float tap(sampler2DShadow s, vec3 p, float t){ return .25*(texture(s,p+vec3(t*.7,t*.3,0.))+texture(s,p+vec3(-t*.3,t*.7,0.))+texture(s,p+vec3(-t*.7,-t*.3,0.))+texture(s,p+vec3(t*.3,-t*.7,0.))); }
float shadow(vec3 wp, vec3 N){
  float nl=dot(N,uSunDir); if(nl<=0.) return 0.;
  vec3 q=wp+N*(.05+.10*(1.-nl)); vec3 p=(uSM0*vec4(q,1.)).xyz*.5+.5; float s;
  vec2 e=abs(p.xy-.5);
  if(max(e.x,e.y)<.49 && p.z<1.) s=tap(uSh0,p,1./SHRES);
  else { p=(uSM1*vec4(wp+N*.7,1.)).xyz*.5+.5; e=abs(p.xy-.5); s=(max(e.x,e.y)<.49&&p.z<1.)?tap(uSh1,p,1./SHRES):1.; }
  p=(uSM2*vec4(wp+N*.012,1.)).xyz*.5+.5; e=abs(p.xy-.5);
  if(max(e.x,e.y)<.49 && p.z<1.) s=min(s,tap(uSh2,p,1.6/1024.));
  return s;
}
vec3 ambient(vec3 N){ return mix(uGnd, mix(uSkyHor,uSkyUp,clamp(N.y,0.,1.)), smoothstep(-1.,.55,N.y)); }
vec3 lamps(vec3 wp, vec3 N){ if(uNight<.01) return vec3(0.); vec2 u=(wp.xz-uWorld.xy)*uWorld.zw; float l=texture(uLampTex,u+N.xz*uWorld.zw*2.).r; return vec3(1.,.66,.36)*l*l*uNight*3.4*exp(-max(wp.y-2.,0.)*.16)*(.55+.45*max(N.y,0.)); }
vec3 headl(vec3 wp, vec3 N){ if(uHLk<.01) return vec3(0.); vec3 l=wp-uHLp; float d=length(l); l/=d; float c=dot(l,uHLd); float s=smoothstep(.86,.985,c)*smoothstep(.10,-.06,l.y); return vec3(1.,.95,.86)*uHLk*s*26./(14.+d*d*.11)*(.35+.65*max(dot(N,-l),0.)); }
float ggx(vec3 N, vec3 V, vec3 L, float r){ vec3 H=normalize(V+L); float a=r*r, nh=max(dot(N,H),0.), d=nh*nh*(a*a-1.)+1.; float lh=max(dot(L,H),.05); return a*a/(max(12.566*d*d*lh*lh*(r+.5),1e-5)); }
vec3 envS(vec3 R, float r){ return textureLod(uEnv, R, r*6.).rgb; }
vec3 fog(vec3 c, vec3 wp){ vec3 v=wp-cameraPosition; float d=length(v); v/=d; float f=1.-exp(-pow(d*uFogDen,1.4)); f*=mix(1.,.62,smoothstep(10.,190.,wp.y)); return mix(c, mix(uFogCol,uFogSun,pow(max(dot(v,uSunDir),0.),6.)), f); }
`;
