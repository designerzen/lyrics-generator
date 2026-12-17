import { describe, expect, it } from 'vitest';
import { hyphenate, lineSyllables, stressPattern, syllableCount } from '../src/phonetics.js';
import { article, pastTense, presentParticiple, thirdPerson } from '../src/inflect.js';

describe('syllableCount', () => {
  const cases: Record<string, number> = {
    night: 1, home: 1, love: 1, loved: 1, lives: 1, fire: 1, rain: 1, eyes: 1, through: 1,
    candle: 2, roses: 2, wanted: 2, river: 2, golden: 2, heartbeat: 2, tonight: 2, alone: 2, being: 2, going: 2, lion: 2,
    someone: 2, somewhere: 2, ocean: 2, silence: 2, morning: 2, quiet: 2, lady: 2,
    forever: 3, beautiful: 3, piano: 3, violin: 3, remember: 3, happier: 3, stadium: 3, radio: 3, emotion: 3,
    celebration: 4, everybody: 4,
  };
  for (const [word, count] of Object.entries(cases)) it(`${word} → ${count}`, () => expect(syllableCount(word)).toBe(count));

  it('counts lines and hyphenated chants', () => {
    expect(lineSyllables("I can't stop dreaming, baby")).toBe(7);
    expect(lineSyllables('oh-oh, we sing the blues')).toBe(6);
  });
});

describe('hyphenate', () => {
  it('always returns as many pieces as syllables, rebuilding the word', () => {
    for (const word of ['forever', 'somewhere', 'outlast', 'piano', 'being', 'candle', 'celebration', 'heartbeat', 'everything', 'beautiful', 'tonight']) {
      const pieces = hyphenate(word);
      expect(pieces.join('')).toBe(word);
      expect(pieces.length).toBe(syllableCount(word));
    }
  });
  it('splits compounds and consonant clusters where singers do', () => {
    expect(hyphenate('somewhere')).toEqual(['some', 'where']);
    expect(hyphenate('outlast')).toEqual(['out', 'last']);
    expect(hyphenate('piano')).toEqual(['pi', 'a', 'no']);
  });
});

describe('stress', () => {
  it('puts weak syllables on function words and unstressed prefixes', () => {
    expect(stressPattern('the')).toEqual([0]);
    expect(stressPattern('fire')).toEqual([1]);
    expect(stressPattern('river')[0]).toBe(1);
    expect(stressPattern('believe')).toEqual([0, 1]);
    expect(stressPattern('tonight')).toEqual([0, 1]);
    expect(stressPattern('celebration').indexOf(1)).toBe(2);
  });
});

describe('inflection', () => {
  it('conjugates regular and irregular verbs', () => {
    expect(['shine', 'run', 'cry', 'hold', 'dance', 'stop', 'open', 'visit', 'begin'].map(pastTense))
      .toEqual(['shone', 'ran', 'cried', 'held', 'danced', 'stopped', 'opened', 'visited', 'began']);
    expect(['run', 'shine', 'lie', 'hit', 'open', 'see'].map(presentParticiple))
      .toEqual(['running', 'shining', 'lying', 'hitting', 'opening', 'seeing']);
    expect(['go', 'cry', 'wish', 'burn', 'have'].map(thirdPerson)).toEqual(['goes', 'cries', 'wishes', 'burns', 'has']);
    expect([article('hour'), article('umbrella'), article('unicorn'), article('river')]).toEqual(['an', 'an', 'a', 'a']);
  });
});
