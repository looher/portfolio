// Public, read-only first paint. This runs in both the static build and the
// editor's publish projection. Never serialize the draft or runtime state.
import {aboutLabels, dictionary, languages} from './interface-labels.js';
import {localized} from './locale.js';
import {siteVariables, elementProps} from './appearance.js';
import {workPath} from './work-paths.js';
import {documentDownload} from './downloads.js';
import {heroSizes} from './hero-preload.js';

const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const locales=Object.keys(languages);
const translated=fn=>locales.map(k=>`<span data-copy="${k}">${esc(fn(k))}</span>`).join('');
const copy=v=>translated(k=>localized(v,k));
const style=vars=>esc(Object.entries(vars).filter(([,v])=>v!=null).map(([k,v])=>k+':'+v).join(';'));
const media=src=>/^media\/(?:[\w-]+\/)*[\w-]+\.(webp|jpe?g|png|gif|avif)(\?src=figma)?$/i.test(src)?'./'+src:'';
const mark='<svg class="brand-mark" viewBox="0 0 100 90" aria-hidden="true"><path d="M50 2 82 57H68L50 26 23 73h54l-4-7h14l11 19H2z"/></svg>';
export function firstView(data,projects,nav){
  const {text,theme,links}=data;
  const edit=key=>{
    const attrs=elementProps(key,data);
    return 'data-edit-key="'+key+'" style="'+style(attrs.style)+'"'+(attrs['data-hidden-element']?' data-hidden-element="true"':'');
  };
  const item=projects.find(p=>p.id===theme.heroProject);
  const set=item?.heroArt?.sources?.length?item.heroArt:item?.imageSets?.[item?.image];
  const src=media(set?.sources?.at(-1)?.src || item?.image);
  const sources=set?.sources?.every(f=>media(f.src)&&Number.isInteger(f.width)&&f.width>0)
    ? set.sources.map(f=>media(f.src)+' '+f.width+'w').join(', '):'';
  const header=nav.map(k=>`<a href="./${k}/"><span>${copy(text[{work:'navWork',cv:'navCv',credits:'navCredits'}[k]])}</span><span class="nav-label-active" aria-hidden="true">${copy(text[{work:'navWork',cv:'navCv',credits:'navCredits'}[k]])}</span></a>`).join('');
  const picker=locales.map(k=>`<button type="button" lang="${languages[k].tag}" data-language="${k}"><span>${languages[k].shortLabel}</span><span class="lang-label-active" aria-hidden="true">${languages[k].shortLabel}</span></button>`).join('');
  const hero=src?`<a class="hero-trigger" aria-label="${esc(item.title?.en)}" href="./${workPath(item)}"></a>
    <div class="hero-image" data-photo="${esc(src.slice(2))}"><img fetchpriority="high" decoding="async" alt="" ${sources?'srcset="'+esc(sources)+'" sizes="'+heroSizes+'"':''} src="${esc(src)}"></div>
    <figcaption class="mono"><span>${copy(item.title)}</span><span>${esc(item.year)}</span></figcaption>`:'<div class="hero-image hero-image-empty">'+mark+'</div>';
  const downloads=locales.map(k=>{
    const {href,title}=documentDownload(links.portfolioPdf,k,'portfolio');
    return /^downloads\/[\w/-]+\.pdf$/.test(href)?`<a data-copy="${k}" class="button solid-button section-download" ${edit('workDownload')} href="./${esc(href)}" download="${esc(title)}">${esc(localized(text.workDownloadLabel,k)||dictionary[k].workPdf)}</a>`:'';
  }).join('');
  const works=projects.slice(0,Number(theme.workLimit)||projects.length).map(p=>{
    const image=media(p.imageSets?.[p.image]?.thumbnail)||media(p.image);
    return `<a href="./${workPath(p)}">${image?'<img loading="lazy" decoding="async" fetchpriority="low" alt="" src="'+esc(image)+'">':''}<span>${copy(p.title)}</span></a>`;
  }).join('');
  return `<div class="site motion-off" style="${style(siteVariables(theme))}">
  <header class="topbar"><div class="site-width header-inner">
    <a class="brand" ${edit('brand')} href="./">${mark}<span>${copy(text.name)}</span></a>
    <nav class="primary-nav" ${edit('nav')}>${header}</nav>
    <div class="header-actions"><button type="button" class="contact-trigger" data-bio>${translated(k=>aboutLabels[k].title)}</button>
      <div class="language-picker" ${edit('language')}>${picker}</div></div>
  </div></header>
  <main class="site-width">
    <section class="hero" ${edit('hero')}><div class="hero-copy">
      <p class="hero-label mono" ${edit('heroLabel')}><span aria-hidden="true"></span>${copy(text.descriptor)}</p>
      <h1 ${edit('heroName')}>${copy(text.name)}</h1>
      <p class="hero-second-name" ${edit('heroChinese')}>${translated(k=>localized(text.name,k==='en'?'zh':'en'))}</p>
      <p class="hero-intro" ${edit('heroIntro')}>${copy(text.intro)}</p>
      <div class="hero-actions" ${edit('heroActions')}>
        <a class="button solid-button" href="./work/">${translated(k=>dictionary[k].work)}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14m-7-7 7 7 7-7"/></svg></a>
        ${/^https:\/\/orcid\.org\//.test(links.orcid)?'<a class="orcid-link" href="'+esc(links.orcid)+'">ORCID <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></a>':''}
      </div>
    </div><figure class="hero-art" ${edit('heroMark')}>${hero}</figure></section>
    <div><div class="section section-work" ${edit('workSection')}><div class="section-divider"></div><div class="section-content">
      <div class="section-heading section-heading-download"><h2 ${edit('workHeading')}><a class="section-title-link" href="./work/">${copy(text.work)}</a></h2>${downloads}</div>
      <div class="first-works" ${edit('workGrid')}>${works}</div>
    </div></div></div>
    <dialog class="first-bio"><form method="dialog"><button>${translated(k=>dictionary[k].close)}</button></form>${copy(data.about?.biography)}</dialog>
  </main></div>`;
}
