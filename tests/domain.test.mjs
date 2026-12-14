import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sectionId, consumeSection, navigateSection } from '../src/section-navigation.js';

test('known section links scroll without changing the URL; modified clicks stay native',()=>{
  const calls=[];
  const node={scrollIntoView:options=>calls.push(options.block)};
  globalThis.document={getElementById:id=>id==='work'?node:null};
  globalThis.location=new URL('https://looher.art/');
  const link={hash:'#work',hasAttribute:()=>false};
  const event={target:{closest:()=>link},detail:1,button:0,preventDefault:()=>calls.push('prevented')};
  const reset=()=>calls.push('reset');
  navigateSection({...event,metaKey:true},reset);
  navigateSection({...event,defaultPrevented:true},reset);
  assert.equal(calls.length,0);
  navigateSection(event,reset);
  assert.deepEqual(calls,['prevented','reset','start']);
  assert.equal(location.href,'https://looher.art/');
});

test('legacy fragments are consumed without dropping path, query or history state',()=>{
  for(const id of ['top','main','cv','work','credits']) {
    globalThis.location=new URL('https://looher.art/?lang=en#'+id);
    globalThis.document={getElementById:key=>key===id};
    globalThis.history={state:42,replaceState:(state,unused,path)=>{assert.equal(state,42);assert.equal(path,'/?lang=en')}};
    assert.equal(consumeSection(),id);
  }
  assert.equal(sectionId('#other'),'');
});

test('domain files survive build and editor resolves root paths',async()=>{
  for(const file of ['CNAME','robots.txt','sitemap.xml']){
    assert.equal(readFileSync('docs/'+file,'utf8'),readFileSync('public/'+file,'utf8'));
  }
  assert.equal(readFileSync('public/CNAME','utf8'),'looher.art\n');
  globalThis.location=new URL('https://looher.art/admin/');
  globalThis.window=globalThis;
  const {baseURL,contentURL}=await import('../src/shared.js');
  assert.equal(baseURL.href,'https://looher.art/');
  assert.equal(contentURL.href,'https://looher.art/content/site.json');
});
