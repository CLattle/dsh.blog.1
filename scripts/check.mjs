#!/usr/bin/env node
/**
 * 发布前检查：先构建，再检查产物是否完整、链接是否断、资源是否存在、数据是否一致。
 * 零依赖，适合本地和 GitHub Actions 里运行：npm run check
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseFrontMatter } from '../src/lib/core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const distDir = path.join(root, 'dist');
const failures = new Set();
let checkedLinks = 0;
let checkedCssUrls = 0;

function fail(message) { failures.add(message); }
function rel(file) { return path.relative(root, file).split(path.sep).join('/'); }
function readUtf8(file) { return fs.readFileSync(file, 'utf8'); }

function normalizeBase(value) {
  let base = String(value ?? '').trim();
  if (!base || base === '/') return '';
  if (!base.startsWith('/')) base = `/${base}`;
  return base.replace(/\/+$/, '');
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(full));
    else if (entry.isFile()) result.push(full);
  }
  return result;
}

/* --------------------------------------------------------------------------
   0. 构建 + 语法检查
   -------------------------------------------------------------------------- */

console.log('› 构建站点…');
const build = spawnSync(process.execPath, [path.join(here, 'build.mjs')], { cwd: root, stdio: 'inherit' });
if (build.error) {
  console.error(`✗ 无法启动构建：${build.error.message}`);
  process.exit(1);
}
if (build.status !== 0) {
  console.error('✗ 构建失败，请先修复上面的报错。');
  process.exit(1);
}

// 浏览器脚本是普通脚本（非 ES module），直接在进程内做语法解析，不依赖子进程管道。
try {
  new vm.Script(readUtf8(path.join(root, 'src', 'client', 'main.js')), { filename: 'src/client/main.js' });
} catch (error) {
  fail(`浏览器脚本语法错误：${error && error.message}`);
}

const { default: rawSite } = await import(`${pathToFileURL(path.join(root, 'site.config.mjs')).href}?t=${Date.now()}`);
const config = {
  ...rawSite,
  url: String(rawSite.url || '').trim().replace(/\/+$/, ''),
  basePath: normalizeBase(rawSite.basePath),
};
const basePath = config.basePath;
const siteRoot = `${config.url}${basePath}`;
const origin = new URL(config.url).origin;

/* --------------------------------------------------------------------------
   1. 路径与链接解析
   -------------------------------------------------------------------------- */

function fileForRoute(route) {
  const clean = String(route).replace(/^\/+/, '');
  const joined = path.resolve(distDir, clean);
  if (joined !== distDir && !joined.startsWith(distDir + path.sep)) return null;
  if (String(route).endsWith('/')) {
    const index = path.join(joined, 'index.html');
    return fs.existsSync(index) && fs.statSync(index).isFile() ? index : null;
  }
  if (fs.existsSync(joined) && fs.statSync(joined).isFile()) return joined;
  const index = path.join(joined, 'index.html');
  return fs.existsSync(index) && fs.statSync(index).isFile() ? index : null;
}

function decodeFragment(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}

function resolveHref(rawValue, pageRoute) {
  const raw = String(rawValue ?? '').trim().replace(/&amp;/g, '&');
  if (!raw) return { kind: 'error', reason: '空链接' };
  if (raw.startsWith('#')) return { kind: 'anchor', id: decodeFragment(raw.slice(1)) };
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) {
    if (/^(?:javascript|vbscript):/i.test(raw) || /^data:text\/html/i.test(raw)) {
      return { kind: 'error', reason: `不安全的链接 ${raw}` };
    }
    return { kind: 'external' };
  }
  let url;
  try {
    url = new URL(raw, `http://local.invalid${basePath}${pageRoute}`);
  } catch {
    return { kind: 'error', reason: '无法解析链接' };
  }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return { kind: 'error', reason: '链接编码错误' }; }
  if (basePath) {
    if (pathname === basePath) pathname = '/';
    else if (pathname.startsWith(`${basePath}/`)) pathname = pathname.slice(basePath.length) || '/';
    else return { kind: 'error', reason: `链接越出站点根路径（应以 ${basePath}/ 开头）` };
  }
  const file = fileForRoute(pathname);
  if (!file) return { kind: 'error', reason: '目标文件不存在' };
  return { kind: 'internal', file };
}

