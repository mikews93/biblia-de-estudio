import { chromium, devices } from '@playwright/test';
const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const cuenta = await (await fetch(`${BASE}/api/comunidades`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `tope-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }) })).json();
const TOPE = 'Por hoy ya preparaste 10 estudios nuevos con IA. Cada uno le cuesta a Zarza unos centavos, por eso hay un tope al día. Mañana se vuelve a llenar; mientras, todo lo que ya está preparado sigue abierto.';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
for (const [nombre, ctxOpts, scheme] of [['m-claro', devices['Pixel 7'], 'light'], ['m-oscuro', devices['Pixel 7'], 'dark'], ['d-claro', { viewport: { width: 1280, height: 860 } }, 'light']]) {
  const ctx = await browser.newContext({ ...ctxOpts, colorScheme: scheme, locale: 'es-ES', deviceScaleFactor: 2 });
  await ctx.addInitScript((c) => { localStorage.setItem('cuenta', JSON.stringify({ llave: c.llave, usuario: c.usuario })); localStorage.setItem('bienvenida', '"vista"'); }, cuenta);
  const page = await ctx.newPage();
  await page.route('**/api/estudiar', (r) => r.request().method() === 'POST'
    ? r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: TOPE, tope: 'cuenta', sembrar: true }) })
    : r.continue());
  await page.goto(`${BASE}/juan/1`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${nombre}-0.png` });
  const b = page.getByText(/^Estudiar$/).first();
  await b.click({ timeout: 8000 }).catch(e => console.log('no estudiar', e.message));
  await page.getByText('Profundo', { exact: true }).first().click({ timeout: 8000 }).catch(e => console.log('no profundo', e.message));
  await page.getByTestId('sembrar-tope').waitFor({ timeout: 15000 }).catch(e => console.log('no tope', e.message));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${nombre}.png` });
  await ctx.close();
}
await browser.close();
