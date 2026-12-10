import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findRubricsForPhrase } from './rubricFinder';
import type { Repertory } from './types';

// The full Kent repertory, with only what the finder reads (ids, chapters, rubric text).
const compact: { chapters: string[]; rubrics: [string, unknown][] } = JSON.parse(fs.readFileSync('public/repertory/kent.json', 'utf8'));
const kent: Repertory = {
  id: 'kent', title: '', author: '', source: '', chapters: compact.chapters, rubricCount: compact.rubrics.length,
  rubrics: compact.rubrics.map(([rubric], i) => ({ id: `k${i}`, chapter: rubric.split(', ')[0], rubric, remedies: [] })),
};
const first = (phrase: string) => findRubricsForPhrase(kent, phrase)[0]?.rubric.rubric;

describe('symptom words in the repertory’s own spelling', () => {
  it('finds diarrhea rubrics from lay and British words', () => {
    expect(first('loose motions')).toMatch(/^Rectum, diarrhea/);
    expect(first('the runs')).toMatch(/^Rectum, diarrhea/);
    expect(first('diarrhoea in the morning')).toMatch(/^Rectum, diarrhea.*morning/);
  });

  it('still matches words Kent spells the same way', () => {
    expect(first('diarrhea in the morning')).toMatch(/^Rectum, diarrhea.*morning/);
  });
});
