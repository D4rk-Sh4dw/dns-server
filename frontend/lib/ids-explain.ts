// Plain-language helpers for IDS (Suricata) incidents.
//
// Pure and translation-key only: the texts live in lib/translations.ts, this
// module decides which key applies. Input is untrusted, so nothing here
// throws and every text field is cleaned before it leaves the module. It
// never claims that an attack happened or that a device is infected.

export const IDS_CATEGORIES = [
    'malware',
    'coinminer',
    'phishing',
    'exploit',
    'exploit_kit',
    'web_attack',
    'web_client',
    'attack_response',
    'scan',
    'reputation',
    'tor',
    'dos',
    'dyn_dns',
    'abused_service',
    'adware',
    'policy',
    'info',
    'protocol',
    'retired',
    'decoder',
    'abuse_ch',
    'unknown',
] as const;

export type IdsCategory = (typeof IDS_CATEGORIES)[number];

export interface IdsExplanation {
    category: IdsCategory;
    /** Key of the short category title. */
    title: string;
    /** Key of the "what this means" sentence. */
    meaning: string;
    /** Key of the one concrete next step. */
    action: string;
}

export interface IdsRuleFactReference {
    label: string;
    url: string;
}

export interface IdsRuleFacts {
    sid: string;
    classtype: string;
    severity: string;
    confidence: string;
    malwareFamily: string;
    affectedProduct: string;
    attackTarget: string;
    createdAt: string;
    updatedAt: string;
    cves: string[];
    references: IdsRuleFactReference[];
    mitre: { id: string; name: string } | null;
}

const TOKEN_CATEGORIES: Readonly<Record<string, IdsCategory>> = {
    MALWARE: 'malware',
    TROJAN: 'malware',
    CNC: 'malware',
    WORM: 'malware',
    MOBILE_MALWARE: 'malware',
    COINMINER: 'coinminer',
    PHISHING: 'phishing',
    EXPLOIT: 'exploit',
    SHELLCODE: 'exploit',
    NETBIOS: 'exploit',
    RPC: 'exploit',
    SCADA: 'exploit',
    ACTIVEX: 'exploit',
    EXPLOIT_KIT: 'exploit_kit',
    CURRENT_EVENTS: 'exploit_kit',
    WEB_SERVER: 'web_attack',
    WEB_SPECIFIC_APPS: 'web_attack',
    SQL: 'web_attack',
    WEB_CLIENT: 'web_client',
    ATTACK_RESPONSE: 'attack_response',
    SCAN: 'scan',
    CINS: 'reputation',
    DROP: 'reputation',
    COMPROMISED: 'reputation',
    DSHIELD: 'reputation',
    '3CORESEC': 'reputation',
    THREATVIEW: 'reputation',
    TOR: 'tor',
    DOS: 'dos',
    DYN_DNS: 'dyn_dns',
    TA_ABUSED_SERVICES: 'abused_service',
    REMOTE_ACCESS: 'abused_service',
    FILE_SHARING: 'abused_service',
    ADWARE_PUP: 'adware',
    POLICY: 'policy',
    P2P: 'policy',
    CHAT: 'policy',
    GAMES: 'policy',
    INAPPROPRIATE: 'policy',
    INFO: 'info',
    HUNTING: 'info',
    USER_AGENTS: 'info',
    JA3: 'info',
    DNS: 'protocol',
    FTP: 'protocol',
    ICMP: 'protocol',
    IMAP: 'protocol',
    MISC: 'protocol',
    POP3: 'protocol',
    SMTP: 'protocol',
    SNMP: 'protocol',
    TELNET: 'protocol',
    TFTP: 'protocol',
    VOIP: 'protocol',
    DELETED: 'retired',
    RETIRED: 'retired',
};

function explanationFor(category: IdsCategory): IdsExplanation {
    return {
        category,
        title: `security.ids_explain.${category}.title`,
        meaning: `security.ids_explain.${category}.meaning`,
        action: `security.ids_explain.${category}.action`,
    };
}

/** Explains a Suricata signature from its text alone. Never throws. */
export function explainIdsSignature(signature: unknown): IdsExplanation {
    try {
        if (typeof signature !== 'string') return explanationFor('unknown');
        const text = signature.trim();
        if (!text) return explanationFor('unknown');

        // Suricata's own decoder alerts: malformed or unexpected packets.
        if (/^suricata\s/i.test(text)) return explanationFor('decoder');

        // abuse.ch feed rules, optionally prefixed with "ET " or "abuse.ch".
        if (
            /^(?:ET\s+|abuse\.ch:\s*|abuse\.ch\s+)?(?:SSLBL|Feodo Tracker|URLhaus|ThreatFox)\b/i.test(
                text
            )
        ) {
            return explanationFor('abuse_ch');
        }

        // Vendor prefix + category token. A hyphenated "token" is no token:
        // the token must be followed by whitespace or the end of the text.
        const match = /^(?:ET|ETPRO|GPL)\s+([A-Z0-9_]+)(?:\.io)?(?:\s|$)/i.exec(text);
        if (!match) return explanationFor('unknown');
        const category = TOKEN_CATEGORIES[match[1].toUpperCase()];
        return explanationFor(category ?? 'unknown');
    } catch {
        return explanationFor('unknown');
    }
}

// ==================== rule facts from OPNsense ====================

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;
const MAX_TEXT_LENGTH = 160;
const CVE_PATTERN = /^CVE-\d{4}-\d{4,7}$/;
const MITRE_PATTERN = /^T\d{4}(?:\.\d{3})?$/;

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/** Every raw value of a field, split on newlines when it is a string. */
function valuesOf(value: unknown): string[] {
    if (typeof value === 'string') return value.split('\n');
    if (typeof value === 'number' && Number.isFinite(value)) return [String(value)];
    if (Array.isArray(value)) return value.flatMap(item => valuesOf(item));
    return [];
}

