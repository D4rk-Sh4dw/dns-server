import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { translations } from '../lib/translations.ts';

test('en and de have exactly the same keys', () => {
    const enKeys = Object.keys(translations.en).sort();
    const deKeys = Object.keys(translations.de).sort();
    assert.deepEqual(deKeys, enKeys);
});

test('every translation value is a non-empty string', () => {
    for (const lang of ['en', 'de']) {
        for (const [key, value] of Object.entries(translations[lang])) {
            assert.equal(typeof value, 'string', `${lang}:${key}`);
            assert.ok(value.length > 0, `${lang}:${key}`);
        }
    }
});

test('new sidebar, overview and ports keys exist in both languages', () => {
    const required = [
        'nav.group_overview', 'nav.group_security', 'nav.group_dns', 'nav.group_network', 'nav.group_system',
        'nav.live_stream', 'nav.cache', 'nav.topology', 'nav.cloudflare',
        'nav.search', 'nav.search_title', 'nav.search_no_results', 'nav.open_menu', 'nav.close_menu', 'nav.search_placeholder',
        'security.time.days_ago_one', 'cloudflare.time_days_ago_one',
        'dashboard.status_card_title', 'dashboard.status_all_ok', 'dashboard.status_problems', 'dashboard.status_problems_one',
        'dashboard.status_unknown', 'dashboard.status_unknown_one', 'dashboard.status_details',
        'dashboard.status_adguard', 'dashboard.status_protection_off', 'dashboard.status_technitium',
        'dashboard.status_open_incidents', 'dashboard.status_open_incidents_one',
        'dashboard.status_new_devices', 'dashboard.status_new_devices_one',
        'dashboard.status_wazuh', 'dashboard.status_wazuh_down', 'dashboard.chart_summary', 'dashboard.not_checkable',
        'nav.main_menu', 'dashboard.status_adguard_down', 'dashboard.status_technitium_down', 'dashboard.status_no_urgent',
        'dashboard.status_ok_label', 'dashboard.status_all_good', 'dashboard.status_notice_label',
        'dashboard.status_open_medium_incidents', 'dashboard.status_open_medium_incidents_one',
        'dashboard.status_wazuh_devices', 'dashboard.status_wazuh_devices_one',
        'wazuh.device.port_sensitive', 'wazuh.device.ports_col_port', 'wazuh.device.ports_col_service', 'wazuh.device.ports_col_process',
    ];
    for (const key of required) {
        assert.ok(key in translations.en, `en missing ${key}`);
        assert.ok(key in translations.de, `de missing ${key}`);
    }
});

test('new keys are declared in the TranslationKeys union', () => {
    const source = readFileSync(new URL('../lib/translations.ts', import.meta.url), 'utf8');
    for (const key of ['nav.group_overview', 'nav.live_stream', 'dashboard.status_card_title', 'security.time.days_ago_one', 'wazuh.device.port_sensitive', 'nav.main_menu', 'dashboard.status_no_urgent']) {
        assert.ok(source.includes(`| '${key}'`), `union missing ${key}`);
    }
});
