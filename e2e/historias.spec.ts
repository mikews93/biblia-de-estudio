import { type APIRequestContext } from '@playwright/test';
import postgres from 'postgres';

import { conSesion, cuentaNueva, expect, test } from './support/fixtures';

// «Deslizar lo de hoy» como TikTok: sin barras ni contador; mientras no se ha deslizado nunca, la pantalla asoma la
// siguiente con un aviso, lo ya visto deja de contar como nuevo y al acabar lo nuevo de los amigos sigue, sin
// «Ya estás al día», lo de antes de los amigos y de Zarza.

const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';

const api = async (request: APIRequestContext, accion: string, body: object, llave?: string) => {
  const res = await request.post('/api/comunidades', {
    data: { accion, ...body },
    headers: llave ? { Authorization: `Bearer ${llave}` } : {},
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
};

test('deslizar como TikTok: asoma la siguiente la primera vez y al terminar lo nuevo sigue sin aviso', async ({ page, request }) => {
  const yo = await cuentaNueva(request, 'Lectora Deslizar');
  for (const [n, pub] of [
    ['Amigo Uno', { tipo: 'resaltado', libro: 'psa', capitulo: 46, versiculo: 10, datos: { color: 'azul' } }],
    ['Amiga Dos', { tipo: 'pregunta', texto: '¿Qué salmo te acompaña esta semana?' }],
  ] as const) {
    const o = await cuentaNueva(request, n);
    await api(request, 'pedirAmistad', { usuario: o.usuario.id }, yo.llave);
    await api(request, 'responderAmistad', { usuario: yo.usuario.id, aceptar: true }, o.llave);
    await api(request, 'publicar', pub, o.llave);
  }
  await conSesion(page, yo);
  await page.goto('/comunidades');
  const entrada = page.getByTestId('entrada-deslizar');
  await expect(page.getByTestId('deslizar-nuevas')).toHaveText('2', { timeout: 15_000 });
  await entrada.click();
  await expect(page.getByTestId('deslizar-pantalla').first()).toBeVisible();
  // Sin barras ni «1/2».
  await expect(page.getByText(/^\d+\/\d+$/)).toHaveCount(0);
  // La primera vez asoma la siguiente con el aviso.
  await expect(page.getByTestId('deslizar-guia').getByText('Desliza hacia arriba para ver más')).toBeVisible();

  // Pasar (flecha abajo en el computador, igual que deslizar) quita el aviso para siempre.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  // Se acaba lo nuevo de los amigos, pero no el deslizar: sin «Ya estás al día», sigue lo de Zarza.
  await expect(page.getByTestId('deslizar-zarza').first()).toBeInViewport();
  await expect(page.getByText('Ya estás al día')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('deslizar-nuevas')).toHaveCount(0);

  await entrada.click();
  await expect(page.getByTestId('deslizar-pantalla').first()).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('deslizar-guia')).toHaveCSS('opacity', '0');
});

test('con muchas pantallas solo se dibujan las cercanas, y la rueda del ratón pasa de una a otra', async ({ page, request }, info) => {
  const yo = await cuentaNueva(request, 'Lectora Fluida');
  const o = await cuentaNueva(request, 'Amigo Fluido');
  await api(request, 'pedirAmistad', { usuario: o.usuario.id }, yo.llave);
  await api(request, 'responderAmistad', { usuario: yo.usuario.id, aceptar: true }, o.llave);
  await api(request, 'publicar', { tipo: 'resaltado', libro: 'jhn', capitulo: 3, versiculo: 16, datos: { color: 'azul' } }, o.llave);
  await page.addInitScript(() => localStorage.setItem('deslizar-guia', '1'));
  await conSesion(page, yo);
  await page.goto('/comunidades/deslizar');
  await expect(page.getByTestId('deslizar-pantalla').first()).toBeVisible({ timeout: 15_000 });
  // Lo de Zarza trae decenas de versículos y reflexiones: no se montan todos a la vez (antes eran más de cien).
  await expect(page.getByTestId('deslizar-final')).toHaveCount(0);
  expect(await page.getByTestId('deslizar-pantalla').count()).toBeLessThanOrEqual(3);

  if (info.project.name !== 'escritorio') return;
  const lista = page.getByTestId('deslizar-lista');
  const alto = await lista.evaluate((l) => l.clientHeight);
  await page.mouse.move(640, 430);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 160);
  await expect.poll(() => lista.evaluate((l) => l.scrollTop)).toBe(alto);
  await expect(page.getByTestId('deslizar-zarza').first()).toBeInViewport();
});

