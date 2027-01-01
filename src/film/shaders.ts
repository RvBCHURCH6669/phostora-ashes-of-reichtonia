// What the graphics card runs for a film. Everything is drawn small first, so that the picture keeps its pixels, and then
// blown up with glow, soft edges and colour on top.

/** Light, air and camera, the same for everything that stands in the world. */
const AIR = `
uniform vec3 uEye; uniform float uTime;
uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uEarth;
uniform vec3 uFog; uniform vec3 uFogSun; uniform float uThick; uniform float uLow;
uniform vec4 uLamp[6]; uniform vec3 uLampC[6];
vec3 lamps(vec3 p){ vec3 s=vec3(0.); for(int i=0;i<6;i++){ float r=uLamp[i].w; if(r<=0.) continue; float d=length(uLamp[i].xyz-p)/r; s+=uLampC[i]*max(0.,1.-d)*max(0.,1.-d); } return s; }
vec3 air(vec3 c, vec3 p){ vec3 v=p-uEye; float d=length(v); float f=1.-exp(-pow(d*uThick,1.35)); f*=clamp(exp(-max(0.,p.y)*uLow),.0,1.); float s=pow(max(dot(v/max(d,.001),uSun),0.),3.); return mix(c,mix(uFog,uFogSun,s),f); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`;
const HEAD = '#version 300 es\nprecision highp float;\nprecision highp sampler2DArray;\n';
/** How high the land is, for everything that stands on it. */
const GROUND = `
uniform sampler2D uHigh; uniform vec4 uField; uniform float uHighN;
float high(vec2 p){ if(uHighN<1.) return 0.; vec2 q=clamp((p-uField.xy)/uField.zw,0.,1.)*(uHighN-1.); ivec2 i=ivec2(q); vec2 f=q-vec2(i); ivec2 m=ivec2(int(uHighN)-1); float a=texelFetch(uHigh,i,0).r; float b=texelFetch(uHigh,min(i+ivec2(1,0),m),0).r; float c=texelFetch(uHigh,min(i+ivec2(0,1),m),0).r; float d=texelFetch(uHigh,min(i+ivec2(1,1),m),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
`;

export const SOLID = {
  v: `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aNor; layout(location=3) in vec4 aCol;
uniform mat4 uVP; uniform mat4 uModel; uniform float uClip;
out vec3 vPos; out vec2 vUv; out vec3 vNor; flat out float vLay; out vec4 vCol;
void main(){ vec4 p=uModel*vec4(aPos,1.); vPos=p.xyz; vUv=aUv/256.; vNor=normalize(mat3(uModel)*aNor.xyz); vLay=floor(aNor.w*127.+.5); vCol=aCol; gl_Position=uVP*p; }`,
  f: `${HEAD}${AIR}
in vec3 vPos; in vec2 vUv; in vec3 vNor; flat in float vLay; in vec4 vCol; out vec4 o;
uniform sampler2DArray uSkin; uniform float uCut; uniform float uClip; uniform sampler2D uNoise; uniform float uShade;
void main(){ if(uClip>0.&&vPos.y<-.05) discard;
 vec4 t=texture(uSkin,vec3(vUv,vLay)); float shine=0.;
 if(vLay<uCut){ if(t.a<.5) discard; } else shine=clamp((1.-t.a)*2.,0.,1.)*vCol.a;
 vec3 n=normalize(vNor); float cloud=mix(1.,smoothstep(.38,.62,texture(uNoise,vPos.xz*.0016+uTime*.004).r),uShade);
 vec3 light=mix(uEarth,uSky,n.y*.5+.5)+uSunC*max(dot(n,uSun),0.)*cloud+lamps(vPos);
 vec3 c=t.rgb*vCol.rgb*light+t.rgb*shine*1.5; o=vec4(air(c,vPos),1.); }`,
};

