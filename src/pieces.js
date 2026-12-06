/* Every gallery piece. A piece is either
     gl:    a fragment shader (uniforms R = resolution, T = time), or
     frame: a 2D-canvas draw function (ctx, w, h, t, state), with optional init(state).
   ro(t, state) returns the live readout under the card. */

const TAU = Math.PI * 2;
const fade = (x, w, h, a) => { x.fillStyle = `rgba(8,4,15,${a})`; x.fillRect(0, 0, w, h); };

/* golden-ratio helpers */
const PHI = (1 + Math.sqrt(5))/2;
const cdivJ = (a, b) => { const d = b[0]*b[0] + b[1]*b[1]; return [(a[0]*b[0] + a[1]*b[1])/d, (a[1]*b[0] - a[0]*b[1])/d]; };
const fib = n => { let a = 0, b = 1; for(let i = 0; i < n; i++) [a, b] = [b, a + b]; return a; };
const sub = n => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);
/* Fourier epicycles: sample an outline, take its discrete Fourier transform and keep
   the biggest terms. Computed once and shared. */
let FOURIER_CACHE = null;
function fourierShapes(){
  if(FOURIER_CACHE) return FOURIER_CACHE;
  const heart = a => { const s = Math.sin(a); return [16*s*s*s, -(13*Math.cos(a) - 5*Math.cos(2*a) - 2*Math.cos(3*a) - Math.cos(4*a))]; };
  const star = a => { const k = a/TAU*10, i = Math.floor(k) % 10, f = k - Math.floor(k);
    const v = j => { const an = -Math.PI/2 + j*Math.PI/5, r = j % 2 ? .42 : 1; return [r*Math.cos(an), r*Math.sin(an)]; };
    const p = v(i), q = v((i + 1) % 10); return [p[0] + (q[0] - p[0])*f, p[1] + (q[1] - p[1])*f]; };
  const inf = a => { const s = Math.sin(a), c = Math.cos(a), d = 1 + s*s; return [c/d, s*c/d]; };
  let logo = inf;
  try { // the Martipy logo stroke, traced out and back so it closes
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M20 4c9 0 16 7 16 16s-7 12-12 12-9-4-9-8 3-6 6-6 4 2 4 4');
    const L = path.getTotalLength();
    if(L > 0) logo = a => { const u = a/TAU, pt = path.getPointAtLength((u < .5 ? u*2 : 2 - u*2)*L); return [pt.x, pt.y]; };
  } catch(e) {}
  const dft = (name, fn, M = 256, keep = 64) => {
    let pts = []; for(let k = 0; k < M; k++) pts.push(fn(k/M*TAU));
    const mx = pts.reduce((a, p) => a + p[0], 0)/M, my = pts.reduce((a, p) => a + p[1], 0)/M;
    pts = pts.map(p => [p[0] - mx, p[1] - my]);
    const rmax = Math.max(...pts.map(p => Math.hypot(p[0], p[1])));
    pts = pts.map(p => [p[0]/rmax, p[1]/rmax]);
    const terms = [];
    for(let n = -M/2; n < M/2; n++){
      let re = 0, im = 0;
      for(let k = 0; k < M; k++){ const an = -TAU*n*k/M, c = Math.cos(an), sn = Math.sin(an); re += pts[k][0]*c - pts[k][1]*sn; im += pts[k][0]*sn + pts[k][1]*c; }
      re /= M; im /= M; terms.push({f:n, amp:Math.hypot(re, im), ph:Math.atan2(im, re)});
    }
    terms.sort((a, b) => b.amp - a.amp);
    return {name, terms:terms.slice(0, keep)};
  };
  return FOURIER_CACHE = [dft('heart', heart), dft('star', star), dft('infinity', inf), dft('Martipy logo', logo)];
}

/* Robinson-triangle deflation (Penrose P3). A triangle is [kind, A, B, C], kind 0 = thin, 1 = thick. */
function penrose(depth){
  let tris = [];
  for(let i = 0; i < 10; i++){
    let B = [Math.cos((2*i - 1)*Math.PI/10), Math.sin((2*i - 1)*Math.PI/10)], C = [Math.cos((2*i + 1)*Math.PI/10), Math.sin((2*i + 1)*Math.PI/10)];
    if(i % 2 === 0) [B, C] = [C, B];
    tris.push([0, [0, 0], B, C]);
  }
  const lerp = (p, q, k) => [p[0] + (q[0] - p[0])*k, p[1] + (q[1] - p[1])*k];
  for(let d = 0; d < depth; d++){
    const out = [];
    for(const [k, A, B, C] of tris){
      if(k === 0){ const P = lerp(A, B, 1/PHI); out.push([0, C, P, B], [1, P, C, A]); }
      else { const Q = lerp(B, A, 1/PHI), R = lerp(B, C, 1/PHI); out.push([1, R, C, A], [1, Q, R, B], [0, R, Q, A]); }
    }
    tris = out;
  }
  return tris;
}

/* shared GLSL complex-number helpers */
const CPLX = `vec2 cm(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
vec2 cd(vec2 a,vec2 b){return vec2(a.x*b.x+a.y*b.y,a.y*b.x-a.x*b.y)/dot(b,b);}`;

const JULIA = `uniform vec2 R;uniform float T;
void main(){
  vec2 z=(gl_FragCoord.xy-.5*R)/R.y*2.7;
  vec2 c=.7885*vec2(cos(T*.23),sin(T*.23));
  float n=0.;
  for(int i=0;i<160;i++){z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c;if(dot(z,z)>64.)break;n+=1.;}
  float s=n-log2(max(log2(dot(z,z)),1e-4))+4.;
  vec3 col=.5+.5*cos(3.+s*.18+T*.3+vec3(0.,.6,1.2));
  if(n>159.)col=vec3(.03,0.,.06);
  gl_FragColor=vec4(col,1.);
}`;

/* Julia glow: c follows a path just inside the Mandelbrot set's main cardioid,
   c = λ/2 − λ²/4 with |λ| = 0.985, so the Julia set is always solid (never dust).
   Points inside spiral into the fixed point z* = λ/2, turning by arg λ each step;
   colouring the inside by the angle and log-distance of z − z* shows those spirals. */
const JULIA_R = .985, JULIA_W = .11;
const juliaC = t => { const a = t*JULIA_W, lx = JULIA_R*Math.cos(a), ly = JULIA_R*Math.sin(a);
  return [lx/2 - (lx*lx - ly*ly)/4, ly/2 - (2*lx*ly)/4]; };
const JULIA_GLOW = `uniform vec2 R;uniform float T;
vec3 pal(float t){return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67)));}
void main(){
  float th=T*${JULIA_W};
  vec2 lam=${JULIA_R}*vec2(cos(th),sin(th));
  vec2 c=lam*.5-.25*vec2(lam.x*lam.x-lam.y*lam.y,2.*lam.x*lam.y), zs=lam*.5;
  float zm=1.3+.35*sin(T*.07), a=T*.03, ca=cos(a), sa=sin(a);
  vec2 p=(gl_FragCoord.xy-.5*R)/R.y*2.9/zm;
  vec2 z=vec2(ca*p.x-sa*p.y,sa*p.x+ca*p.y);
  float n=0.;
  for(int i=0;i<220;i++){z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c;if(dot(z,z)>64.)break;n+=1.;}
  vec3 col;
  if(n>219.){                                          // inside: the spiral into z*
    vec2 d=z-zs;
    float ang=atan(d.y,d.x)/6.28318, rr=log(length(d)+1e-6);
    col=pal(ang+rr*.18+T*.05)*.9;
  } else {                                             // outside: smooth escape time
    float s=n-log2(max(log2(dot(z,z)),1e-4))+4.;
    col=pal(s*.04+T*.04+.55)*(1.-exp(-s*.12));
  }
  gl_FragColor=vec4(col,1.);
}`;

/* Mandelbrot dive: an endless zoom with no transition, in Seahorse Valley. c0 is a
   Misiurewicz point (the orbit of 0 lands on a 3-cycle after 16 steps). Near c0 the set
   repeats itself: zooming by |λ| and turning by −arg λ, where λ is the cycle's multiplier,
   gives the same picture, and every point needs exactly 3 more steps to escape. So the
   zoom wraps after one factor of |λ|, and the palette phase slides back 3 steps over each
   loop: the last frame of every loop is the first frame of the next. (Point found with
   Newton's method on f^19(0) = f^16(0); level 0 and level 1 renders match.) */
