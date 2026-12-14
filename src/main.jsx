import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Copy } from 'lucide-react';
import { Button, DetailDialog, Dialog, DialogTrigger, ToggleGroup, ToggleGroupItem } from './components/ui.jsx';
import { baseURL, cssNumber, elementProps, kinds, loadContent, localized, newProjectLayout, previewMode, projectImages, publicItems, safeURL, sections, siteVariables, validColor } from './shared.js';
import { useWorkGrid, useWorkLight } from './work-grid.js';
import { useSectionMotion } from './section-motion.js';
import { useSectionFold } from './section-fold.js';
import { consumeSection } from './section-navigation.js';
import { useReadingPosition } from './reading-position.js';
import { WorkImage, DetailGallery } from './artwork-viewer.jsx';
import { imageSizes, workImage, preloadWork, projectFrame } from './work-images.js';
import './fonts.js';
import './site.css';

const markPath = 'M50 2 82 57H68L50 26 23 73h54l-4-7h14l11 19H2z';
const imageFadeDuration = 420;
const navLabels = { cv:'navCv', work:'navWork', credits:'navCredits' };
const aboutLabels = {
  en: { title:'About Me', email:'Email', hk:'Hong Kong phone', cn:'Mainland China phone', copy:'Copy', copied:'Email copied', failed:'Select the address to copy it', close:'Close About Me' },
  zh: { title:'個人簡介', email:'電郵', hk:'香港電話', cn:'內地電話', copy:'複製', copied:'已複製電郵地址', failed:'請選取電郵地址並複製', close:'關閉個人簡介' },
  zhHans: { title:'个人简介', email:'邮箱', hk:'香港电话', cn:'内地电话', copy:'复制', copied:'邮箱已复制', failed:'请选择邮箱地址并复制', close:'关闭个人简介' },
};
const languages = {
  zhHans: { label:'简体中文', shortLabel:'简', tag:'zh-Hans' },
  zh: { label:'繁體中文', shortLabel:'繁', tag:'zh-Hant' },
  en: { label:'English', shortLabel:'ENG', tag:'en' },
};
const dictionary = {
  en: { all:'All', publication:'Publications', exhibition:'Exhibitions', talk:'Talks', workshop:'Workshops', award:'Awards', other:'Other', work:'Explore work', orcid:'ORCID profile', back:'Back to top', close:'Close project', workPdf:'Download Portfolio', cvPdf:'Download CV', sample:'Sample project', artNote:'Concept image generated as a placeholder.', experience:'Experience', education:'Education', project:'Projects', showAll:'Show all', showLess:'Show fewer', tags:'Tags', role:'Role', contact:'Contact', noCredits:'There are no records in this category.', noWork:'No published projects yet.', skip:'Skip to content', view:'Open project', cv:'View CV', links:'Sources', source:'Source', empty:'No entries yet', home:'Home', language:'Language', navigation:'Main navigation', skills:'Skills & languages', image:'Image', images:'Preview images', previousImage:'Previous image', nextImage:'Next image' },
  zh: { all:'全部', publication:'論文', exhibition:'展覽', talk:'講座', workshop:'工作坊', award:'獎項', other:'其他', work:'瀏覽作品', orcid:'ORCID 檔案', back:'返回頂部', close:'關閉作品', workPdf:'下載作品集', cvPdf:'下載履歷', sample:'作品示例', artNote:'此圖為生成的示例圖。', experience:'工作經歷', education:'教育經歷', project:'項目經歷', showAll:'顯示全部', showLess:'收起', tags:'標籤', role:'參與角色', contact:'聯絡', noCredits:'此分類暫無記錄。', noWork:'暫無已發佈作品。', skip:'跳至主要內容', view:'打開作品', cv:'查看履歷', links:'來源', empty:'暫無條目', home:'首頁', language:'語言', navigation:'主要導覽', skills:'技能與語言', image:'圖片', images:'預覽圖片', previousImage:'上一張圖片', nextImage:'下一張圖片' },
  zhHans: { all:'全部', publication:'论文', exhibition:'展览', talk:'讲座', workshop:'工作坊', award:'奖项', other:'其他', work:'浏览作品', orcid:'ORCID 档案', back:'返回顶部', close:'关闭作品', workPdf:'下载作品集', cvPdf:'下载简历', sample:'作品示例', artNote:'此图为生成的示例图。', experience:'工作经历', education:'教育经历', project:'项目经历', showAll:'显示全部', showLess:'收起', tags:'标签', role:'参与角色', contact:'联系', noCredits:'此分类暂无记录。', noWork:'暂无已发布作品。', skip:'跳至主要内容', view:'打开作品', cv:'查看简历', links:'来源', empty:'暂无条目', home:'首页', language:'语言', navigation:'主要导航', skills:'技能与语言', image:'图片', images:'预览图片', previousImage:'上一张图片', nextImage:'下一张图片' },
};