export const LAND = {
  v: `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; uniform mat4 uVP; uniform vec4 uField; out vec3 vPos; out vec3 vNor; out vec2 vUv;
void main(){ vPos=aPos; vNor=aNor; vUv=(aPos.xz-uField.xy)/uField.zw; gl_Position=uVP*vec4(aPos,1.); }`,
  f: `${HEAD}${AIR}
in vec3 vPos; in vec3 vNor; in vec2 vUv; out vec4 o; uniform sampler2D uPaint; uniform sampler2D uNoise; uniform float uClip; uniform float uShade; uniform float uGrain; uniform float uTear; uniform float uRock; uniform vec4 uField;
void main(){ if(uClip>0.&&vPos.y<-.05) discard;
 // The edges of everything that was painted are torn, so that no brush can be seen
 vec2 warp=vec2(texture(uNoise,vPos.xz*.017).r+texture(uNoise,vPos.xz*.061).r*.5,texture(uNoise,vPos.zx*.019+.4).r+texture(uNoise,vPos.zx*.067).r*.5)-.75;
 vec3 c=texture(uPaint,vUv+warp*uTear/uField.zw).rgb; float d=length(vPos-uEye);
 float near=exp(-d*.012); float g=hash(floor(vPos.xz*4.)+floor(vPos.y*3.)); float g2=hash(floor(vPos.xz*1.3)); float n=texture(uNoise,vPos.xz*.011).r; float m=texture(uNoise,vPos.xz*.07).r;
 c*=.72+(.34*g*near+.2*g2*exp(-d*.004))*uGrain+.34*n+.16*m;
 vec3 nn=normalize(vNor); float steep=smoothstep(.16,.5,1.-nn.y);
 // Where it is steep the rock shows its layers and its cracks
 if(steep>0.){ float along=vPos.x*.7+vPos.z; float s=texture(uNoise,vec2(along*.006,vPos.y*.034)).r; float q=texture(uNoise,vec2(along*.045,vPos.y*.011+.3)).r; float l=floor((s*.55+q*.45)*7.)/7.; float crack=smoothstep(.06,.0,abs(q-.5)); c*=mix(1.,(.42+l*1.25)*(1.-crack*.5),steep*uRock); }
 float cloud=mix(1.,smoothstep(.38,.62,texture(uNoise,vPos.xz*.0016+uTime*.004).r),uShade);
 vec3 light=mix(uEarth,uSky,nn.y*.5+.5)+uSunC*max(dot(nn,uSun),0.)*cloud+lamps(vPos);
 o=vec4(air(c*light,vPos),1.); }`,
};

export const WATER = {
  v: `${HEAD}
layout(location=0) in vec2 aAt; uniform mat4 uVP; uniform vec4 uSea; out vec3 vPos;
void main(){ vPos=vec3(uSea.xy+aAt*uSea.zw,0.).xzy; gl_Position=uVP*vec4(vPos,1.); }`,
  f: `${HEAD}${AIR}${GROUND}
in vec3 vPos; out vec4 o; uniform sampler2D uNoise; uniform sampler2D uMirror; uniform vec2 uSize; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uGlass; uniform vec3 uGlint;
void main(){
 vec2 p=floor(vPos.xz*5.)/5.; float d=length(vPos-uEye); float near=exp(-d*.006);
 float a=texture(uNoise,p*.031+vec2(uTime*.012,uTime*.02)).r; float b=texture(uNoise,p*.083-vec2(uTime*.021,uTime*.008)).r; float c=texture(uNoise,p*.21+vec2(-uTime*.03,uTime*.035)).r;
 // Far out one sees only the long waves
 float fa=smoothstep(90.,460.,d); float e1=texture(uNoise,p*.0047+vec2(uTime*.003,uTime*.006)).r; float e2=texture(uNoise,p*.0113-vec2(uTime*.005,0.)).r;
 vec2 w=mix(vec2(a-b,b-c),vec2(e1-e2,e2-a)*.8,fa); vec3 v=normalize(vPos-uEye);
 float fres=pow(1.-max(-v.y,0.),3.); vec2 uv=gl_FragCoord.xy/uSize; vec3 mir=texture(uMirror,clamp(vec2(uv.x+w.x*.05*(.3+near),uv.y+w.y*.07),.002,.998)).rgb;
 float bed=uHighN<1.?-9.:high(vPos.xz); float shore=smoothstep(-2.6,-.1,bed);
 vec3 col=mix(uDeep,uShallow,clamp(shore+(a-.5)*.4,0.,1.))*(uSky+uSunC*.4);
 col=mix(col,mir,clamp(uGlass*(.25+.75*fres),0.,1.));
 float crest=smoothstep(.60,.66,a*.5+c*.5)*(.25+near*.75); col+=(uSky*.35+uSunC*.12)*crest;
 vec3 h=normalize(uSun-v); float sp=pow(max(dot(normalize(vec3(w.x*1.4,1.,w.y*1.4)),h),0.),90.); col+=uGlint*sp*(1.-.55*fa);
 float foam=smoothstep(-.75,-.05,bed+(b-.5)*.7)*step(.42,c+shore*.12)*(1.-smoothstep(.0,.1,bed)); col=mix(col,(uSky+uSunC*.7),foam*.75);
 col+=lamps(vPos)*(.2+crest);
 o=vec4(air(col,vPos),1.); }`,
};

