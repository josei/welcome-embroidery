import {test,expect} from '@playwright/test';
import {revealMenuRow} from './menu-reveal.js';

// An armed start point places itself on the next canvas tap. It must not outlive the object it was armed for, nor the
// open Properties panel: after either, the next tap selects the object under the finger and sets no point.

test.use({hasTouch:true});
test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// The leaf sits under this point on a fresh 768x1024 tablet.
const LEAF_POINT={x:253,y:545};
const selectedIds=page=>page.locator('.object-row.selected').evaluateAll(rows=>rows.map(r=>r.dataset.id));
const armed=page=>page.locator('#art.art-pin').count().then(n=>n>0);

async function openFreshTablet(page){
 await page.setViewportSize({width:768,height:1024});
 await page.goto('/?lang=en');
 await expect(page.locator('#hoopRing')).toBeVisible();
 await page.locator('.object-row[data-id="leaf"]').click();
 await expect.poll(()=>selectedIds(page)).toEqual(['leaf']);
 if(!(await page.locator('#inspector').isVisible())) await page.locator('#barProperties').click();
 await expect(page.locator('#pinStart')).toBeVisible();
}

test('arming a start point and then selecting another object disarms it',async({page})=>{
 await openFreshTablet(page);
 await page.locator('#pinStart').click();
 await expect.poll(()=>armed(page)).toBe(true);
 await page.locator('.object-row[data-id="stem"]').click();
 await expect.poll(()=>selectedIds(page)).toEqual(['stem']);
 await expect.poll(()=>armed(page)).toBe(false);
 await page.touchscreen.tap(LEAF_POINT.x,LEAF_POINT.y);
 await expect.poll(()=>selectedIds(page)).toEqual(['leaf']);
 expect(await armed(page)).toBe(false);
});

test('closing Properties disarms an armed start point',async({page})=>{
 // A phone folds Properties into a sheet, so closing it is a real control here; the tablet keeps it open.
 await page.setViewportSize({width:390,height:844});
 await page.goto('/?lang=en');
 await expect(page.locator('#hoopRing')).toBeVisible();
 await page.locator('#phoneMenu').click();
 await (await revealMenuRow(page.locator('#phoneMenuList'),'menuLayers')).click();
 await page.locator('.object-row[data-id="leaf"]').click();
 await page.locator('#layersSheet [data-close-control]:visible').first().click();
 await page.locator('#barProperties').click();
 await expect(page.locator('#inspector.sheet-open')).toBeVisible();
 await page.locator('#pinStart').click();
 await expect.poll(()=>armed(page)).toBe(true);
 await page.locator('#inspector [data-close-control]:visible').first().click();
 await expect.poll(()=>armed(page)).toBe(false);
 const leafNode=page.locator('#shapes [data-id="leaf"]');
 await expect(leafNode).toBeVisible();
 const leaf=await leafNode.boundingBox();
 await page.mouse.click(leaf.x+leaf.width/2,leaf.y+leaf.height/2);
 await expect.poll(()=>selectedIds(page)).toEqual(['leaf']);
 expect(await armed(page)).toBe(false);
});