function External({ href, children, ...props }) {
  const url = safeURL(href);
  if (!url) return null;
  const external = !url.startsWith('mailto:');
  return <a href={url} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} {...props}>{children}</a>;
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
        {email && <div><dt>{t.email}</dt><dd><a href={`mailto:${email}`}>{email}</a>
          <button className="copy-email" type="button" onClick={copyEmail}><Copy size={15} aria-hidden="true" />{t.copy}</button>
        </dd></div>}
        {phones.map(([label,number]) => <div key={label}><dt>{label}</dt><dd><a href={`tel:${number.replace(/[^\d+]/g,'')}`}>{number}</a></dd></div>)}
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
        <div className="hero-image"><WorkImage variants={variants} sizes={imageSizes.hero} src={image} alt={localized(detail.alt,lang)} fetchPriority="high" decoding="async" /></div>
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

function PreviewThumbnail({ frame, atlas, onLoad, near }) {
  const index = atlas?.tiles?.[frame.path];
  const url = safeURL(atlas?.url,'image');
  if (url && Number.isInteger(index) && atlas.columns > 1 && atlas.rows > 1) {
    const x = index % atlas.columns / (atlas.columns - 1) * 100;
    const y = Math.floor(index / atlas.columns) / (atlas.rows - 1) * 100;
    return <span className="thumbnail-tile" aria-hidden="true" style={{
      backgroundImage:near ? `url("${url}")` : undefined,
      backgroundSize:`${atlas.columns * 100}% ${atlas.rows * 100}%`,
      backgroundPosition:`${x}% ${y}%`,
    }} />;
  }
  return <img src={frame.thumbnail || frame.src} alt="" loading="lazy" decoding="async" fetchPriority="low" onLoad={onLoad} />;
}

function ProjectInfo({ details, role, url, title, t }) {
  const label = [details, role && `${t.role} · ${role}`].filter(Boolean).join('   /   ');
  const href = safeURL(url);
  if (!label && !href) return null;
  const source = t.source ?? t.links;
  return <div className="project-info detail-meta">
    <span className="mono">{label}</span>
    {href && <External className="project-source" href={href} aria-label={`${source} · ${title}`}>
      {source}<ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
    </External>}
  </div>;
}

function ProjectDetail({ item, data, lang, t }) {
  const l = (field) => localized(item[field], lang);
  const frames = projectImages(item)
    .map(path => projectFrame(item,path))
    .filter(({ src }) => src);
  const cover = Math.max(0, frames.findIndex(({ path }) => path === item.image));
  const title = l('title') || t.empty;
  const details = [l('category'), item.year].filter(Boolean).join(' / ');
  const radius = cssNumber(item.layout?.radius,0,40) ?? cssNumber(data.theme.imageRadius,0,40) ?? 8;
  const alt = (index) => index === cover && l('alt') ? l('alt') : `${title} · ${t.image} ${index + 1}`;
  return <DetailDialog title={title} description={l('summary')} closeText={t.close} imageRadius={radius} motion={data.theme.motion !== false}>
    <ProjectInfo details={details} role={l('role')} url={item.url} title={title} t={t} />
    <DetailGallery frames={frames} title={title} alt={alt} t={t} lang={lang} placeholder={item.placeholder} motion={data.theme.motion!==false} />
  </DetailDialog>;
}

