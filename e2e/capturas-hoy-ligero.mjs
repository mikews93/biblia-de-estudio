// Capturas de Hoy más ligero (no es una prueba): node e2e/capturas-hoy-ligero.mjs <carpeta>
// Con el servidor de pruebas corriendo (ZARZA_OFICIAL=1 npx tsx e2e/support/server.ts). Claro, oscuro y escritorio,
// con alguien que lee, sigue dos planes (uno es Adviento) y ora por algo; y alguien nuevo, sin cuenta.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const post = async (accion, body) =>
  (await fetch(`${BASE}/api/comunidades`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, ...body }) })).json();
const cuenta = await post('registrarse', { nombre: 'Miguel Blanco', correo: `hoy-${Date.now()}@prueba.test`, clave: 'clave-segura-1' });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const DIA = 86_400_000;
// Martes 15 de diciembre de 2026, 3:30 p. m. en Bogotá
const AHORA = Date.parse('2026-12-15T20:30:00Z');
const juan = { id: 'juan', def: 'juan', title: 'El Evangelio de Juan', readings: Array.from({ length: 21 }, (_, i) => ['jhn', i + 1]), minutes: 10, daysPerWeek: 7, started: '2026-12-12', done: { 0: '2026-12-12', 1: '2026-12-13' } };
const adviento = { id: 'adviento-2026', def: 'adviento', title: 'Adviento: la promesa cumplida', readings: Array.from({ length: 25 }, (_, i) => ['luk', (i % 24) + 1]), minutes: 10, daysPerWeek: 7, started: '2026-12-01', done: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [i, '2026-12-14'])) };

async function hoy(pre, { oscuro = false, escritorio = false, conCuenta = true, lleno = true } = {}) {
  const scheme = { colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const ctx = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date(AHORA) });
  await p.clock.resume();
  await p.addInitScript(
    ({ cu, planes, lleno, ahora }) => {
      if (cu) localStorage.setItem('cuenta', cu);
      if (!lleno) return;
      localStorage.setItem('ultima-lectura', JSON.stringify({ book: '1ki', chapter: 21 }));
      localStorage.setItem('progreso', JSON.stringify({ chapters: { '1ki': [18, 19, 20], jhn: [1, 2] }, days: ['2026-12-14', '2026-12-15'] }));
      localStorage.setItem('planes', JSON.stringify({ plans: planes }));
      localStorage.setItem('oraciones', JSON.stringify([{ id: 'a1', titulo: 'Ansiedad por el trabajo nuevo', created: ahora - 2 * 864e5, versiculos: [] }]));
    },
    { cu: conCuenta ? JSON.stringify(cuenta) : null, planes: [juan, adviento], lleno, ahora: AHORA },
  );
  await p.goto(`${BASE}/`);
  await p.waitForTimeout(6000);
  await p.screenshot({ path: `${OUT}/${pre}-1-arriba.png` });
  // Toda la pantalla: la vista con scroll se alarga hasta su contenido.
  const alto = await p.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((e) => (getComputedStyle(e).overflowY === 'auto' || getComputedStyle(e).overflowY === 'scroll' ? e.scrollHeight : 0))));
  await p.setViewportSize({ width: escritorio ? 1280 : 412, height: Math.max(alto, 900) });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/${pre}-2-completa.png` });
  console.log(pre, 'alto', alto);
  await ctx.close();
}

await hoy('m');
await hoy('o', { oscuro: true });
await hoy('d', { escritorio: true });
await hoy('m-nuevo', { conCuenta: false, lleno: false });
await browser.close();
