// Capturas de los videos de Zarza a pantalla completa (no es una prueba):
// node e2e/capturas-video-completo.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts)
// y un video en dist/fotos-prueba/zarza/demo/prueba.webm (el Chromium de pruebas no trae H.264).
import { execSync } from 'node:child_process';
import { chromium, devices } from '@playwright/test';

const BASE = 'http://localhost:8081';
const OUT = process.argv[2];
const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';

async function api(accion, body = {}, llave) {
  const res = await fetch(`${BASE}/api/comunidades`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    body: JSON.stringify({ accion, ...body }),
  });
  if (!res.ok) throw new Error(`${accion}: ${await res.text()}`);
  return res.json();
}
const psql = (q) => execSync(`psql "${DB}" -qAt -c "${q.replace(/"/g, '\\"')}"`).toString().trim();

const r = Math.random().toString(36).slice(2, 6);
const otra = await api('registrarse', { nombre: 'Laura Gómez', correo: `laura-${r}@prueba.test`, clave: 'clave-segura-1' });
psql(`delete from publicaciones where clave like 'medio:%'; delete from zarza_medios;`);
const medio = psql(`insert into zarza_medios (tipo, urls, texto, formato) values ('video', '["/fotos-prueba/zarza/demo/prueba.webm"]',
  'Jonás y la ballena… ¿era una ballena? Jonás dice «un gran pez», y Mateo 12:40 usa kētos, un gran animal del mar. Lo que importa no es el animal: es que Dios no soltó a Jonás.', 'historia') returning id`).split('\n')[0];
// Un comentario de otra persona, para ver la hoja con algo.
const pubs = await api('descubrir', {}, otra.llave);
const video = pubs.publicaciones.find((p) => p.datos.medio === medio);
await api('comentar', { id: video.id, texto: 'No lo sabía, ¡qué bueno! Lo comparto con mi célula 🙌' }, otra.llave);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
async function page({ desktop = false, theme, sesion = true } = {}) {
  // Una cuenta nueva por recorrido, para que «Me gusta» empiece apagado.
  const yo = await api('registrarse', { nombre: 'Mike Blanco', correo: `video-${Math.random().toString(36).slice(2, 8)}@prueba.test`, clave: 'clave-segura-1' });
  const scheme = { colorScheme: theme === 'oscuro' ? 'dark' : 'light', locale: 'es-CO' };
  const ctx = await browser.newContext(
    desktop ? { viewport: { width: 1280, height: 860 }, ...scheme } : { ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, ...scheme },
  );
  const p = await ctx.newPage();
  await p.addInitScript(
    ([c, s]) => {
      if (s) localStorage.setItem('cuenta', c);
      localStorage.setItem('deslizar-guia', '1');
      // El video sale primero en «Más de Zarza».
      localStorage.setItem('deslizar-gustos', JSON.stringify({ video: 4 }));
    },
    [JSON.stringify(yo), sesion],
  );
  return p;
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const shot = async (p, name) => {
  await wait(900);
  await p.screenshot({ path: `${OUT}/${name}.png` });
};

async function hastaElVideo(p) {
  for (let i = 0; i < 12; i++) {
    if (await p.getByTestId('video-pantalla').first().isVisible().catch(() => false)) {
      const box = await p.getByTestId('video-pantalla').first().boundingBox();
      if (box && Math.abs(box.y) < 20) return;
    }
    await p.keyboard.press('ArrowDown');
    await wait(700);
  }
}

async function recorrido(prefix, opts) {
  const p = await page(opts);
  await p.goto(`${BASE}/comunidades`);
  await p.getByTestId('entrada-deslizar').click();
  await p.getByTestId('deslizar').waitFor();
  await wait(1500);
  await hastaElVideo(p);
  await wait(2500);
  await shot(p, `${prefix}-1-video`);
  await p.getByTestId('video-tocar').first().click({ position: { x: 150, y: 300 } });
  await wait(600);
  await shot(p, `${prefix}-2-pausado`);
  await p.getByTestId('video-tocar').first().click({ position: { x: 150, y: 300 } });
  await p.getByTestId('video-megusta').first().click();
  await shot(p, `${prefix}-3-me-gusta`);
  await p.getByTestId('video-comentar').first().click();
  await p.getByTestId('comentario-video').first().waitFor();
  await shot(p, `${prefix}-4-comentarios`);
  await p.getByTestId('comentarios-video').getByRole('button', { name: 'Cerrar' }).click();
  await wait(600);
  await p.getByTestId('video-compartir').first().click();
  await p.getByTestId('compartir-archivo').waitFor();
  await shot(p, `${prefix}-5-compartir`);
  await p.context().close();
}

async function enlace(prefix, opts) {
  const p = await page({ ...opts, sesion: false });
  await p.goto(`${BASE}/video/${medio}`);
  await p.getByTestId('video-pantalla').waitFor();
  await wait(2500);
  await shot(p, `${prefix}-6-enlace-sin-cuenta`);
  await p.context().close();
}

await recorrido('m', {});
await recorrido('o', { theme: 'oscuro' });
await recorrido('d', { desktop: true });
await recorrido('do', { desktop: true, theme: 'oscuro' });
await enlace('m', {});
await enlace('d', { desktop: true });
await browser.close();
console.log('listo', medio);
