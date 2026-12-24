import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

import {
    fetchPatchmonHosts,
    fetchPatchmonPackages,
    getPatchmonRun,
    isPatchmonRunTerminal,
    mapPatchmonError,
    mapTriggerNetworkError,
    normalizePatchmonRunStatus,
    parseHostsResponse,
    parsePackagesResponse,
    parseRunResponse,
    resetPatchmonCaches,
    selectPatchmonPackages,
    setPatchmonRequestTimeoutMs,
    testPatchmonRead,
    triggerPatchmonUpdate,
    PatchmonError,
} from '../lib/patchmon-client.ts';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';

function config(url, overrides = {}) {
    return {
        url,
        apiKey: 'key',
        apiSecret: 'secret',
        username: 'dash',
        password: 'pw',
        caPem: '',
        skipTlsVerify: false,
        ...overrides,
    };
}

function json(res, status, payload) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
}

function startServer(handler) {
    const calls = [];
    const server = http.createServer((req, res) => {
        const chunks = [];
        req.on('data', chunk => chunks.push(Buffer.from(chunk)));
        req.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf-8');
            calls.push({ method: req.method, url: req.url, headers: req.headers, body });
            try {
                handler(req, res, body, calls);
            } catch {
                res.writeHead(500);
                res.end('{}');
            }
        });
    });
    return new Promise(resolve => {
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            resolve({
                url: `http://127.0.0.1:${address.port}`,
                calls,
                close: () => new Promise(done => server.close(done)),
            });
        });
    });
}

