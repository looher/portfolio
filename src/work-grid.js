import { useEffect, useLayoutEffect } from 'react';

export function useWorkGrid(gridRef, mode, itemKeys, customGap) {
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || mode !== 'adaptive' || !window.ResizeObserver) return;
    const cards = [...grid.querySelectorAll(':scope > .project')];
    if (!cards.length) return;
    const desktop = matchMedia('(min-width: 611px)');
    const heights = new Map(cards.map((card) => [card, card.getBoundingClientRect().height]));
    const placeCards = () => {
      if (!desktop.matches) return;
      const gap = Number.parseFloat(getComputedStyle(grid).rowGap) || 0;
      const nextTop = [0, 0];
      let column = 0;
      for (const card of cards) {
        const height = heights.get(card);
        if (!height) continue;
        const wide = card.classList.contains('project-wide');
        // Keep the curator's alternating pairs. An unpaired final work belongs
        // in the shorter column. The grid still ends at the lower of both edges.
        if (!wide && card===cards.at(-1) && column===0 && nextTop[1]<nextTop[0]) column=1;
        const top = wide ? Math.max(...nextTop) : nextTop[column];
        card.style.setProperty('--masonry-top', `${top}px`);
        card.style.setProperty('--masonry-column', column + 1);
        if (wide) {
          nextTop.fill(top + height + gap);
          column = 0;
        } else {
          nextTop[column] = top + height + gap;
          column = 1 - column;
        }
      }
    };
    // A font swap can resize several cards together. Batch their offsets
    // outside the observer callback so WebKit can finish measuring the section.
    let layoutFrame=0;
    const observer = new ResizeObserver((entries) => {
      entries.forEach(({ target, borderBoxSize, contentRect }) => {
        heights.set(target, borderBoxSize?.[0]?.blockSize ?? contentRect.height);
      });
      if (!layoutFrame) layoutFrame=requestAnimationFrame(()=>{
        layoutFrame=0;
        placeCards();
      });
    });
    placeCards();
    grid.dataset.masonry = 'true';
    cards.forEach((card) => observer.observe(card));
    desktop.addEventListener('change',placeCards);
    return () => {
      cancelAnimationFrame(layoutFrame);
      observer.disconnect();
      desktop.removeEventListener('change',placeCards);
      delete grid.dataset.masonry;
      cards.forEach((card) => {
        card.style.removeProperty('--masonry-top');
        card.style.removeProperty('--masonry-column');
      });
    };
  }, [gridRef,mode,itemKeys,customGap]);
}

export function useWorkLight(gridRef, enabled) {
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || !enabled || !window.ResizeObserver) return;
    const query = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
    let light;
    let requested = false;
    let disposed = false;
    let target;
    let mouseX, mouseY;

    const leave = () => {
      target = undefined;
      light?.hide();
    };
    const over = (event) => {
      if (!query.matches || event.pointerType !== 'mouse') return;
      const surface = event.target.closest('.project')?.querySelector('.project-media-clip');
      if (!surface || event.target.closest('.preview-thumbnails')) { leave();return; }
      const box = surface.getBoundingClientRect();
      if (event.clientY < box.top || event.clientY > box.bottom || event.clientX < box.left || event.clientX > box.right) {
        leave();
        return;
      }
      target = surface;
      mouseX = event.clientX;
      mouseY = event.clientY;
      if (light) { light.track(target,mouseX,mouseY);return; }
      if (requested) return;
      requested = true;
      import('./work-light.js').then(({ createWorkLight }) => {
        if (disposed || !query.matches) return;
        light = createWorkLight();
        if (target?.isConnected) light?.track(target,mouseX,mouseY);
      }).catch(() => {});
    };
    grid.addEventListener('pointermove',over,{ passive:true });
    grid.addEventListener('pointerleave',leave);
    query.addEventListener('change',leave);
    return () => {
      disposed = true;
      grid.removeEventListener('pointermove',over);
      grid.removeEventListener('pointerleave',leave);
      query.removeEventListener('change',leave);
      light?.dispose();
    };
  }, [gridRef,enabled]);
}
