// Accessibility and behaviour check in headless Chromium.
//   node scripts/a11y-check.mjs <base-url> <out-dir> [chrome-executable]
// Runs axe-core (WCAG 2.0/2.1/2.2 A and AA rules) on every screen state, walks the
// core task with the keyboard only, checks 320 px reflow, dark mode, the share
// link, and offline reload. Writes <out-dir>/report.json and screenshots.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const C = require('../src/core.js');
const LESSONS = require('../src/lessons.js');
const axeSource = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');

const [base, outDir, exeArg] = process.argv.slice(2);
const executablePath = exeArg || path.join(os.homedir(), 'AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe');
await mkdir(outDir, { recursive: true });

const report = { axe: {}, checks: [], errors: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`); };

async function axe(page, label) {
  await page.addScriptTag({ content: axeSource });
  const r = await page.evaluate(() => window.axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  }));
  report.axe[label] = { violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })), passes: r.passes.length, incomplete: r.incomplete.map((v) => v.id) };
  check(`axe: ${label}`, r.violations.length === 0, r.violations.map((v) => `${v.id} (${v.nodes.length})`).join(', ') || `${r.passes.length} rules passed`);
}

const browser = await chromium.launch({ headless: true, executablePath, args: ['--autoplay-policy=no-user-gesture-required'] });

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, colorScheme: 'light', locale: 'en-US', ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('pageerror', (e) => report.errors.push(String(e)));
  return { ctx, page };
}

// ---------- 1. keyboard-only walk through the core task ----------
{
  const { ctx, page } = await newPage();
  await page.goto(base);
  await axe(page, 'start (light, 1280x800)');
  await page.screenshot({ path: `${outDir}/01_start.png` });
  const sliderBottom = await page.evaluate(() => document.getElementById('cursor').getBoundingClientRect().bottom);
  check('graph and point slider visible on the first 1280x800 screen', sliderBottom <= 800, `slider bottom ${Math.round(sliderBottom)}px`);

  await page.keyboard.press('Tab');
  check('first Tab lands on the skip link', await page.evaluate(() => document.activeElement.classList.contains('skip')));
  await page.keyboard.press('Enter');
  check('skip link moves focus to the graph heading', await page.evaluate(() => document.activeElement.id === 'explorer-title'));

  // Tab until the point slider has focus, recording that every stop shows a focus ring.
  let stops = 0, noRing = [];
  for (; stops < 20; stops++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const a = document.activeElement; const s = getComputedStyle(a);
      return { id: a.id, tag: a.tagName, ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 };
    });
    if (!info.ring) noRing.push(info.tag + '#' + info.id);
    if (info.id === 'cursor') break;
  }
  check('point slider reachable by Tab from the heading', stops < 20, `${stops + 1} Tab presses`);
  check('every focused control shows a visible focus ring', noRing.length === 0, noRing.join(', '));

  const bus = LESSONS[0];
  for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
  const vt = await page.getAttribute('#cursor', 'aria-valuetext');
  check('arrow keys move the point and the slider speaks it', vt === C.pointText(bus, 4), vt);
  await page.keyboard.press('End');
  check('End jumps to the last point', (await page.getAttribute('#cursor', 'aria-valuetext')).endsWith('Last point.'));
  await page.keyboard.press('Home');
  check('Home jumps to the first point', (await page.getAttribute('#cursor', 'aria-valuetext')).endsWith('First point.'));

  // Play the whole line with the keyboard and see the visual follow the sound.
  await page.focus('#play-all');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  const playing = await page.evaluate(() => document.querySelectorAll('.pt.playing').length);
  const stopEnabled = await page.evaluate(() => !document.getElementById('stop').disabled);
  check('Play the whole line runs (highlight moves, Stop enabled)', playing === 1 && stopEnabled);
  await page.keyboard.press('Escape');
  check('Escape stops playback', await page.evaluate(() => document.getElementById('stop').disabled));

  // Answer with the keyboard: Tab to the radio group, arrow to option 2, submit.
  await page.focus('#options input');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const wrong1 = await page.textContent('#feedback');
  check('a wrong answer gives a hint, not the answer', /Not yet/.test(wrong1) && !wrong1.includes(bus.options[bus.answer]), wrong1);
  await page.focus('#options input:checked');
  await page.keyboard.press('ArrowDown');
  await page.focus('#check');
  await page.keyboard.press('Enter');
  const right = await page.textContent('#feedback');
  check('the right answer is confirmed with an explanation', right.startsWith('Correct.'), right);
  await page.screenshot({ path: `${outDir}/02_correct.png`, fullPage: false });
  await axe(page, 'after a correct answer');

  // Next graph, explore it, open the table and the settings.
  await page.focus('#next');
  await page.keyboard.press('Enter');
  check('Next graph opens the bean lesson and focuses its heading', await page.evaluate(() => document.activeElement.id === 'explorer-title' && document.activeElement.textContent === 'A bean plant growing'));
  await page.focus('#cursor');
  for (let k = 0; k < 5; k++) await page.keyboard.press('ArrowRight');
  await page.evaluate(() => { document.querySelector('.table-view').open = true; document.querySelector('.settings').open = true; });
  await page.screenshot({ path: `${outDir}/03_bean_day5.png` });
  await page.locator('.explorer').screenshot({ path: `${outDir}/03b_explorer_card.png` });
  await axe(page, 'bean lesson, table + settings open');
  check('progress is remembered on this device', /1 of 5 solved/.test(await page.textContent('#progress')));
  await ctx.close();
}

// ---------- 2. teacher form: errors, then a share link ----------
{
  const { ctx, page } = await newPage();
  await page.goto(base);
  await page.click('#maker button[type=submit]');
  const summaryFocused = await page.evaluate(() => document.activeElement.id === 'maker-errors');
  const invalid = await page.$$eval('[aria-invalid="true"]', (n) => n.map((x) => x.id));
  check('empty form: error summary gets focus and fields are marked invalid', summaryFocused && invalid.length === 4, invalid.join(', '));
  await page.locator('#maker-errors').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${outDir}/04_form_errors.png` });
  await axe(page, 'teacher form with errors');

  await page.fill('#m-title', 'Shadow length through the day');
  await page.fill('#m-xLabel', 'Hour');
  await page.fill('#m-yLabel', 'Shadow length');
  await page.fill('#m-yUnit', 'm');
  await page.fill('#m-data', 'hour\tlength\n8\t6.1\n10\t3.2\n12\t1.9\n14\t2.6\n16\t5.0');
  await page.fill('#m-question', 'At which hour is the shadow shortest?');
  await page.click('#make-link');
  const url = await page.inputValue('#share-url');
  check('share link is made with the graph inside it', url.includes('#g='), `${url.length} characters`);
  await ctx.close();

  const fresh = await newPage();
  await fresh.page.goto(url);
  const t = await fresh.page.textContent('#explorer-title');
  check('share link opens the teacher graph in a fresh browser', t === 'Shadow length through the day', t);
  await fresh.page.screenshot({ path: `${outDir}/05_teacher_graph.png` });
  await axe(fresh.page, 'teacher graph from a share link');
  await fresh.page.goto(base + '#g=broken!!');
  check('a broken link shows a clear message and falls back to practice', await fresh.page.isVisible('#link-error'));
  await fresh.ctx.close();
}

