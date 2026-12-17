import type { Genre } from 'audiobus-input-composer';

/**
 * A lyrical voice: the conventions a genre's songwriters share. Templates are lines with slots:
 *
 *   {img} {img2}   concrete image from the emotion tier or the genre's setting
 *   {abs}          abstract noun            {adj}   adjective
 *   {verb} {verbs} {verbed} {verbing}       an emotion verb, inflected
 *   {atmo}         weather/time phrase      {inatmo} the same with a preposition ("in the summer rain")
 *   {theme}        song subject             {tverb} {tverbed} a transitive verb ("hold", "chased")
 *   {you}          the addressee            {set}   a place from the genre ("the dancefloor")
 *   {idiom}        first-person idiom ("walk on air")
 *   {like} {as}    a simile starting "like …" / "as … as …"
 *   {adlib}        a genre ad-lib           {title} the song's hook
 *   {mid}          another noun from this line's rhyme family (internal rhyme)
 *
 * A slot name used twice in one line repeats its value ("golden harbour, golden light").
 *   {end:n|v|a}    the rhyme word: noun, base verb or adjective
 *
 * A template ending in {idiom}, {like} or {as} takes its rhyme from that phrase's last word.
 */
export type VoiceId = 'pop' | 'rap' | 'folk' | 'soul' | 'rock' | 'dance' | 'roots' | 'dream';
export type LyricRole = 'intro' | 'verse' | 'prechorus' | 'chorus' | 'bridge' | 'outro';
export type Flow = 'sung' | 'rap' | 'chant';
export type Scheme = 'AABB' | 'ABAB' | 'ABCB' | 'AAAA' | 'AABA' | 'ABBA' | 'XAXA';

export interface Voice {
  id: VoiceId;
  label: string;
  /** Sung lines follow the melody, rap lines follow a sixteenth-note flow, chant lines are short and repeated. */
  flow: Flow;
  /** Rhyme schemes by role, in order of preference. */
  schemes: Partial<Record<LyricRole, Scheme[]>>;
  /** Allow assonant (same-vowel) rhymes, as rap and dance do. */
  slant: boolean;
  /** Probability a chorus line repeats the hook verbatim instead of a new line. */
  hookRepeat: number;
  addressees: string[];
  adlibs: string[];
  /** Hook shapes used to make the song's title and first chorus line. */
  hooks: string[];
  templates: Record<LyricRole, string[]>;
}

const SHARED: Record<LyricRole, string[]> = {
  intro: [],
  verse: [
    'I {tverbed} the {img} beneath the {end:n}',
    'the {img} was {adj} and the night was {end:a}',
    'you said we\'d {verb} until the {end:n}',
    'I keep on {verbing} through the {end:n}',
    'there\'s {abs} in the {img} and {abs} in the {end:n}',
    'I {idiom}',
    'and I {verbed} {like}',
    'we {verb} {like}',
    'out in the {atmo} I {tverbed} your {end:n}',
    'every {img} reminds me of the {end:n}',
    'I left the {img} by the {end:n}',
    'you were {adj} and I was {end:a}',
    'the {atmo} knows what I can\'t {end:v}',
    'all of my {abs} and none of my {end:n}',
    'I\'m {as}',
  ],
  prechorus: [
    'and I can feel it {verbing} in the {end:n}',
    'so tell me why I can\'t {end:v}',
    'it\'s coming like the {img} before the {end:n}',
    'one more {img}, one more {end:n}',
    'don\'t you feel it, don\'t you {end:v}',
    'hold on, hold on to the {end:n}',
    'we\'re almost there, we\'re almost {end:a}',
    'I need to {verb}, I need to {end:v}',
    'and the {img} is getting {end:a}',
    'here it comes, the {end:n}',
  ],
  chorus: [
    '{title}',
    'we {verb} {like}',
    'oh, we\'re {verbing} in the {end:n}',
    'and I {idiom}',
    'you make me {idiom}',
    'all night we {verb} and {end:v}',
    'there\'s nothing like the {end:n}',
    'we\'re {adj}, we\'re {end:a}',
    'say it loud, we\'re {end:a}',
    'come on and {verb} with me {inatmo}',
    '{adj} {img}, {adj} {end:n}',
  ],
  bridge: [
    'what if the {img} was never {end:a}',
    'maybe I was {adj}, maybe I was {end:a}',
    'and when the {img} {verbs} I\'ll {end:v}',
    'if you could see me now you\'d {end:v}',
    'I {verbed} {like}',
    'nobody told me {abs} could {end:v}',
    'so let the {img} {verb}, let it {end:v}',
    'somewhere between the {img} and the {end:n}',
  ],
  outro: [
    '{title}',
    'and the {img} {verbs} {inatmo}',
    'still {verbing}, still {end:a}',
    '{adlib}, {title}',
    'one more time, {title}',
    '{title}, {title}',
    'and we {verb} until the {end:n}',
    'so {verb}, {verb} into the {end:n}',
    "when the {img} is gone, I'll still be {end:a}",
    "I'll carry the {img} and the {end:n}",
  ],
};

