import { useEffect, useRef } from 'react';

const svgNamespace = 'http://www.w3.org/2000/svg';
const foldAngle = 62 * Math.PI / 180;
const perspective = 420;
const padding = 24;
const foldedItems = '.return-links,.section-heading,.timeline-label,.timeline-row,.credit-filters,.credit-row,.project,.expand-button,.credit-list > p,.projects > p';

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(svgNamespace,name);
  for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
  return element;
}

function makeFoldMap(width, height, cover, dpr) {
  const radius = height / Math.sin(foldAngle);
  const depthAtEdge = radius * (1 - Math.cos(foldAngle));
  const offsetAtEdge = radius / perspective * (height - height / foldAngle * Math.sin(foldAngle));
  const easingLength = 12;
  const extraDepth = foldAngle * easingLength;
  const continuedDepth = (distance) => -extraDepth * Math.expm1(-distance / easingLength);
  const continuedOffset = (distance) => offsetAtEdge +
    ((depthAtEdge + extraDepth) * distance - easingLength * continuedDepth(distance)) / perspective;
  const maxDepth = depthAtEdge + continuedDepth(cover);
  const maxOffset = continuedOffset(cover);
  // Keep the 8-bit neutral rounding error below half a device pixel.
  const halfPixels = Math.min(124, Math.ceil((width/2*maxDepth/perspective+2)*dpr));
  const scale = 2 * halfPixels / dpr;
  const inlinePadding = Math.ceil(width / 2 * maxDepth / (perspective - maxDepth) + padding);
  const blockPadding = Math.ceil(maxOffset + padding);
  const mapHeight = height + cover;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = Math.ceil(mapHeight * 2);
  const context = canvas.getContext('2d');
  if (!context) return null;
  const planes = Array.from({length:3},()=>context.createImageData(canvas.width,canvas.height));

  for (let row = 0; row < canvas.height; row++) {
    const y = mapHeight * (row + .5) / canvas.height - cover;
    const angle = (1 - Math.max(0,y) / height) * foldAngle;
    const depth = y < 0 ? depthAtEdge + continuedDepth(-y) : radius * (1 - Math.cos(angle));
    // Integrate the inverse magnification from the flat edge to keep the join continuous.
    const dy = y < 0 ? continuedOffset(-y) :
      radius / perspective * (height - y - height / foldAngle * Math.sin(angle));

    for (let col = 0; col < canvas.width; col++) {
      const x = width * ((col + .5) / canvas.width - .5);
      const dx = -x * depth / perspective;
      const i = (row * canvas.width + col) * 4;
      planes[0].data[i+3] = 255 * (.5 + dx / scale);
      planes[1].data[i+3] = 255 * (.5 + dy / scale);
      planes[2].data[i+2] = 255 * Math.sin(angle);
      planes[2].data[i+3] = 255;
    }
  }

  const urls=planes.map(plane=>{ context.putImageData(plane,0,0); return canvas.toDataURL(); });
  return { width,height,cover,mapHeight,scale,inlinePadding,blockPadding,urls,dpr };
}

// A display profile can change RGB values before feDisplacementMap reads
// them. Keep both coordinates in alpha. The unused channel of each black
// map is exactly zero. Compensate its constant shift with a pixel-aligned
// offset. The blue shading channel never contributes to geometry.
function makeFoldFilter(defs,id,profile) {
  const { scale, inlinePadding, blockPadding }=profile;
  const half=scale/2;
  const filter=svgElement('filter',{
    id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB',
    x:-inlinePadding-half,y:-blockPadding-half,
  });
  const images=profile.urls.map((href,index)=>svgElement('feImage',{
    href,width:profile.width,height:profile.mapHeight,preserveAspectRatio:'none',result:'plane'+index,
  }));
  filter.append(...images);
  // Outside the strip supply neutral alpha; inside, use only the map.
  const neutral=svgElement('feColorMatrix',{in:'plane2',result:'neutral',
    values:'0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -.5 .5'});
  filter.append(neutral);
  for(const index of [0,1]) filter.append(svgElement('feComposite',{
    in:'neutral',in2:'plane'+index,operator:'arithmetic',k2:1,k3:1,result:'axis'+index,
  }));
  const light=svgElement('feColorMatrix',{in:'plane2',result:'light',
    values:'0 0 -.16 0 1  0 0 -.16 0 1  0 0 -.16 0 1  0 0 0 0 1'});
  filter.append(
    svgElement('feOffset',{in:'SourceGraphic',dx:-half,dy:-half,result:'aligned'}),
    svgElement('feOffset',{in:'axis1',dy:-half,result:'vertical'}),
    svgElement('feDisplacementMap',{in:'aligned',in2:'vertical',xChannelSelector:'B',yChannelSelector:'A',scale,result:'first'}),
    svgElement('feDisplacementMap',{in:'first',in2:'axis0',xChannelSelector:'A',yChannelSelector:'B',scale,result:'folded'}),
    light,svgElement('feComposite',{in:'folded',in2:'light',operator:'arithmetic',k1:1}));
  defs.append(filter);
  return {filter,images,neutral,light,profile};
}

