import test from 'node:test';
import assert from 'node:assert/strict';

import {
    WAZUH_CONF_MARKER,
    buildAgentConf,
    buildWazuhFeaturesView,
    defaultWazuhFeatureSettings,
    detectOwner,
    hashAgentConf,
    isEmptyAgentConf,
    normalizeAgentConf,
    parseAgentConf,
    parseWazuhFeatureSettings,
} from '../lib/wazuh-features.ts';
import { writeWazuhFeatures } from '../lib/wazuh-feature-service.ts';
import { translations } from '../lib/translations.ts';

const ALL_OFF = {
    fileIntegrity: false,
    watchDownloads: false,
    rootkit: false,
    configCheck: false,
    inventory: false,
    docker: false,
};

test('the defaults are all on except Docker', () => {
    assert.deepEqual(defaultWazuhFeatureSettings(), {
        fileIntegrity: true,
        watchDownloads: true,
        rootkit: true,
        configCheck: true,
        inventory: true,
        docker: false,
    });
});

test('the generated document has the marker and three OS blocks', () => {
    const xml = buildAgentConf(defaultWazuhFeatureSettings());

    assert.ok(xml.startsWith(WAZUH_CONF_MARKER));
    assert.equal((xml.match(/<agent_config os="Linux">/g) ?? []).length, 1);
    assert.equal((xml.match(/<agent_config os="Windows">/g) ?? []).length, 1);
    assert.equal((xml.match(/<agent_config os="Darwin">/g) ?? []).length, 1);

    for (const path of ['/home/*/Downloads', 'C:\\Users\\*\\Downloads', '/Users/*/Downloads']) {
        assert.ok(xml.includes(path), `missing ${path}`);
    }

    assert.ok(xml.includes('<directories realtime="yes">'));

    // Docker is Linux only, and off by default.
    assert.equal((xml.match(/docker-listener/g) ?? []).length, 1);
    assert.match(xml, /<wodle name="docker-listener">\s*<disabled>yes<\/disabled>/);
});

test('the switches map to disabled/enabled values', () => {
    const xml = buildAgentConf(ALL_OFF);

    assert.match(xml, /<syscheck>\s*<disabled>yes<\/disabled>/);
    assert.match(xml, /<rootcheck>\s*<disabled>yes<\/disabled>/);
    assert.match(xml, /<sca>\s*<enabled>no<\/enabled>/);
    assert.match(xml, /<wodle name="syscollector">\s*<disabled>yes<\/disabled>/);
    assert.match(xml, /<wodle name="docker-listener">\s*<disabled>yes<\/disabled>/);
    assert.ok(!xml.includes('Downloads'));
});

test('Docker on writes the Linux block as enabled', () => {
    const xml = buildAgentConf({ ...defaultWazuhFeatureSettings(), docker: true });
    assert.match(xml, /<wodle name="docker-listener">\s*<disabled>no<\/disabled>/);
});

test('parsing our own document restores every switch', () => {
    for (const settings of [
        defaultWazuhFeatureSettings(),
        ALL_OFF,
        { ...ALL_OFF, fileIntegrity: true, configCheck: true, docker: true },
    ]) {
        assert.deepEqual(parseAgentConf(buildAgentConf(settings)), settings);
    }
});

test('only comments and empty agent_config blocks count as empty', () => {
    assert.equal(isEmptyAgentConf(''), true);
    assert.equal(isEmptyAgentConf('<!-- only a comment -->'), true);
    assert.equal(isEmptyAgentConf('<agent_config>\n\n</agent_config>'), true);
    assert.equal(isEmptyAgentConf('<agent_config os="Linux"></agent_config>'), true);
    assert.equal(isEmptyAgentConf('<?xml version="1.0"?><agent_config/>'), true);

    assert.equal(isEmptyAgentConf('<agent_config><localfile/></agent_config>'), false);
    assert.equal(isEmptyAgentConf('<something/>'), false);
});

test('the owner is managed only for the exact last written document', () => {
    const xml = buildAgentConf(defaultWazuhFeatureSettings());
    const hash = hashAgentConf(xml);

    assert.equal(detectOwner(xml, hash), 'managed');
    // Whitespace and comments do not change the hash.
    assert.equal(detectOwner(`<!-- x -->\n${xml}`, hash), 'managed');
    // A hand edit does.
    assert.equal(detectOwner(xml.replace('/home/*/Downloads', '/home/*'), hash), 'foreign');
    assert.equal(detectOwner(xml, null), 'foreign');
    assert.equal(detectOwner('<agent_config>\n\n</agent_config>', null), 'empty');
    assert.equal(
        detectOwner('<!--\n  Shared agent configuration\n-->\n<agent_config>\n\n</agent_config>', null),
        'empty'
    );
});

