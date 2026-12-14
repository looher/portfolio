import { useEffect } from 'react';

const svgNamespace = 'http://www.w3.org/2000/svg';
const foldAngle = 62 * Math.PI / 180;
const perspective = 420;
const padding = 24;
const foldedItems = '.section-heading,.timeline-label,.timeline-row,.credit-filters,.credit-row,.project,.expand-button,.credit-list > p,.projects > p';

function svgElement(name, attributes = {}) {
  const element = document.createElementNS(svgNamespace,name);
  for (const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
  return element;
}

function makeFoldMap(width, height, cover) {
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
  const scale = Math.ceil(2 * Math.max(width / 2 * maxDepth / perspective,maxOffset) + 4);
  const inlinePadding = Math.ceil(width / 2 * maxDepth / (perspective - maxDepth) + padding);
  const blockPadding = Math.ceil(maxOffset + padding);
  const mapHeight = height + cover;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = Math.ceil(mapHeight * 2);
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(canvas.width,canvas.height);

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
      image.data[i] = 255 * (.5 + dx / scale);
      image.data[i + 1] = 255 * (.5 + dy / scale);
      image.data[i + 2] = 255 * Math.sin(angle);
      image.data[i + 3] = 255;
    }
  }

  context.putImageData(image,0,0);
  return { width,height,cover,mapHeight,scale,inlinePadding,blockPadding,url:canvas.toDataURL() };
}

function makeFoldFilter(defs, id) {
  const filter = svgElement('filter',{
    id,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB',x:-padding,y:-padding,
  });
  const image = svgElement('feImage',{ preserveAspectRatio:'none',result:'curve' });
  const map = svgElement('feMerge',{ result:'map' });
  map.append(svgElement('feMergeNode',{ in:'flat' }),svgElement('feMergeNode',{ in:'curve' }));
  const warp = svgElement('feDisplacementMap',{
    in:'SourceGraphic',in2:'map',xChannelSelector:'R',yChannelSelector:'G',result:'folded',
  });
  filter.append(svgElement('feFlood',{ 'flood-color':'#808000',result:'flat' }),image,map,warp,
    svgElement('feColorMatrix',{ in:'map',values:'0 0 -.16 0 1  0 0 -.16 0 1  0 0 -.16 0 1  0 0 0 0 1',result:'light' }),
    svgElement('feComposite',{ in:'folded',in2:'light',operator:'arithmetic',k1:1 }));
  defs.append(filter);
  return { filter,image,warp,map:null };
}

function mountSectionFold() {
  const site = document.querySelector('.site');
  const header = site?.querySelector('.topbar');
  if (!header) return;
  const sections = [...site.querySelectorAll('main > .section')];
  const svg = svgElement('svg',{ width:0,height:0,'aria-hidden':true,style:'position:absolute;pointer-events:none' });
  const defs = svgElement('defs');
  svg.append(defs);
  document.body.append(svg);
  const active = new Map();
  let profile;
  let nextId = 0;
  let frame = 0;

  const render = () => {
    frame = 0;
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
        if (profile?.height !== height || profile?.width !== width || profile?.cover !== cover) profile = makeFoldMap(width,height,cover);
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
      active.delete(item);
    }
    for (const [item,bounds] of visible) {
      let state = active.get(item);
      if (!state) {
        state = makeFoldFilter(defs,'portfolio-fold-' + ++nextId);
        active.set(item,state);
      }
      if (state.map !== profile) {
        state.image.setAttribute('href',profile.url);
        state.image.setAttribute('width',profile.width);
        state.image.setAttribute('height',profile.mapHeight);
        state.warp.setAttribute('scale',profile.scale);
        state.filter.setAttribute('x',-profile.inlinePadding);
        state.filter.setAttribute('y',-profile.blockPadding);
        state.map = profile;
      }
      state.filter.setAttribute('width',Math.ceil(bounds.width + profile.inlinePadding * 2));
      state.filter.setAttribute('height',Math.ceil(bounds.height + profile.blockPadding * 2));
      state.image.setAttribute('x',-bounds.left);
      state.image.setAttribute('y',cutoff - bounds.top);
      item.style.setProperty('--section-fold-clip',`inset(${Math.max(-profile.blockPadding,cutoff - bounds.top)}px -${profile.inlinePadding}px -${profile.blockPadding}px)`);
      item.style.setProperty('--section-fold-filter',`url(#${state.filter.id})`);
    }
    site.toggleAttribute('data-section-fold',visible.size > 0);
  };

  const update = () => { if (!frame) frame = requestAnimationFrame(render); };
  const observer = window.ResizeObserver ? new ResizeObserver(update) : null;
  [header,...sections].forEach((element) => observer?.observe(element));
  window.addEventListener('scroll',update,{ passive:true });
  window.addEventListener('resize',update);
  update();
  return () => {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    window.removeEventListener('scroll',update);
    window.removeEventListener('resize',update);
    for (const item of active.keys()) {
      item.style.removeProperty('--section-fold-filter');
      item.style.removeProperty('--section-fold-clip');
    }
    site.removeAttribute('data-section-fold');
    svg.remove();
  };
}

