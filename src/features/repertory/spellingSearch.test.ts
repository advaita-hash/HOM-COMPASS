import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { spellings } from '../../lib/medicalTerms';

// The Repertory and Search screens filter with `spellings(q)`: a word typed in
// one spelling must find the rubrics and chapters printed in the other.
const kent: { rubrics: [string, unknown][] } = JSON.parse(fs.readFileSync('public/repertory/kent.json', 'utf8'));
const count = (q: string) => {
  const alts = spellings(q);
  return kent.rubrics.filter((r) => alts.some((s) => r[0].toLowerCase().includes(s))).length;
};

describe('searching in either spelling', () => {
  it('finds American-spelled Kent rubrics from British words', () => {
    expect(count('diarrhoea')).toBe(count('diarrhea'));
    expect(count('diarrhoea')).toBeGreaterThan(400);
    expect(count('haemorrhoids')).toBeGreaterThan(90);
    expect(count('oedema')).toBeGreaterThan(30);
  });

  it('finds Boericke’s hæmorrhoid from the American spelling', () => {
    expect(spellings('hemorrhoid')).toContain('hæmorrhoid');
    expect(spellings('anemia')).toContain('anæmia');
  });
});
