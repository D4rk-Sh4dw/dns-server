// Shared helpers for the Wazuh tests: a throwaway self-signed certificate and
// a local HTTPS server. Nothing here talks to a real Wazuh server.

import https from 'node:https';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export async function createCertificate() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-cert-'));
    const keyPath = path.join(dir, 'key.pem');
    const certPath = path.join(dir, 'cert.pem');

    execFileSync('openssl', [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        keyPath,
        '-out',
        certPath,
        '-days',
        '2',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=DNS:localhost',
    ]);

    const [key, cert] = await Promise.all([
        fs.readFile(keyPath, 'utf-8'),
        fs.readFile(certPath, 'utf-8'),
    ]);
    return { key, cert };
}

/** Starts an HTTPS server on 127.0.0.1. Returns its URL, calls and close(). */
export function startHttpsServer(handler, tls) {
    const calls = [];
    const server = https.createServer({ key: tls.key, cert: tls.cert }, (req, res) => {
        const chunks = [];
        req.on('data', chunk => chunks.push(Buffer.from(chunk)));
        req.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf-8');
            calls.push({ method: req.method, url: req.url, headers: req.headers, body });
            try {
                handler(req, res, body, calls);
            } catch {
                res.writeHead(500);
                res.end('{}');
            }
        });
    });

    return new Promise(resolve => {
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            const port = typeof address === 'object' && address ? address.port : 0;
            resolve({
                url: `https://localhost:${port}`,
                wrongHostUrl: `https://127.0.0.1:${port}`,
                calls,
                close: () => new Promise(done => server.close(done)),
            });
        });
    });
}

export function json(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(body);
}

export function text(res, status, payload, contentType = 'text/plain') {
    res.writeHead(status, { 'Content-Type': contentType });
    res.end(payload);
}

// ==================== a tiny OpenSearch query matcher ====================

/** Reads a dotted field; a flat key with dots wins over nested objects. */
export function fieldOf(document, field) {
    if (Object.prototype.hasOwnProperty.call(document, field)) return document[field];
    let current = document;
    for (const part of field.split('.')) {
        if (current === null || typeof current !== 'object' || Array.isArray(current)) {
            return undefined;
        }
        current = current[part];
    }
    return current;
}

function wildcardRegex(pattern) {
    const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escaped.replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
}

/**
 * Evaluates the query subset the dashboard builds (bool/term/terms/prefix/
 * wildcard/regexp/range). Relative date bounds ("now-7d") are not evaluated.
 */
export function matchesQuery(clause, document) {
    if (!clause || typeof clause !== 'object') return true;

    if (clause.term) {
        for (const [field, spec] of Object.entries(clause.term)) {
            const value = fieldOf(document, field);
            if (typeof spec === 'string') {
                if (String(value) !== spec) return false;
            } else if (spec && typeof spec === 'object') {
                const expected = String(spec.value);
                if (spec.case_insensitive) {
                    if (String(value ?? '').toLowerCase() !== expected.toLowerCase()) return false;
                } else if (String(value) !== expected) {
                    return false;
                }
            } else {
                return false;
            }
        }
        return true;
    }
    if (clause.terms) {
        for (const [field, values] of Object.entries(clause.terms)) {
            if (!values.map(String).includes(String(fieldOf(document, field)))) return false;
        }
        return true;
    }
    if (clause.prefix) {
        for (const [field, prefix] of Object.entries(clause.prefix)) {
            const value = fieldOf(document, field);
            if (typeof value !== 'string' || !value.startsWith(prefix)) return false;
        }
        return true;
    }
    if (clause.wildcard) {
        for (const [field, pattern] of Object.entries(clause.wildcard)) {
            const value = fieldOf(document, field);
            if (typeof value !== 'string' || !wildcardRegex(pattern).test(value)) return false;
        }
        return true;
    }
    if (clause.regexp) {
        for (const [field, pattern] of Object.entries(clause.regexp)) {
            const value = fieldOf(document, field);
            if (typeof value !== 'string' || !new RegExp(`^(?:${pattern})$`).test(value)) return false;
        }
        return true;
    }
    if (clause.range) {
        for (const [field, range] of Object.entries(clause.range)) {
            const value = Number(fieldOf(document, field));
            if (!Number.isFinite(value)) return false;
            if (typeof range.gte === 'number' && value < range.gte) return false;
            if (typeof range.lte === 'number' && value > range.lte) return false;
        }
        return true;
    }
    if (clause.match_none) return false;
    if (clause.match_all) return true;
    if (clause.bool) {
        for (const sub of clause.bool.filter ?? []) if (!matchesQuery(sub, document)) return false;
        for (const sub of clause.bool.must_not ?? []) if (matchesQuery(sub, document)) return false;
        const should = clause.bool.should ?? [];
        if (should.length > 0) {
            const minimum = clause.bool.minimum_should_match ?? 1;
            if (should.filter(sub => matchesQuery(sub, document)).length < minimum) return false;
        }
        return true;
    }
    return true;
}
