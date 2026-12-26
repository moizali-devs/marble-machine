<p align="center">
  <img src="docs/scroll.webp" width="100%" alt="Animation of the whole page. A red ball squashes the letter o in Moiz, bounces into a funnel, rolls along a rail, rides a wheel in a blue world and lands in a bin in a pink world." />
</p>

<h1 align="center">Marble machine</h1>

<p align="center">A portfolio page that is one toy machine. Scroll, and a red ball rolls through it.</p>

There is one ball and three worlds. Scroll down and the ball falls, bounces, rolls and gets sorted. Scroll up and it all runs backwards, exactly.

This is an alternate portfolio concept by [Moiz Ali](https://github.com/moizali-devs), built to try out an idea. It is made with [Three.js](https://threejs.org) and plain JavaScript.

## The run

### 1. Yellow: the name is made of rubber

The ball starts sunk into the letter **o**. When you scroll, it hops across the name and each letter gives way under it. Then it swirls down a funnel and rolls out along a chrome rail under "Ali".

<p>
  <img src="docs/wide-intake.webp" width="49%" alt="Yellow world. Moiz Ali in thick blue letters, with the red ball pressing down the letter o." />
  <img src="docs/wide-funnel.webp" width="49%" alt="The red ball circles the rim of a clear orange funnel next to the letters." />
</p>

### 2. Blue: the wheel and the switch

The ball drops into a cup on a turning wheel and is carried over the top. Other balls fall in behind it. At the fork, a pink switch sends the red ball down one line and the others along another.

<p>
  <img src="docs/wide-wheel.webp" width="49%" alt="Blue world. The red ball rides on top of a yellow and maple wheel, in front of pink and green gears." />
  <img src="docs/wide-switch.webp" width="49%" alt="The red ball rolls down the lower rail just after a pink switch at the fork." />
</p>

### 3. Pink: the sorter

Paddles tip each ball into the bin of its own colour. The red ball gets its own place, and the counter climbs as the bins fill.

<p>
  <img src="docs/wide-sorter.webp" width="49%" alt="Pink world. Coloured paddles tip balls off a rail into four matching bins while the counter climbs." />
  <img src="docs/wide-home.webp" width="49%" alt="The red ball rests on cream balls in its bin. The counter reads 393,836 companies." />
</p>

On the company counter, only the two dated figures are real (29,184 in June 2026 and 393,836 in November 2026). Every value in between is animation.

### On a phone

Tall screens get their own machine, not a crop. The letters are narrower, the drops are longer, and the camera has its own route.

<p align="center">
  <img src="docs/tall-intake.webp" width="24%" alt="Phone view of the yellow world, with the name above the text." />
  <img src="docs/tall-funnel.webp" width="24%" alt="Phone view of the ball in the funnel." />
  <img src="docs/tall-wheel.webp" width="24%" alt="Phone view of the ball on the wheel in the blue world." />
  <img src="docs/tall-sorter.webp" width="24%" alt="Phone view of the sorter in the pink world." />
</p>

## How it works

**The path is worked out once, and scroll only reads it.** There is no physics engine. At load, `path.js` joins the whole run together from short pieces: free fall under one gravity, steady acceleration on the rails, a swirl in the funnel, a turn on the wheel. Each piece is a formula of time. `evalAt(tau)` gives the ball's position at any moment, so the same scroll position always gives the same frame.

**That is why it reverses.** Nothing on the ball's path depends on the frame before. `npm run check` reaches five scroll positions from the top and from the bottom and compares every pixel. With the idle clock held still, the difference is zero. The gears, and one line of balls at the back, also run on that clock, so the machine keeps moving when you stop.

**The ball really rolls.** Its spin comes from the distance travelled. It sits between two tubes, so it turns on a slightly smaller radius than its own, and the code allows for that. In the air it keeps the spin it left with. The turning is added up once at load in steps of about 4 ms, stored, and looked up later.

**The letters are rubber.** The font, Anybody, has a width setting. The narrowest and widest shape of each letter are turned into 3D meshes with matching points, so a letter can widen smoothly. When one spreads, its neighbours give up the space and the word keeps its length. A small vertex shader adds the dent under the ball. After the ball leaves, the letter wobbles and settles.

**The light is a small photo studio.** The reflections come from a hidden room with one large softbox overhead, two strips at the sides and a floor bounce. One main light casts the shadows. The wall behind samples its shadow 18 times over a wide disc, which gives the soft edge.

**The colours wipe, they do not fade.** A fade between two strong colours turns to mud half way. Here the next colour rises behind the machine along a slanted edge.

**The camera has no corners.** Its route is a set of key positions, blurred into a smooth curve before the page starts. The ball can bounce without shaking the view.

## Quick start

You need Node.js 22.12 or newer.

```bash
npm ci
npm run dev
```

Open <http://127.0.0.1:5191>. For the built version, run `npm run build` and then `npm run preview`.

The other scripts drive the built page in Chromium, so build first. If Playwright's Chromium is not on your machine, run `npx playwright-core install chromium`, or set `CHROME_PATH` to a Chrome you already have.

| Command | What it does |
| --- | --- |
| `npm run check` | Opens the page at 1440 x 900 and 390 x 844. Looks for console problems, sideways overflow, a ball out of frame, a scroll that does not reverse, and broken fallbacks. |
| `npm run perf` | Scrolls down and back with a mouse wheel and measures the time between frames. |
| `npm run stills` | Renders the pictures used by the still version again. |
| `npm run readme-images` | Renders the pictures on this page again. Needs [ffmpeg](https://ffmpeg.org). |

## Project structure

```text
index.html          the text, as real HTML
src/
  main.js           renderer, lights, scroll, text fades, fallbacks
  machine.js        puts one machine together for one layout
  path.js           the ball's whole run, its spin and the letter springs
  stations.js       funnel, wheel, switch, sorter, gears and the other balls
  letters.js        the rubber letters
  geo.js            bevelled shapes, gears and rails
  camera.js         camera route and scroll pacing
  layouts.js        sizes and camera keys for wide and tall screens
  materials.js      studio light, lacquer, maple, chrome, the ball
  config.js         shared sizes and colours
  glyphs.json       letter outlines, made by tools/glyphs.py
public/             fonts, still pictures, icon, social image
tools/              check, speed and image scripts
docs/               pictures for this page
```

## Performance

Measured on 26 December 2026 with `npm run perf -- 8 1`: the page scrolled down and back, 8 seconds each way, in headless Chromium.

| Size | Frames | Middle gap | Worst gap | Gaps over 20 ms |
| --- | --- | --- | --- | --- |
| 1440 x 900 | 1,052 | 16.7 ms | 17.0 ms | 0 |
| 390 x 844 | 1,055 | 16.7 ms | 17.1 ms | 0 |

That is a steady 60 frames a second, **on a desktop with an AMD RX 9070 XT at 60 Hz**. It is a strong graphics card, so this does not show how it runs on weaker machines. The phone row is a phone-sized window on the same desktop.

Those runs used a pixel ratio of 1. A second pair asked for a ratio of 2, which the page caps at 1.75. The desktop size had one 33.4 ms gap in 1,051 frames, and the phone size had none over 20 ms.

Not tested yet: ordinary laptops, real phones, Safari and Firefox.

- **Download:** the script is 800 kB, or 209 kB with gzip. The two fonts add 92 kB.
- **Repeated parts:** the small balls, pegs and rail ties are drawn in groups.
- **Sharp screens:** pixel ratio stops at 1.75. If many frames run slow, it steps down while the page is at rest.
- **Hidden tab:** drawing stops.

## Accessibility and fallbacks

- The name, headings, text and links are real HTML. The canvas is hidden from screen readers.
- With **reduced motion** turned on, nothing moves. The page becomes three still pictures with the same text.
- Without **WebGL**, the same still version appears.
- Open `/?still` to see it yourself.
- Links show a clear outline when reached by keyboard.

## Credits

- [Three.js](https://github.com/mrdoob/three.js), MIT licence.
- [Anybody](https://github.com/Etcetera-Type-Co/Anybody) by The Anybody Project Authors, [SIL Open Font License 1.1](public/fonts/OFL-Anybody.txt).
- [Hanken Grotesk](https://github.com/marcologous/hanken-grotesk) by The Hanken Grotesk Project Authors, [SIL Open Font License 1.1](public/fonts/OFL-HankenGrotesk.txt).
- Built with [Vite](https://vite.dev), checked with [Playwright](https://playwright.dev).

## Licence

The code is under the [MIT licence](LICENSE), by Moiz Ali. The fonts keep their own licences, linked above.
