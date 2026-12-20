// Capturas del doble toque = Amén en Deslizar (no es una prueba):
// node e2e/capturas-amen-doble-toque.mjs <carpeta>, con el servidor de pruebas corriendo (npx tsx e2e/support/server.ts)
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
const correo = (n) => `${n}-${Math.random().toString(36).slice(2, 8)}@prueba.test`;

psql(`delete from publicaciones where clave like 'medio:%'; delete from zarza_medios;`);
psql(`insert into zarza_medios (tipo, urls, texto, formato) values ('video', '["/fotos-prueba/zarza/demo/prueba.webm"]',
  'Jonás y la ballena… ¿era una ballena? Lo que importa no es el animal: es que Dios no soltó a Jonás.', 'historia')`);

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
for (const [pref, desktop, scheme] of [['m', false, 'light'], ['o', false, 'dark'], ['d', true, 'light']]) {
  const yo = await api('registrarse', { nombre: 'Mike Blanco', correo: correo('yo'), clave: 'clave-segura-1' });
  const laura = await api('registrarse', { nombre: 'Laura Gómez', correo: correo('laura'), clave: 'clave-segura-1' });
  await api('pedirAmistad', { usuario: laura.usuario.id }, yo.llave);
  await api('responderAmistad', { usuario: yo.usuario.id, aceptar: true }, laura.llave);
  await api('publicar', { tipo: 'resaltado', libro: 'psa', capitulo: 46, versiculo: 10, datos: { color: 'azul' }, texto: 'Esto me sostuvo hoy' }, laura.llave);

  const opts = desktop ? { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 } : { ...devices['Pixel 7'] };
  const ctx = await browser.newContext({ ...opts, colorScheme: scheme, locale: 'es-CO' });
  const p = await ctx.newPage();
  await p.addInitScript((c) => {
    localStorage.setItem('cuenta', c);
    localStorage.setItem('comunidad-muro-primero', '1');
    localStorage.setItem('bienvenida-vista', '1');
    localStorage.setItem('deslizar-guia', '1');
    localStorage.setItem('deslizar-gustos', JSON.stringify({ video: 6 }));
  }, JSON.stringify(yo));
  await p.goto(BASE + '/comunidades/deslizar');
  const pantalla = p.getByTestId('deslizar-pantalla').first();
  await pantalla.waitFor();
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/${pref}-1-versiculo.png` });
  await pantalla.dblclick({ position: { x: 80, y: 320 } });
  await p.waitForTimeout(330);
  await p.screenshot({ path: `${OUT}/${pref}-2-doble-toque.png` });
  await p.waitForTimeout(1400);
  await p.screenshot({ path: `${OUT}/${pref}-3-amen-puesto.png` });

  const video = p.getByTestId('video-pantalla').first();
  for (let i = 0; i < 16 && !(await video.isVisible().catch(() => false)); i++) {
    await p.keyboard.press('ArrowDown');
    await p.waitForTimeout(500);
  }
  for (let i = 0; i < 12; i++) {
    const box = await video.boundingBox({ timeout: 2000 }).catch(() => null);
    if (box && Math.abs(box.y) < 10) break;
    await p.keyboard.press('ArrowDown');
    await p.waitForTimeout(500);
  }
  await p.waitForTimeout(1500);
  await video.getByTestId('video-tocar').dblclick({ position: { x: 120, y: 260 } });
  await p.waitForTimeout(330);
  await p.screenshot({ path: `${OUT}/${pref}-4-video-doble-toque.png` });
  await p.waitForTimeout(1400);
  await p.screenshot({ path: `${OUT}/${pref}-5-video-amen-puesto.png` });
  await ctx.close();
}
await browser.close();
