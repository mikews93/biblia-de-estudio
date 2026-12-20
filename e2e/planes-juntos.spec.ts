import type { Locator } from '@playwright/test';

import { conSesion, cuentaNueva, expect, test } from './support/fixtures';

// «Juan en 21 días» y «40 días de amor» (Mike, 2026-12-20): planes de Zarza para leer con alguien. Se leen solos o con
// un grupo o la pareja, que elige el día en que empiezan; el grupo ve el capítulo, el título y la pregunta del día.

const v = (l: Locator) => l.filter({ visible: true });

test('en Planes hay una sección para leer con alguien, sin mezclarse con los de un momento difícil', async ({ page }) => {
  await page.goto('/planes');
  await expect(v(page.getByText('Para leer con alguien'))).toBeVisible();
  await expect(v(page.getByRole('button', { name: /^Juan en 21 días/ }))).toBeVisible();
  await v(page.getByRole('button', { name: /^40 días de amor/ })).click();
  await expect(page).toHaveURL(/\/planes\/amor-40$/);
  // La presentación: qué es, cuánto pide, el día 1 con su reto y su pregunta, y los días plegados a una semana
  await expect(v(page.getByTestId('plan-sobretitulo'))).toHaveText(/Para leer con alguien/i);
  await expect(v(page.getByTestId('plan-datos'))).toContainText('40 días');
  await expect(v(page.getByTestId('plan-datos'))).toContainText('En pareja o en grupo');
  const dia1 = v(page.getByTestId('plan-dia-uno'));
  await expect(dia1).toContainText('Hechos el uno para el otro');
  await expect(dia1).toContainText('Génesis 2');
  await expect(dia1).toContainText(/díganse una cosa del otro/);
  await expect(v(page.getByTestId('plan-dias')).getByText('Alguien que te rescata')).toBeVisible();
  await expect(v(page.getByTestId('plan-dias')).getByText('Llorar acompañados')).toHaveCount(0);
  await v(page.getByTestId('plan-ver-dias')).click();
  await expect(v(page.getByTestId('plan-dias')).getByText('Llorar acompañados')).toBeVisible();
  await expect(v(page.getByTestId('plan-con-alguien'))).toBeVisible();
  await expect(v(page.getByTestId('plan-empezar'))).toBeVisible();
});

test('leer 40 días de amor en pareja: el grupo ve el capítulo, el título y el reto del día', async ({ page, request }) => {
  const ana = await cuentaNueva(request, 'Ana Amor');
  await conSesion(page, ana);
  const nombre = `Ana y Luis ${Math.random().toString(36).slice(2, 7)}`;

  await page.goto('/planes/amor-40');
  await v(page.getByTestId('plan-con-alguien')).click();
  await expect(page).toHaveURL(/\/grupos\/nuevo\?plan=ZARZAMR$/);
  await expect(v(page.getByText('POR ZARZA'))).toBeVisible();
  await expect(v(page.getByText(/40 días: del .* un capítulo al día con una pregunta para conversar/))).toBeVisible();
  await v(page.getByPlaceholder('Célula de los jueves')).fill(nombre);
  await v(page.getByRole('button', { name: 'Crear el grupo' })).click();

  await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]{36}\?nuevo=1$/);
  await expect(v(page.getByText('Hechos el uno para el otro'))).toBeVisible();
  await expect(v(page.getByText(/^Reto: díganse una cosa del otro/))).toBeVisible();
  await v(page.getByText('Ver «40 días de amor»')).click();
  await expect(page).toHaveURL(/\/planes\/amor-40$/);
});

test('al crear un grupo se elige Juan en 21 días con un toque', async ({ page, request }) => {
  const ana = await cuentaNueva(request, 'Ana Juan');
  await conSesion(page, ana);
  await page.goto('/grupos/nuevo');
  await v(page.getByRole('radio', { name: 'Un plan de la comunidad' })).click();
  await v(page.getByRole('radio', { name: 'Juan en 21 días' })).click();
  await expect(v(page.getByText(/21 días: del .* un capítulo al día/))).toBeVisible();
});