export const VOICES: Readonly<Record<VoiceId, Voice>> = {
  pop: {
    id: 'pop', label: 'Pop', flow: 'sung', slant: false, hookRepeat: .5,
    schemes: { verse: ['ABAB', 'AABB', 'XAXA'], prechorus: ['AABB', 'AAAA'], chorus: ['AABB', 'ABAB', 'AAAA'], bridge: ['ABAB', 'XAXA'], outro: ['AAAA'] },
    addressees: ['baby', 'darling', 'my love', 'you'],
    adlibs: ['oh', 'oh-oh', 'hey', 'yeah', 'ooh'],
    hooks: ['{adj} {img}', '{verbing} {inatmo}', 'we {idiom}', '{abs} like this', 'all I want is {abs}', 'back to {set}', '{img} heart'],
    templates: {
      intro: ['{adlib}', '{adlib}, {adlib}'],
      verse: [
        'Saturday night and the {img} is {end:a}',
        'you call my name across {set}',
        'windows down in {set}',
        'your {img} is {adj}, your eyes are {end:a}',
        'I wrote your name on the {img} in the {end:n}',
        'we were {adj} kids in a {adj} {end:n}',
        'I\'ve been {verbing} since the {img} came',
        'turn up the radio, turn down the {end:n}',
      ],
      prechorus: ['baby, don\'t you {end:v}', 'tonight is the night we {end:v}', 'turn it up, turn it {end:a}'],
      chorus: ['{you}, we {verb} {like}', '{you}, you\'re my {end:n}', 'oh-oh, we\'re {end:a}', 'hands up if you {end:v}'],
      bridge: ['{you}, I know you {end:v}', 'take my hand and {end:v}', 'when the lights go down we {end:v}'],
      outro: ['{you}, {title}', 'oh-oh, {title}'],
    },
  },
  rap: {
    id: 'rap', label: 'Rap', flow: 'rap', slant: true, hookRepeat: .55,
    schemes: { verse: ['AABB', 'AAAA'], prechorus: ['AAAA'], chorus: ['AABB', 'AAAA'], bridge: ['AABB'], outro: ['AAAA'] },
    addressees: ['y\'all', 'homie', 'the crew', 'the city', 'my people'],
    adlibs: ['yeah', 'uh', 'check it', 'let\'s go', 'ayy', 'woo', 'what', 'okay', 'look'],
    hooks: ['{adj} on {set}', 'straight from {set}', 'we {idiom}', '{img} and {abs}', 'run it up', '{verbing} for {abs}', 'crown of {img}'],
    templates: {
      intro: ['{adlib}, {adlib}', 'yeah, this one\'s for {set}', 'look, {adlib}', 'it\'s the {img}, {adlib}'],
      verse: [
        'came up from {set} with a {img} and a {end:n}',
        'they never believed, now they {end:v}',
        'I\'m {adj} like a {img} in the {end:n}',
        'pen to the pad like a {img} to the {end:n}',
        'every bar is a {img}, every verse a {end:n}',
        'I {tverbed} the {img} and I {tverbed} the {end:n}',
        'stay {adj}, never {end:a}',
        'from the {img} to the {mid} to the {end:n}',
        'they talk about {abs}, I talk about {end:n}',
        'grinding all day till the {img} turn {end:a}',
        'no days off, I\'m on my {end:n}',
        'cold like the {atmo}, I {tverbed} the {end:n}',
        'put it on the line like a {img} on the {end:n}',
        'mic in my hand and the {img} in my {end:n}',
        '{adlib}, I {idiom}',
        'I\'m on the {mid}, never {end:a}',
        'I keep it {adj}, keep it {end:a}',
        'built from the {img}, built for the {end:n}',
        'they want the {img}, I want the {end:n}',
        'I {verb} {like}',
      ],
      prechorus: ['and they still don\'t {end:v}', 'turn it up, let it {end:v}', 'one time for the {end:n}', 'tell \'em what we {end:v}'],
      chorus: ['{title}, {adlib}', 'we {verb} like it\'s the {end:n}', 'hands up for {set}', 'from {set} to the {end:n}', 'run it back, we {end:v}', 'yeah, we on the {end:n}'],
      bridge: ['real talk, I {tverbed} the {end:n}', 'they don\'t know about the {img} or the {end:n}', 'late nights, {adj} {end:n}', 'mama said {verb}, so I {end:v}'],
      outro: ['{adlib}, {set}', 'that\'s on {set}, {adlib}', '{title}, {adlib}'],
    },
  },
  folk: {
    id: 'folk', label: 'Folk', flow: 'sung', slant: false, hookRepeat: .3,
    schemes: { verse: ['ABCB', 'AABB', 'ABAB'], prechorus: ['AABB'], chorus: ['AABB', 'ABCB', 'AABA'], bridge: ['ABCB'], outro: ['AABB'] },
    addressees: ['my darling', 'my brother', 'my dear', 'old friend', 'mother'],
    adlibs: ['oh', 'la la', 'hey'],
    hooks: ['down by the {img}', 'the {adj} {img}', 'carry me {inatmo}', '{img} on the hill', 'the road to {set}', 'song of {abs}'],
    templates: {
      intro: [],
      verse: [
        'come all you {adj} wanderers and hear of the {end:n}',
        'my mother told me {abs} would come with the {end:n}',
        'down by the {img} where the {img2} grew {end:a}',
        'I walked a hundred miles on the {end:n}',
        'the train went {verbing} through the {atmo}',
        'there was a {adj} girl who lived by the {end:n}',
        'I left my home in the {atmo}',
        'she sang of {abs} and the {adj} {end:n}',
        'the {img} is old and the {img2} is {end:a}',
        'by the light of the {img} I {tverbed} the {end:n}',
        'my father worked the fields till his hands were {end:a}',
        'and the river ran so {end:a}',
      ],
      prechorus: ['so lay me down, lay me {end:a}', 'and the wind will {end:v}', 'oh, carry me {inatmo}'],
      chorus: ['so {verb}, my {end:n}', 'oh, the {img}, the {adj} {end:n}', 'and I\'ll {verb} till the {end:n}', 'lay me down by the {end:n}', 'will you {verb} with me, {you}'],
      bridge: ['and the years went by like the {end:n}', 'I came back to the {img} but it was {end:a}', 'the old {img} still {verbs} for the {end:n}'],
      outro: ['{title}', 'and the {img} goes {verbing} on', 'la la, {title}'],
    },
  },
  soul: {
    id: 'soul', label: 'Soul', flow: 'sung', slant: false, hookRepeat: .55,
    schemes: { verse: ['AABB', 'ABAB'], prechorus: ['AABB'], chorus: ['AABB', 'AAAA'], bridge: ['ABAB'], outro: ['AAAA'] },
    addressees: ['baby', 'sugar', 'darling', 'honey', 'my love'],
    adlibs: ['ooh', 'oh baby', 'yeah yeah', 'mm', 'oh-oh-oh', 'hey'],
    hooks: ['{adj} love', 'ooh, {abs}', '{you}, {verb} with me', 'sweet {abs}', 'on the one', '{verbing} on {abs}'],
    templates: {
      intro: ['{adlib}', 'mm, {adlib}'],
      verse: [
        'ooh {you}, you got me {verbing} like the {end:n}',
        'I\'ve been {verbing} for your {end:n}',
        'sugar, when you {verb} I feel {end:a}',
        'your love is {adj}, your love is {end:a}',
        'you bring the {img}, I bring the {end:n}',
        'all I need is your {img} and your {end:n}',
        'let\'s get down to the {img} and the {end:n}',
        'I can\'t stop {verbing}, {you}',
        'every little {img} you do is {end:a}',
      ],
      prechorus: ['so come on, {you}, let\'s {end:v}', 'don\'t you know I {end:v}', 'ooh, it\'s so {end:a}'],
      chorus: ['{you}, let\'s {verb}', 'ooh, you\'re my {end:n}', 'hold me {inatmo}', 'sweet, sweet {end:n}', 'yeah, you got the {end:n}'],
      bridge: ['I know we\'ve had our {end:n}', 'but, {you}, I {end:v}', 'say you\'ll {verb}, say you\'ll {end:v}'],
      outro: ['{adlib}, {title}', 'ooh, {title}', 'yeah yeah, {you}'],
    },
  },
  rock: {
    id: 'rock', label: 'Rock', flow: 'sung', slant: false, hookRepeat: .45,
    schemes: { verse: ['AABB', 'ABAB'], prechorus: ['AABB'], chorus: ['AABB', 'AAAA'], bridge: ['ABAB'], outro: ['AAAA'] },
    addressees: ['you', 'brother', 'my friend', 'kid'],
    adlibs: ['hey', 'whoa', 'yeah', 'oh'],
    hooks: ['born to {verb}', '{adj} and alive', 'we are the {img}', 'tear down the {img}', '{verbing} on {set}', 'into the {atmo}'],
    templates: {
      intro: ['{adlib}!', 'one, two, three, four'],
      verse: [
        'we were {verbing} down at {set} with nothing to {end:v}',
        'tear down the {img}, burn the {end:n}',
        'there\'s a {img} in my chest and it\'s {verbing} {end:a}',
        'I\'ve got a {adj} heart and a {end:n}',
        'the {img} is loud and the {img2} is {end:a}',
        'turn it up till the {img} shakes the {end:n}',
        'we never asked for the {img} or the {end:n}',
        'nobody\'s gonna {tverb} our {end:n}',
      ],
      prechorus: ['so raise your hands and {end:v}', 'we won\'t back down, we won\'t {end:v}', 'here we go, here we {end:v}'],
      chorus: ['we are the {img}, we are the {end:n}', 'and we {verb} {like}', 'sing it loud, sing it {end:a}', 'whoa, we\'re {end:a}'],
      bridge: ['when it all comes down we {end:v}', 'and the {img} is all we {end:v}', 'hey! hey! we\'re {end:a}'],
      outro: ['{title}!', 'whoa, {title}', '{adlib}, we\'re {adj}'],
    },
  },
  dance: {
    id: 'dance', label: 'Dance', flow: 'chant', slant: true, hookRepeat: .75,
    schemes: { verse: ['AABB', 'AAAA'], prechorus: ['AAAA'], chorus: ['AAAA', 'AABB'], bridge: ['AABB'], outro: ['AAAA'] },
    addressees: ['everybody', 'you', 'the crowd', 'baby'],
    adlibs: ['hey', 'oh', 'come on', 'let\'s go', 'ah', 'yeah'],
    hooks: ['{verb} with me', '{adj} tonight', 'feel the {img}', 'lose control', '{verbing} {inatmo}', 'all night long', 'move your body'],
    templates: {
      intro: ['{adlib}', 'are you ready?', 'feel it, {adlib}'],
      verse: [
        'lights down low in {set}',
        'feel the {img} moving through the {end:n}',
        'bodies {verbing} in the {end:n}',
        'heart beat {adj}, heart beat {end:a}',
        'we don\'t stop till the {end:n}',
        'one more time, the {img} is {end:a}',
        'take me higher, take me {end:a}',
        'can you feel the {end:n}',
        'move to the {img}, move to the {end:n}',
      ],
      prechorus: ['up, up, up to the {end:n}', 'can you feel it {verbing}', 'here it comes, here it comes, the {end:n}'],
      chorus: ['{title}', '{title}, {title}', '{verb}, {verb}, {verb}', 'all night long we {end:v}', 'feel the {end:n}', 'hands up, {end:a}'],
      bridge: ['just breathe, just {end:v}', 'close your eyes and {end:v}', 'let the {img} {end:v}'],
      outro: ['{title}', '{adlib}, {title}', 'all night long'],
    },
  },
  roots: {
    id: 'roots', label: 'Roots & riddim', flow: 'chant', slant: true, hookRepeat: .6,
    schemes: { verse: ['AABB', 'AAAA'], prechorus: ['AABB'], chorus: ['AABB', 'AAAA'], bridge: ['AABB'], outro: ['AAAA'] },
    addressees: ['my people', 'the people', 'everyone', 'my sister', 'my brother'],
    adlibs: ['oh yeah', 'whoa-oh', 'come on', 'hear me now', 'eh', 'yeah yeah'],
    hooks: ['rise up', 'one {abs}', '{verb} together', '{img} in the sun', 'we {idiom}', 'hold on to {abs}'],
    templates: {
      intro: ['{adlib}', 'this one goes out to {you}', '{adlib}, {adlib}'],
      verse: [
        'early in the morning when the {img} {verbs}',
        '{you}, don\'t you worry about the {end:n}',
        'we gonna {verb} with the {img} and the {end:n}',
        'I hear the drum from {set}',
        'from the hills to {set}',
        'the {img} is calling and we {end:v}',
        'every {img} is a {end:n}',
        'we keep on {verbing} in the {end:n}',
        'sing it to the {img}, sing it to the {end:n}',
      ],
      prechorus: ['and the people {end:v}', 'one {img}, one {end:n}', 'come together, {end:v}'],
      chorus: ['{title}, {you}', 'rise up, rise up and {end:v}', 'we {verb} {inatmo}', 'oh, the {img} and the {end:n}'],
      bridge: ['hear me now, {you}', 'the {img} can\'t {tverb} the {end:n}', 'stand up, stand {end:a}'],
      outro: ['{title}', '{adlib}, {title}', 'one more time, {title}'],
    },
  },
  dream: {
    id: 'dream', label: 'Dream', flow: 'sung', slant: true, hookRepeat: .5,
    schemes: { verse: ['XAXA', 'ABCB'], prechorus: ['AABB'], chorus: ['AAAA', 'XAXA'], bridge: ['XAXA'], outro: ['AAAA'] },
    addressees: ['you', 'love', 'stranger'],
    adlibs: ['ah', 'mm', 'oh'],
    hooks: ['{adj} {img}', '{atmo}', 'into the {atmo}', '{img} and {img2}', 'drift'],
    templates: {
      intro: [],
      verse: [
        '{atmo}',
        '{adj} {img}, {adj} {end:n}',
        'the {img} is {end:a}',
        'slow {img}, slow {end:n}',
        'I {verb} into the {end:n}',
        'nothing but the {end:n}',
        '{img} on the water',
        'and the {img} {verbs}',
        'somewhere a {end:n}',
      ],
      prechorus: ['closer, closer, {end:a}', 'and we {end:v}', 'all the {end:n}'],
      chorus: ['{title}', 'we {verb} {inatmo}', '{adj}, {adj}, {end:a}', 'into the {end:n}'],
      bridge: ['{img}, {img2}', 'we were {end:a}', 'and the {end:n}'],
      outro: ['{title}', '{atmo}', 'ah'],
    },
  },
};

