#!/usr/bin/env node
// 偵測 XiaoSuActivity 透過 ModSDK 掛鉤的 Bondage Club 函式是否改變（邏輯移植自 BC-Responsive／AEE 的 check-bc-compat.mjs）：
// 每個被掛鉤的函式是否還存在，以及函式內容是否與已提交的基準不同。
//
//   node tools/check-bc-compat.mjs --bc-dir <BC 原始碼>            與 tools/bc-compat-baseline.json 比對
//   node tools/check-bc-compat.mjs --bc-dir <BC 原始碼> --update   以這份原始碼重寫基準
//
// 與其他插件的差異：XSA 是 TypeScript，因此改用專案已有的 typescript 套件解析（不新增依賴），
// 並以語法樹找出 hookFunction／patchFunction 呼叫，所以註解掉的掛鉤不會被當成目標。
// BC 原始碼可以是程式碼鏡像（根目錄就是 Scripts/、Screens/）或上游倉庫（位於 BondageClub/ 底下）。
// 一般函式的雜湊與 ModSDK 的 originalHash 相同（函式原始碼的 CRC32，CRLF 先轉成 LF）。
// `Namespace.method`、只在執行期由 `<Name>Hook` 產生的擴展道具函式，以及 `Player.GetBlurLevel` 這類
// 定義在其他函式內的成員，會在基準中標註 via，僅用於偵測變動。
// 結束碼：0 = 一致、1 = 有差異、2 = 用法或解析錯誤。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_BASELINE = path.join(ROOT, 'tools', 'bc-compat-baseline.json');
const HOOK_METHODS = new Set(['hookFunction', 'patchFunction', 'removePatches', 'callOriginal', 'getOriginalHash']);

function walk(directory) {
    if (!fs.existsSync(directory)) return [];
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(directory, entry.name);
        return entry.isDirectory() ? walk(file) : [file];
    });
}

const posix = (file) => file.split(path.sep).join('/');
const isFunctionNode = (node) => Boolean(node) && (ts.isFunctionExpression(node) || ts.isArrowFunction(node));

