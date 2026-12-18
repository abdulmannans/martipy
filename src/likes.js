/* Likes (site + every artwork) through /api/likes, and the GitHub star count.
   If the counter isn't reachable (local dev, or no database connected yet) the
   like buttons stay hidden; the GitHub button always works. */
const $ = id => document.getElementById(id);
const store = {
  get(){ try { return new Set(JSON.parse(localStorage.getItem('sa_liked')) || []); } catch(e) { return new Set(); } },
  set(v){ try { localStorage.setItem('sa_liked', JSON.stringify([...v])); } catch(e) {} },
};
const liked = store.get();
let counts = {}, live = false, stageSlug = null, stars = null;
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
  // totals line: every like (site + all artworks) and the GitHub stars
  const st = $('loveStats');
  if(st){
    const total = Object.values(counts).reduce((a, n) => a + n, 0), parts = [];
    if(live) parts.push(`♥ ${fmt(total)} ${total === 1 ? 'like' : 'likes'} in total, across Martipy and its ${Object.keys(counts).length - 1} artworks`);
    if(stars !== null) parts.push(`★ ${fmt(stars)} GitHub ${stars === 1 ? 'star' : 'stars'}`);
    st.textContent = parts.join('  ·  '); st.hidden = !parts.length;
  }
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
    if(cached && Date.now() - cached.at < 36e5){ stars = cached.n; n.textContent = fmt(stars); paint(); return; }
  } catch(e) {}
  try {
    const r = await fetch('https://api.github.com/repos/abdulmannans/martipy');
    if(!r.ok) return;
    const s = (await r.json()).stargazers_count;
    if(typeof s === 'number'){ stars = s; n.textContent = fmt(s); paint(); try { sessionStorage.setItem('sa_stars', JSON.stringify({ n: s, at: Date.now() })); } catch(e) {} }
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
  startPromptTimer();
}

/* a little heart burst on click */
function burst(el, n = 10, spread = 1){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  for(let i = 0; i < n; i++){
    const h = document.createElement('span'); h.className = 'heartfx'; h.textContent = '♥';
    const a = Math.random()*Math.PI*2, d = (40 + Math.random()*50)*spread*(.4 + Math.random()*.9);
    h.style.left = r.left + r.width/2 + 'px'; h.style.top = r.top + r.height/2 + 'px';
    h.style.setProperty('--dx', Math.cos(a)*d + 'px'); h.style.setProperty('--dy', Math.sin(a)*d - 30 + 'px');
    h.style.color = ['#ff3fa4', '#c8ff3d', '#59d8ff'][i % 3];
    (document.fullscreenElement || document.body).append(h); setTimeout(() => h.remove(), 900);
  }
}

/* ---------- like prompt ----------
   After 5 minutes of actually viewing (tab visible, added up across visits), people who
   haven't liked Martipy get one small card asking for a like. "Maybe later" waits two
   weeks; liking ends it for good. Without the likes database it asks for a GitHub star.
   ?likeprompt shows it straight away, for testing; ?likeprompt=demo shows the ♥ version
   even without the database (the like itself is not counted then). */
