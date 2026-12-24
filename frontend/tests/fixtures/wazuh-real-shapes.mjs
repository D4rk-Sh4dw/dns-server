// Real Wazuh 5.0 answers (verified, host names replaced). Every parser and
// client test for devices, health, sources and storage uses exactly these
// shapes: string numbers in _cat, flat dotted keys in allocation, uuid
// document ids with the human name in document.metadata.title, etc.

export const UUID_NGINX = '11111111-2222-4333-8444-555555555555';
export const UUID_DOCKER = '22222222-3333-4444-8555-666666666666';
export const UUID_WAZUH_CORE = '33333333-4444-4555-8666-777777777777';

export const catIndicesResponse = [
    { index: '.ds-wazuh-findings-v5-system-activity-000001', 'store.size': '305000000', 'docs.count': '250000' },
    { index: '.ds-wazuh-events-v5-system-activity-000001', 'store.size': '120000000', 'docs.count': '90000' },
    { index: 'restored-wazuh-alerts-4.x-2026.01.02', 'store.size': '45000000', 'docs.count': '12000' },
    { index: 'wazuh-states-fim-files-a', 'store.size': '8000000', 'docs.count': '3000' },
    { index: 'wazuh-threatintel-enrichments-a', 'store.size': '6000000', 'docs.count': '2000' },
];

export const dataStreamResponse = {
    data_streams: [
        { name: 'wazuh-findings-v5-access-management' },
        { name: 'wazuh-findings-v5-applications' },
        { name: 'wazuh-findings-v5-cloud-services' },
        { name: 'wazuh-findings-v5-network-activity' },
        { name: 'wazuh-findings-v5-other' },
        { name: 'wazuh-findings-v5-security' },
        { name: 'wazuh-findings-v5-system-activity' },
        { name: 'wazuh-findings-v5-unclassified' },
        { name: 'wazuh-events-v5-system-activity' },
    ],
};

export const allocationResponse = [
    {
        shards: '165',
        'disk.indices': '5190354361',
        'disk.used': '52064268288',
        'disk.avail': '18500292608',
        'disk.total': '70564560896',
        'disk.percent': '73',
        host: 'x',
        ip: '127.0.0.1',
        node: 'x',
    },
    {
        shards: '0',
        'disk.indices': null,
        'disk.used': null,
        'disk.avail': null,
        'disk.total': null,
        'disk.percent': null,
        host: 'x',
        ip: '127.0.0.1',
        node: 'UNASSIGNED',
    },
];

export const ctiConsumersResponse = {
    hits: {
        hits: [
            {
                _id: 'cti:catalog:consumer:ruleset',
                _source: {
                    name: 'ruleset',
                    status: 'ready',
                    local_offset: 1702,
                    remote_offset: 1702,
                    pending_sync_phases: [],
                    updated_at: '2026-01-02T23:11:39.055Z',
                },
            },
            {
                _id: 'cti:catalog:consumer:iocs',
                _source: {
                    name: 'iocs',
                    status: 'ready',
                    local_offset: 41,
                    remote_offset: 41,
                    pending_sync_phases: [],
                    updated_at: '2026-01-02T23:11:39.055Z',
                },
            },
            {
                _id: 'cti:catalog:consumer:vulnerabilities',
                _source: {
                    name: 'vulnerabilities',
                    status: 'ready',
                    local_offset: 9,
                    remote_offset: 9,
                    pending_sync_phases: [],
                    updated_at: '2026-01-02T23:11:39.055Z',
                },
            },
            {
                _id: 'cti:catalog:global',
                _source: { last_checked_at: '2026-01-02T23:11:39.055Z' },
            },
        ],
    },
};

export function integrationSource({ id, title, category, enabled, space = 'standard' }) {
    return {
        document: {
            id,
            category,
            enabled,
            mode: 'user-managed',
            rules: [],
            decoders: ['44444444-5555-4666-8777-888888888888'],
            kvdbs: [],
            metadata: {
                title,
                author: 'wazuh',
                date: '2024-01-01T00:00:00Z',
                description: '',
                documentation: '',
                modified: '2024-01-01T00:00:00Z',
                references: [],
                supports: [],
            },
        },
        hash: { sha256: 'abc123' },
        space: { name: space },
        offset: 2,
    };
}

