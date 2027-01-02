import {relationLabels,detailTitle} from './page-labels.js';
import { startContent } from './start-content.js';
import { documentDownload } from './downloads.js';
import { aboutLabels, languages, dictionary } from './interface-labels.js';
import {localRevision,followLocalChanges} from './local-review.js';
import { trackViewport } from './visual-viewport.js';
import { related } from './relations.js';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Copy, Triangle } from 'lucide-react';
import { Button, DetailDialog, Dialog, DialogTrigger, ToggleGroup, ToggleGroupItem } from './components/ui.jsx';
import { frameSession, baseURL, projectURL, cssNumber, elementProps, kinds, loadContent, localized, newProjectLayout, previewMode, projectImages, publicItems, safeURL, sections, siteVariables, validColor } from './shared.js';
import { useWorkGrid, useWorkLight } from './work-grid.js';
import { PageScrollContext, useProjectScroll, useSectionMotion } from './section-motion.js';
import { useSectionFold } from './section-fold.js';
import { consumeSection } from './section-navigation.js';
import { useReadingPosition } from './reading-position.js';
import { WorkImage, DetailGallery } from './artwork-viewer.jsx';
import { imageSizes, workImage, preloadWork, projectFrame } from './work-images.js';
import './fonts.js';
import './fonts/narrow85/index.css';
import './site.css';

const markPath = 'M50 2 82 57H68L50 26 23 73h54l-4-7h14l11 19H2z';
const imageFadeDuration = 420;
const navLabels = { cv:'navCv', work:'navWork', credits:'navCredits' };
function External({ href, children, ...props }) {
  const url = safeURL(href);
  if (!url) return null;
  const external = !url.startsWith('mailto:');
  return <a href={url} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} {...props}>{children}</a>;
}

// Keep an inline fragment inside flex links so the underline follows each line of text.
function LinkText({ children }) {
  return <span><span className="link-ink">{children}</span></span>;
}

function AboutMe({ data, lang, motion }) {
  const { about,links,text } = data;
  const t = aboutLabels[lang];
  const [copyStatus, setCopyStatus] = useState('');
  const name = localized(text.name,lang);
  const portrait = safeURL(about?.portrait,'image');
  const biography = localized(about?.biography,lang);
  const address = typeof links.contact === 'string' ? links.contact.trim().replace(/^mailto:/i,'').split('?')[0] : '';
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address ?? '') ? address : '';
  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopyStatus('copied');
    } catch { setCopyStatus('failed'); }
  };
  const phones = [[t.hk,links.phoneHK],[t.cn,links.phoneCN]].filter(([,phone]) => typeof phone === 'string' && phone.trim());
  if (!portrait && !biography && !email && !phones.length) return null;
  return <Dialog onOpenChange={() => setCopyStatus('')}>
    <DialogTrigger asChild><button className="contact-trigger" type="button">{t.title}</button></DialogTrigger>
    <DetailDialog title={t.title} closeText={t.close} motion={motion} className="contact-dialog" lang={languages[lang].tag}>
      {(portrait || biography) && <div className={`about-profile${portrait ? ' with-portrait' : ''}`}>
        {portrait && <div className="about-portrait"><img src={portrait} alt={name} width="642" height="556" decoding="async" /></div>}
        <div>
          <h3>{name}</h3>
          {biography && biography.split('\n\n').map((paragraph,index) => <p key={index}>{paragraph}</p>)}
        </div>
      </div>}
      <dl className="contact-details">
        {email && <div><dt>{t.email}</dt><dd><a href={`mailto:${email}`}><LinkText>{email}</LinkText></a>
          <button className="copy-email" type="button" onClick={copyEmail}><Copy size={15} aria-hidden="true" />{t.copy}</button>
        </dd></div>}
        {phones.map(([label,number]) => <div key={label}><dt>{label}</dt><dd><a href={`tel:${number.replace(/[^\d+]/g,'')}`}><LinkText>{number}</LinkText></a></dd></div>)}
      </dl>
      <p className="contact-copy-status" role="status">{copyStatus && t[copyStatus]}</p>
    </DetailDialog>
  </Dialog>;
}

function useFilterFade(ref, motion) {
  const transition = useRef(null);
  useEffect(() => () => transition.current?.cancel(), []);
  return async (apply) => {
    const list = ref.current;
    if (!list || !motion || matchMedia('(prefers-reduced-motion: reduce)').matches || !list.animate) {
      transition.current?.cancel();
      apply();
      return;
    }
    const opacity = getComputedStyle(list).opacity;
    transition.current?.cancel();
    const fade = list.animate([{ opacity },{ opacity:0 }],{ duration:80,fill:'forwards' });
    transition.current = fade;
    try { await fade.finished; } catch { return; }
    flushSync(apply);
    fade.cancel();
    transition.current = list.animate([{ opacity:0 },{ opacity:1 }],{ duration:140,easing:'ease-out' });
  };
}

function DocumentLink({ href, children, title, ...props }) {
  const url = safeURL(href, 'document');
  if (!url) return null;
  const local = url.startsWith('data:') || new URL(url).origin === location.origin;
  return <Button asChild className="solid-button section-download"><a href={url} download={local ? title : undefined} target={local ? undefined : '_blank'} rel="noopener noreferrer" {...props}>{children}</a></Button>;
}

function Mark({ art = false }) {
  return <svg viewBox="0 0 100 90" focusable="false" aria-hidden="true" className={art ? 'mark-svg' : 'brand-mark'}><path d={markPath} /></svg>;
}

function HeroArt({ edit, item, data, t, lang }) {
  // A homepage-specific photograph can replace the hero without reordering
  // or modifying the work's own cover and gallery.
  const hero = item?.heroArt;
  const path = hero?.sources?.at(-1)?.src;
  const detail = path ? { ...item, image:path, alt:hero.alt ?? item.alt,
    imageSets:{...item.imageSets,[path]:hero},
    gallery:projectImages(item).map(src=>src===item.image ? path : src) } : item;
  const {src:image, variants} = projectFrame(detail,detail?.image);
  const title = item ? localized(item.title,lang) : '';
  return <figure className="hero-art" {...edit('heroMark')}>
    {image ? <>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" className="hero-trigger" aria-label={`${t.view} · ${title}`} />
        </DialogTrigger>
        <div className="hero-image" data-photo={path || item?.image}><WorkImage variants={variants} sizes={imageSizes.hero} src={image} alt={localized(detail.alt,lang)} fetchPriority="high" decoding="async" /></div>
        <figcaption className="mono"><span>{title}</span><span>{item.year}</span></figcaption>
        <ProjectDetail item={detail} data={data} lang={lang} t={t} />
      </Dialog>
    </> : <div className="hero-image hero-image-empty"><Mark art /></div>}
  </figure>;
}

