import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createEmojiSearch } from '../src/workers/emojiSearch.mjs';

const emoji = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../src/static/emoji.json', import.meta.url)), 'utf8'));
const search = createEmojiSearch(emoji);

test('emoji search returns plain "name: emoji" strings (the worker once returned an empty list because it used for...in on a generator)', () => {
    const results = search('thumbs up');
    assert.ok(results.length > 0, 'a common English keyword must find something');
    assert.ok(results.every((r) => typeof r === 'string' && !r.includes('<')), 'plain text, no HTML');
    assert.ok(results.some((r) => r.includes('👍')));
});

test('emoji search also matches the Chinese name', () => {
    const results = search('笑哭');
    assert.ok(results.some((r) => r.includes('😂')));
});

test('emoji search is capped at 7 results and ignores empty or non-string keywords', () => {
    assert.ok(search('face').length <= 7);
    assert.deepEqual(search(''), []);
    assert.deepEqual(search(undefined), []);
    assert.deepEqual(search(42), []);
});
