import {test,expect} from '@playwright/test';

// The tablet portrait tool palette shows the desktop's icons, one per tool, in the same order, with the same accessible
// names. Each tool is a glyph over its word, drawn as the phone tool dock's tile, and every button is at least 44 px, the touch target the phone tool dock uses.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Each visible tool button: its id, its sprite symbol, its accessible name, and its size.
const palette=page=>page.evaluate(()=>[...document.querySelectorAll('.tool-rail button[id]')]
 .filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0;})
 .map(e=>{const r=e.getBoundingClientRect();return {
  id:e.id,
  symbol:e.querySelector('use')?.getAttribute('href')??null,
  name:e.getAttribute('aria-label'),
  title:e.getAttribute('title'),
  w:r.width,h:r.height,
  labels:[...e.querySelectorAll('.tile-word')].filter(l=>getComputedStyle(l).display!=='none'&&l.textContent.trim()).map(l=>l.textContent.trim()),
 };}));

async function open(page,width,height,lang){
 await page.setViewportSize({width,height});
 await page.goto(`/?lang=${lang}`);
 await expect(page.locator('.tool-rail')).toBeVisible();
}

for(const lang of ['en','es']) test(`tablet tool palette uses the desktop's icons and names at 768x1024 (${lang})`,async({page})=>{
 await open(page,1280,800,lang);
 const desktop=await palette(page);
 expect(desktop.length,'desktop tools were found').toBeGreaterThan(10);
 await open(page,768,1024,lang);
 const tablet=await palette(page);
 expect(tablet.map(t=>t.id),'tools in the same order').toEqual(desktop.map(t=>t.id));
 expect(tablet.map(t=>t.symbol),'same sprite symbol for every tool').toEqual(desktop.map(t=>t.symbol));
 // A tablet tool shows its word, so its name is that word; the full command name, with its shortcut, is its tooltip.
 tablet.forEach((t,i)=>expect(t.title,`${t.id} tooltip names the desktop command`).toContain(desktop[i].name));
 for(const t of tablet) expect(t.name.startsWith(t.labels[0]),`${t.id} name starts with its word`).toBe(true);
});

for(const lang of ['en','es']) test(`tablet tool palette shows a word under every tool at 768x1024 (${lang})`,async({page})=>{
 await open(page,768,1024,lang);
 const tools=await palette(page);
 expect(tools.length).toBeGreaterThan(10);
 for(const t of tools) expect(t.labels.length,`${t.id} shows its word`).toBe(1);
});

for(const lang of ['en','es']) test(`every tablet tool button is at least 44 px at 768x1024 (${lang})`,async({page})=>{
 await open(page,768,1024,lang);
 const tools=await palette(page);
 for(const t of tools) expect(Math.min(t.w,t.h),`${t.id} touch target`).toBeGreaterThanOrEqual(44);
});