function Tags({ ids, data, lang, excludeLabel }) {
  const tags = (data.tags ?? []).filter(({ id, title }) => ids?.includes(id) && localized(title,lang) !== excludeLabel);
  return tags.length ? <ul className="record-tags">{tags.map((tag) => <li key={tag.id}>{localized(tag.title,lang)}</li>)}</ul> : null;
}

// Cap only the selector. Arrows and the full gallery still use every frame.
const thumbnailLimit = 11;

function PreviewThumbnail({ frame, atlas, onLoad, near }) {
  if (!near) return null;
  const index = atlas?.tiles?.[frame.path];
  const url = safeURL(atlas?.url,'image');
  if (url && Number.isInteger(index) && atlas.columns > 1 && atlas.rows > 1) {
    const x = index % atlas.columns / (atlas.columns - 1) * 100;
    const y = Math.floor(index / atlas.columns) / (atlas.rows - 1) * 100;
    return <span className="thumbnail-tile" aria-hidden="true" style={{
      backgroundImage:`url("${url}")`,
      backgroundSize:`${atlas.columns * 100}% ${atlas.rows * 100}%`,
      backgroundPosition:`${x}% ${y}%`,
    }} />;
  }
  return <img src={frame.thumbnail || frame.src} alt="" loading="lazy" decoding="async" fetchPriority="low" onLoad={onLoad} />;
}

function ProjectInfo({ details, role, url, title, t, lang, pendingVideo }) {
  const label = [details, role && `${t.role} · ${role}`].filter(Boolean).join('   /   ');
  const href = safeURL(url);
  if (!label && !href && !pendingVideo) return null;
  const video = href && /^(?:www\.)?(?:youtube\.com|youtu\.be|vimeo\.com)$/.test(new URL(href).hostname);
  const source = video ? relationLabels[lang].watch : t.source ?? t.links;
  return <div className="project-info detail-meta">
    <span className="mono">{label}</span>
    {!href && pendingVideo && <span className="video-pending">{relationLabels[lang].pending}</span>}
    {href && <External className="project-source" href={href} aria-label={`${source} · ${title}`}>
      <LinkText>{source}</LinkText><ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
    </External>}
  </div>;
}

function sourceLabel(source,lang) {
  return localized({en:source.label,zh:source.labelZh},lang);
}

function TimelineLinks({item,lang}) {
  const title=localized(item.title,lang);
  const links=[
    {url:item.url,label:title},
    ...(item.sources || []).filter(source=>source.url!==item.url)
  ].filter(source=>safeURL(source.url));
  if (!links.length) return null;
  return <div className="timeline-links">{links.map((source,i)=>{
    const label=sourceLabel(source,lang) || dictionary[lang].links+' '+(i+1);
    return <External className="icon-link" key={source.url} href={source.url}
      aria-label={label===title ? title : title+' · '+label} title={label}>
      <ArrowUpRight size={19} aria-hidden="true" />
    </External>;
  })}</div>;
}

function recordName(item,lang) {
  return localized(item.title,item.kind==='publication' ? 'en' : lang);
}

function RecordTitle({item,lang}) {
  const url=item.url || (item.year && item.sources?.[0]?.url);
  const title=recordName(item,lang);
  return safeURL(url) ? <External className="record-title-link" href={url}>{title}</External> : title;
}

function RecordWorks({ origin, data, lang, t }) {
  const [expanded,setExpanded]=useState(false);
  const id=useId();
  const items = related(data,origin,'projects');
  if (!items.length) return null;
  return <div className="record-works">
    <button type="button" className="record-toggle" aria-expanded={expanded}
      aria-controls={id} onClick={()=>setExpanded(open=>!open)}>
      <Triangle size={11} fill="currentColor" aria-hidden="true" />
      {relationLabels[lang].works} ({items.length})
    </button>
    <div id={id} className="record-panel" inert={!expanded}>
      <div className="record-items">
        {items.map(item => <Dialog key={item.id}>
          <DialogTrigger className="related-trigger"><span>{localized(item.title,lang)}</span>
            {localized(item.role,lang) && <small>{localized(item.role,lang)}</small>}
          </DialogTrigger>
          <ProjectDetail item={item} data={data} lang={lang} t={t} />
        </Dialog>)}
      </div>
    </div>
  </div>;
}

function ProjectRelations({ item, data, lang, t, navigate }) {
  const labels=relationLabels[lang];
  const origin='projects.'+item.id;
  const works=related(data,origin,'projects');
  const records=related(data,origin,'credits');
  const rows=[];
  function group(label,entries,render) {
    if (entries.length) rows.push(<div key={label}><dt>{label}</dt>
      <dd>{entries.map((entry,i)=><div key={entry.id ?? i}>{render(entry)}</div>)}</dd></div>);
  }
  function link(label,url,details) {
    const title=safeURL(url)
      ? <External href={url}><LinkText>{label}</LinkText><ArrowUpRight size={15} aria-hidden="true" /></External>
      : <span>{label}</span>;
    return <>{title}{details && <small>{details}</small>}</>;
  }
  for (const type of kinds) {
    group(t[type],records.filter(row=>row.kind===type),row=>{
      const details=[row.period || row.year,localized(row.venue,lang),type==='publication' && localized(row.role,lang)].filter(Boolean).join(' · ');
      return link(recordName(row,lang),row.url || row.sources?.[0]?.url,details);
    });
  }
  const usedLinks = new Set([item.url,...records.map(row=>row.url || row.sources?.[0]?.url)]
    .map(url=>url?.split('#:~:text=')[0]));
  // The CV covers the production team and event as a whole. Keep a
  // deliverable's personal role separate from that exhibition-level role.
  const history=related(data,origin,'timeline').filter(row=>!usedLinks.has(row.url) &&
    !records.some(record=>record.period && record.period===row.date));
  group(labels.timeline,history,row=>link(localized(row.title,lang),row.url,row.date));
  group(labels.works,works,work=>navigate
    ? <button type="button" onClick={()=>navigate(work.id)}><LinkText>{localized(work.title,lang)}</LinkText></button>
    : <a href={projectURL(work)}><LinkText>{localized(work.title,lang)}</LinkText></a>);
  group(labels.sources,(item.sources || []).filter(source=>safeURL(source.url) && !usedLinks.has(source.url)),source=>link(sourceLabel(source,lang) || t.links,source.url));
  return rows.length ? <dl className="project-relations">{rows}</dl> : null;
}

