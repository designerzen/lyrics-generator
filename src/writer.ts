import { FAMILIES, type EmotionFamily, type Genre } from 'audiobus-input-composer';
import { EMOTION_LEXICON } from './lexicon/emotions.js';
import { TRANSITIVE_VERBS, VALENCE } from './lexicon/common.js';
import type { EndPos, EmotionTier, RhymeFamily } from './lexicon/types.js';
import { GENRE_FLAVOUR, type LyricRole, type Voice } from './lexicon/voices.js';
import { pastTense, presentParticiple, thirdPerson } from './inflect.js';
import { lineSyllables, normalizeWord, syllableCount, words } from './phonetics.js';
import { rhymeDictionary, type RhymeDictionary } from './rhyme.js';
import type { Random } from './rng.js';

/** Words a song keeps returning to, the lyrical counterpart of the composer's motif. */
export interface Palette { images: string[]; abstracts: string[]; adjectives: string[]; verbs: string[]; atmosphere: string; theme: string }

/** Everything a line needs to know about where it sits. */
export interface LineContext {
  rng: Random;
  voice: Voice;
  genre: Genre;
  role: LyricRole;
  emotion: EmotionFamily;
  /** 0 mild, 1 basic, 2 intense. */
  tier: 0 | 1 | 2;
  /** A second family to borrow from, as a bridge's Plutchik dyad does. */
  blend?: EmotionFamily;
  palette: Palette;
  title: string;
  /** Words already used in this section, to keep lines from echoing each other by accident. */
  used: Set<string>;
  /** Words already used as rhymes anywhere in the song. */
  usedRhymes: Set<string>;
}

export interface Candidate {
  text: string;
  endWord: string;
  family?: RhymeFamily;
  syllables: number;
  device?: 'idiom' | 'simile' | 'hook' | 'internal' | 'adlib';
  template: string;
  score: number;
}

const SLOT = /\{([a-z0-9]+)(?::([nva]))?\}/g;

function tierLists(ctx: LineContext): EmotionTier[] {
  const lex = EMOTION_LEXICON[ctx.emotion];
  const own = lex.tiers[ctx.tier];
  const neighbour = lex.tiers[ctx.tier === 0 ? 1 : ctx.tier === 2 ? 1 : ctx.rng.pick([0, 2])];
  const lists = [own, own, own, neighbour];
  if (ctx.blend) lists.push(EMOTION_LEXICON[ctx.blend].tiers[ctx.tier], EMOTION_LEXICON[ctx.blend].tiers[ctx.tier]);
  return lists;
}

/** Pick a fresh word: palette first (so motifs recur), then the emotion tiers, then the genre. */
function pickWord(ctx: LineContext, kind: 'images' | 'abstracts' | 'adjectives' | 'verbs', avoid: Set<string>): string {
  const { rng } = ctx;
  const sources: string[][] = [];
  const palette = kind === 'images' ? ctx.palette.images : kind === 'abstracts' ? ctx.palette.abstracts : kind === 'adjectives' ? ctx.palette.adjectives : ctx.palette.verbs;
  if (rng.chance(ctx.role === 'chorus' ? .5 : .3)) sources.push(palette);
  if (kind === 'images' && rng.chance(.25)) sources.push(GENRE_FLAVOUR[ctx.genre].images);
  for (const tier of tierLists(ctx)) sources.push(tier[kind]);
  for (const source of sources) {
    const fresh = source.filter(w => !avoid.has(w) && !ctx.used.has(w));
    if (fresh.length) return rng.pick(fresh);
  }
  return rng.pick(tierLists(ctx)[0][kind]);
}

function swapPerson(phrase: string, subject: string): string {
  if (subject !== 'we') return phrase;
  return phrase.replace(/\bmy\b/g, 'our').replace(/\bmyself\b/g, 'ourselves').replace(/\bme\b/g, 'us').replace(/\bI\b/g, 'we');
}

/** Template ending: what supplies the line's last word. */
export function endingOf(template: string): { slot?: string; pos?: EndPos } {
  const trimmed = template.replace(/[!?.,\s]+$/, '');
  const match = /\{([a-z0-9]+)(?::([nva]))?\}$/.exec(trimmed);
  return match ? { slot: match[1], pos: match[2] as EndPos | undefined } : {};
}

/**
 * What a line's last word must do. A follower rhymes with `family`; a leader opens a new rhyme
 * from one of `choices` (or any fixed phrase whose ending the dictionary can rhyme); neither is a free line.
 */
