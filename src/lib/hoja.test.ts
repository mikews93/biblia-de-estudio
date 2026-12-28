import { describe, expect, it } from 'vitest';

import { type Bloque, bloque, bloquesDeRespuesta, hojaASecciones, hojaInicial, insertar, moverPunto, resumenDeHoja, seccionesAHoja } from './hoja';
import type { Seccion } from './taller';

const b = (tipo: Bloque['tipo'], texto: string, extra: Partial<Bloque> = {}): Bloque => ({ id: `${tipo}-${texto}`.slice(0, 20), tipo, texto, ...extra });

describe('la hoja del Taller', () => {
  it('cada punto abre una sección y lo de antes es la introducción', () => {
    const hoja = [
      b('texto', 'Todos nos hemos ido lejos.'),
      b('punto', 'El padre lo vio de lejos'),
      b('texto', 'No esperó a que llegara.'),
      b('versiculo', 'Y cuando aún estaba lejos, lo vio su padre', { cita: 'Lucas 15:20' }),
      b('nota', 'Contar lo de mi abuelo'),
      b('pregunta', '¿Cuándo te has sentido lejos?'),
      b('punto', ''),
      b('anuncio', 'Célula el jueves'),
    ];
    const { secciones, anuncios } = hojaASecciones(hoja, [], 'sermon');
    expect(secciones.map((s) => s.titulo)).toEqual(['Introducción', 'El padre lo vio de lejos', 'Punto 2']);
    expect(secciones[1].texto).toBe('No esperó a que llegara.\n\n«Y cuando aún estaba lejos, lo vio su padre» (Lucas 15:20)\n\n[Contar lo de mi abuelo]');
    expect(secciones[1].paraGrupo).toBe('¿Cuándo te has sentido lejos?');
    expect(secciones[1].minutos).toBe(7);
    expect(anuncios).toBe('Célula el jueves');
  });

  it('sin puntos todo es un solo mensaje; sin introducción no hay sección vacía', () => {
    expect(hojaASecciones([b('texto', 'Hola')], [], 'reflexion').secciones.map((s) => s.titulo)).toEqual(['El mensaje']);
    expect(hojaASecciones([b('punto', 'Uno'), b('texto', 'x')], [], 'sermon').secciones.map((s) => s.titulo)).toEqual(['Uno']);
  });

  it('conserva lo que la hoja no muestra (minutos, quién guía) y la dinámica elegida', () => {
    const previas: Seccion[] = [{ id: 'p1', titulo: 'Viejo', ayuda: 'a', texto: '', minutos: 12, responsable: 'Ana', dinamica: 'x', dinamicaPasos: ['1'] }];
    const { secciones } = hojaASecciones([{ id: 'p1', tipo: 'punto', texto: 'Nuevo' }, b('dinamica', '', { dinamica: 'x' })], previas, 'encuentro');
    expect(secciones[0]).toMatchObject({ id: 'p1', titulo: 'Nuevo', minutos: 12, responsable: 'Ana', dinamica: 'x', dinamicaPasos: ['1'], dinamicaElegida: true });
  });

  it('un mensaje de antes se abre como hoja y vuelve a dar las mismas secciones', () => {
    const secciones: Seccion[] = [
      { id: 'i', titulo: 'Introducción', ayuda: '', texto: 'Empiezo así.', minutos: 3 },
      { id: 'p', titulo: 'El padre corre', ayuda: '', texto: 'Corre.\n\n«Lo vio su padre» (Lucas 15:20)\n\n[ojo con el tiempo]', minutos: 7, claves: 'correr\nabrazar', paraGrupo: '¿Y tú?' },
    ];
    const hoja = seccionesAHoja({ secciones, anuncios: 'Retiro' });
    expect(hoja.map((x) => x.tipo)).toEqual(['texto', 'punto', 'texto', 'versiculo', 'nota', 'texto', 'pregunta', 'anuncio']);
    expect(hoja[3]).toMatchObject({ texto: 'Lo vio su padre', cita: 'Lucas 15:20' });
    const vuelta = hojaASecciones(hoja, secciones, 'sermon');
    expect(vuelta.secciones.map((s) => s.id)).toEqual(['i', 'p']);
    expect(vuelta.secciones[1].texto).toBe('Corre.\n\n«Lo vio su padre» (Lucas 15:20)\n\n[ojo con el tiempo]\n\ncorrer\nabrazar');
    expect(vuelta.anuncios).toBe('Retiro');
  });

  it('inserta después del cursor y reemplaza la línea vacía', () => {
    const hoja = [b('texto', 'a'), b('texto', '')];
    const nuevo = bloque('nota', 'n');
    expect(insertar(hoja, hoja[0].id, [nuevo]).map((x) => x.texto)).toEqual(['a', 'n', '']);
    expect(insertar(hoja, hoja[1].id, [nuevo]).map((x) => x.texto)).toEqual(['a', 'n']);
    expect(insertar(hoja, null, [nuevo]).map((x) => x.texto)).toEqual(['a', '', 'n']);
  });

  it('mueve un punto con todo lo suyo', () => {
    const hoja = [b('texto', 'intro'), b('punto', 'A'), b('texto', 'a1'), b('punto', 'B'), b('texto', 'b1'), b('texto', 'b2')];
    expect(moverPunto(hoja, hoja[3].id, -1).map((x) => x.texto)).toEqual(['intro', 'B', 'b1', 'b2', 'A', 'a1']);
    expect(moverPunto(hoja, hoja[1].id, 1).map((x) => x.texto)).toEqual(['intro', 'B', 'b1', 'b2', 'A', 'a1']);
    expect(moverPunto(hoja, hoja[1].id, -1)).toBe(hoja);
  });

  it('la respuesta de la IA entra sin marcas, con sus fuentes en una nota', () => {
    const r = bloquesDeRespuesta('El padre **corre** ⟦1⟧ ⟪Lucas 15:20⟫.\n\n- ¿Qué te dice?\n- ¿Y a ti?', [
      { n: 1, label: 'Comentario de Barnes' },
      { n: 2, label: 'Otro' },
    ]);
    expect(r.map((x) => [x.tipo, x.texto])).toEqual([
      ['texto', 'El padre corre Lucas 15:20.'],
      ['pregunta', '¿Qué te dice?'],
      ['pregunta', '¿Y a ti?'],
      ['nota', 'Fuentes: Comentario de Barnes'],
    ]);
  });

  it('las hojas nuevas y el resumen', () => {
    expect(hojaInicial('sermon').filter((x) => x.tipo === 'punto')).toHaveLength(3);
    expect(hojaInicial('encuentro')[0]).toMatchObject({ tipo: 'punto', texto: 'Conectar' });
    expect(resumenDeHoja([b('punto', 'x'), b('texto', 'uno dos'), b('nota', 'no')])).toBe('uno dos');
  });
});
