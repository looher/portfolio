import React, { useRef, useState } from 'react';
import { Dialog } from 'radix-ui';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { imageSizes, workImage } from './work-images.js';

const labels = {
  zh: ['完整檢視圖片','關閉圖片檢視'],
  zhHans: ['完整查看图片','关闭图片查看器'],
  en: ['View full image','Close image viewer'],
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

// Mounted inside the project dialog. The portal leaves the scrolling detail
// panel and its image sizes untouched, even when viewing a different slide.
export function DetailGallery({ frames, title, alt, t, lang, placeholder, motion }) {
  const [index,setIndex] = useState(null);
  const origin = useRef(null);
  const start = useRef(null);
  const [view,close] = labels[lang];
  const frame = frames[index];
  const many = frames.length > 1;
  const step = delta => setIndex(i => (i + delta + frames.length) % frames.length);
  const keys = event => {
    if (!many || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  };
  const swipe = event => {
    const from = start.current;
    start.current = null;
    if (!from || !many || event.touches.length) return;
    const dx = event.changedTouches[0].clientX - from.x;
    const dy = event.changedTouches[0].clientY - from.y;
    if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.4) step(dx>0 ? -1 : 1);
  };
  return <>
    {frames.map(({src,variants,path},i) => <figure key={path}>
      <button type="button" className="detail-open" aria-haspopup="dialog" aria-label={view+' · '+alt(i)}
        onClick={e=>{ origin.current=e.currentTarget;setIndex(i); }}>
        <WorkImage sizes={imageSizes.detail} decoding="async" loading={i===0?'eager':'lazy'} src={src} variants={variants} alt={alt(i)} />
      </button>
      {i===0 && placeholder && <figcaption>{t.artNote}</figcaption>}
    </figure>)}
    <Dialog.Root open={Boolean(frame)} onOpenChange={open=>{if(!open)setIndex(null)}}>
      {frame && <Dialog.Portal>
        <Dialog.Overlay className="viewer-shade" />
        <Dialog.Content className="viewer" data-lenis-prevent="" data-motion={motion?'on':'off'}
          aria-describedby={undefined} onKeyDown={keys}
          onCloseAutoFocus={e=>{e.preventDefault();origin.current?.focus({preventScroll:true})}}
          onClick={e=>{if(e.target===e.currentTarget)setIndex(null)}}>
          <Dialog.Title className="visually-hidden">{title} · {view}</Dialog.Title>
          <Dialog.Close asChild>
            <button className="viewer-control viewer-close" type="button" aria-label={close}><X size={22} strokeWidth={1.6} /></button>
          </Dialog.Close>
          {many && <button type="button" className="viewer-control viewer-turn viewer-prev" aria-label={t.previousImage} onClick={()=>step(-1)}>
            <ArrowLeft size={18} strokeWidth={1.65} />
          </button>}
          <div className="viewer-stage" data-single={!many || undefined}
            onTouchStart={e=>{const p=e.touches[0];start.current=e.touches.length===1 ? {x:p.clientX,y:p.clientY} : null}}
            onTouchCancel={()=>{start.current=null}} onTouchEnd={swipe}
            onClick={e=>{if(e.target===e.currentTarget)setIndex(null)}}>
            <WorkImage key={frame.path} src={frame.src} variants={frame.variants} alt={alt(index)}
              sizes={many ? 'calc(100vw - 104px)' : '100vw'} fetchPriority="high" draggable={false} />
          </div>
          {many && <>
            <button type="button" className="viewer-control viewer-turn viewer-next" aria-label={t.nextImage} onClick={()=>step(1)}>
              <ArrowRight size={18} strokeWidth={1.65} />
            </button>
            <div className="viewer-count" aria-live="polite" aria-atomic="true">{index+1} / {frames.length}</div>
          </>}
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
  </>;
}
