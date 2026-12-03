/* Likes (site + every artwork) through /api/likes, and the GitHub star count.
   If the counter isn't reachable (local dev, or no database connected yet) the
   like buttons stay hidden; the GitHub button always works. */
const $ = id => document.getElementById(id);
const store = {
  get(){ try { return new Set(JSON.parse(localStorage.getItem('sa_liked')) || []); } catch(e) { return new Set(); } },
  set(v){ try { localStorage.setItem('sa_liked', JSON.stringify([...v])); } catch(e) {} },
};
const liked = store.get();
let counts = {}, live = false, stageSlug = null;
const fmt = n => n >= 1000 ? (n/1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n);

function paint(){
  document.documentElement.classList.toggle('likes-live', live);
  const site = $('likeSite');
  if(site){
    site.setAttribute('aria-pressed', liked.has('site'));
    $('likeSiteN').textContent = live ? fmt(counts.site || 0) : '';
    site.querySelector('.ll').textContent = liked.has('site') ? 'You liked Martipy' : 'Like Martipy';
  }
  document.querySelectorAll('.card[data-slug]').forEach(card => {
    const n = counts[card.dataset.slug] || 0, tag = card.querySelector('.cardlike');
    if(tag){ tag.hidden = !live || !n; tag.textContent = `♥ ${fmt(n)}`; tag.classList.toggle('mine', liked.has(card.dataset.slug)); }
  });
  const b = $('sLike');
  if(b && stageSlug){
    b.setAttribute('aria-pressed', liked.has(stageSlug));
    $('sLikeN').textContent = fmt(counts[stageSlug] || 0);
    b.setAttribute('aria-label', liked.has(stageSlug) ? 'You liked this artwork' : 'Like this artwork (L)');
  }
}

export async function like(target){
  if(!live || !target || liked.has(target)) return;
  liked.add(target); store.set(liked);
  counts[target] = (counts[target] || 0) + 1; paint();          // show it at once
  try {
    const r = await fetch('/api/likes', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ target }) });
    const j = await r.json();
    if(typeof j.count === 'number') counts[target] = j.count;   // the server's number wins
  } catch(e) {}
  paint();
}
export function setStagePiece(slug){ stageSlug = slug; paint(); }

async function loadStars(){
  const n = $('starN'); if(!n) return;
  try {
    const cached = JSON.parse(sessionStorage.getItem('sa_stars') || 'null');
    if(cached && Date.now() - cached.at < 36e5){ n.textContent = cached.n ? fmt(cached.n) : ''; return; }
  } catch(e) {}
  try {
    const r = await fetch('https://api.github.com/repos/abdulmannans/martipy');
    if(!r.ok) return;
    const s = (await r.json()).stargazers_count;
    if(typeof s === 'number'){ n.textContent = s ? fmt(s) : '';   // no "0" before the first star
      try { sessionStorage.setItem('sa_stars', JSON.stringify({ n: s, at: Date.now() })); } catch(e) {} }
  } catch(e) {}
}

export async function initLikes(){
  $('likeSite')?.addEventListener('click', e => { like('site'); burst(e.currentTarget); });
  $('sLike')?.addEventListener('click', e => { like(stageSlug); burst(e.currentTarget); });
  loadStars();
  try {
    const r = await fetch('/api/likes', { headers:{ Accept:'application/json' } });
    if(!r.ok) throw new Error(r.status);
    counts = (await r.json()).counts || {}; live = true;
  } catch(e) { live = false; }
  paint();
}

/* a little heart burst on click */
function burst(el){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  for(let i = 0; i < 10; i++){
    const h = document.createElement('span'); h.className = 'heartfx'; h.textContent = '♥';
    const a = Math.random()*Math.PI*2, d = 40 + Math.random()*50;
    h.style.left = r.left + r.width/2 + 'px'; h.style.top = r.top + r.height/2 + 'px';
    h.style.setProperty('--dx', Math.cos(a)*d + 'px'); h.style.setProperty('--dy', Math.sin(a)*d - 30 + 'px');
    h.style.color = ['#ff3fa4', '#c8ff3d', '#59d8ff'][i % 3];
    (document.fullscreenElement || document.body).append(h); setTimeout(() => h.remove(), 900);
  }
}
