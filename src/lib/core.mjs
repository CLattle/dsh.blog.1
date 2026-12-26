import fs from 'node:fs';
import path from 'node:path';

/** Escape a value for safe use inside HTML text or a double-quoted attribute. */
export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Decode the small set of entities that Markdown rendering can produce. */
export function decodeEntities(value = '') {
  return String(value).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, code) => {
    if (code[0] === '#') {
      const number = code[1].toLowerCase() === 'x'
        ? Number.parseInt(code.slice(2), 16)
        : Number.parseInt(code.slice(1), 10);
      if (Number.isFinite(number) && number > 0 && number <= 0x10ffff) {
        return String.fromCodePoint(number);
      }
      return match;
    }
    return NAMED_ENTITIES[code] ?? match;
  });
}

export function slugify(text) {
  const slug = String(text)
    .trim()
    .toLowerCase()
    .replace(/['"\u2018\u2019\u201c\u201d]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'section';
}

/**
 * Parse a YYYY-MM-DD date as a calendar date in Asia/Shanghai.
 * The returned strings are ready to use in templates, feeds and sitemaps.
 */
export function parseDate(value, context = '') {
  const raw = String(value ?? '').trim();
  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const where = context ? `（${context}）` : '';
  if (!match) {
    throw new Error(`日期格式应为 YYYY-MM-DD${where}，实际收到：${raw || '（空）'}`);
  }
  const year = match[1];
  const month = match[2].padStart(2, '0');
  const day = match[3].padStart(2, '0');
  const compact = `${year}-${month}-${day}`;
  const iso = `${compact}T00:00:00+08:00`;
  const date = new Date(iso);
  const check = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  if (Number.isNaN(date.getTime()) || check !== compact) {
    throw new Error(`日期不存在${where}：${raw}`);
  }
  return {
    raw: compact,
    iso,
    compact,
    short: `${year}.${month}.${day}`,
    display: `${year} 年 ${Number(month)} 月 ${Number(day)} 日`,
    year,
    month,
    day,
  };
}

/** Extract readable text from rendered HTML. */
export function plainText(html = '') {
  return decodeEntities(String(html).replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Estimate reading time for mixed Chinese / Latin text. */
export function readingStats(plain) {
  const cjkPattern = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
  const cjk = (String(plain).match(cjkPattern) || []).length;
  const rest = String(plain).replace(cjkPattern, ' ');
  const latin = rest.match(/[A-Za-z0-9]+(?:['\u2019.-][A-Za-z0-9]+)*/g) || [];
  return {
    words: cjk + latin.length,
    minutes: Math.max(1, Math.round(cjk / 300 + latin.length / 200)),
  };
}

export function truncate(text, max = 120) {
  const chars = Array.from(String(text ?? '').trim());
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, max).join('').replace(/[\s，,、；;：:]+$/u, '')}…`;
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function writeFile(file, content) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, content, 'utf8');
}

/* ------------------------------------------------------------------ */
/* A tiny front matter reader: enough YAML for a blog post's metadata */
/* ------------------------------------------------------------------ */

function splitTopLevel(input, delimiter) {
  const parts = [];
  let current = '';
  let quote = null;
  let depth = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === quote && input[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '[' || ch === '{') {
      depth += 1;
      current += ch;
      continue;
    }
    if (ch === ']' || ch === '}') {
      depth -= 1;
      current += ch;
      continue;
    }
    if (ch === delimiter && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function parseScalar(raw) {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  const quoted = value.length >= 2
    && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")));
  if (quoted) {
    const quote = value[0];
    value = value.slice(1, -1);
    if (quote === '"') {
      value = value
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    } else {
      value = value.replace(/''/g, "'");
    }
    return value;
  }
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevel(inner, ',').map((item) => parseScalar(item));
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
  return value;
}

export function parseFrontMatter(raw) {
  const text = String(raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) return { data: {}, body: text };
  const data = {};
  let currentKey = null;
  for (const line of match[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listItem = line.match(/^\s*-\s+(.*)$/);
    if (listItem && currentKey) {
      if (!Array.isArray(data[currentKey])) data[currentKey] = [];
      data[currentKey].push(parseScalar(listItem[1]));
      continue;
    }
    const pair = line.match(/^([A-Za-z0-9_-]+):(?:\s*(.*))?$/);
    if (!pair) throw new Error(`无法解析 front matter 行：${line}`);
    currentKey = pair[1];
    const rest = (pair[2] ?? '').trim();
    data[currentKey] = rest === '' ? '' : parseScalar(rest);
  }
  return { data, body: text.slice(match[0].length) };
}

export function toList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  if (value === '' || value === null || value === undefined) return [];
  return [String(value).trim()].filter(Boolean);
}
