import { describe, expect, it } from 'vitest';

import { claveDeUsoValida, claveDeVersion, clavesDeApertura, esRobot, pantallaDeRuta } from './usoClaves';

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

describe('versión de la app (Quilate, ADR 0013)', () => {
  it('arma la clave con la versión de la tienda y el commit de lo que corre', () => {
    expect(claveDeVersion('android', '1.0.11', 'fb4d5cc7a3648ff4ae41ee69d208daa25215a114')).toBe('version:android:1-0-11:fb4d5cc');
    expect(claveDeVersion('ios', '1.0.3', '')).toBe('version:ios:1-0-3');
    // En la web la versión es el commit publicado.
    expect(claveDeVersion('web', '1.0.0', 'FB4D5CC7')).toBe('version:web:fb4d5cc');
    expect(claveDeVersion('pwa', '1.0.0', 'fb4d5cc')).toBe('version:pwa:fb4d5cc');
    expect(claveDeVersion('web', '1.0.0', '')).toBeNull();
    expect(claveDeVersion('android', 'raro', 'zz')).toBeNull();
  });

  it('el servidor solo acepta claves de versión con esa forma', () => {
    expect(claveDeUsoValida('version:android:1-0-11:fb4d5cc')).toBe(true);
    expect(claveDeUsoValida('version:web:fb4d5cc')).toBe(true);
    expect(claveDeUsoValida('version:android:1-0-11')).toBe(true);
    expect(claveDeUsoValida('version:tv:1-0-11')).toBe(false);
    expect(claveDeUsoValida('version:android:hola:fb4d5cc')).toBe(false);
    expect(claveDeUsoValida('version:web:no-es-commit')).toBe(false);
  });

  it('va con la apertura del día, una vez por día', () => {
    const v = 'version:android:1-0-11:fb4d5cc';
    const primera = clavesDeApertura('2026-12-10', 'android', {}, v);
    expect(primera.claves).toContain(v);
    expect(clavesDeApertura('2026-12-10', 'android', primera.recuerdo, v).claves).toEqual([]);
    expect(clavesDeApertura('2026-12-11', 'android', primera.recuerdo, v).claves).toEqual(['app:abierta:dia:android', v, 'app:edad:1:android']);
  });
});

describe('robots', () => {
  it('reconoce rastreadores y deja pasar a las personas', () => {
    expect(esRobot('Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(esRobot('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)')).toBe(true);
    expect(esRobot('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)')).toBe(true);
    expect(esRobot('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36')).toBe(true);
    expect(esRobot('Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')).toBe(false);
    expect(esRobot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.0')).toBe(false);
    expect(esRobot(null)).toBe(false);
  });
});

describe('toques del Taller', () => {
  it('acepta los pasos del Taller y de Preparar, y nada inventado', () => {
    expect(claveDeUsoValida('toque:taller:paso-pasaje')).toBe(true);
    expect(claveDeUsoValida('toque:taller:p-borrador')).toBe(true);
    expect(claveDeUsoValida('toque:taller:nuevo-sermon')).toBe(true);
    expect(claveDeUsoValida('toque:taller:paso-otro')).toBe(false);
  });
});

describe('embudos y abandonos para Quilate (ADR 0012)', () => {
  it('acepta los pasos del devocional en orden y el abandono', () => {
    expect(claveDeUsoValida('paso:devocional:1-aquietate')).toBe(true);
    expect(claveDeUsoValida('paso:devocional:6-amen')).toBe(true);
    expect(claveDeUsoValida('abandono:devocional')).toBe(true);
    expect(claveDeUsoValida('funcion:devocional')).toBe(true);
  });
  it('rechaza pasos o embudos que no existen', () => {
    expect(claveDeUsoValida('paso:devocional:7-otro')).toBe(false);
    expect(claveDeUsoValida('paso:otro:1-abrir')).toBe(false);
    expect(claveDeUsoValida('paso:devocional')).toBe(false);
    expect(claveDeUsoValida('abandono:taller')).toBe(false);
  });
});
