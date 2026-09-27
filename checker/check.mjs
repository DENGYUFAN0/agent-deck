#!/usr/bin/env node
/**
 * agent-deck 合规校验器（conformance checker）
 *
 * 用法: node check.mjs <deck.html>
 *
 * 把 PROMPT.md 验收清单里机器可测的部分自动化：任何 agent 生成的 deck
 * 都能被机器验收，而不是靠人肉 60 秒。零依赖红线约束的是 deck 文件本身，
 * 不约束本工具（它是仓库的检验设备）。
 *
 * 依赖 Playwright（Chromium 系）。本机没装 Playwright 浏览器时，
 * 会依次回退到系统 Edge / Chrome。
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const argPath = process.argv[2];
if (!argPath) {
  console.error('用法: node check.mjs <deck.html>');
  process.exit(2);
}
const absPath = path.resolve(argPath);
const source = fs.readFileSync(absPath, 'utf8');
console.log(`agent-deck 合规校验: ${absPath}`);

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? '  — ' + detail : ''}`);
}
function warn(name, detail = '') {
  console.log(`  ! ${name}${detail ? '  — ' + detail : ''}（警告，不计失败）`);
}

/* ================= 静态检查 ================= */
console.log('\n[静态检查]');
check('无外部资源引用（script src / 外链样式 / @import / url(http) / iframe / 外链 img·object·embed）',
  !/<script[^>]+\bsrc\s*=|<link\s[^>]*\bhref\s*=\s*["']https?:|@import\s|url\(\s*["']?https?:|<iframe\s[^>]*src=|<img\s[^>]*src\s*=\s*["']https?:|<object\s[^>]*data\s*=\s*["']https?:|<embed\s[^>]*src\s*=\s*["']https?:/i.test(source));
check('打印页面尺寸 @page size:1280px 720px',
  /@page\s*\{[^}]*size\s*:\s*1280px\s+720px/i.test(source));
check('meta deck-id 存在', /<meta\s+name="deck-id"\s+content="[^"]+"/.test(source));
check('meta deck-version 存在', /<meta\s+name="deck-version"\s+content="\d+"/.test(source));
check('内嵌版本记录 revision-log 存在',
  /<script\s+type="application\/json"\s+id="revision-log">/.test(source));
check('保存实现：File System Access API + 下载兜底',
  /showSaveFilePicker/.test(source) && /\.download\s*=/.test(source));
check('母版内容界标存在（CONTENT-START / CONTENT-END）',
  source.includes('CONTENT-START') && source.includes('CONTENT-END'));
/* 创作模式（A-max）样式区：只准 .x- 前缀类与 @ 规则，禁止触碰机件/基础组件选择器 */
{
  const customBlock = (source.match(/<style id="custom-style">([\s\S]*?)<\/style>/) || [, ''])[1];
  const badSel = [];
  if (customBlock) {
    const css = customBlock.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{/g)) {
      for (const s of m[1].trim().split(',').map(x => x.trim()).filter(Boolean)) {
        // 2026-09-07 修：此前只看选择器**开头**，于是 `.x-foo .slide-title{}` 这类
        //   「以自己的类起头、实则越权覆盖机件类」的写法能全身而过（后代组合器绕过）。
        //   现在要求：整条选择器里出现的每一个类/ID 都必须是 .x- 前缀；
        //   纯元素与伪类部分（如 `.x-foo > span`、`.x-foo:hover`）仍然允许。
        const parts = s.split(/[\s>+~]+/).filter(Boolean);
        const noForeignClass = parts.every(p =>
          (p.match(/[.#][-\w]+/g) || []).every(t => t.startsWith('.x-')));
        const ok = (s.startsWith('.x-') && noForeignClass)
          || s.startsWith('@')
          || /^(from|to|\d+%)$/.test(s);
        if (!ok) badSel.push(s);
      }
    }
  }
  check('创作样式区安全（仅 .x- 前缀 / @ 规则，禁越界机件）', badSel.length === 0,
    badSel.length ? '越界选择器: ' + badSel.slice(0, 3).join(' | ')
                  : (customBlock.replace(/\/\*[\s\S]*?\*\//g, '').trim() ? '有创作样式且全部合规' : '专区留空'));
}

/* 33–36 共用：取标签自身某属性的值（不看内容，只看开标签） */
function attrVal(tag, name) {
  const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*(["\'])((?:(?!\\1)[\\s\\S])*)\\1', 'i'));
  return m ? m[2] : null;
}
function elemLabel(tag) {
  return attrVal(tag, 'alt') || attrVal(tag, 'id') || tag.slice(0, 40).replace(/\s+/g, ' ');
}

/* 33: 位图来源标注 —— 每个 img、资产库(.assets 块内)每个 symbol 必须带非空 data-source */
{
  const assetsBlockMatch = source.match(/<svg\b[^>]*\bclass="assets"[^>]*>([\s\S]*?)<\/svg>/i);
  const assetsBlock = assetsBlockMatch ? assetsBlockMatch[1] : '';
  const imgTags = source.match(/<img\b[^>]*>/gi) || [];
  const symbolTags = assetsBlock.match(/<symbol\b[^>]*>/gi) || [];
  const bitmapTags = imgTags.concat(symbolTags);
  const noSource = bitmapTags.filter(t => !(attrVal(t, 'data-source') || '').trim());
  check('位图来源标注（每个 img / 资产库 symbol 带 data-source）', noSource.length === 0,
    bitmapTags.length === 0 ? '无位图'
      : (noSource.length ? '缺失: ' + noSource.slice(0, 3).map(elemLabel).join('、')
                         : `共 ${bitmapTags.length} 个位图均已标注`));
}

/* 34: 地图纪律 —— 判定词命中的图必须标「用户提供」；源码任何位置不得命中地图服务黑名单 */
{
  const mapWords = ['map', 'atlas', '地图', '地形图', '行政区划'];
  const mapBlacklist = ['leaflet', 'openstreetmap', 'mapbox', 'amap.com', 'map.baidu', 'google.com/maps', 'tianditu', '<iframe'];
  const tagRe = /<(?:img|svg|symbol|figure|image)\b[^>]*>/gi;
  const badElems = [];
  let mapTagMatch;
  while ((mapTagMatch = tagRe.exec(source))) {
    const tag = mapTagMatch[0];
    const hit = ['alt', 'aria-label', 'title', 'id', 'class', 'data-source'].some(a => {
      const v = attrVal(tag, a);
      return v && mapWords.some(w => v.toLowerCase().includes(w.toLowerCase()));
    });
    if (hit) {
      const src = attrVal(tag, 'data-source');
      if (!src || !/^(用户提供|user-provided)\s*[:：]/i.test(src)) badElems.push(elemLabel(tag));
    }
  }
  const lowerSource = source.toLowerCase();
  const blacklistHits = mapBlacklist.filter(w => lowerSource.includes(w.toLowerCase()));
  const mapParts = [];
  if (badElems.length) mapParts.push('疑似地图未标用户提供: ' + badElems.slice(0, 3).join('、'));
  if (blacklistHits.length) mapParts.push('命中地图服务黑名单: ' + blacklistHits.join('、'));
  check('地图纪律（地图只认用户提供；禁地图服务）', badElems.length === 0 && blacklistHits.length === 0,
    mapParts.join('；'));
}

/* 35: 重复内嵌图片 —— 同一 data URI（payload ≥2000 字符才计）只许出现一次 */
{
  const dataUriRe = /data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)/gi;
  const uriCounts = new Map();
  let uriMatch;
  while ((uriMatch = dataUriRe.exec(source))) {
    const payload = uriMatch[1];
    if (payload.length < 2000) continue;
    uriCounts.set(payload, (uriCounts.get(payload) || 0) + 1);
  }
  const dupGroups = [...uriCounts.entries()].filter(([, c]) => c >= 2);
  if (dupGroups.length === 0) {
    check('重复内嵌图片（同一 data URI 只许出现一次）', true, `唯一位图 ${uriCounts.size} 个`);
  } else {
    const wastedKB = dupGroups.reduce((sum, [p, c]) => sum + p.length * (c - 1), 0) / 1024;
    check('重复内嵌图片（同一 data URI 只许出现一次）', false,
      `${dupGroups.length} 处重复，白占 ${wastedKB.toFixed(1)} KB（文件里存的是 base64 文本，1 字符=1 字节）；改用资产库 symbol+use`);
  }
}

/* 36: 资产库引用完整 —— use 指向的 id 必须存在；.assets 内每个 symbol 必须被至少一个 use 引用 */
{
  const assetsBlockMatch = source.match(/<svg\b[^>]*\bclass="assets"[^>]*>([\s\S]*?)<\/svg>/i);
  const assetsBlock = assetsBlockMatch ? assetsBlockMatch[1] : '';
  const symbolIds = (assetsBlock.match(/<symbol\b[^>]*>/gi) || [])
    .map(t => attrVal(t, 'id')).filter(Boolean);
  const useRefs = (source.match(/<use\b[^>]*>/gi) || [])
    .map(t => attrVal(t, 'xlink:href') || attrVal(t, 'href'))
    .filter(h => h && h.startsWith('#'))
    .map(h => h.slice(1));
  const idExists = id => new RegExp('\\bid\\s*=\\s*["\']' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '["\']').test(source);
  const dangling = [...new Set(useRefs.filter(id => !idExists(id)))];
  const unused = symbolIds.filter(id => !useRefs.includes(id));
  const assetProblems = [];
  if (dangling.length) assetProblems.push('悬空引用: ' + dangling.slice(0, 3).map(id => '#' + id).join('、'));
  if (unused.length) assetProblems.push('闲置资产: ' + unused.slice(0, 3).map(id => '#' + id).join('、'));
  /* 资产库要求机件带 #deck>.assets 钩子：没有它，打印态容器留在文档流里，PDF 会多出一页空白（导读03 v05 实测 38≠37） */
  if (assetsBlockMatch && !/#deck\s*>\s*\.assets\s*\{/.test(source)) {
    assetProblems.push('机件缺 #deck>.assets 钩子（v0.8.0 之前的旧机件需补一行，否则 PDF 多一页空白）');
  }
  if (!assetsBlockMatch && useRefs.length === 0) {
    check('资产库引用完整（use 指向存在的 asset id，asset 无闲置，机件带钩子）', true, '无资产库');
  } else {
    check('资产库引用完整（use 指向存在的 asset id，asset 无闲置，机件带钩子）', assetProblems.length === 0,
      assetProblems.length ? assetProblems.join('；') : `${symbolIds.length} 个资产，${useRefs.length} 处引用，全部对应`);
  }
}

/* 警告（不计分）：APA 式引用逐条判——无关的 <i> 不该给全文放行，每条引用各自认领自己的斜体
   （只看 CONTENT-START/END 之间；找不到界标则退回全文） */
{
  const csIdx = source.indexOf('CONTENT-START');
  const ceIdx = source.indexOf('CONTENT-END');
  const contentSlice = (csIdx !== -1 && ceIdx !== -1 && ceIdx > csIdx) ? source.slice(csIdx, ceIdx) : source;
  const apaRe = /\(\d{4}[a-z]?\)\.\s/g;
  const blockEndRe = /<\/p>|<\/li>|<\/td>|<br\s*\/?>/i;
  const missing = [];
  let total = 0;
  let m;
  while ((m = apaRe.exec(contentSlice))) {
    total++;
    const rest = contentSlice.slice(m.index);
    const endM = rest.match(blockEndRe);
    const domain = endM ? rest.slice(0, endM.index) : rest.slice(0, 600);
    if (!/<i[\s>]|<em[\s>]|《/.test(domain)) missing.push(domain);
  }
  if (missing.length >= 1) {
    const first = missing[0].replace(/\s+/g, ' ').trim().slice(0, 60);
    warn('APA 引用有斜体', `参考文献 ${missing.length}/${total} 条无斜体：期刊名/卷号/书名应为 <i>；首条：${first}`);
  }
}

/* ====== 本地服务器：只供本文件，其余一切请求拦截（等价断网） ====== */
const server = http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/deck.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(source);
  } else { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/deck.html`;

async function launch() {
  const tries = [{}, { channel: 'msedge' }, { channel: 'chrome' }];
  for (const opt of tries) {
    try { return await chromium.launch(opt); } catch (e) { /* 下一个 */ }
  }
  console.error('\n找不到 Chromium 系浏览器。请运行: npx playwright install chromium');
  process.exit(2);
}
const browser = await launch();

let exitCode = 1;
try {
  const context = await browser.newContext();
  const externalHits = [];
  await context.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith(url)) return route.continue();
    if (u.endsWith('/favicon.ico')) return route.fulfill({ status: 204, body: '' });
    externalHits.push(u);
    return route.abort();
  });

  const page = await context.newPage();
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') jsErrors.push('console: ' + m.text()); });

  /* ================= 加载与放映 ================= */
  console.log('\n[加载与放映]');
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  check('加载无 JS 报错', jsErrors.length === 0, jsErrors.slice(0, 2).join(' | '));
  check('零外部网络请求（断网可用）', externalHits.length === 0, externalHits.slice(0, 2).join(' | '));

  /* 舞台几何：不依赖 window.deck，任何 deck 都测——从零实现最高发的翻车点 */
  const geo = await page.evaluate(() => {
    const s = document.querySelector('.slide.active') || document.querySelector('.slide');
    if (!s) return null;
    const r = s.getBoundingClientRect();
    const vw = innerWidth, vh = innerHeight;
    return {
      inside: r.left >= -2 && r.top >= -2 && r.right <= vw + 2 && r.bottom <= vh + 2,
      cx: Math.abs((r.left + r.right) / 2 - vw / 2) < 8,
      cy: Math.abs((r.top + r.bottom) / 2 - vh / 2) < 8,
      fill: r.width >= vw - 4 || r.height >= vh - 4
    };
  });
  check('舞台几何：活动页完整可见、居中、等比充满视口',
    !!geo && geo.inside && geo.cx && geo.cy && geo.fill,
    geo ? (geo.inside ? '' : '活动页超出视口——舞台居中/缩放数学有误') : '找不到 .slide');

  const missingApi = await page.evaluate(() => {
    const need = ['go', 'next', 'prev', 'toggleEdit', 'saveVersion', 'exportPDF', 'serialize', 'version'];
    return (window.deck && typeof window.deck === 'object')
      ? need.filter(k => typeof window.deck[k] !== 'function') : need;
  });
  check('window.deck API 完整（脚本未被截断的铁证）', missingApi.length === 0,
    missingApi.length ? '缺: ' + missingApi.join(',') : '');

  if (missingApi.length === 0) {
    const ver0 = await page.evaluate(() => document.querySelector('meta[name="deck-version"]').content);
    const slideCount = await page.evaluate(() => document.querySelectorAll('.slide').length);
    check('幻灯片数 ≥ 2', slideCount >= 2, `共 ${slideCount} 页`);

    const c0 = await page.textContent('#counter');
    await page.keyboard.press('ArrowRight');
    const c1 = await page.textContent('#counter');
    check('键盘翻页生效', c0 !== c1, `${c0} → ${c1}`);

    await page.evaluate(() => { location.hash = '#3'; });
    const deep = await page.evaluate(() => {
      const slides = Array.from(document.querySelectorAll('.slide'));
      return slides.findIndex(s => s.classList.contains('active')) + 1;
    });
    check('井号深链直达（#3）', deep === 3, `落在第 ${deep} 页`);

    /* 逐页版式（F10 叠字探测）：每页无超高、无横溢、正文不压页脚、容器无内溢——设计下限的机检 */
    const badPages = await page.evaluate(() => {
      const slides = Array.from(document.querySelectorAll('.slide'));
      const bad = [];
      slides.forEach((s, i) => {
        window.deck.go(i + 1);
        /* 定格动效终态：翻页动画进行中量高度/位置会抓到过渡中间值，误判 */
        document.getAnimations().forEach(function (a) { try { a.finish(); } catch (e) { /* 无限循环动画 finish 会抛错，跳过即可 */ } });
        const problems = [];
        if (s.scrollHeight - s.clientHeight > 4) problems.push('超高');
        if (s.scrollWidth - s.clientWidth > 4) problems.push('横溢');
        const foot = s.querySelector('.slide-foot');
        if (foot) {
          const ft = foot.getBoundingClientRect().top;
          /* 排除母版自带的 aside.notes（演讲者备注，放映不可见）与 .cover-hint（封面角标，
             与 slide-foot 同列出现时天然贴近页脚），及二者的所有后代 */
          const hit = Array.from(s.children).some(el => {
            if (el === foot || el.matches('aside.notes') || el.matches('.cover-hint')) return false;
            const r = el.getBoundingClientRect();
            return r.height > 0 && r.bottom > ft + 2;
          });
          if (hit) problems.push('压页脚');
        }
        /* 容器内溢：栏/列表内容高过容器，溢出的文字会盖住下方元素（F10 的另一形态） */
        const spill = Array.from(s.querySelectorAll('div,ul,ol,table')).some(el =>
          el.scrollHeight - el.clientHeight > 8);
        if (spill) problems.push('容器内溢');
        if (problems.length) bad.push(`${i + 1}(${problems.join('+')})`);
      });
      window.deck.go(3); /* 回到深链位，供后续编辑测试使用 */
      return bad;
    });
    check('逐页版式：无超高、无横溢、不压页脚、容器无内溢（F10 叠字探测）', badPages.length === 0,
      badPages.length ? '问题页: ' + badPages.join('、') : `全部 ${slideCount} 页干净`);

    /* ================= 打印与 PDF ================= */
    console.log('\n[打印与 PDF]');
    await page.emulateMedia({ media: 'print' });
    const pr = await page.evaluate(() => {
      const slides = Array.from(document.querySelectorAll('.slide'));
      const tb = document.getElementById('toolbar');
      return {
        all: slides.every(s => getComputedStyle(s).display !== 'none'),
        tbHidden: !tb || getComputedStyle(tb).display === 'none'
      };
    });
    check('打印态所有幻灯片可见（一片一页的前提）', pr.all);
    check('打印态工具栏隐藏', pr.tbHidden);
    /* 复位为默认（不能强制 screen：emulateMedia 会覆盖 page.pdf 的打印媒体） */
    await page.emulateMedia({ media: null });

    let pdfPages = -1, mediaBoxOk = false;
    try {
      const pdf = await page.pdf({ preferCSSPageSize: true });
      const raw = pdf.toString('latin1');
      pdfPages = (raw.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
      mediaBoxOk = /\/MediaBox\s*\[\s*0 0 960 540/.test(raw);
    } catch (e) { warn('page.pdf 在此浏览器不可用', e.message.split('\n')[0]); }
    if (pdfPages >= 0) {
      check('PDF 页数 = 幻灯片数（无空白页）', pdfPages === slideCount, `PDF ${pdfPages} 页 / 幻灯 ${slideCount} 页`);
      if (mediaBoxOk) check('PDF 页面尺寸 16:9（960×540pt = 1280×720px）', true);
      else warn('PDF MediaBox 未解析出 960×540pt', '请人工核对一次导出尺寸');
    }

    /* ================= 编辑与暂存 ================= */
    console.log('\n[编辑与暂存]');
    await page.keyboard.press('e');
    const editOn = await page.evaluate(() => ({
      editable: document.querySelector('.slide.active').isContentEditable,
      cls: document.body.classList.contains('editing')
    }));
    check('E 键进入编辑模式', editOn.editable && editOn.cls);

    await page.click('.slide.active h2');
    const cb = await page.textContent('#counter');
    await page.keyboard.press('ArrowRight');
    const ca = await page.textContent('#counter');
    check('编辑聚焦时翻页键锁定（打字不翻页）', cb === ca);

    await page.keyboard.type(' AGENTDECKMARK');
    await page.waitForTimeout(900); /* > 400ms 防抖 */
    const ls = await page.evaluate(() => {
      const k = Object.keys(localStorage).find(x => x.startsWith('agent-deck:'));
      return k ? { key: k, hasMark: localStorage.getItem(k).includes('AGENTDECKMARK') } : null;
    });
    check('修改自动暂存 localStorage（agent-deck: 前缀）', !!ls && ls.hasMark, ls ? ls.key : '未找到暂存 key');

    const paste = await page.evaluate(() => {
      const h2 = document.querySelector('.slide.active h2');
      const range = document.createRange(); range.selectNodeContents(h2); range.collapse(false);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      const dt = new DataTransfer();
      dt.setData('text/plain', 'PASTEMARK');
      dt.setData('text/html', '<b>RICHMARK</b>');
      h2.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      return { plain: h2.textContent.includes('PASTEMARK'), rich: !!h2.querySelector('b') || h2.innerHTML.includes('RICHMARK') };
    });
    check('粘贴转纯文本（富文本被剥离）', paste.plain && !paste.rich);

    const over = await page.evaluate(() => {
      const s = document.querySelector('.slide.active');
      const p = document.createElement('p');
      p.textContent = '超高检测用长内容。'.repeat(600);
      s.appendChild(p);
      s.dispatchEvent(new Event('input', { bubbles: true }));
      const flagged = s.classList.contains('overflow');
      p.remove();
      s.dispatchEvent(new Event('input', { bubbles: true }));
      return { flagged, cleared: !s.classList.contains('overflow') };
    });
    check('内容超高警告（overflow 标记，超出即警示）', over.flagged && over.cleared);

    await page.evaluate(() => { window.__pc = false; window.prompt = () => { window.__pc = true; return null; }; });
    await page.keyboard.press('Control+s');
    const cs = await page.evaluate(() => ({
      called: window.__pc,
      ver: document.querySelector('meta[name="deck-version"]').content
    }));
    check('Ctrl+S 被拦截为「保存新版本」', cs.called);
    check('取消保存时版本号不变', cs.ver === ver0, `v${ver0} → v${cs.ver}`);

    const bp = await page.evaluate(() => {
      window.dispatchEvent(new Event('beforeprint'));
      return !document.body.classList.contains('editing');
    });
    check('beforeprint 自动退出编辑（Ctrl+P 兜底）', bp);

    const sz = await page.evaluate(() => {
      window.deck.toggleEdit(true); /* 先回编辑态，验证 serialize 会自己收干净 */
      const html = window.deck.serialize();
      const bodyTag = (html.match(/<body[^>]*>/) || [''])[0];
      return {
        doctype: html.startsWith('<!DOCTYPE html>'),
        rev: html.includes('id="revision-log"'),
        mark: html.includes('AGENTDECKMARK'),
        clean: !/contenteditable="true"/.test(html) && !/editing|ui-visible/.test(bodyTag)
      };
    });
    check('序列化以 DOCTYPE 开头', sz.doctype);
    check('序列化包含版本记录与当前修改', sz.rev && sz.mark);
    check('序列化无编辑态残留', sz.clean);

    /* ================= 恢复横幅 ================= */
    console.log('\n[恢复横幅]');
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(400);
    const restore = await page.evaluate(() => {
      const el = document.getElementById('restore');
      return el ? !el.hidden : false;
    });
    check('重开文件出现「恢复修改 / 丢弃」横幅', restore);
  }

  const failed = results.filter(r => !r.ok);
  console.log(`\n结果: ${results.length - failed.length}/${results.length} 通过`);
  if (failed.length) console.log('未通过: ' + failed.map(f => f.name).join('；'));
  exitCode = failed.length ? 1 : 0;
} finally {
  await browser.close();
  server.close();
}
process.exit(exitCode);
