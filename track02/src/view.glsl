precision highp float;
// The landscape: log|zeta| over the plane (sigma, t) as a height field, seen from just above the critical line, flying up it.
// Ground colour is the phase of zeta, in hard bands; the zeros are the black pits, ringed white-hot; every prime hit shakes the picture.
uniform sampler2D uZ;
uniform vec2 uRes;
uniform vec4 uA; // time, camera t, fade, time since the last beat (-1: no kick yet)
uniform vec4 uH; // time since the last prime hit, its strength, its number, the section's glitch floor
uniform sampler2D uE,uF; // the equation lines, and the live rho ticker: Canvas2D text, uploaded when they change
uniform vec4 uQ; // time since the equation changed, since the ticker changed
uniform vec4 uM; // the look now (0 mono-to-hues, 1 phase wheel, 2 thermal, 3 negative), the lean (-1 left .. 1 right)
uniform vec4 uL,uK,uR,uP; // the equation panel and the ticker: left, bottom, width, height (screen units); uR: the panel's crop of its texture (u1, v0, v1); uP: the camera (x, height, -, pitch)
uniform vec4 uJ; // time since the last zero joined, its height above the camera, number of zeros, 0
float hs(float n){return fract(sin(n*127.1)*43758.5);}
vec4 Z(vec2 w){return texture2D(uZ,vec2((w.x+3.)/6.,(w.y+4.)/28.));}
float H(vec2 w){return clamp(Z(w).x,-3.,3.)*.2;}
//E vec3 hv(float h){return clamp(abs(fract(h+vec3(0,.667,.333))*6.-3.)-1.,0.,1.);}
//E // domain colouring: arg zeta is the hue (n > 0 quantises it to n hues), |zeta| the brightness in hard steps, s the saturation, r a hue rotation
//E vec3 mE(float h,float ph,float l,float dl,float s,float n,float r){
//E   float a=ph/6.+.5+r;a=n>0.?floor(a*n)/n:a;
//E   vec3 w=vec3(hv(a-dl).x,hv(a).y,hv(a+dl).z);w=mix(vec3(dot(w,vec3(.33))),pow(w,vec3(.7)),s);
//E   float v=smoothstep(-2.8,.9,h);v=mix(v,floor(v*6.)/6.,.7);
//E   return w*(.25+.9*v)*(.4+.8*l)*1.3;
//E }
//D // the overexposed negative: faces blown white with blue shadows, phase band edges inked black with a magenta rim, the zeros ink-black pits bleeding blue, a cyan glow round them
//D vec3 mD(float h,float ph,float l,float dl,float g,vec2 pp){
//D   vec3 w=min(vec3(1),mix(vec3(.12,.3,.75),vec3(1),smoothstep(.25,.6,l))*(1.5+g));
//D   vec3 e=abs(fract(vec3(ph+dl,ph,ph-dl))-.5)*2.,k=smoothstep(.8,.92,e);
//D   w=w*(1.-k)+vec3(1,0,.8)*smoothstep(.65,.8,e)*(1.-k);
//D   float z=smoothstep(.3,.7,smoothstep(-1.2,-2.4,h)*1.3+.35*sin(pp.x*37.)*sin(pp.y*29.+pp.x*11.)-.2);
//D   return mix(w,vec3(0,.02,.12),z)+vec3(0,.7,1)*smoothstep(-.6,-1.6,h)*(1.-z)*.9;
//D }
//F vec3 ht(float x){return vec3(smoothstep(.1,.5,x),smoothstep(.45,.85,x),smoothstep(0.,.25,x)*(1.-smoothstep(.25,.6,x))+smoothstep(.85,1.,x));}
//F // a heat camera: |zeta| from black through purple, red, orange and yellow to white-hot; the zeros ice-cold cyan; a prime hit pushes everything hotter
//F vec3 mF(float h,float l,float dl,float g){
//F   float x=clamp((h+2.2)/4.4,0.,1.)+.3*g;x=mix(x,floor(x*8.)/8.,.5)*(.7+.5*l);
//F   return mix(vec3(ht(x+dl).x,ht(x).y,ht(x-dl).z),vec3(0,.9,1)*(.4+l),smoothstep(-1.9,-2.5,h))+vec3(g)*.4;
//F }
// The sky: cobalt overhead to a pale glowing cyan-white at the horizon, nebula wisps (three octaves of warped sines), sparse twinkling stars and an
// aurora band that pulses with the kick and the zero joins. A prime hit brightens and shifts its hue; wh blows it toward white; sa desaturates it.
vec3 sk(vec3 d,float T,float g,float p,float wh,float sa){
  float y=clamp(d.y*2.2+.2,0.,1.);
  vec3 c=mix(vec3(.8,.97,1),vec3(.03,.2,1),pow(y,.55));
  vec2 q=d.xy/(d.z+.7)*2.+vec2(T*.02,0);float n=0.,a=.5;
  for(int i=0;i<3;i++){q=vec2(q.x*1.6-q.y*1.2,q.x*1.2+q.y*1.6)+1.3;n+=a*sin(q.x+sin(q.y+T*.1));a*=.5;}
  c+=vec3(.5,.25,1)*smoothstep(0.,.7,n)*.3*y;
  c+=vec3(.2,1,.8)*exp(-pow((y-.55-.06*sin(d.x*6.+T*.6))*8.,2.))*(.2+.5*p);
  vec2 s=floor(d.xy/(d.z+.8)*70.);float h=hs(s.x*13.+s.y*57.);
  c+=step(.985,h)*(.5+.5*sin(T*7.+h*60.))*y*y;
  c=mix(c,c.zyx*vec3(1,.8,1),.35*g)*(1.+.5*g);
  c=mix(c,vec3(.9,.97,1),wh*.65);
  return mix(vec3(dot(c,vec3(.33))),c,sa);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  //X float M=uM.x;
  float T=uA.x,g=max(uH.y*exp(-uH.x/.16),uH.w),bk=uA.w<0.?0.:exp(-uA.w/.14);
  float row=floor(uv.y*18.),blk=step(.55,hs(row*3.+uH.z+floor(T*3.)));
  uv.x+=(hs(row+uH.z*7.)-.5)*.4*g*blk;
  float roll=.05*sin(T*.13+.7)+.02*sin(T*.29),cr=cos(roll),sr=sin(roll);
  uv=vec2(uv.x*cr-uv.y*sr,uv.x*sr+uv.y*cr);
  vec3 ro=vec3(uP.x,uP.y,-3.2),rd=normalize(vec3(uv,1.15));
  float cp=cos(uP.w),sp=sin(uP.w);rd=vec3(rd.x,rd.y*cp-rd.z*sp,rd.y*sp+rd.z*cp);
  float cy=cos(uM.z),sy=sin(uM.z);rd=vec3(rd.x*cy+rd.z*sy,rd.y,rd.z*cy-rd.x*sy);ro=vec3(ro.x-4.*sy,ro.y,.8-4.*cy); // the camera swings round a point up the line, always looking at it: the landscape sweeps across the screen both ways
  float tt=.2;vec3 p;
  for(int i=0;i<72;i++){p=ro+rd*tt;float d=p.y-H(p.xz);if(d<.003*tt||tt>24.)break;tt+=max(.02,d*.5);}
  vec3 c,S=sk(rd,T,g,bk*.7+exp(-uJ.x*3.)*.6,WH,SA);
  if(tt>=24.){
    c=S;
  }else{
    float e=.035;vec4 q=Z(p.xz);
    vec3 n=normalize(vec3(H(p.xz-vec2(e,0))-H(p.xz+vec2(e,0)),2.*e,H(p.xz-vec2(0,e))-H(p.xz+vec2(0,e))));
    float l=floor((.2+.9*max(dot(n,normalize(vec3(-.5,.8,-.3))),0.))*4.)/4.;
    float ph=atan(q.w,q.z)/3.14159*3.,dl=.015+.14*g;
    //P vec3 b=vec3(step(.5,fract(ph+dl)),step(.5,fract(ph)),step(.5,fract(ph-dl)));
    //P c=mix(vec3(.01,0,.04),mix(vec3(1,.04,.5),C1,step(.5,fract(ph*.5))),b)*l; // magenta and C1 take turns band by band: the phase's winding shows as two hues
    //DEFG c=SHADE;
    //G if(uQ.w>0.&&MG)c=mix(c,mD(q.x,ph,l,dl,g,p.xz),uQ.w);
    //P c+=mix(vec3(1),C2,min(1.,g*2.))*(1.-smoothstep(.0,.05+.01*tt,abs(fract(q.x*.8+.5)-.5)))*.35; // contour lines turn C2 on a prime hit
    //P c*=smoothstep(-2.9,-2.3,q.x);
    //P c+=(C2+.25)*smoothstep(.2,0.,abs(q.x+2.5))*1.5; // the rings round the zeros
    //E if(RING)c+=vec3(1)*smoothstep(.2,0.,abs(q.x+2.5))*1.2;
    c+=vec3(1)*smoothstep(.02+.004*tt,0.,abs(p.x))*.9;
    float dz=uJ.y-0.0,f=exp(-uJ.x*4.)*exp(-(p.x*p.x*7.+(p.z-dz)*(p.z-dz)*.9));
    c+=mix(vec3(1),FL,.5)*f*2.;
    c=mix(S,c,exp(-tt*.11)*smoothstep(3.2,2.6,abs(p.x)));
  }
  if(uA.w>=0.&&hs(uH.z)>.8&&g>.8&&uH.x<.07)c=1.-c;
  c*=1.-.3*dot(uv,uv);
  vec2 sc=gl_FragCoord.xy/uRes;
  // the equations: a dark terminal panel over the top of the picture, the text typed on with a block cursor, split in colour and torn in rows on every hit
  // the equations: a dark glass panel just the size of the text, the text typed on with a block cursor, split in colour and torn in rows on every hit
  // (the splits and tears keep their size in pixels whatever the panel's size: kq turns old panel widths into new ones)
  float kq=.74/uL.z;
  vec2 e=vec2((sc.x-uL.x)/uL.z,(sc.y-uL.y)/uL.w),f=vec2((sc.x-uK.x)/uK.z,(sc.y-uK.y)/uK.w);
  c*=1.-.75*step(uL.x-.004,sc.x)*step(sc.x,uL.x+uL.z+.004)*step(uL.y-.004,sc.y)*step(sc.y,uL.y+uL.w+.004);
  c*=1.-.75*step(uK.x-.004,sc.x)*step(sc.x,uK.x+uK.z+.004)*step(uK.y-.004,sc.y)*step(sc.y,uK.y+uK.w+.004);
  float rw=floor(e.y*uL.w*75.),tr=step(.5,hs(rw+uH.z))*(hs(rw*5.+uH.z)-.5)*.1*g*kq,rv=uQ.x*1.5,dd=(.002+.02*g+.05*exp(-uQ.x*4.))*kq;
  e.x+=tr;
  vec3 te=vec3(0);
  if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.&&e.x<rv){
    vec2 u0=vec2(e.x*uR.x,uR.y+e.y*(uR.z-uR.y)),sh=vec2(.003/uL.z*uR.x,.003/uL.w*(uR.z-uR.y)),dx=vec2(dd*uR.x,0);
    te=vec3(texture2D(uE,u0+dx).a,texture2D(uE,u0).a,texture2D(uE,u0-dx).a);
    c+=vec3(1,0,.4)*texture2D(uE,u0-sh).a*.8*(1.-te.g);
  }
  c+=te;
  if(f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.){float a=texture2D(uF,f+vec2(.004*exp(-uQ.y*6.),0)).a,b=texture2D(uF,f-vec2(.004*exp(-uQ.y*6.),0)).a;c+=vec3(a,texture2D(uF,f).a,b)*(.6+.4*step(.1,uQ.y));}
  c*=1.-.15*step(1.,mod(gl_FragCoord.y,2.))*step(uL.y-.004,sc.y)*step(sc.y,uL.y+uL.w+.004)*step(uL.x-.004,sc.x)*step(sc.x,uL.x+uL.z+.004);
  c*=1.-.25*g*step(1.,mod(gl_FragCoord.y,3.));
  gl_FragColor=vec4(c*uA.z,1);
}