function Project({ item, data, lang, t, near }) {
  const l = (field) => localized(item[field], lang);
  const [open, setOpen] = useState(false);
  const [activeImage, setActiveImage] = useState(null);
  const [outgoingImage, setOutgoingImage] = useState(null);
  const imageRequest = useRef(0);
  const pendingImage = useRef(null);
  const [naturalSizes, setNaturalSizes] = useState({});
  const [reveal, setReveal] = useState(false);
  const frameRef = useRef(null);
  const layout = { ...newProjectLayout(), ...item.layout };
  const sizes = layout.span === 'full' ? imageSizes.wide : imageSizes.card;
  const edit = (part) => elementProps(`projects.${item.id}.${part}`, data);
  const imageProps = edit('image');
  const titleProps = edit('title');
  const frames = projectImages(item)
    .map(path => projectFrame(item,path))
    .filter(({ src }) => src);
  const cover = Math.max(0, frames.findIndex(({ path }) => path === item.image));
  const selectedImage = frames.findIndex(({ path }) => path === activeImage);
  const current = selectedImage < 0 ? cover : selectedImage;
  const title = l('title') || t.empty;
  const details = [l('category'), item.year].filter(Boolean).join(' / ');
  const autoRatio = layout.ratio === 'auto';
  const titleFirst = autoRatio || layout.order === 'title-first';
  const frame = frames[current];
  const manualRatio = ['3:2','4:3','1:1','16:9','3:4'].includes(layout.ratio) ? layout.ratio.replace(':',' / ') : '3 / 2';
  const storedRatio = frame?.variants ? frame.variants.width/frame.variants.height : data.mediaRatios?.[frame?.path];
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
    if (data.theme.motion === false || previewMode || !frameRef.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setReveal(true);
      observer.disconnect();
    }, { threshold:.16 });
    observer.observe(frameRef.current);
    return () => observer.disconnect();
  }, [data.theme.motion]);

  return <Dialog open={open} onOpenChange={setOpen}>
    <article className={`project ${!frame ? 'project-without-photo' : ''} ${titleFirst ? 'title-first' : ''} ${autoRatio ? 'adaptive-project' : ''} ${layout.span === 'full' ? 'project-wide' : ''}`} {...edit('row')}>
      <DialogTrigger asChild>
        <button className="project-trigger" type="button" aria-label={`${t.view} · ${title}`} />
      </DialogTrigger>
      <div className={`project-frame ${autoRatio ? 'project-frame-adaptive' : ''}`} {...imageProps} ref={frameRef}
        onClick={event => { if (!event.target.closest('.preview-controls')) setOpen(true); }}
        data-revealed={reveal || undefined} style={{
        '--image-width': `${imageWidth}cqw`, '--image-fade-duration': `${imageFadeDuration}ms`,
        '--image-x': `${cssNumber(layout.x,0,100) ?? 50}%`, '--image-y': `${cssNumber(layout.y,0,100) ?? 50}%`,
        '--image-fit': autoRatio || layout.fit === 'contain' ? 'contain' : 'cover',
        '--image-zoom': (cssNumber(layout.zoom,100,180) ?? 100) / 100,
        '--image-ratio': ratio, '--project-radius': `${radius}px`,
        justifySelf: ['start','center','end'].includes(layout.align) ? layout.align : 'center', ...imageProps.style,
      }}>
        <div className="project-media-clip" data-switching={outgoingImage ? 'true' : undefined}>
          {frame ? [
            outgoingImage && outgoingImage !== frame.src && <WorkImage sizes={sizes} variants={frames.find(f=>f.src===outgoingImage)?.variants} key={outgoingImage} className="project-image-outgoing" src={outgoingImage} alt="" aria-hidden="true" />,
            <WorkImage sizes={sizes} variants={frame.variants} key={frame.src} className="project-image-current" src={frame.src} alt={alt(current)} onLoad={measureImage} loading={outgoingImage ? 'eager' : 'lazy'} decoding="async" />,
          ] : <div className="empty-image" aria-hidden="true"><Mark art /></div>}
          {item.placeholder && <span className="sample-label mono">{t.sample}</span>}
        </div>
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
        {frames.map((frame,index) => <button key={frame.src} type="button" aria-pressed={current === index} aria-label={`${t.image} ${index + 1}`} onClick={() => selectImage(index)}>
          <PreviewThumbnail near={near} frame={frame} atlas={data.thumbnailAtlas} onLoad={measureImage} />
        </button>)}
      </div>}
      <div className="project-caption" {...edit('meta')} style={{ textAlign:layout.titleAlign, ...edit('meta').style }}>
        <div className="mono project-meta">{details}</div>
        <div className="project-title-row" {...titleProps} style={{ '--project-title-size': cssNumber(layout.titleSize,14,90) ? `${layout.titleSize}px` : undefined, '--project-title-color':validColor(layout.titleColor), ...titleProps.style }}>
          <h3>{title}</h3>
          <External href={item.url} className="project-arrow" aria-label={`${t.source ?? t.links} · ${title}`} title={t.source ?? t.links}>
            <ArrowUpRight size={19} aria-hidden="true" />
          </External>
        </div>
        <Tags ids={item.tagIds} data={data} lang={lang} excludeLabel={l('category')} />
      </div>
    </article>
    <ProjectDetail item={item} data={data} lang={lang} t={t} />
  </Dialog>;
}

