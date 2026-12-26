/* ==========================================================================
   Clattle. — small interactions, hand-written, no dependencies
   Theme toggle · mobile nav · scroll reveal · reading progress · TOC spy · search
   ========================================================================== */

(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var $ = function (selector, scope) { return (scope || doc).querySelector(selector); };
  var $$ = function (selector, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(selector)); };
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  /* ------------------------------------------------------------------------
     Theme
     ------------------------------------------------------------------------ */

  var THEME_KEY = 'clattle-theme';
  var themeToggle = $('[data-theme-toggle]');

  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme, persist) {
    root.setAttribute('data-theme', theme);
    if (persist) {
      try { localStorage.setItem(THEME_KEY, theme); } catch (error) { /* private mode */ }
    }
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#171612' : '#f3eee3');
    if (themeToggle) {
      var label = theme === 'dark' ? '切换到浅色模式' : '切换到深色模式';
      themeToggle.setAttribute('aria-label', label);
      themeToggle.setAttribute('title', label);
    }
  }

  applyTheme(currentTheme(), false);

  if (themeToggle) {
    themeToggle.addEventListener('click', function () {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
    });
  }

  // Follow the system preference only while the reader has not picked one.
  if (window.matchMedia) {
    var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
    var onSystemChange = function (event) {
      var saved = null;
      try { saved = localStorage.getItem(THEME_KEY); } catch (error) { /* ignore */ }
      if (saved !== 'light' && saved !== 'dark') applyTheme(event.matches ? 'dark' : 'light', false);
    };
    if (typeof systemDark.addEventListener === 'function') systemDark.addEventListener('change', onSystemChange);
    else if (typeof systemDark.addListener === 'function') systemDark.addListener(onSystemChange);
  }

  /* ------------------------------------------------------------------------
     Mobile navigation
     ------------------------------------------------------------------------ */

  var header = $('.site-header');
  var navToggle = $('[data-nav-toggle]');
  var nav = $('#site-nav');

  function setNav(open) {
    if (!header || !navToggle) return;
    header.classList.toggle('nav-open', open);
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    navToggle.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
  }

  if (header && navToggle && nav) {
    navToggle.addEventListener('click', function () {
      setNav(!header.classList.contains('nav-open'));
    });
    nav.addEventListener('click', function (event) {
      if (event.target.closest && event.target.closest('a')) setNav(false);
    });
    doc.addEventListener('click', function (event) {
      if (!header.classList.contains('nav-open')) return;
      if (event.target.closest && event.target.closest('.site-header')) return;
      setNav(false);
    });
    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && header.classList.contains('nav-open')) {
        setNav(false);
        navToggle.focus();
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 880 && header.classList.contains('nav-open')) setNav(false);
    });
  }

  /* ------------------------------------------------------------------------
     Sticky header state + reading progress
     ------------------------------------------------------------------------ */

  var progressBar = $('[data-progress-bar]');
  var scrollTick = false;

  function updateScrollUI() {
    scrollTick = false;
    var y = window.scrollY || window.pageYOffset || 0;
    if (header) header.classList.toggle('is-scrolled', y > 8);
    if (progressBar) {
      var docHeight = doc.documentElement.scrollHeight;
      var max = Math.max(0, docHeight - window.innerHeight);
      var ratio = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }
  }

  function onScroll() {
    if (scrollTick) return;
    scrollTick = true;
    window.requestAnimationFrame(updateScrollUI);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  updateScrollUI();

  /* ------------------------------------------------------------------------
     Scroll reveal
     ------------------------------------------------------------------------ */

  var revealItems = $$('[data-reveal]');

  if (revealItems.length && 'IntersectionObserver' in window && !motionQuery.matches) {
    var revealObserver = new IntersectionObserver(function (entries, observer) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.01 });

    revealItems.forEach(function (el) {
      el.classList.add('reveal');
      revealObserver.observe(el);
    });
  }

  /* ------------------------------------------------------------------------
     Table of contents — active heading
     ------------------------------------------------------------------------ */

  var tocLinks = $$('.toc-side .toc-list a, .toc-mobile .toc-list a');

  if (tocLinks.length) {
    var linksById = {};
    var headingIds = [];

    tocLinks.forEach(function (link) {
      var href = link.getAttribute('href') || '';
      if (href.charAt(0) !== '#') return;
      var id = href.slice(1);
      try { id = decodeURIComponent(id); } catch (error) { /* keep as-is */ }
      var heading = doc.getElementById(id);
      if (!heading) return;
      link.setAttribute('data-toc-target', id);
      if (!linksById[id]) { linksById[id] = []; headingIds.push(id); }
      linksById[id].push(link);
    });

    var setTocActive = function (id) {
      tocLinks.forEach(function (link) {
        link.classList.toggle('is-active', Boolean(id) && link.getAttribute('data-toc-target') === id);
      });
    };

    var tocTick = false;
    var updateToc = function () {
      tocTick = false;
      if (!headingIds.length) return;
      var offset = 128;
      var current = null;
      for (var i = 0; i < headingIds.length; i += 1) {
        var el = doc.getElementById(headingIds[i]);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= offset) current = headingIds[i];
        else break;
      }
      var atBottom = window.innerHeight + (window.scrollY || 0) >= doc.documentElement.scrollHeight - 4;
      if (atBottom) current = headingIds[headingIds.length - 1];
      setTocActive(current);
    };

    var onTocScroll = function () {
      if (tocTick) return;
      tocTick = true;
      window.requestAnimationFrame(updateToc);
    };

    window.addEventListener('scroll', onTocScroll, { passive: true });
    window.addEventListener('resize', onTocScroll, { passive: true });
    updateToc();

    $$('.toc-mobile .toc-list a').forEach(function (link) {
      link.addEventListener('click', function () {
        var details = link.closest('details');
        if (details) window.setTimeout(function () { details.removeAttribute('open'); }, 0);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Search
     ------------------------------------------------------------------------ */

  var dialog = $('#search-dialog');
  var searchInput = $('#search-input');
  var resultsEl = $('#search-results');
  var statusEl = $('#search-status');

  if (dialog && searchInput && resultsEl && statusEl) {
    var searchTriggers = $$('[data-search-open]');
    var searchDataUrl = dialog.getAttribute('data-search-base') || '/search.json';
    var searchData = null;
    var searchPromise = null;
    var activeIndex = -1;
    var currentResults = [];
    var lastTrigger = null;

    var setStatus = function (text) { statusEl.textContent = text; };

    var loadIndex = function () {
      if (searchData) return Promise.resolve(searchData);
      if (!searchPromise) {
        searchPromise = fetch(searchDataUrl, { headers: { Accept: 'application/json' } })
          .then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
          })
          .then(function (data) {
            searchData = Array.isArray(data) ? data : [];
            return searchData;
          })
          .catch(function (error) {
            searchPromise = null;
            throw error;
          });
      }
      return searchPromise;
    };

    var normalize = function (value) { return String(value || '').toLowerCase(); };

    var escapeRegExp = function (value) {
      return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    };

    var appendHighlighted = function (parent, text, terms) {
      var source = String(text || '');
      if (!terms.length) {
        parent.appendChild(doc.createTextNode(source));
        return;
      }
      var sorted = terms.slice().sort(function (a, b) { return b.length - a.length; });
      var pattern;
      try {
        pattern = new RegExp(sorted.map(escapeRegExp).join('|'), 'gi');
      } catch (error) {
        parent.appendChild(doc.createTextNode(source));
        return;
      }
      var cursor = 0;
      var match = pattern.exec(source);
      while (match !== null) {
        if (match.index > cursor) parent.appendChild(doc.createTextNode(source.slice(cursor, match.index)));
        var mark = doc.createElement('mark');
        mark.textContent = match[0];
        parent.appendChild(mark);
        cursor = pattern.lastIndex;
        if (match[0].length === 0) pattern.lastIndex += 1;
        match = pattern.exec(source);
      }
      if (cursor < source.length) parent.appendChild(doc.createTextNode(source.slice(cursor)));
    };

    var linksInResults = function () { return $$('.search-result a', resultsEl); };

    var setActive = function (index) {
      var links = linksInResults();
      if (!links.length) { activeIndex = -1; return; }
      var next = ((index % links.length) + links.length) % links.length;
      activeIndex = next;
      links.forEach(function (link, i) {
        link.classList.toggle('is-active', i === activeIndex);
      });
      var active = links[activeIndex];
      if (active && typeof active.scrollIntoView === 'function') {
        active.scrollIntoView({ block: 'nearest', behavior: motionQuery.matches ? 'auto' : 'smooth' });
      }
    };

    var setResults = function (results, terms, emptyMessage) {
      resultsEl.textContent = '';
      currentResults = results;
      activeIndex = -1;
      if (!results.length) {
        var emptyLi = doc.createElement('li');
        emptyLi.className = 'search-empty';
        emptyLi.textContent = emptyMessage || '没有找到相关文章。';
        resultsEl.appendChild(emptyLi);
        return;
      }
      var fragment = doc.createDocumentFragment();
      results.forEach(function (result, index) {
        var item = result.item;
        var li = doc.createElement('li');
        li.className = 'search-result';
        var a = doc.createElement('a');
        a.href = item.url || '#';
        a.tabIndex = -1;
        a.setAttribute('data-result-index', String(index));

        var meta = doc.createElement('span');
        meta.className = 'search-result-meta';
        appendHighlighted(meta, (item.category || '笔记') + ' · ' + (item.date || '') + ' · ' + (item.minutes || 1) + ' 分钟阅读', terms);

        var title = doc.createElement('span');
        title.className = 'search-result-title';
        appendHighlighted(title, item.title || '', terms);

        a.appendChild(meta);
        a.appendChild(title);

        if (result.snippet) {
          var summary = doc.createElement('span');
          summary.className = 'search-result-summary';
          appendHighlighted(summary, result.snippet, terms);
          a.appendChild(summary);
        }

        a.addEventListener('mouseenter', function () { setActive(index); });
        li.appendChild(a);
        fragment.appendChild(li);
      });
      resultsEl.appendChild(fragment);
    };

    var pickSnippet = function (item, terms) {
      var text = item.text || '';
      var summary = item.summary || '';
      var sources = [summary, text];
      for (var s = 0; s < sources.length; s += 1) {
        var source = sources[s];
        if (!source) continue;
        var lower = source.toLowerCase();
        var pos = -1;
        for (var t = 0; t < terms.length; t += 1) {
          var at = lower.indexOf(terms[t]);
          if (at !== -1 && (pos === -1 || at < pos)) pos = at;
        }
        if (pos !== -1) {
          var start = Math.max(0, pos - 36);
          var end = Math.min(source.length, pos + 96);
          return (start > 0 ? '…' : '') + source.slice(start, end).trim() + (end < source.length ? '…' : '');
        }
      }
      var base = summary || text;
      return base.length > 120 ? base.slice(0, 120).trim() + '…' : base;
    };

    var showRecent = function () {
      setStatus('最近写下的几篇。');
      setResults(searchData.slice(0, 6).map(function (item) {
        return { item: item, snippet: item.summary || '' };
      }), [], '');
    };

    var runSearch = function () {
      var raw = searchInput.value.trim();
      if (!searchData) {
        loadIndex().then(function () {
          if (dialog.open || root.classList.contains('search-open')) runSearch();
        }).catch(function () {
          setStatus('搜索索引暂时没有加载成功，请稍后再试。');
        });
        return;
      }
      var terms = normalize(raw).split(/\s+/).filter(Boolean);
      if (!terms.length) { showRecent(); return; }

      var matched = [];
      searchData.forEach(function (item, order) {
        var title = normalize(item.title);
        var tags = normalize((item.tags || []).join(' '));
        var category = normalize(item.category || '');
        var summary = normalize(item.summary || '');
        var text = normalize(item.text || '');
        var haystack = title + ' ' + tags + ' ' + category + ' ' + summary + ' ' + text;
        var ok = terms.every(function (term) { return haystack.indexOf(term) !== -1; });
        if (!ok) return;
        var score = 0;
        terms.forEach(function (term) {
          if (title.indexOf(term) !== -1) score += 10;
          if (tags.indexOf(term) !== -1) score += 4;
          if (category.indexOf(term) !== -1) score += 3;
          if (summary.indexOf(term) !== -1) score += 2;
          if (text.indexOf(term) !== -1) score += 1;
        });
        matched.push({ item: item, order: order, score: score });
      });

      matched.sort(function (a, b) { return b.score - a.score || a.order - b.order; });
      var top = matched.slice(0, 30).map(function (entry) {
        return { item: entry.item, snippet: pickSnippet(entry.item, terms) };
      });

      if (!top.length) {
        setStatus('没有找到与「' + raw + '」相关的文章。换个关键词试试。');
        setResults([], terms, '也可以去「文章归档」里慢慢翻。');
      } else {
        setStatus('找到 ' + matched.length + ' 篇与「' + raw + '」相关的文章。');
        setResults(top, terms, '');
      }
    };

    var openSearch = function (trigger) {
      lastTrigger = trigger || null;
      searchInput.value = '';
      searchInput.setAttribute('aria-expanded', 'true');
      resultsEl.textContent = '';
      currentResults = [];
      activeIndex = -1;
      setStatus('输入关键词，在旧笔记里翻一翻。');
      try {
        if (typeof dialog.showModal === 'function') {
          if (!dialog.open) dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      } catch (error) { /* already open */ }
      root.classList.add('search-open');
      window.setTimeout(function () { searchInput.focus(); }, 30);
      loadIndex().then(function () {
        if ((dialog.open || root.classList.contains('search-open')) && !searchInput.value.trim()) showRecent();
      }).catch(function () {
        if (dialog.open || root.classList.contains('search-open')) {
          setStatus('搜索索引暂时没有加载成功，请稍后再试。');
        }
      });
    };

    var afterClose = function () {
      root.classList.remove('search-open');
      searchInput.setAttribute('aria-expanded', 'false');
      if (lastTrigger && typeof lastTrigger.focus === 'function') {
        lastTrigger.focus({ preventScroll: true });
      }
    };

    var closeSearch = function () {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      else { if (dialog.hasAttribute('open')) dialog.removeAttribute('open'); afterClose(); }
    };

    searchTriggers.forEach(function (trigger) {
      trigger.addEventListener('click', function (event) {
        event.preventDefault();
        openSearch(trigger);
      });
      trigger.addEventListener('keydown', function (event) {
        if (event.key === ' ') { event.preventDefault(); openSearch(trigger); }
      });
    });

    var closeBtn = $('[data-search-close]', dialog);
    if (closeBtn) closeBtn.addEventListener('click', closeSearch);

    dialog.addEventListener('close', afterClose);
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeSearch();
    });

    searchInput.addEventListener('input', runSearch);
    searchInput.addEventListener('keydown', function (event) {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (currentResults.length) setActive(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (currentResults.length) setActive(activeIndex <= 0 ? currentResults.length - 1 : activeIndex - 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        var links = linksInResults();
        var target = links[activeIndex] || (currentResults.length === 1 ? links[0] : null);
        if (target) window.location.href = target.getAttribute('href');
      }
    });

    doc.addEventListener('keydown', function (event) {
      var key = event.key ? event.key.toLowerCase() : '';
      if (key === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault();
        if (dialog.open || root.classList.contains('search-open')) searchInput.focus();
        else openSearch(null);
      }
    });

    // Show the platform-appropriate shortcut hint.
    var kbd = $('.search-kbd');
    if (kbd && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || '')) kbd.textContent = '⌘ K';
  }
}());
