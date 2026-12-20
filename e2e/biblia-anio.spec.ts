import type { Locator } from '@playwright/test';

import { planById } from '../src/lib/planesCatalogo';
import { diasDeReto } from '../src/lib/temporadas';
import { conSesion, cuentaNueva, expect, test } from './support/fixtures';

// «La Biblia en un año, juntos» (Mike, 2026-12-20): toda la Biblia en el orden de la historia, de lunes a viernes desde
// el 1 de enero, sola o con un grupo. El reloj se fija en el lunes 4 de enero de 2027, el día 2.

const v = (l: Locator) => l.filter({ visible: true });
const def = planById('biblia-anio')!;
const NOMBRES: Record<string, string> = { gen: 'Génesis', job: 'Job' };
/** «Génesis 4–7»: el pasaje del día n (desde 1). */
const pasaje = (n: number) => {
  const dia = diasDeReto(def)[n - 1];
  const [libro, desde] = def.spec[dia[0]];
  const hasta = def.spec[dia[dia.length - 1]][1];
  return `${NOMBRES[libro]} ${desde}${hasta !== desde ? `–${hasta}` : ''}`;
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-04T10:00:00'));
});

test('unirse a La Biblia en un año: el día de hoy trae varios capítulos de un libro', async ({ page }) => {
  await page.goto('/planes/biblia-anio');
  await expect(v(page.getByText('Cómo funciona'))).toBeVisible();
  await expect(v(page.getByText(/De lunes a viernes, unos 18 minutos/))).toBeVisible();
  await expect(v(page.getByText(`Día 1 · ${pasaje(1)}`))).toBeVisible();
  await v(page.getByRole('button', { name: 'Unirme al reto' })).click();

  await expect(v(page.getByText('0 de 261'))).toBeVisible();
  await expect(v(page.getByText('Día 2 · hoy'))).toBeVisible();
  await expect(v(page.getByRole('button', { name: `Leer ${pasaje(2)}` }))).toBeVisible();
  // Arriba, lo de hoy con todos sus capítulos (no solo el primero) y cuántos días lleva.
  await expect(v(page.getByTestId('reto-hoy'))).toContainText('Llevas 0 lecturas de 261');
  await expect(v(page.getByTestId('reto-leer-hoy'))).toContainText(`Leer lo de hoy: ${pasaje(2)}`);
  // El viernes 1 quedó atrás y espera, sin culpa
  await expect(v(page.getByText(/Una lectura de días anteriores te espera/))).toBeVisible();
});

test('hacerla con un grupo: el grupo ve el pasaje del día y en el fin de semana descansa', async ({ page, request }) => {
  const ana = await cuentaNueva(request, 'Ana Año');
  await conSesion(page, ana);
  const nombre = `Familia que lee ${Math.random().toString(36).slice(2, 7)}`;

  await page.goto('/planes/biblia-anio');
  await v(page.getByRole('button', { name: 'Hacerlo con mi grupo' })).click();
  await expect(page).toHaveURL(/\/grupos\/nuevo\?reto=biblia-anio$/);
  await expect(v(page.getByText(/261 días de lectura, de lunes a viernes, en el orden de la historia/))).toBeVisible();
  await v(page.getByPlaceholder('Célula de los jueves')).fill(nombre);
  await v(page.getByRole('button', { name: 'Crear el grupo' })).click();

  await expect(page).toHaveURL(/\/grupos\/[0-9a-f-]{36}\?nuevo=1$/);
  await expect(v(page.getByText('LA BIBLIA EN UN AÑO · DÍA 2 DE 261'))).toBeVisible();
  await expect(v(page.getByRole('button', { name: `Leer ${pasaje(2)}` }))).toBeVisible();

  // El sábado no hay lectura nueva: el lunes siguen
  await page.clock.setFixedTime(new Date('2027-01-09T10:00:00'));
  await page.reload();
  await expect(v(page.getByText('LA BIBLIA EN UN AÑO · DÍA DE DESCANSO'))).toBeVisible();
  await expect(v(page.getByText(/El lunes siguen con/))).toBeVisible();
});
