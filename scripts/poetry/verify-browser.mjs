// Isolated headless browser; no personal browser profile, no external writes.
import { spawn } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const port = 19373;
await mkdir('tmp/node_modules', { recursive: true });
const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${process.cwd()}/tmp/node_modules/poetry-chrome-${Date.now()}`, 'about:blank'], { stdio: 'ignore', windowsHide: true });
let ws;
let sequence = 0;
const pending = new Map();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  for (let attempt = 0; attempt < 75; attempt++) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await delay(200); }
  }
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const handler = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) handler?.reject(new Error(JSON.stringify(message.error))); else handler?.resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
    return response.result.value;
  };
  await send('Page.enable');
  const poet = JSON.parse(await readFile('public/data/poetry/rafiel-eristavi.json', 'utf8'));
  const poem = poet.poems.find(p => p.title === 'გოგოს ჭირიმე');
  const cases = [
    { name: 'index-desktop', path: '/poetry/', width: 1280, height: 900 },
    { name: 'poet-desktop', path: '/poetry/rafiel-eristavi', width: 1280, height: 900 },
    { name: 'poem-mobile', path: '/poetry/rafiel-eristavi/' + encodeURIComponent(poem.slug), width: 390, height: 844 },
  ];
  await mkdir('docs/poetry/screenshots', { recursive: true });
  for (const item of cases) {
    await send('Emulation.setDeviceMetricsOverride', { width: item.width, height: item.height, deviceScaleFactor: 1, mobile: item.width < 500 });
    await send('Page.navigate', { url: 'http://127.0.0.1:4173' + item.path });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      ready = await evaluate('Boolean(document.querySelector(".poetry-page h1") && document.querySelector("#language-toggle"))');
      if (ready) break;
      await delay(100);
    }
    assert(ready, 'Page did not hydrate: ' + item.path);
    await delay(600);
    assert(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Horizontal overflow: ' + item.name);
    assert(await evaluate('Boolean(document.querySelector("link[rel=canonical]")?.href.includes("/poetry/"))'));
    assert(await evaluate(`JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)["@graph"].length > 0`));
    const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(`docs/poetry/screenshots/${item.name}.png`, Buffer.from(screenshot.data, 'base64'));
    if (item.name === 'index-desktop') {
      assert.equal(await evaluate('document.querySelectorAll("[data-poetry-poet]").length'), 6);
      await evaluate('document.querySelector("#poetry-search").value = "რაფიელ"; document.querySelector("#poetry-search").dispatchEvent(new Event("input"))');
      assert.equal(await evaluate('document.querySelectorAll("[data-poetry-poet]:not([hidden])").length'), 1);
      await evaluate('document.querySelector("#language-toggle").click()');
      assert.equal(await evaluate('document.documentElement.lang'), 'en');
      assert.equal(await evaluate('document.querySelector(".poetry-page h1").textContent'), 'Poetry');
      await evaluate('document.querySelector("#language-toggle").click()');
    }
    if (item.name === 'poem-mobile') {
      assert.equal(await evaluate('document.querySelector(".poem-text").textContent'), poem.text);
      assert(await evaluate('Boolean(document.querySelector(".poetry-recording iframe"))'));
    }
    console.log('PASS ' + item.name);
  }
  await send('Browser.close').catch(() => {});
} finally { ws?.close(); browser.kill(); }
