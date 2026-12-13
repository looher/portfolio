import { openSync } from 'fontkit';
import { readFileSync,writeFileSync,existsSync,renameSync } from 'node:fs';
import { dirname,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertGlyphs } from '../src/font-check.js';

const root = fileURLToPath(new URL('../',import.meta.url));
const read = path => readFileSync(path,'utf8');
const entry = read(resolve(root,'src/fonts.js'));
const sets = {serif:new Set(),sans:new Set()};
let count = 0;
for (const name of ['noto-sans-sc','noto-sans-tc','noto-serif-sc','noto-serif-tc','noto-serif']) {
  const id = '@fontsource-variable/'+name+'/index.css';
  if (!entry.includes("'"+id+"'")) throw new Error('Missing font import '+id);
  const css = resolve(root,'node_modules',id);
  const set = sets[name.includes('sans') ? 'sans' : 'serif'];
  const blocks = [...read(css).matchAll(/@font-face\s*\{([^}]+)\}/g)];
  if (blocks.length < (name === 'noto-serif' ? 1 : 90)) throw new Error('Incomplete faces '+name);
  for (const [,body] of blocks) {
    const path = resolve(dirname(css),body.match(/url\(([^)]+)\)/)[1]);
    const font = openSync(path);
    const axis = font.variationAxes.wght;
    if (!axis || axis.min > 400 || axis.max < 700) throw new Error('Weight range '+path);
    const chars = new Set(font.characterSet);
    for (const [,a,b] of body.matchAll(/U\+([\da-f]+)(?:-([\da-f]+))?/gi)) {
      for (let i=parseInt(a,16);i<=parseInt(b||a,16);i++) if (chars.has(i)) set.add(i);
    }
    count++;
  }
}
const coverage = Object.fromEntries(Object.entries(sets).map(([name,set])=>[name,
  [...set].sort((a,b)=>a-b).map(c=>String.fromCodePoint(c)).join('')]));
const output = resolve(root,'src/font-coverage.json');
const result = JSON.stringify(coverage)+'\n';
if (!existsSync(output) || read(output)!==result) {
  writeFileSync(output+'.tmp',result);
  renameSync(output+'.tmp',output);
}
console.log('Verified WOFF2',count,'serif',sets.serif.size,'sans',sets.sans.size);
assertGlyphs(JSON.parse(read(resolve(root,'public/content/site.json'))),coverage);
