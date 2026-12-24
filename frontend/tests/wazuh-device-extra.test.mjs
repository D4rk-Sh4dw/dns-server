import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildFileHistoryQuery,
    buildFilesQuery,
    buildProcessesQuery,
    combineInterfaces,
    fetchDeviceFileHistory,
    fetchDeviceFiles,
    filterDeviceExtensions,
    filterDeviceProcesses,
    maskCommandLine,
    parseExtensionsResponse,
    parseFilesResponse,
    parseFileHistoryResponse,
    parseHotfixesResponse,
    parseInterfacesResponse,
    parseNetworksResponse,
    parseProcessesResponse,
    paginate,
} from '../lib/wazuh-device-extra.ts';
import { translations } from '../lib/translations.ts';
import { fimFileRealSource, interfaceRealSource, networkRealSource, processRealSource } from './fixtures/wazuh-real-shapes.mjs';

const NOW = Date.parse('2026-01-10T12:00:00Z');

function hits(...sources) {
    return { _shards: { total: 1, failed: 0 }, timed_out: false, hits: { hits: sources.map(_source => ({ _source })) } };
}

test('maskCommandLine: --x=v, --x v, x=v and URL credentials', () => {
    assert.equal(maskCommandLine('--password=hunter2'), '--password=***');
    assert.equal(maskCommandLine('--password hunter2'), '--password ***');
    assert.equal(maskCommandLine('password=hunter2'), 'password=***');
    assert.equal(maskCommandLine('--api-key abc123'), '--api-key ***');
    assert.equal(maskCommandLine('apikey=abc123'), 'apikey=***');
    assert.equal(maskCommandLine('token xyz'), 'token xyz', 'bare word without = or -- is not a secret form');
    assert.equal(maskCommandLine('--token xyz'), '--token ***');
    assert.equal(maskCommandLine('https://user:hunter2@example.test/path'), 'https://user:***@example.test/path');
    assert.equal(maskCommandLine('curl -s https://user:hunter2@example.test --password hunter2'), 'curl -s https://user:***@example.test --password ***');
    assert.equal(maskCommandLine('--name value'), '--name value');
    assert.equal(maskCommandLine('monkey=banana'), 'monkey=banana', 'substring key must not mask');
    assert.equal(maskCommandLine(null), '');
    assert.equal(maskCommandLine(42), '');
});

// One test per masking example from the real-shape review.
test('maskCommandLine: PGPASSWORD= is masked', () => {
    assert.equal(maskCommandLine('PGPASSWORD=hunter2 psql'), 'PGPASSWORD=*** psql');
});
test('maskCommandLine: MYSQL_ROOT_PASSWORD= is masked', () => {
    assert.equal(maskCommandLine('MYSQL_ROOT_PASSWORD=hunter2'), 'MYSQL_ROOT_PASSWORD=***');
});
test('maskCommandLine: --requirepass x is masked', () => {
    assert.equal(maskCommandLine('--requirepass hunter2'), '--requirepass ***');
});
test('maskCommandLine: --authToken x is masked', () => {
    assert.equal(maskCommandLine('--authToken hunter2'), '--authToken ***');
});
test('maskCommandLine: -password x is masked', () => {
    assert.equal(maskCommandLine('-password hunter2'), '-password ***');
});
test('maskCommandLine: Authorization: Bearer x is masked', () => {
    assert.equal(maskCommandLine('Authorization: Bearer abc123'), 'Authorization: Bearer ***');
});
test('maskCommandLine: Bearer x is masked', () => {
    assert.equal(maskCommandLine('Bearer abc123'), 'Bearer ***');
});
test('maskCommandLine: Basic x is masked', () => {
    assert.equal(maskCommandLine('Basic dXNlcjpwYXNz'), 'Basic ***');
});
test('maskCommandLine: scheme://:pass@host is masked', () => {
    assert.equal(maskCommandLine('https://:hunter2@example.test/path'), 'https://:***@example.test/path');
});
test('maskCommandLine: scheme://user:pa:ss@host is masked', () => {
    assert.equal(maskCommandLine('https://user:pa:ss@example.test/path'), 'https://user:***@example.test/path');
});
test('maskCommandLine: quoted value with spaces is masked up to the closing quote', () => {
    assert.equal(maskCommandLine('--password "my secret"'), '--password ***');
});
test('maskCommandLine: quoted assignment value with spaces is masked', () => {
    assert.equal(maskCommandLine('PGPASSWORD="my secret"'), 'PGPASSWORD=***');
});
test('maskCommandLine: mysql -p<value> is masked', () => {
    assert.equal(maskCommandLine('mysql -psecret'), 'mysql -p***');
});
test('maskCommandLine: mysql -p <value> is masked', () => {
    assert.equal(maskCommandLine('mysql -p secret'), 'mysql -p ***');
});
test('maskCommandLine: mysqldump -p<value> is masked', () => {
    assert.equal(maskCommandLine('mysqldump -psecret'), 'mysqldump -p***');
});
test('maskCommandLine: mariadb -p <value> is masked', () => {
    assert.equal(maskCommandLine('mariadb -p secret'), 'mariadb -p ***');
});
test('maskCommandLine: sshpass -p <value> is masked', () => {
    assert.equal(maskCommandLine('sshpass -p secret'), 'sshpass -p ***');
});
test('maskCommandLine: redis-cli -a <value> is masked', () => {
    assert.equal(maskCommandLine('redis-cli -a hunter2'), 'redis-cli -a ***');
});
test('maskCommandLine: -p for other programs is left alone', () => {
    assert.equal(maskCommandLine('python -p 8080'), 'python -p 8080');
    assert.equal(maskCommandLine('ssh -p 2222 host'), 'ssh -p 2222 host');
});
test('maskCommandLine: --key-file=/x is left alone', () => {
    assert.equal(maskCommandLine('--key-file=/x'), '--key-file=/x');
});
test('maskCommandLine: --keyring with an absolute path is left alone', () => {
    assert.equal(maskCommandLine('--keyring /etc/keyring'), '--keyring /etc/keyring');
});
test('maskCommandLine: --pass-through with an absolute path is left alone', () => {
    assert.equal(maskCommandLine('--pass-through /bin/tool'), '--pass-through /bin/tool');
});