const PROMPT_AFTER = 300, SNOOZE = 14*864e5, TICK = 5;
const ls = {
  get(k, d){ try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch(e) { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} },
};
let promptOpen = false;
function startPromptTimer(){
  if(new URLSearchParams(location.search).has('likeprompt')){ setTimeout(showPrompt, 1500); return; }
  let seen = ls.get('sa_viewsec', 0);
  setInterval(() => {
    if(document.visibilityState !== 'visible' || promptOpen) return;
    seen += TICK; ls.set('sa_viewsec', seen);
    const due = seen >= PROMPT_AFTER && !liked.has('site') && !ls.get('sa_promptdone', false) && Date.now() - ls.get('sa_promptsnooze', 0) > SNOOZE;
    if(due && $('stage').hidden) showPrompt();
  }, TICK*1000);
}
function showPrompt(){
  if(promptOpen || liked.has('site')) return;
  promptOpen = true;
  const heart = live || new URLSearchParams(location.search).get('likeprompt') === 'demo';
  // a dimmed layer with neon triangles zooming out behind a floating card
  const wrap = document.createElement('div');
  wrap.className = 'lp-wrap';
  const tri = (i, n) => `<polygon class="lpt" points="0,-60 52,30 -52,30" style="animation-delay:${(-i*4.2/n).toFixed(2)}s;stroke:hsl(${(i*360/n + 300) % 360},100%,65%)"/>`;
  wrap.innerHTML = `<svg class="lp-tris" viewBox="-100 -100 200 200" aria-hidden="true">${Array.from({length:7}, (_, i) => tri(i, 7)).join('')}</svg>`;
  const box = document.createElement('div');
  box.className = 'likeprompt'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Enjoying Martipy?');
  wrap.append(box);
  box.innerHTML = `<svg class="lp-shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="50,0 100,100 0,100"/></svg>
    <div class="lp-c"><p class="lp-t">You’ve been tripping for 5 minutes 🌀</p>
    <p class="lp-s">${heart ? 'Enjoying Martipy? A like helps more people find it.' : 'Enjoying Martipy? A star on GitHub helps more people find it.'}</p>
    <div class="lp-b">${heart ? '<button type="button" class="lp-yes">♥ Like Martipy</button>' : '<a class="lp-yes" href="https://github.com/abdulmannans/martipy" target="_blank" rel="noopener">★ Star on GitHub</a>'}
    <button type="button" class="lp-no">Maybe later</button></div></div>`;
  const host = () => document.fullscreenElement || document.body;
  host().append(wrap);
  const follow = () => { if(wrap.isConnected) host().append(wrap); };   // stay visible when fullscreen opens or closes
  document.addEventListener('fullscreenchange', follow);
  const onKey = e => { if(e.key === 'Escape'){ e.stopPropagation(); later(); } };
  addEventListener('keydown', onKey, true);
  /* two exits: 'later' = the card spins back into the tunnel and the triangles collapse;
     'liked' = hearts explode, the warp speeds up, the card zooms towards you */
  let closing = false;
  const close = (kind = 'later') => {
    if(closing) return; closing = true;
    document.removeEventListener('fullscreenchange', follow); removeEventListener('keydown', onKey, true);
    wrap.classList.add(kind === 'liked' ? 'lp-exit-liked' : 'lp-exit-later');
    setTimeout(() => { wrap.remove(); promptOpen = false; }, kind === 'liked' ? 1150 : 1000);
  };
  const later = () => { ls.set('sa_promptsnooze', Date.now()); close(); };
  box.querySelector('.lp-no').addEventListener('click', later);
  wrap.addEventListener('click', e => {               // a tap outside the triangle = maybe later
    if(e.target.closest('button, a')) return;         // the buttons (keyboard clicks report 0,0, which looks "outside")
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left)/r.width, y = (e.clientY - r.top)/r.height;
    const inside = y >= 0 && y <= 1 && Math.abs(x - .5) <= y/2;
    if(!inside) later();
  });
  setTimeout(() => box.querySelector('.lp-yes')?.focus({preventScroll:true}), 2100);   // once the words appear
  box.querySelector('.lp-yes').addEventListener('click', e => {
    ls.set('sa_promptdone', true);
    if(heart){
      like('site');
      box.querySelector('.lp-t').textContent = 'Thank you ♥'; box.querySelector('.lp-s').textContent = 'That made my day.'; box.querySelector('.lp-b').remove();
      wrap.classList.add('lp-celebrate');                            // the warp speeds up and blushes pink
      burst(box, 40, 5); setTimeout(() => burst(box, 24, 3.5), 260);  // hearts explode across the screen
      setTimeout(() => close('liked'), 1500);
    } else close('liked');
  });
}
