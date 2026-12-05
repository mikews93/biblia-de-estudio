import { type APIRequestContext } from '@playwright/test';
import postgres from 'postgres';

import { conSesion, cuentaNueva, expect, test } from './support/fixtures';

// Los videos de Zarza a pantalla completa, como en las redes: arrancan solos, tocar pausa, Me gusta, comentarios
// en una hoja sin salir del video, compartir, y el enlace público zarzabiblia.com/video/<id> sin cuenta.

const DB = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/biblia_e2e';

const api = async (request: APIRequestContext, accion: string, body: object, llave?: string) => {
  const res = await request.post('/api/comunidades', {
    data: { accion, ...body },
    headers: llave ? { Authorization: `Bearer ${llave}` } : {},
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
};

test('video a pantalla completa con Me gusta, comentarios, compartir y enlace público', async ({ page, request }) => {
  const sql = postgres(DB, { max: 1, onnotice: () => {} });
  const texto = `Video de prueba ${Math.random().toString(36).slice(2, 7)}`;
  const [m] = await sql<{ id: string }[]>`
    insert into zarza_medios (tipo, urls, texto, formato) values ('video', ${sql.json(['/fotos-prueba/no-existe.webm'])},
      ${texto}, 'historia') returning id`;
  try {
    const yo = await cuentaNueva(request, 'Lectora Videos');
    await conSesion(page, yo);
    await page.addInitScript(() => {
      localStorage.setItem('deslizar-guia', '1');
      localStorage.setItem('deslizar-gustos', JSON.stringify({ video: 4 }));
    });
    await page.goto('/comunidades/deslizar');
    const video = page.getByTestId('video-pantalla').filter({ hasText: texto });
    for (let i = 0; i < 12 && !(await video.isVisible().catch(() => false)); i++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(500);
    }
    for (let i = 0; i < 12; i++) {
      const box = await video.boundingBox();
      if (box && Math.abs(box.y) < 10) break;
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(500);
    }
    await expect(video).toBeInViewport();
    // Ocupa toda la pantalla del teléfono o un marco 9:16 en el computador.
    const box = (await video.boundingBox())!;
    expect(box.height).toBeGreaterThan(500);

    // Tocar pausa y vuelve a seguir.
    await video.getByTestId('video-tocar').click({ position: { x: 100, y: 200 } });
    await expect(video.getByTestId('video-pausado')).toBeVisible();
    await video.getByTestId('video-tocar').click({ position: { x: 100, y: 200 } });
    await expect(video.getByTestId('video-pausado')).toHaveCount(0);

    // Me gusta queda guardado.
    await video.getByTestId('video-megusta').click();
    await expect(video.getByTestId('video-megusta')).toHaveAttribute('aria-selected', 'true');
    await expect
      .poll(async () => (await api(request, 'descubrir', {}, yo.llave)).publicaciones.find((p: { datos: { medio?: string } }) => p.datos.medio === m.id)?.miReaccion)
      .toBe('megusta');

    // Comentar sin salir del video.
    await video.getByTestId('video-comentar').click();
    const hoja = page.getByTestId('comentarios-video');
    await expect(hoja.getByText('Sé el primero en comentar')).toBeVisible();
    await hoja.getByTestId('comentario-video-campo').fill('Me encantó');
    await hoja.getByTestId('comentario-video-enviar').click();
    await expect(hoja.getByTestId('comentario-video').getByText('Me encantó')).toBeVisible();
    await expect(hoja.getByText('1 comentario')).toBeVisible();
    await hoja.getByRole('button', { name: 'Cerrar' }).last().click();
    await expect(video.getByTestId('video-comentar')).toContainText('1');

    // Compartir: el archivo y el enlace a las redes.
    await video.getByTestId('video-compartir').click();
    const compartir = page.getByTestId('compartir-video');
    await expect(compartir.getByTestId('compartir-archivo')).toBeVisible();
    await expect(compartir.getByRole('button', { name: 'Compartir en WhatsApp' })).toBeVisible();
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await compartir.getByRole('button', { name: 'Compartir en Copiar enlace' }).click();
    await expect(compartir.getByTestId('compartir-aviso')).toContainText('Enlace copiado');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`/video/${m.id}$`));

    // El enlace público se abre sin cuenta.
    const otra = await page.context().browser()!.newContext();
    const fuera = await otra.newPage();
    await fuera.goto(page.url().replace(/\/comunidades\/deslizar.*/, `/video/${m.id}`));
    await expect(fuera.getByTestId('video-pantalla')).toBeVisible();
    await expect(fuera.getByText(texto)).toBeVisible();
    await expect(fuera.getByTestId('video-invita').getByText('Descargar Zarza')).toBeVisible();
    await otra.close();
  } finally {
    await sql`delete from publicaciones where datos->>'medio' = ${m.id}`;
    await sql`delete from zarza_medios where id = ${m.id}`;
    await sql.end();
  }
});
