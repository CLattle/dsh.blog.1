import { Marked } from '../vendor/marked/marked.esm.js';
import { decodeEntities, escapeHtml, plainText, slugify } from './core.mjs';

const marked = new Marked({ gfm: true, breaks: false });

/* ------------------------------------------------------------------ */
/* A small, dependency-free syntax highlighter for fenced code blocks. */
/* Unknown languages simply render as plain, escaped text.             */
/* ------------------------------------------------------------------ */

const JS_KEYWORDS = [
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case',
  'break', 'continue', 'new', 'delete', 'typeof', 'instanceof', 'in', 'of', 'class', 'extends', 'super',
  'this', 'import', 'export', 'from', 'as', 'default', 'async', 'await', 'try', 'catch', 'finally',
  'throw', 'yield', 'void', 'static', 'get', 'set', 'true', 'false', 'null', 'undefined',
  'interface', 'type', 'enum', 'implements', 'declare', 'readonly', 'namespace', 'abstract', 'public',
  'private', 'protected', 'keyof', 'infer', 'satisfies', 'is',
];

const FAMILIES = {
  javascript: {
    keywords: new Set([...JS_KEYWORDS, 'arguments', 'debugger']),
    line: ['//'],
    block: [['/*', '*/']],
    quotes: ['"', "'", '`'],
  },
  json: {
    keywords: new Set(['true', 'false', 'null']),
    line: [],
    block: [],
    quotes: ['"'],
    property: true,
  },
  css: {
    keywords: new Set(['important', 'inherit', 'initial', 'unset', 'revert']),
    line: [],
    block: [['/*', '*/']],
    quotes: ['"', "'"],
    property: true,
    atRules: true,
  },
  bash: {
    keywords: new Set([
      'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac',
      'in', 'function', 'select', 'time', 'return', 'exit', 'export', 'local', 'readonly', 'source',
    ]),
    line: ['#'],
    block: [],
    quotes: ['"', "'"],
    dollar: true,
  },
  python: {
    keywords: new Set([
      'def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'is',
      'None', 'True', 'False', 'import', 'from', 'as', 'with', 'try', 'except', 'finally', 'raise',
      'lambda', 'pass', 'break', 'continue', 'yield', 'async', 'await', 'global', 'nonlocal', 'assert',
      'del', 'match', 'case', 'self',
    ]),
    line: ['#'],
    block: [],
    quotes: ['"', "'"],
    triple: true,
  },
  yaml: {
    keywords: new Set(['true', 'false', 'null', 'yes', 'no', 'on', 'off']),
    line: ['#'],
    block: [],
    quotes: ['"', "'"],
    property: true,
  },
  sql: {
    keywords: new Set([
      'select', 'from', 'where', 'and', 'or', 'not', 'null', 'is', 'in', 'like', 'between', 'order',
      'by', 'group', 'having', 'limit', 'offset', 'insert', 'into', 'values', 'update', 'set', 'delete',
      'create', 'table', 'alter', 'drop', 'index', 'view', 'join', 'left', 'right', 'inner', 'outer',
      'full', 'on', 'as', 'distinct', 'union', 'all', 'case', 'when', 'then', 'else', 'end', 'primary',
      'key', 'foreign', 'references', 'default', 'unique', 'exists', 'count', 'sum', 'avg', 'min', 'max',
      'asc', 'desc', 'with', 'returning', 'if', 'replace', 'true', 'false',
    ]),
    line: ['--'],
    block: [['/*', '*/']],
    quotes: ["'", '"'],
    caseInsensitive: true,
  },
};

FAMILIES.typescript = FAMILIES.javascript;

const LANG_ALIASES = {
  js: 'javascript', javascript: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', typescript: 'typescript', tsx: 'typescript',
  json: 'json', jsonc: 'json',
  css: 'css', scss: 'css', less: 'css',
  html: 'html', htm: 'html', xml: 'html', vue: 'html', svelte: 'html',
  sh: 'bash', bash: 'bash', zsh: 'bash', shell: 'bash', console: 'bash',
  py: 'python', python: 'python',
  yml: 'yaml', yaml: 'yaml',
  sql: 'sql',
};

