// Capturas de «Deslizar lo de hoy» como TikTok (no es una prueba): sin barras, la pantalla que asoma la siguiente
// la primera vez, el «Ya estás al día» que invita a seguir y «más de Zarza» después (versículos en la versión
// elegida, carruseles de las redes), y «Al día» al volver.
// node e2e/capturas-historias.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts)
// y, para que haya carruseles, filas en zarza_medios.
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
    // Lee en la PDT: los versículos de Zarza tienen que salir en la PDT, no en la RV1909.
    localStorage.setItem('ajustes', JSON.stringify({ version: 'pdt' }));
  }, JSON.stringify(mike));
  const shot = async (name) => {
    await wait(350);
    await p.screenshot({ path: `${OUT}/${prefix}-${name}.png` });
  };
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('entrada-deslizar').getByText(/nuevas?/).waitFor({ timeout: 20000 });
  await shot('1-comunidad-nuevas');
  await p.getByTestId('entrada-deslizar').click();
  await p.getByTestId('deslizar-pantalla').first().waitFor();
  await shot('2-sin-barras');
  // El asomo llega a los 1,8 s: se fotografía cuando la siguiente pantalla se ve abajo.
  await p.getByTestId('deslizar-guia').getByText(/Desliza/).waitFor();
  await wait(100);
  await p.screenshot({ path: `${OUT}/${prefix}-3-asoma-la-siguiente.png` });
  await wait(4000);
  const bajar = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      await p.keyboard.press('ArrowDown');
      await wait(900);
    }
  };
  await bajar(2);
  await shot('4-al-dia-sigue-zarza');
  for (let i = 5; i <= 9; i++) {
    await bajar();
    await wait(600);
    await shot(`${i}-mas-de-zarza`);
  }
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('entrada-deslizar').getByText('Al día').waitFor({ timeout: 15000 });
  await shot('10-comunidad-al-dia');
  await ctx.close();
}

await recorrido('m', { video: true });
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await browser.close();
