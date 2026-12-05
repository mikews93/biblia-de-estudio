// Capturas de «Deslizar lo de hoy» como historias (no es una prueba): tocar para pasar, mantener para pausar,
// la guía de la primera vez, lo ya visto y el versículo de Zarza en la versión elegida.
// node e2e/capturas-historias.mjs <carpeta>, con ZARZA_OFICIAL=1 npx tsx e2e/support/server.ts corriendo.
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
const ana = await cuenta('Ana Torres');
for (const o of [laura, ana]) await amigos(mike, o);
await api('publicar', { tipo: 'resaltado', libro: 'psa', capitulo: 46, versiculo: 10, datos: { color: 'azul' }, texto: 'Lo necesitaba hoy.' }, laura.llave);
await api('publicar', { tipo: 'pregunta', texto: '¿Cómo saben ustedes cuándo es Dios quien les habla?' }, ana.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const contador = (p) => p.getByText(/^\d+\/\d+$|^✓$/).first().innerText();

async function recorrido(prefix, { theme, desktop, video } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext({
    ...(desktop ? { viewport: { width: 1280, height: 860 } } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 } }),
    ...scheme,
    ...(video ? { recordVideo: { dir: OUT, size: { width: 412, height: 915 } } } : {}),
  });
  const p = await ctx.newPage();
  await p.addInitScript((c) => {
    localStorage.setItem('cuenta', c);
    // Lee en la PDT: el versículo de Zarza tiene que salir en la PDT, no en la RV1909.
    const a = JSON.parse(localStorage.getItem('ajustes') ?? '{}');
    localStorage.setItem('ajustes', JSON.stringify({ ...a, version: 'pdt' }));
  }, JSON.stringify(mike));
  const shot = async (name) => {
    await wait(400);
    await p.screenshot({ path: `${OUT}/${prefix}-${name}.png` });
  };
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('entrada-deslizar').getByText(/nuevas?/).waitFor({ timeout: 20000 });
  await shot('1-comunidad-nuevas');
  await p.getByTestId('entrada-deslizar').click();
  await p.getByTestId('deslizar-pantalla').first().waitFor();
  await p.getByTestId('deslizar-guia').waitFor();
  await wait(1700);
  await shot('2-guia-primera-vez');
  const { width, height } = p.viewportSize();
  const tocar = (x) => p.mouse.click(x, height * 0.42);
  await tocar(width * 0.8);
  await wait(700);
  console.log(prefix, 'tras tocar a la derecha:', await contador(p));
  await wait(2500);
  await shot('3-tocar-derecha-raya-llenandose');
  await p.mouse.move(width * 0.6, height * 0.42);
  await p.mouse.down();
  await wait(900);
  await shot('4-mantener-pausa');
  await wait(1500);
  await p.mouse.up();
  await tocar(width * 0.12);
  await wait(700);
  console.log(prefix, 'tras tocar a la izquierda:', await contador(p));
  // Sola: espera a que pase la pantalla sin tocar nada.
  const antes = await contador(p);
  await wait(13000);
  console.log(prefix, 'sin tocar nada, de', antes, 'a', await contador(p));
  // Hasta el final, y de vuelta a Comunidad: ya no hay nuevas.
  for (let i = 0; i < 12; i++) {
    if ((await contador(p)) === '✓') break;
    await tocar(width * 0.8);
    await wait(500);
  }
  await shot('5-final');
  console.log(prefix, 'vistas:', await p.evaluate(() => JSON.parse(localStorage.getItem('deslizar-vistas') ?? '[]').length));
  await p.getByText('Volver a Comunidad').click();
  await wait(2500);
  console.log(prefix, 'entrada al volver:', (await p.getByTestId('entrada-deslizar').innerText()).replace(/\n/g, ' '));
  await shot('6-comunidad-al-dia');
  await ctx.close();
}

await recorrido('m', { video: true });
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await browser.close();