function readQuoted(code, start, quote, triple) {
  const closer = triple ? quote.repeat(3) : quote;
  let i = start + closer.length;
  while (i < code.length) {
    if (code[i] === '\\') {
      i += 2;
      continue;
    }
    if (code.startsWith(closer, i)) return i + closer.length;
    if (!triple && code[i] === '\n' && quote !== '`') return i;
    i += 1;
  }
  return code.length;
}

function highlightGeneric(code, family) {
  const isIdStart = (ch) => /[A-Za-z_$]/.test(ch);
  const isIdPart = (ch) => /[A-Za-z0-9_$]/.test(ch);
  let out = '';
  let i = 0;
  while (i < code.length) {
    let consumed = false;
    for (const [open, close] of family.block || []) {
      if (code.startsWith(open, i)) {
        const end = code.indexOf(close, i + open.length);
        const stop = end === -1 ? code.length : end + close.length;
        out += `<span class="tok-c">${escapeHtml(code.slice(i, stop))}</span>`;
        i = stop;
        consumed = true;
        break;
      }
    }
    if (consumed) continue;
    for (const marker of family.line || []) {
      if (code.startsWith(marker, i)) {
        const end = code.indexOf('\n', i);
        const stop = end === -1 ? code.length : end;
        out += `<span class="tok-c">${escapeHtml(code.slice(i, stop))}</span>`;
        i = stop;
        consumed = true;
        break;
      }
    }
    if (consumed) continue;

    const ch = code[i];
    if (ch === '\n') {
      out += '\n';
      i += 1;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      out += ch;
      i += 1;
      continue;
    }
    if (family.quotes?.includes(ch)) {
      const triple = Boolean(family.triple) && code.startsWith(ch.repeat(3), i);
      const stop = readQuoted(code, i, ch, triple);
      let k = stop;
      while (k < code.length && (code[k] === ' ' || code[k] === '\t')) k += 1;
      const isProperty = family.property && code[k] === ':';
      out += `<span class="${isProperty ? 'tok-p' : 'tok-s'}">${escapeHtml(code.slice(i, stop))}</span>`;
      i = stop;
      continue;
    }
    if (family.dollar && ch === '$') {
      const match = code.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*|\{[^}\n]*\}|[0-9@#?$!*-])/);
      if (match) {
        out += `<span class="tok-v">${escapeHtml(match[0])}</span>`;
        i += match[0].length;
        continue;
      }
    }
    if (family.atRules && ch === '@') {
      const match = code.slice(i).match(/^@[A-Za-z-]+/);
      if (match) {
        out += `<span class="tok-k">${escapeHtml(match[0])}</span>`;
        i += match[0].length;
        continue;
      }
    }
    if (/[0-9]/.test(ch) && (i === 0 || !isIdPart(code[i - 1]))) {
      const match = code.slice(i).match(/^(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
      if (match) {
        out += `<span class="tok-n">${escapeHtml(match[0])}</span>`;
        i += match[0].length;
        continue;
      }
    }
    if (isIdStart(ch)) {
      let j = i + 1;
      while (j < code.length && isIdPart(code[j])) j += 1;
      const word = code.slice(i, j);
      const key = family.caseInsensitive ? word.toLowerCase() : word;
      let k = j;
      while (k < code.length && (code[k] === ' ' || code[k] === '\t')) k += 1;
      const next = code[k];
      let className = '';
      if (family.keywords?.has(key)) className = 'tok-k';
      else if (family.property && next === ':') className = 'tok-p';
      else if (next === '(') className = 'tok-f';
      out += className ? `<span class="${className}">${escapeHtml(word)}</span>` : escapeHtml(word);
      i = j;
      continue;
    }
    out += escapeHtml(ch);
    i += 1;
  }
  return out;
}

function highlightTag(tag) {
  const parts = tag.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g);
  const inner = parts
    .map((part, index) => (index % 2 === 1
      ? `<span class="tok-s">${escapeHtml(part)}</span>`
      : escapeHtml(part)))
    .join('');
  return `<span class="tok-t">${inner}</span>`;
}

function highlightHtml(code) {
  const pattern = /<!--[\s\S]*?-->|<\/?[A-Za-z!][^>]*?>/g;
  let out = '';
  let last = 0;
  let match;
  while ((match = pattern.exec(code))) {
    out += escapeHtml(code.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('<!--')) out += `<span class="tok-c">${escapeHtml(token)}</span>`;
    else out += highlightTag(token);
    last = pattern.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

function highlightCode(code, language) {
  const normalized = LANG_ALIASES[String(language || '').toLowerCase()];
  if (!normalized) return escapeHtml(code);
  if (normalized === 'html') return highlightHtml(code);
  const family = FAMILIES[normalized];
  return family ? highlightGeneric(code, family) : escapeHtml(code);
}

/* ------------------------------------------------------------------ */
/* Markdown -> HTML                                                    */
/* ------------------------------------------------------------------ */

function prefixRootUrls(html, basePath) {
  if (!basePath) return html;
  return html.replace(/\b(href|src)="(\/(?!\/)[^"]*)"/g, (match, attribute, url) => {
    if (url === basePath || url.startsWith(`${basePath}/`) || url.startsWith(`${basePath}#`)) return match;
    return `${attribute}="${basePath}${url}"`;
  });
}

