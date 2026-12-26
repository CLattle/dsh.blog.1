import { escapeHtml } from './core.mjs';
import {
  asterisk,
  coverSrc,
  icon,
  layout,
  postMeta,
  tagLinks,
  withBase,
} from './layout.mjs';

/* ------------------------------------------------------------------ */
/* Shared fragments                                                     */
/* ------------------------------------------------------------------ */

function sectionHead({ index, title, en, moreHref, moreLabel = '全部文章' }) {
  return `<div class="section-head">
    <div class="section-head-main">
      <span class="section-index" aria-hidden="true">${escapeHtml(index)}</span>
      <h2>${escapeHtml(title)}</h2>
      <span class="section-en" aria-hidden="true">${escapeHtml(en)}</span>
    </div>
    ${moreHref ? `<a class="section-more" href="${escapeHtml(moreHref)}">${escapeHtml(moreLabel)} ${icon('arrow-right')}</a>` : ''}
  </div>`;
}

function pageHero({ eyebrow, title, en, lead, meta = '' }) {
  return `<header class="page-hero wrap">
    <span class="page-hero-ghost" aria-hidden="true">${escapeHtml(en)}</span>
    <div class="page-hero-top">
      <span class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span>${escapeHtml(eyebrow)}</span>
      <span class="page-hero-en" aria-hidden="true">${escapeHtml(en)}</span>
    </div>
    <h1 class="page-hero-title">${escapeHtml(title)}</h1>
    ${lead ? `<p class="page-hero-lead">${escapeHtml(lead)}</p>` : ''}
    ${meta}
  </header>`;
}

function postRow(post, ctx, index) {
  const number = String(index).padStart(2, '0');
  return `<article class="post-row" data-reveal>
    <span class="post-index" aria-hidden="true">${number}</span>
    <div class="post-row-main">
      ${postMeta(post)}
      <h3 class="post-row-title"><a href="${escapeHtml(post.url)}">${escapeHtml(post.title)}</a></h3>
      ${post.summary ? `<p class="post-row-summary">${escapeHtml(post.summary)}</p>` : ''}
      ${tagLinks(post, ctx, 'tag-list post-row-tags')}
    </div>
    <div class="post-row-side">
      <a class="arrow-button" href="${escapeHtml(post.url)}" aria-label="阅读《${escapeHtml(post.title)}》" tabindex="-1">${icon('arrow-up-right')}</a>
    </div>
  </article>`;
}

function tocMarkup(items) {
  if (!items?.length) return '';
  const list = items.map((item) => `<li class="toc-item toc-h${item.level}"><a href="#${encodeURIComponent(item.id)}">${escapeHtml(item.text)}</a></li>`).join('');
  return `<ol class="toc-list">${list}</ol>`;
}

function yearFromDate(dateString) {
  return String(dateString || '').slice(0, 4);
}

function formatWordCount(total) {
  if (!total) return '0';
  if (total < 1000) return String(total);
  const rounded = Math.round(total / 100) * 100;
  return `${rounded.toLocaleString('en-US')}+`;
}

/* ------------------------------------------------------------------ */
/* Home                                                                 */
/* ------------------------------------------------------------------ */

