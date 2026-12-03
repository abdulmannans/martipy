import { glPiece, fit } from './gl.js';
import { PIECES as P } from './pieces.js';
import { initTitle } from './title.js';

/* Vercel Web Analytics. This is a plain-JS site, so we use inject() rather than the
   Next.js <Analytics /> component. Imported dynamically: Vite resolves it in dev and
   build, and when the raw source is served without a bundler (Valet at martipy.test)
   the import just fails quietly instead of breaking the page. */
import('@vercel/analytics').then(({ inject }) => inject()).catch(() => {});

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
const bgc = $('bg'); const bg = glPiece(bgc, BG_FRAG);
const mouse = {x:.5, y:.5, tx:.5, ty:.5};
addEventListener('pointermove', e => {mouse.tx = e.clientX / innerWidth; mouse.ty = e.clientY / innerHeight;}, {passive:true});

/* ---------- gallery ---------- */
const fsIco = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
$('count').textContent = P.length;
$('grid').innerHTML = P.map((p, i) => `<article class="card" data-i="${i}" data-cat="${p.cat}" tabindex="0" role="button" aria-label="Open ${p.name}"><div class="fig" id="fig${i}"><canvas id="cv${i}" aria-hidden="true"></canvas><span class="tag">${p.cat}</span><button class="fs" type="button" data-i="${i}" aria-label="Fullscreen ${p.name}">${fsIco}</button></div><div class="body"><h3>${p.name}</h3><div class="eq">${p.eq}</div><p>${p.note}</p><div class="ro" id="ro${i}"></div></div></article>`).join('');
P.forEach((p, i) => {
  p.cv = $('cv' + i); p.s = {}; p.vis = false;
  if(p.gl){ p.g = glPiece(p.cv, p.gl); } else { p.x = p.cv.getContext('2d'); }
  p.reset = () => { fit(p.cv, p.gl ? .75 : 1); if(p.x){ p.x.fillStyle = '#08040f'; p.x.fillRect(0, 0, p.cv.width, p.cv.height); p.init && p.init(p.s); } };
  p.reset();
});
const pieceRO = new ResizeObserver(es => es.forEach(e => { const p = P.find(q => q.cv.parentElement === e.target); if(p) p.reset(); }));
const pieceIO = new IntersectionObserver(es => es.forEach(e => { const p = P.find(q => q.cv.parentElement === e.target); if(p) p.vis = e.isIntersecting; }), {rootMargin:'100px'});
P.forEach(p => { pieceRO.observe(p.cv.parentElement); pieceIO.observe(p.cv.parentElement); });

const goFull = el => { try { document.fullscreenElement ? document.exitFullscreen() : (el.requestFullscreen || el.webkitRequestFullscreen).call(el); } catch(err) {} };
$('grid').addEventListener('click', e => {
  const b = e.target.closest('.fs'); if(b){ goFull($('fig' + b.dataset.i)); return; }
  const c = e.target.closest('.card'); if(c) openViewer(+c.dataset.i);
});
$('grid').addEventListener('keydown', e => {
  const c = e.target.closest('.card'); if(!c || e.target !== c) return;
  if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); e.stopPropagation(); openViewer(+c.dataset.i); }
});

/* category filter */
const cats = ['All', ...new Set(P.map(p => p.cat))];
$('chips').innerHTML = cats.map(c => `<button class="chip" type="button" data-c="${c}" aria-pressed="${c === 'All'}">${c} <small>${c === 'All' ? P.length : P.filter(p => p.cat === c).length}</small></button>`).join('');
$('chips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if(!b) return; const c = b.dataset.c;
  [...$('chips').children].forEach(x => x.setAttribute('aria-pressed', x === b));
  [...$('grid').children].forEach(card => card.hidden = c !== 'All' && card.dataset.cat !== c);
});

