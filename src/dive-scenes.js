// The gallery card and fullscreen viewer share this program. Both sides of a
// transition share the same canvas, time base, and steering coordinates.
export const SCENES = [
  { name: 'Event horizon', slug: 'event-horizon', label: 'Disc tilt', min: 3, max: 72, value: 11, unit: '°' },
  { name: 'Nautilus dream', slug: 'nautilus-dream', label: 'Chambers per turn', min: 6, max: 30, value: 15 },
  { name: 'Prism bloom', slug: 'prism-bloom', label: 'Petals', min: 5, max: 18, value: 9 },
  { name: 'Glass tunnel', slug: 'glass-tunnel', label: 'Sides', min: 3, max: 12, value: 6 },
  { name: 'Aurora tide', slug: 'aurora-tide', label: 'Ripples', min: 3, max: 16, value: 8 },
  { name: 'Electric reef', slug: 'electric-reef', label: 'Branches', min: 3, max: 14, value: 7 },
  { name: 'Liquid silk', slug: 'liquid-silk', label: 'Threads', min: 5, max: 36, value: 18 },
  { name: 'Solar storm', slug: 'solar-storm', label: 'Flares', min: 5, max: 23, value: 13 },
  { name: 'Neon dunes', slug: 'neon-dunes', label: 'Grid density', min: 3, max: 16, value: 9 },
  { name: 'Synapse', slug: 'synapse', label: 'Density', min: 4, max: 16, value: 8 },
];

