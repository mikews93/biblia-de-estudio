import { describe, expect, it } from 'vitest';
import { grafias } from '../api/_grafias';

describe('grafias', () => {
  it('griego: académica, con tilde y a la española', () => {
    expect(grafias('κατάλυμα', 'kataluma', 'griego')).toEqual(['katalyma', 'katályma', 'katálima']);
    expect(grafias('χάρις', 'charis', 'griego')).toEqual(['cháris', 'járis']);
    expect(grafias('λόγος', 'logos', 'griego')).toEqual(['lógos']);
    expect(grafias('ἀγάπη', 'agapē', 'griego')).toEqual(['agape', 'agápe']);
  });
  it('griego: espíritu áspero, diptongos y gamma nasal', () => {
    expect(grafias('ἁμαρτία', 'hamartia', 'griego')[0]).toBe('hamartía');
    expect(grafias('εὑρίσκω', 'heuriskō', 'griego')[0]).toBe('heurisko');
    expect(grafias('οὐρανός', 'ouranos', 'griego')[0]).toBe('ouranós');
    expect(grafias('ἄγγελος', 'aggelos', 'griego')[0]).toBe('angelos');
    expect(grafias('ῥῆμα', 'rhēma', 'griego')[0]).toBe('rhema');
  });
  it('hebreo: j y h en lugar de ch', () => {
    expect(grafias('חֶסֶד', 'chesed', 'hebreo')).toEqual(['jesed', 'hesed']);
    expect(grafias('שָׁלוֹם', 'shalom', 'hebreo')).toEqual([]);
  });
});
