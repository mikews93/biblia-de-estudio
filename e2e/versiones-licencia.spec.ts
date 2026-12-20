// Versiones con derechos (NBLA, NTV…) por API.Bible: aparecen en su propio grupo solo si la clave las tiene, se leen
// con su aviso de derechos enlazado, cada lectura se informa a FUMS y no se ofrecen para descargar.
// API.Bible se simula: la función de verdad necesita API_BIBLE_KEY y red.

import type { Locator, Page } from '@playwright/test';

import { LICENSED } from '../src/lib/licenciadas';
import { expect, test } from './support/fixtures';

const visible = (l: Locator) => l.filter({ visible: true });
const texto = (page: Page, t: string) => visible(page.getByText(t, { exact: false })).first();

const NBLA = LICENSED.find((v) => v.id === 'nbla')!;
const NTV = LICENSED.find((v) => v.id === 'ntv')!;
const LBLA = LICENSED.find((v) => v.id === 'lbla')!;
const JN316 = 'Porque de tal manera amó Dios al mundo, que dio a Su Hijo unigénito, para que todo aquel que cree en Él no se pierda, sino que tenga vida eterna.';

async function simularApiBible(page: Page) {
  const fums: string[] = [];
  await page.route('**/api/biblia?*', async (route) => {
    const q = new URL(route.request().url()).searchParams;
    if (q.get('versiones')) {
      return route.fulfill({ json: { versions: [NBLA, LBLA, NTV].map(({ bibleId: _, ...v }) => ({ ...v, licensed: true, guardable: true })) } });
    }
    const verses = Array.from({ length: 21 }, (_, i) => [i + 1, i === 15 ? JN316 : `Texto NBLA simulado del versículo ${i + 1}.`]);
    const copyright = (q.get('v') === 'lbla' ? LBLA : NBLA).credit;
    return route.fulfill({ json: { verses, notes: { 16: ['O único'] }, copyright, guardable: true, fums: `ficha-${q.get('book')}-${q.get('chapter')}` } });
  });
  await page.route('https://fums.api.bible/**', (route) => {
    fums.push(new URL(route.request().url()).searchParams.get('t') ?? '');
    return route.fulfill({ status: 200, body: '' });
  });
  return fums;
}

test('la NBLA se elige en su grupo, se lee con su aviso de derechos y se informa a FUMS', async ({ page }) => {
  const fums = await simularApiBible(page);
  await page.goto('/juan/3/16?abrir=1');

  await visible(page.getByRole('button', { name: 'Versión: Reina-Valera 1909. Cambiar versión' })).click();
  await expect(texto(page, 'Con permiso de sus editores · en línea')).toBeVisible();
  await expect(texto(page, 'la IA y el audio usan siempre las libres')).toBeVisible();
  await page.waitForTimeout(600); // que termine de aparecer
  await page.screenshot({ path: `test-results/capturas/licencia-1-versiones-${test.info().project.name}.png` });
  await visible(page.getByRole('button', { name: /Nueva Biblia de las Américas/ })).click();

  await expect(texto(page, JN316)).toBeVisible();
  await expect(visible(page.getByRole('button', { name: /Cambiar versión/ }))).toHaveText('NBLA');
  await expect(texto(page, '© 2005 by The Lockman Foundation · Usado con permiso')).toBeVisible();
  // Las notas al pie de la versión se pueden leer al final del capítulo
  await expect(texto(page, 'Notas de la NBLA')).toBeVisible();
  await expect(texto(page, 'O único')).toBeVisible();
  // Al final, como en YouVersion: la píldora con el titular abre el aviso completo con sus enlaces
  await visible(page.getByTestId('credito-version')).click();
  await expect(visible(page.getByTestId('aviso-derechos'))).toContainText('Copyright © 2005 by The Lockman Foundation');
  const aviso = visible(page.getByRole('link', { name: 'NuevaBiblia.com (Español)', exact: true }));
  await expect(aviso).toBeVisible();
  await expect(visible(page.getByRole('link', { name: 'Lockman.org (English)' }))).toBeVisible();
  await expect.poll(() => fums).toContain('ficha-jhn-3');

  // El enlace del aviso lleva a la página de la versión
  await page.context().route('https://www.nuevabiblia.com/**', (route) => route.fulfill({ body: 'NBLA' }));
  const popup = page.waitForEvent('popup');
  await aviso.click();
  await expect(await popup).toHaveURL(/nuevabiblia\.com/);

  // La versión se recuerda: el capítulo entero, con el aviso al final
  await page.goto('/juan/3');
  await expect(texto(page, JN316)).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `test-results/capturas/licencia-2-lectura-${test.info().project.name}.png` });
  await visible(page.getByTestId('credito-version')).click();
  await expect(visible(page.getByRole('link', { name: 'Lockman.org (English)' }))).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/capturas/licencia-3-aviso-${test.info().project.name}.png` });
});

// Lockman pidió ver dónde está el aviso: tiene que verse al abrir el capítulo, sin bajar hasta el final.
for (const v of [NBLA, LBLA]) {
  test(`la ${v.abbr} lleva su aviso de derechos arriba del capítulo y completo a un toque al terminar el texto`, async ({ page }) => {
    await simularApiBible(page);
    await page.goto('/juan/3');
    await visible(page.getByRole('button', { name: 'Versión: Reina-Valera 1909. Cambiar versión' })).click();
    await visible(page.getByRole('button', { name: new RegExp(v.name) })).click();
    await expect(visible(page.getByRole('button', { name: /Cambiar versión/ }))).toHaveText(v.abbr);

    const corto = visible(page.getByTestId('aviso-derechos-corto'));
    await expect(corto).toContainText(`${v.abbr} · © `);
    await expect(corto).toContainText('The Lockman Foundation · Usado con permiso · NuevaBiblia.com');
    await expect(corto).toBeInViewport();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/capturas/aviso-${v.id}-1-arriba-${test.info().project.name}.png` });

    // Al terminar el texto, antes de «Siguiente capítulo»: una píldora con el titular, como en YouVersion
    const pildora = visible(page.getByTestId('credito-version'));
    await expect(pildora).toHaveText('© The Lockman Foundation');
    await pildora.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/capturas/aviso-${v.id}-2-final-${test.info().project.name}.png` });

    // Al tocarla, el aviso completo con «Conocer más» y los enlaces de Lockman
    await pildora.click();
    const completo = visible(page.getByTestId('aviso-derechos'));
    await expect(completo).toContainText(v.name);
    await expect(completo).toContainText(v.credit.split(' · ')[1]);
    await expect(completo).toContainText('Used by permission. Derechos Reservados - All Rights Reserved');
    await expect(visible(page.getByRole('link', { name: 'Conocer más en NuevaBiblia.com (Español)' }))).toBeVisible();
    await expect(visible(page.getByRole('link', { name: 'Lockman.org (English)' }))).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/capturas/aviso-${v.id}-3-hoja-${test.info().project.name}.png` });
  });
}

