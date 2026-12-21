// Build a small, render-blocking layer for text at the top of the page.
// The complete variable families in src/fonts.js are still available for
// every other character, including new text saved without a rebuild.
import { readFileSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { createRequire } from 'node:module';
import { create } from 'fontkit';
import subsetFont from 'subset-font';
import { aboutLabels, languages, dictionary } from '../src/interface-labels.js';
import { localized } from '../src/locale.js';

const require=createRequire(import.meta.url);

async function compactFaces(style,region,strings) {
  const source=require.resolve('@fontsource-variable/noto-'+style+'-'+region+'/index.css');
  const css=readFileSync(source,'utf8');
  const pending=new Set([...strings.join('')].map(c=>c.codePointAt(0)).filter(n=>n>=0x3000));
  const rules=[];
  for (const [,face] of css.matchAll(/@font-face\s*\{([^}]+)\}/g)) {
    const ranges=[...face.matchAll(/U\+([\da-f]+)(?:-([\da-f]+))?/gi)].map(([,a,b])=>[parseInt(a,16),parseInt(b||a,16)]);
    const points=[...pending].filter(n=>ranges.some(([a,b])=>n>=a && n<=b));
    if (!points.length) continue;
    const file=resolve(dirname(source),face.match(/url\(([^)]+)\)/)[1]);
    const font=await subsetFont(readFileSync(file),String.fromCodePoint(...points),{targetFormat:'woff2'});
    const result=create(font);
    const covered=points.filter(n=>result.hasGlyphForCodePoint(n));
    if (!covered.length) continue;
    if (!result.variationAxes.wght) throw new Error('Missing font weight axis: '+file);
    covered.forEach(n=>pending.delete(n));
    const unicode=covered.map(n=>'U+'+n.toString(16)).join(',');
    const weight=face.match(/font-weight:\s*([^;]+);/)[1];
    rules.push(`@font-face{font-family:"First ${style} ${region}";font-style:normal;font-weight:${weight};font-display:swap;unicode-range:${unicode};src:url(data:font/woff2;base64,${font.toString('base64')}) format("woff2")}`);
  }
  return rules.join('\n');
}

export async function firstFonts(data) {
  const hero=data.projects.find(p=>!p.draft && p.id===data.theme.heroProject);
  const rules=[];
  for(const [lang,region] of [['zhHans','sc'],['zh','tc']]){
    const text=Object.fromEntries(Object.entries(data.text).map(([key,v])=>[key,localized(v,lang)]));
    const labels=(data.tags??[]).map(t=>localized(t.title,lang));
    const names=[text.name,localized(data.text.name,'zh')];
    rules.push(await compactFaces('serif',region,[...names,text.work,text.cv,text.credits]));
    rules.push(await compactFaces('sans',region,[...Object.values(text),...labels,localized(hero?.title,lang),
      dictionary[lang].work,aboutLabels[lang].title,dictionary[lang].all,dictionary[lang].contact,
      ...Object.values(languages).map(v=>v.shortLabel)]));
  }
  return rules.join('\n');
}
