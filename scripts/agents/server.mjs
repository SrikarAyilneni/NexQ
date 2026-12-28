import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { demo } from './demo.mjs';

const cli = fileURLToPath(new URL('./team.mjs', import.meta.url));
function query() {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [cli, 'status'], {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 55000,
    });
    let buf = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (chunk) => {
      buf += chunk;
      if (buf.length > 32000000) p.kill();
    });
    p.on('error', reject);
    p.on('close', (code) => {
      try {
        if (code !== 0) throw Error();
        resolve(JSON.parse(buf));
      } catch {
        reject(Error('Sync failed'));
      }
    });
  });
}
export function serve(
  sample = false,
  load = query,
  port = Number(process.env.NEXQ_PORT || 4177),
  interval = 30000,
) {
  const assets = new Map(
    [
      ['/', 'index.html', 'text/html'],
      ['/style.css', 'style.css', 'text/css'],
      ['/app.js', 'app.js', 'text/javascript'],
    ].map(([path, file, type]) => [
      path,
      [type, readFileSync(new URL('./dashboard/' + file, import.meta.url))],
    ]),
  );
  let data = sample ? demo() : null,
    error = false,
    busy = false;
  async function refresh() {
    if (sample || busy) return;
    busy = true;
    try {
      data = await load();
      error = false;
    } catch {
      error = true;
    } finally {
      busy = false;
    }
  }
  const server = createServer((req, res) => {
    function send(status, type, value) {
      res.writeHead(status, {
        'Content-Type': type + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'same-origin',
      });
      res.end(value);
    }
    const p = server.address().port;
    if (
      !['127.0.0.1:' + p, 'localhost:' + p].includes(req.headers.host) ||
      ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])
    )
      return send(403, 'text/plain', 'Forbidden');
    if (req.method !== 'GET') return send(405, 'text/plain', 'Read only');
    if (req.url === '/api/state')
      return send(200, 'application/json', JSON.stringify({ data, error, busy }));
    if (assets.has(req.url)) return send(200, ...assets.get(req.url));
    send(404, 'text/plain', 'Not found');
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(
      'NexQ ' + (sample ? 'demo' : 'dashboard') + ' http://127.0.0.1:' + server.address().port,
    );
    refresh();
    const timer = setInterval(refresh, interval);
    server.once('close', () => clearInterval(timer));
  });
  return server;
}
