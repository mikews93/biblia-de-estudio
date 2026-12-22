// Capturas del interlineal dentro del reto (no es una prueba): node e2e/capturas-reto-interlineal.mjs <carpeta>, con el
// servidor de pruebas corriendo (npx tsx e2e/support/server.ts) y CHROMIUM con la ruta del navegador. Un reto de
// Salmos 1 con una pregunta del hebreo: el lector con la franja del reto, la píldora al bajar, «Ya lo leí» al final, la
// pregunta con «Ver Salmos 1 en hebreo» y el lector en el versículo 2 con el interlineal.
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
const r = () => Math.random().toString(36).slice(2, 7);
const cuenta = (nombre) => api('registrarse', { nombre, correo: `${r()}@prueba.test`, clave: 'clave-segura-1' });
const pastor = await cuenta('Pastor Andrés Gómez');
const yo = await cuenta('Lucía Mesa');
const { codigo } = await api(
  'retoCrear',
  {
    tipo: 'mensaje',
    titulo: 'El árbol junto a las aguas',
    pasaje: 'Salmos 1',
    preguntas: [
      {
        texto: 'En el hebreo, el verbo «yehgeh» (meditar) aparece en el versículo 2. ¿Con qué palabra de día se acompaña?',
        opciones: ['yomam, «de día»', 'boker, «mañana»', 'erev, «tarde»', 'shabbat, «reposo»'],
        correcta: 0,
        cita: 'Salmos 1:2',
      },
      { texto: '¿Junto a qué está plantado el árbol?', opciones: ['Un camino', 'Corrientes de aguas', 'Un monte', 'Un templo'], correcta: 1, cita: 'Salmos 1:3' },
      { texto: '¿Qué hace el viento con los malos?', opciones: ['Los levanta', 'Los arrastra como tamo', 'Los planta', 'Nada'], correcta: 1, cita: 'Salmos 1:4' },
    ],
    abierta: '¿En qué vas a meditar esta semana?',
    tarea: 'Lee Salmos 1 cada mañana.',
    dias: 7,
  },
  pastor.llave,
);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const nuevoCtx = async ({ tema = 'claro', desktop = false } = {}) => {
  const scheme = { colorScheme: tema === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript((c) => {
    localStorage.setItem('cuenta', c);
    localStorage.setItem('deslizar-guia', '1');
    localStorage.setItem('bienvenida-vista', '1');
  }, JSON.stringify(yo));
  p.on('pageerror', (e) => console.log('error:', e.message));
  return { ctx, p };
};
const shot = (p, nombre) => p.screenshot({ path: `${OUT}/${nombre}.png` });

for (const [pre, opciones] of [
  ['m', { tema: 'claro' }],
  ['o', { tema: 'oscuro' }],
  ['d', { tema: 'claro', desktop: true }],
]) {
  const { ctx, p } = await nuevoCtx(opciones);
  await p.goto(`${BASE}/r/${codigo}`);
  await p.getByTestId('reto-leer').first().waitFor({ timeout: 30_000 });
  await wait(800);
  // Leer: el lector de siempre, con la franja del reto arriba y el interlineal puesto (hay una pregunta del hebreo).
  await p.getByTestId('reto-leer').first().click();
  await p.getByTestId('reto-franja').waitFor({ timeout: 20_000 });
  await wait(1500);
  await shot(p, `${pre}-1-lector-con-franja`);
  // Al bajar, la franja queda como píldora flotante.
  const vp = p.viewportSize();
  await p.mouse.move(vp.width / 2, vp.height / 2);
  await p.mouse.wheel(0, 900);
  await p.getByTestId('reto-volver-flota').waitFor({ timeout: 10_000 });
  await wait(900);
  await shot(p, `${pre}-2-pildora-al-bajar`);
  await p.getByTestId('reto-fin-lectura').scrollIntoViewIfNeeded();
  await wait(900);
  await shot(p, `${pre}-3-fin-ya-lo-lei`);
  await p.getByTestId('reto-leido').click();
  await p.getByTestId('reto-ver-texto').waitFor({ timeout: 15_000 });
  await wait(800);
  await shot(p, `${pre}-4-pregunta`);
  // Desde la pregunta: el lector en el versículo 2, con el interlineal.
  await p.getByTestId('reto-ver-texto').click();
  await p.getByTestId('reto-volver-flota').or(p.getByTestId('reto-franja')).first().waitFor({ timeout: 20_000 });
  await wait(2000);
  await shot(p, `${pre}-5-lector-versiculo-2`);
  await ctx.close();
}
await browser.close();
