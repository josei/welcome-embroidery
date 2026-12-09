import {test} from '@playwright/test';

// Measures the top bar at phone and tablet sizes, in both orientations, languages and pointer types, and prints one table.
// It asserts nothing: it reports whether the bar's controls overlap, overflow or widen the page at each size.
// Run it with: npx playwright test test/top-bar-fit-probe.spec.js
const SIZES = [
 [360, 640, 'portrait'], [390, 844, 'portrait'], [844, 390, 'landscape'],
 [601, 900, 'portrait'], [768, 1024, 'portrait'], [820, 1180, 'portrait'], [1024, 1366, 'portrait'],
 [601, 500, 'landscape'], [1024, 768, 'landscape'], [1100, 820, 'landscape'],
];
const LANGS = ['es', 'en'];
const POINTERS = [['touch', true], ['mouse', false]];

// Visible bar controls, with the bar's own box, measured in the page.
const MEASURE = () => {
 const bar = document.querySelector('header.top');
 const barBox = bar.getBoundingClientRect();
 const visible = e => {
  const cs = getComputedStyle(e);
  const r = e.getBoundingClientRect();
  return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
 };
 const controls = [...bar.querySelectorAll('button, a, input, select, [role="button"]')].filter(visible);
 const items = [...bar.querySelectorAll('button, a, input, select, [role="button"], .name-field, .top-design, .top-status')].filter(visible);
 const rect = e => e.getBoundingClientRect();
 const overlaps = [];
 for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
  const a = controls[i], b = controls[j];
  if (a.contains(b) || b.contains(a)) continue;
  const ra = rect(a), rb = rect(b);
  const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
  const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
  if (w > 1 && h > 1) overlaps.push(`${a.id || a.className || a.tagName}×${b.id || b.className || b.tagName}`);
 }
 const heights = [...new Set(controls.map(e => Math.round(rect(e).height)))].sort((x, y) => x - y);
 const name = document.querySelector('#name');
 const nameWidth = name && visible(name) ? Math.round(rect(name).width) : 0;
 let worst = {px: 0, what: ''};
 for (const e of items) {
  const over = Math.round(rect(e).right - barBox.right);
  if (over > worst.px) worst = {px: over, what: e.id || e.className || e.tagName};
 }
 return {
  pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  barSideways: bar.scrollWidth - bar.clientWidth,
  overlaps,
  heights,
  nameWidth,
  overflow: worst.px,
  overflowWhat: worst.what,
 };
};

test('top bar fit is measured at every phone and tablet size, language and pointer', async({browser}) => {
 const rows = [];
 for (const lang of LANGS) for (const [pointer, touch] of POINTERS) for (const [w, h, orient] of SIZES) {
  const context = await browser.newContext({viewport: {width: w, height: h}, hasTouch: touch, isMobile: touch});
  const page = await context.newPage();
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.goto(`/?lang=${lang}`);
  await page.waitForLoadState('load');
  await page.locator('header.top').waitFor({state: 'visible'});
  await page.evaluate(() => document.fonts.ready);
  const m = await page.evaluate(MEASURE);
  rows.push({
   lang, pointer, size: `${w}×${h}`, orient,
   'page sideways': `${m.pageSideways}px`,
   'bar sideways': `${m.barSideways}px`,
   overlaps: m.overlaps.length ? m.overlaps.join(', ') : 'none',
   'control heights': m.heights.join(', '),
   'name width': `${m.nameWidth}px`,
   'past right edge': m.overflow ? `${m.overflow}px (${m.overflowWhat})` : '0px',
  });
  await context.close();
 }
 const cols = Object.keys(rows[0]);
 const widths = cols.map(c => Math.max(c.length, ...rows.map(r => String(r[c]).length)));
 const line = r => '| ' + cols.map((c, i) => String(r[c]).padEnd(widths[i])).join(' | ') + ' |';
 const table = [line(Object.fromEntries(cols.map(c => [c, c]))), '|' + widths.map(w => '-'.repeat(w + 2)).join('|') + '|', ...rows.map(line)].join('\n');
 console.log('\nTop bar fit probe\n' + table + '\n');
 test.info().attach('top-bar-fit-probe.md', {body: table, contentType: 'text/markdown'});
});
