// Capturas de «Encomienda tu 2027» (no es una prueba): node e2e/capturas-propositos.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts). Claro, oscuro y escritorio.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });
const DIC = Date.parse('2026-12-21T13:30:00Z');
const FEB = Date.parse('2027-02-02T13:30:00Z');
const D = 864e5;
const oraciones = [
  { id: 'o1', titulo: 'Trabajo para papá', created: Date.parse('2026-03-02T12:00:00Z'), versiculos: [], respondida: { fecha: Date.parse('2026-06-10T12:00:00Z'), nota: '' } },
  { id: 'o2', titulo: 'La salud de mi abuela', created: Date.parse('2026-05-02T12:00:00Z'), versiculos: [], respondida: { fecha: Date.parse('2026-08-01T12:00:00Z'), nota: '' } },
  { id: 'o3', titulo: 'Paz en la casa', created: Date.parse('2026-09-02T12:00:00Z'), versiculos: [], respondida: { fecha: Date.parse('2026-11-01T12:00:00Z'), nota: '' } },
];
const diario = Array.from({ length: 48 }, (_, i) => ({ id: `d${i}`, book: 'jhn', chapter: 3, verse: 16, reference: 'Juan 3:16', palabra: '', oracion: '', paso: '', created: Date.parse('2026-02-01T12:00:00Z') + i * 6 * D }));

async function ctx({ oscuro = false, escritorio = false, ahora = DIC, propositos = null }) {
  const scheme = { colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const c = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await c.newPage();
  await p.clock.install({ time: new Date(ahora) });
  await p.clock.resume();
  await p.addInitScript(
    ({ oraciones, diario, propositos }) => {
      if (localStorage.getItem('_listo')) return;
      localStorage.setItem('_listo', '1');
      localStorage.setItem('ultima-lectura', JSON.stringify({ book: 'jhn', chapter: 4 }));
      localStorage.setItem('oraciones', JSON.stringify(oraciones));
      localStorage.setItem('diario', JSON.stringify(diario));
      if (propositos) localStorage.setItem('propositos', JSON.stringify(propositos));
    },
    { oraciones, diario, propositos },
  );
  return { c, p };
}

const completa = async (p, path, ancho) => {
  const alto = await p.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((e) => (['auto', 'scroll'].includes(getComputedStyle(e).overflowY) ? e.scrollHeight : 0))));
  const antes = p.viewportSize();
  await p.setViewportSize({ width: ancho, height: Math.max(alto + 80, 900) });
  await p.waitForTimeout(900);
  await p.screenshot({ path });
  await p.setViewportSize(antes);
};

async function serie(pre, opts) {
  const ancho = opts.escritorio ? 1280 : 412;
  // 1. Hoy invita a encomendar
  let { c, p } = await ctx(opts);
  await p.goto(`${BASE}/`);
  await p.waitForTimeout(5000);
  await p.getByTestId('hoy-propositos').scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy?.(0, 0));
  await p.screenshot({ path: `${OUT}/${pre}-1-hoy.png` });
  // 2. La pantalla vacía
  await p.getByTestId('hoy-propositos').click();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${OUT}/${pre}-2-arriba.png` });
  // 3. Llenarla: gratitud, comienzos y una persona por quien orar
  await p.getByTestId('propositos-gracias').fill('Por mi familia. Porque me sostuvo en el cambio de trabajo y nunca nos faltó nada.');
  await p.getByText('Leer toda la Biblia', { exact: true }).click();
  await p.getByText('Orar cada mañana', { exact: true }).click();
  await p.getByTestId('area-familia').getByRole('button').first().click();
  await p.getByText('Un devocional en casa cada semana', { exact: true }).click();
  await p.getByTestId('area-caracter').getByRole('button').first().click();
  await p.getByText('Confiar en vez de afanarme', { exact: true }).click();
  await p.getByTestId('area-otros').getByRole('button').first().click();
  await p.getByText('Que … conozca a Cristo', { exact: true }).click();
  await p.keyboard.type('Andrés');
  await p.getByTestId('anadir-otros').click();
  await p.waitForTimeout(800);
  await p.getByTestId('area-otros').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${pre}-3-area.png` });
  await completa(p, `${OUT}/${pre}-4-completa.png`, ancho);
  // 4. Amén
  await p.getByTestId('propositos-amen').click();
  await p.waitForTimeout(800);
  await p.getByTestId('propositos-entregado').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${pre}-5-entregado.png` });
  const guardado = await p.evaluate(() => localStorage.getItem('propositos'));
  await c.close();

  // 5. En febrero: Hoy pregunta cómo va y se marca
  ({ c, p } = await ctx({ ...opts, ahora: FEB, propositos: JSON.parse(guardado) }));
  await p.goto(`${BASE}/`);
  await p.waitForTimeout(5000);
  await p.getByTestId('hoy-propositos').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${pre}-6-hoy-febrero.png` });
  await p.getByTestId('hoy-propositos').click();
  await p.waitForTimeout(2000);
  await p.getByText('Voy bien').first().click();
  await p.getByText('Me cuesta').nth(1).click();
  await p.getByText('Dios respondió').nth(3).click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${OUT}/${pre}-7-como-vas.png` });
  await completa(p, `${OUT}/${pre}-8-como-vas-completa.png`, ancho);
  await c.close();
}

await serie('m', {});
await serie('o', { oscuro: true });
await serie('d', { escritorio: true });
await browser.close();
