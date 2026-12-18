import { SCENES } from './dive-scenes.js';

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');

export function diveIndex(hash) {
  if (hash === 'dive') return 0;
  return SCENES.findIndex(scene => hash === 'dive/' + scene.slug);
}

// Shares the site's stage, animation loop and player.
export function createDive({ store, setHash, close, save, copy, resize }) {
  const hud = $('diveHud'), panel = $('divePanel'), tune = $('diveTune');
  const choice = $('diveChoice'), amount = $('diveAmount'), speed = $('diveSpeed');
  const pause = $('divePause'), auto = $('diveAuto');
  const native = $('diveNative');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const saved = store.get('dive');
  const values = SCENES.map(scene => {
    const value = saved?.[scene.slug];
    return Number.isInteger(value) && scene.min <= value && value <= scene.max ? value : scene.value;
  });
  if (Number.isFinite(saved?.speed)) speed.value = saved.speed;
  native.checked = saved?.native === true;
  const remember = () => store.set('dive', {
    speed: speed.valueAsNumber,
    native: native.checked,
    ...Object.fromEntries(SCENES.map((scene, i) => [scene.slug, values[i]])),
  });

  let canvas, scene = 0, elapsed = 0, dwell = 0, transition = null;
  let playing = !reduce.matches, dirty = true;
  const aim = [0, 0], steer = [0, 0];
  const brand = document.querySelector('.logo svg').cloneNode(true);
  brand.querySelector('linearGradient').id = 'diveGradient';
  brand.querySelector('path').setAttribute('stroke', 'url(#diveGradient)');
  hud.querySelector('.dive-brand').prepend(brand);
  $('diveCount').textContent = pad(SCENES.length);
  SCENES.forEach(({name}, i) => choice.add(new Option(pad(i+1) + '  ·  ' + name, i)));

  function showPanel(open) {
    panel.hidden = !open;
    tune.setAttribute('aria-expanded', open);
  }

  function updateValues() {
    $('diveValue').value = values[scene] + (SCENES[scene].unit || '');
    $('diveRate').value = speed.valueAsNumber.toFixed(1) + '×';
    dirty = true;
  }

  function select(i) {
    scene = i;
    dwell = 0;
    transition = null;
    const spec = SCENES[i];
    canvas.setAttribute('aria-label', spec.name);
    $('diveTitle').textContent = spec.name;
    $('diveNumber').textContent = pad(i + 1);
    hud.style.setProperty('--progress', (i + 1) * 100 / SCENES.length + '%');
    choice.value = i;
    $('diveLabel').textContent = spec.label;
    amount.min = spec.min;
    amount.max = spec.max;
    amount.value = values[i];
    updateValues();
    setHash();
  }

  function setPlaying(value) {
    const changed = playing !== value;
    playing = value;
    if (!playing && transition) select(transition.progress > .5 ? transition.next : scene);
    const label = playing ? 'Pause animation' : 'Play animation';
    pause.setAttribute('aria-label', label);
    pause.title = label + ' (K)';
    pause.querySelector('path').setAttribute('d', playing ? 'M8 5v14M16 5v14' : 'M7 5v14l11-7z');
    if(changed && canvas) resize();
  }

  function go(step) {
    if (transition || pause.disabled) return;
    const next = (scene + step + SCENES.length) % SCENES.length;
    showPanel(false);
    if (!playing || reduce.matches) select(next);
    else transition = {next, progress: 0};
  }

  function setAvailable(available) {
    if (!available) showPanel(false);
    for (const id of ['divePrev', 'diveNext', 'diveTune', 'divePause']) $(id).disabled = !available;
  }

  function open(i, cv, available) {
    canvas = cv;
    setAvailable(available);
    steer.fill(0);
    aim.fill(0);
    hud.hidden = false;
    setPlaying(playing);
    select(i);
    canvas.onpointermove = e => {
      if (!playing || reduce.matches) return;
      aim[0] = 2 * e.offsetX / canvas.clientWidth - 1;
      aim[1] = 1 - 2 * e.offsetY / canvas.clientHeight;
    };
    canvas.onpointerleave = () => aim.fill(0);
    canvas.onclick = () => showPanel(false);
  }

  function hide() {
    showPanel(false);
    hud.hidden = true;
    transition = canvas = null;
  }

  function draw(g, dt, multiplier) {
    if (!g || (!playing && !dirty)) return;
    if (playing) {
      elapsed += dt * speed.valueAsNumber * multiplier;
      for (let j = 0; j < 2; j++) steer[j] += (aim[j] - steer[j]) * (1 - Math.exp(-dt * 4));
      if (transition) {
        transition.progress += dt / 1.88;
        if (transition.progress >= 1) select(transition.next);
      } else if (auto.checked && panel.hidden) {
        dwell += dt;
        if (dwell >= 40) go(1);
      }
    }
    const x = transition?.progress ?? 0;
    const next = transition?.next ?? scene;
    g.draw({
      res: [canvas.width, canvas.height], steer, t: elapsed,
      phase: x*x*(3-2*x), fromID: scene, toID: next,
      amount: values[scene], newAmount: values[next],
    });
    dirty = false;
  }

  choice.onchange = () => select(+choice.value);
  amount.oninput = () => { values[scene] = amount.valueAsNumber; updateValues(); };
  speed.oninput = updateValues;
  amount.onchange = speed.onchange = remember;
  native.onchange = () => { remember(); resize(); };
  auto.onchange = () => { dwell = 0; };
  $('divePrev').onclick = () => go(-1);
  $('diveNext').onclick = () => go(1);
  $('diveExit').onclick = () => close();
  $('diveSave').onclick = save;
  $('diveCopy').onclick = e => copy(e.currentTarget);
  pause.onclick = () => setPlaying(!playing);
  tune.onclick = () => { if (!transition) showPanel(panel.hidden); };
  reduce.addEventListener('change', e => { if (e.matches) setPlaying(false); });

  function key(k) {
    switch (k.toLowerCase()) {
      case 'arrowleft': go(-1); break;
      case 'arrowright': go(1); break;
      case 'k': pause.click(); break;
      case 's': auto.click(); break;
      case 'i': tune.click(); break;
      case 'escape':
        if (panel.hidden) return false;
        showPanel(false);
        tune.focus();
        break;
      default: return false;
    }
    return true;
  }

  return {
    open, hide, draw, go, key, setAvailable,
    invalidate() { dirty = true; },
    get panelOpen() { return !panel.hidden; },
    get nativeSize() { return native.checked || !playing; },
    get transitioning() { return !!transition; },
    get hash() { return scene === 0 ? 'dive' : 'dive/' + SCENES[scene].slug; },
    get slug() { return SCENES[scene].slug; },
  };
}
