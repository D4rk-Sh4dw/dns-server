import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildIntegrationUpdate,
    filterIntegrations,
    isLockedIntegrationTitle,
    isProtectedIntegrationTitle,
    parseIntegrations,
    parseSourceToggleInput,
    sortIntegrations,
    WAZUH_SUGGESTED_SOURCES,
} from '../lib/wazuh-sources.ts';
import {
    integrationSearchResponse,
    integrationSource,
    UUID_DOCKER,
    UUID_NGINX,
} from './fixtures/wazuh-real-shapes.mjs';

test('integrations are parsed from space.standard documents, named by title', () => {
    const parsed = parseIntegrations(integrationSearchResponse);
    assert.deepEqual(parsed, [
        { id: UUID_NGINX, title: 'nginx', category: 'network-activity', enabled: false },
        { id: UUID_DOCKER, title: 'docker', category: 'network-activity', enabled: true },
        {
            id: '33333333-4444-4555-8666-777777777777',
            title: 'wazuh-core',
            category: 'network-activity',
            enabled: true,
        },
    ]);
    assert.deepEqual(parseIntegrations(null), []);
    assert.deepEqual(parseIntegrations({ hits: {} }), []);
});

test('suggested sources come first by title, then the rest by title', () => {
    const sorted = sortIntegrations([
        { id: 'zzz-id', title: 'zzz', category: '', enabled: false },
        { id: UUID_DOCKER, title: 'docker', category: '', enabled: false },
        { id: 'aaa-id', title: 'aaa', category: '', enabled: false },
    ]);
    assert.deepEqual(sorted.map(row => row.title), ['docker', 'aaa', 'zzz']);
    assert.equal(WAZUH_SUGGESTED_SOURCES[0], 'docker');
    assert.deepEqual(
        filterIntegrations(
            [
                { id: UUID_NGINX, title: 'nginx', category: 'network-activity', enabled: false },
                { id: UUID_DOCKER, title: 'docker', category: 'container', enabled: false },
            ],
            'ngi'
        ).map(row => row.title),
        ['nginx']
    );
});

test('wazuh- and normalized- titles are locked, not uuids', () => {
    assert.equal(isLockedIntegrationTitle('wazuh-core'), true);
    assert.equal(isLockedIntegrationTitle('normalized-network'), true);
    assert.equal(isLockedIntegrationTitle('nginx'), false);
    assert.equal(isLockedIntegrationTitle(UUID_NGINX), false);
});

test('protected basics need an explicit warning when switched off', () => {
    assert.equal(isProtectedIntegrationTitle('linux'), true);
    assert.equal(isProtectedIntegrationTitle('system-auth'), true);
    assert.equal(isProtectedIntegrationTitle('windows'), true);
    assert.equal(isProtectedIntegrationTitle('windows-11'), true);
    assert.equal(isProtectedIntegrationTitle('macos'), true);
    assert.equal(isProtectedIntegrationTitle('auditd'), true);
    assert.equal(isProtectedIntegrationTitle('cloud-detection'), true);
    assert.equal(isProtectedIntegrationTitle('nginx'), false);
});

test('toggle input accepts uuids; the lock is decided server-side by title', () => {
    assert.deepEqual(parseSourceToggleInput({ id: UUID_NGINX, enabled: true }), {
        id: UUID_NGINX,
        enabled: true,
        confirmProtected: false,
    });
    assert.deepEqual(
        parseSourceToggleInput({ id: UUID_NGINX, enabled: false, confirmProtected: true }),
        { id: UUID_NGINX, enabled: false, confirmProtected: true }
    );
    assert.equal(parseSourceToggleInput({ id: UUID_NGINX, enabled: 'yes' }), null);
    assert.equal(parseSourceToggleInput({ id: 'bad/id', enabled: true }), null);
    assert.equal(parseSourceToggleInput(null), null);
});

test('the PUT body sends exactly metadata, category, enabled, rules, decoders, kvdbs', () => {
    const stored = integrationSource({
        id: UUID_NGINX,
        title: 'nginx',
        category: 'network-activity',
        enabled: true,
    });
    // Unknown fields, id and mode must never be sent.
    stored.document.mode = 'user-managed';
    stored.document.unknown_field = 'drop-me';
    stored.document.extra = { nested: true };
    const update = buildIntegrationUpdate(stored, false);
    assert.deepEqual(update, {
        resource: {
            metadata: {
                title: 'nginx',
                author: 'wazuh',
                description: '',
                documentation: '',
                modified: '2024-01-01T00:00:00Z',
                references: [],
                supports: [],
            },
            category: 'network-activity',
            enabled: false,
            rules: [],
            decoders: ['44444444-5555-4666-8777-888888888888'],
            kvdbs: [],
        },
    });
    assert.deepEqual(Object.keys(update.resource).sort(), [
        'category',
        'decoders',
        'enabled',
        'kvdbs',
        'metadata',
        'rules',
    ]);
    assert.equal('id' in update.resource, false);
    assert.equal('mode' in update.resource, false);
    assert.equal('unknown_field' in update.resource, false);
    assert.equal(buildIntegrationUpdate(null, true), null);
    assert.equal(buildIntegrationUpdate({ category: 'web' }, true), null);
});