/* --------------------------------------------------------------------------
   2. 必需产物
   -------------------------------------------------------------------------- */

const requiredFiles = [
  'index.html',
  '404.html',
  'archive/index.html',
  'tags/index.html',
  'feed.xml',
  'sitemap.xml',
  'robots.txt',
  'search.json',
  'site.webmanifest',
  '.nojekyll',
  'favicon.svg',
  'assets/main.css',
  'assets/main.js',
  'images/og-cover.svg',
];
for (const entry of requiredFiles) {
  const full = path.join(distDir, entry);
  if (!fs.existsSync(full)) fail(`缺少构建产物：dist/${entry}`);
  else if (entry !== '.nojekyll' && fs.statSync(full).size === 0) fail(`构建产物为空：dist/${entry}`);
}

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('\n✗ 没有可检查的 dist/index.html。');
  process.exit(1);
}

/* --------------------------------------------------------------------------
   3. HTML 页面检查
   -------------------------------------------------------------------------- */

const htmlFiles = walk(distDir).filter((file) => file.endsWith('.html'));
const htmlRecords = [];

const idPattern = /\bid="([^"]*)"/g;
const linkPattern = /\b(href|src)="([^"]*)"/g;
const h1Pattern = /<h1\b/g;

for (const file of htmlFiles) {
  const html = readUtf8(file);
  const relFile = rel(file);
  const relativePath = path.relative(distDir, file).split(path.sep).join('/');
  let pageRoute;
  if (relativePath === 'index.html') pageRoute = '/';
  else if (relativePath.endsWith('/index.html')) pageRoute = `/${relativePath.slice(0, -'index.html'.length)}`;
  else pageRoute = `/${relativePath}`;
  htmlRecords.push({ file, relFile, relativePath, pageRoute, html });

  if (!/^<!DOCTYPE html>/i.test(html)) fail(`${relFile}：缺少 <!DOCTYPE html>`);
  if (!new RegExp(`<html\\b[^>]*\\blang="${config.lang || 'zh-CN'}"`).test(html)) fail(`${relFile}：<html lang> 不正确`);
  if (!/<meta\s+charset="?utf-8"?/i.test(html)) fail(`${relFile}：缺少 UTF-8 charset 声明`);
  if (!/<meta\s+name="viewport"\s+content="[^"]*width=device-width/i.test(html)) fail(`${relFile}：缺少移动端 viewport`);
  const titleMatch = /<title>([^<]*)<\/title>/.exec(html);
  if (!titleMatch || !titleMatch[1].trim()) fail(`${relFile}：<title> 为空`);
  if (!/<meta\s+name="description"\s+content="[^"]+"/.test(html)) fail(`${relFile}：缺少 description`);
  const canonical = /<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?>/.exec(html);
  if (!canonical) fail(`${relFile}：缺少 canonical 链接`);
  else if (!canonical[1].startsWith(siteRoot)) fail(`${relFile}：canonical 地址不在配置的站点下（${canonical[1]}）`);
  if (!html.includes('/assets/main.css')) fail(`${relFile}：没有引入主样式表`);
  if (!html.includes('/assets/main.js')) fail(`${relFile}：没有引入主脚本`);

  const h1Count = (html.match(h1Pattern) || []).length;
  if (h1Count !== 1) fail(`${relFile}：应当恰好有 1 个 <h1>，实际 ${h1Count} 个`);

  // 主导航必须且只能高亮当前栏目（404 与普通独立页面不高亮）。
  const navMatch = /<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/.exec(html);
  if (!navMatch) {
    fail(`${relFile}：缺少主导航`);
  } else {
    const activeLinks = [...navMatch[1].matchAll(/<a\b[^>]*\baria-current="page"[^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);
    let expectedNav = null;
    if (relativePath === 'index.html') expectedNav = '首页';
    else if (relativePath === 'archive/index.html' || relativePath.startsWith('posts/')) expectedNav = '文章';
    else if (relativePath === 'tags/index.html' || relativePath.startsWith('tags/')) expectedNav = '标签';
    else if (relativePath === 'about/index.html') expectedNav = '关于';
    if (expectedNav) {
      if (activeLinks.length !== 1 || activeLinks[0] !== expectedNav) {
        fail(`${relFile}：主导航应只高亮「${expectedNav}」，实际为「${activeLinks.join('、') || '无'}」`);
      }
    } else if (activeLinks.length) {
      fail(`${relFile}：本页不应高亮主导航，实际为「${activeLinks.join('、')}」`);
    }
  }

  if (html.includes('${')) fail(`${relFile}：存在未替换的模板占位符`);
  if (/(?:>|=")(?:undefined|NaN|null)(?:<|")/.test(html)) fail(`${relFile}：页面里出现了 undefined / null / NaN`);
  if (html.includes('\uFFFD')) fail(`${relFile}：页面里出现了乱码替换字符（U+FFFD）`);

  const ids = new Set();
  let idMatch;
  idPattern.lastIndex = 0;
  while ((idMatch = idPattern.exec(html)) !== null) {
    const id = idMatch[1];
    if (!id) { fail(`${relFile}：存在空的 id 属性`); continue; }
    if (ids.has(id)) fail(`${relFile}：id 重复（${id}）`);
    ids.add(id);
  }

  let linkMatch;
  linkPattern.lastIndex = 0;
  while ((linkMatch = linkPattern.exec(html)) !== null) {
    const attr = linkMatch[1];
    const value = linkMatch[2];
    if (attr === 'href' && value.startsWith('#')) {
      const id = decodeFragment(value.slice(1));
      if (!id || !ids.has(id)) fail(`${relFile}：页内锚点找不到目标（${value}）`);
      continue;
    }
    const resolved = resolveHref(value, pageRoute);
    if (resolved.kind === 'external') continue;
    if (resolved.kind === 'error') {
      fail(`${relFile}：${attr}="${value}" → ${resolved.reason}`);
      continue;
    }
    if (resolved.kind === 'internal') checkedLinks += 1;
  }
}

/* --------------------------------------------------------------------------
   4. 文章与页面是否都生成了
   -------------------------------------------------------------------------- */

function markdownFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
}

