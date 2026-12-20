import { describe, expect, it } from 'vitest';

import { Contexto, SIEMBRAS, invitacionDeHoy, invitacionPodcast, queSiembra } from './sembrarTexto';

const base: Contexto = {
  hoy: '2027-03-10',
  desde: '2026-11-01',
  abierto: true,
  tranquila: false,
  mesCubierto: false,
  terminados: [{ title: 'Juan en 21 días', finished: '2027-03-08' }],
  chaptersRead: 40,
};

describe('invitar a sembrar sin presión', () => {
  it('invita después de terminar un plan', () => {
    const inv = invitacionDeHoy(base);
    expect(inv?.momento).toBe('plan');
    expect(inv?.titulo).toContain('Juan en 21 días');
    expect(inv?.texto).toContain('es tuya igual');
  });

  it('el plan cuenta solo durante una semana; después, lo leído', () => {
    expect(invitacionDeHoy({ ...base, hoy: '2027-03-20' })?.momento).toBe('lectura');
    expect(invitacionDeHoy({ ...base, hoy: '2027-03-20', chaptersRead: 2 })).toBeNull();
  });

  it('nunca a quien ya aporta, con lectura tranquila, en las tiendas o con el mes cubierto', () => {
    expect(invitacionDeHoy({ ...base, aporta: true })).toBeNull();
    expect(invitacionDeHoy({ ...base, tranquila: true })).toBeNull();
    expect(invitacionDeHoy({ ...base, abierto: false })).toBeNull();
    expect(invitacionDeHoy({ ...base, mesCubierto: true })).toBeNull();
  });

  it('no invita a quien llegó hace menos de una semana', () => {
    expect(invitacionDeHoy({ ...base, desde: '2027-03-05' })).toBeNull();
    expect(invitacionDeHoy({ ...base, desde: '2027-03-03' })?.momento).toBe('plan');
    expect(invitacionDeHoy({ ...base, desde: undefined })).toBeNull();
  });

  it('después de responder, espera un mes', () => {
    expect(invitacionDeHoy({ ...base, respondida: '2027-02-20' })).toBeNull();
    expect(invitacionDeHoy({ ...base, respondida: '2027-02-01' })?.momento).toBe('plan');
  });

  it('al terminar un pódcast, una vez al mes y con las mismas reglas', () => {
    const p = { hoy: '2027-03-10', abierto: true, tranquila: false, mesCubierto: false };
    expect(invitacionPodcast(p)).toBe(true);
    expect(invitacionPodcast({ ...p, podcast: '2027-03-01' })).toBe(false);
    expect(invitacionPodcast({ ...p, podcast: '2027-03-10' })).toBe(true);
    expect(invitacionPodcast({ ...p, podcast: '2027-02-01' })).toBe(true);
    expect(invitacionPodcast({ ...p, aporta: true })).toBe(false);
    expect(invitacionPodcast({ ...p, mesCubierto: true })).toBe(false);
  });

  it('cada aporte dice qué siembra', () => {
    expect([1, 3, 5].map(queSiembra)).toEqual(['Siembra 2 pódcasts', 'Siembra un dramatizado', 'Siembra un mes de preguntas']);
  });

  it('al cumplir un año, y en diciembre si ya leyó algo', () => {
    expect(invitacionDeHoy({ ...base, terminados: [], desde: '2026-02-01' })?.momento).toBe('aniversario');
    expect(invitacionDeHoy({ ...base, terminados: [], hoy: '2026-12-15' })?.momento).toBe('diciembre');
    expect(invitacionDeHoy({ ...base, terminados: [], hoy: '2026-12-15', chaptersRead: 2 })).toBeNull();
    expect(invitacionDeHoy({ ...base, terminados: [], chaptersRead: 0 })).toBeNull();
  });
});

describe('SIEMBRAS', () => {
  it('cada monto dice lo mismo que queSiembra, de menor a mayor', () => {
    expect(SIEMBRAS.map((s) => s.monto)).toEqual([1, 3, 5]);
    for (const s of SIEMBRAS) expect(queSiembra(s.monto)).toBe(s.titulo);
  });
});
