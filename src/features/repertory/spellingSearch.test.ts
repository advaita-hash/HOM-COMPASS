import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { finderOf } from '../search/finder';

// The Repertory and Search screens filter with finderOf(query).
const kent: { rubrics: [string, unknown][] } = JSON.parse(fs.readFileSync('public/repertory/kent.json', 'utf8'));
const count = (q: string) => {
  const find = finderOf(q);
  return kent.rubrics.filter(([rubric]) => find(rubric) !== null).length;
};

describe('searching for one word', () => {
  it('finds it in either spelling and any capitals', () => {
    expect(count('diarrhoea')).toBe(count('diarrhea'));
    expect(count('diarrhoea')).toBeGreaterThan(400);
    expect(count('Haemorrhoids')).toBeGreaterThan(90);
    expect(count('oedema')).toBeGreaterThan(30);
    expect(finderOf('hemorrhoid')('Hæmorrhoids, bleeding')).toEqual([0, 10]);
  });
});

describe('searching for several words', () => {
  it('finds only that whole phrase, with the same capitals', () => {
    const find = finderOf('loose stool');
    expect(find('Rectum, dragging, during loose stool')).toEqual([25, 11]);
    expect(find('Rectum, dragging, during Loose stool')).toBeNull(); // other capitals
    expect(find('loose stools')).toBeNull(); // inside a longer word
    expect(find('stool, loose')).toBeNull(); // the words apart
    expect(finderOf('loose  stool ')('a loose\nstool.')).toEqual([2, 11]); // spaces and line breaks are one gap
  });

  it('still finds the other spelling of the phrase, also with a capital first letter', () => {
    expect(finderOf('diarrhoea morning')('Rectum, diarrhea morning')).not.toBeNull();
    expect(finderOf('Haemorrhage from bowels')('Hemorrhage from bowels')).toEqual([0, 22]);
    expect(finderOf('Haemorrhage from bowels')('hemorrhage from bowels')).toBeNull(); // capitals still count
    expect(count('diarrhea, morning')).toBeGreaterThan(0);
  });

  it('treats straight and curly apostrophes alike', () => {
    expect(finderOf("king's evil")('the king’s evil')).toEqual([4, 11]);
    expect(finderOf('Bright’s disease')("Bright's disease")).toEqual([0, 16]);
    expect(finderOf("bright's")('Bright’s disease')).toEqual([0, 8]);
  });
});