/* ---------- viewer (click a card) ---------- */
const dlg = $('viewer');
const V = {i:-1, cv:null, g:null, x:null, s:{}};
function dropCanvas(){ V.g?.destroy(); V.cv?.remove(); V.cv = V.g = V.x = null; }
function resetViewer(){ if(!V.cv) return; const p = P[V.i]; fit(V.cv, p.gl ? .6 : 1); if(V.x){ V.x.fillStyle = '#08040f'; V.x.fillRect(0, 0, V.cv.width, V.cv.height); V.s = {}; p.init && p.init(V.s); } }
function openViewer(i){
  i = (i + P.length) % P.length;
  dropCanvas();
  const p = P[i]; V.i = i;
  const cv = document.createElement('canvas'); cv.setAttribute('aria-label', `${p.name}, animated`);
  $('vFig').prepend(cv); V.cv = cv;
  if(p.gl) V.g = glPiece(cv, p.gl); else V.x = cv.getContext('2d');
  $('vCat').textContent = p.cat; $('vTitle').textContent = p.name; $('vEq').innerHTML = p.eq; $('vNote').textContent = p.note;
  $('vPos').textContent = `${i + 1} / ${P.length}`;
  if(!dlg.open) dlg.showModal();
  resetViewer();
}
new ResizeObserver(resetViewer).observe($('vFig'));
dlg.addEventListener('close', () => { dropCanvas(); const c = $('grid').children[V.i]; c && c.focus({preventScroll:true}); });
dlg.addEventListener('click', e => { if(e.target === dlg) dlg.close(); });
$('vClose').addEventListener('click', () => dlg.close());
$('vPrev').addEventListener('click', () => openViewer(V.i - 1));
$('vNext').addEventListener('click', () => openViewer(V.i + 1));
$('vFs').addEventListener('click', () => goFull($('vFig')));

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
let last = performance.now(), clock = 0;
function drawPiece(p, c, g, x, s, t){ if(g) g.draw({R:[c.width, c.height], T:t}); else if(x) p.frame(x, c.width, c.height, t, s); }
function loop(now){
  const dt = Math.min(.05, (now - last)/1000); last = now;
  const mult = S.calm ? .18 : S.trip ? 1.9 : 1;
  clock += dt*S.S*mult;
  mouse.x += (mouse.tx - mouse.x)*.05; mouse.y += (mouse.ty - mouse.y)*.05;
  let pulse = 0;
  if(S.pulse && S.playing && !S.calm){ const ph = (((now - (S.beat0 || 0))/1000)*S.bpm/60) % 1; pulse = Math.exp(-ph*5); }
  if(bg){ fit(bgc, .55); bg.draw({R:[bgc.width, bgc.height], M:[mouse.x, mouse.y], T:clock, F:S.F, W:S.W*(S.trip ? 1.35 : 1), Z:S.Z, H:S.H, P:pulse}); }
  const pt = clock*1.4;
  if(dlg.open && V.cv){
    /* the viewer gets the whole frame budget while it's open */
    const p = P[V.i]; drawPiece(p, V.cv, V.g, V.x, V.s, pt);
    if(!V.roT || now - V.roT > 120){ $('vRo').textContent = p.ro(pt, V.s); V.roT = now; }
  } else {
    P.forEach((p, i) => { if(!p.vis) return;
      drawPiece(p, p.cv, p.g, p.x, p.s, pt);
      if(!p.roT || now - p.roT > 120){ $('ro' + i).textContent = p.ro(pt, p.s); p.roT = now; } });
  }
  $('fxRo').textContent = `t = ${clock.toFixed(1)} · pulse ${pulse.toFixed(2)} · ${Math.round(S.bpm)} BPM`;
  requestAnimationFrame(loop);
}
syncUI();
requestAnimationFrame(loop);