export function renderHome(ctx) {
  const { site, basePath, posts } = ctx;
  const archive = withBase(basePath, '/archive/');
  const about = withBase(basePath, '/about/');
  const tagsUrl = withBase(basePath, '/tags/');
  const featured = posts.find((post) => post.featured) || posts[0] || null;
  const rest = featured ? posts.filter((post) => post.slug !== featured.slug) : [];
  const totalWords = posts.reduce((total, post) => total + (post.stats?.words || 0), 0);
  const updated = posts[0]?.date.short || '';

  const hero = `<section class="hero wrap" aria-labelledby="hero-title">
    <span class="hero-ghost" aria-hidden="true">SIGNAL<br>ZERO</span>
    <span class="hero-sticker hero-sticker--a" aria-hidden="true">CH.07<br>ON AIR</span>
    <span class="hero-sticker hero-sticker--b" aria-hidden="true">KEEP<br>IT LOUD</span>
    <div class="hero-top">
      <span class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span>${escapeHtml(site.tagline)}</span>
      <span class="hero-edition" aria-hidden="true">NEW ERIDU // STREET FIELD NOTES · VOL. ${escapeHtml(String(yearFromDate(posts[0]?.date.raw) || ctx.year))}</span>
    </div>
    <div class="hero-body">
      <h1 class="hero-title" id="hero-title">
        <span class="hero-line">把日子写成</span>
        <span class="hero-line">可以<span class="hero-accent">重读</span>的</span>
        <span class="hero-line hero-line--last">句子<span class="hero-period">。</span></span>
      </h1>
      <span class="hero-vertical" aria-hidden="true">HOLLOW FIELD NOTES — LIVE FROM NEW ERIDU — EST. ${escapeHtml(String(yearFromDate(posts[0]?.date.raw) || ctx.year))}</span>
      <div class="hero-ornament" aria-hidden="true">${asterisk('hero-star')}<span class="hero-ornament-no">07</span></div>
    </div>
    <div class="hero-foot">
      <p class="hero-lead">这里没有算法和热搜，只有关于代码、书与日常的诚实记录。把频道调慢一点，在城市的噪音里，留一块认真写字的地方。</p>
      <div class="hero-aside">
        <div class="hero-actions">
          <a class="button button-solid" href="#latest">开始阅读 ${icon('arrow-down')}</a>
          <a class="quiet-link" href="${escapeHtml(about)}">先认识一下我 ${icon('arrow-right')}</a>
        </div>
        <p class="hero-stats">${posts.length} 篇文章 <span class="dot" aria-hidden="true">·</span> 约 ${escapeHtml(formatWordCount(totalWords))} 字${updated ? ` <span class="dot" aria-hidden="true">·</span> 更新于 ${escapeHtml(updated)}` : ''}</p>
      </div>
    </div>
  </section>`;

  let latestBody;
  if (featured) {
    const cover = coverSrc(ctx, featured.cover);
    const featuredMarkup = `<article class="featured" data-reveal>
      <a class="featured-art" href="${escapeHtml(featured.url)}" tabindex="-1" aria-hidden="true">
        ${cover
    ? `<img src="${escapeHtml(cover)}" alt="" width="1600" height="1000" loading="eager" decoding="async">`
    : `<span class="cover-placeholder">${asterisk('placeholder-star')}</span>`}
        <span class="featured-tag">${escapeHtml(featured.category)}</span>
      </a>
      <div class="featured-body">
        ${postMeta(featured)}
        <h3 class="featured-title"><a href="${escapeHtml(featured.url)}">${escapeHtml(featured.title)}</a></h3>
        ${featured.summary ? `<p class="featured-summary">${escapeHtml(featured.summary)}</p>` : ''}
        <div class="featured-foot">
          ${tagLinks(featured, ctx, 'tag-list')}
          <a class="read-more" href="${escapeHtml(featured.url)}">继续阅读 <span class="read-more-arrow">${icon('arrow-right')}</span></a>
        </div>
      </div>
    </article>`;
    const rows = rest.map((post, i) => postRow(post, ctx, i + 2)).join('');
    latestBody = `${featuredMarkup}${rows ? `<div class="post-list">${rows}</div>` : ''}`;
  } else {
    latestBody = `<div class="empty-state" data-reveal>这里暂时还没有文章。写下第一篇，让这块地方开始生长。</div>`;
  }

  const latest = `<section class="latest section wrap" id="latest" aria-labelledby="latest-heading">
    <div class="section-head-wrap" id="latest-heading">
      ${sectionHead({ index: '01', title: '最新文章', en: 'FRESH SIGNAL // LATEST DROP', moreHref: archive, moreLabel: '全部文章' })}
    </div>
    ${latestBody}
  </section>`;

  const interlude = `<section class="interlude" aria-label="写在页间">
    <div class="wrap interlude-inner" data-reveal>
      <span class="interlude-ornament" aria-hidden="true">${asterisk('interlude-star')}</span>
      <span class="interlude-kicker" aria-hidden="true">// INTERMISSION — 频道间歇</span>
      <p class="interlude-text">在喧闹的世界里，<br>留一块安静的地方，<em>认真说话。</em></p>
      <p class="interlude-en" aria-hidden="true">TUNE OUT THE NOISE. KEEP THE SIGNAL.</p>
    </div>
  </section>`;

  const tagCloud = ctx.tags?.length
    ? `<section class="home-tags section wrap" aria-labelledby="home-tags-heading">
        <div id="home-tags-heading">
          ${sectionHead({ index: '02', title: '标签索引', en: 'SCAN THE FREQUENCIES', moreHref: tagsUrl, moreLabel: '全部标签' })}
        </div>
        <div class="tag-cloud">
          ${ctx.tags.map((tag) => `<a class="tag-cloud-item" href="${escapeHtml(ctx.tagHref(tag))}" data-reveal><span class="tag-hash" aria-hidden="true">#</span>${escapeHtml(tag.name)}<sup>${tag.count}</sup></a>`).join('')}
        </div>
      </section>`
    : '';

  return layout(ctx, {
    title: '',
    description: site.description,
    canonicalPath: withBase(basePath, '/'),
    kind: 'home',
    nav: 'home',
    body: `${hero}${latest}${interlude}${tagCloud}`,
  });
}

/* ------------------------------------------------------------------ */
/* Post                                                                 */
/* ------------------------------------------------------------------ */

export function renderPost(ctx, post, { newer = null, older = null } = {}) {
  const { site, basePath } = ctx;
  const archive = withBase(basePath, '/archive/');
  const home = withBase(basePath, '/');
  const cover = coverSrc(ctx, post.cover);
  const hasToc = post.toc && post.toc.length >= 2;
  const canonical = `${site.url}${post.url}`;
  const imagePath = cover ? (/^https?:\/\//i.test(cover) ? cover : `${site.url}${cover}`) : `${site.url}${withBase(basePath, '/images/og-cover.svg')}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.summary || site.description,
    datePublished: post.date.iso,
    dateModified: post.date.iso,
    inLanguage: site.lang || 'zh-CN',
    author: { '@type': 'Person', name: post.author || site.author },
    publisher: { '@type': 'Person', name: site.author },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    image: imagePath,
    keywords: (post.tags || []).join(', '),
  };
  const extraHead = `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`;

  const tocSide = hasToc
    ? `<aside class="toc-side" aria-label="文章目录">
        <p class="toc-title">目录 <span aria-hidden="true">Contents</span></p>
        ${tocMarkup(post.toc)}
      </aside>`
    : '';
  const tocMobile = hasToc
    ? `<details class="toc-mobile">
        <summary>本文目录 <span aria-hidden="true">Contents</span>${icon('arrow-down')}</summary>
        ${tocMarkup(post.toc)}
      </details>`
    : '';

  const navLink = (target, side, label) => {
    if (!target) return `<span class="post-nav-spacer" aria-hidden="true"></span>`;
    return `<a class="post-nav-link post-nav-${side}" href="${escapeHtml(target.url)}">
      <span class="post-nav-label">${label}</span>
      <span class="post-nav-title">${escapeHtml(target.title)}</span>
    </a>`;
  };
  const postNav = (newer || older)
    ? `<nav class="post-nav" aria-label="相邻文章">
        ${navLink(newer, 'prev', `${icon('arrow-left')} 上一篇`)}
        ${navLink(older, 'next', `下一篇 ${icon('arrow-right')}`)}
      </nav>`
    : '';

  const body = `<article class="post wrap">
    <header class="post-header">
      <div class="post-topline">
        <a class="back-link" href="${escapeHtml(archive)}">${icon('arrow-left')} 全部文章</a>
        <span class="post-cat">${escapeHtml(post.category)}</span>
      </div>
      <h1 class="post-title">${escapeHtml(post.title)}</h1>
      ${post.subtitle ? `<p class="post-subtitle">${escapeHtml(post.subtitle)}</p>` : ''}
      ${post.summary ? `<p class="post-lead">${escapeHtml(post.summary)}</p>` : ''}
      <div class="post-byline">
        ${postMeta(post)}
        <span class="post-byline-author">文 / ${escapeHtml(post.author || site.author)}</span>
      </div>
    </header>
    ${cover ? `<figure class="post-cover" data-reveal>
      <img src="${escapeHtml(cover)}" alt="${escapeHtml(post.coverAlt || `${post.title} 封面插画`)}" width="1600" height="1000" decoding="async">
      <figcaption class="cover-caption" aria-hidden="true"><span>FIELD ART / ${escapeHtml(post.category)}</span><span>FILE // ${escapeHtml(post.date.compact)}</span></figcaption>
    </figure>` : ''}
    <div class="post-grid${hasToc ? ' has-toc' : ''}">
      <div class="article-wrap">
        ${tocMobile}
        <div class="prose">${post.html}</div>
        <footer class="post-footer">
          <div class="post-end" aria-hidden="true">${asterisk('post-end-star')}</div>
          <p class="post-end-note"><span aria-hidden="true">// END OF SIGNAL //</span> 感谢你读到这里。</p>
          <div class="post-footer-tags">
            <span class="kicker">FILE INDEX // 主题</span>
            ${tagLinks(post, ctx, 'post-tags')}
          </div>
        </footer>
      </div>
      ${tocSide}
    </div>
    ${postNav}
    <p class="post-back"><a class="quiet-link" href="${escapeHtml(home)}">${icon('arrow-left')} 回到首页</a><span class="dot" aria-hidden="true">·</span><a class="quiet-link" href="${escapeHtml(archive)}">翻翻全部文章</a></p>
  </article>`;

  return layout(ctx, {
    title: post.title,
    description: post.summary || site.description,
    canonicalPath: post.url,
    kind: 'post',
    nav: 'archive',
    ogType: 'article',
    ogImage: cover || '/images/og-cover.svg',
    published: post.date.iso,
    tags: post.tags,
    extraHead,
    body,
  });
}

