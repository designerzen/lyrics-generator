import { audition, recordMix } from './mix.js';
import { installVocals } from './vocals.js';
import 'audiobus-input-composer/component';
import {
  compose, EMOTIONS, PARTS, COMPOSER_CONTROL_CHANGE, COMPOSER_NOTE, COMPOSER_PHRASE, COMPOSER_STATE_CHANGE,
  type ComposerOptions, type DispatchRecord, type Phrase, type Score,
} from 'audiobus-input-composer';
import type { AudioBusComposer } from 'audiobus-input-composer/component';
import { LyricSession, type LyricOptions, type LyricSection, type LyricSong, type VoiceId } from '../song.js';
import { GENRE_VOICE, VOICES } from '../lexicon/voices.js';
import { songToJson, songToKaraokeMidi, songToLrc, songToText } from '../export.js';
import { hashString } from '../rng.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const composer = $<AudioBusComposer>('composer');
const vocals = installVocals(composer);
const voiceSelect = $<HTMLSelectElement>('voice');
const themeInput = $<HTMLInputElement>('theme');
const seedInput = $<HTMLInputElement>('lyric-seed');
const sectionsEl = $<HTMLDivElement>('sections');
const status = $<HTMLSpanElement>('status');

let session: LyricSession;
let score: Score;
let song: LyricSong;
let playing = false;
/** Melody note id → the syllable elements sung on it. */
let noteMap = new Map<string, HTMLElement[]>();
let currentKey: number | undefined;
/** Note ids of the phrase now sounding: a phrase is composed a little before the last one ends. */
let currentEvents = new Set<string>();

// ---------- settings in the URL, so a link brings back the same song and words ----------
const MUSIC_KEYS = ['seed', 'genre', 'emotion', 'intensity', 'energy', 'tempo', 'root', 'mode', 'algorithm', 'meter', 'form', 'songLength', 'swing', 'bars', 'exploration', 'variation', 'tuning', 'groove', 'dynamics', 'transitions'] as const;

const complex = ['cycles', 'pinned', 'motif', 'genreMix', 'algorithmMix'] as const;
const sounds = $<HTMLInputElement>('sounds');
const sing = $<HTMLInputElement>('sing');
const level = $<HTMLInputElement>('level');
const bandLevel = composer.shadowRoot?.querySelector<HTMLInputElement>('[name="volume"]');

function readHash(): { music: Partial<ComposerOptions>; lyrics: LyricOptions } {
  const params = new URLSearchParams(location.hash.slice(1));
  const music: Record<string, unknown> = {};
  for (const key of MUSIC_KEYS) {
    const value = params.get(key);
    if (value === null) continue;
    music[key] = ['intensity', 'energy', 'tempo', 'root', 'swing', 'bars', 'exploration', 'variation', 'dynamics'].includes(key) ? Number(value) : value;
  }
  for (const key of complex) {
    const raw = params.get(key);
    if (raw) try { music[key] = JSON.parse(raw); } catch { /* Ignore incomplete links. */ }
  }
  sounds.value = (params.get('sounds') ?? '').slice(0, 500);
  sing.checked = params.get('sing') !== '0';
  level.value = params.get('level') ?? '85';
  if (bandLevel && params.has('band')) {
    bandLevel.value = params.get('band')!;
    audition(composer).band.volume = bandLevel.valueAsNumber;
  }
  const parts = params.get('parts');
  if (parts !== null) music.parts = parts.split(',').filter(p => (PARTS as readonly string[]).includes(p));
  return {
    music: music as Partial<ComposerOptions>,
    lyrics: { voice: (params.get('voice') as VoiceId) || undefined, lyricSeed: params.get('words') || undefined, theme: params.get('hook') || undefined },
  };
}

function writeHash(): void {
  const o = composer.options;
  const params = new URLSearchParams();
  for (const key of MUSIC_KEYS) if (o[key] !== undefined) params.set(key, String(o[key]));
  for (const key of complex) if (o[key] !== undefined) params.set(key, JSON.stringify(o[key]));
  if (sounds.value.trim()) params.set('sounds', sounds.value.trim());
  params.set('sing', sing.checked ? '1' : '0');
  params.set('level', level.value);
  if (bandLevel) params.set('band', bandLevel.value);
  params.set('parts', o.parts.join(','));
  const l = lyricOptions();
  if (l.voice) params.set('voice', l.voice);
  if (l.lyricSeed) params.set('words', l.lyricSeed);
  if (l.theme) params.set('hook', l.theme);
  $('share-url').hidden = true;
  history.replaceState(null, '', `#${params}`);
}

function lyricOptions(): LyricOptions {
  return {
    voice: (voiceSelect.value || undefined) as VoiceId | undefined,
    lyricSeed: seedInput.value.trim() || undefined,
    theme: themeInput.value.trim() || undefined,
  };
}

