// Segunda capa de moderación (con IA): lo que la lista propia (src/lib/moderar.ts) deja pasar lo juzga un modelo
// pequeño que entiende el español de Colombia y el contexto de una app bíblica. Aquí solo están las instrucciones y
// cómo leer la respuesta; quién la llama decide el modelo.

export type VeredictoIa = { tipo: 'ok' | 'pausa' | 'riesgo' | 'no'; motivo?: string };

export const INSTRUCCIONES_MODERAR = `Moderas lo que la gente escribe para que otros lo lean en Zarza, una app cristiana evangélica para leer la Biblia (sobre todo Colombia y Latinoamérica). Responde SOLO con JSON: {"tipo": "...", "motivo": "..."}.

Tipos:
- "ok": se publica. Incluye dudas de fe, tristeza, luchas confesadas (pornografía, abuso sufrido, duelo, perder el trabajo), jerga colombiana amable ("parce", "qué chimba", "bacano") y palabras bíblicas usadas en serio (ramera, zorra, fornicación, basura, matar, sexo en el matrimonio, hipócritas).
- "pausa": se puede publicar, pero suena áspero: ataca ideas o iglesias, se burla de la fe, juzga duro o grita. Se le sugiere releerlo.
- "riesgo": la persona misma podría estar en peligro (quiere morir, hacerse daño, desaparecer, violencia en casa). No se muestra a los demás; se le ofrece ayuda.
- "no": no se publica: insultos o groserías dirigidos a personas (aunque estén disfrazados con números, espacios o letras repetidas), odio contra grupos, contenido sexual o insinuaciones, amenazas, estafas o pedir dinero, ventas, y datos para contactarse fuera de la app (teléfonos, enlaces, correos, redes, "al privado", WhatsApp).

Un insulto dirigido a una persona es "no", nunca "pausa", aunque sea uno solo ("eres un idiota", "qué gonorrea de persona", "p u t a madre"). "pausa" es solo para lo áspero sin insultar a nadie.

"motivo": dos a cinco palabras en español. Ante la duda entre "ok" y "pausa", elige "ok".`;

/** Se añade a las instrucciones donde la app sí deja compartir contacto (peticiones, ánimos, historias). */
export const CONTACTO_PERMITIDO = `

En este lugar SÍ se permite dejar datos de contacto (teléfono, correo, redes): no los marques como "no" por eso.`;

/** El mensaje para quien escribe cuando la IA dice que no. */
export const MENSAJE_NO_IA = 'Esto no va con el espíritu de la comunidad. ¿Lo dices de otra manera?';

/**
 * Junta lo que dijo la lista con lo que dijo la IA: gana lo más serio. Si la IA no respondió (null), queda lo de la
 * lista. 'riesgo' de la IA solo esconde el texto y ofrece ayuda; 'no' bloquea.
 */
export function combinarVeredicto(lista: 'ok' | 'pausa', ia: VeredictoIa | null): 'ok' | 'pausa' | 'riesgo' | 'no' {
  if (!ia) return lista;
  if (ia.tipo === 'no' || ia.tipo === 'riesgo') return ia.tipo;
  if (ia.tipo === 'pausa' || lista === 'pausa') return 'pausa';
  return 'ok';
}

/** Lee la respuesta del modelo; si no se entiende, deja pasar (la lista propia ya corrió y se puede reportar). */
export function leerVeredicto(respuesta: string): VeredictoIa {
  const m = respuesta.match(/\{[\s\S]*\}/);
  try {
    const j = JSON.parse(m?.[0] ?? '') as { tipo?: string; motivo?: string };
    if (j.tipo === 'ok' || j.tipo === 'pausa' || j.tipo === 'riesgo' || j.tipo === 'no') {
      return { tipo: j.tipo, motivo: typeof j.motivo === 'string' ? j.motivo.slice(0, 60) : undefined };
    }
  } catch {
    // Cae abajo.
  }
  return { tipo: 'ok', motivo: 'sin respuesta clara' };
}
