<div align="center">

<img src="assets/slide-cover.png" alt="agent-deck 模板封面" width="720">

# agent-deck

**一个 HTML 文件：自己放映、自己编辑、自己导出逐页 16:9 的 PDF。**<br>
AI agent 时代的幻灯片——源文件 = 播放器 = 编辑器。

[English](README.md)&nbsp;·&nbsp;简体中文&nbsp;·&nbsp;[한국어](README.ko.md)

![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![Dependencies: zero](https://img.shields.io/badge/%E4%BE%9D%E8%B5%96-%E9%9B%B6-brightgreen?style=flat-square)
[![CI](https://github.com/DENGYUFAN0/agent-deck/actions/workflows/ci.yml/badge.svg)](https://github.com/DENGYUFAN0/agent-deck/actions/workflows/ci.yml)
![PRs welcome](https://img.shields.io/badge/PRs-welcome-8A2BE2?style=flat-square)

**[▶ 在线 Demo](https://dengyufan0.github.io/agent-deck/template.html)** — 打开后按 <kbd>?</kbd>

</div>

---

> 本页与各语言译文若有出入，以中文文档（本页及 PROMPT.md / METHODOLOGY.md）为正典。

## 为什么这能改变 PPT 汇报的格局

| 维度 | PowerPoint (.pptx) | agent-deck (.html) |
|------|-------------------|--------------------|
| **AI agent 修改** | 二进制黑盒，须借助工具链 | 纯文本，任何 agent 一轮对话整文件读写 |
| **会中修改** | 退出放映 → 改 → 再放映 | 按 <kbd>E</kbd> 当场改在片子上 |
| **版本管理** | 靠文件名自觉 | 版本记录内嵌文件中，文件名自动带版本号 |
| **分发归档** | 对方没装 Office / 缺字体就走样 | 任何浏览器断网可开；PDF 快照由浏览器打印引擎渲染 |

## 能力清单

- **放映** — 16:9（1280×720），键盘翻页、全屏、`#5` 深链；放映时工具栏**连同鼠标光标一起自动隐藏**，观众只看得到幻灯片；
- **现场编辑** — 按 <kbd>E</kbd> 每页可直接点击修改；粘贴强制转纯文本；改动自动暂存 localStorage，重开提示恢复；内容超高会红框警告（否则 PDF 会无声裁掉）；
- **演讲者视图（双屏演讲者放映，v0.10.0）** — 按 <kbd>S</kbd> 弹出演讲者窗口：当前页与下一页缩略、备注（字号可调）、计时与钟点，弹窗内可用键盘翻页；接投影并设为扩展屏时，按 S 幻灯片自动全屏到另一块屏、演讲者视图留在本屏；<kbd>F</kbd> 全屏与以前一样；备注写在文件里（`aside.notes`），观众和 PDF 都看不见；
- **版本内建** — 「保存新版本」弹系统保存对话框、把 `标题_v02_日期.html` 直接写回磁盘（File System Access API，不支持时降级下载），修改说明写入内嵌版本记录；<kbd>Ctrl</kbd>+<kbd>S</kbd> 已拦截（浏览器原生「另存网页」会无声丢掉你的修改）；
- **一键 PDF** — `window.print()` + `@page` 恰好等于 PPT 16:9 页面：一片一页、隐藏 UI、保留背景、无末尾空白页，零库依赖；
- **Agent 原生** — 一份成文契约（[PROMPT.md](PROMPT.md)）让**任何** AI agent（Claude / ChatGPT / Gemini / DeepSeek…）都能生成或修改合规文件。契约即接口。
- **资产纪律（v0.8.0）** — 资产库让同一张位图全 deck 只嵌一次；每张位图必带 `data-source`；地图纪律（AI 不自加地图）；引用按 APA 直接写斜体；字体在生成时通过 `--font-en` / `--font-zh` 令牌一次定好。
- **参考文献与工具链（v0.9.0）** — 可选第 8 页参考文献版式（`.refs`，≤14 条/页，唯一字号豁免）；`checker/shots.mjs` 逐页截图/PDF 落盘；`checker/render_svg.mjs` 配图自检；`tools/script_docx.py` 把 `aside.notes` 转成讲稿 docx（teleprompter/compact 两种模式）。

## 一分钟上手

1. 下载 [template.html](template.html)，用 Chrome/Edge 打开——这就是一份能直接用的汇报模板；
2. 按 <kbd>→</kbd> 翻页，<kbd>F</kbd> 全屏，动一下鼠标唤出底部工具栏；
3. 按 <kbd>E</kbd> 编辑，点「保存新版本」→ 得到带版本记录的新文件；
4. 点「导出 PDF」→ 打印对话框选「另存为 PDF」→ 逐页 16:9 的 PDF。

## 用任何 AI agent 生成新汇报

[PROMPT.md](PROMPT.md) 提供三段即贴即用的提示词（英文版见 [PROMPT.en.md](PROMPT.en.md)，**以中文契约为正典**）：

- **第零步 · 选母版**：学术浅色（默认）或企业路演母版——场景路由表在 PROMPT.md 文首；
- **A 段 · 母版填充（默认）**：把所选母版 + 你的大纲发给**任何**模型——机件随母版携带，模型只动内容界标之内；
- **A-pro 段 · 两步生成**（强模型）：先出一页策划稿、你确认后再填充；
- **A-max 段 · 创作模式**（强模型、点名要创造感时）：自由构版 + `.x-` 前缀专属样式区 + 令牌换肤——机件依旧禁区，checker 依旧裁判；
- **B 段 · 增量修改**（日常主用）：把现有 `vN.html` 连同 B 段发给 agent；
- **C 段 · 从旧 PPT 迁移**：母版 + 旧 PPT 逐页文字；
- **A+ 段 · 从零实现运行时**（进阶；仅最强模型、开发新母版时用）。

生成后跑 PROMPT.md 文末的 **60 秒验收清单**，不合格条目原文丢回给 agent 让它修。

## 验收清单是可执行的

每次 push，CI 都会用[合规校验器](checker/check.mjs)对**两个母版**各自动跑 **36 项验收**：断网加载（拦截一切外部请求）、翻页、现场编辑、自动暂存、纯文本粘贴、序列化、打印样式，连 PDF 页数和 16:9 页面尺寸都机检。你也可以对任何 deck 自己跑：

```bash
cd checker && npm install && npx playwright install chromium
node check.mjs 你的文件.html
```

也可以自动出逐页 PNG 与 PDF 快照：`node checker/shots.mjs 你的文件.html --out <dir>`。

只要 agent 守住契约第 7 条的机器验收锚点，它生成的任何 deck 都能这样机检。欢迎提交跨 agent 的合规报告。

### 跨 agent 合规记录

| Agent | 模式 | 结果 |
|-------|------|------|
| Claude（参考实现） | 母版开发 v0.10.0 | **36/36**，两个母版各自通过（2026-12-01，双屏演讲者放映改动后补跑）；`presenter_check.mjs` 29/29（模拟屏分支逻辑；真实双屏硬件未实测） |
| Claude（参考实现） | 母版开发 v0.9.0 | **36/36**，两个母版各自通过（2026-09-27，F10 动效定格 / 横溢 / APA 逐条警告改动后补跑）；5 份真实 deck 复检：四份 36/36，一份 35/36（遗留地图图件待用户裁决） |
| Claude（参考实现） | 母版开发 v0.8.0 | **36/36**，两个母版各自通过（2026-09-24，加入第 33–36 项后补跑；一份 37 页真实 deck 改用资产库后 805,823 → 589,171 字节、内容零改动） |
| Claude（参考实现） | 母版开发 | **32/32**，两个母版各自通过（2026-09-07 补跑，此前的 31/31 是加入第 32 项之前的数据） |
| DeepSeek | A 段 · 母版填充 | **31/31**（第三轮，针对当时的 31 项版本；前两轮的失败驱动了 v0.4–v0.5 的范式修正，见 CHANGELOG） |

## 幻灯片长什么样

<div align="center"><img src="assets/slide-results.png" alt="内联 SVG 图表的结果页" width="720"></div>

图表一律内联 SVG——可当场编辑、文件极小、不贴位图截图。放映时悬停柱子可看精确值（编辑模式自动停用；PDF 以柱顶静态数字兜底）。

## 已知限制（诚实版）

- **PDF 保真是"同机保真"**：字体来自系统字体栈，换一台机器字体不同、换行可能细微漂移——定稿 PDF 请在自己常用的机器上用 Chrome/Edge 导出，你浏览器里看到什么，你的 PDF 就是什么；
- **编辑是文字级、不是版式级**：适合会中改字、改数、改条目，不是 PowerPoint 那种所见即所得排版工具；
- **单人单文件是设计选择**：版本管理内建，实时协作没有。
- **自动双屏有前提**：系统须设为「扩展」屏，浏览器须为新版 Chrome／Edge，并一次性授予窗口管理权限；复制屏下无解（两块屏内容必然相同）。真实双屏硬件待实测，走不通时自动退回手动档（把 deck 窗口拖到投影屏按 F，演讲者窗口留在自己屏）。

## 什么时候别用它

- 需要复杂动画、转场、嵌入音视频 → PowerPoint / Keynote；
- 场合明确要求交 `.pptx` → 走 pptx 流程；
- 多人同时编辑 → Google Slides 等在线文档；
- 海报级排版设计 → 设计工具。

agent-deck 拿以上这些，刻意换来了单文件、零依赖、agent 可写、现场可编辑。**这笔交换本身就是产品。**

## 装成 Claude Code skill

把 [`skill/`](skill/) 复制到 `~/.claude/skills/agent-deck/`，然后说 `/agent-deck`。skill 会以模板为基底生成，并在交付前自动验证（脚本完整性、翻页、暂存、序列化、零外链）。

## 文件清单

| 文件 | 作用 |
|------|------|
| [template.html](template.html) | 学术浅色母版（正典）——可直接用的模板，也是给 agent 看的"标准答案" |
| [masters/corporate.html](masters/corporate.html) | 企业路演母版——暗色大数字、八页路演叙事；机件同源、同过 36 项机检，含 ✂ THEME-TOKENS ✂ 品牌换色区 |
| [PROMPT.md](PROMPT.md) | 契约 + 三段提示词 + 验收清单（**正典，中文**） |
| [PROMPT.en.md](PROMPT.en.md) | 契约英文版 |
| [METHODOLOGY.md](METHODOLOGY.md) | 方法论全文：技术定案理由、工作流、已知坑、扩展模块 |
| [DESIGN.md](DESIGN.md) | 视觉规范（动 UI 前先读） |
| [skill/SKILL.md](skill/SKILL.md) | Claude Code skill |
| [checker/shots.mjs](checker/shots.mjs) | 逐页截图 + PDF 导出 CLI |
| [checker/render_svg.mjs](checker/render_svg.mjs) | 内联 SVG 配图自检 CLI（minFont/outside） |
| [tools/script_docx.py](tools/script_docx.py) | 讲稿 docx 生成器，数据源为 `aside.notes` |
| [checker/presenter_check.mjs](checker/presenter_check.mjs) | 演讲者视图与双屏分支的回归脚本（模拟屏） |
| [tools/upgrade_machinery.py](tools/upgrade_machinery.py) | 把旧 deck 升到当前机件：只换主脚本与样式钩子，内容不动，另存新文件 |
| [skill/references/figure-guide.md](skill/references/figure-guide.md) | 配图方法论指南 |

## 纪律（只记三条）

1. **文件才是真身**：浏览器暂存只是安全网，会后立刻「保存新版本」落盘；
2. **零依赖是红线**：任何版本都不得引入 CDN / 外部字体 / 位图截图；
3. **导 PDF 认准 Chrome/Edge**，勾「背景图形」、关「页眉和页脚」。

## License

[MIT](LICENSE) — 随意使用、修改、传播；欢迎把它带进你的组会、团队周会、任何还在被 PPT 折磨的地方。
