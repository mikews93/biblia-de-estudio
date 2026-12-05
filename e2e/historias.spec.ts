import { type APIRequestContext } from '@playwright/test';

import { conSesion, cuentaNueva, expect, test } from './support/fixtures';
import type { Cuenta } from './support/fixtures';

// «Deslizar lo de hoy» se maneja como las historias: tocar a la derecha sigue, a la izquierda vuelve, mantener
// pausa, pasa sola y lo ya visto deja de contar como nuevo.

const api = async (request: APIRequestContext, accion: string, body: object, llave?: string) => {
  const res = await request.post('/api/comunidades', {
    data: { accion, ...body },
    headers: llave ? { Authorization: `Bearer ${llave}` } : {},
  });
  expect(res.ok()).toBeTruthy();
  return res.json();
};

async function conAmigos(request: APIRequestContext) {
  const yo = await cuentaNueva(request, 'Lectora Historias');
  const otros: Cuenta[] = [];
  for (const n of ['Amigo Uno', 'Amiga Dos']) {
    const o = await cuentaNueva(request, n);
    await api(request, 'pedirAmistad', { usuario: o.usuario.id }, yo.llave);
    await api(request, 'responderAmistad', { usuario: yo.usuario.id, aceptar: true }, o.llave);
    otros.push(o);
  }
  await api(request, 'publicar', { tipo: 'resaltado', libro: 'psa', capitulo: 46, versiculo: 10, datos: { color: 'azul' } }, otros[0].llave);
  await api(request, 'publicar', { tipo: 'pregunta', texto: '¿Qué salmo te acompaña esta semana?' }, otros[1].llave);
  return yo;
}

test('tocar pasa las historias, pasan solas y al terminar quedan vistas', async ({ page, request }) => {
  test.setTimeout(60_000);
  const yo = await conAmigos(request);
  await conSesion(page, yo);
  await page.goto('/comunidades');
  const entrada = page.getByTestId('entrada-deslizar');
  await expect(entrada.getByText('2 nuevas')).toBeVisible({ timeout: 15_000 });
  await entrada.click();
  await expect(page.getByTestId('deslizar-pantalla').first()).toBeVisible();
  // La primera vez sale la guía; se va con el primer toque.
  await expect(page.getByTestId('deslizar-guia')).toBeVisible();

  const vp = page.viewportSize()!;
  const contador = page.getByText(/^(\d+\/\d+|✓)$/);
  await page.mouse.click(vp.width * 0.8, vp.height * 0.42);
  await expect(contador).toHaveText('2/2');
  await page.mouse.click(vp.width * 0.1, vp.height * 0.42);
  await expect(contador).toHaveText('1/2');
  await page.waitForTimeout(800); // que termine de volver

  // Mantener el dedo pausa.
  await page.mouse.move(vp.width * 0.6, vp.height * 0.42);
  await page.mouse.down();
  await expect(page.getByTestId('deslizar-pausa')).toBeVisible();
  await page.mouse.up();
  await expect(page.getByTestId('deslizar-pausa')).toHaveCount(0);

  // Sin tocar nada, pasa sola (cada pantalla dura entre 6 y 15 s).
  await expect(contador).toHaveText('2/2', { timeout: 17_000 });
  await page.mouse.click(vp.width * 0.8, vp.height * 0.42);
  await expect(contador).toHaveText('✓');

  await page.getByText('Volver a Comunidad').click();
  await expect(entrada.getByText('Al día')).toBeVisible();
});
