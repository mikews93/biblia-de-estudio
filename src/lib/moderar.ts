// Moderación de lo que la gente escribe para otros (muros, comentarios, publicaciones, charlas). Primera capa, gratis y
// sin red: palabras que nunca van, datos de contacto y señales de riesgo. Lo corre el servidor antes de guardar y la app
// antes de enviar (para avisar sin esperar). Las listas se ajustan con lo que vayamos viendo en /cuidar.
//
// - 'no': no se publica; se le dice a quien escribe por qué, para que lo cambie.
// - 'riesgo': se guarda solo para quien lo escribió y se le ofrecen líneas de ayuda (nunca se expone a los demás).
// - 'pausa': se ofrece releer (Santiago 1:19) y puede publicarlo igual.
// - 'ok'.

import { suenaAspero } from './cercaTexto';
import { PALABRAS_RIESGO } from './temas';

export type Moderacion =
  | { tipo: 'ok' }
  | { tipo: 'pausa' }
  | { tipo: 'riesgo' }
  | { tipo: 'no'; motivo: 'groseria' | 'contacto' | 'ia'; mensaje: string };

/** Minúsculas, sin tildes y con los disfraces más comunes deshechos (pvt4, h1jo, puuuta). */
export function aplanar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[0134578@$]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's' })[c] ?? c)
    .replace(/([a-z])\1{2,}/g, '$1');
}

// Comienzos de palabra que nunca van (groserías, sexual, insultos de odio). Biblia y vida de iglesia usan palabras
// como «ramera», «pornografía» (quien pide oración por ella), «zorra» (Lucas 13:32), «cabrón», «gonorrea» (Levítico 15) o «sexo» en serio: por eso no están. «Coño» tampoco: sin tilde es
// el comienzo de «conocer».
const GROSERIAS = [
  'puta', 'puto', 'putas', 'putos', 'hijueput', 'hijoeput', 'hijo de put', 'hpta', 'malparid', 'mierda',
  'verga', 'pendej', 'cono de tu', 'culero', 'culiao', 'culiad', 'marica', 'maricon',
  'chupamel', 'mamaguev', 'mamahuev', 'pajer', 'follar', 'follando', 'xxx', 'nudes', 'sexting', 'pvta', 'pvto',
  'perra', 'chinga', 'carechimba', 'careverga', 'sudaca', 'negro de mierda', 'indio de mierda',
];
// Sin tildes ni disfraz para compararlas con el texto aplanado.
const GROSERIAS_PLANAS = GROSERIAS.map((g) => g.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATRON_GROSERIAS = new RegExp(`(^|[^a-z])(${GROSERIAS_PLANAS.map(escapar).join('|')})`);
// «hp» suelto (no dentro de otra palabra).
const HP = /(^|[^a-z])h\.?\s?p(?![a-z])/;

/** Enlaces, correos, teléfonos y usuarios de otras redes: así empiezan las estafas y los contactos que no queremos. */
export function tieneContacto(texto: string) {
  const t = texto.toLowerCase();
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ly|io|xyz)\b/.test(t)) return true;
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(t)) return true;
  if (/(^|\s)@[a-z0-9_.]{3,}/.test(t)) return true;
  // Teléfonos: grupos de 3 o más dígitos (300 123 4567, (604) 444-5555, +57 3001234567) que suman de 7 a 12. Así no
  // cuentan versículos (3:16), listas de capítulos (3 16 17), cifras con miles (1.100.000) ni números largos.
  const sinCitas = t.replace(/\d+:\d+(-\d+)?/g, '').replace(/\b\d{1,3}(?:[.,]\d{3})+\b/g, '');
  for (const m of sinCitas.matchAll(/(?<![\d])(\+\d{1,3}[\s.-]?)?\(?\d{3,}\)?(?:[\s.-]?\(?\d{3,}\)?)*(?![\d])/g)) {
    const n = m[0].replace(/\D/g, '').length;
    if (n >= 7 && n <= 12) return true;
  }
  return /whats?app|wasap|telegram|escr[ií]beme al|al privado|por interno|mi (n[uú]mero|cel|celular|insta|ig)\b/.test(t);
}

export function tieneGroseria(texto: string) {
  const t = aplanar(texto);
  return PATRON_GROSERIAS.test(t) || HP.test(t);
}

/** La primera capa de moderación. `contacto: false` la salta (por ejemplo, entre amigos que ya se conocen). */
export function moderar(texto: string, { contacto = true }: { contacto?: boolean } = {}): Moderacion {
  if (tieneGroseria(texto)) {
    return { tipo: 'no', motivo: 'groseria', mensaje: 'Hay palabras que aquí no van. ¿Lo dices de otra manera?' };
  }
  if (contacto && tieneContacto(texto)) {
    return {
      tipo: 'no',
      motivo: 'contacto',
      mensaje: 'Para cuidar a todos, aquí no van enlaces, teléfonos, correos ni usuarios de otras redes.',
    };
  }
  const plano = aplanar(texto);
  if (PALABRAS_RIESGO.some((p) => new RegExp(`(^|[^a-z])${escapar(p)}`).test(plano))) return { tipo: 'riesgo' };
  if (suenaAspero(texto)) return { tipo: 'pausa' };
  return { tipo: 'ok' };
}
