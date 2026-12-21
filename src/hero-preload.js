// Shared with the live <picture> so the preload selects the very same file.
// Do not embed draft blobs, external URLs or unvalidated paths in HTML.
export const heroSizes='(max-width: 610px) calc(100vw - 40px), (max-width: 850px) 45vw, min(46vw, 840px)';

export function heroPreload(item) {
  if (!item || item.draft) return [];
  const sources=item.heroArt?.sources ?? item.imageSets?.[item.image]?.sources;
  if (!Array.isArray(sources) || !sources.length || !sources.every(f=>
    /^media\/(?:[\w-]+\/)*[\w-]+\.(?:webp|avif|png|jpe?g)$/.test(f?.src) &&
    Number.isInteger(f.width) && f.width>0)) return [];
  const set=sources.map(f=>'./'+f.src+' '+f.width+'w').join(', ');
  return ['<link rel="preload" as="image" fetchpriority="high" imagesrcset="'+set+'" imagesizes="'+heroSizes+'">'];
}
