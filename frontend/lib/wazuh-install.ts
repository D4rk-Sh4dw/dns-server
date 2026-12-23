// Install commands for a new Wazuh 5 agent.
//
// Pure: the caller passes platform, architecture, token, name and version and
// gets a fixed command block back. Every interpolated value is validated
// against a strict pattern first; nothing is escaped. A value that does not
// match is refused, because escaping shell text is where injection bugs live.

export type WazuhInstallPlatform = 'debian' | 'fedora' | 'windows' | 'macos';
export type WazuhInstallArch = 'amd64' | 'arm64' | 'x86_64' | 'aarch64';

export type WazuhInstallErrorCode =
    | 'invalid_platform'
    | 'invalid_arch'
    | 'invalid_version'
    | 'invalid_name'
    | 'invalid_token';

export interface WazuhInstallRequest {
    platform: WazuhInstallPlatform;
    arch?: WazuhInstallArch;
    token: string;
    name: string;
    version: string;
}

export interface WazuhInstallCommands {
    platform: WazuhInstallPlatform;
    arch: WazuhInstallArch | null;
    /** Fixed package URL; it is also part of the commands. */
    url: string;
    language: 'bash' | 'powershell';
    /** One entry per command line (Windows: one whole PowerShell block). */
    commands: string[];
    /** The commands joined with newlines, ready for the copy button. */
    block: string;
    /** macOS packages only exist for Apple silicon. */
    appleSiliconOnly: boolean;
}

export type WazuhInstallResult =
    | { commands: WazuhInstallCommands }
    | { error: WazuhInstallErrorCode };

const BASE_URL = 'https://packages.wazuh.com/production/5.x';

const VERSION_PATTERN = /^5\.\d+\.\d+$/;
const NAME_PATTERN = /^[A-Za-z0-9._-]{2,64}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,8192}$/;

const PLATFORMS: readonly WazuhInstallPlatform[] = [
    'debian',
    'fedora',
    'windows',
    'macos',
];

function isPlatform(value: unknown): value is WazuhInstallPlatform {
    return typeof value === 'string' && (PLATFORMS as readonly string[]).includes(value);
}

function defaultArch(platform: WazuhInstallPlatform): WazuhInstallArch {
    if (platform === 'debian') return 'amd64';
    if (platform === 'fedora') return 'x86_64';
    if (platform === 'macos') return 'arm64';
    return 'x86_64';
}

function debArch(platform: WazuhInstallPlatform, arch: WazuhInstallArch): boolean {
    if (platform !== 'debian') return true;
    return arch === 'amd64' || arch === 'arm64';
}

function rpmArch(platform: WazuhInstallPlatform, arch: WazuhInstallArch): boolean {
    if (platform !== 'fedora') return true;
    return arch === 'x86_64' || arch === 'aarch64';
}

/**
 * Builds the install command for exactly one platform. Returns an error code
 * for anything outside the fixed patterns: version, agent name and token are
 * never escaped, only accepted verbatim or refused.
 */
