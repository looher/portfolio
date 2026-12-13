import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createHash,randomInt} from 'node:crypto';
import sharp from 'sharp';
import manifest from '../src/works-manifest.json' with { type:'json' };
globalThis.location=new URL('http://localhost/portfolio/');
globalThis.window=globalThis;
const {workImage}=await import('../src/work-images.js');
const asset=path=>new URL('../public/'+path,import.meta.url);

test('variants resolve in a subdirectory without affecting uploads and external artwork',()=>{
  const path=Object.keys(manifest)[0];
  const result=workImage(new URL(path+'?src=figma',location).href);
  assert.ok(result.srcSet.includes('/portfolio/media/responsive/'));
  assert.equal(workImage('https://example.org/'+path),null);
  assert.equal(workImage('data:image/png;base64,AAAA'),null);
  assert.equal(workImage('http://localhost/portfolio/media/uploads/later.webp'),null);
});
test('sample responsive assets and check their fallback, geometry and hash',async()=>{
  const entries=Object.entries(manifest);
  const sample=[];
  while(entries.length && sample.length<3) sample.push(entries.splice(randomInt(entries.length),1)[0]);
  for(const [key,[width,height,variants]] of sample){
    const original=asset(key);
    assert.ok(statSync(original).size<=500000,key);
    const old=await sharp(readFileSync(original)).metadata();
    assert.ok(Math.abs(old.width/old.height/(width/height)-1)<0.004,key);
    let last=0;
    for(const [w,name] of variants){
      const file=readFileSync(asset('media/responsive/'+name));
      assert.ok(w>last && file.length<=500000,name);
      assert.ok(name.includes(createHash('sha256').update(file).digest('hex').slice(0,10)),name);
      const meta=await sharp(file).metadata();
      assert.equal(meta.width,w,name);
      assert.ok(Math.abs(meta.width/meta.height/(width/height)-1)<0.004,name);
      last=w;
    }
  }
});
