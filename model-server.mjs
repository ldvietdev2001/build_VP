import { isIP } from 'node:net';
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { resolve, sep, extname } from 'node:path';
import worker from './model.zero1.id.vn/_worker.js/index.js';
import { openAccounts } from './local-db.mjs';
import { openFiles } from './local-files.mjs';

// Bài nộp (ảnh robot + file dự án) và file Excel nhập học sinh: Worker tự giới hạn theo từng đường dẫn, đây chỉ là trần chung.
const MAX_BODY = 30 * 1024 * 1024;

// extraEnv: biến môi trường thêm cho worker (test).
export function startModelServer(root, port, types, render = false, extraEnv = {}) {
  const base = resolve(root);
  let db = null;
  const files = openFiles();
  const assets = {
    async fetch(request) {
      const url = new URL(request.url);
      let file = resolve(base, '.' + url.pathname);
      if (file !== base && !file.startsWith(base + sep)) return new Response(null, { status: 404 });
      try {
        let info = await stat(file);
        if (info.isDirectory()) {
          if (!url.pathname.endsWith('/')) return Response.redirect(new URL(url.pathname + '/' + url.search, url), 301);
          file = resolve(file, 'index.html');
          info = await stat(file);
        } else if (!extname(file)) {
          return new Response(null, { status: 404 });
        }
        const headers = { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache',
          'Content-Length': String(info.size), 'X-Content-Type-Options': 'nosniff' };
        return new Response(request.method === 'HEAD' ? null : Readable.toWeb(createReadStream(file)), { headers });
      } catch { return new Response('Không tìm thấy', { status: 404 }); }
    }
  };
  // Local content can be regenerated while this server is running. Pages deploys assets and its manifest together.
  const hasLocalHomework = slug => /^rob[\w-]+$/.test(slug) && existsSync(resolve(base, 'btvn', slug, 'index.html'));
  const server = createServer(async (req, res) => {
    try {
      // A local HTTPS tunnel forwards the original Host and terminates TLS on this machine.
      const peer = req.socket.remoteAddress;
      const loopback = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1';
      const protocol = loopback && req.headers['x-forwarded-proto'] === 'https' ? 'https:' : 'http:';
      const url = new URL(req.url, protocol + '//' + req.headers.host);
      const requestHeaders = new Headers();
      for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') requestHeaders.set(key, value);
      const forwardedIp = requestHeaders.get('CF-Connecting-IP') || '';
      const fromTunnel = protocol === 'https:' && isIP(forwardedIp) !== 0;
      const clientIp = fromTunnel ? forwardedIp : (peer || '');
      requestHeaders.set('CF-Connecting-IP', clientIp.replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i, '$1'));
      if (!fromTunnel) {
        for (const name of ['CF-IPCity', 'CF-IPCountry', 'CF-Region', 'CF-IPLatitude', 'CF-IPLongitude', 'X-IP-ASN', 'X-IP-City', 'X-IP-Region', 'X-IP-Lat', 'X-IP-Lon']) requestHeaders.delete(name);
      }
      const init = { method: req.method, headers: requestHeaders };
      if (req.method === 'POST') {
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > MAX_BODY) { res.writeHead(413); res.end(); return; }
          chunks.push(chunk);
        }
        init.body = Buffer.concat(chunks);
      }
      const request = new Request(url, init);
      const response = render && !url.pathname.startsWith('/btvn/') ? await assets.fetch(request)
        : await worker.fetch(request, {
          MODEL_DB: db, MODEL_FILES: files, ASSETS: assets, hasLocalHomework, localAssetPreview: render,
          ...extraEnv,
        });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (!response.body || req.method === 'HEAD') { res.end(); return; }
      const stream = Readable.fromWeb(response.body);
      res.on('close', () => stream.destroy());
      stream.on('error', () => res.destroy()).pipe(res);
    } catch { if (!res.headersSent) res.writeHead(500); res.end(); }
  });
  server.on('close', () => db?.close());
  return server.listen(port, render ? '127.0.0.1' : undefined, () => {
    try {
      if (!render) db = openAccounts();
    } catch (error) {
      server.close();
      server.emit('error', error);
      return;
    }
    console.log('Thư viện 3D: http://localhost:' + server.address().port + '/');
  });
}
