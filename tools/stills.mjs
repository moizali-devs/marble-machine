// npm run build && npm run stills
// Renders the pictures the still version uses, from the live machine. Run it after changing the look.
import { open, ready, VIEWS } from './browser.mjs';

const { browser, url, close } = await open();
await Promise.all(
  Object.entries(VIEWS).map(async ([name, viewport]) => {
    const page = await browser.newPage({ viewport, deviceScaleFactor: name === 'tall' ? 2 : 1.25 });
    await ready(page, url);
    await page.addStyleTag({ content: 'nav,main{visibility:hidden!important}.beat{display:none}' });
    for (const beat of ['intake', 'platform', 'end']) {
      await page.evaluate((beat) => __m.freeze(__m.beats()[beat]), beat);
      await page.screenshot({ path: `public/stills/${name}-${beat}.jpg`, type: 'jpeg', quality: 82 });
    }
  }),
);
await close();
