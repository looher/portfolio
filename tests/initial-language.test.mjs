import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script=readFileSync('index.html','utf8').match(/<script>([\s\S]+?)<\/script>/)[1];
function initial(language,saved) {
  const documentElement={dataset:{}};
  runInNewContext(script,{
    document:{documentElement},
    navigator:{language,languages:[language,'zh-TW']},
    localStorage:{getItem(key){
      if(saved instanceof Error) throw saved;
      return key==='lbw.lang' ? saved : null;
    }}
  });
  return [documentElement.dataset.locale,documentElement.lang];
}
test('first visit follows the primary language and explicit Chinese script',()=>{
  for (const lang of ['zh','zh-CN','zh-SG','zh-Hans-HK','cmn-Hans','zh_CN'])
    assert.deepEqual(initial(lang),['zhHans','zh-Hans'],lang);
  for (const lang of ['zh-HK','zh-MO','zh-TW','zh-Hant-CN','yue-HK'])
    assert.deepEqual(initial(lang),['zh','zh-Hant'],lang);
  for (const lang of ['fr-FR','ja-JP','en-GB',''])
    assert.deepEqual(initial(lang),['en','en'],lang);
});
test('only a supported manual choice overrides the browser preference',()=>{
  assert.deepEqual(initial('en','zh'),['zh','zh-Hant']);
  assert.deepEqual(initial('zh-CN','en'),['en','en']);
  assert.deepEqual(initial('zh-HK','zhHans'),['zhHans','zh-Hans']);
  assert.deepEqual(initial('zh-HK','constructor'),['zh','zh-Hant']);
  assert.deepEqual(initial('zh-CN',new Error('storage blocked')),['zhHans','zh-Hans']);
});
