// Curated host lists and domain helpers for the security monitor.
//
// Pure data + matching only, no I/O and no imports, so `node --test` can load
// it through type stripping. The lists are deliberately short: they cover the
// well-known DoH / VPN / Tor / relay hosts, not every resolver in existence.

export type BypassCategory = 'doh' | 'vpn' | 'tor' | 'relay';

interface BypassMatch {
    category: BypassCategory;
    host: string;
}

const DOH_HOSTS = [
    'dns.google',
    'dns.google.com',
    'cloudflare-dns.com',
    'one.one.one.one',
    'dns.quad9.net',
    'dns9.quad9.net',
    'dns10.quad9.net',
    'dns11.quad9.net',
    'doh.opendns.com',
    'dns.nextdns.io',
    'doh.cleanbrowsing.org',
    'dns.adguard-dns.com',
    'dns.adguard.com',
    'dns.controld.com',
    'freedns.controld.com',
    'dns.mullvad.net',
    'doh.mullvad.net',
    'doh.dns.sb',
    'dns.alidns.com',
    'doh.pub',
    'doh.360.cn',
    'dns0.eu',
    'doh.libredns.gr',
    'dns.digitale-gesellschaft.ch',
    'dnsforge.de',
];

const VPN_HOSTS = [
    'nordvpn.com',
    'expressvpn.com',
    'protonvpn.com',
    'protonvpn.ch',
    'mullvad.net',
    'surfshark.com',
    'cyberghostvpn.com',
    'privateinternetaccess.com',
    'windscribe.com',
    'tunnelbear.com',
    'hide.me',
    'ipvanish.com',
    'hola.org',
    'psiphon.ca',
    'cloudflareclient.com',
];

const TOR_HOSTS = ['torproject.org'];

const RELAY_HOSTS = ['mask.icloud.com', 'mask-h2.icloud.com', 'mask-api.icloud.com'];

// A host may appear in several lists (dns.mullvad.net is DoH, mullvad.net is a
// VPN). A single map keeps the lookup O(labels) while the suffix walk below
// automatically prefers the most specific entry.
const BYPASS_HOSTS = new Map<string, BypassCategory>();
for (const host of DOH_HOSTS) BYPASS_HOSTS.set(host, 'doh');
for (const host of VPN_HOSTS) BYPASS_HOSTS.set(host, 'vpn');
for (const host of TOR_HOSTS) BYPASS_HOSTS.set(host, 'tor');
for (const host of RELAY_HOSTS) BYPASS_HOSTS.set(host, 'relay');

// Two-label public suffixes that need one more label for the registrable
// domain. This is a pragmatic subset, not the full Public Suffix List.
const MULTI_LABEL_SUFFIXES = new Set([
    'co.uk',
    'org.uk',
    'gov.uk',
    'ac.uk',
    'com.au',
    'net.au',
    'org.au',
    'co.nz',
    'co.jp',
    'ne.jp',
    'or.jp',
    'com.br',
    'com.cn',
    'com.tr',
    'co.in',
    'co.kr',
    'co.za',
    'com.mx',
    'com.ar',
    'com.pl',
    'com.tw',
    'com.hk',
    'com.sg',
    'co.at',
    'or.at',
]);

// Local, test and reverse-DNS names have no useful registrable domain.
const LOCAL_SUFFIXES = [
    'arpa',
    'local',
    'lan',
    'home',
    'internal',
    'localdomain',
    'fritz.box',
    'localhost',
    'test',
    'invalid',
];

function normalizeHost(domain: string): string {
    return domain.trim().toLowerCase().replace(/\.$/, '');
}

function isIpv4(value: string): boolean {
    const parts = value.split('.');
    if (parts.length !== 4) return false;
    return parts.every(part => {
        if (!/^\d{1,3}$/.test(part)) return false;
        const octet = Number(part);
        return octet >= 0 && octet <= 255;
    });
}

/**
 * Matches an exact host or any subdomain of the curated bypass lists.
 * Returns the longest matching list entry so a DoH endpoint below a VPN
 * domain (dns.mullvad.net) is classified as DoH, not as VPN.
 */
export function classifyBypassHost(domain: string): BypassMatch | null {
    const host = normalizeHost(domain);
    if (!host) return null;

    const labels = host.split('.');
    for (let index = 0; index < labels.length; index++) {
        if (labels[index] === '') return null;
        const candidate = labels.slice(index).join('.');
        const category = BYPASS_HOSTS.get(candidate);
        if (category) return { category, host: candidate };
    }
    return null;
}

/**
 * Returns the registrable domain (eTLD+1) or null when the name has none.
 * IP addresses, single-label names, empty labels and local/reverse names are
 * deliberately rejected: they cannot be compared across devices.
 */
export function registrableDomain(domain: string): string | null {
    const host = normalizeHost(domain);
    if (!host) return null;
    if (host.includes(':')) return null; // IPv6 (brackets are not expected)
    if (isIpv4(host)) return null;

    const labels = host.split('.');
    if (labels.length < 2) return null;
    if (labels.some(label => label === '')) return null;

    for (const suffix of LOCAL_SUFFIXES) {
        if (host === suffix || host.endsWith(`.${suffix}`)) return null;
    }

    const lastTwo = labels.slice(-2).join('.');
    if (MULTI_LABEL_SUFFIXES.has(lastTwo)) {
        if (labels.length < 3) return null;
        return labels.slice(-3).join('.');
    }
    return lastTwo;
}
