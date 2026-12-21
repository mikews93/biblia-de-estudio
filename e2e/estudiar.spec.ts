// Estudio con IA desde el lector: versículo, capítulo, palabra del original, preguntas de seguimiento y cuenta.
// La IA es la simulada de e2e/support/mock-anthropic.ts.

import type { Page, Request } from '@playwright/test';

import { conSesion, correoUnico, cuentaNueva, deslizar, expect, modoProfundo, peticionesIA, test } from './support/fixtures';

// «amó» en griego, tal como viene en los datos de STEPBible (con oxía, no con tonos)
const AMO = 'ἠγ\u1f71πησεν';
const ESTUDIO = 'Estudio simulado del pasaje: Dios ama al mundo y da a su Hijo.';

// Las señales del estudio («Me ayudó», preguntas frecuentes) van a la misma función pero no piden nada a la IA.
const esEstudio = (r: Request) =>
  r.url().endsWith('/api/estudiar') && r.method() === 'POST' && !/"senal(es)?":/.test(r.postData() ?? '');
const panel = (page: Page, kicker = 'ESTUDIO') => page.getByRole('dialog').filter({ hasText: kicker });

test.beforeEach(({ page }) => modoProfundo(page));

test('sin cuenta, el estudio pide crearla y al registrarse sigue solo', async ({ page }) => {
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();

  const estudio = panel(page);
  await expect(estudio.getByText('Estudia con IA')).toBeVisible();
  await expect(estudio.getByText(ESTUDIO)).toHaveCount(0);

  // Crea la cuenta desde la invitación: el estudio no debe tapar el formulario
  await estudio.getByRole('button', { name: 'Crear cuenta gratis' }).click();
  await expect(page).toHaveURL(/\/registro$/);
  await page.getByPlaceholder('Así te verán tus grupos y amigos').fill('Lectora Nueva');
  await page.getByPlaceholder('tu@correo.com').fill(correoUnico('lectora'));
  await page.getByPlaceholder('Elige una contraseña').fill('clave-segura-1');
  const pedido = page.waitForRequest(esEstudio);
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();

  // Vuelve al lector y el estudio se genera sin volver a pedirlo
  await expect(page).toHaveURL(/\/juan\/3\/16\?abrir=1$/);
  expect((await pedido).headers()['authorization']).toMatch(/^Bearer .+/);
  await expect(panel(page).getByText(ESTUDIO)).toBeVisible();
});

test('estudia Juan 3:16 con fuentes y salta al versículo citado', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Estudiante'));
  await page.goto('/juan/3/16?abrir=1');

  const pedido = page.waitForRequest(esEstudio);
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  expect((await pedido).postDataJSON()).toMatchObject({ book: 'jhn', chapter: 3, verse: 16, messages: [] });

  const estudio = panel(page);
  await expect(estudio.getByText('Juan 3:16', { exact: true })).toBeVisible();
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();
  await expect(estudio.getByText('FUENTES')).toBeVisible();

  // Las fuentes salen plegadas; con un toque se abren. La fuente 1 es el primer bloque del documento: Juan 3:1. Al tocarla se abre ese versículo
  await estudio.getByTestId('fuentes-plegar').last().click();
  await estudio.getByText('Juan 3:1', { exact: true }).click();
  await expect(page).toHaveURL(/\/juan\/3\/1\?llegada=1$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(/Y HABÍA un hombre de los Fariseos/).filter({ visible: true }).first()).toBeVisible();

  // Al volver atrás, el estudio sigue abierto donde estaba, sin pedirlo otra vez
  let otraVez = false;
  page.on('request', (r) => esEstudio(r) && (otraVez = true));
  await page.goBack();
  await expect(page).toHaveURL(/\/juan\/3\/16\?abrir=1$/);
  await expect(panel(page).getByText(ESTUDIO)).toBeVisible();
  expect(otraVez).toBe(false);
});