function basic(key, secret) {
    return `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;
}

const HOST = {
    id: UUID_1,
    friendly_name: 'NAS',
    hostname: 'nas.local',
    ip: '192.168.1.10',
    os_type: 'debian',
    os_version: '12',
    last_update: '2026-12-24T10:00:00Z',
    effective_status: 'ok',
    needs_reboot: true,
    updates_count: 3,
    security_updates_count: 2,
    total_packages: 100,
};

test('host parsing skips broken rows and cleans values', () => {
    const hosts = parseHostsResponse({
        total: 2,
        hosts: [
            { ...HOST, friendly_name: 'NAS\u0000x', updates_count: -5, security_updates_count: 'x' },
            { id: '', hostname: 'no id' },
            'garbage',
            { id: UUID_2, last_update: 'not a date', needs_reboot: 'yes' },
        ],
    });
    assert.equal(hosts.length, 2);
    assert.equal(hosts[0].friendlyName, 'NAS x');
    assert.equal(hosts[0].updatesCount, 0);
    assert.equal(hosts[0].securityUpdatesCount, 0);
    assert.equal(hosts[0].needsReboot, true);
    assert.equal(hosts[1].lastUpdate, null);
    assert.equal(hosts[1].needsReboot, false);
    assert.deepEqual(parseHostsResponse(null), []);
    assert.deepEqual(parseHostsResponse({ hosts: 'nope' }), []);
});

test('package parsing keeps only named rows and flags', () => {
    const result = parsePackagesResponse({
        host: 'nas.local',
        total: 2,
        packages: [
            { name: 'openssl', current_version: '1.0', available_version: '1.1', needs_update: true, is_security_update: true, description: 'TLS' },
            { name: '', needs_update: true },
            { name: 'curl', needs_update: 'yes', is_security_update: 1 },
        ],
    });
    assert.equal(result.host, 'nas.local');
    assert.equal(result.packages.length, 2);
    assert.equal(result.packages[1].needsUpdate, false);
    assert.equal(result.packages[1].isSecurityUpdate, false);
    assert.deepEqual(parsePackagesResponse(null), { host: '', packages: [], total: 0 });
});

test('run statuses map, unknown stays unknown, output is capped to the tail', () => {
    for (const status of [
        'queued', 'scheduled', 'running', 'agent_disconnected', 'pending_validation',
        'pending_approval', 'validated', 'approved', 'completed', 'failed', 'cancelled', 'timed_out',
    ]) {
        assert.equal(normalizePatchmonRunStatus(status), status);
    }
    assert.equal(normalizePatchmonRunStatus('weird'), 'unknown');
    assert.equal(normalizePatchmonRunStatus(42), 'unknown');
    assert.equal(isPatchmonRunTerminal('completed'), true);
    assert.equal(isPatchmonRunTerminal('failed'), true);
    assert.equal(isPatchmonRunTerminal('cancelled'), true);
    assert.equal(isPatchmonRunTerminal('timed_out'), true);
    assert.equal(isPatchmonRunTerminal('running'), false);
    assert.equal(isPatchmonRunTerminal('unknown'), false);

    const run = parseRunResponse({
        id: UUID_2,
        host_id: UUID_1,
        status: 'running',
        shell_output: 'start\u0000\n' + 'x'.repeat(30000) + '\nend',
        packages_affected: -1,
    });
    assert.ok(run);
    assert.equal(run.shellOutput.length, 20000);
    assert.ok(run.shellOutput.endsWith('\nend'));
    assert.ok(!run.shellOutput.includes('\u0000'));
    assert.equal(run.packagesAffected, 0);
    const withPackages = parseRunResponse({
        id: UUID_2,
        host_id: UUID_1,
        status: 'completed',
        packages_affected: ['openssl', 'curl', 'vim'],
    });
    assert.equal(withPackages.packagesAffected, 3);
    assert.equal(
        parseRunResponse({ id: UUID_2, host_id: UUID_1, status: 'completed' }).packagesAffected,
        0
    );
    assert.equal(parseRunResponse(null), null);
    assert.equal(parseRunResponse({ status: 'running' }), null);
});

test('error mapping for network and TLS failures', () => {
    assert.equal(mapPatchmonError({ code: 'ETIMEDOUT' }), 'timeout');
    assert.equal(mapPatchmonError({ code: 'ECONNREFUSED' }), 'unreachable');
    assert.equal(mapPatchmonError({ code: 'ENOTFOUND' }), 'unreachable');
    assert.equal(mapPatchmonError({ code: 'CERT_HAS_EXPIRED' }), 'tls_error');
    assert.equal(mapPatchmonError({ code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }), 'tls_error');
    assert.equal(mapPatchmonError({ code: 'ERR_BODY_TOO_LARGE' }), 'invalid_response');
    assert.equal(mapTriggerNetworkError({ code: 'ECONNREFUSED' }), 'unreachable');
    assert.equal(mapTriggerNetworkError({ code: 'ENOTFOUND' }), 'unreachable');
    assert.equal(mapTriggerNetworkError({ code: 'EAI_AGAIN' }), 'unreachable');
    assert.equal(mapTriggerNetworkError({ code: 'EHOSTUNREACH' }), 'unreachable');
    assert.equal(mapTriggerNetworkError({ code: 'ENETUNREACH' }), 'unreachable');
    assert.equal(mapTriggerNetworkError({ code: 'CERT_HAS_EXPIRED' }), 'tls_error');
    assert.equal(mapTriggerNetworkError({ code: 'ETIMEDOUT' }), 'unknown_result');
    assert.equal(mapTriggerNetworkError({ code: 'ECONNRESET' }), 'unknown_result');
    assert.equal(mapTriggerNetworkError({ code: 'ERR_BODY_TOO_LARGE' }), 'unknown_result');
});

test('reads use Basic auth, login and runs use Bearer', async () => {
    resetPatchmonCaches();
    const server = await startServer((req, res, body) => {
        if (req.url.startsWith('/api/v1/api/hosts?')) {
            assert.equal(req.headers.authorization, basic('key', 'secret'));
            json(res, 200, { hosts: [HOST], total: 1 });
            return;
        }
        if (req.url === '/api/v1/auth/login') {
            assert.equal(req.headers.authorization, undefined);
            assert.deepEqual(JSON.parse(body), { username: 'dash', password: 'pw' });
            json(res, 200, { token: 'tok-1', expires_in: 3600 });
            return;
        }
        if (req.url.startsWith('/api/v1/patching/runs/')) {
            assert.equal(req.headers.authorization, 'Bearer tok-1');
            json(res, 200, { id: UUID_2, host_id: UUID_1, status: 'completed', packages_affected: 1 });
            return;
        }
        json(res, 404, {});
    });
    try {
        assert.equal((await fetchPatchmonHosts(config(server.url))).length, 1);
        assert.equal((await getPatchmonRun(config(server.url), UUID_2)).status, 'completed');
        assert.equal(server.calls.filter(call => call.url === '/api/v1/auth/login').length, 1);
    } finally {
        await server.close();
    }
});

test('login token is reused, packages use updates_only', async () => {
    resetPatchmonCaches();
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            json(res, 200, { token: 'tok-1', expires_in: 3600 });
            return;
        }
        if (req.url.startsWith(`/api/v1/api/hosts/${UUID_1}/packages`)) {
            assert.ok(req.url.includes('updates_only=true'));
            json(res, 200, { host: 'nas.local', packages: [], total: 0 });
            return;
        }
        if (req.url.startsWith('/api/v1/patching/runs/')) {
            json(res, 200, { id: UUID_2, host_id: UUID_1, status: 'running' });
            return;
        }
        json(res, 404, {});
    });
    try {
        await getPatchmonRun(config(server.url), UUID_2);
        await getPatchmonRun(config(server.url), UUID_2);
        await fetchPatchmonPackages(config(server.url), UUID_1);
        assert.equal(server.calls.filter(call => call.url === '/api/v1/auth/login').length, 1);
    } finally {
        await server.close();
    }
});

test('a 401 drops the token and logs in once more', async () => {
    resetPatchmonCaches();
    let logins = 0;
    let bearerCalls = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            logins += 1;
            json(res, 200, { token: `tok-${logins}`, expires_in: 3600 });
            return;
        }
        bearerCalls += 1;
        if (bearerCalls === 1) {
            json(res, 401, {});
            return;
        }
        json(res, 200, { id: UUID_2, host_id: UUID_1, status: 'completed' });
    });
    try {
        assert.equal((await getPatchmonRun(config(server.url), UUID_2)).status, 'completed');
        assert.equal(logins, 2);
        assert.equal(bearerCalls, 2);
    } finally {
        await server.close();
    }
});

test('a second 401 gives up with unauthorized', async () => {
    resetPatchmonCaches();
    let logins = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            logins += 1;
            json(res, 200, { token: `tok-${logins}`, expires_in: 3600 });
            return;
        }
        json(res, 401, {});
    });
    try {
        await assert.rejects(
            () => getPatchmonRun(config(server.url), UUID_2),
            error => error instanceof PatchmonError && error.code === 'unauthorized'
        );
        assert.equal(logins, 2);
    } finally {
        await server.close();
    }
});

test('a hung trigger is unknown_result and is sent exactly once', async () => {
    resetPatchmonCaches();
    let triggers = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            json(res, 200, { token: 'tok-1', expires_in: 3600 });
            return;
        }
        if (req.url === '/api/v1/patching/trigger') {
            triggers += 1;
            // Never answer: the client deadline must fire.
            return;
        }
        json(res, 404, {});
    });
    try {
        setPatchmonRequestTimeoutMs(100);
        await assert.rejects(
            () => triggerPatchmonUpdate(config(server.url), { hostId: UUID_1, scope: 'all', names: [] }),
            error => error instanceof PatchmonError && error.code === 'unknown_result'
        );
        assert.equal(triggers, 1);
    } finally {
        setPatchmonRequestTimeoutMs(10_000);
        await server.close();
    }
});

test('a trigger whose connection is destroyed is unknown_result, sent once', async () => {
    resetPatchmonCaches();
    let triggers = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            json(res, 200, { token: 'tok-1', expires_in: 3600 });
            return;
        }
        if (req.url === '/api/v1/patching/trigger') {
            triggers += 1;
            req.socket.destroy();
            return;
        }
        json(res, 404, {});
    });
    try {
        await assert.rejects(
            () => triggerPatchmonUpdate(config(server.url), { hostId: UUID_1, scope: 'all', names: [] }),
            error => error instanceof PatchmonError && error.code === 'unknown_result'
        );
        assert.equal(triggers, 1);
    } finally {
        await server.close();
    }
});

test('a 502 on the trigger is unknown_result, sent once', async () => {
    resetPatchmonCaches();
    let triggers = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            json(res, 200, { token: 'tok-1', expires_in: 3600 });
            return;
        }
        if (req.url === '/api/v1/patching/trigger') {
            triggers += 1;
            json(res, 502, { error: 'bad gateway' });
            return;
        }
        json(res, 404, {});
    });
    try {
        await assert.rejects(
            () => triggerPatchmonUpdate(config(server.url), { hostId: UUID_1, scope: 'all', names: [] }),
            error => error instanceof PatchmonError && error.code === 'unknown_result'
        );
        assert.equal(triggers, 1);
    } finally {
        await server.close();
    }
});

test('a 2xx trigger answer without a run id is unknown_result, sent once', async () => {
    for (const payload of ['not json', JSON.stringify({ queued: true })]) {
        resetPatchmonCaches();
        let triggers = 0;
        const server = await startServer((req, res) => {
            if (req.url === '/api/v1/auth/login') {
                json(res, 200, { token: 'tok-1', expires_in: 3600 });
                return;
            }
            if (req.url === '/api/v1/patching/trigger') {
                triggers += 1;
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(payload);
                return;
            }
            json(res, 404, {});
        });
        try {
            await assert.rejects(
                () => triggerPatchmonUpdate(config(server.url), { hostId: UUID_1, scope: 'all', names: [] }),
                error => error instanceof PatchmonError && error.code === 'unknown_result'
            );
            assert.equal(triggers, 1);
        } finally {
            await server.close();
        }
    }
});

test('a hung login stays timeout and sends no trigger', async () => {
    resetPatchmonCaches();
    let logins = 0;
    let triggers = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            logins += 1;
            // Never answer: the client deadline must fire.
            return;
        }
        if (req.url === '/api/v1/patching/trigger') triggers += 1;
        json(res, 404, {});
    });
    try {
        setPatchmonRequestTimeoutMs(100);
        await assert.rejects(
            () => getPatchmonRun(config(server.url), UUID_2),
            error => error instanceof PatchmonError && error.code === 'timeout'
        );
        assert.equal(logins, 1);
        assert.equal(triggers, 0);
    } finally {
        setPatchmonRequestTimeoutMs(10_000);
        await server.close();
    }
});

test('login failures pause further logins for 15 minutes, a changed config resets it', async () => {
    resetPatchmonCaches();
    let logins = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            logins += 1;
            json(res, 401, {});
            return;
        }
        json(res, 401, {});
    });
    try {
        await assert.rejects(
            () => getPatchmonRun(config(server.url), UUID_2),
            error => error instanceof PatchmonError && error.code === 'login_failed'
        );
        await assert.rejects(
            () => getPatchmonRun(config(server.url), UUID_2),
            error => error instanceof PatchmonError && error.code === 'login_failed'
        );
        assert.equal(logins, 1);
        // Changed credentials reset the pause.
        await assert.rejects(
            () => getPatchmonRun(config(server.url, { password: 'other' }), UUID_2),
            error => error instanceof PatchmonError && error.code === 'login_failed'
        );
        assert.equal(logins, 2);
    } finally {
        await server.close();
    }
});

test('requiresTfa maps to tfa_required and pauses', async () => {
    resetPatchmonCaches();
    let logins = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/api/v1/auth/login') {
            logins += 1;
            json(res, 200, { requiresTfa: true });
            return;
        }
        json(res, 401, {});
    });
    try {
        await assert.rejects(
            () => getPatchmonRun(config(server.url), UUID_2),
            error => error instanceof PatchmonError && error.code === 'tfa_required'
        );
        await assert.rejects(
            () => getPatchmonRun(config(server.url), UUID_2),
            error => error instanceof PatchmonError && error.code === 'tfa_required'
        );
        assert.equal(logins, 1);
    } finally {
        await server.close();
    }
});

test('trigger maps 409, 403 and 400 and sends the right body', async () => {
    for (const [status, code] of [[409, 'run_active'], [403, 'forbidden'], [400, 'unsupported']]) {
        resetPatchmonCaches();
        const bodies = [];
        const server = await startServer((req, res, body) => {
            if (req.url === '/api/v1/auth/login') {
                json(res, 200, { token: 'tok-1', expires_in: 3600 });
                return;
            }
            if (req.url === '/api/v1/patching/trigger') {
                bodies.push(JSON.parse(body));
                json(res, status, {});
                return;
            }
            json(res, 404, {});
        });
        try {
            await assert.rejects(
                () => triggerPatchmonUpdate(config(server.url), {
                    hostId: UUID_1, scope: 'security', names: ['openssl'],
                }),
                error => error instanceof PatchmonError && error.code === code
            );
            assert.deepEqual(bodies[0], {
                host_id: UUID_1,
                patch_type: 'patch_package',
                package_names: ['openssl'],
                schedule_override: 'immediate',
            });
        } finally {
            await server.close();
        }
    }

    resetPatchmonCaches();
    const bodies = [];
    const server = await startServer((req, res, body) => {
        if (req.url === '/api/v1/auth/login') {
            json(res, 200, { token: 'tok-1', expires_in: 3600 });
            return;
        }
        if (req.url === '/api/v1/patching/trigger') {
            bodies.push(JSON.parse(body));
            json(res, 200, { patch_run_id: UUID_2, queued: true, run_at: '2026-12-24T11:00:00Z' });
            return;
        }
        json(res, 404, {});
    });
    try {
        const result = await triggerPatchmonUpdate(config(server.url), {
            hostId: UUID_1, scope: 'all', names: ['ignored'],
        });
        assert.equal(result.runId, UUID_2);
        assert.equal(result.queued, true);
        assert.deepEqual(bodies[0], {
            host_id: UUID_1,
            patch_type: 'patch_all',
            schedule_override: 'immediate',
        });
    } finally {
        await server.close();
    }
});

test('read status codes map to codes', async () => {
    for (const [status, code] of [[401, 'unauthorized'], [403, 'forbidden'], [404, 'not_found'], [500, 'invalid_response']]) {
        resetPatchmonCaches();
        const server = await startServer((req, res) => json(res, status, {}));
        try {
            await assert.rejects(
                () => fetchPatchmonHosts(config(server.url)),
                error => error instanceof PatchmonError && error.code === code
            );
        } finally {
            await server.close();
        }
    }
    resetPatchmonCaches();
    assert.deepEqual(await testPatchmonRead(config('http://127.0.0.1:1')), { ok: false, code: 'unreachable', configured: true });
});

test('redirects are not followed', async () => {
    resetPatchmonCaches();
    let targetCalls = 0;
    const server = await startServer((req, res) => {
        if (req.url === '/else') {
            targetCalls += 1;
            json(res, 200, { hosts: [], total: 0 });
            return;
        }
        res.writeHead(302, { Location: '/else' });
        res.end('');
    });
    try {
        await assert.rejects(
            () => fetchPatchmonHosts(config(server.url)),
            error => error instanceof PatchmonError && error.code === 'invalid_response'
        );
        assert.equal(targetCalls, 0);
    } finally {
        await server.close();
    }
});

test('responses larger than 5 MB are refused', async () => {
    resetPatchmonCaches();
    const server = await startServer((req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ hosts: [], total: 0, pad: 'x'.repeat(6 * 1024 * 1024) }));
    });
    try {
        await assert.rejects(
            () => fetchPatchmonHosts(config(server.url)),
            error => error instanceof PatchmonError && error.code === 'invalid_response'
        );
    } finally {
        await server.close();
    }
});

test('selection: security vs all, changed, empty, invalid, too many', () => {
    const packages = [
        { name: 'openssl', currentVersion: '1', availableVersion: '2', needsUpdate: true, isSecurityUpdate: true, description: '' },
        { name: 'curl', currentVersion: '1', availableVersion: '2', needsUpdate: true, isSecurityUpdate: false, description: '' },
        { name: 'vim', currentVersion: '1', availableVersion: '1', needsUpdate: false, isSecurityUpdate: false, description: '' },
    ];
    assert.deepEqual(selectPatchmonPackages(packages, 'security', ['openssl']), {
        ok: true, names: ['openssl'], patchType: 'patch_package',
    });
    assert.deepEqual(selectPatchmonPackages(packages, 'all', ['openssl', 'curl']), {
        ok: true, names: [], patchType: 'patch_all',
    });
    assert.deepEqual(selectPatchmonPackages(packages, 'security', ['curl']), { ok: false, error: 'packages_changed' });
    assert.deepEqual(selectPatchmonPackages(packages, 'all', ['openssl']), { ok: false, error: 'packages_changed' });
    assert.deepEqual(selectPatchmonPackages([], 'all', []), { ok: false, error: 'nothing_to_update' });
    assert.deepEqual(
        selectPatchmonPackages(
            [{ name: 'bad name!', currentVersion: '', availableVersion: '', needsUpdate: true, isSecurityUpdate: true, description: '' }],
            'security', ['bad name!']
        ),
        { ok: false, error: 'invalid_package' }
    );
    const many = Array.from({ length: 101 }, (_, i) => ({
        name: `pkg-${i}`, currentVersion: '', availableVersion: '', needsUpdate: true, isSecurityUpdate: true, description: '',
    }));
    assert.deepEqual(
        selectPatchmonPackages(many, 'security', many.map(pkg => pkg.name)),
        { ok: false, error: 'too_many_packages' }
    );
});
