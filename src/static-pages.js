import { firstView } from './first-view.js';
// Shared by the local build and the browser editor. All dynamic text is escaped.
// Route keys use stable record IDs, so renaming a work never breaks its URL.
import { workPath, workSlug } from './work-paths.js';
import { heroPreload } from './hero-preload.js';
const origin='https://looher.art/';
const image=origin+'media/share.jpg';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=text=>String(text??'').replace(/\s+/g,' ').trim();
const english=value=>plain(value?.en || value?.zh || value?.zhHans);
const join=parts=>parts.filter(Boolean).join(' · ');
const both=value=>join([...new Set([english(value),plain(value?.zh || value?.zhHans)])]);

const link=(href,text)=>'<a href="'+esc(href)+'">'+esc(text)+'</a>';
const publicRows=rows=>rows.filter(row=>!row.draft);
function brief(text) {
  const clean=plain(text);
  return clean.length>165 ? clean.slice(0,162).replace(/\s+\S*$/,'')+'…' : clean;
}

export function staticPages(template,data) {
  if (!template.includes('<!--metadata-->') || !template.includes('<!--content-->')) throw Error('缺少靜態網頁範本，請重新建置網站。');
  const {text,links}=data;
  const projects=publicRows(data.projects);
  const names=[...new Set([english(text.name),text.name.zh,text.name.zhHans].filter(Boolean))];
  const name=names.join(' ');
  const intro=english(text.intro);
  const files=new Map(),urls=[];
  const nav=[...new Set([...data.sections,'work','cv','credits'])].filter(id=>['work','cv','credits'].includes(id));
  function page(path,title,description,type,project) {
    const projectId=project?.id;
    const root=path?'../'.repeat(path.split('/').length-1):'./';
    const canonical=origin+path;
    const url=esc(canonical),heading=esc(title),desc=esc(brief(description));
    const structured={'@context':'https://schema.org','@type':type,url:canonical,name:title,description:brief(description),image,
      ...(type==='ProfilePage'?{mainEntity:{'@type':'Person',name:names[0],alternateName:names.slice(1),url:origin,
        ...(links.orcid?.startsWith('https://orcid.org/')?{sameAs:[links.orcid]}:{})}}:{})};
    const meta=[
      '<title>'+heading+'</title>',
      '<link rel="preload" href="'+root+'content/site.json" as="fetch" crossorigin>',
      ...(!path ? heroPreload(projects.find(item=>item.id===data.theme.heroProject)) : []),
      '<meta name="description" content="'+desc+'">',
      '<link rel="canonical" href="'+url+'">',
      '<meta property="og:url" content="'+url+'">',
      '<meta property="og:type" content="website">',
      '<meta property="og:site_name" content="'+esc(name)+'">',
      '<meta property="og:title" content="'+heading+'">',
      '<meta property="og:description" content="'+desc+'">',
      '<meta property="og:image" content="'+image+'">',
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:image:alt" content="'+esc(both(text.name)+' · '+english(text.descriptor))+'">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<script type="application/ld+json">'+JSON.stringify(structured).replaceAll('<','\\u003c')+'</script>'
    ].join('\n    ');
    const body=firstView(data,projects,nav,path,project);
    const html=template.replace(/<html lang="en"[^>]*>/,'<html lang="en" data-root="'+root+'" data-page="'+esc(path.slice(0,-1))+'"'+(projectId?' data-project-id="'+esc(projectId)+'"':'')+'>')
      .replace(/(src|href)="\.\/(assets|media)\//g,'$1="'+root+'$2/')
      .replace(/href="\.\/(favicon\.ico|favicon-(?:32x32|96x96)\.png|apple-touch-icon\.png)"/g,'href="'+root+'$1"')
      .replace(/<!--metadata-->[\s\S]*?<!--end-metadata-->/,()=>'<!--metadata-->\n    '+meta+'\n    <!--end-metadata-->')
      .replace(/<!--content-->[\s\S]*?<!--end-content-->/,()=>'<!--content-->\n    <div id="prerender" class="first-view">'+body+'</div>\n    <!--end-content-->');
    if (files.has(path+'index.html')) throw Error('作品網址重複 '+path);
    files.set(path+'index.html',html);
    urls.push(canonical);
  }
  const bio=english(data.about?.biography?.en ? {en:data.about.biography.en.split('\n')[0]} : data.about?.biography);
  page('',name+' | '+english(text.descriptor),name+' — '+intro,'ProfilePage');
  page('work/',both(text.work)+' | '+name,english(text.name)+' — selected artworks, graphic design and video. '+intro,'CollectionPage');
  page('cv/',both(text.cv)+' | '+name,bio || name+' — education, exhibitions and professional experience.','ProfilePage');
  page('credits/',both(text.credits)+' | '+name,name+' — publications, exhibitions, creative roles and awards. Browse original exhibition pages and research papers.','CollectionPage');
  for(const p of projects) {
    if (!/^[\w-]+$/.test(p.id)) throw Error('作品 ID 有誤');
    const label=both(p.title),subtitle=join([p.year,english(p.category),english(p.role)]);
    page(workPath(p),label+' | '+name,join([english(p.title),english(text.name),subtitle,english(p.summary)]),'WebPage',p);
    // Static hosting: retain old bookmarks without adding duplicate sitemap entries.
    if (workSlug(p)!==p.id) {
      const old='work/'+p.id+'/index.html';
      if (files.has(old)) throw Error('作品網址重複 '+old);
      const target='../'+encodeURIComponent(workSlug(p))+'/';
      const canonical=origin+workPath(p);
      files.set(old,'<!doctype html><html lang="en"><head><meta charset="utf-8">'+
        '<title>'+esc(label)+'</title><link rel="canonical" href="'+canonical+'">'+
        '<meta property="og:url" content="'+canonical+'"><meta property="og:title" content="'+esc(label)+'">'+
        '<meta property="og:image" content="'+image+'">'+
        '<script>location.replace('+JSON.stringify(target)+'+location.search+location.hash)</script>'+
        '<noscript><meta http-equiv="refresh" content="0;url='+target+'"></noscript>'+
        '</head><body>'+link(target,label)+'</body></html>');
    }
  }
  files.set('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
    urls.map(url=>'  <url><loc>'+esc(url)+'</loc></url>').join('\n')+'\n</urlset>\n');
  return files;
}
