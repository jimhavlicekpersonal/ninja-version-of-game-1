/**
 * Beast Mode STB-06 (release audit 2026-12-06 Phase C): does a restored WebGL context repaint? Loses the context
 * with `WEBGL_lose_context`, restores it, and measures the share of non-black canvas pixels in the village and in a
 * practice battle, before the loss and after the restore; page errors are reported. Needs `npm run dev` and the
 * pre-installed Playwright Chromium (SwiftShader WebGL: a software GPU, not a phone).
 *
 *   node tools/ui/context-restore.mjs [--url=http://localhost:5173/] [--shots=dir]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const arg = (name, def) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? def;
const URL0 = arg('url', 'http://localhost:5173/');
const SHOTS = arg('shots', '');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

/**
 * Share of canvas pixels that differ from the frame's most common colour (the HUD hidden while it is taken): a lost
 * canvas shows one flat colour (the page behind it), a painted scene many.
 */
async function litShare(page, name) {
  await page.addStyleTag({ content: '#hud, #battle-hud { visibility: hidden !important; }' }).then((h) => (page.__hide = h));
  const png = await page.locator('#game canvas').first().screenshot(SHOTS ? { path: join(SHOTS, `${name}.png`) } : {});
  await page.evaluate((el) => el.remove(), page.__hide);
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const counts = new Map();
    for (let i = 0; i < d.length; i += 4) {
      const k = (d[i] >> 3) * 1024 + (d[i + 1] >> 3) * 32 + (d[i + 2] >> 3);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const [r, gr, b] = [(top[0] >> 10) << 3, ((top[0] >> 5) & 31) << 3, (top[0] & 31) << 3];
    let differs = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - gr) + Math.abs(d[i + 2] - b) > 40) differs++;
    return Math.round((differs / (d.length / 4)) * 1000) / 1000;
  }, png.toString('base64'));
}

/** Lose the context, measure while it is lost, restore it and give the repaint 4 s. */
async function loseAndRestore(page, name) {
  const kind = await page.evaluate(() => {
    const r = window.tk.game.renderer;
    window.__lost = 0;
    r.on?.('losewebgl', () => window.__lost++);
    const ext = r.gl?.getExtension('WEBGL_lose_context');
    if (!ext) return 'no-extension';
    window.__ext = ext;
    ext.loseContext();
    return r.gl instanceof WebGL2RenderingContext ? 'webgl2' : 'webgl1';
  });
  if (kind === 'no-extension') return { kind };
  await page.waitForTimeout(1500);
  const during = await litShare(page, `${name}-lost`);
  const heard = await page.evaluate(() => window.__lost);
  await page.evaluate(() => window.__ext.restoreContext());
  await page.waitForTimeout(4000);
  return { kind, during, heard };
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => {
  localStorage.setItem('tk.ageAskedAfterTutorial', JSON.stringify({ count: 3, last: Date.now() }));
  localStorage.setItem('tk.notifyAsked', '1');
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text()) && errors.push(`console: ${m.text()}`));
await page.goto(`${URL0}?debug`, { waitUntil: 'load' });
await page.waitForFunction(() => window.tk && document.querySelector('#boot')?.classList.contains('done'), null, { timeout: 120000 });
await page.evaluate(() => {
  const tk = window.tk;
  if (!tk.controller.state.tutorial.done) tk.controller.dispatch({ type: 'tutorial', step: 9, done: true });
  document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
});
await page.waitForTimeout(1500);
const report = { renderer: await page.evaluate(() => (window.tk.game.renderer.gl ? 'webgl' : 'canvas')) };
report.villageBefore = await litShare(page, 'village-before');
report.villageLoss = await loseAndRestore(page, 'village');
report.villageAfter = await litShare(page, 'village-after');
report.stuckCard = await page.evaluate(() => document.body.innerText.includes('graphics') || Boolean(document.querySelector('[data-id="graphics-lost"]')));

await page.evaluate(() => window.tk.app.practice({ ...window.tk.controller.state.army }));
await page.waitForFunction(() => window.tk.game.scene.isActive('battle'), null, { timeout: 30000 });
await page.waitForTimeout(3000);
report.battleBefore = await litShare(page, 'battle-before');
report.battleLoss = await loseAndRestore(page, 'battle');
report.battleAfter = await litShare(page, 'battle-after');
report.errors = errors;
console.log(JSON.stringify(report, null, 2));
await browser.close();
const lostReally = (l) => l.kind !== 'no-extension' && l.heard > 0 && l.during < 0.05;
const ok = lostReally(report.villageLoss) && lostReally(report.battleLoss) && report.villageAfter > 0.5 * report.villageBefore && report.battleAfter > 0.5 * report.battleBefore && errors.length === 0;
process.exit(ok ? 0 : 1);
