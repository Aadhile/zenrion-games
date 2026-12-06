const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const PORT = Number(process.env.PORT) || 3000;

function loadEnvLocal() {
  const envPath = path.join(ROOT_DIR, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const apiRoutes = {
  '/api/login': require('./api/login'),
  '/api/verify-2fa': require('./api/verify-2fa'),
  '/api/dashboard': require('./api/dashboard'),
  '/api/profile/me': require('./api/profile/me'),
  '/api/admin/users': require('./api/admin/users'),
};
const profileByIdHandler = require('./api/profile/[id]');

function createServer() {
  return http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    req.query = Object.fromEntries(parsedUrl.searchParams.entries());

    if (apiRoutes[pathname]) {
      return apiRoutes[pathname](req, res);
    }

    const profileMatch = /^\/api\/profile\/([^/]+)$/.exec(pathname);
    if (profileMatch) {
      req.query.id = decodeURIComponent(profileMatch[1]);
      return profileByIdHandler(req, res);
    }

    let relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    try {
      relativePath = decodeURIComponent(relativePath);
    } catch {
      res.statusCode = 400;
      res.end('Bad Request');
      return;
    }

    const filePath = path.resolve(PUBLIC_DIR, relativePath);
    if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
  });
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`Zenrion Games running at http://127.0.0.1:${PORT}`);
  });
}

module.exports = { createServer };
