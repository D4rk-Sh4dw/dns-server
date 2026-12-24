import test from 'node:test';
import assert from 'node:assert/strict';

import { detailLabel, detailValue } from '../app/security/helpers.ts';

const t = (key, args = []) => {
    let value = key;
    args.forEach((arg, index) => {
        value = value.replace(`{${index}}`, String(arg));
    });
    return value;
};

test('the Wazuh incident details have a label in the security page', () => {
    for (const key of [
        'agent',
        'agentId',
        'level',
        'ruleId',
        'folder',
        'example',
        'lastSeen',
        'hours',
    ]) {
        assert.equal(detailLabel(key, t), `security.detail.${key}`);
    }
});

test('a Wazuh level is translated and a silence time is relative', () => {
    assert.equal(detailValue('level', 'critical', t), 'wazuh.level.critical');
    assert.equal(detailValue('level', 'high', t), 'wazuh.level.high');
    // An unknown value is never dropped.
    assert.equal(detailValue('level', 'weird', t), 'weird');

    const relative = detailValue('lastSeen', Date.now() - 5000, t);
    assert.match(relative, /^security\.time\./);
    assert.equal(detailValue('lastSeen', 0, t), '0');

    assert.equal(detailValue('hours', 48, t), '48');
    assert.equal(detailValue('folder', '/etc/ssh', t), '/etc/ssh');
    assert.equal(detailValue('example', '/etc/passwd', t), '/etc/passwd');
    assert.equal(detailValue('folder', true, t), 'security.value.yes');
});