/* ---------- YouTube radio ---------- */
const ST = [
  {n:'Psychill Mixes', d:'Psybient, psychill and slow trance sets', id:'PLcf5SPc4Du5Pc_RrhZ4U7w5gHu7UIQMWR', c:'#c8ff3d,#59d8ff'},
  {n:'Cosmicleaf Sessions', d:'Psychedelic chill-out and downtempo DJ sets', id:'PLAx6e11jdlk-pa3a9Qjyj2Dibz7fIBErm', c:'#ff3fa4,#7a3cff'},
  {n:'Psychedelic Desert', d:'Dreamy lo-fi with world textures', id:'PL6t8kjRUrPXc0CgDWLynM52FZ3F3W3Wxf', c:'#ffb13d,#ff3fa4'},
  {n:'Chillwave Haze', d:'Psychedelic chillwave songs', id:'PLRZlMhcYkA2G6NZTMuKI7evIgYaNHCcZt', c:'#59d8ff,#ff3fa4'},
  {n:'Ambient Psybient', d:'Ambient, psybient and downtempo mixes', id:'PLEabOUFJ9Bx2SCDuYLRTDoAG1-v6Gejfb', c:'#7a3cff,#c8ff3d'},
  {n:'60s Deep Psych', d:'Garage-psych deep cuts from the 1960s', id:'PLZb9iFHemXQIjfBGRzE9a5Tb_TyZxT9CA', c:'#ff7a1a,#c8ff3d'}
];
const own = store.get('own'); if(own) ST.push({n:'My playlist', d:'The link you pasted', id:own, c:'#ffffff,#ff3fa4'});
let cur = Math.min(store.get('st') ?? 0, ST.length - 1), yt = null, ready = false, wantPlay = false;
/* autoplay: browsers block sound until the visitor interacts, so we start muted
   if we have to and unmute on the first click, tap or key press anywhere */
