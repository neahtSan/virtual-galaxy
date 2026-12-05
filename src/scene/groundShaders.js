// GLSL for the ground-level scene: sky dome, terrain, liquid plane, silhouettes, weather, plumes, meteor.
// Everything shares one uniform block (GU) so the whole scene retints together.

const GU = /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime,uFogDen,uFlashL,uWaterY,uSnowY,uLavaY,uLavaMix,uIce,uVeg,uDesert,uLava,uClouds,uStars,uMoon,uAurora,uStorm,uSunSize,uSunDisc,uShockR,uShockI,uSkyBurn,uBleach,uHmax,uStrata;
uniform vec3 uSunDir,uSunCol,uAmb,uZenith,uHorizon,uGlowCol,uMeteorDir,uMeteorCol,uMoonDir,uImpactPos;
float sat(float x){return clamp(x,0.0,1.0);}
// colour of the air at the horizon in a given direction: shared by sky, fog and reflections so layers melt together
vec3 horizonColK(vec3 rd,float core){
  float s=max(dot(normalize(vec3(rd.x,rd.y*0.35,rd.z)),uSunDir),0.0);
  vec3 c=uHorizon+uGlowCol*(pow(s,6.0)*0.3+pow(s,40.0)*0.5*core);
  c+=uMeteorCol*pow(max(dot(rd,uMeteorDir),0.0),18.0)*0.16;
  return mix(c,vec3(0.95,0.42,0.12)*(0.55+0.45*uFlashL),uSkyBurn*0.75);
}
vec3 horizonCol(vec3 rd){return horizonColK(rd,1.0);}
vec3 skyGradient(vec3 rd){
  float t=pow(1.0-sat(rd.y),3.2);
  vec3 zen=mix(uZenith,vec3(0.16,0.07,0.04),uSkyBurn*0.8);
  return mix(zen,horizonCol(rd),t);
}
vec3 applyFog(vec3 col, vec3 wp){
  vec3 v=wp-cameraPosition;
  float d=length(v);
  float f=1.0-exp(-pow(d*uFogDen,1.8));
  vec3 fc=horizonColK(v/d,0.25);
  // impact shockwave: a wall of dust rolling outward from the impact site
  float band=exp(-pow((length(wp.xz-uImpactPos.xz)-uShockR)/70.0,2.0))*uShockI;
  fc=mix(fc,vec3(0.62,0.47,0.33)*(0.5+dot(uAmb,vec3(0.6))),band*0.8);
  return mix(col,fc,max(f,band*0.9));
}
`;

const WORLD_VERT = /* glsl */ `
varying vec3 vW;
varying vec3 vN;
varying vec2 vUv;
void main(){
  vUv=uv;
  vec4 wp=modelMatrix*vec4(position,1.0);
  vW=wp.xyz;
  vN=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*wp;
}
`;

export const skyShader = {
  vertexShader: /* glsl */ `
varying vec3 vDir;
void main(){
  vDir=position;
  vec4 p=projectionMatrix*viewMatrix*vec4(position*4000.0+cameraPosition,1.0);
  gl_Position=p.xyww;
}
`,
  fragmentShader: /* glsl */ `
