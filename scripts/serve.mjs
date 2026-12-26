#!/usr/bin/env node
/**
 * 本地预览服务器（零依赖）。
 *
 *   node scripts/serve.mjs              预览 dist/
 *   node scripts/serve.mjs --watch      监听内容、模板、样式并自动重建
 *   node scripts/serve.mjs --port 5000  换一个端口
 *
 * 它会遵循 site.config.mjs 里的 basePath，所以本地地址和 GitHub Pages
 * 上的路径一致：http://127.0.0.1:4173/<basePath>/
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const distDir = path.resolve(root, 'dist');
const buildScript = path.join(here, 'build.mjs');
const args = process.argv.slice(2);

function flagValue(name) {
  const index = args.indexOf(name);
  if (index === -1) return undefined;
  return args[index + 1];
}

const watchMode = args.includes('--watch');
const port = Number(flagValue('--port') ?? process.env.PORT ?? 4173);
const host = flagValue('--host') ?? process.env.HOST ?? '127.0.0.1';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`端口无效：${flagValue('--port') ?? process.env.PORT}`);
  process.exit(1);
}

const { default: rawSite } = await import(pathToFileURL(path.join(root, 'site.config.mjs')).href);

function normalizeBase(value) {
  let base = String(value ?? '').trim();
  if (!base || base === '/') return '';
  if (!base.startsWith('/')) base = `/${base}`;
  return base.replace(/\/+$/, '');
}

const basePath = normalizeBase(rawSite.basePath);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8',
};

function buildOnceSync() {
  const result = spawnSync(process.execPath, [buildScript], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error('构建失败，先修好上面的报错再预览。');
    process.exit(result.status ?? 1);
  }
}

if (watchMode || !fs.existsSync(path.join(distDir, 'index.html'))) buildOnceSync();

function sendText(res, status, text, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(text);
}

function notFound(req, res) {
  const custom = path.join(distDir, '404.html');
  let body = '404 Not Found';
  try { body = fs.readFileSync(custom, 'utf8'); } catch { /* plain fallback */ }
  res.writeHead(404, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function serveFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  let stat;
  try { stat = fs.statSync(filePath); } catch { notFound(req, res); return; }
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') { res.end(); return; }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => { res.destroy(); });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, '405 Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }

    const url = new URL(req.url || '/', `http://${host}:${port}`);
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch {
      sendText(res, 400, '400 Bad Request');
      return;
    }
    if (pathname.includes('\0') || pathname.includes('\\')) {
      sendText(res, 400, '400 Bad Request');
      return;
    }
    // Collapse duplicate slashes so //assets/style.css behaves like /assets/style.css.
    pathname = pathname.replace(/\/{2,}/g, '/');

    const originalUrl = req.url || '/';
    if (basePath) {
      if (pathname === '/' || pathname === basePath) {
        res.writeHead(302, { Location: `${basePath}/${url.search}`, 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) {
        notFound(req, res);
        return;
      }
      pathname = pathname.slice(basePath.length) || '/';
    }

    const relative = pathname.replace(/^\/+/, '');
    const target = path.resolve(distDir, relative);
    if (target !== distDir && !target.startsWith(distDir + path.sep)) {
      sendText(res, 403, '403 Forbidden');
      return;
    }

    let stat = null;
    try { stat = fs.statSync(target); } catch { /* missing */ }

    if (stat && stat.isDirectory()) {
      if (!originalUrl.split('?')[0].endsWith('/')) {
        res.writeHead(301, { Location: `${url.pathname}/${url.search}`, 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      const indexFile = path.join(target, 'index.html');
      if (fs.existsSync(indexFile)) serveFile(req, res, indexFile);
      else notFound(req, res);
      return;
    }

    if (stat && stat.isFile()) {
      // /about and /about/ should both resolve; a clean URL without slash redirects like GitHub Pages.
      if (!path.extname(target) || pathname.endsWith('/')) {
        // files such as /404.html or /feed.xml are served as-is; extensionless files serve as-is too
      }
      serveFile(req, res, target);
      return;
    }

    // /posts/slug → /posts/slug/ when the directory exists (GitHub Pages does this redirect).
    const indexFile = path.join(target, 'index.html');
    if (fs.existsSync(indexFile)) {
      res.writeHead(301, { Location: `${url.pathname}/${url.search}`, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }

    notFound(req, res);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) sendText(res, 500, '500 Internal Server Error');
    else res.end();
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`端口 ${port} 已被占用。换一个端口试试：npm run preview -- --port ${port + 1}`);
  } else if (error.code === 'EACCES') {
    console.error(`没有权限监听端口 ${port}，换一个大于 1024 的端口试试。`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

server.listen(port, host, () => {
  const shownHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  console.log('');
  console.log('  Clattle. 本地预览');
  console.log(`  → http://${shownHost}:${port}${basePath}/`);
  if (watchMode) console.log('  正在监听 content/、src/、public/ 与 site.config.mjs，改动后自动重建（刷新浏览器查看）。');
  console.log('');
});

if (watchMode) {
  let timer = null;
  let building = false;
  let queued = false;

  function rebuild() {
    if (building) { queued = true; return; }
    building = true;
    console.log('[watch] 重新构建…');
    const child = spawn(process.execPath, [buildScript], { cwd: root, stdio: 'inherit' });
    child.on('exit', (code) => {
      building = false;
      if (code !== 0) console.error('[watch] 构建失败，修好后保存文件会再次触发。');
      if (queued) { queued = false; rebuild(); }
    });
    child.on('error', (error) => {
      building = false;
      console.error('[watch] 无法启动构建：', error.message);
    });
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; rebuild(); }, 180);
  }

  const targets = [
    path.join(root, 'content'),
    path.join(root, 'src'),
    path.join(root, 'public'),
    path.join(root, 'site.config.mjs'),
    buildScript,
  ];

  targets.forEach((target) => {
    if (!fs.existsSync(target)) return;
    try {
      const watcher = fs.watch(target, { recursive: true }, schedule);
      watcher.on('error', (error) => console.error(`[watch] ${path.basename(target)}: ${error.message}`));
    } catch (error) {
      console.error(`[watch] 无法监听 ${path.basename(target)}：${error.message}`);
    }
  });
}
