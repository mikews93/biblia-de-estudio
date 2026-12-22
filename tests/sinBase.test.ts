// Lo que /api/comunidades contesta sin despertar la base (api/_sinBase.ts) y las sumas de uso juntadas (api/_uso.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';

import { baseDespierta, DESPIERTA_MS, latir, LECTOR_MS, marcarBaseUsada, olvidarTodo, recordado } from '../api/_sinBase';
import { GUARDAR_USO_CADA, guardarUso, juntarLote, juntarUso, usoPorGuardar } from '../api/_uso';

afterEach(() => olvidarTodo());

describe('Leyendo contigo en memoria', () => {
  it('cuenta a los demás que latieron hace menos de 3 minutos, y al salir deja de contar', () => {
    const t = 1_000_000;
    expect(latir('jhn.3', 'aaaaaaaa11', false, t)).toBe(0);
    expect(latir('jhn.3', 'bbbbbbbb22', false, t + 1000)).toBe(1);
    expect(latir('jhn.4', 'cccccccc33', false, t + 1000)).toBe(0);
    expect(latir('jhn.3', 'aaaaaaaa11', true, t + 2000)).toBe(0);
    expect(latir('jhn.3', 'bbbbbbbb22', false, t + 3000)).toBe(0);
    // Quien dejó de latir hace más de 3 minutos ya no cuenta.
    latir('jhn.3', 'dddddddd44', false, t + 4000);
    expect(latir('jhn.3', 'bbbbbbbb22', false, t + 4000 + LECTOR_MS + 1)).toBe(0);
  });
});

describe('recordado', () => {
  it('da lo recordado mientras está fresco, y después solo si la base duerme', async () => {
    const leer = vi.fn(async () => leer.mock.calls.length);
    const plazos = { fresco: 10_000, maximo: 60_000 };
    const t = 5_000_000;
    expect(await recordado('x', plazos, leer, t)).toBe(1);
    expect(await recordado('x', plazos, leer, t + 5_000)).toBe(1);
    // Pasado lo fresco, con la base dormida: lo mismo, sin leer.
    expect(await recordado('x', plazos, leer, t + 20_000)).toBe(1);
    // Con la base despierta por otra cosa: se vuelve a leer.
    marcarBaseUsada(t + 30_000);
    expect(baseDespierta(t + 30_000 + DESPIERTA_MS - 1)).toBe(true);
    expect(await recordado('x', plazos, leer, t + 31_000)).toBe(2);
    // Pasado el máximo siempre se lee.
    expect(await recordado('x', plazos, leer, t + 31_000 + 60_000 + DESPIERTA_MS)).toBe(3);
    expect(leer).toHaveBeenCalledTimes(3);
  });

  it('un error no se recuerda', async () => {
    const plazos = { fresco: 10_000, maximo: 60_000 };
    await expect(recordado('y', plazos, async () => Promise.reject(new Error('caída')), 1)).rejects.toThrow('caída');
    await Promise.resolve();
    expect(await recordado('y', plazos, async () => 'bien', 2)).toBe('bien');
  });
});

describe('sumas de uso juntadas', () => {
  it('se juntan sin la base y se guardan sumadas en una sola escritura', async () => {
    const t = Date.now();
    expect(usoPorGuardar(t)).toBeNull();
    juntarLote('2026-12-22', ['pantalla:hoy', 'pantalla:lector']);
    juntarLote('2026-12-22', ['pantalla:hoy']);
    juntarUso('app:android:abierta');
    juntarUso('esto no es una clave');
    expect(usoPorGuardar(t)).toBe('luego');
    expect(usoPorGuardar(t + GUARDAR_USO_CADA + 1000)).toBe('ya');

    const filas: { dia: string; clave: string; n: number }[][] = [];
    // Un sql de mentira: como plantilla devuelve [] y anota las filas; como función, sql(filas, ...columnas).
    const sql = Object.assign(
      (primero: unknown, ...valores: unknown[]) => {
        if (!(Array.isArray(primero) && 'raw' in primero)) return { filas: primero };
        const v = valores.find((x) => Array.isArray((x as { filas?: unknown })?.filas)) as { filas: never[] } | undefined;
        if (v) filas.push(v.filas);
        return Promise.resolve([]);
      },
      { unsafe: async () => [], begin: async () => [] },
    );
    await guardarUso(sql as never);
    expect(usoPorGuardar()).toBeNull();
    const guardadas = filas.flat();
    expect(guardadas).toContainEqual({ dia: '2026-12-22', clave: 'pantalla:hoy', n: 2 });
    expect(guardadas).toContainEqual({ dia: '2026-12-22', clave: 'pantalla:lector', n: 1 });
    expect(guardadas.some((f) => f.clave === 'app:android:abierta' && f.n === 1)).toBe(true);
    expect(guardadas.some((f) => f.clave.startsWith('esto'))).toBe(false);
  });
});
