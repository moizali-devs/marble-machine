// npm run build && npm run perf -- [seconds each way] [runs]
// Turns a real mouse wheel down the page and back, and measures the gap between frames.
// DPR=2 sets the pixel ratio. SLOW=4 slows the processor four times.
import { open, ready, VIEWS } from './browser.mjs';

const seconds = +(process.argv[2] || 8),
  runs = +(process.argv[3] || 2);
const { browser, url, close } = await open();
const at = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];

for (const [name, viewport] of Object.entries(VIEWS))
  for (let run = 1; run <= runs; run++) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: +(process.env.DPR || 1) });
    const page = await context.newPage();
    if (process.env.SLOW) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW });
    }
    await ready(page, url);
    await page.evaluate(() => {
      const gaps = (window.__gaps = []),
        cpu = (window.__cpu = []),
        { renderer, scene } = __m;
      let last = 0,
        spent = 0;
      const tick = (now) => {
        if (last) gaps.push(now - last);
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const render = renderer.render.bind(renderer);
      renderer.render = (s, cam) => {
        const t = performance.now();
        render(s, cam);
        spent += performance.now() - t;
        if (s === scene) {
          cpu.push(spent);
          spent = 0;
        }
      };
    });
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (const direction of [1, -1]) {
      const start = Date.now();
      for (let sent = 0; sent < total;) {
        const want = Math.min(total, (total * (Date.now() - start)) / (seconds * 1000));
        if (want > sent) await page.mouse.wheel(0, direction * (want - sent));
        sent = Math.max(sent, want);
        await page.waitForTimeout(12);
      }
      await page.waitForTimeout(700);
    }
    const { gaps, cpu } = await page.evaluate(() => ({ gaps: __gaps, cpu: __cpu }));
    gaps.sort((a, b) => a - b);
    cpu.sort((a, b) => a - b);
    const ms = (v) => `${v.toFixed(1)} ms`;
    console.log(
      `${name} run ${run}: ${gaps.length} frames | gap median ${ms(at(gaps, 0.5))}, 95th ${ms(at(gaps, 0.95))}, worst ${ms(gaps.at(-1))},`,
      `over 20 ms: ${gaps.filter((g) => g > 20).length} | draw call time on the processor: median ${ms(at(cpu, 0.5))}, 95th ${ms(at(cpu, 0.95))}`,
    );
    await context.close();
  }
await close();
