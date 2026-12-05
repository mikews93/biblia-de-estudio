import { describe, expect, it } from 'vitest';
import { origenPermitido } from '../../api/_zarza';

describe('origenPermitido', () => {
  it('acepta Rvela y las releases de este repositorio', () => {
    expect(origenPermitido('https://storage.googleapis.com/rvela-prod-media/jobs/x/edited.mp4?a=1')).toBe(true);
    expect(origenPermitido('https://github.com/mikews93/biblia-de-estudio/releases/download/medios/x.mp4')).toBe(true);
  });
  it('rechaza otros sitios y otros repositorios', () => {
    expect(origenPermitido('https://github.com/otro/repo/releases/download/a/x.mp4')).toBe(false);
    expect(origenPermitido('https://ejemplo.com/x.mp4')).toBe(false);
  });
});
