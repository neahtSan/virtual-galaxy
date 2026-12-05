// GLSL for the "Earth: What If?" scene.
// Runtime shaders are texture-driven (a handful of samples per pixel). The simplex/fbm noise below is
// only used by the one-off bake passes at startup, never per frame.

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(
    i.z+vec4(0.0,i1.z,i2.z,1.0))
    +i.y+vec4(0.0,i1.y,i2.y,1.0))
    +i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p, int oct){
  float a=0.5, s=0.0;
  for(int i=0;i<8;i++){
    if(i>=oct) break;
    s+=a*snoise(p);
    p=p*2.03+vec3(13.1,7.7,3.3);
    a*=0.5;
  }
  return s;
}
// unit direction for an equirect uv, matching THREE.SphereGeometry
vec3 dirFromUv(vec2 uv){
  float phi=uv.x*6.28318531, th=(1.0-uv.y)*3.14159265;
  return vec3(-cos(phi)*sin(th),cos(th),sin(phi)*sin(th));
}
`;

const COMMON = /* glsl */ `
float sat(float x){return clamp(x,0.0,1.0);}
`;

const BODY_VERT = /* glsl */ `
uniform vec3 uSunDir;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vWN;
varying vec3 vLo;
varying vec3 vVo;
void main(){
  vUv=uv;
  vPos=position;
  mat3 m=mat3(modelMatrix);
  vLo=uSunDir*m;
  vWN=normalize(m*normal);
  vec4 wp=modelMatrix*vec4(position,1.0);
  vVo=(cameraPosition-wp.xyz)*m;
  gl_Position=projectionMatrix*viewMatrix*wp;
}
`;

const MARKER = /* glsl */ `
uniform vec3 uMarkerDir;
uniform float uMarker;
float markerMask(vec3 N){
  if(uMarker<0.002) return 0.0;
  float a=acos(clamp(dot(N,uMarkerDir),-1.0,1.0));
  if(a>0.12) return 0.0;
  float px=fwidth(a);
  float ph=fract(uTime*0.55);
  float w=max(0.0042,px*1.3);
  float ring=exp(-pow((a-0.03)/w,2.0));
  float pulse=exp(-pow((a-(0.03+ph*0.07))/(w*1.3),2.0))*(1.0-ph)*(1.0-ph);
  float core=smoothstep(max(0.009,px*2.5),max(0.004,px),a);
  return sat(ring*0.95+pulse*0.8+core)*uMarker;
}
`;

// ---------------------------------------------------------------- bake passes (run once)
export const bakeVert = /* glsl */ `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}
`;

// R: land mask, G: slope (mountains) from the normal map
export const bakeInitFrag = /* glsl */ `
uniform sampler2D tSpec,tNormal;
varying vec2 vUv;
void main(){
  float land=1.0-smoothstep(0.3,0.7,texture2D(tSpec,vUv).r);
  vec3 n=texture2D(tNormal,vUv).xyz*2.0-1.0;
  gl_FragColor=vec4(land,clamp(length(n.xy)*5.0,0.0,1.0)*land,0.0,1.0);
}
`;

export const bakeBlurFrag = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main(){
  vec4 s=texture2D(tSrc,vUv)*0.227027;
  s+=(texture2D(tSrc,vUv+uDir)+texture2D(tSrc,vUv-uDir))*0.1945946;
  s+=(texture2D(tSrc,vUv+uDir*2.0)+texture2D(tSrc,vUv-uDir*2.0))*0.1216216;
  s+=(texture2D(tSrc,vUv+uDir*3.0)+texture2D(tSrc,vUv-uDir*3.0))*0.054054;
  s+=(texture2D(tSrc,vUv+uDir*4.0)+texture2D(tSrc,vUv-uDir*4.0))*0.016216;
  gl_FragColor=s;
}
`;

// pseudo height: R = blurred land fraction (0.5 on today's coast), G = mountain measure
export const bakeCombineFrag = /* glsl */ `
uniform sampler2D tWide,tNarrow;
varying vec2 vUv;
void main(){
  vec4 w=texture2D(tWide,vUv), n=texture2D(tNarrow,vUv);
  gl_FragColor=vec4(w.r*0.55+n.r*0.45,n.g,w.g,1.0);
}
`;