// 卷曲是滚动联动效果，必然在主线程逐帧重绘；只要一帧预算被撑破，
// Chromium 就进入高延迟模式，主线程比合成器慢一帧，折痕处就会撕裂。
// 帧预算 = 1000 / 刷新率：60Hz 16.7ms、90Hz 11.1ms、120Hz 8.3ms、144Hz 6.9ms。
// 实测折痕每帧主线程 ≈ 1ms（1x），Retina 2x 下位移滤镜的栅格量再翻 4 倍，
// 因此 90Hz 以上不再启用：卷曲停用，分割线退回手机版的非吸附样式。
const highRefreshThreshold = 11.1;

function detectRefreshRate() {
  return new Promise((resolve) => {
    const gaps = [];
    let last = performance.now();
    const probe = (time) => {
      gaps.push(time - last);
      last = time;
      if (gaps.length < 16) { requestAnimationFrame(probe); return; }
      const sorted = [...gaps].sort((a,b) => a - b);
      resolve(sorted[sorted.length >> 1]);
    };
    requestAnimationFrame((time) => { last = time; requestAnimationFrame(probe); });
  });
}

export function useSectionFold(enabled) {
  useEffect(() => {
    const site = document.querySelector('.site');
    const mobile = /Android|iPad|iPhone|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const staticScroll = () => site?.setAttribute('data-mobile-scroll','');
    if (mobile) {
      site?.setAttribute('data-mobile-device','');
      staticScroll();
      return () => {
        site?.removeAttribute('data-mobile-device');
        site?.removeAttribute('data-mobile-scroll');
      };
    }
    if (!enabled) return;

    const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let dispose;
    let cancelled = false;
    let highRefresh = false;

    const updateMode = () => {
      if (cancelled) return;
      if (finePointer.matches && !reducedMotion.matches && !highRefresh) {
        dispose ??= mountSectionFold();
      } else {
        dispose?.();
        dispose = undefined;
      }
    };
    const applyStatic = () => { if (highRefresh) staticScroll(); };

    const probe = () => detectRefreshRate().then((gap) => {
      if (cancelled) return;
      highRefresh = gap < highRefreshThreshold;
      updateMode();
      applyStatic();
    });

    updateMode();
    probe();
    finePointer.addEventListener('change',updateMode);
    reducedMotion.addEventListener('change',updateMode);
    return () => {
      cancelled = true;
      finePointer.removeEventListener('change',updateMode);
      reducedMotion.removeEventListener('change',updateMode);
      dispose?.();
      site?.removeAttribute('data-mobile-scroll');
    };
  }, [enabled]);
}