// ---------- 3. dark mode, 320 px reflow, 200% text ----------
{
  const { ctx, page } = await newPage({ colorScheme: 'dark' });
  await page.goto(base);
  await axe(page, 'dark mode');
  await page.screenshot({ path: `${outDir}/06_dark.png` });
  await ctx.close();
}
{
  const { ctx, page } = await newPage({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(base);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('no sideways scrolling at 320 px wide (WCAG 1.4.10)', over <= 0, `overflow ${over}px`);
  await axe(page, 'phone 320 px');
  await page.screenshot({ path: `${outDir}/07_phone_320.png`, fullPage: true });
  await ctx.close();
}
{
  const { ctx, page } = await newPage({ viewport: { width: 640, height: 800 } });
  await page.goto(base);
  await page.addStyleTag({ content: 'html{font-size:200%}' });
  await page.waitForTimeout(100);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('text at 200% still fits without sideways scrolling (WCAG 1.4.4)', over <= 0, `overflow ${over}px`);
  await ctx.close();
}

// ---------- 4. offline after one visit ----------
{
  const { ctx, page } = await newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForTimeout(300);
  await ctx.setOffline(true);
  await page.reload();
  const t = await page.textContent('#explorer-title').catch(() => '');
  check('works offline after one visit (service worker)', t === LESSONS[0].title, t);
  await ctx.close();
}

// ---------- 5. size ----------
{
  const { stat } = await import('node:fs/promises');
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
  let total = 0;
  for (const f of ['index.html', 'styles.css', 'sw.js', 'src/core.js', 'src/lessons.js', 'src/app.js']) total += (await stat(path.join(root, f))).size;
  report.bytes = total;
  check('whole tool under 60 KB uncompressed', total < 60 * 1024, `${(total / 1024).toFixed(1)} KB`);
}

check('no console errors', report.errors.length === 0, report.errors.join(' | '));
await browser.close();
await writeFile(`${outDir}/report.json`, JSON.stringify(report, null, 2));
const failed = report.checks.filter((c) => !c.ok).length;
console.log(`\n${report.checks.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