// equirect noise atlas: R low fbm, G ridged lava mask, B mid fbm, A fine veins
export const bakeNoiseFrag = /* glsl */ `
varying vec2 vUv;
${NOISE}
void main(){
  vec3 p=dirFromUv(vUv);
  float low=fbm(p*2.2+3.0,5);
  vec3 w=vec3(snoise(p*1.1+11.3),snoise(p*1.1+27.1),snoise(p*1.1+51.7));
  float mid=fbm(p*9.0+4.0,4);
  vec3 lp=p*2.4;
  float r1=1.0-abs(snoise(lp+0.45*w));
  float r2=1.0-abs(snoise(lp*2.9+7.0));
  float r3=1.0-abs(snoise(p*9.0+4.0)*0.6+snoise(p*23.0)*0.4);
  float ridged=r1*0.6+r2*0.28+r3*0.12;
  float veins=1.0-abs(fbm(p*7.0+2.0,3))*1.8;
  gl_FragColor=vec4(clamp(low*0.7+0.5,0.0,1.0),ridged,clamp(mid*0.8+0.5,0.0,1.0),clamp(veins,0.0,1.0));
}
`;

// Moon: R height (float), G maria, B albedo grain
export const bakeMoonFrag = /* glsl */ `
varying vec2 vUv;
${NOISE}
vec3 hash3(vec3 c){
  return fract(sin(vec3(dot(c,vec3(127.1,311.7,74.7)),dot(c,vec3(269.5,183.3,246.1)),dot(c,vec3(113.5,271.9,124.6))))*43758.5453);
}
float craters(vec3 p, float f){
  vec3 x=p*f, c=floor(x);
  vec3 r=hash3(c);
  float rad=0.16+0.2*r.x;
  float d=length(fract(x)-(0.5+(r-0.5)*0.3))/rad;
  return (smoothstep(0.0,1.0,d)-1.0)*step(d,1.0)*0.9+exp(-pow((d-1.0)/0.16,2.0))*0.3;
}
void main(){
  vec3 p=dirFromUv(vUv);
  float h=fbm(p*2.5+1.0,3)*0.07+craters(p,2.6)*0.11+craters(p+7.3,5.3)*0.055+craters(p+3.1,11.0)*0.028+craters(p+9.7,23.0)*0.012;
  float maria=smoothstep(-0.05,0.3,fbm(p*1.4+9.0,3));
  gl_FragColor=vec4(h,maria,fbm(p*9.0,3),1.0);
}
`;

