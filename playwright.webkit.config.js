// Runs only the WebKit spec, on the 1.61.1 build of Playwright (the `playwright-webkit` alias in package.json).
// Playwright 1.62 and later hang in browser.newPage() on this machine's macOS 14 WebKit build, so Chromium stays on the
// pinned @playwright/test and WebKit runs from its own install. Usage: npm run test:e2e:safari
import {defineConfig} from 'playwright-webkit';
const port=Number(process.env.PORT||18787);
export default defineConfig({testDir:'./test',testMatch:/preview-environment-webkit\.spec\.js$/,timeout:45000,expect:{timeout:6000},reporter:'list',use:{baseURL:`http://127.0.0.1:${port}`,headless:true,viewport:{width:1600,height:1000}},projects:[{name:'webkit',use:{browserName:'webkit'}}],webServer:{command:`npm run build && HOST=127.0.0.1 PORT=${port} node scripts/serve-dist.mjs`,url:`http://127.0.0.1:${port}/health`,reuseExistingServer:false,timeout:120000}});