test('después de lo nuevo vuelve, al azar, lo de antes de los amigos, y nunca se acaba', async ({ page, request }) => {
  const sql = postgres(DB, { max: 1, onnotice: () => {} });
  const yo = await cuentaNueva(request, 'Lectora Sin Fin');
  const o = await cuentaNueva(request, 'Amiga De Antes');
  await api(request, 'pedirAmistad', { usuario: o.usuario.id }, yo.llave);
  await api(request, 'responderAmistad', { usuario: yo.usuario.id, aceptar: true }, o.llave);
  const texto = `¿Qué te enseñó Rut ${Math.random().toString(36).slice(2, 7)}?`;
  const { id } = await api(request, 'publicar', { tipo: 'pregunta', texto }, o.llave);
  // De hace dos semanas: fuera de lo nuevo, pero entra en lo de antes.
  await sql`update publicaciones set actualizado = now() - interval '14 days', creado = now() - interval '14 days' where id = ${id}`;
  await sql.end();
  await page.addInitScript(() => {
    localStorage.setItem('deslizar-guia', '1');
    localStorage.setItem('deslizar-gustos', JSON.stringify({ pregunta: 4 }));
  });
  await conSesion(page, yo);
  await page.goto('/comunidades/deslizar');
  await expect(page.getByTestId('deslizar-pantalla').first()).toBeVisible({ timeout: 15_000 });
  const vieja = page.getByTestId('deslizar-pantalla').filter({ hasText: texto });
  // Se dibuja un poco antes de llegar (las pantallas cercanas también): primero hasta que aparezca, luego, sin
  // apuro (el paso es animado), hasta tenerla a la vista.
  for (let i = 0; i < 40 && !(await vieja.count()); i++) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(250);
  }
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(700);
    const y = (await vieja.boundingBox())?.y ?? 9999;
    if (Math.abs(y) < 10) break;
    await page.keyboard.press(y < 0 ? 'ArrowUp' : 'ArrowDown');
  }
  await expect(vieja).toBeInViewport();
  // Muy abajo sigue habiendo más: sin pantalla final.
  for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('deslizar-final')).toHaveCount(0);
  await expect(page.getByTestId('deslizar-pantalla').first()).toBeVisible();
});

test('un carrusel de Zarza solo carga la imagen a la vista y sus vecinas', async ({ page, request }) => {
  // Antes se montaban las diez imágenes de cada carrusel (y las de los carruseles vecinos) y Deslizar se trababa.
  const sql = postgres(DB, { max: 1, onnotice: () => {} });
  const texto = `Carrusel de prueba ${Math.random().toString(36).slice(2, 7)}`;
  const imagenes = ['/logo512.png', '/maskable512.png', '/logo192.png', '/apple-touch-icon.png', '/badge96.png', '/logo512.png?6'];
  // La cuenta primero: su registro crea las tablas (zarza_medios incluida) si esta prueba es la primera de su máquina.
  const yo = await cuentaNueva(request, 'Lectora Carrusel');
  const [m] = await sql<{ id: string }[]>`
    insert into zarza_medios (tipo, urls, texto, formato) values ('carrusel', ${sql.json(imagenes)}, ${texto}, 'vertical') returning id`;
  try {
    await conSesion(page, yo);
    await page.addInitScript(() => {
      localStorage.setItem('deslizar-guia', '1');
      localStorage.setItem('deslizar-gustos', JSON.stringify({ carrusel: 4 }));
    });
    await page.goto('/comunidades/deslizar');
    const pantalla = page.getByTestId('deslizar-pantalla').filter({ hasText: texto });
    // Mientras se acerca (aún no está a la vista), del carrusel solo se carga la portada. Si ya es la primera
    // pantalla (sin nada de amigos antes), no hay «acercarse».
    for (let i = 0; i < 15 && !(await pantalla.count()); i++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(400);
    }
    await expect(pantalla).toHaveCount(1);
    const y = (await pantalla.boundingBox())?.y ?? 0;
    if (Math.abs(y) > 10) await expect(pantalla.getByTestId('zarza-carrusel-imagen')).toHaveCount(1);
    for (let i = 0; i < 6; i++) {
      const box = await pantalla.boundingBox();
      if (box && Math.abs(box.y) < 10) break;
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(500);
    }
    await expect(pantalla).toBeInViewport();
    // A la vista: la primera y su vecina; las demás son huecos del mismo tamaño.
    await expect(pantalla.getByTestId('zarza-carrusel-imagen')).toHaveCount(2);
    await expect(pantalla.getByTestId('zarza-carrusel-hueco')).toHaveCount(imagenes.length - 2);
  } finally {
    await sql`delete from publicaciones where datos->>'medio' = ${m.id}`;
    await sql`delete from zarza_medios where id = ${m.id}`;
    await sql.end();
  }
});

