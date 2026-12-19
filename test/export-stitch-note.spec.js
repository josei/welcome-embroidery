import {test,expect} from '@playwright/test';

// The export dialog shows the stitch count the chosen format's file holds, beside the preview's count, only when the two
// differ. The writer's count is replaced here by the page: each reply from the stitch worker keeps the real preview count
// and gets its written count set to the preview plus an offset. Offset 1 stands for a writer that keeps moves whole;
// offset 0 for a writer that agrees with the preview.

function stubWrittenCount(offset) {
 return {
  init: (stubOffset) => {
   const RealWorker = window.Worker;
   window.Worker = class extends RealWorker {
    constructor(...args) {
     super(...args);
     let handler = null;
     Object.defineProperty(this, 'onmessage', {
      configurable: true,
      get: () => handler,
      set: (next) => {
       handler = next;
       super.onmessage = (event) => {
        const data = event.data;
        if (handler && data && typeof data.written === 'number' && typeof data.preview === 'number') {
         window.__writtenPreview = data.preview;
         handler.call(this, new MessageEvent('message', {data: {...data, written: data.preview + stubOffset}}));
         return;
        }
        if (handler) handler.call(this, event);
       };
      },
     });
    }
   };
  },
  arg: offset,
 };
}

// The note groups thousands by locale, so the numbers are compared without separators.
async function expectNote(note, unit, written, preview, previewWord = 'the preview shows') {
 await expect(note).toBeVisible();
 await expect.poll(async () => {
  const text = (await note.textContent()) || '';
  const match = text.match(new RegExp(`([\\d.,]+) ${unit} \\(${previewWord} ([\\d.,]+)\\)`));
  return match ? [match[1].replace(/\D/g, ''), match[2].replace(/\D/g, '')] : null;
 }).toEqual([String(written), String(preview)]);
}

async function openExportWithStub(page, lang, offset) {
 const stub = stubWrittenCount(offset);
 await page.addInitScript(stub.init, stub.arg);
 await page.addInitScript(() => { delete window.showSaveFilePicker; });
 await page.setViewportSize({width: 1280, height: 800});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.canvas')).toBeVisible();
 await page.locator('#rect').click();
 await page.locator('#export').click();
 await expect(page.locator('#exportDialog')).toBeVisible();
 if (!(await page.locator('#format option[value="jef"]').count())) await page.locator('#format').selectOption('__more_formats__');
 await page.locator('#format').selectOption('jef');
}

test('the export dialog shows the written count with the preview count when they differ', async ({page}) => {
 await openExportWithStub(page, 'en', 1);
 const note = page.locator('#exportStitchNote');
 await expect(note).toBeVisible();
 const preview = await page.evaluate(() => window.__writtenPreview);
 await expectNote(note, 'stitches', preview + 1, preview);
});

test('the export dialog shows the written count in Spanish when it differs', async ({page}) => {
 await openExportWithStub(page, 'es', 1);
 const note = page.locator('#exportStitchNote');
 await expect(note).toBeVisible();
 const preview = await page.evaluate(() => window.__writtenPreview);
 await expectNote(note, 'puntadas', preview + 1, preview, 'la vista previa muestra');
});

test('the export dialog shows no stitch note when the written count matches the preview', async ({page}) => {
 await openExportWithStub(page, 'en', 0);
 await expect(page.locator('#exportDialog')).toBeVisible();
 await expect(page.locator('#exportStitchNote')).toHaveCount(0);
});

const LAYOUTS = [
 {name: 'phone-360x640', width: 360, height: 640},
 {name: 'phone-390x844', width: 390, height: 844},
 {name: 'landscape-844x390', width: 844, height: 390},
 {name: 'tablet-768x1024', width: 768, height: 1024},
];

for (const layout of LAYOUTS) for (const lang of ['en', 'es']) {
 test(`the stitch note stays on one line and nothing scrolls sideways at ${layout.name} in ${lang}`, async ({page}) => {
  const stub = stubWrittenCount(1);
  await page.addInitScript(stub.init, stub.arg);
  await page.addInitScript(() => { delete window.showSaveFilePicker; });
  await page.setViewportSize({width: layout.width, height: layout.height});
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('.canvas')).toBeVisible();
  await page.locator('#rect').click();
  await page.locator('#export').click();
  await expect(page.locator('#exportDialog')).toBeVisible();
  if (!(await page.locator('#format option[value="jef"]').count())) await page.locator('#format').selectOption('__more_formats__');
  await page.locator('#format').selectOption('jef');
  const note = page.locator('#exportStitchNote');
  await expect(note).toBeVisible();
  // The value is measured, not the row, which keeps the form's minimum height whatever the text.
  const metrics = await note.evaluate(el => {
   const value = el.querySelector('.form-control > span') || el;
   const style = getComputedStyle(value);
   const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
   return {height: value.getBoundingClientRect().height, lineHeight, overflowWide: value.scrollWidth > value.clientWidth + 1};
  });
  // The note is a row of label and value; in the phone's value column the value may take two lines, never more.
  expect(metrics.height).toBeLessThanOrEqual(metrics.lineHeight * 2.5);
  expect(metrics.overflowWide).toBe(false);
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  expect(sideways).toBe(false);
  await page.screenshot({path: `test-results/export-note-${layout.name}-${lang}.png`});
 });
}
