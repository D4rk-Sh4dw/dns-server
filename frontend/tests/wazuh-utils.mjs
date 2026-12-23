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