const postsDir = path.join(root, 'content', 'posts');
const publishedSlugs = [];
const draftSlugs = [];

for (const file of markdownFiles(postsDir)) {
  const raw = readUtf8(path.join(postsDir, file));
  const { data } = parseFrontMatter(raw);
  const slug = String(data.slug || file.replace(/\.md$/i, '')).trim();
  if (data.draft === true) {
    draftSlugs.push({ file, slug });
    const output = path.join(distDir, 'posts', slug, 'index.html');
    if (fs.existsSync(output)) fail(`草稿不应被发布：${file}（存在 dist/posts/${slug}/index.html，检查时请确认没有设置 INCLUDE_DRAFTS=1）`);
    continue;
  }
  if (!data.title) fail(`文章缺少标题：content/posts/${file}`);
  const output = path.join(distDir, 'posts', slug, 'index.html');
  if (!fs.existsSync(output)) fail(`已发布文章没有生成页面：content/posts/${file}`);
  else publishedSlugs.push(slug);
}

const pagesDir = path.join(root, 'content', 'pages');
const publishedPages = [];
for (const file of markdownFiles(pagesDir)) {
  const { data } = parseFrontMatter(readUtf8(path.join(pagesDir, file)));
  if (data.draft === true) continue;
  const slug = String(data.slug || file.replace(/\.md$/i, '')).trim();
  const output = path.join(distDir, slug, 'index.html');
  if (!fs.existsSync(output)) fail(`页面没有生成：content/pages/${file}`);
  else publishedPages.push(slug);
}

/* --------------------------------------------------------------------------
   5. 数据文件：search.json、manifest、sitemap、feed、robots
   -------------------------------------------------------------------------- */

let searchData = null;
try {
  searchData = JSON.parse(readUtf8(path.join(distDir, 'search.json')));
} catch (error) {
  fail(`search.json 不是合法 JSON：${error.message}`);
}

