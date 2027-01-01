import { describe, expect, it } from 'vitest';

import { especialToca } from './avisoEspecial';
import { FilaAgenda, proximoAviso } from './avisosAgenda';
import { traducirAviso } from './avisosIdioma';

const fila = { lectura: true, hora: 7 * 60, silencio_desde: null, silencio_hasta: null };
const nada = new Set<string>();

describe('especialToca', () => {
  it('sale el 1 de enero desde las 8:00 aunque su recordatorio sea a las 7:00', () => {
    expect(especialToca(fila, { fecha: '2027-01-01', minutos: 7 * 60 + 59 }, nada)).toBeNull();
    const e = especialToca(fila, { fecha: '2027-01-01', minutos: 8 * 60 }, nada);
    expect(e?.clave).toBe('anio-nuevo-2027');
    expect(e?.aviso.title).toBe('¡Feliz año nuevo!');
    expect(e?.aviso.url).toBe('/planes/biblia-anio');
  });
  it('el 2 de enero dice «Feliz 2027»; el 3 ya no sale', () => {
    expect(especialToca(fila, { fecha: '2027-01-02', minutos: 9 * 60 }, nada)?.aviso.title).toBe('¡Feliz 2027!');
    expect(especialToca(fila, { fecha: '2027-01-03', minutos: 9 * 60 }, nada)).toBeNull();
  });
  it('una sola vez por dispositivo', () => {
    expect(especialToca(fila, { fecha: '2027-01-02', minutos: 9 * 60 }, new Set(['anio-nuevo-2027']))).toBeNull();
  });
  it('a su hora si es más tarde, nunca de noche ni en silencio ni sin recordatorio de lectura', () => {
    const tarde = { ...fila, hora: 18 * 60 };
    expect(especialToca(tarde, { fecha: '2027-01-01', minutos: 17 * 60 }, nada)).toBeNull();
    expect(especialToca(tarde, { fecha: '2027-01-01', minutos: 18 * 60 }, nada)).not.toBeNull();
    const noche = { ...fila, hora: 23 * 60 };
    expect(especialToca(noche, { fecha: '2027-01-01', minutos: 20 * 60 }, nada)).not.toBeNull();
    expect(especialToca(noche, { fecha: '2027-01-01', minutos: 21 * 60 }, nada)).toBeNull();
    expect(especialToca({ ...fila, silencio_desde: 8 * 60, silencio_hasta: 12 * 60 }, { fecha: '2027-01-01', minutos: 9 * 60 }, nada)).toBeNull();
    expect(especialToca({ ...fila, lectura: false }, { fecha: '2027-01-01', minutos: 9 * 60 }, nada)).toBeNull();
  });
  it('se traduce entero al inglés y al portugués', () => {
    const e = especialToca(fila, { fecha: '2027-01-01', minutos: 9 * 60 }, nada)!;
    expect(traducirAviso(e.aviso, 'en')).toMatchObject({
      title: 'Happy New Year!',
      body: '“Behold, I will do a new thing” (Isaiah 43:19). “The Bible in a year, together” starts today. Let\'s start 2027 with the Word.',
    });
    const d2 = especialToca(fila, { fecha: '2027-01-02', minutos: 9 * 60 }, nada)!;
    expect(traducirAviso(d2.aviso, 'pt').body).toBe('“Eis que faço uma coisa nova” (Isaías 43:19). “A Bíblia em um ano, juntos” começou ontem e ainda dá tempo de entrar.');
  });
});

describe('la agenda despierta la base para el saludo', () => {
  it('a las 8:00 de Bogotá del 1 de enero', () => {
    const s: FilaAgenda = {
      zona: 'America/Bogota', hora: 7 * 60, lectura: true, tarjetas: false, reto: false, racha: false, estado: null,
      enviado: '2027-01-01', racha_enviado: null, racha_habitual: true, racha_final: 22 * 60, racha_final_enviado: null,
      despertar: null, despertar_dias: 127, despertar_enviado: null, pospuesto: null, silencio_desde: null, silencio_hasta: null,
      especiales: new Set(),
    };
    const desde = new Date('2027-01-01T12:30:00Z'); // 7:30 en Bogotá
    expect(new Date(proximoAviso(s ? [s] : [], desde, desde.getTime() + 3 * 3600_000)).toISOString()).toBe('2027-01-01T13:00:00.000Z');
  });
});
