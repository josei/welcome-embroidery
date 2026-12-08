import {test,expect} from '@playwright/test';

// The batch facts (copies per hoop and hoops) read in the UI language, on a document whose hoop has a decimal size.

test.beforeEach(async({page})=>{await page.addInitScript(()=>{delete window.showSaveFilePicker;});});

// Restores a design on a 267.4 by 200 mm hoop with one small rectangle, the autosave the editor offers back.
async function openDesignOnDecimalHoop(page, lang){
 const {initialDocument,applyOperations}=await import('../src/engine.js');
 const doc=initialDocument();doc.objects=[];doc.hoop=267.4;doc.hoopH=200;doc.name='Probe';doc.revision=1;
 applyOperations(doc,[{op:'add_shape',id:'s0',kind:'rect',x:0,y:0,width:20,height:15.1,thread:'#cc3333',stitch:'fill'}]);
 await page.goto(lang==='en'?'/':`/?lang=${lang}`);
 await page.evaluate(d=>localStorage.setItem('welcome.autosave:'+sessionStorage.getItem('welcome.tabId'),JSON.stringify({doc:d,clean:false,savedAt:Date.now()})),doc);
 await page.reload();
 await page.locator('#restoreYes').click();
 await expect(page.locator('.object-row')).toHaveCount(1);
 await page.locator('#secArray summary').click();
}

test('the batch facts name copies per hoop and hoops in Spanish',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await openDesignOnDecimalHoop(page,'es');
 await expect(page.locator('#batchInfo')).toContainText('Copias por bastidor');
 await expect(page.locator('#batchInfo')).toContainText('Bastidores');
 await expect(page.locator('#batchInfo')).not.toContainText('(mm)');
});

test('the batch facts keep their English names',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await openDesignOnDecimalHoop(page,'en');
 await expect(page.locator('#batchInfo')).toContainText('Copies per hoop');
 await expect(page.locator('#batchInfo')).toContainText('Hoops');
});
