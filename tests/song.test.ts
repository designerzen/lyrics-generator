import { describe, expect, it } from 'vitest';
import { compose, FAMILIES, GENRES, PARTS, type ComposerOptions } from 'audiobus-input-composer';
import { LyricSession, roleFor, writeSong } from '../src/song.js';
import { GENRE_VOICE, VOICES } from '../src/lexicon/voices.js';
import { rhymeDictionary } from '../src/rhyme.js';
import { songToKaraokeMidi, songToLrc, songToText } from '../src/export.js';

const full: Partial<ComposerOptions> = { form: 'song', songLength: 'standard', parts: [...PARTS] };

describe('writeSong across every genre and emotion', () => {
  for (const genre of GENRES) {
    it(genre, () => {
      for (const emotion of FAMILIES) {
        const { song, score } = writeSong({ ...full, seed: `t-${genre}-${emotion}`, genre, emotion, intensity: .66 });
        expect(song.voice).toBe(GENRE_VOICE[genre]);
        expect(song.title.length).toBeGreaterThan(0);
        expect(song.sections).toHaveLength(score.phrases.length);
        for (const [i, section] of song.sections.entries()) {
          const phrase = score.phrases[i];
          const melody = phrase.events.filter(e => e.part === 'melody');
          if (melody.length >= 4) expect(section.lines.length, `${genre}/${emotion}/${section.name}`).toBeGreaterThan(0);
          for (const line of section.lines) {
            expect(line.text).toMatch(/[A-Za-z]/);
            expect(line.text).not.toMatch(/\{|\}|undefined|null/);
            expect(line.syllables.length).toBeGreaterThan(0);
            // Every syllable lies inside its phrase and is sung on a real melody note when it has one.
            for (const s of line.syllables) {
              // A genre's timing feel may sing a hair ahead of the bar.
              expect(s.start).toBeGreaterThanOrEqual(phrase.start - .1);
              expect(s.start).toBeLessThan(phrase.start + phrase.length + 1e-6);
              for (const id of s.noteIds) expect(phrase.events.some(e => e.id === id && (e.part === 'melody' || e.part === 'answer'))).toBe(true);
            }
          }
        }
      }
    });
  }
});

describe('song structure', () => {
  const { song, score } = writeSong({ ...full, seed: 'structure', genre: 'pop', emotion: 'joy', intensity: .66 });

  it('maps the composer arrangement to songwriting roles', () => {
    expect(score.phrases.map(p => roleFor(p, p.index))).toEqual(['intro', 'verse', 'prechorus', 'chorus', 'verse', 'prechorus', 'chorus', 'bridge', 'chorus', 'outro']);
  });

  it('brings the chorus back with the same words, as the music brings back its theme', () => {
    const choruses = song.sections.filter(s => s.role === 'chorus').map(s => s.lines.map(l => l.text));
    expect(choruses.length).toBe(3);
    for (const c of choruses.slice(1)) expect(c.slice(0, 2)).toEqual(choruses[0].slice(0, 2));
    expect(choruses[0][0]).toContain(song.hook.split(' ').at(-1)!);
  });

  it('writes new verses', () => {
    const verses = song.sections.filter(s => s.role === 'verse').map(s => s.lines.map(l => l.text).join('/'));
    expect(verses[0]).not.toEqual(verses[1]);
  });

  it('colours the bridge with a Plutchik dyad', () => {
    expect(song.sections.find(s => s.role === 'bridge')?.dyad).toMatch(/Love|Optimism/);
  });

  it('is deterministic for a seed, and new words leave the music alone', () => {
    const again = writeSong({ ...full, seed: 'structure', genre: 'pop', emotion: 'joy', intensity: .66 });
    expect(songToText(again.song)).toBe(songToText(song));
    const other = writeSong(score, { lyricSeed: 'another' });
    expect(other.score).toBe(score);
    expect(songToText(other.song)).not.toBe(songToText(song));
  });

  it('builds the hook around a theme when given one', () => {
    const themed = writeSong(score, { theme: 'harbour lights' });
    expect(themed.song.title).toBe('Harbour Lights');
    expect(themed.song.sections.find(s => s.role === 'chorus')!.lines[0].text.toLowerCase()).toContain('harbour lights');
  });
});