const CROWD_IN = `
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aPos; layout(location=2) in vec4 aUv; layout(location=3) in vec4 aAnim; layout(location=4) in vec4 aMove; layout(location=5) in vec4 aTint; layout(location=6) in vec4 aMore;
uniform mat4 uVP; uniform vec3 uRight; uniform vec3 uUp; uniform float uLean; uniform float uOnLand; uniform float uTime2; uniform vec4 uEdge; uniform vec2 uShift;
// Whoever stands beyond a front line that has gone over them is not there any more
float ragged(float z,float s){ return (sin(z*.16+s)+sin(z*.41+s*3.)*.6+sin(z*.93+s)*.4)*2.6; }
bool gone(vec3 p){ return uEdge.z>0.&&(p.x>uEdge.y+ragged(p.z,1.)||p.x<uEdge.x+ragged(p.z,4.)||p.z>uEdge.w+ragged(p.x,2.)*3.); }
vec3 place(){ vec3 p=aPos.xyz; float v=length(aMove.xy); if(aMove.z>0.&&v>0.) p.xz+=aMove.xy/v*mod(uTime2*v+aAnim.z*37.,aMove.z); else p.xz+=aMove.xy*uTime2; p.xz+=uShift; if(uOnLand>0.) p.y+=high(p.xz); return p; }
vec2 cell(vec2 c){ float n=floor(mod(uTime2*aAnim.y+aAnim.z,max(1.,aAnim.x))); float x=aAnim.w<0.?1.-c.x:c.x; return vec2(aUv.x+(n+x)*aUv.z,aUv.y+(1.-c.y)*aUv.w); }
`;
export const CROWD = {
  v: `${HEAD}${GROUND}${CROWD_IN}
uniform vec3 uSun; uniform vec3 uEye; uniform float uNear; out vec2 vUv; out vec3 vPos; out vec4 vTint; flat out vec4 vCell; flat out vec2 vRim; flat out float vGlow; out float vUpward;
void main(){ vec3 p=place(); if(gone(p)||(uNear>0.&&length(p.xz-uEye.xz)<uNear)){ gl_Position=vec4(2.,2.,2.,1.); return; } vec3 up=normalize(mix(vec3(0.,1.,0.),uUp,clamp(uLean+aMore.y,0.,1.))); vec3 q=p+uRight*(aCorner.x-.5)*abs(aAnim.w)+up*(aCorner.y*aPos.w-aMove.w);
 vUv=cell(aCorner); float n=floor(mod(uTime2*aAnim.y+aAnim.z,max(1.,aAnim.x))); vCell=vec4(aUv.x+n*aUv.z,aUv.y,aUv.x+(n+1.)*aUv.z,aUv.y+aUv.w);
 float sx=dot(uSun,uRight)*(aAnim.w<0.?-1.:1.); vec2 toSun=normalize(vec2(sx,-max(.35,dot(uSun,uUp))+1e-4)); vRim=toSun; vGlow=aMore.x; vPos=q; vTint=aTint; vUpward=aCorner.y; gl_Position=uVP*vec4(q,1.); }`,
  f: `${HEAD}${AIR}
in vec2 vUv; in vec3 vPos; in vec4 vTint; flat in vec4 vCell; flat in vec2 vRim; flat in float vGlow; in float vUpward; out vec4 o;
uniform sampler2D uSheet; uniform sampler2D uShine; uniform vec2 uTexel; uniform float uClip; uniform float uRimK;
void main(){ if(uClip>0.&&vPos.y<-.05) discard;
 vec4 t=texture(uSheet,vUv); if(t.a<.42) discard; if(vTint.a<.99&&hash(gl_FragCoord.xy)>vTint.a) discard;
 vec3 toEye=normalize(vec3(uEye.x-vPos.x,0.,uEye.z-vPos.z)); vec3 s=normalize(vec3(uSun.x,0.0001,uSun.z)); float face=.42+.58*max(0.,dot(toEye,s));
 vec2 e=clamp(vUv+vRim*uTexel*1.6,vCell.xy,vCell.zw); float edge=(1.-step(.42,texture(uSheet,e).a))*exp(-length(vPos-uEye)*.0045);
 vec3 light=mix(uEarth,uSky,.45+.4*vUpward)+uSunC*face*.8+lamps(vPos);
 vec3 c=t.rgb/max(t.a,.01)*vTint.rgb*light+uSunC*edge*uRimK*(1.35-face);
 float g=texture(uShine,vUv).r; c=mix(c,t.rgb*1.7,g)+t.rgb*vGlow;
 o=vec4(air(c,vPos),1.); }`,
};
export const SHADOW = {
  v: `${HEAD}${GROUND}${CROWD_IN}
uniform vec3 uSun; uniform float uLong; out vec2 vUv; out float vK;
void main(){ vec3 p=place(); if(gone(p)){ gl_Position=vec4(2.,2.,2.,1.); return; } vec2 away=-uSun.xz/max(.18,uSun.y)*uLong; float l=length(away); if(l>5.) away*=5./l; vec3 q=p+uRight*(aCorner.x-.5)*abs(aAnim.w); float h=max(0.,aCorner.y*aPos.w-aMove.w); q.xz+=away*h; if(uOnLand>0.) q.y=high(q.xz); else q.y=p.y; q.y+=.06; vUv=cell(aCorner); vK=aTint.a*aMore.z; gl_Position=uVP*vec4(q,1.); }`,
  f: `${HEAD}in vec2 vUv; in float vK; out vec4 o; uniform sampler2D uSheet; uniform float uDark; void main(){ float a=texture(uSheet,vUv).a; if(a<.42) discard; o=vec4(0.,0.,0.,uDark*vK); }`,
};