export const integrationSearchResponse = {
    hits: {
        hits: [
            { _source: integrationSource({ id: UUID_NGINX, title: 'nginx', category: 'network-activity', enabled: false }) },
            { _source: integrationSource({ id: UUID_DOCKER, title: 'docker', category: 'network-activity', enabled: true }) },
            { _source: integrationSource({ id: UUID_WAZUH_CORE, title: 'wazuh-core', category: 'network-activity', enabled: true }) },
            // The same document id in another space must never be shown.
            { _source: integrationSource({ id: UUID_NGINX, title: 'nginx', category: 'network-activity', enabled: true, space: 'other' }) },
        ],
    },
};

// Findings hit as returned by a real Wazuh 5.0: backing index with a
// leading dot, sort values as milliseconds (numeric_type date), keyword
// fields, message as match_only_text, event.original in _source only,
// process.args as an array and process.command_line needing masking.
export const findingRealShape = {
    _id: 'abc123',
    _index: '.ds-wazuh-findings-v5-system-activity-000001',
    sort: [1768108688000, 'abc123'],
    _source: {
        '@timestamp': '2026-01-10T12:00:00.000Z',
        wazuh: {
            agent: { id: '001', name: 'server' },
            rule: { level: 'high', title: 'Failed login', id: '5710' },
            integration: { name: 'wazuh-sshd' },
        },
        event: {
            reason: 'Authentication failed',
            action: 'failed',
            original: 'Jan 10 Failed password for alice from 192.168.1.10',
        },
        message: 'Failed password for alice from 192.168.1.10',
        source: { ip: '192.168.1.10' },
        related: { ip: '192.168.1.10', user: ['alice'] },
        user: { name: 'alice' },
        process: {
            name: 'sshd',
            command_line: 'sshd -D -p22 --password=hunter2',
            args: ['sshd', '-D', '-p22', '--password=hunter2'],
        },
        file: { path: '/etc/passwd' },
    },
};

// Unknown level and missing title: the hit must stay visible.
export const findingUnknownLevelRealShape = {
    _id: 'unknown-1',
    _index: '.ds-wazuh-findings-v5-other-000002',
    sort: [1768108687000, 'unknown-1'],
    _source: {
        '@timestamp': '2026-01-10T11:59:59.000Z',
        wazuh: { agent: { id: '001', name: 'server' }, rule: { level: 'weird', id: '9999' } },
    },
};

// Interfaces / networks as returned for real: host.mac, network.ip,
// network.netmask and network.broadcast are arrays; type may be "0".
export const interfaceRealSource = {
    interface: { name: 'eth0', state: 'up', type: 'ethernet', mtu: 1500 },
    host: {
        mac: ['aa:bb:cc:dd:ee:ff', 'aa:bb:cc:dd:ee:fe'],
        network: { ingress: { bytes: 100, errors: 1, drops: 0 }, egress: { bytes: 200, errors: 0, drops: 0 } },
    },
};

export const networkRealSource = {
    interface: { name: 'eth0' },
    network: {
        ip: ['192.168.1.50', '192.168.1.51'],
        netmask: ['255.255.255.0', '255.255.255.0'],
        broadcast: ['192.168.1.255', '192.168.1.255'],
        type: '0',
    },
};

// State documents (wazuh-states-*) have NO `@timestamp`: they are the current
// state, one document per item, keyed by `wazuh.agent.id`. A range filter on
// them matches 0 documents, so state checks must not use one.
export function fimFileStateHit({ id, agentId = '001', path = '/etc/ssh/sshd_config' } = {}) {
    return {
        _index: 'wazuh-states-fim-files-a',
        _id: id ?? `fim-state-${agentId}-${path}`,
        _source: {
            wazuh: { agent: { id: agentId, name: 'x' } },
            file: { path, size: 123, owner: 'root', permissions: ['644', 'rw-r--r--'], mtime: '2026-01-09T00:00:00.000Z', hash: { sha256: 'abc123' } },
        },
    };
}

