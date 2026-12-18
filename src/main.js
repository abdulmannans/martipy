import { glPiece, fit, GL_REPORT, glInfo, setDprCap } from './gl.js';
import { PIECES as P, slugOf } from './pieces.js';
import { initLikes, like, setStagePiece } from './likes.js?v=dive';
import { initTitle } from './title.js';
import { createDive, diveIndex } from './dive.js';
import { SCENES, DIVE_SHADER } from './dive-scenes.js';

/* Vercel Web Analytics. This is a plain-JS site, so we use inject() rather than the
   Next.js <Analytics /> component. Imported dynamically: Vite resolves it in dev and
   build, and when the raw source is served without a bundler (Valet at martipy.test)
   the import just fails quietly instead of breaking the page. */
import('@vercel/analytics').then(({ inject }) => inject()).catch(() => {});
/* Vercel Speed Insights, same idea: injectSpeedInsights() is the plain-JS form of the
   Next.js <SpeedInsights /> component, loaded so the unbundled Valet copy still works. */
import('@vercel/speed-insights').then(({ injectSpeedInsights }) => injectSpeedInsights()).catch(() => {});

initTitle(document.getElementById('word'));

/* ---------- state ---------- */
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = {F:6, W:.7, S:1, Z:1.4, H:0};
const S = {...DEF, bpm:120, pulse:true, trip:false, calm:reduce, playing:false};
const $ = id => document.getElementById(id);
const store = {get(k){try{return JSON.parse(localStorage.getItem('sa_'+k))}catch(e){return null}}, set(k,v){try{localStorage.setItem('sa_'+k,JSON.stringify(v))}catch(e){}}};
Object.assign(S, store.get('mix') || {});

/* ---------- background shader ---------- */
const BG_FRAG = `uniform vec2 R,M;uniform float T,F,W,Z,H,P;
vec3 pal(float t){return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67)+H));}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*R)/R.y;
  p-=(M-.5)*vec2(.3,-.3);
  float r=length(p),a=atan(p.y,p.x)+T*.05;
  float k=6.28318/F;a=mod(a,k);a=abs(a-.5*k);
  vec2 z=vec2(cos(a),sin(a))*r*Z*(1.+.12*P);
  float tun=log(r+.001)*2.-T*.6;
  z.x+=tun*.15;
  for(int i=0;i<6;i++){float fi=float(i);z+=W*.6*vec2(sin(z.y*2.1+T*.7+fi),cos(z.x*1.7-T*.6+fi*1.7));z=z*1.18+.1;}
  float v=sin(z.x*1.3)+cos(z.y*1.1)+.5*sin(tun*3.);
  vec3 c=pal(v*.18+tun*.08+T*.04);
  c*=.55+.45*cos(v*3.1+P*1.5);
  c=mix(c,c*c*1.6,.35);
  c*=1.15-.45*r;
  gl_FragColor=vec4(c,1.);
}`;
/* ---------- adaptive quality ----------
   Phones have far less graphics power than desktops. Level 2 = full quality; level 1
   (phones start here) renders canvases a bit smaller and updates gallery cards in turns;
   level 0 goes further. If the page can't hold ~40 fps it steps down by itself.
   ?q=0/1/2 forces a level for testing. */
const QS = [{dpr:1, s:.6, every:3}, {dpr:1.5, s:.8, every:2}, {dpr:2, s:1, every:1}];
const qForced = new URLSearchParams(location.search).get('q');
let Q = qForced !== null && QS[+qForced] ? +qForced : (matchMedia('(pointer: coarse)').matches || innerWidth < 700 ? 1 : 2);
setDprCap(QS[Q].dpr);
const qs = () => QS[Q];

const bgc = $('bg'); let bg = glPiece(bgc, BG_FRAG, 'background', {direct:true});
/* if the background shader can't run (or paints all white) on this device, hide it and
   use the CSS colour wash instead (html.nobg) */
const noBg = () => { bg = null; document.documentElement.classList.add('nobg'); };
if(!bg) noBg();
/* a shader artwork that can't run here gets a short note instead of a blank/white square */
const glFail = fig => { if(fig.querySelector('.glfail')) return; const n = document.createElement('p'); n.className = 'glfail'; n.textContent = 'This one needs graphics features your device doesn’t support.'; fig.append(n); };
const mouse = {x:.5, y:.5, tx:.5, ty:.5};
addEventListener('pointermove', e => {mouse.tx = e.clientX / innerWidth; mouse.ty = e.clientY / innerHeight;}, {passive:true});

/* ---------- gallery ---------- */
const cover = $('diveCover');
let coverVisible = false, coverGL, coverFrame = -Infinity;
new IntersectionObserver(([entry]) => {
  coverVisible = entry.isIntersecting;
  if(coverVisible && coverGL === undefined){
    coverGL = glPiece(cover, DIVE_SHADER, 'Dive cover');
  }
}, {rootMargin:'100px'}).observe(cover);
function drawCover(now){
  if(!coverVisible || !coverGL || coverGL.broken || now - coverFrame < (Q === 2 ? 48 : 68)) return;
  const pixels = Math.max(1, cover.clientWidth * cover.clientHeight);
  const changed = fit(cover, 1, Math.min(2, Math.sqrt(1500000 / pixels)));
  if(reduce && !changed && Number.isFinite(coverFrame)) return;
  coverGL.draw({res:[cover.width,cover.height], t:clock, amount:SCENES[0].value, cover:1});
  coverFrame = now;
  cover.hidden = coverGL.broken;
}
$('count').textContent = P.length;
$('grid').innerHTML = P.map((p, i) => `<article class="card" data-i="${i}" data-cat="${p.cat}" data-slug="${slugOf(p.name)}" tabindex="0" role="button" aria-label="Open ${p.name} fullscreen"><div class="fig" id="fig${i}"><canvas id="cv${i}" aria-hidden="true"></canvas><span class="tag">${p.cat}</span><span class="cardlike" hidden></span></div><div class="body"><h3>${p.name}</h3><div class="eq">${p.eq}</div><p>${p.note}</p><div class="ro" id="ro${i}"></div></div></article>`).join('');
P.forEach((p, i) => {
  p.cv = $('cv' + i); p.s = {}; p.vis = false;
  if(p.gl){ p.g = glPiece(p.cv, p.gl, p.name); if(!p.g) glFail(p.cv.parentElement); } else { p.x = p.cv.getContext('2d'); }
  p.reset = () => { fit(p.cv, (p.gl && Q < 2 ? .75 : 1)*qs().s); if(p.x){ p.x.fillStyle = '#08040f'; p.x.fillRect(0, 0, p.cv.width, p.cv.height); p.init && p.init(p.s); } };
  p.reset();
});
const pieceRO = new ResizeObserver(es => es.forEach(e => { const p = P.find(q => q.cv.parentElement === e.target); if(p) p.reset(); }));
const pieceIO = new IntersectionObserver(es => es.forEach(e => { const p = P.find(q => q.cv.parentElement === e.target); if(p) p.vis = e.isIntersecting; }), {rootMargin:'100px'});
P.forEach(p => { pieceRO.observe(p.cv.parentElement); pieceIO.observe(p.cv.parentElement); });