export interface RhymeTarget {
  family?: RhymeFamily;
  /** Accept same-vowel families too. */
  slant: boolean;
  choices?: readonly RhymeFamily[];
}

/**
 * Expand one template. Returns undefined if the template cannot meet the rhyme target
 * (no unused word of the right part of speech, or a fixed phrase ending in the wrong sound).
 */
export function expand(template: string, ctx: LineContext, target: RhymeTarget, dict: RhymeDictionary = rhymeDictionary()): Candidate | undefined {
  const { rng } = ctx;
  const values = new Map<string, string>();
  const avoid = new Set<string>();
  const ending = endingOf(template);
  let endWord: string | undefined;
  let family = target.family;
  let device: Candidate['device'];
  // Choose the rhyme word first: it decides whether this template can work at all.
  if (ending.slot === 'end') {
    const pos = ending.pos ?? 'n';
    const word = chooseEndWord(ctx, pos, target, dict);
    if (!word) return undefined;
    endWord = word.word;
    family = word.family;
    values.set('end', word.word);
  }
  let failed = false;
  const text = template.replace(SLOT, (_, name: string, pos: string | undefined, offset: number) => {
    const key = pos ? `${name}:${pos}` : name;
    if (values.has(key)) return values.get(key)!;
    const before = template.slice(0, offset).trim().split(/\s+/).pop() ?? '';
    let value: string;
    switch (name) {
      case 'img': value = pickWord(ctx, 'images', avoid); break;
      case 'img2': value = pickWord(ctx, 'images', new Set([...avoid, values.get('img') ?? ''])); break;
      case 'abs': value = pickWord(ctx, 'abstracts', avoid); break;
      case 'adj': value = pickWord(ctx, 'adjectives', avoid); break;
      case 'verb': value = pickWord(ctx, 'verbs', avoid); break;
      case 'verbs': value = thirdPerson(pickWord(ctx, 'verbs', avoid)); break;
      case 'verbed': value = pastTense(pickWord(ctx, 'verbs', avoid)); break;
      case 'verbing': value = presentParticiple(pickWord(ctx, 'verbs', avoid)); break;
      case 'tverb': value = rng.pick(TRANSITIVE_VERBS[VALENCE[ctx.emotion]]); break;
      case 'tverbed': value = pastTense(rng.pick(TRANSITIVE_VERBS[VALENCE[ctx.emotion]])); break;
      case 'atmo': value = rng.chance(.4) ? ctx.palette.atmosphere : rng.pick(EMOTION_LEXICON[ctx.emotion].atmosphere); break;
      case 'inatmo': value = `${rng.pick(['in the', 'in the', 'through the', 'under the'])} ${rng.chance(.4) ? ctx.palette.atmosphere : rng.pick(EMOTION_LEXICON[ctx.emotion].atmosphere)}`; break;
      case 'theme': value = rng.chance(.5) ? ctx.palette.theme : rng.pick(EMOTION_LEXICON[ctx.emotion].themes); break;
      case 'you': value = rng.pick(ctx.voice.addressees); break;
      case 'set': value = rng.pick(GENRE_FLAVOUR[ctx.genre].settings); break;
      case 'adlib': value = rng.pick([...ctx.voice.adlibs, ...(GENRE_FLAVOUR[ctx.genre].adlibs ?? [])]); device ??= 'adlib'; break;
      case 'title': value = ctx.title; device = 'hook'; break;
      case 'idiom': value = swapPerson(pickPhrase(ctx, 'idioms'), before.toLowerCase()); device = 'idiom'; break;
      case 'like': value = pickPhrase(ctx, 'similes', p => p.startsWith('like ')); device = 'simile'; break;
      case 'as': value = pickPhrase(ctx, 'similes', p => p.startsWith('as ')); device = 'simile'; break;
      case 'mid': {
        const mids = family ? dict.words(family, 'n').filter(w => w.word !== endWord && !ctx.usedRhymes.has(w.word)) : [];
        if (!mids.length) { failed = true; value = ''; break; }
        value = rng.pick(mids).word; device = 'internal'; break;
      }
      case 'end': value = endWord ?? ''; break;
      default: value = name;
    }
    if (!value) failed = true;
    values.set(key, value);
    avoid.add(value);
    return value;
  });
  if (failed) return undefined;
  // Idioms written as "be over the moon" take the subject's own verb.
  const clean = tidy(text.replace(/\bI be\b/g, "I'm").replace(/\bwe be\b/g, "we're").replace(/\byou be\b/g, "you're").replace(/\bme be\b/g, 'me feel').replace(/\bus be\b/g, 'us feel'));
  if (!endWord) {
    endWord = normalizeWord(words(clean).at(-1) ?? '');
    const found = dict.familyOf(endWord);
    if (target.family) {
      if (!found) return undefined;
      const same = found === target.family || (target.slant && found.vowel === target.family.vowel);
      if (!same || ctx.usedRhymes.has(endWord)) return undefined;
    }
    if (target.choices && (!found || dict.words(found).filter(w => !ctx.usedRhymes.has(w.word)).length < 4)) return undefined;
    family = found ?? family;
  }
  return { text: clean, endWord, family, syllables: lineSyllables(clean), device, template, score: 0 };
}

