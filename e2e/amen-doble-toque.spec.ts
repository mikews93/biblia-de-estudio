import { type APIRequestContext, type Locator } from '@playwright/test';
import postgres from 'postgres';

import { conSesion, cuentaNueva, expect, type Page, test } from './support/fixtures';

// Dos toques en Deslizar = «Amén», nuestro «me gusta» (Mike, 2026-12-19): salta la llama, queda guardado, nunca quita
// una reacción que ya había, y sin cuenta lleva a crearla.

const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';

const api = async (request: APIRequestContext, accion: string, body: object, llave?: string) => {
  const res = await request.post('/api/comunidades', {
    data: { accion, ...body },
    headers: llave ? { Authorization: `Bearer ${llave}` } : {},
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
};

test('dos toques en un versículo de un amigo dan Amén con la llama, y otro doble toque no lo quita', async ({ page, request }) => {
  const yo = await cuentaNueva(request, 'Lectora Amén');
  const o = await cuentaNueva(request, 'Amigo Amén');
  await api(request, 'pedirAmistad', { usuario: o.usuario.id }, yo.llave);
  await api(request, 'responderAmistad', { usuario: yo.usuario.id, aceptar: true }, o.llave);
  const { id } = await api(request, 'publicar', { tipo: 'resaltado', libro: 'psa', capitulo: 46, versiculo: 10, datos: { color: 'azul' } }, o.llave);
  await conSesion(page, yo);
  await page.addInitScript(() => localStorage.setItem('deslizar-guia', '1'));
  await page.goto('/comunidades/deslizar');
  const pantalla = page.getByTestId('deslizar-pantalla').first();
  await expect(pantalla).toBeVisible();
  const amen = pantalla.getByTestId('reaccion-amen');
  await expect(amen).toHaveAttribute('aria-selected', 'false');

  await pantalla.dblclick({ position: { x: 60, y: 300 } });
  await expect(pantalla.getByTestId('amen-que-salta')).toBeAttached();
  await expect(amen).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => (await api(request, 'publicacion', { id }, yo.llave)).publicacion?.miReaccion).toBe('amen');

  // Un segundo doble toque no la quita (solo pone, como en Instagram).
  await pantalla.dblclick({ position: { x: 60, y: 300 } });
  await page.waitForTimeout(500);
  await expect(amen).toHaveAttribute('aria-selected', 'true');
});

const conVideo = async (request: APIRequestContext, prueba: (ir: (page: Page) => Promise<Locator>, medio: string) => Promise<void>) => {
  // Una llamada antes crea las tablas de Zarza (zarza_medios) si esta prueba es la primera de su máquina.
  await api(request, 'descubrir', {});
  const sql = postgres(DB, { max: 1, onnotice: () => {} });
  const texto = `Video amén ${Math.random().toString(36).slice(2, 7)}`;
  const [m] = await sql<{ id: string }[]>`
    insert into zarza_medios (tipo, urls, texto, formato) values ('video', ${sql.json(['/fotos-prueba/no-existe.webm'])},
      ${texto}, 'historia') returning id`;
  const ir = async (page: Page) => {
    await page.addInitScript(() => {
      localStorage.setItem('deslizar-guia', '1');
      localStorage.setItem('deslizar-gustos', JSON.stringify({ video: 4 }));
    });
    await page.goto('/comunidades/deslizar');
    const video = page.getByTestId('video-pantalla').filter({ hasText: texto });
    for (let i = 0; i < 16 && !(await video.isVisible().catch(() => false)); i++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(450);
    }
    for (let i = 0; i < 12; i++) {
      const box = await video.boundingBox({ timeout: 2000 }).catch(() => null);
      if (box && Math.abs(box.y) < 10) break;
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(450);
    }
    await expect(video).toBeInViewport();
    return video;
  };
  try {
    await prueba(ir, m.id);
  } finally {
    await sql`delete from publicaciones where datos->>'medio' = ${m.id}`;
    await sql`delete from zarza_medios where id = ${m.id}`;
    await sql.end();
  }
};

test('en un video de Zarza dos toques dan Amén con la llama y no lo pausan', async ({ page, request }) => {
  await conVideo(request, async (ir, medio) => {
    const yo = await cuentaNueva(request, 'Lectora Video Amén');
    await conSesion(page, yo);
    const video = await ir(page);
    await video.getByTestId('video-tocar').dblclick({ position: { x: 100, y: 200 } });
    await expect(video.getByTestId('amen-que-salta')).toBeAttached();
    await expect(video.getByTestId('video-amen')).toHaveAttribute('aria-selected', 'true');
    await page.waitForTimeout(400);
    await expect(video.getByTestId('video-pausado')).toHaveCount(0);
    await expect
      .poll(async () => (await api(request, 'descubrir', {}, yo.llave)).publicaciones.find((p: { datos: { medio?: string } }) => p.datos.medio === medio)?.miReaccion)
      .toBe('amen');
  });
});

test('sin cuenta, dos toques en un video llevan a crearla', async ({ page, request }) => {
  await conVideo(request, async (ir) => {
    const video = await ir(page);
    await video.getByTestId('video-tocar').dblclick({ position: { x: 100, y: 200 } });
    await expect(page).toHaveURL(/\/registro/);
  });
});