// Choose the title face by interface language, including Latin-only titles.
function workTitle(text,lang) {
  return lang !== 'en'
    ? <span className="work-han">{text}</span> : text;
}

// Keep a short title and its medium intact on narrow screens when each fits.
function detailHeading(title,lang) {
  if (lang !== 'en') return workTitle(title,lang);
  const parts=title.split(' · ');
  if (parts.length===1) return title;
  return parts.map((part,i)=><React.Fragment key={i}>
    {i>0 && ' '}<span className="title-part">{part}{i<parts.length-1 && ' ·'}</span>
  </React.Fragment>);
}

function ProjectDetail({ item:initial, data, lang, t, standalone=false, triggerRef }) {
  const [path,setPath]=useState([]);
  const item = path.length ? data.projects.find(row=>row.id===path.at(-1) && !row.draft) ?? initial : initial;
  const [panel,setPanel] = useProjectScroll(item.id, Boolean(triggerRef));
  const navigate = id => {
    setPath(current=>id ? [...current,id] : current.slice(0,-1));
    panel?.scrollTo({top:0,behavior:'instant'});
    panel?.querySelector('.dialog-close')?.focus({preventScroll:true});
  };

  const l = (field) => localized(item[field], lang);
  const frames = projectImages(item)
    .map(path => projectFrame(item,path))
    .filter(({ src }) => src);
  const cover = Math.max(0, frames.findIndex(({ path }) => path === item.image));
  // Curated line breaks belong to the grid. Detail headings use the full text column.
  const title = detailTitle(item,lang);
  const details = [l('category'), item.year].filter(Boolean).join(' / ');
  const radius = cssNumber(item.layout?.radius,0,40) ?? cssNumber(data.theme.imageRadius,0,40) ?? 8;
  const alt = (index) => index === cover && l('alt') ? l('alt') : `${title} · ${t.image} ${index + 1}`;
  const body=<>
    <ProjectInfo lang={lang} pendingVideo={item.pendingVideo} details={details} role={l('role')} url={item.url} title={title} t={t} />
    {path.length>0 && <button className="related-back" type="button" onClick={()=>navigate(null)}><ArrowLeft size={15} aria-hidden="true" /><LinkText>{relationLabels[lang].back}</LinkText></button>}
    <ProjectRelations item={item} data={data} lang={lang} t={t} navigate={standalone?null:navigate} />
    {!standalone && <Button asChild className="solid-button project-permalink">
      <a href={projectURL(item)}>{relationLabels[lang].page}<ArrowUpRight size={16} aria-hidden="true"/></a>
    </Button>}
    <DetailGallery key={item.id} frames={frames} title={title} alt={alt} t={t} lang={lang} placeholder={item.placeholder} motion={data.theme.motion!==false} />
  </>;
  if (standalone) return <article className="work-page" style={{'--project-radius':radius+'px'}}>
    <ReturnLinks lang={lang} work={localized(data.text.work,lang)} />
    <h1>{detailHeading(title,lang)}</h1>
    {l('summary') && <p>{l('summary')}</p>}
    {body}
  </article>;
  return <DetailDialog panelRef={setPanel} onCloseAutoFocus={event=>{
    setPath([]);
    // Radix's default focus can scroll a partially visible card back into view.
    if (triggerRef?.current && document.documentElement.classList.contains('lenis')) {
      event.preventDefault();
      triggerRef.current.focus({preventScroll:true});
    }
  }} title={detailHeading(title,lang)} description={l('summary')} closeText={t.close} imageRadius={radius} motion={data.theme.motion !== false}>
    {body}
  </DetailDialog>;
}

