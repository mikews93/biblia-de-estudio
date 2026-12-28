import { expect, test } from './support/fixtures';

// «Zarza para ti» (src/lib/tipoPersona.ts): cómo usa cada quien la app, desde el chevron de la foto en Hoy
// (src/components/MenuPerfil.tsx), y el recorrido que lo enseña una vez a quien ya usaba Zarza (src/components/ds/Guia.tsx).
// En las pruebas el recorrido no sale solo: se pide con ?guia=1.

test('el menú de la foto cambia cómo se usa Zarza y la barra de abajo se acomoda', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Taller' })).toBeVisible();

  await page.getByTestId('hoy-perfil').click();
  await expect(page.getByTestId('menu-perfil')).toBeVisible();
  await page.getByTestId('tipo-leer').click();
  await expect(page.getByTestId('menu-perfil-cambia')).toContainText('El Taller sale de la barra de abajo');
  await expect(page.getByRole('tab', { name: 'Taller' })).toHaveCount(0);

  const ajustes = await page.evaluate(() => JSON.parse(localStorage.getItem('ajustes') ?? '{}'));
  expect(ajustes).toMatchObject({ persona: 'leer' });

  await page.getByTestId('tipo-predicar').click();
  await expect(page.getByRole('tab', { name: 'Taller' })).toBeVisible();
});

test('el recorrido enseña el chevron una vez y termina abriendo el menú', async ({ page }) => {
  await page.goto('/?guia=1');
  const recorrido = page.getByTestId('recorrido');
  await expect(recorrido.getByText('Zarza se acomoda a ti')).toBeVisible();
  await page.getByTestId('recorrido-siguiente').click();
  await expect(recorrido.getByText('Lo tuyo, a la mano')).toBeVisible();
  await page.getByRole('button', { name: 'Elegir ahora' }).click();
  await expect(page.getByTestId('menu-perfil')).toBeVisible();

  // Ya visto, no vuelve a salir.
  await page.goto('/?guia=1');
  await expect(page.getByTestId('hoy-semana')).toBeVisible();
  await expect(page.getByTestId('recorrido')).toHaveCount(0);
});