let mutedAuto = false, unmutedAt = 0;
function drawStations(){
  $('stations').innerHTML = ST.map((s, i) => `<button class="st" type="button" data-i="${i}" aria-current="${i === cur}"><i style="background:linear-gradient(135deg,${s.c})"></i><span><b></b><small></small></span></button>`).join('');
  [...$('stations').children].forEach((b, i) => { b.querySelector('b').textContent = ST[i].n; b.querySelector('small').textContent = ST[i].d; });
  $('station').textContent = ST[cur].n;
}
drawStations();
function loadStation(i){
  cur = i; store.set('st', i); drawStations();
  if(ready){ yt.loadPlaylist({list:ST[i].id, listType:'playlist', index:0}); } else wantPlay = true;
}
$('stations').addEventListener('click', e => { const b = e.target.closest('.st'); if(b) loadStation(+b.dataset.i); });
$('own').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('ownUrl').value.trim(); const m = v.match(/[?&]list=([A-Za-z0-9_-]+)/) || v.match(/^([A-Za-z0-9_-]{12,})$/);
  if(!m){ $('ownMsg').textContent = 'That doesn’t look like a playlist link. It should contain “list=”.'; return; }
  store.set('own', m[1]);
  const at = ST.findIndex(s => s.n === 'My playlist');
  if(at >= 0) ST[at].id = m[1]; else ST.push({n:'My playlist', d:'The link you pasted', id:m[1], c:'#ffffff,#ff3fa4'});
  $('ownMsg').textContent = 'Saved as “My playlist”.'; $('ownUrl').value = '';
  loadStation(at >= 0 ? at : ST.length - 1);
});
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s/3600), m = Math.floor(s/60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const PLAY = '<path d="M7 4v16l13-8z"/>', PAUSE = '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';
function setPlaying(v){ S.playing = v; if(v && !S.beat0) S.beat0 = performance.now(); $('playIco').innerHTML = v ? PAUSE : PLAY; $('play').setAttribute('aria-label', v ? 'Pause' : 'Play'); $('bar').classList.toggle('playing', v); updateHero(); }
function updateHero(){ $('heroPlay').textContent = mutedAuto ? '🔊 Turn the sound on' : S.playing ? '❚❚ Pause the radio' : '▶ Start the radio'; $('soundPill').hidden = !mutedAuto; }
function toggle(){
  if(performance.now() - unmutedAt < 800) return; // this gesture already turned the sound on
  if(!ready){ wantPlay = true; $('title').textContent = 'Loading the player…'; return; }
  S.playing ? yt.pauseVideo() : yt.playVideo();
}
function unlockSound(){
  if(!mutedAuto || !ready) return;
  yt.unMute(); yt.setVolume(+$('vol').value); mutedAuto = false; unmutedAt = performance.now();
  if(!S.playing) yt.playVideo();
  $('mute').style.opacity = 1; updateHero();
}
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, unlockSound, {capture:true}));
/* ?muted in the URL forces the muted-start path, for testing */
const forceMuted = new URLSearchParams(location.search).has('muted');
function autoStart(){
  if(!forceMuted) yt.unMute();
  yt.playVideo();
  setTimeout(() => {
    const st = yt.getPlayerState();
    const playing = st === YT.PlayerState.PLAYING || st === YT.PlayerState.BUFFERING;
    /* YouTube remembers a muted state between visits, so it can be "playing" yet silent */
    if(playing && !yt.isMuted() && !forceMuted) return;
    mutedAuto = true; yt.mute(); yt.playVideo(); $('mute').style.opacity = .45; updateHero();
  }, 1500);
}
$('play').addEventListener('click', toggle);
$('heroPlay').addEventListener('click', toggle);
$('next').addEventListener('click', () => ready && yt.nextVideo());
$('prev').addEventListener('click', () => ready && yt.previousVideo());
$('vol').addEventListener('input', e => { if(ready){ yt.setVolume(+e.target.value); yt.unMute(); } });
$('mute').addEventListener('click', () => { if(!ready || performance.now() - unmutedAt < 800) return; yt.isMuted() ? yt.unMute() : yt.mute(); setTimeout(() => $('mute').style.opacity = yt.isMuted() ? .45 : 1, 60); });
let seeking = false;
$('seek').addEventListener('input', () => seeking = true);
$('seek').addEventListener('change', e => { if(ready){ const d = yt.getDuration(); d && yt.seekTo(d*e.target.value/1000, true); } seeking = false; });
setInterval(() => {
  if(!ready || !yt.getDuration) return;
  const c = yt.getCurrentTime(), d = yt.getDuration();
  $('tCur').textContent = fmt(c); $('tDur').textContent = fmt(d);
  if(!seeking) $('seek').value = d ? c/d*1000 : 0;
  const t = yt.getVideoData && yt.getVideoData().title; if(t) $('title').textContent = t;
}, 500);
addEventListener('keydown', e => {
  if(e.target.closest('input,select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
  if(dlg.open && e.key === 'ArrowLeft'){ openViewer(V.i - 1); return; }
  if(dlg.open && e.key === 'ArrowRight'){ openViewer(V.i + 1); return; }
  if(e.code === 'Space' && !e.target.closest('button,a,[role=button]')){ e.preventDefault(); toggle(); }
  else if(e.key === 'n' || e.key === 'N'){ ready && yt.nextVideo(); }
  else if(e.key === 'p' || e.key === 'P'){ ready && yt.previousVideo(); }
  else if(e.key === 't' || e.key === 'T'){ setTrip(!S.trip); }
});
window.onYouTubeIframeAPIReady = () => {
  const vars = {listType:'playlist', list:ST[cur].id, playsinline:1, rel:0, autoplay:1};
  if(location.protocol.startsWith('http')) vars.origin = location.origin;
  yt = new YT.Player('yt', {width:'100%', height:'100%', playerVars:vars, events:{
    onReady(){
      ready = true; $('ytMsg').hidden = true; yt.setVolume(+$('vol').value); $('title').textContent = 'Starting the radio…';
      if(wantPlay){ wantPlay = false; yt.loadPlaylist({list:ST[cur].id, listType:'playlist', index:0}); }
      autoStart();
    },
    onStateChange(e){ setPlaying(e.data === YT.PlayerState.PLAYING || e.data === YT.PlayerState.BUFFERING && S.playing); },
    onError(e){
      if(e.data === 101 || e.data === 150 || e.data === 100){ $('title').textContent = 'That track can’t be embedded. Skipping…'; setTimeout(() => yt.nextVideo(), 800); }
      else if(e.data === 153 || location.protocol === 'file:'){ $('ytMsg').hidden = false; $('ytMsg').textContent = 'YouTube needs this page to be opened from a web address (http:// or https://), not directly from a file. Upload it to your hosting, or run a local server.'; }
      else { $('title').textContent = 'Playback error ' + e.data + '. Try another station.'; }
    }
  }});
};
const ys = document.createElement('script'); ys.src = 'https://www.youtube.com/iframe_api';
ys.onerror = () => { $('ytMsg').textContent = 'Couldn’t reach YouTube. Check your connection and reload.'; };
document.head.appendChild(ys);
if(location.protocol === 'file:') $('ytMsg').textContent = 'Tip: YouTube refuses to play on pages opened straight from a file. Run “npm run dev” in this folder instead.';
