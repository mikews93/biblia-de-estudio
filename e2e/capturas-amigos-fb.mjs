// Capturas de sugerir amigos (no es una prueba): tus amigos de Facebook que ya usan Zarza en /comunidades/amigos, el
// aviso para vincular Facebook y «Elegir a alguien de tus contactos» en /invitar (selector del sistema simulado).
// node e2e/capturas-amigos-fb.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y psql.
import { execSync } from 'node:child_process';

import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';
const hoy = new Date().toISOString().slice(0, 10);
const r = Math.random().toString(36).slice(2, 6);
const psql = (q) => execSync(`psql "${DB}" -tAc "${q}"`).toString().trim();

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, hoy, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const cuenta = (nombre) => api('registrarse', { nombre, correo: `${nombre.replace(/\W/g, '').toLowerCase()}${r}@prueba.dev`, clave: 'clave-segura-1' });
const fb = (c) => `fb${r}${c.usuario.id.slice(0, 6)}`;

const mike = await cuenta('Mike Blanco');
const nuevo = await cuenta('Daniel Rojas');
const amigosFb = [await cuenta('Laura Gómez'), await cuenta('Pablo Ruiz'), await cuenta('Camila Herrera')];
for (const c of [mike, ...amigosFb]) {
  psql(`insert into cuentas_externas (proveedor, cuenta_id, usuario_id, nombre) values ('facebook', '${fb(c)}', '${c.usuario.id}', '${c.usuario.nombre}')`);
  if (c !== mike) psql(`insert into amigos_externos (usuario_id, proveedor, cuenta_id) values ('${mike.usuario.id}', 'facebook', '${fb(c)}')`);
}
// Alguien de su célula, para ver las dos listas.
const { id: grupo } = await api('crearGrupo', { nombre: 'Célula de los jueves', tipo: 'celula' }, mike.llave);
const codigo = psql(`select codigo from grupos where id = '${grupo}'`);
const ana = await cuenta('Ana Torres');
await api('unirse', { codigo }, ana.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page(quien, { desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(quien));
  // El selector de contactos de Chrome en Android, simulado: devuelve a Laura con su número sin indicativo.
  await p.addInitScript(() => {
    window.__abierto = null;
    navigator.contacts = { select: async () => [{ name: ['Rosa Martínez'], tel: ['300 555 1234'] }] };
    window.open = (u) => ((window.__abierto = u), null);
  });
  return p;
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const shot = async (p, name, full = false) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
};

for (const theme of ['claro', 'oscuro']) {
  const p = await page(mike, { theme });
  await p.goto(`${BASE}/comunidades/amigos`);
  await p.getByText('Tus amigos de Facebook en Zarza').waitFor({ timeout: 15000 });
  await p.getByText('Tus amigos de Facebook en Zarza').scrollIntoViewIfNeeded();
  await shot(p, `amigos-facebook-${theme}`);

  await p.goto(`${BASE}/invitar`);
  await p.getByTestId('elegir-contacto').waitFor({ timeout: 15000 });
  await shot(p, `invitar-contacto-${theme}`);
  await p.context().close();
}

const n = await page(nuevo);
await n.goto(`${BASE}/comunidades/amigos`);
await n.getByTestId('conectar-facebook').waitFor({ timeout: 15000 });
await n.getByTestId('conectar-facebook').scrollIntoViewIfNeeded();
await shot(n, 'amigos-vincular-facebook');

// Qué abre al elegir el contacto.
const c = await page(mike);
await c.goto(`${BASE}/invitar`);
await c.getByTestId('elegir-contacto').click();
await wait(600);
console.log('abre:', await c.evaluate(() => window.__abierto));

const d = await page(mike, { desktop: true });
await d.goto(`${BASE}/comunidades/amigos`);
await d.getByText('Tus amigos de Facebook en Zarza').waitFor({ timeout: 15000 });
await shot(d, 'amigos-facebook-escritorio', true);

await browser.close();
