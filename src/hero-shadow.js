// Sample the centered object-fit:cover crop. Only the outer ring contributes:
// a dark motif in the middle must not cast a dark patch beyond the frame.
function edgeSamples(img, w, h) {
  const surface=document.createElement('canvas');
  const cols=surface.width=40, rows=surface.height=Math.max(4,Math.round(cols*h/w));
  const ctx=surface.getContext('2d',{willReadFrequently:true});
  const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
  // Use the destination rectangle only. srcset density can make naturalWidth
  // differ from the decoded bitmap width used by the nine-argument drawImage.
  const dw=img.naturalWidth*scale*cols/w, dh=img.naturalHeight*scale*rows/h;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,(cols-dw)/2,(rows-dh)/2,dw,dh);
  const data=ctx.getImageData(0,0,cols,rows).data;
  const samples=[];
  for(let y=0;y<rows;y++) for(let x=0;x<cols;x++){
    if(x && x<cols-1 && y && y<rows-1)continue;
    const i=(y*cols+x)*4;
    const rgb=[data[i],data[i+1],data[i+2]];
    // Preserve the edge hue. A small, uniform darkening is enough on paper.
    const tone=rgb.map(c=>c*.90);
    samples.push({x:w*x/(cols-1),y:h*y/(rows-1),tone,alpha:data[i+3]/255});
  }
  return samples;
}

// Accumulate premultiplied colors in floating point. Rounding each faint layer
// to eight bits would turn the outer penumbra into a visible dither pattern.
function diffuse(edges,width,height,pad,scale) {
  const light=new Float32Array(width*height*4);
  for(const sample of edges){
    const cx=(sample.x+pad)*scale,cy=(sample.y+pad)*scale;
    for(const [radius,strength] of [[pad*scale,.016],[12,.075]]){
      const minX=Math.max(0,Math.floor(cx-radius)),maxX=Math.min(width,cx+radius);
      const minY=Math.max(0,Math.floor(cy-radius)),maxY=Math.min(height,cy+radius);
      for(let y=minY;y<maxY;y++)for(let x=minX;x<maxX;x++){
        const t=1-((x+.5-cx)**2+(y+.5-cy)**2)/(radius*radius);
        if(t<=0)continue;
        const weight=t**4*strength*sample.alpha, k=4*(y*width+x);
        for(let c=0;c<3;c++)light[k+c]+=weight*sample.tone[c];
        light[k+3]+=weight;
      }
    }
  }
  return light;
}

function paint(canvas, img) {
  const art=canvas.parentElement, hero=art.closest('.hero');
  const frame=img.closest('.hero-image');
  const w=frame.offsetWidth,h=frame.offsetHeight;
  if(!w || !h || !img.naturalWidth)return;
  const edges=edgeSamples(img,w,h);
  const box=art.getBoundingClientRect(), bounds=hero.getBoundingClientRect();
  const offset=frame.offsetTop, origin=box.top+offset;
  const margin=Math.min(184,w*.26);
  const scale=180/w;
  canvas.width=Math.ceil((w+2*margin)*scale);
  canvas.height=Math.ceil((h+2*margin)*scale);
  Object.assign(canvas.style,{width:(w+2*margin)+'px',height:(h+2*margin)+'px',
    left:-margin+'px',top:(offset-margin)+'px'});
  const ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(canvas.width,canvas.height);
  const light=diffuse(edges,canvas.width,canvas.height,margin,scale);
  const copy=hero.querySelector('.hero-copy');
  const copyBox=copy.getBoundingClientRect();
  const stack=copyBox.bottom<=origin;
  const range=document.createRange();
  const walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT);
  let textEnd=copyBox.left;
  while(walker.nextNode()){
    range.selectNodeContents(walker.currentNode);
    for(const rect of range.getClientRects())textEnd=Math.max(textEnd,rect.right);
  }
  for(const link of copy.querySelectorAll('a'))textEnd=Math.max(textEnd,link.getBoundingClientRect().right);
  const captions=Array.from(art.querySelectorAll('figcaption span'),s=>s.getBoundingClientRect());
  const fade=t=>{const a=Math.max(0,Math.min(1,t));return a*a*(3-2*a)};
  const top=stack ? copyBox.bottom+4 : bounds.top;
  const left=stack ? -Infinity : Math.min(box.left-8,textEnd+12);
  for(let j=0;j<canvas.height;j++)for(let i=0;i<canvas.width;i++){
    const k=(j*canvas.width+i)*4, weight=light[k+3];
    if(!weight)continue;
    const x=box.left+(i+.5)/scale-margin, y=origin+(j+.5)/scale-margin;
    let opacity=fade((y-top)/Math.min(margin,origin-top))*
      fade((bounds.bottom-y)/Math.min(margin,bounds.bottom-origin-h))*
      fade((x-left)/Math.min(margin,box.left-left));
    // Let the lower edge open out in the middle and taper broadly near the labels.
    for(const r of captions){
      const side=fade(Math.max(0,r.left-x-3,x-r.right-3)/(w*.18));
      const above=fade((r.top-y-3)/Math.min(63,w*.108));
      opacity*=side+(1-side)*above;
    }
    for(let c=0;c<3;c++)pixels.data[k+c]=light[k+c]/weight;
    pixels.data[k+3]=255*weight*opacity;
  }
  ctx.putImageData(pixels,0,0);
  canvas.hidden=false;
}

export function watchHeroShadow(canvas) {
  const art=canvas.parentElement;
  const img=art.querySelector('.hero-image img');
  let pending;
  const draw=()=>{
    cancelAnimationFrame(pending);
    pending=requestAnimationFrame(()=>{
      if(!img.complete || !img.naturalWidth){canvas.hidden=true;return}
      try{paint(canvas,img)}catch{canvas.hidden=true} // External images may disallow pixel reads.
    });
  };
  const observer=new ResizeObserver(draw);
  for(const element of [art,img,art.closest('.hero'),...art.querySelectorAll('figcaption span')])observer.observe(element);
  img.addEventListener('load',draw);
  draw();
  return ()=>{
    cancelAnimationFrame(pending);
    observer.disconnect();
    img.removeEventListener('load',draw);
  };
}
