import React, { useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { ArrowLeft, ArrowRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useViewerZoom } from './viewer-zoom.js';
import { useViewerContrast } from './viewer-contrast.js';
import { imageSizes, workImage } from './work-images.js';

const labels = {
  zh: ['完整檢視圖片','關閉圖片檢視','放大','縮小','恢復適合螢幕大小'],
  zhHans: ['完整查看图片','关闭图片查看器','放大','缩小','恢复适合屏幕大小'],
  en: ['View full image','Close image viewer','Zoom in','Zoom out','Fit to screen'],
};

export function WorkImage({ src, sizes, variants, ...props }) {
  const [failed, setFailed] = useState(null);
  const asset = src === failed ? null : variants ?? workImage(src);
  if (!asset) return <img {...props} src={src} />;
  return <picture className="work-picture">
    <source type={asset.useAvif ? 'image/avif' : undefined} srcSet={asset.srcSet} sizes={sizes} />
    <img {...props} width={asset.width} height={asset.height} src={src} onError={()=>setFailed(src)} />
  </picture>;
}

function frameRatio(asset){
  const ratio=asset?.width/asset?.height;
  return Number.isFinite(ratio)&&ratio>0?ratio:1.5;
}

// Mounted inside the project dialog. The portal leaves the scrolling detail
// panel and its image sizes untouched, even when viewing a different slide.
export function DetailGallery({ frames, title, alt, t, lang, placeholder, motion }) {
  const [index,setIndex] = useState(0);
  const [open,setOpen] = useState(false);
  const [target,setTarget] = useState(0);
  const [fading,setFading] = useState(null);
  const origin = useRef(null);
  useLayoutEffect(()=>{
    if (!open) return;
    const meta=document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const previous=meta.content;
    meta.content='#242220';
    return ()=>{meta.content=previous;};
  },[open]);
  const [view,close,zoomIn,zoomOut,fitLabel] = labels[lang];
  const frame = frames[index];
  const many = frames.length > 1;
  const dismiss = () => setOpen(false);
  const {view:position,reset,zoom,dragging,stage,stageProps} = useViewerZoom(open,step,dismiss);
  useViewerContrast(stage,position,frame?.path);
  const {percent,x,y} = position;
  // Lock the incoming layer during the blend. Repeated taps update only the
  // destination until the current blend completes, preserving both DOM nodes.
  const incoming = fading ?? target;
  const layers = incoming === index || !frames[incoming] ? [index] : [index,incoming];
  function step(delta) {
    if (many) setTarget(i => (i + delta + frames.length) % frames.length);
  }
  function finish(next) {
    reset();
    setIndex(next);
    setFading(null);
  }
  useLayoutEffect(()=>{
    if (!open || !stage || fading!==null || incoming===index) return;
    const image=stage.querySelector('img[data-incoming]');
    if (!image) return;
    let active=true;
    async function loaded() {
      try { await image.decode(); }
      catch { if (!image.naturalWidth) return; }
      if (!active || !image.isConnected) return;
      if (!motion || matchMedia('(prefers-reduced-motion: reduce)').matches) finish(incoming);
      else setFading(incoming);
    }
    // Reversing direction can reuse the outgoing DOM image without a load event.
    if (image.complete && image.naturalWidth) loaded();
    image.addEventListener('load',loaded);
    return ()=>{ active=false;image.removeEventListener('load',loaded); };
  },[open,stage,index,incoming,fading,motion]);
  useLayoutEffect(()=>{
    if (fading === null || !stage) return;
    const image=stage.querySelector('img[data-incoming]');
    // Wait for the actual CSS animation; no fixed timer if animations are off.
    const blend=image?.getAnimations().find(a=>a.animationName==='fade-in');
    if (!blend) { finish(fading); return; }
    let active=true;
    const done=()=>{ if(active) finish(fading); };
    blend.finished.then(done,done);
    return ()=>{active=false;};
  },[fading,stage]);
  const keys = event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    switch (event.key) {
      case 'ArrowLeft': step(-1);break;
      case 'ArrowRight': step(1);break;
      case '+': case '=': zoom(1);break;
      case '-': zoom(-1);break;
      case '0': reset();break;
      default: return;
    }
    event.preventDefault();
  };
  return <>
    {frames.map(({src,variants,path},i) => <figure key={path}>
      <button type="button" className="detail-open" style={{'--ratio':frameRatio(variants??workImage(src))}} aria-haspopup="dialog" aria-label={view+' · '+alt(i)}
        onClick={e=>{ origin.current=e.currentTarget;reset();setFading(null);setTarget(i);setIndex(i);setOpen(true); }}>
        <WorkImage sizes={imageSizes.detail} decoding="async" loading={i===0?'eager':'lazy'} src={src} variants={variants} alt={alt(i)} />
      </button>
      {i===0 && placeholder && <figcaption>{t.artNote}</figcaption>}
    </figure>)}
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {frame && <Dialog.Portal>
        <Dialog.Overlay className="viewer-shade" data-motion={motion?'on':'off'} />
        <Dialog.Content className="viewer" data-lenis-prevent="" data-motion={motion?'on':'off'}
          aria-describedby={undefined} onKeyDown={keys}
          onCloseAutoFocus={e=>{e.preventDefault();origin.current?.focus({preventScroll:true})}}
          onClick={e=>{if(e.target===e.currentTarget)dismiss()}}>
          <Dialog.Title className="visually-hidden">{title} · {view}</Dialog.Title>
          <Dialog.Close asChild>
            <button className="viewer-control viewer-close" type="button" aria-label={close}><X size={22} strokeWidth={1.6} /></button>
          </Dialog.Close>
          {many && <button type="button" className="viewer-control viewer-turn viewer-prev" aria-label={t.previousImage} onClick={()=>step(-1)}>
            <ArrowLeft size={18} strokeWidth={1.65} />
          </button>}
          <div className="viewer-stage" data-single={!many || undefined} data-zoomed={percent>100 || undefined}
            data-dragging={dragging || undefined} data-switching={fading!==null || undefined} {...stageProps}>
            {layers.map(i=>{
              const next=i!==index;
              const slide=frames[i];
              return <WorkImage key={slide.path} src={slide.src} variants={slide.variants}
                data-incoming={next || undefined} aria-hidden={next || undefined} alt={next?'':alt(i)}
                sizes={!next && percent>100 ? '1600px' : many ? 'calc(100vw - 104px)' : '100vw'}
                style={{transform:next?'none':`translate3d(${x}px,${y}px,0) scale(${percent/100})`}}
                onError={next ? ()=>setTarget(index) : undefined} fetchPriority="high" draggable={false} />;
            })}
          </div>
          {many && <button type="button" className="viewer-control viewer-turn viewer-next" aria-label={t.nextImage} onClick={()=>step(1)}>
            <ArrowRight size={18} strokeWidth={1.65} />
          </button>}
          <div className="viewer-tools">
            {many && <span className="viewer-count" aria-live="polite" aria-atomic="true">{index+1} / {frames.length}</span>}
            <button type="button" className="viewer-control viewer-zoom-out" title={zoomOut}
              aria-label={zoomOut} disabled={percent<=50} onClick={()=>zoom(-1)}>
              <ZoomOut aria-hidden="true" size={22} strokeWidth={1.6} />
            </button>
            <button type="button" className="viewer-control viewer-percent" title={fitLabel}
              aria-label={fitLabel+' · '+percent+'%'} onClick={reset}>
              <span aria-live="polite" aria-atomic="true">{percent}%</span>
            </button>
            <button type="button" className="viewer-control viewer-zoom-in" title={zoomIn}
              aria-label={zoomIn} disabled={percent>=400} onClick={()=>zoom(1)}>
              <ZoomIn aria-hidden="true" size={22} strokeWidth={1.6} />
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
  </>;
}
