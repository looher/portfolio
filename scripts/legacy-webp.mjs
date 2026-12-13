// Bound the legacy WebP payload too. Encode only from Figma masters; never recompress a WebP.
import sharp from 'sharp';
import { readFile, writeFile, rename, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const original=resolve(root,process.argv[2]||'../Figma 原圖');
const map=JSON.parse(await readFile(resolve(original,'圖片對照.json')));
const rows=[];
for (const [key,item] of Object.entries(map)) {
  if (item.size_bytes<=500000) continue;
  const path=resolve(root,'public',key);
  const src=await readFile(resolve(original,item.original));
  let selected;
  for(const [width,quality] of [[1440,88],[1280,86],[1152,84],[1080,82],[960,82]]){
    const {data,info}=await sharp(src).resize({width,withoutEnlargement:true})
      .webp({quality,effort:5,smartSubsample:true,alphaQuality:100}).toBuffer({resolveWithObject:true});
    if(data.length<=495000) {selected={data,width:info.width,quality};break}
  }
  assert.ok(selected,'Check WebP size: '+key);
  const previous=(await stat(path)).size;
  if(previous !== item.size_bytes && !(await readFile(path)).equals(selected.data)) {
    throw Error('Existing artwork changed: '+key);
  }
  await writeFile(path+'.tmp',selected.data);
  await rename(path+'.tmp',path);
  rows.push([key,item.size_bytes,selected.data.length,selected.width,selected.quality]);
}
console.log(JSON.stringify(rows,null,2));