function pickPhrase(ctx: LineContext, kind: 'idioms' | 'similes', filter: (p: string) => boolean = () => true): string {
  const pool = tierLists(ctx).flatMap(t => t[kind]).filter(filter).filter(p => !ctx.used.has(p));
  return pool.length ? ctx.rng.pick(pool) : '';
}

function chooseEndWord(ctx: LineContext, pos: EndPos, target: RhymeTarget, dict: RhymeDictionary): { word: string; family: RhymeFamily } | undefined {
  const fresh = (family: RhymeFamily) => dict.words(family, pos).filter(w => !ctx.usedRhymes.has(w.word) && !ctx.used.has(w.word));
  if (target.family) {
    let pool = fresh(target.family);
    if (target.slant && (pool.length < 2 || ctx.rng.chance(.25))) pool = [...pool, ...dict.slantFamilies(target.family).flatMap(fresh)];
    if (!pool.length) return undefined;
    const w = ctx.rng.weighted(pool, x => endWeight(x.word, ctx));
    return { word: w.word, family: w.family };
  }
  if (target.choices) {
    const open = target.choices.filter(f => fresh(f).length >= 1 && dict.words(f).filter(w => !ctx.usedRhymes.has(w.word)).length >= 4).slice(0, 6);
    if (!open.length) return undefined;
    const family = ctx.rng.pick(open);
    const w = ctx.rng.weighted(fresh(family), x => endWeight(x.word, ctx));
    return { word: w.word, family };
  }
  // Free line: no rhyme to meet, so end on a word from the emotion itself.
  const tier = tierLists(ctx)[0];
  const list = pos === 'n' ? tier.images : pos === 'a' ? tier.adjectives : tier.verbs;
  const word = ctx.rng.pick(list.filter(w => !ctx.used.has(w)).length ? list.filter(w => !ctx.used.has(w)) : list);
  return { word, family: dict.familyOf(word) ?? { id: `free:${word}`, vowel: '?', words: [`${word}/${pos}`] } };
}

/** Weight for a rhyme word: the feeling's own words first, then words any song here would use. */
function endWeight(word: string, ctx: LineContext): number {
  const rel = relevance(word, ctx.emotion, ctx.blend);
  return Math.max(.05, (rel > 0 ? 6 : rel < 0 ? .3 : 1) * (lyricWords().has(word) ? 3 : 1) * (syllableCount(word) > 3 ? .3 : 1));
}

let lyricCache: Set<string> | undefined;
/** Every word the emotion and genre banks use: a vetted, singable vocabulary. */
export function lyricWords(): Set<string> {
  if (!lyricCache) {
    lyricCache = new Set<string>();
    for (const family of FAMILIES) for (const w of emotionWords(family)) lyricCache.add(w);
    for (const flavour of Object.values(GENRE_FLAVOUR)) for (const w of [...flavour.images, ...flavour.settings.flatMap(x => x.split(' '))]) lyricCache.add(w);
  }
  return lyricCache;
}

const relevanceCache = new Map<EmotionFamily, Set<string>>();
function emotionWords(family: EmotionFamily): Set<string> {
  let set = relevanceCache.get(family);
  if (!set) {
    const lex = EMOTION_LEXICON[family];
    set = new Set([
      ...lex.tiers.flatMap(t => [...t.images, ...t.abstracts, ...t.adjectives, ...t.verbs, ...t.idioms.flatMap(i => i.split(' ')), ...t.similes.flatMap(s => s.split(' '))]),
      ...lex.atmosphere.flatMap(a => a.split(' ')), ...lex.themes.flatMap(t => t.split(' ')),
    ]);
    relevanceCache.set(family, set);
  }
  return set;
}
const OPPOSITE: Record<EmotionFamily, EmotionFamily> = Object.fromEntries(FAMILIES.map((f, i) => [f, FAMILIES[(i + 4) % 8]])) as Record<EmotionFamily, EmotionFamily>;