test('processes: masked on parse, missing/null fields become null', () => {
    const parsed = parseProcessesResponse(hits(
        { process: { name: 'app', pid: 42, parent: { pid: 1 }, command_line: '--password=hunter2 serve', start_time: '2026-01-10T10:00:00Z' } },
        { process: { name: 'daemon', pid: null, parent: {}, command_line: null } },
        { process: { name: null, pid: 1 } },
    ));
    assert.deepEqual(parsed.processes.map(p => p.name), ['app', 'daemon']);
    assert.equal(parsed.processes[0].commandLine, '--password=*** serve');
    assert.equal(parsed.processes[0].start, Date.parse('2026-01-10T10:00:00Z'));
    assert.equal(parsed.processes[1].pid, null);
    assert.equal(parsed.processes[1].parentPid, null);
    assert.equal(parsed.processes[1].commandLine, '');
});

test('processes filter paginates on the server side', () => {
    const processes = Array.from({ length: 30 }, (_, i) => ({ name: `app-${i}`, pid: i, parentPid: null, commandLine: '', start: null }));
    const page1 = filterDeviceProcesses(processes, 'app', 1);
    assert.equal(page1.items.length, 25);
    assert.equal(page1.total, 30);
    assert.equal(page1.pageCount, 2);
    assert.equal(filterDeviceProcesses(processes, 'app-2', 1).items.length, 11);
    assert.equal(paginate([], 5).page, 1);
});

test('interfaces: docker collapse, missing numbers are null, networks joined', () => {
    const parsed = parseInterfacesResponse(hits(
        { interface: { name: 'eth0', state: 'up', type: 'ethernet', mtu: 1500 }, host: { mac: 'aa:bb:cc:dd:ee:ff', network: { ingress: { bytes: 100, errors: 1, drops: 0 }, egress: { bytes: null, errors: null, drops: null } } } },
        { interface: { name: 'veth123' }, host: {} },
        { interface: { name: 'br-abc' }, host: {} },
        { interface: { name: 'lo' } },
    ));
    assert.equal(parsed.dockerCount, 2);
    assert.deepEqual(parsed.interfaces.map(i => i.name), ['eth0', 'lo']);
    assert.equal(parsed.interfaces[0].ingressBytes, 100);
    assert.equal(parsed.interfaces[0].egressBytes, null);
    assert.equal(parsed.interfaces[1].mtu, null);
    const combined = combineInterfaces(parsed, parseNetworksResponse(hits(
        { interface: { name: 'eth0' }, network: { ip: '192.168.1.50', netmask: '255.255.255.0', type: 'IPv4' } },
        { interface: { name: 'eth0' }, network: { ip: '192.168.1.51', netmask: '', type: '' } },
        { interface: { name: 'other' }, network: { ip: '10.0.0.1' } },
    )));
    assert.deepEqual(combined.interfaces[0].ips, ['192.168.1.50', '192.168.1.51']);
    assert.equal(combined.interfaces[0].netmask, '255.255.255.0');
    assert.equal(combined.interfaces[0].networkType, 'IPv4');
});

test('real shapes: host.mac array, network.ip/netmask arrays and type "0"', () => {
    const parsed = parseInterfacesResponse(hits(interfaceRealSource));
    assert.equal(parsed.interfaces[0].mac, 'aa:bb:cc:dd:ee:ff, aa:bb:cc:dd:ee:fe', 'all MACs are shown');
    const rows = parseNetworksResponse(hits(networkRealSource));
    assert.deepEqual(rows.map(row => row.ip), ['192.168.1.50', '192.168.1.51']);
    assert.deepEqual(rows.map(row => row.netmask), ['255.255.255.0', '255.255.255.0']);
    assert.equal(rows[0].type, '', 'network type "0" is shown as nothing');
    const combined = combineInterfaces(parsed, rows);
    assert.deepEqual(combined.interfaces[0].ips, ['192.168.1.50', '192.168.1.51']);
    assert.equal(combined.interfaces[0].networkType, '');
});

