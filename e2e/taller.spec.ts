// El Taller: una hoja libre para escribir reflexiones, encuentros y sermones, con puntos, versículos y notas,
// la IA al lado (Pregunta, Insertar) y el bosquejo, presentar y el documento armados desde lo escrito.
// Lo preparado se guarda en el dispositivo.

import type { Page } from '@playwright/test';

import { conSesion, cuentaNueva, expect, modoProfundo, peticionesIA, test } from './support/fixtures';

const marca = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** Espera a que el Taller se haya guardado en el dispositivo con `texto` dentro. */
const guardado = (page: Page, texto: string) =>
  expect.poll(() => page.evaluate(() => localStorage.getItem('taller') ?? '')).toContain(texto);

/** El panel Pregunta: en el teléfono se abre con el botón de la barra; en el computador está a la derecha. */
async function abrirPregunta(page: Page) {
  const boton = page.getByTestId('hoja-pregunta');
  if (await boton.isVisible()) await boton.click();
  return page.getByPlaceholder('Pregunta sobre el pasaje o tu mensaje').filter({ visible: true });
}

test('una hoja en blanco: se escribe libre con puntos, versículo y nota, se conserva y el bosquejo sale de los puntos', async ({ page }) => {
  const m = marca();
  await page.goto('/taller');
  await expect(page.getByText('EMPEZAR', { exact: true })).toBeVisible();
  // Tocar «En blanco» abre la hoja al instante, sin pedir nada antes
  await page.getByTestId('empezar-blanco').click();
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);
  await page.getByLabel('Título del mensaje').fill(`El Padre que corre ${m}`);
  await page.getByLabel('Texto', { exact: true }).first().fill(`Todos hemos querido volver a casa ${m}.`);

  // El pasaje se elige tocando la línea de arriba
  await page.getByText(/ELEGIR PASAJE/).click();
  const buscar = page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea');
  await buscar.fill('lc 15:20');
  await buscar.press('Enter');
  await expect(page.getByText(/LUCAS 15:20/i).filter({ visible: true }).first()).toBeVisible();

  // Punto y nota desde la barra
  await page.getByTestId('hoja-punto').click();
  await page.getByLabel('Punto 1').fill(`Nos alejamos ${m}`);
  await page.getByTestId('hoja-nota').click();
  await page.getByLabel('Nota para ti').fill(`Nota solo mía ${m}`);
  // Versículo: trae el texto con su cita
  await page.getByTestId('hoja-versiculo').click();
  const verso = page.getByLabel('Pasaje: escribe una cita, unas palabras o una idea').filter({ visible: true });
  await verso.fill('Romanos 5:8');
  await verso.press('Enter');
  await expect(page.locator('textarea[aria-label="Versículo"], input[aria-label="Versículo"]').filter({ visible: true }).last()).toHaveValue(/Dios encarece su caridad/);
  await page.getByTestId('hoja-punto').click();
  await page.getByLabel('Punto 2').fill(`El Padre corre ${m}`);
  await guardado(page, `El Padre corre ${m}`);

  // Al volver a abrir, la hoja sigue igual
  await page.reload();
  await expect(page.getByLabel('Título del mensaje')).toHaveValue(`El Padre que corre ${m}`);
  await expect(page.getByLabel('Punto 2')).toHaveValue(`El Padre corre ${m}`);
  await expect(page.getByLabel('Nota para ti')).toHaveValue(`Nota solo mía ${m}`);
  // Por dentro, los puntos se vuelven las partes de siempre (para presentar, el documento y el evento)
  const [guardadoMensaje] = JSON.parse(await page.evaluate(() => localStorage.getItem('taller') ?? '[]'));
  expect(guardadoMensaje.secciones.map((s: { titulo: string }) => s.titulo)).toEqual(['Introducción', `Nos alejamos ${m}`, `El Padre corre ${m}`]);
  expect(guardadoMensaje.secciones[1].texto).toContain(`[Nota solo mía ${m}]`);

  // El bosquejo sale de los puntos
  await page.getByTestId('abrir-bosquejo').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/bosquejo$/);
  await expect(page.getByText(`Nos alejamos ${m}`).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText(`El Padre corre ${m}`).filter({ visible: true }).first()).toBeVisible();

  // Presentar: una parte a la vez
  await page.getByText('Presentar', { exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/presentar$/);
  await page.getByText('Siguiente', { exact: true }).filter({ visible: true }).click();
  await expect(page.getByText(/1 DE 3/).filter({ visible: true })).toBeVisible();
  await page.goBack();

  // Darlo por terminado: queda como predicado y abre el documento, sin la nota
  await page.getByTestId('terminar').click();
  await expect(page).toHaveURL(/\/documento/);
  const doc = page.getByLabel(`Documento: El Padre que corre ${m}`).filter({ visible: true });
  await expect(doc.getByText(`Todos hemos querido volver a casa ${m}.`)).toBeVisible();
  await expect(doc.getByText(`Nota solo mía ${m}`)).toHaveCount(0);

  // En el Taller aparece entre los predicados
  await page.goto('/taller');
  await page.getByRole('radio', { name: 'Predicados' }).click();
  await expect(page.getByLabel(`Predicado: El Padre que corre ${m}`)).toBeVisible();
  await page.getByRole('radio', { name: 'Borradores' }).click();
  await expect(page.getByLabel(`Predicado: El Padre que corre ${m}`)).toHaveCount(0);
});

