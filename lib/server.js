'use strict';

const { execFile } = require('node:child_process');

const DEFAULT_COMMAND = 'mach';
const SERVER_ARGS = Object.freeze(['lsp']);
const MIN_VERSION = Object.freeze({ major: 7, minor: 10, patch: 0 });
const RELEASES_URL = 'https://github.com/briar-systems/mach/releases';
const PROBE_TIMEOUT_MS = 10000;

function command(path) {
    const named = typeof path === 'string' ? path.trim() : '';
    return named === '' ? DEFAULT_COMMAND : named;
}

function parseVersion(text) {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.+-]*)?$/.exec(String(text).trim());
    if (match === null) {
        return null;
    }
    return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), text: match[0] };
}

function compareVersions(a, b) {
    return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
}

function servesLsp(version) {
    return compareVersions(version, MIN_VERSION) >= 0;
}

// an unset setting is an absent key, and the server judges every value it is given
function initializationOptions(settings) {
    const options = {};
    if (typeof settings.traceFile === 'string' && settings.traceFile !== '') {
        options.traceFile = settings.traceFile;
    }
    if (settings.requestDeadlineMs !== null && settings.requestDeadlineMs !== undefined) {
        options.requestDeadlineMs = settings.requestDeadlineMs;
    }
    return options;
}

function runVersion(program) {
    return new Promise((resolve) => {
        execFile(program, ['--version'], { timeout: PROBE_TIMEOUT_MS, windowsHide: true }, (error, stdout) => {
            resolve({ error, stdout });
        });
    });
}

async function probe(program, run = runVersion) {
    const { error, stdout } = await run(program);
    if (error) {
        if (error.code === 'ENOENT') {
            return { kind: 'missing', command: program };
        }
        return { kind: 'unreadable', command: program, detail: error.message.trim() };
    }
    const version = parseVersion(stdout);
    if (version === null) {
        return { kind: 'unreadable', command: program, detail: 'the output is not a version' };
    }
    return { kind: servesLsp(version) ? 'ready' : 'old', command: program, version: version.text };
}

function describe(found) {
    const needed = `${MIN_VERSION.major}.${MIN_VERSION.minor}`;
    switch (found.kind) {
    case 'missing':
        if (/[\\/]/.test(found.command)) {
            return `The Mach compiler was not found at ${found.command}, the path in mach.server.path. The language server is the compiler, mach ${needed} or later.`;
        }
        return `${found.command} was not found on PATH. The language server is the compiler, mach ${needed} or later.`;
    case 'old':
        return `This compiler is mach ${found.version}, and mach lsp needs ${needed} or later.`;
    case 'unreadable':
        return `${found.command} --version did not answer with a compiler version: ${found.detail}`;
    default:
        return null;
    }
}

module.exports = {
    DEFAULT_COMMAND,
    SERVER_ARGS,
    MIN_VERSION,
    RELEASES_URL,
    command,
    parseVersion,
    compareVersions,
    servesLsp,
    initializationOptions,
    probe,
    describe,
};
