#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

import {
  ensureDir,
  parseDate,
  parseFrontMatter,
  readingStats,
  slugify,
  toList,
  truncate,
} from '../src/lib/core.mjs';
import { renderMarkdown } from '../src/lib/markdown.mjs';
import { withBase } from '../src/lib/layout.mjs';
import {
  render404,
  renderArchive,
  renderHome,
  renderPage,
  renderPost,
  renderTag,
  renderTagsIndex,
} from '../src/lib/templates.mjs';
import {
  createFeed,
  createRobots,
  createSitemap,
} from '../src/lib/feeds.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const distDir = path.join(root, 'dist');
const publicDir = path.join(root, 'public');
const contentDir = path.join(root, 'content');

function normalizeBasePath(value) {
  let base = String(value ?? '').trim();
  if (!base || base === '/') return '';
  if (!base.startsWith('/')) base = `/${base}`;
  return base.replace(/\/+$/, '');
}

function normalizeCover(value) {
  const cover = String(value ?? '').trim();
  if (!cover) return '';
  if (/^https?:\/\//i.test(cover) || cover.startsWith('/')) return cover;
  return `/${cover}`;
}

function cleanSummary(value, fallback) {
  return String(value ?? '').trim() || fallback;
}

function uniqueStrings(list) {
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const value = String(item).trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

async function loadConfig() {
  const configPath = path.join(root, 'site.config.mjs');
  const { default: site } = await import(`${pathToFileURL(configPath).href}?t=${Date.now()}`);
  site.url = String(site.url || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(site.url)) {
    throw new Error('site.config.mjs 里的 url 需要是以 https:// 开头的完整网址');
  }
  site.basePath = normalizeBasePath(site.basePath);
  site.title = String(site.title || '我的博客').trim();
  site.author = String(site.author || site.title).trim();
  site.tagline = String(site.tagline || '').trim();
  site.description = String(site.description || '').trim();
  site.lang = site.lang || 'zh-CN';
  return site;
}

async function loadPosts(site) {
  const postsDir = path.join(contentDir, 'posts');
  const includeDrafts = process.env.INCLUDE_DRAFTS === '1';
  const files = (await fs.promises.readdir(postsDir)).filter((name) => name.endsWith('.md')).sort();
  const posts = [];
  const slugs = new Set();
  let drafts = 0;

  for (const file of files) {
    const raw = await fs.promises.readFile(path.join(postsDir, file), 'utf8');
    const { data, body } = parseFrontMatter(raw);
    if (data.draft === true && !includeDrafts) {
      drafts += 1;
      continue;
    }
    const where = `文章 ${file}`;
    const title = String(data.title ?? '').trim();
    if (!title) throw new Error(`${where} 缺少 title`);
    const slug = String(data.slug || file.replace(/\.md$/i, '')).trim();
    if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i.test(slug)) {
      throw new Error(`${where} 的 slug 只能包含英文字母、数字、连字符：${slug}`);
    }
    if (slugs.has(slug)) throw new Error(`文章 slug 重复：${slug}`);
    slugs.add(slug);
    const date = parseDate(data.date, where);
    const rendered = renderMarkdown(body, { basePath: site.basePath });
    const plain = rendered.plain;
    const stats = readingStats(plain);
    const cover = normalizeCover(data.cover);
    if (cover && !/^https?:\/\//i.test(cover) && !fs.existsSync(path.join(publicDir, cover.replace(/^\/+/, '')))) {
      throw new Error(`${where} 的封面不存在：public${cover}`);
    }
    posts.push({
      slug,
      route: `/posts/${slug}/`,
      url: withBase(site.basePath, `/posts/${slug}/`),
      file,
      title,
      subtitle: String(data.subtitle ?? '').trim(),
      summary: cleanSummary(data.summary ?? data.description, truncate(plain, 112)),
      date,
      category: String(data.category ?? '随笔').trim() || '随笔',
      tags: uniqueStrings(toList(data.tags)),
      cover,
      coverAlt: String(data.coverAlt ?? `${title} 的封面插画`).trim(),
      featured: data.featured === true,
      author: String(data.author ?? site.author).trim(),
      html: rendered.html,
      toc: rendered.toc,
      plain,
      stats,
      readingMinutes: stats.minutes,
      wordCount: stats.words,
    });
  }

  posts.sort((a, b) => b.date.compact.localeCompare(a.date.compact) || a.title.localeCompare(b.title, 'zh-Hans-CN'));
  return { posts, drafts };
}

async function loadPages(site) {
  const pagesDir = path.join(contentDir, 'pages');
  const files = (await fs.promises.readdir(pagesDir)).filter((name) => name.endsWith('.md')).sort();
  const pages = [];
  const reserved = new Set(['archive', 'tags', 'posts', 'assets', 'images']);
  const slugs = new Set();
  for (const file of files) {
    const raw = await fs.promises.readFile(path.join(pagesDir, file), 'utf8');
    const { data, body } = parseFrontMatter(raw);
    if (data.draft === true && process.env.INCLUDE_DRAFTS !== '1') continue;
    const where = `页面 ${file}`;
    const title = String(data.title ?? '').trim();
    if (!title) throw new Error(`${where} 缺少 title`);
    const slug = String(data.slug || file.replace(/\.md$/i, '')).trim();
    if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i.test(slug)) {
      throw new Error(`${where} 的 slug 只能包含英文字母、数字、连字符：${slug}`);
    }
    if (reserved.has(slug)) throw new Error(`${where} 的 slug 与系统页面冲突：${slug}`);
    if (slugs.has(slug)) throw new Error(`页面 slug 重复：${slug}`);
    slugs.add(slug);
    const rendered = renderMarkdown(body, { basePath: site.basePath });
    pages.push({
      slug,
      route: `/${slug}/`,
      url: withBase(site.basePath, `/${slug}/`),
      file,
      title,
      summary: String(data.summary ?? data.description ?? '').trim(),
      eyebrow: String(data.eyebrow ?? '关于').trim(),
      eyebrowEn: String(data.eyebrowEn ?? 'ABOUT THIS CORNER').trim(),
      date: data.date ? parseDate(data.date, where) : null,
      html: rendered.html,
      toc: rendered.toc,
      plain: rendered.plain,
      stats: readingStats(rendered.plain),
    });
  }
  return pages;
}

