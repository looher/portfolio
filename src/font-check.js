import { localized } from './locale.js';

// Check the rendered strings after language fallback, never URLs, IDs or private drafts.
export function missingGlyphs(data, coverage) {
  const problems = [];
  const check = (value, field, style) => {
    for (const lang of ['zh', 'zhHans', 'en']) {
      const text = typeof value === 'string' ? value : localized(value,lang);
      if (typeof text !== 'string') throw new Error(`文字格式錯誤 · ${field} / ${lang}`);
      const missing = [...new Set([...text].filter(ch => {
        if (/\s|\p{Cf}|\p{Variation_Selector}/u.test(ch)) return false;
        return !coverage[style].includes(ch);
      }))];
      if (missing.length) problems.push({ field, lang, missing:missing.join('') });
    }
  };
  const mode = m => m === 'serif' ? 'serif' : 'sans';
  const body = mode(data.theme.body);
  const style = (id, base) => data.elements[id]?.font ? mode(data.elements[id].font) : base;
  for (const [key,value] of Object.entries(data.text)) {
    const heading = ['name','cv','work','credits'].includes(key);
    const id = key === 'name' ? 'heroName' : heading ? key+'Heading' : ({intro:'heroIntro',descriptor:'heroLabel'})[key];
    check(value,'text.'+key,style(id,heading ? mode(data.theme.heading) : body));
  }
  check(data.about?.biography,'about', 'sans');
  for (const group of ['projects','timeline','credits','tags']) {
    for (const item of data[group] || []) {
      if (item.draft) continue;
      const path = group+'.'+item.id;
      const title = group === 'tags' ? body : group === 'projects' ? mode(data.theme.heading) : 'serif';
      check(item.title,path+'.title',style(path+'.title',title));
      if (group === 'projects') check(item.title,path+'.dialog','serif');
      if (group!=='tags') for (const [index,source] of (item.sources ?? []).entries()) {
        if (source.label || source.labelZh) check({en:source.label,zh:source.labelZh},path+'.sources.'+index+'.label','sans');
      }
      for (const key of ['summary','category','place','venue','role','description','date','year','period']) {
        if (item[key]) check(item[key],path+'.'+key,group === 'projects' ? 'sans' : body);
      }
    }
  }
  return problems;
}

export function assertGlyphs(data,coverage) {
  const issues = missingGlyphs(data,coverage);
  if (issues.length) throw new Error('字庫未涵蓋 · '+issues.slice(0,4).map(i => i.field+' / '+i.lang+'「'+i.missing+'」').join('、'));
}
