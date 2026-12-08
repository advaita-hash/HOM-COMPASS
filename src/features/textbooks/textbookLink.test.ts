import { describe, expect, it } from 'vitest';
import { textbookLink, topicOf } from './textbookLink';
import type { Textbook } from './types';

const book = (id: string, t: string, heading: string): Textbook => ({
  id, title: id, author: 'A', chapters: [{ n: 1, title: 'One' }], paths: [[heading]], index: [],
  blocks: [{ c: 1, p: '1', h: 0, t }],
});
const patho = book('pathology', 'Oedema is defined as too much fluid between cells.', 'OEDEMA');
const micro = book('microbiology', 'Oedema may follow some infections.', 'INFECTION');

describe('textbook link from selected words', () => {
  it('takes a word or short term, not a passage', () => {
    expect(topicOf('  Oedema, ')).toBe('Oedema');
    expect(topicOf('of')).toBeNull();
    expect(topicOf('one two three four five six')).toBeNull();
  });

  it('opens the book that defines the topic, and nothing when no book mentions it', () => {
    expect(textbookLink([patho, micro], 'oedema')).toBe('/textbooks?book=pathology&q=oedema');
    expect(textbookLink([micro, undefined], 'dropsy')).toBe('/textbooks?book=microbiology&q=dropsy'); // via oedema
    expect(textbookLink([patho, micro], 'Pulsatilla')).toBeNull();
    expect(textbookLink([undefined, undefined], 'oedema')).toBeNull();
  });
});
