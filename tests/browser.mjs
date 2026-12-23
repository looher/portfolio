// Runs on the production preview only. Pass an existing Ego page from the CLI.
import assert from 'node:assert/strict';

export async function regression(page,port=4197) {
  const base = 'http://127.0.0.1:'+Number(port)+'/';
  const settle = () => page.evaluate(async()=>{
    await new Promise(requestAnimationFrame);
    await document.fonts.ready;
    for(let i=0;i<4;i++) await new Promise(requestAnimationFrame);
  });
  const waitForSite = async()=>{await page.waitForSelector('.site h1');await settle();};
  const resize = async width=>{
    await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:width<610?844:900,deviceScaleFactor:1,mobile:width<1024});
    await page.cdp('Emulation.setTouchEmulationEnabled',{enabled:width<1024});
  };
  const anchor = async id=> {
    await settle();
    const delta = await page.evaluate(key=>document.getElementById(key).getBoundingClientRect().top-document.querySelector('header').offsetHeight,id);
    assert.equal(await page.evaluate(()=>location.hash),'');
    assert.ok(Math.abs(delta)<2,'anchor offset '+delta);
  };
  let count=0;
  try {
    for (const width of [320,340,341,361,375,390,420,421,519,520,521,575,576,610,611,768,850,851,1023,1024,1440,1513,1886,3840]) {
      await resize(width);
      await page.goto(base+'?width='+width);
      await waitForSite();
      for (const lang of ['English','简体中文','繁體中文']) {
        await page.click('button[aria-label="'+lang+'"]');
        await settle();
        const result = await page.evaluate(()=>{
          const box=e=>e.getBoundingClientRect(), all=s=>[...document.querySelectorAll(s)];
          const reference=getComputedStyle(document.querySelector('.hero-actions .solid-button'));
          const mismatched=all('.section-download,.expand-button').filter(e=>{
            const style=getComputedStyle(e);
            return ['fontSize','fontFamily','fontWeight'].some(k=>style[k]!==reference[k]);
          });
          const headings=all('.section-title-link');
          const plainLinks=headings.length===3 && headings.every(a=>a.href && !a.querySelector('svg'));
          const height=box(document.querySelector('.hero-actions .solid-button')).height;
          const downloads=all('.section-download');
          const downloadsFit=height>=44 && downloads.length===2 &&
            [...downloads,...all('.expand-button')].every(e=>Math.abs(box(e).height-height)<.5) &&
            downloads.every(e=>{
              const title=box(e.parentNode.querySelector('h2')),button=box(e);
              if(button.top>=title.bottom) return true;
              if(button.left<title.right) return false;
              if(document.documentElement.dataset.locale==='en' && innerWidth<1024){
                const heading=e.parentNode.querySelector('h2'),range=document.createRange();
                range.selectNodeContents(heading.querySelector('.link-ink'));
                const right=Math.max(...Array.from(range.getClientRects(),r=>r.right));
                const gap=parseFloat(getComputedStyle(e.parentNode).columnGap);
                if(Math.abs(button.left-right-gap)>1)return false;
                if(title.height>button.height*1.2){
                  return Math.abs(title.bottom-parseFloat(getComputedStyle(heading).fontSize)*.115-button.bottom)<1;
                }
              }
              return innerWidth>=1024 || Math.abs(title.top+title.bottom-button.top-button.bottom)<3;
            });
          const arrowsOK=all('.project').every(card=>{
            const arrows=card.querySelectorAll('.preview-arrow');
            if(card.querySelectorAll('.preview-thumbnails button').length<2)return arrows.length===0;
            if(arrows.length!==2)return false;
            if(matchMedia('(hover:hover) and (pointer:fine)').matches && !card.closest('[data-mobile-device],[data-preview-touch]'))return true;
            return getComputedStyle(card.querySelector('.preview-controls')).opacity==='1' &&
              [...arrows].every(a=>box(a).width>=44 && box(a).height>=44 && getComputedStyle(a).pointerEvents==='auto');
          });
          const rowsOK=all('.preview-thumbnails').every(strip=>{
            const rows=[];
            for(const button of strip.querySelectorAll('button')){
              const {top,left}=box(button);
              if(!rows.length || top>rows.at(-1).top+1) rows.push({top,left,count:1});
              else {
                const row=rows.at(-1);
                if(Math.abs(row.top-top)>1 || left<=row.left)return false;
                row.left=left;row.count++;
              }
            }
            return rows.length<2 || (rows[0].count<=rows[1].count && rows.slice(1).every(r=>r.count===rows[1].count));
          });
          const rects=all('.project').map(box);
          const outside=all('header button,nav a,.section-download,.section h2,.project-caption,.hero h1').filter(e=>box(e).right>innerWidth+1||box(e).left< -1||e.scrollWidth>e.clientWidth+1);
          const overlap=rects.some((r,i)=>rects.slice(i+1).some(t=>Math.min(r.right,t.right)-Math.max(r.left,t.left)>1&&Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top)>1));
          return { arrowsOK,rowsOK,plainLinks,downloadsFit,mismatched:mismatched.map(e=>e.textContent),outside:outside.map(e=>e.textContent),overlap,tappable:all('.language-picker button').every(e=>box(e).width>=24),lang:document.querySelector('.language-picker [aria-pressed=true]').ariaLabel };
        });
        assert.deepEqual(result,{arrowsOK:true,rowsOK:true,plainLinks:true,downloadsFit:true,mismatched:[],outside:[],overlap:false,tappable:true,lang},width+' '+lang+' '+JSON.stringify(result));
        count++;
      }
    }
    for (const w of [390,768,1440]) {
      await resize(w);
      for (const id of ['cv','credits','work']) {
        await page.goto(base+'?direct='+w+id+'#'+id);
        await waitForSite();await anchor(id);
      }
      for (const lang of ['English','简体中文','繁體中文']) {
        await page.click('button[aria-label="'+lang+'"]');await anchor('work');
      }
    }
    const num = await page.evaluate(()=>document.querySelectorAll('.project').length);
    if(await page.evaluate(()=>!!document.querySelector('#work .expand-button'))) {
      await page.focus('#work .expand-button');await page.keyboard.press('Enter');await settle();
      assert.ok(await page.evaluate(n=>document.activeElement===document.querySelectorAll('.project-trigger')[n],num));
    }
    console.log('PASS',count,'layouts, 18 anchor/language checks, keyboard expansion');
  } finally {
    await page.cdp('Emulation.clearDeviceMetricsOverride');
    await page.cdp('Emulation.setTouchEmulationEnabled',{enabled:false});
  }
}

