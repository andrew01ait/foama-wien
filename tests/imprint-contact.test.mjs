import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../cloudflare/src/index.js';

const origin='https://foama.example';
const endpoint=origin+'/api/impressum/kontakt';
const contact={phone:'+4312345678',email:'kontakt@example.test'};
const env={FOAMA_IMPRINT_CONTACT:JSON.stringify(contact)};
const headers={'origin':origin,'sec-fetch-site':'same-origin','sec-fetch-mode':'navigate','sec-fetch-user':'?1'};
const post=(input=headers,bindings=env)=>worker.fetch(new Request(endpoint,{method:'POST',headers:input}),bindings,{});

test('imprint contact is revealed by a same-origin form submit and is never cacheable',async()=>{
 const html=await readFile(new URL('../pwa/impressum.html',import.meta.url),'utf8');
 assert.match(html,/form method="post" action="\.\/api\/impressum\/kontakt"/);
 assert.doesNotMatch(html,/(mailto:|tel:)/);
 const response=await post();
 assert.equal(response.status,200);
 assert.match(response.headers.get('cache-control'),/no-store/);
 assert.match(response.headers.get('x-robots-tag'),/noindex/);
 const result=await response.text();
 assert.ok(result.includes('href="tel:'+contact.phone+'"'));
 assert.ok(result.includes('href="mailto:'+contact.email+'"'));
 assert.match(result,/<script src="\/src\/site-theme\.js\?v=/);
 assert.match(result,/<link rel="stylesheet" href="\/site-pages\.css\?v=/);
 assert.match(result,/<header class="header site-header">/);
 assert.match(result,/<footer class="site-footer">/);
});

test('crawler requests, cross-site forms and background reads receive no contact data',async()=>{
 const get=await worker.fetch(new Request(endpoint),env,{});
 assert.equal(get.status,405);
 assert.equal(get.headers.get('allow'),'POST');
 assert.doesNotMatch(await get.text(),/example\.test/);
 for(const input of [{},{...headers,origin:'https://other.example'},
  {...headers,'sec-fetch-site':'cross-site'}, {...headers,'sec-fetch-user':'?0'},
  {...headers,'sec-fetch-mode':'cors'}]) {
  const response=await post(input);
  assert.equal(response.status,403);
  assert.doesNotMatch(await response.text(),/example\.test/);
 }
});
