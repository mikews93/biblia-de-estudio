import { describe, expect, it } from 'vitest';

import { enlaceAbrirApp, enlaceSafari, recordar, tocaInvitar, type Entorno } from '../src/lib/invitarApp';

const base: Entorno = { hoy: '2026-12-12', ruta: '/juan/3/16', recuerdo: {}, instalada: false, dispositivo: 'android', dentro: null, ancho: 400 };

describe('tocaInvitar', () => {
  it('invita en Android, iPhone y computador ancho', () => {
    expect(tocaInvitar(base)).toBe('android');
    expect(tocaInvitar({ ...base, dispositivo: 'iphone' })).toBe('iphone');
    expect(tocaInvitar({ ...base, dispositivo: 'computador', ancho: 1280 })).toBe('computador');
  });
  it('no invita si ya está instalada ni en el computador angosto; dentro de Instagram sí (para abrir Safari)', () => {
    expect(tocaInvitar({ ...base, instalada: true })).toBeNull();
    expect(tocaInvitar({ ...base, dispositivo: 'computador', ancho: 800 })).toBeNull();
    expect(tocaInvitar({ ...base, dispositivo: 'iphone', dentro: 'Instagram' })).toBe('iphone');
    expect(tocaInvitar({ ...base, dentro: 'Instagram' })).toBe('android');
  });
  it('no estorba al instalar, presentar o en una invitación', () => {
    for (const ruta of ['/instalar', '/taller/12/presentar', '/vivo/ABC', '/i/XY12', '/cuidar/redes', '/comunidades/deslizar']) {
      expect(tocaInvitar({ ...base, ruta })).toBeNull();
    }
    expect(tocaInvitar({ ...base, ruta: '/concordancia/G26' })).toBe('android');
  });
  it('recuerda cuando se cierra: 14 días la primera vez, 60 después', () => {
    const una = recordar({}, 'cerrar', '2026-12-01');
    expect(tocaInvitar({ ...base, recuerdo: una })).toBeNull();
    expect(tocaInvitar({ ...base, recuerdo: una, hoy: '2026-12-15' })).toBe('android');
    const dos = recordar(una, 'cerrar', '2026-12-15');
    expect(dos.veces).toBe(2);
    expect(tocaInvitar({ ...base, recuerdo: dos, hoy: '2027-01-20' })).toBeNull();
    expect(tocaInvitar({ ...base, recuerdo: dos, hoy: '2027-02-14' })).toBe('android');
  });
  it('tras abrir no vuelve en 30 días', () => {
    const r = recordar({}, 'abrir', '2026-12-01');
    expect(tocaInvitar({ ...base, recuerdo: r, hoy: '2026-12-20' })).toBeNull();
    expect(tocaInvitar({ ...base, recuerdo: r, hoy: '2026-12-31' })).toBe('android');
  });
});

describe('enlaceAbrirApp', () => {
  it('abre la misma ruta en la app y si no la tiene va a Google Play', () => {
    const e = enlaceAbrirApp('/juan/3/16?v=1');
    expect(e.startsWith('intent://juan/3/16#Intent;scheme=bibliadeestudio;package=com.migueblanco.zarza;')).toBe(true);
    const fallback = decodeURIComponent(/S\.browser_fallback_url=([^;]+)/.exec(e)![1]);
    expect(fallback).toContain('play.google.com/store/apps/details?id=com.migueblanco.zarza');
    expect(decodeURIComponent(fallback)).toContain('utm_source=web');
  });
});

describe('enlaceSafari', () => {
  it('abre la misma página en Safari desde el navegador de Instagram', () => {
    expect(enlaceSafari('https://zarzabiblia.com/juan/3/16#agregar')).toBe('x-safari-https://zarzabiblia.com/juan/3/16#agregar');
  });
});