// Browser zoom can leave the layout viewport unchanged. Check the visible
// rectangle after the resize event has propagated, including at fractional zoom.
export async function viewerRegression(page,port=4197) {
  const dimensions=[[1886,868],[1920,1080],[3840,2160],[1440,760],[1024,700],
    [820,1180],[390,844],[320,568],[844,390],[560,280],[360,640]];
  const controls=['.viewer-next','.viewer-prev','.viewer-close','.viewer-tools',
    '.viewer-zoom-in','.viewer-zoom-out','.viewer-stage img'];
  try {
    await page.goto('http://127.0.0.1:'+Number(port)+'/work/figma-4/');
    await page.click('.detail-open');
    await page.waitForSelector('.viewer-stage img');
    for (const [width,height] of dimensions) {
      await page.cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:false});
      for(const scale of [1,1.17,1.5,2]){
        await page.cdp('Emulation.setPageScaleFactor',{pageScaleFactor:scale});
        const errors=await page.evaluate(async selectors=>{
          const v=visualViewport;
          const next=()=>new Promise(requestAnimationFrame);
          for(let i=0;i<60;i++){
            await next();
            const box=document.querySelector('.viewer').getBoundingClientRect();
            if(Math.abs(box.width-v.width)<1 && Math.abs(box.height-v.height)<1) break;
          }
          await next();
          return selectors.filter(s=>{
            const b=document.querySelector(s).getBoundingClientRect();
            return !b.width || !b.height || b.left<v.offsetLeft-1 || b.top<v.offsetTop-1 ||
              b.right>v.width+v.offsetLeft+1 || b.bottom>v.height+v.offsetTop+1;
          });
        },controls);
        assert.deepEqual(errors,[],[width,height,scale,...errors].join(' '));
      }
    }
    console.log('PASS',dimensions.length*4,'viewer sizes');
  } finally {
    await page.cdp('Emulation.setPageScaleFactor',{pageScaleFactor:1});
    await page.cdp('Emulation.clearDeviceMetricsOverride');
  }
}

