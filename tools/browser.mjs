// Shared by the other tools: serves the built page on a free port and opens Chromium with the GPU on.
// BASE_URL checks a page that is already running. CHROME_PATH uses another Chromium or Chrome.
import { chromium } from 'playwright-core';
import { preview } from 'vite';

export const VIEWS = { wide: { width: 1440, height: 900 }, tall: { width: 390, height: 844 } };

export async function open() {
  const server = process.env.BASE_URL ? null : await preview({ preview: { port: 5290, strictPort: false } });
  const url = process.env.BASE_URL || server.resolvedUrls.local[0];
  const gpu = ['--enable-gpu', '--ignore-gpu-blocklist'];
  if (process.platform === 'win32') gpu.push('--use-angle=d3d11');
  const where = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chromium' };
  const browser = await chromium.launch({ ...where, headless: true, args: gpu });
  const close = async () => {
    await browser.close();
    await server?.close();
  };
  return { browser, url, close };
}

// The live machine is ready once main.js has put its test handle on the window.
export async function ready(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.__m, null, { timeout: 40000 });
  await page.waitForTimeout(500);
}
