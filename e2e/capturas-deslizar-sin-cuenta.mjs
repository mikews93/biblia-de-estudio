import { chromium, devices } from 'playwright';
const base = process.env.BASE;
const out = '/mnt/project-files/app/capturas/deslizar-sin-cuenta';
// Capturas de Deslizar sin cuenta: BASE=http://localhost:8099 node e2e/capturas-deslizar-sin-cuenta.mjs (con el servidor de e2e).
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
for (const [pref, desktop, scheme] of [['m', false, 'light'], ['o', false, 'dark'], ['d', true, 'light']]) {
  const opts = desktop ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 } : { ...devices['Pixel 7'] };
  const ctx = await browser.newContext({ ...opts, colorScheme: scheme, locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript(() => { localStorage.setItem('comunidad-muro-primero', '1'); localStorage.setItem('bienvenida-vista', '1'); });
  await p.goto(base + '/comunidades');
  await p.getByTestId('entrada-deslizar').waitFor();
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/${pref}-1-comunidad-sin-cuenta.png` });
  await p.getByTestId('entrada-deslizar').click();
  await p.getByTestId('deslizar-zarza').first().waitFor();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${pref}-2-deslizar-sin-cuenta.png` });
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${pref}-3-siguiente.png` });
  await ctx.close();
}
await browser.close();
