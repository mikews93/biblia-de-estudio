import { describe, expect, it } from 'vitest';

import { botonDeAviso, dailyMessage, enSilencio, EstadoAvisos, horaLabel, isDue, localNow, tipoDiario, validZone } from './avisosTexto';

const all = { lectura: true, tarjetas: true, reto: true };
const HOY = '2026-12-03';

describe('dailyMessage', () => {
  it('con un plan: cada día su lectura y el número de día, aunque toque el dato', () => {
    const estado: EstadoAvisos = {
      abierta: HOY,
      leido: HOY,
      plan: { titulo: 'Paz en la ansiedad', dia: 3, de: 7, lectura: 'Salmos 23', url: '/salmos/23', hecho: '2026-12-02' },
    };
    expect(dailyMessage(estado, all, HOY)).toEqual({
      title: 'Paz en la ansiedad · Día 3 de 7',
      body: 'Hoy toca Salmos 23. Unos minutos y sigues.',
      url: '/salmos/23?aviso=plan',
      tag: 'diario',
    });
    // Si hoy ya leyó del plan, no se le recuerda.
    expect(dailyMessage({ ...estado, plan: { ...estado.plan!, hecho: HOY } }, all, HOY)).toBeNull();
    // Sin número de día (plan a tu ritmo)
    expect(dailyMessage({ plan: { titulo: 'Juan', lectura: 'Juan 4', url: '/juan/4' } }, all, HOY)?.title).toBe('Tu plan: Juan');
    expect(botonDeAviso('/salmos/23?aviso=plan')).toBe('plan');
  });

  it('sin leer hoy: la lectura que toca, con las tarjetas pendientes', () => {
    const estado: EstadoAvisos = {
      leido: '2026-12-02',
      lectura: { titulo: 'Juan 4', url: '/juan/4' },
      tarjetas: ['2026-11-30', '2026-12-03', '2026-12-09'],
    };
    expect(dailyMessage(estado, all, HOY)).toEqual({
      title: 'Tu lectura de hoy',
      body: 'Juan 4 te espera. También tienes 2 tarjetas para repasar.',
      url: '/juan/4',
      tag: 'diario',
    });
  });

  it('sin nada guardado aún: una invitación a abrir la Biblia', () => {
    expect(dailyMessage({}, all, HOY)).toMatchObject({ body: 'Unos minutos con la Palabra hacen bien al alma. ¿Abrimos la Biblia?', url: '/' });
  });

  it('el día del desafío va primero, con su título y su lectura', () => {
    const estado: EstadoAvisos = {
      reto: {
        titulo: 'Adviento',
        icono: '🕯',
        url: '/planes/adviento',
        dias: [
          { fecha: '2026-12-03', dia: 5, titulo: 'El ángel visita a María', lectura: 'Lucas 1' },
          { fecha: '2026-12-04', dia: 6, lectura: 'Lucas 2' },
        ],
      },
      tarjetas: ['2026-12-01'],
    };
    expect(dailyMessage(estado, all, HOY)).toEqual({
      title: '🕯 Adviento · Día 5',
      body: '«El ángel visita a María». Hoy toca Lucas 1. Y tienes 1 tarjeta para repasar.',
      url: '/planes/adviento?aviso=plan',
      tag: 'diario',
    });
  });

  it('si ya leyó, solo las tarjetas; y si no hay nada, no escribe', () => {
    expect(dailyMessage({ leido: HOY, tarjetas: ['2026-12-03'] }, all, HOY)).toEqual({
      title: 'Repaso de hoy',
      body: '1 tarjeta te espera para no olvidar lo que estudiaste.',
      url: '/repaso',
      tag: 'diario',
    });
    expect(dailyMessage({ leido: HOY, tarjetas: ['2026-12-05'] }, all, HOY)).toBeNull();
  });

  it('respeta lo que la persona apagó', () => {
    const estado: EstadoAvisos = {
      tarjetas: ['2026-12-01'],
      reto: { titulo: 'Adviento', url: '/planes/adviento', dias: [{ fecha: HOY, dia: 5 }] },
    };
    expect(dailyMessage(estado, { lectura: false, tarjetas: false, reto: false }, HOY)).toBeNull();
    expect(dailyMessage(estado, { lectura: true, tarjetas: false, reto: false }, HOY)?.title).toBe('Tu lectura de hoy');
    expect(dailyMessage(estado, { lectura: false, tarjetas: false, reto: true }, HOY)?.body).toBe('Hoy hay lectura nueva.');
  });
});

describe('hora local', () => {
  const instant = new Date('2026-12-03T13:45:00Z');

  it('fecha y minuto en la zona de la persona', () => {
    expect(localNow('America/Bogota', instant)).toEqual({ fecha: '2026-12-03', minutos: 8 * 60 + 45 });
    expect(localNow('Asia/Tokyo', instant)).toEqual({ fecha: '2026-12-03', minutos: 22 * 60 + 45 });
    expect(localNow('Pacific/Honolulu', new Date('2026-12-03T05:00:00Z'))).toEqual({ fecha: '2026-12-02', minutos: 19 * 60 });
    expect(localNow('Zona/Inventada', instant)).toEqual({ fecha: '2026-12-03', minutos: 13 * 60 + 45 });
  });

  it('valida zonas', () => {
    expect(validZone('America/Mexico_City')).toBe(true);
    expect(validZone('Zona/Inventada')).toBe(false);
    expect(validZone('')).toBe(false);
    expect(validZone(5)).toBe(false);
  });

  it('toca cuando pasó la hora elegida, una vez al día y sin llegar horas tarde', () => {
    const s = { zona: 'America/Bogota', hora: 8 * 60 + 30, enviado: null };
    expect(isDue(s, instant)).toEqual({ due: true, fecha: '2026-12-03' });
    expect(isDue({ ...s, enviado: '2026-12-03' }, instant).due).toBe(false);
    expect(isDue({ ...s, enviado: '2026-12-02' }, instant).due).toBe(true);
    expect(isDue({ ...s, hora: 9 * 60 }, instant).due).toBe(false);
    expect(isDue({ ...s, hora: 4 * 60 }, instant).due).toBe(false);
  });
});

