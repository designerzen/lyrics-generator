export { LyricSession, writeSong, roleFor } from './song.js';
export type { LyricSong, LyricSection, LyricLine, LyricEcho, LyricOptions, LyricSyllable, LyricRole, VoiceId } from './song.js';
export { songToText, songToLrc, songToJson, songToKaraokeMidi } from './export.js';
export { VOICES, GENRE_VOICE, GENRE_FLAVOUR } from './lexicon/voices.js';
export { EMOTION_LEXICON } from './lexicon/emotions.js';
export { RHYME_FAMILIES } from './lexicon/rhymes.js';
export { RhymeDictionary, rhymeDictionary } from './rhyme.js';
export { syllableCount, lineSyllables, hyphenate, stressPattern } from './phonetics.js';