function collectTags(site, posts, basePath) {
  const map = new Map();
  for (const post of posts) {
    for (const name of post.tags) {
      if (!map.has(name)) {
        map.set(name, {
          name,
          slug: slugify(name),
          count: 0,
          posts: [],
        });
      }
      const tag = map.get(name);
      tag.posts.push(post);
      tag.count += 1;
    }
  }
  const tags = [...map.values()];
  const usedSlugs = new Map();
  for (const tag of tags) {
    if (usedSlugs.has(tag.slug)) {
      throw new Error(`标签「${tag.name}」与「${usedSlugs.get(tag.slug)}」的 URL 冲突，请调整其中一个标签名`);
    }
    usedSlugs.set(tag.slug, tag.name);
    tag.url = withBase(basePath, `/tags/${encodeURIComponent(tag.slug)}/`);
    tag.posts.sort((a, b) => b.date.compact.localeCompare(a.date.compact));
  }
  tags.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return { tags, map };
}

/** Translate a raw site path (not prefixed with basePath) into a dist file. */
function distTarget(rawRoute) {
  const clean = String(rawRoute).replace(/^\/+/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.some((part) => part === '..' || part === '.')) throw new Error(`非法输出路径：${rawRoute}`);
  const endsWithSlash = clean === '' || String(rawRoute).endsWith('/');
  const filePath = endsWithSlash ? path.join(distDir, ...parts, 'index.html') : path.join(distDir, ...parts);
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(path.resolve(distDir) + path.sep)) throw new Error(`输出路径越界：${rawRoute}`);
  return resolved;
}

function writeRoute(rawRoute, content) {
  const target = distTarget(rawRoute);
  ensureDir(path.dirname(target));
  fs.writeFileSync(target, content, 'utf8');
  return target;
}

