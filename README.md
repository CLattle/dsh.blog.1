# Clattle.

> 记录代码、思考与生活。

一个纯静态、零运行时依赖的个人博客：原创「都市街头信号」主题、Markdown 写作、本地搜索、深色 / 浅色模式、RSS 订阅，推到 GitHub 后由 GitHub Pages 免费发布。

主题灵感来自都市街头海报、贴纸与游戏 HUD 的视觉语言：粗黑标题、奶油纸底、信号橙、荧光酸橙、硬阴影、跑马灯和贯穿全站的八芒星信号标记。所有图形、封面与贴纸都是本仓库的原创 SVG，不使用任何游戏素材或官方标志。

没有数据库，没有服务器，没有第三方付费服务；构建和预览只需要 Node.js 20 及以上版本。

## 本地预览

```bash
npm run dev
```

打开 <http://127.0.0.1:4173/dsh.blog.1/>（路径由 `site.config.mjs` 的 `basePath` 决定）。

其他命令：

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动本地预览，并监听 `content/`、`src/`、`public/` 与站点配置，改动后自动重建 |
| `npm run build` | 生成完整的静态站点到 `dist/` |
| `npm run preview` | 只预览已经生成的 `dist/`，不监听改动 |
| `npm run check` | 先构建，再做发布前检查：断链、锚点、重复 id、必需产物、搜索索引、RSS、sitemap 等 |
| `npm run new -- "标题"` | 新建一篇 Markdown 文章 |

换端口：`npm run preview -- --port 5000`。部署前建议运行一次 `npm run check`。

## 目录结构

```text
.
├─ content/
│  ├─ posts/               文章（Markdown + front matter）
│  └─ pages/               独立页面，如 about.md → /about/
├─ public/                 原样复制到 dist/ 的静态资源
│  ├─ images/covers/       封面插画（SVG）
│  ├─ fonts/               自托管字体 Anton（标题）及 OFL 许可
│  └─ favicon.svg、images/og-cover.svg
├─ src/
│  ├─ lib/                 生成器：front matter、Markdown、模板、RSS/sitemap
│  ├─ styles/main.css      全部样式与设计变量（含深色主题、响应式、打印）
│  ├─ client/main.js       浏览器交互：主题、搜索、目录滚动高亮、滚动显现等
│  └─ vendor/marked/       随仓库携带的 Markdown 解析器（marked，MIT）
├─ scripts/
│  ├─ build.mjs            构建入口
│  ├─ check.mjs            发布前检查
│  ├─ serve.mjs            本地预览服务器
│  └─ new-post.mjs         新建文章
├─ site.config.mjs         站点信息、地址、社交链接
└─ .github/workflows/deploy.yml  GitHub Pages 自动部署
```

`dist/` 是生成结果，已在 `.gitignore` 中忽略；不要直接改它。

## 写文章

```bash
npm run new -- "一个安静的下午"
```

默认会创建一篇**草稿**（`draft: true`）：草稿会被构建跳过，不会出现在任何页面、搜索索引或 RSS 里。写完并想发布时，把 front matter 里的 `draft: true` 改成 `false` 即可；也可以新建时直接加 `--publish`。

```bash
npm run new -- "Notes on tidy code" --slug notes-on-tidy-code --publish
npm run new -- "冬日手记" --date 2026-12-26 --category 随笔
```

| 选项 | 说明 |
| --- | --- |
| `--slug <name>` | 指定 URL 短名，只能用小写英文字母、数字和连字符；不指定时由标题生成，纯中文标题会得到 `post-日期` |
| `--date <YYYY-MM-DD>` | 发布日期，默认今天 |
| `--category <名称>` | 分类，默认「随笔」 |
| `--publish` | 直接发布（`draft: false`）；不加时是草稿 |
| `--draft` | 显式创建为草稿（默认行为） |

文章文件是 `content/posts/<slug>.md`，开头字段如下：

```yaml
---
title: "文章标题"
date: 2026-12-26
category: "随笔"
tags: [随笔, 生活]
summary: "显示在卡片、搜索结果和 SEO 描述里的一句话。留空时自动从正文截取。"
cover: "/images/covers/quiet-corner.svg"   # public/ 下的封面路径，或外部 https 图片
coverAlt: "封面的文字描述"
featured: false    # 设为 true 会占据首页头图位置（取第一篇）
draft: true        # true 不发布；准备发布时改为 false
---
```

- `title`、`date` 必填，`slug` 可选（默认用文件名）。日期使用 `YYYY-MM-DD`。
- `tags` 可以写成 `[标签一, 标签二]`，也可以写成多行列表；标签页会自动生成（`/tags/<标签>/`）。
- `cover` 指向本地文件时，构建会检查它是否存在于 `public/`，写错会给出明确报错；`coverAlt` 建议认真填写。
- 正文支持常用 Markdown：段落、`##`/`###` 标题、粗体斜体、列表、引用、表格、行内代码、围栏代码块（带语言名时自动着色）、链接、图片、分隔线。`##` 和 `###` 会自动生成文章目录与标题锚点。
- 独立页面放在 `content/pages/`，例如 `about.md`；支持 `title`、`summary`、`eyebrow`、`eyebrowEn`、`date`、`draft` 等字段。

