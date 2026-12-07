/** One paragraph of a textbook. */
export interface TextbookBlock {
  /** Chapter number. */
  c: number;
  /** Printed page. */
  p: string;
  /** Its heading path: an index into Textbook.paths. */
  h: number;
  /** 1 for a summary box. */
  k?: 1;
  /** Bold term or numbered run-in heading that opens the paragraph. */
  l?: string;
  t: string;
}

/** A textbook as packed by scripts/textbook/pack.py, loaded from private storage. */
export interface Textbook {
  id: string;
  title: string;
  author: string;
  chapters: { n: number; title: string }[];
  /** Heading paths, outermost first ("CHRONIC INFLAMMATION", "DEFINITION AND CAUSES"). */
  paths: string[][];
  blocks: TextbookBlock[];
  /** The book's own back index: [label, pages]. */
  index: [string, string][];
}
