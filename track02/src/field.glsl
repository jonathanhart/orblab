precision highp float;
// One texel per (sigma, t) sample of the window ahead of the camera: zeta(s) by Euler-Maclaurin (the first N terms, then the tail).
// out: log|zeta|, and the unit phasor of zeta (so it interpolates).
uniform vec3 uC; // t and sigma at the camera, the number of terms N in y
uniform vec2 uS; // the texture size
vec2 cm(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
vec2 ex(float l,vec2 s){float a=s.y*l;a-=6.2831853*floor(a/6.2831853);return exp(-s.x*l)*vec2(cos(a),-sin(a));}
void main(){
  vec2 q=gl_FragCoord.xy/uS;
  vec2 s=vec2(clamp(uC.z-14.+28.*q.x,-4.6,5.6),uC.x-14.+28.*q.y+.0007); // a window centred on the camera, 28 across: sigma held within [-4.6, 5.6] (far out it is fogged away anyway)
  vec2 z=vec2(0);
  for(int n=1;n<1000;n++){if(float(n)>=uC.y)break;z+=ex(log(float(n)),s);}
  float N=uC.y;vec2 ns=ex(log(N),s),d=s-vec2(1,0),p1=s,p2=cm(cm(s,s+vec2(1,0)),s+vec2(2,0)),p3=cm(cm(p2,s+vec2(3,0)),s+vec2(4,0));
  z+=N*cm(ns,vec2(d.x,-d.y))/dot(d,d)+ns*.5+cm(p1,ns)/(12.*N)-cm(p2,ns)/(720.*N*N*N)+cm(p3,ns)/(30240.*N*N*N*N*N);
  float m=length(z);
  gl_FragColor=vec4(log(m+1e-5),z/(m+1e-9),1);
}
