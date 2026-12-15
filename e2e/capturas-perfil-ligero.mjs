// Capturas del perfil (no es una prueba): node e2e/capturas-perfil-ligero.mjs <carpeta> [prefijo]
// Con el servidor de pruebas corriendo (ZARZA_OFICIAL=1 npx tsx e2e/support/server.ts). Claro, oscuro y escritorio,
// con alguien que tiene bio, iglesia, dos grupos y progreso.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const PRE = process.argv[3] ?? '';
const post = async (accion, body, llave) =>
  (
    await fetch(`${BASE}/api/comunidades`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
      body: JSON.stringify({ accion, ...body }),
    })
  ).json();
const cuenta = await post('registrarse', { nombre: 'Miguel Blanco', correo: `perfil-${Date.now()}@prueba.test`, clave: 'clave-segura-1' });
await post('guardarPerfil', { nombre: 'Miguel Blanco', apodo: 'Migue', bio: 'Siguiendo a Jesús con mi familia. Me encanta leer los profetas.', iglesia: 'Iglesia Conexión', ciudad: 'Envigado' }, cuenta.llave);
await post('crearGrupo', { nombre: 'Célula de los martes' }, cuenta.llave);
await post('crearGrupo', { nombre: 'Jóvenes Conexión' }, cuenta.llave);
const yo = await post('yo', {}, cuenta.llave);
const guardada = { ...cuenta, usuario: yo.usuario ?? cuenta.usuario };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' });

async function perfil(pre, { oscuro = false, escritorio = false } = {}) {
  const scheme = { colorScheme: oscuro ? 'dark' : 'light', locale: 'es-CO', timezoneId: 'America/Bogota' };
  const ctx = await browser.newContext(
    escritorio ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(
    ({ cu }) => {
      localStorage.setItem('cuenta', cu);
      localStorage.setItem('progreso', JSON.stringify({ chapters: { '1ki': [18, 19, 20], jhn: [1, 2] }, days: ['2026-12-14', '2026-12-15'] }));
    },
    { cu: JSON.stringify(guardada) },
  );
  await p.goto(`${BASE}/cuenta`);
  await p.waitForTimeout(6000);
  await p.screenshot({ path: `${OUT}/${PRE}${pre}-1-arriba.png` });
  const alto = await p.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map((e) => (getComputedStyle(e).overflowY === 'auto' || getComputedStyle(e).overflowY === 'scroll' ? e.scrollHeight : 0))));
  await p.setViewportSize({ width: escritorio ? 1280 : 412, height: Math.max(alto, 900) });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/${PRE}${pre}-2-completa.png` });
  console.log(pre, 'alto', alto);
  if (!escritorio) {
    await p.getByRole('button', { name: 'Editar perfil' }).click();
    await p.waitForTimeout(800);
    await p.getByTestId('editar-perfil').screenshot({ path: `${OUT}/${PRE}${pre}-3-editar.png` });
  }
  await ctx.close();
}

await perfil('m');
await perfil('o', { oscuro: true });
await perfil('d', { escritorio: true });
await browser.close();
