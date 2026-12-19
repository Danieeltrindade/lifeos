import { beforeEach, describe, expect, it } from 'vitest';
import { HIDDEN_SECTIONS_KEY, readHiddenSections, writeHiddenSections } from './sections';

describe('blocos escondidos do dashboard', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  it('grava e lê só ids conhecidos', () => {
    writeHiddenSections(new Set(['goals', 'recs']));
    expect([...readHiddenSections()].sort()).toEqual(['goals', 'recs']);
    window.localStorage.setItem(HIDDEN_SECTIONS_KEY, JSON.stringify(['goals', 'xss', 3]));
    expect([...readHiddenSections()]).toEqual(['goals']);
  });
  it('valor inválido volta ao padrão (nada escondido)', () => {
    window.localStorage.setItem(HIDDEN_SECTIONS_KEY, '{oops');
    expect(readHiddenSections().size).toBe(0);
  });
});
