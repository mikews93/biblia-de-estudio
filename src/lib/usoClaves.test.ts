import { describe, expect, it } from 'vitest';

import { claveDeUsoValida, clavesDeApertura, pantallaDeRuta } from './usoClaves';

describe('claves de uso', () => {
  it('saca la pantalla de la ruta', () => {
    expect(pantallaDeRuta('/')).toBe('hoy');
    expect(pantallaDeRuta('/juan/3')).toBe('lector');
    expect(pantallaDeRuta('/taller/123?x=1')).toBe('taller');
    expect(pantallaDeRuta('/no-existe')).toBeNull();
  });

  it('acepta solo las claves de la lista', () => {
    expect(claveDeUsoValida('app:abierta:dia:android')).toBe(true);
    expect(claveDeUsoValida('app:edad:7:pwa')).toBe(true);
    expect(claveDeUsoValida('app:edad:3:pwa')).toBe(false);
    expect(claveDeUsoValida('pantalla:lector')).toBe(true);
    expect(claveDeUsoValida('pantalla:cualquiera')).toBe(false);
    expect(claveDeUsoValida('funcion:podcast')).toBe(true);
    expect(claveDeUsoValida('funcion:escuchar-dramatizado')).toBe(true);
    expect(claveDeUsoValida('funcion:hola')).toBe(false);
    expect(claveDeUsoValida('traba:fallo')).toBe(true);
    expect(claveDeUsoValida('pantalla:lector:extra')).toBe(false);
  });

  it('avisa la apertura una vez por día, semana y mes', () => {
    const primera = clavesDeApertura('2026-12-10', 'android', {});
    expect(primera.claves).toEqual(['app:abierta:dia:android', 'app:abierta:semana:android', 'app:abierta:mes:android', 'app:nuevo:android']);
    expect(clavesDeApertura('2026-12-10', 'android', primera.recuerdo).claves).toEqual([]);
    // Al día siguiente (misma semana y mes): solo el día y la edad 1.
    const manana = clavesDeApertura('2026-12-11', 'android', primera.recuerdo);
    expect(manana.claves).toEqual(['app:abierta:dia:android', 'app:edad:1:android']);
    // Lunes 14: semana nueva.
    expect(clavesDeApertura('2026-12-14', 'android', manana.recuerdo).claves).toEqual(['app:abierta:dia:android', 'app:abierta:semana:android']);
    expect(clavesDeApertura('2026-12-17', 'android', manana.recuerdo).claves).toContain('app:edad:7:android');
  });
});
