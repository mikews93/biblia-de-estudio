import { describe, expect, it } from 'vitest';

import { traducirAviso, traducirTexto } from './avisosIdioma';
import { dailyMessage } from './avisosTexto';
import { despertarMessage } from './despertarTexto';
import { rachaMessage } from './rachaTexto';

describe('avisos en el idioma del dispositivo', () => {
  it('en español (o sin idioma) no cambia nada', () => {
    const a = { title: 'Ana te envió ánimo', body: 'Fuerza, hermano.' };
    expect(traducirAviso(a, 'es')).toBe(a);
    expect(traducirAviso(a, undefined)).toBe(a);
  });

  it('traduce las frases con nombres y deja lo que escribió la persona', () => {
    expect(traducirAviso({ title: 'Ana te envió ánimo', body: 'Fuerza, hermano.' }, 'en')).toEqual({ title: 'Ana sent you encouragement', body: 'Fuerza, hermano.' });
    expect(traducirTexto('Ana dijo «Amén» a tu pregunta', 'pt')).toBe('Ana disse “Amém” à sua pergunta');
    expect(traducirTexto('Alguien hizo el reto que le pasaste', 'en')).toBe('Someone did the challenge you passed on');
  });

  it('un cuerpo de varias oraciones se traduce por partes', () => {
    expect(traducirTexto('Bautista Central ya tiene su código. Compártelo con tu congregación desde Zarza.', 'en')).toBe(
      'Bautista Central now has its code. Share it with your congregation from Zarza.',
    );
  });

  it('el resumen de la semana, unido por «·», con mayúscula al inicio', () => {
    expect(traducirTexto('2 personas oraron por ti · 3 comentarios nuevos.', 'en')).toBe('2 people prayed for you · 3 new comments.');
    expect(traducirTexto('Tus amigos leyeron 4 capítulos.', 'pt')).toBe('Seus amigos leram 4 capítulos.');
  });

  it('la racha, con los días traducidos', () => {
    const fecha = '2026-12-17';
    const a = rachaMessage([{ tipo: 'devocional', dias: 5, vence: '2026-12-17' }], 'habitual', fecha);
    if (!a) return;
    const en = traducirAviso(a, 'en');
    expect(en.title + en.body).not.toMatch(/días|racha/);
  });

  it('el despertador y el recordatorio de lectura', () => {
    expect(traducirAviso(despertarMessage(), 'en')).toMatchObject({
      title: 'Good morning ☀',
      body: 'Soft music and the verse of the day are waiting for you. Tap to start the day with the Word.',
    });
    const a = dailyMessage({ lectura: { titulo: 'John 3', url: '/juan/3' } }, { lectura: true, tarjetas: true, reto: true }, '2026-12-17', false)!;
    const en = traducirAviso(a, 'en');
    expect(en.body).toBe('John 3 is waiting for you. A few minutes with the Word do the soul good.');
  });
});
