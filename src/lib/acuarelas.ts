// Acuarelas de plantas, animales, objetos, monedas y el templo (pipeline/acuarelas, Mike 2026-12-27): como los retratos
// de los personajes, pintadas a partir de una imagen libre (con su crédito) o desde lo que dice el texto. La IA de los
// estudios las enseña como una cita con la marca ⦅imagen:<id>⦆ (src/lib/patrones.ts, components/ImagenCita.tsx).
// También las de los personajes: ⦅imagen:retrato.<id de la ficha>⦆.
import { Platform } from 'react-native';

import { load } from './data';
import { retratoUrl } from '@/components/Retrato';

const BASE = process.env.EXPO_PUBLIC_DATA_URL?.replace(/\/data\/?$/, '') ?? (Platform.OS === 'web' ? '' : 'https://zarzabiblia.com');

/** [nombre, descripción, tipo, crédito de la imagen de partida o null, licencia o null, adónde lleva al tocarla o null,
 * nota al pie o null] */
type Fila = [string, string, 'flora' | 'fauna' | 'realia' | 'lugar', string | null, string | null, string | null, (string | null)?];

export type Acuarela = {
  id: string;
  nombre: string;
  descripcion: string;
  url: string;
  /** Ancho / alto: las acuarelas son 4:3 y los retratos, cuadrados. */
  proporcion: number;
  /** De quién es la imagen de partida y su licencia; sin ella, se pintó desde el texto. */
  credito: string | null;
  licencia: string | null;
  /** Adónde lleva al tocarla: la página del objeto o la ficha del personaje. */
  href: string | null;
  retrato?: boolean;
  /** Nota al pie cuando el texto admite más de una lectura (Mike 2026-12-27): qué se pintó y qué otra lectura hay. */
  nota?: string | null;
  /** Un lugar: pintado desde una foto de hoy, como pudo verse entonces. */
  lugar?: boolean;
};

const indice = () => load<Record<string, Fila>>('acuarelas/indice.json', true).catch(() => ({}) as Record<string, Fila>);

export const acuarelaUrl = (id: string) => `${BASE}/acuarelas/${id}.webp`;

/** Los datos de una acuarela (o del retrato de un personaje), o null si no existe. */
export async function getAcuarela(id: string): Promise<Acuarela | null> {
  if (id.startsWith('retrato.')) {
    const ficha = id.slice('retrato.'.length);
    const f = await load<{ nombre?: string; retrato?: boolean }>(`fichas/f/${ficha}.json`, true).catch(() => null);
    if (!f?.nombre || !f.retrato) return null;
    return {
      id, nombre: f.nombre, descripcion: '', url: retratoUrl(ficha), proporcion: 1, credito: null, licencia: null,
      href: `/ficha/${ficha}`, retrato: true,
    };
  }
  const fila = (await indice())[id];
  if (!fila) return null;
  const [nombre, descripcion, tipo, credito, licencia, href, nota] = fila;
  return { id, nombre, descripcion, url: acuarelaUrl(id), proporcion: 4 / 3, credito, licencia, href, nota: nota ?? null, lugar: tipo === 'lugar' };
}

/** El crédito que se enseña bajo la acuarela. */
export function creditoAcuarela(a: Acuarela): string {
  if (a.retrato) return 'Retrato en acuarela de Zarza, según lo que dice la Biblia y su época';
  if (!a.credito) return 'Acuarela de Zarza, pintada desde lo que dice el texto';
  if (a.lugar) return `Acuarela de Zarza: el lugar como pudo verse entonces, a partir de una foto de ${a.credito}${a.licencia ? ` (${a.licencia})` : ''}`;
  return `Acuarela de Zarza a partir de una imagen de ${a.credito}${a.licencia ? ` (${a.licencia})` : ''}`;
}
