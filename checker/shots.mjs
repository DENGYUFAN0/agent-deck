#!/usr/bin/env node
/**
 * agent-deck 逐页截图 / PDF / 落盘报告工具
 *
 * 用法: node shots.mjs <deck.html> --out <dir> [--pdf <file>]
 *
 * 只做三件事：逐页截 PNG、导出整份 PDF、写 shots_report.json。
 * 版式/超高/编辑/PDF 页数等校验一律交给 check.mjs，本文件不重复实现。
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const deckArg = args[0];
if (!deckArg || deckArg.startsWith('--')) {
  console.error('用法: node shots.mjs <deck.html> --out <dir> [--pdf <file>]');
  process.exit(2);
}
function flag(name) {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}
const outArg = flag('--out');
if (!outArg) {
  console.error('缺少 --out <dir>');
  process.exit(2);
}
const absDeck = path.resolve(deckArg);
const absOut = path.resolve(outArg);
fs.mkdirSync(absOut, { recursive: true });
const pdfPath = path.resolve(flag('--pdf') || path.join(absOut, 'deck.pdf'));

const source = fs.readFileSync(absDeck, 'utf8');

/* 本地服务器只供这一份 deck 源码，等价断网（不经 file://，绕开路径里空格/括号的编码坑） */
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
  console.error('找不到 Chromium 系浏览器。请运行: npx playwright install chromium');
  process.exit(2);
}
const browser = await launch();

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'load' });
  /* 隐藏放映 UI：只加样式，不序列化、不落进截图 */
  await page.addStyleTag({
    content: '#toolbar,#counter,#bar-wrap,#toast,#dirty,#editChip,#restore,#charttip{display:none !important;}'
  });

  const total = await page.evaluate(() => document.querySelectorAll('.slide').length);
  const slides = [];
  for (let i = 1; i <= total; i++) {
    const info = await page.evaluate((n) => {
      window.deck.go(n);
      document.getAnimations().forEach(a => { try { a.finish(); } catch (e) {} });
      const s = document.querySelector('.slide.active');
      const sid = s.getAttribute('data-sid');
      const title = ((s.querySelector('h1,h2') || {}).textContent || '').trim();
      return { sid, title };
    }, i);
    const fname = `slide-${String(i).padStart(2, '0')}.png`;
    await page.screenshot({ path: path.join(absOut, fname) });
    slides.push({ i, sid: info.sid, title: info.title, png: fname });
  }

  await page.pdf({ path: pdfPath, preferCSSPageSize: true });

  const report = { deck: absDeck, total, slides };
  fs.writeFileSync(path.join(absOut, 'shots_report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ deck: absDeck, total, out: absOut, pdf: pdfPath }, null, 2));
} finally {
  await browser.close();
  server.close();
}
