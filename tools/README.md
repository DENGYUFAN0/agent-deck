# tools/upgrade_machinery.py —— 旧 deck 机件升级

把旧机件的 deck 升到当前母版的机件：换主脚本，补缺的样式钩子，更新「演讲者」按钮提示与帮助面板 S 行；✂ CONTENT ✂ 界标内的内容、主题令牌、创作样式区、版本记录都不动。不覆盖原件，默认另存 `<原名>_新机件.html`。机件太旧（缺新脚本要用的元素）时拒绝并提示改走 PROMPT.md 的 C 段迁移。只用标准库。

```
python tools/upgrade_machinery.py <deck.html> [--out <新文件>] [--master <母版.html>]
```

升级后照常跑 `node checker/check.mjs <新文件>` 与 `node checker/presenter_check.mjs <新文件>` 复核。

# tools/script_docx.py —— 讲稿打印版生成器

从 deck HTML 生成可打印的讲稿 Word 文档（`.docx`）。

## 依赖

- Python 3，`python-docx`（本机已装 1.2.0）。
- 不需要新装任何依赖；解析 HTML 用标准库正则（不引入 `html.parser` 之外或第三方 HTML 解析库）。

## CI 范围

仓库 `.github/workflows/ci.yml` 是 **node-only**：只装 Node 与 Playwright，跑
`node check.mjs`，不装 Python、不跑本脚本。`tools/script_docx.py` 不在 CI 覆盖范围内，
需要本地手动运行验证。

## 数据源

**讲稿唯一来源是 deck HTML 里的 `aside.notes`**：不读取任何 `notes.json`、`spec.py`
或其他项目自带的讲稿数据文件。逐个 `<section class="slide">` 提取：

- 序号（页面在文件中出现的顺序）、`data-sid`（可无）；
- 标题：该 slide 内第一个 `<h1>`，没有则取第一个 `<h2>`；
- `aside.notes` 内的每一行：优先按 `<p>` 切分；一个 `<p>` 都没有则退化为按
  `<br>` 切，再没有则按源文件里的换行符切；
- `<b>…</b>` 视为重读/难词标记，docx 里渲染为加粗；
- 同一个 `aside` 内，一行的纯文本里含中日韩表意文字（CJK）即归为“中文对照行”，
  否则归为“英文讲述行”。

## 用法

```
python tools/script_docx.py <deck.html> --mode teleprompter|compact \
    [--pair <deck2.html>] [--out <file.docx>] [--wpm 130] [--cpm 250]
```

- `<deck.html>`：主 deck 文件（必填）。
- `--mode`：`teleprompter` 或 `compact`（必填）。
- `--pair <deck2.html>`：另一语言的 deck，用于给主 deck 缺失中文对照的页补上中文行
  （按 `data-sid` 配对，两边都没有 `data-sid` 或配不上时按位置序号配对）。
- `--out`：输出路径，默认与主 deck 同目录、命名为 `<deck 文件名>_teleprompter.docx`
  或 `<deck 文件名>_compact.docx`。
- `--wpm` / `--cpm`：估时用的英文词/分钟、中文字/分钟语速，默认 130 / 250；某页的
  `aside`（或其所在 `section`）若带 `data-secs` 属性，该页直接用这个秒数，不再估算。

## 两种模式

### teleprompter（英文上台）

一页 Word 对应一页幻灯片：页首标出第几页/sid、本页估时与累计时长；页面标题（大字
加粗）；英文讲述行按句子拆开、每句独立一行、15pt、悬挂缩进；中文对照行（本 deck
自带的，或 `--pair` 配对来的）紧随其后、11pt 灰字。页眉写 deck 标题，页脚写页码。
第一页是全篇一览表（页号 / 标题 / 估时 → 累计）。

### compact（中文紧凑打印）

10.5pt 小字号、1.5cm 窄边距、不插入分页符（连续排版，由 Word 自动分实际打印页）；
每张幻灯片一个小标题（含估时/累计）加原样的备注段落（不拆句）；文末给出总页数、
总字数与总估时。

## 自检

生成后立刻重新从磁盘读回该 `.docx`，把所有段落（含表格单元格内的）文本拼接、合并
空白后，逐条断言每个用到的 `aside.notes` `<p>` 行（含 `--pair` 配对进来的行）的纯
文本原样能在读回文本里找到；缺一律打印为 `FAIL` 并列出缺失内容，脚本以非零退出码
结束。标准输出还会打印一行统计：`页数 / 句数 / 字数 / 总时长`。
