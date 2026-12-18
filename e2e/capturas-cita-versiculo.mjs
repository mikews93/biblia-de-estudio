// Capturas de la cita del versículo del día en Hoy (no es una prueba): node e2e/capturas-cita-versiculo.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Romanos 5:8 (la de la queja) y la cita más
// larga de la lista (1 Tesalonicenses 5:16), en un Android angosto, claro, oscuro y escritorio.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
// dayNumber de src/lib/daily.ts → fecha (mediodía en Bogotá) en la que sale el versículo número `i` de la lista.
const fechaDe = (i) => {
  for (let d = Date.parse('2026-12-01T17:00:00Z'); ; d += 86_400_000) {
    const f = new Date(d);
    const n = Math.floor((Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()) - Date.UTC(f.getUTCFullYear(), 0, 0)) / 86_400_000) + f.getUTCFullYear() * 366;
    if (n % 60 === i) return d;
  }
};

async function cita(pre, { i, oscuro = false, ancho = 412, escritorio = false }) {
  const scheme = { colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const ctx = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: ancho, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date(fechaDe(i)) });
  await p.clock.resume();
  await p.goto(`${BASE}/`);
  await p.waitForTimeout(6000);
  await p.getByTestId('hoy-versiculo').screenshot({ path: `${OUT}/${pre}.png` });
  await ctx.close();
}

await cita('m-1-romanos-claro', { i: 28 });
await cita('o-1-romanos-oscuro', { i: 28, oscuro: true });
await cita('o-2-romanos-angosto', { i: 28, oscuro: true, ancho: 360 });
await cita('o-3-tesalonicenses-angosto', { i: 54, oscuro: true, ancho: 360 });
await cita('d-1-romanos-escritorio', { i: 28, escritorio: true });
await cita('d-2-tesalonicenses-escritorio', { i: 54, escritorio: true, oscuro: true });
await browser.close();
