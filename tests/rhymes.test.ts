import { describe, it, expect } from 'vitest';
import { RHYME_FAMILIES } from '../src/lexicon/rhymes.js';

const VOWELS = ['AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW'];

/** Eye-rhymes that look alike but must never share a family. */
const EYE_RHYMES: [string, string][] = [
  ['love', 'move'],
  ['heart', 'hurt'],
  ['said', 'maid'],
  ['food', 'good'],
  ['own', 'down'],
  ['great', 'eat'],
  ['war', 'far'],
];

const bareWords = (words: string[]) => words.map((w) => w.split('/')[0]);

describe('RHYME_FAMILIES', () => {
  it('has at least 150 families', () => {
    expect(RHYME_FAMILIES.length).toBeGreaterThanOrEqual(150);
  });

  it('has unique ids', () => {
    const ids = RHYME_FAMILIES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives every family at least 8 words', () => {
    for (const f of RHYME_FAMILIES) {
      expect(f.words.length, f.id).toBeGreaterThanOrEqual(8);
    }
  });

  it('writes every entry as lowercase word/pos', () => {
    for (const f of RHYME_FAMILIES) {
      for (const w of f.words) {
        expect(w, `${f.id}: ${w}`).toMatch(/^[a-z]+\/(n|v|a|x)$/);
      }
    }
  });

  it('does not repeat a word within a family', () => {
    for (const f of RHYME_FAMILIES) {
      const bare = bareWords(f.words);
      expect(new Set(bare).size, f.id).toBe(bare.length);
    }
  });

  it('uses only allowed vowel codes', () => {
    for (const f of RHYME_FAMILIES) {
      expect(VOWELS, f.id).toContain(f.vowel);
    }
  });

  it('never puts known eye-rhyme pairs in one family', () => {
    for (const f of RHYME_FAMILIES) {
      const bare = new Set(bareWords(f.words));
      for (const [a, b] of EYE_RHYMES) {
        expect(bare.has(a) && bare.has(b), `${f.id}: ${a}+${b}`).toBe(false);
      }
    }
  });
});
