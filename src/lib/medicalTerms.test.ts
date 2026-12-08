import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { relatedTerms, spellings } from './medicalTerms';

describe('medical terms', () => {
  it('gives each name to one group only', () => {
    // a name in two groups would silently belong to the last one
    const src = fs.readFileSync('src/lib/medicalTerms.ts', 'utf8');
    const groups = [...src.slice(src.indexOf('const RELATED')).matchAll(/^\s*\[(.+)\],$/gm)].map((m) => m[1]);
    const seen = new Map<string, number>();
    groups.forEach((g, i) => {
      for (const name of g.match(/'[^']+'|"[^"]+"/g) ?? []) {
        for (const s of spellings(name.slice(1, -1))) {
          expect(seen.has(s) ? `${s} is in groups ${seen.get(s)} and ${i}` : '').toBe('');
          seen.set(s, i);
        }
      }
    });
    expect(groups.length).toBeGreaterThan(200);
  });

  it('links old names to modern ones and back', () => {
    expect(relatedTerms('hydrophobia')).toContain('rabies');
    expect(relatedTerms('rabies')).toContain('hydrophobia');
    expect(relatedTerms('lying-in')).toContain('puerperium');
    expect(relatedTerms('aneurism')).toEqual([]); // a spelling, not a group
    expect(spellings('aneurism')).toContain('aneurysm');
  });
});
