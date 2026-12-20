import { chromium, devices } from '@playwright/test';
const B='http://localhost:8081'; const OUT=process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
for (const [pref, desktop, scheme] of [['m', false, 'light'], ['o', false, 'dark'], ['d', true, 'light']]) {
  const opts = desktop ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 } : { ...devices['Pixel 7'] };
  const ctx = await browser.newContext({ ...opts, colorScheme: scheme, locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript(() => { localStorage.setItem('bienvenida-vista', '1'); });
  await p.goto(B + '/diseno');
  await p.getByTestId('diseno').first().waitFor();
  await p.waitForTimeout(1200);
  await p.addStyleTag({ content: '[data-testid=invitar-app]{display:none!important}' });
  const h = desktop ? 860 : 915;
  await p.mouse.move(desktop ? 640 : 200, 400);
  let antes = -1;
  for (let i = 1; i <= 16; i++) {
    await p.screenshot({ path: `${OUT}/${pref}-${String(i).padStart(2, '0')}.png` });
    await p.mouse.wheel(0, h - 160);
    await p.waitForTimeout(600);
    const y = await p.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => d.scrollTop)));
    if (y === antes) break;
    antes = y;
  }
  // demo del botón: guardando y guardado
  await ctx.close();
}
await browser.close();

// Un video corto de las animaciones en el teléfono (tema claro): tocar, esperar, terminar, elegir y encender.
{
  const ctx = await (await chromium.launch({ executablePath: process.env.CHROMIUM })).newContext({
    ...devices['Pixel 7'],
    colorScheme: 'light',
    locale: 'es-CO',
    recordVideo: { dir: OUT, size: { width: 412, height: 839 } },
  });
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem('bienvenida-vista', '1'));
  await p.goto(B + '/diseno');
  await p.addStyleTag({ content: '[data-testid=invitar-app]{display:none!important}' });
  const guardar = p.getByTestId('diseno-guardar').last();
  await guardar.scrollIntoViewIfNeeded();
  await p.mouse.wheel(0, 120);
  await p.waitForTimeout(800);
  await guardar.click({ delay: 180 });
  await p.waitForTimeout(2400);
  for (const nombre of ['Primario', 'Sembrar', 'Contorno']) {
    const b = p.getByRole('button', { name: nombre, exact: true }).last();
    await b.scrollIntoViewIfNeeded();
    await b.click({ delay: nombre === 'Sembrar' ? 1100 : 220 });
    await p.waitForTimeout(nombre === 'Sembrar' ? 1400 : 600);
  }
  const amen = p.getByRole('button', { name: 'Decir amén', exact: true }).last();
  await amen.scrollIntoViewIfNeeded();
  await p.mouse.wheel(0, 150);
  await p.waitForTimeout(400);
  await amen.click();
  await p.waitForTimeout(2600);
  await p.getByRole('button', { name: 'Ver la semilla otra vez' }).last().click();
  await p.waitForTimeout(4000);
  for (const nombre of ['Marcos', 'Lucas', 'Esperanza']) {
    const c = p.getByText(nombre, { exact: true }).last();
    await c.scrollIntoViewIfNeeded();
    await c.click({ delay: 150 });
    await p.waitForTimeout(450);
  }
  await p.getByText('Profundo', { exact: true }).last().click();
  await p.waitForTimeout(700);
  await p.getByRole('switch', { name: 'Lectura tranquila' }).last().click();
  await p.waitForTimeout(900);
  await p.getByRole('switch', { name: 'Lectura tranquila' }).last().click();
  await p.waitForTimeout(900);
  await ctx.close();
}
