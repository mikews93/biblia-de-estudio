// Ayuda en la pantalla cuando alguien que le pregunta a la IA parece estar en peligro (pedido de Mike, 2026-12-24).
//
// Nadie del equipo se entera ni contacta a la persona: si lo hiciéramos, sentiría que le miramos sus cosas. Solo ve, en
// su propia pantalla y arriba de la respuesta, la tarjeta «No estás solo» con la línea gratuita de su país.
//
// La tarjeta sale por dos caminos, porque la lista de palabras sola se queda corta (en la moderación detectó 1 de 6
// casos; con la IA, 6 de 6):
// - En el teléfono, antes de que llegue nada: si la pregunta tiene una palabra de riesgo (PALABRAS_RIESGO).
// - Desde la IA que responde: cuando nota el peligro aunque no se diga con esas palabras, empieza su respuesta con
//   MARCA_AYUDA (ver CRISIS_SYSTEM en api/estudiar.ts). askStudy la quita del texto y avisa con «ayuda».
// Sin React Native, para probarlo en vitest.

import { contiene } from './paraTi';
import { PALABRAS_RIESGO } from './temas';

/** La marca con la que la IA dice que la persona necesita ayuda. La app nunca la enseña. */
export const MARCA_AYUDA = '[[AYUDA]]';

/** Lo que llega de la IA, sin la marca, y si la traía. Mientras llega, un trozo de la marca al empezar tampoco se ve. */
export function quitarMarcaAyuda(texto: string): { texto: string; ayuda: boolean } {
  if (texto.includes(MARCA_AYUDA)) {
    return { texto: texto.split(MARCA_AYUDA).join('').replace(/^\s+/, ''), ayuda: true };
  }
  const inicio = texto.trimStart();
  if (inicio && MARCA_AYUDA.startsWith(inicio)) return { texto: '', ayuda: false };
  return { texto, ayuda: false };
}

/** La pregunta ya dice, con palabras de la lista, que la persona podría estar en peligro. */
export function pideAyuda(pregunta: string | null | undefined): boolean {
  return !!pregunta && contiene(pregunta, PALABRAS_RIESGO);
}
