import { escapeHtml } from './core.mjs';

/**
 * Prefix a site-root path with the deployment basePath (for GitHub Pages
 * project sites such as /dsh.blog.1). Absolute URLs are left untouched.
 */
export function withBase(basePath, target = '/') {
  const value = String(target || '/');
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(value) || value.startsWith('data:') || value.startsWith('mailto:') || value.startsWith('#')) {
    return value;
  }
  const base = String(basePath || '').replace(/\/+$/, '');
  if (!base) return value.startsWith('/') ? value : `/${value}`;
  if (value === base || value.startsWith(`${base}/`) || value.startsWith(`${base}#`) || value.startsWith(`${base}?`)) return value;
  return `${base}${value.startsWith('/') ? '' : '/'}${value}`;
}

const ICONS = {
  'arrow-right': '<path d="M4 12h15"/><path d="m13 6 6 6-6 6"/>',
  'arrow-left': '<path d="M20 12H5"/><path d="m11 6-6 6 6 6"/>',
  'arrow-up-right': '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
  'arrow-down': '<path d="M12 4v15"/><path d="m6 13 6 6 6-6"/>',
  'arrow-up': '<path d="M12 20V5"/><path d="m6 11 6-6 6 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  moon: '<path d="M20.5 14.6A8.7 8.7 0 0 1 9.4 3.5a8.7 8.7 0 1 0 11.1 11.1Z"/>',
  menu: '<path d="M4 8.5h16M4 15.5h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  rss: '<path d="M4.5 11a8.5 8.5 0 0 1 8.5 8.5"/><path d="M4.5 4.5a15 15 0 0 1 15 15"/><circle cx="5.2" cy="18.8" r="1.3" fill="currentColor" stroke="none"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
};

export function icon(name, className = 'icon') {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
}

/** A typographic asterisk used as the site's small recurring ornament. */
export function asterisk(className = 'asterisk') {
  let spokes = '';
  for (let i = 0; i < 8; i += 1) {
    spokes += `<path d="M50 5V42" transform="rotate(${i * 45} 50 50)"/>`;
  }
  return `<svg class="asterisk ${className}" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" aria-hidden="true" focusable="false">${spokes}</svg>`;
}

export function postMeta(post) {
  return `<div class="post-meta">
    <span class="post-cat">${escapeHtml(post.category)}</span>
    <span class="meta-sep" aria-hidden="true">//</span>
    <time datetime="${post.date.iso}">${post.date.short}</time>
    <span class="meta-sep" aria-hidden="true">//</span>
    <span>${post.stats.minutes} 分钟阅读</span>
  </div>`;
}

export function tagLinks(post, ctx, className = 'tag-list') {
  if (!post.tags?.length) return '';
  const links = post.tags.map((name) => {
    const tag = ctx.tagMap.get(name);
    const url = tag ? ctx.tagHref(tag) : withBase(ctx.basePath, '/tags/');
    return `<li><a href="${escapeHtml(url)}">#${escapeHtml(name)}</a></li>`;
  }).join('');
  return `<ul class="${className}" aria-label="文章标签">${links}</ul>`;
}

