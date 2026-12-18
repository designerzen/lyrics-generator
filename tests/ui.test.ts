// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMPOSER_NOTE, COMPOSER_PHRASE, COMPOSER_STATE_CHANGE, compose, type ComposerOptions } from 'audiobus-input-composer';

describe('page', () => {
  it('writes the song for the composer, follows a phrase and lights the sung syllable', async () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)![1].replace(/<script[\s\S]*?<\/script>/g, '');
    location.hash = '#seed=ui-test&genre=waltz&emotion=sadness&intensity=0.66&sing=0&level=62&band=0.47&swing=0.15&hook=river+song';
    await import('../src/ui/main.js');

    const composer = document.getElementById('composer') as HTMLElement & { options: ComposerOptions };
    expect(composer.options.genre).toBe('waltz');
    expect(composer.options.form).toBe('song');
    expect(document.getElementById('song-title')!.textContent).not.toBe('Untitled');
    expect((document.getElementById('voice') as HTMLSelectElement).options[0].textContent).toContain('Folk');
    const sections = document.querySelectorAll('.lyric-section');
    expect(sections.length).toBe(10);
    expect(document.querySelectorAll('.line').length).toBeGreaterThan(20);
    expect(location.hash).toContain('genre=waltz');

    expect(composer.options.swing).toBeCloseTo(.15);
    expect((document.getElementById('sing') as HTMLInputElement).checked).toBe(false);
    expect((document.getElementById('level') as HTMLInputElement).value).toBe('62');
    expect((document.getElementById('theme') as HTMLInputElement).value).toBe('river song');
    const level = document.getElementById('level') as HTMLInputElement;
    level.value = '104';
    level.dispatchEvent(new Event('change'));
    const link = new URLSearchParams(location.hash.slice(1));
    expect(link.get('level')).toBe('104');
    expect(link.get('band')).toBe('0.47');
    expect(link.get('sing')).toBe('0');

    // Simulate the composer starting and playing its first verse.
    const score = compose(composer.options);
    const verse = score.phrases[1];
    composer.dispatchEvent(new CustomEvent(COMPOSER_STATE_CHANGE, { detail: { playing: true, phrase: 1 } }));
    composer.dispatchEvent(new CustomEvent(COMPOSER_PHRASE, { detail: verse }));
    const current = document.querySelector('.lyric-section.current') as HTMLElement;
    expect(current.dataset.key).toBe('1');
    const firstNote = verse.events.filter(e => e.part === 'melody').sort((a, b) => a.start - b.start)[0];
    composer.dispatchEvent(new CustomEvent(COMPOSER_NOTE, { detail: { beat: firstNote.start, time: 0, bytes: [0x90, firstNote.pitch, 100], eventId: firstNote.id } }));
    const now = document.querySelector('.syl.now');
    expect(now).not.toBeNull();
    expect(now!.closest('.lyric-section')).toBe(current);

    // Words change on request without touching the music.
    const before = document.getElementById('sections')!.textContent;
    composer.dispatchEvent(new CustomEvent(COMPOSER_STATE_CHANGE, { detail: { playing: false } }));
    (document.getElementById('new-words') as HTMLButtonElement).click();
    expect(document.getElementById('sections')!.textContent).not.toBe(before);
    expect(composer.options.seed).toBe('ui-test');
    expect(document.querySelector('.syl.now')).toBeNull();
  });
});