test('un mensaje del Taller de antes se abre convertido en hoja, con sus partes como puntos', async ({ page }) => {
  const m = marca();
  const now = new Date().toISOString();
  await page.addInitScript((value) => {
    if (!window.localStorage.getItem('taller')) window.localStorage.setItem('taller', value);
  }, JSON.stringify([
    {
      id: `viejo${m}`,
      tipo: 'sermon',
      plantilla: 'expositivo',
      pasaje: { book: 'luk', chapter: 15, from: 11, to: 32 },
      titulo: `Mensaje de antes ${m}`,
      observacion: `Lo que observé ${m}`,
      tema: '',
      complemento: '',
      necesidad: '',
      gracia: '',
      secciones: [
        { id: 's1', titulo: 'Introducción: la necesidad', ayuda: '', texto: `Empiezo así ${m}`, minutos: 5 },
        { id: 's2', titulo: `Se fue lejos ${m}`, ayuda: '', texto: 'Pidió la herencia.', claves: '', minutos: 10 },
      ],
      revision: [],
      seguimiento: '',
      minutos: 30,
      creado: now,
      actualizado: now,
    },
  ]));
  await page.goto(`/taller/viejo${m}`);
  await expect(page.getByLabel('Título del mensaje')).toHaveValue(`Mensaje de antes ${m}`);
  await expect(page.getByLabel('Punto 1')).toHaveValue(`Se fue lejos ${m}`);
  await expect(page.getByLabel('Nota para ti')).toHaveValue(`Lo que observé ${m}`);
  await expect(page.getByLabel('Texto', { exact: true }).first()).toHaveValue(`Empiezo así ${m}`);
});

