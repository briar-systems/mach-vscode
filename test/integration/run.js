'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { runTests } = require('@vscode/test-electron');

const root = path.resolve(__dirname, '..', '..');
const scratch = path.join(root, '.vscode-test');
const workspace = path.join(scratch, 'workspace');
const userData = path.join(scratch, 'user-data');
const extensions = path.join(scratch, 'extensions');
const traceFile = path.join(scratch, 'trace.log');

function compiler(name) {
    const value = process.env[name];
    return value ? path.resolve(value) : '';
}

async function main() {
    const mach = compiler('MACH');
    if (mach === '') {
        console.error('MACH must name the mach compiler to test against, 7.10 or later');
        return 2;
    }

    // every run starts from the checked-in fixture and an empty profile
    for (const dir of [workspace, userData, extensions]) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    fs.rmSync(traceFile, { force: true });
    fs.cpSync(path.join(__dirname, 'fixture'), workspace, { recursive: true });
    fs.mkdirSync(path.join(userData, 'User'), { recursive: true });
    fs.mkdirSync(extensions, { recursive: true });
    fs.writeFileSync(path.join(userData, 'User', 'settings.json'), JSON.stringify({
        'mach.server.path': mach,
        'mach.server.traceFile': traceFile,
        'mach.server.requestDeadlineMs': 90000,
        'mach.trace.server': 'verbose',
        'chat.disableAIFeatures': true,
        'git.enabled': false,
        'telemetry.telemetryLevel': 'off',
    }, null, 4));

    // with no display named the editor cannot draw on the desktop, and headless ozone needs none
    delete process.env.DISPLAY;
    delete process.env.WAYLAND_DISPLAY;
    const headless = process.platform === 'linux' ? ['--ozone-platform=headless', '--disable-gpu'] : [];

    await runTests({
        vscodeExecutablePath: process.env.VSCODE || undefined,
        extensionDevelopmentPath: root,
        extensionTestsPath: path.join(__dirname, 'suite.js'),
        launchArgs: [
            workspace,
            ...headless,
            `--user-data-dir=${userData}`,
            `--extensions-dir=${extensions}`,
            '--log=octalide.mach-vscode:trace',
        ],
        extensionTestsEnv: {
            MACH: mach,
            MACH_OLD: compiler('MACH_OLD'),
            MACH_TRACE_FILE: traceFile,
        },
    });
    return 0;
}

main().then(
    (code) => process.exit(code),
    (error) => {
        console.error(error.message || error);
        process.exit(1);
    },
);
