import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { dirname,join } from 'node:path';
import { staticPages } from '../src/static-pages.js';
import sharp from 'sharp';
const template=readFileSync('docs/index.html','utf8');
const content=JSON.parse(readFileSync('docs/content/site.json','utf8'));
const {width,height}=await sharp('docs/media/share.jpg').metadata();
if (width!==1200 || height!==630) throw Error('分享圖片應為 1200×630');
const files=staticPages(template,content);
for(const [path,html] of files) {
  const full=join('docs',path);
  mkdirSync(dirname(full),{recursive:true});
  writeFileSync(full,html);
}
writeFileSync('public/sitemap.xml',files.get('sitemap.xml'));
console.log('Pre-rendered '+(files.size-1)+' pages and sitemap.xml');
