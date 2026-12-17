/** English verb inflection for template slots: base → third person, past, -ing. */

const IRREGULAR_PAST: Record<string, string> = {
  be: 'was', arise: 'arose', awake: 'awoke', bear: 'bore', beat: 'beat', become: 'became', begin: 'began', bend: 'bent',
  bite: 'bit', bleed: 'bled', blow: 'blew', break: 'broke', breed: 'bred', bring: 'brought', build: 'built', burn: 'burned',
  burst: 'burst', buy: 'bought', catch: 'caught', choose: 'chose', cling: 'clung', come: 'came', cost: 'cost', creep: 'crept',
  cut: 'cut', deal: 'dealt', dig: 'dug', dive: 'dove', do: 'did', draw: 'drew', dream: 'dreamed', drink: 'drank', drive: 'drove',
  eat: 'ate', fall: 'fell', feed: 'fed', feel: 'felt', fight: 'fought', find: 'found', flee: 'fled', fling: 'flung', fly: 'flew',
  forget: 'forgot', forgive: 'forgave', freeze: 'froze', get: 'got', give: 'gave', go: 'went', grind: 'ground', grow: 'grew',
  hang: 'hung', have: 'had', hear: 'heard', hide: 'hid', hit: 'hit', hold: 'held', hurt: 'hurt', keep: 'kept', kneel: 'knelt',
  know: 'knew', lay: 'laid', lead: 'led', leap: 'leapt', leave: 'left', lend: 'lent', let: 'let', lie: 'lay', light: 'lit',
  lose: 'lost', make: 'made', mean: 'meant', meet: 'met', pay: 'paid', put: 'put', quit: 'quit', read: 'read', ride: 'rode',
  ring: 'rang', rise: 'rose', run: 'ran', say: 'said', see: 'saw', seek: 'sought', sell: 'sold', send: 'sent', set: 'set',
  shake: 'shook', shine: 'shone', shoot: 'shot', shut: 'shut', sing: 'sang', sink: 'sank', sit: 'sat', sleep: 'slept',
  slide: 'slid', speak: 'spoke', spend: 'spent', spin: 'spun', spit: 'spat', split: 'split', spread: 'spread', spring: 'sprang',
  stand: 'stood', steal: 'stole', stick: 'stuck', sting: 'stung', strike: 'struck', strive: 'strove', swear: 'swore',
  sweep: 'swept', swim: 'swam', swing: 'swung', take: 'took', teach: 'taught', tear: 'tore', tell: 'told', think: 'thought',
  throw: 'threw', tread: 'trod', understand: 'understood', wake: 'woke', wear: 'wore', weave: 'wove', weep: 'wept', win: 'won',
  wind: 'wound', write: 'wrote', overcome: 'overcame', undo: 'undid', withdraw: 'withdrew',
};

const VOWELS = /[aeiou]/;
/** CVC words that double their final consonant: run → running, stop → stopped. */
function doubles(base: string): boolean {
  if (/^(begin|forget|regret|admit|commit|permit|submit|control|patrol|upset|outrun)$/.test(base)) return true;
  // Longer CVC endings are mostly unstressed (open, visit, enter) and do not double.
  if (base.length < 3 || base.length > 4 || (base.match(/[aeiou]+/g)?.length ?? 0) > 1) return false;
  const [a, b, c] = base.slice(-3);
  return !VOWELS.test(a) && VOWELS.test(b) && !VOWELS.test(c) && !/[wxy]/.test(c);
}

export function thirdPerson(base: string): string {
  if (base === 'be') return 'is';
  if (base === 'have') return 'has';
  if (base === 'do' || base === 'go') return `${base}es`;
  if (/(s|x|z|ch|sh)$/.test(base)) return `${base}es`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}

export function pastTense(base: string): string {
  if (Object.hasOwn(IRREGULAR_PAST, base)) return IRREGULAR_PAST[base];
  if (base.endsWith('e')) return `${base}d`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`;
  if (doubles(base)) return `${base}${base.at(-1)}ed`;
  return `${base}ed`;
}

export function presentParticiple(base: string): string {
  if (base === 'be') return 'being';
  if (/ie$/.test(base)) return `${base.slice(0, -2)}ying`;
  if (/[^e]e$/.test(base) && !/(ye|oe)$/.test(base)) return `${base.slice(0, -1)}ing`;
  if (doubles(base)) return `${base}${base.at(-1)}ing`;
  return `${base}ing`;
}

/** "a" or "an" for the following word, by sound for the usual exceptions. */
export function article(next: string): 'a' | 'an' {
  const w = next.toLowerCase();
  if (/^(hour|honest|honou?r|heir)/.test(w)) return 'an';
  if (/^(uni|use|usu|euro|one|once|ewe)/.test(w)) return 'a';
  return /^[aeiou]/.test(w) ? 'an' : 'a';
}
