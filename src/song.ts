import {
  beatsPerBar, compose, FAMILIES, intensityTier,
  type ComposerOptions, type EmotionFamily, type Genre, type Meter, type NoteEvent, type Phrase, type Score,
} from 'audiobus-input-composer';
import { DYADS } from './lexicon/common.js';
import { EMOTION_LEXICON } from './lexicon/emotions.js';
import { GENRE_VOICE, VOICES, type LyricRole, type Scheme, type VoiceId } from './lexicon/voices.js';
import { fitSpoken, fitToFlow, fitToMelody, syllabify, type LyricSyllable } from './fit.js';
import { lineSyllables } from './phonetics.js';
import { rhymeDictionary } from './rhyme.js';
import { Random } from './rng.js';
import {
  capitalise, expand, makePalette, rankFamilies, rememberLine, titleCase, writeLine,
  type Candidate, type LineContext, type Palette, type RhymeTarget,
} from './writer.js';
import type { RhymeFamily } from './lexicon/types.js';

export type { LyricSyllable } from './fit.js';
export type { LyricRole, VoiceId } from './lexicon/voices.js';

export interface LyricEcho { text: string; syllables: LyricSyllable[] }

export interface LyricLine {
  text: string;
  /** Rhyme-scheme letter; X is unrhymed. */
  scheme: string;
  rhyme?: string;
  endWord: string;
  /** Score time in beats. */
  start: number;
  end: number;
  /** Melody notes (sung) or the flow's syllable budget (rap) this line was written for. */
  target: number;
  syllables: LyricSyllable[];
  device?: Candidate['device'];
  /** A backing-vocal reply sung on the composer's answer part. */
  echo?: LyricEcho;
  /** Spoken or shouted rather than sung. */
  spoken?: boolean;
}

export interface LyricSection {
  phrase: number;
  name: string;
  role: LyricRole;
  start: number;
  length: number;
  emotion: EmotionFamily;
  intensity: number;
  /** Plutchik label of the sounding emotion, e.g. "Serenity". */
  label: string;
  /** Plutchik dyad a bridge borrows, e.g. "Love". */
  dyad?: string;
  scheme?: Scheme;
  /** No lead melody: the composer leaves this section to the band. */
  instrumental: boolean;
  lines: LyricLine[];
}

export interface LyricSong {
  title: string;
  hook: string;
  voice: VoiceId;
  genre: Genre;
  emotion: EmotionFamily;
  intensity: number;
  seed: string;
  tempo: number;
  meter: Meter;
  palette: Palette;
  sections: LyricSection[];
}

export interface LyricOptions {
  /** Lyrical voice; defaults to the genre's. */
  voice?: VoiceId;
  /** Extra seed so the same music can carry different words. Defaults to the music's seed. */
  lyricSeed?: string;
  /** A word or phrase to build the hook around, e.g. "harbour lights". */
  theme?: string;
}

