// Idioma en que responde la IA: el de la app de quien pregunta (src/lib/i18n.ts), que llega en la cabecera X-Idioma.
// Sin cabecera (versiones viejas de la app) o con un idioma que la app no tiene, español, como siempre.
// Las herramientas del capítulo y el pódcast se preparan una vez para todos y siguen en español.

export type IdiomaIa = 'es' | 'en' | 'pt';

const NOMBRES: Record<Exclude<IdiomaIa, 'es'>, string> = { en: 'inglés', pt: 'portugués' };

export function idiomaDe(request: Request): IdiomaIa {
  const v = request.headers.get('x-idioma')?.trim().toLowerCase();
  return v === 'en' || v === 'pt' ? v : 'es';
}

/** Con esto en el system la respuesta va en otro idioma (y no pasa por la revisión en español). */
export const EN_OTRO_IDIOMA = 'Idioma: la persona usa la app en';

/** Lo que se añade al system para responder en otro idioma; vacío en español. */
export function idiomaSystem(idioma: IdiomaIa): string {
  if (idioma === 'es') return '';
  const nombre = NOMBRES[idioma];
  return `

${EN_OTRO_IDIOMA} ${nombre}. Escribe toda tu respuesta en ${nombre} natural, también los títulos «## », las preguntas y las citas de comentarios; las reglas de esta guía que dicen «en español» valen para el ${nombre}. Si la persona te escribe en otro idioma, respóndele en el suyo.
- Lo que la app lee tal cual se queda como se pide, en español: las marcas ⟪Libro c:v⟫ con el nombre del libro en español («⟪Juan 3:16⟫»), las marcas ⟦n⟧ y las etiquetas fijas del formato (por ejemplo «## En corto», «## Día 1», «Pasaje:», «Del domingo:», «Tema:», «Complemento:»).
- Las referencias que escribas en el texto van con el nombre del libro en ${nombre} («John 3:16» / «João 3:16»).
- No copies entre comillas palabras de una Biblia en español: di la idea con tus palabras o cita la versión que la persona lee si está en ${nombre}.`;
}

/** Las claves de lo que se guarda para todos llevan el idioma si no es español (no se mezclan respuestas). */
export const conIdioma = (clave: string, idioma: IdiomaIa) => (idioma === 'es' ? clave : `${clave}:${idioma}`);
