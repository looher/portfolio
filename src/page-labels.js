import {localized} from './locale.js';
import {dictionary} from './interface-labels.js';
export const kinds = ['publication', 'exhibition', 'talk', 'workshop', 'award', 'other'];
export const relationLabels = {
  zh:{ watch:'觀看影片', pending:'影片待補充', works:'關聯項', page:'作品頁面', sources:'延伸資料', timeline:'項目經歷', back:'返回上一件作品' },
  zhHans:{ watch:'观看影片', pending:'影片待补充', works:'关联项', page:'作品页面', sources:'延伸资料', timeline:'项目经历', back:'返回上一件作品' },
  en:{ watch:'Watch video', pending:'Video pending', works:'Related items', page:'Project page', sources:'Further reading', timeline:'Project history', back:'Previous work' },
};

export function detailTitle(item,lang){
  return (localized(item.title,lang) || dictionary[lang].empty).replace(/\s*\n\s*(·?)/g, (_, dot) => dot ? ' ·' : lang === 'en' ? ' ' : '');
}
