// Capturas del menú de la foto, el recorrido guiado y la bienvenida con acuarelas (no es una prueba):
// node e2e/capturas-perfil-recorrido.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const AHORA = Date.parse('2026-12-28T15:00:00Z');

async function abrir(ruta, { oscuro = false, escritorio = false, persona = 'todo', lleno = true } = {}) {
  const scheme = { colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const ctx = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date(AHORA) });
  await p.clock.resume();
  await p.addInitScript(
    ({ persona, lleno }) => {
      if (!lleno) return;
      localStorage.setItem('ajustes', JSON.stringify({ persona, version: 'rv1909' }));
      localStorage.setItem('ultima-lectura', JSON.stringify({ book: 'luk', chapter: 15 }));
      localStorage.setItem('progreso', JSON.stringify({ chapters: { luk: [13, 14] }, days: ['2026-12-27'] }));
    },
    { persona, lleno },
  );
  await p.goto(`${BASE}${ruta}`);
  await p.waitForTimeout(4500);
  return { p, ctx };
}

for (const [pre, o] of [['m', {}], ['o', { oscuro: true }], ['d', { escritorio: true }]]) {
  // La bienvenida, paso 2: sin elegir y con «Predico o enseño».
  {
    const { p, ctx } = await abrir('/?bienvenida=1', { ...o, lleno: false });
    await p.getByRole('button', { name: 'Seguir' }).click();
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}/${pre}-1-bienvenida.png` });
    await p.getByTestId('tipo-predicar').click();
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}/${pre}-2-bienvenida-elegida.png` });
    await ctx.close();
  }
  // El recorrido: los dos pasos.
  {
    const { p, ctx } = await abrir('/?guia=1', o);
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${OUT}/${pre}-3-recorrido-1.png` });
    await p.getByTestId('recorrido-siguiente').click();
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}/${pre}-4-recorrido-2.png` });
    await ctx.close();
  }
  // El menú de la foto, con «Estudiar a fondo».
  {
    const { p, ctx } = await abrir('/', { ...o, persona: 'estudiar' });
    await p.getByTestId('hoy-perfil').click();
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${OUT}/${pre}-5-menu-foto.png` });
    await ctx.close();
  }
}
await browser.close();
