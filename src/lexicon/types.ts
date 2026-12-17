import type { EmotionFamily } from 'audiobus-input-composer';

/** Parts of speech a rhyme word can take at the end of a line. */
export type EndPos = 'n' | 'v' | 'a';
/** Dictionary tag: `x` marks words recognised at the end of fixed phrases but never placed by a slot. */
export type RhymePos = EndPos | 'x';

/**
 * A perfect-rhyme family: every word shares the stressed vowel and everything after it.
 * Words are written `word/pos`, e.g. `night/n`, `fight/v`, `bright/a`. Verbs are base forms
 * ("I can't sleep", "we're gonna rise"). A word may appear once per family, with one pos.
 */
export interface RhymeFamily {
  /** Stable id, the spelled rime, e.g. `ight`, `ever`, `ation`. */
  id: string;
  /** ARPAbet-style stressed vowel shared by slant-rhyme families, e.g. `AY`, `EH`, `OW`. */
  vowel: string;
  words: string[];
}

/** Words for one Plutchik intensity tier (Serenity / Joy / Ecstasy, etc.). */
export interface EmotionTier {
  label: string;
  /** Concrete, singable nouns usable after "the": `candle`, `river`, `storm`. Singular. */
  images: string[];
  /** Abstract nouns usable without an article: `hope`, `sorrow`, `freedom`. */
  abstracts: string[];
  /** Adjectives usable after "so"/"I feel": `golden`, `restless`. */
  adjectives: string[];
  /** Base-form verbs that work with I/we/you: `shine`, `tremble`, `run`. */
  verbs: string[];
  /** Whole idioms or stock phrases, written to end a line: `wear my heart on my sleeve`. */
  idioms: string[];
  /** Similes / analogies beginning with "like" or "as": `like a moth to a flame`. */
  similes: string[];
}

export interface EmotionLexicon {
  family: EmotionFamily;
  /** Index 0 = mild, 1 = basic, 2 = intense (matches the composer's intensity tiers 1–3). */
  tiers: [EmotionTier, EmotionTier, EmotionTier];
  /** Song subjects this feeling tends to circle: `homecoming`, `first light`. */
  themes: string[];
  /** Weather, season and time-of-day words that colour this feeling: `dawn`, `summer rain`. */
  atmosphere: string[];
}
