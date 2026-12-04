// Capturas de las publicaciones de Zarza en Comunidad (no es una prueba):
// node e2e/capturas-zarza-oficial.mjs <carpeta>, con el servidor de pruebas recién arrancado (ZARZA_OFICIAL=1 npx tsx e2e/support/server.ts:
// siembra una vez por día y por proceso)
// y en dist/fotos-prueba/zarza/demo/ un prueba.webm (el Chromium de pruebas no trae H.264) y las imágenes 1.jpg, 2.jpg y 3.jpg.
import { execSync } from 'node:child_process';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';
const r = Math.random().toString(36).slice(2, 6);

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const psql = (q) => execSync(`psql "${DB}" -q -c "${q.replace(/"/g, '\\"')}"`);

// La cuidadora (CUIDADORES del servidor de pruebas), recién llegada: sin amigos y sin nada en el muro.
const mike = await api('registrarse', { nombre: 'Mike Blanco', correo: 'cuidadora@prueba.test', clave: 'clave-segura-1' }).catch(() =>
  api('entrar', { correo: 'cuidadora@prueba.test', clave: 'clave-segura-1' }),
);
// Lo de las redes, ya guardado desde /cuidar (aquí, directo en la base).
psql(`delete from publicaciones where clave like 'zarza:%'; delete from zarza_medios;
  insert into zarza_medios (tipo, urls, texto, formato, veces) values
  ('video', '["/fotos-prueba/zarza/demo/prueba.webm"]', 'Jonás y la ballena… ¿era una ballena? Jonás dice «un gran pez», y Mateo 12:40 usa kētos, un gran animal del mar.', 'historia', 0),
  ('carrusel', '["/fotos-prueba/zarza/demo/1.jpg","/fotos-prueba/zarza/demo/2.jpg","/fotos-prueba/zarza/demo/3.jpg"]', 'Tres versículos para esta semana de Adviento.', 'historia', 1),
  ('historia', '["/fotos-prueba/zarza/demo/3.jpg"]', null, 'historia', 2);`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme } = {}) {
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript((c) => localStorage.setItem('cuenta', c), JSON.stringify(mike));
  return p;
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const shot = async (p, name, opts = {}) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png`, ...opts });
};

async function recorrido(prefix, opts) {
  const p = await page(opts);
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('post-zarza').first().waitFor({ timeout: 20000 });
  await wait(3500);
  await p.mouse.move(opts.desktop ? 640 : 200, 500);
  await p.mouse.wheel(0, 900);
  await shot(p, `${prefix}-1-muro`);
  await p.mouse.wheel(0, 800);
  await shot(p, `${prefix}-2-muro-abajo`);
  await p.mouse.wheel(0, 900);
  await shot(p, `${prefix}-3-muro-mas`);
  const video = p.getByTestId('zarza-video').first();
  await video.scrollIntoViewIfNeeded();
  await p.mouse.wheel(0, -120);
  await shot(p, `${prefix}-3b-video`);
  await video.click();
  await shot(p, `${prefix}-3c-video-sonando`);
  await p.goto(`${BASE}/comunidades/deslizar`);
  await p.getByTestId('deslizar-pantalla').first().waitFor();
  await shot(p, `${prefix}-4-deslizar`);
  await p.keyboard.press('ArrowDown');
  await shot(p, `${prefix}-5-deslizar-2`);
  await p.keyboard.press('ArrowDown');
  await shot(p, `${prefix}-6-deslizar-3`);
  await p.context().close();
}

await recorrido('m', {});
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });

// /cuidar → Redes
for (const [prefix, opts] of [['m', {}], ['d', { desktop: true }]]) {
  const p = await page(opts);
  await p.goto(`${BASE}/cuidar?tab=redes`);
  await p.getByText('Lo de las redes, en la Comunidad').waitFor({ timeout: 20000 });
  await wait(3500);
  await p.getByText('Lo de las redes, en la Comunidad').scrollIntoViewIfNeeded();
  await p.mouse.move(200, 500);
  await p.mouse.wheel(0, -160);
  await shot(p, `${prefix}-7-cuidar-redes`);
  await p.mouse.wheel(0, 700);
  await shot(p, `${prefix}-8-cuidar-guardados`);
  await p.context().close();
}
await browser.close();
