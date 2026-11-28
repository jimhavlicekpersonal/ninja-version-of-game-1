// Blueprint REPO-6: CI never ran the built game, which bundles the trimmed render/phaserBuild.js the tests never
// load. This serves dist/ like a static host, opens it in headless Chromium and waits for the village's first
// frame (main.ts marks #boot with "done"). Any uncaught page error, a failed same-origin request or no first frame within
// SMOKE_TIMEOUT_MS (default 90 s) fails it.
//   npm run build && npm run smoke:built
// Needs Playwright with Chromium (`npx playwright install --with-deps chromium` in CI; CHROMIUM_PATH optional).
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');
const timeout = Number(process.env.SMOKE_TIMEOUT_MS || 90_000);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };

if (!existsSync(join(dist, 'index.html'))) {
  console.error('smoke-built: no dist/index.html (run npm run build first)');
  process.exit(1);
}
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const file = normalize(join(dist, path.endsWith('/') ? `${path}index.html` : path));
  if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const problems = [];
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  // Console errors are not counted: a build with VITE_SERVER_URL logs its unreachable server here.
  page.on('requestfailed', (r) => { if (r.url().startsWith(origin)) problems.push(`request failed: ${r.url()} (${r.failure()?.errorText})`); });
  page.on('response', (r) => { if (r.url().startsWith(origin) && r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  const started = Date.now();
  await page.goto(`${origin}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout });
  const canvas = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    return c ? { w: c.width, h: c.height } : null;
  });
  if (!canvas || canvas.w === 0 || canvas.h === 0) problems.push('no game canvas after the first frame');
  console.log(`smoke-built: first village frame after ${Date.now() - started} ms; canvas ${canvas?.w}x${canvas?.h}`);
} catch (e) {
  problems.push(`no first frame: ${e instanceof Error ? e.message : e}`);
} finally {
  await browser.close();
  server.close();
}
if (problems.length) {
  for (const p of problems) console.error(`smoke-built: ${p}`);
  process.exit(1);
}
console.log('smoke-built: ok');
