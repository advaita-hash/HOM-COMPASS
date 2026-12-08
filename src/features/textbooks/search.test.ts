import { describe, expect, it } from 'vitest';
import { findTopic } from './search';
import type { Textbook } from './types';

// A made-up book in the packed shape (real textbooks are not in the repository).
const book: Textbook = {
  id: 't', title: 'Test Pathology', author: 'A. Author',
  chapters: [{ n: 1, title: 'Fluids' }, { n: 2, title: 'The Liver' }],
  paths: [
    ['DISTURBANCES OF BODY WATER'],
    ['DISTURBANCES OF BODY WATER', 'OEDEMA', 'DEFINITION AND TYPES'],
    ['DISTURBANCES OF BODY WATER', 'OEDEMA', 'PATHOGENESIS'],
    ['JAUNDICE'],
    ['COAGULATION', 'DISSEMINATED INTRAVASCULAR COAGULATION (DIC)'],
  ],
  blocks: [
    { c: 1, p: '79', h: 0, t: 'Water makes up most of the body. Oedema is discussed below.' },
    { c: 1, p: '80', h: 1, t: 'Oedema is defined as too much fluid lying in the spaces between cells.' },
    { c: 1, p: '81', h: 2, t: 'Several mechanisms produce oedema.' },
    { c: 1, p: '81', h: 2, l: 'Brown induration', t: 'of the lungs follows long-standing venous congestion.' },
    { c: 2, p: '120', h: 3, t: 'Jaundice is yellow pigmentation of the skin. Oedema of the legs may accompany liver failure.' },
    { c: 2, p: '130', h: 4, t: 'DIC is a thrombo-haemorrhagic disorder.' },
  ],
  index: [['Oedema', '80-7'], ['Oedema: cardiac', '84'], ['Jaundice', '120']],
};
const pages = (ids: number[]) => ids.map((i) => book.blocks[i].p);

describe('findTopic', () => {
  it('puts the definition first and lists the other mentions', () => {
    const r = findTopic(book, 'oedema');
    expect(pages(r.defined)[0]).toBe('80');
    expect(pages(r.mentions)).toEqual(expect.arrayContaining(['79', '120']));
    expect(r.sections[0].path).toEqual(['DISTURBANCES OF BODY WATER', 'OEDEMA']);
    expect(r.sections[0].count).toBe(3);
  });

  it('finds the definition by the modern spelling and by the old name', () => {
    expect(pages(findTopic(book, 'edema').defined)[0]).toBe('80');
    // no heading says "dropsy": the definition comes through its modern name
    const old = findTopic(book, 'dropsy');
    expect(old.via).toBe('oedema');
    expect(pages(old.defined)[0]).toBe('80');
  });

  it('falls back to the related name the book heads a section with', () => {
    const tb: Textbook = {
      ...book,
      paths: [['COMPLEMENT'], ['TUBERCULOSIS']],
      blocks: [
        { c: 1, p: '10', h: 0, t: 'Consumption of complement is measured in the test.' },
        { c: 1, p: '20', h: 1, t: 'Tuberculosis is a chronic infection caused by mycobacteria.' },
      ],
      index: [],
    };
    expect(findTopic(tb, 'phthisis')).toMatchObject({ via: 'tuberculosis', defined: [1] });
  });

  it('takes a bold opening term as the topic', () => {
    expect(pages(findTopic(book, 'brown induration').defined)).toEqual(['81']);
  });

  it('does not rank a word that only contains the term', () => {
    const r = findTopic(book, 'DIC');
    expect(pages(r.defined)).toEqual(['130']);
    expect(r.sections.map((s) => s.path.at(-1))).toEqual(['DISSEMINATED INTRAVASCULAR COAGULATION (DIC)']);
  });

  it('treats a chapter title as a heading', () => {
    expect(findTopic(book, 'liver').sections[0]).toMatchObject({ path: ['The Liver'], first: 4, count: 2 });
  });

  it('returns nothing for a very short or empty query', () => {
    expect(findTopic(book, 'a')).toEqual({ defined: [], sections: [], mentions: [] });
  });
});
