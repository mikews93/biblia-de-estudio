// Capturas de la invitación a instalar Zarza desde la web (franja y tarjeta del final del capítulo), no es una prueba:
// node e2e/capturas-instalar-web.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const IG = ' Instagram 361.0.0.35.82 (iPhone15,2; iOS 18_1; es_CO; es; scale=3.00; 1179x2556)';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ como, theme }) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  let opts;
  if (como === 'escritorio') opts = { viewport: { width: 1280, height: 900 }, ...scheme };
  else if (como === 'android') opts = { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme };
  else {
    const d = devices['iPhone 14'];
    opts = { ...d, ...scheme, userAgent: como === 'instagram' ? d.userAgent + IG : d.userAgent };
  }
  const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  // Sin la bienvenida de la primera vez.
  await p.addInitScript(() => localStorage.setItem('bienvenida', '1'));
  return p;
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

async function recorrido(prefix, como, theme) {
  const p = await page({ como, theme });
  await p.goto(`${BASE}/salmos/23`);
  await wait(5500);
  await p.screenshot({ path: `${OUT}/${prefix}-1-franja.png` });
  await p.getByTestId('invitacion-app').scrollIntoViewIfNeeded();
  await p.mouse.wheel(0, 250);
  await wait(1200);
  await p.screenshot({ path: `${OUT}/${prefix}-2-final-capitulo.png` });
  if (como === 'iphone') {
    await p.getByTestId('invitacion-app-instalar').click();
    await wait(800);
    await p.getByTestId('invitacion-app').scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/${prefix}-3-pasos.png` });
  }
  await p.context().close();
}

await recorrido('android-claro', 'android', 'claro');
await recorrido('android-oscuro', 'android', 'oscuro');
await recorrido('iphone-claro', 'iphone', 'claro');
await recorrido('instagram-claro', 'instagram', 'claro');
await recorrido('instagram-oscuro', 'instagram', 'oscuro');
await recorrido('escritorio-claro', 'escritorio', 'claro');
await recorrido('escritorio-oscuro', 'escritorio', 'oscuro');
await browser.close();
