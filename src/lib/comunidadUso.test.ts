import { describe, expect, it } from 'vitest';

import { claveComunidadValida } from './comunidadClaves';
import { type ComunidadUso, diagnostico, embudo, extrasEmbudo, resumirGrupos } from './comunidadUso';
import { claveDeUsoValida } from './usoClaves';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('claves de Comunidad', () => {
  it('acepta solo grupos, eventos, pasos y medios conocidos', () => {
    expect(claveComunidadValida('com:ver:video')).toBe(true);
    expect(claveComunidadValida('com:reaccion:gente-pregunta')).toBe(true);
    expect(claveComunidadValida('com:ver:otra-cosa')).toBe(false);
    expect(claveComunidadValida('com:espiar:video')).toBe(false);
    expect(claveComunidadValida('embudo:deslizar-10')).toBe(true);
    expect(claveComunidadValida('embudo:deslizar:extra')).toBe(false);
    expect(claveComunidadValida(`medio:fin:${ID}`)).toBe(true);
    expect(claveComunidadValida('medio:fin:no-es-un-id')).toBe(false);
    expect(claveComunidadValida(`medio:abrir:${ID}`)).toBe(false);
    // Y el servidor las acepta por la misma puerta que las demás.
    expect(claveDeUsoValida(`medio:compartir:${ID}`)).toBe(true);
    expect(claveDeUsoValida('com:mirar:zarza-dia')).toBe(true);
  });
});

const base: ComunidadUso = {
  dias: 30,
  desde: '2026-12-15',
  porGrupo: [
    { grupo: 'video', publicaciones: 30, autores: 1, reacciones: 4, quienesReaccionan: 3, comentarios: 1, quienesComentan: 1 },
    { grupo: 'zarza-dia', publicaciones: 30, autores: 1, reacciones: 0, quienesReaccionan: 0, comentarios: 0, quienesComentan: 0 },
  ],
  reacciones: [{ reaccion: 'megusta', n: 4 }],
  personas: { alguna: 3, publican: 0, reaccionan: 3, comentan: 1 },
  red: { cuentas: 40, conAmigos: 6, amistades: 4, pendientes: 2, nuevasAmistades: 1 },
  charlas: { n: 0, personas: 0 },
  oracion: { peticiones: 1, oraron: 0 },
  anonimas: [
    { clave: 'pantalla:comunidades', n: 50, semana: 20 },
    { clave: 'embudo:con-cuenta', n: 30, semana: 10 },
    { clave: 'embudo:sin-cuenta', n: 20, semana: 10 },
    { clave: 'embudo:deslizar', n: 10, semana: 5 },
    { clave: 'com:ver:video', n: 20, semana: 8 },
    { clave: 'com:mirar:video', n: 12, semana: 5 },
    { clave: 'com:reaccion:video', n: 3, semana: 1 },
    { clave: 'com:ver:zarza-dia', n: 25, semana: 9 },
    { clave: 'com:pasar:zarza-dia', n: 18, semana: 7 },
  ],
  medios: [],
};

describe('lo que dicen los números', () => {
  it('junta teléfono y base por clase', () => {
    const [video, dia] = resumirGrupos(base).sort((a, b) => a.grupo.localeCompare(b.grupo));
    expect(video.grupo).toBe('video');
    expect(video.engancha).toBe(15);
    expect(video.sequedan).toBe(60);
    expect(dia.engancha).toBe(0);
  });

  it('arma el camino desde abrir Comunidad', () => {
    const camino = embudo(base);
    expect(camino[0].n).toBe(50);
    expect(camino[1]).toMatchObject({ paso: 'Abrieron Deslizar (con o sin cuenta)', n: 10, de: 20 });
  });

  it('cuenta como «abrieron Deslizar» también a quien desliza sin cuenta', () => {
    const conSin = { ...base, anonimas: [...base.anonimas, { clave: 'embudo:deslizar-sin-cuenta', n: 5, semana: 5 }] };
    expect(embudo(conSin)[1].n).toBe(15);
    expect(extrasEmbudo(conSin).deslizarSinCuenta).toBe(5);
  });

  it('dice lo importante: pocas cuentas con amigos, qué engancha, qué se pasa', () => {
    const frases = diagnostico(base).join('\n');
    expect(frases).toMatch(/34 de 40 cuentas no tienen ni un amigo/);
    expect(frases).toMatch(/más mueve a responder: Videos de Zarza/);
    expect(frases).toMatch(/Se pasa rápido.*Zarza del día/);
    expect(frases).toMatch(/Solo 20 de cada 100 que abren Comunidad entran a Deslizar/);
  });
});