/* ------------------------------------------------------------------ */
/* Archive & tags                                                       */
/* ------------------------------------------------------------------ */

export function renderArchive(ctx) {
  const { posts, basePath } = ctx;
  const years = [];
  for (const post of posts) {
    const year = post.date.year;
    let group = years.find((item) => item.year === year);
    if (!group) {
      group = { year, posts: [] };
      years.push(group);
    }
    group.posts.push(post);
  }
  const groups = years.map((group) => `<section class="archive-year" data-reveal aria-label="${escapeHtml(group.year)} 年">
    <div class="archive-year-head">
      <h2>${escapeHtml(group.year)}</h2>
      <span>${escapeHtml(String(group.year))} · ${group.posts.length} 篇</span>
    </div>
    <ol class="archive-list">
      ${group.posts.map((post) => `<li class="archive-row">
        <a class="archive-link" href="${escapeHtml(post.url)}">
          <time class="archive-date" datetime="${post.date.iso}">${post.date.month}.${post.date.day}</time>
          <span class="archive-info">
            <span class="archive-title">${escapeHtml(post.title)}</span>
            <span class="archive-sub">${escapeHtml(post.category)}${post.tags.length ? ` · ${post.tags.map((tag) => `#${escapeHtml(tag)}`).join(' ')}` : ''}</span>
          </span>
          <span class="archive-meta">${post.stats.minutes} 分钟</span>
          <span class="archive-arrow" aria-hidden="true">${icon('arrow-up-right')}</span>
        </a>
      </li>`).join('')}
    </ol>
  </section>`).join('');

  const header = pageHero({
    eyebrow: '全部文章',
    title: '文章归档',
    en: 'THE ARCHIVE',
    lead: `按时间倒序，收录了这里写下的每一篇。慢慢翻，不着急。`,
    meta: `<dl class="page-stats">
      <div><dt>文章</dt><dd>${posts.length}</dd></div>
      <div><dt>年份</dt><dd>${years.length}</dd></div>
      <div><dt>标签</dt><dd>${ctx.tags.length}</dd></div>
    </dl>`,
  });
  const body = `${header}<div class="archive wrap">${groups || '<div class="empty-state">还没有文章。</div>'}</div>`;
  return layout(ctx, {
    title: '文章归档',
    description: `文章归档：${ctx.site.title} 的全部文章，按时间倒序排列。`,
    canonicalPath: withBase(basePath, '/archive/'),
    kind: 'archive',
    nav: 'archive',
    body,
  });
}

export function renderTagsIndex(ctx) {
  const { tags, posts, basePath } = ctx;
  const header = pageHero({
    eyebrow: '标签索引',
    title: '按主题，慢慢找',
    en: 'TAGS & TOPICS',
    lead: `把散落的文章按关键词串起来。一共 ${tags.length} 个标签，${posts.length} 篇文章。`,
  });
  const cards = tags.map((tag, index) => `<a class="tag-card" href="${escapeHtml(ctx.tagHref(tag))}" data-reveal>
    <span class="tag-card-no" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
    <span class="tag-card-name"><span class="tag-hash" aria-hidden="true">#</span>${escapeHtml(tag.name)}</span>
    <span class="tag-card-count">${tag.count} 篇文章</span>
    <span class="tag-card-arrow" aria-hidden="true">${icon('arrow-up-right')}</span>
  </a>`).join('');
  const body = `${header}<div class="tags-index wrap">${cards || '<div class="empty-state">还没有标签。</div>'}</div>`;
  return layout(ctx, {
    title: '全部标签',
    description: `${ctx.site.title} 的全部标签索引。`,
    canonicalPath: withBase(basePath, '/tags/'),
    kind: 'tags',
    nav: 'tags',
    body,
  });
}

export function renderTag(ctx, tag) {
  const header = pageHero({
    eyebrow: '标签',
    title: `#${tag.name}`,
    en: 'A TOPIC, GATHERED',
    lead: `「${tag.name}」下共有 ${tag.count} 篇文章。`,
  });
  const list = tag.posts.map((post, index) => postRow(post, ctx, index + 1)).join('');
  const others = ctx.tags.filter((item) => item.name !== tag.name);
  const otherLinks = others.length
    ? `<div class="tag-siblings wrap">
        <p class="kicker">换个标签看看</p>
        <div class="tag-cloud">
          ${others.map((item) => `<a class="tag-cloud-item" href="${escapeHtml(ctx.tagHref(item))}"><span class="tag-hash" aria-hidden="true">#</span>${escapeHtml(item.name)}<sup>${item.count}</sup></a>`).join('')}
        </div>
      </div>`
    : '';
  const body = `${header}<section class="tag-posts wrap" aria-label="标签文章列表"><div class="post-list">${list || '<div class="empty-state">这个标签下暂时还没有文章。</div>'}</div></section>${otherLinks}`;
  return layout(ctx, {
    title: `#${tag.name}`,
    description: `标签「${tag.name}」下的全部文章。`,
    canonicalPath: tag.url,
    kind: 'tag',
    nav: 'tags',
    body,
  });
}

