import test from 'node:test';
import assert from 'node:assert/strict';

import {
    IDS_CATEGORIES,
    explainIdsSignature,
    parseIdsRuleFacts,
} from '../lib/ids-explain.ts';
import { translations } from '../lib/translations.ts';

const TOKEN_CATEGORIES = {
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
    'THREATVIEW.IO': 'reputation',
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

test('every mapping token maps to its category', () => {
    for (const [token, category] of Object.entries(TOKEN_CATEGORIES)) {
        for (const prefix of ['ET', 'ETPRO', 'GPL']) {
            const explanation = explainIdsSignature(`${prefix} ${token} something`);
            assert.equal(explanation.category, category, `${prefix} ${token}`);
            assert.equal(explanation.title, `security.ids_explain.${category}.title`);
            assert.equal(explanation.meaning, `security.ids_explain.${category}.meaning`);
            assert.equal(explanation.action, `security.ids_explain.${category}.action`);
        }
    }
});

test('the token match is case-insensitive', () => {
    assert.equal(explainIdsSignature('et scan Suspicious inbound').category, 'scan');
    assert.equal(explainIdsSignature('EtPro malware test').category, 'malware');
    assert.equal(explainIdsSignature('gpl sql test').category, 'web_attack');
});

test('the example signature from the page is a scan', () => {
    const explanation = explainIdsSignature('ET SCAN Suspicious inbound to MSSQL port 1433');
    assert.equal(explanation.category, 'scan');
});

test('hyphens, unknown tokens and garbage are unknown and never throw', () => {
    for (const input of [
        'ET SCAN-FOO test',
        'ET SOME_NEW_TOKEN test',
        'ET',
        'ET ',
        'ET  ',
        'random text',
        '',
        '   ',
        'SOMETHING SCAN test',
        null,
        undefined,
        42,
        {},
        [],
        true,
    ]) {
        assert.equal(explainIdsSignature(input).category, 'unknown', String(input));
    }
});

test('SURICATA decoder alerts are decoder', () => {
    assert.equal(
        explainIdsSignature('SURICATA IPv4 packet with invalid option').category,
        'decoder'
    );
    assert.equal(explainIdsSignature('SURICATA flow with invalid timestamp').category, 'decoder');
});

test('abuse.ch feeds are abuse_ch with every allowed prefix', () => {
    for (const input of [
        'SSLBL IP: C2 server',
        'ET SSLBL IP: C2 server',
        'Feodo Tracker C2',
        'ET Feodo Tracker C2',
        'URLhaus malicious URL',
        'ET URLhaus malicious URL',
        'ThreatFox C2',
        'ET ThreatFox C2',
        'abuse.ch: URLhaus malicious URL',
        'abuse.ch URLhaus malicious URL',
        'abuse.ch: SSLBL IP: C2 server',
        'abuse.ch Feodo Tracker C2',
    ]) {
        assert.equal(explainIdsSignature(input).category, 'abuse_ch', input);
    }
});

test('every category has title, meaning and action in en and de', () => {
    assert.deepEqual([...IDS_CATEGORIES].sort(), [
        'abuse_ch',
        'abused_service',
        'adware',
        'attack_response',
        'coinminer',
        'decoder',
        'dos',
        'dyn_dns',
        'exploit',
        'exploit_kit',
        'info',
        'malware',
        'phishing',
        'policy',
        'protocol',
        'reputation',
        'retired',
        'scan',
        'tor',
        'unknown',
        'web_attack',
        'web_client',
    ]);
    for (const category of IDS_CATEGORIES) {
        for (const part of ['title', 'meaning', 'action']) {
            const key = `security.ids_explain.${category}.${part}`;
            assert.equal(typeof translations.en[key], 'string', `en ${key}`);
            assert.equal(typeof translations.de[key], 'string', `de ${key}`);
            assert.ok(translations.en[key].length > 0, key);
            assert.ok(translations.de[key].length > 0, key);
            // "Phishing" is spelled the same in both languages; the rest differ.
            if (key !== 'security.ids_explain.phishing.title') {
                assert.notEqual(translations.en[key], translations.de[key], key);
            }
        }
    }
    // The reworded generic hint no longer calls every alert an intrusion.
    assert.ok(!/intrusion attempt/i.test(translations.en['security.incident_type.ids_hint']));
    assert.ok(!/Angriffsversuch/.test(translations.de['security.incident_type.ids_hint']));
});

test('facts: a full row is cleaned, dates and CVEs normalized', () => {
    const facts = parseIdsRuleFacts({
        sid: 2001234,
        classtype: 'attempted-dos',
        signature_severity: 'high',
        confidence: '5',
        malware_family: 'Emotet\nBanker',
        affected_product: 'Windows',
        attack_target: 'web_server',
        created_at: '2010_07_30',
        updated_at: '2024_01_05',
        cve: 'CVE_2009_3958',
        mitre_technique_id: 'T1190',
        mitre_technique_name: 'Exploit_Public_Facing_Application',
        reference: 'url,http://www.example.com/x\ncve,2009-3958\nurl,https://example.org/y',
    });
    assert.equal(facts.sid, '2001234');
    assert.equal(facts.classtype, 'attempted-dos');
    assert.equal(facts.severity, 'high');
    assert.equal(facts.confidence, '5');
    assert.equal(facts.malwareFamily, 'Emotet, Banker');
    assert.equal(facts.affectedProduct, 'Windows');
    assert.equal(facts.attackTarget, 'web server');
    assert.equal(facts.createdAt, '2010-07-30');
    assert.equal(facts.updatedAt, '2024-01-05');
    assert.deepEqual(facts.cves, ['CVE-2009-3958']);
    assert.deepEqual(facts.references, [
        { label: 'www.example.com', url: 'https://www.example.com/x' },
        { label: 'example.org', url: 'https://example.org/y' },
    ]);
    assert.deepEqual(facts.mitre, {
        id: 'T1190',
        name: 'Exploit Public Facing Application',
    });
});

test('facts: missing, null and mistyped input becomes empty facts', () => {
    const empty = {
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
    assert.deepEqual(parseIdsRuleFacts(null), empty);
    assert.deepEqual(parseIdsRuleFacts(undefined), empty);
    assert.deepEqual(parseIdsRuleFacts('row'), empty);
    assert.deepEqual(parseIdsRuleFacts({}), empty);
    assert.deepEqual(
        parseIdsRuleFacts({ sid: null, classtype: null, cve: 42, reference: true, mitre_technique_id: null }),
        empty
    );
    assert.equal(parseIdsRuleFacts({ sid: '200' }).sid, '200');
    assert.equal(parseIdsRuleFacts({ sid: '2x0' }).sid, '');
});

test('facts: ##none## classtype is empty, control chars and underscores are cleaned', () => {
    assert.equal(parseIdsRuleFacts({ classtype: '##none##' }).classtype, '');
    assert.equal(parseIdsRuleFacts({ classtype: 'attempted-recon' }).classtype, 'attempted-recon');
    assert.equal(parseIdsRuleFacts({ malware_family: 'foo\u0001bar_baz' }).malwareFamily, 'foobar baz');
    assert.equal(parseIdsRuleFacts({ created_at: '2010-07-30' }).createdAt, '2010-07-30');
    assert.equal(parseIdsRuleFacts({ created_at: 'garbage' }).createdAt, '');
    assert.equal(parseIdsRuleFacts({ created_at: '2010_13_40' }).createdAt, '');
});

test('facts: text is capped at 160 characters', () => {
    const facts = parseIdsRuleFacts({ malware_family: 'x'.repeat(300) });
    assert.ok(facts.malwareFamily.length <= 160);
});

test('facts: CVEs are validated, de-duplicated and capped', () => {
    const facts = parseIdsRuleFacts({
        cve: 'CVE-2020-1234\nCVE_2020_1234\nCVE-99-1\nCVE-2020-12\nCVE-2021-1234567\nnot-a-cve',
        reference: 'cve,CVE-2020-1234\ncve,2022-9999',
    });
    assert.deepEqual(facts.cves, ['CVE-2020-1234', 'CVE-2021-1234567', 'CVE-2022-9999']);

    const many = Array.from({ length: 15 }, (_, i) => `CVE-2020-${1000 + i}`).join('\n');
    assert.equal(parseIdsRuleFacts({ cve: many }).cves.length, 10);
});

test('facts: hostile references are rejected, http is upgraded, duplicates collapse', () => {
    const facts = parseIdsRuleFacts({
        reference: [
            'url,javascript:alert(1)',
            'url,data:text/html,<script>1</script>',
            'url,user@example.com/x',
            'url,192.168.1.1/x',
            'url,example.com:8080/x',
            'url,localhost/x',
            `url,${'a'.repeat(320)}.example.com/x`,
            'url,http://good.example.com/a',
            'url,https://good.example.com/a',
            'url,https://other.example.com/b',
        ].join('\n'),
    });
    assert.deepEqual(facts.references, [
        { label: 'good.example.com', url: 'https://good.example.com/a' },
        { label: 'other.example.com', url: 'https://other.example.com/b' },
    ]);
    // CVE references never appear as links.
    assert.equal(
        parseIdsRuleFacts({ reference: 'cve,2020-1234\nurl,https://ok.example.com/' }).references
            .length,
        1
    );
});

test('facts: at most five references, MITRE ids are validated', () => {
    const many = Array.from({ length: 7 }, (_, i) => `url,https://host${i}.example.com/`).join('\n');
    assert.equal(parseIdsRuleFacts({ reference: many }).references.length, 5);
    assert.deepEqual(
        parseIdsRuleFacts({ mitre_technique_id: 't1190.001', mitre_technique_name: 'Sub' }).mitre,
        { id: 'T1190.001', name: 'Sub' }
    );
    assert.equal(parseIdsRuleFacts({ mitre_technique_id: 'T123' }).mitre, null);
    assert.equal(parseIdsRuleFacts({ mitre_technique_id: 'T1190.01' }).mitre, null);
    assert.equal(parseIdsRuleFacts({ mitre_technique_name: 'Only name' }).mitre, null);
});
