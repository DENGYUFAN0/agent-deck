# 配图方法论 — 内嵌 SVG 插图

deck 内任何手绘内嵌 SVG 插图（非图表坐标轴、非资产库照片）都按本指南执行。目的：插图在投影/PDF 上清晰可读、风格与全 deck 统一、不触发 checker 失分项。

## A. 硬规则（触犯任一条即视为不合格）

1. 根元素严格写成 `<svg viewBox="0 0 W H" role="img" aria-label="…">`；根标签**不写 width/height**（交给 CSS 缩放）；UTF-8；不写 XML 声明、不写 DOCTYPE。
2. 允许元素：`g rect circle ellipse line polyline polygon path text tspan defs marker linearGradient(节制使用) title`。**禁止**：`<style>` 元素、`script` `image` `foreignObject`、任何 `http(s)://` 外链、`class=` 属性、emoji、网络字体。**不设 `font-family`**——文字继承 deck 字体令牌 `--font-en`/`--font-zh`。颜色一律用令牌变量并写在 `style` 属性里，如 `style="fill:var(--accent)"`（正典母版第 5 页图表就是这么写的；`fill="var(--accent)"` 这种呈现属性写法 Chrome 不解析 var()，会掉成黑色），禁写死十六进制（换母版换肤时插图要跟着变色）；`style` 属性只准放 fill/stroke 令牌，不放布局属性。
3. 所有 id（marker、gradient 等）在全 deck 范围唯一：每个 id 都加图号+语言前缀，如 `id="F05zh-arrow"`。
4. 字号按下方「字号三档」执行；文字不得越出 viewBox、不得与其他文字或不该压住的图形重叠；中文换行手动用 `<tspan x=… dy=…>` 拆行；离 viewBox 边缘留 ≥12 单位内边距。
5. 图表类（坐标轴/柱状/折线）：每个数据点/柱子都带 `data-label` 与 `data-value`；有意义的数值同时印成静态文字（PDF 降级呈现靠它，不能只靠 hover）。
6. 禁止任何地图（见下「地图纪律」）；禁止位图（除非按 DESIGN.md 位图规则单独处理，且带 `data-source`）；示意性图表（非真实数据）必须在图上自报「示意 / schematic」，禁止编造后不说明。
7. **自检循环**：改完/新画完，用下面「用法」一节的命令逐个渲染，命令会打印每张图的 `minFont` 与越框文字列表（`outside`）；再用 Read 工具打开生成的 PNG **实际看一眼**：修掉重叠、被裁字、拥挤、换行别扭。反复迭代到干净为止。不删除他人文件，只覆盖自己正在画的图。

## B. 图元规格（保持全 deck 图风统一）

**令牌色板**（写 `style="fill:var(--accent)"` 这类令牌名，不写死 hex；两栏 hex 只是给你判断实际观感用）：

| 令牌 | 学术母版 `template.html` | 企业母版 `masters\corporate.html` | 用途 |
|---|---|---|---|
| `--ink` | `#1a2332` | `#e8eef6` | 正文文字 |
| `--muted` | `#5a6b7f` | `#8fa1b8` | 次要文字、注释、坐标轴 |
| `--accent` | `#0f4c81` | `#38bdf8` | 主色：主体图形、主角色 |
| `--accent-2` | `#1a7f8e` | `#22d3ee` | 辅色：次角色、强调 |
| `--line` | `#dde4ec` | `#1e2d42` | 细线、网格、描边 |
| `--soft` | `#f4f7fa` | `#131f31` | 浅底色块 |

（`--bg` 学术 `#ffffff` / 企业 `#0d1420`，是预览页整体底色，不建议单独用在插图内部形状上。）

语义色沿用 DESIGN.md，不随母版换肤、也不进 `:root` 变量，直接写 hex：完成/好 `#e3f3e8` 底 `#1d7a43` 线；进行中/提示 `#fff3d6` 底 `#8a6100` 线；风险/坏 `#fde5e0` 底 `#b3372a` 线。

**字号三档**：插图标签 ≥ 16px；注释/脚注文字 ≥ 15px；图表坐标轴按 DESIGN.md 取 14–15px（`--muted`）。一个图里可以有一个「主角数字/词」放大到 30–56px，其余仍守三档下限。

**形状语言**：扁平、圆角（rx 10–18）、描边 2–3；不堆叠渐变、不加投影；留白宁多勿少。

**Person glyph**（全 deck 统一画法）：头部圆 `r=13`；身体是头下方一个约 40 宽 × 30 高的「圆肩」路径（例如以头心为原点：`M-20,34 q0,-18 20,-18 q20,0 20,18 z`）；用 `style="fill:var(--accent)"` / `var(--accent-2)` / `var(--muted)` 区分角色主次，具体哪个角色用哪个令牌按该图语境定，不强制统一映射。

**箭头**：描边 `var(--accent)` 或 `var(--muted)`，线宽 2.5–3，三角形箭头用 `<defs><marker>` 定义、id 按规则 3 加前缀。

**标签密度**：一张图是「配几个字的画」，不是文字条目列表——每图 ≤ 25 个短标签；双语 deck 里主语言在前，次语言用更小的 muted 文字跟在旁边/下方。

## C. 容器宽度换算

deck 正文区域内边距 `56px 84px 96px`（页面 1280 宽），可用内容全宽 = **1112px**；两栏布局 `.cols/.col`（gap 44px）时单栏宽 = **534px**。

`render_svg.mjs` 是按 SVG 自身 `viewBox` 尺寸 1:1 渲染并测 `minFont` 的——如果最终插入 deck 的容器宽度和 viewBox 宽度不一致（例如图按 652 宽画好，但塞进的是 534 宽的单栏槽位，会被 CSS 等比缩小），标注字号要按缩放比折算：`缩放比 = 容器实际宽度 ÷ viewBox 宽度`；折算后字号 = 标注字号 × 缩放比；折算后仍须满足上面的字号三档下限，否则在设计稿里就要把字号标大一档。

## D. 地图纪律

沿用 DESIGN.md：不得直接加入任何地图，唯一例外是用户亲手提供的地图文件（须标 `data-source: 用户提供：文件名`），手绘示意地图同样算地图、同样禁止。

**根 svg（以及 img/symbol/figure/image 标签）的 `aria-label`/`title`/`id`/`alt`/`class`/`data-source` 属性值都不得含子串 `map` 或 `地图`**——`roadmap`、`concept map`、`site map` 这类词也会命中，一律触发 checker 第 34 项「地图纪律」判定失败（除非该值同时标了 `用户提供：` / `user-provided:` 前缀）。

## E. 用法

```
node "D:\claude code\agent-deck\checker\render_svg.mjs" <svg文件...> --deck <deck.html> --out <输出目录>
```

- `--deck` 省略时默认取仓库根 `template.html` 的令牌；指向 `masters\corporate.html` 时预览背景/文字换成企业母版的暗色令牌，用来检查插图在企业母版下的实际观感。
- `--out` 省略时 PNG 写在每个 svg 原目录旁；给目录时统一写到该目录，文件名取 svg 原名换 `.png` 后缀。
- 输出每行给出 `minFont`（本图最小字号）与 `outside`（越框文字列表，`none` 表示无越框）——按「硬规则 7」逐图看 PNG、迭代到干净。
