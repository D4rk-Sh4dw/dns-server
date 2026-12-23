import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { appendAudit, readAudit, summarizeBody } from '../lib/audit-log.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');

async function tempLog() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'audit-log-'));
    return path.join(dir, 'audit-log.jsonl');
}

function makeEntry(overrides = {}) {
    return {
        id: 'entry-1',
        time: T0,
        user: 'admin',
        ip: '192.168.1.5',
        action: 'dns.rewrite',
        method: 'POST',
        status: 200,
        ok: true,
        summary: { domain: 'host.example.com' },
        ...overrides,
    };
}

function rawLine(id, note) {
    return JSON.stringify({
        id,
        time: T0,
        user: 'admin',
        ip: '192.168.1.5',
        action: 'test.rotation',
        method: 'POST',
        status: 200,
        ok: true,
        summary: { note },
    });
}

test('a realistic notifications body keeps only its allowlisted scalar', () => {
    const summary = summarizeBody({
        enabled: true,
        language: 'de',
        events: { newDevice: true, securityIncident: false },
        protectionPausedHours: 6,
        ntfy: {
            enabled: true,
            serverUrl: 'https://ntfy.example.com',
            topic: 'dns',
            token: 'tk_supersecret_value',
        },
        telegram: { enabled: true, botToken: '123456:AAHsupersecret', chatId: '-100123' },
        webhook: {
            enabled: true,
            url: 'https://hooks.example.com/dns?token=supersecret',
            secret: 'whsec_supersecret',
        },
    });

    assert.deepEqual(summary, { enabled: true, otherFields: 6 });
    const text = JSON.stringify(summary);
    for (const secret of ['supersecret', 'tk_', 'whsec', 'botToken', 'token', 'secret']) {
        assert.ok(!text.includes(secret), `summary leaked ${secret}`);
    }
});

test('a realistic opnsense body keeps the url but counts the credentials', () => {
    const summary = summarizeBody({
        url: 'https://192.168.1.1:8443/api',
        key: 'opn-key-supersecret',
        secret: 'opn-secret-supersecret',
        backend: 'kea',
        skip_ssl_verify: true,
    });

    assert.deepEqual(summary, { url: 'https://192.168.1.1:8443/api', otherFields: 4 });
    assert.ok(!JSON.stringify(summary).includes('supersecret'));
});

test('a realistic cloudflare config body is only counted', () => {
    const summary = summarizeBody({
        authType: 'key',
        email: 'admin@example.com',
        apiToken: 'cf-token-supersecret',
        apiKey: 'cf-key-supersecret',
        clearSecrets: false,
    });

    assert.deepEqual(summary, { otherFields: 5 });
    assert.ok(!JSON.stringify(summary).includes('supersecret'));
    assert.ok(!JSON.stringify(summary).includes('admin@example.com'));
});

test('urls are reduced to origin and pathname without credentials', () => {
    assert.deepEqual(
        summarizeBody({
            url: 'https://user:supersecret@example.com/some/path?token=abc#frag',
            filterUrl: 'http://list.example/filters/threat.txt?key=supersecret',
        }),
        {
            url: 'https://example.com/some/path',
            filterUrl: 'http://list.example/filters/threat.txt',
        }
    );
});

test('control characters are stripped and strings are capped at 200 chars', () => {
    const summary = summarizeBody({
        name: 'hello\u0000wor\u001Fld\n',
        hostname: 'a'.repeat(300),
    });

    assert.equal(summary.name, 'helloworld');
    assert.equal(summary.hostname, 'a'.repeat(200));
});

test('scalars of allowlisted keys are kept, nested values are not', () => {
    assert.deepEqual(
        summarizeBody({
            enabled: false,
            duration: 60,
            interval: 5,
            whitelist: true,
            scope: 'device',
            rule: '||ads.example^',
            config: { password: 'supersecret' },
            url: { href: 'https://secret.example/?token=1' },
            action: ['supersecret'],
        }),
        {
            enabled: false,
            duration: 60,
            interval: 5,
            whitelist: true,
            scope: 'device',
            rule: '||ads.example^',
            otherFields: 3,
        }
    );
});

test('non-object bodies have no summary at all', () => {
    assert.deepEqual(summarizeBody(null), {});
    assert.deepEqual(summarizeBody(undefined), {});
    assert.deepEqual(summarizeBody('supersecret'), {});
    assert.deepEqual(summarizeBody(['supersecret']), {});
    assert.deepEqual(summarizeBody(42), {});
});

test('entries are appended as json lines, read newest first and 0600', async () => {
    const logPath = await tempLog();

    await appendAudit(makeEntry({ id: 'first', time: T0 }), logPath);
    await appendAudit(makeEntry({ id: 'second', time: T0 + 1000, action: 'auth.login' }), logPath);
    await appendAudit(makeEntry({ id: 'third', time: T0 + 2000, status: 500, ok: false }), logPath);

    const raw = await fs.readFile(logPath, 'utf-8');
    const lines = raw.trim().split('\n');
    assert.equal(lines.length, 3);
    assert.deepEqual(JSON.parse(lines[0]), makeEntry({ id: 'first', time: T0 }));

    const newest = await readAudit(2, logPath);
    assert.deepEqual(newest.map(entry => entry.id), ['third', 'second']);
    assert.equal(newest[0].ok, false);

    const all = await readAudit(10, logPath);
    assert.deepEqual(all.map(entry => entry.id), ['third', 'second', 'first']);

    const stats = await fs.stat(logPath);
    assert.equal(stats.mode & 0o777, 0o600);
});

test('corrupt lines are skipped', async () => {
    const logPath = await tempLog();
    const contents = [
        rawLine('valid-old', 'a'),
        '{not json',
        '"just a string"',
        JSON.stringify({ id: 'broken', time: T0 }),
        '',
        rawLine('valid-new', 'b'),
    ].join('\n');
    await fs.writeFile(logPath, `${contents}\n`);

    const entries = await readAudit(10, logPath);
    assert.deepEqual(entries.map(entry => entry.id), ['valid-new', 'valid-old']);
});

test('a missing log file reads as an empty log', async () => {
    const logPath = await tempLog();
    assert.deepEqual(await readAudit(10, logPath), []);
});

test('a file above 1 MB is rewritten with the newest 2000 entries', async () => {
    const logPath = await tempLog();

    const original = 3000;
    const lines = [];
    for (let index = 0; index < original; index++) {
        lines.push(rawLine(`id-${index}`, 'x'.repeat(250)));
    }
    await fs.writeFile(logPath, `${lines.join('\n')}\n`);

    const before = await fs.stat(logPath);
    assert.ok(before.size > 1024 * 1024, `file is only ${before.size} bytes`);

    const newest = makeEntry({ id: 'after-rotation', action: 'test.rotation' });
    await appendAudit(newest, logPath);

    const after = await fs.stat(logPath);
    assert.ok(after.size < before.size);
    assert.equal(after.mode & 0o777, 0o600);

    const entries = await readAudit(5000, logPath);
    assert.equal(entries.length, 2000);
    assert.equal(entries[0].id, 'after-rotation');
    // 3001 lines, the 2000 newest survive: ids 1001..2999 plus the new entry.
    assert.equal(entries[1].id, 'id-2999');
    assert.equal(entries[entries.length - 1].id, 'id-1001');

    const raw = await fs.readFile(logPath, 'utf-8');
    assert.ok(!raw.includes('"id-1000"'), 'older entries were not dropped');
    assert.ok(raw.trim().endsWith('}'));
});