function positionFilter(state,bounds,cutoff) {
  const {filter,images,neutral,light,profile}=state;
  const {inlinePadding,blockPadding,scale}=profile;
  const width=Math.ceil(bounds.width+inlinePadding*2+scale/2);
  const height=Math.ceil(bounds.height+blockPadding*2+scale/2);
  if (width!==state.width || height!==state.height) {
    for (const node of [filter,neutral,light]) {
      node.setAttribute('x',-inlinePadding-scale/2);
      node.setAttribute('y',-blockPadding-scale/2);
      node.setAttribute('width',width);
      node.setAttribute('height',height);
    }
    state.width=width;
    state.height=height;
  }
  for (const image of images) {
    if (bounds.left!==state.left) image.setAttribute('x',-bounds.left);
    image.setAttribute('y',cutoff-bounds.top);
  }
  state.left=bounds.left;
}

function mountSectionFold(scrollFrame) {
  const site = document.querySelector('.site');
  const header = site?.querySelector('.topbar');
  if (!header || !site.querySelector('main > .section')) return;
  const sections = [...site.querySelectorAll('main > .section')];
  const svg = svgElement('svg',{ width:0,height:0,'aria-hidden':true,style:'position:absolute;pointer-events:none' });
  const defs = svgElement('defs');
  svg.append(defs);
  document.body.append(svg);
  const active = new Map();
  let profile;
  let nextId = 0;
  let frame = 0;

  let lastScroll;
  const render = () => {
    frame = 0;
    lastScroll = window.scrollY;
    const visible = new Map();
    const bar = header.getBoundingClientRect();
    const { bottom:crease,top:cutoff,height:cover } = bar;
    const section = sections.find((item) => {
      const bounds = item.getBoundingClientRect();
      return bounds.top <= crease + .5 && bounds.bottom > crease;
    });
    const lip = section?.querySelector('.section-divider');
    if (lip) {
      const height = -parseFloat(getComputedStyle(lip,'::after').bottom);
      const width = document.documentElement.clientWidth;
      if (height > 0 && width > 0) {
        const dpr=window.devicePixelRatio || 1;
        if (profile?.height !== height || profile?.width !== width || profile?.cover !== cover || profile?.dpr !== dpr) {
          profile=makeFoldMap(width,height,cover,dpr);
        }
        if (profile) for (const item of section.querySelectorAll(foldedItems)) {
          const bounds = item.getBoundingClientRect();
          if (bounds.height && bounds.top < crease + height && bounds.bottom > cutoff - padding) visible.set(item,bounds);
        }
      }
    }

    for (const [item,state] of active) {
      if (visible.has(item)) continue;
      item.style.removeProperty('--section-fold-filter');
      item.style.removeProperty('--section-fold-clip');
      state.filter.remove();
      observer?.unobserve(item);
      active.delete(item);
    }
    for (const [item,bounds] of visible) {
      let state = active.get(item);
      if (state?.profile!==profile) {
        state?.filter.remove();
        state=makeFoldFilter(defs,'portfolio-fold-' + ++nextId,profile);
        active.set(item,state);
        // In a two-column grid a card can grow without resizing the section.
        // Keep the SVG filter bounds in sync even while scrolling is idle.
        observer?.observe(item);
        item.style.setProperty('--section-fold-filter',`url(#${state.filter.id})`);
      }
      positionFilter(state,bounds,cutoff);
      item.style.setProperty('--section-fold-clip',`inset(${Math.max(-profile.blockPadding,cutoff - bounds.top)}px -${profile.inlinePadding}px -${profile.blockPadding}px)`);
    }
    site.toggleAttribute('data-section-fold',visible.size > 0);
  };

  // Lenis has already moved the page inside its animation frame. Apply the
  // crease there, before paint. A second rAF would sample the previous position.
  const syncScroll = () => {
    if (lastScroll===window.scrollY) return;
    cancelAnimationFrame(frame);
    render();
  };
  scrollFrame.current = syncScroll;
  const update = () => { if (!frame) frame = requestAnimationFrame(render); };
  // Keyboard, scrollbar, history restoration and native scrolling still work
  // without Lenis. Ignore the browser's echo of an already rendered position.
  const onNativeScroll = () => { if (lastScroll!==window.scrollY) update(); };
  const observer = window.ResizeObserver ? new ResizeObserver(update) : null;
  [header,...sections].forEach((element) => observer?.observe(element));
  window.addEventListener('scroll',onNativeScroll,{ passive:true });
  window.addEventListener('resize',update);
  window.visualViewport?.addEventListener('resize',update);
  window.visualViewport?.addEventListener('scroll',update);
  update();
  return () => {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    window.removeEventListener('scroll',onNativeScroll);
    scrollFrame.current = null;
    window.removeEventListener('resize',update);
    window.visualViewport?.removeEventListener('resize',update);
    window.visualViewport?.removeEventListener('scroll',update);
    for (const item of active.keys()) {
      item.style.removeProperty('--section-fold-filter');
      item.style.removeProperty('--section-fold-clip');
    }
    site.removeAttribute('data-section-fold');
    svg.remove();
  };
}