// ---------- writing ----------
function rewrite(): void {
  const options = composer.options;
  // The composer's own planned arrangement: the same phrases its Full song mode plays and exports.
  score = compose(options);
  session = new LyricSession(options, lyricOptions());
  session.plan(score);
  song = session.song(options);
  render();
  writeHash();
}

function refreshSong(): void { song = session.song(composer.options); }

// ---------- rendering ----------
const SCHEME_HUES: Record<string, number> = { A: 38, B: 200, C: 320, D: 140 };
const DEVICE_LABEL: Record<string, string> = { idiom: 'idiom', simile: 'simile', hook: 'hook', internal: 'internal rhyme', adlib: 'ad-lib' };
const ROLE_LABEL: Record<string, string> = { intro: 'Intro', verse: 'Verse', prechorus: 'Pre-chorus', chorus: 'Chorus', bridge: 'Bridge', outro: 'Outro' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Write a line with each syllable in its own span, keeping the line's punctuation. */
function lineBody(text: string, syllables: LyricSong['sections'][number]['lines'][number]['syllables'], into: HTMLElement): void {
  let s = 0;
  for (const token of text.split(/(\s+)/)) {
    if (!token) continue;
    if (/^\s+$/.test(token)) { into.append(token); continue; }
    const match = /^([^A-Za-z']*)(.*?)([^A-Za-z']*)$/.exec(token)!;
    const [, lead, core, trail] = match;
    if (lead) into.append(lead);
    if (core && s < syllables.length) {
      const word = el('span', 'word');
      do {
        const syl = syllables[s];
        const span = el('span', 'syl', syl.text);
        span.dataset.start = String(syl.start);
        span.dataset.end = String(syl.start + syl.duration);
        if (syl.noteIds.length > 1) span.classList.add('melisma');
        if (!syl.noteIds.length) span.dataset.follow = 'beat';
        for (const id of syl.noteIds) noteMap.set(id, [...(noteMap.get(id) ?? []), span]);
        word.append(span);
        s++;
      } while (s < syllables.length && !syllables[s - 1].wordEnd);
      into.append(word);
    } else if (core) into.append(core);
    if (trail) into.append(trail);
  }
}

function sectionNode(section: LyricSection): HTMLElement {
  const node = el('section', `lyric-section role-${section.role}`);
  node.dataset.key = String(section.phrase);
  node.style.setProperty('--emo', EMOTIONS[section.emotion].colour);
  const head = el('header', 'section-head');
  head.append(el('h3', '', section.name));
  const meta = el('span', 'section-meta');
  meta.append(el('span', 'emo-dot'), document.createTextNode(section.label));
  if (section.dyad) meta.append(el('span', 'chip', `dyad · ${section.dyad}`));
  if (section.scheme && section.lines.length) meta.append(el('span', 'chip mono', section.scheme));
  if (ROLE_LABEL[section.role] && !section.name.toLowerCase().includes(section.role.replace('pre', 'pre-'))) meta.append(el('span', 'chip', ROLE_LABEL[section.role]));
  head.append(meta);
  node.append(head);
  if (!section.lines.length) {
    node.append(el('p', 'instrumental', section.instrumental ? 'Instrumental — the lead rests here.' : '—'));
    return node;
  }
  for (const line of section.lines) {
    const p = el('p', `line${line.spoken ? ' spoken' : ''}`);
    p.dataset.start = String(line.start);
    p.dataset.end = String(line.end);
    const body = el('span', 'line-text');
    lineBody(line.text, line.syllables, body);
    p.append(body);
    if (line.echo) {
      const echo = el('span', 'echo');
      echo.append('(');
      lineBody(line.echo.text, line.echo.syllables, echo);
      echo.append(')');
      p.append(' ', echo);
    }
    const tags = el('span', 'line-tags');
    if (line.device && DEVICE_LABEL[line.device]) tags.append(el('span', `device device-${line.device}`, DEVICE_LABEL[line.device]));
    const letter = el('span', 'scheme', line.scheme);
    letter.title = line.rhyme ? `Rhyme ${line.scheme} · ${line.rhyme}` : 'Unrhymed';
    if (SCHEME_HUES[line.scheme] !== undefined) letter.style.setProperty('--hue', String(SCHEME_HUES[line.scheme]));
    tags.append(letter);
    const fit = el('span', 'fit', `${line.syllables.length}/${line.target}`);
    fit.title = line.syllables.some(s => s.noteIds.length) ? 'Syllables / melody notes' : 'Syllables in the flow';
    tags.append(fit);
    p.append(tags);
    node.append(p);
  }
  return node;
}

function render(): void {
  noteMap = new Map();
  const voice = VOICES[song.voice];
  $('song-title').textContent = song.title;
  $('kicker').textContent = `${voice.label} voice · ${song.genre} · ${EMOTIONS[song.emotion].labels[Math.min(2, Math.max(0, Math.ceil(song.intensity * 3) - 1))]} · ${song.tempo} BPM`;
  document.documentElement.style.setProperty('--emotion', EMOTIONS[song.emotion].colour);
  const palette = $('palette');
  palette.replaceChildren(...[...song.palette.images, ...song.palette.abstracts, song.palette.atmosphere].map(w => el('li', '', w)));
  sectionsEl.replaceChildren(...song.sections.map(sectionNode));
  status.textContent = '';
}

function replaceSection(section: LyricSection): HTMLElement {
  const existing = sectionsEl.querySelector<HTMLElement>(`[data-key="${section.phrase}"]`);
  // Drop stale note links for the section being replaced.
  if (existing) for (const span of existing.querySelectorAll('.syl')) for (const [id, spans] of noteMap) if (spans.includes(span as HTMLElement)) noteMap.delete(id);
  const node = sectionNode(section);
  if (existing) existing.replaceWith(node);
  else {
    const after = [...sectionsEl.children].find(c => Number((c as HTMLElement).dataset.key) > section.phrase);
    sectionsEl.insertBefore(node, after ?? null);
  }
  return node;
}

// ---------- following a performance ----------
function onPhrase(phrase: Phrase): void {
  const section = session.phrase(phrase);
  vocals.phrase(phrase, section);
  refreshSong();
  const node = replaceSection(section);
  sectionsEl.querySelectorAll('.lyric-section.current').forEach(n => n.classList.remove('current'));
  node.classList.add('current');
  currentKey = section.phrase;
  currentEvents = new Set(phrase.events.map(e => e.id));
  const sheet = $('sheet');
  const top = node.offsetTop - sheet.offsetTop - 12;
  sheet.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function onNote(record: DispatchRecord): void {
  vocals.note(record);
  const on = (record.bytes[0] & 0xf0) === 0x90 && (record.bytes[2] ?? 0) > 0;
  if (!on) return;
  const spans = noteMap.get(record.eventId);
  if (spans) { light(spans[0].closest('.lyric-section') as HTMLElement, spans); return; }
  // Rap and spoken lines have no melody notes: follow the beat instead.
  if (currentKey === undefined || !currentEvents.has(record.eventId)) return;
  const section = sectionsEl.querySelector<HTMLElement>(`[data-key="${currentKey}"]`);
  if (!section) return;
  const due = [...section.querySelectorAll<HTMLElement>('.syl[data-follow=beat]')]
    .filter(s => Number(s.dataset.start) <= record.beat + 1e-3 && !s.classList.contains('sung') && !s.classList.contains('now'));
  if (due.length) light(section, [due[due.length - 1]], due.slice(0, -1));
}

function light(section: HTMLElement, now: HTMLElement[], past: HTMLElement[] = []): void {
  section.querySelectorAll('.syl.now').forEach(s => { s.classList.remove('now'); s.classList.add('sung'); });
  for (const s of past) s.classList.add('sung');
  for (const s of now) s.classList.add('now');
  const line = now[0]?.closest('.line');
  if (line && !line.classList.contains('active')) {
    section.querySelectorAll('.line.active').forEach(l => l.classList.remove('active'));
    line.classList.add('active');
  }
}

function clearLights(): void {
  sectionsEl.querySelectorAll('.now, .sung, .active, .current').forEach(n => n.classList.remove('now', 'sung', 'active', 'current'));
  currentKey = undefined;
}

// ---------- exports ----------
function download(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = el('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fileBase = () => song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lyrics';

$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(songToText(song)); status.textContent = 'Lyrics copied.'; }
  catch { status.textContent = 'Copy was blocked; use the .txt download.'; }
});
$('dl-txt').addEventListener('click', () => download(`${fileBase()}.txt`, songToText(song), 'text/plain'));
$('dl-lrc').addEventListener('click', () => download(`${fileBase()}.lrc`, songToLrc(song), 'text/plain'));
$('dl-json').addEventListener('click', () => download(`${fileBase()}.json`, songToJson(song), 'application/json'));
$('dl-kar').addEventListener('click', () => {
  // Karaoke needs the whole planned song, so write it fresh rather than from a live take.
  const planned = new LyricSession(composer.options, lyricOptions());
  planned.plan(score);
  download(`${fileBase()}.kar`, songToKaraokeMidi(planned.song(composer.options), score) as Uint8Array<ArrayBuffer>, 'audio/midi');
});

const trackStatus = $('track-status');
async function share(native: boolean) {
  writeHash();
  const url = location.href;
  if (native && navigator.share) {
    try { await navigator.share({ title: song.title, url }); return; }
    catch (error) { if ((error as Error).name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    trackStatus.textContent = 'Track link copied.';
  } catch {
    const field = $<HTMLInputElement>('share-url');
    field.hidden = false;
    field.value = url;
    field.select();
    trackStatus.textContent = 'Copy the selected link.';
  }
}
$('share').onclick = () => void share(true);
$('copy-link').onclick = () => void share(false);
for (const control of [sing, level, bandLevel, sounds]) control?.addEventListener('change', writeHash);
window.addEventListener('hashchange', () => location.reload());

const save = $<HTMLButtonElement>('save-audio');
let recording: Awaited<ReturnType<typeof recordMix>> | undefined;
let filename = '';
async function finishRecording(cancel = false) {
  const take = recording;
  if (!take) return;
  recording = undefined;
  save.disabled = true;
  trackStatus.textContent = 'Finishing WAV…';
  try {
    const data = await take.finish(cancel);
    if (cancel || !data?.byteLength) throw Error('No recording');
    download(filename, data, 'audio/wav');
    trackStatus.textContent = 'WAV downloaded.';
  } catch {
    trackStatus.textContent = 'Could not save audio. Try again in a supported browser.';
  } finally {
    save.disabled = false;
    save.textContent = 'Save as WAV';
  }
}
save.onclick = async () => {
  if (recording) { composer.stop(); void finishRecording(); return; }
  const { band, internal } = audition(composer);
  if (!internal) { trackStatus.textContent = 'Select the internal browser output to save audio.'; return; }
  if (composer.playing) composer.stop();
  save.disabled = true;
  trackStatus.textContent = 'Preparing audio…';
  try {
    await band.resume();
    await vocals.prepare();
    filename = fileBase() + '.wav';
    recording = await recordMix(band, vocals.vocalBus(band.context));
    const take = recording;
    void take.error.catch(() => { if (recording === take) void finishRecording(true); });
    await composer.start();
    if (!composer.playing) throw Error('Playback failed');
    save.textContent = 'Finish WAV';
    save.disabled = false;
    trackStatus.textContent = 'Recording in real time. Keep this tab visible.';
  } catch (error) {
    console.error(error);
    await finishRecording(true);
    save.disabled = false;
    trackStatus.textContent = 'Recording unavailable. Check browser audio support.';
  }
};

// ---------- controls ----------
function fillVoices(): void {
  const auto = VOICES[GENRE_VOICE[composer.options.genre]].label;
  const selected = voiceSelect.value;
  const option = (label: string, value: string) => Object.assign(el('option', '', label), { value });
  voiceSelect.replaceChildren(option(`Auto · ${auto}`, ''), ...Object.values(VOICES).map(v => option(v.label, v.id)));
  voiceSelect.value = selected;
}

const WORD_SEEDS = ['ember', 'harbour', 'lantern', 'meridian', 'thistle', 'cobalt', 'saffron', 'willow', 'quarry', 'marigold', 'static', 'velvet', 'tundra', 'orchard', 'beacon', 'driftwood'];
$('new-words').addEventListener('click', () => {
  const n = hashString(`${seedInput.value}|${Date.now()}`);
  seedInput.value = `${WORD_SEEDS[n % WORD_SEEDS.length]}-${(n >>> 8) % 1000}`;
  rewrite();
});
voiceSelect.addEventListener('change', rewrite);
seedInput.addEventListener('change', rewrite);
let themeTimer: number | undefined;
themeInput.addEventListener('input', () => { clearTimeout(themeTimer); themeTimer = window.setTimeout(rewrite, 450); });

composer.addEventListener(COMPOSER_CONTROL_CHANGE, () => {
  fillVoices();
  // While playing, changes reach the music at the next phrase, and the words follow there.
  if (!playing) rewrite(); else writeHash();
});
composer.addEventListener(COMPOSER_PHRASE, e => onPhrase((e as CustomEvent<Phrase>).detail));
composer.addEventListener(COMPOSER_NOTE, e => onNote((e as CustomEvent<DispatchRecord>).detail));
composer.addEventListener(COMPOSER_STATE_CHANGE, e => {
  const detail = (e as CustomEvent<{ playing: boolean }>).detail;
  if (detail.playing === playing) return;
  playing = detail.playing;
  document.body.classList.toggle('playing', playing);
  if (!playing) { void finishRecording(); vocals.stop(); clearLights(); rewrite(); }
});

// ---------- start ----------
const initial = readHash();
// Songs read best as songs: default to the composer's Full song arrangement with a band that has backing vocals.
composer.options = {
  form: 'song', songLength: 'standard', parts: ['melody', 'bass', 'harmony', 'percussion', 'pad', 'answer'],
  ...initial.music,
};
fillVoices();
if (initial.lyrics.voice && initial.lyrics.voice in VOICES) voiceSelect.value = initial.lyrics.voice;
seedInput.value = initial.lyrics.lyricSeed ?? '';
themeInput.value = initial.lyrics.theme ?? '';
rewrite();
