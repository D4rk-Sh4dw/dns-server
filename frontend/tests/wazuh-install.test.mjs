import test from 'node:test';
import assert from 'node:assert/strict';

import { buildInstallCommands } from '../lib/wazuh-install.ts';

const VERSION = '5.0.0';
const NAME = 'wohnzimmer-pc';
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWx'; // 24 base64url characters

function build(overrides = {}) {
    return buildInstallCommands({
        platform: 'debian',
        arch: 'amd64',
        token: TOKEN,
        name: NAME,
        version: VERSION,
        ...overrides,
    });
}

function ok(overrides = {}) {
    const result = build(overrides);
    assert.ok(!('error' in result), `unexpected error: ${result.error}`);
    return result.commands;
}

test('the exact package URLs are built', () => {
    assert.equal(
        ok({ platform: 'debian', arch: 'amd64' }).url,
        'https://packages.wazuh.com/production/5.x/apt/pool/main/w/wazuh-agent/wazuh-agent_5.0.0_amd64.deb'
    );
    assert.equal(
        ok({ platform: 'debian', arch: 'arm64' }).url,
        'https://packages.wazuh.com/production/5.x/apt/pool/main/w/wazuh-agent/wazuh-agent_5.0.0_arm64.deb'
    );
    assert.equal(
        ok({ platform: 'fedora', arch: 'x86_64' }).url,
        'https://packages.wazuh.com/production/5.x/yum/wazuh-agent-5.0.0.x86_64.rpm'
    );
    assert.equal(
        ok({ platform: 'fedora', arch: 'aarch64' }).url,
        'https://packages.wazuh.com/production/5.x/yum/wazuh-agent-5.0.0.aarch64.rpm'
    );
    assert.equal(
        ok({ platform: 'windows' }).url,
        'https://packages.wazuh.com/production/5.x/windows/wazuh-agent-5.0.0.msi'
    );
    assert.equal(
        ok({ platform: 'macos', arch: 'arm64' }).url,
        'https://packages.wazuh.com/production/5.x/macos/wazuh-agent-5.0.0.arm64.pkg'
    );
});

test('the commands download to a temp directory, enroll and start the service', () => {
    const deb = ok();
    assert.equal(deb.language, 'bash');
    assert.equal(deb.commands[0], 'tmp=$(mktemp -d)');
    assert.ok(deb.block.includes(deb.url));
    assert.ok(deb.block.includes(`WAZUH_ENROLLMENT_TOKEN='${TOKEN}'`));
    assert.ok(deb.block.includes(`WAZUH_AGENT_NAME='${NAME}'`));
    assert.ok(deb.block.includes('dpkg -i'));
    assert.ok(deb.block.includes('systemctl enable wazuh-agent'));
    assert.ok(deb.block.includes('systemctl start wazuh-agent'));

    const rpm = ok({ platform: 'fedora', arch: 'x86_64' });
    assert.ok(rpm.block.includes('rpm --import https://packages.wazuh.com/key/GPG-KEY-WAZUH'));
    assert.ok(rpm.block.includes('rpm -ivh'));

    const mac = ok({ platform: 'macos', arch: 'arm64' });
    assert.equal(mac.appleSiliconOnly, true);
    assert.ok(mac.block.includes('/tmp/wazuh_envs'));
    assert.ok(mac.block.includes('umask 077'));
    assert.ok(
        mac.block.indexOf('umask 077') < mac.block.indexOf('/tmp/wazuh_envs')
    );
    assert.ok(mac.block.includes('launchctl bootstrap'));

    const win = ok({ platform: 'windows' });
    assert.equal(win.language, 'powershell');
    assert.equal(win.commands.length, 1);
    assert.ok(win.block.includes('Start-Process msiexec.exe'));
    assert.ok(win.block.includes('Start-Service -Name WazuhSvc'));
    assert.ok(win.block.includes('Invoke-WebRequest'));
});

test('macOS is Apple silicon only', () => {
    assert.deepEqual(build({ platform: 'macos', arch: 'x86_64' }), {
        error: 'invalid_arch',
    });
});

test('the architecture must match the package format', () => {
    assert.deepEqual(build({ platform: 'debian', arch: 'x86_64' }), {
        error: 'invalid_arch',
    });
    assert.deepEqual(build({ platform: 'fedora', arch: 'amd64' }), {
        error: 'invalid_arch',
    });
});

test('only Wazuh 5.x versions are accepted', () => {
    for (const version of [
        '5.0',
        '5',
        '4.9.0',
        '6.0.0',
        'v5.0.0',
        '5.0.0-rc1',
        '5.0.0; rm -rf /',
        '5.0.0\nrm -rf /',
        '',
    ]) {
        assert.deepEqual(build({ version }), { error: 'invalid_version' }, version);
    }
    assert.equal(ok({ version: '5.12.3' }).block.includes('5.12.3'), true);
});

test('injection attempts in the agent name are rejected, never escaped', () => {
    for (const name of [
        "pc'; rm -rf / #",
        'pc$(id)',
        'pc`id`',
        'pc" & del C:\\',
        'pc name',
        'a',
        'a'.repeat(65),
        'pc\nrm -rf /',
    ]) {
        assert.deepEqual(build({ name }), { error: 'invalid_name' }, name);
    }
});

test('injection attempts in the token are rejected, never escaped', () => {
    for (const token of [
        "AbCdEfGhIjKlMnOpQrStUv'; rm -rf /",
        'AbCdEfGhIjKlMnOpQrStUv"',
        'AbCdEfGhIjKlMnOpQrStUv$HOME',
        'short',
        'a'.repeat(8193),
        'AbCd EfGh IjKl MnOp QrSt',
        'AbCdEfGhIjKlMnOpQrStUv\nrm',
    ]) {
        assert.deepEqual(build({ token }), { error: 'invalid_token' }, token);
    }
});

test('an unknown platform is rejected', () => {
    assert.deepEqual(build({ platform: 'solaris' }), { error: 'invalid_platform' });
});
