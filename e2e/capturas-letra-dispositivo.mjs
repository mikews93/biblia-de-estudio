// Capturas de los ajustes de lectura con el tamaño de letra por dispositivo (no es una prueba):
// node e2e/capturas-letra-dispositivo.mjs <carpeta> [base]. Con la web servida (dist/) en la base indicada.
import { chromium, devices } from '@playwright/test';

const OUT = process.argv[2];
const BASE = process.argv[3] ?? 'http://localhost:8081';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

const casos = [
  { nombre: 'telefono-claro', disp: { ...devices['Pixel 7'], deviceScaleFactor: 2 }, theme: 'claro', fontSize: 18 },
  { nombre: 'telefono-oscuro', disp: { ...devices['Pixel 7'], deviceScaleFactor: 2 }, theme: 'oscuro', fontSize: 18 },
  { nombre: 'tablet-claro', disp: { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, theme: 'claro', fontSize: 25 },
  { nombre: 'escritorio-oscuro', disp: { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 }, theme: 'oscuro', fontSize: 21 },
];

for (const c of casos) {
  const ctx = await browser.newContext({ ...c.disp, locale: 'es-CO', serviceWorkers: 'block', colorScheme: c.theme === 'oscuro' ? 'dark' : 'light' });
  await ctx.addInitScript((s) => {
    localStorage.setItem('bienvenida', JSON.stringify({ vista: true }));
    localStorage.setItem('ajustes', JSON.stringify(s));
  }, { theme: c.theme, fontSize: c.fontSize });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/juan/1`);
  await p.getByLabel('Ajustes de lectura').first().click();
  await p.getByText('Solo este dispositivo').first().waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/${c.nombre}.png` });
  await ctx.close();
}
await browser.close();
