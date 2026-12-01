#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把一份旧机件的 agent-deck 文件升级到当前母版的机件（主脚本＋必要的样式钩子）。

用途：旧 deck 想用新机件的能力（如 v0.10.0 双屏演讲者放映）而不重新填充母版。
只换机件，不碰 ✂ CONTENT ✂ 界标内的内容、主题令牌、创作样式区、版本记录。
永不覆盖原文件：默认输出到同目录的 <原名>_新机件.html。

用法:
    python tools/upgrade_machinery.py <deck.html> [--out <新文件>] [--master <母版.html>]

升级后请照常跑:
    node checker/check.mjs <新文件>
    node checker/presenter_check.mjs <新文件>
"""
import argparse
import io
import os
import re
import sys

SCRIPT_RE = re.compile(r"<script>(.*?)</script>", re.S)
BTN_RE = re.compile(r'<button id="presBtn" title="[^"]*">')
HELP_RE = re.compile(r"<span><kbd>S</kbd></span><span>[^<]*</span>")
# (判定已有的标志串, 要补的整行, 插在哪一行之后)
CSS_HOOKS = [
    (".slide.measuring aside.notes", ".slide.measuring aside.notes{display:none !important;}", ".slide aside.notes{display:none;}"),
    ("#deck>.assets{", "#deck>.assets{position:absolute;width:0;height:0;overflow:hidden;}", ".slide:focus{outline:none;}"),
]


def read(path):
    with io.open(path, encoding="utf-8", newline="") as f:
        return f.read()


def main_script(html, what):
    blocks = SCRIPT_RE.findall(html)
    if not blocks:
        sys.exit("错误：%s 里找不到 <script> 块" % what)
    block = max(blocks, key=len)
    if "function openPresenter" not in block or "window.deck=" not in block:
        sys.exit("错误：%s 的主脚本不像 agent-deck 机件（缺 openPresenter 或 window.deck）" % what)
    return block


def main():
    ap = argparse.ArgumentParser(description="把旧机件的 agent-deck 文件升级到当前母版的机件")
    ap.add_argument("deck")
    ap.add_argument("--out")
    ap.add_argument("--master", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "template.html"))
    a = ap.parse_args()

    master, deck = read(a.master), read(a.deck)
    new, old = main_script(master, "母版"), main_script(deck, "deck")
    notes = []

    if new == old:
        print("机件已是最新，无需升级。")
        return

    # 新脚本用到、且母版 HTML 里确有的元素 id，旧 deck 也必须有，否则脚本运行时会报错
    master_html = master.replace(new, "")
    deck_html = deck.replace(old, "")
    ids = set(re.findall(r"\$\('#([\w-]+)'\)", new)) | set(re.findall(r"getElementById\('([\w-]+)'\)", new))
    missing = sorted(i for i in ids if 'id="%s"' % i in master_html and 'id="%s"' % i not in deck_html)
    if missing:
        sys.exit("错误：deck 的机件太旧，缺这些元素：%s\n请改走 PROMPT.md 的 C 段，把内容迁到新母版。" % "、".join(missing))

    out = deck.replace("<script>" + old + "</script>", "<script>" + new + "</script>", 1)
    notes.append("主脚本 %d → %d 字符" % (len(old), len(new)))

    nl = "\r\n" if "\r\n" in deck else "\n"
    for flag, line, anchor in CSS_HOOKS:
        if flag in out:
            continue
        if flag.startswith("#deck>.assets") and 'class="assets"' not in out:
            continue  # 没用资产库就不需要这个钩子
        if out.count(anchor) < 1:
            sys.exit("错误：找不到样式锚点「%s」，无法补钩子「%s」。请改走 C 段迁移。" % (anchor, line))
        out = out.replace(anchor, anchor + nl + line, 1)
        notes.append("补样式钩子 " + line)

    for rx, name in ((BTN_RE, "「演讲者」按钮提示"), (HELP_RE, "帮助面板 S 行")):
        m_new, m_old = rx.search(master), rx.search(out)
        if m_new and m_old and m_new.group(0) != m_old.group(0):
            out = out[:m_old.start()] + m_new.group(0) + out[m_old.end():]
            notes.append("更新" + name)

    # 内容区必须逐字不变
    cut = lambda s: s[s.find("CONTENT-START"):s.find("CONTENT-END")]
    if "CONTENT-START" in deck and cut(deck) != cut(out):
        sys.exit("错误：升级动到了内容区，已放弃写出。")

    dst = a.out or os.path.splitext(a.deck)[0] + "_新机件.html"
    if os.path.abspath(dst) == os.path.abspath(a.deck):
        sys.exit("错误：输出路径与原文件相同。本工具不覆盖原文件。")
    with io.open(dst, "w", encoding="utf-8", newline="") as f:
        f.write(out)
    print("已写出：%s（%d 字节）" % (dst, len(out.encode("utf-8"))))
    for n in notes:
        print("  - " + n)
    print("内容区逐字未变。请再跑 checker/check.mjs 与 checker/presenter_check.mjs 复核。")


if __name__ == "__main__":
    main()