function upgradeCodeBlocks(html) {
  return html.replace(
    /<pre><code(?: class="language-([^"\s]+)")?>([\s\S]*?)<\/code><\/pre>/g,
    (match, language = '', encoded) => {
      const raw = decodeEntities(encoded).replace(/\n$/, '');
      const label = String(language).trim();
      const highlighted = highlightCode(raw, label);
      const className = label ? ` class="language-${escapeHtml(label)}"` : '';
      return `<pre data-lang="${escapeHtml(label || 'code')}"><code${className}>${highlighted}</code></pre>`;
    },
  );
}

function addHeadingAnchors(html, toc) {
  const used = new Map();
  return html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (match, level, inner) => {
    const text = decodeEntities(inner.replace(/<[^>]+>/g, '')).trim();
    const base = slugify(text);
    const seen = used.get(base) || 0;
    used.set(base, seen + 1);
    const id = seen === 0 ? base : `${base}-${seen + 1}`;
    if (Number(level) === 2 || Number(level) === 3) {
      toc.push({ level: Number(level), text, id });
    }
    return `<h${level} id="${escapeHtml(id)}">${inner}<a class="heading-anchor" href="#${encodeURIComponent(id)}" aria-hidden="true" tabindex="-1">#</a></h${level}>`;
  });
}

function wrapTables(html) {
  return html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
}

function decorateMediaAndLinks(html) {
  return html
    .replace(/<img\s+([^>]*?)>/g, (match, attributes) => {
      if (/\bloading=/.test(attributes)) return match;
      return `<img ${attributes} loading="lazy" decoding="async">`;
    })
    .replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener noreferrer"');
}

/**
 * Render a Markdown document into HTML.
 * Returns the HTML, a table of contents and plain text for reading estimates/search.
 */
export function renderMarkdown(markdown, { basePath = '' } = {}) {
  let html = marked.parse(String(markdown ?? ''));
  html = upgradeCodeBlocks(html);
  html = prefixRootUrls(html, basePath);
  const toc = [];
  html = addHeadingAnchors(html, toc);
  html = wrapTables(html);
  html = decorateMediaAndLinks(html);
  return { html, toc, plain: plainText(html) };
}
