import test from 'node:test';
import assert from 'node:assert/strict';

import { isValidSid, parseIdsModeResponse, parseIdsRuleResponse } from '../lib/opnsense.ts';

function row(overrides = {}) {
    return {
        sid: 200,
        msg: 'ET SCAN Test',
        source: 'etpro',
        enabled: '1',
        action: 'alert',
        enabled_default: '1',
        action_default: 'alert',
        classtype: 'attempted-recon',
        ...overrides,
    };
}

test('isValidSid accepts only 1-10 digits', () => {
    assert.equal(isValidSid('200'), true);
    assert.equal(isValidSid('12345678901'), false);
    assert.equal(isValidSid('2x0'), false);
});

test('rule lookup matches the sid exactly: 200 must not match 2000', () => {
    const parsed = parseIdsRuleResponse({ rows: [row({ sid: 2000 }), row({ sid: 200 })] }, '200');
    assert.ok(parsed);
    assert.equal(parsed.sid, '200');
    assert.equal(parsed.enabled, true);
    assert.equal(parsed.msg, 'ET SCAN Test');
    assert.equal(parsed.source, 'etpro');
    assert.equal(parsed.action, 'alert');
    assert.equal(parsed.enabledDefault, '1');
    assert.equal(parsed.actionDefault, 'alert');
    assert.equal(parsed.classtype, 'attempted-recon');

    assert.equal(parseIdsRuleResponse({ rows: [row({ sid: 2000 })] }, '200'), null);
    assert.equal(parseIdsRuleResponse({ rows: [row({ sid: '200' })] }, '200')?.sid, '200');
    assert.equal(parseIdsRuleResponse({ rows: [] }, '200'), null);
    assert.equal(parseIdsRuleResponse({ rows: [row({ enabled: 'yes' })] }, '200'), null);
});

test('rule lookup handles a bare array answer and enabled 0/1', () => {
    assert.equal(parseIdsRuleResponse([row({ enabled: '0' })], '200')?.enabled, false);
    assert.equal(parseIdsRuleResponse([row({ enabled: 1 })], '200')?.enabled, true);
    assert.equal(parseIdsRuleResponse([row()], 'bad'), null);
});

test('mode parsing: pcap option is detect, any other selected mode is prevent', () => {
    assert.equal(
        parseIdsModeResponse({
            ids: { general: { enabled: '1', mode: { pcap: { value: 'pcap', selected: 1 } } } },
        }),
        'detect'
    );
    assert.equal(
        parseIdsModeResponse({
            ids: {
                general: {
                    enabled: '1',
                    mode: { pcap: { selected: 0 }, ips: { value: 'ips', selected: 1 } },
                },
            },
        }),
        'prevent'
    );
});

test('mode parsing: disabled is off, ips fallback, garbage is unknown', () => {
    assert.equal(
        parseIdsModeResponse({ ids: { general: { enabled: '0', ips: '1' } } }),
        'off'
    );
    assert.equal(parseIdsModeResponse({ ids: { general: { enabled: '1', ips: '0' } } }), 'detect');
    assert.equal(parseIdsModeResponse({ ids: { general: { enabled: '1', ips: '1' } } }), 'prevent');
    assert.equal(parseIdsModeResponse({ ids: { general: { enabled: '1' } } }), 'unknown');
    assert.equal(parseIdsModeResponse({}), 'unknown');
    assert.equal(parseIdsModeResponse(null), 'unknown');
});
