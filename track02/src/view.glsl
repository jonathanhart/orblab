precision highp float;
// The landscape: log|zeta| over the plane (sigma, t) as a height field, seen from just above the critical line, flying up it.
// Ground colour is the phase of zeta, in hard bands; the zeros are the black pits, ringed white-hot; every prime hit shakes the picture.
uniform sampler2D uZ;
uniform vec2 uRes;
uniform vec4 uA; // time, camera t, fade, time since the last beat (-1: no kick yet)
uniform vec4 uH; // time since the last prime hit, its strength, its number, the section's glitch floor
uniform sampler2D uE,uF; // the equation lines, and the live rho ticker: Canvas2D text, uploaded when they change
uniform vec4 uQ; // time since the equation changed, since the ticker changed
uniform vec4 uJ; // time since the last zero joined, its height above the camera, number of zeros, 0
float hs(float n){return fract(sin(n*127.1)*43758.5);}
vec4 Z(vec2 w){return texture2D(uZ,vec2((w.x+1.5)/3.,(w.y+4.)/28.));}
float H(vec2 w){return clamp(Z(w).x,-3.,3.)*.2;}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  float T=uA.x,g=max(uH.y*exp(-uH.x/.16),uH.w),bk=uA.w<0.?0.:exp(-uA.w/.14);
  float row=floor(uv.y*18.),blk=step(.55,hs(row*3.+uH.z+floor(T*3.)));
  uv.x+=(hs(row+uH.z*7.)-.5)*.4*g*blk;
  float roll=.06*sin(T*.37)+(hs(uH.z)-.5)*.3*g*g,cr=cos(roll),sr=sin(roll);
  uv=vec2(uv.x*cr-uv.y*sr,uv.x*sr+uv.y*cr);
  vec3 ro=vec3(.55*sin(T*.21)+(hs(uH.z+2.)-.5)*.3*g,1.15-.22*bk,-3.2),rd=normalize(vec3(uv,1.15+.5*g*g));
  float cp=cos(.34),sp=sin(.34);rd=vec3(rd.x,rd.y*cp-rd.z*sp,rd.y*sp+rd.z*cp);
  float tt=.2;vec3 p;
  for(int i=0;i<72;i++){p=ro+rd*tt;float d=p.y-H(p.xz);if(d<.003*tt||tt>24.)break;tt+=max(.02,d*.5);}
  vec3 c;
  if(tt>=24.){
    c=vec3(1,.02,.42)*exp(-pow(rd.y*9.+.3,2.))*.7;
  }else{
    float e=.035;vec4 q=Z(p.xz);
    vec3 n=normalize(vec3(H(p.xz-vec2(e,0))-H(p.xz+vec2(e,0)),2.*e,H(p.xz-vec2(0,e))-H(p.xz+vec2(0,e))));
    float l=floor((.2+.9*max(dot(n,normalize(vec3(-.5,.8,-.3))),0.))*4.)/4.;
    float ph=atan(q.w,q.z)/3.14159*3.,dl=.015+.14*g;
    vec3 b=vec3(step(.5,fract(ph+dl)),step(.5,fract(ph)),step(.5,fract(ph-dl)));
    c=mix(vec3(.01,0,.04),mix(vec3(1,.04,.5),C1,step(.5,fract(ph*.5))),b)*l; // magenta and C1 take turns band by band: the phase's winding shows as two hues
    c+=vec3(.9)*(1.-smoothstep(0.,.1,abs(fract(q.x*1.2)-.5)*.2*tt+.0))*step(.5,l)*.0;
    c+=mix(vec3(1),C2,min(1.,g*2.))*(1.-smoothstep(.0,.05+.01*tt,abs(fract(q.x*.8+.5)-.5)))*.35; // contour lines turn C2 on a prime hit
    c*=smoothstep(-2.9,-2.3,q.x);
    c+=(C2+.25)*smoothstep(.2,0.,abs(q.x+2.5))*1.5; // the rings round the zeros
    c+=vec3(1)*smoothstep(.02+.004*tt,0.,abs(p.x))*.9;
    float dz=uJ.y-0.0,f=exp(-uJ.x*4.)*exp(-(p.x*p.x*7.+(p.z-dz)*(p.z-dz)*.9));
    c+=mix(vec3(1),C2,.5)*f*2.;
    c*=exp(-tt*.11)*smoothstep(1.7,1.2,abs(p.x));
  }
  if(uA.w>=0.&&hs(uH.z)>.8&&g>.8&&uH.x<.07)c=1.-c;
  c*=1.-.5*dot(uv,uv)*2.;
  vec2 sc=gl_FragCoord.xy/uRes;
  // the equations: a dark terminal panel over the top of the picture, the text typed on with a block cursor, split in colour and torn in rows on every hit
  vec2 e=vec2((sc.x-.05)/.9,(sc.y-.74)/.225),f=vec2((sc.x-.04)/.5,(sc.y-.03)/.0625);
  c*=1.-.6*step(.72,sc.y)*step(sc.y,.975)*step(.03,sc.x)*step(sc.x,.97);
  c*=1.-.6*step(.02,sc.y)*step(sc.y,.1)*step(.03,sc.x)*step(sc.x,.56);
  float rw=floor(e.y*14.),tr=step(.5,hs(rw+uH.z))*(hs(rw*5.+uH.z)-.5)*.1*g,rv=uQ.x*1.5,dd=.002+.02*g+.05*exp(-uQ.x*4.);
  e.x+=tr;
  vec3 te=vec3(0);
  if(e.x>0.&&e.x<1.&&e.y>0.&&e.y<1.&&e.x<rv){
    te=vec3(texture2D(uE,e+vec2(dd,0)).a,texture2D(uE,e).a,texture2D(uE,e-vec2(dd,0)).a);
    c=mix(c,vec3(1,0,.4)*texture2D(uE,e-vec2(.004,.016)).a,.0)+vec3(1,0,.4)*texture2D(uE,e-vec2(.004,.016)).a*.8*(1.-te.g);
  }
  c+=te+vec3(1,.9,.95)*step(abs(e.x-rv),.006)*step(abs(e.y-.5),.5)*step(rv,1.)*step(0.,e.y)*.0;
  if(f.x>0.&&f.x<1.&&f.y>0.&&f.y<1.){float a=texture2D(uF,f+vec2(.004*exp(-uQ.y*6.),0)).a,b=texture2D(uF,f-vec2(.004*exp(-uQ.y*6.),0)).a;c+=vec3(a,texture2D(uF,f).a,b)*(.6+.4*step(.1,uQ.y));}
  c*=1.-.15*step(1.,mod(gl_FragCoord.y,2.))*step(.72,sc.y);
  c*=1.-.25*g*step(1.,mod(gl_FragCoord.y,3.));
  gl_FragColor=vec4(c*uA.z,1);
}
