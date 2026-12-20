// Capturas de elegir varios versículos tocando (como YouVersion) y manteniendo presionado + arrastrando (no es una prueba).
// node e2e/capturas-arrastrar.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const verso = (p, t) => p.getByText(t, { exact: false }).filter({ visible: true }).last();
const punto = (l) =>
  l.evaluate((el) => {
    const r = [...el.getClientRects()].find((c) => c.width > 30) ?? el.getBoundingClientRect();
    return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 };
  });

for (const tema of ['claro', 'oscuro']) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], colorScheme: tema === 'oscuro' ? 'dark' : 'light', deviceScaleFactor: 2, locale: 'es-CO' });
  await ctx.addInitScript(() => localStorage.setItem('bienvenida', '1'));
  const p = await ctx.newPage();
  await p.goto(`${BASE}/juan/3`);
  await verso(p, 'Porque de tal manera amó Dios').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await wait(800);
  // Tocar uno y luego otro: se suman
  await verso(p, 'Porque de tal manera amó Dios').click();
  await wait(500);
  await p.screenshot({ path: `${OUT}/m-${tema}-1-uno.png` });
  await verso(p, 'Porque no envió Dios').click();
  await wait(600);
  await p.screenshot({ path: `${OUT}/m-${tema}-2-toque-suma.png` });
  await p.getByLabel('Quitar selección').filter({ visible: true }).first().click();
  await wait(500);
  await verso(p, 'Porque de tal manera amó Dios').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await wait(500);
  // Mantener presionado y arrastrar
  const a = await punto(verso(p, 'Porque de tal manera amó Dios'));
  const b = await punto(verso(p, 'Y esta es la condenación'));
  const cdp = await ctx.newCDPSession(p);
  const toque = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q.x, y: q.y, id: 1 }] : [] });
  await toque('touchStart', a);
  await wait(700);
  for (let i = 1; i <= 10; i++) await toque('touchMove', { x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 });
  await wait(300);
  await p.screenshot({ path: `${OUT}/m-${tema}-3-arrastrando.png` });
  await toque('touchEnd');
  await wait(700);
  await p.screenshot({ path: `${OUT}/m-${tema}-4-al-soltar.png` });
  await ctx.close();
}
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, locale: 'es-CO' });
await ctx.addInitScript(() => localStorage.setItem('bienvenida', '1'));
const p = await ctx.newPage();
await p.goto(`${BASE}/juan/3`);
await verso(p, 'Porque de tal manera amó Dios').evaluate((el) => el.scrollIntoView({ block: 'center' }));
await wait(800);
const a = await punto(verso(p, 'Porque de tal manera amó Dios'));
const b = await punto(verso(p, 'Y esta es la condenación'));
await p.mouse.move(a.x, a.y);
await p.mouse.down();
await wait(700);
await p.mouse.move(b.x, b.y, { steps: 8 });
await wait(300);
await p.screenshot({ path: `${OUT}/d-1-arrastrando.png` });
await p.mouse.up();
await wait(700);
await p.screenshot({ path: `${OUT}/d-2-al-soltar.png` });
await browser.close();