export function buildInstallCommands(request: WazuhInstallRequest): WazuhInstallResult {
    if (!isPlatform(request.platform)) return { error: 'invalid_platform' };

    const platform = request.platform;
    const arch = request.arch ?? defaultArch(platform);

    if (!debArch(platform, arch) || !rpmArch(platform, arch)) {
        return { error: 'invalid_arch' };
    }
    if (platform === 'macos' && arch !== 'arm64') return { error: 'invalid_arch' };

    const version = typeof request.version === 'string' ? request.version.trim() : '';
    if (!VERSION_PATTERN.test(version)) return { error: 'invalid_version' };

    const name = typeof request.name === 'string' ? request.name.trim() : '';
    if (!NAME_PATTERN.test(name)) return { error: 'invalid_name' };

    const token = typeof request.token === 'string' ? request.token.trim() : '';
    if (!TOKEN_PATTERN.test(token)) return { error: 'invalid_token' };

    if (platform === 'debian') {
        const file = `wazuh-agent_${version}_${arch}.deb`;
        const url = `${BASE_URL}/apt/pool/main/w/wazuh-agent/${file}`;
        const commands = [
            'tmp=$(mktemp -d)',
            'cd "$tmp"',
            `curl -fsSLO '${url}'`,
            `sudo WAZUH_ENROLLMENT_TOKEN='${token}' WAZUH_AGENT_NAME='${name}' dpkg -i '${file}'`,
            'sudo systemctl daemon-reload',
            'sudo systemctl enable wazuh-agent',
            'sudo systemctl start wazuh-agent',
        ];
        return result(platform, arch, url, 'bash', commands, false);
    }

    if (platform === 'fedora') {
        const file = `wazuh-agent-${version}.${arch}.rpm`;
        const url = `${BASE_URL}/yum/${file}`;
        const commands = [
            'tmp=$(mktemp -d)',
            'cd "$tmp"',
            `curl -fsSLO '${url}'`,
            'sudo rpm --import https://packages.wazuh.com/key/GPG-KEY-WAZUH',
            `sudo WAZUH_ENROLLMENT_TOKEN='${token}' WAZUH_AGENT_NAME='${name}' rpm -ivh '${file}'`,
            'sudo systemctl daemon-reload',
            'sudo systemctl enable wazuh-agent',
            'sudo systemctl start wazuh-agent',
        ];
        return result(platform, arch, url, 'bash', commands, false);
    }

    if (platform === 'macos') {
        const file = `wazuh-agent-${version}.arm64.pkg`;
        const url = `${BASE_URL}/macos/${file}`;
        const commands = [
            'tmp=$(mktemp -d)',
            `curl -fsSL '${url}' -o "$tmp/${file}"`,
            // The file carries the token: create it readable by root only.
            'umask 077',
            `printf '%s\\n' "WAZUH_ENROLLMENT_TOKEN='${token}'" "WAZUH_AGENT_NAME='${name}'" > /tmp/wazuh_envs`,
            `sudo installer -pkg "$tmp/${file}" -target /`,
            'rm -f /tmp/wazuh_envs',
            'sudo launchctl bootstrap system /Library/LaunchDaemons/com.wazuh.agent.plist',
            'sudo /Library/Ossec/bin/wazuh-control status',
        ];
        return result(platform, arch, url, 'bash', commands, true);
    }

    const msi = `wazuh-agent-${version}.msi`;
    const url = `${BASE_URL}/windows/${msi}`;
    // One block, pasted into an administrator PowerShell. The values contain
    // no quote, backtick or dollar sign (patterns above), so double quotes are
    // safe around them.
    const block = [
        '$tmp = Join-Path $env:TEMP ("wazuh-" + [guid]::NewGuid().ToString("N"))',
        'New-Item -ItemType Directory -Path $tmp -Force | Out-Null',
        `$msi = Join-Path $tmp '${msi}'`,
        `Invoke-WebRequest -Uri '${url}' -OutFile $msi`,
        `(Start-Process msiexec.exe -ArgumentList "/i \`"$msi\`" /q WAZUH_ENROLLMENT_TOKEN=\`"${token}\`" WAZUH_AGENT_NAME=\`"${name}\`"" -Wait -PassThru).ExitCode`,
        'Start-Service -Name WazuhSvc',
        'Get-Service -Name WazuhSvc',
    ].join('\n');

    return result(platform, arch, url, 'powershell', [block], false);
}

function result(
    platform: WazuhInstallPlatform,
    arch: WazuhInstallArch,
    url: string,
    language: 'bash' | 'powershell',
    commands: string[],
    appleSiliconOnly: boolean
): WazuhInstallResult {
    return {
        commands: {
            platform,
            arch,
            url,
            language,
            commands,
            block: commands.join('\n'),
            appleSiliconOnly,
        },
    };
}
