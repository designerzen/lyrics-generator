import { scoreToMidi, type Score } from 'audiobus-input-composer';
import type { LyricSong } from './song.js';

/** A plain lyric sheet with section headings, ready to read or print. */
export function songToText(song: LyricSong, { echoes = true } = {}): string {
  const out = [song.title.toUpperCase(), `${song.genre} · ${song.voice} voice · ${song.emotion} (${Math.round(song.intensity * 100)}%) · ${song.tempo} BPM`, ''];
  for (const section of song.sections) {
    const tags = [section.label, section.dyad && `bridge dyad: ${section.dyad}`].filter(Boolean).join(', ');
    out.push(`[${section.name}${tags ? ` — ${tags}` : ''}]`);
    if (!section.lines.length) out.push(section.instrumental ? '(instrumental)' : '');
    for (const line of section.lines) {
      out.push(line.spoken ? `(${line.text})` : line.text + (echoes && line.echo ? `  (${line.echo.text})` : ''));
    }
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

const clock = (seconds: number) => {
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
};

/**
 * Enhanced LRC: one timed line per lyric line plus word timings, so karaoke players and
 * subtitle tools can follow the composer's audio export at the same tempo.
 */
export function songToLrc(song: LyricSong): string {
  const secs = (beat: number) => beat * 60 / song.tempo;
  const out = [`[ti:${song.title}]`, `[by:lyrics-generator]`, `[re:audiobus-input-composer ${song.genre}]`, ''];
  for (const section of song.sections) {
    for (const line of section.lines) {
      let words = '';
      let wordStart = true;
      for (const s of line.syllables) {
        if (wordStart) words += `<${clock(secs(s.start))}>`;
        words += s.text + (s.wordEnd ? ' ' : '');
        wordStart = s.wordEnd;
      }
      out.push(`[${clock(secs(line.start))}]${words.trim()}`);
    }
  }
  return out.join('\n') + '\n';
}

function variableLength(value: number): number[] {
  const result = [value & 127];
  while ((value = Math.floor(value / 128)) > 0) result.unshift((value & 127) | 128);
  return result;
}
const be = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * (bytes - 1 - i))) & 255);
const meta = (type: number, text: string): number[] => {
  const bytes = [...new TextEncoder().encode(text)];
  return [255, type, ...variableLength(bytes.length), ...bytes];
};

/**
 * The composer's MIDI file with a second track of lyric meta events (FF 05), one per syllable,
 * placed on the notes they are sung on. Lines end with a carriage return and sections with a
 * line feed (RP-026), so karaoke players page the words as the song plays.
 */
export function songToKaraokeMidi(song: LyricSong, score: Score): Uint8Array {
  const base = scoreToMidi(score);
  const events: { tick: number; data: number[] }[] = [{ tick: 0, data: meta(3, 'Lyrics') }, { tick: 0, data: meta(1, `@T${song.title}`) }];
  for (const section of song.sections) {
    section.lines.forEach((line, li) => {
      line.syllables.forEach((s, si) => {
        const lastOfLine = si === line.syllables.length - 1;
        const lastOfSection = lastOfLine && li === section.lines.length - 1;
        const text = s.text + (lastOfSection ? '\n' : lastOfLine ? '\r' : s.wordEnd ? ' ' : '');
        events.push({ tick: Math.max(0, Math.round(s.start * 480)), data: meta(5, text) });
      });
    });
  }
  events.sort((a, b) => a.tick - b.tick);
  const track: number[] = [];
  let previous = 0;
  for (const e of events) { track.push(...variableLength(e.tick - previous), ...e.data); previous = e.tick; }
  track.push(0, 255, 47, 0);
  const out = new Uint8Array(base.length + 8 + track.length);
  out.set(base);
  // Format 1, two tracks: the composer's performance, then the words.
  out[9] = 1; out[11] = 2;
  out.set([77, 84, 114, 107, ...be(track.length, 4), ...track], base.length);
  return out;
}

export function songToJson(song: LyricSong): string {
  return JSON.stringify(song, (_key, value) => typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 1000) / 1000 : value, 2);
}
