// Elegir varios versículos (Mike, 2026-12-20): como en YouVersion, con uno elegido cada toque suma otro; y
// mantener presionado y arrastrar elige el tramo de corrido.
import type { Locator, Page } from '@playwright/test';

import { expect, test } from './support/fixtures';

const v = (l: Locator) => l.filter({ visible: true });
const verso = (page: Page, texto: string) => v(page.getByText(texto, { exact: false })).last();
const V16 = 'Porque de tal manera amó Dios al mundo';
const V17 = 'Porque no envió Dios á su Hijo al mundo';
const V18 = 'El que en él cree, no es condenado';

/** Un punto dentro del texto del versículo (en párrafos, su primera línea puede empezar a media línea). */
const centro = (l: Locator) =>
  l.evaluate((el) => {
    const r = [...el.getClientRects()].find((c) => c.width > 30) ?? el.getBoundingClientRect();
    return { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 };
  });

test('con un versículo elegido, tocar otro lo suma y tocarlo otra vez lo quita', async ({ page }) => {
  await page.goto('/juan/3');
  await verso(page, V16).click();
  await expect(v(page.getByText('Juan 3:16', { exact: true }))).toBeVisible();
  await verso(page, V17).click();
  await expect(v(page.getByText(/^2 versículos elegidos/))).toBeVisible();
  await expect(v(page.getByText('Juan 3:16-17', { exact: true }))).toBeVisible();
  await verso(page, V17).click();
  await expect(v(page.getByText(/^2 versículos elegidos/))).toHaveCount(0);
});

test('mantener presionado y arrastrar el dedo elige el tramo', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'con el dedo');
  await page.goto('/juan/3');
  await verso(page, V16).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const desde = await centro(verso(page, V16));
  const hasta = await centro(verso(page, V18));
  const cdp = await page.context().newCDPSession(page);
  const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
  await toque('touchStart', desde);
  await page.waitForTimeout(700);
  for (let i = 1; i <= 10; i++) await toque('touchMove', { x: desde.x + ((hasta.x - desde.x) * i) / 10, y: desde.y + ((hasta.y - desde.y) * i) / 10 });
  await toque('touchEnd');
  await expect(v(page.getByText(/^3 versículos elegidos/))).toBeVisible();
  await expect(v(page.getByText('Juan 3:16-18', { exact: true }))).toBeVisible();
  // El texto no se desplazó con el dedo ni pasó la hoja
  await expect(page).toHaveURL(/\/juan\/3$/);
});

test('con el ratón, mantener presionado y arrastrar también elige el tramo', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'con el ratón');
  await page.goto('/juan/3');
  await verso(page, V16).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const desde = await centro(verso(page, V16));
  const hasta = await centro(verso(page, V18));
  await page.mouse.move(desde.x, desde.y);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.move(hasta.x, hasta.y, { steps: 8 });
  await page.mouse.up();
  await expect(v(page.getByText(/^3 versículos elegidos/))).toBeVisible();
  await expect(v(page.getByText('Juan 3:16-18', { exact: true }))).toBeVisible();
});
