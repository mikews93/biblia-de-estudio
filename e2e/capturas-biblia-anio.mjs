// Capturas de «La Biblia en un año, juntos» (no es una prueba): node e2e/capturas-biblia-anio.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

async function post(body, llave) {
  const r = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  return j;
}

const browser = await chromium.launch();
async function page(c, { theme, fecha, desktop } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', reducedMotion: 'reduce' };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 1100 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 1500 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(`${fecha}T10:00:00`));
  await p.addInitScript((cu) => {
    localStorage.setItem('comunidad-muro-primero', '1');
    if (cu) localStorage.setItem('cuenta', cu);
  }, c ? JSON.stringify({ llave: c.llave, usuario: c.usuario }) : null);
  return p;
}
const shot = async (p, name) => {
  await new Promise((r) => setTimeout(r, 1300));
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

// Antes de empezar (hoy, en diciembre): la invitación
for (const theme of ['claro', 'oscuro']) {
  const p = await page(null, { theme, fecha: '2026-12-20' });
  await p.goto(`${BASE}/planes/biblia-anio`);
  await p.getByText('Cómo funciona').first().waitFor();
  await shot(p, `1-invitacion-${theme}`);
  await p.context().close();
}

// Ya dentro, el martes 5 de enero
{
  const p = await page(null, { fecha: '2027-01-05' });
  await p.goto(`${BASE}/planes/biblia-anio`);
  await p.getByRole('button', { name: 'Unirme al reto' }).first().click();
  await p.getByText('Día 3 · hoy').first().waitFor();
  await shot(p, '2-mi-camino');
  await p.context().close();
}

// Un grupo de familia que la lee junta
const ana = await post({ accion: 'registrarse', nombre: 'Ana María' });
const { id } = await post({ accion: 'crearGrupo', hoy: '2027-01-05', nombre: 'Familia Restrepo', tipo: 'familia', plan: { reto: 'biblia-anio-2027' } }, ana.llave);
for (const [theme, desktop] of [['claro', false], ['oscuro', false], ['claro', true]]) {
  const p = await page(ana, { theme, fecha: '2027-01-05', desktop });
  await p.goto(`${BASE}/grupos/${id}`);
  await p.getByText('LA BIBLIA EN UN AÑO · DÍA 3 DE 261').first().waitFor();
  await shot(p, `3-grupo-${theme}${desktop ? '-escritorio' : ''}`);
  await p.context().close();
}
await browser.close();
