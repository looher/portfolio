import { validRelations } from './relations.js';
export const sections = ['work', 'cv', 'credits'];
export const publicItems = (items) => items.filter((item) => !item.draft);
export function projectImages({ image, gallery }) {
  const images = Array.isArray(gallery) ? gallery : [];
  return [...new Set((images.includes(image) ? images : [image, ...images]).filter(Boolean))];
}
export function checkContent(data) {
  if (!data || data.version !== 1) throw new Error('網站內容版本不相容');
  for (const key of ['text', 'theme', 'links', 'elements']) {
    if (!data[key] || typeof data[key] !== 'object' || Array.isArray(data[key])) throw new Error(`缺少設定 ${key}`);
  }
  for (const key of ['sections', 'projects', 'timeline', 'credits', 'tags']) {
    if (key === 'tags' && data[key] == null) continue;
    if (!Array.isArray(data[key])) throw new Error(`缺少清單 ${key}`);
    if (key === 'sections') continue;
    if (data[key].some((item) => !item || typeof item.id !== 'string' || !/^[\w-]+$/.test(item.id)) ||
        new Set(data[key].map((item) => item.id)).size !== data[key].length) throw new Error(`清單識別碼有誤 ${key}`);
  }
  if (data.relations != null) {
    if (typeof data.relations !== 'object' || Array.isArray(data.relations)) throw new Error('關聯格式有誤');
    const relations = validRelations(data);
    if (Object.keys(relations).length !== Object.keys(data.relations).length) data = { ...data,relations };
  }
  const pageSections = data.sections.filter((section) => sections.includes(section));
  return pageSections.length === data.sections.length ? data : { ...data, sections:pageSections };
}
