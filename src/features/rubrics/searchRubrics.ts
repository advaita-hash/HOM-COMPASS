import { matchesAll, termsOf } from '../materia-medica/textSearch';

// ---------------------------------------------------------------------------
// Rubric search for the "Rubrics from old text" assistant, over the compact
// Kent repertory file (public/repertory/kent.json). Runs on the server
// (api/rubrics.ts); kept free of browser and Vite APIs.
// ---------------------------------------------------------------------------

/** The parts of public/repertory/kent.json this needs. A rubric's id is k + its position. */
export interface CompactKent {
  chapters: string[];
  rubrics: [string, [number, number][]][];
}

export interface RubricHit {
  id: string;
  rubric: string;
  remedies: number;
}

/** Rubrics returned per search at most: enough to choose from, small enough to read. */
const MAX = 25;

/**
 * Rubrics of one chapter whose text contains every keyword (any order; a keyword
 * also matches its other spellings and old or modern names, as in the app's search).
 * General rubrics come first: fewer comma-separated parts, then shorter text.
 */
export function searchRubrics(kent: CompactKent, chapter: string, keywords: string[]): RubricHit[] {
  const terms = keywords.flatMap((k) => termsOf(k)).filter((t) => t.length >= 2);
  const prefix = `${chapter.toLowerCase()}, `;
  const hits: (RubricHit & { parts: number })[] = [];
  kent.rubrics.forEach(([rubric, remedies], i) => {
    if (!rubric.toLowerCase().startsWith(prefix)) return;
    // the chapter name itself is not a keyword match ("Head" matching "head")
    if (terms.length && !matchesAll(rubric.slice(prefix.length), terms)) return;
    hits.push({ id: `k${i}`, rubric, remedies: remedies.length, parts: rubric.split(',').length });
  });
  return hits
    .sort((a, b) => a.parts - b.parts || a.rubric.length - b.rubric.length)
    .slice(0, MAX)
    .map(({ parts: _parts, ...h }) => h);
}

/** The rubric with this id, if its text is exactly this (so nothing invented reaches the user). */
export function verbatimRubric(kent: CompactKent, id: string, text: string): RubricHit | null {
  const m = /^k(\d+)$/.exec(id);
  const entry = m ? kent.rubrics[Number(m[1])] : undefined;
  return entry && entry[0] && entry[0] === text ? { id, rubric: entry[0], remedies: entry[1].length } : null;
}
