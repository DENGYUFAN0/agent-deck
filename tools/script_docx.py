# -*- coding: utf-8 -*-
"""讲稿打印版生成器 —— agent-deck 配套工具。

数据源唯一：deck HTML 本身（不读 notes.json / spec.py）。逐 <section class="slide">
取序号 / data-sid（可无）/ h1 或 h2 标题 / aside.notes 里的每个 <p> 行（若 aside 内没有
<p>，退化为按 <br> 或按换行切）。<b> 视为重读/难词，docx 里渲染为加粗；同一 aside 内
含 CJK 字符的行视为中文对照行，其余视为英文讲述行。

CLI:
    python script_docx.py <deck.html> --mode teleprompter|compact
                           [--pair <deck2.html>] [--out <file.docx>]
                           [--wpm 130] [--cpm 250]

两种模式：
  teleprompter（英文上台）：一页一张幻灯片（页标题+页码），英文逐句一行、15pt 悬挂
      缩进，中文对照紧随其后、11pt 灰字；每页估时+累计时长条（有 data-secs 属性用它，
      否则英文按 --wpm 词/分、中文按 --cpm 字/分估算）；页眉页脚含 deck 标题与页码；
      首页一览表（页号/标题/估时）。--pair 给出另一语言的 deck 时，按 data-sid（缺失
      则按位置序号）配对，取该页的中文行拼进中文对照。
  compact（中文紧凑打印）：10.5pt 小字号、1.5cm 窄边距、不分页，每页幻灯片一个小标题
      加备注段落，末尾输出总字数与总时长。

自检：生成后重新从磁盘读回 docx，断言每个 aside 的每个 <p> 行（含 --pair 配对进来的
行）的纯文本（合并空白后）都能在读回文本里找到，缺一律列出并标 FAIL。
"""
import re
import os
import sys
import html
import argparse

from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

# ---------------------------------------------------------------- text utils
CJK_RE = re.compile(r'[㐀-鿿豈-﫿]')
TAG_RE = re.compile(r'<[^>]+>')
WS_RE = re.compile(r'\s+')
WORD_RE = re.compile(r'\S+')


def strip_tags(s):
    return html.unescape(TAG_RE.sub('', s))


def norm_ws(s):
    return WS_RE.sub(' ', s).strip()


def is_cjk(s):
    return bool(CJK_RE.search(s))


# ---------------------------------------------------------------- HTML parsing (deck is the only source)
SECTION_RE = re.compile(r'<section\b([^>]*)>(.*?)</section>', re.S)
CLASS_RE = re.compile(r'class="([^"]*)"')
DATASID_RE = re.compile(r'data-sid="([^"]*)"')
DATASECS_RE = re.compile(r'data-secs="([^"]*)"')
H1_RE = re.compile(r'<h1[^>]*>(.*?)</h1>', re.S)
H2_RE = re.compile(r'<h2[^>]*>(.*?)</h2>', re.S)
ASIDE_RE = re.compile(r'<aside\s+class="notes"([^>]*)>(.*?)</aside>', re.S)
P_RE = re.compile(r'<p[^>]*>(.*?)</p>', re.S)
BR_SPLIT_RE = re.compile(r'<br\s*/?>', re.I)
BOLD_SPLIT_RE = re.compile(r'(<b[^>]*>.*?</b>)', re.S)
BOLD_MATCH_RE = re.compile(r'^<b[^>]*>(.*?)</b>$', re.S)
TITLE_RE = re.compile(r'<title[^>]*>(.*?)</title>', re.S)


def parse_runs(raw_html):
    """raw inner-HTML of one line -> list[(text, bold)]; entities unescaped, tags stripped."""
    runs = []
    for chunk in BOLD_SPLIT_RE.split(raw_html):
        if not chunk:
            continue
        m = BOLD_MATCH_RE.match(chunk)
        if m:
            t = strip_tags(m.group(1))
            if t:
                runs.append((t, True))
        else:
            t = strip_tags(chunk)
            if t:
                runs.append((t, False))
    return runs


