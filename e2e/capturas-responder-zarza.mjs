// Capturas de «Responder como Zarza» (no es una prueba): node e2e/capturas-responder-zarza.mjs <carpeta>,
// con el servidor de pruebas arrancado con ZARZA_OFICIAL=1 (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const cuenta = (nombre, correo) =>
  api('registrarse', { nombre, correo, clave: 'clave-segura-1' }).catch(() => api('entrar', { correo, clave: 'clave-segura-1' }));

const cuidadora = await cuenta('Mike Blanco', 'cuidadora@prueba.test');
const lucia = await cuenta('Lucía', 'lucia-zarza@prueba.test');
const { publicaciones } = await api('muro', {}, lucia.llave);
const pregunta = publicaciones.find((p) => p.autorOficial && p.tipo === 'pregunta') ?? publicaciones.find((p) => p.autorOficial);
const { comentarios } = await api('publicacion', { id: pregunta.id }, lucia.llave);
if (!comentarios.length) await api('comentar', { id: pregunta.id, texto: 'Que siga explicando todo desde lo que dice la Biblia.' }, lucia.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

async function recorrido(prefix, { desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', deviceScaleFactor: 2 };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(cuidadora));
  await p.goto(`${BASE}/comunidades/publicacion/${pregunta.id}`);
  const fila = p.getByText('Responder como Zarza').first();
  await fila.waitFor({ timeout: 20000 });
  await wait(1500);
  await fila.scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${prefix}-1-interruptor.png` });
  await p.getByRole('switch').first().click();
  await p.getByPlaceholder(/Escribe tu/).fill('¡Gracias, Lucía! Te escribimos un correo para entender mejor a qué te refieres. ¡Bendiciones!');
  await wait(600);
  await p.screenshot({ path: `${OUT}/${prefix}-2-escrita.png` });
  await p.getByRole('button', { name: 'Responder como Zarza' }).click();
  await p.getByTestId('comentario-zarza').last().waitFor();
  await wait(800);
  await p.getByTestId('comentario-zarza').last().scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/${prefix}-3-publicada.png` });
  await ctx.close();
}

await recorrido('m');
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await browser.close();
