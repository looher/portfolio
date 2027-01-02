// Shared by the initial HTML and the interactive gallery.
export function observeCards(grid,mode) {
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
}
