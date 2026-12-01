#!/usr/bin/env node
/**
 * agent-deck 双屏演讲者放映校验（presenter check）
 *
 * 用法: node presenter_check.mjs <deck.html>
 *
 * 用模拟屏（addInitScript 改 screen.isExtended、装假 getScreenDetails，
 * 给 requestFullscreen / exitFullscreen / window.open 装记录调用的探针）
 * 逐条验证 S 键三条路径与演讲者窗口的结构、翻页、对主文档零改动。
 * 真实双屏硬件与真实权限框测不了，末行固定声明范围。
 * 浏览器启动方式同 check.mjs：Playwright 自带 Chromium → 系统 Edge → 系统 Chrome。
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const argPath = process.argv[2];
if (!argPath) {
  console.error('用法: node presenter_check.mjs <deck.html>');
  process.exit(2);
}
const absPath = path.resolve(argPath);
const source = fs.readFileSync(absPath, 'utf8');
console.log(`agent-deck 演讲者放映校验: ${absPath}`);

const T_AGAIN = '已获多屏权限：请再按一次 S 开始双屏放映';
const T_DENIED = '未获多屏权限，改为手动双屏：把本窗口拖到投影屏按 F 全屏，演讲者窗口留在自己这块屏';
const T_RETRY = '未获多屏权限：请再按一次 S 打开演讲者窗口';
const T_MANUAL = '此浏览器不支持自动双屏：把本窗口拖到投影屏按 F 全屏，演讲者窗口留在自己这块屏';

let fails = 0;
function check(id, name, ok, detail = '') {
  if (!ok) fails++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${id} ${name}${detail ? '  — ' + detail : ''}`);
}
function skip(id, name, why) { console.log(`  SKIP ${id} ${name}  — ${why}`); }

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

/* 探针：在主窗口里记录调用；mode.ext 模拟扩展屏，mode.gsd ∈ native|ok|deny|none，mode.rfs ∈ ok|reject */
function probe(mode) {
  window.__calls = [];
  if (window.opener) return; /* 演讲者弹窗本身不装探针 */
  if (mode.ext) Object.defineProperty(screen, 'isExtended', { get: () => true, configurable: true });
  const A = { label: 'A', availLeft: 0, availTop: 0, availWidth: 1600, availHeight: 860, isPrimary: true };
  const B = { label: 'B', availLeft: 1600, availTop: 0, availWidth: 1920, availHeight: 1040, isPrimary: false };
  if (mode.gsd === 'ok') window.getScreenDetails = () => Promise.resolve({ screens: [A, B], currentScreen: A });
  if (mode.gsd === 'deny') window.getScreenDetails = () => { window.__calls.push({ fn: 'gsd' }); return Promise.reject(new DOMException('denied', 'NotAllowedError')); };
  if (mode.gsd === 'none') window.getScreenDetails = undefined;
  const rfs = Element.prototype.requestFullscreen;
  Element.prototype.requestFullscreen = function (opt) {
    window.__calls.push({ fn: 'rfs', argc: arguments.length, screen: opt && opt.screen ? opt.screen.label : null });
    if (mode.rfs === 'reject') return Promise.reject(new TypeError('Permissions check failed'));
    return rfs.call(this).then(() => {}, () => {}); /* 真进全屏（不带 screen），以便测重开与结束放映 */
  };
  const exit = Document.prototype.exitFullscreen;
  Document.prototype.exitFullscreen = function () { window.__calls.push({ fn: 'exit' }); return exit.call(this); };
  const open = window.open;
  let blockFirst = !!mode.blockFirst; /* 模拟权限框耗时后用户激活过期：第一次开窗被拦 */
  window.open = function (u, n, f) { window.__calls.push({ fn: 'open', name: n, features: f }); if (blockFirst) { blockFirst = false; return null; } return open.apply(window, arguments); };
}