export function inventoryPackageStateHit({ id, agentId = '001', name = 'openssl', version = '3.0.13' } = {}) {
    return {
        _index: 'wazuh-states-inventory-packages-a',
        _id: id ?? `pkg-${agentId}-${name}`,
        _source: {
            wazuh: { agent: { id: agentId, name: 'x' } },
            package: { name, version, type: 'deb' },
        },
    };
}

export function scaStateHit({ id, agentId = '001', title = 'Check SSH protocol' } = {}) {
    return {
        _index: 'wazuh-states-sca-a',
        _id: id ?? `sca-${agentId}-${title}`,
        _source: {
            wazuh: { agent: { id: agentId, name: 'x' } },
            sca: { title, status: 'passed' },
        },
    };
}

export function inventoryProcessStateHit({ id, agentId = '001', name = 'dockerd', pid = 999 } = {}) {
    return {
        _index: 'wazuh-states-inventory-processes-a',
        _id: id ?? `proc-${agentId}-${name}`,
        _source: {
            wazuh: { agent: { id: agentId, name: 'x' } },
            process: { name, pid, command_line: name, args: [name], start: '2026-01-10T10:00:00.000Z' },
        },
    };
}

// FIM file: file.permissions is an array.
export const fimFileRealSource = {
    file: {
        path: '/etc/ssh/sshd_config',
        size: 123,
        owner: 'root',
        permissions: ['644', 'rw-r--r--'],
        mtime: '2026-01-09T00:00:00.000Z',
        hash: { sha256: 'abc123' },
    },
};

// Running process: process.args is an array, process.start an ISO string.
export const processRealSource = {
    process: {
        name: 'mysql',
        pid: 42,
        parent: { pid: 1 },
        command_line: 'mysql -u root -psecret',
        args: ['mysql', '-u', 'root', '-psecret'],
        start: '2026-01-10T10:00:00.000Z',
    },
};

export const clusterStatusResponse = { data: { running: 'yes' }, error: 0 };

export const clusterHealthcheckResponse = {
    data: {
        affected_items: [{ info: { name: 'manager', type: 'master', version: '5.0.0' } }],
        total_affected_items: 1,
        total_failed_items: 0,
        failed_items: [],
    },
    error: 0,
};

export const groupsResponse = {
    data: {
        affected_items: [{ name: 'default', count: 2, mergedSum: 'abc', configSum: 'def' }],
        total_affected_items: 1,
        total_failed_items: 0,
        failed_items: [],
    },
    error: 0,
};

export const agentsOutdatedResponse = {
    data: {
        affected_items: [
            {
                id: '001',
                name: 'x',
                version: 'v4.14.11',
                status: 'active',
                group: ['default'],
                os: { platform: 'freebsd', name: 'FreeBSD', major: '15' },
            },
        ],
        total_affected_items: 1,
        total_failed_items: 0,
        failed_items: [],
    },
    error: 0,
};

// Real wazuh-states-vulnerabilities document (verified against Wazuh 5.0):
// everything lives under vulnerability.* / scanner.* / score.*, never at the
// top level. Severity "-" with score 0 / version "-" means not rated.
export const vulnerabilityRealHit = {
    _index: '.ds-wazuh-states-vulnerabilities-000001',
    _id: 'vuln-0001',
    sort: [1767293675029, 'vuln-0001'],
    _source: {
        host: { os: { kernel: '7.0.0-1020-azure', name: 'Ubuntu', platform: 'ubuntu', type: 'linux' } },
        package: { name: 'linux-image-7.0.0-1017-azure', version: '7.0.0-1017.17', type: 'deb' },
        vulnerability: {
            id: 'CVE-2026-0001',
            severity: '-',
            under_evaluation: true,
            detected_at: '2026-01-02T00:14:35.029Z',
            published_at: '2026-01-01T13:18:00Z',
            scanner: { condition: 'All versions affected; no fixed version yet', source: 'nvd', vendor: 'Wazuh' },
            score: { base: 0, version: '-' },
        },
        wazuh: { agent: { id: '002', name: 'x' } },
    },
};