test('el lector lleva un versículo a una hoja, se le pregunta a la IA y la respuesta se inserta en la hoja', async ({ page, request }) => {
  const m = marca();
  await conSesion(page, await cuentaNueva(request, 'Predicador'));
  await page.goto('/juan/3/16?abrir=1');
  await page.getByRole('button', { name: 'A una hoja', exact: true }).click();
  await expect(page).toHaveURL(/\/taller\?libro=jhn&capitulo=3&versiculo=16/);
  await expect(page.getByText('Llevar a una hoja')).toBeVisible();
  await page.getByTestId('llevar-nueva').click();
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);
  // La hoja nace con el versículo y su cita
  await expect(page.locator('textarea[aria-label="Versículo"], input[aria-label="Versículo"]').first()).toHaveValue(/de tal manera amó Dios al mundo/);
  await page.getByLabel('Título del mensaje').fill(`Amor que da ${m}`);

  // Pregunta: la IA contesta con fuentes, sin salir de la hoja
  const caja = await abrirPregunta(page);
  const pregunta = `¿Qué significa unigénito? ${m}`;
  await caja.fill(pregunta);
  await caja.press('Enter');
  await expect(page.getByText(/Respuesta simulada de la hoja/).filter({ visible: true })).toBeVisible();
  const [pedido] = await peticionesIA(request, pregunta);
  expect(JSON.stringify(pedido.system)).toContain('hoja libre del Taller');
  expect(JSON.stringify(pedido.messages[0].content)).toContain('Juan 3:16');

  // Insertar en la hoja: lo dicho queda como texto, la pregunta como pregunta para el grupo y la fuente al final
  await page.getByTestId('hoja-insertar').filter({ visible: true }).first().click();
  if (await page.getByLabel('Cerrar').last().isVisible()) await page.getByLabel('Cerrar').last().click();
  await guardado(page, 'el padre corre hacia el hijo antes de que');
  await guardado(page, '¿Qué te dice que el padre corra?');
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
  await page.getByTestId('empezar-encuentro').click();
  await expect(page).toHaveURL(/\/taller\/[a-z0-9]+$/);
  await page.getByLabel('Título del mensaje').fill(`Encuentro ${m}`);
  // Trae puntos ya armados para un encuentro, con preguntas para el grupo
  await expect(page.getByLabel('Punto 1')).toHaveValue('Conectar');
  await page.getByLabel('Pregunta para el grupo').first().fill(`¿Qué recuerdas de la semana? ${m}`);
  await page.getByLabel('Pregunta para el grupo').first().click();
  await page.getByTestId('hoja-nota').click();
  await page.getByLabel('Nota para ti').fill(`Nota secreta del líder ${m}`);

  // Traer → Dinámica del catálogo
  await page.getByTestId('hoja-traer').click();
  await page.getByText('Dinámica', { exact: true }).click();
  const picker = page.getByRole('dialog').filter({ hasText: 'Elegir dinámica' });
  await picker
    .locator('div')
    .filter({ has: page.getByText('La palabra original', { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Usar esta' }) })
    .last()
    .getByRole('button', { name: 'Usar esta' })
    .click();
  await expect(page.getByText('La palabra original', { exact: true }).first()).toBeVisible();
  await guardado(page, 'palabra-original');

  // La hoja para el grupo lleva la dinámica y la pregunta, no las notas del líder
  await page.getByTestId('abrir-bosquejo').filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/bosquejo$/);
  const visible = (t: string) => page.getByText(t).filter({ visible: true });
  await expect(visible('Dinámica: La palabra original').first()).toBeVisible();
  await expect(visible(`¿Qué recuerdas de la semana? ${m}`).first()).toBeVisible();
  await expect(visible(`Nota secreta del líder ${m}`)).toHaveCount(0);
  await page.getByRole('radio', { name: grupo }).click();
  await page.getByRole('button', { name: 'Enviar a mi grupo' }).click();
  await expect(page.getByText('Enviado. El grupo lo verá en la pestaña «Reunión».')).toBeVisible();

  await page.goto(`/grupos/${grupoId}`);
  await page.getByRole('tab', { name: 'Reunión' }).click();
  await expect(page.getByText(`Encuentro ${m}`)).toBeVisible();
  await expect(page.getByText(`¿Qué recuerdas de la semana? ${m}`)).toBeVisible();
  await expect(page.getByText(`Nota secreta del líder ${m}`)).toHaveCount(0);
});


test('el catálogo de dinámicas se filtra por momento y muestra los pasos', async ({ page }) => {
  await page.goto('/taller');
  await page.getByText('Dinámicas para grupos', { exact: true }).click();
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

test('desde un tema: la IA busca pasajes y fuentes, arma la maqueta y el mensaje queda listo para escribir', async ({ page, request }) => {
  const m = marca();
  await conSesion(page, await cuentaNueva(request, 'Temática'));
  await page.goto('/taller');
  await page.getByText('Desde un tema', { exact: true }).click();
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

  // La hoja trae los puntos de la maqueta, y Pregunta sabe lo que quería tratar
  await expect(page.getByLabel('Punto 1')).toHaveValue('Orar en vez de afanarse');
  const caja = await abrirPregunta(page);
  await caja.fill(`¿Cómo lo aplico? ${situacion}`);
  await caja.press('Enter');
  await expect(page.getByText(/Respuesta simulada de la hoja/).filter({ visible: true })).toBeVisible();
  const pregunta = (await peticionesIA(request, situacion)).find((r) => JSON.stringify(r.messages[0].content).includes('Mi pregunta mientras escribo'))!;
  expect(JSON.stringify(pregunta.messages[0].content)).toContain('Empecé por esto que quiero tratar');
});

test('preparar un mensaje: investiga, marca lo que sirve, da la dirección y la IA escribe el borrador que se cambia hablando', async ({ page, request }) => {
  await conSesion(page, await cuentaNueva(request, 'Preparar'));
  await page.goto('/taller');
  await page.getByTestId('empezar-ia').click();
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