function PortfolioSection({ id, children, ...props }) {
  return <section id={id} className={`section section-${id}`} {...props}>
    <div className="section-backdrop" aria-hidden="true" />
    <div className="section-divider" aria-hidden="true" />
    <div className="section-content">{children}</div>
  </section>;
}

function Site({ data, interactive, touchPreview }) {
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem('lbw.lang');
      return Object.hasOwn(languages, saved) ? saved : 'en';
    } catch { return 'en'; }
  });
  const [filter, setFilter] = useState('all');
  const [workFilter, setWorkFilter] = useState('all');
  const [showWork, setShowWork] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [selected, setSelected] = useState('');
  const gridRef = useRef(null);
  const [nearWorks,setNearWorks] = useState(previewMode);
  useEffect(() => {
    if (nearWorks || !gridRef.current) return;
    if (!window.IntersectionObserver) { setNearWorks(true);return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNearWorks(true);observer.disconnect(); }
    },{rootMargin:'900px 0px'});
    observer.observe(gridRef.current);
    return () => observer.disconnect();
  },[nearWorks]);
  const creditListRef = useRef(null);
  const motion = data.theme.motion !== false;
  const desktopMotion = motion && (!previewMode || (interactive && !touchPreview));
  useSectionMotion(desktopMotion);
  useSectionFold(desktopMotion);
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
  const heroProject = projects.find(({ id }) => id === data.theme.heroProject);
  const usedTags = (data.tags ?? []).filter((tag) => projects.some((item) => item.tagIds?.includes(tag.id)));
  const activeWork = usedTags.some((tag) => tag.id === workFilter) ? workFilter : 'all';
  const matchingProjects = projects.filter((item) => activeWork === 'all' || item.tagIds?.includes(activeWork));
  const workLimit = cssNumber(data.theme.workLimit,0,250) || matchingProjects.length;
  const visibleWorks = showWork ? matchingProjects : matchingProjects.slice(0,workLimit);
  const columnMode = ['asymmetric','equal'].includes(data.theme.columns) ? data.theme.columns : 'adaptive';
  useWorkGrid(gridRef,columnMode,visibleWorks.map(({ id,layout }) => `${id}:${layout?.span ?? ''}`).join(','),data.elements?.workGrid?.gap);
  useWorkLight(gridRef,desktopMotion);
  const creditLimit = cssNumber(data.theme.creditLimit,0,250) || filtered.length;
  const secondLang = lang === 'en' ? 'zh' : 'en';
  const secondName = localized(data.text.name,secondLang);

  const pageTitle = `${copy('name')}${lang === 'en' ? ' | ' : '｜'}${copy('descriptor')}`;
  useEffect(() => { notifyPreview('lbw-rendered'); }, []);
  useLayoutEffect(() => {
    document.documentElement.lang = languages[lang].tag;
    document.documentElement.dataset.locale = lang;
    document.title = pageTitle;
  }, [lang, pageTitle]);
  useEffect(() => {
    if (previewMode) return;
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
  }, []);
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
  const rememberPosition = useReadingPosition(lang,previewMode);
  const changeLang = (value) => {
    if (value === lang) return;
    rememberPosition();
    setLang(value);
    if (!previewMode) {
      try { localStorage.setItem('lbw.lang', value); } catch { /* storage disabled */ }
    }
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
    work:<PortfolioSection id="work" {...edit('workSection')}>
      <div className="section-heading section-heading-download"><h2 {...edit('workHeading')}>{copy('work')}</h2><DocumentLink href={data.links.portfolioPdf} title="Bowen-Liu-Portfolio.pdf" {...edit('workDownload')}>{copy('workDownloadLabel') || t.workPdf}</DocumentLink></div>
      {usedTags.length > 0 && <ToggleGroup className="credit-filters work-filters" type="single" value={activeWork} onValueChange={(value) => { if (value) void fadeWorks(() => { setWorkFilter(value); setShowWork(false); }); }} aria-label={t.tags} {...edit('workFilter')}>
        <ToggleGroupItem className="filter" value="all">{t.all}</ToggleGroupItem>
        {usedTags.map((tag) => <ToggleGroupItem key={tag.id} className="filter" value={tag.id}>{localized(tag.title,lang)}</ToggleGroupItem>)}
      </ToggleGroup>}
      <div id="works-grid" className={`projects projects-${columnMode}`} ref={gridRef} {...edit('workGrid')}>
        {visibleWorks.map((item) => <Project near={nearWorks} key={item.id} item={item} data={data} lang={lang} t={t} />)}
        {!matchingProjects.length && <p>{t.noWork}</p>}
      </div>
      {matchingProjects.length > workLimit && <Button className="solid-button expand-button" aria-controls="works-grid" aria-expanded={showWork} onClick={toggleWorks}>{showWork ? t.showLess : `${t.showAll} (${matchingProjects.length})`}</Button>}
    </PortfolioSection>,
    cv:<PortfolioSection id="cv" {...edit('cvSection')}>
      <div className="section-heading section-heading-download"><h2 {...edit('cvHeading')}>{copy('cv')}</h2><DocumentLink href={data.links.cvPdf} title="Bowen-Liu-CV.pdf" {...edit('cvDownload')}>{copy('cvDownloadLabel') || t.cvPdf}</DocumentLink></div>
      <div className="timeline" {...edit('cvList')}>
        {['experience','education','project','skills'].map((kind) => {
          const rows = publicItems(data.timeline).filter((item) => item.kind === kind);
          if (!rows.length) return null;
          return <div className="timeline-block" key={kind}><h3 className="mono timeline-label">{t[kind]}</h3><div>
            {rows.map((item) => <div className="timeline-row" key={item.id} {...edit(`timeline.${item.id}.row`)}>
              <div className="mono record-year">{item.date}</div>
              <div><h4 {...edit(`timeline.${item.id}.title`)}>{localized(item.title,lang)}</h4><p>{localized(item.place,lang)}</p>{localized(item.description,lang) && <p className="record-note">{localized(item.description,lang)}</p>}<Tags ids={item.tagIds} data={data} lang={lang} /></div>
              <External href={item.url} className="icon-link" aria-label={localized(item.place,lang)}><ArrowUpRight size={19} /></External>
            </div>)}
          </div></div>;
        })}
      </div>
    </PortfolioSection>,
    credits:<PortfolioSection id="credits" {...edit('creditsSection')}>
      <div className="section-heading"><h2 {...edit('creditsHeading')}>{copy('credits')}</h2><External href={data.links.orcid} className="inline-link orcid-section">ORCID <ArrowUpRight size={16}/></External></div>
      <ToggleGroup className="credit-filters" type="single" value={categories.includes(filter) ? filter : 'all'} onValueChange={(value) => { if (value) void fadeCredits(() => { setFilter(value); setShowCredits(false); }); }} aria-label={copy('credits')} {...edit('creditsFilter')}>
        {['all', ...categories].map((key) => <ToggleGroupItem className="filter" value={key} key={key}>{t[key]}</ToggleGroupItem>)}
      </ToggleGroup>
      <div className="credit-list" ref={creditListRef} {...edit('creditsList')} aria-live="polite">
        {(showCredits ? filtered : filtered.slice(0,creditLimit)).map((item) => <article className="credit-row" key={item.id} {...edit(`credits.${item.id}.row`)}>
          <div className="record-year mono">{item.year}</div>
          <div><h3 {...edit(`credits.${item.id}.title`)}>{localized(item.title,lang)}</h3><p>{[localized(item.venue,lang),localized(item.role,lang)].filter(Boolean).join(' · ')}</p><Tags ids={item.tagIds} data={data} lang={lang} /></div>
          <External href={item.url || item.sources?.[0]?.url} className="icon-link" aria-label={`${t.links} · ${localized(item.title,lang)}`}><ArrowUpRight size={19} /></External>
        </article>)}
        {!filtered.length && <p>{t.noCredits}</p>}
      </div>
      {filtered.length > creditLimit && <Button className="line-button expand-button" onClick={() => setShowCredits(!showCredits)}>{showCredits ? t.showLess : `${t.showAll} (${filtered.length})`}</Button>}
    </PortfolioSection>,

  };

  return <div id="top" className={`site ${previewMode ? (interactive ? 'editing-interactive' : 'editing') : ''} ${motion ? '' : 'motion-off'}`} style={siteVariables(data.theme)} data-selected-edit-key={selected || undefined} onClickCapture={selectElement}>
    {previewMode && selected && /^[\w.-]+$/.test(selected) && <style>{`.editing [data-edit-key="${selected}"]{outline:2px solid var(--accent);outline-offset:2px}`}</style>}
    <a className="skip" href="#main">{t.skip}</a>
    <header className="topbar">
      <div className="site-width header-inner">
        <a className="brand" href="#top" aria-label={t.back} {...edit('brand')}><Mark /><span>{copy('name')}</span></a>
        <nav className="primary-nav" aria-label={t.navigation} {...edit('nav')}>
          {actualSections.map((id) => {
            const label = copy(navLabels[id]);
            return <a key={id} href={`#${id}`} aria-current={selected === id ? 'location' : undefined}>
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
      <section className="hero" aria-labelledby="hero-name" {...edit('hero')}>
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
      </section>
      {actualSections.map((id) => <React.Fragment key={id}>{content[id]}</React.Fragment>)}
    </main>
    <footer className="footer" {...edit('footer')}>
      <div className="site-width footer-inner">
        <div><Mark /><span>{copy('footer')}</span></div>
        <div>
          <External href={data.links.orcid}>ORCID<ArrowUpRight size={15}/></External>
          <a href="#top">{t.back}<ArrowUp size={15}/></a>
        </div>
      </div>
    </footer>
  </div>;
}

const previewSession = new URLSearchParams(location.search).get('session');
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
    loadContent().then((initial) => { if (!hasPreview) setData(initial); }).catch(() => {
      if (hasPreview) return;
      setError('The portfolio could not load. / 無法載入作品集。');
      notifyPreview('lbw-preview-error');
    });
    return () => window.removeEventListener('message', receive);
  }, []);
  if (error) return <main className="loading"><p>{error}</p><a href={baseURL.href}><ArrowLeft size={16} /> Reload / 重新載入</a></main>;
  if (!data) return <p className="loading" role="status">Loading portfolio…</p>;
  const site = <Site data={data} interactive={interactive} touchPreview={touchPreview} />;
  return previewMode ? <PreviewBoundary data={data}>{site}</PreviewBoundary> : site;
}

createRoot(document.querySelector('#root')).render(<App />);
