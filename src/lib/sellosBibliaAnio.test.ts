import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));

import { CRONOLOGICO, CRONOLOGICO_POR_DIA } from './planCronologico';
import { selloPorId } from './sellos';
import { HITOS_HISTORIA, diasCompletos, hitoAlcanzado } from './sellosBibliaAnio';
import { diasDeReto } from './temporadas';

const nombre: Record<string, string> = { gen: 'Génesis', exo: 'Éxodo', deu: 'Deuteronomio', jdg: 'Jueces', isa: 'Isaías', mal: 'Malaquías', jhn: 'Juan', rev: 'Apocalipsis' };

describe('sellos de La Biblia en un año', () => {
  it('van en orden, el último es el plan completo y todos están en «Mis sellos»', () => {
    const dias = HITOS_HISTORIA.map((h) => h.dia);
    expect([...dias].sort((a, b) => a - b)).toEqual(dias);
    expect(dias.at(-1)).toBe(CRONOLOGICO_POR_DIA.length);
    for (const h of HITOS_HISTORIA) expect(selloPorId(h.sello.id)?.meta).toBe(h.dia);
  });

  it('cada etapa cae donde dice la historia', () => {
    const porDia = diasDeReto({ spec: CRONOLOGICO, porDia: CRONOLOGICO_POR_DIA });
    for (const h of HITOS_HISTORIA) {
      const [libro, cap] = CRONOLOGICO[porDia[h.dia - 1].at(-1)!];
      const [n, c] = h.lugar.split(' ');
      if (nombre[libro] === n && c && !c.includes('–')) expect(`${n} ${cap}`).toBe(h.lugar);
    }
  });

  it('un día cuenta solo con todos sus capítulos, en cualquier orden', () => {
    const dias = [[0, 1], [2], [3, 4]];
    expect(diasCompletos({ 0: 'a', 1: 'a', 3: 'b', 4: 'b' }, dias)).toEqual([0, 2]);
    expect(diasCompletos({ 0: 'a', 2: 'a' }, dias)).toEqual([1]);
    expect(hitoAlcanzado(18)?.sello.titulo).toBe('Como las estrellas');
    expect(hitoAlcanzado(19)).toBeNull();
  });
});