test('Comunidad abre primero en Deslizar y la X deja el Muro a la vista', async ({ page, request }) => {
  const yo = await cuentaNueva(request, 'Lectora Primero');
  await page.addInitScript(() => {
    localStorage.setItem('deslizar-guia', '1');
    // Antes que conSesion: así no se guarda la preferencia de las pruebas de empezar en el Muro.
    localStorage.setItem('comunidad-muro-primero', '0');
  });
  await conSesion(page, yo);
  await page.goto('/comunidades');
  await expect(page).toHaveURL(/\/comunidades\/deslizar/, { timeout: 15_000 });
  await expect(page.getByTestId('deslizar-pantalla').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/comunidades$/);
  await expect(page.getByTestId('entrada-deslizar')).toBeVisible();
  // No vuelve a saltar mientras la app sigue abierta.
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/\/comunidades$/);
});

test('sin cuenta también se desliza lo de Zarza', async ({ page }) => {
  // Mike, 2026-12-19: 10 de cada 14 que abrían Comunidad no tenían cuenta y solo veían «Entra».
  await page.addInitScript(() => localStorage.setItem('deslizar-guia', '1'));
  await page.goto('/comunidades');
  const entrada = page.getByTestId('entrada-deslizar');
  await expect(entrada).toBeVisible({ timeout: 15_000 });
  await expect(entrada).toContainText('Sin cuenta');
  await entrada.click();
  await expect(page).toHaveURL(/comunidades\/deslizar/);
  await expect(page.getByTestId('deslizar-zarza').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Entra para ver a tus amigos')).toHaveCount(0);
  // Sigue: hay más de una pantalla de Zarza para pasar.
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('deslizar-pantalla').nth(1)).toBeInViewport();
});

test('cada vez que se entra sale algo nuevo, no lo mismo de la vez anterior', async ({ page, request }) => {
  // Mike, 2026-12-20: «siempre sale la misma del día de hoy». Lo de hoy ya visto no vuelve a abrir el deslizar.
  const yo = await cuentaNueva(request, 'Lectora Algo Nuevo');
  const o = await cuentaNueva(request, 'Amigo De Hoy');
  await api(request, 'pedirAmistad', { usuario: o.usuario.id }, yo.llave);
  await api(request, 'responderAmistad', { usuario: yo.usuario.id, aceptar: true }, o.llave);
  const texto = `¿Qué versículo te sostuvo hoy ${Math.random().toString(36).slice(2, 7)}?`;
  await api(request, 'publicar', { tipo: 'pregunta', texto }, o.llave);
  await page.addInitScript(() => localStorage.setItem('deslizar-guia', '1'));
  await conSesion(page, yo);
  await page.goto('/comunidades');
  const entrada = page.getByTestId('entrada-deslizar');
  const primera = async () => {
    await entrada.click();
    const p = page.getByTestId('deslizar-pantalla').first();
    await expect(p).toBeInViewport({ timeout: 15_000 });
    await page.waitForTimeout(600); // que quede como vista
    const t = (await p.innerText()).trim();
    await page.keyboard.press('Escape');
    await expect(entrada).toBeVisible();
    return t;
  };
  const vistas: string[] = [];
  vistas.push(await primera());
  expect(vistas[0]).toContain(texto);
  for (let i = 0; i < 3; i++) {
    const t = await primera();
    expect(vistas).not.toContain(t);
    vistas.push(t);
  }
});
