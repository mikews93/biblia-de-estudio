// Capturas de «Leer el capítulo dentro del reto» (no es una prueba): node e2e/capturas-reto-leer.mjs <carpeta>, con el
// servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y CHROMIUM con la ruta del navegador. La portada con
// «Leer Hechos 17», la lectura dentro del reto, el final de la lectura y el pasaje de una cita sin salir de la pregunta.
import { randomUUID } from 'node:crypto';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const pastor = await api('registrarse', { nombre: 'Pastor Andrés Gómez', correo: `${randomUUID().slice(0, 8)}@prueba.test`, clave: 'clave-segura-1' });
const PREGUNTAS = [
  ['¿Por qué Lucas dice que los de Berea eran «más nobles»?', ['Eran de familias importantes', 'Recibieron la Palabra con solicitud y escudriñaban cada día', 'Le dieron dinero a Pablo', 'Expulsaron a los que causaban problemas'], 1, 'Hechos 17:11'],
  ['¿Qué altar encontró Pablo en Atenas?', ['Al Dios no conocido', 'A Júpiter', 'A César', 'A la diosa Diana'], 0, 'Hechos 17:23'],
  ['¿Qué dijo Pablo de Dios en el Areópago?', ['Que vive en templos hechos de manos', 'Que en él vivimos, nos movemos y somos', 'Que está lejos de nosotros', 'Que necesita ofrendas'], 1, 'Hechos 17:28'],
].map(([texto, opciones, correcta, cita]) => ({ texto, opciones, correcta, cita }));
const { codigo } = await api('retoCrear', { tipo: 'mensaje', titulo: 'Examinar cada día', pasaje: 'Hechos 17', preguntas: PREGUNTAS, abierta: '¿Qué vas a examinar esta semana?', tarea: null, dias: 7 }, pastor.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const shot = (p, nombre) => p.screenshot({ path: `${OUT}/${nombre}.png` });
for (const [pref, opciones] of [
  ['m', { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, colorScheme: 'light' }],
  ['o', { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, colorScheme: 'dark' }],
  ['d', { viewport: { width: 1280, height: 860 }, colorScheme: 'light' }],
]) {
  const ctx = await browser.newContext({ ...opciones, locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    localStorage.setItem('bienvenida-vista', '1');
    localStorage.setItem('deslizar-guia', '1');
  });
  p.on('pageerror', (e) => console.log('error:', e.message));
  await p.goto(`${BASE}/r/${codigo}`);
  await p.getByTestId('reto-leer').waitFor({ timeout: 30_000 });
  await wait(1200);
  await shot(p, `${pref}-1-portada`);
  await p.getByTestId('reto-leer').click();
  await p.getByTestId('reto-lectura-texto').waitFor();
  await wait(900);
  await shot(p, `${pref}-2-leyendo`);
  await p.getByTestId('reto-leido').scrollIntoViewIfNeeded();
  await wait(600);
  await shot(p, `${pref}-3-final-lectura`);
  await p.getByTestId('reto-leido').click();
  await p.getByTestId('reto-opcion-1').click();
  await p.getByTestId('reto-mensaje').waitFor();
  await wait(700);
  await p.getByText('Hechos 17:11 · Leer el pasaje').click();
  await p.getByTestId('reto-pasaje').waitFor();
  await wait(900);
  await shot(p, `${pref}-4-pasaje-sin-salir`);
  await ctx.close();
}
await browser.close();
