/**
 * Pure sidebar navigation data (no icons / JSX) so tests can verify that
 * every page route appears exactly once.
 */

export interface SidebarNavItem {
    href: string;
    labelKey: string;
}

export interface SidebarNavGroup {
    id: string;
    labelKey: string;
    items: SidebarNavItem[];
}

export const SIDEBAR_NAV_GROUPS: SidebarNavGroup[] = [
    {
        id: 'overview',
        labelKey: 'nav.group_overview',
        items: [{ href: '/', labelKey: 'nav.overview' }],
    },
    {
        id: 'security',
        labelKey: 'nav.group_security',
        items: [
            { href: '/security', labelKey: 'nav.security' },
            { href: '/devices', labelKey: 'nav.devices' },
            { href: '/wazuh', labelKey: 'nav.wazuh' },
            { href: '/wazuh/search', labelKey: 'nav.wazuh_search' },
            { href: '/patchmon', labelKey: 'nav.patchmon' },
            { href: '/exposure', labelKey: 'nav.exposure' },
            { href: '/sensors', labelKey: 'nav.sensors' },
        ],
    },
    {
        id: 'dns',
        labelKey: 'nav.group_dns',
        items: [
            { href: '/logs', labelKey: 'nav.query_log' },
            { href: '/stream', labelKey: 'nav.live_stream' },
            { href: '/filtering', labelKey: 'nav.filtering' },
            { href: '/services', labelKey: 'nav.service_blocking' },
            { href: '/clients', labelKey: 'nav.client_management' },
            { href: '/forwarding', labelKey: 'nav.forwarding' },
            { href: '/zones', labelKey: 'nav.zones_records' },
            { href: '/cloudflare', labelKey: 'nav.cloudflare' },
        ],
    },
    {
        id: 'network',
        labelKey: 'nav.group_network',
        items: [
            { href: '/dhcp', labelKey: 'nav.dhcp' },
            { href: '/topology', labelKey: 'nav.topology' },
            { href: '/cache', labelKey: 'nav.cache' },
            { href: '/diagnose', labelKey: 'nav.diagnose' },
        ],
    },
    {
        id: 'system',
        labelKey: 'nav.group_system',
        items: [
            { href: '/advanced', labelKey: 'nav.advanced' },
            { href: '/settings', labelKey: 'nav.settings' },
        ],
    },
];

/** All page routes in the sidebar, in display order. */
export const SIDEBAR_ROUTES: string[] = SIDEBAR_NAV_GROUPS.flatMap(group =>
    group.items.map(item => item.href)
);

/** Exact match, or a sub-page under `href` (segment boundary, not a string prefix). */
export function isNavActive(pathname: string, href: string): boolean {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Like `isNavActive`, but only for the longest matching entry: on
 * `/wazuh/search` only "Funde suchen" is active, not "Geräteschutz".
 */
export function isNavActiveExclusive(pathname: string, href: string): boolean {
    if (!isNavActive(pathname, href)) return false;
    return !SIDEBAR_ROUTES.some(
        other => other !== href && other.length > href.length && isNavActive(pathname, other)
    );
}
