import { checkContent } from './shared.js';
import { equalContent, mergeContent } from './merge-content.js';

export function exportBackup(data,baseline) {
  return { format:'portfolio-draft-v2',exportedAt:new Date().toISOString(),data,baseline };
}

export function planImport(file,current) {
  const legacy = file?.format !== 'portfolio-draft-v2';
  const incoming = checkContent(legacy ? file : file.data);
  const { content,conflicts } = legacy ? {content:incoming,conflicts:[]}
    : mergeContent(checkContent(file.baseline),incoming,current);
  const changes = [];
  function compare(before,after,path) {
    if (equalContent(before,after)) return;
    if (Array.isArray(before) && Array.isArray(after) && ['projects','timeline','credits','tags'].includes(path[0]) && path.length === 1) {
      const old = new Map(before.map(item=>[item.id,item]));
      const next = new Map(after.map(item=>[item.id,item]));
      for (const id of new Set([...old.keys(),...next.keys()])) compare(old.get(id),next.get(id),[...path,id]);
      if (!equalContent([...old.keys()].filter(id=>next.has(id)),[...next.keys()].filter(id=>old.has(id)))) {
        changes.push({path:[...path,'order'],before:[...old.keys()],after:[...next.keys()]});
      }
    } else if (before && after && typeof before==='object' && typeof after==='object' && !Array.isArray(before) && !Array.isArray(after)) {
      for (const key of new Set([...Object.keys(before),...Object.keys(after)])) compare(before[key],after[key],[...path,key]);
    } else changes.push({path,before,after});
  }
  compare(current,content,[]);
  return { content:checkContent(content),legacy,conflicts,changes };
}
