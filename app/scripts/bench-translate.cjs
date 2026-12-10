const http = require('http');
const fs = require('fs');

const src = fs.readFileSync('src/i18n/en.ts', 'utf8');
const re = /'([^']+)':\s*'((?:[^'\\]|\\.)*)'/g;
const entries = [];
let m;
while ((m = re.exec(src)) && entries.length < 60) {
  entries.push([m[1], m[2].replace(/\\'/g, "'")]);
}
const box = Object.fromEntries(entries);

const body = JSON.stringify({
  model: 'qwen3.5:4b',
  stream: false,
  think: false,
  format: 'json',
  options: { temperature: 0.1, num_predict: 6000 },
  messages: [
    {
      role: 'system',
      content:
        'Translate these UI strings to German (de-DE). Natural, concise mobile app wording. Preserve {placeholders} exactly. Return only a JSON object with identical keys.',
    },
    { role: 'user', content: JSON.stringify(box) },
  ],
});
const start = Date.now();
const req = http.request(
  {
    hostname: 'localhost',
    port: 11434,
    path: '/api/chat',
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
  },
  (res) => {
    let d = '';
    res.on('data', (c) => (d += c));
    res.on('end', () => {
      console.log('ms', Date.now() - start, 'bytes', d.length);
      try {
        const j = JSON.parse(d);
        console.log(j.message?.content?.slice(0, 1500));
      } catch {
        console.log(d.slice(0, 300));
      }
    });
  }
);
req.on('error', console.error);
req.end(body);
