// Contrast ratios of the colour tokens in styles.css, both themes (WCAG 2.x formula).
//   node scripts/contrast.js
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');

function tokens(block) {
  const o = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)) o[m[1]] = m[2];
  return o;
}
const light = tokens(css.split('@media (prefers-color-scheme: dark)')[0]);
const dark = { ...light, ...tokens(css.split('@media (prefers-color-scheme: dark)')[1].split('\n}\n')[0]) };

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// [foreground, background, minimum, what]
const pairs = [
  ['ink', 'bg', 4.5, 'body text'], ['ink', 'surface', 4.5, 'card text'],
  ['muted', 'bg', 4.5, 'secondary text'], ['muted', 'surface', 4.5, 'secondary text on cards, tick labels'],
  ['accent', 'surface', 4.5, 'links, tag text'], ['accent', 'accent-soft', 4.5, 'tag text on tag'],
  ['ok-ink', 'ok-bg', 4.5, 'correct feedback'], ['bad-ink', 'bad-bg', 4.5, 'error text'], ['bad-ink', 'surface', 4.5, 'field error text'],
  ['primary-ink', 'primary-bg', 4.5, 'primary button'], ['primary-ink', 'primary-hover', 4.5, 'primary button hover'],
  ['control', 'surface', 3, 'input and button borders (1.4.11)'], ['accent', 'surface', 3, 'graph line (1.4.11)'],
  ['mark', 'surface', 3, 'point cursor (1.4.11)'], ['focus', 'bg', 3, 'focus ring on page'], ['focus', 'surface', 3, 'focus ring on cards'],
];
let fail = 0;
for (const [theme, t] of [['light', light], ['dark', dark]]) {
  for (const [f, b, min, what] of pairs) {
    const r = ratio(t[f], t[b]);
    const ok = r >= min;
    if (!ok) fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${theme.padEnd(5)} ${what.padEnd(38)} ${t[f]} on ${t[b]}  ${r.toFixed(2)}:1 (need ${min})`);
  }
}
process.exit(fail ? 1 : 0);
