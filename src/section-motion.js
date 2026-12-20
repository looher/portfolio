import { useEffect, useLayoutEffect } from 'react';
import Lenis from 'lenis';
import { navigateSection } from './section-navigation.js';
import 'lenis/dist/lenis.css';

const brakeRadius = 100;
const brakeStrength = .25;
const scrollLerp = .18;
const dialogSelector = '[data-slot="dialog-content"]';

function brakeDistance(offset) {
  const t = Math.max(-1,Math.min(1,offset / brakeRadius));
  return brakeRadius / 2 * (t + 1 + Math.sin(Math.PI * t) / Math.PI);
}

export function useSectionMotion(enabled,scrollFrame) {
  useLayoutEffect(() => {
    const site = document.querySelector('.site');
    const header = site?.querySelector('.topbar');
    if (!header) return;
    const alignAnchors = () => {
      site.style.setProperty('--section-anchor-offset',`${header.offsetHeight}px`);
    };
    alignAnchors();
    const observer = window.ResizeObserver ? new ResizeObserver(alignAnchors) : null;
    observer?.observe(header);
    window.addEventListener('resize',alignAnchors);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize',alignAnchors);
      site.style.removeProperty('--section-anchor-offset');
    };
  }, []);

  useEffect(() => {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    const header = document.querySelector('.topbar');
    const sections = [...document.querySelectorAll('main > .section')];
    let lenis;

    const onAnchor = event => navigateSection(event,()=>lenis?.reset());

    const slowAtDivider = (input) => {
      const { event,deltaX,deltaY } = input;
      if (!lenis || !header || event.type !== 'wheel' || !event.cancelable || event.defaultPrevented || event.ctrlKey || event.shiftKey ||
          !deltaY || Math.abs(deltaX) > Math.abs(deltaY) || event.target.closest?.(dialogSelector)) return;
      const start = lenis.targetScroll;
      const end = start + deltaY;
      const headerBottom = header.getBoundingClientRect().bottom;
      let resistance = 0;
      for (const section of sections) {
        const bounds = section.getBoundingClientRect();
        if (!bounds.height) continue;
        const divider = scrollY + bounds.top - headerBottom;
        resistance += brakeDistance(end - divider) - brakeDistance(start - divider);
      }
      input.deltaY -= brakeStrength * resistance;
    };

    const updateMotion = () => {
      lenis?.destroy();
      lenis = undefined;
      if (enabled && !reducedMotion.matches && finePointer.matches) {
        lenis = new Lenis({ autoRaf:true, lerp:scrollLerp, virtualScroll:slowAtDivider,
          prevent:(node) => node.matches(dialogSelector) });
        lenis.on('scroll',instance=>{
          if (instance.isScrolling==='smooth') scrollFrame.current?.();
        });
      }
    };

    updateMotion();
    reducedMotion.addEventListener('change',updateMotion);
    finePointer.addEventListener('change',updateMotion);
    window.addEventListener('click',onAnchor);
    return () => {
      reducedMotion.removeEventListener('change',updateMotion);
      finePointer.removeEventListener('change',updateMotion);
      window.removeEventListener('click',onAnchor);
      lenis?.destroy();
    };
  }, [enabled,scrollFrame]);
}