test('real shapes: file.permissions array and process.start ISO string', () => {
    const parsed = parseFilesResponse(hits(fimFileRealSource));
    assert.equal(parsed.files[0].permissions, '644, rw-r--r--');
    const processes = parseProcessesResponse(hits(processRealSource));
    assert.equal(processes.processes[0].commandLine, 'mysql -u root -p***');
    assert.equal(processes.processes[0].start, Date.parse('2026-01-10T10:00:00.000Z'));
    assert.equal(JSON.stringify(processes).includes('secret'), false, 'process.args is never sent');
    const query = buildProcessesQuery('001');
    assert.equal(JSON.stringify(query).includes('process.args'), false);
});

test('extensions: store flag, enabled and permissions with null handling', () => {
    const parsed = parseExtensionsResponse(hits(
        { browser: { name: 'Chrome', extension: { name: 'Ext A', version: '1.0', enabled: true, from_webstore: true, permissions: ['tabs'] } } },
        { browser: { name: 'Chrome', extension: { name: 'Ext B', enabled: false, from_webstore: false } } },
        { package: { name: 'Pkg', version: '2' } },
        { browser: { name: 'Firefox' } },
    ));
    assert.equal(parsed.extensions.length, 3);
    assert.equal(parsed.extensions.find(e => e.name === 'Ext B').fromWebstore, false);
    assert.equal(parsed.extensions.find(e => e.name === 'Pkg').enabled, null);
    assert.deepEqual(parsed.extensions.find(e => e.name === 'Ext A').permissions, ['tabs']);
    assert.equal(filterDeviceExtensions(parsed.extensions, 'ext b', 1).total, 1);
});

test('hotfixes: deduped, sorted, null skipped', () => {
    const parsed = parseHotfixesResponse(hits(
        { package: { hotfix: { name: 'KB2' } } },
        { package: { hotfix: { name: 'KB1' } } },
        { package: { hotfix: { name: 'KB1' } } },
        { package: { hotfix: { name: null } } },
    ));
    assert.deepEqual(parsed.hotfixes, ['KB1', 'KB2']);
});

test('files: prefix query, null size/mtime/hash handling', () => {
    const query = buildFilesQuery('001', '/etc/ssh/');
    assert.ok(JSON.stringify(query).includes('"prefix":{"file.path":"/etc/ssh/"}'));
    const parsed = parseFilesResponse(hits(
        { file: { path: '/etc/ssh/sshd_config', size: 123, owner: 'root', permissions: '644', mtime: '2026-01-09T00:00:00Z', hash: { sha256: 'abc' } } },
        { file: { path: '/etc/passwd', size: null, owner: null, permissions: 420, mtime: null, hash: {} } },
        { file: { path: null } },
    ));
    assert.equal(parsed.files.length, 2);
    assert.equal(parsed.files[0].permissions, '420');
    assert.equal(parsed.files[0].size, null);
    assert.equal(parsed.files[0].hashSha256, '');
});

test('file history: only present user/process, reason kept verbatim', async () => {
    const query = buildFileHistoryQuery('001', '/etc/passwd');
    const json = JSON.stringify(query);
    assert.ok(json.includes('wazuh-fim'));
    assert.ok(json.includes('"term":{"file.path":"/etc/passwd"}'));
    const parsed = parseFileHistoryResponse(hits(
        { '@timestamp': '2026-01-10T11:00:00Z', event: { action: 'modified', reason: 'permissions: 644 -> 777' }, user: { name: 'alice' }, process: { name: 'vim' } },
        { '@timestamp': '2026-01-10T10:00:00Z', event: { action: 'added' } },
    ));
    assert.equal(parsed.entries[0].reason, 'permissions: 644 -> 777');
    assert.equal(parsed.entries[0].userName, 'alice');
    assert.equal(parsed.entries[1].userName, null);
    assert.equal(parsed.entries[1].processName, null);
    await assert.rejects(() => fetchDeviceFileHistory(async () => ({}), '1', '/etc/passwd'), /invalid_id/);
    await assert.rejects(() => fetchDeviceFiles(async () => ({}), '001', '/bad\nprefix'), /invalid_path/);
});

test('new device translations: German unknown actor and tabs', () => {
    assert.equal(translations.de['wazuh.device.files_history_unknown_actor'], 'Wazuh hat nicht erfasst, wer das war');
    for (const key of ['wazuh.device.tab_processes', 'wazuh.device.tab_network', 'wazuh.device.tab_extensions', 'wazuh.device.tab_files', 'wazuh.device.tab_hotfixes', 'wazuh.device.network_docker']) {
        assert.ok(translations.en[key], key);
        assert.ok(translations.de[key], key);
    }
    assert.equal(translations.de['wazuh.device.network_docker'], '{0} Docker-Schnittstellen');
});