test('los capítulos ya leídos de API.Bible se pueden volver a leer sin conexión', async ({ page }) => {
  const fums = await simularApiBible(page);
  await page.goto('/juan/3/16?abrir=1');
  await visible(page.getByRole('button', { name: 'Versión: Reina-Valera 1909. Cambiar versión' })).click();
  await visible(page.getByRole('button', { name: /Nueva Biblia de las Américas/ })).click();
  await expect(texto(page, JN316)).toBeVisible();
  await expect.poll(() => fums).toContain('ficha-jhn-3');

  // Sin red: Juan 3 sale de lo guardado, con su aviso; Juan 4 no se leyó y lo explica
  await page.unroute('**/api/biblia?*');
  await page.unroute('https://fums.api.bible/**');
  await page.route('**/api/biblia?*', (route) => route.abort('internetdisconnected'));
  await page.route('https://fums.api.bible/**', (route) => route.abort('internetdisconnected'));
  await page.goto('/juan/3');
  await expect(texto(page, JN316)).toBeVisible();
  await expect(visible(page.getByTestId('credito-version'))).toHaveText('© The Lockman Foundation');
  await page.goto('/juan/4');
  await expect(texto(page, 'no está guardado')).toBeVisible();
  // La lectura sin red queda pendiente para FUMS
  const pendientes = await page.evaluate(() => localStorage.getItem('fums-pendientes'));
  expect(pendientes).toContain('ficha-jhn-3');
});

test('las versiones con derechos no se ofrecen para descargar', async ({ page }) => {
  await simularApiBible(page);
  await page.goto('/descargas');
  await expect(texto(page, 'NBLA, LBLA, NTV: sus editores no permiten descargarlas enteras.')).toBeVisible();
  await expect(texto(page, 'se guardan solos los últimos capítulos que leas, durante 14 días')).toBeVisible();
  await expect(visible(page.getByText('Nueva Biblia de las Américas', { exact: true }))).toHaveCount(0);
});

test('las versiones libres llevan su crédito en la misma píldora', async ({ page }) => {
  await page.goto('/juan/3');
  const pildora = visible(page.getByTestId('credito-version'));
  await expect(pildora).toHaveText('Dominio público');
  await pildora.click();
  await expect(visible(page.getByTestId('aviso-derechos'))).toContainText('Reina-Valera 1909');
  await visible(page.getByRole('button', { name: 'Cerrar' })).last().click();
  await expect(visible(page.getByTestId('aviso-derechos'))).toHaveCount(0);
});

test('sin clave de API.Bible solo aparecen las versiones libres', async ({ page }) => {
  await page.goto('/juan/3/16?abrir=1');
  await visible(page.getByRole('button', { name: 'Versión: Reina-Valera 1909. Cambiar versión' })).click();
  await expect(visible(page.getByRole('button', { name: /La Biblia en Español Sencillo/ }))).toBeVisible();
  await expect(texto(page, 'Con permiso de sus editores')).toBeHidden();
});
