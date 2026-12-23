// Old drafts have one path. Expand it only when editing a language.
export const documentLanguages = ['zhHans','zh','en'];

export function documentSlots(value) {
  return typeof value === 'string' ? { zhHans:value, zh:value, en:value } : value ?? {};
}

export function documentDownload(value, lang, kind) {
  const slots = documentSlots(value);
  const locale = documentLanguages.includes(lang) && slots[lang] ? lang : 'en';
  const names = kind === 'cv'
    ? { zhHans:'刘博文简历', zh:'劉博文簡歷', en:'Bowen Liu CV' }
    : { zhHans:'刘博文作品集', zh:'劉博文作品集', en:'Bowen Liu Portfolio' };
  return {href:slots[locale] || '', title:names[locale]+'.pdf'};
}
