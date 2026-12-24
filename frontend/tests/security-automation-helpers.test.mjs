import test from 'node:test';
import assert from 'node:assert/strict';

import {
    automationErrorKey,
    automationLogReasonKey,
} from '../app/security/helpers.ts';
import { translations } from '../lib/translations.ts';

test('automation save errors map every server code to a translation', () => {
    const codes = [
        'invalid_enabled',
        'invalid_rules',
        'too_many_rules',
        'duplicate_rule_id',
        'invalid_rule',
        'invalid_action',
        'invalid_types',
        'invalid_severity',
        'invalid_device',
        'invalid_subject',
        'invalid_duration',
        'invalid_combination',
        'new_rule_not_dry_run',
        'unknown_rule_id',
        'activation_not_confirmed',
        'unknown_field',
        'unknown_rule_field',
        'rules_file_invalid',
        'save_failed',
    ];
    for (const code of codes) {
        const key = automationErrorKey(code);
        if (code !== 'save_failed') assert.notEqual(key, 'security.automation.save_failed', code);
        assert.ok(translations.en[key], `en missing ${key}`);
        assert.ok(translations.de[key], `de missing ${key}`);
    }
    assert.equal(automationErrorKey(null), 'security.automation.save_failed');
    assert.equal(automationErrorKey('something_new'), 'security.automation.save_failed');
});

test('automation log reasons are plain texts, unknown codes fall back', () => {
    const codes = [
        'protection_unavailable',
        'finding_not_found',
        'protected_address',
        'limit_reached',
        'no_finding',
        'unconfirmed',
        'write_failed',
        'write_failed_400',
        'backend_failed',
        'already_blocked',
    ];
    for (const code of codes) {
        const key = automationLogReasonKey(code);
        assert.ok(translations.en[key], `en missing ${key} for ${code}`);
        assert.ok(translations.de[key], `de missing ${key} for ${code}`);
        if (code !== 'write_failed_400') {
            assert.equal(key, `security.automation.log_reason_${code}`);
        }
    }
    assert.equal(automationLogReasonKey(null), 'security.automation.log_reason_unknown');
    assert.equal(automationLogReasonKey('write_failed_400'), 'security.automation.log_reason_unknown');
});
