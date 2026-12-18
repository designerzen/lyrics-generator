import type { DispatchRecord, Phrase } from 'audiobus-input-composer';
import { Singer } from 'audiobus-output-chimera/singer';
import { initChimera, chimeraModule, lyricsToSyllables, loadDictionary } from 'audiobus-output-chimera/engine';
import worklet from 'audiobus-output-chimera/chimera.worklet.js?url';
import type { LyricSection } from '../song.js';

type Phone = ReturnType<typeof lyricsToSyllables>[number];
interface Cue { start: number; end: number; pitch: number; velocity: number; phone: Phone }

export function vocalPlan(section: LyricSection, phrase: Phrase): Cue[] {
  const notes = new Map(phrase.events.map(n => [n.id, n]));
  const melody = phrase.events.filter(n => n.part === 'melody');
  const cues: Cue[] = [];
  for (const line of section.lines.flatMap(l => l.echo ? [l, l.echo] : [l])) {
    // Reconcile dictionary and spelling counts per word so a mismatch never shifts later words.
    const slots = line.syllables;
    for (let i = 0; i < slots.length;) {
      let j = i + 1;
      while (j < slots.length && !slots[j - 1].wordEnd) j++;
      const word = slots.slice(i, j);
      const phones = lyricsToSyllables(word.map(s => s.text).join(''));
      i = j;
      if (!phones.length) continue;
      const start = word[0].start, last = word.at(-1)!;
      const end = last.start + last.duration;
      const boundary = (k: number) => k === phones.length ? end :
        word.length === phones.length ? word[k].start : start + (end - start) * k / phones.length;
      const events = [...new Set(word.flatMap(s => s.noteIds))].map(id => notes.get(id)!).filter(Boolean);
      phones.forEach((phone, k) => {
        const at = boundary(k);
        const until = phones.length === word.length ? at + word[k].duration : boundary(k + 1);
        const onset = (n: typeof events[number]) => n.start + (n.timing ?? 0);
        const first = events.findLast(n => onset(n) <= at + .001) ?? events[0] ??
          melody.findLast(n => n.start <= at) ?? melody[0];
        const steps = [first, ...events.filter(n => onset(n) > at + .001 && onset(n) < until - .001)];
        steps.forEach((n, idx) => {
          const pitch = n?.pitch ?? 60 + phrase.root;
          cues.push({ start: idx ? onset(n) : at, end: steps[idx + 1] ? onset(steps[idx + 1]) : until,
            pitch, velocity: Math.round(68 + 40 * (n?.velocity ?? .6)),
            phone: idx ? { ...phone, melisma: true } : phone });
        });
      });
    }
  }
  return cues.sort((a, b) => a.start - b.start);
}

export function installVocals(composer: HTMLElement) {
  const enabled = document.querySelector<HTMLInputElement>('#sing')!;
  const level = document.querySelector<HTMLInputElement>('#level')!;
  const status = document.querySelector<HTMLElement>('#vocal-status')!;
  let context: AudioContext | undefined, gain: GainNode | undefined, singer: Singer | undefined;
  let phrase: Phrase | undefined, section: LyricSection | undefined;
  let cues: Cue[] = [], cursor = 0, held: Cue | undefined;
  let anchor = 0, time = NaN, timer = 0;
  function stop() {
    clearInterval(timer);
    singer?.stop();
    held = undefined;
    time = NaN;
  }
  function fail(error: unknown) {
    stop();
    enabled.checked = false;
    status.textContent = 'Voice unavailable · backing only';
    console.error('Chimera', error);
  }
  function volume() {
    if (gain && context) gain.gain.setTargetAtTime(enabled.checked ? level.valueAsNumber / 100 : 0, context.currentTime, .015);
  }
  function plan() {
    if (!phrase || !section || !singer) return;
    cues = vocalPlan(section, phrase);
    singer.setSyllables(cues.map(c => c.phone), 0);
    cursor = 0;
  }
  async function prepare() {
    if (!enabled.checked) return;
    if (context) { await context.resume(); return; }
    const ctx = context = new AudioContext();
    await Promise.all([ctx.resume(), initChimera(), ctx.audioWorklet.addModule(worklet)]);
    const node = new AudioWorkletNode(ctx, 'chimera', { numberOfInputs: 0, outputChannelCount: [2],
      processorOptions: { module: chimeraModule() } });
    node.onprocessorerror = fail;
    node.port.onmessage = e => { if (e.data.type === 'error') fail(e.data.message); };
    gain = ctx.createGain();
    node.connect(gain).connect(ctx.destination);
    volume();
    const body = { female: 1, child: 0 };
    node.port.postMessage({ type: 'body', body });
    singer = new Singer({
      schedule: gestures => node.port.postMessage({ type: 'schedule', gestures, lead: .006 }),
      release: tag => node.port.postMessage({ type: 'release', tag }),
    }, () => ({ body, vibrato: 30 }));
    plan();
    void loadDictionary().catch(() => { status.textContent = 'Using rule-based pronunciation'; });
  }
  const unlock = () => { void prepare().catch(fail); };
  composer.addEventListener('pointerdown', unlock, true);
  composer.addEventListener('keydown', unlock, true);
  enabled.onchange = () => {
    volume();
    if (enabled.checked) unlock();
    else { singer?.stop(); held = undefined; }
  };
  level.oninput = volume;

  function tick() {
    if (!singer || !phrase || !enabled.checked || !Number.isFinite(time)) return;
    const beat = anchor + (performance.now() - time) * phrase.options.tempo / 60000;
    while (cursor < cues.length && cues[cursor].start <= beat) {
      const cue = cues[cursor++];
      if (cue.end <= beat || cues[cursor]?.start <= beat) continue;
      singer.cursor = cursor - 1;
      singer.noteOn(cue.pitch, cue.velocity);
      if (held && held.pitch !== cue.pitch) singer.noteOff(held.pitch);
      held = cue;
    }
    if (held && held.end <= beat) { singer.noteOff(held.pitch); held = undefined; }
  }
  return {
    stop,
    phrase(p: Phrase, s: LyricSection) {
      // Transport.start dispatches beat zero before announcing the phrase.
      // Live bar revisions keep the current transport position.
      const revision = phrase?.index === p.index && Number.isFinite(time);
      const position = revision && phrase ? anchor + (performance.now() - time) * phrase.options.tempo / 60000 : p.start;
      stop();
      anchor = position;
      time = performance.now();
      phrase = p;
      section = s;
      plan();
      tick();
      timer = window.setInterval(tick, 8);
    },
    note(record: DispatchRecord) {
      const event = phrase?.events.find(n => n.id === record.eventId);
      if (!event || (record.bytes[0] & 240) !== 144 || !record.bytes[2]) return;
      anchor = event.start + (event.timing ?? 0);
      time = performance.now() + ((record.at ?? record.time) - record.time);
      tick();
    },
  };
}
