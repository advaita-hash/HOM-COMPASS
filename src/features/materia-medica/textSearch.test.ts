import { describe, expect, it } from 'vitest';
import { linesOf, matchesAll, relatedOf, termRanges, termsOf } from './textSearch';
import { spellings } from '../../lib/medicalTerms';
import { book } from '../../test/books';

const lines = ['allen', 'boericke', 'farrington', 'tyler'].flatMap((id) => book(id).remedies.flatMap((r) => linesOf(r).map((l) => l.text)));
const count = (q: string) => lines.filter((l) => matchesAll(l, termsOf(q))).length;
const marked = (text: string, q: string) => termRanges(text, termsOf(q)).map(([a, b]) => text.slice(a, b));

describe('text search across spellings and old names', () => {
  it('finds a word in every spelling the books print', () => {
    // the books print "haemorrhage" and "hæmorrhage", never "hemorrhage"
    expect(count('hemorrhage')).toBeGreaterThan(400);
    expect(count('hemorrhage')).toBe(count('haemorrhage'));
    expect(count('diarrhea')).toBe(count('diarrhoea'));
    expect(spellings('leukorrhea')).toContain('leucorrhoea');
  });

  it('finds old and modern names for one thing', () => {
    expect(count('tuberculosis')).toBeGreaterThan(count('"tuberculosis"') + 100); // + phthisis, consumption
    expect(count('dropsy')).toBeGreaterThan(count('"dropsy"') + 100); // + œdema, anasarca
    expect(count('whooping cough')).toBeGreaterThan(100); // one name, printed "whooping-cough"
    expect(relatedOf(termsOf('dropsy'))).toEqual(expect.arrayContaining(['oedema', 'anasarca']));
  });

  it('keeps quoted words as written', () => {
    expect(count('"hemorrhage"')).toBe(0);
    expect(relatedOf(termsOf('"dropsy"'))).toEqual([]);
  });

  it('matches related names only at the start of a word', () => {
    expect(matchesAll('Parboiled rice agrees', termsOf('furuncle'))).toBe(false);
    expect(matchesAll('Crops of boils on the neck', termsOf('furuncle'))).toBe(true);
  });

  it('highlights what matched, not what was typed', () => {
    expect(marked('Passive hæmorrhage; œdema of feet.', 'hemorrhage dropsy')).toEqual(['hæmorrhage', 'œdema']);
    expect(matchesAll('Passive hæmorrhage; œdema of feet.', termsOf('hemorrhage dropsy'))).toBe(true);
  });

  it('still needs every word', () => {
    expect(matchesAll('Worse from cold air', termsOf('worse cold'))).toBe(true);
    expect(matchesAll('Worse from warm air', termsOf('worse cold'))).toBe(false);
  });
});
