// Capturas de «Juan en 21 días» y «40 días de amor» (no es una prueba): node e2e/capturas-planes-juntos.mjs <carpeta>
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

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
async function page(c, { theme, desktop } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', reducedMotion: 'reduce' };
  const ctx = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 1100 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices['Pixel 7'], viewport: { width: 412, height: 1500 }, ...scheme },
  );
  const p = await ctx.newPage();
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

// La sección en Planes
{
  const p = await page(null);
  await p.goto(`${BASE}/planes`);
  const s = p.getByText('Para leer con alguien').first();
  await s.waitFor();
  await s.scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -80));
  await shot(p, '1-seccion-planes');
  await p.context().close();
}

// El plan antes de empezar
for (const theme of ['claro', 'oscuro']) {
  const p = await page(null, { theme });
  await p.goto(`${BASE}/planes/amor-40`);
  await p.getByText('Hechos el uno para el otro').first().waitFor();
  await shot(p, `2-amor-40-${theme}`);
  await p.context().close();
}
{
  const p = await page(null);
  await p.goto(`${BASE}/planes/juan-21`);
  await p.getByText('La Palabra se hizo carne').first().waitFor();
  await shot(p, '3-juan-21');
  await p.context().close();
}

// La pareja que lo lee junta, en su tercer día
const ana = await post({ accion: 'registrarse', nombre: 'Ana María' });
const hoy = new Date();
const inicio = new Date(hoy.getTime() - 2 * 86_400_000);
const local = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const g = await post({ accion: 'crearGrupo', nombre: 'Ana y Luis', tipo: 'familia', plan: { propio: 'ZARZAMR', inicio: local(inicio) } }, ana.llave);
for (const [theme, desktop] of [['claro', false], ['oscuro', false], ['claro', true]]) {
  const p = await page(ana, { theme, desktop });
  await p.goto(`${BASE}/grupos/${g.id}`);
  await p.getByText('Siete años que parecieron pocos días').first().waitFor();
  await shot(p, `4-pareja-${theme}${desktop ? '-escritorio' : ''}`);
  await p.context().close();
}

// Crear el grupo con el plan elegido
{
  const p = await page(ana);
  await p.goto(`${BASE}/grupos/nuevo?plan=ZARZAJN`);
  await p.getByText('POR ZARZA').first().waitFor();
  await shot(p, '5-crear-grupo-juan');
  await p.context().close();
}

await browser.close();
