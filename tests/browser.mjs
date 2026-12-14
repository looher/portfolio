// Runs on the production preview only. Pass an existing Ego page from the CLI.
import assert from 'node:assert/strict';

export async function regression(page,port=4197) {
  const base = 'http://127.0.0.1:'+Number(port)+'/';
  const settle = () => page.evaluate(async()=>{
    await new Promise(requestAnimationFrame);
    await document.fonts.ready;
    for(let i=0;i<4;i++) await new Promise(requestAnimationFrame);
  });
  const waitForSite = async()=>{await page.waitForSelector('h1');await settle();};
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
    for (const width of [320,375,390,520,521,610,611,768,850,851,1023,1024,1440]) {
      await resize(width);
      await page.goto(base+'?width='+width);
      await waitForSite();
      for (const lang of ['English','简体中文','繁體中文']) {
        await page.click('button[aria-label="'+lang+'"]');
        await settle();
        const result = await page.evaluate(()=>{
          const box=e=>e.getBoundingClientRect(), all=s=>[...document.querySelectorAll(s)];
          const rects=all('.project').map(box);
          const outside=all('header button,nav a,.section-download,.section h2,.project-caption,.hero h1').filter(e=>box(e).right>innerWidth+1||box(e).left< -1||e.scrollWidth>e.clientWidth+1);
          const overlap=rects.some((r,i)=>rects.slice(i+1).some(t=>Math.min(r.right,t.right)-Math.max(r.left,t.left)>1&&Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top)>1));
          return { outside:outside.map(e=>e.textContent),overlap,tappable:all('.language-picker button').every(e=>box(e).width>=24),lang:document.querySelector('.language-picker [aria-pressed=true]').ariaLabel };
        });
        assert.deepEqual(result,{outside:[],overlap:false,tappable:true,lang},width+' '+lang+' '+JSON.stringify(result));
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
