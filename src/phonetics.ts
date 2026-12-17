/**
 * Spelling-based phonetics for lyric fitting: syllable counts, a rough stress pattern and
 * display hyphenation. English spelling is irregular, so the rules cover the vocabulary a
 * lyric uses and an exception table covers the rest. Counts follow how words are usually sung.
 */

const EXCEPTIONS: Record<string, number> = {
  quiet: 2, poem: 2, poet: 2, idea: 3, ideal: 3, real: 1, create: 2, creation: 3, cruel: 2, fuel: 2, jewel: 2,
  ruin: 2, fluid: 2, fruit: 1, suit: 1, guitar: 2, people: 2, every: 2, everything: 3, everyone: 3, everybody: 4,
  everywhere: 3, evening: 2, different: 2, family: 3, business: 2, chocolate: 2, interest: 2, beautiful: 3,
  fire: 1, desire: 2, higher: 2, flower: 2, power: 2, hour: 1, our: 1, tower: 2, shower: 2, lion: 2, being: 2,
  heaven: 2, seven: 2, eleven: 3, maybe: 2, someone: 2, somewhere: 2, something: 2, somebody: 3, anyone: 3,
  forever: 3, whatever: 3, wherever: 3, however: 3, whenever: 3, tonight: 2, alive: 2, alone: 2, naive: 2,
  science: 2, violence: 3, video: 3, rodeo: 3, neon: 2, chaos: 2, area: 3, mosaic: 3, oasis: 3, cliche: 2,
  recipe: 3, apostrophe: 4, simile: 3, karaoke: 4, coyote: 3, phoenix: 2, queue: 1, eye: 1, eyes: 1, bye: 1,
  goodbye: 2, lie: 1, lies: 1, die: 1, cried: 1, tried: 1, fried: 1, died: 1, skies: 1, ties: 1, prayer: 1,
  layer: 2, player: 2, mayor: 2, wanted: 2, fated: 2, sacred: 2, naked: 2, wicked: 2, rugged: 2, beloved: 3,
  lady: 2, crayon: 2, canyon: 2, onion: 2, union: 2, million: 2, billion: 2, valiant: 2, radiant: 3,
  aria: 3, piano: 3, violin: 3, dial: 2, trial: 2, vial: 2, denial: 3, ocean: 2, oceans: 2, region: 2,
  europe: 2, wednesday: 2, colonel: 2, yacht: 1, iron: 2, warrior: 3, glorious: 3, serious: 3, curious: 3,
  furious: 3, poetry: 3, reunion: 3, react: 2, reality: 4,
};

const VOWEL = /[aeiouy]/;
const vowelAt = (word: string, i: number) => VOWEL.test(word[i] ?? '') && !(word[i] === 'y' && (i === 0 || VOWEL.test(word[i + 1] ?? '') && !VOWEL.test(word[i - 1] ?? 'x')));

export function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z']/g, '');
}

/** Vowel groups with the start index of each, before silent-letter corrections. */
function vowelGroups(word: string): { start: number; end: number }[] {
  const groups: { start: number; end: number }[] = [];
  for (let i = 0; i < word.length; i++) {
    if (!vowelAt(word, i)) continue;
    const start = i;
    while (i + 1 < word.length && vowelAt(word, i + 1)) i++;
    groups.push({ start, end: i + 1 });
  }
  return groups;
}

function ruleSyllables(w: string): number {
  const groups = vowelGroups(w);
  let count = groups.length;
  if (!count) return 1;
  const last = groups[groups.length - 1];
  const tail = w.slice(last.start);
  // Silent final e: "home", "lives", "loved" — but not "candle", "roses", "wanted", "free".
  if (count > 1 && /^e$/.test(tail) && !/[^aeiouy]le$/.test(w) && !/ee$/.test(w)) count--;
  else if (count > 1 && /^e[sd]$/.test(tail)) {
    if (tail === 'ed' && !/[td]ed$/.test(w)) count--;
    if (tail === 'es' && !/(s|x|z|ch|sh|ge|ce|se|ze)es$/.test(w) && !/[^aeiouy]les$/.test(w)) count--;
  }
  // Hiatus: two vowel sounds written together (piano, lion, stadium, chaos, being, happier).
  for (const g of groups) {
    const text = w.slice(g.start, g.end), before = w[g.start - 1] ?? '';
    if (/^ia/.test(text) && !/[ctsgx]/.test(before)) count++;
    else if (/^io/.test(text) && !/[ctsgx]/.test(before)) count++;
    else if (/^iu/.test(text) || /^eo/.test(text) || /^ao/.test(text)) count++;
    else if (/^ua$/.test(text) && before !== 'g' && before !== 'q') count++;
  }
  if (/[^aeiouy]i(er|est)$/.test(w) && count > 1) count++;
  if (/[aeiouy]ing$/.test(w) && /[aeiouy]/.test(w[w.length - 4] ?? '') && !/(ui|qu)ing$/.test(w)) count++;
  if (/[aeiouy]ings$/.test(w) && /[aeiouy]/.test(w[w.length - 5] ?? '')) count++;
  return Math.max(1, count);
}

