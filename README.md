# Martipy

maths + art + trippy: a living gallery of mathematical art rendered live in the browser, with a WebGL kaleidoscope background and a psychedelic YouTube radio that starts on load.

The hero title morphs through the name's origin: maths art trippy → maths-artipy → m-art-ipy → mart-tripy → martipy. Click it to replay.

24 live constructs in six groups:

- **Fractals:** Julia drift, Julia glow, Mandelbrot dive (a seamless endless zoom into a self-similar point in Seahorse Valley), Newton basins, Burning Ship
- **Golden ratio:** Fibonacci spiral (gold line art, endless zoom), Golden galaxy, Nautilus dream (an endlessly growing psychedelic shell), golden phyllotaxis, Sunflower field, Penrose tiling, Penrose glow (colour waves, endless zoom)
- **Nature:** Barnsley fern
- **Chaos:** Clifford attractor, Lorenz butterfly
- **Curves:** harmonograph, Maurer rose, hypotrochoid, times-table circle, Fourier epicycles, superformula
- **Fields:** Chladni plate, Chladni glow, domain colouring

Click any card to open it in real fullscreen. Previous (top left) and Next (top right), the title and Exit fade out when the mouse is still and come back on movement. Use ← → to browse (pieces crossfade) and Esc to exit. A radio pill at the top centre controls the music without leaving fullscreen. The mixer lives in fullscreen too: the big button in the middle of the page opens the kaleidoscope background with its sliders.

No framework and no runtime dependencies: plain HTML, CSS and ES modules.

## Dive

Choose the **Dive** card in the gallery or open `/#dive` to explore ten interactive WebGL scenes, starting with Event horizon. Each scene has its own link, such as `/#dive/aurora-tide`. The radio keeps playing across scene changes.

Event horizon numerically integrates the light-ray equation for a non-spinning black hole, described in [Bruneton, section 3.3, equation 8](https://ebruneton.github.io/black_hole_shader/paper.pdf#page=3). It resolves up to three intersections with a thin disc. The colours, gas texture and glow of finer rings are artistic approximations.

- Steer with your pointer or drag a finger. Tap the art to hide or restore the controls.
- Choose **Dive deeper**, use the arrow keys or swipe to travel between scenes. Press `K` to pause or resume. Dive starts paused when reduced motion is enabled.
- Open **Dive settings** with the sliders button or `I` to jump to any scene, adjust the pattern and speed, save the frame or copy a link. Pattern and speed settings are saved in this browser.
- Dive starts at the display's pixel density up to 4K and can adapt to the scene. The settings panel shows the actual render dimensions. Check **Native resolution** to lock in the display's full pixel density. Pausing and saving always use native resolution.
- Use `S` to switch scenes automatically every 40 seconds. The timer waits while the settings are open.

## Fullscreen and sharing

Gallery navigation and slideshows follow the selected category. Expand **How it works** for the full description of a piece.

- **Slideshow:** press `S` (or the Slideshow button) in fullscreen to move to the next piece every 40 seconds. The choice is remembered.
- **Info panel:** press `I` to hide or show it; `F` switches to real fullscreen.
- **Save as wallpaper:** the Save button (or `W`) downloads the current frame as a PNG. Shader pieces are re-rendered at full screen resolution.
- **Phones:** swipe left or right in fullscreen to change piece.
- **Share links:** every piece has its own address, e.g. `/#fibonacci-spiral` or `/#mandelbrot-dive` (the mixer is `/#kaleidoscope`). "Copy link" in the info panel copies it.
- **Social preview:** `static/og.jpg` is the share card (a JPEG under 300 KB: WhatsApp drops bigger preview images). Regenerate it after changing the art with `npm run og` (uses Chrome on macOS and martipy.test; set `OG_SOURCE` to point elsewhere). For the full image URL that social sites need, set `SITE_URL` when building, e.g. `SITE_URL=https://martipy.com npm run build`. On Vercel the production domain is used automatically.

## Likes and GitHub stars

Visitors can like the site and each artwork. Counts live in a free Upstash Redis
database through `api/likes.js` (a Vercel Function using the `@upstash/redis` SDK). One-time setup in Vercel:
**Storage → Create Database → Upstash for Redis (free) → connect it to this project**,
then redeploy. Vercel adds `KV_REST_API_URL` / `KV_REST_API_TOKEN` for you.
Until then (and on martipy.test) the like buttons simply stay hidden. One like per
visitor per artwork per day is enforced with a salted hash of the IP; raw IPs are
never stored. The "Star on GitHub" button shows the repo's live star count.

## Structure

```
index.html        page markup (gallery, fullscreen stage with mixer, radio)
src/styles.css    site styles
src/dive.css      Dive controls and responsive layout
src/dive.js       Dive controls, preferences and transitions
src/dive-scenes.js  scene definitions and WebGL program
src/gl.js         WebGL helper + canvas sizing
src/title.js      hero title morph animation
src/likes.js      like buttons + GitHub star count
api/likes.js      Vercel Function: like counter on Upstash Redis
src/pieces.js     every gallery construct (shaders and 2D draw functions)
src/main.js       background shader, gallery, fullscreen stage, mixer, YouTube radio
vite.config.js    dev server / build config (fills in SITE_URL)
static/og.jpg     social share card (static files live in static/, not public/, so Valet keeps working)
tools/og-card.html  the page og.jpg is rendered from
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

The page must be served over http(s). YouTube won't play when `index.html` is opened directly as a file. If the browser blocks autoplay with sound, use the radio's speaker button to unmute.