function cleanPart(raw: string): string {
    return raw.replace(CONTROL_CHARS, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

/** All values joined with ", ", capped at 160 characters. */
function cleanText(value: unknown): string {
    const joined = valuesOf(value)
        .map(cleanPart)
        .filter(Boolean)
        .join(', ');
    return joined.length > MAX_TEXT_LENGTH ? joined.slice(0, MAX_TEXT_LENGTH).trimEnd() : joined;
}

function cleanSingle(value: unknown): string {
    for (const part of valuesOf(value)) {
        const cleaned = cleanPart(part);
        if (cleaned) return cleaned;
    }
    return '';
}

function cleanSid(value: unknown): string {
    if (typeof value === 'number' && Number.isFinite(value)) return String(Math.trunc(value));
    if (typeof value === 'string') {
        const trimmed = value.trim().replace(CONTROL_CHARS, '');
        return /^\d+$/.test(trimmed) ? trimmed : '';
    }
    return '';
}

function cleanDate(value: unknown): string {
    for (const part of valuesOf(value)) {
        const match = /(\d{4})[_\-./](\d{2})[_\-./](\d{2})/.exec(part.replace(CONTROL_CHARS, ''));
        if (!match) continue;
        const month = Number(match[2]);
        const day = Number(match[3]);
        if (month < 1 || month > 12 || day < 1 || day > 31) return '';
        return `${match[1]}-${match[2]}-${match[3]}`;
    }
    return '';
}

function normalizeCve(raw: string): string | null {
    let candidate = raw.replace(CONTROL_CHARS, '').trim().toUpperCase().replace(/_/g, '-');
    if (/^\d{4}-\d{4,7}$/.test(candidate)) candidate = `CVE-${candidate}`;
    else if (/^CVE\d{4}-\d{4,7}$/.test(candidate)) candidate = candidate.replace(/^CVE(\d)/, 'CVE-$1');
    return CVE_PATTERN.test(candidate) ? candidate : null;
}

function sanitizeReferenceUrl(raw: string): { label: string; url: string } | null {
    const stripped = raw.replace(CONTROL_CHARS, '').trim();
    if (!stripped || /\s/.test(stripped)) return null;
    let hostAndRest = stripped;
    if (/^http:\/\//i.test(hostAndRest)) hostAndRest = hostAndRest.slice(7);
    else if (/^https:\/\//i.test(hostAndRest)) hostAndRest = hostAndRest.slice(8);
    // An explicit port (or an IPv6 literal) is not accepted.
    const hostPart = hostAndRest.split(/[/?#]/, 1)[0] ?? '';
    if (!hostPart || hostPart.includes(':')) return null;
    const url = `https://${hostAndRest}`;
    if (url.length > 300) return null;
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
        return null;
    }
    const hostname = parsed.hostname;
    if (
        !hostname.includes('.') ||
        !/^[a-z0-9.-]+$/i.test(hostname) ||
        /^\d+\.\d+\.\d+\.\d+$/.test(hostname) ||
        hostname.startsWith('.') ||
        hostname.startsWith('-') ||
        hostname.endsWith('.') ||
        hostname.endsWith('-')
    ) {
        return null;
    }
    return { label: hostname, url };
}

function emptyFacts(): IdsRuleFacts {
    return {
        sid: '',
        classtype: '',
        severity: '',
        confidence: '',
        malwareFamily: '',
        affectedProduct: '',
        attackTarget: '',
        createdAt: '',
        updatedAt: '',
        cves: [],
        references: [],
        mitre: null,
    };
}

/**
 * Cleans one raw `search_installed_rules` row into displayable facts.
 * Missing, null and mistyped fields become empty values; never throws.
 */
export function parseIdsRuleFacts(row: unknown): IdsRuleFacts {
    try {
        const data = asRecord(row);
        if (!data) return emptyFacts();

        const facts = emptyFacts();
        facts.sid = cleanSid(data.sid);
        const classtype = cleanText(data.classtype);
        facts.classtype = classtype === '##none##' ? '' : classtype;
        facts.severity = cleanText(data.signature_severity);
        facts.confidence = cleanText(data.confidence);
        facts.malwareFamily = cleanText(data.malware_family);
        facts.affectedProduct = cleanText(data.affected_product);
        facts.attackTarget = cleanText(data.attack_target);
        facts.createdAt = cleanDate(data.created_at);
        facts.updatedAt = cleanDate(data.updated_at);

        const addCve = (raw: string) => {
            const cve = normalizeCve(raw);
            if (cve && !facts.cves.includes(cve) && facts.cves.length < 10) facts.cves.push(cve);
        };
        for (const part of valuesOf(data.cve)) addCve(part);

        const seenUrls = new Set<string>();
        for (const entry of valuesOf(data.reference)) {
            const comma = entry.indexOf(',');
            if (comma < 0) continue;
            const kind = entry.slice(0, comma).replace(CONTROL_CHARS, '').trim().toLowerCase();
            const value = entry.slice(comma + 1).trim();
            if (kind === 'cve') {
                addCve(value);
            } else if (kind === 'url' && facts.references.length < 5) {
                const reference = sanitizeReferenceUrl(value);
                if (reference && !seenUrls.has(reference.url)) {
                    seenUrls.add(reference.url);
                    facts.references.push(reference);
                }
            }
        }

        const mitreId = cleanSingle(data.mitre_technique_id).toUpperCase();
        if (MITRE_PATTERN.test(mitreId)) {
            facts.mitre = { id: mitreId, name: cleanText(data.mitre_technique_name) };
        }
        return facts;
    } catch {
        return emptyFacts();
    }
}