test('los números del estudio muestran su fuente y llevan a ella', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Citas'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const estudio = panel(page);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  // El número 1 del texto abre la fuente encima de la caja de preguntas, con el versículo
  await estudio.getByRole('link', { name: 'Fuente 1: Juan 3:1' }).click();
  await expect(estudio.getByText(/Y HABÍA un hombre de los Fariseos/)).toBeVisible();
  await estudio.getByText('Leer en su capítulo ›').click();
  await expect(page).toHaveURL(/\/juan\/3\/1\?llegada=1$/);

  await page.goBack();
  await expect(panel(page).getByText(ESTUDIO)).toBeVisible();
  await panel(page).getByLabel('Cerrar fuente').click();
  await expect(panel(page).getByText('Leer en su capítulo ›')).toHaveCount(0);
});

test('mis preguntas se guardan solo para mí al cerrar y volver a abrir, y se pueden borrar', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Guardadora'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  let estudio = panel(page);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  const pregunta = `¿Quién es Nicodemo? ${Date.now()}`;
  await estudio.getByPlaceholder('Pregunta sobre Juan 3:16').fill(pregunta);
  await estudio.getByPlaceholder('Pregunta sobre Juan 3:16').press('Enter');
  await expect(estudio.getByText(`Respuesta simulada a «${pregunta}».`)).toBeVisible();
  await expect(estudio.getByText('Se guardan en este dispositivo: solo tú las ves.')).toBeVisible();
  await estudio.getByLabel('Cerrar estudio').last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Al abrirlo otra vez (incluso tras recargar) la conversación está ahí sin volver a la IA
  await page.reload();
  let pedidos = 0;
  page.on('request', (r) => esEstudio(r) && pedidos++);
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  estudio = panel(page);
  await expect(estudio.getByText(pregunta, { exact: true })).toBeVisible();
  await expect(estudio.getByText(`Respuesta simulada a «${pregunta}».`)).toBeVisible();
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();
  expect(pedidos).toBe(0);

  // Borrar mis preguntas deja el estudio general
  await estudio.getByRole('button', { name: 'Borrar mis preguntas' }).click();
  await estudio.getByRole('button', { name: 'Sí, borrar mis preguntas' }).click();
  await expect(estudio.getByText(pregunta, { exact: true })).toHaveCount(0);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();
});

test('una pregunta de seguimiento lleva la conversación anterior a la IA', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Preguntona'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const estudio = panel(page);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  const pregunta = `¿Qué significa unigénito? ${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  await estudio.getByPlaceholder('Pregunta sobre Juan 3:16').fill(pregunta);
  await estudio.getByLabel('Enviar pregunta').click();

  await expect(estudio.getByText(pregunta, { exact: true })).toBeVisible();
  await expect(estudio.getByText(`Respuesta simulada a «${pregunta}».`)).toBeVisible();
  // El estudio sigue arriba
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  // El servidor mandó el pasaje y los turnos anteriores, en orden
  const [recibida] = await peticionesIA(request, pregunta);
  expect(recibida.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
  expect(JSON.stringify(recibida.messages[0].content)).toContain('Prepara un estudio detallado de Juan 3:16');
  expect(recibida.messages[1].content).toContain(ESTUDIO);
  expect(recibida.messages[2].content).toBe(pregunta);
});

test('«¿Por qué esta palabra?» desde el interlineal estudia la palabra griega', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Griego'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('switch', { name: /^Ver cada palabra en griego/ }).click();

  // Toca «amó» bajo Juan 3:16 y abre su ficha
  await page.getByLabel(`${AMO}, amó`).click();
  const ficha = page.getByRole('dialog').filter({ hasText: 'Forma de diccionario' });
  await expect(ficha.getByText('ēgapēsen')).toBeVisible();
  await expect(ficha.getByText('Juan 3:16')).toBeVisible();

  const pedido = page.waitForRequest(esEstudio);
  await ficha.getByRole('button', { name: '¿Por qué esta palabra?' }).click();
  expect((await pedido).postDataJSON()).toMatchObject({ book: 'jhn', chapter: 3, verse: 16, word: 2 });

  const estudio = panel(page, '¿POR QUÉ ESTA PALABRA?');
  await expect(estudio.getByText(`${AMO} en Juan 3:16`)).toBeVisible();
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();
  await expect(estudio.getByText('¿Por qué no se tradujo de otra forma?')).toBeVisible();

  // La IA recibió el encargo de explicar esa palabra
  const recibidas = await peticionesIA(request, `tocó la palabra griega ${AMO}`);
  expect(recibidas.length).toBeGreaterThan(0);
});

