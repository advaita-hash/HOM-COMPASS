import ABBREV from '../data/remedyAbbrev.json';

// ---------------------------------------------------------------------------
// Repertory remedy lookup from whatever a person (or a book) calls it.
//
// The key is the repertory (Kent / OOREP) remedy name. It can be reached by
// its full name ("Nux Vomica"), its Kentian abbreviation ("Nux-v."), an
// alternative name, a classic spelling ("Kali Bichromicum" for "Kalium
// Bichromicum"), or an everyday short name ("Pulsatilla", "Nat mur").
//
// Shared by the remedy profile (/remedy/:name) and the notepad's remedy keys,
// so a remedy has one identity across the app.
// ---------------------------------------------------------------------------

/** Repertory name → [Kentian abbreviation, alternative names?]. */
export const REMEDY_TABLE = ABBREV as unknown as Record<string, [string] | [string, string[]]>;

const SAME: Record<string, string> = { kali: 'kalium', natrum: 'natrium', platina: 'platinum', china: 'cinchona' };
const key = (s: string) =>
  s
    .toLowerCase()
    // ligatures don't decompose under NFKD ("Asafœtida", "Pæonia")
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => SAME[w] ?? w)
    .join(' ');

/** Lookup by full name, abbreviation (with or without its dots) or alternative name. */
const INDEX = (() => {
  const m = new Map<string, string>();
  for (const [name, [abbr, alts = []]] of Object.entries(REMEDY_TABLE)) {
    for (const k of [abbr, name, ...alts]) if (!m.has(key(k))) m.set(key(k), name);
  }
  return m;
})();

/** Everyday short names whose prefix match would otherwise be a toss-up. */
const COMMON: Record<string, string> = {
  nux: 'Nux Vomica',
  merc: 'Mercurius Solubilis',
  mercurius: 'Mercurius Solubilis',
};

/** Every spelling of each remedy as word lists, for word-prefix matching. */
const SPELLINGS = Object.entries(REMEDY_TABLE).flatMap(([name, [abbr, alts = []]]) =>
  [name, ...alts].map((s) => ({ name, abbr, words: key(s).split(' ') })),
);

/**
 * Common names: "Pulsatilla", "Arsenicum", "Nat mur", "Calc carb", "Rhus tox".
 * Each typed word must start the matching word of a full name, in order. When
 * several remedies fit, the classic polychrest wins — the one with the plain
 * Kentian abbreviation ("Puls." over "Puls-n.", "Ars." over "Ars-i.").
 */
function resolveCommon(k: string): RemedyMatch | undefined {
  if (COMMON[k] && REMEDY_TABLE[COMMON[k]]) return { name: COMMON[k], how: 'common' };
  const typed = k.split(' ').filter(Boolean);
  if (!typed.length) return undefined;
  const hits = SPELLINGS.filter(
    (s) => s.words.length >= typed.length && typed.every((w, i) => s.words[i].startsWith(w)),
  );
  if (!hits.length) return undefined;
  hits.sort(
    (a, b) =>
      Number(a.abbr.includes('-')) - Number(b.abbr.includes('-')) ||
      a.words.length - b.words.length ||
      a.abbr.length - b.abbr.length ||
      a.name.localeCompare(b.name),
  );
  return { name: hits[0].name, how: 'prefix' };
}

export interface RemedyMatch {
  /** Repertory name. */
  name: string;
  /**
   * exact: a full name, abbreviation or alternative name; common: one of the
   * everyday short names above; prefix: the best word-prefix guess.
   */
  how: 'exact' | 'common' | 'prefix';
}

/** resolveRemedy, also saying how sure the match is. */
export function resolveRemedyMatch(param: string): RemedyMatch | undefined {
  const k = key(param);
  const exact = INDEX.get(k) ?? INDEX.get(key(param.replace(/\./g, '')));
  if (exact) return { name: exact, how: 'exact' };
  return resolveCommon(k) ?? resolveCommon(key(param.replace(/\./g, '')));
}

/** The repertory remedy a name, abbreviation or common name refers to, if any. */
export function resolveRemedy(param: string): string | undefined {
  return resolveRemedyMatch(param)?.name;
}

/** A remedy named in running text: text.slice(start, end) is the name as written. */
export interface RemedyMention {
  start: number;
  end: number;
  /** Repertory name. */
  name: string;
}

