<div align="center">

<img src="assets/slide-cover.png" alt="agent-deck — cover slide of the reference template" width="720">

# agent-deck

**One HTML file that presents, edits itself live, and exports a clean 16:9 PDF.**<br>
Slides for the AI-agent era — the deck *is* the source, the player, and the editor.

English&nbsp;·&nbsp;[简体中文](README.zh-CN.md)&nbsp;·&nbsp;[한국어](README.ko.md)

![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![Dependencies: zero](https://img.shields.io/badge/dependencies-zero-brightgreen?style=flat-square)
[![CI](https://github.com/DENGYUFAN0/agent-deck/actions/workflows/ci.yml/badge.svg)](https://github.com/DENGYUFAN0/agent-deck/actions/workflows/ci.yml)
![PRs welcome](https://img.shields.io/badge/PRs-welcome-8A2BE2?style=flat-square)

**[▶ Live Demo](https://dengyufan0.github.io/agent-deck/template.html)** — open it and press <kbd>?</kbd>

</div>

---

## Why replace PowerPoint?

| | PowerPoint (.pptx) | agent-deck (.html) |
|---|---|---|
| **AI agents** | Binary black box; needs toolchains | Plain text — any agent reads & rewrites the whole file in one turn |
| **Editing during the talk** | Exit slideshow → edit → restart | Press <kbd>E</kbd>, edit right on the slide |
| **Version history** | Filename discipline, if you're lucky | Revision log embedded *inside* the file, auto-versioned filenames |
| **Distribution** | Needs Office; fonts break | Any browser, fully offline; PDF snapshot rendered by the browser's own print engine |

## Features

- **Present** — 16:9 (1280×720), keyboard navigation, fullscreen, deep links (`#5`), toolbar **and cursor auto-hide** while presenting: the audience sees nothing but slides.
- **Edit live** — press <kbd>E</kbd>: every slide becomes editable in place. Paste is forced to plain text; edits autosave to `localStorage`; reopening offers a restore banner; over-tall content gets a red warning before the PDF silently crops it.
- **Presenter view (dual-screen presenter mode, v0.10.0)** — press <kbd>S</kbd>: a presenter window with current and next-slide thumbnails, resizable notes font, elapsed timer and clock, and keyboard paging inside the window. With a projector set to extended display, <kbd>S</kbd> sends the slides fullscreen to the other screen and keeps the presenter view on yours; <kbd>F</kbd> fullscreen works exactly as before. Notes live inside the file (`<aside class="notes">`), invisible to the audience and excluded from the PDF.
- **Versioned by design** — *Save new version* opens a system save dialog and writes `title_v02_date.html` straight back to disk (File System Access API; download fallback), with your change note appended to the embedded revision log. <kbd>Ctrl</kbd>+<kbd>S</kbd> is intercepted (the browser's native "save page" would silently lose your edits).
- **One-click PDF** — `window.print()` with `@page` sized exactly like a PowerPoint 16:9 page. One slide per page, UI hidden, backgrounds preserved, no trailing blank page. Zero libraries.
- **Agent-native** — a written contract ([PROMPT.md](PROMPT.md)) lets **any** AI agent (Claude, ChatGPT, Gemini, DeepSeek…) generate or modify compliant decks. The contract is the interface.
- **Disciplined assets (v0.8.0)** — an asset library so a bitmap is embedded once across slides; every bitmap carries `data-source`; a map rule (no AI-drawn or scraped maps); APA italics written directly at generation time; fonts set once via `--font-en` / `--font-zh` tokens.
- **References & tooling (v0.9.0)** — an optional 8th-slide references layout (`.refs`, ≤14 entries/page, the sole font-size exemption); `checker/shots.mjs` for per-slide PNG/PDF export; `checker/render_svg.mjs` for figure self-checks; `tools/script_docx.py` turns `aside.notes` into a presenter script (teleprompter/compact).

## Quick start

1. Grab [template.html](template.html) and open it in Chrome/Edge — that's already a usable deck;
2. <kbd>→</kbd> to navigate, <kbd>F</kbd> for fullscreen, move the mouse to summon the toolbar;
3. <kbd>E</kbd> to edit, then *Save new version* → you get `deck_v02_date.html` with the revision log inside;
4. *Export PDF* → print dialog → *Save as PDF* → a one-slide-per-page 16:9 PDF.

## Generate decks with any AI agent

[PROMPT.md](PROMPT.md) ships three ready-to-paste prompts (an English translation lives in [PROMPT.en.md](PROMPT.en.md); **the Chinese contract is canonical**):

- **Step zero — pick a master**: academic light (default) or the corporate pitch master — routing table at the top of PROMPT.md;
- **A — template fill (default)**: send the chosen master + your outline to **any** model — the machinery travels with the golden master, the model only touches the marked content region;
- **A-pro — two-step generation** (strong models): a one-page plan first, fill after you confirm it;
- **A-max — creative mode** (strong models, on explicit request): free-form layouts plus a namespaced `.x-` custom-style zone and re-theming — machinery still untouchable, the checker still the judge;
- **B — incremental edits** (daily driver): send your current `vN.html` + the B prompt;
- **C — migrate from PPT**: send the master + your old deck's per-slide text;
- **A+ — runtime from scratch** (advanced; strongest models only, for developing new masters).

Then run the **60-second acceptance checklist** at the bottom of PROMPT.md. Any failed item goes straight back to the agent, verbatim.

## The checklist is executable

Every push runs the [conformance checker](checker/check.mjs) against **both masters** in CI — **36 automated checks** each: offline loading (all external requests blocked), navigation, live editing, autosave, plain-text paste, serialization, print CSS, even PDF page count and 16:9 page size. Verify any deck yourself:

```bash
cd checker && npm install && npx playwright install chromium
node check.mjs path/to/your-deck.html
```

Or dump per-slide PNGs and a PDF snapshot automatically: `node checker/shots.mjs path/to/your-deck.html --out <dir>`.

Any deck from any agent that honors the contract's machine-checkable anchors (contract item 7) can be verified the same way. Cross-agent conformance reports are welcome.

### Cross-agent conformance record

| Agent | Mode | Result |
|-------|------|--------|
| Claude (reference) | master development v0.10.0 | **36/36** on both masters (2026-12-01, re-run after the dual-screen presenter mode change); `presenter_check.mjs` 29/29 (branch logic on simulated screens; real dual-screen hardware not yet tested) |
| Claude (reference) | master development v0.9.0 | **36/36** on both masters (2026-09-27, re-run after the F10 animation-freeze / horizontal-overflow / per-entry APA warning changes); 5 real decks re-checked: four at 36/36, one at 35/36 pending the user's decision on a legacy map figure |
| Claude (reference) | master development v0.8.0 | **36/36** on both masters (2026-09-24, re-run after checks 33–36 were added; a real 37-slide deck rebuilt with the asset library shrank 805,823 → 589,171 bytes with zero content change) |
| Claude (reference) | master development | **32/32** on both masters (2026-09-07, re-run after the 32nd check was added) |
| DeepSeek | A · template fill | **31/31** (3rd run, against the 31-check version; runs 1–2 failed and drove the paradigm fixes — see CHANGELOG v0.4–v0.5) |

## What a slide looks like

<div align="center"><img src="assets/slide-results.png" alt="results slide with an inline SVG chart" width="720"></div>

Charts are inline SVG — editable in place, tiny file size, no bitmap screenshots. While presenting, hover a bar to read its exact value (disabled in edit mode; the PDF falls back to the static numbers printed on the chart).

## Known limits (the honest section)

- **PDF fidelity is per-machine.** Slides use a system font stack, so export the final PDF on your own machine with Chrome/Edge; another machine's fonts may shift line breaks slightly. What you see in *your* browser is what *your* PDF gets.
- **Editing is text-level, not layout-level.** Perfect for changing words, numbers and bullets mid-meeting; this is not a WYSIWYG layout tool like PowerPoint.
- **Single-user, single-file by design.** Versioning is built in; real-time collaboration is not.
- **Dual-screen presenter mode has prerequisites.** Automatic dual-screen needs the OS set to extended display, a recent Chrome/Edge, and a one-time window-management permission; with mirrored (duplicate) displays there is no solution, since both screens show the same thing. Real dual-screen hardware is still awaiting testing; if it doesn't work, it falls back to manual mode (drag the deck window to the projector and press <kbd>F</kbd>, leave the presenter window on your own screen).

## When NOT to use agent-deck

- Complex animations, transitions, embedded audio/video → PowerPoint / Keynote;
- The venue explicitly requires a `.pptx` file → use a pptx pipeline;
- Several people editing simultaneously → Google Slides or similar;
- Poster-grade layout design → a design tool.

agent-deck deliberately trades all of the above for single-file portability, zero dependencies, agent-writability and live editing. **That trade is the product.**

## Install as a Claude Code skill

Copy [`skill/`](skill/) to `~/.claude/skills/agent-deck/` and say `/agent-deck`. The skill generates decks from the template, then self-verifies them (script integrity, navigation, autosave, serialization, zero external references) before handing you the file.

## Repository layout

| File | Role |
|------|------|
| [template.html](template.html) | Academic light master (canonical) — a ready-to-use deck and the "gold answer" you can show any agent |
| [masters/corporate.html](masters/corporate.html) | Corporate pitch master — dark, big-number stats, 8-slide pitch narrative; same machinery, same 36 checks, with a ✂ THEME-TOKENS ✂ brand-color zone |
| [PROMPT.md](PROMPT.md) | The contract, three usage prompts, acceptance checklist (**canonical, Chinese**) |
| [PROMPT.en.md](PROMPT.en.md) | English translation of the contract |
| [METHODOLOGY.md](METHODOLOGY.md) | Full methodology: design rationale, workflow, known pitfalls (Chinese) |
| [DESIGN.md](DESIGN.md) | Visual identity spec (Chinese) |
| [skill/SKILL.md](skill/SKILL.md) | Claude Code skill |
| [checker/shots.mjs](checker/shots.mjs) | Per-slide screenshot + PDF export CLI |
| [checker/render_svg.mjs](checker/render_svg.mjs) | Inline-SVG figure self-check CLI (minFont/outside) |
| [tools/script_docx.py](tools/script_docx.py) | Presenter-script docx generator, sourced from `aside.notes` |
| [checker/presenter_check.mjs](checker/presenter_check.mjs) | Regression script for the presenter view and dual-screen branches (simulated screens) |
| [tools/upgrade_machinery.py](tools/upgrade_machinery.py) | Upgrades an old deck to the current machinery: swaps only the main script and CSS hooks, content untouched, written to a new file |
| [skill/references/figure-guide.md](skill/references/figure-guide.md) | Figure-making guide for charts and illustrations |

## Three rules of discipline

1. **The file is the truth** — browser autosave is only a safety net; always *Save new version* after the meeting;
2. **Zero dependencies is a red line** — no CDN, no web fonts, no bitmap screenshots, ever;
3. **Export PDF from Chrome/Edge** — check *Background graphics*, uncheck *Headers and footers*.

## License

[MIT](LICENSE) — take it to your lab meeting, your team review, or anywhere PowerPoint is still causing pain.
