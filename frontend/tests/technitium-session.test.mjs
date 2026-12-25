import test from 'node:test';
import assert from 'node:assert/strict';

import { addRecord, listZones } from '../lib/technitium.ts';

process.env.TECHNITIUM_URL = 'http://technitium.test';
process.env.TECHNITIUM_PASSWORD = 'test-password';

const INVALID_TOKEN = {
    status: 'invalid-token',
    errorMessage: 'Invalid token or session expired.',
};

function jsonResponse(body) {
    return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(body),
    };
}

function tokenFromUrl(url) {
    return new URL(url).searchParams.get('token');
}

// The token cache is module state, so behaviour is keyed on the call
// number within this test and logins are only counted as retries once
// an API call has happened. That makes each test independent of any
// token left cached by a previous test.
let nextTokenNumber = 0;

function installFetch(onApiCall) {
    const originalFetch = globalThis.fetch;
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;
    let retryLoginCount = 0;
    let seenApiCall = false;
    const apiCalls = [];

    globalThis.fetch = async (url) => {
        const urlString = String(url);
        if (urlString.includes('/api/user/login')) {
            nextTokenNumber += 1;
            if (seenApiCall) retryLoginCount += 1;
            return jsonResponse({ status: 'ok', token: `token-${nextTokenNumber}` });
        }
        seenApiCall = true;
        apiCalls.push(urlString);
        return jsonResponse(onApiCall(urlString, apiCalls.length));
    };
    console.log = () => {};
    console.error = () => {};
    console.warn = () => {};

    return {
        apiCalls,
        retryLoginCount: () => retryLoginCount,
        restore: () => {
            globalThis.fetch = originalFetch;
            console.log = originalLog;
            console.error = originalError;
            console.warn = originalWarn;
        },
    };
}

test('listZones refreshes the token once and retries after invalid-token', async () => {
    const mock = installFetch((_, callNumber) =>
        callNumber === 1
            ? INVALID_TOKEN
            : { status: 'ok', response: { zones: [{ name: 'example.com', type: 'Primary' }] } },
    );
    try {
        assert.deepEqual(await listZones(), {
            zones: [{ name: 'example.com', type: 'Primary' }],
        });
        assert.equal(mock.apiCalls.length, 2);
        assert.equal(mock.retryLoginCount(), 1);
        assert.notEqual(tokenFromUrl(mock.apiCalls[0]), tokenFromUrl(mock.apiCalls[1]));
    } finally {
        mock.restore();
    }
});

test('invalid-token on the retry too rejects with exactly one retry', async () => {
    const mock = installFetch(() => INVALID_TOKEN);
    try {
        await assert.rejects(
            () => listZones(),
            /Technitium API error after retry: Invalid token or session expired\./,
        );
        assert.equal(mock.apiCalls.length, 2);
        assert.equal(mock.retryLoginCount(), 1);
    } finally {
        mock.restore();
    }
});

test("status 'error' with a non-auth message rejects without a new login", async () => {
    const mock = installFetch(() => ({
        status: 'error',
        errorMessage: 'Zone not found',
    }));
    try {
        await assert.rejects(() => listZones(), /Technitium API error: Zone not found/);
        assert.equal(mock.apiCalls.length, 1);
        assert.equal(mock.retryLoginCount(), 0);
    } finally {
        mock.restore();
    }
});

test('addRecord is retried with a fresh token after invalid-token and succeeds', async () => {
    const mock = installFetch((_, callNumber) =>
        callNumber === 1 ? INVALID_TOKEN : { status: 'ok', response: { success: true } },
    );
    try {
        assert.deepEqual(await addRecord('example.com', 'A', '192.168.1.10'), {
            success: true,
        });
        assert.equal(mock.apiCalls.length, 2);
        assert.equal(mock.retryLoginCount(), 1);
        assert.notEqual(tokenFromUrl(mock.apiCalls[0]), tokenFromUrl(mock.apiCalls[1]));
        const retryUrl = new URL(mock.apiCalls[1]);
        assert.equal(retryUrl.searchParams.get('domain'), 'example.com');
        assert.equal(retryUrl.searchParams.get('ipAddress'), '192.168.1.10');
    } finally {
        mock.restore();
    }
});