/** Sung syllables in one word. Contractions follow their sound: "don't" 1, "gonna" 2. */
export function syllableCount(word: string): number {
  const w = normalizeWord(word).replace(/'/g, '');
  if (!w) return 0;
  if (Object.hasOwn(EXCEPTIONS, w)) return EXCEPTIONS[w] || 1;
  // Plural or verb -s of an exception keeps its count ("flowers", "rodeos").
  const stem = w.replace(/s$/, '');
  if (stem !== w && Object.hasOwn(EXCEPTIONS, stem)) return EXCEPTIONS[stem] || 1;
  return ruleSyllables(w);
}

export function words(text: string): string[] {
  return text.split(/[\s—–]+/).map(w => w.replace(/^[^a-zA-Z']+|[^a-zA-Z']+$/g, '')).filter(w => /[a-zA-Z]/.test(w));
}

export function lineSyllables(text: string): number {
  return words(text).reduce((sum, w) => sum + w.split('-').reduce((n, part) => n + syllableCount(part), 0), 0);
}

/** Words that sit on weak beats in natural speech. */
const FUNCTION_WORDS = new Set(`a an the and or but nor so yet of to in on at by for from with as into onto upon
than that this these those it its it's i i'm i'll i've i'd me my mine you you're your yours we we're our us he his him
she her they their them is am are was were be been do does did have has had can could will would shall should may
might must just if when then there their's oh ooh yeah uh like up down out off all no not don't can't won't
gonna wanna gotta 'til till 'cause cause let's who what where`.split(/\s+/));

const UNSTRESSED_PREFIX = /^(a|be|de|re|to|for|un|en|em|ex|con|com|pre|sur|sus|mis|dis|ob|in|im|al|ac|ad|ap|ar|at|be)(?=[^aeiouy]*[aeiouy])/;

/**
 * Stress per syllable (1 strong, 0 weak). Function words are weak, one-syllable content words
 * strong, longer words take stress from common suffixes and prefixes, else the first syllable.
 */
export function stressPattern(word: string): number[] {
  const w = normalizeWord(word);
  const n = syllableCount(w);
  if (n <= 1) return [FUNCTION_WORDS.has(w) ? 0 : 1];
  const pattern: number[] = new Array(n).fill(0);
  let strong = 0;
  if (/(tion|sion|cian|tian)s?$/.test(w)) strong = n - 2;
  else if (/(ity|ical|ic|ial|ious|ian)s?$/.test(w) && n >= 3) strong = n - (/(ity|ical)s?$/.test(w) ? 3 : 2);
  else if (/(ever|elf|self|ee|eer|ique|ade|oon)$/.test(w)) strong = n - 1;
  else if (/^(to|for|a|be|re|de|un|in|en)/.test(w) && UNSTRESSED_PREFIX.test(w) && !/^(re(al|gion|cord|cipe|scue)|de(vil|sert|stiny|cent)|un(der|ion|it)|in(ter|ner|to|fant|ward|terest)|en(ergy|emy|ter)|a(ny|ll|ngel|nger|nswer|pple|rmy|fter|lways|lso|ctive|rrow))/.test(w)) strong = 1;
  pattern[Math.max(0, Math.min(n - 1, strong))] = 1;
  // Secondary stress on long words two syllables away.
  for (let i = strong + 2; i < n; i += 2) pattern[i] = .5;
  return pattern;
}

export function isFunctionWord(word: string): boolean { return FUNCTION_WORDS.has(normalizeWord(word)); }

const DIGRAPH = /^(th|ch|sh|ph|wh|ck|ng|gh|qu|wr|kn)$/;

/**
 * Split a word into its sung syllables for display ("for", "ev", "er"). Always returns exactly
 * syllableCount(word) pieces whose concatenation is the original word.
 */
export function hyphenate(word: string): string[] {
  const n = syllableCount(word);
  if (n <= 1) return [word];
  const lower = word.toLowerCase();
  let groups = vowelGroups(lower);
  // Silent e: first a final one ("home"), then one closing a compound's first part ("some|where").
  const last = groups[groups.length - 1];
  if (groups.length > n && /^e[sd]?$/.test(lower.slice(last.start))) groups = groups.slice(0, -1);
  for (let i = 1; groups.length > n && i < groups.length - 1; i++) {
    const g = groups[i];
    if (lower.slice(g.start, g.end) === 'e' && !VOWEL.test(lower[g.start - 1]) && !VOWEL.test(lower[g.end] ?? 'a')) groups = [...groups.slice(0, i), ...groups.slice(i + 1)], i--;
  }
  // Sung contractions ("ev'ry") join the last syllable.
  while (groups.length > n) groups = groups.slice(0, -1);
  // Hiatus: one written group, two sung vowels ("pi|a|no", "be|ing").
  for (let i = 0; groups.length < n && i < groups.length; i++) {
    const g = groups[i];
    if (g.end - g.start >= 2 && /^(ia|io|iu|eo|ao|ua|ei|oi|ui|ie|ue|uie)/.test(lower.slice(g.start, g.end))) {
      groups = [...groups.slice(0, i), { start: g.start, end: g.start + 1 }, { start: g.start + 1, end: g.end }, ...groups.slice(i + 1)];
    }
  }
  if (groups.length !== n) return evenSplit(word, n);
  const cuts: number[] = [];
  for (let i = 0; i < groups.length - 1; i++) {
    const a = groups[i].end, b = groups[i + 1].start, consonants = lower.slice(a, b);
    const onset = (c: string) => DIGRAPH.test(c) || /^([bcfgp]l|[bcdfgpt]r|st|sp|sk|sw|tw)$/.test(c);
    if (consonants.length <= 1) cuts.push(a);
    else if (consonants.length === 2) cuts.push(onset(consonants) && consonants !== 'st' ? a : a + 1);
    else cuts.push(onset(consonants.slice(-2)) ? b - 2 : b - 1);
  }
  const pieces: string[] = [];
  let from = 0;
  for (const cut of cuts) { pieces.push(word.slice(from, cut)); from = cut; }
  pieces.push(word.slice(from));
  return pieces.some(p => !p) ? evenSplit(word, n) : pieces;
}

function evenSplit(word: string, n: number): string[] {
  const size = word.length / n;
  return Array.from({ length: n }, (_, i) => word.slice(Math.round(i * size), Math.round((i + 1) * size))).filter(Boolean);
}