test('normalization drops comments, the XML declaration and tag whitespace', () => {
    assert.equal(
        normalizeAgentConf('<?xml version="1.0"?>\n<!-- c --><a>\n  <b>x</b>\n</a> '),
        '<a><b>x</b></a>'
    );
});

test('an empty file returns the defaults with saved: false', () => {
    const view = buildWazuhFeaturesView('<!-- just the template -->\n<agent_config>\n</agent_config>', null);
    assert.equal(view.owner, 'empty');
    assert.equal(view.saved, false);
    assert.deepEqual(view.settings, defaultWazuhFeatureSettings());
    assert.equal(
        translations.de['wazuh.features.never_written'],
        'Noch nicht gespeichert.'
    );

    const managed = buildAgentConf(ALL_OFF);
    const managedView = buildWazuhFeaturesView(managed, hashAgentConf(managed));
    assert.equal(managedView.owner, 'managed');
    assert.equal(managedView.saved, true);
    assert.deepEqual(managedView.settings, ALL_OFF);

    const foreign = '<agent_config><localfile><location>/var/log/x</location></localfile></agent_config>';
    const foreignView = buildWazuhFeaturesView(foreign, null);
    assert.equal(foreignView.owner, 'foreign');
    assert.equal(foreignView.saved, true);
});

test('feature settings from the API must be booleans', () => {
    assert.deepEqual(parseWazuhFeatureSettings({}), defaultWazuhFeatureSettings());
    assert.deepEqual(parseWazuhFeatureSettings({ docker: true }), {
        ...defaultWazuhFeatureSettings(),
        docker: true,
    });
    for (const value of [
        { fileIntegrity: 'yes' },
        { fileIntegrity: 1 },
        { rootkit: null },
        [],
        'settings',
        null,
    ]) {
        assert.equal(parseWazuhFeatureSettings(value), null);
    }
});

function deps(reads, { hash = null } = {}) {
    const writes = [];
    const hashes = [];
    let index = 0;
    return {
        writes,
        hashes,
        deps: {
            read: async () => {
                const value = reads[Math.min(index, reads.length - 1)];
                index += 1;
                return value;
            },
            write: async xml => {
                writes.push(xml);
            },
            loadHash: async () => hash,
            saveHash: async value => {
                hashes.push(value);
            },
        },
    };
}

test('an empty or managed file is replaced and the new hash is stored', async () => {
    const managed = buildAgentConf(defaultWazuhFeatureSettings());
    const first = deps([managed], { hash: hashAgentConf(managed) });
    const result = await writeWazuhFeatures(ALL_OFF, first.deps);

    assert.equal(result.ok, true);
    assert.equal(first.writes.length, 1);
    assert.equal(first.writes[0], result.xml);
    assert.deepEqual(first.hashes, [result.hash]);

    const empty = deps(['', '']);
    const written = await writeWazuhFeatures(defaultWazuhFeatureSettings(), empty.deps);
    assert.equal(written.ok, true);
    assert.equal(empty.writes.length, 1);
});

test('a foreign file is never overwritten', async () => {
    const foreign = '<agent_config><localfile><location>/var/log/x</location></localfile></agent_config>';
    const run = deps([foreign]);
    const result = await writeWazuhFeatures(defaultWazuhFeatureSettings(), run.deps);

    assert.deepEqual(result, { ok: false, error: 'foreign_config' });
    assert.equal(run.writes.length, 0);
    assert.equal(run.hashes.length, 0);
});

test('a change between the read and the write is refused', async () => {
    const managed = buildAgentConf(defaultWazuhFeatureSettings());
    const edited = managed.replace('<disabled>no</disabled>', '<disabled>yes</disabled>');

    const run = deps([managed, edited], { hash: hashAgentConf(managed) });
    const result = await writeWazuhFeatures(ALL_OFF, run.deps);

    assert.deepEqual(result, { ok: false, error: 'foreign_config' });
    assert.equal(run.writes.length, 0);
});

test('a foreign file that appears between the reads is refused', async () => {
    const empty = '<agent_config>\n</agent_config>';
    const foreign = '<agent_config><rootcheck><disabled>no</disabled></rootcheck></agent_config>';

    const run = deps([empty, foreign]);
    const result = await writeWazuhFeatures(ALL_OFF, run.deps);

    assert.deepEqual(result, { ok: false, error: 'foreign_config' });
    assert.equal(run.writes.length, 0);
});