varying vec3 vDir;
${GU}
float hash13(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
void main(){
  vec3 rd=normalize(vDir);
  vec3 col=skyGradient(rd);
  float up=sat(rd.y);

  // stars
  if(uStars>0.01){
    vec3 g=rd*190.0, c=floor(g);
    float h=hash13(c);
    float d=length(fract(g)-0.5);
    float tw=0.75+0.25*sin(uTime*(1.0+h*3.0)+h*50.0);
    col+=vec3(0.85,0.9,1.0)*step(0.992,h)*smoothstep(0.38,0.0,d)*tw*uStars*smoothstep(0.0,0.25,rd.y)*(0.6+2.4*fract(h*91.7));
  }

  // moon
  if(uMoon>0.003){
    float md=acos(clamp(dot(rd,uMoonDir),-1.0,1.0));
    float disc=smoothstep(0.036,0.033,md);
    float mare=texture2D(tNoise,rd.xy*3.0+0.3).r;
    col+=(vec3(0.95,0.97,1.0)*(0.95+0.5*mare)*disc*1.25+vec3(0.35,0.45,0.7)*exp(-md*14.0)*0.3)*uMoon;
  }

  // sun disc and glare
  float sd=acos(clamp(dot(rd,uSunDir),-1.0,1.0));
  float r=0.022*uSunSize;
  float rg=0.022*(1.0+0.35*(uSunSize-1.0));
  col+=uSunCol*uSunDisc*(smoothstep(r,r*0.9,sd)*2.6+exp(-sd/(rg*1.3))*0.4+exp(-sd/(rg*6.0))*0.08);

  // aurora curtains
  if(uAurora>0.01){
    vec2 p=rd.xz/(up+0.28);
    float warp=texture2D(tNoise,p*0.11+vec2(uTime*0.006,0.0)).r;
    float band=sin(p.x*2.6+warp*7.0+uTime*0.16)*0.5+0.5;
    float band2=sin(p.x*4.3-p.y*1.2+warp*5.0-uTime*0.11)*0.5+0.5;
    float rays=texture2D(tNoise,vec2(p.x*1.7+p.y*0.3,uTime*0.02)).r;
    float cur=(pow(band,7.0)+0.6*pow(band2,9.0))*(0.45+0.9*rays);
    float hmask=smoothstep(0.04,0.3,rd.y)*smoothstep(0.95,0.35,rd.y);
    vec3 ac=mix(vec3(0.12,1.0,0.45),vec3(0.55,0.22,0.95),sat(rd.y*1.7-0.1+0.3*rays));
    col+=ac*cur*hmask*uAurora*1.25;
  }

  // cloud deck: two scrolling samples of the noise tile projected on a plane overhead
  if(uClouds>0.02&&rd.y>0.0){
    vec2 uv=rd.xz/(rd.y+0.09);
    float n=texture2D(tNoise,uv*0.035+uTime*vec2(0.0016,0.0007)).r*0.62+texture2D(tNoise,uv*0.11-uTime*vec2(0.0011,0.002)).r*0.38;
    float th=mix(0.86,0.22,uClouds);
    float cov=smoothstep(th,th+0.2,n)*smoothstep(0.0,0.1,rd.y);
    float thick=smoothstep(th+0.03,th+0.4,n);
    float toSun=pow(max(dot(rd,uSunDir),0.0),5.0);
    vec3 lit=horizonCol(rd)*1.12+uSunCol*uSunDisc*toSun*0.22+uAmb*0.6;
    vec3 shade=mix(uZenith*0.55+uAmb*0.5,vec3(0.02,0.022,0.03),uStorm*0.75);
    shade+=vec3(0.5,0.09,0.02)*uLava*0.6+vec3(0.6,0.25,0.08)*uSkyBurn*0.6;
    vec3 cc=mix(lit,shade,thick*(0.75+0.25*uStorm));
    cc+=vec3(0.75,0.82,1.0)*uFlashL*(0.5+0.8*n);
    cc+=uMeteorCol*pow(max(dot(rd,uMeteorDir),0.0),8.0)*0.3;
    col=mix(col,cc,cov*(0.9+0.1*uStorm));
  }
  // meteor glare in clear air
  col+=uMeteorCol*pow(max(dot(rd,uMeteorDir),0.0),160.0)*0.35;
  // below the horizon the dome is plain haze
  col=mix(horizonCol(rd),col,smoothstep(-0.02,0.01,rd.y));
  gl_FragColor=vec4(col,1.0);
}
`,
};

export const terrainShader = {
  vertexShader: WORLD_VERT,
  fragmentShader: /* glsl */ `
varying vec3 vW;
varying vec3 vN;
${GU}
void main(){
  vec3 N=normalize(vN);
  float slope=1.0-N.y;
  float h=vW.y;
  float n1=texture2D(tNoise,vW.xz*0.0037).r;
  float n2=texture2D(tNoise,vW.xz*0.029+0.31).r;
  float n3=texture2D(tNoise,vW.xz*0.17).r*0.6+texture2D(tNoise,vW.xz*0.83+0.2).r*0.4;
  float rocky=smoothstep(0.16,0.4,slope+(n2-0.5)*0.12);

  vec3 rock=mix(vec3(0.17,0.15,0.14),vec3(0.36,0.31,0.27),n2)*(0.8+0.4*n3);
  // sedimentary banding on cliffs (canyon walls)
  float band=smoothstep(0.25,0.75,sin(h*0.6+n2*2.0)*0.5+0.5)*0.75+0.25*n3;
  rock=mix(rock,mix(vec3(0.42,0.2,0.11),vec3(0.74,0.45,0.27),band)*(0.8+0.4*n3),uStrata);
  vec3 soil=mix(vec3(0.22,0.17,0.11),vec3(0.36,0.28,0.18),n1)*(0.85+0.3*n3);
  vec3 col=mix(soil,rock,rocky);

  // vegetation: meadows first, then everything
  float vg=smoothstep(0.0,0.45,uVeg*1.7-0.3+(n1-0.5)*0.55+(n2-0.5)*0.2)*(1.0-rocky*0.8)*(1.0-0.55*uStrata);
  vec3 grass=mix(vec3(0.035,0.09,0.022),vec3(0.15,0.2,0.055),n2)*(0.6+0.8*n3);
  col=mix(col,grass,vg);

  // desert: dunes with wind ripples
  float ds=smoothstep(0.0,0.45,uDesert*1.6-0.32+(n1-0.5)*0.4);
  float ripple=sin(vW.x*0.55+vW.z*0.2+n2*9.0)*0.5+0.5;
  vec3 sand=mix(vec3(0.66,0.43,0.22),vec3(0.86,0.64,0.36),n1)*(0.9+0.1*ripple);
  col=mix(col,sand,ds*(1.0-rocky*0.45));

  // dried-out sea floor: pale cracked mud wherever the water has retreated
  float basin=smoothstep(0.6,-2.0,h);
  float c1=abs(texture2D(tNoise,vW.xz*0.045+0.7).r-0.5), c2=abs(n3-0.5);
  float crack=smoothstep(0.016,0.0,c1)+0.6*smoothstep(0.02,0.0,c2);
  vec3 mud=vec3(0.50,0.43,0.34)*(0.8+0.35*n2);
  col=mix(col,mud*(1.0-0.65*sat(crack)),basin);
  // wet shoreline
  col*=mix(0.55,1.0,smoothstep(0.0,1.6,h-uWaterY));

  // snow from the peaks downward, glacier at the end
  float sn=smoothstep(-5.0,5.0,h-uSnowY+(n2-0.5)*16.0+(n1-0.5)*10.0)*smoothstep(0.8,0.45,slope);
  col=mix(col,vec3(0.84,0.89,0.96)*(0.9+0.1*n3),sn);

  // lava: scorched ground, glowing banks and fissures
  vec3 emission=vec3(0.0);
  if(uLava>0.01){
    col=mix(col,vec3(0.05,0.04,0.04)*(0.6+0.9*n2),sat(uLava*1.4)*0.9*(1.0-sn*0.5));
    float bank=smoothstep(2.6,0.0,h-uLavaY)*uLavaMix;
    float fiss=smoothstep(0.022,0.0,c1)*smoothstep(0.35,0.9,uLava)*(0.6+0.4*sin(uTime*0.8+n1*20.0));
    emission=vec3(1.0,0.22,0.03)*(bank*1.0+fiss*2.2);
  }

  float luma=dot(col,vec3(0.3,0.55,0.15));
  col=mix(col,vec3(luma)*1.25+0.06,uBleach);

  float ndl=max(dot(N,uSunDir),0.0);
  vec3 light=uSunCol*ndl+uAmb+uMeteorCol*(0.25+0.75*max(dot(N,uMeteorDir),0.0))+vec3(0.75,0.82,1.0)*uFlashL*(0.4+0.6*N.y);
  gl_FragColor=vec4(applyFog(col*light+emission,vW),1.0);
}
`,
};

export const liquidShader = {
  vertexShader: WORLD_VERT,
  fragmentShader: /* glsl */ `
varying vec3 vW;
${GU}
void main(){
  vec3 V=normalize(cameraPosition-vW);
  float d=length(cameraPosition-vW);
  vec2 uv=vW.xz;
  float calm=1.0/(1.0+d*0.006);
  float nx=texture2D(tNoise,uv*vec2(0.009,0.045)+uTime*vec2(0.012,0.007)).r-0.5;
  float nz=texture2D(tNoise,uv*vec2(0.013,0.07)+vec2(0.37,0.11)-uTime*vec2(0.009,0.013)).r-0.5;
  vec3 N=normalize(vec3(nx*0.25*calm,1.0,nz*0.6*calm));
  vec3 R=reflect(-V,N);
  R.y=abs(R.y);
  float fres=0.03+0.97*pow(1.0-max(dot(N,V),0.0),5.0);
  vec3 deep=vec3(0.015,0.07,0.10)*(dot(uAmb,vec3(1.2))+dot(uSunCol,vec3(0.12)));
  vec3 col=mix(deep,skyGradient(R),fres);
  col+=uSunCol*uSunDisc*pow(max(dot(R,uSunDir),0.0),260.0)*2.2;
  col+=vec3(0.9,0.95,1.0)*uMoon*pow(max(dot(R,uMoonDir),0.0),300.0)*1.3;
  col+=uMeteorCol*pow(max(dot(R,uMeteorDir),0.0),220.0)*1.2;
  // frozen sea
  float frozen=smoothstep(0.55,0.8,uIce);
  vec3 iceCol=vec3(0.74,0.84,0.93)*(0.85+0.3*(nx+0.5))*(uSunCol*max(uSunDir.y,0.0)+uAmb*1.4);
  col=mix(col,iceCol+skyGradient(R)*0.12,frozen);
  // lava lake: dark crust plates drifting on a glowing melt
  if(uLavaMix>0.01){
    float p=texture2D(tNoise,uv*0.012+uTime*vec2(0.004,0.002)).r*0.6+texture2D(tNoise,uv*0.05-uTime*vec2(0.003,0.005)).r*0.4;
    float crust=smoothstep(0.42,0.6,p);
    float hot=smoothstep(0.42,0.2,p);
    vec3 melt=mix(vec3(1.0,0.22,0.02),vec3(1.0,0.62,0.16),hot)*(1.5+1.6*hot)*(0.9+0.1*sin(uTime*1.3+p*30.0));
    vec3 lv=mix(melt,vec3(0.05,0.022,0.02)+melt*0.04,crust);
    col=mix(col,lv,uLavaMix);
  }
  gl_FragColor=vec4(applyFog(col,vW),1.0);
}
`,
};

// creatures, city, ruins, volcano: near-black shapes whose bevelled edge catches the light behind them
export const silhouetteShader = {
  vertexShader: WORLD_VERT,
  fragmentShader: /* glsl */ `
varying vec3 vW;
varying vec3 vN;
uniform vec3 uTint;
${GU}
void main(){
  vec3 N=normalize(vN);
  float edge=(1.0-abs(N.z))*smoothstep(-0.1,0.6,N.y);
  vec3 col=uTint*(0.4+dot(uAmb,vec3(1.3)));
  vec3 rim=uSunCol*uSunDisc*(0.2+0.8*max(dot(N,uSunDir),0.0))*0.5+horizonCol(vec3(0.0,0.0,-1.0))*0.3
    +uMeteorCol*(0.3+max(dot(N,uMeteorDir),0.0))*1.8+vec3(0.8,0.85,1.0)*uFlashL;
  col+=rim*edge*0.55;
  col+=uMeteorCol*0.035+vec3(0.5,0.55,0.7)*uFlashL*0.12;
  col+=vec3(1.0,0.25,0.04)*uLava*smoothstep(4.0,0.0,vW.y-uLavaY)*0.5;
  gl_FragColor=vec4(applyFog(col,vW),1.0);
}
`,
};

export const treeShader = {
  vertexShader: /* glsl */ `
attribute float aRnd;
uniform float uVeg,uWaterY,uSnowY,uLava,uTime;
varying vec3 vW;
varying float vY;
varying float vR;
void main(){
  vec3 base=instanceMatrix[3].xyz;
  float vis=step(aRnd,uVeg*1.3-0.12)*step(uWaterY+0.5,base.y)*step(base.y,uSnowY+14.0)*step(uLava,0.75+aRnd*0.2);
  vec3 p=position;
  p.x+=sin(uTime*0.9+aRnd*40.0)*0.035*p.y;
  vec4 wp=modelMatrix*instanceMatrix*vec4(p*vis,1.0);
  vW=wp.xyz; vY=position.y; vR=aRnd;
  gl_Position=projectionMatrix*viewMatrix*wp;
}
`,
  fragmentShader: /* glsl */ `
varying vec3 vW;
varying float vY;
varying float vR;
${GU}
void main(){
  vec3 col=mix(vec3(0.02,0.045,0.018),vec3(0.07,0.13,0.035),sat(vY*0.1)*(0.6+0.8*vR));
  col=mix(col,vec3(0.025,0.018,0.014),sat(uLava*2.0));
  col=mix(col,vec3(0.55,0.62,0.7),sat(uIce*1.4-0.3)*sat(vY*0.12)*0.8);
  vec3 light=uSunCol*(0.08+0.12*sat(vY*0.1))+uAmb*1.1+uMeteorCol*0.5+vec3(0.7,0.8,1.0)*uFlashL;
  gl_FragColor=vec4(applyFog(col*light,vW),1.0);
}
`,
};

// snow, embers and rain: one wrapped point cloud around the camera
export const particleShader = {
  vertexShader: /* glsl */ `
attribute float aRnd;
uniform float uTime,uPSize,uPScale,uPSway;
uniform vec3 uPVel,uPBox;
varying float vR;
void main(){
  vec3 p=position*uPBox+uPVel*uTime*(0.6+0.8*aRnd);
  p.x+=sin(uTime*(0.6+aRnd)+aRnd*30.0)*uPSway;
  p.z+=cos(uTime*(0.5+aRnd*0.7)+aRnd*17.0)*uPSway;
  vec3 w=cameraPosition+mod(p-cameraPosition,uPBox)-0.5*uPBox;
  vec4 mv=viewMatrix*vec4(w,1.0);
  vR=aRnd;
  gl_PointSize=min(uPSize*uPScale/max(-mv.z,1.0),uPSize*0.5);
  gl_Position=projectionMatrix*mv;
}
`,
  fragmentShader: /* glsl */ `
uniform vec3 uPColor;
uniform float uPAlpha,uPStreak,uTime;
varying float vR;
void main(){
  vec2 c=gl_PointCoord-0.5;
  float a=mix(smoothstep(0.5,0.1,length(c)),smoothstep(0.07,0.0,abs(c.x+c.y*0.18))*smoothstep(0.5,0.3,abs(c.y)),uPStreak);
  float fl=0.6+0.4*sin(uTime*(3.0+vR*5.0)+vR*60.0);
  gl_FragColor=vec4(uPColor*mix(1.0,fl,1.0-uPStreak),a*uPAlpha);
}
`,
};

// billboard smoke/fire: uMode 0 = rising column (impact plume, eruption), 1 = fireball dome on the horizon
export const plumeShader = {
  vertexShader: WORLD_VERT,
  fragmentShader: /* glsl */ `
varying vec3 vW;
varying vec2 vUv;
uniform float uGrow,uHeat,uMode,uAlpha;
${GU}
void main(){
  vec2 p=vec2(vUv.x*2.0-1.0,vUv.y);
  float a; vec3 col;
  if(uMode<0.5){
    float n=texture2D(tNoise,vec2(p.x*0.35,p.y*0.55-uTime*0.03)).r;
    float n2=texture2D(tNoise,vec2(p.x*0.9+0.4,p.y*1.3-uTime*0.055)).r;
    float w=mix(0.2,0.8,smoothstep(0.5,1.0,p.y/max(uGrow,0.05)))*(0.75+0.5*n);
    float x=abs(p.x+(n-0.5)*0.12+(n2-0.5)*0.08);
    a=smoothstep(w,w*0.45,x)*smoothstep(uGrow,uGrow-0.16,p.y)*smoothstep(0.0,0.03,p.y);
    a*=0.75+0.35*n2;
    float hot=smoothstep(0.38,0.0,p.y)*uHeat*(0.6+0.8*n2);
    vec3 smoke=mix(vec3(0.05,0.04,0.045),horizonCol(vec3(0.0,0.0,-1.0))*0.55+uAmb*0.4,smoothstep(0.1,0.9,n2)*0.55+p.y*0.2);
    col=smoke+vec3(1.0,0.36,0.07)*hot*2.6+vec3(1.0,0.2,0.04)*uHeat*0.25*smoothstep(0.9,0.0,p.y)*n;
  }else{
    float r=length(vec2(p.x,p.y*1.15));
    float n=texture2D(tNoise,p*0.6+uTime*0.02).r;
    float R=uGrow*(0.9+0.14*n);
    a=smoothstep(R,R*0.72,r)*smoothstep(0.0,0.02,p.y);
    col=mix(vec3(1.0,0.34,0.06)*1.6,vec3(1.0,0.86,0.6)*5.0,smoothstep(R*0.85,0.0,r))*uHeat;
  }
  gl_FragColor=vec4(col,sat(a)*uAlpha);
}
`,
};

export const meteorTailShader = {
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`,
  fragmentShader: /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime,uI;
varying vec2 vUv;
void main(){
  // vUv.x: 1 at the head, 0 at the end of the tail
  float u=clamp(vUv.x,0.0,1.0), v=abs(vUv.y-0.5)*2.0;
  float n=texture2D(tNoise,vec2(u*1.6+uTime*0.9,vUv.y*0.7)).r;
  float w=mix(0.18,1.0,pow(u,0.5))*(0.7+0.6*n);
  float core=smoothstep(w,0.0,v);
  float k=pow(u,2.0);
  vec3 col=mix(vec3(1.0,0.2,0.03),vec3(1.0,0.66,0.3),k);
  col=mix(col,vec3(1.0,0.95,0.85),pow(u,12.0));
  float a=(core*core*(pow(u,1.6)*1.5+0.04)+pow(core,6.0)*pow(u,5.0)*2.0)*smoothstep(0.0,0.1,u);
  gl_FragColor=vec4(col*a*4.0*uI,1.0);
}
`,
};

// volcano bombs: ballistic sparks looping forever
export const bombShader = {
  vertexShader: /* glsl */ `
attribute vec3 aVel;
attribute float aRnd;
uniform float uTime,uPScale;
varying float vLife;
void main(){
  float period=5.0+aRnd*3.0;
  float t=mod(uTime+aRnd*period*7.0,period);
  vec3 p=(modelMatrix*vec4(position,1.0)).xyz+aVel*t+vec3(0.0,-18.0,0.0)*t*t;
  vLife=t/period;
  vec4 mv=viewMatrix*vec4(p,1.0);
  gl_PointSize=(34.0+aRnd*40.0)*uPScale*120.0/max(-mv.z,1.0)*(1.0-vLife*0.6);
  gl_Position=projectionMatrix*mv;
}
`,
  fragmentShader: /* glsl */ `
varying float vLife;
void main(){
  float a=smoothstep(0.5,0.0,length(gl_PointCoord-0.5));
  vec3 col=mix(vec3(1.0,0.75,0.35),vec3(1.0,0.2,0.03),vLife)*(3.5-2.5*vLife);
  gl_FragColor=vec4(col*a,1.0);
}
`,
};
