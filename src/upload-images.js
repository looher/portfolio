// Browser-only encoder. Static hosting needs no image server or build after publishing.
const imageTypes = new Set(['image/jpeg','image/png','image/avif','image/webp','image/gif']);
const maxBytes = 500000;
const widths = [768,1152,1600];

export function animatedImage(type,bytes) {
  if(type === 'image/gif') return true;
  const ascii = (start,end) => String.fromCharCode(...bytes.subarray(start,end));
  if(type === 'image/webp') return ascii(12,16)==='VP8X' && Boolean(bytes[20]&2);
  if(type === 'image/avif') return ascii(4,64).includes('avis');
  if(type === 'image/png') {
    const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    for(let i=8;i+12<=bytes.length;i+=12+view.getUint32(i)){
      const tag=ascii(i+4,i+8);
      if(tag==='acTL')return true;
      if(tag==='IDAT')return false;
    }
  }
  return false;
}

function readURL(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('無法讀取圖片'));
    reader.readAsDataURL(blob);
  });
}

async function decode(file) {
  if (typeof createImageBitmap==='function') {
    try { return await createImageBitmap(file,{imageOrientation:'from-image'}); } catch { /* Older Safari */ }
  }
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();
    img.src=url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

function encode(canvas,type,quality) {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) :
    reject(new Error('圖片編碼失敗，請縮小原圖後重試')),type,quality));
}

async function variant(image,limit,thumbnail=false) {
  const budget=thumbnail ? 24000 : limit===768 ? 155000 : limit===1152 ? 275000 : maxBytes;
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if (!ctx) throw new Error('瀏覽器無法建立圖片畫布');
  let width=Math.min(image.width,limit,Math.max(1,Math.floor(4096*image.width/image.height)));
  try {
    while(width>0) {
      canvas.width=width;
      canvas.height=Math.max(1,Math.round(width*image.height/image.width));
      ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      // A small lossless PNG is preferable for glyphs, flat colours and linework.
      const png=await encode(canvas,'image/png');
      const result=async blob=>({width,height:canvas.height,src:await readURL(blob),bytes:blob.size});
      if(png.size<=(thumbnail?9000:100000))return result(png);
      let web=await encode(canvas,'image/webp',thumbnail ? .8 : .91);
      const nativeWebP=web.type==='image/webp';
      if (!nativeWebP) {
        if(png.size<=budget)return result(png);
        const pixels=ctx.getImageData(0,0,width,canvas.height).data;
        let transparent=false;
        for(let i=3;i<pixels.length;i+=4)if(pixels[i]!==255){transparent=true;break}
        if(transparent){
          if(png.size<=maxBytes && width<limit*.85)return result(png);
          width=Math.floor(width*.84);continue;
        }
        web=await encode(canvas,'image/jpeg',.91);
      }
      for(const quality of [.86,.8,.74]) {
        if(web.size<=budget)break;
        web=await encode(canvas,nativeWebP?'image/webp':'image/jpeg',quality);
      }
      if(web.size<=budget || (web.size<=maxBytes && width<limit*.85))return result(png.size<=web.size?png:web);
      width=Math.floor(width*.88);
    }
    throw new Error('無法產生網頁版本');
  } finally { canvas.width=canvas.height=0; }
}

export async function encodeArtwork(file) {
  if(!imageTypes.has(file.type))throw new Error('請選擇 JPEG、PNG、WebP、AVIF 或 GIF');
  if(file.size>50*1024*1024) throw new Error('靜態圖片上限為 50 MB');
  const header=new Uint8Array(await file.slice(0,65536).arrayBuffer());
  const animated=animatedImage(file.type,header);
  if(animated && file.size>12*1024*1024)throw new Error('動圖原樣保留，每張最多 12 MB');
  const image=await decode(file);
  try {
    if(animated)return {original:await readURL(file),bytes:file.size};
    const sources=[];
    for(const limit of widths){
      const candidate=await variant(image,limit);
      if(candidate.width>(sources.at(-1)?.width||0))sources.push(candidate);
      if(image.width<=limit)break;
    }
    const thumb=await variant(image,144,true);
    return {width:image.width,height:image.height,sources:sources.map(({width,src})=>({width,src})),
      thumbnail:thumb.src,bytes:Math.max(...sources.map(f=>f.bytes))};
  } finally {image.close?.();}
}
