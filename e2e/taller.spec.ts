// El Taller: preparar reflexiones, encuentros y sermones con la IA como acompañante (pregunta, sugiere,
// revisa), dinámicas, modo presentar y envío de la guía al grupo. Lo preparado se guarda en el dispositivo.

import type { Page } from '@playwright/test';

import { conSesion, cuentaNueva, expect, modoProfundo, peticionesIA, test } from './support/fixtures';

const marca = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const acompanante = (page: Page) => page.getByRole('dialog').filter({ hasText: 'ACOMPAÑANTE' });
const paso = (page: Page, nombre: string) => page.getByRole('tab', { name: nombre });

/** En la hoja «¿Desde qué pasaje?», escribe la cita y empieza el mensaje con ella. */
async function empezarCon(page: Page, cita: string) {
  const buscar = page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea');
  await buscar.fill(cita);
  await buscar.press('Enter');
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);
}

/** Espera a que el Taller se haya guardado en el dispositivo con `texto` dentro. */
const guardado = (page: Page, texto: string) =>
  expect.poll(() => page.evaluate(() => localStorage.getItem('taller') ?? '')).toContain(texto);

test('prepara una reflexión desde cero con preguntas y sugerencias de la IA y se conserva', async ({ page, request }) => {
  const m = marca();
  await conSesion(page, await cuentaNueva(request, 'Reflexiva'));
  await page.goto('/taller');
  await page.getByRole('button', { name: /Reflexión ·/ }).click();
  // El mensaje no nace hasta elegir el pasaje: tocar el tipo y cerrar no deja borradores vacíos
  await expect(page.getByText('¿Desde qué pasaje?')).toBeVisible();
  await expect(page.getByText('Lo que venías leyendo').or(page.getByText('Alrededor del versículo de hoy')).first()).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar' }).last().click();
  await expect(page).toHaveURL(/\/taller$/);
  await expect(page.getByText('Borradores', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await page.getByRole('button', { name: /Reflexión ·/ }).click();

  // Elige el pasaje escribiéndolo de forma abreviada; empieza en la idea central, con la ayuda de la IA arriba
  await empezarCon(page, 'jn 3:16');
  await expect(page.getByText('¿No sabes por dónde empezar?')).toBeVisible();
  await paso(page, '1 Pasaje').click();
  const pasaje = page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea');
  await expect(pasaje).toHaveValue('Juan 3:16');
  await expect(page.getByText(/Porque de tal manera amó Dios al mundo/)).toBeVisible();
  await page.getByPlaceholder('Cómo lo llamarás').fill(`Amor que da ${m}`);
  await page.getByPlaceholder(/Lo que ves en el texto/).fill(`Observo ${m}: Dios da a su Hijo`);

  // Pregúntame: la IA solo hace preguntas sobre el paso de observar
  await page.getByRole('button', { name: 'Pregúntame' }).click();
  const ia = acompanante(page);
  await expect(ia.getByText('Juan 3:16', { exact: true })).toBeVisible();
  await expect(ia.getByText('Preguntas del Taller simuladas:')).toBeVisible();
  await expect(ia.getByText('FUENTES')).toBeVisible();
  const [preguntas] = await peticionesIA(request, `Observo ${m}`);
  expect(JSON.stringify(preguntas.system)).toContain('Reglas del Taller');
  const encargo = JSON.stringify(preguntas.messages[0].content);
  expect(encargo).toContain('Estoy preparando una reflexión breve (5 a 10 minutos) sobre Juan 3:16');
  expect(encargo).toContain('Ahora estoy en el paso de observar el pasaje');
  expect(encargo).toContain('Hazme de 3 a 5 preguntas');

  // Cambia a Sugiéreme dentro del acompañante
  await ia.getByRole('tab', { name: 'Sugiéreme' }).click();
  await expect(ia.getByText('Sugerencia simulada del Taller: Dios ama y da.')).toBeVisible();
  const sugerir = (await peticionesIA(request, `Observo ${m}`)).find((r) =>
    JSON.stringify(r.messages[0].content).includes('Propón tres formulaciones'),
  );
  expect(sugerir).toBeTruthy();

  // Volver a Pregúntame no lo pide otra vez: cada pestaña guarda lo suyo
  await ia.getByRole('tab', { name: 'Pregúntame' }).click();
  await expect(ia.getByText('Preguntas del Taller simuladas:')).toBeVisible();
  await ia.getByRole('tab', { name: 'Sugiéreme' }).click();
  await expect(ia.getByText('Sugerencia simulada del Taller: Dios ama y da.')).toBeVisible();
  const pedidos = await peticionesIA(request, `Observo ${m}`);
  expect(pedidos.filter((r) => JSON.stringify(r.messages[0].content).includes('Hazme de 3 a 5 preguntas'))).toHaveLength(1);
  expect(pedidos.filter((r) => JSON.stringify(r.messages[0].content).includes('Propón tres formulaciones'))).toHaveLength(1);

  // Lleva sugerencias a los campos con un toque, sin escribirlas: la idea central y la necesidad
  await ia.getByRole('button', { name: 'Usar como idea central' }).click();
  await expect(ia.getByText('En la idea central')).toBeVisible();
  await ia.getByRole('button', { name: 'Añadir a «La necesidad»' }).click();
  await expect(ia.getByText('En «La necesidad»')).toBeVisible();
  // Una sin campo propio se elige de la lista, y se puede deshacer
  await ia.getByRole('button', { name: 'Añadir a…' }).click();
  await ia.getByLabel('Elegir campo').getByRole('button', { name: 'La gracia' }).click();
  await expect(ia.getByText('En «La gracia»')).toBeVisible();
  await guardado(page, 'Sugerencia simulada del Taller');
  await ia.getByRole('button', { name: 'Deshacer' }).first().click();
  await expect(ia.getByText('En «La gracia»')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('taller') ?? '')).not.toContain('Sugerencia simulada del Taller');

  // Responde al acompañante: la conversación sigue con el turno anterior
  const respuesta = `Me quedo con la segunda ${m}`;
  await ia.getByPlaceholder('Responde o pregunta algo más').fill(respuesta);
  await ia.getByLabel('Enviar').click();
  await expect(ia.getByText(`Respuesta simulada a «${respuesta}».`)).toBeVisible();
  const [seguimiento] = await peticionesIA(request, respuesta);
  expect(seguimiento.messages.map((x) => x.role)).toEqual(['user', 'assistant', 'user']);
  await ia.getByLabel('Cerrar').last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Idea central con sus palabras: lo que llevó desde la IA ya está en los campos
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await expect(page.getByPlaceholder('Por ejemplo, el amor del Padre')).toHaveValue('El amor de Dios');
  await expect(page.getByPlaceholder('Lo que compartimos con los primeros lectores')).toHaveValue(/Necesidad simulada: sentirnos lejos de Dios/);
  await page.getByPlaceholder('Por ejemplo, el amor del Padre').fill('El amor de Dios');
  await page.getByPlaceholder('…sale a buscarnos antes de que lleguemos').fill(`da a su Hijo ${m}`);
  await expect(page.getByText(`El amor de Dios: da a su Hijo ${m}`)).toBeVisible();

  // Bosquejo: escribe en la primera parte del devocional
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await expect(page.getByLabel('Título de la parte').first()).toHaveValue('El versículo');
  await page.getByPlaceholder('Escríbelo con tus palabras').first().fill(`Leemos Juan 3:16 juntos ${m}`);
  await guardado(page, `Leemos Juan 3:16 juntos ${m}`);

  // Si la app se cierra, al volver sigue en el mismo paso y con todo lo escrito
  await page.reload();
  await expect(page.getByText(`Amor que da ${m}`).first()).toBeVisible();
  await expect(page.getByPlaceholder('Escríbelo con tus palabras').first()).toHaveValue(`Leemos Juan 3:16 juntos ${m}`);
  await paso(page, '2 Idea central').click();
  await expect(page.getByPlaceholder('…sale a buscarnos antes de que lleguemos')).toHaveValue(`da a su Hijo ${m}`);
  await paso(page, '1 Pasaje').click();
  await expect(page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea')).toHaveValue('Juan 3:16');

  // Y la conversación con el Acompañante también: no se vuelve a pedir ni se repite la pregunta
  const pedidosAntes = (await peticionesIA(request, `Observo ${m}`)).length;
  await page.getByRole('button', { name: 'Sugiéreme' }).click();
  await expect(ia.getByText(`Respuesta simulada a «${respuesta}».`)).toBeVisible();
  await expect(ia.getByText(respuesta, { exact: true })).toHaveCount(1);
  await expect(ia.getByText('Sugerencia simulada del Taller: Dios ama y da.')).toBeVisible();
  expect(await peticionesIA(request, `Observo ${m}`)).toHaveLength(pedidosAntes);
  await ia.getByLabel('Cerrar').last().click();

  // Y aparece en «Borradores» del Taller
  await page.goto('/taller');
  await expect(page.getByText('Borradores', { exact: true })).toBeVisible();
  await page.getByText(`Amor que da ${m}`).click();
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);
  await expect(page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea')).toHaveValue('Juan 3:16');
});

test('prepara un sermón desde el lector, lo revisa con la IA, lo presenta y lo borra', async ({ page, request }) => {
  const m = marca();
  await conSesion(page, await cuentaNueva(request, 'Predicador'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Preparar', exact: true }).click();

  await expect(page).toHaveURL(/\/taller\?libro=jhn&capitulo=3&versiculo=16/);
  await expect(page.getByText(/Preparar con Juan 3:16/)).toBeVisible();
  await page.getByRole('button', { name: /Sermón ·/ }).click();

  // Con el pasaje ya elegido empieza en la idea central
  await expect(page.getByPlaceholder('Por ejemplo, el amor del Padre')).toBeVisible();
  await expect(page.getByText('Juan 3:16', { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByPlaceholder('Por ejemplo, el amor del Padre').fill(`La entrega de Dios ${m}`);
  await page.getByPlaceholder('…sale a buscarnos antes de que lleguemos').fill('nos da vida eterna');

  // Bosquejo expositivo; al cambiar de estructura se conserva lo escrito
  await paso(page, '3 Bosquejo').click();
  await expect(page.getByLabel('Título de la parte').first()).toHaveValue('Introducción: la necesidad');
  await page.getByPlaceholder('Escríbelo con tus palabras').first().fill(`Todos buscamos amor ${m}`);
  page.once('dialog', (d) => d.accept());
  await page.getByRole('radio', { name: 'Narrativa en cinco movimientos' }).click();
  await expect(page.getByLabel('Título de la parte').first()).toHaveValue('Desequilibrio');
  await expect(page.getByPlaceholder('Escríbelo con tus palabras').first()).toHaveValue(`Todos buscamos amor ${m}`);

  // Revisión: la lista propia y la IA que revisa sin reescribir
  await paso(page, '4 Revisar').click();
  await page.getByRole('checkbox', { name: '¿Puedo decir la idea central en una frase?' }).click();
  await expect(page.getByText(/\(1 de 9\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Revisa mi borrador' }).first().click();
  const ia = acompanante(page);
  await expect(ia.getByText('Revisión simulada: la idea sale del texto.')).toBeVisible();
  const [revision] = await peticionesIA(request, `La entrega de Dios ${m}`);
  const encargo = JSON.stringify(revision.messages[0].content);
  expect(encargo).toContain('Estoy preparando un sermón (20 a 45 minutos) sobre Juan 3:16');
  expect(encargo).toContain('con la estructura «Narrativa en cinco movimientos»');
  expect(encargo).toContain('que cada punto tenga explicación, ilustración y aplicación');
  expect(encargo).toContain(`Todos buscamos amor ${m}`);
  await ia.getByLabel('Cerrar').last().click();

  // Presentar: portada con la idea central, una parte a la vez y el pasaje a un toque
  await paso(page, '6 Presentar').click();
  await page.getByRole('button', { name: 'Presentar', exact: true }).click();
  await expect(page).toHaveURL(/\/presentar$/);
  await expect(page.getByText(`La entrega de Dios ${m}: nos da vida eterna`)).toBeVisible();
  await page.getByText('Siguiente', { exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('1 DE 5')).toBeVisible();
  await expect(page.getByText('Desequilibrio')).toBeVisible();
  await expect(page.getByText(`Todos buscamos amor ${m}`)).toBeVisible();
  await page.getByText('Siguiente', { exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('2 DE 5')).toBeVisible();
  await expect(page.getByText('Análisis', { exact: true })).toBeVisible();
  await page.getByText('Pasaje', { exact: true }).filter({ visible: true }).click();
  const texto = page.getByRole('dialog').getByText(/de tal manera amó Dios al mundo/);
  await expect(page.getByText('Juan 3:16 · RV1909')).toBeVisible();
  await texto.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByText('Anterior', { exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('1 DE 5')).toBeVisible();
  await page.getByLabel('Salir de presentar').click();
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);

  // Borrar lo quita del Taller
  await paso(page, '6 Presentar').click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Borrar' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  await expect(page.getByRole('button', { name: /Sermón ·/ })).toBeVisible();
  await expect(page.getByText('Borradores', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await guardado(page, '[]');
});

test('el borrador se vuelve documento con puntos para hablar y anuncios, se termina y queda en Mis sermones para repetirlo', async ({ page }) => {
  const m = marca();
  await page.goto('/taller');
  await page.getByRole('button', { name: /Sermón ·/ }).click();
  await empezarCon(page, 'Lucas 15:11-32');
  await paso(page, '1 Pasaje').click();
  const pasaje = page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea');
  await page.getByPlaceholder('Cómo lo llamarás').fill(`El Padre que corre ${m}`);
  await paso(page, '2 Idea central').click();
  await page.getByPlaceholder('Por ejemplo, el amor del Padre').fill('El amor del Padre');
  await page.getByPlaceholder('…sale a buscarnos antes de que lleguemos').fill('sale a buscarnos');

  await paso(page, '3 Bosquejo').click();
  const borradores = page.getByPlaceholder('Escríbelo con tus palabras');
  await borradores.nth(0).fill('Todos hemos querido volver a casa.');
  await borradores.nth(1).fill('El hijo pide la herencia y se va.');
  await page.getByPlaceholder(/Lo concreto que no quieres olvidar/).nth(1).fill('Pedir la herencia era desearle la muerte\nLejos de casa');
  await borradores.nth(4).fill('Vuelve: él ya está corriendo.');

  // El documento junta lo escrito y dice lo que falta
  await paso(page, '5 Documento').click();
  await expect(page.getByText('ANTES DE TERMINAR')).toBeVisible();
  await expect(page.getByText('Escribir 2 partes que siguen vacías')).toBeVisible();
  await page.getByPlaceholder(/Célula el jueves a las 7/).fill(`Célula el jueves ${m}\nBautismos el domingo`);
  const hoja = page.getByLabel(`Documento: El Padre que corre ${m}`).filter({ visible: true });
  await expect(hoja.getByText('El amor del Padre: sale a buscarnos')).toBeVisible();
  await expect(hoja.getByText('INTRODUCCIÓN · 5 min')).toBeVisible();
  await expect(hoja.getByText('Pedir la herencia era desearle la muerte')).toBeVisible();
  await expect(hoja.getByText(`Célula el jueves ${m}`)).toBeVisible();
  await guardado(page, `Célula el jueves ${m}`);

  // Se termina: pasa a Mis sermones y se abre el documento
  await page.getByRole('button', { name: 'Terminar y guardar en Mis sermones' }).click();
  await expect(page).toHaveURL(/\/documento\?desde=editor$/);
  await expect(page.getByText('EN MIS SERMONES', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Imprimir o guardar en PDF' })).toBeVisible();

  // Se anota una vez que se predicó
  await page.getByRole('button', { name: 'Anotar una vez que lo prediqué' }).click();
  await page.getByPlaceholder('2026-10-25').fill('2026-10-25');
  await page.getByPlaceholder('Iglesia, célula, retiro…').fill('Iglesia central');
  await page.getByRole('button', { name: 'Anotar', exact: true }).click();
  await expect(page.getByText('Iglesia central')).toBeVisible();

  // En el Taller ya no es borrador sino sermón, con la vez que se predicó; sigue ahí al volver a abrir
  await page.goto('/taller');
  await expect(page.getByText('Mis sermones', { exact: true })).toBeVisible();
  await expect(page.getByText('Borradores', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/Predicado una vez · la última el 25 de octubre de 2026, Iglesia central/)).toBeVisible();
  await page.getByText(`El Padre que corre ${m}`).click();
  await expect(page).toHaveURL(/\/documento$/);

  // Adaptarlo para otra ocasión hace un borrador nuevo y deja el sermón como estaba
  await page.getByRole('button', { name: 'Adaptarlo para otra ocasión' }).click();
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);
  await page.goto('/taller');
  await expect(page.getByText('Borradores', { exact: true })).toBeVisible();
  await expect(page.getByText(`El Padre que corre ${m} (copia)`)).toBeVisible();
  await expect(page.getByText('Mis sermones', { exact: true })).toBeVisible();

  // Un sermón terminado se puede borrar desde su documento, con confirmación
  await page.getByText(`El Padre que corre ${m}`, { exact: true }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Borrar este sermón' }).click();
  await expect(page).toHaveURL(/\/taller$/);
  await expect(page.getByText('Mis sermones', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText(`El Padre que corre ${m} (copia)`).filter({ visible: true })).toBeVisible();
});

test('Revisa propone correcciones a lo escrito, se aplican con vista de cambios y todo sigue al cerrar la app', async ({ page, request }) => {
  const m = marca();
  await conSesion(page, await cuentaNueva(request, 'Correctora'));
  await page.goto('/taller');
  await page.getByRole('button', { name: /Reflexión ·/ }).click();
  await empezarCon(page, 'Nehemías 4:14');
  await paso(page, '1 Pasaje').click();
  const pasaje = page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea');
  await expect(pasaje).toHaveValue('Nehemías 4:14');
  const observacion = `Nehemías pone guardia asta terminar el muro ${m}`;
  await page.getByPlaceholder(/Lo que ves en el texto/).fill(observacion);

  await paso(page, '4 Revisar').click();
  await page.getByRole('button', { name: 'Revisa mi borrador' }).first().click();
  const ia = acompanante(page);
  await expect(ia.getByText('Revisión simulada: la idea sale del texto.')).toBeVisible();

  // Las correcciones se piden aparte, con cada campo y su id, y se ven marcadas antes de aplicarlas
  await ia.getByRole('button', { name: 'Proponer correcciones' }).click();
  await expect(ia.getByText('CORRECCIONES A TU TEXTO')).toBeVisible();
  await expect(ia.getByText('OBSERVAR', { exact: true })).toBeVisible();
  await expect(ia.getByText('Falta la «h»: «hasta» es la preposición.')).toBeVisible();
  await expect(ia.getByRole('radio', { name: 'Aceptar' })).toBeChecked();
  const corregir = (await peticionesIA(request, m)).find((r) => JSON.stringify(r.messages[0].content).includes('propón correcciones puntuales'))!;
  const encargo = JSON.stringify(corregir.messages[0].content);
  expect(encargo).toContain('[observacion] Observar:');
  expect(encargo).toContain('Esta fue tu revisión de lo que llevo');
  expect(encargo).toContain('Corrige lo que escribí, no lo escribas por mí');

  // Descartarla deja el botón sin nada que aplicar; aceptarla y aplicarla cambia el borrador, con deshacer
  await ia.getByRole('radio', { name: 'Descartar' }).click();
  await expect(ia.getByRole('button', { name: 'Ninguna corrección elegida' })).toBeDisabled();
  await ia.getByRole('radio', { name: 'Aceptar' }).click();
  await ia.getByRole('button', { name: 'Aplicar 1 corrección' }).click();
  await expect(ia.getByText('Se aplicó 1 corrección a tu borrador')).toBeVisible();
  await expect(ia.getByText('Aplicada')).toBeVisible();
  await guardado(page, `guardia hasta terminar el muro ${m}`);
  await ia.getByRole('button', { name: 'Deshacer' }).click();
  await guardado(page, observacion);
  await expect(ia.getByRole('button', { name: 'Aplicar 1 corrección' })).toBeVisible();
  await ia.getByRole('button', { name: 'Aplicar 1 corrección' }).click();
  await guardado(page, `guardia hasta terminar el muro ${m}`);

  // Si la app se cierra, al volver el Acompañante sigue abierto con la revisión y las correcciones, sin pedirlas otra vez
  const pedidos = (await peticionesIA(request, m)).length;
  await page.reload();
  await expect(ia.getByText('Revisión simulada: la idea sale del texto.')).toBeVisible();
  await expect(ia.getByText('Falta la «h»: «hasta» es la preposición.')).toBeVisible();
  await expect(ia.getByText('Aplicada')).toBeVisible();
  expect(await peticionesIA(request, m)).toHaveLength(pedidos);
  await ia.getByLabel('Cerrar').last().click();
  await expect(page.getByText('4 Revisar').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: '¿Puedo decir la idea central en una frase?' })).toBeVisible();
});

test('el catálogo de dinámicas se filtra por momento y muestra los pasos', async ({ page }) => {
  await page.goto('/taller');
  await page.getByText('Ver las 23 dinámicas para grupos ›').click();
  await expect(page).toHaveURL(/\/taller\/dinamicas$/);
  await expect(page.getByText('Dos verdades y un deseo')).toBeVisible();

  await page.getByRole('radio', { name: 'Para aplicar y orar' }).click();
  await expect(page.getByText('Dos verdades y un deseo')).toHaveCount(0);
  const silla = page.getByRole('button', { name: /^Silla vacía/ });
  await expect(page.getByText('Miren la silla vacía (o el espacio libre en el círculo): representa a quien todavía no está.')).toHaveCount(0);
  await silla.click();
  await expect(page.getByText('Miren la silla vacía (o el espacio libre en el círculo): representa a quien todavía no está.')).toBeVisible();
  await expect(page.getByText('Idea de: Dinámica popular')).toBeVisible();
});

test('prepara un encuentro con una dinámica y envía la hoja al grupo sin las notas del líder', async ({ page, request }) => {
  const m = marca();
  const cuenta = await cuentaNueva(request, 'Lider');
  const grupo = `Célula ${m}`;
  const creado = await request.post('/api/comunidades', {
    headers: { Authorization: `Bearer ${cuenta.llave}` },
    data: { accion: 'crearGrupo', nombre: grupo, tipo: 'celula' },
  });
  expect(creado.ok()).toBeTruthy();
  const { id: grupoId } = (await creado.json()) as { id: string };

  await conSesion(page, cuenta);
  await page.goto('/taller');
  await page.getByRole('button', { name: /Encuentro de grupo ·/ }).click();
  await empezarCon(page, 'Juan 3:1-16');
  await paso(page, '1 Pasaje').click();
  const pasaje = page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea');
  await expect(pasaje).toHaveValue('Juan 3:1-16');
  await page.getByPlaceholder('Cómo lo llamarás').fill(`Encuentro ${m}`);

  // Bosquejo DBS: añade una dinámica a «Mirar atrás», que no trae ninguna
  await paso(page, '3 Bosquejo').click();
  await expect(page.getByLabel('Título de la parte').nth(1)).toHaveValue('Mirar atrás');
  await page.getByRole('button', { name: '+ Añadir dinámica' }).first().click();
  const picker = page.getByRole('dialog').filter({ hasText: 'Elegir dinámica' });
  await picker
    .locator('div')
    .filter({ has: page.getByText('La palabra original', { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Usar esta' }) })
    .last()
    .getByRole('button', { name: 'Usar esta' })
    .click();
  await expect(picker).toHaveCount(0);
  await expect(page.getByText('La palabra original', { exact: true })).toBeVisible();

  await page.getByPlaceholder('Preguntas o instrucciones que verá el grupo').nth(1).fill(`¿Qué recuerdas de la semana? ${m}`);
  await page.getByPlaceholder('Solo las ves tú').nth(1).fill(`Nota secreta del líder ${m}`);

  // Sugiéreme en un encuentro propone dinámicas del catálogo de la app
  await page.getByRole('button', { name: 'Sugiéreme' }).click();
  await expect(acompanante(page).getByText('Sugerencia simulada del Taller: Dios ama y da.')).toBeVisible();
  const [sugerencia] = await peticionesIA(request, `¿Qué recuerdas de la semana? ${m}`);
  const encargo = JSON.stringify(sugerencia.messages[0].content);
  expect(encargo).toContain('un encuentro de grupo pequeño (60 a 90 minutos) sobre Juan 3:1-16');
  expect(encargo).toContain('Usa solo dinámicas de este catálogo');
  expect(encargo).toContain('Mirar atrás (dinámica: palabra-original)');
  await acompanante(page).getByLabel('Cerrar').last().click();

  // La hoja para el grupo lleva la dinámica y lo del grupo, no las notas del líder
  await paso(page, '6 Presentar').click();
  await expect(page.getByText('Dinámica: La palabra original')).toBeVisible();
  await expect(page.getByText(`¿Qué recuerdas de la semana? ${m}`)).toBeVisible();
  await expect(page.getByText(`Nota secreta del líder ${m}`)).toHaveCount(0);

  await page.getByRole('radio', { name: grupo }).click();
  await page.getByRole('button', { name: 'Enviar a mi grupo' }).click();
  await expect(page.getByText('Enviado. El grupo lo verá en la pestaña «Reunión».')).toBeVisible();

  // En el grupo, pestaña Reunión
  await page.goto(`/grupos/${grupoId}`);
  await page.getByRole('tab', { name: 'Reunión' }).click();
  await expect(page.getByText(`Encuentro ${m}`)).toBeVisible();
  await expect(page.getByText('Dinámica: La palabra original')).toBeVisible();
  await expect(page.getByText(`¿Qué recuerdas de la semana? ${m}`)).toBeVisible();
  await expect(page.getByText(`Nota secreta del líder ${m}`)).toHaveCount(0);
});

test('desde un tema: la IA busca pasajes y fuentes, arma la maqueta y el mensaje queda listo para escribir', async ({ page, request }) => {
  const m = marca();
  await conSesion(page, await cuentaNueva(request, 'Temática'));
  await page.goto('/taller');
  await page.getByRole('link', { name: /Solo la maqueta/ }).click();
  await expect(page).toHaveURL(/\/taller\/tema$/);
  await expect(page.getByText('¿De qué quieres hablar?')).toBeVisible();

  const buscar = page.getByRole('button', { name: 'Buscar pasajes y fuentes' });
  await expect(buscar).toBeDisabled();
  await page.getByRole('radio', { name: /Sermón/ }).click();
  const situacion = `Jóvenes ansiosos por el futuro ${m}`;
  await page.getByLabel('Lo que quieres tratar').fill(situacion);
  // Lo contado se guarda en el dispositivo mientras se escribe
  await expect.poll(() => page.evaluate(() => localStorage.getItem('taller-ia') ?? '')).toContain(m);
  await buscar.click();

  // La IA investiga a la vista y devuelve pasajes para elegir, lo que dicen las fuentes y preguntas
  await expect(page.getByText('PASAJES · ELIGE EL PRINCIPAL')).toBeVisible();
  await expect(page.getByRole('radio', { name: /Filipenses 4:4-9/ })).toBeVisible();
  await expect(page.getByText(/Matthew Henry señala/)).toBeVisible();
  await expect(page.getByText(/Hodge explica/)).toBeVisible();
  await expect(page.getByText('PARA AFINAR')).toBeVisible();
  await expect(page.getByText('FUENTES', { exact: true })).toBeVisible();
  const [explorar] = await peticionesIA(request, situacion);
  expect(JSON.stringify(explorar.system)).toContain('Esta vez la persona no llega con un pasaje');
  expect(JSON.stringify((explorar as { tools?: unknown }).tools)).toContain('teologia');

  // Elige otro pasaje y arma la maqueta con la estructura expositiva
  await page.getByRole('radio', { name: /Mateo 6:25-34/ }).click();
  await page.getByRole('button', { name: 'Armar la maqueta con Mateo 6:25-34' }).click();
  await expect(page.getByText('IDEA CENTRAL · ELIGE UNA')).toBeVisible();
  await expect(page.getByText('Orar en vez de afanarse')).toBeVisible();
  await expect(page.getByText('La frase queda en tu borrador: edítala y sigue tú')).toHaveCount(5);
  await expect(page.getByText('Pablo no niega el afán: lo convierte en oración con gratitud.')).toBeVisible();
  const maqueta = (await peticionesIA(request, situacion)).find((r) => JSON.stringify(r.messages[0].content).includes('Arma la maqueta'))!;
  const encargo = JSON.stringify(maqueta.messages[0].content);
  expect(encargo).toContain('un sermón (20 a 45 minutos) sobre Mateo 6:25-34');
  expect(encargo).toContain('1. Introducción: la necesidad');

  await page.getByRole('radio', { name: /El afán por el mañana/ }).click();
  await page.getByRole('button', { name: 'Crear el mensaje con esta maqueta' }).click();
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);
  await expect(page.getByText('LO QUE QUERÍAS TRATAR')).toBeVisible();
  await expect(page.getByText(situacion)).toBeVisible();
  await guardado(page, 'Orar en vez de afanarse');
  const mensaje = JSON.parse(await page.evaluate(() => localStorage.getItem('taller') ?? '[]'))[0];
  expect(mensaje.pasaje).toEqual({ book: 'mat', chapter: 6, from: 25, to: 34 });
  expect(mensaje.tema).toBe('El afán por el mañana');
  expect(mensaje.secciones.map((s: { titulo: string }) => s.titulo)).toEqual([
    'Introducción: la necesidad',
    'Orar en vez de afanarse',
    'Un Padre que sabe lo que necesitamos',
    'Pensar en lo verdadero',
    'Conclusión',
  ]);
  // Cada parte empieza con la frase que la resume, para editarla
  expect(mensaje.secciones[1].texto).toBe('Pablo no niega el afán: lo convierte en oración con gratitud.');
  // El borrador del tema se borra al crear el mensaje
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('taller-ia') ?? '{}').tema)).toBeUndefined();

  // En el bosquejo cada parte trae su pregunta guía y su pasaje de apoyo
  await paso(page, '3 Bosquejo').click();
  await expect(page.getByText('¿Por qué Pablo pone «con hacimiento de gracias» junto a la petición?')).toBeVisible();
  await expect(page.getByText('PASAJE DE APOYO').first()).toBeVisible();
  await expect(page.getByText('Filipenses 4:6-7', { exact: false }).first()).toBeVisible();

  // El acompañante sabe lo que quería tratar
  await page.getByRole('button', { name: 'Pregúntame' }).click();
  await expect(acompanante(page).getByText('Preguntas del Taller simuladas:')).toBeVisible();
  const preguntas = (await peticionesIA(request, situacion)).find((r) => JSON.stringify(r.messages[0].content).includes('Hazme de 3 a 5 preguntas'))!;
  expect(JSON.stringify(preguntas.messages[0].content)).toContain('Empecé por esto que quiero tratar');
});

test('preparar un mensaje: investiga, marca lo que sirve, da la dirección y la IA escribe el borrador que se cambia hablando', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Preparar'));
  await page.goto('/taller');
  await page.getByRole('button', { name: /Preparar un mensaje/ }).click();
  await expect(page).toHaveURL(/\/taller\/preparar$/);

  const investigar = page.getByRole('button', { name: 'Investigar esto' });
  await expect(investigar).toBeDisabled();
  await page.getByLabel('Lo que Dios te puso').fill('Los muchachos andan ansiosos por el futuro; me vino Pedro caminando sobre el agua.');
  await investigar.click();

  // Lo que encontró, por grupos, también en la web, para marcar con la estrella
  await expect(page.getByText('PREDICACIONES EN LA WEB')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('COMENTARIOS, DICCIONARIO Y TEOLOGÍAS')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Me sirve' }).first().click();
  await expect(page.getByText(/Marcaste 1 idea/)).toBeVisible();

  await page.getByRole('button', { name: 'Dar la dirección' }).click();
  await page.getByText('Célula de las 4 E').click();
  await page.getByLabel('Tu dirección para el mensaje').fill('Muy práctico para los jóvenes.');
  await page.getByRole('button', { name: 'Escribir el borrador' }).click();
  await page.getByRole('button', { name: 'Abrir el borrador para revisarlo' }).click({ timeout: 20_000 });

  // El borrador completo, con sus partes y dinámicas
  await expect(page).toHaveURL(/\/taller\/[^/]+\/borrador$/);
  await expect(page.getByText('BORRADOR DE LA IA')).toBeVisible();
  await expect(page.getByText('Mira a Jesús, no a las olas').locator('visible=true').first()).toBeVisible();
  await expect(page.getByText('Pregunta en ronda').locator('visible=true').first()).toBeVisible();

  // Se cambia hablándole a la IA y se acepta
  await page.getByPlaceholder(/Pide un cambio/).fill('Cambia la tercera parte con Isaías 43:2');
  await page.getByRole('button', { name: 'Pedir cambio' }).click();
  await page.getByRole('button', { name: 'Aceptar' }).first().click({ timeout: 20_000 });
  await expect(page.getByText(/Cuando pases por las aguas/).locator('visible=true').first()).toBeVisible();
});

test('un estudio profundo se convierte en sermón con las preguntas que hizo la persona', async ({ page, request }) => {
  await modoProfundo(page);
  await conSesion(page, await cuentaNueva(request, 'Estudiosa'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'Estudiar', exact: true }).click();
  const estudio = page.getByRole('dialog').filter({ hasText: 'ESTUDIO' });
  await expect(estudio.getByText('Estudio simulado del pasaje')).toBeVisible();

  // Pregunta algo al estudiar y lo lleva al Taller
  const pregunta = `¿Qué significa unigénito? ${marca()}`;
  await estudio.getByPlaceholder('Pregunta sobre Juan 3:16').fill(pregunta);
  await estudio.getByLabel('Enviar pregunta').click();
  await expect(estudio.getByText(`Respuesta simulada a «${pregunta}».`)).toBeVisible();
  await estudio.getByRole('button', { name: 'Convertir este estudio en un sermón' }).click();

  // «Preparar un mensaje» empieza un sermón desde el estudio, con su pregunta
  await expect(page).toHaveURL(/\/taller\/preparar$/);
  await expect(page.getByText('DESDE TU ESTUDIO PROFUNDO')).toBeVisible();
  await expect(page.getByText(pregunta).locator('visible=true').first()).toBeVisible();
  await expect(page.getByRole('radio', { name: /Sermón/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Investigar esto' }).click();

  // La IA recibe el estudio y la pregunta, y dice cómo usarla en el mensaje
  await expect(page.getByText('LO QUE PREGUNTASTE AL ESTUDIAR')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/palabras de todos los días/)).toBeVisible();
  const [investigacion] = (await peticionesIA(request, pregunta)).filter((r) => JSON.stringify(r.messages[0]).includes('<preguntas>'));
  expect(JSON.stringify(investigacion.messages[0])).toContain('Antes estudié Juan 3:16 a fondo');

  // El borrador también la tiene en cuenta
  await page.getByRole('button', { name: 'Dar la dirección' }).click();
  await page.getByRole('button', { name: 'Escribir el borrador' }).click();
  await expect(page.getByRole('button', { name: 'Abrir el borrador para revisarlo' })).toBeVisible({ timeout: 20_000 });
  const pedidos = await peticionesIA(request, pregunta);
  expect(pedidos.some((r) => JSON.stringify(r.messages).includes('Preguntas que hice al estudiar Juan 3:16'))).toBe(true);
});

// Videos de YouTube como fuente (Mike, 2026-11-07): la IA no puede verlos, así que usa su transcripción, que la app
// saca sola (Gemini, simulado) o que la persona pega desde YouTube.
test('preparar un mensaje con videos de YouTube: saca la transcripción o se pega, y la IA la usa como fuente', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Con videos'));
  await page.goto('/taller/preparar');
  const tema = `Pedro y el viento ${marca()}`;
  await expect(page.getByText(/Te inspiró una predicación de YouTube/)).toBeVisible();
  await page.getByLabel('Lo que Dios te puso').fill(`${tema}. Me ayudaron https://youtu.be/abcdefghijk y https://www.youtube.com/watch?v=zyxwvutsrqp.`);

  // Cada video con su título; sin transcripción, la app avisa que la IA no puede verlo
  await expect(page.getByText('LOS VIDEOS QUE COMPARTISTE')).toBeVisible();
  await expect(page.getByText('Cuando el viento sopla')).toHaveCount(2);
  await expect(page.getByText('La IA no puede ver videos: necesita lo que se dice en él.')).toHaveCount(2);

  // El primero, sacado por la app
  await page.getByRole('button', { name: 'Sacar la transcripción' }).first().click();
  await expect(page.getByText(/La IA lo usará como fuente · \d+ palabras/)).toHaveCount(1, { timeout: 20_000 });

  // El segundo, pegado desde YouTube (con sus marcas de tiempo)
  const pegada = Array.from({ length: 8 }, (_, i) => `${i}:0${i}\nJesús camina sobre el agua y nos llama a mirarle a Él, frase ${i}.`).join('\n');
  const caja = page.getByLabel('Transcripción del video');
  await expect(caja).toHaveCount(1);
  await caja.fill(pegada);
  await page.getByRole('button', { name: 'Usar esta transcripción' }).click();
  await expect(page.getByText(/La IA lo usará como fuente · \d+ palabras/)).toHaveCount(2);

  // Se puede cambiar o quitar
  await page.getByRole('button', { name: 'Cambiar la transcripción' }).last().click();
  await expect(page.getByLabel('Transcripción del video')).toHaveValue(pegada);
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('button', { name: 'Investigar esto' }).click();
  await expect(page.getByText('PREDICACIONES EN LA WEB')).toBeVisible({ timeout: 20_000 });

  // La IA recibe las dos transcripciones como documentos para citarlas, sin las marcas de tiempo
  const [primera] = await peticionesIA(request, tema);
  const enviado = JSON.stringify(primera.messages[0]);
  expect(enviado).toContain('Transcripción del video «Cuando el viento sopla» (Iglesia de prueba)');
  expect(enviado).toContain('se hundió cuando dejó de mirar a Jesús');
  expect(enviado).toContain('Jesús camina sobre el agua y nos llama a mirarle a Él, frase 0. Jesús camina');
  expect(enviado).not.toContain('1:01');

  // Y lo pegado sigue ahí al volver
  await page.getByRole('tab', { name: /Orar/ }).click();
  await expect(page.getByText(/La IA lo usará como fuente · \d+ palabras/)).toHaveCount(2);
});