if (searchData) {
  if (!Array.isArray(searchData)) fail('search.json 顶层应当是数组');
  else {
    if (searchData.length !== publishedSlugs.length) {
      fail(`search.json 条目数（${searchData.length}）与已发布文章数（${publishedSlugs.length}）不一致`);
    }
    const seenUrls = new Set();
    for (const item of searchData) {
      if (!item || typeof item !== 'object') { fail('search.json 有条目不是对象'); continue; }
      for (const key of ['title', 'url', 'summary', 'text']) {
        if (!item[key] || typeof item[key] !== 'string') fail(`search.json 条目缺少 ${key}：${item.url || JSON.stringify(item)}`);
      }
      if (typeof item.minutes !== 'number' || item.minutes < 1) fail(`search.json 阅读时长为空：${item.url || ''}`);
      if (!item.url || !item.url.startsWith(`${basePath}/posts/`)) fail(`search.json 的 url 不带 basePath：${item.url || ''}`);
      if (item.url) {
        if (seenUrls.has(item.url)) fail(`search.json 有重复 url：${item.url}`);
        seenUrls.add(item.url);
        if (resolveHref(item.url, '/').kind !== 'internal') fail(`search.json 指向不存在的文章：${item.url}`);
      }
    }
    for (const slug of publishedSlugs) {
      const expected = `${basePath}/posts/${slug}/`;
      if (!seenUrls.has(expected)) fail(`search.json 缺少文章：${expected}`);
    }
    for (const draft of draftSlugs) {
      if (seenUrls.has(`${basePath}/posts/${draft.slug}/`)) fail(`草稿出现在 search.json 里：${draft.file}`);
    }
  }
}

try {
  const manifest = JSON.parse(readUtf8(path.join(distDir, 'site.webmanifest')));
  if (manifest.name !== config.title) fail('site.webmanifest 的 name 与站点标题不一致');
  if (manifest.start_url !== `${basePath}/`) fail(`site.webmanifest 的 start_url 应为 ${basePath}/`);
  if (!Array.isArray(manifest.icons) || !manifest.icons.length) fail('site.webmanifest 缺少 icons');
  else {
    for (const icon of manifest.icons) {
      if (resolveHref(icon.src, '/').kind !== 'internal') fail(`site.webmanifest 图标不存在：${icon.src}`);
    }
  }
} catch (error) {
  fail(`site.webmanifest 不是合法 JSON：${error.message}`);
}

let sitemap = '';
try { sitemap = readUtf8(path.join(distDir, 'sitemap.xml')); } catch { /* 必需文件检查已报告 */ }
const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
if (!sitemapLocs.length) fail('sitemap.xml 里没有任何 <loc>');
const sitemapPaths = new Set();
for (const loc of sitemapLocs) {
  let url;
  try { url = new URL(loc.replace(/&amp;/g, '&')); } catch { fail(`sitemap.xml 的地址不合法：${loc}`); continue; }
  if (url.origin !== origin) fail(`sitemap.xml 的地址域名不正确：${loc}`);
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { fail(`sitemap.xml 地址编码错误：${loc}`); continue; }
  if (basePath) {
    if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) { fail(`sitemap.xml 地址不在 basePath 下：${loc}`); continue; }
  }
  const route = basePath ? (pathname.slice(basePath.length) || '/') : pathname;
  sitemapPaths.add(route);
  if (!fileForRoute(route)) fail(`sitemap.xml 指向不存在的页面：${loc}`);
}
for (const record of htmlRecords) {
  if (record.pageRoute === '/404.html') continue;
  if (!sitemapPaths.has(record.pageRoute)) fail(`sitemap.xml 缺少页面：${record.pageRoute}`);
}

let feed = '';
try { feed = readUtf8(path.join(distDir, 'feed.xml')); } catch { /* 已报告 */ }
if (feed) {
  if (!/^<\?xml\b/.test(feed)) fail('feed.xml 缺少 XML 声明');
  if (!/<rss\b/.test(feed) || !/<channel>/.test(feed)) fail('feed.xml 结构不完整');
  const itemCount = (feed.match(/<item>/g) || []).length;
  if (itemCount !== publishedSlugs.length) fail(`feed.xml 的文章条目数（${itemCount}）与已发布文章数（${publishedSlugs.length}）不一致`);
  for (const slug of publishedSlugs) {
    if (!feed.includes(`/posts/${slug}/`)) fail(`feed.xml 缺少文章：${slug}`);
  }
  if (!/<lastBuildDate>[^<]+<\/lastBuildDate>/.test(feed)) fail('feed.xml 缺少 lastBuildDate');
}

