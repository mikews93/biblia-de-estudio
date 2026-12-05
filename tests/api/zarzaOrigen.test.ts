import { describe, expect, it } from 'vitest';
import { origenPermitido } from '../../api/_zarza';

describe('origenPermitido', () => {
  it('acepta Rvela y los archivos de este repositorio', () => {
    expect(origenPermitido('https://storage.googleapis.com/rvela-prod-media/jobs/x/edited.mp4?a=1')).toBe(true);
    expect(origenPermitido('https://raw.githubusercontent.com/mikews93/biblia-de-estudio/rama/tmp/x.mp4')).toBe(true);
  });
  it('rechaza otros sitios y otros repositorios', () => {
    expect(origenPermitido('https://raw.githubusercontent.com/otro/repo/main/x.mp4')).toBe(false);
    expect(origenPermitido('https://ejemplo.com/x.mp4')).toBe(false);
  });
});
