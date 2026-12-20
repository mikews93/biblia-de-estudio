// Capturas de «Lo que casi nadie nota» en el final del capítulo (no es una prueba): node e2e/capturas-casi-nadie-nota.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Móvil claro, oscuro y escritorio.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });

const alFinal = (p) =>
  p.evaluate(() => {
    for (const el of document.querySelectorAll('div')) {
      if (el.offsetParent === null || el.scrollHeight <= el.clientHeight + 4) continue;
      const { overflowY } = getComputedStyle(el);
      if (overflowY === 'auto' || overflowY === 'scroll') el.scrollTop = el.scrollHeight;
    }
  });

for (const [pre, opts] of [['m', {}], ['o', { oscuro: true }], ['d', { escritorio: true }]]) {
  const scheme = { colorScheme: opts.oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const c = await b.newContext(
    opts.escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  // Sin la invitación a instalar ni a los avisos: así se ve lo que ve quien ya tiene la app.
  await c.addInitScript(() => {
    if (localStorage.getItem('_listo')) return;
    localStorage.setItem('_listo', '1');
    localStorage.setItem('bienvenida-vista', '1');
  });
  const p = await c.newPage();
  for (const [ruta, nombre] of [['/juan/21', 'juan-21'], ['/genesis/1', 'genesis-1']]) {
    await p.goto(`${BASE}${ruta}`);
    await p.waitForTimeout(5000);
    for (let i = 0; i < 6; i++) {
      await alFinal(p);
      await p.waitForTimeout(1500);
    }
    // Lo que sale antes (instalar la app en la web, la pregunta del capítulo) se cierra: después viene la palabra rara.
    for (let i = 0; i < 5; i++) {
      const sug = p.locator('[data-testid^="sugerencia-"]').filter({ visible: true }).first();
      const id = await sug.getAttribute('data-testid').catch(() => null);
      if (!id || id === 'sugerencia-rara') break;
      await sug.getByLabel(/^(Cerrar la sugerencia|No mostrar|Ahora no)/).filter({ visible: true }).first().click();
      await p.waitForTimeout(700);
    }
    await p.waitForTimeout(800);
    await alFinal(p);
    await p.waitForTimeout(800);
    const tarjeta = p.getByTestId('casi-nadie-nota');
    if (await tarjeta.isVisible().catch(() => false)) await tarjeta.scrollIntoViewIfNeeded();
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${pre}-1-${nombre}.png` });
  }
  // La hoja «Más» la tiene también cuando la sugerencia es otra.
  await p.getByLabel(/^Más de Génesis 1/).click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/${pre}-2-hoja-mas.png` });
  await p.keyboard.press('Escape');
  await p.goto(`${BASE}/juan/21`);
  await p.waitForTimeout(4000);
  for (let i = 0; i < 4; i++) {
    await alFinal(p);
    await p.waitForTimeout(1200);
  }
  await p.getByTestId('casi-nadie-nota').getByText('Ver dónde y compararlos').click();
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `${OUT}/${pre}-3-concordancia.png` });
  await c.close();
}
await b.close();