// ---------------------------------------------------------------- Earth
export const earthShader = {
  vertexShader: BODY_VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tDay,tSpec,tNormal,tLights,tHeight,tNoise,tDetail;
uniform float uOcean,uIce,uVegetation,uDesert,uLava,uSunBrightness,uTime,uFade,uDetail;
uniform vec3 uAtmosphereColor,uImpactDir;
uniform float uImpactRadius,uImpactStrength,uImpactGlow;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vWN;
varying vec3 vLo;
varying vec3 vVo;
${COMMON}
${MARKER}
void main(){
  vec3 p=normalize(vPos);
  vec3 L=normalize(vLo);
  vec3 V=normalize(vVo);
  vec3 day=texture2D(tDay,vUv).rgb;
  float spec=texture2D(tSpec,vUv).r;
  vec4 hm=texture2D(tHeight,vUv);
  vec4 nz=texture2D(tNoise,vUv);
  float lat=abs(p.y);

  // ---- sea level over a pseudo height field (0.5 == today's coastline, exactly)
  float maskLand=1.0-smoothstep(0.35,0.65,spec);
  float T=uOcean<0.7?uOcean/0.7*0.5:0.5+(uOcean-0.7)/0.3*0.66;
  float dev=abs(T-0.5);
  float Hc=mix(min(hm.r,0.495),max(hm.r,0.505),maskLand)+maskLand*hm.g*0.42;
  Hc+=(nz.b-0.5)*0.14*smoothstep(0.0,0.07,dev);
  float cw=0.004+0.012*smoothstep(0.0,0.1,dev);
  float land=smoothstep(T-cw,T+cw,Hc);

  // ---- baked polar ice in the photo: melt it away when uIce goes to 0
  float iceTex=smoothstep(0.30,0.60,min(day.r,min(day.g,day.b)))*smoothstep(0.68,0.84,lat);
  float melt=iceTex*(1.0-smoothstep(0.0,0.11,uIce));

  // ---- water
  float depth=sat((T-Hc)/0.3);
  vec3 seaTex=day*vec3(1.5,1.75,2.0)+vec3(0.0,0.004,0.012);
  seaTex=mix(seaTex,vec3(0.012,0.055,0.15),melt);
  vec3 flood=mix(vec3(0.03,0.24,0.30),vec3(0.012,0.06,0.17),smoothstep(0.0,0.55,depth));
  vec3 waterCol=mix(seaTex,flood,maskLand);
  waterCol=mix(waterCol,vec3(0.04,0.30,0.34),(1.0-maskLand)*smoothstep(0.10,0.0,T-Hc)*smoothstep(0.02,0.12,dev)*0.7);

  // ---- land: real colours, regraded
  vec3 seabed=mix(vec3(0.36,0.30,0.21),vec3(0.17,0.15,0.14),sat((0.5-hm.r)/0.4))*(0.75+0.5*nz.b);
  vec3 landCol=mix(seabed,day*2.1,maskLand);
  landCol=mix(landCol,vec3(0.25,0.21,0.17)*(0.7+0.6*nz.b),melt*maskLand);
  float lum=dot(landCol,vec3(0.3,0.55,0.15));
  float arid=sat(0.45+(landCol.r-landCol.g)*7.0);
  float snowy=smoothstep(0.55,0.9,min(landCol.r,min(landCol.g,landCol.b)));
  float vUp=sat((uVegetation-0.55)/0.45), vDn=sat((0.55-uVegetation)/0.55);
  float dUp=sat((uDesert-0.2)/0.8), dDn=sat((0.2-uDesert)/0.2);
  vec3 lush=mix(vec3(0.035,0.15,0.025),vec3(0.10,0.27,0.05),sat(lum*3.0+nz.b*0.5-0.2));
  landCol=mix(landCol,lush,sat(vUp*(1.5-arid*0.5))*(1.0-snowy*0.7));
  vec3 barren=vec3(0.40,0.33,0.27)*(0.35+lum*2.0);
  landCol=mix(landCol,barren,vDn*(1.0-arid*0.45)*(1.0-snowy));
  vec3 ochre=mix(vec3(0.70,0.43,0.19),vec3(0.50,0.24,0.10),nz.r)*(0.55+lum*1.5);
  float dSpread=smoothstep(0.0,0.3,dUp*1.4-(1.0-arid)*0.4+(nz.r-0.5)*0.25)*sat(dUp*10.0);
  landCol=mix(landCol,ochre,dSpread*(1.0-snowy*0.6));
  landCol=mix(landCol,landCol*vec3(0.62,0.95,0.55)+vec3(0.0,0.02,0.0),dDn*arid*0.7);

  // ---- ice caps by latitude with a noisy edge
  float iceLine=1.24-1.5*pow(uIce,0.7);
  float iceField=lat+(nz.r-0.5)*0.15+(nz.b-0.5)*0.05+land*hm.g*0.07;
  float ice=smoothstep(iceLine-0.012,iceLine+0.012,iceField)*step(0.001,uIce);
  vec3 iceCol=mix(vec3(0.66,0.80,0.90),vec3(0.86,0.89,0.92),land)*(0.86+0.2*nz.b);

  vec3 albedo=mix(waterCol,landCol,land);
  albedo=mix(albedo,iceCol,ice);
  float water=(1.0-land)*(1.0-ice)*(1.0-iceTex*(1.0-melt));

  // close-range detail so the 2048 map does not go mushy
  if(uDetail>0.01){
    float d1=texture2D(tDetail,vUv*vec2(56.0,28.0)).r-0.5;
    float d2=texture2D(tDetail,vUv*vec2(190.0,95.0)+0.37).r-0.5;
    albedo*=1.0+(d1*0.5+d2*0.4)*uDetail*(0.35+0.65*max(land,ice));
  }

  // ---- lava: baked ridged mask, slowly breathing
  vec3 emission=vec3(0.0);
  if(uLava>0.001){
    vec2 uvl=vUv+0.0035*vec2(sin(uTime*0.13+nz.r*19.0),cos(uTime*0.11+nz.b*17.0));
    vec4 lz=texture2D(tNoise,uvl);
    float ridged=lz.g*0.82+lz.a*0.18;
    float th=mix(1.02,0.56,uLava);
    float crack=smoothstep(th,th+0.3,ridged);
    crack*=sqrt(crack);
    float halo=smoothstep(th-0.3,th+0.1,ridged);
    float hot=smoothstep(mix(0.97,0.86,uLava),1.0,ridged)*crack;
    float pulse=0.82+0.18*sin(uTime*0.7+nz.r*25.0+lz.a*5.0);
    vec3 lavaCol=mix(vec3(0.8,0.04,0.005),vec3(1.0,0.17,0.012),crack);
    lavaCol=mix(lavaCol,vec3(1.0,0.5,0.12),hot);
    emission+=lavaCol*(crack*0.95+hot*2.4+halo*0.16)*pulse*smoothstep(0.0,0.12,uLava);
    albedo=mix(albedo,vec3(0.045,0.03,0.028)*(0.7+0.6*nz.b),sat(uLava*1.25)*0.92);
    water*=1.0-sat(uLava*1.5);
  }

  // ---- lighting (object space)
  vec3 nt=texture2D(tNormal,vUv).xyz*2.0-1.0;
  nt.xy*=vec2(1.0,-1.0)*1.7*maskLand*land*(1.0-ice*0.5);
  vec3 Tg=normalize(vec3(p.z,0.0,-p.x)+vec3(1e-5,0.0,0.0));
  vec3 Bt=cross(p,Tg);
  vec3 Nb=normalize(Tg*nt.x+Bt*nt.y+p*nt.z);
  float ndl=dot(p,L);
  float wrap=smoothstep(-0.16,0.34,ndl);
  float relief=clamp(1.0+(dot(Nb,L)-ndl)*(1.6+1.4*(1.0-sat(ndl))),0.35,1.6);
  float light=wrap*(0.42+0.58*sat(ndl))*relief;
  float B=uSunBrightness;
  float harsh=sat(B-1.0);
  float luma=dot(albedo,vec3(0.3,0.5,0.2));
  albedo=mix(albedo,vec3(luma)*1.15+0.04,harsh*0.55);
  vec3 sunCol=mix(vec3(1.0,0.95,0.88),vec3(1.0),harsh)*1.2*B;
  float term=wrap*(1.0-wrap)*4.0;
  vec3 col=albedo*light*sunCol*mix(vec3(1.0),vec3(1.3,0.72,0.45),term*0.55);
  col+=albedo*vec3(0.035,0.05,0.09)*0.5;

  // night side: real city lights, dying with the civilisation
  float life=smoothstep(0.08,0.4,uVegetation)*(1.0-sat(uLava*3.0))*(1.0-ice)*(1.0-0.8*dSpread);
  vec3 lights=texture2D(tLights,vUv).rgb;
  col+=lights*vec3(1.0,0.82,0.55)*1.5*(1.0-wrap)*(1.0-wrap)*maskLand*land*life;

  // sun glint on water only (kept under the bloom knee so camera moves never strobe)
  vec3 H=normalize(L+V);
  float ndh=max(dot(p,H),0.0);
  col+=vec3(1.0,0.94,0.82)*water*wrap*B*(pow(ndh,220.0)*0.75+pow(ndh,30.0)*0.12);

  // thin atmospheric rim tint
  float ndv=dot(p,V);
  float fres=pow(1.0-max(ndv,0.0),3.2);
  col+=uAtmosphereColor*(fres*(0.05+0.95*wrap)+0.035*wrap);

  // asteroid shockwave
  vec3 N=normalize(vWN);
  if(uImpactStrength>0.001||uImpactGlow>0.001){
    float ang=acos(clamp(dot(N,uImpactDir),-1.0,1.0));
    float ring=exp(-pow((ang-uImpactRadius)/0.03,2.0));
    float wake=exp(-max(uImpactRadius-ang,0.0)*5.0)*step(ang,uImpactRadius);
    emission+=vec3(1.0,0.5,0.16)*(ring*5.0+wake*0.4)*uImpactStrength;
    emission+=vec3(1.0,0.75,0.4)*exp(-pow(ang/0.075,2.0))*uImpactGlow*7.0;
  }
  col+=emission;
  float mk=markerMask(N);
  col=mix(col,vec3(1.0,0.86,0.42)*1.25,mk);

  float aa=smoothstep(0.0,max(fwidth(ndv)*1.5,1e-4),ndv);
  gl_FragColor=vec4(col,uFade*aa);
}
`,
};

export const cloudShader = {
  vertexShader: BODY_VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tClouds;
uniform float uClouds,uLava,uSunBrightness,uTime,uFade;
uniform vec3 uImpactDir;
uniform float uImpactRadius,uImpactStrength;
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vWN;
varying vec3 vLo;
varying vec3 vVo;
${COMMON}
${MARKER}
void main(){
  vec3 p=normalize(vPos);
  vec3 N=normalize(vWN);
  vec3 L=normalize(vLo);
  float mk=markerMask(N);
  // two samples of the real cloud map drifting against each other
  float c1=texture2D(tClouds,vUv+vec2(uTime*0.0005,0.0)).a;
  float c2=texture2D(tClouds,vec2(vUv.x*1.0+0.41-uTime*0.0008,1.0-vUv.y)).a;
  float n=c1*0.72+c2*0.34+c1*c2*0.25;
  float th=mix(0.9,-0.2,pow(uClouds,0.42)); // capped: full overcast must not hide the surface and the lava
  float c=smoothstep(th,th+0.6,n)*smoothstep(0.0,0.06,uClouds);
  if(c<0.004&&mk<0.004) discard;
  float ndl=dot(p,L);
  float wrap=smoothstep(-0.14,0.36,ndl);
  float light=wrap*(0.5+0.5*sat(ndl))*(0.8+0.2*c);
  float B=uSunBrightness;
  float term=wrap*(1.0-wrap)*4.0;
  vec3 base=mix(vec3(0.80),vec3(0.09,0.06,0.05),sat(uLava));
  vec3 col=base*light*1.2*B*mix(vec3(1.0),vec3(1.35,0.7,0.42),term*0.6);
  col+=base*vec3(0.03,0.04,0.07)*0.6;
  col+=vec3(1.0,0.28,0.05)*uLava*0.22*(1.0-c*0.5);
  float a=c*0.94*(1.0-0.4*sat(uLava));
  float ang=acos(clamp(dot(N,uImpactDir),-1.0,1.0));
  a*=1.0-uImpactStrength*smoothstep(uImpactRadius+0.04,uImpactRadius-0.12,ang);
  col=mix(col,vec3(1.0,0.86,0.42)*1.25,mk);
  a=max(a,mk);
  float ndv=dot(p,normalize(vVo));
  gl_FragColor=vec4(col,a*uFade*smoothstep(0.0,max(fwidth(ndv)*1.5,1e-4),ndv));
}
`,
};

