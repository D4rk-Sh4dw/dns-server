export interface PredefinedList {
    name: string;
    url: string;
    description: string;
    /**
     * Optional grouping. `threat` marks lists that the security monitor treats
     * as malware/phishing sources. The field is UI-neutral: it is never used to
     * enable a list automatically.
     */
    category?: 'threat';
}

export const PREDEFINED_BLOCKLISTS: PredefinedList[] = [
    {
        name: "AdGuard DNS Filter",
        url: "https://adguardteam.github.io/HostlistsRegistry/assets/filter_1.txt",
        description: "AdGuard's official filter that blocks ads, tracking, and phishing."
    },
    {
        name: "AdAway Default Blocklist",
        url: "https://adguardteam.github.io/HostlistsRegistry/assets/filter_2.txt",
        description: "Mobile-focused blocklist from the AdAway project."
    },
    {
        name: "Steven Black's Unified Hosts",
        url: "https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts",
        description: "Consolidated hosts from multiple well-curated sources."
    },
    {
        name: "OISD Basic",
        url: "https://abp.oisd.nl/basic/",
        description: "A very well maintained, high quality blocklist (Basic version)."
    },
    {
        name: "Peter Lowe's List",
        url: "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=hosts&showintro=0&mimetype=plaintext",
        description: "Classic list focusing on adservers and trackers."
    },
    {
        name: "Malicious URL Blocklist (URLHaus)",
        url: "https://adguardteam.github.io/HostlistsRegistry/assets/filter_11.txt",
        description: "Malware and malicious download URLs from the URLHaus project.",
        category: 'threat'
    },
    {
        name: "Phishing URL Blocklist (PhishTank and OpenPhish)",
        url: "https://adguardteam.github.io/HostlistsRegistry/assets/filter_30.txt",
        description: "Phishing domains from PhishTank and OpenPhish.",
        category: 'threat'
    },
    {
        name: "HaGeZi's Threat Intelligence Feeds",
        url: "https://adguardteam.github.io/HostlistsRegistry/assets/filter_44.txt",
        description: "Aggregated threat intelligence feeds maintained by HaGeZi.",
        category: 'threat'
    }
];

/**
 * Filter list URLs the security monitor considers threat intelligence. The
 * monitor maps AdGuard filter ids to these URLs; an installation that does not
 * have one of these lists enabled simply never reports a threat-list hit.
 */
export const THREAT_LIST_URLS: ReadonlySet<string> = new Set(
    PREDEFINED_BLOCKLISTS.filter(list => list.category === 'threat').map(list => list.url)
);

export const PREDEFINED_WHITELISTS = [
    {
        name: "Official AdGuard Whitelist",
        url: "https://adguardteam.github.io/HostlistsRegistry/assets/filter_22.txt",
        description: "Commonly false-positive domains that should be unblocked."
    },
    {
        name: "Anudeep's Whitelist",
        url: "https://raw.githubusercontent.com/anudeepND/whitelist/master/domains/whitelist.txt",
        description: "Comprehensive whitelist to prevent breakage of common services."
    }
];