export const PUFF = {
  v: `${HEAD}${GROUND}
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aFrom; layout(location=2) in vec4 aVel; layout(location=3) in vec4 aWhen; layout(location=4) in vec4 aSize; layout(location=5) in vec4 aUv; layout(location=6) in vec4 aC0; layout(location=7) in vec4 aC1; layout(location=8) in vec4 aMore;
uniform mat4 uVP; uniform vec3 uRight; uniform vec3 uUp; uniform float uTime2; uniform vec3 uWind;
out vec2 vUv; out vec4 vC; out float vAdd; out vec3 vPos; out float vDim;
void main(){ float life=aFrom.w; float raw=(uTime2-aWhen.x)/life; float loop=aWhen.y; float age=loop>0.?fract(raw):raw; if(age<0.||age>1.||uTime2<aMore.z||uTime2>aMore.w){ gl_Position=vec4(2.,2.,2.,1.); return; }
 float s=age*life; float k=aMore.x; float go=k>0.?life*(1.-pow(1.-age,1.+k))/(1.+k):s; vec3 p=aFrom.xyz+aVel.xyz*go+uWind*s*aMore.y; p.y+=.5*aVel.w*s*s; if(aVel.w<0.) p.y=max(p.y,high(p.xz)+.04);
 float size=mix(aSize.x,aSize.y,k>0.?1.-pow(1.-age,1.+k):age); float a=aWhen.z*(age+aWhen.x*3.7); vec2 c=aCorner-.5; if(loop>1.5) c.y+=.42; c=mat2(cos(a),sin(a),-sin(a),cos(a))*c; vec3 q=p+(uRight*c.x*aSize.z+uUp*c.y)*size;
 float n=floor(mod(uTime2*11.+aWhen.x*9.,max(1.,aWhen.w))); vUv=vec2(aUv.x+(n+aCorner.x)*aUv.z,aUv.y+(1.-aCorner.y)*aUv.w);
 vC=mix(aC0,aC1,age); vC.a*=loop>1.5?1.:min(1.,age*7.)*pow(1.-age,.8); vAdd=aSize.w; vPos=q; vDim=1.; gl_Position=uVP*vec4(q,1.); }`,
  f: `${HEAD}${AIR}
in vec2 vUv; in vec4 vC; in float vAdd; in vec3 vPos; in float vDim; out vec4 o; uniform sampler2D uSheet; uniform float uClip;
void main(){ if(uClip>0.&&vPos.y<-.05) discard; vec4 t=texture(uSheet,vUv); float a=t.a*vC.a; if(a<.004) discard; vec3 c=t.rgb/max(t.a,.01)*vC.rgb;
 if(vAdd<.5) c*=mix(uEarth,uSky,.6)+uSunC*.55+lamps(vPos)*.7; vec3 f=air(c,vPos); c=vAdd>.5?mix(c,vec3(0.),clamp(1.-exp(-pow(length(vPos-uEye)*uThick,1.35)),0.,.85)):f; o=vec4(c*a,a*(1.-vAdd)); }`,
};

