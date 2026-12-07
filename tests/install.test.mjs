import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountInstall,installPlatform} from '../pwa/src/install.mjs';
function harness({nav={},standalone=false,setting=false,manualPrompt=false}={}){
 const windowEvents={},buttonEvents={},commands=[];
 const mode={matches:standalone,addEventListener(key,fn){windowEvents['mode:'+key]=fn;}};
 const help={hidden:true,focus(){commands.push('focus');}};
 const settingsAttr={};
 const action={href:'https://test.example/willkommen.html#installieren',dataset:setting?{installHelp:'help'}:{},addEventListener(k,f){buttonEvents[k]=f;},setAttribute(k,v){settingsAttr[k]=v;}};
 const status={},panel={};
 const guides=['android','ios','desktop'].map(installGuide=>({dataset:{installGuide}}));
 const cards=['android','ios','desktop'].map(installCard=>({dataset:{installCard},classList:{add(className){commands.push(className+':'+installCard);}}}));
 const selectors={'[data-install-app]':[action],'[data-install-status]':[status],'[data-install-panel]':[panel],'[data-install-guide]':guides,'[data-install-card]':cards};
 const win={matchMedia:()=>mode,addEventListener(k,f){windowEvents[k]=f;},location:{assign(url){commands.push(url);}}};
 const doc={querySelectorAll:s=>selectors[s],getElementById:id=>id==='help'?help:null};
 mountInstall({win,doc,nav});
 return {mode,help,status,panel,action,guides,commands,settingsAttr,
  native(error){windowEvents.beforeinstallprompt({preventDefault(){commands.push('defer');},prompt(){commands.push('prompt');if(error)throw new Error('unavailable');},userChoice:Promise.resolve({outcome:'dismissed'})});},
  finish(){windowEvents.appinstalled();}, async click(other={}){let prevented=false;await buttonEvents.click({preventDefault(){prevented=true;},...other});return prevented;}};
}
test('installation advice follows Android, iPhone and iPad desktop browser identity',()=>{
 assert.equal(installPlatform({userAgent:'Mozilla Android 15'}),'android');
 assert.equal(installPlatform({platform:'MacIntel',maxTouchPoints:5}),'ios');
 assert.equal(installPlatform({userAgent:'Mozilla iPhone'}),'ios');
 assert.equal(installPlatform({platform:'MacIntel',maxTouchPoints:1}),'desktop');
 const app=harness({nav:{userAgent:'Android'},setting:true});
 assert.equal(app.action.hidden,false);
 assert.equal(app.guides.filter(x=>!x.hidden)[0].dataset.installGuide,'android');
});
test('click consumes a browser prompt once, then inline installation guide remains available',async()=>{
 const app=harness({nav:{userAgent:'Android'},setting:true});
 app.native();
 assert.equal(await app.click({ctrlKey:true}),false);
 assert.equal(await app.click(),true);
 assert.deepEqual(app.commands,['install-recommended:android','defer','prompt']);
 assert.equal(app.help.hidden,true);
 assert.equal(await app.click(),true);
 assert.equal(app.help.hidden,false);
 assert.equal(app.settingsAttr['aria-expanded'],'true');
 assert.equal(app.commands.at(-1),'focus');
});
test('the landing link works without a prompt and a failed browser prompt opens the same help',async()=>{
 const app=harness();
 assert.equal(await app.click(),false);
 app.native(true);
 assert.equal(await app.click(),true);
 assert.equal(app.commands.at(-1),app.action.href);
});
test('an installed launch and a completed install hide the call to action without hiding general links',()=>{
 const app=harness({standalone:true});
 assert.equal(app.panel.hidden,true);
 assert.equal(app.action.hidden,true);
 assert.equal(app.status.hidden,false);
 const iphone=harness({nav:{standalone:true}});
 assert.equal(iphone.action.hidden,true);
 const browser=harness();browser.finish();
 assert.equal(browser.action.hidden,true);
 assert.equal(browser.status.hidden,false);
});
test('the first settings group and the landing hero carry installation actions with links for script-free use',()=>{
 const pwa=new URL('../pwa/',import.meta.url);
 const home=readFileSync(new URL('index.html',pwa),'utf8');
 const landing=readFileSync(new URL('willkommen.html',pwa),'utf8');
 const worker=readFileSync(new URL('sw.js',pwa),'utf8');
 assert.ok(home.indexOf('id="settingsApp"')<home.indexOf('id="settingsAppearance"'));
 assert.match(home,/href="\.\/willkommen\.html#installieren" data-install-app/);
 assert.match(landing,/href="#installieren" data-install-app>App installieren<.*Im Browser öffnen/);
 assert.match(landing,/id="installieren"/);
 const actual=home.match(/src="(\.\/src\/install\.mjs\?v=[0-9.]+)"/)?.[1];
 assert.ok(actual&&worker.includes(JSON.stringify(actual)));
});