def line_plain(runs):
    return ''.join(t for t, _ in runs)


def parse_lines(aside_body):
    ps = P_RE.findall(aside_body)
    if ps:
        lines = [parse_runs(p) for p in ps]
    else:
        parts = BR_SPLIT_RE.split(aside_body)
        if len(parts) == 1:
            parts = aside_body.split('\n')
        lines = [parse_runs(p) for p in parts]
    return [l for l in lines if line_plain(l).strip()]


def parse_deck(path):
    text = open(path, encoding='utf-8').read()
    tm = TITLE_RE.search(text)
    deck_title = strip_tags(tm.group(1)).strip() if tm else os.path.splitext(os.path.basename(path))[0]
    slides = []
    idx = 0
    for m in SECTION_RE.finditer(text):
        attrs, body = m.group(1), m.group(2)
        cm = CLASS_RE.search(attrs)
        classes = cm.group(1).split() if cm else []
        if 'slide' not in classes:
            continue
        idx += 1
        sid_m = DATASID_RE.search(attrs)
        sid = sid_m.group(1) if sid_m else None
        h1 = H1_RE.search(body)
        h2 = H2_RE.search(body)
        if h1:
            title = strip_tags(h1.group(1)).strip()
        elif h2:
            title = strip_tags(h2.group(1)).strip()
        else:
            title = ''
        secs = None
        lines = []
        am = ASIDE_RE.search(body)
        if am:
            aside_attrs, aside_body = am.group(1), am.group(2)
            sm = DATASECS_RE.search(aside_attrs) or DATASECS_RE.search(attrs)
            if sm:
                try:
                    secs = float(sm.group(1))
                except ValueError:
                    secs = None
            lines = parse_lines(aside_body)
        en_lines = [l for l in lines if not is_cjk(line_plain(l))]
        zh_lines = [l for l in lines if is_cjk(line_plain(l))]
        slides.append(dict(idx=idx, sid=sid, title=title, en=en_lines, zh=zh_lines,
                            secs=secs, raw_lines=list(lines)))
    return deck_title, slides


def pair_zh(slides, pair_slides):
    """--pair: 用另一语言 deck 的中文行补齐本 deck 该页的中文对照（按 data-sid，缺失按位置序号）。"""
    by_sid = {s['sid']: s for s in pair_slides if s['sid']}
    for i, s in enumerate(slides):
        match = by_sid.get(s['sid']) if s['sid'] else None
        if match is None and i < len(pair_slides):
            match = pair_slides[i]
        if match:
            extra_zh = [l for l in match['raw_lines'] if is_cjk(line_plain(l))]
            if extra_zh:
                s['zh'] = s['zh'] + extra_zh
                s['raw_lines'] = s['raw_lines'] + extra_zh


# ---------------------------------------------------------------- timing
def count_units(plain, cjk):
    if cjk:
        return len(WS_RE.sub('', plain))
    return len(WORD_RE.findall(plain))


def line_seconds(plain, cjk, wpm, cpm):
    rate = cpm if cjk else wpm
    if not rate:
        return 0.0
    return count_units(plain, cjk) / rate * 60.0


def slide_seconds(s, wpm, cpm):
    if s['secs'] is not None:
        return s['secs']
    total = 0.0
    for l in s['en']:
        total += line_seconds(line_plain(l), False, wpm, cpm)
    for l in s['zh']:
        total += line_seconds(line_plain(l), True, wpm, cpm)
    return total


