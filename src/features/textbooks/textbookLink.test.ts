import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type TextbookTerms, indexKey, linkFromIndex, termKey, topicOf } from './textbookLink';

const index: TextbookTerms = JSON.parse(fs.readFileSync('public/textbook-terms.json', 'utf8'));

describe('textbook link from selected words', () => {
  it('takes a word or short term, not a passage', () => {
    expect(topicOf('  Oedema, ')).toBe('Oedema');
    expect(topicOf('of')).toBeNull();
    expect(topicOf('one two three four five six')).toBeNull();
  });

  it('looks a selection up as the cross-index stored it', () => {
    expect(termKey('Hæmorrhoids.')).toBe('haemorrhoids');
    expect(termKey('  Whooping   cough ')).toBe('whooping cough');
    // a single word in any case; a phrase whole, with its capitals
    expect(indexKey('Gout.')).toBe('gout');
    expect(indexKey('  Herpes   zoster, ')).toBe('Herpes zoster');
  });

  it('links a phrase whole, with the capitals the reference book prints', () => {
    // Boericke prints "typhoid fever"; the textbook heading is "Typhoid fever"
    expect(linkFromIndex(index, 'typhoid fever')).toBe('/textbooks?book=microbiology&q=typhoid+fever');
    expect(linkFromIndex(index, 'diabetes mellitus')).toContain('book=pathology');
    expect(linkFromIndex(index, 'TYPHOID FEVER')).toBeNull();
    expect(linkFromIndex(index, 'Typhoid FEVER')).toBeNull(); // no book prints it so
    // never from a word of a longer heading ("Lower respiratory tract" does not make "lower" a topic)
    expect(linkFromIndex(index, 'lower')).toBeNull();
  });

  it('links reference-book words to the textbook that covers them', () => {
    expect(linkFromIndex(index, 'Metastasis')).toBe('/textbooks?book=pathology&q=Metastasis');
    expect(linkFromIndex(index, 'Hæmorrhoids')).toBe('/textbooks?book=pathology&q=H%C3%A6morrhoids');
    expect(linkFromIndex(index, 'tetanus')).toBe('/textbooks?book=microbiology&q=tetanus');
    expect(linkFromIndex(index, 'dropsy')).toContain('book=pathology'); // an old name, via oedema
    for (const w of ['gout', 'Influenza', 'acne']) expect(linkFromIndex(index, w), w).toContain('book='); // scripts/textbook/also-topics.txt
    expect(linkFromIndex(index, 'extremely')).toBeNull(); // mentioned in passing is not covered
    for (const w of ['normally', 'total', 'window']) expect(linkFromIndex(index, w)).toBeNull(); // everyday words that are headings
    expect(linkFromIndex(undefined, 'Metastasis')).toBeNull();
  });
});
