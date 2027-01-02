// Public, read-only first paint. This runs in both the static build and the
// editor's publish projection. Never serialize the draft or runtime state.
import {aboutLabels, dictionary, languages} from './interface-labels.js';
import {localized} from './locale.js';
import {projectImages} from './content.js';
import {siteVariables, elementProps, cssNumber, validColor} from './appearance.js';
import {workPath} from './work-paths.js';
import {documentDownload} from './downloads.js';
import {heroSizes} from './hero-preload.js';

import {kinds,relationLabels,detailTitle} from './page-labels.js';
import {related} from './relations.js';
import {imageSizes} from './image-sizes.js';
import manifest from './works-manifest.json' with {type:'json'};

// Preserve author spaces at manual line breaks without trailing blanks in generated HTML.
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])).replace(/[ \t]+(?=\r?\n)/g,spaces=>Array.from(spaces,c=>c===' '?'&#32;':'&#9;').join(''));
const locales=Object.keys(languages);
const translated=fn=>locales.map(k=>`<span data-copy="${k}">${esc(fn(k))}</span>`).join('');
const copy=v=>translated(k=>localized(v,k));
const style=vars=>esc(Object.entries(vars).filter(([,v])=>v!=null).map(([k,v])=>k+':'+v).join(';'));
const media=src=>/^media\/(?:[\w-]+\/)*[\w-]+\.(webp|jpe?g|png|gif|avif)(\?src=figma)?$/i.test(src)?'./'+src:'';
const mark='<svg class="brand-mark" viewBox="0 0 100 90" aria-hidden="true"><path d="M50 2 82 57H68L50 26 23 73h54l-4-7h14l11 19H2z"/></svg>';

