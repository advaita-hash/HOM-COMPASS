import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type CompactKent, searchRubrics, verbatimRubric } from './searchRubrics';

const kent: CompactKent = JSON.parse(fs.readFileSync('public/repertory/kent.json', 'utf8'));
const texts = (chapter: string, keywords: string[]) => searchRubrics(kent, chapter, keywords).map((h) => h.rubric);

describe('searchRubrics', () => {
  it('finds rubrics in one chapter with every keyword, general ones first', () => {
    const r = texts('Head', ['pain', 'occiput', 'motion']);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((t) => t.startsWith('Head, ') && /occiput/i.test(t) && /motion/i.test(t))).toBe(true);
    expect(r[0].split(',').length).toBeLessThanOrEqual(r.at(-1)!.split(',').length);
  });

  it('matches old and modern names', () => {
    expect(texts('Eye', ['lachrymation'])[0]).toBe('Eye, lachrymation');
    expect(texts('Mind', ['melancholia']).length).toBeGreaterThan(0); // via melancholy / depression
  });

  it('does not match the chapter name itself, and caps the list', () => {
    expect(texts('Head', ['head']).every((t) => /head/i.test(t.slice('Head, '.length)))).toBe(true);
    expect(searchRubrics(kent, 'Mind', ['anxiety']).length).toBe(25);
  });

  it('accepts a rubric only by its id and exact text', () => {
    const [hit] = searchRubrics(kent, 'Eye', ['lachrymation']);
    expect(verbatimRubric(kent, hit.id, hit.rubric)).toEqual(hit);
    expect(verbatimRubric(kent, hit.id, 'Eye, lachrymation, profuse')).toBeNull();
    expect(verbatimRubric(kent, 'k999999', hit.rubric)).toBeNull();
    expect(verbatimRubric(kent, 'x1', hit.rubric)).toBeNull();
  });
});