let robots = '';
try { robots = readUtf8(path.join(distDir, 'robots.txt')); } catch { /* 已报告 */ }
if (robots) {
  if (!robots.includes(`Sitemap: ${siteRoot}/sitemap.xml`)) fail('robots.txt 没有指向正确的 sitemap.xml');
  if (!/User-agent:\s*\*/i.test(robots)) fail('robots.txt 缺少 User-agent');
}

/* --------------------------------------------------------------------------
   6. 样式表静态资源引用
   -------------------------------------------------------------------------- */

const cssFile = path.join(distDir, 'assets', 'main.css');
if (fs.existsSync(cssFile)) {
  const css = readUtf8(cssFile);
  if (!css.includes('@font-face')) fail('assets/main.css 缺少 @font-face（字体不会加载）');
  if (!css.includes('prefers-reduced-motion')) fail('assets/main.css 缺少 reduced-motion 适配');
  if (!css.includes('data-theme')) fail('assets/main.css 缺少主题样式');
  // 先去掉内嵌的 data: 图片（其 SVG 内容里也可能含有 url(...) 引用），避免误判成资源文件。
  const cssForUrls = css
    .replace(/url\(\s*"data:[^"]*"\s*\)/gi, 'url("")')
    .replace(/url\(\s*'data:[^']*'\s*\)/gi, "url('')")
    .replace(/url\(\s*data:[^)]*\)/gi, 'url()');
  const cssUrlPattern = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  let match;
  while ((match = cssUrlPattern.exec(cssForUrls)) !== null) {
    const rawUrl = match[1].trim();
    if (!rawUrl || /^(?:data:|https?:|#)/i.test(rawUrl)) continue;
    const clean = rawUrl.split('#')[0].split('?')[0];
    let target;
    if (clean.startsWith('/')) {
      const resolved = resolveHref(clean, '/assets/main.css');
      if (resolved.kind !== 'internal') { fail(`assets/main.css 引用了不存在的资源：${rawUrl}`); continue; }
      target = resolved.file;
    } else {
      let decoded;
      try { decoded = decodeURIComponent(clean); } catch { decoded = clean; }
      target = path.resolve(path.dirname(cssFile), decoded);
    }
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) fail(`assets/main.css 引用了不存在的资源：${rawUrl}`);
    checkedCssUrls += 1;
  }
}

const clientFile = path.join(distDir, 'assets', 'main.js');
if (fs.existsSync(clientFile)) {
  const client = readUtf8(clientFile);
  for (const needle of ['data-theme-toggle', 'data-search-open', 'data-progress-bar', 'data-nav-toggle']) {
    if (!client.includes(needle)) fail(`assets/main.js 缺少交互钩子：${needle}`);
  }
}

/* --------------------------------------------------------------------------
   7. 结果
   -------------------------------------------------------------------------- */

if (failures.size) {
  console.error(`\n✗ 检查发现 ${failures.size} 个问题：`);
  for (const message of [...failures].slice(0, 60)) console.error(`  - ${message}`);
  if (failures.size > 60) console.error(`  … 还有 ${failures.size - 60} 个问题未列出`);
  process.exitCode = 1;
} else {
  console.log(`\n✓ 站点检查通过`);
  console.log(`  HTML 页面：${htmlFiles.length} 个（文章 ${publishedSlugs.length} 篇，独立页面 ${publishedPages.length} 个）`);
  console.log(`  内部链接：${checkedLinks} 个；样式表资源：${checkedCssUrls} 个`);
  console.log(`  数据文件：search.json / site.webmanifest / sitemap.xml / feed.xml / robots.txt 均通过`);
  console.log(`  发布地址：${siteRoot}/`);
}