/** 1 if the word belongs to this feeling, -1 if it belongs to its Plutchik opposite. */
export function relevance(word: string, emotion: EmotionFamily, blend?: EmotionFamily): number {
  if (emotionWords(emotion).has(word) || (blend && emotionWords(blend).has(word))) return 1;
  if (emotionWords(OPPOSITE[emotion]).has(word)) return -1;
  return 0;
}

/** Rank rhyme families for a feeling: those with many of its own words, and enough words to rhyme several lines. */
export function rankFamilies(emotion: EmotionFamily, blend: EmotionFamily | undefined, rng: Random, dict: RhymeDictionary = rhymeDictionary()): RhymeFamily[] {
  const scored = dict.families.map(family => {
    const ws = dict.words(family);
    const fit = ws.reduce((sum, w) => sum + relevance(w.word, emotion, blend) + (lyricWords().has(w.word) ? .4 : 0), 0);
    const nouns = ws.filter(w => w.pos === 'n').length;
    return { family, score: fit * 2 + Math.min(nouns, 6) * .5 + Math.min(ws.length, 16) * .15 + rng.next() * 3 };
  });
  return scored.sort((a, b) => b.score - a.score).map(s => s.family);
}

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').replace(/\s+([,!?.])/g, '$1').replace(/,\s*,/g, ',').replace(/^[,\s]+/, '').trim();
}

/** Score a candidate against the syllable budget and the song's palette. */
export function scoreCandidate(c: Candidate, ctx: LineContext, targetSyllables: number, flow: 'sung' | 'rap' | 'chant'): number {
  const diff = c.syllables - targetSyllables;
  // Too many syllables means splitting notes; too few means melismas. Rap is more elastic.
  let score = flow === 'rap'
    ? -Math.abs(diff) * 1.2
    : diff > 0 ? -diff * 2.6 : -Math.abs(diff) * (Math.abs(diff) > targetSyllables * .4 ? 1.6 : .8);
  const ws = words(c.text).map(normalizeWord);
  score += ws.reduce((s, w) => s + relevance(w, ctx.emotion, ctx.blend) * .35, 0);
  score += ws.filter(w => ctx.palette.images.includes(w) || ctx.palette.abstracts.includes(w)).length * .5;
  score -= ws.filter(w => ctx.used.has(w) && w.length > 3).length * 1.2;
  if (c.device === 'idiom' || c.device === 'simile') score += .8;
  if (c.device === 'internal') score += flow === 'rap' ? 1 : 0;
  if (ctx.used.has(c.template)) score -= 2;
  return score;
}

export function rememberLine(c: Candidate, ctx: LineContext): void {
  ctx.used.add(c.template);
  for (const w of words(c.text).map(normalizeWord)) if (w.length > 3) ctx.used.add(w);
  ctx.usedRhymes.add(c.endWord);
}

/** Best of many attempts at one line. */
export function writeLine(templates: readonly string[], ctx: LineContext, target: RhymeTarget, targetSyllables: number, attempts = 48): Candidate | undefined {
  let best: Candidate | undefined;
  for (let i = 0; i < attempts; i++) {
    const template = ctx.rng.pick(templates);
    const c = expand(template, ctx, target);
    if (!c) continue;
    c.score = scoreCandidate(c, ctx, targetSyllables, ctx.voice.flow);
    if (!best || c.score > best.score) best = c;
  }
  return best;
}

export function makePalette(emotion: EmotionFamily, tier: 0 | 1 | 2, genre: Genre, rng: Random): Palette {
  const lex = EMOTION_LEXICON[emotion], t = lex.tiers[tier];
  const images = rng.shuffle(t.images).slice(0, 2);
  if (rng.chance(.6)) images.push(rng.pick(GENRE_FLAVOUR[genre].images));
  return {
    images, abstracts: rng.shuffle(t.abstracts).slice(0, 2), adjectives: rng.shuffle(t.adjectives).slice(0, 2),
    verbs: rng.shuffle(t.verbs).slice(0, 2), atmosphere: rng.pick(lex.atmosphere), theme: rng.pick(lex.themes),
  };
}

export function capitalise(line: string): string {
  return line.replace(/\b(i|i'm|i'll|i've|i'd)\b/g, m => m[0].toUpperCase() + m.slice(1))
    .replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/g, m => m[0].toUpperCase() + m.slice(1))
    .replace(/^[a-z]/, c => c.toUpperCase());
}

export function titleCase(text: string): string {
  const small = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'by', 'for', 'at', 'with']);
  return text.replace(/^(oh|ooh|yeah|hey),?\s+/i, '').split(' ').map((w, i) => i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