$('grid').addEventListener('click', e => {
  const c = e.target.closest('.card'); if(c) openStage('piece', +c.dataset.i, c);
});
$('grid').addEventListener('keydown', e => {
  const c = e.target.closest('.card'); if(!c || e.target !== c) return;
  if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); openStage('piece', +c.dataset.i, c); }
});

/* the gallery is built after the browser's own #anchor jump, so redo it */
if(location.hash){ const t = document.getElementById(location.hash.slice(1)); if(t) requestAnimationFrame(() => t.scrollIntoView()); }

/* category filter */
const cats = ['All', ...new Set(P.map(p => p.cat))];
const allPieces = P.map((_, i) => i);
let filtered = allPieces;
$('chips').innerHTML = cats.map(c => `<button class="chip" type="button" data-c="${c}" aria-pressed="${c === 'All'}">${c} <small>${c === 'All' ? P.length : P.filter(p => p.cat === c).length}</small></button>`).join('');
$('chips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if(!b) return; const c = b.dataset.c;
  [...$('chips').children].forEach(x => x.setAttribute('aria-pressed', x === b));
  [...$('grid').children].forEach(card => card.hidden = c !== 'All' && card.dataset.cat !== c);
  filtered = allPieces.filter(i => c === 'All' || P[i].cat === c);
  b.scrollIntoView({block:'nearest', inline:'nearest'});
  if ($('grid').getBoundingClientRect().top < 125) $('grid').scrollIntoView({block:'start'});
});

/* ---------- fullscreen stage ----------
   Clicking a card opens that piece in real fullscreen; the mixer button opens the
   kaleidoscope with the mixer. Controls and cursor fade after a few idle seconds. */
const stage = $('stage');
const V = {mode:null, i:0, cv:null, g:null, x:null, s:{}, roT:0, back:null};
const isOpen = () => !stage.hidden;
const diving = () => isOpen() && V.mode === 'dive';
const behindStage = document.querySelectorAll('header, main, footer, #bar');
let idleTimer = 0, controlsHidden = false;
function dropCanvas(){ V.g?.destroy(); V.cv?.remove(); V.cv = V.g = V.x = null; }
/* Each scene can recover resolution after a sustained run of smooth frames.
   Ignore short GPU stalls when entering fullscreen or travelling between scenes. */
const STAGE_RES = [1, .85, .72, .6, .5];
const SR = {lvl:0, avg:16, n:0, key:'', memo:{}};
const stageStartLvl = () => Q === 2 ? 0 : Q === 1 ? 2 : 3;
function stageRes(key){
  SR.key = key; SR.lvl = SR.memo[key] ?? (diving() ? 0 : stageStartLvl()); SR.avg = 16; SR.n = 0;
}
function watchStage(ms){
  if(qForced !== null || document.hidden || ms > 250) return;
  if(diving()){
    if(SR.key !== dive.hash){ stageRes(dive.hash); resetStage(); return; }
    if(dive.nativeSize || dive.transitioning || V.shot) return;
  }
  SR.avg += (ms - SR.avg)*.08;
  if(++SR.n < 60) return;
  if(SR.avg > (diving() ? 36 : 25) && SR.lvl < STAGE_RES.length - 1) SR.lvl++;
  else if(SR.avg < (diving() ? 23 : 18) && SR.n > 240 && SR.lvl > 0) SR.lvl--;
  else return;
  SR.memo[SR.key] = SR.lvl;
  SR.n = 0; SR.avg = 16; resetStage();
}
/* samples per pixel for the supersampled fractals: 4 only where pixels are big
   (1× screens at full resolution); on Retina and phones the pixels are already tiny */
