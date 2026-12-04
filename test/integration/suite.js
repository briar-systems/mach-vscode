'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

const EXTENSION = 'octalide.mach-vscode';
const TIMEOUT_MS = 60000;

const mach = process.env.MACH;
const machOld = process.env.MACH_OLD;
const traceFile = process.env.MACH_TRACE_FILE;
const folder = vscode.workspace.workspaceFolders[0].uri;
const source = vscode.Uri.joinPath(folder, 'src', 'bin', 'main.mach');
const manifest = vscode.Uri.joinPath(folder, 'mach.toml');
const shown = [];

let api;
let document;

async function until(what, probe) {
    const deadline = Date.now() + TIMEOUT_MS;
    for (;;) {
        const value = await probe();
        if (value) {
            return value;
        }
        if (Date.now() > deadline) {
            throw new Error(`timed out waiting for ${what}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
}

function serving(kind) {
    return until(`the server to be ${kind}`, async () => {
        const state = await api.server();
        return state.kind === kind ? state : null;
    });
}

function configure(key, value) {
    return vscode.workspace.getConfiguration('mach.server').update(key, value, vscode.ConfigurationTarget.Global);
}

// the server publishes an empty set for a newly opened buffer first, so only a non-empty one proves an analysis
function diagnostics() {
    return until('a diagnostic', () => {
        const found = vscode.languages.getDiagnostics(source);
        return found.length > 0 ? found : null;
    });
}

function at(needle) {
    const offset = document.getText().indexOf(needle);
    assert.notEqual(offset, -1, `the fixture holds ${needle}`);
    return document.positionAt(offset);
}

async function rewrite(text, content) {
    const edit = new vscode.WorkspaceEdit();
    edit.replace(text.uri, new vscode.Range(text.positionAt(0), text.positionAt(text.getText().length)), content);
    assert.ok(await vscode.workspace.applyEdit(edit));
    assert.ok(await text.save());
}

function hoverText(hovers) {
    return hovers.flatMap((hover) => hover.contents).map((part) => (typeof part === 'string' ? part : part.value)).join('\n');
}

const cases = [
    ['the compiler named in the settings serves the workspace', async () => {
        const state = await serving('running');
        assert.equal(state.command, mach);
        assert.equal(state.version, execFileSync(mach, ['--version'], { encoding: 'utf8' }).trim());
    }],

    ['the deliberate error is diagnosed by the server', async () => {
        const found = await diagnostics();
        assert.equal(found.length, 1);
        assert.equal(found[0].severity, vscode.DiagnosticSeverity.Error);
        assert.match(found[0].message, /missing/);
        assert.deepEqual(found[0].range.start, at('missing'));
    }],

    ['hover answers on a function', async () => {
        const hovers = await vscode.commands.executeCommand('vscode.executeHoverProvider', source, at('add(1, 2)'));
        const text = hoverText(hovers);
        assert.match(text, /fun add\(/);
        assert.match(text, /the sum of two integers/);
    }],

    ['definition answers with the declaration', async () => {
        const found = await vscode.commands.executeCommand('vscode.executeDefinitionProvider', source, at('add(1, 2)'));
        assert.equal(found.length, 1);
        const target = found[0].targetUri ?? found[0].uri;
        const range = found[0].targetSelectionRange ?? found[0].range;
        assert.equal(target.toString(), source.toString());
        assert.deepEqual(range.start, at('add(a: i64'));
    }],

    ['formatting answers with the canonical layout', async () => {
        const edits = await vscode.commands.executeCommand('vscode.executeFormatDocumentProvider', source, { tabSize: 4, insertSpaces: true });
        assert.ok(edits && edits.length > 0, 'the server sent edits');
        const edit = new vscode.WorkspaceEdit();
        edit.set(source, edits);
        assert.ok(await vscode.workspace.applyEdit(edit));
        assert.match(document.getText(), /^fun add\(a: i64, b: i64\) i64 \{\n    ret a \+ b;\n\}$/m);
        await diagnostics();
    }],

    ['a valid mach.toml opened in the editor has no diagnostics', async () => {
        await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(manifest));
        // an answer about the source file arrives after anything the open could have published
        await vscode.commands.executeCommand('vscode.executeHoverProvider', source, at('add(1, 2)'));
        assert.deepEqual(vscode.languages.getDiagnostics(manifest), []);
    }],

    ['a manifest the compiler refuses is diagnosed on mach.toml and clears when fixed', async () => {
        const text = await vscode.workspace.openTextDocument(manifest);
        const valid = text.getText();
        const broken = `${valid}\n[artifact.extra]\nkind = "bin"\nentry = "bin/extra.mach"\nout = "{project.work}/bin/extra{artifact.suffix}"\ntargets = ["*"]\n`;
        await rewrite(text, broken);
        const found = await until('a diagnostic on mach.toml', () => {
            const now = vscode.languages.getDiagnostics(manifest);
            return now.length > 0 ? now : null;
        });
        assert.equal(found.length, 1);
        assert.equal(found[0].severity, vscode.DiagnosticSeverity.Error);
        assert.equal(found[0].source, 'mach');
        assert.match(found[0].message, /\[artifact\.extra\] cannot be loaded/);
        assert.equal(found[0].range.start.line, text.positionAt(broken.indexOf('entry = "bin/extra.mach"')).line);
        await rewrite(text, valid);
        await until('mach.toml to be clear again', () => vscode.languages.getDiagnostics(manifest).length === 0);
        // the manifest reached the server from disk and never as a document
        assert.equal(fs.readFileSync(traceFile, 'utf8').includes(`"method":"textDocument/didOpen","params":{"textDocument":{"uri":"${manifest.toString()}"`), false);
        assert.equal(fs.readFileSync(traceFile, 'utf8').includes(`"method":"textDocument/didOpen","params":{"textDocument":{"uri":"${source.toString()}"`), true);
    }],

    ['the trace file records the configuration the server read', async () => {
        const settled = await until('the trace file', () => {
            const text = fs.existsSync(traceFile) ? fs.readFileSync(traceFile, 'utf8') : '';
            return /settings: trace .*/.exec(text);
        });
        assert.equal(settled[0], `settings: trace bodies (initialize.trace), to ${traceFile} (option), request deadline 90000ms (option)`);
    }],

    ['the restart command brings the server back', async () => {
        await vscode.commands.executeCommand('mach.restartServer');
        await serving('running');
        await diagnostics();
        assert.deepEqual(shown, []);
    }],

    ['a compiler older than 7.10 is named and nothing starts', async () => {
        if (!machOld) {
            return 'skipped: MACH_OLD names no older compiler';
        }
        shown.length = 0;
        await configure('path', machOld);
        const state = await serving('old');
        const version = execFileSync(machOld, ['--version'], { encoding: 'utf8' }).trim();
        assert.equal(state.version, version);
        assert.deepEqual(shown, [[`This compiler is mach ${version}, and mach lsp needs 7.10 or later.`, 'Open Releases', 'Open Setting']]);
        assert.deepEqual(vscode.languages.getDiagnostics(source), []);
        assert.deepEqual(await vscode.commands.executeCommand('vscode.executeHoverProvider', source, at('add(1, 2)')), []);
    }],

    ['a compiler that does not exist is reported once', async () => {
        const nowhere = path.join(path.dirname(traceFile), 'no-such-mach');
        shown.length = 0;
        await configure('path', nowhere);
        await serving('missing');
        assert.equal(shown.length, 1);
        assert.match(shown[0][0], /was not found/);
        assert.ok(shown[0][0].includes(nowhere));
        assert.deepEqual(shown[0].slice(1), ['Open Releases', 'Open Setting']);
        assert.deepEqual(vscode.languages.getDiagnostics(source), []);
    }],

    ['a disabled server says nothing', async () => {
        shown.length = 0;
        await configure('enabled', false);
        await serving('disabled');
        assert.deepEqual(shown, []);
    }],

    ['a settings change starts the server again', async () => {
        await configure('path', mach);
        await configure('enabled', true);
        await serving('running');
        await diagnostics();
        assert.deepEqual(shown, []);
    }],
];

async function run() {
    // the messages are recorded where the extension raises them, and answered as dismissed
    vscode.window.showErrorMessage = (...args) => {
        shown.push(args);
        return Promise.resolve(undefined);
    };
    api = await vscode.extensions.getExtension(EXTENSION).activate();
    document = await vscode.workspace.openTextDocument(source);
    await vscode.window.showTextDocument(document);

    let failed = 0;
    for (const [name, body] of cases) {
        const began = Date.now();
        try {
            const note = await body();
            console.log(`ok - ${name} (${note ?? `${Date.now() - began}ms`})`);
        } catch (error) {
            failed += 1;
            console.log(`not ok - ${name}\n${error.stack}`);
        }
    }
    console.log(`${cases.length - failed} of ${cases.length} passed`);
    if (failed > 0) {
        throw new Error(`${failed} of ${cases.length} integration cases failed`);
    }
}

module.exports = { run };