def mmss(sec):
    sec = int(round(sec))
    return '%d:%02d' % (sec // 60, sec % 60)


# ---------------------------------------------------------------- sentence split that preserves bold runs
SENT_SPLIT_RE = re.compile(r'(?<=[.!?])\s+')


def sentence_spans(full):
    spans = []
    pos = 0
    for m in SENT_SPLIT_RE.finditer(full):
        if m.start() > pos:
            spans.append((pos, m.start()))
        pos = m.end()
    if pos < len(full):
        spans.append((pos, len(full)))
    return spans


def slice_runs(runs, start, end):
    out = []
    pos = 0
    for t, b in runs:
        rs, re_ = pos, pos + len(t)
        if re_ > start and rs < end:
            a, bb = max(0, start - rs), min(len(t), end - rs)
            seg = t[a:bb]
            if seg:
                out.append((seg, b))
        pos = re_
    return out


def line_sentences(runs):
    full = line_plain(runs)
    spans = sentence_spans(full)
    if not spans:
        return [runs] if full.strip() else []
    return [slice_runs(runs, s, e) for s, e in spans]


# ---------------------------------------------------------------- docx helpers
EN_FONT, ZH_FONT = 'Calibri', '微软雅黑'


def font(run, size, bold=False, color=None, en=EN_FONT, zh=ZH_FONT):
    run.font.name = en
    run._element.rPr.rFonts.set(qn('w:eastAsia'), zh)
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color)
    return run


def para(doc, text=None, size=11, bold=False, color=None, space_after=4, line=1.15, keep=False):
    p = doc.add_paragraph()
    if text:
        font(p.add_run(text), size, bold=bold, color=color)
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(space_after)
    pf.line_spacing = line
    if keep:
        pf.keep_with_next = True
    return p


def add_runs(p, runs, size, color=None):
    for t, bold in runs:
        font(p.add_run(t), size, bold=bold, color=color)


def shade(p, fill='F2F2F7'):
    pPr = p._p.get_or_add_pPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), fill)
    pPr.append(shd)


def rule(p, color='C7C7CC', sz='6'):
    pPr = p._p.get_or_add_pPr()
    b = OxmlElement('w:pBdr')
    bt = OxmlElement('w:bottom')
    bt.set(qn('w:val'), 'single')
    bt.set(qn('w:sz'), sz)
    bt.set(qn('w:space'), '1')
    bt.set(qn('w:color'), color)
    b.append(bt)
    pPr.append(b)


def field(p, instr, size=9, color='8E8E93'):
    r = p.add_run()
    font(r, size, color=color)
    f1 = OxmlElement('w:fldChar')
    f1.set(qn('w:fldCharType'), 'begin')
    it = OxmlElement('w:instrText')
    it.set(qn('xml:space'), 'preserve')
    it.text = instr
    f2 = OxmlElement('w:fldChar')
    f2.set(qn('w:fldCharType'), 'end')
    r._r.append(f1)
    r._r.append(it)
    r._r.append(f2)


def page_break(doc):
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def header_footer(doc, deck_title, mode_label):
    sec = doc.sections[0]
    hp = sec.header.paragraphs[0]
    font(hp.add_run('%s · 讲稿打印版（%s）' % (deck_title, mode_label)), 9, color='8E8E93')
    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    font(fp.add_run('第 '), 9, color='8E8E93')
    field(fp, 'PAGE')
    font(fp.add_run(' 页 / 共 '), 9, color='8E8E93')
    field(fp, 'NUMPAGES')
    font(fp.add_run(' 页'), 9, color='8E8E93')


