import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { workSlug, workPath } from '../src/work-paths.js';
import { staticPages } from '../src/static-pages.js';
globalThis.location=new URL('https://looher.art/admin/');
globalThis.window=globalThis;
const { pageUpdates, preparePublishing }=await import('../src/publish.js');
const read=path=>readFileSync(path,'utf8');
const data=JSON.parse(read('public/content/site.json'));
const shell=read('docs/index.html');
const pages=staticPages(shell,data);
const aliases=new Set(data.projects.filter(p=>!p.draft && p.id!==workSlug(p)).map(p=>'work/'+p.id+'/index.html'));

test('the generated pages have unique canonical addresses and a complete public sitemap',async()=>{
  const map=pages.get('sitemap.xml');
  const expected=4+data.projects.filter(row=>!row.draft).length;
  assert.equal(pages.size-1-aliases.size,expected);
  assert.equal(map.match(/<loc>/g).length,expected);
  assert.doesNotMatch(map.slice(map.indexOf('<urlset')),/admin|\?|#/);
  for(const [path,html] of pages) {
    assert.equal(read('docs/'+path),html,path+' out of date');
    if (path==='sitemap.xml' || aliases.has(path)) continue;
    const url='https://looher.art/'+path.replace(/index\.html$/,'');
    assert.ok(map.includes('<loc>'+url+'</loc>'));
    assert.ok(html.includes('<link rel="canonical" href="'+url+'">'));
    assert.ok(html.includes('<meta property="og:url" content="'+url+'">'));
    assert.match(html,/<meta name="description" content="[^"]+">/);
    for(const tag of ['title','description','image']) assert.ok(html.includes('property="og:'+tag+'" content="'));
    if(path==='index.html') assert.match(html,/<h1 [^>]*><span data-copy="zhHans">[^<]+<\/span>/);
    else assert.match(html,/<h1[^>]*><span data-copy="zhHans"[^>]*>[^<]+<\/span>/);
    const preload=html.match(/<link rel="preload" href="([^"]+)" as="fetch" crossorigin>/);
    assert.equal(new URL(preload[1],url).href,'https://looher.art/content/site.json');
    assert.equal(JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]).url,url);
  }
  const {width,height}=await sharp('docs/media/share.jpg').metadata();
  assert.deepEqual([width,height],[1200,630]);
  assert.match(read('docs/admin/index.html'),/noindex/);
});
test('legacy drafts and private items do not leak into HTML or sitemap',()=>{
  const copy=structuredClone(data);
  copy.projects.unshift({draft:true,id:'private',title:{en:'Unpublished example'}});
  delete copy.relations;
  const generated=staticPages(shell,copy);
  for(const html of generated.values()) assert.doesNotMatch(html,/Unpublished example|work\/private\//);
});
test('edits are escaped in metadata, markup and JSON-LD, including template substitution sequences',()=>{
  const copy=structuredClone(data);
  copy.text.name.en='Name </script><script>problem</script> $& "';
  const html=staticPages(shell,copy).get('index.html');
  assert.doesNotMatch(html,/<script>problem/);
  assert.match(html,/Name &lt;\/script&gt;&lt;script&gt;problem/);
  assert.equal(JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1]).mainEntity.name,copy.text.name.en);
});
test('editor can regenerate from a built home page and remove unpublished pages in one tree',()=>{
  assert.deepEqual(pageUpdates(shell,data,data),[]);
  const copy=structuredClone(data);
  const first=copy.projects.find(item=>!item.draft);
  first.draft=true;
  const updates=pageUpdates(shell,data,copy);
  const url=workPath(first);
  const old='docs/work/'+first.id+'/index.html';
  assert.equal(updates.find(row=>row.path===old).sha,null);
  assert.equal(updates.find(row=>row.path==='docs/'+url+'index.html').sha,null);
  for(const name of ['docs/sitemap.xml','public/sitemap.xml','docs/work/index.html']){
    assert.ok(!updates.find(row=>row.path===name).content.includes(url));
  }
  const fresh=pageUpdates(shell,copy,data).find(row=>row.path==='docs/'+url+'index.html');
  assert.ok(fresh.content.includes('../../assets/'));
});
test('legacy translations of publication titles stay out of all public pages',()=>{
  const copy=structuredClone(data);
  const paper=copy.credits.find(row=>row.kind==='publication' && !row.draft);
  if (!paper) return;
  paper.title={en:'Original paper title',zh:'不應出現的譯名',zhHans:'不应出现的译名'};
  const generated=staticPages(shell,copy);
  assert.match(generated.get('credits/index.html'),/Original paper title/);
  for(const html of generated.values()) assert.doesNotMatch(html,/不應出現的譯名|不应出现的译名/);
});
test('static navigation has one parent link, from details to collection and sections to home',()=>{
  for (const [key,html] of pages) {
    if (!key.endsWith('.html') || aliases.has(key)) continue;
    const links=[...html.matchAll(/<nav class="return-links"><a class="filter(?: home-button)?" href="([^"]+)"/g)];
    assert.equal(links.length,key==='index.html'?0:1,key);
    if (links.length) {
      const target=new URL(links[0][1],'https://looher.art/'+key);
      assert.equal(target.pathname,/^work\/[^/]+\//.test(key)?'/work/':'/',key);
    }
  }
});

test('home preloads the current public hero at the same responsive sizes as the picture',async()=>{
  const { imageSizes }=await import('../src/work-images.js');
  const copy=structuredClone(data);
  const p=copy.projects.find(p=>!p.draft);
  copy.theme.heroProject=p.id;
  p.heroArt={sources:[{width:768,src:'media/example-768.webp'},{width:1600,src:'media/example-1600.webp'}]};
  const files=staticPages(shell,copy);
  const home=files.get('index.html');
  assert.ok(home.includes('imagesrcset="./media/example-768.webp 768w, ./media/example-1600.webp 1600w"'));
  assert.ok(home.includes('imagesizes="'+imageSizes.hero+'"'));
  assert.equal(home.match(/as="image"/g)?.length,1);
  for(const [key,html] of files)if(key!=='index.html')assert.doesNotMatch(html,/imagesrcset=/);
  p.draft=true;
  assert.doesNotMatch(staticPages(shell,copy).get('index.html'),/example-768|imagesrcset=/);
  p.draft=false;
  p.heroArt.sources[0].src='media/bad" onload="alert(1)';
  assert.doesNotMatch(staticPages(shell,copy).get('index.html'),/imagesrcset=|alert\(1\)/);
});

test('preloaded fonts and critical stylesheet exist at every page depth',()=>{
  for(const [key,html] of pages) {
    if(!key.endsWith('html') || aliases.has(key))continue;
    const links=[...html.matchAll(/<link [^>]*(?:as="font"[^>]*href="([^"]+)"|href="([^"]+first-fonts-[\w-]+\.css)")/g)];
    assert.ok(links.length>=5,key);
    for(const [,a,b] of links)assert.ok(readFileSync(new URL(a||b,new URL('../docs/'+key,import.meta.url))).length>0);
  }
});

test('public work links use permanent names while old bookmarks redirect',()=>{
  const map=pages.get('sitemap.xml');
  assert.doesNotMatch(map,/work\/figma-/);
  for(const [path,html] of pages){
    if(!aliases.has(path)) assert.doesNotMatch(html,/href="[^"]*work\/figma-/);
  }
  for(const p of data.projects.filter(p=>!p.draft)){
    const name=workSlug(p);
    const path=workPath(p);
    assert.ok(pages.get(path+'index.html').includes('data-project-id="'+p.id+'"'));
    assert.ok(map.includes('https://looher.art/'+path+'</loc>'));
    if(name===p.id)continue;
    assert.match(name,/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const old=pages.get('work/'+p.id+'/index.html');
    assert.ok(old.includes('location.replace("../'+name+'/"+location.search+location.hash)'));
    assert.ok(old.includes('content="0;url=../'+name+'/"'));
    assert.ok(old.includes('rel="canonical" href="https://looher.art/'+path+'"'));
  }
});
test('a new work cannot overwrite an existing public URL',()=>{
  const copy=structuredClone(data);
  copy.projects.push({...copy.projects[0],id:'time-crystal',draft:false});
  assert.throws(()=>staticPages(shell,copy),/作品網址重複/);
});

test('editor assigns permanent names on first public save and disambiguates collisions',async()=>{
  const copy=structuredClone(data);
  const add=(en,draft=false)=>{
    const p={id:crypto.randomUUID(),title:{en},draft};
    copy.projects.push(p);
    return p;
  };
  const one=add('Silver Rain'),two=add('Sílver — Rain!'),existing=add('Time Crystal');
  const privateRow=add('Private Example',true),empty=add('');
  const {content}=await preparePublishing(copy);
  const get=p=>content.projects.find(r=>r.id===p.id);
  assert.equal(one.slug,undefined);
  assert.equal(get(one).slug,'silver-rain');
  assert.equal(get(two).slug,'silver-rain-2');
  assert.equal(get(existing).slug,'time-crystal-2');
  assert.equal(get(privateRow),undefined);
  assert.equal(get(empty).slug,undefined);
  get(empty).title.en='New Wave';
  get(one).title.en='Revised Title';
  content.projects.reverse();
  const next=(await preparePublishing(content)).content;
  const out=staticPages(shell,next);
  assert.ok(out.get('work/silver-rain/index.html').includes('Revised Title'));
  assert.ok(out.get('work/'+empty.id+'/index.html').includes('../new-wave/'));
  assert.ok(out.get('sitemap.xml').includes('/work/new-wave/'));
  assert.ok(!out.get('sitemap.xml').includes('private-example'));
  assert.ok(pageUpdates(shell,data,next).some(row=>row.path==='docs/work/silver-rain/index.html'));
});

test('boot is independent of external scripts and does not reuse a stale hero',()=>{
  const home=pages.get('index.html');
  assert.match(home,/id="prerender" class="first-view"/);
  assert.doesNotMatch(home,/<ul>|<li>|<div id="prerender" class="article"/);
  assert.doesNotMatch(home,/data:image\/webp;base64,|data-placeholder=|data-slow-hero|slowHero/);
  const recovery=home.match(/data-recovery="([\w-]+\.js)"/)[1];
  assert.ok(read('docs/assets/'+recovery).length>0);
  const changed=structuredClone(data);
  const hero=changed.projects.find(p=>p.id===changed.theme.heroProject);
  hero.draft=true;
  const fresh=staticPages(home,changed).get('index.html');
  assert.doesNotMatch(fresh,/data-placeholder=|owl-hero-/);
  assert.match(fresh,/hero-image-empty/);
  assert.match(home,/data-copy="zhHans"/);
  assert.match(home,/data-copy="zh"/);
  assert.match(home,/data-copy="en"/);
});

test('initial gallery keeps edited card geometry without promoting thumbnails to covers',()=>{
  const home=pages.get('index.html');
  assert.doesNotMatch(home,/first-works|data-reading/);
  const cards=home.split('<article class="project ').slice(1);
  const works=data.projects.filter(p=>!p.draft).slice(0,data.theme.workLimit);
  assert.equal(cards.length,works.length);
  for(const [index,p] of works.entries()){
    const card=cards[index].split('</article>')[0];
    assert.ok(card.includes('projects.'+p.id+'.row'));
    assert.ok(card.includes('--image-ratio:'));
    assert.ok(card.includes('src="./media/'));
    const thumb=p.imageSets?.[p.image]?.thumbnail;
    if(thumb)assert.ok(!card.includes(thumb));
  }
});

test('all public pages use the styled first view and keep gallery order independently of the cover',()=>{
  const active=data.projects.filter(p=>!p.draft);
  for(const [file,html] of pages){
    if(!file.endsWith('.html')||aliases.has(file))continue;
    assert.ok(html.includes('<div id="prerender" class="first-view">'),file);
    assert.equal(html,read('docs/'+file),file);
  }
  assert.equal(pages.get('work/index.html').match(/<article class="project /g).length,active.length);
  for(const p of active){
    const html=pages.get(workPath(p)+'index.html');
    const frames=[...html.matchAll(/<figure><div class="detail-open" style="--ratio:([\d.]+)">.*?<img [^>]*src="([^"]+)"/g)];
    const order=[...new Set([...(p.gallery?.includes(p.image)?[]:[p.image]),...p.gallery??[]].filter(Boolean))];
    assert.deepEqual(frames.map(m=>m[2]),order.map(src=>'../../'+(p.imageSets?.[src]?.sources?.at(-1)?.src||src)),p.id);
    assert.ok(frames.every(m=>Number(m[1])>0));
  }
  for(const [section,group,cls] of [['cv','timeline','timeline-row'],['credits','credits','credit-row']]){
    const html=pages.get(section+'/index.html');
    const rows=data[group].filter(row=>!row.draft);
    assert.equal(html.split('class="'+cls+'"').length-1,section==='credits'&&data.theme.creditLimit?Math.min(data.theme.creditLimit,rows.length):rows.length);
  }
});

test('editor generates, updates and retires the first view without exposing hidden items',async()=>{
  const draft=structuredClone(data);
  const item={...structuredClone(draft.projects[0]),id:crypto.randomUUID(),title:{en:'Test New Gallery',zh:'測試',zhHans:'测试'}};
  delete item.slug;
  draft.projects.unshift(item);
  const before=(await preparePublishing(draft)).content;
  const file='docs/work/test-new-gallery/index.html';
  const created=pageUpdates(shell,data,before).find(e=>e.path===file);
  assert.ok(created.content.includes('class="work-page"'));
  const edit=structuredClone(before);
  edit.projects[0].gallery.reverse();
  edit.projects[0].title.en='Revised <Gallery>';
  const after=(await preparePublishing(edit)).content;
  const updated=pageUpdates(shell,before,after).find(e=>e.path===file);
  assert.ok(updated.content.includes('Revised &lt;Gallery&gt;'));
  const first=after.projects[0].gallery[0];
  assert.equal(updated.content.match(/<figure>.*?<img [^>]*src="([^"]+)"/)[1],'../../'+(item.imageSets?.[first]?.sources?.at(-1)?.src||first));
  after.projects[0].draft=true;
  const hidden=(await preparePublishing(after)).content;
  assert.ok(pageUpdates(shell,before,hidden).some(e=>e.path===file&&e.sha===null));
  assert.ok(![...staticPages(shell,hidden).values()].some(page=>page.includes('test-new-gallery')));
});
