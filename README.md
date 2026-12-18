# Lyrics generator

Press Play to hear [Chimera](https://github.com/designerzen/audiobus-output-chimera)
sing over the composer's band. Toggle **Sing with Chimera** for instrumental playback
or adjust **Vocal level** while listening. Lyric style controls the writing.
Rap follows the syllable grid using melody pitches, falling back to the tonic
when there is no melody. The singer loads CMUdict before planning vocals, with spelling rules as a fallback.
Open **Pronunciation** to enter sound-alikes such as `read=red, wind=whined`.
Each replacement applies to every occurrence from the next phrase, including WAV
recordings. Shared links carry the overrides. Written lyrics stay unchanged. **Save as WAV** starts a fresh performance and records the internal band and
vocals locally in real time with Mediabunny. Keep the tab visible. A full song
downloads automatically at the end. Use **Finish WAV** to end a loop or save
a shorter take. Stereo 16-bit WAV uses about 11 MB per minute.

**Share track** opens the device share sheet when available. **Copy link**
copies a URL containing the song settings, lyric seed, hook and mix levels.
Anyone with the link can read those settings and regenerate the song. The link
does not upload audio or replay live edits. Send the WAV for the exact take.

AudioWorklet requires HTTPS or localhost. The app uses Chimera's standalone
engine and singer, so the audiobus host peer is unnecessary. See the bundled
[Chimera](public/LICENSE-chimera) and [CMUdict](public/LICENSE-cmudict) notices.


Procedural song lyrics that fit the music made by [audiobus-input-composer](https://github.com/designerzen/audiobus-input-composer). You pick a feeling on the composer's Plutchik emotion star and a genre. The composer writes the song, and the lyricist writes words to that song's melody, in the genre's style.

The lyrics follow the same score the composer plays and exports:

- **Same arrangement.** Each composer section becomes a songwriting role: Intro, Verse, Build (pre-chorus), Chorus, Bridge and Outro. Choruses and pre-choruses come back with the same words, just as the composer brings back its theme. Verses get new words. Loop-mode sections (Establish/Develop/Contrast/Return, Drop, Hook and so on) are mapped by name and role.
- **Same melody.** Sung lines get two bars each. A line is chosen to have about as many syllables as that bar pair has melody notes. Each syllable is then placed on a note by dynamic programming, which puts stressed syllables on strong beats and long notes. Spare notes become melismas, and the longest notes are split if a line runs over. Rap lines get one bar each on a sixteenth-note flow that lands the rhyme on the last beat. Energy and tempo set how dense the flow is.
- **Same feeling.** The vocabulary comes from the selected Plutchik family and intensity tier (Serenity → Joy → Ecstasy, and so on). Each bridge borrows the neighbouring petal and is labelled with the dyad they make together (Love, Awe, Remorse and so on). Changing the emotion during playback rewrites the words from the next phrase.
- **Backing vocals.** When the composer's *answer* part plays in the gaps, the lyric adds an echo of the line's last words or an ad-lib, sung on those notes.

## Run it

Use Node.js 22.12 or later and pnpm.

```sh
pnpm install
pnpm dev            # open the printed address
pnpm test           # unit, whole-song and page tests
pnpm check          # type checking
pnpm build          # static site in dist/
pnpm lyrics -- boom-bap anger 0.9 my-seed   # print a lyric sheet in the terminal
```

On the page, steer the music with the composer on the left: the star, genre, tempo, **Start**. The lyric sheet on the right rewrites itself, and while the song plays it highlights each syllable as it sounds. **Voice** overrides the genre's lyrical style. **Hook idea** builds the title and chorus around your phrase. **New words** keeps the music and writes different lyrics. The URL saves the music and lyric settings.

### Exports

| Button | What you get |
| --- | --- |
| Copy lyrics / `.txt` | A lyric sheet with section headings, Plutchik labels and backing vocals in brackets |
| `.lrc` | Enhanced LRC, with one timestamp per line and one per word, at the composer's tempo |
| `.kar` | The composer's own MIDI export with an added track of lyric events (FF 05), one per syllable, timed to its note |
| `.json` | The full lyric score: every syllable's beat, duration, pitch, melody note ids and stress |

## Genre voices

Each of the composer's 28 genres maps to a voice with its own rhyme schemes, line templates, addressees, ad-libs and setting:

| Voice | Genres | Conventions |
| --- | --- | --- |
| Pop | pop, synthwave, chiptune | ABAB and AABB verses, a repeated hook, "baby" and "my love" |
| Rap | boom-bap, trap | One line per bar, AAAA and AABB runs, slant rhymes, internal rhymes, boasts and ad-libs |
| Folk | waltz, galant | ABCB ballad stanzas, "come all you…", roads, rivers, rails and kin |
| Soul | jazz, bossa, funk, neo-soul | "Ooh baby", call and response, sweet talk |
| Rock | rock, post-rock | Anthems: "we are the…", "born to…", shouted hooks |
| Dance | house, techno, trance, disco, garage, amapiano, dnb | Short chants, heavy hook repetition, "hands up" |
| Roots | reggae, dub, afrobeat, latin, reggaeton | Call and response, "rise up", "my people", genre ad-libs |
| Dream | ambient, minimal, idm | Sparse imagistic fragments and repeated adjectives |

Each genre also adds its own places, images and shouts. Synthwave has the neon highway and cassettes. Boom-bap has the cipher and vinyl. Dub has the echo chamber.

## How a line is written

1. **Song memory.** A song keeps a hook (its title) and a palette of motif words, two images, two abstract nouns and an atmosphere, which keep coming back. This is the lyrical counterpart of the composer's motif.
2. **Rhyme scheme.** Each section picks a scheme from its voice. A leading line opens a rhyme family chosen for the emotion. Following lines must end in the same family, or in a same-vowel family for slant-rhyming voices. Hook lines anchor the chorus rhyme.
3. **Templates.** Lines are templates with slots for images, abstract nouns, adjectives and verbs. Verbs are inflected for person and tense. Other slots hold the addressee, the genre setting, idioms ("wear my heart on my sleeve"), similes ("like a moth to a flame"), internal rhymes and the hook. If a slot name appears twice in one line, it repeats the same word for parallelism ("golden harbour, golden light").
4. **Search.** About 48 candidates are scored on syllable fit, the emotion's vocabulary (words from the Plutchik opposite count against a line), motif words, devices and freshness. The best candidate is kept.

The rhyming dictionary in `src/lexicon/rhymes.ts` has about 185 perfect-rhyme families and 2,700 words, tagged with part of speech and stressed vowel. Words it doesn't know rhyme by their longest shared ending. The emotion banks in `src/lexicon/emotions.ts` hold images, abstract nouns, adjectives, verbs, idioms, similes, themes and atmosphere for every Plutchik family and intensity tier.

## Library use

```ts
import { compose } from 'audiobus-input-composer';
import { writeSong, LyricSession, songToText, songToKaraokeMidi } from './src/index.js';

const { song, score } = writeSong({ seed: 'first-light', genre: 'trap', emotion: 'anticipation', intensity: .9, form: 'song' });
console.log(songToText(song));

// Follow a live performance: plan the song, then refit each phrase as the composer plays it.
const session = new LyricSession(score.options, { theme: 'city of glass' });
session.plan(score);
composerElement.addEventListener('composer-phrase', e => render(session.phrase(e.detail)));
```

`writeSong` takes a composer `Score` or composer options, plus `{ voice, lyricSeed, theme }`. The same seed always writes the same words.

## Limits

- Syllable counts, stress and hyphenation come from spelling rules plus an exception list, not a pronouncing dictionary, so some unusual words are miscounted.
- The words are assembled from templates, so they can be odd or ungrammatical, especially with intense tiers and slant rhymes. Treat them as drafts and prompts.
- Highlighting during playback follows the composer's note events. Rap and spoken lines follow the beat instead.
- The composer's default meter is 4/4 for every genre, Waltz included. Choose 3/4 in the composer for a waltz-time ballad, and the lyrics will follow.
