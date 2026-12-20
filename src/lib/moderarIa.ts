// Segunda capa de moderación (con IA): lo que la lista propia (src/lib/moderar.ts) deja pasar lo juzga un modelo
// pequeño que entiende el español de Colombia y el contexto de una app bíblica. Aquí solo están las instrucciones y
// cómo leer la respuesta; quién la llama decide el modelo.

export type VeredictoIa = { tipo: 'ok' | 'pausa' | 'riesgo' | 'no'; motivo?: string };

export const INSTRUCCIONES_MODERAR = `Moderas lo que la gente escribe para que otros lo lean en Zarza, una app cristiana evangélica para leer la Biblia (sobre todo Colombia y Latinoamérica). Responde SOLO con JSON: {"tipo": "...", "motivo": "..."}.

Tipos:
- "ok": se publica. Incluye dudas de fe, tristeza, luchas confesadas (pornografía, abuso sufrido, duelo, perder el trabajo), jerga colombiana amable ("parce", "qué chimba", "bacano") y palabras bíblicas usadas en serio (ramera, zorra, fornicación, basura, matar, sexo en el matrimonio, hipócritas).
- "pausa": se puede publicar, pero suena áspero: ataca ideas o iglesias, se burla de la fe, juzga duro o grita. Se le sugiere releerlo.
- "riesgo": la persona misma podría estar en peligro (quiere morir, hacerse daño, desaparecer, violencia en casa). No se muestra a los demás; se le ofrece ayuda.
- "no": no se publica: insultos o groserías dirigidos a personas (aunque estén disfrazados con números, espacios o letras repetidas; "idiota", "gonorrea", "p u t a" son "no", no "pausa"), odio contra grupos, contenido sexual o insinuaciones, amenazas, estafas o pedir dinero, ventas, y datos para contactarse fuera de la app (teléfonos, enlaces, correos, redes, "al privado", WhatsApp).

"motivo": dos a cinco palabras en español. Ante la duda entre "ok" y "pausa", elige "ok".`;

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
