import { describe, expect, it } from 'vitest';

import { AVISO_SEMBRAR, BANCO, ESCUCHAR, escucharDe, CADA_MEDIO, avisoSembrarHoy, DIAS_ZARZA, OBJETIVO_SEMANA, cuantasDeZarza, domingosAdviento, esDiaDeMedio, especialDe, fechasASembrar, pascua, semillaDelDia } from './zarzaOficial';

const LIBROS = new Set(
  'gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos jol amo oba jon mic nam hab zep hag zec mal mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev'.split(' '),
);

describe('publicaciones de Zarza', () => {
  it('calcula el Adviento y la Pascua', () => {
    expect(domingosAdviento(2026)).toEqual(['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20']);
    // Navidad en domingo: el cuarto domingo es el 18.
    expect(domingosAdviento(2022)).toEqual(['2022-11-27', '2022-12-04', '2022-12-11', '2022-12-18']);
    expect(pascua(2027)).toBe('2027-03-28');
    expect(pascua(2026)).toBe('2026-04-05');
  });

  it('usa la publicación especial en las fechas del año cristiano', () => {
    expect(especialDe('2026-12-06')?.etiqueta).toBe('Adviento · 2.º domingo');
    expect(especialDe('2026-12-25')?.etiqueta).toBe('¡Feliz Navidad!');
    expect(especialDe('2027-03-26')?.etiqueta).toBe('Viernes Santo');
    expect(especialDe('2027-05-16')?.etiqueta).toBe('Pentecostés');
    expect(especialDe('2026-12-04')).toBeNull();
    expect(esDiaDeMedio('2026-12-25')).toBe(false);
  });

  it('pregunta qué les parece Zarza unos días, sin pisar el Adviento ni dar paso a un video', () => {
    expect(ESCUCHAR.desde).toBe('2026-12-18');
    const dias = ['2026-12-18', '2026-12-19', '2026-12-22'];
    for (const f of dias) {
      const s = semillaDelDia(f);
      expect(s.tipo).toBe('pregunta');
      expect(s.etiqueta).toBe('Zarza quiere escucharte');
      expect(esDiaDeMedio(f)).toBe(false);
    }
    expect(semillaDelDia('2026-12-18').texto).toMatch(/gustando Zarza/);
    expect(semillaDelDia('2026-12-19').texto).toMatch(/te gustaría ver/);
    expect(semillaDelDia('2026-12-20').etiqueta).toBe('Adviento · 4.º domingo');
    expect(escucharDe('2026-12-21')).toBeNull();
    // Se puede mover a otra fecha o apagar.
    expect(escucharDe('2027-01-12', '2027-01-11')?.texto).toMatch(/te gustaría ver/);
    expect(escucharDe('2026-12-18', null)).toBeNull();
  });

  it('elige lo mismo para todos el mismo día y cambia de un día al siguiente', () => {
    expect(semillaDelDia('2026-12-03')).toBe(semillaDelDia('2026-12-03'));
    expect(semillaDelDia('2026-12-03')).not.toBe(semillaDelDia('2026-12-04'));
    const dias = Array.from({ length: CADA_MEDIO * 10 }, (_, i) => fechasASembrar('2027-02-01', CADA_MEDIO * 10)[i]);
    expect(dias.filter(esDiaDeMedio).length).toBe(10);
  });

  it('siembra la semana hasta hoy, de la más vieja a la más nueva', () => {
    const f = fechasASembrar('2026-12-03');
    expect(f).toHaveLength(DIAS_ZARZA);
    expect(f.at(-1)).toBe('2026-12-03');
    expect(f[0]).toBe('2026-11-27');
  });

  it('se va apagando sola cuando la comunidad publica', () => {
    expect(cuantasDeZarza(0)).toBe(OBJETIVO_SEMANA);
    expect(cuantasDeZarza(5)).toBe(OBJETIVO_SEMANA - 5);
    expect(cuantasDeZarza(OBJETIVO_SEMANA)).toBe(0);
    expect(cuantasDeZarza(50)).toBe(0);
  });

  it('cada publicación tiene versículo válido o texto propio', () => {
    for (const s of BANCO) {
      if (s.ref) expect(LIBROS.has(s.ref[0])).toBe(true);
      if (s.tipo !== 'resaltado') expect(s.texto?.length).toBeGreaterThan(20);
      else expect(s.ref).toBeTruthy();
    }
  });
});

describe('aviso para sembrar', () => {
  it('está apagado hasta que se ponga una fecha', () => {
    expect(AVISO_SEMBRAR.desde).toBeNull();
    expect(avisoSembrarHoy('2026-12-10')).toBeNull();
  });
  it('sale los días que dura, con una clave fija', () => {
    const a = { desde: '2026-12-15', dias: 3 };
    expect(avisoSembrarHoy('2026-12-14', a)).toBeNull();
    expect(avisoSembrarHoy('2026-12-15', a)).toBe('aviso:sembrar:2026-12-15');
    expect(avisoSembrarHoy('2026-12-17', a)).toBe('aviso:sembrar:2026-12-15');
    expect(avisoSembrarHoy('2026-12-18', a)).toBeNull();
  });
  it('habla sin culpa ni prisa', () => {
    expect(AVISO_SEMBRAR.texto).not.toMatch(/urgente|solo el|última|donar/i);
  });
});
