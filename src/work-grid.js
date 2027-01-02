import { observeCards } from './card-grid.js';
import { useEffect, useLayoutEffect } from 'react';

export function useWorkGrid(gridRef, mode, itemKeys, customGap) {
  useLayoutEffect(() => {
    const grid = gridRef.current;
    return observeCards(grid,mode);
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
