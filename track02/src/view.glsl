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
uniform vec3 uD,uW; // the camera's forward and up (a free frame: no horizon)
uniform vec4 uN[8],uTg[2]; // recent zero snaps (height above the camera, age, strength) and the two tags (screen x, y, age, strength)
uniform sampler2D uG,uI; // the tags' text
//S uniform vec4 uB,uB2,uTr; // uB: build-up as |zeta| -> 0 (0..1), the celebration's age (-1 none), the rare zero's age (-1 none); uB2: the nearest zero's and the rare zero's height above the camera; uTr: the rare tag
//S uniform vec4 uSp[12]; // drifting numerals (screen x, y, height, atlas cell + alpha)
//S uniform vec2 uAt; // the atlas: columns, rows
//S uniform sampler2D uZl,uTx,uNm; // the |zeta| readout, the rare tag's text
uniform vec4 uL,uK,uR,uP; // the equation panel and the ticker: left, bottom, width, height (screen units); uR: the panel's crop of its texture (u1, v0, v1); uP: the camera (x, height, -, pitch)
uniform vec4 uY,uX; // the dance: the low zeros' two waves, the groove (0..1 by section), the tubes' spin; the kick's envelope, -, the age of the last cut, the windings' rotation (prime hits)
uniform vec4 uJ; // time since the last zero joined, its height above the camera, number of zeros, 0
float hs(float n){return fract(sin(n*127.1)*43758.5);}
vec4 Z(vec2 w){return texture2D(uZ,(w+14.)/28.);}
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
  float y=clamp(.55+.55*sin(d.x*2.3+sin(d.z*1.9+T*.02)*1.3)*cos(d.y*1.7+d.z*.8+d.x*.6),0.,1.); // (no horizon: bright and dark swirl through every direction alike)
  vec3 hv=.5+.5*cos(6.2832*(uM.y+T*.015+d.x*.12+vec3(0,.33,.67))); // (a deep, near-black indigo space: its colour comes from the nebula and aurora, which cycle through the whole spectrum with the cuts)
  hv=mix(hv,vec3(1,.3+.3*sin(T*.07+d.z),.25+.25*sin(d.x*2.+T*.05)),.6*step(.5,fract(uM.y*2.+d.x*.15))); // (a sunset aurora over half the sky: warm pink to amber)
  vec3 c=mix(vec3(.07,.02,.09),vec3(.01,.01,.04),y)+hv*.04;
  c+=hv.zxy*smoothstep(0.,.7,sin(d.x*5.+sin(d.z*4.+T*.1)*2.)*sin(d.z*3.+T*.05))*.4*y;
  c+=hv.yzx*1.4*exp(-pow((y-.55-.06*sin(d.x*6.+T*.6+uY.x*1.2))*8.,2.))*(.3+.9*p);
  vec3 s3=d*60.,fs=floor(s3);float h=hs(dot(fs,vec3(13.,57.,101.)));
  vec3 q=fs/60.;float sw=.5+.5*sin(dot(q,vec3(3.1,1.7,2.3))*2.+sin(dot(q,vec3(-1.3,2.9,.7))*1.6+T*.31)*1.4-T*1.1+uY.x*1.5), // a rolling surface over the star field: the fades sweep across it in swells, never all at once
    rp=step(0.,uA.w)*exp(-pow((uA.w-sw*.4)*9.,2.)); // each kick runs across that surface as a ring: the stars flare and swell one after another
  float l=length(fract(s3)-.5); // stars by direction: the same size whichever way it faces; dim, a soft gaussian glow round a small core (faded to 0 before the cell edge)
  c+=step(.985,h)*(exp(-l*l*(18.-8.*rp))*smoothstep(.5,.3,l)*.6+exp(-l*l*300.)*.4)*((.1+.9*sw*sw)*(.75+.25*sin(T*7.+h*60.))+1.5*rp)*(.4+.6*y)*.8;
  c=mix(c,c.zyx*vec3(1,.8,1),.35*g)*(1.+.5*g);
  c=mix(c,vec3(.9,.97,1),wh*.65);
  return mix(vec3(dot(c,vec3(.33))),c,sa);
}
// a zero's tag: a small dark glass with the text, split in colour while the snap is fresh
vec3 tg(vec3 c,sampler2D s,vec4 t,vec2 sc){
  vec2 g=(sc-t.xy)/vec2(.2,.03)+.5;float v=step(0.,t.z)*step(t.z,1.7)*(1.-smoothstep(1.1,1.7,t.z));
  if(g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.){float dx=.02*exp(-t.z*6.)+.004;
    c*=1.-.65*v;c+=v*vec3(texture2D(s,g+vec2(dx,0)).a,texture2D(s,g).a,texture2D(s,g-vec2(dx,0)).a);}
  return c;
}
// one sheet of the complex plane, a plane y = h + sl x + st z seen from the camera at ro: the zeta texture read where the ray meets it, drawn as thin lines only
vec3 fxp(vec2 w){ // the zero snaps' shockwave rings (up to 8 recent: pit position, age, strength), and on the site the celebration and the rare zeros' shimmer
  vec3 rg=vec3(0);
  for(int i=0;i<8;i++){vec4 n=uN[i];float dd=length(w-vec2(-uP.x,n.x)),r=n.y*7.,k=n.z*step(0.,n.y);
    rg+=vec3(exp(-pow((dd-r)*3.,2.)),exp(-pow((dd-r*.96)*3.,2.)),exp(-pow((dd-r*.92)*3.,2.)))*k*exp(-n.y*2.2)+k*exp(-n.y*7.-dd*dd*1.5)*1.6;}
  vec3 c=mix(vec3(1),FL,.4)*rg;
//S { float zd=length(w-vec2(-uP.x,uB2.x)),zb=uB.x,zr=mix(1.6,.12,zb),za=uB.y,zk=step(0.,za)*exp(-za*1.5);
//S   c+=zb*(vec3(exp(-pow((zd-zr)*5.,2.)),exp(-pow((zd-zr*1.12)*5.,2.)),exp(-pow((zd-zr*1.24)*5.,2.)))*.9+mix(vec3(1,.85,.4),FL,.5)*exp(-zd*zd*(1.5+16.*zb))*1.8);
//S   c+=vec3(1,.95,.8)*zk*(exp(-zd*zd*.7)*3.+exp(-pow((zd-za*5.)*2.5,2.))*1.5);
//S   float zn=atan(w.y-uB2.x,w.x+uP.x)*3.8197,zh=hs(floor(zn)+7.);
//S   c+=(.5+.5*cos(6.28*(zh+vec3(0,.33,.67))))*step(0.,za)*exp(-pow((zd-za*(1.2+3.*zh))*9.,2.)-pow((fract(zn)-.5)*zd*3.5,2.))*exp(-za*1.1)*2.2;
//S   float yd=length(w-vec2(-uP.x,uB2.y)),ya=uB.z,yk=step(0.,ya)*exp(-ya*.7);
//S   c=mix(c,c.gbr,.25*yk);
//S   c+=(.5+.5*cos(6.28*(yd*.8+ya*.3+vec3(0,.33,.67))))*exp(-pow((yd-.6-ya*.25)*4.,2.))*(.5+.5*sin(yd*30.-ya*8.))*yk*.9; }
  return c;
}
// The math as wires in space, no surface drawn. A ray marches through the volume over (sigma, t, height) and finds where it crosses two invisible surfaces over the same field:
//   A: height = log|zeta| (0.5 per unit; it plunges toward -inf at every zero, so the lines funnel down into it). Wires on it: contours of |zeta| (each at its own height: a terraced stack) and the phase isolines (spokes into every zero).
//   B: height = arg zeta, unwrapped in three turns (a helicoid winding round each zero, 0.3 per radian). Wires on it: the |zeta| contours, which become helices round the zero.
// Each crossing is refined between the two march samples, so the wires stay thin and crisp whatever the step; the step grows with distance (so far wires are soft: depth of field) and light fades into the sky with distance.
// Each zero is also a vertical glowing tube (the phase winding round it) from the bottom of the funnel up. Alone these are all that is drawn: no land.
// the sway of height and the domain warp: the (sigma, t) the field is read at is pushed about by the low zeros' waves, a wave that runs out from the camera at every cut, and a pluck that rings out on every prime hit
// (small near the camera, so the zero you fall into is where it is; the wires converge wherever the warped field has its zeros, and the tubes ride the same warp)
vec2 sw(float y){return (.18+.2*uY.z)*vec2(sin(y*1.6+uA.x*.35+uY.x*1.1),cos(y*1.2-uA.x*.28+uY.y*1.1));}
vec2 dwp(vec2 w){
  float g=uY.z,r2=dot(w,w);
  vec2 d=(.1+.2*g)*vec2(sin(w.y*.55+uY.x*1.7+w.x*.4),cos(w.y*.43+uY.y*1.7-w.x*.5));
  if(uX.z<1.6){float r=sqrt(r2)+1e-3,e=r-uX.z*9.;d+=g*.3*exp(-e*e*.25-uX.z*.4)*sin(r*2.-uX.z*12.)*w/r;} // (the wave through the structure at a cut, only while it lasts)
  return d*min(1.,r2*.3);
}
vec4 qf(vec2 w,out float mr){
//S { vec2 dv=w-vec2(-uP.x,uB2.x);w+=dv*(.55+.6*uB.x)*exp(-dot(dv,dv)*.35); } // the nearest zero is a lens: the line-work behind it bends round it
  float xa=w.x+uP.x;mr=step(xa,0.); // Re(s) = 1/2 is a mirror: zeta(s) <-> zeta(1-s), the far side the reflection a little wrong (its hue turned)
  return Z(vec2(w.x-2.*xa*mr,w.y));
}
vec3 wl(vec4 q,float mr,float tc,vec2 w,float k,vec3 S){
  float ph=atan(q.w,q.z)+mr*2.1,g=uY.z,lw=(.02+.007*tc)*(.7+.5*sin(w.y*.9+ph*2.+tc)+.3*g*uY.x),xa=w.x+uP.x;
  float sa=uM.x<.5?.75+.25*uJ.w:1.;
  vec3 hu=.5+.5*cos(6.2832*(ph/6.2832+vec3(0,.33,.67)+uM.y+tc*.035+w.y*.012+.15*sin(q.x))); // (hue drifts with phase, depth, height up the line and the field's own size: several hues on screen at once)
  float wm=smoothstep(.15,.55,.5+.5*sin(ph*.9+tc*.31+uM.y*6.2832)); // warm light wherever this wins: reds, oranges, golds, corals and warm pinks, about half the wire, against the cool depths
  hu=mix(hu,vec3(1,.22+.55*(.5+.5*sin(ph*1.3+tc*.2)),.08+.5*(.5+.5*sin(ph*2.1+1.+uM.y*5.))),wm*.85);
  hu=pow(hu,vec3(1.5))*1.5; // saturated: mid tones pushed apart, no greys or browns
  if(uM.x>1.5&&uM.x<2.5||uM.z>1.5&&uM.z<2.5)hu=vec3(1,.5+.4*cos(ph+uM.y*6.),.2+.2*sin(ph+uM.y*6.));
  else if(uM.z>.5&&uM.z<1.5)hu=mix(vec3(1,.3,.6),vec3(.2,.9,1),.5+.5*cos(ph+uM.y*6.2832)); // (palette families recombine at every cut: wheel, duotone, thermal, cool)
  else if(uM.z>2.5)hu=mix(vec3(.9,1,.05),vec3(1,.1,.7),.5+.5*cos(ph+uM.y*6.2832))*1.3; // (lime to hot pink)
  hu=mix(vec3(dot(hu,vec3(.33))),hu,sa);
  float cn=1.-smoothstep(0.,lw*1.1,abs(fract(q.x*(k<.5?2.:1.5)+.5)-.5)/(k<.5?2.:1.5));
  vec3 L;
  if(k<.5){float sp=1.-smoothstep(0.,lw*1.4,abs(fract((ph+uX.y)*1.9099+.5)-.5));L=hu*sp*1.1+vec3(.7,.92,1)*cn*.6;}
  else L=hu*cn*1.2*(.3+.7*smoothstep(-.4,-2.4,q.x));
  float xt=xa-(.18*sin(w.y*.4+uA.x*.4)+.1*sin(w.y*1.1+uY.y*2.))*(1.+g*uX.x),ax=exp(-pow(xt*14.,2.));L+=vec3(1,.9,.7)*ax*.35*(k<.5?1.:.3); // the critical line is only a thread that snakes with the groove and the warp
  L*=1.+.3*g*(.5+.5*uY.y)+1.2*g*uH.y*exp(-uH.x*2.5)*(.5+.5*sin(length(w)*3.-uH.x*16.)); // the wires breathe on the low zeros and ring on a hit like a plucked string // the critical line's glow where a wire crosses it
  L=mix(L,S*1.3,1.-exp(-tc*.07)); // depth fog: far wires melt into the sky haze
  return L*exp(-tc*.09)*smoothstep(5.4,3.9,abs(xa))*smoothstep(15.,10.,abs(w.y));
}
vec3 wires(vec3 ro,vec3 rd,vec3 S,out float wd,out vec2 wc){
  float t=.3+.07*hs(dot(gl_FragCoord.xy,vec2(.731,1.337))+fract(uA.x*13.)*91.),tp=t,pp=0.,d0p=0.,d1p=0.,d2p=0.,d3p=0.,dsum=0.;
  vec2 of=vec2(0);float y0=.85*uP.y-.5,g=uY.z,kk=uX.x,sA=.5*(1.+.22*g*uY.x),pb=.3*(1.+.35*g*sin(uA.x*8.04)),phBp=0.;vec3 acc=vec3(0),tube=vec3(0),cord=vec3(0);vec2 wsum=vec2(0);float sn=0.;
  for(int i=0;i<36;i++){
    vec3 p=ro+rd*t;
    if(mod(float(i),2.)<.5){of=sw(p.y)+dwp(p.xz);float wy=p.z+of.y;sn=(.18*sin(wy*.4+uA.x*.4)+.1*sin(wy*1.1+uY.y*2.))*(1.+g*kk);} // (the warp is smooth: worked out on every other step)
    vec2 w=p.xz+of;float mr;vec4 q=qf(w,mr);
    float ph=atan(q.w,q.z)+mr*2.1,dt=.06+.08*t,pr=ph+uX.w;pr-=6.2832*floor((pr+3.1416)/6.2832);
    float d0=p.y-y0-sA*clamp(q.x,-4.5,2.2)+kk*g*.9*smoothstep(-1.5,-4.,q.x),d1=p.y-y0-2.-pb*(pr-6.2832),d2=p.y-y0-2.-pb*pr,d3=p.y-y0-2.-pb*(pr+6.2832);
    if(i>0){
      float s0=step(d0*d0p,0.),ok=step(abs(pr-pp),3.); // (a jump of the phase's branch cut is not a crossing)
      float s1=step(d1*d1p,0.)*ok,s2=step(d2*d2p,0.)*ok,s3=step(d3*d3p,0.)*ok;
      if(s0+s1+s2+s3>0.){
        float f0=d0p/(d0p-d0+1e-6),f1=d1p/(d1p-d1+1e-6),f2=d2p/(d2p-d2+1e-6),f3=d3p/(d3p-d3+1e-6);
        float tc=tp+(t-tp)*(s0>0.?f0:s1>0.?f1:s2>0.?f2:f3);
        vec3 pc=ro+rd*tc;vec2 wq=pc.xz+sw(pc.y)+dwp(pc.xz);float m2;vec4 qc=qf(wq,m2);
        vec3 L=wl(qc,m2,tc,wq,s0>0.?0.:1.,S);
        // (the crossing's own surface decides its wire; if two surfaces cross in one step the nearer sample's wins, the other is a step away and caught on the next)
        float sd=s0>0.?abs(d0-d0p):s1>0.?abs(d1-d1p):s2>0.?abs(d2-d2p):abs(d3-d3p);
        L*=mix(.2,1.,smoothstep(.04,.35,sd/dt)); // (a ray skimming along a surface smears one long streak: those crossings are muted, so no straight shards)
        acc+=L*.55;wsum+=wq*dot(L,vec3(.33));dsum+=dot(L,vec3(.33));
      }
    }
    // the zero's tube: a vertical column wherever the field is nearly 0, striped by the phase winding round it as it climbs
    float zt=smoothstep(-.3,-3.,q.x)*.6*(.65+.35*sin(p.y*1.7+ph))*smoothstep(y0-2.5,y0-1.7,p.y)*smoothstep(y0+4.9*(1.+.25*g*kk),y0+3.9*(1.+.25*g*kk),p.y);
    if(zt>0.){vec3 tl=vec3(1,.72,.28)*zt*dt*.7*(1.+.5*g*kk)*(.55+.45*sin(ph*2.+p.y*(5.+3.*g*kk)-uY.w));tl*=exp(-t*.07);tube+=tl;wsum+=w*dot(tl,vec3(.33));dsum+=dot(tl,vec3(.33));}
    // the cord: the critical line itself glows, a soft gold filament through the volume that snakes with the thread and swells with the groove
    float xs=w.x+uP.x-sn;cord+=exp(-xs*xs*160.-pow(p.y-y0+.3,2.)*4.)*dt*exp(-t*.07)*smoothstep(.6,2.5,t)*(1.+.5*g*kk);
    tp=t;pp=pr;d0p=d0;d1p=d1;d2p=d2;d3p=d3;
    t+=dt;
  }
  wd=dsum;wc=wsum/max(dsum,1e-3);
  vec3 L=1.-exp(-(acc+tube+cord*vec3(1,.85,.6)*2.2)*2.6); // additive light: overlapping hues mix, the soft knee keeps the brights luminous and coloured
  return uM.x>2.5?-L*.9:L; // the climax's negative: the wires are ink on the white sky
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
//S uv=(gl_FragCoord.xy-.5*uRes)/min(uRes.x,uRes.y); // site: a screen-shaped picture, scaled by its short side
  //X float M=uM.x;
  float T=uA.x,g=max(uH.y*exp(-uH.x/.16),uH.w),bk=uA.w<0.?0.:exp(-uA.w/.14);
  // the picture tears only for a moment on a hit (no section floor: that left it chopped into slabs), in thin rows and small shifts
  float gt=uH.y*exp(-uH.x/.08),row=floor(uv.y*60.),blk=step(.7,hs(row*3.+uH.z));
  uv.x+=(hs(row+uH.z*7.)-.5)*.06*gt*blk;
  vec3 fw=uD,up=uW,ro=vec3(0,uP.y,0),rd=normalize(uv.x*cross(up,fw)+uv.y*up+1.15*fw); // any orientation: upside down, sideways
  vec3 c,S=sk(rd,T,g,bk*.7+exp(-uJ.x*3.)*.6,WH,SA);
//S S=mix(S,vec3(1,.9,.6),uB.x*.3);
  // No ground and no surface: only wires in space (see wires above), over the sky.
  S=mix(S,mix(S.gbr,S.brg,fract(uM.y*3.)),.5*min(uM.z,1.)); // each cut recolours the sky too
  S*=1.+.1*uY.z*uX.x; // the haze breathes with the kick
  c=S*(.9+.25*uY.z*uX.x);
  float wd;vec2 wc;
  c+=wires(ro,rd,S,wd,wc);
  c+=fxp(wc)*clamp(wd*1.5,0.,1.)*(uM.x>2.5?-.9:1.);
  if(uM.x<2.5){float l=dot(c,vec3(.3,.59,.11)),mx=max(c.r,max(c.g,c.b)),sat=(mx-min(c.r,min(c.g,c.b)))/(mx+1e-3);c=mix(vec3(l),c,1.+.7*(1.-sat));c=max(c,0.);} // vibrance: the low-saturation mid tones are pushed furthest // the snaps' rings, the celebration and the rare shimmer ride on the wires
  if(uA.w>=0.&&hs(uH.z)>.8&&g>.8&&uH.x<.07)c=1.-c;
  c*=1.-.3*dot(uv,uv);
  vec2 sc=gl_FragCoord.xy/uRes;
//S sc=.5+(gl_FragCoord.xy-.5*uRes)/min(uRes.x,uRes.y); // site: the square's 0..1 sits in the middle, the screen reaches past it
//S for(int i=0;i<12;i++){vec4 s=uSp[i];if(s.z>0.){vec2 d=(sc-s.xy)/vec2(s.z*2.67,s.z)+.5;if(d.x>0.&&d.x<1.&&d.y>0.&&d.y<1.){float cl=floor(s.w),al=s.w-cl;c+=vec3(.75,1,.95)*texture2D(uNm,vec2((mod(cl,uAt.x)+d.x)/uAt.x,1.-(floor(cl/uAt.x)+1.-d.y)/uAt.y)).a*al*1.4;}}}
  // the equations: a dark terminal panel over the top of the picture, the text typed on with a block cursor, split in colour and torn in rows on every hit
  // the equations: a dark glass panel just the size of the text, the text typed on with a block cursor, split in colour and torn in rows on every hit
  // (the splits and tears keep their size in pixels whatever the panel's size: kq turns old panel widths into new ones)
  float kq=.74/uL.z;
  vec2 e=vec2((sc.x-uL.x)/uL.z,(sc.y-uL.y)/uL.w),f=vec2((sc.x-uK.x)/uK.z,(sc.y-uK.y)/uK.w);
  c*=1.-.75*step(uL.x-.004,sc.x)*step(sc.x,uL.x+uL.z+.004)*step((sc.x-uL.x)/uL.z,uQ.x*1.5+.03)*step(uL.y-.004,sc.y)*step(sc.y,uL.y+uL.w+.004);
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
  c=tg(tg(c,uG,uTg[0],sc),uI,uTg[1],sc);
//S c+=vec3(1,.9,.7)*step(0.,uB.y)*exp(-uB.y*6.)*.4;
//S { vec2 q=(sc-vec2(uK.x,uK.y+(uK.y<.5?.085:-.045)))/vec2(.3,.035); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){c*=.3;float a1=texture2D(uZl,q).a;c+=mix(vec3(a1),vec3(1,.9,.5)*a1,uB.x);} }
//S { vec2 g=(sc-uTr.xy)/vec2(.3,.06)+.5;float v=step(0.,uTr.z)*(1.-smoothstep(2.2,3.2,uTr.z));if(g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.){float dx=.02*exp(-uTr.z*5.)+.004;c*=1.-.7*v;c+=v*vec3(texture2D(uTx,g+vec2(dx,0)).a,texture2D(uTx,g).a,texture2D(uTx,g-vec2(dx,0)).a)*vec3(1,.9,1.1);} }
  c*=1.-.25*g*step(1.,mod(gl_FragCoord.y,3.));
  gl_FragColor=vec4(c*uA.z,1);
}
