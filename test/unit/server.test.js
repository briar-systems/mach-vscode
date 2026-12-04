'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const server = require('../../lib/server');

const answers = (stdout) => async () => ({ error: null, stdout });
const fails = (code, message) => async () => ({ error: Object.assign(new Error(message), { code }), stdout: '' });

test('an empty path means mach from PATH', () => {
    assert.equal(server.command(''), 'mach');
    assert.equal(server.command('   '), 'mach');
    assert.equal(server.command(undefined), 'mach');
});

test('a named path is the command', () => {
    assert.equal(server.command('/opt/mach/bin/mach'), '/opt/mach/bin/mach');
    assert.equal(server.command('  mach-dev '), 'mach-dev');
});

test('the server is started with the one argument lsp', () => {
    assert.deepEqual([...server.SERVER_ARGS], ['lsp']);
});

test('a bare version line parses', () => {
    assert.deepEqual(server.parseVersion('7.10.0\n'), { major: 7, minor: 10, patch: 0, text: '7.10.0' });
    assert.deepEqual(server.parseVersion('12.3.45'), { major: 12, minor: 3, patch: 45, text: '12.3.45' });
});

test('a version keeps its prerelease and build text', () => {
    assert.deepEqual(server.parseVersion('7.10.0-rc.1+abc'), { major: 7, minor: 10, patch: 0, text: '7.10.0-rc.1+abc' });
});

test('anything else is not a version', () => {
    for (const text of ['', 'mach 7.10.0', 'v7.10.0', '7.10', '7.10.0 extra', 'usage: mach <command>\n7.10.0']) {
        assert.equal(server.parseVersion(text), null, text);
    }
});

test('versions compare by number and not by text', () => {
    const order = ['6.99.99', '7.9.0', '7.9.12', '7.10.0', '7.10.1', '7.11.0', '8.0.0'].map(server.parseVersion);
    for (let i = 0; i < order.length; i += 1) {
        for (let j = 0; j < order.length; j += 1) {
            assert.equal(Math.sign(server.compareVersions(order[i], order[j])), Math.sign(i - j));
        }
    }
});

test('mach lsp is served from 7.10.0', () => {
    const serves = (text) => server.servesLsp(server.parseVersion(text));
    assert.equal(serves('7.9.0'), false);
    assert.equal(serves('7.9.99'), false);
    assert.equal(serves('6.12.0'), false);
    assert.equal(serves('7.10.0'), true);
    assert.equal(serves('7.10.0-rc.1'), true);
    assert.equal(serves('7.11.3'), true);
    assert.equal(serves('8.0.0'), true);
});

test('unset settings send no options', () => {
    assert.deepEqual(server.initializationOptions({ traceFile: '', requestDeadlineMs: null }), {});
    assert.deepEqual(server.initializationOptions({}), {});
});

test('set settings are sent under the server keys', () => {
    assert.deepEqual(
        server.initializationOptions({ enabled: true, path: '/opt/mach', traceFile: 'out/lsp.log', requestDeadlineMs: 30000 }),
        { traceFile: 'out/lsp.log', requestDeadlineMs: 30000 },
    );
});

test('a value the server will refuse is still the server to judge', () => {
    assert.deepEqual(server.initializationOptions({ requestDeadlineMs: 5 }), { requestDeadlineMs: 5 });
});

test('the trace level is never an option, so the client trace value and the environment decide it', () => {
    assert.equal('trace' in server.initializationOptions({ traceFile: 'a.log', requestDeadlineMs: 1000 }), false);
});

test('a compiler of 7.10 or later is ready', async () => {
    assert.deepEqual(await server.probe('mach', answers('7.10.0\n')), { kind: 'ready', command: 'mach', version: '7.10.0' });
});

test('an older compiler is old', async () => {
    assert.deepEqual(await server.probe('/usr/bin/mach', answers('7.9.0\n')), { kind: 'old', command: '/usr/bin/mach', version: '7.9.0' });
});

test('a command that is not there is missing', async () => {
    assert.deepEqual(await server.probe('mach', fails('ENOENT', 'spawn mach ENOENT')), { kind: 'missing', command: 'mach' });
});

test('a command that cannot run is unreadable', async () => {
    assert.deepEqual(
        await server.probe('/etc/hosts', fails('EACCES', 'spawn /etc/hosts EACCES')),
        { kind: 'unreadable', command: '/etc/hosts', detail: 'spawn /etc/hosts EACCES' },
    );
});

test('a program that prints no version is unreadable', async () => {
    assert.deepEqual(
        await server.probe('cat', answers('hello\n')),
        { kind: 'unreadable', command: 'cat', detail: 'the output is not a version' },
    );
});

test('the probe runs the command with --version', async () => {
    const missing = path.join(__dirname, 'no-such-mach');
    assert.deepEqual(await server.probe(missing), { kind: 'missing', command: missing });
    const node = await server.probe(process.execPath);
    assert.equal(node.kind, 'unreadable');
});

test('a missing mach names PATH', () => {
    assert.equal(
        server.describe({ kind: 'missing', command: 'mach' }),
        'mach was not found on PATH. The language server is the compiler, mach 7.10 or later.',
    );
});

test('a missing path names the setting', () => {
    assert.equal(
        server.describe({ kind: 'missing', command: '/opt/mach' }),
        'The Mach compiler was not found at /opt/mach, the path in mach.server.path. The language server is the compiler, mach 7.10 or later.',
    );
});

test('an old compiler names its version and the one needed', () => {
    assert.equal(
        server.describe({ kind: 'old', command: 'mach', version: '7.9.0' }),
        'This compiler is mach 7.9.0, and mach lsp needs 7.10 or later.',
    );
});

test('an unreadable compiler says what went wrong', () => {
    assert.equal(
        server.describe({ kind: 'unreadable', command: 'cat', detail: 'the output is not a version' }),
        'cat --version did not answer with a compiler version: the output is not a version',
    );
});

test('a ready compiler has nothing to report', () => {
    assert.equal(server.describe({ kind: 'ready', command: 'mach', version: '7.10.0' }), null);
});