describe('rhyme', () => {
  it('keeps perfect rhymes in sung voices', () => {
    const dict = rhymeDictionary();
    let checked = 0;
    for (const emotion of FAMILIES) {
      const { song } = writeSong({ ...full, seed: `rhyme-${emotion}`, genre: 'rock', emotion, intensity: .5 });
      expect(VOICES[song.voice].slant).toBe(false);
      for (const section of song.sections) {
        const groups = new Map<string, string[]>();
        for (const line of section.lines) if (line.scheme !== 'X' && line.device !== 'hook') groups.set(line.scheme, [...(groups.get(line.scheme) ?? []), line.endWord]);
        for (const ends of groups.values()) {
          for (let i = 1; i < ends.length; i++) {
            if (!dict.familyOf(ends[0]) || ends[i] === ends[0]) continue;
            checked++;
            expect(dict.rhymes(ends[0], ends[i]), `${ends[0]} / ${ends[i]}`).toBe(true);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe('fitting', () => {
  it('fits sung lines to the melody without crowding', () => {
    let lines = 0, crowded = 0;
    for (const emotion of FAMILIES) {
      const { song } = writeSong({ ...full, seed: `fit-${emotion}`, genre: 'pop', emotion, intensity: .4 });
      for (const line of song.sections.flatMap(s => s.lines).filter(l => !l.spoken)) {
        lines++;
        if (line.syllables.length > line.target + 1) crowded++;
      }
    }
    expect(crowded / lines).toBeLessThan(.1);
  });

  it('places rap on the beat, one line per bar', () => {
    const { song, score } = writeSong({ ...full, seed: 'flow', genre: 'boom-bap', emotion: 'anger', intensity: 1 });
    const verse = song.sections.find(s => s.role === 'verse')!;
    expect(verse.lines.length).toBe(8);
    for (const line of verse.lines) {
      for (const s of line.syllables) expect((s.start * 4) % 1).toBeCloseTo(0, 6);
      expect(line.syllables.every(s => s.noteIds.length === 0)).toBe(true);
    }
    expect(score.options.genre).toBe('boom-bap');
  });
});

describe('live sessions', () => {
  it('refits the planned words to a phrase that is played again', () => {
    const score = compose({ ...full, seed: 'live', genre: 'neo-soul', emotion: 'trust', intensity: .66 });
    const session = new LyricSession(score.options);
    session.plan(score);
    const chorus = score.phrases.find(p => roleFor(p, p.index) === 'chorus')!;
    const before = session.sections().find(s => s.phrase === chorus.songPosition)!.lines.map(l => l.text);
    // A live phrase starts at beat 0 of its own score and has its own note ids.
    const live = { ...chorus, start: 0, bars: chorus.bars.map(b => ({ ...b, start: b.start - chorus.start })), events: chorus.events.map(e => ({ ...e, id: `live-${e.id}`, start: e.start - chorus.start })) };
    const section = session.phrase(live);
    expect(section.lines.map(l => l.text)).toEqual(before);
    expect(section.lines[0].syllables[0].noteIds[0]).toMatch(/^live-/);
    expect(section.lines[0].start).toBeLessThan(chorus.length);
  });
});

describe('exports', () => {
  const { song, score } = writeSong({ ...full, seed: 'export', genre: 'disco', emotion: 'joy', intensity: .9 });

  it('writes timed LRC lines', () => {
    const lrc = songToLrc(song).split('\n');
    expect(lrc[0]).toBe(`[ti:${song.title}]`);
    const timed = lrc.filter(l => /^\[\d\d:\d\d\.\d\d\]/.test(l));
    expect(timed.length).toBe(song.sections.flatMap(s => s.lines).length);
    expect(timed[1]).toMatch(/<\d\d:\d\d\.\d\d>/);
  });

  it('adds a lyric track to the composer MIDI file', () => {
    const kar = songToKaraokeMidi(song, score);
    const text = new TextDecoder('latin1').decode(kar);
    expect(text.slice(0, 4)).toBe('MThd');
    expect([kar[8], kar[9], kar[10], kar[11]]).toEqual([0, 1, 0, 2]);
    expect(text.split('MTrk').length - 1).toBe(2);
    const lyricEvents = kar.reduce((n, b, i) => n + (b === 0xff && kar[i + 1] === 0x05 ? 1 : 0), 0);
    expect(lyricEvents).toBeGreaterThanOrEqual(song.sections.flatMap(s => s.lines).reduce((n, l) => n + l.syllables.length, 0));
  });
});
