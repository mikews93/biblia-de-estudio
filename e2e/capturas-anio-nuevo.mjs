// Capturas de la tarjeta de Año Nuevo en Hoy (no es una prueba): node e2e/capturas-anio-nuevo.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Claro, oscuro y escritorio; el 26 y el 31 de diciembre
// (sin plan ni propósitos) y el 3 de enero (ya en el plan y con propósitos escritos).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const DIC26 = Date.parse('2026-12-26T14:00:00Z');
const DIC31 = Date.parse('2026-12-31T14:00:00Z');
const ENE3 = Date.parse('2027-01-03T14:00:00Z');

const plan = { id: 'biblia-anio-2027', def: 'biblia-anio', title: 'La Biblia en un año, juntos', readings: Array.from({ length: 300 }, () => ['gen', 1]), minutes: 18, daysPerWeek: 5, started: '2027-01-01', done: { 0: '2027-01-01' } };
const propositos = [{ id: 'p1', ano: 2027, area: 'dios', texto: 'Leer la Biblia cada mañana', estados: [], created: Date.parse('2026-12-31T15:00:00Z') }];

async function captura(nombre, { oscuro = false, escritorio = false, ahora = DIC31, enPlan = false }) {
  const scheme = { colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const c = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await c.newPage();
  await p.clock.install({ time: new Date(ahora) });
  await p.clock.resume();
  await p.addInitScript(
    ({ enPlan, plan, propositos }) => {
      if (localStorage.getItem('_listo')) return;
      localStorage.setItem('_listo', '1');
      localStorage.setItem('ultima-lectura', JSON.stringify({ book: 'jhn', chapter: 4 }));
      if (enPlan) {
        localStorage.setItem('planes', JSON.stringify({ plans: [plan] }));
        localStorage.setItem('propositos', JSON.stringify({ propositos, encomiendas: [] }));
      }
    },
    { enPlan, plan, propositos },
  );
  await p.goto(`${BASE}/`);
  await p.getByTestId('anio-nuevo-hoy').waitFor({ timeout: 20000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
  await c.close();
}

await captura('m-0-26-dic', { ahora: DIC26 });
await captura('m-1-31-dic', {});
await captura('o-1-31-dic', { oscuro: true });
await captura('d-1-31-dic', { escritorio: true });
await captura('m-2-3-ene-en-plan', { ahora: ENE3, enPlan: true });
await captura('o-2-3-ene-en-plan', { oscuro: true, ahora: ENE3, enPlan: true });
await browser.close();
