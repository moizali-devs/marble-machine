// npm run build && npm run check
// Opens the built page at desktop and phone size, saves every beat to shots/, and fails on a console
// problem, sideways overflow, a ball that leaves the frame, a frame that differs after scrolling back,
// or a fallback that does not show its text.
import { mkdirSync } from 'node:fs';
import { open, ready, VIEWS } from './browser.mjs';

mkdirSync('shots', { recursive: true });
const { browser, url, close } = await open();
const problems = [];
const fail = (where, what) => problems.push(`${where}: ${what}`);
const watch = (page, name) => {
  page.on('console', (m) => {
    const expected = name === 'no-webgl' && m.text().includes('Error creating WebGL context');
    if (['error', 'warning'].includes(m.type()) && !expected) fail(name, m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => fail(name, e.message));
};
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function live(name) {
  const page = await browser.newPage({ viewport: VIEWS[name] });
  watch(page, name);
  await ready(page, url);
  const beats = await page.evaluate(() => __m.beats());
  for (const [beat, p] of Object.entries(beats)) {
    await page.evaluate((p) => __m.freeze(p), p);
    await page.waitForTimeout(60);
    await page.screenshot({ path: `shots/${name}-${beat}.png` });
  }
  const result = await page.evaluate(() => {
    const M = __m,
      { path, director } = M.machine,
      v = new M.THREE.Vector3(),
      N = 2000;
    let edge = 0;
    for (let i = 0; i <= N; i++) {
      director.apply(M.cam, i / N, 1);
      M.cam.updateMatrixWorld();
      path.evalAt(director.tauAt(i / N), v);
      v.project(M.cam);
      edge = Math.max(edge, Math.abs(v.x), Math.abs(v.y));
    }
    // the same scroll position reached from the top and from the bottom
    const gl = M.renderer.getContext();
    const grab = () => {
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight,
        px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    const changed = [0.08, 0.3, 0.41, 0.55, 0.8].map((p) => {
      M.draw(0, 3, null);
      M.draw(p, 3, null);
      const a = grab();
      M.draw(1, 3, null);
      M.draw(p, 3, null);
      const b = grab();
      return a.reduce((n, x, i) => n + (x !== b[i]), 0);
    });
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return { gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), edge: +edge.toFixed(2), changed };
  });
  if (result.edge > 1) fail(name, `the ball leaves the frame (${result.edge})`);
  if (result.changed.some(Boolean)) fail(name, `pixels differ after scrolling back: ${result.changed}`);
  if ((await overflow(page)) > 0) fail(name, 'the page is wider than the screen');
  console.log(name, JSON.stringify(result));
}

async function still(name, view, reducedMotion) {
  const page = await browser.newPage({ viewport: VIEWS[view], reducedMotion });
  watch(page, name);
  // with WebGL switched off, three.js prints one error of its own before the page falls back
  if (reducedMotion !== 'reduce')
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/.test(type) ? null : get.call(this, type, ...rest);
      };
    });
  await page.goto(url);
  await page.waitForTimeout(500);
  const text = await page.evaluate(() => document.querySelector('main').innerText);
  const isStill = await page.evaluate(() => document.documentElement.classList.contains('still'));
  if (!isStill || !text.includes('393,836')) fail(name, 'the still version is not showing');
  await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
}

await Promise.all([
  live('wide'),
  live('tall'),
  still('reduced-motion-wide', 'wide', 'reduce'),
  still('reduced-motion-tall', 'tall', 'reduce'),
  still('no-webgl', 'wide', 'no-preference'),
]);
await close();
console.log(problems.length ? `Problems:\n${problems.join('\n')}` : 'No problems. Screenshots are in shots/.');
process.exit(problems.length ? 1 : 0);
