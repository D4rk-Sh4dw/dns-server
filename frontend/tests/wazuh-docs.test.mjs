import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const docs = await fs.readFile(
    new URL('../../docs/wazuh.md', import.meta.url),
    'utf-8'
);

test('the setup docs start with the pinned Wazuh repository clone', () => {
    assert.ok(
        docs.includes(
            'git clone --branch v5.0.0 --depth 1 https://github.com/wazuh/wazuh-docker.git'
        )
    );
});

test('the indexer certificate gets the host IP as well', () => {
    assert.match(
        docs,
        /indexer:\s*\n\s*- name: wazuh\.indexer\s*\n\s*ip: "192\.168\.1\.30"/
    );
    assert.ok(docs.includes('weil sein Zertifikat sonst nur auf'));
    assert.ok(docs.includes('wazuh.indexer'));
});

test('the 443 override replaces the port list instead of adding to it', () => {
    assert.ok(docs.includes('ports: !override'));
    assert.ok(docs.includes('2.24.4'));
    assert.ok(docs.includes('docker compose version'));
});

test('Docker publishes past normal host firewall rules', () => {
    assert.ok(docs.includes('DOCKER-USER'));
    assert.ok(docs.includes('ufw'));
    assert.ok(docs.includes('firewalld'));
    assert.ok(docs.includes('vor** den normalen Host-Regeln'));
    assert.ok(docs.includes('reicht deshalb nicht'));
    assert.ok(docs.includes('OPNsense'));
});

test('the three levels and the indexer rights for exceptions are documented', () => {
    assert.ok(docs.includes('Falsche Meldungen in drei Stufen stoppen'));
    assert.ok(docs.includes('In Wazuh nicht mehr aufzeichnen'));
    assert.ok(docs.includes('Ordner gar nicht mehr überwachen'));
    assert.ok(docs.includes('content_manager/filter/create'));
    assert.ok(docs.includes('content_manager/filter/delete'));
    assert.ok(docs.includes('wazuh-threatintel-filters'));
});

test('storage docs use the date confirmation and a fixed cutoff', () => {
    assert.ok(docs.includes('2026.01.02'));
    assert.ok(docs.includes('epoch_millis'));
    assert.ok(docs.includes('festen Cutoff'));
    assert.ok(!docs.includes('„löschen“ eintippen'));
});

test('sources docs describe the pending toggle answer', () => {
    assert.ok(docs.includes('Übernommen, Wazuh lädt noch neu'));
    assert.ok(docs.includes('20 Sekunden'));
});

test('finding context docs describe the blocks, assessment and sequence noise', () => {
    assert.ok(docs.includes('## 18. Funddetails direkt an der Meldung'));
    assert.ok(docs.includes('/api/wazuh/findings/context'));
    assert.ok(docs.includes('Was genau passiert ist'));
    assert.ok(docs.includes('Einschätzung'));
    assert.ok(docs.includes('Docker einen Container startet oder beendet'));
    assert.ok(docs.includes('tcpdump'));
    assert.ok(docs.includes('Wie oft'));
    assert.ok(docs.includes('Was sonst zu der Zeit war'));
    assert.ok(docs.includes('höchstens 20 Nachschläge'));
    assert.ok(docs.includes('aus dem zugehörigen Systemeintrag'));
    assert.ok(docs.includes('Nicht verfügbar'));
});

test('only 1517 is needed for Wazuh 5 agents', () => {
    assert.ok(docs.includes('`1517/tcp` für die Geräte'));
    assert.ok(docs.includes('`1514/tcp` und `1515/tcp` nur, wenn noch Agenten der alten 4.x-Reihe'));
    assert.ok(docs.includes('Wazuh-5-Agenten brauchen ausschließlich `1517`'));
});