# ---------------------------------------------------------------- teleprompter
def build_teleprompter(deck_title, slides, wpm, cpm):
    doc = Document()
    sec = doc.sections[0]
    sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
    sec.top_margin = sec.bottom_margin = Cm(1.8)
    sec.left_margin = sec.right_margin = Cm(2.0)
    header_footer(doc, deck_title, 'teleprompter')

    secs_list = [slide_seconds(s, wpm, cpm) for s in slides]
    total = sum(secs_list)

    # cover / one-glance table
    para(doc, deck_title, 22, bold=True, space_after=2)
    para(doc, '讲稿打印版 · 一页一张幻灯片 · 英文逐句大字，中文对照灰字紧随', 11, color='6E6E73', space_after=10)
    p = para(doc, space_after=10)
    shade(p, 'F2F2F7')
    font(p.add_run('时长  '), 11, bold=True)
    font(p.add_run('全稿约 %s（按 %d 词/分·%d 字/分估算；标 data-secs 的页用实值）' % (mmss(total), wpm, cpm)), 11)
    para(doc, '%d 页一览' % len(slides), 13, bold=True, space_after=4, keep=True)
    tbl = doc.add_table(rows=1, cols=3)
    tbl.style = 'Table Grid'
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    for c, t in zip(tbl.rows[0].cells, ['页', '标题', '估时 → 累计']):
        c.text = ''
        font(c.paragraphs[0].add_run(t), 10, bold=True)
    cum = 0.0
    for s, sc in zip(slides, secs_list):
        cum += sc
        row = tbl.add_row().cells
        vals = [str(s['idx']), s['title'] or '(无标题)', '~%s → %s' % (mmss(sc), mmss(cum))]
        for c, t in zip(row, vals):
            c.text = ''
            font(c.paragraphs[0].add_run(t), 10)
    for row in tbl.rows:
        for c, w in zip(row.cells, [Cm(1.2), Cm(10.0), Cm(4.0)]):
            c.width = w
    page_break(doc)

    cum = 0.0
    for i, (s, sc) in enumerate(zip(slides, secs_list)):
        cum += sc
        p = para(doc, space_after=1, keep=True)
        font(p.add_run('Slide %d / %d' % (s['idx'], len(slides))), 11, bold=True, color='0071E3')
        if s['sid']:
            font(p.add_run('   sid=%s' % s['sid']), 9, color='8E8E93')
        p2 = para(doc, space_after=6)
        font(p2.add_run('本页 ~%s · 累计 %s' % (mmss(sc), mmss(cum))), 9, color='8E8E93')
        para(doc, s['title'] or '(无标题)', 18, bold=True, space_after=8, keep=True)
        if not s['en'] and not s['zh']:
            para(doc, '（无演讲者备注）', 10, color='A1A1A6', space_after=8)
        for line in s['en']:
            for sruns in line_sentences(line):
                p3 = para(doc, space_after=6, line=1.4)
                p3.paragraph_format.left_indent = Cm(0.6)
                p3.paragraph_format.first_line_indent = Cm(-0.6)
                add_runs(p3, sruns, 15, color='1D1D1F')
        if s['zh']:
            rl = para(doc, space_after=4, line=1.1)
            rule(rl, 'E5E5EA', '4')
            for line in s['zh']:
                p4 = para(doc, space_after=3, line=1.3)
                add_runs(p4, line, 11, color='8E8E93')
        if i < len(slides) - 1:
            page_break(doc)
    return doc, secs_list


# ---------------------------------------------------------------- compact
def build_compact(deck_title, slides, wpm, cpm):
    doc = Document()
    sec = doc.sections[0]
    sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
    sec.top_margin = sec.bottom_margin = Cm(1.5)
    sec.left_margin = sec.right_margin = Cm(1.5)
    st = doc.styles['Normal']
    st.font.name = EN_FONT
    st.font.size = Pt(10.5)
    st.element.rPr.rFonts.set(qn('w:eastAsia'), ZH_FONT)
    header_footer(doc, deck_title, 'compact')

    secs_list = [slide_seconds(s, wpm, cpm) for s in slides]
    total = sum(secs_list)

    para(doc, deck_title + ' · 讲稿打印版（紧凑）', 14, bold=True, space_after=3)
    para(doc, '共 %d 页幻灯片 · 不分页 · 讲稿唯一来源是各页 aside.notes' % len(slides), 9, color='7A8797', space_after=8)

    cum = 0.0
    for s, sc in zip(slides, secs_list):
        cum += sc
        p = para(doc, space_after=1, line=1.0, keep=True)
        shade(p, 'E9F2F9')
        font(p.add_run('P%02d  ' % s['idx']), 10, bold=True, color='0F4C81')
        font(p.add_run(s['title'] or '(无标题)'), 10, bold=True, color='1A2332')
        font(p.add_run('    ~%s · 累计 %s' % (mmss(sc), mmss(cum))), 8.5, color='7A8797')
        lines = s['en'] + s['zh']
        if not lines:
            para(doc, '（无演讲者备注）', 9.5, color='A1A1A6', space_after=4)
        for line in lines:
            p2 = para(doc, space_after=4, line=1.2)
            add_runs(p2, line, 10.5, color='1A2332')

    words = sum(count_units(line_plain(l), is_cjk(line_plain(l))) for s in slides for l in s['en'] + s['zh'])
    p = para(doc, space_after=0)
    shade(p, 'F4F7FA')
    font(p.add_run('总计  '), 10, bold=True, color='0F4C81')
    font(p.add_run('%d 页幻灯片 · 共 %d 字/词 · 约 %s（%d 词/分·%d 字/分估算）' % (len(slides), words, mmss(total), wpm, cpm)), 10, color='1A2332')
    return doc, secs_list