for (const voice of Object.values(VOICES)) {
  for (const role of Object.keys(SHARED) as LyricRole[]) {
    // The dream voice keeps its fragments spare; everyone else also draws from the shared bank.
    if (voice.id !== 'dream') voice.templates[role] = [...voice.templates[role], ...SHARED[role]];
  }
}

export const GENRE_VOICE: Readonly<Record<Genre, VoiceId>> = {
  pop: 'pop', synthwave: 'pop', chiptune: 'pop',
  'boom-bap': 'rap', trap: 'rap',
  waltz: 'folk', galant: 'folk',
  jazz: 'soul', bossa: 'soul', funk: 'soul', 'neo-soul': 'soul',
  rock: 'rock', 'post-rock': 'rock',
  house: 'dance', techno: 'dance', trance: 'dance', disco: 'dance', garage: 'dance', amapiano: 'dance', dnb: 'dance',
  reggae: 'roots', dub: 'roots', afrobeat: 'roots', latin: 'roots', reggaeton: 'roots',
  ambient: 'dream', minimal: 'dream', idm: 'dream',
};

/** Genre colour: where the song happens, what it is full of, what the voice shouts. */
export interface GenreFlavour { settings: string[]; images: string[]; adlibs?: string[] }

export const GENRE_FLAVOUR: Readonly<Record<Genre, GenreFlavour>> = {
  pop: { settings: ['the city lights', 'the summer heat', 'the backseat', 'the party', 'the boulevard'], images: ['radio', 'heartbeat', 'polaroid', 'sparkle', 'skyline'] },
  synthwave: { settings: ['the neon highway', 'the arcade', 'the midnight drive', 'the skyline', 'the chrome city'], images: ['neon', 'cassette', 'chrome', 'laser', 'headlight', 'palm'] },
  chiptune: { settings: ['the final level', 'the pixel world', 'the high score', 'the arcade'], images: ['pixel', 'joystick', 'level', 'cartridge', 'coin', 'sprite'], adlibs: ['level up', 'game on', 'continue'] },
  'boom-bap': { settings: ['the block', 'the cipher', 'the corner', 'the subway', 'the stoop'], images: ['vinyl', 'boombox', 'notebook', 'concrete', 'crate', 'microphone'], adlibs: ['word up', 'check it'] },
  trap: { settings: ['the city', 'the come-up', 'the late night', 'the top floor', 'the grind'], images: ['crown', 'diamond', 'skyline', 'engine', 'ice', 'throne'], adlibs: ['skrrt', 'ayy', 'yeah yeah'] },
  waltz: { settings: ['the ballroom', 'the old village', 'the riverside', 'the dancehall'], images: ['violin', 'candle', 'lantern', 'locket', 'carriage'] },
  galant: { settings: ['the garden', 'the meadow', 'the fountain', 'the old court'], images: ['rose', 'fountain', 'nightingale', 'meadow', 'harpsichord'] },
  jazz: { settings: ['the smoky room', 'the late show', 'the corner bar', 'the midnight club'], images: ['saxophone', 'piano', 'cigarette', 'spotlight', 'moonlight'] },
  bossa: { settings: ['the beach', 'the bay', 'the boardwalk', 'the seaside'], images: ['seabreeze', 'guitar', 'sunset', 'wave', 'shoreline'] },
  funk: { settings: ['the dancefloor', 'the groove', 'the party', 'the funky town'], images: ['bassline', 'groove', 'boogie', 'platform', 'horn'], adlibs: ['get down', 'on the one', 'uh'] },
  'neo-soul': { settings: ['the late night', 'the candlelight', 'the rooftop', 'the slow jam'], images: ['incense', 'vinyl', 'candle', 'velvet', 'honey'] },
  rock: { settings: ['the highway', 'the stage', 'the garage', 'the arena', 'the open road'], images: ['amplifier', 'guitar', 'thunder', 'engine', 'leather'] },
  'post-rock': { settings: ['the horizon', 'the distant shore', 'the long road', 'the cathedral'], images: ['static', 'horizon', 'cathedral', 'satellite', 'ocean'] },
  house: { settings: ['the dancefloor', 'the basement', 'the warehouse', 'the club'], images: ['speaker', 'strobe', 'groove', 'bassline', 'heartbeat'] },
  techno: { settings: ['the warehouse', 'the machine', 'the underground', 'the strobe light'], images: ['machine', 'pulse', 'steel', 'strobe', 'circuit'] },
  trance: { settings: ['the open sky', 'the endless night', 'the stratosphere', 'the horizon'], images: ['laser', 'sky', 'starlight', 'wave', 'euphoria'] },
  disco: { settings: ['the dancefloor', 'the mirrorball', 'the spotlight', 'the disco'], images: ['mirrorball', 'glitter', 'spotlight', 'sequin', 'boogie'], adlibs: ['ooh', 'get down', 'woo'] },
  garage: { settings: ['the late night', 'the rewind', 'the after party', 'the two-step'], images: ['bassline', 'rewind', 'speaker', 'streetlight'], adlibs: ['rewind', 'come on'] },
  amapiano: { settings: ['the summer night', 'the sunset', 'the dance circle', 'the party'], images: ['log drum', 'sunset', 'shaker', 'summer'] },
  dnb: { settings: ['the rave', 'the jungle', 'the underground', 'the bassline'], images: ['breakbeat', 'bassline', 'siren', 'rush', 'jungle'], adlibs: ['big up', 'come on', 'rewind'] },
  reggae: { settings: ['the hillside', 'the sound system', 'the yard', 'the sunshine'], images: ['sunshine', 'riddim', 'drum', 'mountain', 'river'], adlibs: ['jah', 'one love', 'irie'] },
  dub: { settings: ['the sound system', 'the echo chamber', 'the speaker stack', 'the yard'], images: ['echo', 'bassline', 'speaker', 'smoke', 'thunder'], adlibs: ['dub it', 'echo'] },
  afrobeat: { settings: ['the market', 'the street party', 'the village', 'the dance circle'], images: ['drum', 'horn', 'sun', 'market', 'fire'], adlibs: ['oya', 'eh', 'shake it'] },
  latin: { settings: ['the plaza', 'the fiesta', 'the warm night', 'the boardwalk'], images: ['conga', 'guitar', 'sunset', 'fiesta', 'rose'], adlibs: ['dale', 'olé', 'baila'] },
  reggaeton: { settings: ['the club', 'the summer night', 'the street party', 'la noche'], images: ['dembow', 'summer', 'neon', 'heat'], adlibs: ['dale', 'baila', 'eh'] },
  ambient: { settings: ['the fog', 'the tide', 'the hush', 'the slow light'], images: ['tide', 'cloud', 'fog', 'glass', 'feather'] },
  minimal: { settings: ['the loop', 'the white room', 'the grid', 'the line'], images: ['loop', 'pulse', 'line', 'grid', 'signal'] },
  idm: { settings: ['the circuit', 'the signal', 'the glitch', 'the static'], images: ['circuit', 'signal', 'glitch', 'static', 'code'] },
};
