import AsyncStorage from '@react-native-async-storage/async-storage';
import { describe, expect, it } from 'vitest';

import { getLastRead, getSettings, isDark, partirAjustes, saveLastRead, themeSwatches, unirAjustes } from './theme';

describe('tema y última lectura', () => {
  it('solo el tema oscuro cuenta como oscuro', () => {
    const colors = Object.fromEntries(themeSwatches.map((t) => [t.name, t.colors]));
    expect(colors.auto).toBeNull();
    expect(isDark(colors.oscuro!)).toBe(true);
    expect(isDark(colors.claro!)).toBe(false);
    expect(isDark(colors.sepia!)).toBe(false);
  });

  it('recuerda dónde se quedó la persona y aguanta datos dañados', async () => {
    expect(await getLastRead()).toBeNull();
    await saveLastRead('rom', 8);
    expect(await getLastRead()).toEqual({ book: 'rom', chapter: 8 });
    await AsyncStorage.setItem('ultima-lectura', 'roto');
    expect(await getLastRead()).toBeNull();
  });

  it('el tamaño de letra y la pantalla encendida se quedan en cada dispositivo', () => {
    const tablet = { ...getSettings(), fontSize: 26, pantallaEncendida: false, theme: 'oscuro' as const };
    const enviado = partirAjustes(tablet);
    expect(enviado).not.toHaveProperty('fontSize');
    expect(enviado).not.toHaveProperty('pantallaEncendida');
    expect(enviado.theme).toBe('oscuro');

    const telefono = { ...getSettings(), fontSize: 17, pantallaEncendida: true, theme: 'claro' as const };
    // Llega lo de la tablet (y lo que aún mande una versión vieja de la app): el tema cambia, la letra no.
    const unido = unirAjustes({ ...enviado, fontSize: 26, pantallaEncendida: false }, telefono);
    expect(unido.theme).toBe('oscuro');
    expect(unido.fontSize).toBe(17);
    expect(unido.pantallaEncendida).toBe(true);
  });
});