const jsErrors = [];
async function scenario(mode, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1260, height: 800 } });
  await ctx.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
  await ctx.addInitScript(probe, mode);
  const page = await ctx.newPage();
  page.on('pageerror', e => jsErrors.push(e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  try { await fn(page); }
  catch (e) { check('ERR', '场景异常中断', false, String(e.message).split('\n')[0]); }
  finally { await ctx.close(); }
}
async function pressS(page, wait = 3000) {
  const p = page.waitForEvent('popup', { timeout: wait }).catch(() => null);
  await page.keyboard.press('s');
  const pop = await p;
  if (pop) { await pop.waitForSelector('#p-view', { state: 'attached', timeout: 3000 }).catch(() => {}); await pop.waitForTimeout(150); }
  return pop;
}
const calls = page => page.evaluate(() => window.__calls);
const toastText = page => page.$eval('#toast', e => e.textContent);
const mainState = page => page.evaluate(() => {
  const a = document.querySelector('.slide.active'), h = a.querySelector('h1,h2'), n = a.querySelector('aside.notes');
  return { counter: document.querySelector('#counter').textContent, title: h ? h.textContent : '', notes: n ? n.textContent.trim() : '' };
});
const popState = pop => pop.evaluate(() => {
  const t = id => { const s = document.querySelector(id + ' .slide'); const h = s && s.querySelector('h1,h2'); return s ? (h ? h.textContent : '') : null; };
  return { cur: document.getElementById('p-cur').textContent, total: document.getElementById('p-total').textContent,
    view: t('#p-view'), next: t('#p-nextview'), nextText: document.getElementById('p-nextview').textContent,
    notes: document.getElementById('notes').textContent.trim(), notesEmpty: document.getElementById('notes').className === 'empty' };
});

let exitCode = 1;
try {
  console.log('\n[P1 单屏按 S]');
  await scenario({}, async page => {
    const pop = await pressS(page);
    check('P1a', '弹窗打开', !!pop);
    if (!pop) return;
    const c = await calls(page);
    check('P1b', '主窗口未调用 requestFullscreen', !c.some(x => x.fn === 'rfs'));
    const m = await mainState(page), p = await popState(pop);
    const nextTitle = await page.evaluate(() => { const s = document.querySelectorAll('.slide')[1]; const h = s && s.querySelector('h1,h2'); return h ? h.textContent : ''; });
    check('P1c', '#p-view 当前页克隆标题与主窗口一致', p.view !== null && p.view === m.title, `弹窗「${p.view}」/ 主窗口「${m.title}」`);
    check('P1d', '#p-nextview 有下一页克隆', p.next !== null && p.next === nextTitle, `「${p.next}」`);
    check('P1e', '#notes 等于当前页 aside.notes', m.notes ? p.notes === m.notes : p.notesEmpty, `${p.notes.slice(0, 24)}…`);
    const fit = await pop.evaluate(() => { const v = document.getElementById('p-view'); const s = v.querySelector('.slide').getBoundingClientRect(); const r = v.getBoundingClientRect(); return Math.abs(s.width - r.width) < 2 && Math.abs(s.height - r.height) < 2 && r.width > 200; });
    check('P1f', '当前页缩略等比缩放填满 16:9 框', fit);
    const cur = await pop.evaluate(() => getComputedStyle(document.body).cursor);
    check('P1g', '演讲者窗口里鼠标光标可见（不被主样式的放映隐藏规则带走）', cur !== 'none', cur);
    const act = await pop.evaluate(() => ['#p-view', '#p-nextview'].every(id => document.querySelector(id + ' .slide').classList.contains('active')));
    check('P1h', '两张缩略页都带 active 类（依赖 .slide.active 的创作区样式照常生效）', act);
  });

  console.log('\n[P2 弹窗内翻页]');
  await scenario({}, async page => {
    const pop = await pressS(page);
    if (!pop) { check('P2', '弹窗打开', false); return; }
    const steps = [['ArrowRight', 2], ['PageDown', 3], ['PageUp', 2], ['#p-next', 3], ['#p-prev', 2], ['ArrowLeft', 1]];
    for (const [act, want] of steps) {
      if (act.startsWith('#')) await pop.click(act); else await pop.keyboard.press(act);
      await pop.waitForTimeout(120);
      const m = await mainState(page), p = await popState(pop);
      const ok = m.counter.startsWith(want + ' /') && p.cur === String(want) && p.view === m.title;
      check('P2', `${act} → 第 ${want} 页，主窗口与弹窗同步`, ok, `主 ${m.counter} / 弹 ${p.cur}「${p.view}」`);
    }
  });

  console.log('\n[P3 主文档零改动]');
  await scenario({}, async page => {
    const s0 = await page.evaluate(() => window.deck.serialize());
    const pop = await pressS(page);
    const s1 = await page.evaluate(() => window.deck.serialize());
    if (pop) {
      for (const k of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft']) await pop.keyboard.press(k);
      await pop.waitForTimeout(120);
    }
    const s2 = await page.evaluate(() => window.deck.serialize());
    if (pop) { await pop.click('#p-end'); await page.waitForTimeout(200); }
    const s3 = await page.evaluate(() => window.deck.serialize());
    check('P3', '开窗、翻页、关窗前后 serialize() 逐字相同', !!pop && s0 === s1 && s0 === s2 && s0 === s3,
      `长度 ${s0.length}/${s1.length}/${s2.length}/${s3.length}`);
  });

  console.log('\n[P4 模拟双屏自动放映]');
  await scenario({ ext: true, gsd: 'ok', rfs: 'ok' }, async page => {
    const pop = await pressS(page);
    const c = await calls(page);
    const ri = c.findIndex(x => x.fn === 'rfs'), oi = c.findIndex(x => x.fn === 'open');
    check('P4a', 'requestFullscreen 先于 window.open', ri >= 0 && oi > ri, JSON.stringify(c));
    check('P4b', 'requestFullscreen 的 screen 是非当前屏（B）', ri >= 0 && c[ri].screen === 'B');
    const f = oi >= 0 ? c[oi].features || '' : '';
    check('P4c', 'window.open 落在当前屏 A（availLeft/Top/Width/Height）',
      ['left=0', 'top=0', 'width=1600', 'height=860'].every(s => f.split(',').includes(s)), f);
    check('P4d', '演讲者弹窗打开', !!pop);
    const fsOn = await page.evaluate(() => !!document.fullscreenElement);
    if (!pop || !fsOn) { skip('P4e', 'dualOn 重开分支', '本浏览器无头模式下主窗口未真进全屏'); return; }
    await pop.close();
    await page.evaluate(() => { window.__calls = []; });
    const pop2 = await pressS(page);
    const c2 = await calls(page);
    const o2 = c2.find(x => x.fn === 'open');
    check('P4e', '误关后重开：不再搬全屏，只开弹窗到 currentScreen 以外那块屏',
      !!pop2 && !c2.some(x => x.fn === 'rfs') && !!o2 && (o2.features || '').split(',').includes('left=1600'), JSON.stringify(c2));
  });

  console.log('\n[P5 getScreenDetails 被拒]');
  await scenario({ ext: true, gsd: 'deny', rfs: 'ok' }, async page => {
    const pop = await pressS(page);
    await page.waitForTimeout(100);
    const t = await toastText(page), c = await calls(page);
    check('P5', '弹窗照常打开且 toast 为 T_DENIED、未碰全屏', !!pop && t === T_DENIED && !c.some(x => x.fn === 'rfs'), t);
  });

  console.log('\n[P5b 被拒且首次开窗被拦 → 再按一次 S 必能开窗]');
  await scenario({ ext: true, gsd: 'deny', rfs: 'ok', blockFirst: true }, async page => {
    const pop1 = await pressS(page, 1200);
    const t1 = await toastText(page);
    check('P5b1', '首次：无弹窗且 toast 为 T_RETRY', !pop1 && t1 === T_RETRY, t1);
    await page.evaluate(() => { window.__calls = []; });
    const pop2 = await pressS(page);
    await page.waitForTimeout(100);
    const t2 = await toastText(page), c = await calls(page);
    check('P5b2', '再按 S：不再问权限、同步开窗、toast 为 T_DENIED、未碰全屏',
      !!pop2 && t2 === T_DENIED && !c.some(x => x.fn === 'gsd') && !c.some(x => x.fn === 'rfs'), JSON.stringify(c));
  });

  console.log('\n[P6 requestFullscreen 被拒]');
  await scenario({ ext: true, gsd: 'ok', rfs: 'reject' }, async page => {
    const pop = await pressS(page, 1200);
    const t = await toastText(page), c = await calls(page);
    check('P6', 'toast 为 T_AGAIN 且未调用 window.open', !pop && t === T_AGAIN && !c.some(x => x.fn === 'open'), t);
  });

  console.log('\n[P7 F 键与旧版一致]');
  await scenario({}, async page => {
    await page.keyboard.press('f');
    await page.waitForTimeout(200);
    const c = await calls(page);
    const r = c.filter(x => x.fn === 'rfs');
    check('P7', 'F：requestFullscreen 被调用且不带 screen 参数', r.length === 1 && r[0].argc === 0 && r[0].screen === null, JSON.stringify(r));
  });

  console.log('\n[P8 扩展屏但无 getScreenDetails]');
  await scenario({ ext: true, gsd: 'none' }, async page => {
    const pop = await pressS(page);
    const t = await toastText(page), c = await calls(page);
    check('P8', 'toast 为 T_MANUAL 且弹窗打开、未碰全屏', !!pop && t === T_MANUAL && !c.some(x => x.fn === 'rfs'), t);
  });

  console.log('\n[P9 结束放映]');
  await scenario({ ext: true, gsd: 'ok', rfs: 'ok' }, async page => {
    const pop = await pressS(page);
    if (!pop) { check('P9', '弹窗打开', false); return; }
    const fsOn = await page.evaluate(() => !!document.fullscreenElement);
    await pop.click('#p-end');
    await page.waitForTimeout(300);
    const c = await calls(page);
    const exited = c.some(x => x.fn === 'exit');
    check('P9', '点 #p-end：弹窗关闭' + (fsOn ? '，主窗口退出全屏' : '（主窗口未真进全屏，仅验关窗）'),
      pop.isClosed() && (fsOn ? exited : true), `fullscreen=${fsOn} exitCalled=${exited}`);
  });

  console.log('\n[P10 最后一页]');
  await scenario({}, async page => {
    const pop = await pressS(page);
    if (!pop) { check('P10', '弹窗打开', false); return; }
    await pop.keyboard.press('End');
    await pop.waitForTimeout(120);
    const p = await popState(pop);
    check('P10', '#p-nextview 显示「已是最后一页」', p.next === null && p.nextText.includes('已是最后一页') && p.cur === p.total, `${p.cur}/${p.total} ${p.nextText}`);
  });

  check('P0', '全程主窗口无 JS 报错', jsErrors.length === 0, jsErrors.slice(0, 2).join(' | '));
  exitCode = fails ? 1 : 0;
  console.log(`\n结果：${fails ? fails + ' 项 FAIL' : '全部 PASS'}`);
} finally {
  await browser.close();
  server.close();
  console.log('范围：模拟屏分支逻辑；未覆盖：真实双屏硬件、真实权限框');
}
process.exit(exitCode);
