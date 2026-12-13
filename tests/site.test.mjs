import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { missingGlyphs,assertGlyphs } from '../src/font-check.js';
import { localized } from '../src/locale.js';
import { mergeContent } from '../src/merge-content.js';
const read = name=>JSON.parse(readFileSync(new URL('../'+name,import.meta.url)));
const data = read('public/content/site.json');
const coverage = read('src/font-coverage.json');
globalThis.location = new URL('http://localhost/portfolio/admin/');
globalThis.window = globalThis;
const { exportBackup,planImport } = await import('../src/backup.js');
const { elementProps } = await import('../src/shared.js');
const { preparePublishing } = await import('../src/publish.js');

test('current public translations and automatic simplified copy',()=>{
  assert.equal(localized({zh:'異形齒輪與未來藝術'},'zhHans'),'异形齿轮与未来艺术');
  assertGlyphs(data,coverage);
});
test('common new CV, titles, body and 700 headings need no subsetting',()=>{
  const d=structuredClone(data);
  d.text.cv.zh='專業履歷與研究成果';
  d.timeline.unshift({id:'new',title:{zh:'博物館研究員與策展顧問',en:'Museum Researcher'},description:{zh:'未來文化遺產數位展覽與藝術實踐'}});
  assertGlyphs(d,coverage);
});
test('unsupported character gives a field and language; private draft excluded',()=>{
  const d=structuredClone(data);
  const item={id:'test',title:{zh:'𰻞'},draft:true};
  d.timeline.push(item);
  assert.deepEqual(missingGlyphs(d,coverage),[]);
  item.draft=false;
  assert.throws(()=>assertGlyphs(d,coverage),/timeline.test.title.*繁|timeline.test.title.*𰻞/);
  assert.ok(missingGlyphs(d,coverage).some(x=>x.lang==='zhHans'));
});
test('new backup preserves remote edits and surfaces same-field conflicts',()=>{
  const current=structuredClone(data), local=structuredClone(data);
  current.text.intro.zh='新內容';
  local.text.work.zh='新標題';
  const plan=planImport(exportBackup(local,data),current);
  assert.equal(plan.content.text.intro.zh,'新內容');
  assert.equal(plan.content.text.work.zh,'新標題');
  assert.equal(plan.conflicts.length,0);
  local.text.intro.zh='另外一版';
  assert.deepEqual(planImport(exportBackup(local,data),current).conflicts,[['text','intro','zh']]);
});
test('legacy backup flags changes and deletions before applying',()=>{
  const d=structuredClone(data);d.projects.pop();d.text.intro.zh='舊版';
  const plan=planImport(d,data);
  assert.ok(plan.legacy);
  assert.ok(plan.changes.some(x=>x.after===undefined));
  assert.ok(plan.changes.some(x=>x.after==='舊版'));
  assert.throws(()=>planImport({version:2},data));
});
test('new project stays at index one when a different row is edited online',()=>{
  const d=structuredClone(data),remote=structuredClone(data);
  d.projects.splice(1,0,{id:'new'});
  remote.projects[2].year='2030';
  const r=mergeContent(data,d,remote);
  assert.equal(r.content.projects[1].id,'new');
  assert.equal(r.content.projects[3].year,'2030');
  assert.deepEqual(r.conflicts,[]);
});
test('concurrent moves of the same list require review',()=>{
  const d=structuredClone(data),remote=structuredClone(data);
  d.projects.reverse();remote.projects.push(remote.projects.shift());
  assert.ok(mergeContent(data,d,remote).conflicts.some(x=>x[1]==='order'));
});
test('private entry and its style never enter the public release', async()=>{
  const d=structuredClone(data);
  d.projects.push({id:'secret',draft:true});
  d.elements['projects.secret.title']={size:99};
  const r=await preparePublishing(d);
  assert.ok(!JSON.stringify(r.content).includes('secret'));
});
test('editor emits independent size and position variables',()=>{
  const d=structuredClone(data);d.elements.heroName={size:74,tabletSize:54,mobileSize:42,tabletX:4};
  const s=elementProps('heroName',d).style;
  assert.deepEqual([s['--el-size'],s['--el-size-tablet'],s['--el-size-mobile'],s['--el-x-tablet'],s['--el-x-mobile']],['74px','54px','42px','4px',undefined]);
});

test('manual title breaks survive publishing, export and simplified fallback', async()=>{
  const draft=structuredClone(data);
  draft.projects[0].title={zh:'再戲其中，\n為再夢回',en:'Play It Again,\nFor the Next Time',zhHans:''};
  const backup=JSON.parse(JSON.stringify(exportBackup(draft,data)));
  const {content}=await preparePublishing(backup.data);
  const title=JSON.parse(JSON.stringify(content)).projects[0].title;
  assert.deepEqual(title,draft.projects[0].title);
  assert.equal(localized(title,'zhHans'),'再戏其中，\n为再梦回');
});