写完后本地预览：`npm run dev`；发布前检查：`npm run check`。

## 修改站点

站点设置都在 `site.config.mjs`：

| 字段 | 说明 |
| --- | --- |
| `title` / `author` | 站点名与作者名（当前是 Clattle） |
| `tagline` / `description` | 首页标语、SEO 描述与 RSS 描述 |
| `footerNote` | 页脚的一句话 |
| `url` | 站点域名，例如 `https://clattle.github.io`，不要带末尾斜杠 |
| `basePath` | 站点根路径；项目页是 `/仓库名`，用户主页 `username.github.io` 留空字符串 `''` |
| `lang` | 页面语言，默认 `zh-CN` |
| `ogImage` | 社交分享图，默认 `/images/og-cover.svg` |
| `social.github` / `social.email` | 页脚与关于页的社交链接；`email` 留空则不显示 |

当前默认配置对应公开仓库 `Clattle/dsh.blog.1`：站点地址 `https://clattle.github.io/dsh.blog.1/`。**如果你把仓库改名，或换到别的账号下，请同时修改 `url` 与 `basePath`**，否则样式、链接和 RSS 地址会出错。

想换颜色或字体：打开 `src/styles/main.css`，修改文件开头 `:root`（浅色）和 `html[data-theme="dark"]`（深色）里的设计变量即可；全站只有这一份手写 CSS，没有构建工具需要学习。

## 免费部署到 GitHub Pages

仓库里已经包含 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)：推送到 `main`（或在 Actions 页面手动运行）就会自动构建、检查并部署。

首次启用：

1. 把本仓库推送到 GitHub 的公开仓库（当前配置假定它叫 `dsh.blog.1`）。
2. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 推一次 `main`，或在 **Actions → Deploy site to GitHub Pages → Run workflow** 手动运行。
4. 等 `build` 与 `deploy` 两个 job 都变绿，访问 <https://clattle.github.io/dsh.blog.1/>。

几点说明：

- **项目页**（如 `https://<用户名>.github.io/dsh.blog.1/`）：`url: 'https://<用户名>.github.io'`，`basePath: '/dsh.blog.1'`。
- **用户主页仓库**（仓库名必须是 `<用户名>.github.io`）：`url: 'https://<用户名>.github.io'`，`basePath: ''`。
- **以后绑定自己的域名**：`url: 'https://你的域名'`，`basePath: ''`，并在 `public/` 放一个内容为域名的 `CNAME` 文件，再到 Pages 设置里填 Custom domain。域名本身需另行购买，不使用自定义域名则不需要花钱。
- 部署由 `npm run check` 把关；检查不通过时不会上传产物。
- GitHub Pages 对公开仓库免费；本仓库没有依赖、没有外部 API、没有付费服务。Actions 的使用受 GitHub 当时的免费额度与政策约束，个人博客的正常更新量可以忽略不计。

## 站点内置的小细节

- 响应式布局，手机、平板、桌面各有一套排版；顶部信号跑马灯、旋转星标等装饰动效会遵循 `prefers-reduced-motion`（减少动效）自动关闭。
- 浅色 / 深色主题，选择保存在浏览器 `localStorage`（键名 `clattle-theme`）；未手动选择时跟随系统。
- 「Hollow Signal」街头视觉：斜切大标题、荧光高亮、贴纸叠层、编号文章列表、封面插画与原创社交卡片；页面只加载自托管字体，不请求任何第三方资源。
- `Ctrl+K` / `⌘K` 唤起搜索：输入多个关键词按「且」匹配，支持上下键选择、`Enter` 打开，结果中高亮关键词；无结果时有提示。
- 文章页有固定侧栏目录（小屏折叠进正文上方），滚动时高亮当前小节。
- 每篇文章显示字数与预计阅读时长；自动生成上一篇 / 下一篇、相关标签、RSS、`sitemap.xml`、`robots.txt`、Open Graph 与 Twitter 分享卡片。
- 构建会校验 front matter、slug 重复、文章引用封面是否存在；`npm run check` 会额外校验所有页面链接、页内锚点、重复 id、JSON/XML 数据与 sitemap 覆盖。

## 许可与致谢

- 字体 [Anton](https://fonts.google.com/specimen/Anton)（The Anton Project Authors）使用 SIL Open Font License 1.1，许可全文见 `public/fonts/anton/LICENSE.txt`。
- Markdown 解析器 [marked](https://github.com/markedjs/marked) 使用 MIT 许可，文件位于 `src/vendor/marked/marked.esm.js`，许可见同目录 `LICENSE`。
- 「Hollow Signal」主题、封面与社交卡片插画、生成器及示例文章为本仓库原创；视觉风格参考都市街头海报与潮流游戏界面，但未使用其素材、角色或标志。