export const SKY = {
  v: `${HEAD}const vec2 P[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.)); out vec2 vN; void main(){ vN=P[gl_VertexID]; gl_Position=vec4(vN,.99999,1.); }`,
  f: `${HEAD}in vec2 vN; out vec4 o; uniform mat4 uBack; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uRim; uniform vec3 uSun; uniform vec3 uSunC; uniform float uDisc; uniform float uStars; uniform float uCover; uniform vec3 uLit; uniform vec3 uDull; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow; uniform vec3 uTear; uniform float uFlip;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec4 w=uBack*vec4(vN,1.,1.); vec3 d=normalize(w.xyz/w.w); if(uFlip>0.) d.y=-d.y; float h=d.y; vec3 c=mix(uRim,uMid,smoothstep(-.02,.2,h)); c=mix(c,uTop,smoothstep(.12,.8,h));
 float s=max(dot(d,uSun),0.); c+=uSunC*(pow(s,5.)*.16+pow(s,28.)*.3+pow(s,220.)*.6)*uGlow; if(uDisc>0.) c=mix(c,vec3(1.,.96,.84)*1.5,smoothstep(.99925,.9996,s)*uDisc);
 if(uStars>0.&&h>0.){ vec2 q=floor(d.xz/(h+.35)*150.); float r=hash(q); c+=vec3(.8,.86,1.)*step(.9975,r)*uStars*smoothstep(.02,.3,h)*(.6+.4*sin(uTime*2.+r*900.)); }
 if(h>-.01){ vec2 q=d.xz/(h+.14); float n=texture(uNoise,q*.045+uTime*.0011).r*.62+texture(uNoise,q*.13-uTime*.0016).r*.38; vec2 to=uSun.xz*.05; float m=texture(uNoise,(q+to)*.045+uTime*.0011).r*.62+texture(uNoise,(q+to)*.13-uTime*.0016).r*.38;
  float f=smoothstep(uCover,uCover+.16,n); float l=clamp(.5+(n-m)*7.+pow(s,4.)*.5,0.,1.); l=floor(l*5.)/5.; vec3 k=mix(uDull,uLit,l); float edge=smoothstep(uCover+.1,uCover,n)*f; k+=uSunC*edge*pow(s,2.)*.7; c=mix(c,k,f*smoothstep(-.01,.09,h)*.92); }
 c+=uTear*pow(max(0.,1.-abs(d.x+sin(h*9.)*.06)*3.2),6.)*smoothstep(0.,.5,h);
 c+=(hash(gl_FragCoord.xy)-.5)*.018; o=vec4(c,1.); }`,
};