export const atmosphereShader = {
  vertexShader: /* glsl */ `
varying vec3 vWP;
void main(){
  vec4 wp=modelMatrix*vec4(position,1.0);
  vWP=wp.xyz;
  gl_Position=projectionMatrix*viewMatrix*wp;
}
`,
  fragmentShader: /* glsl */ `
uniform vec3 uSunDir,uAtmosphereColor;
uniform float uSunBrightness,uOuter;
varying vec3 vWP;
void main(){
  // Closest approach of the view ray to the planet centre (origin).
  vec3 rd=normalize(vWP-cameraPosition);
  vec3 cp=cameraPosition-rd*dot(cameraPosition,rd);
  float d=length(cp);
  float x=clamp((d-1.0)/(uOuter-1.0),0.0,1.0);
  float glow=pow(1.0-x,3.2);
  float day=smoothstep(-0.45,0.4,dot(normalize(cp),normalize(uSunDir)));
  vec3 col=uAtmosphereColor*glow*(0.06+1.5*day)*mix(1.0,uSunBrightness,0.6);
  col+=vec3(1.0)*pow(1.0-x,9.0)*day*0.35;
  gl_FragColor=vec4(col,1.0);
}
`,
};

export const moonShader = {
  vertexShader: BODY_VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tMoon;
uniform float uSunBrightness,uOpacity;
varying vec3 vPos;
varying vec3 vLo;
varying vec3 vVo;
${COMMON}
vec2 uvOf(vec3 d){return vec2(atan(d.z,-d.x)/6.28318531,1.0-acos(clamp(d.y,-1.0,1.0))/3.14159265);}
void main(){
  vec3 p=normalize(vPos);
  vec3 Lo=normalize(vLo);
  vec4 m=texture2D(tMoon,uvOf(p));
  float hL=texture2D(tMoon,uvOf(normalize(p+Lo*0.006))).r;
  float slope=(hL-m.r)/0.006;
  vec3 albedo=mix(vec3(0.50,0.49,0.47),vec3(0.24,0.24,0.26),m.g)*(0.95+1.6*m.r+0.12*m.b);
  float ndl=dot(p,Lo);
  float light=smoothstep(-0.04,0.2,ndl)*(0.3+0.7*sat(ndl))*clamp(1.0-slope*0.42*(1.0+1.2*(1.0-sat(ndl))),0.15,1.7);
  vec3 col=albedo*(light*1.15*uSunBrightness+vec3(0.012,0.016,0.026));
  float ndv=dot(p,normalize(vVo));
  gl_FragColor=vec4(col,uOpacity*smoothstep(0.0,max(fwidth(ndv)*1.5,1e-4),ndv));
}
`,
};

export const starShader = {
  vertexShader: /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;
uniform float uTime,uPixelRatio;
varying vec3 vColor;
void main(){
  float tw=0.85+0.15*sin(uTime*(0.6+aPhase)+aPhase*40.0);
  vColor=aColor*tw;
  gl_PointSize=aSize*uPixelRatio;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`,
  fragmentShader: /* glsl */ `
varying vec3 vColor;
void main(){
  float d=length(gl_PointCoord-0.5)*2.0;
  float a=smoothstep(1.0,0.0,d);
  gl_FragColor=vec4(vColor*a*a,1.0);
}
`,
};

