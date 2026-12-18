import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { initChimera, chimeraModule, setDictionaryText, lyricsToSyllables } from 'audiobus-output-chimera/engine';
import { Singer } from 'audiobus-output-chimera/singer';
import { writeSong } from '../src/song.js';
import { vocalPlan, pronunciations, sungWord } from '../src/ui/vocals.js';

it('renders fitted lyrics through the Chimera worklet at melody pitches', async () => {
  const resolve = createRequire(import.meta.url).resolve;
  await initChimera(readFileSync(resolve('audiobus-output-chimera/chimera.wasm')));
  setDictionaryText(gunzipSync(readFileSync('node_modules/audiobus-output-chimera/data/cmudict.txt.gz')).toString());
  const ipa = (word: string) => lyricsToSyllables(word).flatMap(s => [...s.onset, s.nucleus, ...s.coda]).map(s => s.ipa).join('');
  expect(['love', 'through', 'said'].map(ipa)).toEqual(['lʌv', 'θɹu', 'sɛd']);
  const custom = pronunciations('read=reed, bad entry, BASS = base');
  expect(ipa(sungWord('read', 'had', 'it', custom))).toBe('ɹid');
  expect(ipa(sungWord('read', 'had', 'it', new Map()))).toBe('ɹɛd');
  expect(ipa(sungWord('tear', 'a', 'falls', custom))).toBe('tiɹ');
  expect(ipa(sungWord('tear', 'we', 'apart', custom))).toBe('tɛɹ');
  const { song, score } = writeSong({ form: 'song', seed: 'sing', genre: 'waltz' });
  const verse = score.phrases[1];
  const cues = vocalPlan(song.sections[1], verse);
  const pitches = verse.events.filter(e => ['melody', 'answer'].includes(e.part)).map(e => e.pitch);
  expect(cues.length).toBeGreaterThan(10);
  expect(cues.every(c => pitches.includes(c.pitch) && c.end > c.start)).toBe(true);
  const rap = writeSong(score, { voice: 'rap' });
  expect(vocalPlan(rap.song.sections[1], verse).length).toBeGreaterThan(10);

  // Supply the browser host around the actual worklet and render half a second.
  class Processor {
    port = { onmessage: (_: { data: unknown }) => {}, postMessage: (msg: { type: string }) => {
      if (msg.type === 'error') throw Error(JSON.stringify(msg));
    } };
    process(_inputs: unknown[], _outputs: Float32Array[][]) {}
  }
  let node!: Processor;
  runInNewContext(readFileSync(resolve('audiobus-output-chimera/chimera.worklet.js'), 'utf8'), {
    AudioWorkletProcessor: Processor, sampleRate: 48000,
    registerProcessor: (_: string, Worklet: new (options: unknown) => Processor) => {
      node = new Worklet({ processorOptions: { module: chimeraModule() } });
    },
  });
  const send = (data: unknown) => node.port.onmessage({ data });
  const singer = new Singer({
    schedule: gestures => send({ type: 'schedule', gestures }),
    release: tag => send({ type: 'release', tag }),
  }, () => ({ body: { female: 1, child: 0 }, vibrato: 30 }));
  singer.setSyllables(cues.map(c => c.phone));
  singer.noteOn(cues[0].pitch, 96);
  const block = new Float32Array(128);
  let peak = 0;
  for (let i = 0; i < 188; i++) {
    node.process([], [[block]]);
    peak = Math.max(peak, ...block);
  }
  expect(peak).toBeGreaterThan(.001);
  singer.stop();
});
