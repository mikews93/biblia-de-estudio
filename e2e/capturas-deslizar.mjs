// Capturas de «Deslizar lo de hoy» en Comunidad (no es una prueba):
// node e2e/capturas-deslizar.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const hoy = new Date().toISOString().slice(0, 10);
const r = Math.random().toString(36).slice(2, 6);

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
const amigos = async (a, b) => {
  await api('pedirAmistad', { usuario: b.usuario.id }, a.llave);
  await api('responderAmistad', { usuario: a.usuario.id, aceptar: true }, b.llave);
};

const mike = await cuenta('Mike Blanco');
const laura = await cuenta('Laura Gómez');
const pablo = await cuenta('Pablo Ruiz');
const ana = await cuenta('Ana Torres');
for (const o of [laura, pablo, ana]) await amigos(mike, o);

await api('leido', { libro: 'jhn', capitulo: 3 }, pablo.llave);
await api('publicar', { tipo: 'pregunta', texto: '¿Cómo saben ustedes cuándo es Dios quien les habla y cuándo son solo sus propias ganas?' }, ana.llave);
await api('publicar', { tipo: 'resaltado', libro: 'psa', capitulo: 46, versiculo: 10, datos: { color: 'azul' }, texto: 'Lo necesitaba hoy, en medio de tanto afán.' }, laura.llave);
await api('publicar', { tipo: 'resaltado', libro: 'lam', capitulo: 3, versiculo: 22, datos: { color: 'amarillo' } }, pablo.llave);
await api('publicar', { tipo: 'resaltado', libro: 'isa', capitulo: 41, versiculo: 10, datos: { color: 'verde' } }, ana.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(mike));
  return p;
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const shot = async (p, name) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

async function recorrido(prefix, opts) {
  const p = await page(opts);
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('entrada-deslizar').getByText(/cosas nuevas/).waitFor({ timeout: 15000 });
  await shot(p, `${prefix}-1-comunidad`);
  await p.getByTestId('entrada-deslizar').click();
  await p.getByTestId('deslizar-pantalla').first().waitFor();
  await shot(p, `${prefix}-2-primero`);
  const paso = async () => {
    await p.keyboard.press('ArrowDown');
    await wait(500);
  };
  await paso();
  await p.getByTestId('reaccion-amen').nth(1).click();
  await shot(p, `${prefix}-3-amen`);
  await paso();
  await p.getByTestId('reaccion-ore').nth(2).click();
  await shot(p, `${prefix}-4-ore-pregunta`);
  await paso();
  await shot(p, `${prefix}-5-lectura`);
  await paso();
  await paso();
  await p.getByTestId('deslizar-final').getByText('Ya estás al día').waitFor();
  await shot(p, `${prefix}-6-final`);
  await p.context().close();
}

await recorrido('m', {});
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await browser.close();
