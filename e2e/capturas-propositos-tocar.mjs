// Capturas de tocar un área en «Encomienda tu 2027» (no es una prueba): node e2e/capturas-propositos-tocar.mjs <carpeta>
import { chromium, devices } from '@playwright/test';
const OUT = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
for (const [pre, opts] of [['m', { oscuro: false }], ['o', { oscuro: true }], ['d', { escritorio: true }]]) {
  const scheme = { colorScheme: opts.oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const c = await b.newContext(opts.escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await c.newPage();
  await p.clock.install({ time: new Date('2026-12-21T13:30:00Z') }); await p.clock.resume();
  await p.goto('http://localhost:8081/propositos');
  await p.waitForTimeout(5000);
  await p.getByTestId('area-dios').scrollIntoViewIfNeeded();
  await p.evaluate(() => { const s=[...document.querySelectorAll('*')].find(e=>['auto','scroll'].includes(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight); const t=document.querySelector('[data-testid=area-dios]'); s.scrollTop += t.getBoundingClientRect().top - 80; });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/${pre}-1-areas.png` });
  await p.getByTestId('area-caracter').click();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/${pre}-2-toca-caracter.png` });
  await p.getByTestId('area-familia').click();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/${pre}-3-toca-familia.png` });
  await c.close();
}
await b.close();
