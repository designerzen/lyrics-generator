/** Debug view: each line with its syllable count against the notes it was written for. */
import type { EmotionFamily, Genre } from 'audiobus-input-composer';
import { writeSong } from '../src/index.js';

const [genre = 'pop', emotion = 'joy', intensity = String(2 / 3), seed = 'first-light'] = process.argv.slice(2).filter((a: string) => a !== '--');
const { song } = writeSong({ seed, genre: genre as Genre, emotion: emotion as EmotionFamily, intensity: Number(intensity), form: 'song', parts: ['melody', 'bass', 'harmony', 'percussion', 'pad', 'arp', 'answer'] });
console.log(`${song.title} — ${song.voice}`);
for (const s of song.sections) {
  console.log(`[${s.name} · ${s.role} · ${s.label}${s.dyad ? ' · ' + s.dyad : ''} · ${s.scheme ?? ''}]`);
  for (const l of s.lines) {
    const mel = l.syllables.filter(x => x.noteIds.length > 1).length;
    console.log(`  ${l.scheme} ${String(l.syllables.length).padStart(2)}/${String(l.target).padEnd(2)} mel:${mel} ${l.device ?? ''}\t${l.syllables.map(x => x.text + (x.wordEnd ? ' ' : '')).join('·')}`);
  }
}
