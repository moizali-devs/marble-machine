// npm run build && npm run readme-images
// Renders docs/ and public/social.jpg from the live machine. Needs ffmpeg on the PATH, or its path in FFMPEG.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { open, ready, VIEWS } from './browser.mjs';

const FPS = 20,
  SECONDS = 13,
  FRAMES = FPS * SECONDS;
const tmp = 'shots/readme';
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync('docs', { recursive: true });
const ffmpeg = (...args) => execFileSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const { browser, url, close } = await open();

// Scroll positions for each picture, found from the machine's own events.
const moments = () => {
  const { path, director } = __m.machine,
    e = path.ev,
    p = (t) => director.pAt(t),
    beats = __m.beats();
  return {
    intake: 0,
    funnel: p(e.funnel + 0.75),
    wheel: beats.platform,
    switch: p(e.fork + 0.3),
    sorter: beats.databank,
    home: 1,
  };
};
const shoot = async (page, prefix) => {
  for (const [name, p] of Object.entries(await page.evaluate(moments))) {
    await page.evaluate((p) => __m.freeze(p), p);
    await page.screenshot({ path: `${tmp}/${prefix}-${name}.png` });
  }
};

await Promise.all([
  (async () => {
    const page = await browser.newPage({ viewport: VIEWS.wide });
    await ready(page, url);
    await shoot(page, 'wide');
    for (let i = 0; i < FRAMES; i++) {
      // rest on the first and last frame, and move at an even speed between them
      const t = Math.min(1, Math.max(0, (i / FPS - 0.7) / (SECONDS - 1.9))),
        p = t + Math.sin(t * Math.PI * 2) * -0.03;
      await page.evaluate(([p, time]) => __m.freeze(p, time), [p, 3 + i / FPS]);
      await page.screenshot({ path: `${tmp}/frame-${String(i).padStart(4, '0')}.png` });
    }
  })(),
  (async () => {
    const page = await browser.newPage({ viewport: VIEWS.tall, deviceScaleFactor: 2 });
    await ready(page, url);
    await shoot(page, 'tall');
  })(),
  (async () => {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await ready(page, url);
    await page.addStyleTag({ content: 'nav,.cue{display:none!important}' });
    await page.evaluate(() => __m.freeze(0));
    await page.screenshot({ path: 'public/social.jpg', type: 'jpeg', quality: 88 });
  })(),
]);
await close();

const pictures = {
  wide: ['intake', 'funnel', 'wheel', 'switch', 'sorter', 'home'],
  tall: ['intake', 'funnel', 'wheel', 'sorter'],
};
for (const [view, names] of Object.entries(pictures))
  for (const name of names)
    ffmpeg('-i', `${tmp}/${view}-${name}.png`, '-c:v', 'libwebp', '-quality', '88', `docs/${view}-${name}.webp`);
ffmpeg(
  '-framerate',
  String(FPS),
  '-i',
  `${tmp}/frame-%04d.png`,
  '-vf',
  'scale=960:-1:flags=lanczos',
  '-c:v',
  'libwebp_anim',
  '-quality',
  '72',
  '-compression_level',
  '5',
  '-loop',
  '0',
  'docs/scroll.webp',
);