/** Words as written: letters, inner hyphens or apostrophes, and an abbreviation's dot. */
const WORD_RE = /[A-Za-zÀ-ÖØ-öø-ÿœæŒÆ][A-Za-zÀ-ÖØ-öø-ÿœæŒÆ'-]*\.?/g;

/** Lookup by full name or alternative name only: a written abbreviation must keep its dot. */
const NAMES = (() => {
  const m = new Map<string, string>();
  for (const [name, [, alts = []]] of Object.entries(REMEDY_TABLE)) for (const k of [name, ...alts]) if (!m.has(key(k))) m.set(key(k), name);
  return m;
})();

/** Full names by their first word ("calcarea" → the Calcareas). */
const BY_FIRST_WORD = (() => {
  const m = new Map<string, string[]>();
  for (const n of Object.keys(REMEDY_TABLE)) {
    const w = key(n).split(' ')[0];
    m.set(w, [...(m.get(w) ?? []), n]);
  }
  return m;
})();

/** First words of full names that are, in running text, mostly ordinary words. */
const NOT_ALONE = new Set(['cancer', 'malaria', 'serum', 'dreaming']);

/**
 * One written word: a name ("Sulphur"), a dotted abbreviation ("Ign.", "Nux-v.") or a full name's whole first word ("Pulsatilla").
 * In brackets an undotted abbreviation counts too: Boericke writes "( Caust )".
 */
function singleWord(w: string, bracketed: boolean): string | undefined {
  const bare = w.replace(/\.$/, '');
  const k = key(bare);
  const abbr = w.endsWith('.') || bracketed ? INDEX.get(key(w)) ?? INDEX.get(k) : undefined;
  if (abbr) return abbr;
  // a dot that ends a sentence ("like Pulsatilla.") falls through to the plain word
  // short undotted words ("Sol", "Uva", "Op") are too often ordinary words
  if (bare.length < 4) return undefined;
  const full = NAMES.get(k);
  if (full) return full;
  if (bare.length < 5 || NOT_ALONE.has(k)) return undefined;
  if (COMMON[k]) return COMMON[k];
  // the whole first word of a full name, not just its start ("Pulsatilla", not "Puls"); where
  // several remedies start with it, only the one with a plain abbreviation ("Calc." of the
  // Calcareas); a tie ("Crotalus": Crot-c., Crot-h.) is left unlinked rather than guessed
  const named = BY_FIRST_WORD.get(k) ?? [];
  const plain = named.filter((n) => !REMEDY_TABLE[n][0].includes('-'));
  return named.length === 1 ? named[0] : plain.length === 1 ? plain[0] : undefined;
}

/** Two or three written words: a full name ("Nux vomica") or its shortened words ("Rhus tox.", "Calc. carb.", "Nat mur"; in brackets also "Phos ac"). */
function severalWords(words: string[], bracketed: boolean): string | undefined {
  const exact = INDEX.get(key(words.join(' ')));
  if (exact) return exact;
  // every shortened word keeps at least 3 letters, so "In the" never reads as a remedy
  if (words.some((w) => w.replace(/\.$/, '').length < (bracketed ? 2 : 3))) return undefined;
  return resolveCommon(key(words.join(' ')))?.name;
}

/**
 * The remedies named in a text, in order and without overlaps, longest
 * reading first: "Nux vomica", "Nux-v.", "Rhus tox.", "Pulsatilla", "Ign.".
 * A name starts with a capital letter, as books and notes write it.
 */
export function findRemedyMentions(text: string): RemedyMention[] {
  const words = [...text.matchAll(WORD_RE)].map((m) => ({ w: m[0], start: m.index!, end: m.index! + m[0].length }));
  // which characters sit inside (round brackets)
  const depth: number[] = [];
  for (let i = 0, d = 0; i < text.length; i++) depth.push(text[i] === '(' ? ++d : text[i] === ')' ? (d = Math.max(0, d - 1)) : d);
  const out: RemedyMention[] = [];
  for (let i = 0; i < words.length; i++) {
    if (!/^\p{Lu}/u.test(words[i].w)) continue;
    for (let n = 3; n >= 1; n--) {
      const span = words.slice(i, i + n);
      if (span.length < n) continue;
      // words of one name are separated by a single space
      if (span.some((s, j) => j > 0 && text.slice(span[j - 1].end, s.start) !== ' ')) continue;
      const bracketed = depth[span[0].start] > 0;
      const name = n === 1 ? singleWord(span[0].w, bracketed) : severalWords(span.map((s) => s.w), bracketed);
      if (!name) continue;
      // a full stop after a whole word ends the sentence, not an abbreviation ("Sulphur." vs "Sulph.")
      const last = span[n - 1];
      const stop = last.w.endsWith('.') && SPELLINGS.some((s) => s.name === name && s.words.includes(key(last.w)));
      out.push({ start: span[0].start, end: last.end - (stop ? 1 : 0), name });
      i += n - 1;
      break;
    }
  }
  return out;
}
