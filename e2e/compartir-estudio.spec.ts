// Compartir con enlace una conversación con la IA (zarzabiblia.com/e/<id>) y guardarla en «Mis estudios guardados».
// La IA simulada responde por el servidor real, que firma cada respuesta: así se comprueba la firma de punta a punta.

import type { Locator, Page } from '@playwright/test';

import { conSesion, cuentaNueva, expect, test } from './support/fixtures';

const visible = (l: Locator) => l.filter({ visible: true });
const texto = (page: Page, t: string | RegExp) => visible(page.getByText(t)).first();

test('una respuesta de «Pregúntale a la Biblia» se comparte con enlace, se lee sin cuenta y se guarda', async ({ page, request, browser }) => {
  await conSesion(page, await cuentaNueva(request, 'Ana Ruiz'));
  const pregunta = `¿Qué dice la Biblia sobre la ansiedad cuando todo va mal ${Date.now()}?`;
  await page.goto(`/preguntar?q=${encodeURIComponent(pregunta)}`);
  await expect(texto(page, 'Para pensar')).toBeVisible();

  await page.getByTestId('compartir-pregunta').click();
  await page.getByTestId('forma-completo').click();
  await page.getByTestId('crear-enlace').click();
  const enlace = (await page.getByTestId('enlace-estudio').innerText()).split('\n')[0].trim();
  expect(enlace).toMatch(/\/e\/[a-km-zA-HJ-NP-Z2-9]{8}$/);

  // Quien lo recibe, sin cuenta: la pregunta como título, la respuesta entera sin «Sigue:» y el nombre de quien compartió.
  const otro = await (await browser.newContext()).newPage();
  await otro.goto(`/e/${enlace.split('/e/')[1]}`);
  await expect(texto(otro, pregunta)).toBeVisible();
  await expect(texto(otro, /Compartido por Ana/)).toBeVisible();
  await expect(texto(otro, 'Lo que dice la Biblia')).toBeVisible();
  await expect(visible(otro.getByText(/^Sigue:/))).toHaveCount(0);
  await otro.getByTestId('guardar-compartido').click();
  await otro.goto('/guardados');
  await expect(texto(otro, pregunta)).toBeVisible();

  // Quien lo compartió lo quita: el enlace deja de abrir.
  await page.goto(`/e/${enlace.split('/e/')[1]}`);
  await texto(page, 'Dejar de compartir').click();
  await texto(page, 'Sí, dejar de compartir').click();
  await expect(texto(page, /ya no abre/)).toBeVisible();
  await otro.goto(`/e/${enlace.split('/e/')[1]}`);
  await expect(texto(otro, 'Este estudio ya no está compartido.')).toBeVisible();
});

test('el servidor no publica una respuesta sin la firma de la IA', async ({ request }) => {
  const r = await request.post('/api/comunidades', {
    data: {
      accion: 'compartirEstudio',
      tipo: 'pregunta',
      titulo: '¿Algo inventado?',
      turnos: [
        { role: 'user', text: '¿Algo inventado?' },
        { role: 'assistant', text: 'Un texto que la IA de Zarza nunca escribió.', firma: 'x'.repeat(32) },
      ],
    },
  });
  expect(r.status()).toBe(422);
});