export function firstView(data,projects,nav,route='',project){
  const root=project?'../../':route?'../':'./';
  const section=route.split('/')[0]||'work';
  const back=route?'<nav class="return-links"><a class="filter'+(project?'':' home-button')+'" href="../">'+copy(project?data.text.work:{en:'Back to home',zh:'返回首頁',zhHans:'返回首页'})+'</a></nav>':'';

  const {text,theme,links}=data;
  const edit=(key,extra={})=>{
    const attrs=elementProps(key,data);
    return 'data-edit-key="'+esc(key)+'" style="'+style({...extra,...attrs.style})+'"'+(attrs['data-hidden-element']?' data-hidden-element="true"':'');
  };
  const item=projects.find(p=>p.id===theme.heroProject);
  const set=item?.heroArt?.sources?.length?item.heroArt:item?.imageSets?.[item?.image];
  const src=media(set?.sources?.at(-1)?.src || item?.image);
  const sources=set?.sources?.every(f=>media(f.src)&&Number.isInteger(f.width)&&f.width>0)
    ? set.sources.map(f=>media(f.src)+' '+f.width+'w').join(', '):'';
  const header=nav.map(k=>`<a href="${root}${k}/" ${route&&k===section?'aria-current="page"':''}><span>${copy(text[{work:'navWork',cv:'navCv',credits:'navCredits'}[k]])}</span><span class="nav-label-active" aria-hidden="true">${copy(text[{work:'navWork',cv:'navCv',credits:'navCredits'}[k]])}</span></a>`).join('');
  const picker=locales.map(k=>`<button type="button" lang="${languages[k].tag}" data-language="${k}"><span>${languages[k].shortLabel}</span><span class="lang-label-active" aria-hidden="true">${languages[k].shortLabel}</span></button>`).join('');
  const hero=src?`<a class="hero-trigger" aria-label="${esc(item.title?.en)}" href="./${workPath(item)}"></a>
    <div class="hero-image" data-photo="${esc(src.slice(2))}"><img fetchpriority="high" decoding="async" alt="" ${sources?'srcset="'+esc(sources)+'" sizes="'+heroSizes+'"':''} src="${esc(src)}"></div>
    <figcaption class="mono"><span>${copy(item.title)}</span><span>${esc(item.year)}</span></figcaption>`:'<div class="hero-image hero-image-empty">'+mark+'</div>';
  const downloads=locales.map(k=>{
    const {href,title}=section==='cv'?documentDownload(links.cvPdf,k,'cv'):documentDownload(links.portfolioPdf,k,'portfolio');
    return /^downloads\/[\w/-]+\.pdf$/.test(href)?`<a data-copy="${k}" class="button solid-button section-download" ${edit(section+'Download')} href="${root}${esc(href)}" download="${esc(title)}">${esc(localized(text[section+'DownloadLabel'],k)||dictionary[k][section+'Pdf'])}</a>`:'';
  }).join('');
  const mode=['equal','asymmetric'].includes(theme.columns)?theme.columns:'adaptive';
  const tags=(data.tags??[]).filter(tag=>projects.some(p=>p.tagIds?.includes(tag.id)));
  const filters=tags.length?'<div class="credit-filters work-filters" aria-hidden="true" '+edit('workFilter')+'>'+
    '<span class="filter" data-state="on">'+translated(k=>dictionary[k].all)+'</span>'+
    tags.map(tag=>'<span class="filter">'+copy(tag.title)+'</span>').join('')+'</div>':'';
  const works=(project||section!=='work'?[]:route?projects:projects.slice(0,cssNumber(theme.workLimit,0,250)||projects.length)).map(p=>{
    const layout=p.layout??{}, auto=!layout.ratio||layout.ratio==='auto';
    const wide=layout.span==='full';
    const {src:path,ratio:natural,html:photo}=frameImage(p,p.image,root,wide?imageSizes.wide:imageSizes.card,data);
    const ratio=auto?(Number.isFinite(natural)&&natural>0?natural:1.5):
      (['3:2','4:3','1:1','16:9','3:4'].includes(layout.ratio)?layout.ratio.replace(':',' / '):'3 / 2');
    const key=part=>'projects.'+p.id+'.'+part;
    const size=cssNumber(layout.titleSize,14,90);
    const frame={
      '--image-width':Math.min(cssNumber(layout.width,30,100)??100,cssNumber(data.elements?.[key('image')]?.width,15,100)??100)+'cqw',
      '--image-ratio':ratio,'--project-radius':(cssNumber(layout.radius,0,40)??cssNumber(theme.imageRadius,0,40)??8)+'px',
      '--image-x':(cssNumber(layout.x,0,100)??50)+'%','--image-y':(cssNumber(layout.y,0,100)??50)+'%',
      '--image-fit':auto||layout.fit==='contain'?'contain':'cover','--image-zoom':(cssNumber(layout.zoom,100,180)??100)/100,
      'justify-self':['start','end'].includes(layout.align)?layout.align:'center'
    };
    const align=['right','center'].includes(layout.titleAlign)?layout.titleAlign:'left';
    const count=Math.min(11,projectImages(p).length);
    const custom=elementProps(key('title'),data).style['--el-font']||['sans','mono'].includes(theme.heading);
    const title=locales.map(k=>'<span data-copy="'+k+'" class="'+(k==='en'||custom?'':'work-han')+'">'+esc(localized(p.title,k))+'</span>').join('');
    return `<article class="project ${auto?'adaptive-project':''} ${auto||layout.order==='title-first'?'title-first':''} ${wide?'project-wide':''} ${path?'':'project-without-photo'}" ${edit(key('row'))}>
      <a class="project-trigger" href="${root}${workPath(p)}" aria-label="${esc(p.title.en||p.title.zh)}"></a>
      <div class="project-frame ${auto?'project-frame-adaptive':''}" ${edit(key('image'),frame)}><div class="project-media-clip">${photo}</div></div>
      ${count?'<div class="preview-thumbnails" aria-hidden="true">'+'<span class="thumbnail-current"></span>'.repeat(count)+'</div>':''}
      <div class="project-caption" ${edit(key('meta'),{'text-align':align})}>
        <div class="mono project-meta"><span class="link-ink">${translated(k=>[localized(p.category,k),p.year].filter(Boolean).join(' / '))}</span></div>
        <div class="project-title-row" ${edit(key('title'),{'--project-title-size':size&&size+'px','--project-title-color':validColor(layout.titleColor)})}><h3>${title}</h3>${p.url?'<span class="project-arrow" aria-hidden="true"></span>':''}</div>
        ${tagList(data,p,p.category)}</div></article>`;
  }).join('');
  const intro=route?'':`    <section class="hero" ${edit('hero')}><div class="hero-copy">
      <p class="hero-label mono" ${edit('heroLabel')}><span aria-hidden="true"></span>${copy(text.descriptor)}</p>
      <h1 ${edit('heroName')}>${copy(text.name)}</h1>
      <p class="hero-second-name" ${edit('heroChinese')}>${translated(k=>localized(text.name,k==='en'?'zh':'en'))}</p>
      <p class="hero-intro" ${edit('heroIntro')}>${copy(text.intro)}</p>
      <div class="hero-actions" ${edit('heroActions')}>
        <a class="button solid-button" href="./work/">${translated(k=>dictionary[k].work)}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14m-7-7 7 7 7-7"/></svg></a>
        ${/^https:\/\/orcid\.org\//.test(links.orcid)?'<a class="orcid-link" href="'+esc(links.orcid)+'">ORCID <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg></a>':''}
      </div>
    </div><figure class="hero-art" ${edit('heroMark')}>${hero}</figure></section>
`;
  const main=project?detail(data,project,root,back):
    section!=='work'?records(data,section,edit,back,downloads,root):`<div><div class="section section-work" ${edit('workSection')}><div class="section-divider"></div><div class="section-content">
      ${back}<div class="section-heading section-heading-download">${route?`<h1 ${edit('workHeading')}>${copy(text.work)}</h1>`:`<h2 ${edit('workHeading')}><a class="section-title-link" href="./work/">${copy(text.work)}</a></h2>`}${downloads}</div>
      ${filters}<div class="projects projects-${mode}" ${edit('workGrid')}>${works}</div>
    </div></div></div>
`;
  return `<div class="site motion-off" style="${style(siteVariables(theme))}">
  <header class="topbar"><div class="site-width header-inner">
    <a class="brand" ${edit('brand')} href="${root}">${mark}<span>${copy(text.name)}</span></a>
    <nav class="primary-nav" ${edit('nav')}>${header}</nav>
    <div class="header-actions"><button type="button" class="contact-trigger" data-bio>${translated(k=>aboutLabels[k].title)}</button>
      <div class="language-picker" ${edit('language')}>${picker}</div></div>
  </div></header>
  <main class="site-width">
    ${intro}${main}
    <dialog class="first-bio"><form method="dialog"><button>${translated(k=>dictionary[k].close)}</button></form>${copy(data.about?.biography)}</dialog>
  </main>${route?`<footer class="footer" ${edit('footer')}><div class="site-width footer-inner"><div>${mark}<span>${copy(text.footer)}</span></div><div>${external(links.orcid,'ORCID'+arrow(15))}<a href="#prerender">${translated(k=>dictionary[k].back)} ↑</a></div></div></footer>`:''}</div>`;
}

