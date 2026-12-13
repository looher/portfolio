import { localized } from './locale.js';
export { localized };
export const sections = ['work', 'cv', 'credits'];
export const kinds = ['publication', 'exhibition', 'talk', 'workshop', 'award', 'other'];
export const modes = { serif: 'var(--serif)', sans: 'var(--sans)', mono: 'var(--mono)' };
export const bilingual = (en = '', zh = '') => ({ en, zh });
export const publicItems = (items) => items.filter((item) => !item.draft);
export function projectImages({ image, gallery }) {
  const images = Array.isArray(gallery) ? gallery : [];
  return [...new Set((images.includes(image) ? images : [image, ...images]).filter(Boolean))];
}
export const baseURL = new URL(location.pathname.endsWith('/admin/') || location.pathname.endsWith('/admin/index.html') ? '../' : './', location.href);
export const contentURL = new URL('content/site.json', baseURL);
export const previewMode = new URLSearchParams(location.search).get('preview') === '1' && window.parent !== window;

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

export function validColor(value) {
  return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value) ? value : undefined;
}

export function cssNumber(value, min, max) {
  if (value === '' || value == null || !Number.isFinite(Number(value))) return undefined;
  return Math.min(max, Math.max(min, Number(value)));
}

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
  const pageSections = data.sections.filter((section) => sections.includes(section));
  return pageSections.length === data.sections.length ? data : { ...data, sections:pageSections };
}

export async function loadContent() {
  const response = await fetch(contentURL, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return checkContent(await response.json());
}

export function siteVariables(theme) {
  const entries = ['paper', 'ink', 'muted', 'line', 'accent', 'panel'].map((name) => [`--${name}`, validColor(theme[name])]);
  const width = cssNumber(theme.maxWidth, 860, 1960);
  return {
    ...Object.fromEntries(entries),
    '--heading': theme.heading === 'serif' ? 'var(--han-serif)' : modes[theme.heading], '--body': modes[theme.body],
    '--work-heading': theme.heading === 'serif' ? 'var(--work-serif)' : modes[theme.heading],
    '--max-width': width && `${width}px`,
    '--image-radius': `${cssNumber(theme.imageRadius,0,40) ?? 8}px`,
  };
}

export function elementProps(key, data) {
  const item = data.elements?.[key] ?? {};
  const measure = (name, unit, min, max) => {
    const n = cssNumber(item[name], min, max);
    return n === undefined ? undefined : `${n}${unit}`;
  };
  return {
    'data-edit-key': key,
    'data-hidden-element': item.hidden ? 'true' : undefined,
    style: {
      '--el-font': modes[item.font], '--el-size': measure('size', 'px', 8, 170),
      '--el-size-tablet': measure('tabletSize', 'px', 8, 130),
      '--el-x-tablet': measure('tabletX', 'px', -120, 120), '--el-y-tablet': measure('tabletY', 'px', -120, 120),
      '--el-size-mobile': measure('mobileSize', 'px', 8, 110),
      '--el-color': validColor(item.color), '--el-bg': validColor(item.background),
      '--el-x': measure('x', 'px', -220, 220), '--el-y': measure('y', 'px', -140, 140),
      '--el-x-mobile': measure('mobileX', 'px', -80, 80), '--el-y-mobile': measure('mobileY', 'px', -80, 80),
      '--el-width': measure('width', '%', 15, 100), '--el-gap': measure('gap', 'px', 0, 140),
      '--el-align': ['left', 'center', 'right'].includes(item.align) ? item.align : undefined,
    },
  };
}