export const DIVE_SHADER = `
uniform vec2 res,steer;
uniform float t,phase,fromID,toID,amount,newAmount,cover;
#define TAU 6.28318530718
#define PI 3.14159265359
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float bell(float x){return 1./(1.+x*x);}
float arc(float x,float w){return exp2(-abs(x)/w);}
float wave(float x){return .5+.5*cos(x);}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
vec3 iris(float u){
  vec3 c=.5+.5*cos(TAU*(u+vec3(0.,.34,.66)));
  return .014+c*c*vec3(1.2,.88,1.3);
}
vec3 fire=vec3(1.,.38,.068);
vec3 aqua=vec3(.018,.69,1.);
vec3 pink=vec3(1.,.044,.37);
vec3 ice=vec3(.64,.88,1.);
float pulse(float n){return pow(wave(n),7.);}
float glitter(vec2 p,float seed){
  vec2 id=floor(p);vec2 q=fract(p)-.5;
  float rnd=hash(id+seed);
  q+=.58*(vec2(hash(id+14.87),hash(id+47.13))-.5);
  float d=dot(q,q);
  float s=pow(rnd,12.);
  float pin=s*bell(d*1100.);
  float flare=pow(rnd,44.)*(arc(q.x,.012)*arc(q.y,.09)+arc(q.x,.09)*arc(q.y,.012));
  return (.1+.9*wave(4.5*t+TAU*rnd*47.))*(pin+flare);
}
// A log-polar shell. Track the unwrapped chamber angle so each cell
// keeps its own hue and reflections as it travels past the camera.
vec3 shell(vec2 p,float count){
  float r=max(.0005,length(p));
  float a=atan(p.y,p.x);
  float L=log(r);
  float k=1.24+.12*sin(.22*t);
  float z=L-.148*k*t+.08*sin(.65*t)+.055*sin(a*2.-.37*t)*min(r,1.6);
  float theta=a+.082*t+.14*sin(L*2.8-t*.55)+.09*r;
  float band=z/k-theta/TAU+.17;
  float v=fract(band);
  float s=z/k-v;
  float warp=.74*sin(v*PI)-v*.52+.112*sin(TAU*v+.7*t);
  float u=s*count+warp;
  float j=floor(u),f=fract(u);
  float id=j/count, h=hash(vec2(j,29.));
  float edge=min(f,1.-f), rim=min(v,1.-v);
  float px=clamp(.0019/(r+.02)*860./res.y,.0006,.21);
  float ray=sin(v*PI),bow=sin(f*PI);
  float phase0=t*.44+id*4.6;
  float pearly=sin(phase0+f*3.+v*6.);
  float grain=sin(f*12.+v*19.+phase0)*.38+sin(f*23.-v*13.-phase0)*.16;
  float bend=f+.19*sin(v*PI+phase0)*bow+.048*grain;
  float groov=v+.04*bow*sin(f*7.+phase0)+.03*pearly;
  float ridges=sin(bend*77.+groov*24.+2.*pearly);
  float coat=fract(.077*t+.7*id+.14*f+.24*v+.082*grain+.05*pearly);
  vec3 metal=iris(coat), base=iris(coat+.115);
  vec3 hue=iris(.61*id+.046*t+.55);
  float fall=smoothstep(0.,.24,v)*(.15+.85*pow(v,1.9));
  float facing=wave(4.7*bend+4.*groov-2.+.8*sin(phase0));
  float sh=.25+.75*wave(id*TAU+t*.41-1.8);
  vec3 col=vec3(.003,.001,.015);
  col+=mix(base,metal,ray)*(.08+1.7*facing*facing)*(.1+.85*sh)*fall;
  col+=hue*.32*ray*bow*(.28+.72*sh);
  // Translucent nacre with fine, tapered internal ribs.
  float shellLines=.5+.5*ridges;
  float silk=pow(shellLines,5.)*smoothstep(.01,.17,r)*ray*(.2+.9*sh);
  col+=silk*(.045+.25*fall)*mix(metal,hue,.3);
  float caustic=sin(8.*groov-2.5*bend+1.4*grain+phase0*1.7);
  float speckle=noise(vec2(44.*f,34.*v)+j);
  col+=pow(.5+.5*caustic,18.)*sh*ray*(.07+.4*fall)*(.12+metal)*(.42+.58*speckle);
  float shine=bell((bend-.25-.17*cos(phase0+3.*v))/(.018+px));
  col+=shine*ray*sh*(metal+.2)*.78;
  col+=arc(f-.95,.028)*ray*(.15+v)*hue*.65;
  col+=arc(v-.955,.009)*(.27+sh)*base;
  col*=.32+.68*smoothstep(0.,.095,edge);
  float hot=pulse(8.*id-2.*t+7.*v);
  vec3 wire=mix(iris(id*.62+v*.24+t*.045),fire,.35+.32*sin(phase0));
  col+=wire*(.28+hot)*arc(edge,.049);
  col+=(wire+.22)*(.39+1.4*hot)*arc(edge,.0055+px*.65);
  col+=vec3(.33,.72,1.)*.25*arc(f-.028,.003+px*.36)*ray;
  // The seam glows with a moving refracted highlight.
  float sparkle=pulse(theta*4.+.6*t+L*1.3);
  vec3 spine=mix(iris(.09*t+a/TAU+.24),vec3(1.,.47,.12),.38);
  col+=spine*(.55+1.35*sparkle)*arc(rim,.035);
  col+=(spine+.52)*(1.6+sparkle)*arc(rim,.003+px*.42);
  col+=(.19+spine)*arc(v-.98,.002+px*.25)*.62;
  col+=wire*arc(length(vec2(edge,.9*(v-.92))),.022)*4.;
  col+=glitter(vec2(bend*10.,v*24.)+j,5.)*mix(ice,fire,h)*1.95;
  col*=.8+.2*sin(L*4.7-t*1.55);
  col=mix(.12*iris(L*.065-t*.14),col,smoothstep(.006,.085,r));
  return col+vec3(.44,.82,1.)*bell(r*56.)*2.5;
}
// Overlapping vaulted petals, shaded from the centre out.
vec3 bloom(vec2 p,float count){
  float r=max(.0001,length(p)),a=atan(p.y,p.x)+.11*sin(t*.36);
  float L=log(r);
  float scroll=L*1.86-t*.57-.08*sin(t);
  float depth=floor(scroll);
  vec3 col=vec3(.008,.002,.024);
  float aa=clamp(2.1/(res.y*r+.1),.0008,.06);
  float bloomPhase=.5+.5*sin(.48*t);
  float off=.22*sin(.36*t+1.4*L);
  for(int i=0;i<4;i++){
    float k=depth-1.+float(i);
    float cell=scroll-k;
    float z=(cell+2.)/3.;
    float petal=(a+off)*count/TAU+.5*k+.16*sin(k*1.7+.64*t);
    float x=abs(fract(petal+.5)-.5)*2.;
    float width=.82+.28*bloomPhase;
    float w=x/width;
    float y=z+.25*w*w+.16*w+.036*sin(w*TAU*1.5-.9*t)*w;
    if(y>=1. || z<0.)continue;
    float e=1.-y;
    float u=1.55*z-.18*w*w+.075*cos(w*6.-t*.64);
    float rib=sin(30.*u+6.*w+t*.6);
    float arc1=abs(sin(PI*(w*.94+z*.38+.08*sin(9.*z-t*.48))));
    float arch=abs(sin(y*8.6+.22*cos(w*TAU*1.5)));
    float shape=sin(PI*sat(y))*sin(PI*sat(z));
    float stripe=pulse(w*19.-4.*rib+cos(y*7.-t));
    float h=.022*t+k*.103+.052*sin(t*.32+3.*w);
    vec3 pet=iris(h+.09*z+.13*w+.055*rib);
    vec3 shellColor=mix(iris(h+.15),iris(h-.08),w);
    vec3 tip=mix(vec3(1.,.58,.17),ice,wave(2.4*k+t*.71));
    vec3 c=vec3(.003,.001,.022);
    c+=pet*shape*(.055+.45*wave(12.*z-4.*w+t*.62)+.24*stripe);
    c+=pet*pow(wave(20.*u+3.*w),4.)*.36;
    c+=(shellColor+.014)*(.28+.8*stripe)*arc(arch,.15)*shape;
    c+=(pet+.04)*arc(arc1,.093)*.86;
    c+=mix(tip,shellColor,.65)*arc(w,.036)*(.45+.55*z);
    float inner=abs(e-.042-.016*cos(w*21.+t));
    c+=tip*arc(inner,.002+aa*.4)*.65;
    c+=pet*arc(e,.085)*2.;
    c+=shellColor*arc(e,.018)*1.7;
    c+=(tip+.25)*arc(e,.0031+aa*.65)*2.;
    float jewel=length(vec2(w*.48,(z-.84)*1.28));
    c+=tip*(arc(jewel,.03)*3.2+arc(jewel-.06,.004+aa*.3));
    c+=(tip+.25)*arc(jewel,.008)*4.;
    float dots=length(vec2((fract(w*9.)-.5)*.055,e-.08));
    c+=tip*arc(dots,.006)*1.6;
    float alpha=smoothstep(.05,.56,z)*(.67+.33*z);
    col=mix(col,c,alpha*smoothstep(0.,.002+aa,e));
  }
  return col*smoothstep(.005,.08,r)+pink*.44*arc(r,.06)+fire*4.*bell(80.*r);
}
float fb(vec2 p){
  float n=0.,w=.52;
  for(int i=0;i<5;i++){n+=noise(p)*w;p=mat2(1.63,1.28,-1.28,1.63)*p+13.8;w*=.51;}
  return n;
}
// Geometric units: the Schwarzschild radius and speed of light are 1.
// A light ray stays in a plane. Integrate (u, du/dphi) with u=1/r, using
// the null geodesic equation u'' = 1.5*u*u - u. The camera is at infinity.
vec2 orbitSlope(vec2 ray){
  return vec2(ray.y,ray.x*(1.5*ray.x-1.));
}
vec2 bendRay(vec2 ray,float h){
  vec2 a=orbitSlope(ray);
  vec2 b=orbitSlope(ray+.5*h*a);
  vec2 c=orbitSlope(ray+.5*h*b);
  vec2 d=orbitSlope(ray+h*c);
  return ray+(h/6.)*(a+2.*(b+c)+d);
}

// The two interleaved noise fields have finite lifetimes. This preserves
// differential rotation without winding up the texture forever.
float eddies(float r,float a,float speed,float age){
  vec2 orbit=vec2(cos(a-speed*age),sin(a-speed*age));
  vec2 flow=orbit*vec2(2.4,1.7)+vec2(log(r)*4.,r*1.6);
  float cloud=noise(flow)+.45*noise(flow*2.1);
  float streak=noise(vec2(r*13.+.85*cloud,orbit.y*2.)+orbit*.7);
  return .6*cloud+.55*streak;
}

// Composite a thin disc, from the farthest visible image to the nearest.
// Angular velocity follows circular orbits. The redshift factor includes
// both gravity and motion along the line of sight.
vec3 gas(vec3 behind,float u,float angle,float angularMomentum,float footprint){
  if(u<=1./16. || u>=1./3.)return behind;
  float r=1./u;
  float omega=sqrt(.5*u*u*u);
  float shift=sqrt(1.-1.5*u)/(1.-angularMomentum*omega);
  float age=mod(t,7.);
  float age2=mod(t+3.5,7.);
  float v=omega*8.;
  float swirl=angle+log(r)*1.6;
  float f=mix(eddies(r,swirl,v,age),eddies(r,swirl,v,age2),wave(age*TAU/7.));
  // Fade filaments as their projected spacing falls below two pixels.
  float detail=1.-smoothstep(.018,.084,footprint);
  float broad=1.-smoothstep(.08,.29,footprint);
  float band=wave(34.*r+5.*f+1.6*sin(3.*swirl-t*.82));
  float strands=wave(89.*log(r)+4.8*f+.75*cos(swirl*6.-t*2.));
  float fold=wave(8.1*r+2.*f+.65*sin(swirl*4.-t*.66));
  float textureDetail=1.+detail*((.34+f*f)*(.57+.55*strands+.48*band)-1.);
  textureDetail*=1.+broad*(.43*(fold-.5)+.5*(f-.65));
  float edge=smoothstep(3.,3.48,r)*(1.-smoothstep(10.,16.,r));
  float heat=pow(3.8/r,2.15);
  float beam=shift*shift*shift;
  vec3 tint=mix(vec3(1.,.6,.23),vec3(1.,.16,.025),smoothstep(3.55,6.6,r));
  tint=mix(tint,vec3(1.2,.021,.52),smoothstep(5.7,9.6,r));
  tint=mix(tint,vec3(.26,.052,1.45),smoothstep(8.,14.,r));
  tint+=vec3(.18,.36,.53)*smoothstep(.94,1.42,shift)*smoothstep(.14,.29,u);
  vec3 emitted=tint*heat*(.45+2.65*beam)*textureDetail;
  return mix(behind,emitted,edge);
}

vec3 horizon(vec2 p,float tilt){
  p=rot(.13+.035*sin(.14*t)+steer.x*.19)*p;
  float radius=.41+.012*sin(t*.23);
  float impact=max(length(p)/radius,.0001);
  const float critical=2.59807621; // 3 sqrt(3) / 2
  float b=impact*critical;
  vec2 d=p/(radius*impact);
  float inc=clamp(radians(tilt)+steer.y*.18,.045,1.38);
  float s=sin(inc), c=cos(inc);
  float first=atan(s,-d.y*c);
  float azimuth=atan(d.y,d.x*s);
  float momentum=-b*d.x*c;
  vec2 ray=vec2(0.,1./b);
  vec3 hit=vec3(0.);
  float angle=0.,crossing=first,escape=0.;
  // Land exactly on each crossing of the disc plane, including the images
  // formed when a photon wraps around the hole. Stop on capture or escape.
  for(int i=0;i<42;i++){
    float h=min(.24,crossing-angle);
    vec2 nextRay=bendRay(ray,h);
    if(nextRay.x>=1.)break;
    if(nextRay.x<=0.){
      escape=angle+h*ray.x/(ray.x-nextRay.x);
      break;
    }
    ray=nextRay;
    angle+=h;
    if(angle>=crossing-.00001){
      if(crossing<first+1.)hit.x=ray.x;
      else if(crossing<first+4.)hit.y=ray.x;
      else {hit.z=ray.x;break;}
      crossing+=PI;
    }
  }
  vec3 col=vec3(0.);
  if(escape>0.){
    // Project the asymptotic ray direction onto the sky. Stars and clouds
    // are deflected together, including the secondary image near the rim.
    vec2 sky=rot(.009*t)*d*sin(escape)/max(.11,1.-cos(escape));
    float neb=fb(sky*4.+vec2(1.5,6.2));
    col=mix(vec3(.014,.062,.21),vec3(.24,.021,.42),neb)*pow(neb,3.8);
    float stars=glitter(sky*24.,2.3)+.68*glitter(66.*sky,13.);
    col+=ice*(.72+stars)*stars*smoothstep(1.,1.19,impact);
  }
  // A narrow glow stands in for unresolved higher-order images. The near
  // side of the disc masks this glow and all the lensed images behind it.
  float px=2./(radius*min(res.x,res.y));
  float rim=impact-1.;
  float beam=1.-.52*d.x*c;
  col+=vec3(1.,.32,.076)*beam*(.22*arc(rim,.048)+1.5*arc(rim,.002+.44*px));
  // Convert the change in inverse radius across a pixel into disc units.
  #ifdef HAS_DERIVATIVES
    vec3 span=fwidth(hit)/max(hit*hit,vec3(.0001));
  #else
    vec3 span=critical*px*vec3(1.+max(-d.y,0.)/s,5.,30.);
  #endif
  col=gas(col,hit.z,azimuth,momentum,span.z);
  col=gas(col,hit.y,azimuth+PI,momentum,span.y);
  col=gas(col,hit.x,azimuth,momentum,span.x);
  return col;
}

// A polygonal light well seen in perspective. Every ring recedes by an
// equal ratio, so the near one can pass the camera without a cut.
vec3 tunnel(vec2 p,float sides){
  float r=max(length(p),.001);
  float a=atan(p.y,p.x);
  float z=log(r)-.59*t;
  float lane=TAU/sides;
  vec3 col=vec3(.003,.006,.035);
  for(int i=0;i<3;i++){
    float k=floor(z/.45)+float(i)-1.;
    float angle=a+.24*t+k*.14+.21*sin(.6*t+.45*k);
    float h=mod(angle+lane*.5,lane)-lane*.5;
    float delta=z-k*.45+log(cos(h));
    float x=tan(h)/tan(lane*.5);
    float y=delta/.45;
    vec3 hue=iris(.58+.048*k+.015*t+.12*cos(angle*2.));
    float side=abs(x);
    float beams=pulse(7.*angle-t*2.+k*.6);
    float aa=.0015/(r+.015);
    if(y>0. && y<=1.){
      float v=abs(2.*fract(x*2.)-1.);
      float facet=abs(v-abs(2.*y-1.));
      float g=wave(x*7.+h*3.+k+t*.6);
      col+=hue*(.05+.33*g*g+.36*arc(facet,.023))*(1.-y*.62);
      col+=iris(.91+k*.11)*arc(1.-side,.04)*.54;
      col+=hue*arc(y-.18,.016)*.86;
      col+=mix(ice,hue,.6)*arc(side-.8,.007+aa)*(.25+.7*beams);
      col+=glitter(vec2(x*16.,y*8.)+k,1.)*ice;
    }
    col+=hue*(.8+beams*2.)*arc(delta,.033);
    col+=(hue+.48)*arc(delta,.0027+aa)*1.4;
    col+=mix(pink,aqua,wave(.37*k+t*.32))*arc(delta+.032,.004+aa);
    col+=ice*bell((1.-side)*18.)*arc(delta,.018)*3.;
  }
  return mix(vec3(.018,.036,.12),col,smoothstep(.006,.21,r))+ice*arc(r,.022);
}

// Curtains of polar light, reflected in a rippling lake.
vec3 auroraSky(vec2 p,float waves){
  float y=max(p.y,.0);
  vec3 blue=vec3(.02,.065,.26);
  vec3 col=mix(vec3(.14,.042,.29),blue*.17,smoothstep(.0,.85,y));
  float field=fb(p*2.+vec2(.06*t,4.));
  col+=field*field*vec3(.093,.041,.21);
  col+=ice*(glitter(p*19.,.4)+glitter(p*42.,2.1))*(.3+field);
  vec2 moon=p-vec2(.39+.12*sin(t*.19),.50);
  float d=length(moon);
  float crescent=smoothstep(.166,.17,length(moon-vec2(.053,.044)));
  col=mix(col,vec3(.013,.014,.075)+ice*crescent,1.-smoothstep(.16,.165,d));
  col+=ice*(.20*crescent+.018)*arc(d-.164,.069);
  for(int i=0;i<5;i++){
    float k=float(i),x=(p.x+.095*sin(k+t*.31))*(1.+y*.37)+.11*k;
    float v=y-(.32+.13*k+.14*sin(waves*x*.42+.28*t+k)
                   +.067*sin(7.*x+.5*t)+.025*sin(18.*x-t*.41));
    float stripe=noise(vec2(x*110.+.9*t,k*45.));
    float curtains=.2+.8*sq(noise(vec2(x*9.+t*.58,k+.21*t)));
    vec3 hue=mix(vec3(.025,.97,.54),vec3(.016,.29,1.),wave(x*3.+t*.51+k*.38));
    hue=mix(hue,vec3(.69,.022,.88),smoothstep(.0,.29,v));
    col+=hue*curtains*(.32+stripe)*arc(v,v<0.?.019:.15);
    col+=ice*arc(v,.004)*curtains*.28;
  }
  float ridge=.056+.2*fb(vec2(4.*p.x,1.));
  col=mix(col,vec3(.006,.003,.028),1.-smoothstep(ridge,ridge+.006,y));
  return col+blue*arc(y,.028);
}
vec3 aurora(vec2 p,float waves){
  p.y+=.25;
  if(p.y>=0.)return auroraSky(p,waves);
  float ripple=noise(vec2(p.x*6.,95.*log(.05-p.y)+t*3.));
  float fine=noise(vec2(p.x*17.,p.y*262.-t*1.6));
  vec2 w=vec2(p.x,-p.y*.91)+(ripple+fine-1.)*vec2(.06,.21)*(.23-p.y);
  return auroraSky(w,waves)*(.38+.51*fine)*(.75+.23*p.y)+vec3(.004,.025,.075);
}

// Repeated circle inversions turn one luminous polyp into a branching reef.
vec3 reef(vec2 p,float branches){
  float r=max(length(p),.001);
  float a=atan(p.y,p.x)+.10*t+.28*sin(2.9*r-.51*t);
  float u=abs(mod(a+PI/branches,TAU/branches)-PI/branches);
  vec2 q=r*vec2(cos(u),sin(u))*(1.04+.24*sin(t*.49));
  vec3 col=vec3(.007,.002,.022);
  float scale=1.;
  for(int i=0;i<9;i++){
    float k=float(i);
    q=abs(q)-vec2(.72+.055*sin(.47*t),.29);
    float f=.63/max(dot(q,q),.072);
    q=rot(.71+.24*cos(t*.27))*q*f;
    scale*=f;
    float dc=abs(length(q)-.59);
    vec3 hue=iris(.58+.076*k+.11*r+.055*t);
    // Fade details finer than a pixel to avoid glittering as the reef turns.
    float footprint=scale*2./min(res.x,res.y);
    float att=1./(1.+sq(footprint*13.));
    col+=hue*(arc(dc,.091)*.37+.06*arc(q.y,.42))*att;
    col+=mix(ice,hue,.8)*arc(dc,.011+footprint*.38)*att;
    col+=vec3(1.,.53,.18)*arc(length(q-vec2(.55,.2)),.051)*att*2.;
  }
  return col*(.7+.38*wave(t*1.3-8.*r))+.12*iris(.17*t+.12*r)*arc(r,.27);
}

// Translucent ribbons with interference between neighbouring threads.
vec3 silk(vec2 p,float folds){
  p=rot(.24*sin(.23*t)+.48*smoothstep(1.,2.,res.y/res.x))*p;
  vec3 col=vec3(.004,.002,.017)+ice*.28*glitter(p*15.,1.);
  for(int i=0;i<7;i++){
    float k=float(i);
    float x=p.x+.28*sin(t*.34+k*.49);
    float path=.51*sin(x*1.67+k*.64+t*.6)+.22*sin(x*.8+k+t*.27);
    float stretch=.29+.23*sin(x*2.9-k*.81+t*.75);
    float y=(p.y-path)/stretch;
    if(abs(y)>1.55)continue;
    float v=abs(y);
    float twist=y+.083*sin(6.*x+k+t*.77+3.*y);
    float row=abs(fract(twist*folds)-.5);
    float aa=folds/(res.y*stretch);
    float thread=arc(row,.034+aa);
    float flow=wave(3.3*x-1.4*t+1.6*y+.32*k);
    vec3 color=iris(.48+k*.095+.16*y+.07*x+.036*t);
    vec3 edge=iris(.55+k*.072+.12*y+.04*t);
    float bright=.055+sq(flow);
    float fade=1.-smoothstep(.87,1.,v);
    col*=1.-.43*fade;
    col+=color*fade*(.22+1.7*thread)*bright;
    col+=edge*(.28+bright)*arc(v-1.,.046);
    col+=(edge+.15)*arc(v-1.,.005+aa*.04)*.81;
    col+=ice*arc(y-.74,.021)*pow(flow,12.)*.48;
  }
  return col;
}

// Spherical projection of a flowing plasma field with a turbulent corona.
vec3 solar(vec2 p,float flares){
  float r=length(p);
  float a=atan(p.y,p.x);
  vec2 d=p/max(.0001,r);
  float R=.61+.023*sin(.84*t);
  vec3 col=vec3(.012,.002,.027)+glitter(p*22.,3.)*ice;
  vec2 radial=rot(.13*t)*d;
  float path=fb(radial*3.+vec2(2.2*r-t*.31,3.));
  float plume=fb(radial*flares+vec2(.35*t+4.*path,2.8*r-t));
  float y=abs(r-R);
  float jet=pow(.24+plume,4.)*arc(y,.085+.15*sq(path));
  vec3 hue=mix(vec3(1.,.034,.008),pink,wave(a*3.-t*.48+plume));
  col+=hue*(.7*arc(y,.135)+jet*3.6);
  col+=fire*arc(y,.035)*2.2;
  col+=fire*glitter(vec2(a*21.,r*16.-3.*t),3.)*arc(y,.44)*5.;
  if(r<R){
    float z=sqrt(max(0.,1.-sq(r/R)));
    vec2 uv=p/(.37+.63*z);
    uv=rot(.18*t+1.4*z)*uv;
    vec2 wind=vec2(fb(uv*3.1+vec2(t*.19,2.)),fb(uv*4.2-vec2(1.,t*.25)));
    float n=fb(uv*flares*.59+wind*3.);
    float cells=fb(uv*17.+wind*8.+n*2.1);
    float flame=pulse(19.*n+cells*8.+t*.38);
    float light=pow(cells+.15,3.)*(.34+1.4*n);
    col=vec3(.033,.002,.042)+hue*light*1.9+fire*(flame*.78+light*light*5.);
    col+=vec3(1.,.82,.41)*(arc(y,.024)*1.7+pow(cells,12.)*8.);
    col+=hue*arc(y,.09);
  }
  return col+vec3(1.,.75,.43)*arc(y,.006)*3.;
}

// Perspective grid projected from the camera onto rolling terrain.
vec3 dunes(vec2 p,float ridges){
  p=rot(.095*sin(.55*t))*p;
  float y=p.y+.07;
  vec3 col=mix(vec3(.23,.023,.25),vec3(.008,.003,.042),smoothstep(.0,.88,abs(y)));
  if(y>0.){
    float moon=length(vec2(p.x,y-.19));
    float bands=smoothstep(.13,.17,fract(y*17.+t*.28)+smoothstep(.18,.51,y));
    col+=glitter(p*17.,2.)*ice;
    col+=pink*arc(moon-.36,.077)*.47;
    col=mix(col,mix(pink,vec3(1.,.74,.062),smoothstep(.04,.57,y))*1.9,(1.-smoothstep(.36,.363,moon))*bands);
  }
  // Trace height strips from the back to the front. Perspective makes the
  // nearest visible strip replace the lower half of more distant ridges.
  float previous=0.;
  for(int i=0;i<36;i++){
    float z=max(.015,(36.-float(i)-fract(t*2.4))*.5);
    float x=p.x*z;
    float offset=z+t*1.2;
    float path=x+1.8*sin(offset*.31);
    float ht=sin(path*.73+offset*.82)+.53*cos(1.52*path-offset*.42+t*.4);
    float hill=smoothstep(1.,6.,abs(path))*(1.18+ht*.59);
    float line=(hill-.99+.076*ht)/z;
    float w=abs(y-line);
    float row=1.-smoothstep(15.,18.,z);
    vec3 neon=iris(.52+.29*wave(offset*.23-t*.45)+.055*path);
    if(y<previous && previous>line){
      // Project each vertical line between the same vertices on adjacent ridges.
      float between=sat((y-line)/(previous-line));
      float tile=abs(fract(p.x*(z+.5*between)*ridges*.08)-.5);
      col=mix(col,vec3(.011,.003,.056)+neon*(.043+.7*arc(tile,.016)),row);
    }
    col+=neon*(arc(w,.0025)+.33*arc(w,.018))*row;
    previous=line;
  }
  return col;
}

// A drifting three-dimensional stack of luminous networks. Seeds from
// neighbouring cells orbit each other and light up as their paths meet.
vec2 nodeAt(vec2 id,float k){
  float a=hash(id+k)*TAU;
  return .36*vec2(sin(t*.63+a),cos(.41*t+a*2.3));
}
vec3 filament(vec2 f,vec2 a,vec2 b,vec3 hue,float depth){
  vec2 delta=b-a;
  float l=sat(dot(f-a,delta)/max(.0001,dot(delta,delta)));
  float line=length(f-a-delta*l);
  float energy=1.-smoothstep(.75,1.36,length(delta));
  float flash=pulse(7.*abs(l-.5)-t*2.+depth*TAU);
  return energy*(hue*(arc(line,.006)*.64+arc(line,.048)*.059)
                 +mix(pink,ice,depth)*arc(line,.012)*flash);
}
vec3 synapse(vec2 p,float density){
  vec3 col=vec3(.007,.001,.025);
  for(int layer=0;layer<4;layer++){
    float row=t*.4+float(layer);
    float depth=fract(row*.25);
    float k=float(layer)-floor(row*.25)*4.;
    float fade=smoothstep(0.,.24,depth)*(1.-smoothstep(.69,1.,depth));
    vec2 grid=rot(.34*k+t*.083)*p*density*exp(-2.44*depth)+vec2(11.,7.)*k;
    vec2 id=floor(grid+.5),f=grid-id;
    vec2 centre=nodeAt(id,k);
    vec3 hue=iris(.57+.073*k+.032*t+.06*p.y);
    vec3 c=vec3(0.);
    vec2 nodes[9];
    for(int i=0;i<9;i++){
      vec2 offset=vec2(mod(float(i),3.),floor(float(i)/3.))-1.;
      vec2 a=nodeAt(id+offset,k)+offset;
      float dist=length(f-a);
      float pulseLight=pulse(hash(id+offset)*TAU+2.*t+depth*4.);
      c+=(hue+.13)*(arc(dist,.036)+.17*arc(dist,.17))*(.53+pulseLight*2.);
      c+=ice*arc(dist,.009)*3.;
      nodes[i]=a;
      if(i!=4)c+=filament(f,centre,a,hue,depth);
    }
    // Diagonals cross the cells to either side of their endpoints.
    c+=filament(f,nodes[1],nodes[3],hue,depth);
    c+=filament(f,nodes[1],nodes[5],hue,depth);
    c+=filament(f,nodes[7],nodes[3],hue,depth);
    c+=filament(f,nodes[7],nodes[5],hue,depth);
    col+=c*fade;
  }
  return col;
}

vec3 render(float id,vec2 p,float value){
  if(id<0.5) return horizon(p,value);
  if(id<1.5) return shell(p,value);
  if(id<2.5) return bloom(p,value);
  if(id<3.5) return tunnel(p,value);
  if(id<4.5) return aurora(p,value);
  if(id<5.5) return reef(p,value);
  if(id<6.5) return silk(p,value);
  if(id<7.5) return solar(p,value);
  if(id<8.5) return dunes(p,value);
  return synapse(p,value);
}
void main(){
 vec2 uv=(2.*gl_FragCoord.xy-res)/min(res.x,res.y);
 vec2 mid=vec2(.065*sin(t*.23),.04*cos(.32*t));
 mid+=.27*steer;
 if(res.y>res.x*1.08)mid.y+=.14;
 vec2 p=uv-mid;
 if(cover>.5){
   p=uv-vec2(res.x/res.y>2. ? .39*res.x/res.y : .18,.09);
 }
 float r=length(p);
 float s=phase;
 vec3 col;
 float id=fromID, value=amount;
 if(s>.0001){
    float d=6.6*s-4.7;
    float a=atan(p.y,p.x);
    float k=log(r+.0001)-d+.09*sin(6.*a-3.*t);
    vec2 q=rot(1.28*s*s)*p*exp(-s*s*3.);
    vec2 v=rot(-.9*(1.-s))*p*exp((1.-s)*2.1);
    if(k<0.){id=toID;p=v;value=newAmount;}else{p=q;}
    col=arc(k,.055)*(iris(2.*a/TAU+.3*t)+.35)*1.4;
    col+=arc(k,.24)*vec3(.55,.15,.66);
    // Radial trails accelerate as the iris opens.
    vec2 fly=vec2(235.*a/TAU,1.6*k-3.*s);
    vec2 cell=floor(fly);
    float chance=hash(cell);
    vec2 st=fract(fly)-.5;
    float tail=arc(st.x,.021)*arc(st.y,.127);
    col+=tail*pow(chance,5.)*sin(s*PI)*(.2+iris(chance+cell.x*.05))*4.;
 }else col=vec3(0.);
 if(id>.5)p/=max(.73,1.+.15*dot(p,steer)+.038*sin(t*.36)*p.x);
 col+=render(id,p,value);
 float base=1.-.25*smoothstep(1.,2.,length(uv));
 col*=base;
 // Gentle roll-off keeps glints hot while preserving the inky shadows.
 vec3 mapped=1.-exp(-max(col,vec3(0.))*1.65);
 mapped=mix(mapped,1.-exp(-col*.48),.11);
 mapped=pow(max(mapped,vec3(0.)),vec3(.72));
 mapped+=(hash(gl_FragCoord.xy)-.5)/255.;
 gl_FragColor=vec4(mapped,1.);
}
`;
