import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { certificadoSvg, fechaLarga, lineas } from './certificado';

describe('certificado de La Biblia en un año', () => {
  it('lleva el nombre escapado, los días, la fecha y el versículo final', () => {
    const svg = certificadoSvg({ nombre: 'Ana & <Tomás>', fecha: '2027-12-31', dias: 261 });
    expect(svg).toContain('Ana &amp; &lt;Tomás&gt;');
    expect(svg).toContain('en los 261 días');
    expect(svg).toContain('Terminado el 31 de diciembre de 2027');
    expect(svg).toContain('APOCALIPSIS 22:13');
    if (process.env.CERTIFICADO_SVG) writeFileSync(process.env.CERTIFICADO_SVG, certificadoSvg({ nombre: 'Mike Blanco', fecha: '2027-12-31', dias: 261 }));
  });

  it('sin nombre usa una frase amable', () => {
    expect(certificadoSvg({ nombre: '  ', fecha: '', dias: 261 })).toContain('Quien leyó con nosotros');
  });

  it('fecha larga y líneas', () => {
    expect(fechaLarga('2027-01-05')).toBe('5 de enero de 2027');
    expect(lineas('uno dos tres cuatro', 8)).toEqual(['uno dos', 'tres', 'cuatro']);
  });
});
