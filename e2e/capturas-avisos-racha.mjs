// Capturas de los avisos para no perder las rachas (no es una prueba): node e2e/capturas-avisos-racha.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const ZONA = 'America/Bogota';
// Viernes 4 de diciembre de 2026, 8 de la mañana en Bogotá.
const AHORA = new Date('2026-12-04T13:00:00Z');

const at = (fecha, h, m = 0) => new Date(`${fecha}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00-05:00`).getTime();
const dia = (n) => new Date(Date.UTC(2026, 11, 4 + n)).toISOString().slice(0, 10);

/**
 * Devocional del 27 de noviembre al 2 de diciembre (6 días), el 3 fue su día libre y hoy es el último día. Lectura
 * desde el 20 de noviembre (sin hoy) y entra a Zarza desde el 1 de noviembre. Suele abrir la Biblia hacia las 6:45.
 */
function datos() {
  const registro = {};
  const anota = (fecha, tipo, ref, titulo, h, m = 0) => (registro[`${fecha}|${tipo}|${ref}`] = { tipo, t: at(fecha, h, m), titulo });
  for (let n = -7; n <= -2; n++) anota(dia(n), 'devocional', `jhn.${n + 20}`, `Juan ${n + 20}`, 6, 40 + (n % 3) * 5);
  for (let n = -14; n <= -1; n++) anota(dia(n), 'capitulo', `jhn.${n + 20}`, '', 6, 35 + (n % 4) * 4);
  for (let n = -33; n <= -1; n++) anota(dia(n), 'visita', 'app', 'Abriste Zarza', 6, 30);
  return { actividad: registro };
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });

async function page({ desktop = false, theme = 'claro' } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', timezoneId: ZONA };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 900 }, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: AHORA });
  await p.clock.resume();
  await p.addInitScript((d) => {
    if (sessionStorage.getItem('sembrado')) return;
    sessionStorage.setItem('sembrado', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('ultima-lectura', JSON.stringify({ book: 'jhn', chapter: 19 }));
  }, datos());
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};
const ir = async (p, testId, offset = 90) => {
  await p.getByTestId(testId).evaluate((el, o) => {
    let s = el.parentElement;
    while (s && s.scrollHeight <= s.clientHeight + 4) s = s.parentElement;
    const top = el.getBoundingClientRect().top - o;
    (s ?? document.scrollingElement).scrollBy(0, top);
  }, offset);
  await wait(500);
};

for (const [pre, opts] of [
  ['m', {}],
  ['o', { theme: 'oscuro' }],
  ['d', { desktop: true }],
]) {
  const p = await page(opts);
  await p.goto(`${BASE}/notificaciones`);
  await p.getByTestId('avisos-racha').waitFor();
  await ir(p, 'avisos-racha', 130);
  await shot(p, `${pre}-1-avisos`);
  await ir(p, 'ejemplos-racha', 60);
  await shot(p, `${pre}-2-como-se-ven`);
  await ir(p, 'proteger-racha', 160);
  await shot(p, `${pre}-3-proteger`);
  await p.getByRole('button', { name: 'Pausar 1 semana' }).click();
  await wait(400);
  await shot(p, `${pre}-4-en-pausa`);
  await p.goto(`${BASE}/diario`);
  await p.getByTestId('racha').waitFor();
  await shot(p, `${pre}-5-diario-en-pausa`);
  await p.goto(`${BASE}/notificaciones`);
  await p.getByTestId('proteger-racha').waitFor();
  await ir(p, 'proteger-racha', 160);
  await p.getByRole('button', { name: 'Reanudar desde hoy' }).click();
  await p.goto(`${BASE}/diario`);
  await p.getByTestId('racha').waitFor();
  await shot(p, `${pre}-6-diario-ultimo-dia`);
  await p.context().close();
}

await browser.close();
