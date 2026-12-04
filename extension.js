'use strict';

const vscode = require('vscode');
const { LanguageClient, State } = require('vscode-languageclient/node');
const server = require('./lib/server');

const CLIENT_ID = 'mach';
const CLIENT_NAME = 'Mach Language Server';
const RESTART_COMMAND = 'mach.restartServer';
const PATH_SETTING = 'mach.server.path';
const SELECTOR = [
    { scheme: 'file', language: 'mach' },
    { scheme: 'file', pattern: '**/mach.toml' },
];
const OPEN_RELEASES = 'Open Releases';
const OPEN_SETTING = 'Open Setting';

let session;

function readSettings() {
    const config = vscode.workspace.getConfiguration('mach.server');
    return {
        enabled: config.get('enabled'),
        path: config.get('path'),
        traceFile: config.get('traceFile'),
        requestDeadlineMs: config.get('requestDeadlineMs'),
    };
}

function report(found) {
    vscode.window.showErrorMessage(server.describe(found), OPEN_RELEASES, OPEN_SETTING).then((choice) => {
        if (choice === OPEN_RELEASES) {
            vscode.env.openExternal(vscode.Uri.parse(server.RELEASES_URL));
        } else if (choice === OPEN_SETTING) {
            vscode.commands.executeCommand('workbench.action.openSettings', PATH_SETTING);
        }
    });
}

function render(status, state) {
    const failed = vscode.LanguageStatusSeverity.Error;
    const fine = vscode.LanguageStatusSeverity.Information;
    status.busy = state.kind === 'starting';
    switch (state.kind) {
    case 'starting':
    case 'running':
        status.text = `mach ${state.version}`;
        status.detail = [state.command, ...server.SERVER_ARGS].join(' ');
        status.severity = fine;
        break;
    case 'stopped':
        status.text = `mach ${state.version}`;
        status.detail = 'the language server stopped';
        status.severity = failed;
        break;
    case 'old':
        status.text = `mach ${state.version}`;
        status.detail = `mach lsp needs ${server.MIN_VERSION.major}.${server.MIN_VERSION.minor} or later`;
        status.severity = failed;
        break;
    case 'missing':
        status.text = 'mach not found';
        status.detail = state.command;
        status.severity = failed;
        break;
    case 'unreadable':
        status.text = 'mach did not answer';
        status.detail = state.command;
        status.severity = failed;
        break;
    default:
        status.text = 'mach lsp off';
        status.detail = 'mach.server.enabled is off';
        status.severity = fine;
    }
}

function createSession(output, status) {
    let client;
    let state = { kind: 'disabled' };
    let tail = Promise.resolve();
    let queued = false;
    let closed = false;

    function show(next) {
        state = next;
        render(status, state);
    }

    async function stop() {
        const old = client;
        client = undefined;
        if (old === undefined) {
            return;
        }
        try {
            // a client that is restarting its server after a crash can only be stopped once it is up
            if (old.state === State.Starting) {
                await old.start();
            }
            if (old.needsStop()) {
                await old.dispose();
            }
        } catch {
            // the client has already logged why, and it ends the server process itself
        }
    }

    async function start() {
        const settings = readSettings();
        if (!settings.enabled) {
            show({ kind: 'disabled' });
            return;
        }
        const found = await server.probe(server.command(settings.path));
        if (found.kind !== 'ready') {
            show(found);
            report(found);
            return;
        }
        const started = new LanguageClient(
            CLIENT_ID,
            CLIENT_NAME,
            { command: found.command, args: [...server.SERVER_ARGS] },
            {
                documentSelector: SELECTOR,
                initializationOptions: server.initializationOptions(settings),
                outputChannel: output,
            },
        );
        // the version shown is the one the running server gave, which a crash and restart may change
        const serving = (kind) => ({
            kind,
            command: found.command,
            version: started.initializeResult?.serverInfo?.version ?? found.version,
        });
        started.onDidChangeState((change) => {
            if (client !== started) {
                return;
            }
            if (change.newState === State.Running) {
                show(serving('running'));
            } else if (change.newState === State.Starting) {
                show(serving('starting'));
            } else {
                show(serving('stopped'));
            }
        });
        client = started;
        show(serving('starting'));
        try {
            await started.start();
            show(serving('running'));
        } catch {
            // the client has already shown why it could not start
            client = undefined;
            show(serving('stopped'));
        }
    }

    // one stop and start at a time, and a restart asked for while one waits is the same restart
    function restart() {
        if (!queued && !closed) {
            queued = true;
            tail = tail.then(async () => {
                queued = false;
                await stop();
                if (!closed) {
                    await start();
                }
            }).catch((error) => {
                // a failure nothing above expects is logged, and the next restart still runs
                output.error(`starting the language server failed: ${error.stack}`);
            });
        }
        return tail;
    }

    function close() {
        closed = true;
        tail = tail.then(stop);
        return tail;
    }

    return {
        restart,
        close,
        settled: () => tail.then(() => state),
    };
}

function activate(context) {
    const output = vscode.window.createOutputChannel(CLIENT_NAME, { log: true });
    const status = vscode.languages.createLanguageStatusItem('mach.server', SELECTOR);
    status.name = CLIENT_NAME;
    status.command = { title: 'Restart', command: RESTART_COMMAND };
    session = createSession(output, status);
    context.subscriptions.push(
        output,
        status,
        vscode.commands.registerCommand(RESTART_COMMAND, () => session.restart()),
        vscode.workspace.onDidChangeConfiguration((change) => {
            if (change.affectsConfiguration('mach.server')) {
                session.restart();
            }
        }),
    );
    session.restart();
    return { server: () => session.settled() };
}

function deactivate() {
    return session?.close();
}

module.exports = {
    activate,
    deactivate
};
