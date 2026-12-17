import type { Locator } from '@playwright/test';

import { expect, test } from './support/fixtures';

// La app sale en el idioma del dispositivo (inglés o portugués; si no, español), con la Biblia libre de ese idioma,
// y se cambia en «Aa». Al cambiarlo, la app se vuelve a abrir en el idioma nuevo (src/lib/i18n.ts).

const visible = (l: Locator) => l.filter({ visible: true }).first();

test.describe('con el teléfono en inglés', () => {
  test.use({ locale: 'en-US' });

  test('sale en inglés, con la BSB y los libros en inglés', async ({ page }) => {
    await page.goto('/juan/3');
    await expect(visible(page.getByRole('tab', { name: 'Today' }))).toBeVisible();
    await expect(visible(page.getByText('John 3', { exact: true }))).toBeVisible();
    await expect(visible(page.getByText('BSB', { exact: true }))).toBeVisible();
    await expect(visible(page.getByText(/Nicodemus/))).toBeVisible();
  });

  test('se cambia a español en «Aa» y se queda así', async ({ page }) => {
    await page.goto('/juan/3');
    await visible(page.getByLabel('Reading settings')).click();
    await expect(visible(page.getByText(/Now in English, your phone's language/))).toBeVisible();
    await visible(page.getByTestId('idioma-es')).click();
    // La app se vuelve a abrir en español y con la Biblia en español (la BSB era la de su idioma)
    await expect(visible(page.getByRole('tab', { name: 'Hoy' }))).toBeVisible();
    await expect(visible(page.getByText('Juan 3', { exact: true }))).toBeVisible();
    await expect(visible(page.getByText('RV1909', { exact: true }))).toBeVisible();
    await page.reload();
    await expect(visible(page.getByRole('tab', { name: 'Hoy' }))).toBeVisible();
  });
});

test.describe('con el teléfono en portugués', () => {
  test.use({ locale: 'pt-BR' });

  test('sale en portugués con la Bíblia Livre', async ({ page }) => {
    await page.goto('/');
    await expect(visible(page.getByText('Buscar na Bíblia'))).toBeVisible();
    await expect(visible(page.getByRole('tab', { name: 'Hoje' }))).toBeVisible();
    await page.goto('/juan/3');
    await expect(visible(page.getByText('BLV', { exact: true }))).toBeVisible();
  });
});

test('con el teléfono en español no cambia nada', async ({ page }) => {
  await page.goto('/juan/3');
  await expect(visible(page.getByRole('tab', { name: 'Hoy' }))).toBeVisible();
  await expect(visible(page.getByText('RV1909', { exact: true }))).toBeVisible();
});
