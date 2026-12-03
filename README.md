# Martipy

maths + art + trippy: a living gallery of mathematical art rendered live in the browser, with a WebGL kaleidoscope background and a psychedelic YouTube radio that starts on load.

The hero title morphs through the name's origin: maths art trippy → maths-artipy → m-art-ipy → mart-tripy → martipy. Click it to replay.

18 live constructs in six groups:

- **Fractals:** Julia drift, Mandelbrot dive (a seamless endless zoom into a self-similar point), Newton basins, Burning Ship
- **Golden ratio:** Fibonacci spiral (numbered squares falling in, endless zoom), golden phyllotaxis, Penrose tiling
- **Nature:** Barnsley fern
- **Chaos:** Clifford attractor, Lorenz butterfly
- **Curves:** harmonograph, Maurer rose, hypotrochoid, times-table circle, Fourier epicycles, superformula
- **Fields:** Chladni plate, domain colouring

Click any card to open it in real fullscreen. Previous (top left) and Next (top right), the title and Exit fade out when the mouse is still and come back on movement. Use ← → to browse (pieces crossfade) and Esc to exit. A radio pill at the top centre controls the music without leaving fullscreen, and line-drawn pieces float over a dimmed, blurred kaleidoscope so wide screens are never empty. The mixer lives in fullscreen too: the big button in the middle of the page opens the kaleidoscope background with its sliders.

No framework and no runtime dependencies: plain HTML, CSS and ES modules.

## Structure

```
index.html        page markup (gallery, fullscreen stage with mixer, radio)
src/styles.css    all styles
src/gl.js         WebGL helper + canvas sizing
src/title.js      hero title morph animation
src/pieces.js     every gallery construct (shaders and 2D draw functions)
src/main.js       background shader, gallery, fullscreen stage, mixer, YouTube radio
vite.config.js    dev server / build config
```

To add a construct, append an object to `PIECES` in `src/pieces.js` with either a `gl` fragment shader or a `frame(ctx, w, h, t, state)` function.

## Run it

**Valet (always on):** the folder is linked as `martipy`, so open http://martipy.test.

**Vite dev server (hot reload):**

```bash
npm install
npm run dev        # http://localhost:5173
```

**Production build:**

```bash
npm run build      # outputs dist/
npm run preview
```

The page must be served over http(s). YouTube won't play when `index.html` is opened directly as a file. Browsers block autoplay with sound until the visitor interacts, so the radio may start muted and unmute on the first click, tap or key press.
