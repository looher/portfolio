// Offline asset generation only. Source PNG/JPEG and full WebP fallbacks stay intact.
import sharp from 'sharp';
import { readFile,writeFile,mkdir,rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve,basename,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../',import.meta.url));
const sources = resolve(root,process.argv[2] || '../Figma 原圖');
const entries = Object.entries(JSON.parse(await readFile(resolve(sources,'圖片對照.json'))));
const folder = resolve(root,'public/media/responsive');
const notes = process.argv[3] && resolve(root,process.argv[3]);
const output = resolve(root,'src/works-manifest.json');
await mkdir(folder,{recursive:true});
const results = [];
sharp.cache(false);
sharp.concurrency(1);
const levels = [768,1152,1600];
const agenda = [...entries];
async function optimize([key,meta]) {
  const slug = basename(key,'.webp');
  const input = await readFile(resolve(sources,meta.original));
  const master = await sharp(input).metadata();
  const fallback = {size:meta.size_bytes};
  assert.deepEqual([master.width,master.height],meta.original_size);
  const poster = /^work-(20|21|22|23|24|25|26|27|28)-/.test(slug);
  const candidates = [];
  for (const [level,w] of levels.entries()) {
    const width = Math.min(w,master.width);
    if (candidates.at(-1)?.width===width) break;
    const {data,info} = await sharp(input).resize({width,withoutEnlargement:true,kernel:'lanczos3'}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const raw = {width:info.width,height:info.height,channels:info.channels};
    let opaque=true;
    for(let i=3;i<data.length;i+=4) if(data[i]<254) {opaque=false;break}
    const image = () => opaque ? sharp(data,{raw}).removeAlpha() : sharp(data,{raw});
    let q = poster ? 66 : 60;
    let bytes,ext;
    const cap = [135000,255000,495000][level];
    const encode = quality => image().avif({quality,chromaSubsampling:'4:4:4',effort:4}).toBuffer();
    const png = await image().png({compressionLevel:9,adaptiveFiltering:true}).toBuffer();
    if (png.length <= (opaque ? 42000 : 100000) && png.length <= fallback.size) {
      bytes=png;ext='png';q=null;
    } else if (opaque && png.length <= 300000) {
      const lossless = await image().webp({lossless:true,effort:5}).toBuffer();
      if(lossless.length<=46000 && lossless.length<=fallback.size) {bytes=lossless;ext='webp';q=null}
    }
    if (!bytes && !opaque) {
      ext='webp';q=poster?88:84;
      bytes=await image().webp({quality:q,alphaQuality:100,effort:5,smartSubsample:true}).toBuffer();
      if (bytes.length>Math.min(fallback.size,cap) && slug!=='work-24-02' && slug!=='work-24-03') {
        bytes=null;q=poster?66:60;
      }
    }
    if (!bytes) {
      ext='avif';bytes=await encode(q);
      while(bytes.length>cap && q>(poster ? 56 : 50)) {
        q-=5;bytes=await encode(q);
      }
    }
    const name=slug+'-'+width+'-'+createHash('sha256').update(bytes).digest('hex').slice(0,10)+'.'+ext;
    const actual = await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    assert.equal(actual.info.width,width);
    assert.equal(actual.info.height,info.height);
    let sum=0;
    for(let i=0;i<data.length;i+=4) {
      for(let j=0;j<3;j++) sum+=(actual.data[i+j]-data[i+j])**2;
      assert.ok(Math.abs(actual.data[i+3]-data[i+3])<=(opaque ? 1 : ext==="avif" ? 16 : 0),name+" alpha");
    }
    if(!q) assert.equal(sum,0);
    const psnr=sum===0 ? null : +(10*Math.log10(255**2/(sum/(width*info.height*3)))).toFixed(2);
    await writeFile(resolve(folder,name),bytes);
    candidates.push({name,width,height:info.height,size:bytes.length,ext,q,psnr,png:png.length});
  }
  const row={key,slug,old:fallback.size,original:meta.original,oldDimensions:meta.web_size,candidates};
  results.push(row);
  if(notes)await writeFile(resolve(notes,slug+'.json'),JSON.stringify(row));
  if(results.length%8===0)console.log(results.length,slug,candidates.map(x=>x.size));
}
async function worker(){while(agenda.length)await optimize(agenda.shift())}
await Promise.all([worker(),worker(),worker()]);
results.sort((a,b)=>a.slug.localeCompare(b.slug));
const manifest=Object.fromEntries(results.map(r=>[r.key,[...r.oldDimensions,r.candidates.map(c=>[c.width,c.name])]]));
await writeFile(output+'.tmp',JSON.stringify(manifest,null,2)+'\n');
await rename(output+'.tmp',output);
if(notes)await writeFile(resolve(notes,'summary.json'),JSON.stringify(results,null,2));
console.log('Generated',results.length,'works');
