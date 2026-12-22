import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../pwa/sw.js',import.meta.url),'utf8');

function boot(fail){
 const base='https://foama.test/sw.js',stored=new Map(),fetches=[],removed=[],listeners={};
 runInNewContext(source,{URL,importScripts(){},self:{location:{href:base},addEventListener:(name,fn)=>listeners[name]=fn},caches:{
  async open(){return {async put(alias,res){stored.set(alias,await res.text());}};},
  async delete(cache){removed.push(cache);}
 },fetch:async alias=>{const key=new URL(alias,base).pathname;fetches.push(key);return new Response(key,{status:fail===key?503:200});}});
 let work;listeners.install({waitUntil:value=>work=value});
 return {work,stored,fetches,removed};
}

test('install fetches each path once, but caches every versioned offline alias',async()=>{
 const t=boot();await t.work;
 const assets=JSON.parse(source.match(/const ASSETS=(\[.*?\]);/)[1]);
 assert.equal(t.stored.size,new Set(assets).size);
 assert.equal(t.fetches.length,new Set(t.fetches).size);
 assert(t.fetches.length<assets.length);
 assert.equal(t.stored.get('./config.json'),t.stored.get('./config.json?v=0.18.25'));
 assert.deepEqual(t.removed,[]);
});

test('install failure removes only the incomplete new cache, not the current release',async()=>{
 const t=boot('/config.json');
 await assert.rejects(t.work,/Offline-Datei nicht verfügbar/);
 assert.deepEqual(t.removed,['foama-wien-shell-v0.18.25']);
});

test('owner dashboard, authentication and usage requests bypass all service-worker caches',()=>{
 const listeners={};
 runInNewContext(source,{URL,importScripts(){},location:{origin:'https://foama.test'},self:{addEventListener:(name,fn)=>listeners[name]=fn}});
 for(const path of ['/admin','/admin/','/admin/data','/usage/event','/usage/analytics.js','/signin-with-chatgpt','/signout-with-chatgpt','/callback']){
   for(const method of ['GET','POST']){
     listeners.fetch({request:{url:'https://foama.test'+path,method,mode:'navigate'},
       respondWith(){assert.fail(path+' touched the PWA service worker');}});
   }
 }
});
