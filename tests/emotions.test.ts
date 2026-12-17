import { describe, it, expect } from 'vitest';
import { FAMILIES } from 'audiobus-input-composer';
import { EMOTION_LEXICON } from '../src/lexicon/emotions.js';
import type { EmotionTier } from '../src/lexicon/types.js';

const LABELS: Record<string, string[]> = {
  joy: ['Serenity', 'Joy', 'Ecstasy'],
  trust: ['Acceptance', 'Trust', 'Admiration'],
  fear: ['Apprehension', 'Fear', 'Terror'],
  surprise: ['Distraction', 'Surprise', 'Amazement'],
  sadness: ['Pensiveness', 'Sadness', 'Grief'],
  disgust: ['Boredom', 'Disgust', 'Loathing'],
  anger: ['Annoyance', 'Anger', 'Rage'],
  anticipation: ['Interest', 'Anticipation', 'Vigilance'],
};

const WORD = /^[a-z]+$/;
const PHRASE = /^[a-z' ,-]+$/;

const SINGLE_WORD_LISTS = ['images', 'abstracts', 'adjectives', 'verbs'] as const;
const MINIMUMS: Record<keyof Omit<EmotionTier, 'label'>, number> = {
  images: 14,
  abstracts: 10,
  adjectives: 12,
  verbs: 12,
  idioms: 8,
  similes: 8,
};

const noDuplicates = (list: string[]) => new Set(list).size === list.length;

describe('EMOTION_LEXICON', () => {
  it('has all 8 families, each with a matching family field', () => {
    expect(Object.keys(EMOTION_LEXICON).sort()).toEqual([...FAMILIES].sort());
    for (const family of FAMILIES) {
      expect(EMOTION_LEXICON[family].family).toBe(family);
    }
  });

  for (const family of FAMILIES) {
    const lex = EMOTION_LEXICON[family];

    describe(family, () => {
      it('has exactly 3 tiers with the expected labels', () => {
        expect(lex.tiers).toHaveLength(3);
        expect(lex.tiers.map((t) => t.label)).toEqual(LABELS[family]);
      });

      it('meets the minimum counts', () => {
        for (const tier of lex.tiers) {
          for (const [key, min] of Object.entries(MINIMUMS)) {
            const list = tier[key as keyof typeof MINIMUMS];
            expect(list.length, `${tier.label} ${key}`).toBeGreaterThanOrEqual(min);
          }
        }
        expect(lex.themes.length).toBeGreaterThanOrEqual(10);
        expect(lex.atmosphere.length).toBeGreaterThanOrEqual(10);
      });

      it('keeps single-word lists to lowercase single words', () => {
        for (const tier of lex.tiers) {
          for (const key of SINGLE_WORD_LISTS) {
            for (const word of tier[key]) {
              expect(word, `${tier.label} ${key}`).toMatch(WORD);
            }
          }
        }
      });

      it('keeps idioms and similes to plain lowercase phrases', () => {
        for (const tier of lex.tiers) {
          for (const idiom of tier.idioms) {
            expect(idiom, `${tier.label} idiom`).toMatch(PHRASE);
          }
          for (const simile of tier.similes) {
            expect(simile, `${tier.label} simile`).toMatch(PHRASE);
            expect(simile.startsWith('like ') || simile.startsWith('as '), `${tier.label}: ${simile}`).toBe(true);
          }
        }
      });

      it('has no duplicates inside any one list', () => {
        for (const tier of lex.tiers) {
          for (const key of ['images', 'abstracts', 'adjectives', 'verbs', 'idioms', 'similes'] as const) {
            expect(noDuplicates(tier[key]), `${tier.label} ${key}`).toBe(true);
          }
        }
        expect(noDuplicates(lex.themes)).toBe(true);
        expect(noDuplicates(lex.atmosphere)).toBe(true);
      });
    });
  }
});
