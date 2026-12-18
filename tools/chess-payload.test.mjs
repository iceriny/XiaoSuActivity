import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/chessPayload.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { isChessPayload } = await import(`data:text/javascript,${encodeURIComponent(outputText)}`);

test('chess messages from other players are rejected unless every field has the expected type', () => {
    const board = Array.from({ length: 19 }, () => Array(19).fill(null));
    const ok = { Player1: 1, Player2: null, Round: 0, Checkerboard: board, start: false, sender: 1 };
    assert.equal(isChessPayload(ok), true);
    for (const bad of [
        null,
        { ...ok, Round: '<img src=x onerror=alert(1)>' },
        { ...ok, Player1: '1' },
        { ...ok, Checkerboard: [] },
        { ...ok, Checkerboard: board.map(() => Array(19).fill('x')) },
    ]) assert.equal(isChessPayload(bad), false);
});
