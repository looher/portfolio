import {baseURL} from './shared.js';

// Only the Mac review server adds this marker. Static deployments never poll.
export const localRevision=globalThis.document?.documentElement?.dataset.localRevision;
export const localEditor=!!localRevision && location.hostname==='127.0.0.1';

export async function editorState(save){
  const response=await fetch(new URL('__editor',baseURL),{
    method:save?'POST':'GET',cache:'no-store',
    headers:{'X-Local-Editor':'1','Content-Type':'application/json'},
    body:save?JSON.stringify(save):undefined
  });
  if(!response.ok)throw Error((await response.text()).slice(0,160)||'請檢查本機服務');
  return response.json();
}

// A small revision check also works when a phone wakes up after going offline.
// Keep the current site mounted so a save doesn't reset the scroll or dialog.
export function followLocalChanges(revision,refresh) {
  if(!revision)return;
  let running=false,closed=false;
  const check=async()=>{
    if(closed||running||document.hidden)return;
    running=true;
    try{
      const response=await fetch(new URL('__revision',baseURL),{cache:'no-store',signal:AbortSignal.timeout(4500)});
      if(!response.ok||closed)return;
      const next=await response.text();
      if(next!==revision && !closed && await refresh(next)!==false)revision=next;
    }catch{ /* Keep the last good view and retry when the server returns. */ }
    finally{running=false}
  };
  const timer=setInterval(check,850);
  window.addEventListener('pageshow',check);
  document.addEventListener('visibilitychange',check);
  check();
  return ()=>{closed=true;clearInterval(timer);window.removeEventListener('pageshow',check);document.removeEventListener('visibilitychange',check)};
}