// Same upper median and 11.1 ms threshold as a57ccd2. Measure browser
// cadence, not hardware specifications. Never cap the page's frame rate.
export function highRefresh(gaps) {
  return [...gaps].sort((a,b)=>a-b)[gaps.length >> 1] < 11.1;
}

export function allowDesktopFold({enabled,mobile,finePointer,reducedMotion,userAgent=''}) {
  // Safari's displacement filters stall on macOS. Use the flat desktop
  // path without changing pointer, hover or native touch detection.
  if (/Macintosh/.test(userAgent) && /Version\/[\d.]+ Safari\//.test(userAgent)) return false;
  return enabled && !mobile && finePointer && !reducedMotion;
}

export function useSectionFold(enabled) {
  const scrollFrame=useRef(null);
  useEffect(() => {
    const site=document.querySelector('.site');
    const mobile=/Android|iPad|iPhone|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
    const pointer=matchMedia('(hover: hover) and (pointer: fine)');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    site?.toggleAttribute('data-mobile-device',mobile);
    let dispose;
    let frame, timer, fast;
    const eligible=()=>allowDesktopFold({enabled,mobile,userAgent:navigator.userAgent,finePointer:pointer.matches,reducedMotion:reduced.matches});
    const apply=()=>{
      // Do not briefly mount a full filter before the initial probe finishes.
      const active=eligible() && fast===false;
      site?.toggleAttribute('data-mobile-scroll',!active);
      if(active) dispose ??= mountSectionFold(scrollFrame);
      else { dispose?.(); dispose=undefined; }
    };
    const cancel=()=>{
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
    const probe=()=>{
      cancel();
      if (!eligible() || document.hidden) return;
      const gaps=[];
      let last;
      const sample=time=>{
        if (last!==undefined) gaps.push(time-last);
        last=time;
        if (gaps.length<16) {
          frame=requestAnimationFrame(sample);
          return;
        }
        fast=highRefresh(gaps);
        apply();
      };
      frame=requestAnimationFrame(sample);
    };
    const updateMode=()=>{
      apply();
      probe();
    };
    // Discard background intervals and wait for a window move to settle.
    const recheck=()=>{
      cancel();
      if (!document.hidden && eligible()) timer=setTimeout(probe,250);
    };
    updateMode();
    window.addEventListener('resize',recheck);
    window.addEventListener('focus',recheck);
    document.addEventListener('visibilitychange',recheck);
    pointer.addEventListener('change',updateMode);
    reduced.addEventListener('change',updateMode);
    return ()=>{
      cancel();
      window.removeEventListener('resize',recheck);
      window.removeEventListener('focus',recheck);
      document.removeEventListener('visibilitychange',recheck);
      pointer.removeEventListener('change',updateMode);
      reduced.removeEventListener('change',updateMode);
      dispose?.();
      site?.removeAttribute('data-mobile-device');
      site?.removeAttribute('data-mobile-scroll');
    };
  },[enabled]);
  return scrollFrame;
}
