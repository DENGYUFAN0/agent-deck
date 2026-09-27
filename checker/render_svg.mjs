#!/usr/bin/env node
/**
 * render_svg.mjs — 渲染单个/多个内嵌 SVG 图为 PNG（1:1，viewBox 单位 = CSS px），
 * 套用 deck 的字体栈与主题令牌，方便照着放映时的真实观感自检图注是否超框、字号是否够。
 *
 * 迁自 Qualitative 课程 `_build\render_svg.mjs`（原型逻辑不变），本版新增：
 *   --deck <deck.html>  从该 deck 的 ✂ THEME-TOKENS-START/END ✂ 区抠出 :root{} 原样注入预览页，
 *                       预览页背景/文字/字体改用 var(--bg)/var(--ink)/var(--font-en),var(--font-zh)；
 *                       省略时默认取仓库根的 template.html（其令牌值与原脚本硬编码值逐字相同，
 *                       故省略 --deck 与原脚本渲染结果一致）。
 *   --out <dir>         PNG 输出目录；省略时沿用原脚本行为——写在每个 svg 原目录旁。
 *
 * 用法: node render_svg.mjs <file.svg> [more.svg ...] [--deck <deck.html>] [--out <dir>]
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DECK = path.resolve(__dirname, '..', 'template.html');

function parseArgs(argv) {
  const opts = { deck: null, out: null, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--deck') { opts.deck = argv[++i]; continue; }
    if (a === '--out') { opts.out = argv[++i]; continue; }
    opts.files.push(a);
  }
  return opts;
}

const { deck, out, files } = parseArgs(process.argv.slice(2));
if (!files.length) {
  console.error('用法: node render_svg.mjs <file.svg> ... [--deck <deck.html>] [--out <dir>]');
  process.exit(2);
}

/* ---- 主题令牌：从 deck 的 THEME-TOKENS 区抠出 :root{...} 原样注入预览页 ---- */
const deckPath = path.resolve(deck || DEFAULT_DECK);
let themeCSS = '';
let previewBg = '#fff', previewInk = '#1a2332';
let fontStack = '-apple-system,"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Malgun Gothic",sans-serif';
try {
  const deckSrc = fs.readFileSync(deckPath, 'utf8');
  const m = deckSrc.match(/✂\s*THEME-TOKENS-START[\s\S]*?(:root\s*\{[\s\S]*?\})[\s\S]*?✂\s*THEME-TOKENS-END/);
  if (m) {
    themeCSS = m[1];
    previewBg = 'var(--bg)';
    previewInk = 'var(--ink)';
    fontStack = 'var(--font-en),var(--font-zh),sans-serif';
  } else {
    console.error(`--deck ${deckPath}: 未找到 THEME-TOKENS 区，回退默认预览底色`);
  }
} catch (e) {
  console.error(`--deck ${deckPath}: 读取失败（${e.message}），回退默认预览底色`);
}

async function launch() {
  const tries = [{}, { channel: 'msedge' }, { channel: 'chrome' }];
  for (const opt of tries) {
    try { return await chromium.launch(opt); } catch (e) { /* 下一个 */ }
  }
  console.error('\n找不到 Chromium 系浏览器。请运行: npx playwright install chromium');
  process.exit(1);
}
const browser = await launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
if (out) fs.mkdirSync(out, { recursive: true });

for (const f of files) {
  const svg = fs.readFileSync(f, 'utf8');
  const m = svg.match(/viewBox="\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*"/);
  if (!m) { console.log(`${f}: NO viewBox="0 0 W H" -> skipped`); continue; }
  const w = Math.ceil(+m[1]), h = Math.ceil(+m[2]);
  await page.setViewportSize({ width: w, height: h });
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    ${themeCSS}
    html,body{margin:0;background:${previewBg};color:${previewInk};
      font-family:${fontStack};}
    svg{display:block;width:${w}px;height:${h}px;}</style></head><body>${svg}</body></html>`;
  await page.setContent(html);
  await page.waitForTimeout(150);
  // overflow probe: any text whose box leaves the viewBox
  const result = await page.evaluate(([W, H]) => {
    const s = document.querySelector('svg'); const r0 = s.getBoundingClientRect(); const bad = [];
    s.querySelectorAll('text').forEach(t => { const r = t.getBoundingClientRect();
      if (r.left < r0.left - 1 || r.top < r0.top - 1 || r.right > r0.left + W + 1 || r.bottom > r0.top + H + 1) bad.push(t.textContent.trim().slice(0, 30)); });
    const sizes = [...s.querySelectorAll('text')].map(t => parseFloat(getComputedStyle(t).fontSize)).filter(Boolean);
    return { bad, minFont: sizes.length ? Math.min(...sizes) : null, texts: sizes.length };
  }, [w, h]);
  const png = out ? path.join(out, path.basename(f).replace(/\.svg$/i, '.png')) : f.replace(/\.svg$/i, '.png');
  await page.screenshot({ path: png });
  console.log(`${f} -> ${png}  ${w}x${h}  texts=${result.texts} minFont=${result.minFont}px  outside=${result.bad.length ? JSON.stringify(result.bad) : 'none'}`);
}
await browser.close();
