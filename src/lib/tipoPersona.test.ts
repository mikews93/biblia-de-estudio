import { describe, expect, it } from 'vitest';

import { avisoGrupo, avisoMensaje, dailyMessage, diaSemana, type EstadoAvisos, tipoDiario } from './avisosTexto';
import { infoTipo, ordenHoy, tallerEnPestanas, TIPOS_PERSONA } from './tipoPersona';
import { catalogo } from './todo';
import { ordenar } from './usoFunciones';

const funciones = catalogo({ book: 'jhn', chapter: 3 }).flatMap((g) => g.funciones);
const ids = (tipo?: Parameters<typeof ordenar>[3]) => ordenar(funciones, {}, Date.now(), tipo).map((f) => f.id);

describe('cómo usa cada quien Zarza', () => {
  it('cinco formas, «de todo un poco» es la de siempre', () => {
    expect(TIPOS_PERSONA.map((p) => p.value)).toEqual(['leer', 'estudiar', 'predicar', 'guiar', 'todo']);
    expect(infoTipo(undefined).value).toBe('todo');
  });

  it('el Taller sale de la barra de abajo solo para quien lee o estudia', () => {
    expect(tallerEnPestanas('leer')).toBe(false);
    expect(tallerEnPestanas('estudiar')).toBe(false);
    expect(tallerEnPestanas('predicar')).toBe(true);
    expect(tallerEnPestanas('todo')).toBe(true);
    expect(tallerEnPestanas(undefined)).toBe(true);
  });

  it('los accesos por defecto cambian con el tipo; los de siempre sin tipo', () => {
    expect(ids().slice(0, 3)).toEqual(['estudiar', 'libros', 'podcast']);
    expect(ids('leer')[0]).toBe('podcast');
    expect(ids('predicar')[0]).toBe('sermones');
    // Quien guía un grupo ve los grupos entre los accesos (para los demás están dentro de Comunidad).
    expect(ids('guiar')[0]).toBe('grupos');
    expect(ids('todo')).not.toContain('grupos');
    // Todas las del orden de cada tipo existen en el catálogo.
    for (const p of TIPOS_PERSONA) for (const id of ids(p.value)) expect(funciones.some((f) => f.id === id)).toBe(true);
  });

  it('«Hoy en Zarza» se ordena por tipo y a quien lee no le sale el sermón del día', () => {
    const t = ['mi-ano', 'para-ti', 'comunidad', 'reto', 'palabra', 'sermon'].map((key) => ({ key }));
    expect(ordenHoy('todo', t).map((x) => x.key)).toEqual(['mi-ano', 'para-ti', 'comunidad', 'reto', 'palabra', 'sermon']);
    expect(ordenHoy('predicar', t).map((x) => x.key)).toEqual(['sermon', 'palabra', 'para-ti', 'mi-ano', 'comunidad', 'reto']);
    expect(ordenHoy('leer', t).map((x) => x.key)).not.toContain('sermon');
  });
});

describe('avisos según el tipo', () => {
  const MIERCOLES = '2026-12-30';
  const LUNES = '2026-12-28';
  const todo = { lectura: true, tarjetas: true, reto: true };

  it('días de la semana', () => {
    expect(diaSemana(MIERCOLES)).toBe(3);
    expect(diaSemana(LUNES)).toBe(1);
  });

  it('quien predica sin mensaje en marcha: el miércoles, preparar el próximo', () => {
    expect(avisoMensaje({}, MIERCOLES)?.url).toBe('/taller?aviso=mensaje');
    expect(avisoMensaje({}, LUNES)).toBeNull();
    const estado: EstadoAvisos = { persona: 'predicar', abierta: MIERCOLES, leido: '2026-12-29' };
    expect(dailyMessage(estado, todo, MIERCOLES)?.title).toBe('¿Qué vas a compartir esta semana?');
    // Sin el tipo, el aviso de siempre.
    expect(dailyMessage({ ...estado, persona: undefined }, todo, MIERCOLES)?.url).not.toContain('taller');
    // Con los avisos de lectura apagados, nada.
    expect(dailyMessage(estado, { ...todo, lectura: false }, MIERCOLES)).toBeNull();
  });

  it('un mensaje a medias: cada 3 días sin tocarlo, hasta 3 semanas', () => {
    const m = (actualizado: string): EstadoAvisos => ({ mensaje: { titulo: 'La oveja perdida', url: '/taller/abc', actualizado } });
    expect(avisoMensaje(m('2026-12-27'), MIERCOLES)?.title).toBe('Tu mensaje: La oveja perdida');
    expect(avisoMensaje(m('2026-12-27'), MIERCOLES)?.url).toBe('/taller/abc?aviso=mensaje');
    expect(avisoMensaje(m('2026-12-28'), MIERCOLES)).toBeNull();
    expect(avisoMensaje(m('2026-12-01'), MIERCOLES)).toBeNull();
  });

  it('quien guía un grupo: el lunes, el encuentro de la semana', () => {
    expect(avisoGrupo(LUNES)?.url).toBe('/reto/nuevo?aviso=grupo');
    expect(avisoGrupo(MIERCOLES)).toBeNull();
    expect(dailyMessage({ persona: 'guiar', abierta: LUNES }, todo, LUNES)?.tag).toBe('diario');
  });

  it('quien estudia recibe más palabras del original', () => {
    const dias = Array.from({ length: 6 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
    const cuenta = (p?: 'estudiar') => dias.filter((d) => tipoDiario(d, true, p) === 'palabra').length;
    expect(cuenta('estudiar')).toBeGreaterThan(cuenta());
  });
});
