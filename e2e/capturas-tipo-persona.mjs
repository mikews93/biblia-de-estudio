// Capturas de «Zarza para ti» (no es una prueba): node e2e/capturas-tipo-persona.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). La bienvenida con la pregunta nueva, Hoy para
// quien predica (con un mensaje a medias), para quien solo lee y para quien guía un grupo, y la pantalla /para-ti.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
// Lunes 28 de diciembre de 2026, 10 a. m. en Bogotá
const AHORA = Date.parse('2026-12-28T15:00:00Z');
const mensaje = {
  id: 'm1', tipo: 'sermon', titulo: 'La oveja que se perdió', pasaje: { book: 'luk', chapter: 15, from: 1, to: 7 }, plantilla: 'expositivo',
  observacion: 'El pastor deja las 99.', tema: 'Dios busca', complemento: '', necesidad: '', gracia: '', secciones: [], revision: [], seguimiento: '',
  minutos: 30, creado: '2026-12-24T15:00:00Z', actualizado: '2026-12-25T15:00:00Z',
};

async function abrir(ruta, { oscuro = false, escritorio = false, persona = 'todo', lleno = true } = {}) {
  const scheme = { colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const ctx = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date(AHORA) });
  await p.clock.resume();
  await p.addInitScript(
    ({ persona, lleno, mensaje }) => {
      if (!lleno) return;
      localStorage.setItem('ajustes', JSON.stringify({ persona, version: 'rv1909' }));
      localStorage.setItem('ultima-lectura', JSON.stringify({ book: 'luk', chapter: 15 }));
      localStorage.setItem('progreso', JSON.stringify({ chapters: { luk: [13, 14] }, days: ['2026-12-27'] }));
      localStorage.setItem('taller', JSON.stringify([mensaje]));
    },
    { persona, lleno, mensaje },
  );
  await p.goto(`${BASE}${ruta}`);
  await p.waitForTimeout(5000);
  return { p, ctx };
}

async function completa(p, nombre, escritorio = false) {
  const alto = await p.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((e) => (['auto', 'scroll'].includes(getComputedStyle(e).overflowY) ? e.scrollHeight : 0))));
  await p.setViewportSize({ width: escritorio ? 1280 : 412, height: Math.max(alto, 900) });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
}

// La bienvenida: el segundo paso, con «Predico o enseño» elegido.
for (const [pre, oscuro] of [['m', false], ['o', true]]) {
  const { p, ctx } = await abrir('/?bienvenida=1', { oscuro, lleno: false });
  await p.getByRole('button', { name: 'Seguir' }).click();
  await p.waitForTimeout(900);
  await p.getByTestId('tipo-predicar').click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/${pre}-1-bienvenida.png` });
  await ctx.close();
}

// Hoy según el tipo
for (const [nombre, opciones] of [
  ['m-2-hoy-predica', { persona: 'predicar' }],
  ['o-2-hoy-predica', { persona: 'predicar', oscuro: true }],
  ['m-3-hoy-lee', { persona: 'leer' }],
  ['o-3-hoy-lee', { persona: 'leer', oscuro: true }],
  ['m-4-hoy-guia', { persona: 'guiar' }],
  ['d-2-hoy-predica', { persona: 'predicar', escritorio: true }],
  ['m-5-hoy-de-todo', { persona: 'todo' }],
]) {
  const { p, ctx } = await abrir('/', opciones);
  await p.screenshot({ path: `${OUT}/${nombre}-arriba.png` });
  await completa(p, nombre, opciones.escritorio);
  await ctx.close();
}

// «Zarza para ti»
for (const [nombre, opciones] of [
  ['m-6-para-ti', { persona: 'leer' }],
  ['o-6-para-ti', { persona: 'predicar', oscuro: true }],
  ['d-6-para-ti', { persona: 'guiar', escritorio: true }],
]) {
  const { p, ctx } = await abrir('/para-ti', opciones);
  await completa(p, nombre, opciones.escritorio);
  await ctx.close();
}
await browser.close();
