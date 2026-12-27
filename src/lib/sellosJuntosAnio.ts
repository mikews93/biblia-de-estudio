// Los sellos de leer «La Biblia en un año» acompañados (Mike, 2026-12-27: «si la gente va invitando a otros a leer o
// con su grupo, a ellos también se les recompense»). Reglas y regalos en src/lib/juntosAnio.ts y
// src/lib/premiosBibliaAnio.ts. Los ids no empiezan con «anio-»: el aro de la foto cuenta solo los 12 del camino.
//
// - «invitado-anio»: una huella por cada persona que invitaste y ya lleva una semana del plan (lo dice el servidor,
//   acción compania). El dramatizado de regalo lo cuenta el servidor por su cuenta (uno por invitado que lee, hasta 3).
// - «juntos-anio»: una huella por cada día en que leyó todo tu grupo del plan (de dos personas en adelante).
import { INVITADOS_CON_REGALO } from './juntosAnio';
import { definirSellos, huellasDe, type Sello } from './sellos';

export const FAMILIA_JUNTOS_ANIO = 'biblia-anio-juntos';

const v = (ref: string, book: string, chapter: number, verse: number, texto: string) => ({ ref, book, chapter, verse, texto });
const ir = { label: 'Leer acompañado', href: '/planes/biblia-anio' };

const sello = (s: Omit<Sello, 'familia' | 'ir' | 'publico'>): Sello => ({ ...s, familia: FAMILIA_JUNTOS_ANIO, ir, publico: 'todos' });

export const SELLOS_JUNTOS_ANIO: Sello[] = [
  sello({
    id: 'invito-anio-1',
    titulo: 'Ven y ve',
    como: 'Invita a alguien a La Biblia en un año y que lleve una semana.',
    logro: 'Alguien empezó La Biblia en un año con tu invitación y ya lleva una semana.',
    tipo: 'invitado-anio',
    meta: 1,
    dibujo: 'amigos',
    versiculo: v('Juan 1:46', 'jhn', 1, 46, 'Y le dijo Natanael: ¿De Nazaret puede haber algo de bueno? Dícele Felipe: Ven y ve.'),
  }),
  sello({
    id: 'invito-anio-3',
    titulo: 'Los que traen a otros',
    como: `Que ${INVITADOS_CON_REGALO} personas que invitaste lleven una semana de La Biblia en un año.`,
    logro: `${INVITADOS_CON_REGALO} personas leen La Biblia en un año porque las invitaste.`,
    tipo: 'invitado-anio',
    meta: INVITADOS_CON_REGALO,
    dibujo: 'pies',
    versiculo: v('Romanos 10:15', 'rom', 10, 15, '¡Cuán hermosos son los pies de los que anuncian el evangelio de la paz, de los que anuncian el evangelio de los bienes!'),
  }),
  sello({
    id: 'invito-anio-7',
    titulo: 'Como semilla',
    como: 'Que 7 personas que invitaste lleven una semana de La Biblia en un año.',
    logro: 'Siete personas leen La Biblia en un año porque las invitaste.',
    tipo: 'invitado-anio',
    meta: 7,
    dibujo: 'semilla',
    versiculo: v('Isaías 55:11', 'isa', 55, 11, 'Así será mi palabra que sale de mi boca: no volverá á mí vacía, antes hará lo que yo quiero.'),
  }),
  sello({
    id: 'juntos-anio-7',
    titulo: 'Hierro con hierro',
    como: 'Lean todos los de tu grupo del plan el mismo día, 7 días.',
    logro: 'Siete días en que todo tu grupo leyó La Biblia en un año.',
    tipo: 'juntos-anio',
    meta: 7,
    dibujo: 'dos',
    versiculo: v('Proverbios 27:17', 'pro', 27, 17, 'Hierro con hierro se aguza; y el hombre aguza el rostro de su amigo.'),
  }),
  sello({
    id: 'juntos-anio-30',
    titulo: 'Cordón de tres dobleces',
    como: 'Lean todos los de tu grupo del plan el mismo día, 30 días.',
    logro: 'Treinta días en que todo tu grupo leyó La Biblia en un año.',
    tipo: 'juntos-anio',
    meta: 30,
    dibujo: 'cordon',
    versiculo: v('Eclesiastés 4:12', 'ecc', 4, 12, 'Y si alguno prevaleciere contra el uno, dos estarán contra él; y cordón de tres dobleces no presto se rompe.'),
  }),
];

/** Lo que regala cada uno (se cuenta bajo el sello y en la tarjeta de compañía). */
export const REGALO_JUNTOS: Record<string, string> = {
  'invito-anio-1': `Un dramatizado extra, y otro por cada persona que invites y lea (hasta ${INVITADOS_CON_REGALO})`,
  'invito-anio-3': `Tu dramatizado extra número ${INVITADOS_CON_REGALO} por invitar`,
  'juntos-anio-30': 'Un dramatizado extra',
};

definirSellos(SELLOS_JUNTOS_ANIO, [
  { id: FAMILIA_JUNTOS_ANIO, titulo: 'La Biblia en un año, acompañados', subtitulo: 'Por invitar a otros y leer en grupo' },
]);

/** Deja una huella por cada invitado que ya lee. */
export const huellasInvitados = (ids: string[]) => huellasDe('invitado-anio', ids);

/** Deja la huella de un día en que todo el grupo leyó (de dos en adelante, con lectura ese día). */
export function huellaJuntos(grupo: { id: string; miembros: number; leyeronHoy: number; activa: boolean }, fecha: string) {
  if (!grupo.activa || grupo.miembros < 2 || grupo.leyeronHoy < grupo.miembros) return Promise.resolve();
  return huellasDe('juntos-anio', [`${grupo.id}.${fecha}`]);
}
