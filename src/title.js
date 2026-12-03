/* Hero title morph: maths art trippy → maths-artipy → m-art-ipy → mart-tripy → martipy.
   Every letter that ever appears is rendered once, in master order. Each step just
   says which letters are visible; hidden ones collapse to zero width, so the
   remaining letters slide together on their own. Colour shows the source word. */

// [key, glyph, source]: a = maths, b = art, c = trippy, d = joiner
const LETTERS = [
  ['m1','m','a'],['a1','a','a'],['t1','t','a'],['h1','h','a'],['s1','s','a'],
  ['sp1',' ','d'],['d1','-','d'],
  ['a2','a','b'],['r2','r','b'],['t2','t','b'],
  ['sp2',' ','d'],['d2','-','d'],
  ['t3','t','c'],['r3','r','c'],['i3','i','c'],['p3','p','c'],['p4','p','c'],['y3','y','c']
];
const STEPS = [
  'm1 a1 t1 h1 s1 sp1 a2 r2 t2 sp2 t3 r3 i3 p3 p4 y3', // maths art trippy
  'm1 a1 t1 h1 s1 d1 a2 r2 t2 i3 p3 y3',               // maths-artipy
  'm1 d1 a2 r2 t2 d2 i3 p3 y3',                        // m-art-ipy
  'm1 a2 r2 t2 d2 t3 r3 i3 p3 y3',                     // mart-tripy
  'm1 a2 r2 t2 i3 p3 y3'                               // martipy
].map(s => new Set(s.split(' ')));
const HOLD = [1600, 1300, 1300, 1300]; // ms each step stays before the next

export async function initTitle(h1){
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { await document.fonts.load('800 100px Syne'); } catch(e) {}

  // measure each glyph's advance in em (letter widths animate in em)
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '800 100px Syne, Inter, sans-serif';
  const em = ch => ctx.measureText(ch).width / 100 - .02; // h1 has letter-spacing -.02em

  h1.setAttribute('aria-label', 'Martipy');
  h1.innerHTML = `<span class="word" aria-hidden="true">${LETTERS.map(([k, ch, src]) =>
    `<span class="ch c${src}" data-k="${k}" style="--w:${em(ch).toFixed(3)}em">${ch}</span>`).join('')}</span>`;
  const spans = [...h1.querySelectorAll('.ch')], word = h1.querySelector('.word');
  const widths = Object.fromEntries(LETTERS.map(([k, ch]) => [k, em(ch)]));

  /* Font size stays fixed; long steps are scaled down to fit (with a little slack,
     since letters grow and the scale shrinks at the same time). */
  let cur = 0;
  const fitScale = () => {
    const total = [...STEPS[cur]].reduce((a, k) => a + widths[k], 0);
    const fs = parseFloat(getComputedStyle(h1).fontSize);
    word.style.transform = `scale(${Math.min(1, h1.clientWidth*.96/(total*fs)).toFixed(4)})`;
  };
  const show = i => {
    cur = i;
    spans.forEach(s => s.classList.toggle('on', STEPS[i].has(s.dataset.k)));
    fitScale();
  };
  new ResizeObserver(fitScale).observe(h1);

  let timer = 0, running = false;
  function play(){
    clearTimeout(timer); running = true;
    h1.classList.remove('done');
    h1.classList.add('instant'); show(0); void h1.offsetWidth; h1.classList.remove('instant');
    let i = 0;
    const next = () => {
      if(i >= HOLD.length){ timer = setTimeout(() => { h1.classList.add('done'); running = false; }, 1400); return; }
      timer = setTimeout(() => { show(++i); next(); }, HOLD[i]);
    };
    next();
  }

  if(reduce){ h1.classList.add('instant', 'done'); show(STEPS.length - 1); return; }
  play();
  h1.title = 'Click to replay';
  h1.addEventListener('click', () => { if(!running) play(); });
}
