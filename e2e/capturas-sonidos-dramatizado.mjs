// Capturas de la pestaña «Audio» de Cuidar Zarza: añadir sonidos a los dramatizados ya grabados (no es una prueba):
// node e2e/capturas-sonidos-dramatizado.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts).
// El servidor de dramatizado se simula con page.route.
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];

async function api(accion, body = {}) {
  const res = await fetch(`${BASE}/api/comunidades`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, ...body }) });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const correo = 'cuidar-e2e@prueba.test';
const cuida = await api('entrar', { correo, clave: 'clave-segura-1' }).catch(() => api('registrarse', { nombre: 'Mike', correo, clave: 'clave-segura-1' }));

const LISTA = [
  ...Array.from({ length: 22 }, (_, i) => ({ libro: 'rev', capitulo: i + 1, version: 'pdt', remezcla: i + 1 === 12, nueva: true })),
  { libro: 'luk', capitulo: 1, version: 'pdt', remezcla: false, nueva: true },
  { libro: 'luk', capitulo: 2, version: 'pdt', remezcla: false, nueva: true },
  { libro: 'mrk', capitulo: 1, version: 'rv1909', remezcla: false, nueva: false },
];
const LISTO = { estado: 'listo', url: '/x.mp3', duracion: 312, credito: '', tiempos: [[1, 4]], soloVoces: '/y.mp3' };
const AP12 = {
  ...LISTO,
  remezcla: {
    pista: '',
    anadidos: [
      { despues: 2, sonido: 'lib:parto', dur: 5, espera: false },
      { despues: 2, sonido: 'a woman crying out in the pains of childbirth, restrained, with echo', dur: 3, espera: true },
      { despues: 5, sonido: 'lib:bebe-llanto', dur: 3, espera: true },
      { despues: 7, sonido: 'lib:multitud-clamor', dur: 5, espera: false },
    ],
  },
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function abrir({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO', deviceScaleFactor: 2 };
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 900 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme });
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(cuida));
  await p.route('**/api/dramatizado**', (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('lista') === '1') return r.fulfill({ json: { capitulos: LISTA } });
    if (r.request().method() === 'POST') return r.fulfill({ json: { estado: 'grabando', fase: 'voces', hechas: 3, total: 40, remezcla: true } });
    return r.fulfill({ json: u.searchParams.get('chapter') === '12' ? AP12 : LISTO });
  });
  await p.goto(`${BASE}/cuidar?tab=audio`);
  await wait(2500);
  return p;
}

for (const [prefijo, opts] of [['m', {}], ['o', { theme: 'oscuro' }], ['d', { desktop: true }]]) {
  const p = await abrir(opts);
  await p.getByText('Sonidos que faltan').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await p.mouse.wheel(0, -120);
  await wait(600);
  await p.screenshot({ path: `${OUT}/${prefijo}-1-lista.png` });
  await p.getByRole('radio', { name: /Con añadidos/ }).or(p.getByText(/^Con añadidos ·/)).first().click();
  await wait(500);
  await p.getByRole('button', { name: /Apocalipsis 12/ }).click();
  await wait(1200);
  await p.getByRole('button', { name: /Apocalipsis 12/ }).evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await p.mouse.wheel(0, -260);
  await wait(500);
  await p.screenshot({ path: `${OUT}/${prefijo}-2-ap12.png` });
  if (prefijo === 'm') {
    await p.getByText(/^Sin añadidos ·/).first().click();
    await wait(500);
    await p.getByRole('button', { name: /Apocalipsis 13/ }).click();
    await wait(800);
    await p.getByRole('button', { name: 'Añadir sonidos' }).click();
    await wait(1200);
    await p.getByRole('button', { name: /Apocalipsis 13/ }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await wait(400);
    await p.screenshot({ path: `${OUT}/${prefijo}-3-anadiendo.png` });
  }
  await p.context().close();
}
await browser.close();