test('estudia el capítulo entero y sigue con una sugerencia', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Capitulo'));
  await page.goto('/juan/3');

  const pedido = page.waitForRequest(esEstudio);
  await page.getByRole('button', { name: 'Estudiar este capítulo' }).click();
  const cuerpo = (await pedido).postDataJSON();
  expect(cuerpo).toMatchObject({ book: 'jhn', chapter: 3, messages: [] });
  expect(cuerpo.verse).toBeUndefined();

  const estudio = panel(page);
  await expect(estudio.getByText('Juan 3', { exact: true })).toBeVisible();
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  const seguimiento = page.waitForRequest(esEstudio);
  await estudio.getByText('¿Cómo lo aplico hoy?', { exact: true }).click();
  const turnos = (await seguimiento).postDataJSON().messages;
  expect(turnos).toEqual([
    { role: 'assistant', text: expect.stringContaining(ESTUDIO) },
    { role: 'user', text: '¿Cómo lo aplico hoy?' },
  ]);
  await expect(estudio.getByText('Respuesta simulada a «¿Cómo lo aplico hoy?».')).toBeVisible();

  // Al cerrar se vuelve al capítulo
  await estudio.getByLabel('Cerrar estudio').last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('con la sesión caducada pide entrar de nuevo y luego estudia', async ({ page, request }) => {
  const cuenta = await cuentaNueva(request, 'Caducada');
  await conSesion(page, { ...cuenta, llave: 'llave-que-ya-no-vale' });
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();

  const estudio = panel(page);
  await expect(estudio.getByText('Estudia con IA')).toBeVisible();
  // La sesión inválida se olvida en el dispositivo
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('cuenta') ?? '{}').llave ?? null))
    .toBeNull();

  await estudio.getByRole('button', { name: /Entra$/ }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await page.getByPlaceholder('tu@correo.com').fill(cuenta.usuario.correo!);
  await page.getByPlaceholder('Tu contraseña').fill('clave-segura-1');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();

  await expect(page).toHaveURL(/\/juan\/3\/16\?abrir=1$/);
  await expect(panel(page).getByText(ESTUDIO)).toBeVisible();
});