it('horaLabel lo dice como la gente', () => {
  expect(horaLabel(450)).toEqual({ hora: '7:30', parte: 'de la mañana' });
  expect(horaLabel(750)).toEqual({ hora: '12:30', parte: 'de la tarde' });
  expect(horaLabel(21 * 60)).toEqual({ hora: '9:00', parte: 'de la noche' });
  expect(horaLabel(0)).toEqual({ hora: '12:00', parte: 'de la madrugada' });
});

describe('enSilencio', () => {
  it('cubre un horario que cruza la medianoche y uno dentro del día', () => {
    expect(enSilencio(23 * 60, 22 * 60, 7 * 60)).toBe(true);
    expect(enSilencio(3 * 60, 22 * 60, 7 * 60)).toBe(true);
    expect(enSilencio(7 * 60, 22 * 60, 7 * 60)).toBe(false);
    expect(enSilencio(12 * 60, 9 * 60, 13 * 60)).toBe(true);
    expect(enSilencio(14 * 60, 9 * 60, 13 * 60)).toBe(false);
    expect(enSilencio(14 * 60, null, null)).toBe(false);
  });
});

describe('dato del día y quien se alejó', () => {
  const prefs = { lectura: true, tarjetas: true, reto: true };
  const lectura = { titulo: 'Juan 3', url: '/juan/3' };

  it('el aviso diario va rotando: lectura, dato, pódcast, palabra; nunca el mismo dos días seguidos', () => {
    const dia = (n: number) => new Date(Date.parse('2026-12-10T12:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
    const tipos = Array.from({ length: 12 }, (_, i) => tipoDiario(dia(i), true));
    expect(new Set(tipos)).toEqual(new Set(['lectura', 'dato', 'podcast', 'palabra']));
    for (let i = 1; i < tipos.length; i++) expect(tipos[i]).not.toBe(tipos[i - 1]);
    // Sin capítulo pendiente no hay pódcast que ofrecer.
    expect(Array.from({ length: 12 }, (_, i) => tipoDiario(dia(i), false))).not.toContain('podcast');
    const avisos = Array.from({ length: 6 }, (_, i) => dailyMessage({ abierta: dia(i), lectura }, prefs, dia(i))!);
    expect(avisos.some((a) => a.url === '/podcast/juan/3?aviso=podcast')).toBe(true);
    expect(avisos.some((a) => a.url?.endsWith('?aviso=palabra'))).toBe(true);
    expect(avisos.some((a) => a.url?.endsWith('?aviso=dato') && a.body.includes('Juan 3 te espera'))).toBe(true);
    expect(avisos.some((a) => a.url === '/juan/3')).toBe(true);
    expect(botonDeAviso('/podcast/juan/3?aviso=podcast')).toBe('podcast');
    expect(botonDeAviso('/estudio/meson?aviso=palabra')).toBe('palabra');
  });

  it('con tarjetas para repasar, siempre el de lectura (que las menciona)', () => {
    const tipos = Array.from({ length: 6 }, (_, i) => {
      const hoy = new Date(Date.parse('2026-12-10T12:00:00Z') + i * 86_400_000).toISOString().slice(0, 10);
      return dailyMessage({ abierta: hoy, lectura, tarjetas: [hoy] }, prefs, hoy)!.url;
    });
    expect(new Set(tipos)).toEqual(new Set(['/juan/3']));
  });

  it('las apps viejas, que no dicen cuándo se abrió Zarza, siguen con el recordatorio de siempre', () => {
    expect(dailyMessage({ lectura }, prefs, '2026-12-16')!.title).toBe('Tu lectura de hoy');
  });

  it('a quien no abre Zarza hace días: solo a los 3, 7, 14 y 30 días, luego una vez al mes', () => {
    const toca = (dias: number) => {
      const hoy = new Date(Date.parse('2026-12-01T12:00:00Z') + dias * 86_400_000).toISOString().slice(0, 10);
      return dailyMessage({ abierta: '2026-12-01', lectura }, prefs, hoy);
    };
    const avisados = Array.from({ length: 95 }, (_, d) => d).filter((d) => d >= 3 && toca(d));
    expect(avisados).toEqual([3, 7, 14, 30, 60, 90]);
    const a = toca(7)!;
    expect(a.tag).toBe('vuelta');
    expect(a.url).toMatch(/^\/estudio\//);
    expect(a.body).toContain('Juan 3');
    // El primero avisa que desde ahora se escribe menos.
    expect(toca(3)!.body).toContain('te escribimos menos');
  });

  it('sin el recordatorio de lectura encendido no hay aviso de vuelta', () => {
    expect(dailyMessage({ abierta: '2026-12-01' }, { ...prefs, lectura: false }, '2026-12-04')).toBeNull();
  });

  it('el dato del día nunca es un tema de dolor o íntimo', async () => {
    const { datoDelDia, NO_EN_AVISO, cuantosDatos } = await import('./datoDelDia');
    const vistos = new Set(Array.from({ length: 200 }, (_, i) => datoDelDia(`2026-01-01`, i).clave));
    expect(vistos.size).toBe(cuantosDatos());
    for (const c of NO_EN_AVISO) expect(vistos.has(c)).toBe(false);
  });
});
