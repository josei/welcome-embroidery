import {expect} from '@playwright/test';
import {open3d} from './open3d.js';

// Opens the 3D preview of the default design and chooses the Studio environment behind it. The environment choice sits beside
// the camera presets in the 3D view, in both its words' languages, and is the second button of its group.
export async function openStudio(page){
 await open3d(page);
 await page.locator('#previewEnvironment button').nth(1).click();
 await expect(page.locator('#preview3d')).toHaveAttribute('data-environment','studio',{timeout:8000});
 await expect(page.locator('#previewEnvironment button').nth(1)).toHaveAttribute('aria-pressed','true');
}