/* ------------------------------------------------------------------ */
/* Standalone pages & 404                                               */
/* ------------------------------------------------------------------ */

export function renderPage(ctx, page) {
  const hasToc = page.toc && page.toc.length >= 2;
  const header = `<header class="page-hero wrap">
    <span class="page-hero-ghost" aria-hidden="true">${escapeHtml(page.eyebrowEn || 'ABOUT THIS CORNER')}</span>
    <div class="page-hero-top">
      <span class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span>${escapeHtml(page.eyebrow || '关于')}</span>
      <span class="page-hero-en" aria-hidden="true">${escapeHtml(page.eyebrowEn || 'ABOUT THIS CORNER')}</span>
    </div>
    <h1 class="page-hero-title">${escapeHtml(page.title)}</h1>
    ${page.summary ? `<p class="page-hero-lead">${escapeHtml(page.summary)}</p>` : ''}
  </header>`;
  const tocAside = hasToc
    ? `<aside class="toc-side toc-side-page" aria-label="本页目录">
        <p class="toc-title">目录 <span aria-hidden="true">Contents</span></p>
        ${tocMarkup(page.toc)}
      </aside>`
    : '';
  const tocMobile = hasToc
    ? `<details class="toc-mobile">
        <summary>本页目录 <span aria-hidden="true">Contents</span>${icon('arrow-down')}</summary>
        ${tocMarkup(page.toc)}
      </details>`
    : '';
  const body = `<article class="page-article wrap">
    ${header}
    <div class="page-grid${hasToc ? ' has-toc' : ''}">
      <div class="page-content">
        ${tocMobile}
        <div class="prose">${page.html}</div>
      </div>
      ${tocAside}
    </div>
    <div class="page-end" aria-hidden="true">${asterisk('page-end-star')}</div>
  </article>`;
  return layout(ctx, {
    title: page.title,
    description: page.summary || ctx.site.description,
    canonicalPath: page.url,
    kind: 'page',
    nav: page.slug === 'about' ? 'about' : 'page',
    body,
  });
}

export function render404(ctx) {
  const home = withBase(ctx.basePath, '/');
  const archive = withBase(ctx.basePath, '/archive/');
  const body = `<section class="not-found wrap">
    <p class="eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span>LOST SIGNAL // 404</p>
    <div class="not-found-code" aria-hidden="true">
      <span>4</span><span class="not-found-star">${asterisk('not-found-star-svg')}</span><span>4</span>
    </div>
    <h1>信号在这里断了。</h1>
    <p class="not-found-text">这一页可能被移走、改了名字，或者从未来得及写下。<br>把频道重新调回首页，或者去归档里随便翻翻。</p>
    <div class="not-found-actions">
      <a class="button button-solid" href="${escapeHtml(home)}">回到首页 ${icon('arrow-right')}</a>
      <a class="quiet-link" href="${escapeHtml(archive)}">翻翻全部文章 ${icon('arrow-right')}</a>
    </div>
  </section>`;
  return layout(ctx, {
    title: '页面没有找到',
    description: '这一页走丢了。回到首页继续阅读。',
    canonicalPath: withBase(ctx.basePath, '/404.html'),
    kind: 'not-found',
    nav: 'none',
    body,
  });
}
