import { observeCards } from './card-grid.js';
// Inlined into built pages, so recovery does not depend on the failed module.
(() => {
  const root=document.documentElement;
  const state=root.dataset;
  if(window===window.parent)state.decodeHero='';
  const failure=()=>{ if(state.boot==='loading') state.fallback=''; };
  const lang=key=>{
    state.locale=key;
    root.lang={zhHans:'zh-Hans',zh:'zh-Hant',en:'en'}[key];
    document.querySelectorAll('[data-language]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.language===key));
  };
  function bind(){
    const view=document.querySelector('.first-view');
    if (!view) return;
    lang(state.locale);
    const grid=view.querySelector('.projects-adaptive');
    const disconnect=observeCards(grid,'adaptive');
    if(disconnect){
      const removal=new MutationObserver(()=>{
        if(!view.isConnected){disconnect();removal.disconnect()}
      });
      removal.observe(view.parentNode,{childList:true});
    }
    view.addEventListener('click',event=>{
      const key=event.target.closest('[data-language]')?.dataset.language;
      if(key){
        lang(key);
        try {localStorage.setItem('lbw.lang',key)} catch {}
      }
      if(event.target.closest('[data-bio]'))view.querySelector('dialog')?.showModal();
    });
  }
  document.addEventListener('readystatechange',()=>{if(document.readyState==='interactive')bind()});
  const entry=new URL((state.root||'./')+'assets/'+document.currentScript.dataset.recovery,location.href).href;
  let pending=false, started=false,attempted=false;
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function recover(){
    if(started||pending)return;
    pending=true;
    attempted=true;
    for(const [attempt,wait] of [500,1600].entries()){
      await pause(wait);
      if(started)break;
      // A standalone module bypasses cached failures of imported chunks too.
      try {await Promise.race([import(entry+'?try='+attempt),pause(12000)])} catch {}
    }
    pending=false;
    if(!started)failure();
  }
  window.portfolioBoot={
    claim(){
      if(started)return false;
      started=true;
      delete state.fallback;
      return true;
    }
  };
  window.addEventListener('error',({target})=>{
    if(target?.matches?.('script[type=module][src]'))recover();
    if(target?.matches?.('link[rel=stylesheet]')){
      const tries=Number(target.dataset.tries||0);
      if(tries<2){
        target.dataset.tries=tries+1;
        setTimeout(()=>{const url=new URL(target.href);url.searchParams.set('retry',tries+1);target.href=url.href},tries?1600:500);
      }
    }
    if(target?.matches?.('.project-frame img'))target.dataset.failed='';
    if(target?.matches?.('.first-view picture img'))target.closest('picture').querySelector('source')?.remove();
    if(target?.matches?.('.hero-image[data-photo] img') && window===window.parent){
      target.dataset.failed='';
      delete target.dataset.decoded;
      // React's picture already falls back to the original on source error.
      if(target.closest('picture'))return;
      const tries=Number(target.dataset.tries||0);
      if(tries>=2){
        const surface=target.closest('.hero-image');
        surface.dataset.unavailable='';
        window.addEventListener('online',()=>{
          if(!target.isConnected || target.naturalWidth)return;
          delete surface.dataset.unavailable;
          target.dataset.tries='0';
          const url=new URL(target.src);
          if(url.origin===location.origin){url.searchParams.set('retry','online');target.src=url.href}
        },{once:true});
        return;
      }
      target.dataset.tries=tries+1;
      setTimeout(()=>{
        if(!target.isConnected||target.naturalWidth)return;
        const url=new URL(target.currentSrc||target.src);
        if(url.origin!==location.origin)return;
        url.searchParams.set('retry',tries+1);
        target.removeAttribute('srcset');
        target.src=url.href;
      },tries?1600:500);
    }
  },true);
  document.addEventListener('load',({target})=>{
    if(target?.matches?.('.project-frame img'))delete target.dataset.failed;
    if(target?.matches?.('.work-page .detail-open img')){
      const ready=()=>{if(target.complete&&target.naturalWidth)target.dataset.ready=''};
      if(target.decode)target.decode().then(ready,ready);else ready();
    }
    if(target?.matches?.('.hero-image[data-photo] img') && window===window.parent){
      delete target.dataset.failed;
      const surface=target.closest('.hero-image');
      const show=()=>{
        if(!target.isConnected || !target.complete || !target.naturalWidth)return;
        target.dataset.decoded='';
        delete surface.dataset.unavailable;
      };
      if(target.decode)target.decode().then(show,show);else show();
    }
  },true);
  window.addEventListener('online',()=>{if(!started)recover()});
  // A stalled module may never dispatch error. Late copies share the claim.
  setTimeout(()=>{if(!attempted)recover()},12000);
})();
