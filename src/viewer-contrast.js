import { useLayoutEffect, useRef } from 'react';

// A tiny sample of the lines of the X. Pixels outside the image, including
// transparent parts of the work, show the dark viewer backdrop.
const side=12;
const linear=Array.from({length:256},(_,n)=>{
  const v=n/255;
  return v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
});

export function closeInk(pixels,previous) {
  let light=0, count=0;
  for(let y=0;y<side;y++) for(let x=0;x<side;x++){
    if(Math.min(Math.abs(x-y), Math.abs(x+y-side+1))>1)continue;
    const i=(y*side+x)*4;
    light+=.2126*linear[pixels[i]]+.7152*linear[pixels[i+1]]+.0722*linear[pixels[i+2]];
    count++;
  }
  // A small dead band around equal contrast avoids flicker on textured edges.
  const threshold=previous==='black' ? .16 : previous==='white' ? .20 : .18;
  return light/count>threshold ? 'black' : 'white';
}

export function useViewerContrast(stage,position,framePath) {
  const schedule=useRef(null);
  useLayoutEffect(()=>{
    if(!stage)return;
    const button=stage.parentElement.querySelector('.viewer-close');
    const icon=button?.querySelector('svg');
    if(!icon)return;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=side;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    let raf=0, blocked='', lastImage='';
    const queue=()=>{ if(!raf)raf=requestAnimationFrame(update); };
    function update(){
      raf=0;
      const image=stage.querySelector('img');
      let ink='white';
      if(image?.complete && image.naturalWidth){
        const r=image.getBoundingClientRect(), b=icon.getBoundingClientRect();
        if(image.currentSrc!==lastImage){
          lastImage=image.currentSrc;
          delete button.dataset.ink;
        }
        if(r.left<b.right && r.right>b.left && r.top<b.bottom && r.bottom>b.top && b.width && b.height){
          if(!ctx || blocked===lastImage)ink='blend';
          else try {
            // Sample just the glyph footprint, not the full screen or the entire source.
            const k=side/(b.width*.7);
            ctx.fillStyle='#242220';
            ctx.fillRect(0,0,side,side);
            ctx.drawImage(image,side/2+(r.left-b.left-b.width/2)*k,
              side/2+(r.top-b.top-b.height/2)*k,r.width*k,r.height*k);
            ink=closeInk(ctx.getImageData(0,0,side,side).data,button.dataset.ink);
          } catch {
            // External images may disallow canvas readback. Do not interfere with loading.
            blocked=lastImage;
            canvas.width=side;
            ink='blend';
          }
        }
        if(image.getAnimations?.().some(animation=>animation.playState==='running'))queue();
      }
      if(button.dataset.ink!==ink)button.dataset.ink=ink;
    }
    schedule.current=queue;
    const resize=new ResizeObserver(queue);
    resize.observe(stage);
    resize.observe(stage.parentElement);
    stage.addEventListener('load',queue,true);
    stage.addEventListener('transitionrun',queue);
    queue();
    return ()=>{
      schedule.current=null;
      resize.disconnect();
      stage.removeEventListener('load',queue,true);
      stage.removeEventListener('transitionrun',queue);
      cancelAnimationFrame(raf);
    };
  },[stage]);
  useLayoutEffect(()=>{schedule.current?.();},[position,framePath]);
}