async function main() {
  const started = performance.now();
  const site = await loadConfig();
  const basePath = site.basePath;
  const { posts, drafts } = await loadPosts(site);
  const pages = await loadPages(site);
  const { tags, map: tagMap } = collectTags(site, posts, basePath);
  const year = new Date().getFullYear();
  const ctx = {
    site,
    basePath,
    posts,
    pages,
    tags,
    tagMap,
    tagHref: (tag) => tag.url,
    year,
  };

  fs.rmSync(distDir, { recursive: true, force: true });
  ensureDir(distDir);
  if (fs.existsSync(publicDir)) fs.cpSync(publicDir, distDir, { recursive: true });

  // Hand-written styles and scripts live in src/ and are emitted as plain assets.
  ensureDir(path.join(distDir, 'assets'));
  fs.copyFileSync(path.join(root, 'src', 'styles', 'main.css'), path.join(distDir, 'assets', 'main.css'));
  fs.copyFileSync(path.join(root, 'src', 'client', 'main.js'), path.join(distDir, 'assets', 'main.js'));
  writeRoute('/.nojekyll', '');

  let written = 0;
  const put = (rawRoute, content) => {
    writeRoute(rawRoute, content);
    written += 1;
  };

  put('/', renderHome(ctx));
  posts.forEach((post, index) => {
    put(post.route, renderPost(ctx, post, {
      newer: index > 0 ? posts[index - 1] : null,
      older: index + 1 < posts.length ? posts[index + 1] : null,
    }));
  });
  put('/archive/', renderArchive(ctx));
  put('/tags/', renderTagsIndex(ctx));
  tags.forEach((tag) => put(`/tags/${tag.slug}/`, renderTag(ctx, tag)));
  pages.forEach((page) => put(page.route, renderPage(ctx, page)));
  put('/404.html', render404(ctx));

  put('/feed.xml', createFeed({ site, posts, basePath }));
  put('/robots.txt', createRobots({ site, basePath }));

  const homePath = withBase(basePath, '/');
  put('/site.webmanifest', `${JSON.stringify({
    name: site.title,
    short_name: site.title,
    description: site.description,
    lang: site.lang,
    start_url: homePath,
    display: 'standalone',
    background_color: '#f3eee3',
    theme_color: '#c65d36',
    icons: [
      {
        src: withBase(basePath, '/favicon.svg'),
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  }, null, 2)}\n`);
  const latestMod = posts[0]?.date.compact;
  const sitemapEntries = [
    { path: homePath, lastmod: latestMod },
    { path: withBase(basePath, '/archive/'), lastmod: latestMod },
    { path: withBase(basePath, '/tags/'), lastmod: latestMod },
    ...tags.map((tag) => ({ path: tag.url, lastmod: tag.posts[0]?.date.compact })),
    ...posts.map((post) => ({ path: post.url, lastmod: post.date.compact })),
    ...pages.map((page) => ({ path: page.url, lastmod: page.date?.compact || latestMod })),
  ].filter((entry) => entry.path);
  put('/sitemap.xml', createSitemap({ site, entries: sitemapEntries }));

  const searchIndex = posts.map((post) => ({
    title: post.title,
    url: post.url,
    date: post.date.short,
    dateIso: post.date.iso,
    category: post.category,
    tags: post.tags,
    summary: post.summary,
    minutes: post.readingMinutes,
    text: truncate(post.plain, 9000),
  }));
  put('/search.json', `${JSON.stringify(searchIndex)}\n`);

  const elapsed = Math.round(performance.now() - started);
  console.log(`Built ${written} outputs in ${elapsed} ms`);
  console.log(`  posts: ${posts.length}${drafts ? ` (+${drafts} draft${drafts > 1 ? 's' : ''} skipped)` : ''}`);
  console.log(`  pages: ${pages.length}, tags: ${tags.length}`);
  console.log(`  site: ${site.url}${basePath}/`);
  console.log(`  output: ${path.relative(root, distDir) || '.'}`);
}

main().catch((error) => {
  console.error(`\nBuild failed: ${error?.message || error}`);
  if (process.env.DEBUG) console.error(error);
  process.exitCode = 1;
});
