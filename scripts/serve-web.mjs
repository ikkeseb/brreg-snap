// Serves dist-web/ (pnpm build:web first) the way the static host does:
// the rules in dist-web/_headers apply, /index.html redirects to /, and a
// path with no file gets the page. Logs every request it answers, so
// "did this reach the host?" can be read off the terminal.
//
//   node scripts/serve-web.mjs [--port 8124] [--host 127.0.0.1]
import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    port: { type: 'string', default: '8124' },
    host: { type: 'string', default: '127.0.0.1' },
  },
});

const DIST = resolve(import.meta.dirname, '..', 'dist-web');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

/** _headers: a path at the margin, its headers indented below it. */
function readRules() {
  const rules = [];
  for (const line of readFileSync(join(DIST, '_headers'), 'utf8').split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (/^\S/.test(line)) {
      const pattern = line.trim().split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
      rules.push({ path: new RegExp(`^${pattern.join('.*')}$`), headers: [] });
      continue;
    }
    const colon = line.indexOf(':');
    if (colon < 0 || rules.length === 0) throw new Error(`_headers: cannot read "${line.trim()}"`);
    rules.at(-1).headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return rules;
}

/** The file a decoded path names inside dist-web, or undefined. */
function fileFor(path) {
  const file = resolve(DIST, `.${path === '/' ? '/index.html' : path}`);
  if (!file.startsWith(DIST + sep) || path === '/_headers') return undefined;
  return statSync(file, { throwIfNoEntry: false })?.isFile() ? file : undefined;
}

function answer(url) {
  const raw = url.split('?', 1)[0];
  let path;
  try {
    path = decodeURIComponent(raw);
  } catch {
    return { status: 400 };
  }
  // Anything that climbs is refused, whether or not it lands inside.
  if (!path.startsWith('/') || /[\\\0]/.test(path) || path.split('/').includes('..')) return { status: 400 };
  // Read per request, so a rebuild shows without a restart.
  const headers = {};
  for (const rule of readRules()) {
    if (!rule.path.test(path)) continue;
    for (const [name, value] of rule.headers) {
      headers[name] = headers[name] ? `${headers[name]}, ${value}` : value;
    }
  }
  if (path === '/index.html') return { status: 308, headers: { ...headers, Location: url.replace(raw, '/') } };
  const file = fileFor(path) ?? join(DIST, 'index.html');
  headers['Content-Type'] = MIME[extname(file)] ?? 'application/octet-stream';
  return { status: 200, headers, body: readFileSync(file) };
}

const server = createServer((req, res) => {
  let reply;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    reply = { status: 405 };
  } else {
    try {
      reply = answer(req.url ?? '/');
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      reply = { status: 500 };
    }
  }
  console.log(`${reply.status} ${req.method} ${req.url}`);
  res.writeHead(reply.status, reply.headers);
  res.end(req.method === 'HEAD' ? undefined : reply.body);
});

try {
  readRules();
} catch {
  console.error('No readable dist-web/_headers: run pnpm build:web first.');
  process.exit(1);
}
server.listen(Number(args.port), args.host, () => {
  console.log(`dist-web on http://${args.host}:${args.port}/`);
});