const FULL = `${HEAD}const vec2 P[3]=vec2[3](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.)); out vec2 vUv; void main(){ vUv=P[gl_VertexID]*.5+.5; gl_Position=vec4(P[gl_VertexID],0.,1.); }`;
export const SHRINK = { v: FULL, f: `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; void main(){ vec3 c=vec3(0.); for(int y=0;y<2;y++) for(int x=0;x<2;x++) c+=texture(uTex,vUv+(vec2(x,y)-.5)*uPx*2.).rgb; o=vec4(c*.25,1.); }` };
export const BLUR = { v: FULL, f: `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; void main(){ vec3 c=texture(uTex,vUv).rgb*.227; c+=(texture(uTex,vUv+uPx*1.385).rgb+texture(uTex,vUv-uPx*1.385).rgb)*.316; c+=(texture(uTex,vUv+uPx*3.23).rgb+texture(uTex,vUv-uPx*3.23).rgb)*.0703; o=vec4(c,1.); }` };
/** Light that falls through dust, away from the sun. */
export const RAYS = { v: FULL, f: `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uFrom; uniform float uK; void main(){ vec3 c=vec3(0.); vec2 d=(uFrom-vUv)/18.; vec2 p=vUv; float w=1.; for(int i=0;i<18;i++){ p+=d; vec3 t=texture(uTex,clamp(p,.001,.999)).rgb; c+=max(t-.62,0.)*w; w*=.93; } o=vec4(c*uK/9.,1.); }` };
export const PRINT = {
  v: FULL,
  f: `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform sampler2D uSoft; uniform sampler2D uRay; uniform float uBloom; uniform float uBlur; uniform float uVig; uniform vec3 uTint; uniform vec3 uLift; uniform float uContrast; uniform float uColour; uniform vec3 uFlashC; uniform float uFlash; uniform float uFade; uniform float uTime; uniform vec2 uHeat;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 uv=vUv; if(uHeat.x>0.) uv.x+=sin(uv.y*70.+uTime*9.)*uHeat.x*smoothstep(uHeat.y,0.,uv.y);
 vec3 a=texture(uTex,uv).rgb; vec3 s=texture(uSoft,uv).rgb; vec2 q=(vUv-.5)*vec2(1.05,2.); float r=dot(q,q); float m=smoothstep(.55,1.25,r)*uBlur; vec3 c=mix(a,s,m);
 c+=max(s-.5,0.)*uBloom; c+=texture(uRay,vUv).rgb; c*=uTint; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uColour); c=(c-.5)*uContrast+.5+uLift*(1.-l); c=c/(1.+max(vec3(0.),c-.82)*.55);
 c*=1.-uVig*smoothstep(.35,1.7,r); c=mix(c,uFlashC,uFlash); c*=1.-uFade; c+=(hash(gl_FragCoord.xy+uTime)-.5)*.012; o=vec4(c,1.); }`,
};
