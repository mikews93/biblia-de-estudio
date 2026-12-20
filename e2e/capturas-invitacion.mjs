// Capturas de la invitación a un grupo y a la pareja (no es una prueba): node e2e/capturas-invitacion.mjs <carpeta>
// Con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const pad = (n) => String(n).padStart(2, '0');
const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

async function post(body, llave) {
  const r = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ hoy: hoy(), ...body }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j));
  return j;
}
const cuenta = (nombre) => post({ accion: 'registrarse', nombre });

const browser = await chromium.launch();
async function page(c, { device = 'Pixel 7', theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    device === 'desktop'
      ? { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, ...scheme }
      : { ...devices[device], viewport: { width: 412, height: 1100 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript((cu) => {
    localStorage.setItem('comunidad-muro-primero', '1');
    if (cu) localStorage.setItem('cuenta', cu);
  }, c ? JSON.stringify({ llave: c.llave, usuario: c.usuario }) : null);
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name, espera = 1200) => {
  await wait(espera);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

const ana = await cuenta('Ana María');
const { id } = await post({ accion: 'crearGrupo', nombre: 'Célula Los Olivos', tipo: 'celula', plan: { libro: 'jhn', inicio: hoy(), porDia: 1 } }, ana.llave);
const { grupo } = await post({ accion: 'grupo', grupo: id }, ana.llave);

for (const [theme, device] of [['claro', 'Pixel 7'], ['oscuro', 'Pixel 7'], ['claro', 'desktop']]) {
  const p = await page(ana, { device, theme });
  await p.goto(`${BASE}/grupos/${id}?nuevo=1`);
  await p.getByText('Invitar por WhatsApp').first().waitFor();
  await shot(p, `1-grupo-recien-creado-${theme}${device === 'desktop' ? '-escritorio' : ''}`);
  await p.context().close();
}

// Quien abre el enlace sin cuenta
{
  const p = await page(null);
  await p.goto(`${BASE}/unirse/${grupo.codigo}`);
  await p.getByText('Célula Los Olivos', { exact: true }).waitFor();
  await shot(p, '2-abre-el-enlace-sin-cuenta');
  await p.context().close();
}

// En pareja: esperando a que la otra persona acepte
const juan = await cuenta('Juan Pablo');
await post({ accion: 'parejaInvitar', etapa: 'casados' }, juan.llave);
for (const theme of ['claro', 'oscuro']) {
  const p = await page(juan, { theme });
  await p.goto(`${BASE}/pareja`);
  await p.getByText('Mandar por WhatsApp').first().waitFor();
  await shot(p, `3-pareja-esperando-${theme}`);
  await p.context().close();
}

await browser.close();
