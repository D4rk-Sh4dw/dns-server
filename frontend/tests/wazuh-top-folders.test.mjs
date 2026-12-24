import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTopFoldersQuery, parseTopFolders, topFolderKey } from '../lib/wazuh-top-folders.ts';

test('topFolderKey uses four parts, docker volumes go to _data', () => {
    assert.equal(topFolderKey('/var/lib/docker/containers/abc/def'), '/var/lib/docker/containers');
    assert.equal(topFolderKey('/var/lib/docker/volumes/data/_data/file.txt'), '/var/lib/docker/volumes/data/_data');
    assert.equal(topFolderKey('/etc/ssh/sshd_config'), '/etc/ssh');
    assert.equal(topFolderKey('/file.txt'), '/');
    assert.equal(topFolderKey('relative/path'), null);
});

test('top folders query is a bounded sample of the last 24 hours', () => {
    const now = Date.parse('2026-01-10T12:00:00Z');
    const query = buildTopFoldersQuery(now);
    assert.equal(query.size, 5000);
    assert.equal(query.aggs, undefined);
    assert.ok(JSON.stringify(query).includes('"gte":'));
});

test('parseTopFolders groups, ranks and gives percent shares', () => {
    const doc = path => ({ _source: { file: { path } } });
    const result = parseTopFolders({
        hits: {
            total: { value: 4 },
            hits: [
                doc('/var/lib/docker/volumes/a/_data/x'),
                doc('/var/lib/docker/volumes/a/_data/y'),
                doc('/etc/ssh/sshd_config'),
                doc('/etc/nginx/nginx.conf'),
            ],
        },
    });
    assert.equal(result.sampled, 4);
    assert.equal(result.truncated, false);
    assert.equal(result.folders[0].folder, '/var/lib/docker/volumes/a/_data');
    assert.equal(result.folders[0].count, 2);
    assert.equal(result.folders[0].share, 50);
    assert.deepEqual(result.folders.slice(1).map(f => f.folder).sort(), ['/etc/nginx', '/etc/ssh']);
});
