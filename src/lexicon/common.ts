import type { EmotionFamily } from 'audiobus-input-composer';

/** Transitive verbs for "{tverb} the …" slots, split by the feeling they carry. */
export const TRANSITIVE_VERBS: Readonly<Record<'bright' | 'dark', readonly string[]>> = {
  bright: ['hold', 'chase', 'carry', 'find', 'keep', 'light', 'follow', 'raise', 'paint', 'build', 'call', 'touch', 'kiss', 'save', 'open', 'wake', 'catch', 'greet', 'trust', 'sing'],
  dark: ['lose', 'break', 'burn', 'bury', 'drown', 'haunt', 'curse', 'shake', 'fight', 'leave', 'forget', 'hide', 'chase', 'smash', 'drop', 'shut', 'hold', 'carry', 'blame', 'doubt'],
};

export const VALENCE: Readonly<Record<EmotionFamily, 'bright' | 'dark'>> = {
  joy: 'bright', trust: 'bright', anticipation: 'bright', surprise: 'bright',
  fear: 'dark', sadness: 'dark', disgust: 'dark', anger: 'dark',
};

/** Plutchik's primary dyads: the feeling two neighbouring petals make together. */
export const DYADS: Readonly<Record<string, string>> = {
  'joy+trust': 'Love', 'trust+fear': 'Submission', 'fear+surprise': 'Awe', 'surprise+sadness': 'Disapproval',
  'sadness+disgust': 'Remorse', 'disgust+anger': 'Contempt', 'anger+anticipation': 'Aggressiveness', 'anticipation+joy': 'Optimism',
};

/** Words that keep their capital letter in a lyric. */
export const PROPER = /^(i|i'm|i'll|i've|i'd|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|april|june|july|september|october|november|december|jah)$/;
