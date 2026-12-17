/** Print a lyric sheet: pnpm lyrics -- [genre] [emotion] [intensity] [seed] */
import { GENRES, FAMILIES, type EmotionFamily, type Genre } from 'audiobus-input-composer';
import { songToText, writeSong } from '../src/index.js';

const [genre = 'pop', emotion = 'joy', intensity = '0.67', seed = 'first-light'] = process.argv.slice(2).filter((a: string) => a !== '--');
if (!GENRES.includes(genre as Genre) || !FAMILIES.includes(emotion as EmotionFamily)) {
  console.error(`genre: ${GENRES.join(', ')}\nemotion: ${FAMILIES.join(', ')}`);
  process.exit(1);
}
const { song } = writeSong({ seed, genre: genre as Genre, emotion: emotion as EmotionFamily, intensity: Number(intensity), form: 'song', parts: ['melody', 'bass', 'harmony', 'percussion', 'pad', 'arp', 'answer'] });
console.log(songToText(song));
