import {revealMenuRow} from './menu-reveal.js';
import {test,expect} from '@playwright/test';

// Messages is an envelope icon in the desktop top bar. It has a dot while a message was logged since the log was last opened,
// the dot is its only sign, and the status bar under the canvas no longer holds a Messages button at any size. The Menu keeps
// Messages at the sizes that use it, so every size has one route to the log.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

const SIZES=[
 {name:'phone 390x844',width:390,height:844,phone:true},
 {name:'landscape phone 844x390',width:844,height:390,phone:true},
 {name:'portrait tablet 768x1024',width:768,height:1024,phone:true},
 {name:'desktop 1280x800',width:1280,height:800,phone:false},
];

test('the top bar envelope opens the message log and shows unread state', async({page})=>{
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/?lang=en');
 const button=page.locator('header.top #messagesBtn');
 await expect(button).toBeVisible();
 // The icon names the command in both attributes, and the envelope glyph is drawn from the sprite.
 await expect(button).toHaveAttribute('aria-label','Messages');
 await expect(button).toHaveAttribute('title','Messages');
 await expect(button.locator('use')).toHaveAttribute('href','#i-msg');
 // Nothing has been logged yet, so there is no dot.
 await expect(button).not.toHaveClass(/messages-unread/);
 // A blank design's Export logs its reason as a message.
 await page.locator('#new').click();
 if(await page.locator('#discardDialog[open]').count())await page.locator('#discardDiscard').click();
 await expect(page.locator('.object-row')).toHaveCount(0);
 await page.locator('#export').evaluate(el=>el.click());
 await expect(button).toHaveClass(/messages-unread/);
 // Opening the log clears the dot.
 await button.click();
 await expect(page.locator('#messagesDialog')).toBeVisible();
 await expect(page.locator('#messagesList')).toContainText('Add an object to export');
 await page.locator('#messagesDialog button').last().click();
 await expect(page.locator('#messagesDialog')).toBeHidden();
 await expect(button).not.toHaveClass(/messages-unread/);
});

test('the desktop envelope is labelled in Spanish', async({page})=>{
 await page.setViewportSize({width:1280,height:800});
 await page.goto('/?lang=es');
 const button=page.locator('header.top #messagesBtn');
 await expect(button).toHaveAttribute('aria-label','Mensajes');
 await expect(button).toHaveAttribute('title','Mensajes');
 await expect(button).toHaveText('');
});

for (const size of SIZES) for (const lang of ['en','es']) {
 test(`no Messages button in the status bar, and the Menu opens the log (${size.name}, ${lang})`, async({page})=>{
  await page.setViewportSize({width:size.width,height:size.height});
  await page.goto(`/?lang=${lang}`);
  await expect(page.locator('#name')).toBeVisible();
  await expect(page.locator('main > footer #messagesBtn')).toHaveCount(0);
  if (size.phone) {
   // Phone and portrait tablet: no envelope in the top bar, so the Menu is the one route.
   await expect(page.locator('header.top #messagesBtn')).toHaveCount(0);
   await page.locator('#phoneMenu').click();
   const row=await revealMenuRow(page.locator('#phoneMenuList'),'menuMessages');
   await row.scrollIntoViewIfNeeded();
   await row.click();
  } else {
   await page.locator('header.top #messagesBtn').click();
  }
  await expect(page.locator('#messagesDialog')).toBeVisible();
 });
}