function frameImage(item,path,root,sizes,data,index=null){
  const upload=item.imageSets?.[path];
  const [width,height,files]=manifest[path?.split('?')[0]]??[];
  const variants=upload?.sources??files?.map(([width,name])=>({width,src:'media/responsive/'+name}))??[];
  const url=file=>media(file)?root+file:/^https:\/\//i.test(file)?file:'';
  const src=url(upload?.sources?.at(-1)?.src)||url(path);
  const ratio=upload?upload.width/upload.height:width?width/height:data.mediaRatios?.[path];
  if(!src)return {html:'',ratio};
  const set=variants.every(f=>url(f.src)&&Number.isInteger(f.width)&&f.width>0)
    ? variants.map(f=>url(f.src)+' '+f.width+'w').join(', '):'';
  const alt=index===null?'':(path===item.image&&localized(item.alt,'en'))||detailTitle(item,'en')+' · '+(index+1);
  const img=`<img loading="${index===0?'eager':'lazy'}" decoding="async" ${index===null?'fetchpriority="low" ':''}alt="${esc(alt)}" src="${esc(src)}">`;
  const avif=files?.some(([,name])=>name.endsWith('.avif'));
  const html=set?`<picture class="work-picture"><source ${avif?'type="image/avif" ':''}srcset="${esc(set)}" sizes="${sizes}">${img}</picture>`:img;
  return {src,ratio,html};
}

