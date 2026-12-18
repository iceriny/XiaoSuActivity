import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, hashSource, collectHookedFunctions, loadBcFunctions, fingerprint, compare, DEFAULT_BASELINE } from './check-bc-compat.mjs';
import { summarize, plan } from './bc-compat-issue.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const write = (base, file, text) => {
    fs.mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
    fs.writeFileSync(path.join(base, file), text);
};

test('crc32 is the standard CRC-32 that ModSDK uses, and CRLF does not change the hash', () => {
    assert.equal(crc32('123456789'), 'CBF43926');
    assert.equal(hashSource('a\r\nb'), hashSource('a\nb'));
});

test('hooks are read from the TypeScript syntax tree: comments are ignored and computed names are reported', () => {
    const dir = temp('xsa-hooks-');
    try {
        write(dir, 'src/a.ts', [
            'hookFunction("ChatRoomSync", 0, (args, next) => next(args));',
            "hookFunction(\n    'Player.GetBlurLevel',\n    0,\n    (args, next) => next(args)\n);",
            '// hookFunction("CommentedOut", 0, () => {});',
            '/* hookFunction("AlsoCommented", 0, () => {}); */',
            'patchFunction("ActivityOrgasmStart", {});',
            'bcModSDK.hookFunction(target, 0, hook);',
        ].join('\n'));
        write(dir, 'src/types.d.ts', 'declare function hookFunction(name: "Declared"): void;');
        const hooked = collectHookedFunctions(path.join(dir, 'src'), dir);
        assert.deepEqual([...hooked.names.keys()].sort(), ['ActivityOrgasmStart', 'ChatRoomSync', 'Player.GetBlurLevel']);
        assert.deepEqual(hooked.dynamic, ['src/a.ts:10']);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('BC functions, namespaces, Hook fallbacks and nested members are fingerprinted and drift is reported', () => {
    const bc = temp('xsa-bc-');
    try {
        write(bc, 'Scripts/Game.js', 'var GameVersion = "R999";\nfunction ChatRoomSync(data) { return data; }\n');
        write(bc, 'Scripts/Element.js', [
            'var ElementButton = {',
            '    CreateForActivity(a) { return a; },',
            '};',
            'function CharacterCreate() {',
            '    return { GetBlurLevel: function () { return 0; } };',
            '}',
        ].join('\n'));
        write(bc, 'Screens/Inventory/Foo/Foo.js', 'function InventoryItemFooHook() {}\n');
        const loaded = loadBcFunctions(bc);
        assert.equal(loaded.gameVersion, 'R999');
        const names = ['ChatRoomSync', 'ElementButton.CreateForActivity', 'Player.GetBlurLevel', 'InventoryItemFoo', 'Gone'];
        const current = fingerprint({ names: new Map(names.map((name) => [name, { locations: [] }])), dynamic: [] }, loaded);
        assert.deepEqual(Object.keys(current.functions).sort(), ['ChatRoomSync', 'ElementButton.CreateForActivity', 'InventoryItemFoo', 'Player.GetBlurLevel']);
        assert.equal(current.functions.ChatRoomSync.hash, hashSource('function ChatRoomSync(data) { return data; }'));
        assert.equal(current.functions['Player.GetBlurLevel'].via, 'member');
        assert.equal(current.functions.InventoryItemFoo.via, 'Hook');
        assert.deepEqual(current.missing, ['Gone']);

        const baseline = { functions: { ...current.functions, ChatRoomSync: { ...current.functions.ChatRoomSync, hash: '00000000' }, Old: { hash: '1', file: 'x' } } };
        const result = compare(baseline, current);
        assert.deepEqual(result.changed.map((item) => item.name), ['ChatRoomSync']);
        assert.deepEqual(result.stale, ['Old']);
        assert.deepEqual(result.missing, ['Gone']);
        assert.equal(result.drift, true);
        assert.equal(compare({ functions: current.functions }, { functions: current.functions, missing: [] }).drift, false);
    } finally {
        fs.rmSync(bc, { recursive: true, force: true });
    }
});

test('the tracking issue is created, left alone, updated and closed at the right times', () => {
    const drift = { changed: [{ name: 'A', file: 'f', was: '1', now: '2' }], missing: [], added: [], stale: [] };
    const summary = summarize(drift);
    const open = [{ number: 5, body: `<!-- bc-compat-sig:${summary.sig} -->` }];
    assert.deepEqual(plan(summary, []), { action: 'create' });
    assert.deepEqual(plan(summary, open), { action: 'unchanged' });
    assert.deepEqual(plan(summarize({ ...drift, missing: ['B'] }), open), { action: 'update', number: 5 });
    assert.deepEqual(plan(summarize({ changed: [], missing: [], added: [], stale: [] }), [{ number: 5, body: '' }]), { action: 'close', numbers: [5] });
});

test('a drift that someone closed by hand is not reopened, but a new baseline counts as new drift', () => {
    const drift = { baselineCommit: 'a', missing: ['X'] };
    const closed = [{ body: `<!-- bc-compat-sig:${summarize(drift).sig} -->` }];
    assert.deepEqual(plan(summarize(drift), [], closed), { action: 'dismissed' });
    assert.deepEqual(plan(summarize({ ...drift, baselineCommit: 'b' }), [], closed), { action: 'create' });
});

test('only the SDK wrappers use computed hook names, so no real hook escapes the check', () => {
    const { dynamic } = collectHookedFunctions(path.join(root, 'src'), root);
    assert.deepEqual(dynamic.map((where) => where.split(':')[0]), ['src/utils.ts', 'src/utils.ts']);
});

test('the committed baseline covers exactly the functions XSA hooks (update it whenever hooks are added or removed)', () => {
    assert.ok(fs.existsSync(DEFAULT_BASELINE), '找不到 tools/bc-compat-baseline.json；請執行 npm run check:bc -- --bc-dir <BC 原始碼> --update 並提交');
    const baseline = JSON.parse(fs.readFileSync(DEFAULT_BASELINE, 'utf8'));
    const recorded = [...Object.keys(baseline.functions ?? {}), ...(baseline.missing ?? [])].sort();
    const hooked = [...collectHookedFunctions(path.join(root, 'src'), root).names.keys()].sort();
    assert.deepEqual(recorded, hooked, '掛鉤清單與基準不同；請執行 npm run check:bc -- --bc-dir <BC 原始碼> --update 並提交');
});

test('the scheduled workflow runs every 3 hours through the shared workflow', () => {
    const workflow = fs.readFileSync(path.join(root, '.github/workflows/bc-compat.yml'), 'utf8');
    assert.ok(workflow.includes("cron: '47 */3 * * *'"));
    assert.ok(workflow.includes('tools/check-bc-compat.mjs'));
    assert.ok(workflow.includes('tools/bc-compat-issue.mjs'));
});
