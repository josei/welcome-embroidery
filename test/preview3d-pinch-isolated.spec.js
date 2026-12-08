import {test,expect} from '@playwright/test';

// A pinch in the 3D preview zooms the 3D camera only. The 2D canvas keeps its own zoom, so going back to 2D shows the
// design at the zoom it had before the pinch.

test.use({hasTouch:true});

async function touchSession(page){
 try{return await page.context().newCDPSession(page);}
 catch{test.skip(true,'touch input is sent over Chromium DevTools');}
}

async function touch(cdp,type,points){
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,id)=>({x:p.x,y:p.y,id}))});
}

test('a pinch in 3D leaves the 2D zoom where it was',async({page})=>{
 const cdp=await touchSession(page);
 await page.goto('/');page.on('dialog',d=>d.accept());
 await expect(page.locator('#count')).toContainText('Ready to sew');
 await page.keyboard.press('Shift+Digit0');
 await expect(page.locator('#zoomPct')).toHaveText('100%');

 await page.locator('button[data-view=preview]:visible').first().click();
 const canvas=page.locator('#preview3d');await expect(canvas).toBeVisible();
 await expect(canvas).toHaveAttribute('data-instances',/^[1-9]\d*$/);
 const box=await canvas.boundingBox();const cx=box.x+box.width/2,cy=box.y+box.height/2;

 const a={x:cx-30,y:cy},b={x:cx+30,y:cy};
 await touch(cdp,'touchStart',[a,b]);
 for(let i=1;i<=10;i++)await touch(cdp,'touchMove',[{x:a.x-8*i,y:cy},{x:b.x+8*i,y:cy}]);
 await touch(cdp,'touchEnd',[]);
 const zoom3d=Number(await canvas.getAttribute('data-zoom'));
 expect(zoom3d,'the pinch zoomed the 3D camera').toBeGreaterThan(1.5);

 await page.locator('button[data-view=design]:visible').first().click();
 await expect(page.locator('#zoomPct')).toHaveText('100%');
});
