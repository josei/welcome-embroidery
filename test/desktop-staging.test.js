import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// The desktop shell runs the server from the files prepare-desktop.mjs copies. Every root-level module the server
// imports must be in that list, or the installed app fails to start.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const staged=new Set([...(await fs.readFile(path.join(root,'scripts','prepare-desktop.mjs'),'utf8'))
  .match(/for\(const file of \[([^\]]*)\]\)/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]));
const stagedDirs=['src','fonts','dist'];

const localImports=async file=>{
  const text=await fs.readFile(path.join(root,file),'utf8');
  return [...text.matchAll(/from '(\.\/[^']+)'/g)].map(m=>m[1].slice(2));
};

test('every root-level module the server imports is copied into the desktop shell', async()=>{
  const seen=new Set(),queue=['server.js'],missing=[];
  while(queue.length){
    const file=queue.shift();
    if(seen.has(file))continue;
    seen.add(file);
    if(!file.includes('/')&&!staged.has(file)&&file!=='server.js')missing.push(file);
    if(file.includes('/')&&!stagedDirs.includes(file.split('/')[0]))missing.push(file);
    if(file.endsWith('.js')&&!file.startsWith('src/')&&!file.startsWith('fonts/')){
      if(file==='server.js'||!file.includes('/'))queue.push(...await localImports(file));
    }
  }
  assert.deepEqual(missing,[],'files imported by the server but not staged');
});

test('the server-updates module is staged', ()=>{
  assert.ok(staged.has('server-updates.js'));
});