/** Map a composer section to a songwriting role from its name, falling back to its form role. */
export function roleFor(phrase: Pick<Phrase, 'section'> & { role?: string }, index: number): LyricRole {
  const name = phrase.section.toLowerCase();
  if (/intro/.test(name)) return 'intro';
  if (/outro|coda|tag/.test(name)) return 'outro';
  if (/chorus|hook|drop|peak|refrain/.test(name)) return 'chorus';
  if (/build|pre|rise|bloom/.test(name)) return 'prechorus';
  if (/bridge|break|contrast|dub|haze|^b$|process c/.test(name)) return 'bridge';
  if (/verse|establish|groove|^a$|drift|process a|develop|process b/.test(name)) return /develop|process b/.test(name) ? 'prechorus' : 'verse';
  if (/return|a′|a″|a'/.test(name)) return 'chorus';
  return index === 0 ? 'verse' : 'chorus';
}

/** Lines in a phrase and the beats each covers. */
interface LineSlot { start: number; end: number; notes: NoteEvent[]; answers: NoteEvent[] }

function lineSlots(phrase: Phrase, barsPerLine: number): LineSlot[] {
  const slots: LineSlot[] = [];
  const bars = phrase.bars;
  for (let b = 0; b < bars.length; b += barsPerLine) {
    const start = bars[b].start;
    const end = b + barsPerLine < bars.length ? bars[b + barsPerLine].start : phrase.start + phrase.length;
    const within = (e: NoteEvent) => e.start >= start - 1e-6 && e.start < end - 1e-6;
    slots.push({
      start, end,
      notes: phrase.events.filter(e => e.part === 'melody' && within(e)).sort((a, z) => a.start - z.start),
      answers: phrase.events.filter(e => e.part === 'answer' && within(e)).sort((a, z) => a.start - z.start),
    });
  }
  return slots;
}

function schemeLetters(scheme: Scheme, count: number): string[] {
  return Array.from({ length: count }, (_, i) => scheme[i % scheme.length]);
}

/** Adjacent petal for a bridge's dyad, chosen by seed. */
function dyadFor(emotion: EmotionFamily, rng: Random): { blend: EmotionFamily; name: string } {
  const i = FAMILIES.indexOf(emotion);
  const left = FAMILIES[(i + 7) % 8], right = FAMILIES[(i + 1) % 8];
  const blend = rng.chance(.5) ? left : right;
  const key = DYADS[`${emotion}+${blend}`] ? `${emotion}+${blend}` : `${blend}+${emotion}`;
  return { blend, name: DYADS[key] ?? '' };
}

/**
 * Writes lyrics phrase by phrase, so it can follow a live performance as well as a planned score.
 * It remembers the hook, chorus and pre-chorus so repeated sections return with the same words,
 * as the composer returns to the same themes, and refits them to whatever melody is playing.
 */
export class LyricSession {
  readonly voiceId: VoiceId;
  private readonly seed: string;
  private readonly theme?: string;
  private palette?: Palette;
  private hook?: string;
  private hookFamily?: RhymeFamily;
  private memory = new Map<string, { scheme: Scheme; lines: { text: string; scheme: string; rhyme?: string; endWord: string; device?: Candidate['device'] }[] }>();
  private usedRhymes = new Set<string>();
  private sectionsByPhrase = new Map<number, LyricSection>();
  private verseCount = 0;
  private genre: Genre;
  private meter?: Meter;

  constructor(options: Pick<ComposerOptions, 'seed' | 'genre' | 'emotion' | 'intensity'> & { meter?: Meter }, lyrics: LyricOptions = {}) {
    this.voiceId = lyrics.voice ?? GENRE_VOICE[options.genre];
    this.seed = lyrics.lyricSeed?.trim() || options.seed;
    this.theme = lyrics.theme?.trim() || undefined;
    this.genre = options.genre;
    this.meter = options.meter;
  }

  get title(): string { return this.hook ? titleCase(this.hook) : 'Untitled'; }
  get hookText(): string { return this.hook ?? ''; }
  get currentPalette(): Palette | undefined { return this.palette; }

  private tierOf(intensity: number): 0 | 1 | 2 { return (intensityTier(intensity) - 1) as 0 | 1 | 2; }

  private context(rng: Random, role: LyricRole, emotion: EmotionFamily, intensity: number, blend?: EmotionFamily): LineContext {
    const tier = this.tierOf(intensity);
    this.palette ??= makePalette(emotion, tier, this.genre, new Random(`${this.seed}|palette|${emotion}`));
    return {
      rng, voice: VOICES[this.voiceId], genre: this.genre, role, emotion, tier, blend,
      palette: this.palette, title: this.hook ?? '', used: new Set(), usedRhymes: this.usedRhymes,
    };
  }

  /** The song's hook: from the theme if given, else a voice-specific shape. Prefers an ending that rhymes. */
  private ensureHook(emotion: EmotionFamily, intensity: number): void {
    if (this.hook) return;
    const rng = new Random(`${this.seed}|hook`);
    const dict = rhymeDictionary();
    if (this.theme) {
      this.hook = this.theme.toLowerCase();
      this.hookFamily = dict.familyOf(this.hook.split(/\s+/).at(-1) ?? '');
      return;
    }
    const ctx = this.context(rng, 'chorus', emotion, intensity);
    let best: Candidate | undefined;
    for (let i = 0; i < 40; i++) {
      const c = expand(rng.pick(VOICES[this.voiceId].hooks), ctx, { slant: false });
      if (!c) continue;
      const family = dict.familyOf(c.endWord);
      const score = (family ? 3 : 0) + (c.syllables >= 3 && c.syllables <= 6 ? 2 : 0) - Math.abs(c.syllables - 4) * .3 + rng.next();
      if (!best || score > best.score) best = { ...c, family, score };
    }
    this.hook = best?.text ?? 'all I want';
    this.hookFamily = best?.family;
  }

  /** Write (or refit) the lyric for one composed phrase. */
  phrase(phrase: Phrase): LyricSection {
    const voice = VOICES[this.voiceId];
    // Song positions survive a live performance; loop phrases are numbered as they play.
    const key = phrase.songPosition ?? phrase.index;
    const role = roleFor(phrase, key);
    const meter = phrase.options.meter ?? this.meter;
    const emotion = phrase.options.emotion, intensity = phrase.options.intensity;
    this.ensureHook(emotion, intensity);
    const barsPerLine = voice.flow === 'rap' ? 1 : 2;
    const slots = lineSlots(phrase, barsPerLine);
    const instrumental = !phrase.events.some(e => e.part === 'melody');
    const rng = new Random(`${this.seed}|${key}|${phrase.section}`);
    const lexLabel = EMOTION_LEXICON[emotion].tiers[this.tierOf(intensity)].label;
    const section: LyricSection = {
      phrase: key, name: phrase.section, role, start: phrase.start, length: phrase.length,
      emotion, intensity, label: lexLabel, instrumental, lines: [],
    };
    const barStart = (beat: number) => {
      const bar = [...phrase.bars].reverse().find(b => b.start <= beat + 1e-6);
      return bar?.start ?? phrase.start;
    };

    if (instrumental) {
      // The lead rests here; rap and party voices still talk over the band.
      const intro = voice.templates.intro;
      if (intro.length && (role === 'intro' || voice.flow !== 'sung')) {
        const ctx = this.context(rng, 'intro', emotion, intensity);
        const lines = Math.min(2, Math.max(1, Math.round(phrase.bars.length / 4)));
        for (let i = 0; i < lines; i++) {
          const c = writeLine(intro, ctx, { slant: true }, 4, 12);
          if (!c) continue;
          rememberLine(c, ctx);
          const bar = phrase.bars[Math.min(phrase.bars.length - 1, 4 * i + 3)];
          const units = syllabify(c.text);
          section.lines.push({
            text: capitalise(c.text), scheme: 'X', endWord: c.endWord, start: bar.start, end: bar.start + units.length / 2,
            target: units.length, syllables: fitSpoken(units, bar.start), device: 'adlib', spoken: true,
          });
        }
      }
      this.sectionsByPhrase.set(key, section);
      return section;
    }

    // Choruses and pre-choruses return with the words they had; a revised phrase keeps its words too.
    const previous = this.sectionsByPhrase.get(key);
    const memoryKey = `${role}|${emotion}|${lexLabel}`;
    // A changed feeling rewrites the words; the same feeling keeps them.
    const remembered = previous && previous.name === phrase.section && previous.label === lexLabel && previous.emotion === emotion && previous.lines.length
      ? { scheme: previous.scheme ?? 'AABB' as Scheme, lines: previous.lines.map(l => ({ text: l.text, scheme: l.scheme, rhyme: l.rhyme, endWord: l.endWord, device: l.device })) }
      : (role === 'chorus' || role === 'prechorus') ? this.memory.get(memoryKey) : undefined;

    const usable = slots.filter(s => s.notes.length >= 2 || voice.flow === 'rap');
    let texts: { text: string; scheme: string; rhyme?: string; endWord: string; device?: Candidate['device'] }[];
    let scheme: Scheme;
    if (remembered) {
      scheme = remembered.scheme;
      texts = remembered.lines.slice(0, usable.length);
      // A longer repeat (an extended chorus) sings the hook again.
      while (texts.length < usable.length) texts.push(texts[texts.length % Math.max(1, remembered.lines.length)] ?? { text: capitalise(this.hook ?? ''), scheme: 'A', endWord: '' });
    } else {
      const written = this.writeSection(role, usable, rng, emotion, intensity, phrase, section);
      scheme = written.scheme;
      texts = written.lines;
      if (role === 'chorus' || role === 'prechorus') this.memory.set(memoryKey, { scheme, lines: texts });
    }
    section.scheme = scheme;

    usable.forEach((slot, i) => {
      const t = texts[i];
      if (!t) return;
      const units = syllabify(t.text);
      const syllables = voice.flow === 'rap'
        ? fitToFlow(units, slot.start, meter, new Random(`${this.seed}|flow|${key}|${i}`), { lazy: role === 'chorus' })
        : fitToMelody(units, slot.notes, barStart, meter);
      if (!syllables.length) return;
      const last = syllables[syllables.length - 1];
      const line: LyricLine = {
        text: t.text, scheme: t.scheme, rhyme: t.rhyme, endWord: t.endWord, device: t.device,
        start: syllables[0].start, end: last.start + last.duration,
        target: voice.flow === 'rap' ? units.length : slot.notes.length, syllables,
      };
      const echo = this.echo(line, slot, barStart, meter, rng);
      if (echo) line.echo = echo;
      section.lines.push(line);
    });
    this.sectionsByPhrase.set(key, section);
    return section;
  }

  /** Backing vocals answer the lead in its gaps, on the composer's answer part. */
  private echo(line: LyricLine, slot: LineSlot, barStart: (beat: number) => number, meter: Meter | undefined, rng: Random): LyricEcho | undefined {
    const voice = VOICES[this.voiceId];
    if (voice.id === 'dream' || voice.id === 'rap') return undefined;
    const free = slot.answers.filter(n => n.start >= line.end - .25);
    if (!free.length) return undefined;
    const tail = line.text.replace(/[!?.,]+$/, '').split(/\s+/).slice(-Math.min(2, free.length)).join(' ');
    const text = free.length >= 2 && rng.chance(.6) ? tail : rng.pick(['oh', 'ooh', 'yeah', 'oh-oh', ...voice.adlibs.slice(0, 2)]);
    const syllables = fitToMelody(syllabify(text), free, barStart, meter);
    return syllables.length ? { text, syllables } : undefined;
  }

  private writeSection(role: LyricRole, slots: LineSlot[], rng: Random, emotion: EmotionFamily, intensity: number, phrase: Phrase, section: LyricSection) {
    const voice = VOICES[this.voiceId];
    let blend: EmotionFamily | undefined;
    if (role === 'bridge') {
      const dyad = dyadFor(emotion, rng);
      blend = dyad.blend;
      section.dyad = dyad.name;
    }
    const writeRole: LyricRole = role === 'intro' ? 'verse' : role;
    const ctx = this.context(rng, writeRole, emotion, intensity, blend);
    const schemes = voice.schemes[writeRole] ?? ['AABB'];
    const scheme = rng.pick(schemes);
    const letters = schemeLetters(scheme, slots.length);
    const choices = rankFamilies(emotion, blend, rng);
    const families = new Map<string, RhymeFamily>();
    const lines: { text: string; scheme: string; rhyme?: string; endWord: string; device?: Candidate['device'] }[] = [];
    if (writeRole === 'verse') this.verseCount++;
    const templates = voice.templates[writeRole];

    slots.forEach((slot, i) => {
      const letter = letters[i];
      const target = voice.flow === 'rap' ? this.flowBudget(phrase, writeRole, rng) : slot.notes.length;
      // The chorus opens on the hook and, in most voices, returns to it.
      const isHookLine = writeRole === 'chorus' && (i === 0 || (i === slots.length - 1 && rng.chance(voice.hookRepeat)));
      const outroHook = writeRole === 'outro' && (i === 0 || rng.chance(.35));
      if (isHookLine || outroHook) {
        const text = capitalise(this.padHook(target, rng));
        if (letter !== 'X' && this.hookFamily && !families.has(letter)) families.set(letter, this.hookFamily);
        lines.push({ text, scheme: this.hookFamily ? letter : 'X', rhyme: this.hookFamily?.id, endWord: this.hook?.split(/\s+/).at(-1) ?? '', device: 'hook' });
        return;
      }
      const family = letter === 'X' ? undefined : families.get(letter);
      const rhymeTarget: RhymeTarget = letter === 'X' ? { slant: voice.slant }
        : family ? { family, slant: voice.slant } : { slant: voice.slant, choices };
      let c = writeLine(templates, ctx, rhymeTarget, target) ?? (family ? writeLine(templates, ctx, rhymeTarget, target, 160) : undefined);
      let rhymed = !!c;
      // If a rhyme cannot be met, fall back to an unrhymed line rather than dropping a sung phrase.
      if (!c) {
        rhymed = false;
        c = writeLine(templates, ctx, { slant: true, choices }, target) ?? writeLine(templates, ctx, { slant: true }, target);
      }
      if (!c) return;
      rememberLine(c, ctx);
      if (rhymed && letter !== 'X' && !family && c.family && !c.family.id.startsWith('free:')) families.set(letter, c.family);
      const real = c.family && !c.family.id.startsWith('free:') ? c.family.id : undefined;
      lines.push({ text: capitalise(c.text), scheme: rhymed ? letter : 'X', rhyme: real, endWord: c.endWord, device: c.device });
    });
    return { scheme, lines };
  }

  /**
   * Stretch the hook to its melody the way singers do: a lead-in ad-lib, the addressee, or the
   * hook sung twice. The hook's last word stays last so the chorus keeps its rhyme.
   */
  private padHook(target: number, rng: Random): string {
    const hook = this.hook ?? '';
    const voice = VOICES[this.voiceId];
    const adlib = rng.pick(voice.adlibs), you = rng.pick(voice.addressees);
    const words = hook.split(/\s+/);
    const tail = words.slice(-Math.min(3, words.length)).join(' ');
    const variants = [
      hook, `${adlib}, ${hook}`, `${you}, ${hook}`, `${adlib}, ${you}, ${hook}`,
      `${hook}, ${tail}`, `${adlib}, ${hook}, ${tail}`, `${hook}, ${hook}`, `${adlib}, ${hook}, ${hook}`,
    ];
    // Prefer the closest fit that needs no split notes; melismas are cheaper than crowding.
    const cost = (v: string) => { const d = lineSyllables(v) - target; return d > 0 ? d * 3 : -d; };
    return variants.reduce((best, v) => cost(v) < cost(best) ? v : best, hook);
  }

  /** Syllables per rap bar: busier with energy and in verses, roomier in hooks. */
  private flowBudget(phrase: Phrase, role: LyricRole, rng: Random): number {
    const beats = beatsPerBar(phrase.options.meter);
    const energy = phrase.options.energy ?? .5;
    const tempoFactor = phrase.options.tempo > 120 ? .8 : phrase.options.tempo < 85 ? 1.15 : 1;
    const base = (7 + energy * 6) * tempoFactor * (beats / 4) - (role === 'chorus' ? 2 : 0);
    return Math.max(5, Math.round(base + rng.next() * 2 - 1));
  }

  /** Sections written so far, in phrase order. */
  sections(): LyricSection[] { return [...this.sectionsByPhrase.values()].sort((a, b) => a.phrase - b.phrase); }

  /** The song as written so far. */
  song(options: Pick<ComposerOptions, 'genre' | 'emotion' | 'intensity' | 'tempo'> & { meter?: Meter }): LyricSong {
    return {
      title: this.title, hook: this.hookText, voice: this.voiceId, genre: options.genre, emotion: options.emotion, intensity: options.intensity,
      seed: this.seed, tempo: options.tempo, meter: options.meter ?? '4/4', palette: this.palette!, sections: this.sections(),
    };
  }

  /**
   * Write every phrase of a planned score. The first chorus is written before the verses so the
   * hook and its rhymes lead, as a songwriter starts from the chorus.
   */
  plan(score: Score): void {
    const firstChorus = score.phrases.find(p => roleFor(p, p.songPosition ?? p.index) === 'chorus');
    if (firstChorus) this.phrase(firstChorus);
    for (const phrase of score.phrases) this.phrase(phrase);
  }
}

/** Write a complete lyric for a composed score (or for composer options, composing the score first). */
export function writeSong(input: Score | Partial<ComposerOptions>, lyrics: LyricOptions = {}): { song: LyricSong; score: Score; session: LyricSession } {
  const score = 'phrases' in input ? input as Score : compose(input as Partial<ComposerOptions>);
  const session = new LyricSession(score.options, lyrics);
  session.plan(score);
  return { song: session.song(score.options), score, session };
}