const aaFor = (c, top = true) => top && c.width/Math.max(1, c.clientWidth) < 1.25 ? 4 : 1;
function resetStage(){
  if(!V.cv) return;
  const p = V.mode === 'piece' ? P[V.i] : null;
  if(diving()){
    // Work in actual pixels per CSS pixel. Apply the display DPR exactly once,
    // independently of the gallery's graphics budget. Auto ranges from HD to 4K.
    const area = Math.max(1, V.cv.clientWidth * V.cv.clientHeight);
    const high = Math.min(devicePixelRatio || 1, Math.sqrt(3840 * 2160 / area));
    const low = Math.min(high, Math.max(1, Math.sqrt(1920 * 1080 / area)));
    const cap = dive.nativeSize || V.shot ? Infinity : Math.max(low, high * STAGE_RES[SR.lvl]);
    fit(V.cv, 1, cap);
    $('diveSize').value = V.cv.width + '×' + V.cv.height;
    dive.invalidate();
    return;
  }
  const scale = !p || p.gl ? STAGE_RES[SR.lvl] : Math.max(.7, qs().s);
  fit(V.cv, scale);
  if(V.x){ V.x.fillStyle = '#08040f'; V.x.fillRect(0, 0, V.cv.width, V.cv.height); V.s = {}; p.init && p.init(V.s); }
}
/* old canvas stays on top and fades out while the new one starts underneath */
function retire(){
  if(!V.cv) return;
  const old = V.cv, g = V.g; V.cv = V.g = V.x = null;
  old.classList.add('leaving'); requestAnimationFrame(() => old.style.opacity = 0);
  setTimeout(() => { g?.destroy(); old.remove(); }, 950);
}
/* ---- shareable links: every piece has its own #address, the mixer is #kaleidoscope */
P.forEach(p => p.slug = slugOf(p.name));
function hashTarget(){
  const h = location.hash.slice(1);
  const scene = diveIndex(h);
  if(scene >= 0) return {scene};
  return h === 'kaleidoscope' ? 'mixer' : P.findIndex(p => p.slug === h);
}
let hashBefore = '';
function setHash(){
  const hash = diving() ? dive.hash : V.mode === 'mixer' ? 'kaleidoscope' : P[V.i].slug;
  history.replaceState(null, '', '#' + hash);
}
const dive = createDive({store, setHash, close:closeStage, save:saveFrame, copy:copyLink, resize:resetStage});
let sequence = allPieces;
function stepStage(step){
  if(diving()) dive.go(step);
  else if(V.mode === 'piece'){
    const pos = (sequence.indexOf(V.i) + step + sequence.length) % sequence.length;
    mount(sequence[pos], true);
  }
}
/* ---- slideshow: next piece every 40 s, with a progress line along the bottom */
const SLIDE_MS = 40000;
let slide = !!store.get('slideshow');
function setSlide(v){ slide = v; store.set('slideshow', v); $('sAuto').setAttribute('aria-pressed', v); stage.classList.toggle('sliding', v); V.nextAt = performance.now() + SLIDE_MS; }
/* ---- info panel can be hidden (I) */
function setInfo(v){ stage.classList.toggle('noinfo', !v); $('sInfoBtn').setAttribute('aria-pressed', v); store.set('info', v); }
function mount(i, fadeIn = false){
  fadeIn ? retire() : dropCanvas();
  $('sFig').querySelectorAll('.glfail').forEach(n => n.remove());
  const cv = document.createElement('canvas'); $('sFig').prepend(cv); V.cv = cv;
  if(diving()){
    V.g = glPiece(cv, DIVE_SHADER, 'fullscreen: dive', {direct:true});
    if(!V.g) glFail($('sFig'));
    dive.open(i, cv, !!V.g);
    stageRes(dive.hash);
    resetStage();
    return;
  } else if(V.mode === 'mixer'){
    V.g = glPiece(cv, BG_FRAG, 'fullscreen: kaleidoscope', {direct:true}); if(!V.g) glFail($('sFig')); cv.setAttribute('aria-label', 'Kaleidoscope, animated');
    $('sCat').textContent = 'Mixer'; $('sPos').textContent = ''; $('sTitle').textContent = 'Kaleidoscope';
    $('sEq').textContent = 'One formula, every pixel, 60 times a second'; $('sRo').textContent = '';
  } else {
    V.i = (i + P.length) % P.length; const p = P[V.i];
    if(p.gl){ V.g = glPiece(cv, p.gl, 'fullscreen: ' + p.name, {direct:true}); if(!V.g) glFail($('sFig')); } else V.x = cv.getContext('2d');
    cv.setAttribute('aria-label', `${p.name}, animated`);
    if(!sequence.includes(V.i)) sequence = allPieces;
    $('sCat').textContent = p.cat; $('sPos').textContent = `${sequence.indexOf(V.i) + 1} / ${sequence.length}`;
    $('sPrev').disabled = $('sNext').disabled = $('sAuto').disabled = sequence.length === 1;
    $('sTitle').textContent = p.name; $('sEq').innerHTML = p.eq; V.roT = 0;
    $('sNote').textContent = p.note; $('sAbout').open = false;
    $('sAbout').parentElement.scrollTop = 0;
    V.nextAt = performance.now() + SLIDE_MS;
    setStagePiece(p.slug);
  }
  stageRes(V.mode === 'mixer' ? 'mixer' : P[V.i].slug);
  resetStage();
  setHash();
}
function openStage(mode, i = 0, from = null){
  if(!isOpen()) V.back = from || document.activeElement;
  if(diving()) dive.hide();
  V.mode = mode;
  if(mode === 'piece') sequence = filtered;
  if(hashTarget() === -1) hashBefore = location.hash;
  stage.hidden = false; stage.classList.toggle('mixing', mode === 'mixer');
  stage.classList.toggle('diving', mode === 'dive');
  stage.setAttribute('aria-labelledby', diving() ? 'diveTitle' : 'sTitle');
  behindStage.forEach(el => el.inert = true);
  stage.focus({preventScroll:true});
  document.documentElement.classList.add('staged');
  mount(i); wake(); swipeHint();
  const fs = stage.requestFullscreen || stage.webkitRequestFullscreen;   // iPhone has none: the stage still fills the window
  if(fs && !document.fullscreenElement){ try { const r = fs.call(stage, {navigationUI:'hide'}); r && r.catch && r.catch(() => {}); } catch(e) {} }
}
function closeStage(restoreHash = true){
  if(!isOpen()) return;
  if(diving()) dive.hide();
  stage.hidden = true; document.documentElement.classList.remove('staged');
  behindStage.forEach(el => el.inert = false);
  V.shot = null;
  clearTimeout(idleTimer); dropCanvas();
  stage.removeEventListener('pointerdown', goFullscreen);
  if(restoreHash) history.replaceState(null, '', location.pathname + location.search + hashBefore);
  const back = V.back;
  const refocus = () => { if(!isOpen()) back?.focus?.({preventScroll:true}); };
  if(document.fullscreenElement) document.exitFullscreen().then(refocus, refocus);
  else refocus();
}
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => {
  if(!(document.fullscreenElement || document.webkitFullscreenElement) && isOpen()) closeStage();   // Esc / browser exit
}));
function wake(e){
  if(controlsHidden && e?.type === 'pointermove') return;
  controlsHidden = false;
  stage.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(sleep, diving() ? 4200 : 2500);
}
function sleep(){
  if(diving() && (dive.panelOpen || !V.g)) return wake();
  if(V.mode === 'piece' && $('sAbout').open && !stage.classList.contains('noinfo')) return wake();
  if(stage.querySelector('.ui :focus-visible, .ui:focus-visible, .ui :active') ||
    (matchMedia('(hover:hover)').matches && stage.querySelector('.ui:hover'))) return wake();
  stage.classList.add('idle');
}
['pointermove', 'pointerdown', 'keydown', 'wheel', 'focusin'].forEach(ev => stage.addEventListener(ev, wake, {passive:true}));
new ResizeObserver(resetStage).observe($('sFig'));
$('sPrev').addEventListener('click', () => stepStage(-1));
$('sNext').addEventListener('click', () => stepStage(1));
$('sExit').addEventListener('click', closeStage);

