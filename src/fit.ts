import { beatsPerBar, groupStarts, type Meter, type NoteEvent } from 'audiobus-input-composer';
import { hyphenate, isFunctionWord, stressPattern, words } from './phonetics.js';
import type { Random } from './rng.js';

/** One sung or spoken syllable, placed in score time (beats from the start of the song). */
export interface LyricSyllable {
  text: string;
  /** Last syllable of its word: a space follows it when the line is written out. */
  wordEnd: boolean;
  start: number;
  duration: number;
  /** Melody pitch, absent for rap and spoken lines. */
  pitch?: number;
  /** Melody notes this syllable is sung on; more than one is a melisma. */
  noteIds: string[];
  /** 1 strong, 0.5 secondary, 0 weak. */
  stress: number;
}

export interface SyllableUnit { text: string; wordEnd: boolean; stress: number; word: string }

/** Break a line into syllables with display text and stress. */
export function syllabify(line: string): SyllableUnit[] {
  const units: SyllableUnit[] = [];
  for (const word of words(line)) {
    // "oh-oh" and "two-step" sing as their parts, shown with the hyphen kept.
    const parts = word.split('-').filter(Boolean);
    parts.forEach((part, p) => {
      const pieces = hyphenate(part), stress = stressPattern(part);
      const weak = isFunctionWord(part);
      const lastPart = p === parts.length - 1;
      pieces.forEach((text, i) => {
        const end = i === pieces.length - 1;
        units.push({ text: end && !lastPart ? `${text}-` : text, wordEnd: end && lastPart, stress: weak ? 0 : stress[i] ?? 0, word });
      });
    });
  }
  return units;
}

/** How strongly a position in the bar is felt: downbeat 1, group starts .8, beats .55, off-beats less. */
export function metricStrength(start: number, barStart: number, meter: Meter | undefined, duration = 0): number {
  const pos = +(start - barStart).toFixed(4);
  const groups = groupStarts(meter);
  let s: number;
  if (Math.abs(pos) < 1e-3) s = 1;
  else if (groups.some(g => Math.abs(g - pos) < 1e-3)) s = .8;
  else if (Math.abs(pos - Math.round(pos)) < 1e-3) s = .55;
  else if (Math.abs(pos * 2 - Math.round(pos * 2)) < 1e-3) s = .35;
  else s = .2;
  return Math.min(1, s + (duration >= 1 ? .2 : duration >= .75 ? .1 : 0));
}

interface Slot { start: number; duration: number; pitch?: number; ids: string[]; strength: number }

/**
 * Fit syllables to melody notes. A syllable takes one or more consecutive notes (a melisma) and
 * dynamic programming chooses the split that puts stressed syllables on strong, long notes. If a
 * line has more syllables than notes, the longest notes are divided first, as a singer would.
 */
export function fitToMelody(units: readonly SyllableUnit[], notes: readonly NoteEvent[], barStart: (beat: number) => number, meter?: Meter): LyricSyllable[] {
  if (!units.length || !notes.length) return [];
  let slots: Slot[] = [...notes].sort((a, b) => a.start - b.start).map(n => ({
    start: n.start + (n.timing ?? 0), duration: n.duration, pitch: n.pitch, ids: [n.id],
    strength: metricStrength(n.start, barStart(n.start), meter, n.duration),
  }));
  while (slots.length < units.length) {
    let longest = 0;
    slots.forEach((s, i) => { if (s.duration > slots[longest].duration) longest = i; });
    const s = slots[longest], half = s.duration / 2;
    slots = [...slots.slice(0, longest), { ...s, duration: half }, { ...s, start: s.start + half, duration: half, strength: s.strength * .5 }, ...slots.slice(longest + 1)];
  }
  const n = units.length, m = slots.length;
  const cost = (u: number, a: number, b: number): number => {
    const unit = units[u], slot = slots[a];
    const stressCost = unit.stress >= 1 ? (1 - slot.strength) : unit.stress > 0 ? Math.abs(.6 - slot.strength) * .5 : slot.strength * .6;
    const extra = b - a;
    const melisma = extra * (u === n - 1 ? .15 : unit.stress >= 1 ? .45 : .8);
    return stressCost + melisma;
  };
  // best[i][j]: syllables 0..i-1 placed on slots 0..j-1.
  const best = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(Infinity));
  const from = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(-1));
  best[0][0] = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = i; j <= m - (n - i); j++) {
      for (let k = i - 1; k < j; k++) {
        if (best[i - 1][k] === Infinity) continue;
        const c = best[i - 1][k] + cost(i - 1, k, j - 1);
        if (c < best[i][j]) { best[i][j] = c; from[i][j] = k; }
      }
    }
  }
  const spans: [number, number][] = [];
  for (let i = n, j = m; i > 0; i--) { const k = from[i][j]; spans.unshift([k, j - 1]); j = k; }
  return spans.map(([a, b], i) => {
    const first = slots[a], last = slots[b];
    return {
      text: units[i].text, wordEnd: units[i].wordEnd, stress: units[i].stress,
      start: first.start, duration: last.start + last.duration - first.start, pitch: first.pitch,
      noteIds: [...new Set(slots.slice(a, b + 1).flatMap(s => s.ids))],
    };
  });
}

/**
 * Place a rap line on the sixteenth-note grid of one bar, landing its rhyme on the last beat.
 * Stressed syllables prefer eighth-note positions; the spacing mixes sixteenths and eighths.
 */
export function fitToFlow(units: readonly SyllableUnit[], barStart: number, meter: Meter | undefined, rng: Random, { lazy = false } = {}): LyricSyllable[] {
  if (!units.length) return [];
  const beats = beatsPerBar(meter), grid = Math.round(beats * 4);
  const endSlot = grid - 4 + (lazy ? 0 : rng.pick([0, 0, 2]));
  const gaps = units.length - 1;
  // Wider spacing when there are few syllables; a crowded line starts on the downbeat.
  const span = Math.min(endSlot, Math.max(gaps, Math.round(gaps * (lazy ? 2 : 1.5))));
  const twos = span - gaps;
  const gapSizes = rng.shuffle([...new Array(Math.max(0, twos)).fill(2), ...new Array(Math.max(0, gaps - Math.max(0, twos))).fill(1)]);
  while (gapSizes.length > gaps) gapSizes.pop();
  const positions: number[] = [];
  let at = Math.max(0, endSlot - gapSizes.reduce((a, b) => a + b, 0));
  positions.push(at);
  for (const g of gapSizes) positions.push(at += g);
  return units.map((unit, i) => {
    const start = barStart + positions[i] / 4;
    const next = i + 1 < positions.length ? positions[i + 1] : Math.min(grid, positions[i] + 3);
    return { text: unit.text, wordEnd: unit.wordEnd, stress: unit.stress, start, duration: Math.max(.125, (next - positions[i]) / 4 * .9), noteIds: [] };
  });
}

/** Spoken ad-libs: one syllable per eighth note from a given beat. */
export function fitSpoken(units: readonly SyllableUnit[], start: number): LyricSyllable[] {
  return units.map((unit, i) => ({ text: unit.text, wordEnd: unit.wordEnd, stress: unit.stress, start: start + i / 2, duration: .45, noteIds: [] }));
}
