// Capturas de «Lograr que terminen el devocional» (2026-12-21): no es una prueba.
// node e2e/capturas-terminar-devocional.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
// Sin cuenta y con la IA simulada del servidor de pruebas: primero alguien con cuenta prepara el devocional.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const RUTA = '/devocional/juan/15?v=5';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const cuenta = await (
  await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accion: 'registrarse', nombre: 'Prepara', correo: `capturas-${Date.now()}@prueba.test`, clave: 'clave-segura-1' }),
  })
).json();
{
  const ctx = await browser.newContext({ locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript((cu) => {
    localStorage.setItem('cuenta', cu);
    localStorage.setItem('permiso-ia', 'si');
  }, JSON.stringify(cuenta));
  await p.goto(BASE + RUTA);
  await p.getByRole('button', { name: 'Estoy listo · Leer' }).click();
  await p.getByRole('button', { name: 'Ya lo leí · Meditar' }).click();
  await p.getByText('PARA MEDITAR').waitFor();
  await ctx.close();
}

async function recorrido(prefijo, opciones) {
  const ctx = await browser.newContext({ locale: 'es-CO', deviceScaleFactor: 2, ...opciones });
  const p = await ctx.newPage();
  const shot = async (n) => {
    await wait(900);
    await p.screenshot({ path: `${OUT}/${prefijo}-${n}.png` });
  };
  await p.goto(BASE + RUTA);
  await p.getByText('AQUIÉTATE · 1 MIN').waitFor();
  await shot('1-aquietate');
  await p.getByRole('button', { name: 'Estoy listo · Leer' }).click();
  await shot('2-lee');
  await p.getByTestId('devocional-seguir').scrollIntoViewIfNeeded();
  await shot('3-lee-final');
  await p.getByRole('button', { name: 'Ya lo leí · Meditar' }).click();
  await p.getByText('PARA MEDITAR').waitFor();
  await p.getByTestId('devocional-detuvo').scrollIntoViewIfNeeded();
  await p.getByTestId('devocional-detuvo-5').click();
  await shot('4-medita-tocar');
  await p.getByRole('button', { name: 'Vive', exact: true }).click();
  await p.getByRole('button', { name: 'Ora', exact: true }).click();
  await shot('5-ora-terminar-aqui');
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: 'Amén ›' }).click();
  await shot('6-pide-terminar');
  await p.getByTestId('devocional-terminar').click();
  await shot('7-amen');
  await ctx.close();
}
await recorrido('m', { ...devices['Pixel 7'], deviceScaleFactor: 2 });
await recorrido('d', { viewport: { width: 1280, height: 860 } });
await browser.close();
