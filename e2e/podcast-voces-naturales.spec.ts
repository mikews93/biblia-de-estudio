import type { Page, Route } from '@playwright/test';

import { conSesion, cuentaNueva, expect, test } from './support/fixtures';

// Pódcast con voces naturales por defecto: al preparar el guion se manda a grabar solo; mientras se graba se puede
// escuchar ya con la voz del teléfono; si la cuenta llegó a su límite del día, suena con el teléfono y se dice por qué.
// El servidor de pruebas no tiene ElevenLabs: /api/podcast-grabado se simula en cada prueba.

const v = (l: ReturnType<Page['getByText']>) => l.filter({ visible: true });

/** Cada prueba usa su capítulo de Marcos, distinto en cada proyecto (corren a la vez). */
const capitulo = (base: number) => base + (test.info().project.name === 'movil' ? 0 : 1);

async function captura(page: Page, nombre: string) {
  // El aviso «Tu progreso quedó guardado» tapa el reproductor: se espera a que se vaya.
  await expect(page.getByText('Tu progreso quedó guardado en tu cuenta')).toHaveCount(0, { timeout: 10_000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/capturas/voces-naturales/${test.info().project.name}-${nombre}.png` });
}

type Simulado = { post: (route: Route) => unknown; estado?: object };

/** /api/podcast-grabado simulado: qué está grabado, la cuota del día y qué contesta al pedir grabar. */
async function simular(page: Page, { post, estado = { estado: 'ninguno' } }: Simulado) {
  const pedidos: string[] = [];
  await page.route('**/api/podcast-grabado**', (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'POST') {
      pedidos.push(url.pathname);
      return post(route);
    }
    if (url.searchParams.has('grabadas')) return route.fulfill({ json: { versiones: [] } });
    if (url.searchParams.has('cuota')) return route.fulfill({ json: { quedan: 3, limite: 3, cuida: false } });
    return route.fulfill({ json: estado });
  });
  return pedidos;
}

test('al preparar el pódcast se graba solo con voces naturales, y se puede escuchar ya con el teléfono', async ({ page, request }) => {
  const cap = capitulo(2);
  // La grabación tarda: el pedido se queda abierto mientras dura la prueba.
  const pedidos = await simular(page, { post: () => new Promise(() => {}) });
  await conSesion(page, await cuentaNueva(request, 'Oyente'));
  await page.goto(`/podcast/marcos/${cap}`);
  await expect(v(page.getByText('Este capítulo empieza con una sorpresa.'))).toBeVisible();

  // Sin tocar nada, ya se está grabando
  await expect(v(page.getByText('Grabando sus voces naturales'))).toBeVisible();
  expect(pedidos).toHaveLength(1);
  await captura(page, '1-grabando');

  // Escuchar ya con la voz del teléfono: la barra de abajo enseña cómo va la grabación
  await v(page.getByRole('button', { name: 'Escuchar ya con la voz del teléfono' })).click();
  await expect(v(page.getByText('Pódcast · habla Ana'))).toBeVisible();
  await expect(v(page.getByRole('button', { name: /^Grabando con voces naturales, lleva/ }))).toBeVisible();
  await expect(v(page.getByRole('button', { name: /^Pausar y preguntar/ }))).toBeVisible();
  await captura(page, '2-telefono-mientras-graba');
  expect(pedidos).toHaveLength(1);
});

test('al terminar de grabar empieza a sonar solo, sin otro toque', async ({ page, request }) => {
  const cap = capitulo(10);
  const listo = { estado: 'listo', url: '/audio/podcast/jhn-3.mp3', duracion: 312, credito: 'Voces de ElevenLabs (Cristina Campos y Mauricio).' };
  let terminar = () => {};
  const pedidos = await simular(page, { post: (route) => new Promise<void>((r) => (terminar = () => r(route.fulfill({ json: listo })))) });
  await conSesion(page, await cuentaNueva(request, 'Oyente'));
  await page.goto(`/podcast/marcos/${cap}`);
  // Guion y voces son un solo progreso: no asoma un «Escuchar» suelto entre los dos
  await expect(v(page.getByText('Grabando sus voces naturales'))).toBeVisible();
  await expect(page.getByRole('button', { name: 'Escuchar', exact: true })).toHaveCount(0);
  await expect.poll(() => pedidos.length).toBe(1);
  terminar();
  await expect(v(page.getByText('Listo: ya empieza a sonar'))).toBeVisible();
  await expect(v(page.getByText(/^Pódcast · habla/))).toBeVisible();
});

test('si hoy ya no quedan pódcasts con voces naturales, suena con el teléfono y dice por qué', async ({ page, request }) => {
  const cap = capitulo(4);
  await simular(page, {
    post: (route) =>
      route.fulfill({ status: 429, json: { error: 'Hoy ya grabaste tus 3 pódcasts con voces naturales. Mañana hay más.', limite: 'cuenta' } }),
  });
  await conSesion(page, await cuentaNueva(request, 'Oyente'));
  await page.goto(`/podcast/marcos/${cap}`);
  await expect(v(page.getByText('Este capítulo empieza con una sorpresa.'))).toBeVisible();
  await expect(v(page.getByText('Hoy ya grabaste tus 3 pódcasts con voces naturales. Mañana hay más.'))).toBeVisible();
  await expect(v(page.getByText('Con la voz del teléfono'))).toBeVisible();
  // No es un fallo: no se ofrece «Intentar otra vez»
  await expect(page.getByText('Intentar otra vez')).toHaveCount(0);
  // El tope de cada persona no es por dinero: no se invita a sembrar
  await expect(page.getByTestId('sembrar-voces')).toHaveCount(0);
  await captura(page, '3-limite');

  await v(page.getByRole('button', { name: 'Escuchar', exact: true })).click();
  await expect(v(page.getByText('Pódcast · habla Ana'))).toBeVisible();
  // Ni «Grabar» ni «Reintentar» en la barra: hoy no toca
  await expect(page.getByRole('button', { name: 'Grabar este pódcast con voces naturales' })).toHaveCount(0);
});

test('si se acabaron las voces de toda la app, una línea dice quién las sostiene, una vez al día', async ({ page, request }) => {
  const cap = capitulo(12);
  await simular(page, {
    post: (route) => route.fulfill({ status: 429, json: { error: 'Las voces naturales descansan hasta el próximo mes.', limite: 'creditos', sostener: true, hechos: 37 } }),
  });
  await conSesion(page, await cuentaNueva(request, 'Oyente'));
  await page.goto(`/podcast/marcos/${cap}`);
  await expect(v(page.getByText('Las voces naturales descansan hasta el próximo mes.'))).toBeVisible();
  await expect(v(page.getByText('Grabamos los pódcasts poco a poco'))).toBeVisible();
  await expect(v(page.getByText(/Van 37 de 1189 capítulos/))).toBeVisible();
  await captura(page, '4-sembrar');
  await v(page.getByRole('link', { name: 'Sembrar en Zarza' })).click();
  await expect(page).toHaveURL(/\/sostener$/);

  // El mismo día ya no se repite
  await page.goto(`/podcast/marcos/${cap}`);
  await expect(v(page.getByText('Este capítulo empieza con una sorpresa.'))).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('sembrar-voces')).toHaveCount(0);
});

for (const tema of ['claro', 'oscuro'] as const) {
  test(`ya grabado: suena con voces naturales y el reproductor es compacto (${tema})`, async ({ page, request }) => {
    const cap = capitulo(tema === 'claro' ? 6 : 8);
    if (tema === 'oscuro') await page.addInitScript(() => window.localStorage.setItem('ajustes', JSON.stringify({ theme: 'oscuro' })));
    await simular(page, {
      post: (route) => route.fulfill({ status: 500, json: {} }),
      estado: { estado: 'listo', url: '/audio/podcast/jhn-3.mp3', duracion: 312, credito: 'Voces de ElevenLabs (Cristina Campos y Mauricio).' },
    });
    await conSesion(page, await cuentaNueva(request, 'Oyente'));
    await page.goto(`/podcast/marcos/${cap}`);
    await expect(v(page.getByText('Este capítulo empieza con una sorpresa.'))).toBeVisible();
    await expect(v(page.getByText('Con voces naturales', { exact: true }))).toBeVisible();
    await v(page.getByRole('button', { name: 'Escuchar', exact: true })).click();
    await expect(v(page.getByText(/^Pódcast · habla/))).toBeVisible();
    await expect(v(page.getByRole('button', { name: /^Música de fondo: / }))).toBeVisible();
    // Con voces naturales no hay voces del teléfono que cambiar
    await expect(page.getByRole('button', { name: 'Cambiar las voces de Ana y Tomás' })).toHaveCount(0);
    await page.waitForTimeout(1500);
    await captura(page, `4-natural-${tema}`);
  });
}
