// Isolated UI acceptance: no real server, owner jobs, sign-in, or GPU.
const { chromium } = require('C:/Users/Vaso/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let galleryCalls = [], paused = false;
    const job = { id: 'a'.repeat(32), name: '500-scene acceptance', state: 'running', action: 'chain',
      start_mode: 'generate', order: Array.from({ length: 500 }, (_, i) => i + 1),
      control: { queue: Array.from({ length: 500 }, (_, i) => i + 1), skip: [], hold: [], removed: [], original: [], pending: [], undo: 0, paused: false },
      summary: { done: 1000, total: 6000, percent: 16.7, eta_seconds: 3600, scene: 1, step: '1.2' },
      scenes: Array.from({ length: 500 }, (_, i) => ({ number: i + 1, prompt: 'Landscape', image: '', base: '', final: '',
        dynamic: Array(10).fill('Camera moves forward'), steps: [] })) };
    await page.route('http://film.test/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/panel') return route.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(__dirname, 'film_builder.html')) });
      if (url.pathname.endsWith('/gallery')) {
        const offset = +url.searchParams.get('offset'), scene = +url.searchParams.get('scene');
        galleryCalls.push({ offset, scene });
        return route.fulfill({ json: { total: scene ? 10 : 5000, offset, items: Array.from({ length: scene ? 10 : 12 }, (_, i) => ({
          scene: scene || 500 - Math.floor((offset + i) / 10), kind: 'dynamic', step: (offset + i) % 10 + 1, path: 'dummy.mp4', completed_at: 10000 - offset - i })) } });
      }
      if (url.pathname.endsWith('/file')) return route.fulfill({ status: 204 });
      if (url.pathname.endsWith('/queue')) {
        paused = route.request().postDataJSON().op === 'pause';
        job.control.paused = paused; job.state = paused ? 'paused' : 'running';
      }
      return route.fulfill({ json: url.pathname === '/film-builder/jobs' ? [job] : job });
    });
    await page.goto('http://film.test/panel');
    await page.locator('#projects option[value="' + job.id + '"]').waitFor({ state: 'attached' });
    await page.locator('#projects').selectOption(job.id);
    await page.locator('#gallery video').first().waitFor();
    if (await page.locator('#gallery video').count() !== 12) throw Error('Gallery is not bounded');
    if (await page.locator('#overall').evaluate(e => e.value) !== 16.7) throw Error('Progress bar incorrect');
    await page.locator('#gnext').click();
    await page.waitForFunction(() => document.querySelector('#ginfo').textContent.startsWith('13'));
    await page.locator('#galleryScene').selectOption('7');
    await page.waitForFunction(() => document.querySelector('#ginfo').textContent.endsWith('/ 10'));
    await page.locator('#livePause').click();
    await page.waitForFunction(() => !document.querySelector('#liveResume').disabled);
    if (!paused) throw Error('Pause not submitted');
    await page.locator('[data-n="1"] [data-dynamic="0"]').fill('Unsaved future prompt');
    await page.locator('#refresh').click();
    if (await page.locator('[data-n="1"] [data-dynamic="0"]').inputValue() !== 'Unsaved future prompt') throw Error('Polling lost draft');
    await page.locator('#liveResume').click();
    await page.waitForFunction(() => document.querySelector('#liveResume').disabled);
    fs.mkdirSync('tmp/film-live-check', { recursive: true });
    await page.screenshot({ path: 'tmp/film-live-check/desktop.png', fullPage: false });
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(() => ({ content: document.body.scrollWidth, viewport: innerWidth }));
    if (overflow.content > overflow.viewport + 1) throw Error('Mobile overflow: ' + JSON.stringify(overflow));
    await page.screenshot({ path: 'tmp/film-live-check/mobile.png', fullPage: false });
    if (errors.length) throw Error(errors.join('\n'));
    console.log(JSON.stringify({ desktop: 'pass', mobile: 'pass', scenes: 500, previews: 5000, renderedPreviews: 12,
      pagination: galleryCalls.some(c => c.offset === 12), filter: galleryCalls.some(c => c.scene === 7), pauseResume: 'pass', preservedDraft: 'pass', errors }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