const MIS = {x:-0.786379987089, y:0.161750671192, mag:8.9336, arg:51.08, period:3, s0:.006, rate:.045};
const misLoops = t => t*MIS.rate;   // how many ×|λ| zooms so far
const MANDEL = `uniform vec2 R;uniform float T;uniform float A;
vec3 shade(vec2 c,float u){
  vec2 z=vec2(0.);float n=0.;
  for(int i=0;i<700;i++){z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c;if(dot(z,z)>256.)break;n+=1.;}
  if(n>699.)return vec3(.03,0.,.06);
  float s=n-log2(max(log2(dot(z,z)),1e-4))+4.-${MIS.period}.*u;    // colour stays pinned to the shapes
  return .5+.5*cos(3.+s*.12+T*.25+vec3(0.,.8,1.6));
}
void main(){
  float u=fract(T*${MIS.rate});
  float sc=${MIS.s0}*pow(${MIS.mag},-u), a=-${MIS.arg}*.0174533*u;
  float ca=cos(a),sa=sin(a);
  vec3 col=vec3(0.);float k=0.;
  for(int j=0;j<4;j++){                                  // A = 4: 2×2 supersampling; A = 1: one sample (tiny pixels)
    vec2 o=A>1.5?vec2(mod(float(j),2.),floor(float(j)/2.))*.5-.25:vec2(0.);
    vec2 p=(gl_FragCoord.xy+o-.5*R)/R.y;
    col+=shade(vec2(${MIS.x},${MIS.y})+vec2(ca*p.x-sa*p.y,sa*p.x+ca*p.y)*sc,u);
    k+=1.;if(k>=A)break;
  }
  gl_FragColor=vec4(col/k,1.);
}`;

const NEWTON = `uniform vec2 R;uniform float T;${CPLX}
vec3 pal(float t){return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67)));}
void main(){
  vec2 z0=(gl_FragCoord.xy-.5*R)/R.y*2.4;
  float ca=cos(T*.05),sa=sin(T*.05);
  vec2 z=vec2(ca*z0.x-sa*z0.y,sa*z0.x+ca*z0.y), zstart=z;
  vec2 a=vec2(1.+.6*sin(T*.21),.35*cos(T*.17));
  float n=0.;
  for(int i=0;i<64;i++){vec2 z2=cm(z,z);vec2 st=cm(a,cd(cm(z2,z)-vec2(1.,0.),3.*z2));z-=st;if(dot(st,st)<1e-7)break;n+=1.;}
  float root=floor(mod(atan(z.y,z.x)/2.0944+3.5,3.));
  // a rich colour per basin (slowly drifting), shaded by how fast the point settled
  vec3 col=pal(root/3.+T*.02)*(.18+1.05*exp(-n*.075))*(.82+.18*cos(n*1.1));
  // boundaries: where the method takes longest to decide, the lace glows
  col+=vec3(1.,.95,1.)*smoothstep(9.,30.,n)*.85;
  // the three roots (cube roots of 1) as small glowing dots
  for(int k=0;k<3;k++){float an=2.0944*float(k);vec2 rt=vec2(cos(an),sin(an));col+=vec3(1.)*exp(-length(zstart-rt)*55.)*1.2;}
  gl_FragColor=vec4(col,1.);
}`;

/* Burning Ship: an endless one-way dive. Each loop zooms ×SHIP_DEPTH from the whole
   ship into the little ship in its rigging; over the last quarter the whole ship fades
   back in from further out, so the end of one loop is the start of the next. */
const SHIP_DEPTH = 48, SHIP_RATE = .03;
const shipScale = t => 2.4*Math.pow(SHIP_DEPTH, -((t*SHIP_RATE) % 1));
const SHIP = `uniform vec2 R;uniform float T;uniform float A;
vec3 shade(vec2 c){
  vec2 z=vec2(0.);float n=0.;
  for(int i=0;i<160;i++){z=abs(z);z=vec2(z.x*z.x-z.y*z.y,2.*z.x*z.y)+c;if(dot(z,z)>64.)break;n+=1.;}
  if(n>159.)return vec3(0.);
  float s=n-log2(max(log2(dot(z,z)),1e-4))+4.;
  vec3 fire=vec3(1.,.45,.08)*pow(.5+.5*cos(s*.12-T*.5),2.)+vec3(.45,.1,.7)*(.5+.5*sin(s*.05+1.));
  return fire*smoothstep(1.,14.,s);                     // points that escape at once fade to black
}
const float END=2.4/${SHIP_DEPTH}.;
vec2 centre(float sc){                                  // the little ship (B) stays put while zooming
  vec2 A=vec2(-.372,-.608),B=vec2(-1.7615,-.028);   // A = centre of the whole ship (measured bounding box)
  return B+(A-B)*clamp((sc-END)/(2.4-END),0.,1.);
}
vec3 view(float sc,vec2 o){
  vec2 p=(gl_FragCoord.xy+o-.5*R)/R.y;
  return shade(centre(sc)+vec2(p.x,-p.y)*sc);
}
void main(){
  float u=fract(T*${SHIP_RATE});
  float sc=2.4*pow(${SHIP_DEPTH}.,-u);
  float w=smoothstep(.72,1.,u);                         // crossfade into the next loop
  vec3 col;
  if(A<1.5){                                            // tiny pixels: one sample (two while crossfading)
    col=view(sc,vec2(0.));
    if(w>.001)col=mix(col,view(sc*${SHIP_DEPTH}.,vec2(0.)),w);
  } else if(w<.001){                                    // 2×2 supersampling
    col=.25*(view(sc,vec2(-.25,-.25))+view(sc,vec2(.25,-.25))+view(sc,vec2(-.25,.25))+view(sc,vec2(.25,.25)));
  } else {                                              // same budget split across both zoom levels
    vec3 a=.5*(view(sc,vec2(-.25,-.25))+view(sc,vec2(.25,.25)));
    vec3 b=.5*(view(sc*${SHIP_DEPTH}.,vec2(.25,-.25))+view(sc*${SHIP_DEPTH}.,vec2(-.25,.25)));
    col=mix(a,b,w);
  }
  gl_FragColor=vec4(col,1.);
}`;

const chladniNM = t => [3 + 2 * Math.sin(t * .11), 5 + 2.5 * Math.sin(t * .07 + 1)];
const CHLADNI = `uniform vec2 R;uniform float T;
void main(){
  vec2 p=(gl_FragCoord.xy-.5*R)/R.y*5.;
  float n=3.+2.*sin(T*.11),m=5.+2.5*sin(T*.07+1.);
  float v=cos(n*p.x)*cos(m*p.y)-cos(m*p.x)*cos(n*p.y);
  float sand=exp(-abs(v)*14.);
  vec3 plate=.5+.5*cos(v*2.2+T*.4+vec3(0.,2.1,4.2));
  gl_FragColor=vec4(plate*.28+vec3(1.,.96,.82)*sand,1.);
}`;

/* Chladni plate, psychedelic: the mode (n, m) glides continuously, the plate is a field
   of rainbow ripples running along the vibration's contours, and the still (nodal) lines
   glow neon, split into red, green and blue. The whole plate slowly turns and breathes. */
const CHLADNI_GLOW = `uniform vec2 R;uniform float T;
vec3 pal(float t){return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67)));}
float chl(vec2 p,float n,float m){return cos(n*p.x)*cos(m*p.y)-cos(m*p.x)*cos(n*p.y);}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*R)/R.y;
  float a=T*.04, ca=cos(a), sa=sin(a);
  vec2 p=vec2(ca*uv.x-sa*uv.y,sa*uv.x+ca*uv.y)*5.*(1.+.12*sin(T*.1));
  float n=3.+2.*sin(T*.11), m=5.+2.5*sin(T*.07+1.);
  float v=chl(p,n,m);
  // the plate: rainbow bands following the vibration, rippling outward
  float ripple=.5+.5*sin(v*9.-T*2.4);
  vec3 col=pal(v*.3+T*.05)*(.18+.42*ripple);
  // neon nodal lines with a red / green / blue split
  float lr=exp(-abs(chl(p*1.012,n,m))*13.), lg=exp(-abs(v)*13.), lb=exp(-abs(chl(p*.988,n,m))*13.);
  col+=vec3(lr,lg,lb)*1.15;
  col+=pal(T*.07+.5)*exp(-abs(v)*3.)*.45;                // soft halo around the lines
  gl_FragColor=vec4(col,1.);
}`;

const DOMAIN = `uniform vec2 R;uniform float T;${CPLX}
void main(){
  vec2 z=(gl_FragCoord.xy-.5*R)/R.y*4.;
  vec2 a=1.3*vec2(cos(T*.2),sin(T*.2)),b=.9*vec2(cos(-T*.13),sin(-T*.13));
  vec2 za=z-a;
  vec2 f=cd(cm(cm(z,z)-vec2(1.,0.),cm(za,za)),cm(z,z)+b);
  float h=atan(f.y,f.x)/6.28318;
  float bands=fract(log(length(f)+1e-9)*1.1-T*.3);
  vec3 col=.5+.5*cos(6.28318*(h+vec3(0.,.33,.67)));
  col*=.55+.45*bands;
  col*=.7+.3*smoothstep(0.,.07,abs(fract(h*12.)-.5));
  gl_FragColor=vec4(col,1.);
}`;

