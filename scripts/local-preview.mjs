// Local review only. This process never contacts GitHub. The LAN listener
// has no editor endpoints, and only serves the current public projection.
import { createServer } from 'node:http';
import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { dirname,join,resolve,extname,sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReadStream,existsSync,mkdirSync,readFileSync,realpathSync,renameSync,statSync,writeFileSync,unlinkSync } from 'node:fs';
import { checkContent } from '../src/content.js';
import { preparePublishing } from '../src/prepare-content.js';
import { staticPages } from '../src/static-pages.js';
import { equalContent,mergeContent } from '../src/merge-content.js';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const docs=join(repo,'docs'),source=join(repo,'public/content/site.json');
const storage=resolve(repo,'../本地编辑记录'),latest=join(storage,'当前草稿.json');
const read=file=>readFileSync(file,'utf8');
const json=v=>JSON.stringify(v,null,2)+'\n';
const digest=v=>createHash('sha256').update(v).digest('hex');
const localHost='127.0.0.1:'+Number(process.env.PORT || 4286);
const adminOrigin='http://'+localHost;
const template=read(join(docs,'index.html'));
const backup=(data,baseline)=>({format:'portfolio-draft-v2',exportedAt:new Date().toISOString(),data,baseline});
const allowedAsset=/^(?:media\/uploads\/[a-f0-9]{32}\.(webp|jpg|png|avif|gif)|downloads\/uploads\/[a-f0-9]{32}\.pdf)$/;
function atomic(file,bytes){
  mkdirSync(dirname(file),{recursive:true});
  const temp=file+'.'+randomUUID()+'.tmp';
  try{writeFileSync(temp,bytes,{flag:'wx',mode:0o600});renameSync(temp,file)}
  finally{if(existsSync(temp))unlinkSync(temp)}
}
function snapshot(value){
  const file=join(storage,'历史',new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8)+'.json');
  atomic(file,json(value));
}
function state(data,content){
  const pages=staticPages(template,content);
  const revision=digest(JSON.stringify([data,content]));
  return {data,content,pages,revision};
}
const original=checkContent(JSON.parse(read(source)));
let current=state(original,original);
if(existsSync(latest)){
  const stored=JSON.parse(read(latest));
  const combined=mergeContent(stored.baseline,stored.data,original);
  if(combined.conflicts.length)throw Error('本機草稿與檔案有衝突，已保留兩份資料。請先比對「本地编辑记录/当前草稿.json」。');
  current=state(checkContent(combined.content),original);
}
let sourceHash=digest(read(source));
function editor(){return {revision:current.revision,data:current.data,baseline:current.content}}
function savePublic(next){
  // Stage public assets first. Private-only rows never enter the published JSON.
  const changes=new Map([[source,json(next.content)],[join(docs,'content/site.json'),json(next.content)],
    [join(repo,'public/sitemap.xml'),next.pages.get('sitemap.xml')]]);
  for(const [key,value] of next.pages)changes.set(join(docs,key),value);
  for(const key of current.pages.keys())if(!next.pages.has(key))changes.set(join(docs,key),null);
  changes.set(latest,json(backup(next.data,next.content)));
  const undo=[];
  try{
    for(const [file,text] of changes){
      const old=existsSync(file)?read(file):null;
      if(text===old)continue;
      if(text===null)unlinkSync(file);else atomic(file,text);
      undo.push([file,old]);
    }
  }catch(error){
    for(const [file,text] of undo.reverse())if(text===null)unlinkSync(file);else atomic(file,text);
    throw error;
  }
  sourceHash=digest(read(source));current=next;
}
let saving=false, pendingSaves=0, stopping=false;
const stopKey=randomBytes(24).toString('hex');
const stopFile=join(storage,'服务识别-'+localHost.split(':')[1]+'.txt');
const conflict='另一個分頁或本機檔案已有更新。這次未覆蓋，請先匯出本頁草稿，再重載並匯入合併。';
async function save(payload){
  if(saving||payload.revision!==current.revision)throw Error(conflict);
  saving=true;
  try{
    const draft=checkContent(payload.data);
    const {content,files}=await preparePublishing(draft);
    if(digest(read(source))!==sourceHash)throw Error(conflict);
    for(const [key,base64] of files){
      if(!allowedAsset.test(key))throw Error('圖片或文件路徑無效');
      const bytes=Buffer.from(base64,'base64');
      for(const root of [join(repo,'public'),docs]){
        const file=join(root,key);
        if(!existsSync(file))atomic(file,bytes);
        else if(!readFileSync(file).equals(bytes))throw Error('同名檔案不一致，已停止儲存');
      }
    }
    // Store file references instead of duplicating public base64 data in each backup.
    const projects=new Map(content.projects.map(p=>[p.id,p]));
    for(const row of draft.projects){
      const publicRow=projects.get(row.id);
      if(!publicRow)continue;
      for(const key of ['image','gallery','imageSets','slug']){
        if(publicRow[key]===undefined)delete row[key];else row[key]=publicRow[key];
      }
    }
    draft.links=content.links;
    const next=state(draft,content);
    if(!equalContent(current.data,draft)||!equalContent(current.content,content)||!existsSync(latest)){
      snapshot(backup(current.data,current.content));
      savePublic(next);
    }
    return editor();
  }finally{saving=false}
}
const icons=new Set(['favicon.ico','favicon-32x32.png','favicon-96x96.png','apple-touch-icon.png']);
const types={ico:'image/x-icon',html:'text/html',js:'text/javascript',css:'text/css',woff2:'font/woff2',json:'application/json',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',svg:'image/svg+xml',gif:'image/gif',avif:'image/avif',pdf:'application/pdf',txt:'text/plain',xml:'application/xml'};
const ipNum=s=>s.split('.').reduce((a,o)=>a*256+Number(o),0)>>>0;
function listener(host,prefix,lan){
  const desktop=!lan;
  return createServer(async(req,res)=>{
    const reply=(code,body='',type='text/plain')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8'});res.end(body)};
    const fail=()=>reply(404);
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Robots-Tag','noindex');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"frame-ancestors 'self'");
    try{
      if(req.headers.host!==host)return fail();
      if(lan&&((ipNum(req.socket.remoteAddress)^ipNum(lan.address))&ipNum(lan.netmask)))return fail();
      const url=new URL(req.url,'http://'+host);
      if(url.origin!=='http://'+host||!url.pathname.startsWith(prefix))return fail();
      let key=decodeURIComponent(url.pathname.slice(prefix.length));
      if(stopping)return reply(503,'服務正在停止');
      if(desktop&&key==='__stop'&&req.method==='POST'&&req.headers.origin===adminOrigin&&
          req.headers['x-local-editor']==='1'&&req.headers['x-stop-key']===stopKey){
        if(saving||pendingSaves)return reply(409,'正在儲存，請稍後再試');
        stopping=true;
        clearTimeout(expiry);
        res.once('finish',()=>{
          local.close();
          phone?.close();
          phone?.closeAllConnections();
          setTimeout(()=>local.closeAllConnections(),500).unref();
        });
        return reply(200,'已停止');
      }
      if(desktop&&key==='__phone'&&req.method==='POST'&&req.headers.origin===adminOrigin&&req.headers['x-local-editor']==='1'){
        startMobile();
        return reply(200);
      }
      if(desktop&&key==='__editor'){
        if(req.headers['x-local-editor']!=='1'||(req.headers.origin&&req.headers.origin!==adminOrigin))return fail();
        if(req.method==='GET')return reply(200,JSON.stringify(editor()),'application/json');
        if(req.method!=='POST'||req.headers.origin!==adminOrigin||req.headers['content-type']!=='application/json')return fail();
        pendingSaves++;
        res.once('close',()=>{pendingSaves--});
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>220*1024*1024)return reply(413,'單次檔案過大，請分批儲存');chunks.push(chunk)}
        try{return reply(200,JSON.stringify(await save(JSON.parse(Buffer.concat(chunks).toString()))),'application/json')}
        catch(e){console.error(e.message);return reply(e.message===conflict?409:400,e.message)}
      }
      if(!['GET','HEAD'].includes(req.method))return fail();
      if(key==='__revision')return reply(200,current.revision);
      if(key==='content/site.json')return reply(200,JSON.stringify(current.content),'application/json');
      if(!key||key.endsWith('/'))key+='index.html';
      const admin=desktop&&key==='admin/index.html';
      if(admin||current.pages.has(key)){
        if(key==='sitemap.xml')return desktop?reply(200,current.pages.get(key),'application/xml'):fail();
        const html=admin?read(join(docs,key)):current.pages.get(key);
        return reply(200,html.replace('<html ','<html data-local-revision="'+current.revision+'" '),'text/html');
      }
      if((!icons.has(key)&&!/^(assets|media|licenses|downloads)\//.test(key))||key.split('/').some(s=>!s||s.startsWith('.'))||(!desktop&&key.startsWith('assets/admin-')))return fail();
      const file=realpathSync(join(docs,key)),type=types[extname(file).slice(1)];
      if(!type||!file.startsWith(docs+sep)||!statSync(file).isFile())return fail();
      res.writeHead(200,{'Content-Type':type,'Content-Length':statSync(file).size});
      if(req.method==='HEAD')return res.end();
      createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }catch{return fail()}
  });
}
let phone,expiry;
const local=listener(localHost,'/',null);
local.on('error',e=>{console.error(e.message);process.exit(1)});
local.listen(Number(localHost.split(':')[1]),'127.0.0.1',()=>{
  atomic(stopFile,stopKey+'\n');
  console.log('作品集本機服務 · node · PID '+process.pid);
  console.log('電腦 '+adminOrigin+'/');
  console.log('編輯 '+adminOrigin+'/admin/');
  startMobile();
});
function startMobile(){
  const lan=networkInterfaces().en0?.find(n=>n.family==='IPv4'&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address));
  if(!lan||process.env.DESKTOP_ONLY==='1')return;
  const port=Number(process.env.PHONE_PORT||4199),host=lan.address+':'+port;
  clearTimeout(expiry);
  if(phone?.listening && phone.address().address===lan.address){
    expireMobile(phone);
    return;
  }
  if(phone?.listening){phone.close();phone.closeAllConnections()}
  const prefix='/'+randomBytes(12).toString('hex')+'/';
  const mobile=phone=listener(host,prefix,lan);
  mobile.on('error',e=>console.error('手機服務 '+e.message));
  mobile.listen(port,lan.address,()=>{
    const url='http://'+host+prefix;
    console.log('手機 '+url);
    atomic(join(storage,'手机地址.txt'),url+'\n');
    try{writeQR(url,join(repo,'../手机预览二维码.png'))}catch(e){console.error(e.message)}
    expireMobile(mobile);
  });
}
function expireMobile(mobile){
  expiry=setTimeout(()=>{mobile.close();mobile.closeAllConnections()},7200000).unref();
}

import {createRequire} from 'node:module';
import {deflateSync,crc32} from 'node:zlib';
function writeQR(url,file){
    const require=createRequire(import.meta.url),lib=join(dirname(process.execPath),'../lib/node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode');
    const QR=require(lib),qr=new QR(-1,require(join(lib,'QRErrorCorrectLevel')).M);
    qr.addData(url);qr.make();
    const n=qr.getModuleCount(),w=(n+8)*10,raw=Buffer.alloc((w+1)*w);
    for(let y=0;y<w;y++)for(let x=0;x<w;x++){
      const i=Math.floor(y/10)-4,j=Math.floor(x/10)-4;
      raw[y*(w+1)+x+1]=i>=0&&j>=0&&i<n&&j<n&&qr.isDark(i,j)?0:255;
    }
    function u32(v){const b=Buffer.alloc(4);b.writeUInt32BE(v);return b}
    function chunk(t,b){const data=Buffer.concat([Buffer.from(t),b]);return Buffer.concat([u32(b.length),data,u32(crc32(data))])}
    atomic(file,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u32(w),u32(w),Buffer.from([8,0,0,0,0])])),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
