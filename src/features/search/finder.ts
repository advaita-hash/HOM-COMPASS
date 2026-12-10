import { spellings } from '../../lib/medicalTerms';

/** Where a search was found in a text: [index, length], or null. */
export type Finder = (text: string) => [number, number] | null;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * What a search box looks for (Search and Repertory screens).
 * One word: in every spelling, any capitals, anywhere ("diarrhoea" finds "Diarrhea").
 * Several words: that whole phrase as typed, with the same capitals, never inside a
 * longer word ("loose stool" finds "loose stool", not "Loose stool" or "loose stools").
 */
export function finderOf(query: string): Finder {
  const q = query.trim().replace(/\s+/g, ' ');
  if (!q.includes(' ')) {
    const alts = spellings(q.toLowerCase());
    return (text) => {
      const low = text.toLowerCase();
      let best: [number, number] | null = null;
      for (const s of alts) {
        const i = low.indexOf(s);
        if (i >= 0 && (!best || i < best[0])) best = [i, s.length];
      }
      return best;
    };
  }
  // group 1 is the character before the phrase (no lookbehind: older Safari lacks it)
  const re = new RegExp(`(^|[^\\p{L}\\d])(${spellings(q).map((s) => esc(s).replace(/ /g, '\\s+')).join('|')})(?![\\p{L}\\d])`, 'u');
  return (text) => {
    const m = re.exec(text);
    return m ? [m.index + m[1].length, m[2].length] : null;
  };
}
