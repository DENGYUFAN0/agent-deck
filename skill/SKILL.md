---
name: agent-deck
description: |
  agent-deck·单文件 HTML 幻灯片生成器（HTML 取代 PPT：可放映、可现场编辑、可一键导 PDF、版本记录内嵌文件中）。用于生成新汇报或增量修改现有 agent-deck 文件。
  触发：用户输入 /agent-deck；或明确要求做「HTML 幻灯片 / 网页幻灯片 / agent-deck 格式的汇报」。
  不触发：用户要 .pptx / PPT 文件时；泛泛聊 HTML、演示技巧、汇报内容本身而没要幻灯片时。
---

# agent-deck 幻灯片生成

> 安装：把本目录复制为 `~/.claude/skills/agent-deck/`（Windows: `C:\Users\<你>\.claude\skills\agent-deck\`）。
> 建议把整个 agent-deck 仓库 clone 到本地，并把下面的路径改成你的仓库路径；也可以直接引用 GitHub 原始文件。

## 资产（动手前先读）

- **契约**：仓库根目录 `PROMPT.md` —— 默认走 A 段「母版填充」（两条铁律 + 组件说明书）；完整契约见 A+ 段（硬性要求 1–7 + 可选 8/9），契约即接口，任何一条不满足都算失败；
- **基底**：仓库根目录 `template.html` —— 学术浅色母版（正典）；路演/发布/提案场景改用 `masters/corporate.html`（企业暗色，场景路由见 PROMPT.md 文首；其 THEME-TOKENS 换色须经用户确认）；
- **视觉**：仓库根目录 `DESIGN.md` —— 学术浅色，动 UI 前必读；
- **配图**：`skill/references/figure-guide.md` —— SVG 绘制规范与自检流程；
- 仓库地址：https://github.com/DENGYUFAN0/agent-deck 。

## 流程

1. **收集内容**：向用户要大纲/素材；没给全的按场景惯例补【】占位符，不要空着也不要编造。
2. **生成方式**：
   - 新汇报 → 母版填充：只改 ✂ CONTENT-START/END 界标之内 + title + meta deck-id，机件（样式/脚本/工具栏/浮层）一个字符不动；
   - 用户点名要创造感 → 走 PROMPT.md 的 A-max 创作模式（自由构版 + custom-style 区仅 .x- 前缀类 + 令牌换肤须确认），建议先出策划稿（A-pro）；
   - 改现有 deck → 按 PROMPT.md B 段规则增量修改，不破坏 meta / revision-log 结构。
3. **元数据**：deck-id = 主题英文或拼音 + 日期（如 `topic-20260707`）；新文件 deck-version 从 1 起；文件名 `主题_v01_日期.html`。
4. **默认值**（用户没说就用这些）：汇报人【姓名】占位；16:9 学术浅色；语言跟随用户；组会场景用模板的 7 页正文结构＋可选第 8 页参考文献（素材有引用才保留）。
5. **产出后必须自动验证**（起本地服务器或预览面板，逐项 eval 检查）：
   - `window.deck` API 齐全（脚本没被截断的铁证）；
   - 翻页后页码变化；
   - 编辑模式下修改 → localStorage 出现 `agent-deck:` 前缀的 key 且含改动；
   - `window.deck.serialize()` 以 `<!DOCTYPE html>` 开头、含 revision-log；
   - 全文无 `http(s)://` 外部资源引用（零依赖红线）。
   - checker 36 项全过（含位图来源标注、地图纪律、重复内嵌图片、资产库引用完整）；
6. **交付**：给出文件路径 + 提醒用户跑 PROMPT.md 文末 60 秒验收清单里机器测不了的两条：断网双击打开、导出 PDF 核对页数与 16:9；需打印讲稿时跑 `tools/script_docx.py --mode teleprompter|compact <deck.html>`。

## 复杂 deck 可选流水线

需要从同一内容派生第二份产物（英文孪生版 / 讲稿 docx / 备份 PPT / 资产库位图）时启用：

**内容源** → **build 拼母版** → **checker 36 项** → **shots 逐页截图/PDF** → **script_docx 讲稿**

- **内容源**：片段或 spec 文件（YAML/JSON/Python）或现有 deck 某个页面；
- **build**（build.py / build.js）：单向生成器，按 template.html 的 title/deck-id 字面量拼接目标母版（仅对学术正典有效，企业母版走母版填充）；
- **checker**：`cd checker && node check.mjs <deck.html>` 验证 36 项全过；
- **shots**：`node checker/shots.mjs <deck.html> --out <dir>` 逐页截 PNG 与输出 PDF；
- **script_docx**：`python tools/script_docx.py <deck.html> --mode teleprompter|compact --out <file.docx>` 生成讲稿；

**单源纪律**：build 是单向生成，产物一旦在浏览器里「保存新版本」（deck-version ≥ 2），HTML 即唯一源、spec/片段视为退役；重建前必须先把 vN 改动回填片段。

## 红线

- 创作样式区（custom-style）每条选择器只能由 `.x-` 类组成：连 `.slide.active .x-rise` 这种带母版类前缀的写法 checker 也判「越界」；入场动效直接写 `.x-rise{animation:…}`，元素随所在页从 display:none 变可见时自动起跑。checker 的编辑测试会往**第 3 页**的 h2 里打字并粘贴（标题可能变 3 行），第 3 页正文底部留 ≥ 90px 余量，否则「内容超高警告」项会误报不通过。
- 零依赖：禁 CDN、外部字体、位图截图（图表一律内联 SVG）；
- **地图纪律：不直接加入任何地图**——AI 不得自绘（SVG 示意图也不行）、不得从论文 PDF 或网页抽取、不得嵌入地图服务；唯一例外是用户亲手给出文件路径的地图，嵌入时 `data-source` 写「用户提供：文件名」；需要地理信息改用文字或表格（2026-09-24 用户明令，通用规则）；
- 位图必带 `data-source`（用户提供 / 论文 / AI 绘制 / 网络 四选一前缀）；**同一位图只嵌一次**——多页复用走资产库（`<svg class="assets" width="0" height="0" aria-hidden="true" focusable="false">` 内 `<symbol id="asset-…" viewBox="0 0 W H" data-source="…"><image href="data:…" width="W" height="H"/></symbol>` 定义一次，页内 `<svg viewBox="0 0 W H" role="img" aria-label="…"><use href="#asset-…"/></svg>` 引用），相同 data URI 出现两次 checker 判 F12 失败；
- 斜体按 APA 7 在生成时直接写 `<i>`（期刊名与卷号、书名、报告名）；斜体只用于拉丁文字与统计符号，中文不斜体、中文强调用 `<b>`；现场补改在编辑模式下用 Ctrl+I；
- 字体在生成时按内容与风格通过 ✂ THEME-TOKENS ✂ 的 `--font-en` / `--font-zh` 令牌一次定好（默认不换，换须策划稿报备＋用户确认），只用系统字体并写 Windows/macOS/Linux 三层回退，禁网络字体与内嵌字体文件，不做运行时切换机件；
- 内联脚本任何位置（包括 JS 注释和字符串）不得出现 script 结束标签的字面量——HTML 解析器会当场截断脚本；
- 不为「简化实现」砍掉契约里的任何能力。
