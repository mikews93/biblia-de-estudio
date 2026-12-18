import { type APIRequestContext } from '@playwright/test';
import path from 'node:path';
import postgres from 'postgres';

import { conSesion, cuentaNueva, expect, test } from './support/fixtures';

// Historias de 24 horas (Mike, 2026-12-18): una foto o un video corto para los amigos, primero en Deslizar, que se va
// al día, se puede reportar y nunca sale en el muro.

const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';

const api = async (request: APIRequestContext, accion: string, body: object, llave?: string) => {
  const res = await request.post('/api/comunidades', {
    data: { accion, ...body },
    headers: llave ? { Authorization: `Bearer ${llave}` } : {},
  });
  return { ok: res.ok(), json: await res.json() };
};

const amigos = async (request: APIRequestContext, a: { llave: string; usuario: { id: string } }, b: { llave: string; usuario: { id: string } }) => {
  await api(request, 'pedirAmistad', { usuario: b.usuario.id }, a.llave);
  await api(request, 'responderAmistad', { usuario: a.usuario.id, aceptar: true }, b.llave);
};

test('compartir una foto como historia: sale primero en Deslizar, la ve el amigo y no sale en el muro', async ({ page, browser, request }) => {
  const yo = await cuentaNueva(request, 'Ana Historias');
  const amiga = await cuentaNueva(request, 'Bea Amiga');
  const extrana = await cuentaNueva(request, 'Carla Extraña');
  await amigos(request, yo, amiga);

  await page.addInitScript(() => localStorage.setItem('deslizar-guia', '1'));
  await conSesion(page, yo);
  await page.goto('/comunidades');
  await page.getByTestId('historia-nueva').getByLabel('Compartir una historia').click();
  await expect(page).toHaveURL(/nueva-historia/);
  await expect(page.getByText('Solo la ven tus amigos')).toBeVisible();
  const [selector] = await Promise.all([page.waitForEvent('filechooser'), page.getByTestId('historia-elegir').click()]);
  await selector.setFiles(path.join(process.cwd(), 'dist', 'logo512.png'));
  await expect(page.getByTestId('historia-vista')).toBeVisible();
  await page.getByTestId('historia-texto').fill('Leyendo Salmos en el parque');
  await page.getByTestId('historia-compartir').click();

  // Directo a Deslizar, con la historia primero.
  await expect(page).toHaveURL(/comunidades\/deslizar/, { timeout: 15_000 });
  await expect(page.getByTestId('historia-autor').first()).toContainText('Tu historia');
  await expect(page.getByTestId('historia-foto').first()).toBeVisible();
  await expect(page.getByText('Leyendo Salmos en el parque').first()).toBeVisible();

  // La amiga la ve; una extraña, no; y no está en el muro de nadie.
  const deBea = await api(request, 'historias', {}, amiga.llave);
  expect(deBea.json.publicaciones.map((p: { texto: string }) => p.texto)).toContain('Leyendo Salmos en el parque');
  const deCarla = await api(request, 'historias', {}, extrana.llave);
  expect(deCarla.json.publicaciones).toHaveLength(0);
  const muro = await api(request, 'muro', { filtro: 'todos' }, amiga.llave);
  expect(muro.json.publicaciones.some((p: { tipo: string }) => p.tipo === 'historia')).toBe(false);

  // En Comunidad, la amiga ve mi cara con aro en la fila de historias; al tocarla, Deslizar empieza por ella.
  const otro = await browser.newContext();
  const page2 = await otro.newPage();
  await page2.addInitScript(() => localStorage.setItem('deslizar-guia', '1'));
  await conSesion(page2, amiga);
  await page2.goto('/comunidades');
  await page2.getByRole('button', { name: 'Historia de Ana Historias' }).click();
  await expect(page2.getByTestId('historia-autor').first()).toContainText('Ana Historias');
  // Reportar pide confirmar con un segundo toque.
  await page2.getByTestId('historia-reportar').first().click();
  await expect(page2.getByTestId('historia-reportar').first()).toContainText('¿Reportar?');
  await page2.getByTestId('historia-reportar').first().click();
  await expect(page2.getByTestId('historia-reportar').first()).toContainText('Reportada');
  await expect.poll(async () => (await api(request, 'historias', {}, amiga.llave)).json.publicaciones.length).toBe(0);
  await otro.close();
});

test('un video de historia, el tope de un archivo ajeno y que a las 24 horas ya no sale', async ({ request }) => {
  const yo = await cuentaNueva(request, 'Dani Video');
  const amigo = await cuentaNueva(request, 'Eli Amigo');
  await amigos(request, yo, amigo);
  // Un WebM mínimo: el servidor mira la marca de los primeros bytes.
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]).toString('base64');
  const subida = await api(request, 'subirHistoria', { archivo: webm }, yo.llave);
  expect(subida.ok).toBeTruthy();
  expect(subida.json.url).toMatch(/historias-.*\.webm$/);

  // No se puede publicar como historia un archivo de otra persona ni un enlace de afuera.
  const ajeno = await api(request, 'publicarHistoria', { url: subida.json.url, tipoMedio: 'video' }, amigo.llave);
  expect(ajeno.ok).toBe(false);
  const afuera = await api(request, 'publicarHistoria', { url: 'https://ejemplo.com/x.mp4', tipoMedio: 'video' }, yo.llave);
  expect(afuera.ok).toBe(false);

  const { json } = await api(request, 'publicarHistoria', { url: subida.json.url, tipoMedio: 'video' }, yo.llave);
  const ve = await api(request, 'historias', {}, amigo.llave);
  expect(ve.json.publicaciones.map((p: { id: string }) => p.id)).toContain(json.id);
  expect(ve.json.publicaciones[0].datos.tipoMedio).toBe('video');

  const sql = postgres(DB, { max: 1, onnotice: () => {} });
  await sql`update publicaciones set creado = now() - interval '25 hours' where id = ${json.id}`;
  await sql.end();
  const despues = await api(request, 'historias', {}, amigo.llave);
  expect(despues.json.publicaciones.map((p: { id: string }) => p.id)).not.toContain(json.id);
});