function Project({ item, data, lang, t, near, direct }) {
  const l = (field) => localized(item[field], lang);
  const [open, setOpen] = useState(false);
  const [activeImage, setActiveImage] = useState(null);
  const [outgoingImage, setOutgoingImage] = useState(null);
  const imageRequest = useRef(0);
  const pendingImage = useRef(null);
  const [naturalSizes, setNaturalSizes] = useState({});
  const [reveal, setReveal] = useState(false);
  const frameRef = useRef(null);
  const triggerRef = useRef(null);
  const layout = { ...newProjectLayout(), ...item.layout };
  const sizes = layout.span === 'full' ? imageSizes.wide : imageSizes.card;
  const edit = (part) => elementProps(`projects.${item.id}.${part}`, data);
  const imageProps = edit('image');
  const titleProps = edit('title');
  const customTitleFont = titleProps.style['--el-font'] || ['sans','mono'].includes(data.theme.heading);
  const frames = projectImages(item)
    .map(path => projectFrame(item,path))
    .filter(({ src }) => src);
  const cover = Math.max(0, frames.findIndex(({ path }) => path === item.image));
  const selectedImage = frames.findIndex(({ path }) => path === activeImage);
  const current = selectedImage < 0 ? cover : selectedImage;
  const thumbnails = frames.length > thumbnailLimit ? frames.slice(0,thumbnailLimit - 1) : frames;
  const title = l('title') || t.empty;
  const details = [l('category'), item.year].filter(Boolean).join(' / ');
  const autoRatio = layout.ratio === 'auto';
  const titleFirst = autoRatio || layout.order === 'title-first';
  const frame = frames[current];
  const manualRatio = ['3:2','4:3','1:1','16:9','3:4'].includes(layout.ratio) ? layout.ratio.replace(':',' / ') : '3 / 2';
  const asset = frame?.variants ?? workImage(frame?.src);
  const storedRatio = asset ? asset.width/asset.height : data.mediaRatios?.[frame?.path];
  const defaultRatio = Number.isFinite(storedRatio) && storedRatio > 0 ? storedRatio : 1.5;
  const ratio = autoRatio ? naturalSizes[frame?.src] ?? defaultRatio : manualRatio;
  const imageWidth = Math.min(cssNumber(layout.width,30,100) ?? 100,
    cssNumber(data.elements?.[imageProps['data-edit-key']]?.width,15,100) ?? 100);
  const radius = cssNumber(layout.radius,0,40) ?? cssNumber(data.theme.imageRadius,0,40) ?? 8;
  const alt = (index) => index === cover && l('alt') ? l('alt') : `${title} · ${t.image} ${index + 1}`;
  const rememberRatio = ({ naturalWidth, naturalHeight, src }) => {
    if (frame?.variants || (workImage(src) && Number.isFinite(storedRatio) && storedRatio > 0)) return;
    if (!naturalWidth || !naturalHeight) return;
    const measured = naturalWidth / naturalHeight;
    setNaturalSizes((sizes) => sizes[src] === measured ? sizes : { ...sizes,[src]:measured });
  };
  const selectImage = async (index) => {
    const next = frames[index];
    if (!next) return;
    const request = ++imageRequest.current;
    pendingImage.current = index;
    if (index !== current) {
      const image = await preloadWork(next.src,sizes,next.variants);
      if (request !== imageRequest.current) return;
      if (!image) { pendingImage.current = null;return; }
      rememberRatio(image);
      const animate = data.theme.motion !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      setOutgoingImage(animate ? frame?.src : null);
      setActiveImage(next.path);
    }
    pendingImage.current = null;
  };
  const step = (offset) => selectImage(((pendingImage.current ?? current) + offset + frames.length) % frames.length);
  const measureImage = (event) => rememberRatio(event.currentTarget);

  useEffect(() => () => {
    imageRequest.current += 1;
    pendingImage.current = null;
  }, [item.image,item.gallery]);

  useEffect(() => { setActiveImage(null); }, [item.image]);

  useEffect(() => {
    if (!outgoingImage) return;
    const timer = setTimeout(() => setOutgoingImage(null),imageFadeDuration + 40);
    return () => clearTimeout(timer);
  }, [outgoingImage]);

  useEffect(() => {
    if (data.theme.motion === false || !frameRef.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setReveal(true);
      observer.disconnect();
    }, { threshold:.16 });
    observer.observe(frameRef.current);
    return () => observer.disconnect();
  }, [data.theme.motion]);

  // The homepage previews a work in context. The collection is already
  // a destination, so both its title and its image are normal page links.
  const href=projectURL(item);
  const label=t.view+' · '+title;
  const Media=direct ? 'a' : 'div';
  const card=(
    <article className={`project ${!frame ? 'project-without-photo' : ''} ${titleFirst ? 'title-first' : ''} ${autoRatio ? 'adaptive-project' : ''} ${layout.span === 'full' ? 'project-wide' : ''}`} {...edit('row')}>
      {direct ? <a className="project-trigger" href={href} aria-label={label} /> :
      <DialogTrigger asChild>
        <a ref={triggerRef} className="project-trigger" href={href} aria-label={label}
          onKeyDown={event=>{
            if (event.key===' ') { event.preventDefault(); setOpen(true); }
          }}
          onClick={event=>{
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            setOpen(true);
          }} />
      </DialogTrigger>}
      <div className={`project-frame ${autoRatio ? 'project-frame-adaptive' : ''}`} {...imageProps} ref={frameRef}
        onClick={direct ? undefined : event => { if (!event.target.closest('.preview-controls')) setOpen(true); }}
        data-revealed={reveal || undefined} style={{
        '--image-width': `${imageWidth}cqw`, '--image-fade-duration': `${imageFadeDuration}ms`,
        '--image-x': `${cssNumber(layout.x,0,100) ?? 50}%`, '--image-y': `${cssNumber(layout.y,0,100) ?? 50}%`,
        '--image-fit': autoRatio || layout.fit === 'contain' ? 'contain' : 'cover',
        '--image-zoom': (cssNumber(layout.zoom,100,180) ?? 100) / 100,
        '--image-ratio': ratio, '--project-radius': `${radius}px`,
        justifySelf: ['start','center','end'].includes(layout.align) ? layout.align : 'center', ...imageProps.style,
      }}>
        <Media className="project-media-clip" {...(direct ? {href,tabIndex:-1,'aria-label':label} : {})}
          data-switching={outgoingImage ? 'true' : undefined}>
          {frame ? [
            outgoingImage && outgoingImage !== frame.src && <WorkImage sizes={sizes} variants={frames.find(f=>f.src===outgoingImage)?.variants} key={outgoingImage} className="project-image-outgoing" src={outgoingImage} alt="" aria-hidden="true" />,
            <WorkImage sizes={sizes} variants={frame.variants} key={frame.src} className="project-image-current" src={frame.src} alt={alt(current)} onLoad={measureImage} loading={outgoingImage ? 'eager' : 'lazy'} decoding="async" />,
          ] : <div className="empty-image" aria-hidden="true"><Mark art /></div>}
          {item.placeholder && <span className="sample-label mono">{t.sample}</span>}
        </Media>
        {frames.length > 1 && <div className="preview-controls" role="group" aria-label={`${title} · ${t.images}`}>
          <button type="button" className="preview-arrow" aria-label={t.previousImage} onClick={() => step(-1)}><ArrowLeft size={18} strokeWidth={1.65} aria-hidden="true" /></button>
          <button type="button" className="preview-arrow" aria-label={t.nextImage} onClick={() => step(1)}><ArrowRight size={18} strokeWidth={1.65} aria-hidden="true" /></button>
          <span className="visually-hidden" aria-live="polite">{t.image} {current + 1} / {frames.length}</span>
        </div>}
      </div>
      {frames.length === 1 && <div className="preview-thumbnails single-thumbnail" aria-hidden="true">
        <span className="thumbnail-current">
          <PreviewThumbnail near={near} frame={frame} atlas={data.thumbnailAtlas} onLoad={measureImage} />
        </span>
      </div>}
      {frames.length > 1 && <div className="preview-thumbnails" role="group" aria-label={`${title} · ${t.images}`}>
        {thumbnails.map((frame,index) => <button key={frame.src} type="button" style={{order:-index}} aria-pressed={current === index} aria-label={`${t.image} ${index + 1}`} onClick={() => selectImage(index)}>
          <PreviewThumbnail near={near} frame={frame} atlas={data.thumbnailAtlas} onLoad={measureImage} />
        </button>)}
        {thumbnails.length < frames.length && <button type="button" className="thumbnail-more"
          style={{order:-thumbnails.length}} aria-pressed={current >= thumbnails.length}
          aria-label={t.moreImages(thumbnails.length + 1,frames.length)}
          onClick={() => selectImage(thumbnails.length)}>
          {current >= thumbnails.length && (
            // Reserve the same width for every position, including 99 → 100.
            <span aria-hidden="true" style={{fontSize:60 / (2 * String(frames.length).length + 1)}}>
              {current + 1}/{frames.length}
            </span>
          )}
        </button>}
      </div>}
      <div className="project-caption" {...edit('meta')} style={{ textAlign:layout.titleAlign, ...edit('meta').style }}>
        <div className="mono project-meta"><span className="link-ink">{details}</span></div>
        <div className="project-title-row" {...titleProps} style={{ '--project-title-size': cssNumber(layout.titleSize,14,90) ? `${layout.titleSize}px` : undefined, '--project-title-color':validColor(layout.titleColor), ...titleProps.style }}>
          <h3>{customTitleFont ? title : workTitle(title,lang)}</h3>
          <External href={item.url} className="project-arrow" aria-label={`${t.source ?? t.links} · ${title}`} title={t.source ?? t.links}>
            <ArrowUpRight size={19} aria-hidden="true" />
          </External>
        </div>
        <Tags ids={item.tagIds} data={data} lang={lang} excludeLabel={l('category')} />
      </div>
    </article>
  );
  return direct ? card : <Dialog open={open} onOpenChange={setOpen}>
    {card}
    <ProjectDetail triggerRef={triggerRef} item={item} data={data} lang={lang} t={t} />
  </Dialog>;
}