/** CRC32，與 ModSDK 計算 originalHash 的方式相同（大寫、8 位十六進位）。 */
export function crc32(text) {
    let crc = -1;
    for (const byte of new TextEncoder().encode(text)) {
        let value = 255 & (crc ^ byte);
        for (let bit = 0; bit < 8; bit++) value = 1 & value ? -306674912 ^ (value >>> 1) : value >>> 1;
        crc = (crc >>> 8) ^ value;
    }
    return ((-1 ^ crc) >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

export const hashSource = (source) => crc32(source.replaceAll('\r\n', '\n'));

/** XSA 透過 ModSDK 掛鉤、patch 或呼叫的每個 BC 函式名稱，以及使用位置。 */
export function collectHookedFunctions(srcDir, rootDir = path.dirname(srcDir)) {
    const names = new Map();
    const dynamic = [];
    for (const file of walk(srcDir)) {
        if (!/\.(?:[cm]?[jt]sx?)$/.test(file) || /\.d\.[cm]?ts$/.test(file)) continue;
        const relative = posix(path.relative(rootDir, file));
        const text = fs.readFileSync(file, 'utf8');
        const kind = /\.[cm]?tsx$/.test(file) ? ts.ScriptKind.TSX
            : /\.[cm]?ts$/.test(file) ? ts.ScriptKind.TS
            : /\.[cm]?jsx$/.test(file) ? ts.ScriptKind.JSX : ts.ScriptKind.JS;
        const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
        const visit = (node) => {
            if (ts.isCallExpression(node)) {
                const callee = node.expression;
                const method = ts.isIdentifier(callee) ? callee.text
                    : ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
                if (method && HOOK_METHODS.has(method)) {
                    const [first] = node.arguments;
                    const where = `${relative}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`;
                    if (first && ts.isStringLiteralLike(first)) {
                        const entry = names.get(first.text) ?? { locations: [] };
                        entry.locations.push(where);
                        names.set(first.text, entry);
                    } else {
                        dynamic.push(where);
                    }
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(source);
    }
    return { names, dynamic };
}

/** BC 腳本的頂層函式（可被掛鉤的對象），以及任何位置的同名函式成員（供 `Player.GetBlurLevel` 這類名稱比對）。 */
export function loadBcFunctions(bcDir) {
    const base = fs.existsSync(path.join(bcDir, 'Scripts')) ? bcDir : path.join(bcDir, 'BondageClub');
    const files = [...walk(path.join(base, 'Scripts')), ...walk(path.join(base, 'Screens'))]
        .filter((file) => file.endsWith('.js'))
        .sort();
    if (!files.length) throw new Error(`No Scripts/ or Screens/ JavaScript found under ${bcDir}`);
    const functions = new Map();
    const members = new Map();
    const duplicates = [];
    const parseErrors = [];
    for (const file of files) {
        const relative = posix(path.relative(base, file));
        const text = fs.readFileSync(file, 'utf8');
        const source = ts.createSourceFile(relative, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
        const diagnostics = source.parseDiagnostics ?? [];
        if (diagnostics.length) {
            const first = diagnostics[0];
            parseErrors.push(`${relative}: ${ts.flattenDiagnosticMessageText(first.messageText, ' ')}`);
        }
        const textOf = (node) => text.slice(node.getStart(source), node.end);
        const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        const register = (name, node) => {
            const known = functions.get(name);
            if (known) duplicates.push(`${name}: ${known.file} and ${relative}`);
            functions.set(name, { hash: hashSource(textOf(node)), file: relative, line: lineOf(node) });
        };
        for (const node of source.statements) {
            if (ts.isFunctionDeclaration(node) && node.name && node.body) {
                register(node.name.text, node);
            } else if (ts.isClassDeclaration(node) && node.name) {
                for (const member of node.members) {
                    if (ts.isMethodDeclaration(member) && member.body && ts.isIdentifier(member.name)) {
                        register(`${node.name.text}.${member.name.text}`, member);
                    }
                }
            } else if (ts.isVariableStatement(node)) {
                const isVar = (node.declarationList.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0;
                for (const declaration of node.declarationList.declarations) {
                    const init = declaration.initializer;
                    if (!ts.isIdentifier(declaration.name) || !init) continue;
                    if (isVar && isFunctionNode(init)) register(declaration.name.text, init);
                    if (!ts.isObjectLiteralExpression(init)) continue;
                    for (const property of init.properties) {
                        if (!property.name || !ts.isIdentifier(property.name)) continue;
                        if ((ts.isMethodDeclaration(property) && property.body)
                            || (ts.isPropertyAssignment(property) && isFunctionNode(property.initializer))) {
                            register(`${declaration.name.text}.${property.name.text}`, property);
                        }
                    }
                }
            }
        }
        const visit = (node) => {
            let name;
            let body;
            if (ts.isMethodDeclaration(node) && node.body && ts.isIdentifier(node.name) && ts.isObjectLiteralExpression(node.parent)) {
                name = node.name.text; body = node;
            } else if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && isFunctionNode(node.initializer)) {
                name = node.name.text; body = node;
            } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
                && ts.isPropertyAccessExpression(node.left) && isFunctionNode(node.right)) {
                name = node.left.name.text; body = node.right;
            }
            if (name) {
                const list = members.get(name) ?? [];
                list.push({ hash: hashSource(textOf(body)), file: relative, line: lineOf(body) });
                members.set(name, list);
            }
            ts.forEachChild(node, visit);
        };
        visit(source);
    }
    const gameFile = path.join(base, 'Scripts/Game.js');
    const versionSource = fs.existsSync(gameFile) ? fs.readFileSync(gameFile, 'utf8') : '';
    const gameVersion = /var\s+GameVersion\s*=\s*["']([^"']+)["']/.exec(versionSource)?.[1] ?? 'unknown';
    return { functions, members, gameVersion, duplicates, parseErrors, fileCount: files.length };
}

/** 依目前的掛鉤清單與 BC 原始碼，基準應有的內容。 */
export function fingerprint(hooked, bc) {
    const functions = {};
    const missing = [];
    for (const name of [...hooked.names.keys()].sort()) {
        let found = bc.functions.get(name);
        let via;
        if (!found && !name.includes('.')) {
            // 擴展道具的 Load/Draw/Click 由 BC 在執行期從 `<Name>Hook` 產生。
            found = bc.functions.get(`${name}Hook`);
            if (found) via = 'Hook';
        }
        if (!found && name.includes('.')) {
            // 例如 Player.GetBlurLevel：定義在 CharacterCreate 內，頂層找不到時改比對任何位置的同名函式成員。
            const list = bc.members.get(name.split('.').pop()) ?? [];
            if (list.length) {
                found = { hash: list.length === 1 ? list[0].hash : crc32(list.map((item) => item.hash).join('|')), file: list[0].file };
                via = list.length === 1 ? 'member' : `member×${list.length}`;
            }
        }
        if (found) functions[name] = { hash: found.hash, file: found.file, ...(via ? { via } : {}) };
        else missing.push(name);
    }
    return { functions, missing };
}

export function compare(baseline, current) {
    const known = baseline?.functions ?? {};
    const changed = [];
    const unchanged = [];
    const added = [];
    for (const [name, now] of Object.entries(current.functions)) {
        if (!known[name]) added.push(name);
        else if (known[name].hash !== now.hash) changed.push({ name, file: now.file, was: known[name].hash, now: now.hash });
        else unchanged.push(name);
    }
    const hookedNow = new Set([...Object.keys(current.functions), ...current.missing]);
    const stale = Object.keys(known).filter((name) => !hookedNow.has(name));
    const drift = changed.length + current.missing.length + added.length + stale.length > 0;
    return { changed, unchanged, added, stale, missing: current.missing, drift };
}

export function renderReport({ result, baseline, bc, hooked, commit }) {
    const lines = [];
    const where = (name) => (hooked.names.get(name)?.locations ?? []).slice(0, 3).join(', ');
    lines.push(`BC 原始碼：${bc.gameVersion}${commit ? ` (${commit.slice(0, 12)})` : ''}；基準：${baseline?.gameVersion ?? '無'}${baseline?.commit ? ` (${baseline.commit.slice(0, 12)})` : ''}。`);
    lines.push(`共檢查 ${result.unchanged.length + result.changed.length + result.missing.length + result.added.length} 個被掛鉤的 BC 函式。`);
    if (result.changed.length) {
        lines.push('', `BC 函式內容自基準後有變動（${result.changed.length}），請檢視這些掛鉤：`);
        for (const item of result.changed) lines.push(`- ${item.name}（${item.file}）${item.was} -> ${item.now}；使用位置 ${where(item.name)}`);
    }
    if (result.missing.length) {
        lines.push('', `XSA 有掛鉤但 BC 已找不到定義（${result.missing.length}），這些掛鉤會安裝失敗：`);
        for (const name of result.missing) lines.push(`- ${name}；使用位置 ${where(name)}`);
    }
    if (result.added.length) {
        lines.push('', `XSA 有掛鉤但基準尚未收錄（${result.added.length}）：`);
        for (const name of result.added) lines.push(`- ${name}；使用位置 ${where(name)}`);
    }
    if (result.stale.length) {
        lines.push('', `基準有、但 XSA 已不再掛鉤（${result.stale.length}）：`);
        for (const name of result.stale) lines.push(`- ${name}`);
    }
    if (bc.duplicates.length) lines.push('', `BC 中重複定義（以後載入的為準）：${bc.duplicates.join('; ')}`);
    if (bc.parseErrors.length) lines.push('', `${bc.parseErrors.length} 個 BC 檔案有語法警告：${bc.parseErrors.join('; ')}`);
    if (!result.drift) lines.push('', '所有被掛鉤的函式都與基準一致。');
    return `${lines.join('\n')}\n`;
}

function parseArguments(argv) {
    const options = {
        update: false,
        json: false,
        bcDir: process.env.BC_DIR ?? process.env.BC_SOURCE_DIR,
        baseline: DEFAULT_BASELINE,
        report: undefined,
    };
    for (let index = 0; index < argv.length; index++) {
        const flag = argv[index];
        if (flag === '--update') options.update = true;
        else if (flag === '--json') options.json = true;
        else if (flag === '--bc-dir') options.bcDir = argv[++index];
        else if (flag === '--baseline') options.baseline = path.resolve(argv[++index]);
        else if (flag === '--report') options.report = path.resolve(argv[++index]);
        else throw new Error(`Unknown argument ${flag}`);
    }
    if (!options.bcDir) throw new Error('請用 --bc-dir <BC 原始碼資料夾> 指定 BC 原始碼，或設定 BC_DIR。');
    options.bcDir = path.resolve(options.bcDir);
    return options;
}

function gitCommit(directory) {
    try {
        return execFileSync('git', ['-C', directory, 'rev-parse', 'HEAD'], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        return undefined;
    }
}

export function main(argv) {
    let options;
    let bc;
    try {
        options = parseArguments(argv);
        bc = loadBcFunctions(options.bcDir);
    } catch (error) {
        console.error(error.message);
        return 2;
    }
    const hooked = collectHookedFunctions(path.join(ROOT, 'src'), ROOT);
    const current = fingerprint(hooked, bc);
    const commit = gitCommit(options.bcDir);
    if (hooked.dynamic.length) console.warn(`執行期才組出名稱的掛鉤無法檢查：${hooked.dynamic.join(', ')}`);
    if (bc.parseErrors.length) console.warn(`BC 檔案語法警告：${bc.parseErrors.join('; ')}`);
    if (options.update) {
        const baseline = {
            gameVersion: bc.gameVersion,
            ...(commit ? { commit } : {}),
            functions: current.functions,
            missing: current.missing,
        };
        fs.writeFileSync(options.baseline, `${JSON.stringify(baseline, null, 2)}\n`);
        const missing = current.missing.length ? `（BC 找不到、未收錄：${current.missing.join(', ')}）` : '';
        console.log(`已寫入 ${bc.gameVersion} 的基準：${Object.keys(current.functions).length} 個函式${missing}。`);
        return current.missing.length ? 1 : 0;
    }
    if (!fs.existsSync(options.baseline)) {
        console.error(`找不到基準 ${options.baseline}；請先加上 --update 產生並提交。`);
        return 2;
    }
    const baseline = JSON.parse(fs.readFileSync(options.baseline, 'utf8'));
    const result = compare(baseline, current);
    const report = renderReport({ result, baseline, bc, hooked, commit });
    if (options.report) fs.writeFileSync(options.report, report);
    console.log(options.json ? JSON.stringify({ gameVersion: bc.gameVersion, baselineCommit: baseline.commit, ...result }, null, 2) : report);
    return result.drift ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
