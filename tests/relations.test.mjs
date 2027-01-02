import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pair, related, validRelations, retainPrivateRelations } from '../src/relations.js';
import { mergeContent } from '../src/merge-content.js';
import { allowDesktopFold, highRefresh } from '../src/section-fold.js';

globalThis.location = new URL('http://localhost/admin/');
globalThis.window = globalThis;
const { preparePublishing } = await import('../src/publish.js');
const { checkContent } = await import('../src/shared.js');
const source = JSON.parse(readFileSync(new URL('../public/content/site.json',import.meta.url)));
const mock = () => ({
  ...structuredClone(source),
  projects:[{id:'a'},{id:'b'}],credits:[{id:'a'}],timeline:[{id:'a'}],
  relations:{'credits.a|projects.a':true,'projects.a|projects.b':true,'projects.b|timeline.a':true},
});

test('public portfolio has only live links and no duplicate project IDs',()=>{
  checkContent(source);
  assert.deepEqual(validRelations(source),source.relations ?? {});
});
test('one shared link resolves from both ends and skips private records',()=>{
  const data=mock();
  assert.equal(pair('projects.a','credits.a'),pair('credits.a','projects.a'));
  assert.deepEqual(related(data,'credits.a','projects'),[data.projects[0]]);
  assert.deepEqual(related(data,'projects.a','credits'),data.credits);
  assert.deepEqual(related(data,'projects.a','projects'),[data.projects[1]]);
  data.projects[1].draft=true;
  assert.deepEqual(related(data,'projects.a','projects'),[]);
});
test('older files, deletion, broken keys and self links',()=>{
  const data=mock();
  data.projects.pop();
  data.relations['projects.a|projects.a']=true;
  data.relations['credits.a|timeline.a']=true;
  data.relations['credits.a|projects.a|projects.b']=true;
  assert.deepEqual(checkContent(data).relations,{'credits.a|projects.a':true});
  delete data.relations;
  assert.deepEqual(related(checkContent(data),'projects.a','credits'),[]);
  assert.deepEqual(validRelations(data),{});
});
test('independent link changes merge on a shared artwork',()=>{
  const base=mock(),a=mock(),b=mock();
  delete a.relations['projects.a|projects.b'];
  b.relations['projects.a|timeline.a']=true;
  const merged=mergeContent(base,a,b);
  assert.deepEqual(merged.conflicts,[]);
  assert.deepEqual(merged.content.relations,{'credits.a|projects.a':true,'projects.b|timeline.a':true,'projects.a|timeline.a':true});
});
test('publishing removes private relations and the editor restores only valid ones',async()=>{
  const draft=mock();
  draft.projects[1].draft=true;
  const {content}=await preparePublishing(draft);
  assert.deepEqual(content.relations,{'credits.a|projects.a':true});
  content.projects.push(draft.projects[1]);
  content.timeline=[];
  retainPrivateRelations(content,draft);
  assert.deepEqual(content.relations,{'credits.a|projects.a':true,'projects.a|projects.b':true});
});
test('desktop folding respects device, input and motion settings',()=>{
  const desktop={enabled:true,mobile:false,finePointer:true,reducedMotion:false};
  assert.equal(allowDesktopFold(desktop),true);
  for(const key of Object.keys(desktop)){
    assert.equal(allowDesktopFold({...desktop,[key]:!desktop[key]}),false,key);
  }
});

test('fold cutoff follows the original 16-frame upper median',()=>{
  for(const hz of [60,75,90,100,120,144,165,240]){
    const gaps=Array(16).fill(1000/hz);
    gaps[0]=40;
    gaps[1]=5;
    assert.equal(highRefresh(gaps),hz>90,String(hz));
  }
  assert.equal(highRefresh(Array(16).fill(11.1)),false);
  assert.equal(highRefresh([...Array(8).fill(8),...Array(8).fill(16)]),false);
});

test('Mac Safari stays flat without excluding other Mac browsers',()=>{
  const desktop={enabled:true,mobile:false,finePointer:true,reducedMotion:false};
  const mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ';
  const allowed=ua=>allowDesktopFold({...desktop,userAgent:mac+ua});
  assert.equal(allowed('AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3.1 Safari/605.1.15'),false);
  assert.equal(allowed('AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'),true);
  assert.equal(allowed('Gecko/20100101 Firefox/146.0'),true);
});
