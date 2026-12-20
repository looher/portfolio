// Browser pinch zoom and panning move a smaller visual window over the
// layout viewport. Fixed UI must use that window, including portal children.
export function trackViewport() {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  const update = () => {
    // Mobile rubber-banding and browser chrome also report transient visual
    // offsets. Translate fixed controls only while actually pinch-zoomed.
    const zoomed = view.scale > 1.001;
    root.toggleAttribute('data-magnified', Boolean(zoomed));
    const values = {
      '--visible-x': (zoomed ? Math.max(0,view.offsetLeft) : 0)+'px',
      '--visible-y': (zoomed ? Math.max(0,view.offsetTop) : 0)+'px',
      '--visible-w': view.width+'px', '--visible-h': view.height+'px',
      '--bar-scale': String(1/view.scale),
    };
    for (const [key,value] of Object.entries(values)) {
      if (root.style.getPropertyValue(key)!==value) root.style.setProperty(key,value);
    }
  };
  update();
  view.addEventListener('resize',update);
  view.addEventListener('scroll',update);
  window.addEventListener('pageshow',update);
  window.addEventListener('resize',update);
  return () => {
    view.removeEventListener('resize',update);
    view.removeEventListener('scroll',update);
    window.removeEventListener('pageshow',update);
    window.removeEventListener('resize',update);
  };
}
