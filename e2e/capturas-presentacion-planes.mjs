// Capturas de la presentación de un plan (no es una prueba): node e2e/capturas-presentacion-planes.mjs <carpeta> [planes]
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const PLANES = (process.argv[3] ?? 'amor-40,juan-21,paz-ansiedad').split(',');

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
async function page({ theme, desktop } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', reducedMotion: 'reduce' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 2300 }, ...scheme },
  );
  return ctx.newPage();
}
for (const [i, id] of PLANES.entries()) {
  for (const modo of i === 0 ? ['claro', 'oscuro', 'escritorio'] : ['claro']) {
    const p = await page({ theme: modo === 'oscuro' ? 'oscuro' : 'claro', desktop: modo === 'escritorio' });
    await p.goto(`${BASE}/planes/${id}`);
    await p.getByTestId('plan-sobretitulo').first().waitFor();
    await new Promise((r) => setTimeout(r, 1800));
    await p.screenshot({ path: `${OUT}/${i + 1}-${id}-${modo}.png`, });
    await p.context().close();
  }
}
await browser.close();
