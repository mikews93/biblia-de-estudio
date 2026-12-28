// Capturas de las acuarelas como cita en un estudio y en la página del objeto (no es una prueba):
// node e2e/capturas-acuarelas.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts)
// y algunas acuarelas en dist/acuarelas con su índice (pipeline/acuarelas/indice.py).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike', correo: `capturas-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

const TEXTO = [
  '## El arca y el propiciatorio',
  'Dios mandó hacer un arca de madera de acacia cubierta de oro por dentro y por fuera ⟦1⟧. Encima iba el propiciatorio, de oro puro, con dos querubines que se miraban con las alas extendidas ⟦2⟧.',
  '⦅imagen:realia-4.1⦆',
  'Allí, entre los querubines, Dios prometió hablar con Moisés ⟦3⟧. Por eso el lugar donde se cubría el pecado era también el lugar del encuentro.',
  '## La luz del santuario',
  'El candelero se labraba de una sola pieza de oro, con copas en forma de flor de almendro ⟦4⟧.',
  '⦅imagen:realia-4.3.4⦆',
].join('\n\n');

const FUENTES = [
  { n: 1, label: 'Éxodo 25:10-11', ref: 'exo.25.10' },
  { n: 2, label: 'Éxodo 25:20', ref: 'exo.25.20' },
  { n: 3, label: 'Éxodo 25:22', ref: 'exo.25.22' },
  { n: 4, label: 'Éxodo 25:31-33', ref: 'exo.25.31' },
];
const ndjson = () =>
  [
    { type: 'paso', tipo: 'imagenes', texto: 'Éxodo 25' },
    { type: 'text', text: TEXTO },
    ...FUENTES.map((s) => ({ type: 'source', ...s })),
    { type: 'done' },
  ]
    .map((e) => JSON.stringify(e))
    .join('\n') + '\n';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme }) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript((cu) => {
    localStorage.setItem('cuenta', cu);
    localStorage.setItem('permiso-ia', 'si');
  }, JSON.stringify(cuenta));
  await p.route('**/api/estudiar', (route) => route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ndjson() }));
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function estudio(nombre, opts) {
  const p = await page(opts);
  await p.goto(`${BASE}/preguntar?q=${encodeURIComponent('¿Cómo era el arca del pacto?')}`);
  const cita = p.getByTestId('imagen-cita-realia-4.1').last();
  await cita.waitFor();
  await wait(4500);
  await cita.scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -160));
  await wait(800);
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
  await p.context().close();
}

async function objeto(nombre, opts) {
  const p = await page(opts);
  await p.goto(`${BASE}/objeto/realia-4.3.5`);
  await p.getByTestId('imagen-cita-realia-4.3.5').first().waitFor();
  await wait(4500);
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
  await p.context().close();
}

if (!process.env.SOLO_OBJETO) {
  await estudio('m-estudio', {});
  await estudio('o-estudio', { theme: 'oscuro' });
  await estudio('d-estudio', { desktop: true });
}
await objeto('m-objeto', {});
await objeto('o-objeto', { theme: 'oscuro' });
await objeto('d-objeto', { desktop: true });
await browser.close();
