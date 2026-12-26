// Minimal static server for local development. No dependencies.
// Usage: npm start            (http://localhost:8787)
//        PORT=3000 npm start
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 8787;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

/** Map a request URL to a file inside ROOT, or null when it is malformed or points outside. */
function resolvePath(url) {
  try {
    const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
    const file = path.join(ROOT, pathname);
    return file === ROOT || file.startsWith(ROOT + path.sep) ? file : null;
  } catch {
    return null;
  }
}

const server = createServer(async (req, res) => {
  const send = (status, body, type = 'text/plain; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  };

  let file = resolvePath(req.url);
  if (!file) return send(400, 'Bad request');

  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    send(200, await readFile(file), MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
  } catch {
    send(404, 'Not found');
  }
});

server.listen(PORT, HOST, () => console.log(`Bannerfall is running at http://localhost:${PORT}`));
