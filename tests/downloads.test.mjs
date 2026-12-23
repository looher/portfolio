import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { documentDownload,documentSlots } from '../src/downloads.js';
import { preparePublishing } from '../src/prepare-content.js';
import { mergeContent } from '../src/merge-content.js';

test('PDF selection follows the display language, never text conversion',()=>{
  const slots={zh:'traditional.pdf',zhHans:'simplified.pdf',en:'english.pdf'};
  for(const lang of ['zh','zhHans','en','fr','ja']) {
    assert.equal(documentDownload(slots,lang,'cv').href,slots[lang]||slots.en);
  }
  assert.equal(documentDownload({...slots,zhHans:''},'zhHans','cv').href,slots.en);
  assert.equal(documentDownload({zh:'old.pdf'},'en','cv').href,'');
  assert.equal(documentDownload('old.pdf','zhHans','portfolio').href,'old.pdf');
  assert.deepEqual({...documentSlots('old.pdf'),en:'new.pdf'},{zh:'old.pdf',zhHans:'old.pdf',en:'new.pdf'});
});

test('six PDF uploads become content-addressed files, sharing bytes without sharing edits',async()=>{
  const data=JSON.parse(readFileSync('public/content/site.json'));
  const pdf=n=>'data:application/pdf;base64,'+Buffer.from('%PDF-1.7\n'+n).toString('base64');
  data.links.cvPdf={zh:pdf(1),zhHans:pdf(2),en:pdf(3)};
  data.links.portfolioPdf={zh:pdf(4),zhHans:pdf(4),en:pdf(5)};
  const {content,files}=await preparePublishing(data);
  assert.equal(files.size,5);
  for(const key of ['cvPdf','portfolioPdf']) for(const [lang,url] of Object.entries(content.links[key])) {
    assert.match(url,/^downloads\/uploads\/[a-f0-9]{32}\.pdf$/);
    assert.equal(files.get(url),data.links[key][lang].split(',')[1]);
  }
  const old=structuredClone(data);old.links.cvPdf=pdf(0);
  assert.equal((await preparePublishing(old)).files.size,3);
});

test('independent language changes merge without replacing the other slots',()=>{
  const base={links:{cvPdf:documentSlots('old.pdf')}};
  const local=structuredClone(base),remote=structuredClone(base);
  local.links.cvPdf.zh='tc.pdf';remote.links.cvPdf.en='en.pdf';
  const result=mergeContent(base,local,remote);
  assert.deepEqual(result.conflicts,[]);
  assert.deepEqual(result.content.links.cvPdf,{zh:'tc.pdf',zhHans:'old.pdf',en:'en.pdf'});
});
