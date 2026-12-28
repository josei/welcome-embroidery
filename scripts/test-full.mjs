// Runs the whole Chromium browser suite in one Playwright invocation and exits non-zero if any test fails or
// times out. Stages the desktop shell first so desktop-offline.spec.js runs instead of skipping.
// Playwright's own Chromium is used; set PW_BROWSER only to change the engine, as the other e2e scripts do.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const reportFile=path.join(root,'test-results','full-run.json');
const started=Date.now();

function run(command,args,env={}){
  return spawnSync(command,args,{cwd:root,stdio:'inherit',env:{...process.env,...env},shell:process.platform==='win32'});
}

// prepare-desktop.mjs copies dist/, so the static build comes first. It downloads a pinned Node.js release, so it
// needs network. TEST_FULL_SKIP_STAGE=1 is the escape hatch for machines that cannot reach nodejs.org (such as a
// sandbox): the run goes on, and the summary says that desktop-offline.spec.js was not run. Without it, a failed
// staging stops the run, so the desktop check is never silently skipped.
const skipStage=process.env.TEST_FULL_SKIP_STAGE==='1';
if(skipStage)console.warn('\ntest:full: TEST_FULL_SKIP_STAGE=1, so the desktop shell is NOT staged and desktop-offline.spec.js will skip.');
else{
  const build=run(process.execPath,['scripts/build-static.mjs']);
  const prepare=build.status===0?run(process.execPath,['scripts/prepare-desktop.mjs']):build;
  if(prepare.status!==0){
    console.error('\ntest:full: building the desktop shell (npm run build, npm run desktop:prepare) failed; the browser suite was not run.');
    process.exit(1);
  }
}

fs.rmSync(reportFile,{force:true});
const playwright=run(process.execPath,[path.join(root,'node_modules','@playwright','test','cli.js'),'test','--reporter=list,json'],
  {CI:process.env.CI||'1',PLAYWRIGHT_JSON_OUTPUT_NAME:reportFile});

const counts={passed:0,failed:0,timedOut:0,skipped:0,flaky:0,interrupted:0};
const failures=[];
let report=null;
try{report=JSON.parse(fs.readFileSync(reportFile,'utf8'));}catch{}

function walk(suite,titles){
  const here=suite.title?[...titles,suite.title]:titles;
  for(const spec of suite.specs||[])for(const test of spec.tests||[]){
    const results=test.results||[];
    const last=results[results.length-1];
    const name=[...here,spec.title].filter(Boolean).join(' › ');
    if(test.status==='flaky')counts.flaky++;
    const status=last?.status||'skipped';
    if(status==='passed')counts.passed++;
    else if(status==='skipped')counts.skipped++;
    else if(status==='timedOut'){counts.timedOut++;failures.push(`TIMED OUT  ${name}`);}
    else if(status==='interrupted'){counts.interrupted++;failures.push(`INTERRUPTED ${name}`);}
    else {counts.failed++;failures.push(`FAILED   ${name}`);}
  }
  for(const child of suite.suites||[])walk(child,here);
}

if(report)for(const suite of report.suites||[])walk(suite,[]);

const total=Object.values(counts).reduce((a,b)=>a+b,0)-counts.flaky;
const seconds=((Date.now()-started)/1000).toFixed(1);
console.log('\n==== test:full summary ====');
if(failures.length){
  console.log('Failing tests:');
  for(const line of failures)console.log(`  ${line}`);
}else console.log('Failing tests: none');
console.log(`Total: ${total}  Passed: ${counts.passed}  Failed: ${counts.failed}  Timed out: ${counts.timedOut}  Skipped: ${counts.skipped}  Flaky: ${counts.flaky}  Interrupted: ${counts.interrupted}`);
if(skipStage)console.log('Desktop shell not staged: desktop-offline.spec.js was NOT run (TEST_FULL_SKIP_STAGE=1).');
console.log(`Wall-clock: ${seconds}s`);

if(!report){
  console.error('test:full: Playwright wrote no JSON report; the run cannot be trusted.');
  process.exit(1);
}
if(failures.length||counts.flaky||playwright.status!==0){
  if(playwright.status!==0&&!failures.length)console.error(`test:full: Playwright exited ${playwright.status} with no failing test recorded.`);
  process.exit(1);
}
