import { useLayoutEffect, useRef } from 'react';
import { consumeSection } from './section-navigation.js';

// A section address survives the async content fetch. For translation, remember
// the actual visible record, since the sections above it may change height.
const edge = () => document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
function currentRecord() {
  const top = edge();
  for (const section of document.querySelectorAll('main > .section')) {
    const bounds = section.getBoundingClientRect();
    if (bounds.top >= top - 5 && bounds.top <= top + 5) return { node:section, offset:0 };
    if (bounds.bottom <= top || bounds.top >= innerHeight) continue;
    if (bounds.top > top) return null;
    const records = section.querySelectorAll('.section-heading,.credit-filters,.timeline-row,.project,.credit-row');
    const node = [...records].find(item => item.getBoundingClientRect().bottom > top + 10);
    if (node) return { node, offset:node.getBoundingClientRect().top - top };
  }
}

export function useReadingPosition(lang, preview) {
  const first = useRef(true);
  const pending = useRef(null);
  useLayoutEffect(() => {
    if (preview) return;
    const id = first.current ? consumeSection() : '';
    const target = first.current && ['cv','work','credits','main'].includes(id)
      ? { node:document.getElementById(id),offset:0 } : pending.current;
    pending.current = null;
    first.current = false;
    if (!target?.node) return;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    for (const event of ['keydown','wheel','touchstart','pointerdown','hashchange']) {
      window.addEventListener(event,cancel,{ signal:controller.signal,passive:true });
    }
    const align = () => {
      if (!controller.signal.aborted && target.node.isConnected) {
        const delta = target.node.getBoundingClientRect().top - edge() - target.offset;
        if (Math.abs(delta) > 0.6) window.scrollBy({ top:delta,behavior:'instant' });
      }
    };
    const frame = requestAnimationFrame(async () => {
      align();
      await document.fonts.ready;
      requestAnimationFrame(() => { align(); cancel(); });
    });
    return () => { cancelAnimationFrame(frame);cancel(); };
  },[lang,preview]);
  return () => { if (!preview) pending.current = currentRecord(); };
}
