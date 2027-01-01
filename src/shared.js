import { workPath } from './work-paths.js';
import { checkContent } from './content.js';
export { checkContent, publicItems, projectImages, sections } from './content.js';
import { localized } from './locale.js';
export { localized };
export const kinds = ['publication', 'exhibition', 'talk', 'workshop', 'award', 'other'];
export {modes, validColor, cssNumber, siteVariables, elementProps} from './appearance.js';
export const bilingual = (en = '', zh = '') => ({ en, zh });
const pageRoot = globalThis.document?.documentElement?.dataset.root;
export const baseURL = new URL(pageRoot || (/\/admin\/(index\.html)?$/.test(location.pathname) ? '../' : './'),location.href);
export const projectURL = project=>new URL(workPath(project),baseURL).href;
export const contentURL = new URL('content/site.json', baseURL);
// The named editor iframe stays connected when following internal links.
export const frameSession=globalThis.window?.frameElement?.getAttribute('name')?.match(/^lbw-preview-([a-z0-9-]+)$/)?.[1];
export const previewMode = (Boolean(frameSession)||new URLSearchParams(location.search).get('preview') === '1') && window.parent !== window;

export const elementNames = {
  brand: '頁首姓名與標誌', nav: '導覽欄', language: '語言切換按鈕',
  hero: '首屏區塊', heroLabel: '首屏身份文字', heroName: '首屏姓名', heroChinese: '首屏中文姓名',
  heroIntro: '首屏介紹', heroActions: '首屏連結', heroMark: '首屏作品圖片',
  workSection: '作品區塊', workHeading: '作品標題', workDownload: '下載作品集按鈕', workFilter: '作品標籤篩選', workGrid: '作品排列',
  cvSection: '履歷區塊', cvHeading: '履歷標題', cvDownload: '下載履歷按鈕', cvList: '履歷清單',
  creditsSection: '成果區塊', creditsHeading: '成果標題', creditsFilter: '成果分類', creditsList: '成果清單',
  footer: '頁尾',
};

export function nameForElement(key, data) {
  if (elementNames[key]) return elementNames[key];
  const [group, id, field] = key.split('.');
  const item = data[group]?.find((entry) => entry.id === id);
  const part = { title: '標題', image: '圖片', meta: '資訊', row: '整列' };
  return item ? `${localized(item.title, 'zh') || '未命名'} · ${part[field] ?? field}` : key;
}

export const newProjectLayout = () => ({
  width: 100, align: 'center', titleAlign: 'left', titleSize: '', titleColor: '', ratio: 'auto', fit: 'cover', radius: '',
  x: 50, y: 50, zoom: 100, order: 'image-first',
});

export function safeURL(value, purpose = 'link') {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  if (purpose === 'image' && /^data:image\/(jpeg|png|webp|avif|gif);base64,[a-z0-9+/=]+$/i.test(value)) return value;
  if (purpose === 'document' && /^data:application\/pdf;base64,[a-z0-9+/=]+$/i.test(value)) return value;
  try {
    const url = new URL(value, baseURL);
    if (purpose === 'link' && url.protocol === 'mailto:') return url.href;
    if (url.protocol === 'https:' || (url.origin === location.origin && url.protocol === 'http:')) return url.href;
  } catch { return undefined; }
  return undefined;
}

export async function loadContent(signal) {
  const response = await fetch(contentURL, { cache: 'no-cache', signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return checkContent(await response.json());
}
