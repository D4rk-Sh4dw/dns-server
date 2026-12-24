import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { getAdminAddresses } from '../lib/admin-addresses.ts';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function entry(overrides = {}) {
    return {
        id: 'entry-1',
        time: NOW - 60 * 60 * 1000,
        user: 'alice',
        ip: '192.168.1.10',
        action: 'settings.update',
        method: 'PUT',
        status: 200,
        ok: true,
        summary: {},
        ...overrides,
    };
}

test('admin addresses include auth-disabled and real users only', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'admin-addresses-'));
    const logPath = path.join(dir, 'audit-log.jsonl');
    const lines = [
        entry({ id: '1', user: 'alice', ip: '192.168.1.10' }),
        entry({ id: '2', user: 'auth-disabled', ip: '192.168.1.20' }),
        entry({ id: '3', user: 'anonymous', ip: '192.168.1.30' }),
        entry({ id: '4', user: 'automation', ip: '192.168.1.40' }),
        entry({ id: '5', user: 'bob', ip: '192.168.1.50', ok: false }),
        entry({ id: '6', user: 'carol', ip: '192.168.1.60', time: NOW - 8 * DAY }),
        entry({ id: '7', user: 'dave', ip: 'unknown' }),
        entry({ id: '8', user: 'alice', ip: '192.168.1.10' }),
    ];
    await fs.writeFile(logPath, lines.map(line => JSON.stringify(line)).join('\n') + '\n', 'utf-8');
    assert.deepEqual(await getAdminAddresses(logPath, NOW), ['192.168.1.10', '192.168.1.20']);
});