test('el devocional se abre a pantalla completa desde el versículo y también se puede preguntar', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Devota'));
  await page.goto('/juan/3/16?abrir=1');
  const pedido = page.waitForRequest(esEstudio);
  await page.getByRole('button', { name: 'Devocional', exact: true }).click();
  expect((await pedido).postDataJSON()).toMatchObject({ book: 'jhn', chapter: 3, verse: 16, enfoque: 'devocional' });
  await expect(page).toHaveURL(/\/devocional\/juan\/3\?v=16$/);
  // Una pantalla, no una ventana encima
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('AQUIÉTATE · 1 MIN')).toBeVisible();

  const pregunta = `¿Qué es el mundo aquí? ${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  // El texto de ayuda es corto: con el nombre del pasaje no cabía en el teléfono (Mike, 2026-12-19).
  const caja = page.getByPlaceholder('¿Qué no entiendes?');
  // Vacía mide una línea (field-sizing medía también el ejemplo).
  expect((await caja.boundingBox())!.height).toBeLessThan(60);
  await caja.fill(pregunta);
  await page.getByLabel('Enviar pregunta').first().click();
  // La respuesta sale en la hoja «Tus preguntas», y el devocional sigue en su paso
  const hoja = page.getByRole('dialog');
  await expect(hoja.getByText('TUS PREGUNTAS')).toBeVisible();
  await expect(hoja.getByText(`Respuesta simulada a «${pregunta}».`)).toBeVisible();
  const [recibida] = await peticionesIA(request, pregunta);
  expect(recibida.system).toBeDefined();
  expect(JSON.stringify(recibida.system)).toContain('devocional');
  await hoja.getByLabel('Cerrar', { exact: true }).click();
  await expect(page.getByText('AQUIÉTATE · 1 MIN')).toBeVisible();

  // Se pasa de paso tocando a la derecha, y se vuelve tocando a la izquierda
  await page.getByRole('button', { name: 'Seguir a Lee' }).click();
  await expect(page.getByText('LEE · 2 MIN')).toBeVisible();
  await page.getByRole('button', { name: 'Volver a Aquiétate' }).click();
  await expect(page.getByText('AQUIÉTATE · 1 MIN')).toBeVisible();
});

test('en «Ora» se ora sin escribir: una pista a la vez, pedidos tocados y van al diario de oración', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Orante'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Devocional', exact: true }).click();
  await expect(page.getByText('AQUIÉTATE · 1 MIN')).toBeVisible();
  for (const paso of ['Lee', 'Medita', 'Vive', 'Ora']) await page.getByRole('button', { name: `Seguir a ${paso}` }).click();
  await expect(page.getByText('ORA · 3 MIN')).toBeVisible();

  // Una pista por pantalla, en el orden en que se ora, y sin caja para redactar la oración
  await expect(page.getByText('ADORA · QUIÉN ES DIOS')).toBeVisible();
  await expect(page.getByText('Dios que da vida.')).toBeVisible();
  await expect(page.getByText('Lo que necesitas'.toUpperCase())).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Tu oración/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Amén · Terminar' })).toHaveCount(0);

  // «Amén» o tocar a la derecha pasan de pista; a la izquierda se vuelve a la anterior, no al paso anterior
  await page.getByRole('button', { name: 'Amén ›' }).click();
  await expect(page.getByText('CONFIESA · LO QUE RECONOCES')).toBeVisible();
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  await expect(page.getByText('AGRADECE · LO QUE TE HA DADO')).toBeVisible();
  await page.getByRole('button', { name: 'Volver a Vive' }).click();
  await expect(page.getByText('CONFIESA · LO QUE RECONOCES')).toBeVisible();
  await page.getByRole('button', { name: 'Amén ›' }).click();
  await page.getByRole('button', { name: 'Amén ›' }).click();

  // En «Pide» se toca por qué orar, y se termina
  await expect(page.getByText('PIDE · LO QUE NECESITAS')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Seguir', exact: true })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Por mi familia' }).click();
  await expect(page.getByRole('checkbox', { name: 'Por mi familia' })).toBeChecked();
  await page.getByRole('button', { name: 'Amén · Terminar' }).click();
  await expect(page.getByText('Quedó en tu diario. Solo tú lo ves.')).toBeVisible();

  // Queda en el diario del devocional y como petición en el diario de oración, con el pasaje
  await page.goto('/diario?vista=devocionales');
  await expect(page.getByText('ORASTE POR').first()).toBeVisible();
  await expect(page.getByText('Por mi familia').first()).toBeVisible();
  await page.goto('/diario?vista=oraciones');
  const tarjeta = page.getByTestId('oracion').filter({ visible: true }).first();
  await expect(tarjeta).toContainText('Por mi familia');
  await expect(tarjeta).toContainText('Juan 3:');
});

test('en el computador, seleccionar texto del estudio con el ratón no pasa la hoja ni cierra el estudio', async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== 'escritorio', 'el ratón es del computador');
  await conSesion(page, await cuentaNueva(request, 'Seleccionadora'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const texto = panel(page).getByText(ESTUDIO);
  await expect(texto).toBeVisible();

  // Arrastra de izquierda a derecha sobre el texto, como al seleccionarlo
  const box = (await texto.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 4 + i * 30, box.y + box.height / 2);
  await page.mouse.up();

  await expect(page).toHaveURL(/\/juan\/3\/16\?abrir=1$/);
  await expect(texto).toBeVisible();
  expect((await page.evaluate(() => window.getSelection()?.toString() ?? '')).length).toBeGreaterThan(5);
});

test('en el teléfono, deslizar dentro del estudio no pasa la hoja; fuera de él sí', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'movil', 'el dedo es del teléfono');
  await conSesion(page, await cuentaNueva(request, 'Deslizadora'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const texto = panel(page).getByText(ESTUDIO);
  await expect(texto).toBeVisible();

  const box = (await texto.boundingBox())!;
  await deslizar(page, box.x + box.width - 10, box.y + box.height / 2, -260);
  await expect(page).toHaveURL(/\/juan\/3\/16\?abrir=1$/);
  await expect(texto).toBeVisible();

  // Sin el estudio abierto, el mismo gesto pasa al capítulo siguiente
  await page.getByLabel('Cerrar estudio').last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // El panel sale deslizándose y hasta que termina sigue encima del lector (aria-modal)
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
  const vp = page.viewportSize()!;
  // Sobre el texto, por encima de la hoja de acciones del versículo seleccionado
  await deslizar(page, vp.width - 20, vp.height * 0.25, -(vp.width - 40));
  await expect(page).toHaveURL(/\/juan\/4$/);
});

test('mientras la IA responde, tocar el texto deja de seguirlo y «Ir al final» vuelve', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Lectora'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const estudio = panel(page);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  // Una respuesta larga que llega despacio (e2e/support/mock-anthropic.ts)
  await estudio.getByPlaceholder('Pregunta sobre Juan 3:16').fill('Explícalo despacio');
  await estudio.getByLabel('Enviar pregunta').click();
  const primero = estudio.getByText(/^Párrafo 6 de la respuesta lenta/);
  await expect(primero).toBeVisible();

  // El contenedor que desplaza el estudio
  const desplazador = await primero.evaluateHandle((el) => {
    let n: HTMLElement | null = el as HTMLElement;
    while (n && !(n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY))) n = n.parentElement;
    return n!;
  });
  const alto = () => desplazador.evaluate((n) => n.scrollTop);
  const alFinal = () => desplazador.evaluate((n) => n.scrollHeight - n.scrollTop - n.clientHeight < 80);

  // Al tocar y subir, la app no vuelve a bajar aunque siga llegando texto
  await primero.dispatchEvent('touchstart');
  await desplazador.evaluate((n) => (n.scrollTop = 0));
  const irAlFinal = estudio.getByRole('button', { name: 'Ir al final de la respuesta' });
  await expect(irAlFinal).toBeVisible();
  await expect(estudio.getByText(/^Párrafo 14 de la respuesta lenta/)).toBeAttached();
  expect(await alto()).toBeLessThan(10);
  await expect(estudio.getByText(ESTUDIO)).toBeInViewport();

  // «Ir al final» vuelve a seguir la respuesta hasta que termina
  await irAlFinal.click();
  await expect(irAlFinal).toHaveCount(0);
  const ultimo = estudio.getByText(/^Párrafo 40 de la respuesta lenta/);
  await expect(ultimo).toBeAttached({ timeout: 30_000 });
  // Al terminar aparece debajo «Convertirlo en un sermón»: lo que importa es que se vea el final de la respuesta
  await expect.poll(async () => (await alFinal()) || (await ultimo.evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight))).toBe(true);
});

test('«Me ayudó» y «Algo suena raro» bajo el estudio guardado', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Agradecida'));
  await page.goto('/juan/3/17?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const estudio = panel(page);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  await estudio.getByRole('button', { name: 'Me ayudó' }).click();
  await expect(estudio.getByText(/Me ayudó · \d+/)).toBeVisible();

  await estudio.getByRole('button', { name: 'Algo suena raro' }).click();
  await estudio.getByRole('radio', { name: 'Un dato equivocado' }).click();
  await estudio.getByPlaceholder('Cuéntalo en una línea (opcional)').fill('La fecha no cuadra');
  await estudio.getByRole('button', { name: 'Avisar' }).click();
  await expect(estudio.getByText('Gracias. Quienes cuidan Zarza lo revisan con la Biblia en la mano.')).toBeVisible();
  await estudio.getByRole('button', { name: 'Quitar mi aviso' }).click();
  await expect(estudio.getByRole('button', { name: 'Algo suena raro' })).toBeVisible();
});

test('el devocional profundo de Hoy y «Estudiar» del versículo en el lector son el mismo estudio', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Mismo estudio'));
  await page.goto('/');
  // El devocional del día abre su pantalla; desde ahí, «Ir más hondo» es el estudio profundo del versículo por capítulos
  await page.getByRole('button', { name: /devocional de hoy/i }).click();
  await expect(page).toHaveURL(/\/devocional\//);
  const ruta = new URL(page.url());
  const primero = page.waitForRequest((r) => esEstudio(r) && r.postDataJSON().enfoque === 'profundo');
  await page.goto(`${ruta.pathname.replace('/devocional/', '/profundo/')}?v=${ruta.searchParams.get('v')}`);
  const { book, chapter, verse } = (await primero).postDataJSON();
  await expect(page.getByText(ESTUDIO)).toBeVisible();
  await page.goto('/');

  // En el capítulo, el «Estudiar» del versículo marcado abre ese mismo estudio, ya guardado: la IA no escribe otro
  // Sin contar la traducción de los títulos de los sermones del final del capítulo (api/comentario.ts)
  const estudiosIA = async () =>
    (await peticionesIA(request, '')).filter((r) => !JSON.stringify(r.system ?? '').includes('títulos de sermones')).length;
  const antes = await estudiosIA();
  await page.getByRole('button', { name: 'Leer el capítulo' }).click();
  // Llega marcado, sin abrir la hoja: se toca el versículo para elegirlo
  const cap: [number, string][] = await (await request.get(`/data/text/rv1909/${book}/${chapter}.json`)).json();
  const textoVersiculo = cap.find(([n]) => n === verse)![1];
  await expect(page).toHaveURL(/\/\d+\/\d+$/);
  // (sin la cita de Hoy, que lleva «», por si la pantalla de atrás sigue montada)
  await page.getByText(textoVersiculo.slice(0, 30), { exact: false }).filter({ visible: true, hasNotText: '«' }).last().click();
  const segundo = page.waitForRequest(esEstudio);
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  expect((await segundo).postDataJSON()).toMatchObject({ book, chapter, verse, enfoque: 'profundo' });
  const estudio = panel(page);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();
  expect(await estudiosIA()).toBe(antes);

  // Y desde ahí se puede pasar al estudio de todo el capítulo
  const capitulo = page.waitForRequest(esEstudio);
  await estudio.getByRole('button', { name: `Estudiar todo el capítulo ${chapter}` }).click();
  expect((await capitulo).postDataJSON().verse).toBeUndefined();
  await expect(estudio.getByRole('button', { name: `Estudiar solo el versículo ${verse}` })).toBeVisible();
});

test('el «Estudiar» de arriba estudia todo el capítulo aunque haya un versículo marcado', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Capitulo marcado'));
  await page.goto('/juan/3/16?abrir=1');
  const pedido = page.waitForRequest(esEstudio);
  await page.getByRole('button', { name: 'Estudiar este capítulo' }).click();
  const cuerpo = (await pedido).postDataJSON();
  expect(cuerpo).toMatchObject({ book: 'jhn', chapter: 3 });
  expect(cuerpo.verse).toBeUndefined();
  await expect(panel(page).getByText('Juan 3', { exact: true })).toBeVisible();
});

test('las citas de la IA se corrigen antes de enseñarlas: la que no dice eso y la que no existe', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Lectora de citas'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const estudio = panel(page);
  await expect(estudio.getByText(ESTUDIO)).toBeVisible();

  // La IA escribe el Salmo 23 como si fuera Juan 3:17 y un Juan 3:99 que no existe (e2e/support/mock-anthropic.ts)
  await estudio.getByPlaceholder('Pregunta sobre Juan 3:16').fill('¿Qué citas lo apoyan?');
  await estudio.getByLabel('Enviar pregunta').click();
  await expect(estudio.getByText('«Jehová es mi pastor; nada me faltará» (Salmos 23:1), y lo repite en Juan 3.', { exact: false })).toBeVisible();
  await expect(estudio.getByText('Juan 3:17', { exact: false })).toHaveCount(0);
  await expect(estudio.getByText('Juan 3:99', { exact: false })).toHaveCount(0);

  // Ningún aviso: todas las citas quedan bien y cada una con su marca
  const fuentes = estudio.getByTestId('fuentes').last();
  // Plegadas: la fila dice cuántas citas se revisaron y se abre con un toque
  await expect(fuentes.getByTestId('fuentes-plegar')).toContainText('2 citas revisadas');
  await expect(fuentes.getByTestId('citas-resumen')).toHaveCount(0);
  await fuentes.getByTestId('fuentes-plegar').click();
  await expect(fuentes).toContainText('Revisamos las 2 citas con el texto de la Biblia');
  await expect(fuentes).not.toContainText('para mirar');
  await expect(fuentes.getByRole('link', { name: 'Juan 3:16, dice eso en la RV1909: leer en su capítulo' })).toBeVisible();
  await fuentes.getByRole('link', { name: 'Salmos 23:1, dice eso en la RV1909: leer en su capítulo' }).click();
  await expect(page).toHaveURL(/\/salmos\/23\/1/);
});

test('sin cuenta se hace el devocional ya preparado: se toca el versículo, se sigue con botones y se termina en cualquier pista', async ({
  page,
  request,
  browser,
}) => {
  // Alguien con cuenta lo prepara primero (así queda guardado para todos, como el devocional de Hoy)
  const ruta = '/devocional/romanos/8?v=28';
  const otra = await browser.newPage();
  await conSesion(otra, await cuentaNueva(request, 'Preparadora'));
  await otra.goto(ruta);
  await expect(otra.getByText('AQUIÉTATE · 1 MIN')).toBeVisible();
  await otra.getByRole('button', { name: 'Estoy listo · Leer' }).click();
  await otra.getByRole('button', { name: 'Ya lo leí · Meditar' }).click();
  await expect(otra.getByText('PARA MEDITAR')).toBeVisible();
  await otra.close();

  // Sin cuenta: las preguntas salen igual, sin pedir entrar
  await page.goto(ruta);
  await expect(page.getByText('AQUIÉTATE · 1 MIN')).toBeVisible();
  await page.getByRole('button', { name: 'Estoy listo · Leer' }).click();
  await expect(page.getByText('LEE · 2 MIN')).toBeVisible();
  await page.getByRole('button', { name: 'Ya lo leí · Meditar' }).click();
  await expect(page.getByText('PARA MEDITAR')).toBeVisible();
  await expect(page.getByText('Solo necesitas una cuenta gratuita', { exact: false })).toHaveCount(0);

  // El versículo que te detuvo se toca; escribir es opcional
  await page.getByTestId('devocional-detuvo-28').click();
  await expect(page.getByRole('button', { name: /Escríbelo con tus palabras, si quieres: «/ })).toBeVisible();
  await page.getByRole('button', { name: 'Vive', exact: true }).click();
  await page.getByRole('button', { name: 'Ora', exact: true }).click();

  // En la primera pista ya se puede terminar
  await expect(page.getByText('ORA · 3 MIN')).toBeVisible();
  await page.getByTestId('devocional-terminar-aqui').click();
  await expect(page.getByText('Quedó en tu diario. Solo tú lo ves.')).toBeVisible();
});

test('sin cuenta, si el devocional aún no está preparado, en «Medita» se pide la cuenta', async ({ page }) => {
  await page.goto('/devocional/abdias/1?v=3');
  await page.getByRole('button', { name: 'Estoy listo · Leer' }).click();
  await page.getByRole('button', { name: 'Ya lo leí · Meditar' }).click();
  await expect(page.getByText('Solo necesitas una cuenta gratuita', { exact: false })).toBeVisible();
});
