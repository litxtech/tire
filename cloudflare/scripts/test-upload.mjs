// Kullanım: node scripts/test-upload.mjs <dosya> [--url https://...] [--token xxx] [--folder ad]
import { readFile } from "node:fs/promises";
import { basename } from "node:path";

const args = process.argv.slice(2);
const filePath = args[0];
if (!filePath) {
  console.error("Kullanım: node scripts/test-upload.mjs <dosya> [--url URL] [--token TOKEN] [--folder AD]");
  process.exit(1);
}
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 ? args[i + 1] : fallback;
};

const baseUrl = flag("url", "http://127.0.0.1:8787");
const token = flag("token", process.env.API_TOKEN);
const folder = flag("folder", null);
if (!token) {
  console.error("API_TOKEN bulunamadı (--token veya env)");
  process.exit(1);
}

const data = await readFile(filePath);
const form = new FormData();
form.set("file", new Blob([data]), basename(filePath));
if (folder) form.set("folder", folder);

const res = await fetch(`${baseUrl}/upload`, {
  method: "POST",
  headers: { authorization: `Bearer ${token}` },
  body: form,
});
console.log(res.status, JSON.stringify(await res.json(), null, 2));