// Exercise the actual pointer targets. The thumbnail buttons sit above the card
// link and desktop hover makes the image itself a separate pointer target.
export async function navigationRegression(page,port=4197) {
  const base='http://127.0.0.1:'+Number(port)+'/';
  const wait=selector=>page.waitForSelector(selector);
  const select=async selector=>{
    const point=await page.evaluate(async selector=>{
      const el=document.querySelector(selector);
      el.scrollIntoView({block:'center',behavior:'instant'});
      await document.fonts.ready;
      await new Promise(resolve=>setTimeout(resolve,240));
      const box=el.getBoundingClientRect();
      return {x:box.left+box.width/2,y:box.top+box.height/2};
    },selector);
    await page.mouse.click(point.x,point.y);
  };
  const first='.project:first-child ';
  const title=first+'.project-caption h3',image=first+'.project-media-clip';
  const detail=async url=>{
    await wait('.work-page h1');
    assert.equal(await page.evaluate(()=>location.href),url);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.return-links a')].map(a=>a.href)),[base+'work/']);
    assert.equal(await page.evaluate(()=>!!document.querySelector('.home-button,[role="dialog"]')),false);
  };
  await page.goto(base);await wait('.hero');
  for(const section of ['work','cv','credits']){
    const heading='#'+section+' .section-heading h2 a';
    assert.equal(await page.evaluate(s=>document.querySelector(s).href,heading),base+section+'/');
    await select(heading);await wait('#'+section+' .section-heading h1');
    assert.equal(await page.evaluate(()=>location.href),base+section+'/');
    assert.equal(await page.evaluate(()=>!!document.querySelector('.section-heading h1 a')),false);
    await page.click('.home-button');await wait('.hero');
  }
  await select(image);await wait('.project-permalink');
  assert.equal(await page.evaluate(()=>location.href),base);
  const url=await page.evaluate(()=>document.querySelector('.project-permalink').href);
  await page.click('.project-permalink');await detail(url);
  for(const target of [title,image]){
    await page.click('.return-links a');await wait('#works-grid .project');
    assert.equal(await page.evaluate(()=>location.href),base+'work/');
    assert.equal(await page.evaluate(()=>document.querySelector('.return-links .home-button').href),base);
    const links=await page.evaluate(()=>[...document.querySelectorAll('#works-grid .project')].map(card=>{
      const main=card.querySelector('.project-trigger'),photo=card.querySelector('.project-media-clip');
      return main.href===photo.href && !main.hasAttribute('aria-haspopup') && main.pathname.startsWith('/work/');
    }));
    assert.ok(links.length>0 && links.every(Boolean));
    await select(target);await detail(url);
  }
  await page.click('.primary-nav a[href$="/cv/"]');await wait('#cv .timeline');
  await page.click('.primary-nav a[href$="/credits/"]');await wait('#credits .credit-list');
  await page.click('.home-button');await wait('.hero');
  assert.equal(await page.evaluate(()=>location.href),base);
}
