import { describe, expect, it } from 'vitest';

import { capitulosDe, nombresJuntos, resumenSemana, suenaAspero, tocaRevisar } from './cercaTexto';

describe('Comunidad sana', () => {
  it('nombra a los que leyeron juntos sin listas largas', () => {
    expect(nombresJuntos(['Ana María'])).toBe('Ana');
    expect(nombresJuntos(['Ana', 'Pablo Ruiz'])).toBe('Ana y Pablo');
    expect(nombresJuntos(['Ana', 'Pablo', 'Laura'])).toBe('Ana y 2 más');
    expect(capitulosDe('Juan', [4, 3, 3])).toBe('Juan 3 y 4');
    expect(capitulosDe('Juan', [3])).toBe('Juan 3');
  });

  it('pregunta si sigue vigente a la semana, una sola vez', () => {
    const ahora = Date.parse('2026-12-10T12:00:00Z');
    expect(tocaRevisar({ respondida: false, creado: '2026-12-02T12:00:00Z' }, ahora)).toBe(true);
    expect(tocaRevisar({ respondida: false, creado: '2026-12-05T12:00:00Z' }, ahora)).toBe(false);
    expect(tocaRevisar({ respondida: false, revisada: true, creado: '2026-12-01T12:00:00Z' }, ahora)).toBe(false);
    expect(tocaRevisar({ respondida: true, creado: '2026-12-01T12:00:00Z' }, ahora)).toBe(false);
  });

  it('el resumen del domingo no se manda si no pasó nada', () => {
    expect(resumenSemana({ oraron: 0, reacciones: 0, comentarios: 0, capitulosAmigos: 0, charlas: 0 })).toBeNull();
    const ayudo = resumenSemana({ oraron: 0, reacciones: 9, comentarios: 0, capitulosAmigos: 0, charlas: 0, ayudaste: 4 })!;
    expect(ayudo.title).toBe('Lo que compartiste ayudó a alguien');
    expect(ayudo.body).toBe('Lo que compartiste le habló a 4 personas.');
    const r = resumenSemana({ oraron: 3, reacciones: 1, comentarios: 0, capitulosAmigos: 24, charlas: 0 })!;
    expect(r.title).toBe('Esta semana oraron por ti');
    expect(r.body).toBe('3 personas oraron por ti · 1 reacción a lo que compartiste · tus amigos leyeron 24 capítulos.');
    expect(resumenSemana({ oraron: 0, reacciones: 0, comentarios: 2, capitulosAmigos: 0, charlas: 1 })!.title).toBe('Tu semana en Comunidad');
  });

  it('ofrece una pausa ante palabras duras o gritos, no ante lo normal', () => {
    expect(suenaAspero('Eso es de un HEREJE, no sabes nada')).toBe(true);
    expect(suenaAspero('ESTO ES TOTALMENTE FALSO Y LO SABES')).toBe(true);
    expect(suenaAspero('Qué lindo versículo, me habló mucho hoy')).toBe(false);
    expect(suenaAspero('AMÉN')).toBe(false);
  });
});
