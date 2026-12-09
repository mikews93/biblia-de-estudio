/**
 * Correcciones puntuales de la revisión de una traducción (comentarios y sermones).
 *
 * Antes la IA que revisa devolvía la traducción completa otra vez, aunque cambiara dos palabras: esa reescritura era
 * casi todo el gasto de los comentarios (Quilate, 2026-12-09: la revisión con Opus costaba unas 3 veces la
 * traducción, y el 80 % era texto de salida repetido). Ahora devuelve solo los fragmentos que cambian y aquí se
 * aplican sobre la traducción.
 */

export const FORMATO_CORRECCIONES = `Responde solo con las correcciones, sin comentarios, cada una así:
<<<
fragmento exacto de la traducción, copiado letra por letra y lo bastante largo para que aparezca una sola vez
===
el mismo fragmento ya corregido
>>>
Si un párrafo entero está mal (algo omitido o resumido), corrige el párrafo completo en una sola corrección. Si no hace falta ningún cambio, responde exactamente SIN CAMBIOS.`;

export type Correccion = { antes: string; despues: string };

/** Las correcciones de la respuesta de la IA, o null si no sigue el formato. */
export function leerCorrecciones(respuesta: string): Correccion[] | null {
  const texto = respuesta.trim();
  if (texto === 'SIN CAMBIOS') return [];
  const correcciones: Correccion[] = [];
  const re = /<<<\n([\s\S]*?)\n===\n([\s\S]*?)\n?>>>/g;
  for (const m of texto.matchAll(re)) correcciones.push({ antes: m[1], despues: m[2] });
  return correcciones.length ? correcciones : null;
}

/**
 * La traducción con las correcciones aplicadas. Una corrección cuyo fragmento no está exactamente una vez se salta:
 * es mejor quedarse con la traducción que cambiar el sitio equivocado.
 */
export function aplicarCorrecciones(traduccion: string, correcciones: Correccion[]): { texto: string; aplicadas: number } {
  let texto = traduccion;
  let aplicadas = 0;
  for (const { antes, despues } of correcciones) {
    if (!antes || antes === despues) continue;
    const i = texto.indexOf(antes);
    if (i < 0 || texto.indexOf(antes, i + 1) >= 0) continue;
    texto = texto.slice(0, i) + despues + texto.slice(i + antes.length);
    aplicadas++;
  }
  return { texto, aplicadas };
}