function ReturnLinks({lang,work}) {
  const home={en:'Back to home',zh:'返回首頁',zhHans:'返回首页'};
  return <nav className="return-links" aria-label={{en:'Breadcrumb',zh:'頁面層級',zhHans:'页面层级'}[lang]}>
    {work ? <a className="filter" href={new URL('work/',baseURL).href}>{work}</a>
      : <a className="filter home-button" href={baseURL.href}>{home[lang]}</a>}
  </nav>;
}

function PortfolioSection({ id, lang, children, ...props }) {
  return <section id={id} className={`section section-${id}`} {...props}>
    <div className="section-backdrop" aria-hidden="true" />
    <div className="section-divider" aria-hidden="true" />
    <div className="section-content">{route && <ReturnLinks lang={lang} />}{children}</div>
  </section>;
}

const route = document.documentElement.dataset.page || '';
const projectId = document.documentElement.dataset.projectId || (route.startsWith('work/') ? route.slice(5) : '');
function SectionHeading({ section, children, ...props }) {
  if (route) return <h1 {...props}>{children}</h1>;
  return <h2 {...props}>
    <a className="section-title-link" href={new URL(section+'/',baseURL).href}>
      <span className="link-ink">{children}</span>
    </a>
  </h2>;
}

function Site({ data, interactive, touchPreview }) {
  useLayoutEffect(() => {
    const initialPage=document.getElementById('prerender');
    const root=document.documentElement;
    if (!root.hasAttribute('data-boot')) {initialPage?.remove();return;}
    root.dataset.boot='fonts';
    // Force layout before asking for ready, so the actual locale and glyph
    // ranges are known. Never wait indefinitely on an unavailable font.
    const reveal=()=>{
      initialPage?.remove();
      document.getElementById('retry-view')?.remove();
      delete root.dataset.boot;
      delete root.dataset.fallback;
    };
    const timeout=setTimeout(reveal,1400);
    document.querySelector('.site').getBoundingClientRect();
    // Offscreen records may need dozens of additional CJK ranges. On the
    // built homepage wait for the compact faces and Latin fonts in use only.
    const faces=Array.from(document.fonts);
    const first=face=>face.family.includes('First ');
    const loading=faces.filter(face=>face.status==='loading' &&
      (first(face) || !/Noto (?:Serif|Sans) (?:SC|TC)/.test(face.family)));
    const ready=!route && faces.some(first)
      ? Promise.allSettled(loading.map(face=>face.loaded)) : document.fonts.ready;
    // If the first painting is already sharp, let the replacement decode
    // that same cached file before removing it. Keep the existing time cap.
    const handoff=async()=>{
      const previous=initialPage?.querySelector('.hero-image img[data-decoded]');
      const next=document.querySelector('#root .hero-image img');
      if(previous && next?.decode && !next.hasAttribute('data-decoded') &&
         next.currentSrc && previous.currentSrc===next.currentSrc){
        try {
          await next.decode();
          if(next.naturalWidth && next.currentSrc===previous.currentSrc)next.dataset.decoded='';
        } catch { /* The ordinary image error handler owns retries. */ }
      }
      reveal();
    };
    ready.then(handoff,handoff).finally(()=>clearTimeout(timeout));
    return ()=>clearTimeout(timeout);
  },[]);
  useLayoutEffect(trackViewport, []);
  const [lang, setLang] = useState(() => document.documentElement.dataset.locale || 'en');
  const [filter, setFilter] = useState('all');
  const [workFilter, setWorkFilter] = useState('all');
  const [showWork, setShowWork] = useState(route==='work');
  const [showCredits, setShowCredits] = useState(false);
  const [selected, setSelected] = useState('');
  const gridRef = useRef(null);
  const [nearWorks,setNearWorks] = useState(previewMode);
  useEffect(() => {
    if (nearWorks || !gridRef.current) return;
    // Keep the atlas and gallery thumbnails out of the hero's download queue.
    // Scrolling into the grid takes priority even if the hero is slow or broken.
    const hero=document.querySelector('.hero-image img');
    const allow=()=>setNearWorks(true);
    if (!hero || hero.complete || !window.IntersectionObserver) { allow();return; }
    hero.addEventListener('load',allow);
    hero.addEventListener('error',allow);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNearWorks(true);observer.disconnect(); }
    },{rootMargin:'0px 0px -40% 0px'});
    observer.observe(gridRef.current);
    return () => {
      observer.disconnect();
      hero.removeEventListener('load',allow);
      hero.removeEventListener('error',allow);
    };
  },[nearWorks]);
  const creditListRef = useRef(null);
  const motion = data.theme.motion !== false;
  const desktopMotion = motion && (!previewMode || (interactive && !touchPreview));
  useEffect(() => {
    // Wrapped lines sweep in parallel. The longest visible line sets the pace.
    const paceUnderline = ({target,propertyName}) => {
      if (propertyName !== 'background-size' ||
          !target.matches('.link-ink,.record-title-link,.related-trigger>span')) return;
      const width = Math.max(0,...Array.from(target.getClientRects(),rect=>rect.width));
      if (width <= 240) return;
      const duration = Math.min(320,200 + Math.round((width - 240) * .15));
      for (const animation of target.getAnimations()) {
        if (animation.transitionProperty !== propertyName) continue;
        const effect = animation.effect;
        // Keep the short exit and browser's reversal timing on rapid re-entry.
        if (effect.getTiming().duration === 200 && effect.getKeyframes().at(-1).backgroundSize?.startsWith('100%')) {
          effect.updateTiming({duration});
        }
      }
    };
    document.addEventListener('transitionrun',paceUnderline);
    return () => document.removeEventListener('transitionrun',paceUnderline);
  },[]);
  const scrollFrame=useSectionFold(desktopMotion);
  const pageScroll=useSectionMotion(desktopMotion,scrollFrame);
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-preview-touch',touchPreview);
  },[touchPreview]);
  useLayoutEffect(() => {
    const paper=validColor(data.theme.paper) || '#f5f5f5';
    document.documentElement.style.setProperty('--page-paper',paper);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',paper);
  },[data.theme.paper]);
  const fadeWorks = useFilterFade(gridRef,motion);
  const fadeCredits = useFilterFade(creditListRef,motion);
  const t = dictionary[lang];
  const copy = (key) => localized(data.text[key], lang);
  const edit = (key) => elementProps(key, data);
  const credits = publicItems(data.credits);
  const actualSections = [...new Set([...data.sections, ...sections].filter((id) => sections.includes(id)))];
  const categories = kinds.filter((kind) => credits.some((item) => item.kind === kind));
  const filtered = credits.filter((item) => !categories.includes(filter) || item.kind === filter);
  const projects = publicItems(data.projects);
  const pageProject=projects.find(row=>row.id===projectId);
  const [linkedId,setLinkedId] = useState(() => {
    if (previewMode || route) return null;
    const id=new URLSearchParams(location.search).get('project');
    return id==='corner-promo' ? 'corner-film' : id;
  });
  const linkedProject = linkedId && projects.find(project=>project.id===linkedId);
  const closeLinkedProject = () => {
    const url = new URL(location.href);
    url.searchParams.delete('project');
    history.replaceState(history.state,'',url);
    setLinkedId(null);
  };
  const heroProject = projects.find(({ id }) => id === data.theme.heroProject);
  const usedTags = (data.tags ?? []).filter((tag) => projects.some((item) => item.tagIds?.includes(tag.id)));
  const activeWork = usedTags.some((tag) => tag.id === workFilter) ? workFilter : 'all';
  const matchingProjects = projects.filter((item) => activeWork === 'all' || item.tagIds?.includes(activeWork));
  const workLimit = route === 'work' ? matchingProjects.length
    : cssNumber(data.theme.workLimit,0,250) || matchingProjects.length;
  const visibleWorks = showWork ? matchingProjects : matchingProjects.slice(0,workLimit);
  const columnMode = ['asymmetric','equal'].includes(data.theme.columns) ? data.theme.columns : 'adaptive';
  useWorkGrid(gridRef,columnMode,visibleWorks.map(({ id,layout }) => `${id}:${layout?.span ?? ''}`).join(','),data.elements?.workGrid?.gap);
  useWorkLight(gridRef,desktopMotion);
  const creditLimit = cssNumber(data.theme.creditLimit,0,250) || filtered.length;
  const secondLang = lang === 'en' ? 'zh' : 'en';
  const secondName = localized(data.text.name,secondLang);

  const pageTitle = !localRevision && !previewMode && lang==='en' && document.querySelector('meta[property="og:title"]')?.content ||
    (route ? [pageProject ? localized(pageProject.title,lang) : copy(route),copy('name')].join(' | ') : `${copy('name')}${lang === 'en' ? ' | ' : '｜'}${copy('descriptor')}`);
  useEffect(() => { notifyPreview('lbw-rendered'); }, []);
  useLayoutEffect(() => {
    document.documentElement.lang = languages[lang].tag;
    document.documentElement.dataset.locale = lang;
    document.title = pageTitle;
  }, [lang, pageTitle]);
  useEffect(() => {
    if (previewMode && !interactive) return;
    const sync = () => {
      const id=consumeSection();
      if (id) document.getElementById(id).scrollIntoView({block:'start'});
    };
    window.addEventListener('hashchange', sync);
    const mainSections = [...document.querySelectorAll('main > section')];
    let frame = 0;
    const update = () => {
      const line = window.innerHeight * .24;
      const current = mainSections.find((section) => {
        const bounds = section.getBoundingClientRect();
        return bounds.top <= line && bounds.bottom > line;
      });
      setSelected(current?.id ?? '');
      frame = 0;
    };
    const queueUpdate = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    queueUpdate();
    window.addEventListener('scroll', queueUpdate, { passive:true });
    window.addEventListener('resize', queueUpdate);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('scroll', queueUpdate);
      window.removeEventListener('resize', queueUpdate);
      cancelAnimationFrame(frame);
    };
  }, [interactive]);
  useEffect(() => {
    if (!previewMode) return;
    const focus = (event) => {
      if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'lbw-focus') return;
      setSelected(event.data.key);
      document.querySelector(`[data-edit-key="${CSS.escape(event.data.key)}"]`)?.scrollIntoView({ block: 'center', behavior:'instant' });
    };
    window.addEventListener('message', focus);
    return () => window.removeEventListener('message', focus);
  }, []);
  const selectElement = (event) => {
    if (!previewMode || interactive || event.target.closest('.language-picker, .preview-thumbnails, .preview-controls')) return;
    const key = event.target.closest('[data-edit-key]')?.dataset.editKey;
    if (!key) return;
    event.preventDefault();
    event.stopPropagation();
    setSelected(key);
    parent.postMessage({ type:'lbw-select', key }, location.origin);
  };
  const rememberPosition = useReadingPosition(lang,previewMode && !interactive);
  const changeLang = (value) => {
    if (!previewMode || interactive) {
      try { localStorage.setItem('lbw.lang', value); } catch { /* storage disabled */ }
    }
    if (value === lang) return;
    rememberPosition();
    setLang(value);
  };

  const toggleWorks = event => {
    const control = event.currentTarget;
    const keyboard = event.detail === 0;
    const expanding = !showWork;
    flushSync(() => setShowWork(expanding));
    if (keyboard || !expanding) {
      const next = expanding ? gridRef.current?.children[workLimit]?.querySelector('.project-trigger') : control;
      next?.focus({preventScroll:true});
      next?.scrollIntoView({block:'center',behavior:'instant'});
    }
  };

  const content = {
    work:<PortfolioSection lang={lang} id="work" {...edit('workSection')}>
      <div className="section-heading section-heading-download"><SectionHeading section="work" {...edit('workHeading')}>{copy('work')}</SectionHeading><DocumentLink {...documentDownload(data.links.portfolioPdf,lang,'portfolio')} {...edit('workDownload')}>{copy('workDownloadLabel') || t.workPdf}</DocumentLink></div>
      {usedTags.length > 0 && <ToggleGroup className="credit-filters work-filters" type="single" value={activeWork} onValueChange={(value) => { if (value) void fadeWorks(() => { setWorkFilter(value); setShowWork(false); }); }} aria-label={t.tags} {...edit('workFilter')}>
        <ToggleGroupItem className="filter" value="all">{t.all}</ToggleGroupItem>
        {usedTags.map((tag) => <ToggleGroupItem key={tag.id} className="filter" value={tag.id}>{localized(tag.title,lang)}</ToggleGroupItem>)}
      </ToggleGroup>}
      <div id="works-grid" className={`projects projects-${columnMode}`} ref={gridRef} {...edit('workGrid')}>
        {visibleWorks.map((item) => <Project direct={route==='work'} near={nearWorks} key={item.id} item={item} data={data} lang={lang} t={t} />)}
        {!matchingProjects.length && <p>{t.noWork}</p>}
      </div>
      {matchingProjects.length > workLimit && <Button className="solid-button expand-button" aria-controls="works-grid" aria-expanded={showWork} onClick={toggleWorks}>{showWork ? t.showLess : `${t.showAll} (${matchingProjects.length})`}</Button>}
    </PortfolioSection>,
    cv:<PortfolioSection lang={lang} id="cv" {...edit('cvSection')}>
      <div className="section-heading section-heading-download"><SectionHeading section="cv" {...edit('cvHeading')}>{copy('cv')}</SectionHeading><DocumentLink {...documentDownload(data.links.cvPdf,lang,'cv')} {...edit('cvDownload')}>{copy('cvDownloadLabel') || t.cvPdf}</DocumentLink></div>
      <div className="timeline" {...edit('cvList')}>
        {['experience','education','project','skills'].map((kind) => {
          const rows = publicItems(data.timeline).filter((item) => item.kind === kind);
          if (!rows.length) return null;
          return <div className="timeline-block" key={kind}><h3 className="mono timeline-label">{t[kind]}</h3><div>
            {rows.map((item) => <div className="timeline-row" key={item.id} {...edit(`timeline.${item.id}.row`)}>
              <div className="mono record-year">{item.date}</div>
              <div><h4 {...edit(`timeline.${item.id}.title`)}><RecordTitle item={item} lang={lang}/></h4><p>{localized(item.place,lang)}</p>{localized(item.description,lang) && <p className="record-note">{localized(item.description,lang)}</p>}<Tags ids={item.tagIds} data={data} lang={lang} /><RecordWorks origin={'timeline.'+item.id} data={data} lang={lang} t={t} /></div>
              <TimelineLinks item={item} lang={lang} />
            </div>)}
          </div></div>;
        })}
      </div>
    </PortfolioSection>,
    credits:<PortfolioSection lang={lang} id="credits" {...edit('creditsSection')}>
      <div className="section-heading"><SectionHeading section="credits" {...edit('creditsHeading')}>{copy('credits')}</SectionHeading><External href={data.links.orcid} className="inline-link orcid-section">ORCID <ArrowUpRight size={16}/></External></div>
      <ToggleGroup className="credit-filters" type="single" value={categories.includes(filter) ? filter : 'all'} onValueChange={(value) => { if (value) void fadeCredits(() => { setFilter(value); setShowCredits(false); }); }} aria-label={copy('credits')} {...edit('creditsFilter')}>
        {['all', ...categories].map((key) => <ToggleGroupItem className="filter" value={key} key={key}>{t[key]}</ToggleGroupItem>)}
      </ToggleGroup>
      <div className="credit-list" ref={creditListRef} {...edit('creditsList')} aria-live="polite">
        {(showCredits ? filtered : filtered.slice(0,creditLimit)).map((item) => <article className="credit-row" key={item.id} {...edit(`credits.${item.id}.row`)}>
          <div className="record-year mono">{item.year}</div>
          <div><h3 {...edit(`credits.${item.id}.title`)}><RecordTitle item={item} lang={lang}/></h3><p>{[item.period,localized(item.venue,lang),localized(item.role,lang)].filter(Boolean).join(' · ')}</p><Tags ids={item.tagIds} data={data} lang={lang} /><RecordWorks origin={'credits.'+item.id} data={data} lang={lang} t={t} /></div>
          <External href={item.url || item.sources?.[0]?.url} className="icon-link" aria-label={`${t.links} · ${recordName(item,lang)}`}><ArrowUpRight size={19} /></External>
        </article>)}
        {!filtered.length && <p>{t.noCredits}</p>}
      </div>
      {filtered.length > creditLimit && <Button className="line-button expand-button" onClick={() => setShowCredits(!showCredits)}>{showCredits ? t.showLess : `${t.showAll} (${filtered.length})`}</Button>}
    </PortfolioSection>,

  };

  return <PageScrollContext.Provider value={pageScroll}>
  <div id="top" className={`site ${previewMode ? (interactive ? 'editing-interactive' : 'editing') : ''} ${motion ? '' : 'motion-off'}`} style={siteVariables(data.theme)} data-selected-edit-key={selected || undefined} onClickCapture={selectElement}>
    {previewMode && selected && /^[\w.-]+$/.test(selected) && <style>{`.editing [data-edit-key="${selected}"]{outline:2px solid var(--accent);outline-offset:2px}`}</style>}
    <a className="skip" href="#main">{t.skip}</a>
    <header className="topbar">
      <div className="site-width header-inner">
        <a className="brand" href={route?baseURL.href:"#top"} aria-label={route?t.home:t.back} {...edit('brand')}><Mark /><span>{copy('name')}</span></a>
        <nav className="primary-nav" aria-label={t.navigation} {...edit('nav')}>
          {actualSections.map((id) => {
            const label = copy(navLabels[id]);
            return <a key={id} href={new URL(id+'/',baseURL).href} data-section={route ? undefined : id} aria-current={route ? (route.split('/')[0]===id ? 'page' : undefined) : selected===id ? 'location' : undefined}>
              <span>{label}</span>
              <span className="nav-label-active" aria-hidden="true">{label}</span>
            </a>;
          })}
        </nav>
        <div className="header-actions">
          <AboutMe data={data} lang={lang} motion={motion} />
          <div className="language-picker" role="group" aria-label={t.language} {...edit('language')}>
            {Object.entries(languages).map(([value,language]) => (
              <button key={value} type="button" lang={language.tag} aria-label={language.label} aria-pressed={lang === value} onClick={() => changeLang(value)}>
                <span>{language.shortLabel}</span>
                <span className="lang-label-active" aria-hidden="true">{language.shortLabel}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
    <main className="site-width" id="main">
      {!route && <section className="hero" aria-labelledby="hero-name" {...edit('hero')}>
        <div className="hero-copy">
          <p className="hero-label mono" {...edit('heroLabel')}><span aria-hidden="true" />{copy('descriptor')}</p>
          <h1 id="hero-name" {...edit('heroName')}>{copy('name')}</h1>
          <p className={`hero-second-name ${secondLang === 'en' ? 'latin' : ''}`} lang={languages[secondLang].tag} {...edit('heroChinese')}>{secondName}</p>
          <p className="hero-intro" {...edit('heroIntro')}>{copy('intro')}</p>
          <div className="hero-actions" {...edit('heroActions')}>
            <Button asChild className="solid-button"><a href="#work">{t.work}<ArrowDown size={16} aria-hidden="true" /></a></Button>
            <External href={data.links.orcid} className="orcid-link">ORCID <ArrowUpRight size={15} aria-hidden="true" /></External>
          </div>
        </div>
        <HeroArt edit={edit} item={heroProject} data={data} t={t} lang={lang} />
      </section>}
      {pageProject ? <ProjectDetail standalone item={pageProject} data={data} lang={lang} t={t}/> :
        (route ? [route] : actualSections).map((id) => <React.Fragment key={id}>{content[id]}</React.Fragment>)}
    </main>
    {linkedProject && <Dialog defaultOpen onOpenChange={open=>{ if(!open) closeLinkedProject(); }}>
      <ProjectDetail item={linkedProject} data={data} lang={lang} t={t} />
    </Dialog>}
    <footer className="footer" {...edit('footer')}>
      <div className="site-width footer-inner">
        <div><Mark /><span>{copy('footer')}</span></div>
        <div>
          <External href={data.links.orcid}>ORCID<ArrowUpRight size={15}/></External>
          <a href="#top">{t.back}<ArrowUp size={15}/></a>
        </div>
      </div>
    </footer>
  </div>
  </PageScrollContext.Provider>;
}

const previewSession = frameSession || new URLSearchParams(location.search).get('session');
function notifyPreview(type) {
  if (previewMode) parent.postMessage({ type,session:previewSession },location.origin);
}

class PreviewBoundary extends React.Component {
  state = { data:null, failed:false };

  static getDerivedStateFromProps({ data },state) {
    return data === state.data ? null : { data,failed:false };
  }

  static getDerivedStateFromError() {
    return { failed:true };
  }

  componentDidCatch() {
    notifyPreview('lbw-preview-error');
  }

  render() {
    return this.state.failed ? <p className="loading" role="status">無法顯示目前的預覽。</p> : this.props.children;
  }
}

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [interactive, setInteractive] = useState(false);
  const [touchPreview,setTouchPreview] = useState(false);
  useEffect(() => {
    let hasPreview = false;
    let stop;
    let disposed=false;
    const receive = (event) => {
      if (previewMode && event.origin === location.origin && event.source === parent && event.data?.type === 'lbw-preview' && (event.data.session ?? null) === previewSession) {
        hasPreview = true;
        setData(event.data.data);
        setInteractive(Boolean(event.data.interactive));
        setTouchPreview(Boolean(event.data.touchPreview));
        setError('');
      }
    };
    if (previewMode) {
      window.addEventListener('message', receive);
      notifyPreview('lbw-ready');
    }
    const lifetime=new AbortController();
    let retrying=false;
    const begin=()=>{
      if(retrying || disposed)return;
      retrying=true;
      (previewMode ? loadContent() : startContent(lifetime.signal)).then(async(initial) => {
        const bio=document.querySelector('.first-bio[open]');
        if(bio)await new Promise(done=>bio.addEventListener('close',done,{once:true}));
        if(disposed)return;
        if(!hasPreview)setData(initial);
        if(!previewMode)stop=followLocalChanges(localRevision,async()=>{
          const next=await loadContent();
          if(disposed)return;
          if(projectId&&!next.projects.some(p=>p.id===projectId))location.replace(new URL('work/',baseURL));
          else setData(next);
        });
      }).catch(() => {
        if (hasPreview || disposed) return;
        retrying=false;
        if(!previewMode && document.getElementById('prerender')){
          document.documentElement.dataset.fallback='';
          return;
        }
        delete document.documentElement.dataset.boot;
        setError('The portfolio could not load. / 無法載入作品集。');
        notifyPreview('lbw-preview-error');
      });
    };
    begin();
    if(!previewMode)window.addEventListener('online',begin);
    return () => {disposed=true;lifetime.abort();stop?.();window.removeEventListener('online',begin);window.removeEventListener('message', receive)};
  }, []);
  if (error && document.getElementById('prerender') && !previewMode) return null;
  if (error) return <main className="loading"><p>{error}</p><a href={baseURL.href}><ArrowLeft size={16} /> Reload / 重新載入</a></main>;
  if (!data && document.getElementById('prerender')) return null;
  if (!data) return <p className="loading" role="status">Loading portfolio…</p>;
  const site = <Site data={data} interactive={interactive} touchPreview={touchPreview} />;
  return previewMode ? <PreviewBoundary data={data}>{site}</PreviewBoundary> : site;
}

if (!window.portfolioBoot || window.portfolioBoot.claim()) {
  createRoot(document.querySelector('#root')).render(<App />);
}
