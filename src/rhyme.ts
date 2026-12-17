import { RHYME_FAMILIES } from './lexicon/rhymes.js';
import type { EndPos, RhymeFamily, RhymePos } from './lexicon/types.js';
import { normalizeWord } from './phonetics.js';

export interface RhymeWord { word: string; pos: RhymePos; family: RhymeFamily }

/** The rhyming dictionary, indexed by word, family id and stressed vowel. */
export class RhymeDictionary {
  readonly families: readonly RhymeFamily[];
  private byId = new Map<string, RhymeFamily>();
  private byWord = new Map<string, RhymeWord[]>();
  private byVowel = new Map<string, RhymeFamily[]>();
  private entries = new Map<string, RhymeWord[]>();

  constructor(families: readonly RhymeFamily[] = RHYME_FAMILIES) {
    this.families = families;
    for (const family of families) {
      this.byId.set(family.id, family);
      const list = this.byVowel.get(family.vowel) ?? [];
      list.push(family);
      this.byVowel.set(family.vowel, list);
      const words: RhymeWord[] = family.words.map(entry => {
        const [word, pos] = entry.split('/') as [string, RhymePos];
        return { word, pos, family };
      });
      this.entries.set(family.id, words);
      for (const w of words) this.byWord.set(w.word, [...(this.byWord.get(w.word) ?? []), w]);
    }
  }

  family(id: string): RhymeFamily | undefined { return this.byId.get(id); }
  words(family: RhymeFamily, pos?: EndPos): RhymeWord[] {
    const all = this.entries.get(family.id) ?? [];
    return pos ? all.filter(w => w.pos === pos) : all;
  }
  /** Families sharing the stressed vowel: assonance for rap, dance and dream-pop slant rhymes. */
  slantFamilies(family: RhymeFamily): RhymeFamily[] {
    return (this.byVowel.get(family.vowel) ?? []).filter(f => f !== family);
  }

  /**
   * The family a word rhymes in. Known words come straight from the dictionary; unknown words
   * ("starlight", "heartache") match the family word sharing their longest ending.
   */
  familyOf(word: string): RhymeFamily | undefined {
    const w = normalizeWord(word).replace(/'/g, '');
    if (!w) return undefined;
    const exact = this.byWord.get(w);
    if (exact?.length) return exact[0].family;
    let best: { family: RhymeFamily; length: number } | undefined;
    for (const [known, list] of this.byWord) {
      const length = commonSuffix(w, known);
      // The shared ending must reach back past the last vowel to be a rhyme, not just an "-s".
      if (length >= 3 && /[aeiouy]/.test(w.slice(-length)) && (!best || length > best.length)) best = { family: list[0].family, length };
    }
    return best?.family;
  }

  rhymes(a: string, b: string, slant = false): boolean {
    const fa = this.familyOf(a), fb = this.familyOf(b);
    if (!fa || !fb) return false;
    return fa === fb || (slant && fa.vowel === fb.vowel);
  }
}

function commonSuffix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}

let shared: RhymeDictionary | undefined;
export function rhymeDictionary(): RhymeDictionary { return (shared ??= new RhymeDictionary()); }
