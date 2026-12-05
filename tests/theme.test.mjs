import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {applyDepartureDisplay,createThemeController} from '../pwa/src/theme.mjs';
import {mergeSettings} from '../pwa/src/core.mjs';
function fixture(){
 let listener=null;const buttons=['system','dark','light','stadtplan'].map(value=>({dataset:{themeChoice:value},setAttribute(key,value){this[key]=value;}}));
 const meta={setAttribute(key,value){this[key]=value;}};
 const doc={documentElement:{dataset:{},style:{}},querySelector:()=>meta,querySelectorAll:()=>buttons};
 const media={matches:false,addEventListener(type,fn){listener=fn;},removeEventListener(){listener=null;}};
 return {doc,media,meta,buttons,win:{matchMedia:()=>media},change(value){media.matches=value;listener?.();}};
}
test('system theme follows changes and updates browser chrome and the selected control',()=>{
 const f=fixture(),control=createThemeController(f);assert.equal(control.effective,'light');assert.equal(f.meta.content,'#edf4f7');
 assert.deepEqual(f.buttons.map(b=>b['aria-pressed']),['true','false','false','false']);
 f.change(true);assert.equal(control.effective,'dark');assert.equal(f.doc.documentElement.style.colorScheme,'dark');assert.equal(f.meta.content,'#0e2538');
});
test('explicit choices override system changes and returning to System resumes following them',()=>{
 const f=fixture(),control=createThemeController(f);control.set('dark');f.change(false);assert.equal(control.effective,'dark');
 control.set('light');f.change(true);assert.equal(control.effective,'light');assert.deepEqual(f.buttons.map(b=>b['aria-pressed']),['false','false','true','false']);
 control.set('system');assert.equal(control.effective,'dark');control.dispose();f.change(false);assert.equal(control.effective,'dark');
});
test('theme preferences validate without changing existing local settings',()=>{
 assert.equal(mergeSettings({theme:'dark',favoriteSort:'distance',radius:450}).theme,'dark');
 assert.equal(mergeSettings({theme:'stadtplan'}).theme,'stadtplan');
 assert.equal(mergeSettings({theme:'invalid'}).theme,'system');assert.equal(mergeSettings({}).theme,'system');
});

test('Retro uses the stored stadtplan preference across system changes', () => {
 const f = fixture();
 const control = createThemeController({...f, preference: 'stadtplan'});
 f.change(true);
 assert.equal(f.doc.documentElement.dataset.appStyle, 'stadtplan');
 assert.equal(f.doc.documentElement.style.colorScheme, 'light');
 assert.equal(f.meta.content, '#f2ead7');
 assert.deepEqual(f.buttons.map(button => button['aria-pressed']), ['false','false','false','true']);
 control.set('system');
 assert.equal(f.doc.documentElement.dataset.appStyle, undefined);
 assert.equal(control.effective, 'dark');
});

test('the public page theme applies before rendering and follows changes in System or saved settings',async()=>{
 const f=fixture(),events={};
 let stored=JSON.stringify({theme:'stadtplan'});
 const window={...f.win,localStorage:{getItem:()=>stored},addEventListener(type,handler){events[type]=handler;}};
 const script=await readFile(new URL('../pwa/src/site-theme.js',import.meta.url),'utf8');
 runInNewContext(script,{document:f.doc,window});
 assert.equal(f.doc.documentElement.dataset.theme,'light');
 assert.equal(f.doc.documentElement.dataset.appStyle,'stadtplan');
 assert.equal(f.meta.content,'#f2ead7');
 f.change(true);
 assert.equal(f.doc.documentElement.dataset.theme,'light');
 stored=JSON.stringify({theme:'dark'});
 events.storage({key:'foama.settings.v1'});
 assert.equal(f.doc.documentElement.dataset.theme,'dark');
 assert.equal(f.doc.documentElement.dataset.appStyle,undefined);
 stored=JSON.stringify({theme:'light'});
 events.pageshow();
 assert.equal(f.doc.documentElement.dataset.theme,'light');
 assert.equal(f.meta.content,'#edf4f7');
 stored=null;
 events.storage({key:null});
 assert.equal(f.doc.documentElement.dataset.theme,'dark');
 f.change(false);
 assert.equal(f.doc.documentElement.dataset.theme,'light');
});

test('every local page in the monitor footer uses the public theme and shared navigation',async()=>{
 const html=filename=>readFile(new URL('../pwa/'+filename,import.meta.url),'utf8');
 const footer=(await html('index.html')).match(/<footer id="appFooter">.*?<\/footer>/s)?.[0];
 assert.ok(footer);
 const files=[...footer.matchAll(/href="\.\/([^"#?]+\.html)"/g)].map(link=>link[1]);
 assert.ok(files.includes('impressum.html')&&files.includes('licenses.html'));
 for(const file of files){
  const page=await html(file);
  const theme=page.indexOf('<script src="./src/site-theme.js?v=');
  assert.ok(theme>=0&&theme<page.indexOf('<link rel="stylesheet"'),file);
  assert.match(page,/<link rel="stylesheet" href="\.\/site-pages\.css\?v=/,file);
  assert.match(page,/<header class="header site-header">/,file);
  assert.match(page,/<footer class="site-footer">/,file);
 }
});

test('departure display is opt-in and preserves the selected color scheme', () => {
 const f = fixture();
 const options = ['standard', 'matrix'].map(value => ({
  dataset: {departureDisplayChoice: value},
  setAttribute(key, pressed) { this[key] = pressed; }
 }));
 f.doc.querySelectorAll = selector => selector === '[data-departure-display-choice]' ? options : f.buttons;
 const theme = createThemeController({...f, preference: 'light'});
 assert.equal(applyDepartureDisplay(undefined, f.doc), 'standard');
 assert.equal(applyDepartureDisplay('matrix', f.doc), 'matrix');
 assert.equal(f.doc.documentElement.dataset.departureDisplay, 'matrix');
 assert.deepEqual(options.map(value => value['aria-pressed']), ['false', 'true']);
 assert.equal(theme.effective, 'light');
 assert.equal(applyDepartureDisplay('unexpected', f.doc), 'standard');
 assert.deepEqual(options.map(value => value['aria-pressed']), ['true', 'false']);
});