/* URL-safe id for a piece: 'Fibonacci spiral' → 'fibonacci-spiral' */
export const slugOf = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const PIECES = [
  /* ---------------- fractals ---------------- */
  {name:'Julia drift', cat:'Fractals', eq:'z<sub>n+1</sub> = z<sub>n</sub>² + c,&nbsp; c = 0.7885·e<sup>it</sup>',
   note:'Every pixel is a starting point z. Its colour is how fast it escapes to infinity. As c circles the origin, the whole set breathes.', gl:JULIA,
   ro:t => { const c = .7885; return `c = ${(c*Math.cos(t*.23)).toFixed(3)} ${Math.sin(t*.23) < 0 ? '−' : '+'} ${Math.abs(c*Math.sin(t*.23)).toFixed(3)}i`; }},

  {name:'Julia glow', cat:'Fractals', eq:'z<sub>n+1</sub> = z<sub>n</sub>² + c,&nbsp; c = λ⁄2 − λ²⁄4',
   note:'The same rule as Julia drift, but c now travels just inside the Mandelbrot set’s main body, so the shape never breaks into dust. Inside, colour shows the spiral every point takes into the centre, so the whole set glows with twisting rainbows.', gl:JULIA_GLOW,
   ro:t => { const [x, y] = juliaC(t); return `c = ${x.toFixed(3)} ${y < 0 ? '−' : '+'} ${Math.abs(y).toFixed(3)}i`; }},

  {name:'Mandelbrot dive', cat:'Fractals', eq:'z<sub>n+1</sub> = z<sub>n</sub>² + c,&nbsp; c → −0.7864 + 0.1618i',
   note:'The same rule as the Julia set, but now c is the pixel. This dive into Seahorse Valley never ends and never jumps: it heads for a special point where the set copies itself exactly. Every ×8.93 zoom with a 51° turn brings back the very same picture.', gl:MANDEL,
   ro:t => { const L = misLoops(t), z = Math.pow(MIS.mag, L); return `zoom ×${z < 1e6 ? Math.round(z).toLocaleString() : '10^' + (L*Math.log10(MIS.mag)).toFixed(1)} and counting · loop ${Math.floor(L) + 1}`; }},

  {name:'Newton basins', cat:'Fractals', eq:'z ← z − a·(z³ − 1) ⁄ 3z²',
   note:'Newton’s method hunts for the three cube roots of 1. Each pixel is coloured by the root it ends up at. Where the basins meet, every boundary touches all three colours at once.', gl:NEWTON,
   ro:t => `a = ${(1+.6*Math.sin(t*.21)).toFixed(2)} ${Math.cos(t*.17) < 0 ? '−' : '+'} ${Math.abs(.35*Math.cos(t*.17)).toFixed(2)}i`},

  {name:'Burning Ship', cat:'Fractals', eq:'z<sub>n+1</sub> = (|Re z| + i|Im z|)² + c',
   note:'Take the Mandelbrot rule and fold z into one quadrant before squaring. That single absolute value turns the bulbs into a burning ship with masts and rigging. Dive into its rigging and you find another, smaller ship, so the voyage never ends.', gl:SHIP,
   ro:t => `zoom ×${(2.4/shipScale(t)).toFixed(1)} of ×${SHIP_DEPTH}, looping`},

  /* ---------------- golden ratio ---------------- */
  {name:'Fibonacci spiral', cat:'Golden ratio', eq:'F<sub>n+1</sub> = F<sub>n</sub> + F<sub>n−1</sub>,&nbsp; F<sub>n+1</sub> ⁄ F<sub>n</sub> → φ = (1+√5) ⁄ 2',
   note:'Each square’s side is the sum of the two before it: 1, 1, 2, 3, 5, 8, 13… and their ratio closes in on the golden ratio φ ≈ 1.618. A quarter circle in every square traces the golden spiral, drawn here by a glowing pen. Zooming in by φ while turning 90° gives exactly the same picture, so the dive never ends.',
   frame(x, w, h, t, s){
     x.fillStyle = '#050308'; x.fillRect(0, 0, w, h);
     /* square k = O + c^k·(S0 − O), c = −i/φ; drawn at c^(k−u) so the zoom loops seamlessly */
     const O = cdivJ([1, 1], [1, 1/PHI]);
     const u = (t*.06) % 1, S = Math.min(w, h)*.36, cx = w/2, cy = h/2;
     const at = (k, p) => { const e = k - u, m = Math.pow(PHI, -e), a = -Math.PI/2*e, dx = p[0] - O[0], dy = p[1] - O[1];
       return [cx + m*(Math.cos(a)*dx - Math.sin(a)*dy)*S, cy - m*(Math.sin(a)*dx + Math.cos(a)*dy)*S]; };
     const arcPt = f => { const a = Math.PI - f*Math.PI/2; return [1 + Math.cos(a), Math.sin(a)]; };
     const spiralAt = q => { const k = Math.floor(q); return at(k, arcPt(q - k)); };
     const gold = a => `rgba(245,208,138,${a})`;
     x.lineWidth = Math.max(1, w/1600);                     // squares: hairlines fading into the eye
     for(let k = -5; k <= 26; k++){
       const side = Math.pow(PHI, -(k - u))*S; if(side < 2) continue;
       const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(p => at(k, p));
       x.strokeStyle = gold(Math.min(.5, .1 + side/S*.35));
       x.beginPath(); q.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.stroke();
     }
     x.beginPath();                                          // the whole spiral, quietly
     for(let q = -5; q <= 24; q += 1/40){ const p = spiralAt(q); q === -5 ? x.moveTo(p[0], p[1]) : x.lineTo(p[0], p[1]); }
     x.lineWidth = Math.max(1.2, w/900); x.strokeStyle = gold(.42); x.stroke();
     const head = -4 + 22*((t*.03) % 1), tail = 2.2;        // the pen and its fading trail
     x.lineCap = x.lineJoin = 'round'; x.globalCompositeOperation = 'lighter';
     for(let i = 0; i < 24; i++){                            // glow = a wide soft stroke under a thin bright one (shadowBlur was too slow)
       const a = (i + 1)/24, q0 = head - tail + tail*i/24, q1 = head - tail + tail*(i + 1)/24;
       const side = Math.pow(PHI, -(q1 - u))*S, lw = Math.max(1, Math.min(w/260, side*.03))*(.4 + a);
       x.beginPath(); for(let j = 0; j <= 4; j++){ const p = spiralAt(q0 + (q1 - q0)*j/4); j ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); }
       x.lineWidth = lw*5; x.strokeStyle = `rgba(255,180,80,${.12*a*a})`; x.stroke();
       x.lineWidth = lw; x.strokeStyle = `rgba(255,236,190,${a*a})`; x.stroke();
     }
     x.globalCompositeOperation = 'source-over';
     const hp = spiralAt(head), hs = Math.max(2, Math.min(w/120, Math.pow(PHI, -(head - u))*S*.05));
     const g = x.createRadialGradient(hp[0], hp[1], 0, hp[0], hp[1], hs*4);
     g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,214,140,.7)'); g.addColorStop(1, 'rgba(255,180,80,0)');
     x.fillStyle = g; x.beginPath(); x.arc(hp[0], hp[1], hs*4, 0, TAU); x.fill();
     s.n = 2 + Math.floor(t*.5) % 22;
   }, ro:(t, s) => { const n = s.n || 2, a = fib(n + 1), b = fib(n); return `F${sub(n + 1)} ⁄ F${sub(n)} = ${a.toLocaleString()} ⁄ ${b.toLocaleString()} = ${(a/b).toFixed(8)}  →  φ = 1.61803399`; }},

  {name:'Golden galaxy', cat:'Golden ratio', eq:'r = R·φ<sup>−q</sup>,&nbsp; θ = q·π ⁄ 2',
   note:'Thousands of stars flow along four golden-spiral arms into a bright core. On a golden spiral every quarter turn brings you φ times closer to the centre, the same rule that shapes the Fibonacci spiral.',
   init(s){ s.p = null; },
   frame(x, w, h, t, s){
     if(!s.p){
       s.p = Array.from({length:7000}, () => ({arm:Math.floor(Math.random()*4), q:Math.random()*9, j:(Math.random() + Math.random() + Math.random() - 1.5)/1.5, z:Math.random()}));
       s.stars = Array.from({length:240}, () => ({x:Math.random(), y:Math.random(), z:Math.random()}));
       x.fillStyle = '#030208'; x.fillRect(0, 0, w, h); s.lt = t;
     }
     x.fillStyle = 'rgba(3,2,8,.22)'; x.fillRect(0, 0, w, h);
     for(const st of s.stars){ const a = .15 + .5*st.z*(.5 + .5*Math.sin(t*2 + st.x*40)); x.fillStyle = `rgba(220,225,255,${a})`; x.fillRect(st.x*w, st.y*h, 1.2, 1.2); }
     const R0 = Math.hypot(w, h)*.5, cx = w/2, cy = h/2, rot = t*.06, NB = 14, bk = Array.from({length:NB}, () => []);
     const dq = .007*Math.max(0, Math.min(3, (t - s.lt)/.0233)); s.lt = t;   // speed follows the page clock (calm / trip mode)
     const unit = Math.max(1, w/1100);
     for(const p of s.p){
       p.q += dq*(.6 + p.z);
       if(p.q > 9){ p.q = 0; p.arm = Math.floor(Math.random()*4); }
       const r = R0*Math.pow(PHI, -p.q), th = p.arm*Math.PI/2 + p.q*Math.PI/2 + rot + p.j*.16, off = p.j*r*.1;
       const X = cx + r*Math.cos(th) - off*Math.sin(th)*.3, Y = cy + r*Math.sin(th) + off*Math.cos(th)*.3;
       bk[Math.min(NB - 1, Math.floor(p.q/9*NB))].push(X, Y, unit*(.7 + 1.6*p.z)*Math.min(1, r/(R0*.2) + .45));
     }
     x.globalCompositeOperation = 'lighter';
     for(let b = 0; b < NB; b++){
       const f = b/(NB - 1); x.fillStyle = `hsla(${225 - 190*f},95%,${55 + 30*f}%,.9)`;
       const a = bk[b]; for(let i = 0; i < a.length; i += 3) x.fillRect(a[i], a[i + 1], a[i + 2], a[i + 2]);
     }
     const cr = Math.min(w, h)*(.022 + .004*Math.sin(t*1.3)), g = x.createRadialGradient(cx, cy, 0, cx, cy, cr*3);
     g.addColorStop(0, 'rgba(255,255,240,.9)'); g.addColorStop(.25, 'rgba(255,210,120,.35)'); g.addColorStop(1, 'rgba(255,140,60,0)');
     x.fillStyle = g; x.beginPath(); x.arc(cx, cy, cr*3, 0, TAU); x.fill();
     x.globalCompositeOperation = 'source-over';
   }, ro:(t, s) => `4 golden arms · ${s.p ? s.p.length.toLocaleString() : 0} stars · φ× closer every quarter turn`},

  {name:'Nautilus dream', cat:'Golden ratio', eq:'r = a·φ<sup>2θ ⁄ π</sup>',
   note:'A shell built on the golden spiral, which grows by φ every quarter turn. That makes turning and growing the same motion, so this shell keeps growing out of its own centre forever. Its chambers cycle through the rainbow while pulses of light run outward.',
   frame(x, w, h, t, s){
     x.fillStyle = '#05030a'; x.fillRect(0, 0, w, h);
     /* The shell lives in its own angle θ; on screen a point sits at radius K·e^(B(θ+g)),
        with B = ln φ ⁄ (π/2). Raising g grows every chamber outward, and because the
        spiral is self-similar that looks like an endless zoom: nothing ever wraps. */
     const B = Math.log(PHI)/(Math.PI/2), g = t*.32, K = Math.min(w, h)*.5, cx = w/2, cy = h/2;
     const rad = th => K*Math.exp(B*(th + g));
     const P = (th, r) => [cx + r*Math.cos(th), cy + r*Math.sin(th)];
     const thMin = Math.log(.6/K)/B - g + TAU, thMax = Math.log(Math.hypot(w, h)/K)/B - g + TAU;
     const D = .38;                                       // one chamber every D radians of shell
     x.lineJoin = x.lineCap = 'round';
     for(let n = Math.floor(thMin/D); n*D < thMax; n++){
       const a0 = n*D, a1 = a0 + D, hue = ((n*23 - t*40) % 360 + 360) % 360;
       const pulse = 1 + .7*Math.max(0, Math.sin(n*.42 - t*3.2));
       const pts = []; const STEPS = 6;
       for(let i = 0; i <= STEPS; i++){ const a = a0 + (a1 - a0)*i/STEPS; pts.push(P(a, rad(a))); }
       for(let i = STEPS; i >= 0; i--){ const a = a0 + (a1 - a0)*i/STEPS; pts.push(P(a, rad(a - TAU))); }
       const mid = (a0 + a1)/2, rIn = rad(mid - TAU), rOut = rad(mid);
       if(rOut < 1) continue;
       const pi = P(mid, rIn), po = P(mid, rOut), gr = x.createLinearGradient(pi[0], pi[1], po[0], po[1]);
       gr.addColorStop(0, `hsl(${hue},90%,${8*pulse}%)`); gr.addColorStop(.7, `hsl(${(hue + 30) % 360},95%,${Math.min(62, 34*pulse)}%)`); gr.addColorStop(1, `hsl(${(hue + 60) % 360},100%,${Math.min(80, 52*pulse)}%)`);
       x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath();
       x.fillStyle = gr; x.fill();
       // neon chamber wall, curved like a real septum
       const sa = P(a0, rad(a0 - TAU)), sb = P(a0, rad(a0)), sc = P(a0 - .32, (rad(a0 - TAU) + rad(a0))/2);
       x.beginPath(); x.moveTo(sa[0], sa[1]); x.quadraticCurveTo(sc[0], sc[1], sb[0], sb[1]);
       x.lineWidth = Math.max(.7, Math.min(w/260, rOut*.02)); x.strokeStyle = `hsla(${(hue + 180) % 360},100%,80%,${.28*pulse})`; x.stroke();
       x.lineWidth = Math.max(.5, Math.min(w/1000, rOut*.006)); x.strokeStyle = `hsla(${(hue + 180) % 360},100%,92%,.85)`; x.stroke();
     }
     // glowing spiral seam between the whorls
     x.globalCompositeOperation = 'lighter';
     x.beginPath();
     for(let a = thMin; a <= thMax; a += .04){ const p = P(a, rad(a)); a === thMin ? x.moveTo(p[0], p[1]) : x.lineTo(p[0], p[1]); }
     x.lineWidth = Math.max(1, w/500); x.strokeStyle = `hsla(${(t*30) % 360},100%,75%,.55)`; x.stroke();
     const eye = x.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h)*.08);
     eye.addColorStop(0, 'rgba(255,255,255,.5)'); eye.addColorStop(1, 'rgba(0,0,0,0)');
     x.fillStyle = eye; x.fillRect(0, 0, w, h);
     x.globalCompositeOperation = 'source-over';
     s.turns = g/(Math.PI/2);
   }, ro:(t, s) => s.turns === undefined ? '' : `grows ×φ every quarter turn · ×${Math.pow(PHI, s.turns) < 1e6 ? Math.round(Math.pow(PHI, s.turns)).toLocaleString() : '10^' + (s.turns*Math.log10(PHI)).toFixed(1)} so far`},

  {name:'Golden phyllotaxis', cat:'Golden ratio', eq:'r = c·√n,&nbsp; θ = n·137.508°',
   note:'This is how a sunflower packs its seeds. At exactly the golden angle the dots never line up. Drift a fraction of a degree away and spiral arms appear.',
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     const deg = 137.508 + Math.sin(t*.15)*.9; s.deg = deg; const ang = deg*Math.PI/180, N = 760, cc = Math.min(w, h)/2/Math.sqrt(N)*.94, dp = w/320;
     for(let n = 1; n < N; n++){const r = cc*Math.sqrt(n), th = n*ang + t*.2; x.fillStyle = `hsl(${(n*.6 + t*40) % 360},90%,${55 + 15*Math.sin(n*.05 - t)}%)`; x.beginPath(); x.arc(w/2 + r*Math.cos(th), h/2 + r*Math.sin(th), (1 + n/N*3.4)*dp, 0, TAU); x.fill();}
   }, ro:(t, s) => s.deg ? `angle = ${s.deg.toFixed(3)}°` : ''},

  {name:'Sunflower field', cat:'Golden ratio', eq:'r = c·√n,&nbsp; θ = n·137.508°',
   note:'The sunflower rule spread across the whole screen: thousands of seeds, each turned 137.5° from the last. At exactly the golden angle they never line up; drift a fraction of a degree away and rainbow arms sweep from edge to edge.',
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     /* Same sunflower as before inside the circle (N0 seeds); the seeds just keep
        spiralling out to the screen's corners, so wide screens are filled too. Seeds
        are drawn in colour batches (one fill per hue/lightness band) to stay fast. */
     const deg = 137.508 + Math.sin(t*.15)*.9; s.deg = deg;
     const ang = deg*Math.PI/180, N0 = 760, cc = Math.min(w, h)/2/Math.sqrt(N0)*.94, dp = w/320;
     const N = Math.ceil(Math.pow(Math.hypot(w, h)/2/cc + 2, 2)); s.N = N;
     const HB = 36, LB = 4, bands = Array.from({length:HB*LB}, () => []);
     for(let n = 1; n < N; n++){
       const r = cc*Math.sqrt(n), th = n*ang + t*.2, px = w/2 + r*Math.cos(th), py = h/2 + r*Math.sin(th);
       const rad = (1 + Math.min(1, n/N0)*3.4)*dp;
       if(px < -rad || px > w + rad || py < -rad || py > h + rad) continue;
       const hue = ((n*.6 + t*40) % 360 + 360) % 360, light = .5 + .5*Math.sin(n*.05 - t);
       bands[Math.floor(hue/360*HB)*LB + Math.min(LB - 1, Math.floor(light*LB))].push(px, py, rad);
     }
     for(let b = 0; b < bands.length; b++){
       const a = bands[b]; if(!a.length) continue;
       x.beginPath();
       for(let i = 0; i < a.length; i += 3){ x.moveTo(a[i] + a[i + 2], a[i + 1]); x.arc(a[i], a[i + 1], a[i + 2], 0, TAU); }
       x.fillStyle = `hsl(${(Math.floor(b/LB) + .5)*360/HB},90%,${40 + ((b % LB) + .5)/LB*30}%)`; x.fill();
     }
   }, ro:(t, s) => s.deg ? `angle = ${s.deg.toFixed(3)}° · ${(s.N || 0).toLocaleString()} seeds` : ''},

  {name:'Penrose tiling', cat:'Golden ratio', eq:'split each golden triangle by 1 ⁄ φ,&nbsp; repeat',
   note:'Two triangles whose sides are in the golden ratio, cut into smaller copies of themselves again and again. The pattern has five-fold symmetry yet never repeats. Count the two tile types and their ratio closes in on φ.',
   init(s){ s.tris = penrose(6); },
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     const R = Math.max(w, h)*.62*(1 + .35*(.5 + .5*Math.sin(t*.09))), rot = t*.04, cr = Math.cos(rot), sr = Math.sin(rot);
     const P = p => [w/2 + (p[0]*cr - p[1]*sr)*R, h/2 + (p[0]*sr + p[1]*cr)*R];
     const h0 = (t*12) % 360;
     for(const col of [0, 1]){
       x.beginPath();
       for(const tr of s.tris){ if(tr[0] !== col) continue; const a = P(tr[1]), b = P(tr[2]), c = P(tr[3]); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(c[0], c[1]); x.closePath(); }
       x.fillStyle = col ? `hsl(${(h0 + 200) % 360},85%,58%)` : `hsl(${h0},90%,60%)`; x.fill();
     }
     x.beginPath();
     for(const tr of s.tris){ const a = P(tr[1]), b = P(tr[2]), c = P(tr[3]); x.moveTo(c[0], c[1]); x.lineTo(a[0], a[1]); x.lineTo(b[0], b[1]); }
     x.lineWidth = w/700; x.strokeStyle = 'rgba(8,4,15,.85)'; x.stroke();
   }, ro:(t, s) => { if(!s.tris) return ''; const thin = s.tris.filter(tr => !tr[0]).length, thick = s.tris.length - thin; return `${thick} thick ⁄ ${thin} thin = ${(thick/thin).toFixed(5)}`; }},

  {name:'Penrose glow', cat:'Golden ratio', eq:'split each golden triangle by 1 ⁄ φ,&nbsp; repeat',
   note:'The Penrose tiling again, now with rings of colour rippling out from its five-fold centre. Split every triangle twice, zoom by φ² and turn 36°, and you are back exactly where you started, so this zoom never ends while finer tiles keep fading in.',
   init(s){
     /* coarse patch (depth 5) and the same patch split twice more (depth 7). Each is
        stored sorted by distance from the centre, so drawing can stop at the screen edge. */
     const pack = d => {
       const tr = penrose(d).map(q => ({k:q[0], v:[q[1], q[2], q[3]], r:Math.hypot((q[1][0] + q[2][0] + q[3][0])/3, (q[1][1] + q[2][1] + q[3][1])/3)}));
       tr.sort((a, b) => a.r - b.r);
       const n = tr.length, kind = new Uint8Array(n), rad = new Float32Array(n), v = new Float32Array(n*6);
       tr.forEach((q, i) => { kind[i] = q.k; rad[i] = q.r; q.v.forEach((p, j) => { v[i*6 + j*2] = p[0]; v[i*6 + j*2 + 1] = p[1]; }); });
       return {n, kind, rad, v};
     };
     s.L1 = pack(5); s.L2 = pack(7);
     s.thick = s.L2.kind.reduce((a, k) => a + k, 0); s.thin = s.L2.n - s.thick;
   },
   frame(x, w, h, t, s){
     /* Endless zoom: depth 7 zoomed φ² and turned 36° is exactly depth 5 (checked tile by
        tile). So over one loop both layers zoom from 1 to φ² while the finer layer fades
        in; when the loop ends the finer layer, fully shown, is the coarse start frame. */
     x.fillStyle = '#06040c'; x.fillRect(0, 0, w, h);
     const u = (t*.05) % 1, halfDiag = Math.hypot(w, h)/2, R = halfDiag/.95*Math.pow(PHI, 2*u), rot = Math.PI/5*u;
     const rVis = halfDiag/R + .04, half = Math.min(w, h)/2, NB = 24;
     x.setTransform(R*Math.cos(rot), R*Math.sin(rot), -R*Math.sin(rot), R*Math.cos(rot), w/2, h/2);   // tile space → screen
     x.lineJoin = 'round';
     const layer = (L, alpha, glow) => {
       let n = 0; while(n < L.n && L.rad[n] < rVis) n++;          // only tiles that can be on screen
       const buckets = Array.from({length:NB*2}, () => []), v = L.v;
       for(let i = 0; i < n; i++){
         const hue = ((L.rad[i]*R/half*110 - t*35 + L.kind[i]*140) % 360 + 360) % 360;
         buckets[L.kind[i]*NB + Math.floor(hue/360*NB)].push(i);
       }
       x.globalAlpha = alpha;
       for(let b = 0; b < NB*2; b++){
         const list = buckets[b]; if(!list.length) continue;
         const kind = b >= NB ? 1 : 0;
         x.beginPath();
         for(const i of list){ const q = i*6; x.moveTo(v[q], v[q + 1]); x.lineTo(v[q + 2], v[q + 3]); x.lineTo(v[q + 4], v[q + 5]); x.closePath(); }
         x.fillStyle = `hsl(${(b % NB)*360/NB},${kind ? 88 : 80}%,${kind ? 56 : 42}%)`; x.fill();
       }
       x.beginPath();                                                // tile edges C→A→B
       for(let i = 0; i < n; i++){ const q = i*6; x.moveTo(v[q + 4], v[q + 5]); x.lineTo(v[q], v[q + 1]); x.lineTo(v[q + 2], v[q + 3]); }
       if(glow){ x.lineWidth = Math.max(2, w/260)/R; x.strokeStyle = 'rgba(255,255,255,.14)'; x.stroke(); }
       x.lineWidth = Math.max(1, w/1300)/R; x.strokeStyle = 'rgba(255,255,255,.7)'; x.stroke();
       x.globalAlpha = 1;
     };
     layer(s.L1, 1, true);
     if(u > .001) layer(s.L2, u, false);
     x.setTransform(1, 0, 0, 1, 0, 0);
   }, ro:(t, s) => s.L2 ? `${s.thick.toLocaleString()} thick ⁄ ${s.thin.toLocaleString()} thin = ${(s.thick/s.thin).toFixed(5)}  →  φ = 1.61803` : ''},

  /* ---------------- nature ---------------- */

  {name:'Barnsley fern', cat:'Nature', eq:'(x, y) ← A<sub>k</sub>(x, y) + b<sub>k</sub>,&nbsp; k random',
   note:'Four affine maps, picked at random with weights 1%, 85%, 7% and 7%. Apply them over and over to one point and a fern grows: here 120,000 times a frame, with brightness showing where the point lands most. A slight change in one map makes it sway in the wind.',
   init(s){ s.x = 0; s.y = 0; s.buf = null; },
   frame(x, w, h, t, s){
     /* Rebuilt from scratch every frame (no trail, so no ghost when it sways): count
        where 120k iterations land, then colour each row from stem to tip and light
        each pixel by the log of its count. */
     const kb = Math.min(1, 1000/Math.max(w, h)), W = Math.max(1, Math.round(w*kb)), H = Math.max(1, Math.round(h*kb));
     if(!s.buf || s.W !== W || s.H !== H){
       s.W = W; s.H = H; s.buf = new Uint16Array(W*H); s.row = new Float32Array(H*3); s.peak = 8;
       s.off = document.createElement('canvas'); s.off.width = W; s.off.height = H; s.oc = s.off.getContext('2d'); s.img = s.oc.createImageData(W, H);
     }
     const wind = .045*Math.sin(t*.4), k = H/10.8, ox = W/2, oy = H*.97, buf = s.buf; s.wind = wind;
     buf.fill(0);
     let X = s.x, Y = s.y, mx = 0;
     const NPTS = Math.min(120000, Math.max(15000, Math.round(W*H*.4)));   // scale the work to the canvas
     s.npts = NPTS;
     for(let i = 0; i < NPTS; i++){
       const r = Math.random(); let nx, ny;
       if(r < .01){ nx = 0; ny = .16*Y; }
       else if(r < .86){ nx = .85*X + (.04 + wind)*Y; ny = -(.04 + wind)*X + .85*Y + 1.6; }
       else if(r < .93){ nx = .2*X - .26*Y; ny = .23*X + .22*Y + 1.6; }
       else { nx = -.15*X + .28*Y; ny = .26*X + .24*Y + .44; }
       X = nx; Y = ny;
       const px = (ox + X*k)|0, py = (oy - Y*k)|0;
       if(px >= 0 && px < W && py >= 0 && py < H){ const idx = py*W + px, c = buf[idx] + 1; if(c < 65535){ buf[idx] = c; if(c > mx) mx = c; } }
     }
     s.x = X; s.y = Y;
     s.peak += (mx - s.peak)*.1;
     // one colour per row: deep green at the stem → lime → gold → pink at the tips
     const hsl = (hh, ss, ll) => { const a = ss*Math.min(ll, 1 - ll), f = n => { const kk = (n + hh/30) % 12; return ll - a*Math.max(-1, Math.min(kk - 3, 9 - kk, 1)); }; return [f(0)*255, f(8)*255, f(4)*255]; };
     for(let y = 0; y < H; y++){
       const fy = Math.max(0, Math.min(1, (oy - y)/k/10)), hue = ((140 - fy*170 + t*6) % 360 + 360) % 360, c = hsl(hue, .95, .45 + .15*fy);
       s.row[y*3] = c[0]; s.row[y*3 + 1] = c[1]; s.row[y*3 + 2] = c[2];
     }
     const inv = 1/Math.log(1 + s.peak), px8 = s.img.data, row = s.row;
     for(let y = 0, j = 0, idx = 0; y < H; y++){
       const rr = row[y*3], gg = row[y*3 + 1], bb = row[y*3 + 2];
       for(let xx = 0; xx < W; xx++, idx++, j += 4){
         const c = buf[idx];
         if(!c){ px8[j] = 8; px8[j + 1] = 4; px8[j + 2] = 15; }
         else { const v = Math.min(1, .25 + Math.log(1 + c)*inv*1.1); px8[j] = 8 + rr*v; px8[j + 1] = 4 + gg*v; px8[j + 2] = 15 + bb*v; }
         px8[j + 3] = 255;
       }
     }
     s.oc.putImageData(s.img, 0, 0);
     x.imageSmoothingEnabled = true; x.drawImage(s.off, 0, 0, w, h);
   }, ro:(t, s) => `wind = ${(s.wind ?? 0).toFixed(3)} · ${(s.npts || 0).toLocaleString()} points a frame`},

  /* ---------------- chaos ---------------- */
  {name:'Clifford attractor', cat:'Chaos', eq:'x′ = sin(a·y) + c·cos(a·x)<br>y′ = sin(b·x) + d·cos(b·y)',
   note:'A single point, iterated sixty thousand times per frame. It never repeats and never escapes, so it traces a shape called a strange attractor. Brightness shows how often the point lands in each spot, which reveals its hidden folds.',
   init(s){ s.x = .1; s.y = .1; s.buf = null; },
   frame(x, w, h, t, s){
     // count landings in a small buffer, fade it a little each frame, tone-map with log
     const k = Math.min(1, 900/Math.max(w, h)), W = Math.max(1, Math.round(w*k)), H = Math.max(1, Math.round(h*k));
     if(!s.buf || s.W !== W || s.H !== H){
       s.W = W; s.H = H; s.buf = new Float32Array(W*H); s.peak = 1;
       s.off = document.createElement('canvas'); s.off.width = W; s.off.height = H; s.oc = s.off.getContext('2d'); s.img = s.oc.createImageData(W, H);
     }
     /* Most (a,b,c,d) settings are not chaotic: the point falls into a short cycle and
        almost nothing is drawn (that happened 60% of the time with a plain drift). So we
        tour five settings known to be chaotic, count how many distinct cells the point
        visits each frame, and race through any setting where that count collapses. */
     const PRE = [[-1.4, 1.6, 1.0, 0.7], [1.7, 1.7, 0.6, 1.2], [-1.7, 1.8, -1.9, -0.4], [1.5, -1.8, 1.6, 0.9], [-1.8, -2.0, -0.5, -0.9]];
     if(s.u === undefined){ s.u = t*.03; s.lt = t; s.fid = 0; }
     const dt = Math.max(0, Math.min(.2, t - s.lt)); s.lt = t;
     s.u += dt*.03*(s.collapsed ? 25 : 1);
     const L = PRE.length, i0 = ((Math.floor(s.u) % L) + L) % L, i1 = (i0 + 1) % L, fr = s.u - Math.floor(s.u), e = fr < .7 ? 0 : (1 - Math.cos(Math.PI*(fr - .7)/.3))/2;
     let [a, b, c, d] = PRE[i0].map((v, k) => v + (PRE[i1][k] - v)*e);
     a += .04*Math.sin(t*.31); b += .04*Math.cos(t*.27);
     s.p = [a, b, c, d];
     const buf = s.buf, n = buf.length;
     if(!s.stamp || s.stamp.length !== n) s.stamp = new Uint32Array(n);
     if(!s.collapsed) for(let i = 0; i < n; i++) buf[i] *= .95;   // hold the picture while racing past a dead setting
     const sc = Math.min(W, H)/4.8, cx = W/2, cy = H/2, stamp = s.stamp, fid = ++s.fid; let X = s.x, Y = s.y, uniq = 0;   // |y| reaches 1 + |d| ≈ 2.4
     const NPTS = Math.min(60000, Math.max(8000, Math.round(W*H*.3)));     // scale the work to the canvas
     for(let i = 0; i < NPTS; i++){
       const nx = Math.sin(a*Y) + c*Math.cos(a*X); Y = Math.sin(b*X) + d*Math.cos(b*Y); X = nx;
       const px = (cx + X*sc)|0, py = (cy + Y*sc)|0;
       if(px >= 0 && px < W && py >= 0 && py < H){ const idx = py*W + px; buf[idx] += 1; if(stamp[idx] !== fid){ stamp[idx] = fid; uniq++; } }
     }
     s.collapsed = uniq < .004*n;
     if(!isFinite(X) || !isFinite(Y)){ X = .1; Y = .1; }
     s.x = X; s.y = Y;
     let mx = 0; for(let i = 0; i < n; i++) if(buf[i] > mx) mx = buf[i];
     s.peak += (mx - s.peak)*.1;
     const inv = 255/Math.log(1 + s.peak), lut = s.lut || (s.lut = new Uint8ClampedArray(768)), hs = t*.02;
     for(let i = 0; i < 256; i++){
       const v = i/255, br = Math.pow(v, .75);
       for(let ch = 0; ch < 3; ch++) lut[i*3 + ch] = 255*br*(.5 + .5*Math.cos(6.2832*(v*.85 + hs + ch*.33)));
     }
     const px8 = s.img.data;
     for(let i = 0, j = 0; i < n; i++, j += 4){
       const v = buf[i] > 0 ? Math.min(255, (Math.log(1 + buf[i])*inv)|0)*3 : 0;
       px8[j] = 8 + lut[v]; px8[j + 1] = 4 + lut[v + 1]; px8[j + 2] = 15 + lut[v + 2]; px8[j + 3] = 255;
     }
     s.oc.putImageData(s.img, 0, 0);
     x.imageSmoothingEnabled = true; x.drawImage(s.off, 0, 0, w, h);
   }, ro:(t, s) => s.p ? 'a,b,c,d = ' + s.p.map(v => v.toFixed(2)).join(', ') : ''},

  {name:'Lorenz butterfly', cat:'Chaos', eq:'ẋ = σ(y − x),&nbsp; ẏ = x(ρ − z) − y,&nbsp; ż = xy − βz',
   note:'Edward Lorenz’s 1963 weather model, shrunk to three equations. Two paths start one hundred-thousandth apart. For a few seconds they move as one, then they split and wander off on their own: the butterfly effect that makes weather impossible to forecast far ahead.',
   init(s){ s.a = null; },
   frame(x, w, h, t, s){
     const step = p => { const dt = .005, dx = 10*(p[1] - p[0]), dy = p[0]*(28 - p[2]) - p[1], dz = p[0]*p[1] - 8/3*p[2]; return [p[0] + dx*dt, p[1] + dy*dt, p[2] + dz*dt]; };
     if(!s.a){ let p = [.1, 0, 20]; for(let i = 0; i < 3000; i++) p = step(p); s.a = [p]; s.b = [[p[0] + 1e-5, p[1], p[2]]]; s.n = 0; }
     if(s.n > 6000){   // start a fresh twin from where the first path is now
       s.b = s.a.map(q => q.slice()); const e = s.b[s.b.length - 1]; e[0] += 1e-5; s.n = 0;
     }
     for(let i = 0; i < 6; i++){ s.a.push(step(s.a[s.a.length - 1])); s.b.push(step(s.b[s.b.length - 1])); s.n++; }
     if(s.a.length > 1600){ s.a.splice(0, s.a.length - 1600); s.b.splice(0, s.b.length - 1600); }
     const A = s.a[s.a.length - 1], B = s.b[s.b.length - 1]; s.sep = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
     fade(x, w, h, 1);
     const ang = t*.12, ca = Math.cos(ang), sa = Math.sin(ang), k = Math.min(w, h)/52;
     const P = p => [w/2 + (p[0]*ca - p[1]*sa)*k, h/2 - (p[2] - 25)*k];
     x.globalCompositeOperation = 'lighter'; x.lineJoin = x.lineCap = 'round';
     const trail = (pts, hue) => {
       const n = pts.length, seg = 40;
       for(let c = 0; c < n - 1; c += seg){
         const f = Math.min(1, (c + seg)/n);
         x.beginPath(); let q = P(pts[c]); x.moveTo(q[0], q[1]);
         for(let j = c + 1; j <= Math.min(c + seg, n - 1); j++){ q = P(pts[j]); x.lineTo(q[0], q[1]); }
         x.lineWidth = w/110; x.strokeStyle = `hsla(${hue},100%,60%,${.1*f})`; x.stroke();
         x.lineWidth = w/520; x.strokeStyle = `hsla(${hue},100%,72%,${.15 + .85*f})`; x.stroke();
       }
       const e = P(pts[n - 1]); x.fillStyle = `hsl(${hue},100%,85%)`; x.beginPath(); x.arc(e[0], e[1], w/140, 0, TAU); x.fill();
     };
     trail(s.a, 80); trail(s.b, 320);
     x.globalCompositeOperation = 'source-over';
   }, ro:(t, s) => s.sep === undefined ? '' : `two paths that started 0.00001 apart · now ${s.sep < .01 ? s.sep.toExponential(1) : s.sep.toFixed(1)} apart`},

  /* ---------------- curves ---------------- */
  {name:'Harmonograph', cat:'Curves', eq:'x(t) = Σ A<sub>i</sub>·sin(f<sub>i</sub>t + φ<sub>i</sub>)·e<sup>−d<sub>i</sub>t</sup>',
   note:'This simulates a Victorian drawing machine: two pendulums swing a pen while friction slowly kills the motion. Frequencies that are almost in tune make the slow twist.',
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     const p = t*.3, A = Math.min(w, h)*.22; s.p = p;
     const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#c8ff3d'); g.addColorStop(.5, '#ff3fa4'); g.addColorStop(1, '#59d8ff');
     x.strokeStyle = g; x.lineWidth = w/500; x.globalAlpha = .85; x.beginPath();
     for(let i = 0; i < 2600; i++){const u = i*.05;
       const X = A*(Math.sin(2.01*u + p)*Math.exp(-.004*u) + Math.sin(3*u)*Math.exp(-.006*u));
       const Y = A*(Math.sin(3.005*u + 1.3)*Math.exp(-.005*u) + Math.sin(2*u + p*.7)*Math.exp(-.003*u));
       i ? x.lineTo(w/2 + X, h/2 + Y) : x.moveTo(w/2 + X, h/2 + Y);}
     x.stroke(); x.globalAlpha = 1;
   }, ro:(t, s) => `φ = ${((s.p || 0) % TAU).toFixed(2)} rad`},

  {name:'Maurer rose', cat:'Curves', eq:'r = sin(nθ),&nbsp; θ = k·d°,&nbsp; k = 0…360',
   note:'Walk around a rose curve in jumps of d degrees and join the dots. Most choices of d make a mess; a few make stars, webs and mandalas. Each of six famous ones grows out of a plain circle, rests, and melts back into it before the next appears.',
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     /* One cycle per rose: circle → morph into the rose → hold → melt back to the circle.
        The radius blends from 1 to sin(nθ) and the web fades in with it, so at the circle
        stage every rose looks identical and switching to the next one is invisible. */
     const ROSES = [[6, 71], [2, 39], [4, 31], [5, 97], [7, 19], [3, 47]];
     const q = t*.06, rose = ROSES[Math.floor(q) % ROSES.length], f = q - Math.floor(q);
     const ease = v => (1 - Math.cos(Math.PI*Math.max(0, Math.min(1, v))))/2;
     const e = f < .08 ? 0 : f < .33 ? ease((f - .08)/.25) : f < .85 ? 1 : 1 - ease((f - .85)/.15);
     s.rose = rose; s.e = e; s.melting = f >= .85;
     const [n, d] = rose, R = Math.min(w, h)*.44, cx = w/2, cy = h/2, rot = t*.03;
     const P = th => { const r = R*((1 - e) + e*Math.sin(n*th)); return [cx + r*Math.cos(th + rot), cy + r*Math.sin(th + rot)]; };
     x.lineJoin = x.lineCap = 'round';
     // the outline: a circle that bends into the rose
     x.beginPath(); for(let k = 0; k <= 720; k++){ const p = P(k*Math.PI/360); k ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); }
     x.lineWidth = Math.max(1, w/600); x.strokeStyle = `rgba(200,255,61,${.75 - .4*e})`; x.stroke();
     // the Maurer web grows in with the morph
     const web = Math.pow(e, 1.4);
     if(web > .01){
       x.globalAlpha = web; x.globalCompositeOperation = 'lighter';
       const C = 18;
       for(let c = 0; c < C; c++){
         const k0 = Math.floor(c*360/C), k1 = Math.floor((c + 1)*360/C);
         x.beginPath(); for(let k = k0; k <= k1; k++){ const p = P(k*d*Math.PI/180); k === k0 ? x.moveTo(p[0], p[1]) : x.lineTo(p[0], p[1]); }
         const hue = (c*360/C + t*25) % 360;
         x.lineWidth = Math.max(2, w/240); x.strokeStyle = `hsla(${hue},100%,60%,.08)`; x.stroke();
         x.lineWidth = Math.max(1, w/800); x.strokeStyle = `hsla(${hue},100%,70%,.85)`; x.stroke();
       }
       x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
     }
   }, ro:(t, s) => s.rose ? `n = ${s.rose[0]}, d = ${s.rose[1]}°${s.e < .02 ? ' · circle' : s.e < .98 ? (s.melting ? ' · melting' : ' · forming') : ''}` : ''},

  {name:'Hypotrochoid', cat:'Curves', eq:'x = (R−r)·cos t + d·cos((R−r)t ⁄ r)',
   note:'A spirograph: a wheel of radius r rolls inside a ring of radius R, and a pen at distance d from the wheel’s centre draws the curve. When one drawing closes, the next is laid on top with a new wheel and a new colour.',
   frame(x, w, h, t, s){
     const SETS = [[8, 5, 4.2], [7, 3, 2.6], [9, 4, 3.3], [11, 7, 5.2], [10, 3, 2.4], [13, 8, 6.1], [12, 5, 4]];
     if(!s.paper || s.paper.width !== w || s.paper.height !== h){
       s.paper = document.createElement('canvas'); s.paper.width = w; s.paper.height = h; s.pc = s.paper.getContext('2d');
       s.pc.fillStyle = '#08040f'; s.pc.fillRect(0, 0, w, h); s.layer = 0; s.a = 0; s.lastT = t;
     }
     const [R, r, d] = SETS[s.layer % SETS.length]; s.info = [R, r, d];
     const gcd = (m, n) => n ? gcd(n, m % n) : m, total = TAU*r/gcd(R, r);
     const k = Math.min(w, h)/2*.9/Math.max(R, R - r + d), cx = w/2, cy = h/2, rot = s.layer*.6, cr = Math.cos(rot), sr = Math.sin(rot);
     const toS = (X, Y) => [cx + k*(X*cr - Y*sr), cy + k*(X*sr + Y*cr)];
     const pen = a => toS((R - r)*Math.cos(a) + d*Math.cos((R - r)/r*a), (R - r)*Math.sin(a) - d*Math.sin((R - r)/r*a));
     const dt = Math.max(0, Math.min(.2, t - s.lastT)); s.lastT = t;
     const a0 = s.a, a1 = Math.min(total, a0 + dt*total/10);   // one drawing per ~10 time units
     const pc = s.pc, hue = (s.layer*67 + 200) % 360;
     if(a1 > a0){
       pc.globalCompositeOperation = 'lighter'; pc.lineCap = pc.lineJoin = 'round';
       const steps = Math.max(1, Math.ceil((a1 - a0)/.01)); pc.beginPath(); let q = pen(a0); pc.moveTo(q[0], q[1]);
       for(let i = 1; i <= steps; i++){ q = pen(a0 + (a1 - a0)*i/steps); pc.lineTo(q[0], q[1]); }
       pc.lineWidth = w/120; pc.strokeStyle = `hsla(${hue},100%,60%,.08)`; pc.stroke();
       pc.lineWidth = w/420; pc.strokeStyle = `hsla(${hue},100%,70%,.9)`; pc.stroke();
       pc.globalCompositeOperation = 'source-over';
     }
     s.a = a1;
     if(a1 >= total){ s.layer++; s.a = 0; pc.fillStyle = `rgba(8,4,15,${s.layer % 5 === 0 ? .85 : .35})`; pc.fillRect(0, 0, w, h); }
     x.drawImage(s.paper, 0, 0);
     if(s.a > 0){   // the machine: ring, rolling wheel, arm and pen
       const C = toS((R - r)*Math.cos(s.a), (R - r)*Math.sin(s.a)), Pn = pen(s.a);
       x.lineWidth = w/700;
       x.strokeStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.arc(cx, cy, R*k, 0, TAU); x.stroke();
       x.strokeStyle = 'rgba(200,255,61,.6)'; x.beginPath(); x.arc(C[0], C[1], r*k, 0, TAU); x.stroke();
       x.strokeStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.moveTo(C[0], C[1]); x.lineTo(Pn[0], Pn[1]); x.stroke();
       x.fillStyle = '#fff'; x.beginPath(); x.arc(Pn[0], Pn[1], w/200, 0, TAU); x.fill();
     }
   }, ro:(t, s) => s.info ? `R = ${s.info[0]}, r = ${s.info[1]}, d = ${s.info[2]} · drawing ${s.layer + 1}` : ''},

  {name:'Times-table circle', cat:'Curves', eq:'join point i to point k·i mod N',
   note:'Put N points round a circle and connect each one to k times itself. At k = 2 a cardioid appears, at k = 3 a nephroid, and every whole number k gives a flower with k − 1 cusps. The animation lingers on each of them; in between, the threads braid into new shapes.',
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     /* k sweeps 2 → 21 and back (no jump). Within each step the easing
        f − sin(2πf)/2π has zero speed at whole numbers, so it pauses on every shape. */
     const KMIN = 2, KMAX = 21, L = KMAX - KMIN, q = (t*.12) % (2*L), m = q < L ? q : 2*L - q;
     const n = Math.floor(m), f = m - n, k = KMIN + n + f - Math.sin(TAU*f)/TAU; s.k = k;
     const N = 240, R = Math.min(w, h)*.45, rot = -Math.PI/2 + t*.02;
     const pt = i => { const a = TAU*i/N + rot; return [w/2 + R*Math.cos(a), h/2 + R*Math.sin(a)]; };
     x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
     const G = 24;
     for(let g = 0; g < G; g++){
       x.beginPath();
       for(let i = g; i < N; i += G){ const a = pt(i), b = pt(i*k); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); }
       const hue = (g*360/G + t*20) % 360;
       x.lineWidth = Math.max(2, w/240); x.strokeStyle = `hsla(${hue},100%,60%,.06)`; x.stroke();   // glow
       x.lineWidth = Math.max(1, w/650); x.strokeStyle = `hsla(${hue},100%,66%,.7)`; x.stroke();
     }
     x.globalCompositeOperation = 'source-over';
     for(let i = 0; i < N; i += 2){ const p = pt(i); x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(p[0] - .8, p[1] - .8, 1.6, 1.6); }
   }, ro:(t, s) => {
     if(!s.k) return '';
     const r = Math.round(s.k), near = Math.abs(s.k - r) < .02;
     const name = !near ? '' : r === 2 ? ' · cardioid' : r === 3 ? ' · nephroid' : ` · ${r - 1}-cusp epicycloid`;
     return `k = ${s.k.toFixed(2)}${name} · N = 240`;
   }},

  {name:'Fourier epicycles', cat:'Curves', eq:'z(t) = Σ<sub>n</sub> c<sub>n</sub>·e<sup>i·n·t</sup>,&nbsp; c<sub>n</sub> = DFT of the outline',
   note:'Circles riding on circles, each spinning at its own whole-number speed. Joseph Fourier showed that enough of them can trace any closed outline. Here 64 circles draw a heart, a star, an infinity sign and the Martipy logo.',
   init(s){ s.shapes = fourierShapes(); },
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     const per = 14, idx = Math.floor(t/per) % s.shapes.length, u = (t % per)/per, sh = s.shapes[idx]; s.idx = idx;
     const R = Math.min(w, h)*.4, cx = w/2, cy = h/2, hue = (t*20) % 360;
     const at = a => { let X = 0, Y = 0; for(const c of sh.terms){ X += c.amp*Math.cos(c.f*a + c.ph); Y += c.amp*Math.sin(c.f*a + c.ph); } return [cx + X*R, cy + Y*R]; };
     const drawn = Math.min(1, u/.82), alpha = u > .9 ? 1 - (u - .9)/.1 : 1, ang = drawn*TAU;
     x.globalCompositeOperation = 'lighter';
     const steps = Math.max(2, Math.ceil(420*drawn)); x.beginPath();
     for(let i = 0; i <= steps; i++){ const q = at(i/steps*ang); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); }
     x.lineJoin = x.lineCap = 'round';
     x.lineWidth = w/60; x.strokeStyle = `hsla(${hue},100%,60%,${.18*alpha})`; x.stroke();
     x.lineWidth = w/260; x.strokeStyle = `hsla(${(hue + 40) % 360},100%,72%,${alpha})`; x.stroke();
     if(drawn < 1){
       let X = cx, Y = cy;
       for(const c of sh.terms){
         const r = c.amp*R; if(r < .7) break;
         x.lineWidth = w/1100; x.strokeStyle = `hsla(${(hue + 180) % 360},90%,70%,.4)`; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.stroke();
         const nX = X + r*Math.cos(c.f*ang + c.ph), nY = Y + r*Math.sin(c.f*ang + c.ph);
         x.lineWidth = w/700; x.strokeStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.moveTo(X, Y); x.lineTo(nX, nY); x.stroke();
         X = nX; Y = nY;
       }
       x.fillStyle = '#fff'; x.beginPath(); x.arc(X, Y, w/170, 0, TAU); x.fill();
     }
     x.globalCompositeOperation = 'source-over';
   }, ro:(t, s) => s.shapes ? `${s.shapes[s.idx ?? 0].name} · ${s.shapes[0].terms.length} circles` : ''},

  {name:'Superformula', cat:'Curves', eq:'r(φ) = (|cos(mφ⁄4)|<sup>n₂</sup> + |sin(mφ⁄4)|<sup>n₃</sup>)<sup>−1⁄n₁</sup>',
   note:'Johan Gielis wrote one formula in 2003 that can draw starfish, flowers, shells and leaves. Here each shape, with 3 to 12 points, grows out of a circle, breathes while its numbers drift, and melts back before the next one appears.',
   frame(x, w, h, t, s){
     fade(x, w, h, 1);
     /* Same cycle as the Maurer rose: circle → morph into the shape → hold → melt back.
        The radius blends from 1 to the (normalised) superformula, so every shape starts
        and ends as the same circle and the switch to the next m is invisible. */
     const MS = [3, 4, 5, 6, 7, 8, 12];
     const q = t*.06, m = MS[Math.floor(q) % MS.length], f = q - Math.floor(q);
     const ease = v => (1 - Math.cos(Math.PI*Math.max(0, Math.min(1, v))))/2;
     const e = f < .08 ? 0 : f < .33 ? ease((f - .08)/.25) : f < .85 ? 1 : 1 - ease((f - .85)/.15);
     // n near 2 makes a plain circle, so keep them low: that's where stars and flowers live
     const n1 = .25 + .9*(.5 + .5*Math.sin(t*.31)), n2 = .3 + 1.0*(.5 + .5*Math.sin(t*.23 + 1)), n3 = .3 + 1.0*(.5 + .5*Math.cos(t*.19));
     s.v = [m, n1, n2, n3]; s.e = e; s.melting = f >= .85;
     const N = 400, rs = new Float32Array(N + 1);
     let rmax = 0;
     for(let i = 0; i <= N; i++){ const ph = i/N*TAU; const r = Math.pow(Math.pow(Math.abs(Math.cos(m*ph/4)), n2) + Math.pow(Math.abs(Math.sin(m*ph/4)), n3), -1/n1); rs[i] = isFinite(r) ? r : 0; if(isFinite(r)) rmax = Math.max(rmax, r); }
     for(let i = 0; i <= N; i++) rs[i] = (1 - e) + e*Math.min(1, rs[i]/(rmax || 1));
     const R = Math.min(w, h)*.46*(1 + .04*Math.sin(t*1.3)), cx = w/2, cy = h/2;
     x.lineJoin = 'round'; x.globalCompositeOperation = 'lighter';
     const L = 14;
     for(let c = 0; c < L; c++){                           // biggest layer first, smaller ones glow on top
       const sc = R*(1 - c/(L + 1)), rot = t*.1 + c*.12*e, hue = (c*24 + t*30) % 360;
       x.beginPath();
       for(let i = 0; i <= N; i++){ const ph = i/N*TAU, r = rs[i]*sc; const px = cx + r*Math.cos(ph + rot), py = cy + r*Math.sin(ph + rot); i ? x.lineTo(px, py) : x.moveTo(px, py); }
       x.closePath();
       x.fillStyle = `hsla(${hue},95%,52%,${.06 + .05*e})`; x.fill();
       x.lineWidth = Math.max(1, w/450); x.strokeStyle = `hsla(${hue},100%,68%,${.55 + .4*(1 - c/L)})`; x.stroke();
     }
     x.globalCompositeOperation = 'source-over';
   }, ro:(t, s) => {
     if(!s.v) return '';
     const stage = s.e < .02 ? ' · circle' : s.e < .98 ? (s.melting ? ' · melting' : ' · forming') : '';
     return `m = ${s.v[0]}, n = ${s.v.slice(1).map(v => v.toFixed(2)).join(', ')}${stage}`;
   }},

  /* ---------------- fields ---------------- */
  {name:'Chladni plate', cat:'Fields', eq:'cos(nπx)·cos(mπy) − cos(mπx)·cos(nπy) = 0',
   note:'Sprinkle sand on a metal plate and play a note with a violin bow. The sand runs to the lines that stay still, called nodal lines. Here n and m slide between notes, so the patterns morph.', gl:CHLADNI,
   ro:t => { const [n, m] = chladniNM(t); return `n = ${n.toFixed(2)}, m = ${m.toFixed(2)}`; }},

  {name:'Chladni glow', cat:'Fields', eq:'cos(nπx)·cos(mπy) − cos(mπx)·cos(nπy) = 0',
   note:'Sprinkle sand on a metal plate and play a note with a violin bow. The sand runs to the lines that stay still, called nodal lines. Here the note slides continuously, the plate ripples in rainbow bands and the still lines glow neon.', gl:CHLADNI_GLOW,
   ro:t => { const [n, m] = chladniNM(t); return `n = ${n.toFixed(2)}, m = ${m.toFixed(2)}`; }},

  {name:'Domain colouring', cat:'Fields', eq:'f(z) = (z² − 1)(z − a)² ⁄ (z² + b)',
   note:'A way to picture a complex function: hue is the angle of f(z), and the rings are its size. Colour wheels spin around zeros and spin backwards around poles. Here a and b orbit, so the zeros and poles move around.', gl:DOMAIN,
   ro:t => `a = 1.3·e^(${(t*.2 % TAU).toFixed(2)}i), b = 0.9·e^(−${(t*.13 % TAU).toFixed(2)}i)`}
];
