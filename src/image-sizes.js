import { heroSizes } from './hero-preload.js';
export const imageSizes = {
  hero:heroSizes,
  card:'(max-width: 610px) calc(100vw - 40px), (max-width: 850px) 44vw, min(46vw, 840px)',
  wide:'(max-width: 610px) calc(100vw - 40px), min(91vw, 1648px)',
  detail:'min(calc(90vw - 48px), 782px)',
};
