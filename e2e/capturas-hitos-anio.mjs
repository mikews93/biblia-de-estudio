// Capturas del camino de la historia (hitos y sellos) de «La Biblia en un año» (no es una prueba):
// node e2e/capturas-hitos-anio.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
// Tres momentos: al empezar (nada leído), a los 20 días (tres sellos y el siguiente) y con el plan terminado; además el
// sello en «Mis sellos». En móvil claro y oscuro, y escritorio.
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

const readings = [...readFileSync('src/lib/planCronologico.ts', 'utf8').split('CRONOLOGICO_POR_DIA')[0].matchAll(/\['([0-9a-z]+)', (\d+)\]/g)].map((m) => [m[1], Number(m[2])]);
const porDia = JSON.parse(readFileSync('src/lib/planCronologico.ts', 'utf8').split('CRONOLOGICO_POR_DIA: number[] =')[1].split(';')[0].replace(/,\s*\]/, ']'));
/** Los capítulos de los primeros `dias` días, leídos de lunes a viernes desde el 1 de enero de 2027. */
function hecho(dias) {
  const done = {};
  let c = 0;
  const fecha = new Date(2027, 0, 1);
  for (let d = 0; d < dias; d++) {
    while ([0, 6].includes(fecha.getDay())) fecha.setDate(fecha.getDate() + 1);
    const f = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
    for (let k = 0; k < porDia[d]; k++) done[c++] = f;
    fecha.setDate(fecha.getDate() + 1);
  }
  return done;
}
const plan = (dias) => ({
  id: 'biblia-anio-2027',
  def: 'biblia-anio',
  title: 'La Biblia en un año, juntos',
  readings,
  minutes: 0,
  daysPerWeek: 5,
  started: '2027-01-01',
  done: hecho(dias),
  ...(dias === porDia.length ? { finished: '2027-12-31' } : {}),
});

// Una cuenta nueva por contexto (los sellos se sincronizan con la cuenta) para ver la foto con el aro del camino y el
// nombre en el certificado.
const nuevaCuenta = async () => (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Mike Blanco', correo: `capturas-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function nuevo({ tema, desktop, dias, fecha }) {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date(fecha) });
  await p.addInitScript(([planes, cu]) => {
    localStorage.setItem('planes', planes);
    localStorage.setItem('cuenta', cu);
    localStorage.setItem('deslizar-guia', '1');
    localStorage.setItem('bienvenida-vista', '1');
  }, [JSON.stringify({ plans: dias < 0 ? [] : [plan(dias)] }), JSON.stringify(await nuevaCuenta())]);
  return p;
}

/** Cierra las tarjetas de sello nuevo que van bajando (una por sello ganado) para que no tapen la captura. */
async function cerrar(p) {
  for (let i = 0; i < 16; i++) {
    await wait(i ? 900 : 1600);
    const x = p.getByTestId('celebracion').getByLabel('Cerrar');
    if (!(await x.isVisible().catch(() => false))) return;
    await x.click().catch(() => {});
  }
}

async function camino(p, nombre) {
  await p.goto(`${BASE}/planes/biblia-anio`);
  const titulo = p.getByText('El camino de la historia', { exact: true });
  await titulo.waitFor({ timeout: 30000 });
  await cerrar(p);
  await titulo.scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -80));
  await wait(800);
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
}

for (const [tema, desktop, pre] of [
  ['claro', false, 'm'],
  ['oscuro', false, 'o'],
  ['claro', true, 'd'],
]) {
  let p = await nuevo({ tema, desktop, dias: 0, fecha: '2026-12-30T09:00:00' });
  await camino(p, `${pre}-1-al-empezar`);
  await p.goto(`${BASE}/planes/biblia-anio`);
  await p.getByTestId('premios-del-plan').waitFor({ timeout: 30000 });
  await cerrar(p);
  await p.getByTestId('premios-del-plan').scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${pre}-9-inicio-regalos.png` });
  await p.context().close();
  // Sin unirse: la invitación del plan y la tarjeta en Planes
  p = await nuevo({ tema, desktop, dias: -1, fecha: '2026-12-30T09:00:00' });
  await p.goto(`${BASE}/planes`);
  await p.getByTestId('premios-linea').first().waitFor({ timeout: 30000 });
  await cerrar(p);
  await p.getByTestId('premios-linea').first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${pre}-11-planes-reto.png` });
  await p.goto(`${BASE}/`);
  await p.getByTestId('anio-nuevo-hoy').waitFor({ timeout: 30000 });
  await cerrar(p);
  await p.getByTestId('premios-linea').first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${pre}-10-hoy-anio-nuevo.png` });
  await p.context().close();

  p = await nuevo({ tema, desktop, dias: 20, fecha: '2027-01-28T20:00:00' });
  await camino(p, `${pre}-2-dia-20`);
  await p.goto(`${BASE}/planes`);
  await p.getByTestId('plan-proximo-regalo').first().waitFor({ timeout: 30000 });
  await cerrar(p);
  await p.getByTestId('plan-proximo-regalo').first().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${pre}-12-tarjeta-plan.png` });
  await p.goto(`${BASE}/cuenta`);
  await p.getByTestId('aro-del-camino').first().waitFor({ timeout: 30000 });
  await cerrar(p);
  await p.screenshot({ path: `${OUT}/${pre}-6-foto-dia-20.png` });
  await p.goto(`${BASE}/planes/biblia-anio`);
  await p.getByText('El camino de la historia', { exact: true }).waitFor({ timeout: 30000 });
  await cerrar(p);
  if (!desktop) {
    await p.getByText(/Ver el camino entero/).click({ timeout: 10000 });
    await wait(900);
    await p.screenshot({ path: `${OUT}/${pre}-3-camino-entero.png`, fullPage: false });
  }
  await p.context().close();

  p = await nuevo({ tema, desktop, dias: porDia.length, fecha: '2027-12-31T20:00:00' });
  await camino(p, `${pre}-4-terminado`);
  await p.goto(`${BASE}/sellos?sello=anio-completa`);
  await cerrar(p);
  await p.screenshot({ path: `${OUT}/${pre}-5-sello-final.png` });
  await p.goto(`${BASE}/certificado`);
  await p.getByTestId('certificado').waitFor({ timeout: 30000 });
  await cerrar(p);
  await p.screenshot({ path: `${OUT}/${pre}-7-certificado.png` });
  await p.goto(`${BASE}/cuenta`);
  await p.getByTestId('aro-del-camino').first().waitFor({ timeout: 30000 });
  await cerrar(p);
  await p.screenshot({ path: `${OUT}/${pre}-8-foto-terminado.png` });
  await p.context().close();
}
await browser.close();
