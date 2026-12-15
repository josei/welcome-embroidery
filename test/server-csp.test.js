import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {startServer} from './server-process.js';

test('the editor page is sent with a strict Content-Security-Policy set by the server',async()=>{
  const {child,origin}=await startServer();
  try{
    const res=await fetch(origin+'/');
    assert.equal(res.status,200);
    const policy=res.headers.get('content-security-policy');
    assert.ok(policy,'index.html has a Content-Security-Policy header');
    const directives=Object.fromEntries(policy.split(';').map(d=>d.trim()).filter(Boolean).map(d=>{const [name,...values]=d.split(/\s+/);return [name,values];}));
    assert.deepEqual(directives['default-src'],["'self'"]);
    assert.deepEqual(directives['connect-src'],["'self'"]);
    assert.deepEqual(directives['img-src'],["'self'",'data:','blob:']);
    assert.deepEqual(directives['worker-src'],["'self'",'blob:']);
    assert.deepEqual(directives['style-src'].slice(0,1),["'self'"]);
    assert.ok(!policy.includes("'unsafe-inline'"),'no inline script or style is allowed without a hash');
    assert.ok(!policy.includes("'unsafe-eval'"),'eval is not allowed');
    // Every inline <style> block in the served page must be covered by its hash.
    const html=await res.text();
    for(const [, css] of html.matchAll(/<style>([\s\S]*?)<\/style>/g)){
      const hash=`'sha256-${crypto.createHash('sha256').update(css).digest('base64')}'`;
      assert.ok(directives['style-src'].includes(hash),'the inline stylesheet is covered by its hash');
    }
  }finally{child.kill('SIGTERM');}
});

test('the editor page sets no inline style attributes that the policy would block',async()=>{
  const {child,origin}=await startServer();
  try{
    const markup=(await (await fetch(origin+'/')).text()).replace(/<style>[\s\S]*?<\/style>/g,'');
    assert.doesNotMatch(markup,/\sstyle="/);
  }finally{child.kill('SIGTERM');}
});