export const trailShader = {
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`,
  fragmentShader: /* glsl */ `
uniform float uIntensity;
varying vec2 vUv;
void main(){
  float k=pow(1.0-vUv.y,2.2);
  vec3 col=mix(vec3(1.0,0.32,0.06),vec3(1.0,0.9,0.7),k);
  gl_FragColor=vec4(col*k*2.2*uIntensity,1.0);
}
`,
};

export const vignetteShader = {
  uniforms: { tDiffuse: { value: null }, tNoise: { value: null }, uFlash: { value: 0 }, uStrength: { value: 0.42 }, uHaze: { value: 0 }, uHazeCol: { value: null }, uShimmer: { value: 0 }, uT: { value: 0 } },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse,tNoise;
uniform float uFlash,uStrength,uHaze,uShimmer,uT;
uniform vec3 uHazeCol;
varying vec2 vUv;
void main(){
  vec2 uv=vUv;
  // heat shimmer: a band of wobble around the horizon
  if(uShimmer>0.001){
    float m=exp(-pow((vUv.y-0.4)/0.2,2.0))*uShimmer;
    uv+=vec2(sin(vUv.y*140.0+uT*6.0)+0.6*sin(vUv.y*61.0-uT*4.3),0.5*sin(vUv.x*90.0+uT*5.0))*0.0011*m;
  }
  vec4 c=texture2D(tDiffuse,uv);
  float r=length((vUv-0.5)*vec2(1.0,0.82));
  c.rgb*=1.0-uStrength*smoothstep(0.28,0.72,r);
  c.rgb+=vec3(1.0,0.96,0.9)*uFlash;
  // cloud wipe between orbit and ground: billows in unevenly, always a flat colour at uHaze = 1
  if(uHaze>0.001){
    float n=texture2D(tNoise,vUv*vec2(1.3,0.75)+vec2(uT*0.03,uT*0.012)).r;
    c.rgb=mix(c.rgb,uHazeCol,clamp(uHaze*1.6-0.6*n,0.0,1.0));
  }
  float g=fract(sin(dot(vUv*vec2(1920.0,1080.0),vec2(12.9898,78.233)))*43758.5453);
  c.rgb+=(g-0.5)*0.0012;
  gl_FragColor=c;
}
`,
};