# ---------------------------------------------------------------- stats + self-check
def compute_stats(slides, secs_list, mode):
    pages = len(slides)
    sentences = 0
    words = 0
    for s in slides:
        for line in s['en']:
            plain = line_plain(line)
            words += count_units(plain, False)
            sentences += len(line_sentences(line)) if mode == 'teleprompter' else (1 if plain.strip() else 0)
        for line in s['zh']:
            plain = line_plain(line)
            words += count_units(plain, True)
            sentences += 1 if plain.strip() else 0
    return dict(pages=pages, sentences=sentences, words=words, total_secs=sum(secs_list))


def self_check(doc, slides):
    texts = [p.text for p in doc.paragraphs if p.text]
    for t in doc.tables:
        for row in t.rows:
            for c in row.cells:
                texts.extend(p.text for p in c.paragraphs if p.text)
    flat = norm_ws(' '.join(texts))
    bad = []
    for s in slides:
        for line in s['raw_lines']:
            plain = norm_ws(line_plain(line))
            if plain and plain not in flat:
                bad.append((s['idx'], plain[:60]))
    return bad


# ---------------------------------------------------------------- CLI
def main():
    ap = argparse.ArgumentParser(description='从 deck HTML 的 aside.notes 生成讲稿打印版 docx（唯一数据源）')
    ap.add_argument('deck', help='deck HTML 文件路径')
    ap.add_argument('--mode', required=True, choices=['teleprompter', 'compact'])
    ap.add_argument('--pair', help='另一语言的 deck HTML，用于按 data-sid/序号配对补齐中文对照')
    ap.add_argument('--out', help='输出 .docx 路径，默认与 deck 同目录、按 <stem>_<mode>.docx 命名')
    ap.add_argument('--wpm', type=float, default=130, help='英文语速，词/分钟，默认 130')
    ap.add_argument('--cpm', type=float, default=250, help='中文语速，字/分钟，默认 250')
    args = ap.parse_args()

    if not os.path.isfile(args.deck):
        sys.exit('deck 文件不存在: %s' % args.deck)
    if args.pair and not os.path.isfile(args.pair):
        sys.exit('--pair 文件不存在: %s' % args.pair)

    deck_title, slides = parse_deck(args.deck)
    if args.pair:
        _, pair_slides = parse_deck(args.pair)
        pair_zh(slides, pair_slides)

    if args.mode == 'teleprompter':
        doc, secs_list = build_teleprompter(deck_title, slides, args.wpm, args.cpm)
    else:
        doc, secs_list = build_compact(deck_title, slides, args.wpm, args.cpm)

    out = args.out or (os.path.splitext(args.deck)[0] + ('_teleprompter.docx' if args.mode == 'teleprompter' else '_compact.docx'))
    doc.save(out)

    stats = compute_stats(slides, secs_list, args.mode)
    reread = Document(out)
    bad = self_check(reread, slides)

    print('统计：页数=%d 句数=%d 字数=%d 总时长=%s' % (stats['pages'], stats['sentences'], stats['words'], mmss(stats['total_secs'])))
    if bad:
        print('自检：FAIL（缺 %d 处）' % len(bad))
        for idx, snippet in bad:
            print('  slide %d: %r' % (idx, snippet))
    else:
        print('自检：PASS')
    print('written', out)
    if bad:
        sys.exit(1)


if __name__ == '__main__':
    main()
