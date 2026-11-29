/**
 * Same-origin reverse proxy for CI Playwright E2E against the real backend-go server.
 *
 * - Port 4173 -> /api/* and /health proxy to backend-go (127.0.0.1:8080); all other paths proxy to mobile-web preview (127.0.0.1:4183).
 * - Port 4174 -> /api/* and /health proxy to backend-go (127.0.0.1:8080); all other paths proxy to admin-web preview (127.0.0.1:4184).
 *
 * Preserves all request headers (Authorization, Idempotency-Key, CF-IPCountry, Content-Type)
 * so E2E tests exercise the exact production same-origin architecture without modifying app code.
 */
import http from 'node:http';

const API_HOST = '127.0.0.1';
const API_PORT = Number(process.env.E2E_API_PORT ?? '8080');

function createReverseProxy(listenPort, appPort, label) {
  const server = http.createServer((req, res) => {
    const reqPath = req.url ?? '/';
    const isApi = reqPath.startsWith('/api/') || reqPath === '/health';
    const targetPort = isApi ? API_PORT : appPort;

    const proxyReq = http.request(
      {
        hostname: API_HOST,
        port: targetPort,
        path: reqPath,
        method: req.method,
        headers: {
          ...req.headers,
          host: `${API_HOST}:${targetPort}`,
        },
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
        proxyRes.pipe(res, { end: true });
      },
    );

    proxyReq.on('error', (err) => {
      console.error(`[proxy:${label}] upstream error (${reqPath}):`, err.message);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
      }
      res.end(JSON.stringify({ error: { code: 'BAD_GATEWAY', message: err.message } }));
    });

    req.pipe(proxyReq, { end: true });
  });

  server.listen(listenPort, '127.0.0.1', () => {
    console.log(`[proxy:${label}] listening on http://127.0.0.1:${listenPort} (app:${appPort}, api:${API_PORT})`);
  });

  return server;
}

createReverseProxy(4173, 4183, 'mobile-web');
createReverseProxy(4174, 4184, 'admin-web');
