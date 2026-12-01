---
name: agent-deck
description: |
  agent-deck·单文件 HTML 幻灯片生成器（HTML 取代 PPT：可放映、可现场编辑、可一键导 PDF、版本记录内嵌文件中）。用于生成新汇报或增量修改现有 agent-deck 文件。
  触发：用户输入 /agent-deck；或明确要求做「HTML 幻灯片 / 网页幻灯片 / agent-deck 格式的汇报」。
  不触发：用户要 .pptx / PPT 文件时；泛泛聊 HTML、演示技巧、汇报内容本身而没要幻灯片时。
---

# agent-deck 幻灯片生成

> 安装：把本目录复制为 `~/.claude/skills/agent-deck/`（Windows: `%USERPROFILE%\.claude\skills\agent-deck\`）。
> 建议把整个 agent-deck 仓库 clone 到本地，并把下面的路径改成你的仓库路径；也可以直接引用 GitHub 原始文件。

## 资产（契约必读，其余按需）

- **契约**：仓库根目录 `PROMPT.md` —— 读文首至「## A+.」之前（路由＋A/A-pro/A-max），再读「## B.」至文末（B/C/验收清单/F1–F12）；「## A+.」整段只在开发新母版时读（母版填充时契约 1–7 由母版机件携带、checker 机检）；（例外：F8 修机检锚点时回查 A+ 第 7 条；讲稿以 aside.notes 为唯一来源，见 A+ 第 8 条）
- **基底**：仓库根目录 `template.html` —— 学术浅色母版（正典）；路演/发布/提案场景改用 `masters/corporate.html`（企业暗色，场景路由见 PROMPT.md 文首；其 THEME-TOKENS 换色须经用户确认）；
- **视觉**：仓库根目录 `DESIGN.md` —— A-max 创作、动 UI 或新画图表（照抄母版第 5 页只换数据的除外）时读；
- **配图**：`skill/references/figure-guide.md` —— 画任何内嵌 SVG 插图或新图表前读（照抄母版第 5 页只换数据时免）；
- 仓库地址：https://github.com/DENGYUFAN0/agent-deck 。

## 流程

1. **收集内容**：向用户要大纲/素材；没给全的按场景惯例补【】占位符，不要空着也不要编造。
2. **生成方式**：
   - 新汇报 → 母版填充：只改 ✂ CONTENT-START/END 界标之内 + title + meta deck-id，机件（样式/脚本/工具栏/浮层）一个字符不动；做法：复制母版到目标文件名 → 先 Grep 界标取行号，只局部 Read 目标文件第 1–10 行（title/deck-id）与 ✂ CONTENT-START … CONTENT-END ✂ 段；A-max 或企业母版换肤时，另局部 Read custom-style 与 THEME-TOKENS 段 → 只用 Edit 改这些段；不用 Write 整份重写（机件逐字重打约 10k 输出 token，也是 F2 截断的来源）。
   - 用户点名要创造感 → 走 PROMPT.md 的 A-max 创作模式（自由构版 + custom-style 区仅 .x- 前缀类 + 令牌换肤须确认），建议先出策划稿（A-pro）；
   - 改现有 deck → 按 PROMPT.md B 段规则增量修改，不破坏 meta / revision-log 结构。先 Grep 定位目标页，再局部 Read＋Edit，不整份读写。
3. **元数据**：deck-id = 主题英文或拼音 + 日期（如 `topic-20260707`）；新文件 deck-version 从 1 起；文件名 `主题_v01_日期.html`。
4. **默认值**（用户没说就用这些）：汇报人【姓名】占位；16:9 学术浅色；语言跟随用户；组会场景用模板的 7 页正文结构＋可选第 8 页参考文献（素材有引用才保留）。
5. **产出后必须自动验证**：`node checker/check.mjs "<deck 绝对路径>"`（自动退到 Edge 通道）36/36 全过（已覆盖 window.deck API、翻页、localStorage 暂存、serialize DOCTYPE＋revision-log、零外部资源/请求、位图来源、地图纪律、重复嵌图、资产库）；仅当 checker 起不了浏览器时，才退回预览面板手测 window.deck API、翻页、localStorage 暂存、serialize、零外部引用五项；
6. **交付**：给出文件路径 + 提醒用户跑 PROMPT.md 文末 60 秒验收清单里机器测不了的两条：断网双击打开、导出 PDF 核对页数与 16:9；需打印讲稿时跑 `tools/script_docx.py --mode teleprompter|compact <deck.html>`；要在学校讲台等双屏场合放映时，告知「容错三档」（自动：系统设为扩展屏＋新版 Chrome／Edge；手动：把 deck 窗口拖到投影屏按 F，演讲者窗口留在自己屏；单屏·复制屏：F 全屏照旧）与规则：在哪块屏按 S，备注就留在哪块屏，幻灯片去另一块屏；首次授权后需再按一次 S。旧 deck 没有新演讲者视图时，先跑 `python tools/upgrade_machinery.py <deck.html>` 升级机件再交付。

## 复杂 deck 可选流水线

需要从同一内容派生第二份产物（英文孪生版 / 讲稿 docx / 备份 PPT / 资产库位图）时启用：

**内容源** → **build 拼母版** → **checker 36 项** → **shots 逐页截图/PDF** → **script_docx 讲稿**

- **内容源**：片段或 spec 文件（YAML/JSON/Python）或现有 deck 某个页面；
- **build**（build.py / build.js）：单向生成器，按 template.html 的 title/deck-id 字面量拼接目标母版（仅对学术正典有效，企业母版走母版填充）；
- **checker**：`cd checker && node check.mjs <deck.html>`（`<deck.html>` 用绝对路径）验证 36 项全过；
- **shots**：`node checker/shots.mjs <deck.html> --out <dir>` 逐页截 PNG 与输出 PDF；
- **script_docx**：`python tools/script_docx.py <deck.html> --mode teleprompter|compact --out <file.docx>` 生成讲稿；中英两版时加 `--pair <另一语言deck>`；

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
