/* eslint-disable */
// Bağlantı önizleme çözümleyicisinin çevrimdışı denetimi.
// Kullanım: node scripts/test-link-preview.cjs
// Ağye çıkmaz: Worker'ın `/link/preview` yanıtını üreten saf fonksiyonlar test edilir.
const fs = require("fs");
const path = require("path");
const ts = require("typescript");
const Module = require("module");

const root = path.join(__dirname, "..");
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolve(request, ...args) {
  const mapped = request.startsWith("./") || request.startsWith("../") ? request : request;
  return originalResolve.call(this, mapped, ...args);
};
require.extensions[".ts"] = function register(module, filename) {
  const source = fs.readFileSync(filename, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(output, filename);
};

const { extractLinkPreviewMeta, normalizePreviewKey } = require("../src/link-preview.ts");
const { isPrivateHostname, safePublicUrl } = require("../src/url-safety.ts");

let passed = 0;
const failures = [];
function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    return;
  }
  failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
}
function equal(name, actual, expected) {
  check(name, actual === expected, `beklenen ${JSON.stringify(expected)}, gelen ${JSON.stringify(actual)}`);
}

const FULL = `<!doctype html><html><head>
<meta charset="utf-8">
<script>var ogTitle = "hack";</script>
<meta property="og:site_name" content="Example Daily">
<meta property="og:title" content="Bugün ne oldu? &quot;Her şey&quot; &amp; hiçbir şey">
<meta name="description" content="Meta etiketi olmayan siteler için açıklama yedeği." />
<meta property="og:image" content="/images/open-graph.png">
<meta property="og:image:width" content="1200">
<link rel="apple-touch-icon" href="/touch.png">
<link rel="icon" href="/site.ico">
<title>Başlık etiketi</title>
</head><body><h1>Merhaba</h1></body></html>`;

const parsed = extractLinkPreviewMeta(FULL, "https://www.example.com/news/story?utm=x");
equal("og:title çözümlendi", parsed.title, 'Bugün ne oldu? "Her şey" & hiçbir şey');
equal("og:site_name alan adı satırına geçti", parsed.site_name, "Example Daily");
equal("meta description yedeği", parsed.description, "Meta etiketi olmayan siteler için açıklama yedeği.");
equal("göreli og:image mutlaklaştı", parsed.image, "https://www.example.com/images/open-graph.png");
equal(".ico simge elendi", parsed.favicon, "https://www.example.com/touch.png");
check("script içeriği başlık olmadı", !/hack/.test(parsed.title ?? ""));

const TWITTER = `<head>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Twitter başlığı">
<meta name="twitter:description" content="Twitter açıklaması">
<meta name="twitter:image" content="https://cdn.example.org/a.jpg">
</head>`;
const tw = extractLinkPreviewMeta(TWITTER, "https://example.org/post");
equal("twitter:title yedeği", tw.title, "Twitter başlığı");
equal("twitter:description yedeği", tw.description, "Twitter açıklaması");
equal("twitter:image yedeği", tw.image, "https://cdn.example.org/a.jpg");
equal("og:site_name yoksa alan adı", tw.site_name, "example.org");

const BARE = `<html><head><title>  Sade   &nbsp;başlık &#8212; devam &#x1F600; </title></head></html>`;
const bare = extractLinkPreviewMeta(BARE, "https://plain.dev/");
equal("title etiketi boşluk ve entity temizliği", bare.title, "Sade başlık — devam 😀");
equal("görseli olmayan sayfa", bare.image, null);

const SVG = `<head>
<meta property="og:image" content="https://plain.dev/logo.svg">
<link rel="icon" type="image/svg+xml" href="https://plain.dev/favicon.svg">
</head>`;
const svg = extractLinkPreviewMeta(SVG, "https://plain.dev/");
equal("SVG og:image elendi", svg.image, null);
equal("SVG simge elendi", svg.favicon, null);

const LONG = `<head><meta property="og:title" content="${"a".repeat(400)}"></head>`;
const long = extractLinkPreviewMeta(LONG, "https://plain.dev/");
check("başlık 180 karaktere kırpıldı", (long.title ?? "").length === 180, `uzunluk ${(long.title ?? "").length}`);
check("kırpma ellipsis ile bitti", (long.title ?? "").endsWith("…"));

const EMPTY = `<html><body><p>JS sadece site</p></body></html>`;
const empty = extractLinkPreviewMeta(EMPTY, "https://spa.example/");
equal("metadata yoksa title null", empty.title, null);
equal("metadata yoksa description null", empty.description, null);
equal("alan adı yine de döner", empty.site_name, "spa.example");

// ---- adres bekçisi -------------------------------------------------------
equal("javascript: şeması reddedildi", safePublicUrl("javascript:alert(1)"), null);
equal("data: şeması reddedildi", safePublicUrl("data:text/html,<script>"), null);
equal("file: şeması reddedildi", safePublicUrl("file:///etc/passwd"), null);
equal("loopback reddedildi", safePublicUrl("http://127.0.0.1:8787/x"), null);
equal("link-local metadata reddedildi", safePublicUrl("http://169.254.169.254/latest/meta-data"), null);
equal("özel ağ reddedildi", safePublicUrl("http://10.0.0.5/"), null);
equal("localhost reddedildi", safePublicUrl("https://localhost/x"), null);
equal("kimlik bilgisi reddedildi", safePublicUrl("https://user:pass@example.com/"), null);
equal("boşluklu adres reddedildi", safePublicUrl("https://example.com/a b"), null);
equal("göreli ama base ile geçerli", safePublicUrl("/a.png", "https://example.com/x")?.toString(), "https://example.com/a.png");
equal("geçerli https adres kabul", safePublicUrl("https://example.com/x?a=1")?.hostname, "example.com");
check("üstel loopback biçimi engellendi", isPrivateHostname("0177.0.0.1") === true);
check("ondalık tek parça IP engellendi", isPrivateHostname("2130706433") === true);
check("boş host özel sayılır", isPrivateHostname(""));
check("normal alan adı özel değil", isPrivateHostname("example.com") === false);

// ---- önbellek anahtarı ---------------------------------------------------
equal("www ve / eşanlamlı", normalizePreviewKey(new URL("https://www.example.com/")), normalizePreviewKey(new URL("https://example.com")));
equal("trailing slash tekilleşti", normalizePreviewKey(new URL("https://example.com/a/")), normalizePreviewKey(new URL("https://example.com/a")));
check("query ayrımı korundu", normalizePreviewKey(new URL("https://example.com/a?b=1")) !== normalizePreviewKey(new URL("https://example.com/a?b=2")));

if (failures.length) {
  console.error(`FAILED ${failures.length}/${failures.length + passed}`);
  for (const failure of failures) console.error(" -", failure);
  process.exit(1);
}
console.log(`OK — ${passed} bağlantı önizleme denetimi geçti`);