/* ---- save as wallpaper: shader pieces are re-rendered at full screen resolution;
   drawn pieces (which build up over time) are saved exactly as they are on screen */
function download(canvas, name){
  canvas.toBlob(b => { if(!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
}
function saveFrame(){
  if(!V.cv) return;
  if(diving()){
    if(!V.g || V.g.broken) return;
    V.shot = () => {
      download(V.cv, `martipy-dive-${dive.slug}.png`);
      resetStage();
      $('diveSave').textContent = 'Saved ✓';
      setTimeout(() => $('diveSave').textContent = 'Save image', 1600);
    };
    resetStage();
    return;
  }
  const d = Math.min(devicePixelRatio || 1, 2), W = Math.round(V.cv.clientWidth*d), H = Math.round(V.cv.clientHeight*d);
  const flash = () => { const b = $('sSave').querySelector('span'); b.textContent = 'Saved ✓'; setTimeout(() => b.textContent = 'Save', 1600); };
  if(V.mode === 'piece' && P[V.i].gl){
    const p = P[V.i], c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = glPiece(c, p.gl, 'save', {direct:true}); if(!g) return; g.draw({R:[W, H], T:V.lastT ?? 0, A:4});   // a still image: always the smoothest edges
    download(c, `martipy-${p.slug}.png`); g.destroy(); flash();
  } else if(V.mode === 'mixer' && V.lastBg){
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = glPiece(c, BG_FRAG, 'save', {direct:true}); if(!g) return; g.draw(V.lastBg(c)); download(c, 'martipy-kaleidoscope.png'); g.destroy(); flash();
  } else {
    V.shot = () => { download(V.cv, `martipy-${P[V.i].slug}.png`); flash(); };
  }
}
$('sSave').addEventListener('click', saveFrame);

/* ---- header: frosted once scrolled, highlights the section you're in, menu on phones */
{
  const hdr = document.querySelector('header'), nav = $('mainNav'), btn = $('menuBtn');
  const setMenu = open => { hdr.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); };
  addEventListener('scroll', () => hdr.classList.toggle('scrolled', scrollY > 30), {passive:true});
  btn.addEventListener('click', () => setMenu(!hdr.classList.contains('open')));
  nav.addEventListener('click', e => { if(e.target.closest('a')) setMenu(false); });
  $('diveOpen').addEventListener('click', e => {
    if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); setMenu(false);
    openStage('dive', 0, e.currentTarget);
  });
  addEventListener('pointerdown', e => { if(hdr.classList.contains('open') && !e.target.closest('header')) setMenu(false); });
  addEventListener('keydown', e => { if(e.key === 'Escape' && hdr.classList.contains('open')){ setMenu(false); btn.focus(); } });
  const spy = new IntersectionObserver(es => es.forEach(e => {
    if(!e.isIntersecting) return;
    nav.querySelectorAll('a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + e.target.id ? 'true' : 'false'));
  }), {rootMargin:'-45% 0px -50% 0px'});
  ['gallery', 'mixer', 'radio', 'why', 'love'].forEach(id => { const el = document.getElementById(id); el && spy.observe(el); });
}

/* ---- first fullscreen visit on a touch screen: say you can swipe */
function swipeHint(){
  if(!matchMedia('(pointer: coarse)').matches || V.mode !== 'piece') return;
  try { if(localStorage.getItem('sa_swipehint')) return; localStorage.setItem('sa_swipehint', '1'); } catch(e) {}
  const h = $('sHint'); h.hidden = false; setTimeout(() => h.hidden = true, 5000);
}

/* Capture the state before the wake listener runs. A tap on hidden controls
   should bring them back, even if the canvas received the pointerdown. */
{
  let gesture;
  stage.addEventListener('pointerdown', e => {
    gesture = null;
    if(!e.isPrimary || e.button !== 0 || e.target.closest('.ui')) return;
    gesture = {x:e.clientX, y:e.clientY, time:performance.now(), id:e.pointerId,
      hide:diving() && !!V.g && !stage.classList.contains('idle') && !dive.panelOpen};
  }, {capture:true});
  stage.addEventListener('pointerup', e => {
    if(!gesture || gesture.id !== e.pointerId) return;
    const {x, y, time, hide} = gesture;
    gesture = null;
    const dx = e.clientX - x, dy = e.clientY - y;
    if(e.pointerType === 'touch' && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)*1.4 && performance.now() - time < 800){
      stepStage(dx < 0 ? 1 : -1);
    } else if(hide && Math.hypot(dx,dy) < 7){
      controlsHidden = true;
      clearTimeout(idleTimer);
      stage.classList.add('idle');
    }
  });
  stage.addEventListener('pointercancel', () => gesture = null);
}
$('sAuto').addEventListener('click', () => setSlide(!slide));
$('sInfoBtn').addEventListener('click', () => setInfo(stage.classList.contains('noinfo')));
async function copyLink(b){
  try { await navigator.clipboard.writeText(location.href); b.textContent = 'Link copied ✓'; }
  catch(e) { b.textContent = location.href; }
  setTimeout(() => b.textContent = 'Copy link', 1800);
}
$('sCopy').addEventListener('click', e => copyLink(e.currentTarget));
const goFullscreen = () => { const fs = stage.requestFullscreen || stage.webkitRequestFullscreen; if(fs && !document.fullscreenElement){ try { const r = fs.call(stage); r && r.catch && r.catch(() => {}); } catch(e) {} } };
setSlide(slide); setInfo(store.get('info') !== false);
/* opening a shared link: no click has happened, so the browser won't allow real
   fullscreen yet; the piece fills the window and F (or the first click) goes fullscreen */
function openFromHash(){
  const k = hashTarget();
  if(typeof k === 'object') openStage('dive', k.scene);
  else if(k === 'mixer') openStage('mixer');
  else if(k >= 0){ if(isOpen() && V.mode === 'piece') mount(k, true); else openStage('piece', k); }
  else if(isOpen()) closeStage(false);
  if(isOpen() && !document.fullscreenElement && !diving()) stage.addEventListener('pointerdown', goFullscreen, {once:true});
}
addEventListener('hashchange', openFromHash);
if(hashTarget() !== -1) openFromHash();
initLikes();
$('mixOpen').addEventListener('click', e => openStage('mixer', 0, e.currentTarget));

/* ---------- mixer ---------- */
const sliders = ['F', 'W', 'S', 'Z', 'H'];
function syncUI(){
  sliders.forEach(k => { $(k).value = S[k]; $('o' + k).textContent = k === 'F' ? S.F : (+S[k]).toFixed(2); });
  $('bpm').textContent = Math.round(S.bpm);
  $('pulseBtn').setAttribute('aria-pressed', S.pulse);
  $('calmBtn').setAttribute('aria-pressed', S.calm);
  $('tripBtn').setAttribute('aria-pressed', S.trip);
  document.documentElement.classList.toggle('trip', S.trip);
  const n = S.F;
  $('liveEq').textContent = `θ ↦ |θ mod 2π/${n} − π/${n}|`;
  $('liveSub').textContent = `${n}-fold kaleidoscope · warp ${(+S.W).toFixed(2)} · log-polar tunnel`;
  $('fx').innerHTML = `θ′ = |θ mod 2π/${n} − π/${n}|<br>z = ${(+S.Z).toFixed(2)}·r·e<sup>iθ′</sup> + 0.15·(2 log r − 0.6t)<br>z ← 1.18·(z + ${(.6*S.W).toFixed(2)}·sin(z̄·k + t)) &nbsp;×6<br>colour = ½ + ½·cos 2π(v + ${(+S.H).toFixed(2)} + (0, ⅓, ⅔))`;
  store.set('mix', {F:S.F, W:S.W, S:S.S, Z:S.Z, H:S.H, bpm:S.bpm, pulse:S.pulse});
}
sliders.forEach(k => $(k).addEventListener('input', e => { S[k] = +e.target.value; syncUI(); }));
let taps = [];
$('tap').addEventListener('click', () => { const now = performance.now(); taps = taps.filter(x => now - x < 3000); taps.push(now);
  if(taps.length > 1){ const iv = (taps[taps.length-1] - taps[0])/(taps.length - 1); S.bpm = Math.min(220, Math.max(40, 60000/iv)); S.beat0 = now; syncUI(); } });
$('pulseBtn').addEventListener('click', () => { S.pulse = !S.pulse; syncUI(); });
$('rnd').addEventListener('click', () => { S.F = 2 + Math.floor(Math.random()*15); S.W = +(Math.random()*1.5).toFixed(2); S.Z = +(.6 + Math.random()*3).toFixed(2); S.H = +Math.random().toFixed(2); syncUI(); });
$('reset').addEventListener('click', () => { Object.assign(S, DEF); syncUI(); });
const setTrip = v => { S.trip = v; if(v) S.calm = false; syncUI(); };
const setCalm = v => { S.calm = v; if(v) S.trip = false; syncUI(); };
$('tripBtn').addEventListener('click', () => setTrip(!S.trip));
$('calmBtn').addEventListener('click', () => setCalm(!S.calm));

/* ---------- render loop ---------- */
let last = performance.now(), clock = 0, frameNo = 0;
/* watch real frame times; step quality down if the device is struggling */
let ftAvg = 16, ftFrames = 0;
function setQuality(q){
  Q = q; setDprCap(QS[Q].dpr);
  P.forEach(p => p.reset()); resetStage();
  console.info(`[martipy] quality level ${Q}`);
}
function watchFrame(ms){
  if(qForced !== null || document.hidden || ms > 250) return;   // ignore tab switches and stalls
  ftAvg += (ms - ftAvg)*.05; ftFrames++;
  if(ftFrames > 150 && ftAvg > 25 && Q > 0){ setQuality(Q - 1); ftFrames = 0; ftAvg = 16; }
}
/* one broken piece must not stop the loop (and freeze every other piece) */
const failed = new Set();
function drawPiece(p, c, g, x, s, t, A = 1){
  try { if(g) g.draw({R:[c.width, c.height], T:t, A}); else if(x) p.frame(x, c.width, c.height, t, s); }
  catch(err){ if(!failed.has(p.name)){ failed.add(p.name); console.error(`[martipy] ${p.name}:`, err); } }
}
function loop(now){
  if(isOpen() && V.cv) watchStage(now - last);
  else watchFrame(now - last);
  const dt = Math.max(0, Math.min(.05, (now - last)/1000)); last = now;   // the first rAF stamp can predate `last`
  const mult = S.calm ? .18 : S.trip ? 1.9 : 1;
  clock += dt*S.S*mult;
  mouse.x += (mouse.tx - mouse.x)*.05; mouse.y += (mouse.ty - mouse.y)*.05;
  let pulse = 0;
  if(S.pulse && S.playing && !S.calm){ const ph = (((now - (S.beat0 || 0))/1000)*S.bpm/60) % 1; pulse = Math.exp(-ph*5); }
  const bgU = c => ({R:[c.width, c.height], M:[mouse.x, mouse.y], T:clock, F:S.F, W:S.W*(S.trip ? 1.35 : 1), Z:S.Z, H:S.H, P:pulse});
  const pt = clock*1.4;
  if(isOpen() && V.cv){
    /* fullscreen gets the whole frame budget; the page behind is covered */
    if(diving()){
      dive.draw(V.g, dt, mult);
      if(V.g?.broken){ V.g.destroy(); V.g = null; glFail($('sFig')); dive.setAvailable(false); wake(); }
    }
    else if(V.mode === 'mixer'){ V.g && V.g.draw(bgU(V.cv)); V.lastBg = bgU; if(V.g && V.g.broken){ V.g = null; glFail($('sFig')); } }
    else {
      if(slide && sequence.length > 1){ const left = V.nextAt - now; $('sProg').style.transform = `scaleX(${Math.min(1, 1 - left/SLIDE_MS).toFixed(4)})`; if(left <= 0) stepStage(1); }
      const p = P[V.i]; drawPiece(p, V.cv, V.g, V.x, V.s, pt, aaFor(V.cv, SR.lvl === 0)); V.lastT = pt;
      if(V.g && V.g.broken){ V.g = null; glFail($('sFig')); }
      if(!V.roT || now - V.roT > 120){ $('sRo').textContent = p.ro(pt, V.s); V.roT = now; }
    }
  } else {
    if(bg){ fit(bgc, .55*qs().s); bg.draw(bgU(bgc)); if(bg.broken) noBg(); }
    drawCover(now);
    frameNo++;
    P.forEach((p, i) => { if(!p.vis) return;
      if(qs().every > 1 && (frameNo + i) % qs().every) return;   // lower levels: cards take turns
      drawPiece(p, p.cv, p.g, p.x, p.s, pt, aaFor(p.cv));
      if(p.g && p.g.broken){ p.g = null; glFail(p.cv.parentElement); }
      if(!p.roT || now - p.roT > 120){ $('ro' + i).textContent = p.ro(pt, p.s); p.roT = now; } });
  }
  if(V.shot){ const take = V.shot; V.shot = null; take(); }   // grab the canvas right after drawing (WebGL clears it later)
  $('fxRo').textContent = `t = ${clock.toFixed(1)} · pulse ${pulse.toFixed(2)} · ${Math.round(S.bpm)} BPM`;
  requestAnimationFrame(loop);
}
syncUI();
requestAnimationFrame(loop);

/* ---------- YouTube radio ---------- */
const BUILT_IN = [
  {n:'Psychill Mixes', d:'Psybient, psychill and slow trance sets', id:'PLcf5SPc4Du5Pc_RrhZ4U7w5gHu7UIQMWR', c:'#c8ff3d,#59d8ff'},
  {n:'Cosmicleaf Sessions', d:'Psychedelic chill-out and downtempo DJ sets', id:'PLAx6e11jdlk-pa3a9Qjyj2Dibz7fIBErm', c:'#ff3fa4,#7a3cff'},
  {n:'Psychedelic Desert', d:'Dreamy lo-fi with world textures', id:'PL6t8kjRUrPXc0CgDWLynM52FZ3F3W3Wxf', c:'#ffb13d,#ff3fa4'},
  {n:'Chillwave Haze', d:'Psychedelic chillwave songs', id:'PLRZlMhcYkA2G6NZTMuKI7evIgYaNHCcZt', c:'#59d8ff,#ff3fa4'},
  {n:'Ambient Psybient', d:'Ambient, psybient and downtempo mixes', id:'PLEabOUFJ9Bx2SCDuYLRTDoAG1-v6Gejfb', c:'#7a3cff,#c8ff3d'},
  {n:'60s Deep Psych', d:'Garage-psych deep cuts from the 1960s', id:'PLZb9iFHemXQIjfBGRzE9a5Tb_TyZxT9CA', c:'#ff7a1a,#c8ff3d'}
];
const SAVED_COLOURS = ['#ffffff,#ff3fa4', '#c8ff3d,#ff7a1a', '#59d8ff,#c8ff3d', '#ff3fa4,#ffb13d'];
const parseList = v => (v.match(/[?&]list=([A-Za-z0-9_-]+)/) || v.match(/^([A-Za-z0-9_-]{12,})$/) || [])[1];

/* localStorage: sa_lists = playlists the visitor added, sa_pref = the one to play on
   arrival (☆), sa_last = whatever was playing last (used when nothing is starred) */
let saved = (store.get('lists') || []).filter(s => s && parseList(s.id || ''));
const legacy = store.get('own');           // older single "My playlist" slot
if(legacy && !saved.some(s => s.id === legacy)){ saved.push({id:legacy, n:'My playlist', d:'Added by you'}); store.set('lists', saved); }
try { localStorage.removeItem('sa_own'); localStorage.removeItem('sa_st'); } catch(e) {}
let pref = store.get('pref');
const all = () => [...BUILT_IN, ...saved.map((s, i) => ({...s, c:SAVED_COLOURS[i % SAVED_COLOURS.length], mine:true}))];
const find = id => all().find(s => s.id === id);
let curId = (find(pref) || find(store.get('last')) || BUILT_IN[0]).id;

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
function drawStations(focus){
  const list = all();
  $('stations').innerHTML = list.map(s => `<div class="st" data-id="${s.id}" aria-current="${s.id === curId}">`
    + `<button class="st-play" type="button"><i style="background:linear-gradient(135deg,${s.c})"></i><span><b></b><small></small></span></button>`
    + `<button class="st-star" type="button" aria-pressed="${s.id === pref}">${STAR}</button>`
    + (s.mine ? '<button class="st-del" type="button">×</button>' : '') + '</div>').join('');
  [...$('stations').children].forEach((row, i) => {
    const s = list[i];
    row.querySelector('b').textContent = s.n;
    row.querySelector('small').textContent = s.id === pref ? '★ Plays every time you open Martipy' : s.d;
    row.querySelector('.st-play').setAttribute('aria-label', `Play ${s.n}`);
    row.querySelector('.st-star').setAttribute('aria-label', `Play ${s.n} every time I open Martipy`);
    row.querySelector('.st-star').title = s.id === pref ? 'Preferred: plays on arrival. Click to unset.' : 'Play this every time I open Martipy';
    const del = row.querySelector('.st-del'); if(del) del.setAttribute('aria-label', `Remove ${s.n}`);
  });
  markCurrent();
  if(focus) $('stations').querySelector(`[data-id="${focus[0]}"] ${focus[1]}`)?.focus();
}
function markCurrent(){
  [...$('stations').children].forEach(r => r.setAttribute('aria-current', r.dataset.id === curId));
  $('station').textContent = $('sRStation').textContent = find(curId)?.n || 'My playlist';
}
const note = msg => { $('ownMsg').textContent = msg; };
drawStations();

$('stations').addEventListener('click', e => {
  const row = e.target.closest('.st'); if(!row) return;
  const id = row.dataset.id, s = find(id);
  if(e.target.closest('.st-star')){
    pref = pref === id ? null : id; store.set('pref', pref); drawStations([id, '.st-star']);
    note(pref ? `“${s.n}” will play every time you open Martipy.` : 'No preferred playlist: Martipy will play whatever you listened to last.');
  } else if(e.target.closest('.st-del')){
    saved = saved.filter(x => x.id !== id); store.set('lists', saved);
    if(pref === id){ pref = null; store.set('pref', null); }
    drawStations(); note(`Removed “${s.n}”.`);
  } else if(e.target.closest('.st-play')) playStation(id);
});
$('own').addEventListener('submit', async e => {
  e.preventDefault();
  const id = parseList($('ownUrl').value.trim());
  if(!id){ note('That doesn’t look like a playlist link. It should contain “list=”.'); return; }
  $('ownUrl').value = '';
  if(find(id)){ note('That playlist is already in your list, so here it is.'); playStation(id); return; }
  const entry = {id, n:'My playlist', d:'Added by you'};
  saved.push(entry); store.set('lists', saved); drawStations(); playStation(id);
  note('Saved to your stations. Tap ☆ to play it every time you open Martipy.');
  try {   // name it after the real playlist
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/playlist?list=' + id));
    if(r.ok){ const j = await r.json(); entry.n = String(j.title || entry.n).slice(0, 70); entry.d = j.author_name ? `Added by you · ${String(j.author_name).slice(0, 40)}` : entry.d; store.set('lists', saved); drawStations(); markCurrent(); }
    else note('Saved, but YouTube says this playlist is private or doesn’t exist, so it may not play.');
  } catch(err) {}
});

/* Player. YouTube's loadPlaylist() and cuePlaylist() keep playing the previously
   requested playlist, so every station change builds a fresh player instead. */
let yt = null, ready = false, gen = 0, apiReady = false, firstPlayer = true;
let mutedAuto = false, userMuted = false, radioFailed = false;
function trackTitle(text){
  $('title').textContent = $('sRTitle').textContent = text;
}
const forceMuted = new URLSearchParams(location.search).has('muted');   // ?muted forces the muted-start path, for testing
function playStation(id){
  mutedAuto = false;
  curId = id; store.set('last', id); markCurrent();
  trackTitle('Tuning in…');
  if(apiReady) makePlayer(id);
}
function makePlayer(listId){
  const my = ++gen; ready = radioFailed = false;
  let blocked = 0, skipTimer;
  function unavailable(){
    if(my !== gen) return;
    radioFailed = true;
    setPlaying(false);
    trackTitle('Unavailable');
    $('ytMsg').hidden = false;
    $('ytMsg').textContent = location.protocol === 'file:' ? 'Run “npm run dev” to play YouTube audio.' :
      'YouTube couldn’t play this station. Retry or choose another playlist.';
  }
  trackTitle('Tuning in…');
  setPlaying(false);
  if(yt){ try { yt.destroy(); } catch(e) {} yt = null; }
  const host = document.createElement('div'); host.id = 'yt';
  const old = $('yt'); old ? old.replaceWith(host) : $('screen').prepend(host);
  $('ytMsg').textContent = 'Tuning in…'; $('ytMsg').hidden = false;
  const vars = {listType:'playlist', list:listId, playsinline:1, rel:0, autoplay:1};
  if(location.protocol.startsWith('http')) vars.origin = location.origin;
  yt = new YT.Player('yt', {width:'100%', height:'100%', playerVars:vars, events:{
    onReady(){
      if(my !== gen) return;
      ready = true; $('ytMsg').hidden = true; yt.setVolume(+$('vol').value);
      autoStart(my);
    },
    onStateChange(e){
      if(my !== gen) return;
      const live = e.data === YT.PlayerState.PLAYING;
      if(live){
        clearTimeout(skipTimer);
        blocked = 0; radioFailed = false;
        $('ytMsg').hidden = true;
      }
      setPlaying(live || e.data === YT.PlayerState.BUFFERING && S.playing);
    },
    onError(e){
      if(my !== gen) return;
      clearTimeout(skipTimer);
      if([101,150,100].includes(e.data) && ++blocked < 3){
        trackTitle('Skipping…');
        skipTimer = setTimeout(() => {
          if(my !== gen) return;
          // A blocked playlist sometimes never reports another state.
          skipTimer = setTimeout(unavailable, 6500);
          yt.nextVideo();
        }, 800);
        return;
      }
      unavailable();
    }
  }});
}
/* If autoplay is blocked, offer sound inside the existing radio controls.
   Interacting with the artwork should never unexpectedly turn on audio. */
function autoStart(my){
  const startMuted = mutedAuto || userMuted || (forceMuted && firstPlayer);
  firstPlayer = false;
  startMuted ? yt.mute() : yt.unMute();
  yt.playVideo();
  if(startMuted){ if(!userMuted){ mutedAuto = true; } updateMuteUI(); return; }
  setTimeout(() => {
    if(my !== gen || !ready || radioFailed) return;
    const st = yt.getPlayerState();
    const playing = st === YT.PlayerState.PLAYING || st === YT.PlayerState.BUFFERING;
    if(playing && !yt.isMuted()) return;               // YouTube can also remember a muted state between visits
    mutedAuto = true; yt.mute(); yt.playVideo(); updateMuteUI();
  }, 1500);
}
function updateMuteUI(){
  $('mute').style.opacity = (mutedAuto || userMuted) ? .5 : 1;
  $('mute').setAttribute('aria-label', mutedAuto || userMuted ? 'Unmute' : 'Mute');
  updatePlayer();
}
function unlockSound(){
  if(!mutedAuto || !ready) return;
  yt.unMute(); yt.setVolume(+$('vol').value); mutedAuto = false;
  if(!S.playing) yt.playVideo();
  updateMuteUI();
}

const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s/3600), m = Math.floor(s/60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const PLAY = '<path d="M7 4v16l13-8z"/>', PAUSE = '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';
const SOUND = '<path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 8q4 4 0 8M19 5q7 7 0 14" fill="none" stroke="currentColor" stroke-width="2"/>';
const RETRY = '<path d="M4 11a8 8 0 1 1 1 5M4 4v7h7" fill="none" stroke="currentColor" stroke-width="2"/>';
function setPlaying(v){
  S.playing = v;
  if(v && !S.beat0) S.beat0 = performance.now();
  updatePlayer();
}
function updatePlayer(){
  const label = radioFailed ? 'Retry radio' : mutedAuto ? 'Turn on radio sound' : S.playing ? 'Pause radio' : 'Play radio';
  $('playIco').innerHTML = $('sRIco').innerHTML = radioFailed ? RETRY : mutedAuto ? SOUND : S.playing ? PAUSE : PLAY;
  for(const b of [$('play'), $('sRPlay')]){
    b.setAttribute('aria-label', label);
    b.title = label;
  }
  $('bar').classList.toggle('playing', S.playing && !mutedAuto && !userMuted);
  $('heroPlay').textContent = radioFailed ? '↻ Retry radio' : mutedAuto ? '🔊 Turn the sound on' : S.playing ? '❚❚ Pause the radio' : '▶ Start the radio';
}
function toggle(){
  if(radioFailed) return playStation(curId);
  if(!ready){ trackTitle('Loading…'); return; }
  if(mutedAuto) return unlockSound();
  S.playing ? yt.pauseVideo() : yt.playVideo();
}
$('play').addEventListener('click', toggle);
$('sRPlay').addEventListener('click', toggle);
$('sRNext').addEventListener('click', () => ready && yt.nextVideo());
$('sRPrev').addEventListener('click', () => ready && yt.previousVideo());
$('heroPlay').addEventListener('click', toggle);
$('next').addEventListener('click', () => ready && yt.nextVideo());
$('prev').addEventListener('click', () => ready && yt.previousVideo());
$('vol').addEventListener('input', e => { userMuted = mutedAuto = false; if(ready){ yt.setVolume(+e.target.value); yt.unMute(); } updateMuteUI(); });
$('mute').addEventListener('click', () => {
  if(!ready) return;
  if(mutedAuto) return unlockSound();
  userMuted = !yt.isMuted(); userMuted ? yt.mute() : yt.unMute(); updateMuteUI();
});
let seeking = false;
$('seek').addEventListener('input', () => seeking = true);
$('seek').addEventListener('change', e => { if(ready){ const d = yt.getDuration(); d && yt.seekTo(d*e.target.value/1000, true); } seeking = false; });
setInterval(() => {
  if(!ready || !yt || !yt.getDuration) return;
  const c = yt.getCurrentTime(), d = yt.getDuration();
  $('tCur').textContent = fmt(c); $('tDur').textContent = fmt(d);
  if(!seeking) $('seek').value = d ? c/d*1000 : 0;
  const t = yt.getVideoData && yt.getVideoData().title; if(t && S.playing) trackTitle(t);
}, 500);
addEventListener('keydown', e => {
  if((e.key !== 'Escape' && e.target.closest('input,select,textarea')) || e.metaKey || e.ctrlKey || e.altKey) return;
  if(isOpen()){
    if(diving() && dive.key(e.key)){ e.preventDefault(); return; }
    if(e.key === 'Escape'){ closeStage(); return; }
    if(V.mode === 'piece' && e.key === 'ArrowLeft'){ stepStage(-1); return; }
    if(V.mode === 'piece' && e.key === 'ArrowRight'){ stepStage(1); return; }
    if(V.mode === 'piece' && sequence.length > 1 && (e.key === 's' || e.key === 'S')){ setSlide(!slide); return; }
    if(e.key === 'i' || e.key === 'I'){ setInfo(stage.classList.contains('noinfo')); return; }
    if(V.mode === 'piece' && (e.key === 'l' || e.key === 'L')){ like(P[V.i].slug); return; }
    if(e.key === 'f' || e.key === 'F'){ goFullscreen(); return; }
    if(e.key === 'w' || e.key === 'W'){ saveFrame(); return; }
  }
  if(e.code === 'Space' && !e.target.closest('button,a,summary,[role=button]')){ e.preventDefault(); toggle(); }
  else if(e.key === 'n' || e.key === 'N'){ ready && yt.nextVideo(); }
  else if(e.key === 'p' || e.key === 'P'){ ready && yt.previousVideo(); }
  else if(e.key === 't' || e.key === 'T'){ setTrip(!S.trip); }
});
window.onYouTubeIframeAPIReady = () => { apiReady = true; makePlayer(curId); };
const ys = document.createElement('script'); ys.src = 'https://www.youtube.com/iframe_api';
ys.onerror = () => { $('ytMsg').textContent = 'Couldn’t reach YouTube. Check your connection and reload.'; };
document.head.appendChild(ys);
if(location.protocol === 'file:') $('ytMsg').textContent = 'Tip: YouTube refuses to play on pages opened straight from a file. Run “npm run dev” in this folder instead.';

/* ---------- ?debug: graphics report for this device ---------- */
if(new URLSearchParams(location.search).has('debug')){
  setTimeout(() => {
    const info = glInfo(), box = document.createElement('pre');
    box.className = 'debugbox';
    const bad = GL_REPORT.filter(r => r.status !== 'ok' && r.status !== 'closed');
    box.textContent = [
      'Martipy graphics report',
      `renderer: ${info.renderer || '—'}`, `vendor: ${info.vendor || '—'}`,
      `webgl: ${info.webgl}  ·  fragment highp: ${info.fragmentHighp}  ·  dpr: ${devicePixelRatio}`,
      `quality level: ${Q} of 2${qForced !== null ? ' (forced)' : ''}  ·  avg frame ${ftAvg.toFixed(1)} ms`,
      `graphics contexts in use: ${info.contexts}${info.lost ? ' (shared one LOST)' : ''}  ·  shader programs: ${info.programs ?? 0}`,
      `screen: ${innerWidth}×${innerHeight}  ·  background: ${document.documentElement.classList.contains('nobg') ? 'FALLBACK' : 'ok'}`,
      `shaders: ${GL_REPORT.length} made, ${bad.length} with problems`,
      ...bad.map(r => `  ✗ ${r.name}: ${r.status}${r.info ? ' (' + r.info.split('\n')[0] + ')' : ''}`),
      '', 'Screenshot this and send it over. Tap to close.',
    ].join('\n');
    box.addEventListener('click', () => box.remove());
    document.body.append(box);
  }, 4000);
}
