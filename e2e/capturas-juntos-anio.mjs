// Capturas de «La Biblia en un año» acompañados (no es una prueba): node e2e/capturas-juntos-anio.mjs <carpeta>, con el
// servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y DATABASE_URL de su base (para dejar el avance de Ana).
// Ana va en el día 21 e invita a Mike con su enlace: Mike ve dónde va, empieza ahí y queda en el grupo «Leyendo con Ana»,
// recuerda la lectura a quien le falta y entra a un grupo abierto. Ana ve a quién invitó y su regalo.
import { readFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';
import postgres from 'postgres';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const PLAN = 'biblia-anio-2027';

const fuente = readFileSync('src/lib/planCronologico.ts', 'utf8');
const readings = [...fuente.split('CRONOLOGICO_POR_DIA')[0].matchAll(/\['([0-9a-z]+)', (\d+)\]/g)].map((m) => [m[1], Number(m[2])]);
const porDia = JSON.parse(fuente.split('CRONOLOGICO_POR_DIA: number[] =')[1].split(';')[0].replace(/,\s*\]/, ']'));
/** Los índices de lectura de los primeros `dias` días. */
const indices = (dias) => Array.from({ length: porDia.slice(0, dias).reduce((a, b) => a + b, 0) }, (_, i) => i);
const plan = (dias) => ({
  id: PLAN,
  def: 'biblia-anio',
  title: 'La Biblia en un año, juntos',
  readings,
  minutes: 0,
  daysPerWeek: 5,
  started: '2027-01-01',
  done: Object.fromEntries(indices(dias).map((i) => [i, '2027-01-20'])),
});

const api = async (accion, body = {}, llave) =>
  (
    await fetch(`${BASE}/api/comunidades`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
      body: JSON.stringify({ accion, ...body }),
    })
  ).json();
const cuenta = (nombre) => api('registrarse', { nombre, correo: `juntos-${Date.now()}-${Math.random()}@prueba.test`, clave: 'clave-segura-1' });
/** Deja en la base el avance del plan de una cuenta (lo que sincronizaría su teléfono). */
async function avance(id, dias) {
  await sql`insert into datos (usuario_id, almacen, clave, valor, t) values (${id}, 'planes', ${PLAN}, ${sql.json({ def: 'biblia-anio' })}, 1) on conflict do nothing`;
  for (const i of indices(dias)) await sql`insert into datos (usuario_id, almacen, clave, valor, t) values (${id}, 'planes', ${`${PLAN}/d/${i}`}, ${sql.json('2027-01-20')}, 1) on conflict do nothing`;
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function nuevo({ tema, desktop, planes, cu }) {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2027-02-01T19:00:00') });
  await p.addInitScript(([pl, c]) => {
    // Solo la primera vez: lo que haga la persona (empezar el plan) sigue al cambiar de pantalla
    if (!localStorage.getItem('planes')) localStorage.setItem('planes', pl);
    if (!localStorage.getItem('cuenta')) localStorage.setItem('cuenta', c);
    localStorage.setItem('deslizar-guia', '1');
    localStorage.setItem('bienvenida-vista', '1');
  }, [JSON.stringify({ plans: planes }), JSON.stringify(cu)]);
  return p;
}
async function cerrar(p) {
  for (let i = 0; i < 16; i++) {
    await wait(i ? 900 : 1600);
    const x = p.getByTestId('celebracion').getByLabel('Cerrar');
    if (!(await x.isVisible().catch(() => false))) return;
    await x.click().catch(() => {});
  }
}
const foto = async (p, nombre, testID) => {
  if (testID) {
    await p.getByTestId(testID).first().scrollIntoViewIfNeeded();
    await p.evaluate(() => window.scrollBy(0, -90));
  }
  await wait(700);
  await p.screenshot({ path: `${OUT}/${nombre}.png` });
};

for (const [tema, desktop, pre] of [
  ['claro', false, 'm'],
  ['oscuro', false, 'o'],
  ['claro', true, 'd'],
]) {
  const ana = await cuenta('Ana Gómez');
  await avance(ana.usuario.id, 20);
  const { codigo } = await api('compania', { plan: PLAN }, ana.llave);
  const mike = await cuenta('Mike Blanco');

  // Mike llega con el enlace de Ana
  let p = await nuevo({ tema, desktop, planes: [], cu: mike });
  await p.goto(`${BASE}/planes/biblia-anio?de=${codigo}`);
  await p.getByTestId('invitado-al-plan').waitFor({ timeout: 30000 });
  await cerrar(p);
  await foto(p, `${pre}-1-invitado`);
  await p.getByTestId('empezar-donde-va').click();
  await p.getByTestId('invitado-listo').waitFor({ timeout: 30000 });
  await cerrar(p);
  await foto(p, `${pre}-2-empezo-con-ana`);
  // Su compañía: el grupo con Ana y recordarle la lectura
  await p.goto(`${BASE}/planes/biblia-anio`);
  await p.getByTestId('acompanados').first().waitFor({ timeout: 30000 }).catch(async () => {
    await p.screenshot({ path: `${OUT}/${pre}-x-full.png`, fullPage: true });
    throw new Error('sin acompanados: ' + (await p.evaluate(() => document.body.innerText.slice(0, 3000))));
  });
  await p.getByTestId('recordar-grupo').first().waitFor({ timeout: 30000 }).catch(async () => {
    await foto(p, `${pre}-x-debug`, 'acompanados');
    throw new Error('sin recordar');
  });
  await cerrar(p);
  await foto(p, `${pre}-3-leela-acompanado`, 'acompanados');
  await p.getByTestId('recordar-grupo').first().click();
  await wait(1500);
  await foto(p, `${pre}-4-recordado`, 'acompanados');
  // Un grupo abierto
  await p.getByTestId('grupo-abierto').click();
  await p.getByText('Gente que no se conoce, leyendo junta', { exact: true }).waitFor({ timeout: 30000 });
  await cerrar(p);
  await foto(p, `${pre}-5-grupo-abierto`);
  await p.context().close();

  // Ana: a quién invitó y su regalo (Mike ya lleva una semana)
  await avance(mike.usuario.id, 25);
  p = await nuevo({ tema, desktop, planes: [plan(20)], cu: ana });
  await p.goto(`${BASE}/planes/biblia-anio`);
  await p.getByTestId('mis-invitados').waitFor({ timeout: 30000 });
  await cerrar(p);
  await wait(2500);
  await cerrar(p);
  await foto(p, `${pre}-6-ana-invitados`, 'acompanados');
  await p.context().close();
}
await browser.close();
await sql.end();
