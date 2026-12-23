import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';

import {
    createDnsProbe,
    createLimiter,
    createPortScanScheduler,
    fetchCrtSh,
    resolveCertificateAddress,
    tcpProbe,
} from '../lib/exposure-probe.ts';
import { fetchPortForwardRules, OpnsenseApiError } from '../lib/opnsense.ts';
import { opnsenseErrorCode } from '../lib/exposure-outside.ts';

function listen(server) {
    return new Promise(resolve => {
        server.listen(0, '127.0.0.1', () => {
            resolve(server.address().port);
        });
    });
}

async function withHttpServer(handler, fn) {
    const server = http.createServer(handler);
    const port = await listen(server);
    try {
        await fn(port);
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
}

test('the TCP probe opens a connection and sends zero bytes', async () => {
    let received = null;
    const server = net.createServer(socket => {
        let bytes = 0;
        socket.on('data', chunk => {
            bytes += chunk.length;
        });
        socket.on('close', () => {
            received = bytes;
        });
    });
    const port = await listen(server);

    try {
        assert.equal(await tcpProbe('127.0.0.1', port), 'open');
        // The server closes after the client destroyed the socket.
        for (let index = 0; index < 50 && received === null; index++) {
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        assert.equal(received, 0);
    } finally {
        await new Promise(resolve => server.close(resolve));
    }
});

test('a closed port is reported as closed, not as unknown', async () => {
    const server = net.createServer();
    const port = await listen(server);
    await new Promise(resolve => server.close(resolve));

    assert.equal(await tcpProbe('127.0.0.1', port), 'closed');
});

test('the scheduler never runs more than four probes for one device', async () => {
    let active = 0;
    let max = 0;
    const probe = async () => {
        active++;
        max = Math.max(max, active);
        await new Promise(resolve => setTimeout(resolve, 5));
        active--;
        return 'unknown';
    };

    const scheduler = createPortScanScheduler({ overall: 16, perDevice: 4, probe });
    const ports = Array.from({ length: 20 }, (_, index) => index + 1);
    await scheduler.scanDevice('device-a', '192.168.1.20', ports);

    assert.equal(max, 4);
});

test('the scheduler never runs more than sixteen probes overall', async () => {
    let active = 0;
    let max = 0;
    const probe = async () => {
        active++;
        max = Math.max(max, active);
        await new Promise(resolve => setTimeout(resolve, 5));
        active--;
        return 'unknown';
    };

    const scheduler = createPortScanScheduler({ overall: 16, perDevice: 4, probe });
    const ports = Array.from({ length: 10 }, (_, index) => index + 1);
    await Promise.all(
        Array.from({ length: 5 }, (_, index) =>
            scheduler.scanDevice(`device-${index}`, `192.168.1.${20 + index}`, ports)
        )
    );

    assert.equal(max, 16);
});

test('the limiter keeps the configured maximum', async () => {
    let active = 0;
    let max = 0;
    const limit = createLimiter(3);
    await Promise.all(
        Array.from({ length: 10 }, () =>
            limit(async () => {
                active++;
                max = Math.max(max, active);
                await new Promise(resolve => setTimeout(resolve, 5));
                active--;
            })
        )
    );
    assert.equal(max, 3);
});

test('loopback and link-local are refused after DNS resolution', async () => {
    await assert.rejects(
        () => resolveCertificateAddress('localhost', async () => [{ address: '127.0.0.1' }]),
        /address_refused/
    );
    await assert.rejects(
        () => resolveCertificateAddress('metadata.example', async () => [{ address: '169.254.169.254' }]),
        /address_refused/
    );
    assert.equal(
        await resolveCertificateAddress('nas.example', async () => [{ address: '192.168.1.20' }]),
        '192.168.1.20'
    );
});

test('only a definite ENOTFOUND counts as NXDOMAIN', async () => {
    const notFound = createDnsProbe({
        resolver: {
            async resolve4() {
                const error = new Error('not found');
                error.code = 'ENOTFOUND';
                throw error;
            },
        },
    });
    assert.equal(await notFound.probe('gone.example.net'), 'nxdomain');

    for (const code of ['ENODATA', 'SERVFAIL', 'ETIMEOUT']) {
        const other = createDnsProbe({
            resolver: {
                async resolve4() {
                    const error = new Error(code);
                    error.code = code;
                    throw error;
                },
            },
        });
        assert.equal(await other.probe('broken.example.net'), 'unknown', code);
    }

    const controlDown = createDnsProbe({
        resolver: {
            async resolve4() {
                throw new Error('down');
            },
        },
    });
    assert.equal(await controlDown.control(), false);
});

test('crt.sh HTML answers and redirects are errors', async () => {
    await withHttpServer(
        (request, response) => {
            response.writeHead(200, { 'Content-Type': 'text/html' });
            response.end('<html>not json</html>');
        },
        async port => {
            await assert.rejects(
                () => fetchCrtSh('example.com', { baseUrl: `http://127.0.0.1:${port}` }),
                /invalid_response/
            );
        }
    );

    await withHttpServer(
        (request, response) => {
            response.writeHead(302, { Location: 'http://other.example/' });
            response.end();
        },
        async port => {
            await assert.rejects(
                () => fetchCrtSh('example.com', { baseUrl: `http://127.0.0.1:${port}` }),
                /redirect/
            );
        }
    );
});

const OPN_CONFIG = (port) => ({
    url: `http://127.0.0.1:${port}`,
    key: 'key',
    secret: 'secret',
    backend: 'kea',
});

test('a 404 from OPNsense becomes not_supported', async () => {
    await withHttpServer(
        (request, response) => {
            response.writeHead(404, { 'Content-Type': 'application/json' });
            response.end('{"error":"not found"}');
        },
        async port => {
            await assert.rejects(
                () => fetchPortForwardRules(OPN_CONFIG(port)),
                error => {
                    assert.ok(error instanceof OpnsenseApiError);
                    assert.equal(error.status, 404);
                    return true;
                }
            );
            assert.equal(opnsenseErrorCode(404), 'not_supported');
        }
    );
});

test('a partial OPNsense answer is rejected', async () => {
    await withHttpServer(
        (request, response) => {
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify({ rows: [{ uuid: 'one' }], total: 1000 }));
        },
        async port => {
            await assert.rejects(
                () => fetchPortForwardRules(OPN_CONFIG(port)),
                /partial/
            );
        }
    );
});

test('an oversized crt.sh stream is aborted at the cap', async () => {
    await withHttpServer(
        (request, response) => {
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.write('[{"serial_number":"1"');
            response.write(',"issuer_name":"O=Example"');
            response.write(',"padding":"' + 'x'.repeat(200) + '"}]');
            response.end();
        },
        async port => {
            await assert.rejects(
                () =>
                    fetchCrtSh('example.com', {
                        baseUrl: `http://127.0.0.1:${port}`,
                        maxBytes: 20,
                    }),
                /too_large/
            );
        }
    );
});
