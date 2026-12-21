import {expect} from '@playwright/test';
import {open3d} from './open3d.js';

// Opens the 3D preview of the default design. Every 3D view is drawn in the studio, so this waits until the studio backdrop is drawn.
export async function openStudio(page){
 await open3d(page);
 await expect(page.locator('#preview3d')).toHaveAttribute('data-stage','drawn',{timeout:8000});
}