function coverSrc(ctx, cover) {
  if (!cover) return '';
  if (/^https?:\/\//i.test(cover)) return cover;
  return withBase(ctx.basePath, cover);
}

function navItems(ctx) {
  return [
    { key: 'home', label: '首页', href: withBase(ctx.basePath, '/') },
    { key: 'archive', label: '文章', href: withBase(ctx.basePath, '/archive/') },
    { key: 'tags', label: '标签', href: withBase(ctx.basePath, '/tags/') },
    { key: 'about', label: '关于', href: withBase(ctx.basePath, '/about/') },
  ];
}

function header(ctx) {
  const { site, basePath } = ctx;
  const home = withBase(basePath, '/');
  const archive = withBase(basePath, '/archive/');
  const signalSet = `<span class="signal-set"><b>HOLLOW//SIGNAL</b><i aria-hidden="true">✦</i><span>新艾利都街头频道</span><i aria-hidden="true">✦</i><span>CODE / BOOKS / DAILY LIFE</span><i aria-hidden="true">✦</i><span>CH.07 · 信号在线</span><i aria-hidden="true">✦</i></span>`;
  const nav = navItems(ctx).map((item) => {
    const active = ctx.nav === item.key;
    return `<a href="${escapeHtml(item.href)}"${active ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a>`;
  }).join('');
  return `<header class="site-header">
    <div class="signal-bar" aria-hidden="true"><div class="signal-track">${signalSet}${signalSet}</div></div>
    <div class="site-header-inner wrap">
      <a class="brand" href="${escapeHtml(home)}" aria-label="${escapeHtml(site.title)} 首页">
        <span class="brand-mark" aria-hidden="true">${asterisk('brand-star')}</span>
        <span class="brand-name">${escapeHtml(site.title)}<span class="brand-dot">.</span></span>
        <span class="brand-sub" aria-hidden="true"><span>HOLLOW</span><span>SIGNAL</span></span>
      </a>
      <nav class="site-nav" id="site-nav" aria-label="主导航">${nav}</nav>
      <div class="header-tools">
        <a class="search-trigger" href="${escapeHtml(archive)}" role="button" data-search-open aria-haspopup="dialog" aria-label="搜索文章">
          ${icon('search')}
          <span class="search-label">搜索</span>
          <kbd class="search-kbd">Ctrl K</kbd>
        </a>
        <button class="icon-button theme-toggle" type="button" data-theme-toggle aria-label="切换深浅色主题">
          ${icon('sun', 'icon icon-sun')}${icon('moon', 'icon icon-moon')}
        </button>
        <button class="icon-button nav-toggle" type="button" data-nav-toggle aria-label="打开导航菜单" aria-controls="site-nav" aria-expanded="false">
          ${icon('menu', 'icon icon-menu')}${icon('close', 'icon icon-close')}
        </button>
      </div>
    </div>
    <div class="reading-progress" aria-hidden="true"><span data-progress-bar></span></div>
  </header>`;
}

function footer(ctx) {
  const { site, basePath } = ctx;
  const home = withBase(basePath, '/');
  const archive = withBase(basePath, '/archive/');
  const tags = withBase(basePath, '/tags/');
  const about = withBase(basePath, '/about/');
  const feed = withBase(basePath, '/feed.xml');
  const github = site.social?.github || '';
  const mail = site.social?.email ? `mailto:${site.social.email}` : '';
  const links = [
    github ? `<li><a href="${escapeHtml(github)}" target="_blank" rel="noopener noreferrer">GitHub ${icon('arrow-up-right')}</a></li>` : '',
    mail ? `<li><a href="${escapeHtml(mail)}">写信给我 ${icon('arrow-up-right')}</a></li>` : '',
    `<li><a href="${escapeHtml(feed)}">RSS 订阅 ${icon('rss', 'icon icon-rss')}</a></li>`,
  ].filter(Boolean).join('');
  return `<footer class="site-footer">
    <div class="wrap">
      <div class="footer-head">
        <a class="footer-brand" href="${escapeHtml(home)}" aria-label="${escapeHtml(site.title)} 首页">
          ${escapeHtml(site.title)}<span class="brand-dot">.</span>
        </a>
        <p class="footer-note">${escapeHtml(site.footerNote || '慢慢写，认真生活。')}</p>
      </div>
      <div class="footer-grid">
        <div class="footer-col footer-about">
          <p class="footer-kicker">// 关于这条频道</p>
          <p>${escapeHtml(site.description)}</p>
        </div>
        <div class="footer-col">
          <p class="footer-kicker">// 频道切换</p>
          <ul>
            <li><a href="${escapeHtml(home)}">首页 ${icon('arrow-right')}</a></li>
            <li><a href="${escapeHtml(archive)}">全部文章 ${icon('arrow-right')}</a></li>
            <li><a href="${escapeHtml(tags)}">标签索引 ${icon('arrow-right')}</a></li>
            <li><a href="${escapeHtml(about)}">关于本站 ${icon('arrow-right')}</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <p class="footer-kicker">// 保持在线</p>
          <ul>${links}</ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© ${ctx.year} ${escapeHtml(site.author)} · 字句归作者所有</span>
        <span class="footer-made">HAND-CODED WITH HTML / CSS / JS <span class="footer-dot">·</span> 无跟踪 / 无广告</span>
      </div>
    </div>
  </footer>`;
}

function searchDialog(ctx) {
  return `<dialog class="search-dialog" id="search-dialog" aria-labelledby="search-title" data-search-base="${escapeHtml(withBase(ctx.basePath, '/search.json'))}">
    <div class="search-panel">
      <div class="search-bar">
        <h2 class="sr-only" id="search-title">搜索文章</h2>
        <label class="search-field" for="search-input">
          ${icon('search')}
          <input id="search-input" type="search" placeholder="搜索标题、标签或正文…" autocomplete="off" spellcheck="false" enterkeyhint="search">
        </label>
        <button type="button" class="search-close" data-search-close aria-label="关闭搜索">${icon('close')}<kbd>Esc</kbd></button>
      </div>
      <div class="search-body">
        <p class="search-status" id="search-status" role="status" aria-live="polite">输入关键词，检索频道归档。</p>
        <ul class="search-results" id="search-results"></ul>
      </div>
      <div class="search-foot">
        <span>↑ ↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span>
      </div>
    </div>
  </dialog>`;
}

/**
 * The document shell shared by every page.
 */
export function layout(ctx, options) {
  const { site, basePath } = ctx;
  const view = { ...ctx, nav: options.nav || 'none' };
  const pageTitle = options.title
    ? `${options.title} · ${site.title}`
    : `${site.title} · ${site.tagline}`;
  const description = options.description || site.description;
  const canonical = `${site.url}${options.canonicalPath}`;
  const styleHref = withBase(basePath, '/assets/main.css');
  const scriptHref = withBase(basePath, '/assets/main.js');
  const feedHref = withBase(basePath, '/feed.xml');
  const iconHref = withBase(basePath, '/favicon.svg');
  const manifestHref = withBase(basePath, '/site.webmanifest');
  const home = withBase(basePath, '/');
  const ogImagePath = options.ogImage || site.ogImage || '/images/og-cover.svg';
  const ogImage = /^https?:\/\//i.test(ogImagePath) ? ogImagePath : `${site.url}${withBase(basePath, ogImagePath)}`;
  const ogType = options.ogType || 'website';
  const bootScript = "(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('clattle-theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.setAttribute('data-theme',t)}catch(e){}})();";
  const articleMeta = options.published
    ? `<meta property="article:published_time" content="${escapeHtml(options.published)}">
    ${options.tags?.length ? `<meta property="article:tag" content="${escapeHtml(options.tags[0])}">` : ''}`
    : '';

  return `<!doctype html>
<html lang="${escapeHtml(site.lang || 'zh-CN')}" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="${escapeHtml(site.author)}">
  <meta name="generator" content="dsh.blog static site generator">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#0d0e10">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(iconHref)}">
  <link rel="manifest" href="${escapeHtml(manifestHref)}">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.title)} · RSS" href="${escapeHtml(feedHref)}">
  <meta property="og:type" content="${escapeHtml(ogType)}">
  <meta property="og:site_name" content="${escapeHtml(site.title)}">
  <meta property="og:title" content="${escapeHtml(options.title ? `${options.title} · ${site.title}` : `${site.title} · ${site.tagline}`)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:locale" content="zh_CN">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(options.title || `${site.title} · ${site.tagline}`)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImage)}">
  ${articleMeta}
  <script>${bootScript}</script>
  <link rel="stylesheet" href="${escapeHtml(styleHref)}">
  ${options.extraHead || ''}
</head>
<body class="kind-${escapeHtml(options.kind || 'page')}${view.nav === 'home' ? ' is-home' : ''}">
  <a class="skip-link" href="#main">跳到正文</a>
  ${header(view)}
  <main id="main">
    ${options.body}
  </main>
  ${footer(ctx)}
  ${searchDialog(ctx)}
  <script src="${escapeHtml(scriptHref)}" defer></script>
</body>
</html>
`;
}

export { coverSrc };
