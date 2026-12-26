#!/usr/bin/env node
/**
 * 新建文章：生成带 front matter 的 Markdown 文件。
 *
 *   npm run new -- "文章标题"
 *   npm run new -- "文章标题" --slug my-post --date 2026-12-26 --publish
 *
 * 默认创建为草稿（draft: true），构建时会被跳过；写完后改成 false 或加 --publish。
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseFrontMatter } from '../src/lib/core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const postsDir = path.join(root, 'content', 'posts');
const rawArgs = process.argv.slice(2);

function usage() {
  console.log(`用法：
  npm run new -- "文章标题" [选项]

选项：
  --slug <name>      指定 URL 里的英文短名（默认由标题生成；纯中文标题会生成 post-日期）
  --date <YYYY-MM-DD> 指定发布日期（默认今天）
  --category <名称>   分类（默认「随笔」）
  --draft            创建为草稿，不在站点显示（默认行为）
  --publish          直接发布（draft: false）
  -h, --help         显示这段帮助

例子：
  npm run new -- "一个安静的下午"
  npm run new -- "Notes on tidy code" --slug notes-on-tidy-code --publish`);
}

function die(message) {
  console.error(`✗ ${message}`);
  process.exitCode = 1;
}

const flags = new Set();
const options = new Map();
const positional = [];
let parseError = null;

for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];
  if (arg === '--') { positional.push(...rawArgs.slice(i + 1)); break; }
  if (arg === '-h' || arg === '--help') { flags.add('help'); continue; }
  if (arg === '--draft' || arg === '--publish') { flags.add(arg.slice(2)); continue; }
  if (['--slug', '--date', '--category'].includes(arg)) {
    const value = rawArgs[i + 1];
    if (value === undefined || value.startsWith('--')) { parseError = `${arg} 后面需要一个值`; break; }
    options.set(arg.slice(2), value);
    i += 1;
    continue;
  }
  const equalMatch = /^--(slug|date|category)=(.*)$/s.exec(arg);
  if (equalMatch) { options.set(equalMatch[1], equalMatch[2]); continue; }
  if (arg.startsWith('-')) { parseError = `不认识的参数：${arg}`; break; }
  positional.push(arg);
}

if (parseError) { die(parseError); usage(); process.exit(1); }
if (flags.has('help')) { usage(); process.exit(0); }
if (flags.has('draft') && flags.has('publish')) { die('--draft 和 --publish 只能选一个'); process.exit(1); }

function todayLocal() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function slugifyTitle(title) {
  const ascii = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!ascii) return '';
  const trimmed = ascii.slice(0, 60).replace(/-+$/g, '');
  return trimmed || '';
}

function existingSlugs() {
  const slugs = new Set();
  if (!fs.existsSync(postsDir)) return slugs;
  for (const name of fs.readdirSync(postsDir).filter((file) => file.endsWith('.md'))) {
    slugs.add(name.replace(/\.md$/i, '').toLowerCase());
    try {
      const { data } = parseFrontMatter(fs.readFileSync(path.join(postsDir, name), 'utf8'));
      if (data.slug) slugs.add(String(data.slug).trim().toLowerCase());
    } catch { /* 构建时会报告有问题的那篇，这里不拦着新建 */ }
  }
  return slugs;
}

async function askTitle() {
  if (!stdin.isTTY) return '';
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    return (await rl.question('文章标题：')).trim();
  } finally {
    rl.close();
  }
}

const date = options.get('date') || todayLocal();
if (!isRealDate(date)) {
  die(`日期格式不对：${date}（应该是 YYYY-MM-DD，例如 2026-12-26）`);
  process.exit(1);
}

let title = positional.join(' ').trim();
if (!title) title = await askTitle();
if (!title) {
  die('缺少文章标题。用法：npm run new -- "文章标题"');
  usage();
  process.exit(1);
}
if (/[\r\n]/.test(title)) {
  die('标题里不要换行。');
  process.exit(1);
}

const category = (options.get('category') || '随笔').trim() || '随笔';
const draft = !flags.has('publish');
const taken = existingSlugs();

let slug;
if (options.has('slug')) {
  slug = String(options.get('slug')).trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    die('slug 只能包含小写英文字母、数字和连字符，例如 notes-on-tidy-code');
    process.exit(1);
  }
  if (taken.has(slug)) {
    die(`slug 已经存在：${slug}。换一个，或直接编辑已有文章。`);
    process.exit(1);
  }
} else {
  const base = slugifyTitle(title) || `post-${date.replace(/-/g, '')}`;
  slug = base;
  let counter = 2;
  while (taken.has(slug)) {
    slug = `${base}-${counter}`;
    counter += 1;
  }
}

fs.mkdirSync(postsDir, { recursive: true });
const filePath = path.join(postsDir, `${slug}.md`);
if (fs.existsSync(filePath)) {
  die(`文件已经存在：${path.relative(root, filePath)}`);
  process.exit(1);
}

function yamlString(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

const content = [
  '---',
  `title: ${yamlString(title)}`,
  `date: ${date}`,
  `category: ${yamlString(category)}`,
  'tags: []',
  'summary: ""',
  'cover: ""',
  'coverAlt: ""',
  'featured: false',
  `draft: ${draft ? 'true' : 'false'}`,
  '---',
  '',
  '',
].join('\n');

fs.writeFileSync(filePath, content, 'utf8');

const relativePath = path.relative(root, filePath).split(path.sep).join('/');
console.log('');
console.log(`✓ 已创建 ${relativePath}`);
console.log(`  标题：${title}`);
console.log(`  Slug：${slug}`);
console.log(`  日期：${date}`);
console.log(`  状态：${draft ? '草稿（构建时跳过，不会被发布）' : '已发布'}`);
console.log('');
console.log('接下来：');
if (draft) console.log('  1. 打开文件写正文；满意后把 front matter 里的 draft: true 改成 false');
else console.log('  1. 打开文件写正文');
console.log('  2. 运行 npm run dev 本地预览（Ctrl+C 停止），或 npm run build 生成 dist/');
console.log('  3. 运行 npm run check 做一次发布前检查');
console.log('');
