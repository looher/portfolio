import manifest from './works-manifest.json' with { type:'json' };
import { baseURL, safeURL } from './shared.js';

const root = new URL('media/works/',baseURL);
export const imageSizes = {
  hero:'(max-width: 610px) calc(100vw - 40px), (max-width: 850px) 45vw, min(46vw, 840px)',
  card:'(max-width: 610px) calc(100vw - 40px), (max-width: 850px) 44vw, min(46vw, 840px)',
  wide:'(max-width: 610px) calc(100vw - 40px), min(91vw, 1648px)',
  detail:'min(calc(90vw - 48px), 782px)',
};

export function workImage(src) {
  if (!src?.startsWith(root.href)) return null;
  const path = 'media/works/'+src.slice(root.href.length).split(/[?#]/)[0];
  const item = manifest[path];
  if (!item) return null;
  const [width,height,files] = item;
  return {
    width,height,
    srcSet:files.map(([w,file])=>new URL('media/responsive/'+file,baseURL).href+' '+w+'w').join(', '),
    useAvif:files.some(([,file])=>file.endsWith('.avif')),
  };
}

// Decode the same width that will be drawn. Keep the original WebP as a fallback.
export async function preloadWork(src,sizes,upload) {
  const image = new Image();
  const variants = upload ?? workImage(src);
  if (variants) {
    image.sizes = sizes;
    image.srcset = variants.srcSet;
  }
  image.src = src;
  try { await image.decode(); }
  catch {
    if (variants) {
      image.removeAttribute('srcset');
      try { await image.decode(); } catch { /* Check the decoded dimensions below. */ }
    }
  }
  return image.complete && image.naturalWidth ? image : null;
}

// Uploaded works carry their own responsive URLs. Drafts hold data URLs in
// the same shape until the editor publishes the blobs and rewrites the paths.
export function projectFrame(item,path) {
  const fallback={path,src:safeURL(path,'image')};
  const set=item?.imageSets?.[path];
  if (!set?.sources?.length || !Array.isArray(set.sources)) return fallback;
  const sources=set.sources.map(f=>({width:f.width,src:safeURL(f.src,'image')}));
  if (!sources.every(f=>f.src && Number.isInteger(f.width) && f.width>0)) return fallback;
  return {path,src:sources.at(-1).src,thumbnail:safeURL(set.thumbnail,'image'),
    variants:{width:set.width,height:set.height,srcSet:sources.map(f=>f.src+' '+f.width+'w').join(', ')}};
}