export function vulnerabilityFixedHit(overrides = {}) {
    const hit = JSON.parse(JSON.stringify(vulnerabilityRealHit));
    hit._id = overrides._id ?? 'vuln-fixed-1';
    hit._source.package.name = overrides.packageName ?? 'openssl';
    hit._source.package.version = overrides.packageVersion ?? '3.0.13';
    hit._source.vulnerability.id = overrides.cveId ?? 'CVE-2026-0002';
    hit._source.vulnerability.severity = overrides.severity ?? 'high';
    hit._source.vulnerability.under_evaluation = overrides.underEvaluation ?? false;
    hit._source.vulnerability.score = overrides.score ?? { base: 7.5, version: '3.0' };
    hit._source.vulnerability.scanner.condition = overrides.condition ?? 'Fixed in 3.0.14-1';
    hit._source.wazuh.agent.id = overrides.agentId ?? '002';
    hit._source.wazuh.agent.name = overrides.agentName ?? 'x';
    hit._source.host.os.kernel = overrides.hostKernel ?? '7.0.0-1020-azure';
    return hit;
}

// Docker integration events (verified): event.action is started/stopped for
// lifecycle events; health-check events have no action at all.
export function dockerEventHit({ id, agentId = '001', name, action, minutesAgo = 30 }) {
    return {
        _index: 'wazuh-events-v5-2026.01.02-000001',
        _id: id,
        sort: [Date.parse('2026-01-02T12:00:00.000Z') - minutesAgo * 60_000, id],
        _source: {
            '@timestamp': new Date(Date.parse('2026-01-02T12:00:00.000Z') - minutesAgo * 60_000).toISOString(),
            wazuh: { agent: { id: agentId, name: 'x' }, integration: { name: 'docker' } },
            ...(action ? { event: { action } } : { event: { category: 'health' } }),
            ...(name ? { container: { name } } : {}),
        },
    };
}

// One `df -P` run writes one event per mount (up to ~60 with overlay lines).
export function dfHit({ id, agentId = '001', minutesAgo = 10, line }) {
    return {
        _index: 'wazuh-events-v5-2026.01.02-000001',
        _id: id,
        _source: {
            '@timestamp': new Date(Date.parse('2026-01-02T12:00:00.000Z') - minutesAgo * 60_000).toISOString(),
            wazuh: { agent: { id: agentId, name: 'x' }, integration: { name: 'wazuh-command-monitoring' } },
            event: { original: line },
        },
    };
}

// Promiscuous finding without a process, plus the SYSCALL event with the
// same event.sequence that carries dockerd.
export const promiscuousFindingHit = {
    _index: '.ds-wazuh-findings-v5-system-activity-000001',
    _id: 'promiscuous-1',
    sort: [1768108688000, 'promiscuous-1'],
    _source: {
        '@timestamp': '2026-01-10T12:00:00.000Z',
        wazuh: { agent: { id: '001', name: 'server' }, rule: { level: 'medium', title: 'Promiscuous mode enabled', id: '53001' } },
        event: { action: 'network-interface-modified', reason: 'promiscuous mode enabled', sequence: 'seq-42' },
        interface: { name: 'veth1234abcd' },
    },
};

export const promiscuousSequenceHit = {
    _index: 'wazuh-events-v5-2026.01.10-000001',
    _id: 'syscall-42',
    _source: {
        '@timestamp': '2026-01-10T12:00:00.000Z',
        wazuh: { agent: { id: '001', name: 'server' } },
        event: { sequence: 'seq-42' },
        process: { name: 'dockerd', executable: '/usr/bin/dockerd', pid: 999, parent: { pid: 1 }, command_line: 'dockerd' },
    },
};

export const agentsResponse = {
    data: {
        affected_items: [
            {
                id: '001',
                name: 'x',
                ip: '10.0.0.2',
                status: 'active',
                group: ['default', 'servers'],
                version: 'v5.0.0',
                lastKeepAlive: '2026-01-02T23:11:39.055Z',
                os: { platform: 'linux', name: 'Ubuntu', version: '24.04' },
            },
        ],
        total_affected_items: 1,
        total_failed_items: 0,
        failed_items: [],
    },
    error: 0,
};
