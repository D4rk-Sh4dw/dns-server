import test from 'node:test';
import assert from 'node:assert/strict';

import { formatBytes } from '../lib/format-bytes.ts';

test('sizes are KB/MB/GB with a German comma, never raw bytes', () => {
    assert.equal(formatBytes(512), '0,5 KB');
    assert.equal(formatBytes(1024), '1 KB');
    assert.equal(formatBytes(339 * 1024 * 1024), '339 MB');
    assert.equal(formatBytes(141312), '138 KB');
    assert.equal(formatBytes(2.4 * 1024 ** 3), '2,4 GB');
    assert.equal(formatBytes(0), '0 KB');
    assert.equal(formatBytes(null), '—');
});
