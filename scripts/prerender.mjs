import {bootTemplate} from './first-view.mjs';
import { firstFonts } from './first-fonts.mjs';
import { createHash } from 'node:crypto';
import { readdirSync,mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { dirname,join } from 'node:path';
import { staticPages } from '../src/static-pages.js';
import sharp from 'sharp';
const shell=readFileSync('docs/index.html','utf8');
const content=JSON.parse(readFileSync('docs/content/site.json','utf8'));
const {width,height}=await sharp('docs/media/share.jpg').metadata();
if (width!==1200 || height!==630) throw Error('分享圖片應為 1200×630');
const assets=readdirSync('docs/assets');
const hints=assets.filter(name=>/^(dm-sans-latin-(400|600)|ibm-plex-mono-latin-500|noto-serif-latin-wght)-normal-.*\.woff2$/.test(name))
  .map(name=>'<link rel="preload" as="font" type="font/woff2" href="./assets/'+name+'" crossorigin>');
const css=await firstFonts(content);
const file='first-fonts-'+createHash('sha256').update(css).digest('hex').slice(0,12)+'.css';
writeFileSync('docs/assets/'+file,css);
hints.push('<link rel="stylesheet" href="./assets/'+file+'" media="print" fetchpriority="high" onload="this.media=\'all\'">');
const template=(await bootTemplate(shell,content)).replace('<!--end-metadata-->','<!--end-metadata-->\n    '+hints.join('\n    '));
const files=staticPages(template,content);
for(const [path,html] of files) {
  const full=join('docs',path);
  mkdirSync(dirname(full),{recursive:true});
  writeFileSync(full,html);
}
writeFileSync('public/sitemap.xml',files.get('sitemap.xml'));
const count=files.get('sitemap.xml').match(/<loc>/g).length;
console.log('Pre-rendered '+count+' pages, '+(files.size-1-count)+' redirects and sitemap.xml');