const arrow=n=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>`;
const valid=url=>/^https:\/\//i.test(url);
const external=(url,html,cls='',label='')=>valid(url)?
  `<a href="${esc(url)}" class="${cls}" target="_blank" rel="noopener noreferrer" ${label?'aria-label="'+esc(label)+'"':''}>${html}</a>`:'';
const term=name=>translated(k=>dictionary[k][name]);
const relation=name=>translated(k=>relationLabels[k][name]);
const recordTitle=row=>row.kind==='publication'?esc(localized(row.title,'en')):copy(row.title);
const recordURL=row=>row.url||row.sources?.[0]?.url;
const projectLink=(p,root)=>`<a href="${root}${workPath(p)}"><span class="link-ink">${copy(p.title)}</span></a>`;

function detail(data,p,root,back){
  const radius=cssNumber(p.layout?.radius,0,40)??cssNumber(data.theme.imageRadius,0,40)??8;
  const heading=locales.map(k=>{
    const title=detailTitle(p,k);
    if(k!=='en')return `<span data-copy="${k}" class="work-han">${esc(title)}</span>`;
    const parts=title.split(' · ');
    const value=parts.length===1?esc(title):parts.map((part,i)=>'<span class="title-part">'+esc(part)+(i<parts.length-1?' ·':'')+'</span>').join(' ');
    return '<span data-copy="en">'+value+'</span>';
  }).join('');
  const meta=translated(k=>{
    const role=localized(p.role,k);
    return [[localized(p.category,k),p.year].filter(Boolean).join(' / '),role&&dictionary[k].role+' · '+role].filter(Boolean).join('   /   ');
  });
  const video=/^https:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\//i.test(p.url);
  const label=video?relation('watch'):translated(k=>dictionary[k].source??dictionary[k].links);
  const source=external(p.url,'<span class="link-ink">'+label+'</span>'+arrow(15),'project-source')||
    (p.pendingVideo?'<span class="video-pending">'+relation('pending')+'</span>':'');
  const gallery=projectImages(p).map((path,i)=>{
    const {html,ratio}=frameImage(p,path,root,imageSizes.detail,data,i);
    if(!html)return '';
    const note=i===0&&p.placeholder?'<figcaption>'+term('artNote')+'</figcaption>':'';
    return `<figure><div class="detail-open" style="--ratio:${Number.isFinite(ratio)&&ratio>0?ratio:1.5}">${html}</div>${note}</figure>`;
  }).join('');
  return `<article class="work-page" style="--project-radius:${radius}px">${back}<h1>${heading}</h1>${locales.some(k=>localized(p.summary,k))?'<p>'+copy(p.summary)+'</p>':''}
    <div class="project-info detail-meta"><span class="mono">${meta}</span>${source}</div>
    ${relations(data,p,root)}${gallery}</article>`;
}

function relations(data,p,root){
  const origin='projects.'+p.id;
  const credits=related(data,origin,'credits');
  const used=new Set([p.url,...credits.map(recordURL)].map(url=>url?.split('#:~:text=')[0]));
  const groups=[];
  function group(label,rows,render){
    if(rows.length)groups.push('<div><dt>'+label+'</dt><dd>'+rows.map(row=>'<div>'+render(row)+'</div>').join('')+'</dd></div>');
  }
  function link(title,url,info=''){
    return (external(url,'<span class="link-ink">'+title+'</span>'+arrow(15))||'<span>'+title+'</span>')+(info?'<small>'+info+'</small>':'');
  }
  for(const type of kinds)group(term(type),credits.filter(row=>row.kind===type),row=>
    link(recordTitle(row),recordURL(row),translated(k=>[row.period||row.year,localized(row.venue,k),type==='publication'&&localized(row.role,k)].filter(Boolean).join(' · '))));
  group(relation('timeline'),related(data,origin,'timeline').filter(row=>!used.has(row.url)&&!credits.some(c=>c.period&&c.period===row.date)),
    row=>link(copy(row.title),row.url,esc(row.date)));
  group(relation('works'),related(data,origin,'projects'),row=>projectLink(row,root));
  group(relation('sources'),(p.sources||[]).filter(s=>valid(s.url)&&!used.has(s.url)),s=>
    link(translated(k=>localized({en:s.label,zh:s.labelZh},k)||dictionary[k].links),s.url));
  return groups.length?'<dl class="project-relations">'+groups.join('')+'</dl>':'';
}

function tagList(data,row,exclude){
  const tags=data.tags.filter(tag=>row.tagIds?.includes(tag.id));
  return locales.map(k=>{
    const items=tags.map(t=>localized(t.title,k)).filter(v=>v&&v!==localized(exclude,k));
    return items.length?`<ul data-copy="${k}" class="record-tags">${items.map(v=>'<li>'+esc(v)+'</li>').join('')}</ul>`:'';
  }).join('');
}

function records(data,section,edit,back,downloads,root){
  const cv=section==='cv',group=cv?'timeline':'credits';
  const items=data[group].filter(row=>!row.draft);
  function render(row){
    const key=group+'.'+row.id;
    const works=related(data,key,'projects');
    const more=works.length?`<details class="record-works"><summary class="record-toggle">▸ ${relation('works')} (${works.length})</summary><div class="record-items">${works.map(p=>projectLink(p,root)).join('')}</div></details>`:'';
    const title=recordTitle(row),url=cv?row.url:recordURL(row);
    const heading=external(url,title,'record-title-link')||title;
    const icon=href=>external(href,arrow(19),'icon-link',localized(row.title,'en'));
    const tags=tagList(data,row);
    if(!cv)return `<article class="credit-row" ${edit(key+'.row')}><div class="record-year mono">${esc(row.year)}</div>
      <div><h3 ${edit(key+'.title')}>${heading}</h3><p>${translated(k=>[row.period,localized(row.venue,k),localized(row.role,k)].filter(Boolean).join(' · '))}</p>${tags}${more}</div>${icon(url)}</article>`;
    const links=[url,...(row.sources||[]).map(s=>s.url).filter(u=>u!==url)].map(icon).join('');
    const note=locales.some(k=>localized(row.description,k))?'<p class="record-note">'+copy(row.description)+'</p>':'';
    return `<div class="timeline-row" ${edit(key+'.row')}><div class="mono record-year">${esc(row.date)}</div>
      <div><h4 ${edit(key+'.title')}>${heading}</h4><p>${copy(row.place)}</p>${note}${tags}${more}</div>${links?'<div class="timeline-links">'+links+'</div>':''}</div>`;
  }
  const categories=(cv?['experience','education','project','skills']:kinds).filter(kind=>items.some(row=>row.kind===kind));
  const list=cv?`<div class="timeline" ${edit('cvList')}>${categories.map(kind=>
    '<div class="timeline-block"><h3 class="mono timeline-label">'+term(kind)+'</h3><div>'+items.filter(r=>r.kind===kind).map(render).join('')+'</div></div>').join('')}</div>`:
    `<div class="credit-filters" ${edit('creditsFilter')}>${['all',...categories].map(k=>'<span class="filter"'+(k==='all'?' data-state="on"':'')+'>'+term(k)+'</span>').join('')}</div>
    <div class="credit-list" ${edit('creditsList')}>${items.slice(0,cssNumber(data.theme.creditLimit,0,250)||items.length).map(render).join('')}</div>`;
  return `<section class="section section-${section}" ${edit(section+'Section')}><div class="section-divider"></div><div class="section-content">${back}
    <div class="section-heading${cv?' section-heading-download':''}"><h1 ${edit(section+'Heading')}>${copy(data.text[section])}</h1>
    ${cv?downloads:external(data.links.orcid,'ORCID'+arrow(16),'inline-link orcid-section')}</div>${list}</div></section>`;
}
