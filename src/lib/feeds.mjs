import { withBase } from './layout.mjs';

export function escapeXml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cdata(value = '') {
  return `<![CDATA[${String(value).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
}

function rfc822(date) {
  return new Date(`${date.raw}T12:00:00+08:00`).toUTCString();
}

function absolute(site, path) {
  return `${String(site.url).replace(/\/+$/, '')}${path}`;
}

/**
 * Build an RSS 2.0 feed with full post content.
 */
export function createFeed({ site, posts, basePath }) {
  const feedUrl = absolute(site, withBase(basePath, '/feed.xml'));
  const homeUrl = absolute(site, withBase(basePath, '/'));
  const latest = posts[0];
  const lastBuild = latest ? rfc822(latest.date) : new Date().toUTCString();
  const items = posts.map((post) => `<item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(absolute(site, post.url))}</link>
      <guid isPermaLink="true">${escapeXml(absolute(site, post.url))}</guid>
      <pubDate>${escapeXml(rfc822(post.date))}</pubDate>
      <dc:creator>${escapeXml(post.author || site.author)}</dc:creator>
      ${post.tags.map((tag) => `<category>${escapeXml(tag)}</category>`).join('\n      ')}
      <description>${escapeXml(post.summary || '')}</description>
      <content:encoded>${cdata(post.html)}</content:encoded>
    </item>`).join('\n    ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(site.title)} · ${escapeXml(site.tagline)}</title>
    <link>${escapeXml(homeUrl)}</link>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>
    <description>${escapeXml(site.description)}</description>
    <language>${escapeXml(site.lang || 'zh-CN')}</language>
    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>
    <generator>dsh.blog</generator>
    <image>
      <url>${escapeXml(absolute(site, withBase(basePath, '/images/og-cover.svg')))}</url>
      <title>${escapeXml(site.title)}</title>
      <link>${escapeXml(homeUrl)}</link>
    </image>
    ${items}
  </channel>
</rss>
`;
}

/**
 * entries: [{ path: '/dsh.blog.1/posts/foo/', lastmod: '2026-12-20' }]
 */
export function createSitemap({ site, entries }) {
  const urls = entries.map((entry) => `  <url>
    <loc>${escapeXml(absolute(site, entry.path))}</loc>
    ${entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ''}
  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

export function createRobots({ site, basePath }) {
  return `User-agent: *
Allow: /

Sitemap: ${absolute(site, withBase(basePath, '/sitemap.xml'))}
`;
}
