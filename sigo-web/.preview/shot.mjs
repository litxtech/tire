import { spawn } from 'node:child_process';
import { writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url = 'http://127.0.0.1:4173/', width = '1440', height = '900', out = 'preview.png', mode = 'viewport'] = process.argv.slice(2);
const port = 9333;
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const profile = await mkdtemp(join(tmpdir(), 'sigo-preview-'));
const proc = spawn(chrome, [
  '--headless=new',
  '--disable-gpu',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDevtools() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return;
    } catch {
      // not ready yet
    }
    await sleep(200);
  }
  throw new Error('devtools did not start');
}

await waitForDevtools();
const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});

let seq = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  }
};

function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: Number(width),
  height: Number(height),
  deviceScaleFactor: 1,
  mobile: Number(width) < 700,
});
await send('Page.navigate', { url });

for (let i = 0; i < 100; i += 1) {
  const state = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
  if (state.result.value === 'complete') break;
  await sleep(100);
}

await send('Runtime.evaluate', {
  expression: `(async () => {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));
    const style = document.createElement('style');
    style.textContent = 'body::before{position:absolute !important;inset:0 !important;height:100% !important;}';
    document.head.appendChild(style);
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await new Promise((r) => setTimeout(r, 400));
  })()`,
  awaitPromise: true,
});

const metrics = await send('Page.getLayoutMetrics');
const content = metrics.cssContentSize || metrics.contentSize;

if (process.env.SHOT_JS) {
  await send('Runtime.evaluate', { expression: process.env.SHOT_JS, awaitPromise: true });
  await sleep(500);
}

const params = { format: 'png' };
if (mode === 'full') {
  params.captureBeyondViewport = true;
  params.clip = { x: 0, y: 0, width: Number(width), height: Math.ceil(content.height), scale: 1 };
}

const shot = await send('Page.captureScreenshot', params);
await writeFile(out, Buffer.from(shot.data, 'base64'));
console.log('saved', out, `${width}x${mode === 'full' ? Math.ceil(content.height) : height}`);

ws.close();
proc.kill();
