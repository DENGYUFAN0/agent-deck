# DESIGN.md — agent-deck 视觉规范（瘦身版）

动 UI 前先读本文件。身份定位：**学术浅色**——干净、克制、投影友好，让内容而非装饰说话。与 compass 家族浅色正典同源。

## 色板（CSS 变量，写死在 :root）

| 变量 | 值 | 用途 |
|------|-----|------|
| `--bg` | `#ffffff` | 幻灯片底 |
| `--ink` | `#1a2332` | 正文 |
| `--muted` | `#5a6b7f` | 次要文字、注释、页脚 |
| `--accent` | `#0f4c81` | 主色：标题下划线、强调、图表主体 |
| `--accent-2` | `#1a7f8e` | 辅色：kicker、进度条、编辑高亮 |
| `--line` | `#dde4ec` | 分隔线、表格边框、图表网格 |
| `--soft` | `#f4f7fa` | 浅底色块、表头 |

语义色（不进变量）：完成 `#e3f3e8/#1d7a43`，进行中 `#fff3d6/#8a6100`，风险 `#fde5e0/#b3372a`。

## 字体与字号（1280×720 设计稿）

- 字体栈由 `--font-en` / `--font-zh` 令牌组成（✂ THEME-TOKENS ✂ 内），生成时按内容与风格一次定好，默认 `-apple-system,"Segoe UI"` + `"Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Malgun Gothic"`；衬线学术预设示例：`--font-en:"Times New Roman",Times,Georgia;` `--font-zh:"Noto Serif SC","Source Han Serif SC","STZhongsong","Songti SC","SimSun";`——**禁网络字体、禁内嵌字体文件**（零依赖红线）。
- 封面 h1 60px / 内页 h2 36px / h3 22px / 正文 24px / 注释 16px / 页脚 13px / .refs 13px（参考文献页，唯一豁免）。
- 正文**不小于 22px**，投影可读是底线。

## 版式规则

- 页面统一内边距 `56px 84px 96px`（底部留给页脚）；封面例外。
- 章节页统一开头：kicker（15px、字距 .22em、辅色、格式 `01 · 章节名`）→ h2 → 主色 64×4px 短下划线。
- 一页一个重点；两栏用 `.cols/.col`（gap 44px）；重点结论用 `.box`（浅底+主色左边线）。
- 页脚 `.slide-foot`：左侧题目缩写，右侧页码（JS 填充）。

## 图表

- 一律内联 SVG，网格线 `--line`，非重点柱 `#b9c9d9`，重点柱 `--accent`；数值标在柱顶，坐标轴文字 14–15px `--muted`。
- 交互（L2 可选）：图形元素带 `data-label`/`data-value`，放映态悬停查值；**柱顶静态数值不许省**——它是 PDF 的降级呈现。
- 资产形式优先级：CSS/SVG 矢量 → KB 级小位图 base64 → 照片最后手段；禁位图截图（不可编辑、文件暴涨）。
- 地图纪律：不直接加入任何地图，唯一例外是用户亲手提供的地图文件（标 `data-source: 用户提供：文件名`）。
- 位图必带 `data-source`（用户提供 / 论文 / AI 绘制 / 网络 四选一前缀）。
- 同图多页只嵌一次：走资产库（`<svg class="assets">` 内 `symbol` 定义、页内 `use` 引用），禁止重复内嵌同一 data URI。
- 斜体规范：引用与参考文献按 APA 7 直接写 `<i>`，斜体只用于拉丁文与统计符号，中文不斜体、强调用 `<b>`。
- 配图方法论与自检工具：见 `skill/references/figure-guide.md`；SVG 出图先用 `checker/render_svg.mjs` 自检 minFont/outside。

## Do / Don't

- Do：留白、对齐、同层级样式完全一致。
- Don't：渐变堆叠、阴影堆叠、动画切换、超过两个强调色、emoji 当图标（打印和跨平台渲染不稳）。
- 放映 UI（工具栏/浮层）是深色玻璃风 `rgba(18,24,32,.85)`，与幻灯片浅色内容形成"台上/台下"区隔；打印时必须全部隐藏。
