// Capturas del arranque nuevo del Taller (no es una prueba): elegir el pasaje antes de crear el mensaje y la ayuda de
// la IA arriba del paso «Idea central».
// node e2e/capturas-taller-arranque.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
for (const [nombre, tema] of [
  ['claro', 'claro'],
  ['oscuro', 'oscuro'],
]) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript((tema) => {
    localStorage.setItem('ultima-lectura', JSON.stringify({ book: 'jhn', chapter: 11 }));
    const s = JSON.parse(localStorage.getItem('ajustes') || '{}');
    localStorage.setItem('ajustes', JSON.stringify({ ...s, theme: tema }));
  }, tema);
  await p.goto(`${BASE}/taller`);
  await p.getByText('O ármalo tú, paso a paso').waitFor();
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `${OUT}/1-taller-${nombre}.png` });
  await p.getByText('Sermón', { exact: false }).first().click();
  await p.getByText('¿Desde qué pasaje?').waitFor();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${OUT}/2-elegir-pasaje-${nombre}.png` });
  await p.getByText('Lo que venías leyendo').click();
  await p.getByText('¿No sabes por dónde empezar?').waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/3-idea-con-ayuda-${nombre}.png` });
  await ctx.close();
}
await browser.close();
