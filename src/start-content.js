import {loadContent} from './shared.js';

// Live visitors only. Never retry a save, publish or editor request.
export async function startContent(signal,load=loadContent){
  for (const wait of [0,500,1600]) {
    if (wait) await new Promise(done=>setTimeout(done,wait));
    if (signal.aborted) return;
    const attempt=new AbortController();
    const abort=()=>attempt.abort();
    signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,12000);
    try {return await load(attempt.signal)}
    catch(error){if (signal.aborted) return; if(wait===1600)throw error}
    finally {clearTimeout(timer);signal.removeEventListener('abort',abort)}
  }
}
