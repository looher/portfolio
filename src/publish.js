import coverage from './font-coverage.json' with { type:'json' };
import { assertGlyphs } from './font-check.js';
import { encodeArtwork } from './upload-images.js';
import { checkContent, publicItems, projectImages } from './shared.js';
import { equalContent, mergeContent } from './merge-content.js';

const repo = 'looher/portfolio';
const database = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('lbw-portfolio-editor', 2);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts');
    if (!db.objectStoreNames.contains('credentials')) db.createObjectStore('credentials');
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
  request.onblocked = () => reject(new Error('請先關閉其他舊版編輯器分頁。'));
});

async function storage(storeName, key, mode, value) {
  const db = await database();
  db.onversionchange = () => db.close();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode === 'read' ? 'readonly' : 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = mode === 'read' ? store.get(key) : mode === 'clear' ? store.delete(key) : store.put(value,key);
    transaction.oncomplete = () => { db.close();resolve(request.result); };
    transaction.onabort = transaction.onerror = () => { db.close();reject(transaction.error); };
  });
}

const draftKey = location.pathname.replace(/index\.html$/,'');
export async function draftStorage(mode,value) {
  const result = await storage('drafts',draftKey,mode,value);
  if (mode === 'read' && !result) return storage('drafts',draftKey+'index.html','read');
  return result;
}
export function backupStorage(mode,value) {
  return storage('drafts',draftKey+'#before-change',mode,value);
}
export async function previousSiteDraft() {
  if (draftKey !== '/portfolio/admin/') return null;
  return await storage('drafts','/lbw_portfolio/admin/','read') ??
    await storage('drafts','/lbw_portfolio/admin/index.html','read');
}


export async function hasSavedAuthorization() {
  return Boolean(await storage('credentials',repo,'read'));
}

export async function saveAuthorization(token) {
  const key = await crypto.subtle.generateKey({ name:'AES-GCM',length:256 },false,['encrypt','decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(token);
  const cipher = await crypto.subtle.encrypt({ name:'AES-GCM',iv },key,bytes);
  return storage('credentials',repo,'write',{ key,iv,cipher });
}

export async function readAuthorization() {
  const encrypted = await storage('credentials',repo,'read');
  if (!encrypted) return '';
  const { key,iv,cipher } = encrypted;
  const bytes = await crypto.subtle.decrypt({ name:'AES-GCM',iv },key,cipher);
  return new TextDecoder().decode(bytes);
}

export function clearAuthorization() {
  return storage('credentials',repo,'clear');
}

const branch = 'main';
const paths = ['public', 'docs'];
const mediaPattern = /^data:(image\/(?:jpeg|png|webp|avif|gif)|application\/pdf);base64,([a-z0-9+/=]+)$/i;
const extensions = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp', 'image/avif':'avif', 'image/gif':'gif', 'application/pdf':'pdf' };

async function assetPath(match) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(match[2]));
  const hash = [...new Uint8Array(digest)].slice(0,16).map(byte=>byte.toString(16).padStart(2,'0')).join('');
  return 'media/uploads/'+hash+'.'+extensions[match[1].toLowerCase()];
}

export async function uploadToDraft(file, document = false) {
  if (!file || !(file.type in extensions) || document !== (file.type === 'application/pdf')) throw new Error('請選擇支援的圖片或 PDF 檔案。');
  if (!document) {
    const {original,bytes,...set}=await encodeArtwork(file);
    if (original) return {path:original,bytes};
    const path=await assetPath(set.sources.at(-1).src.match(mediaPattern));
    return {path,set,bytes};
  }
  if (file.size > 25*1024*1024) throw new Error('每份 PDF 最多 25 MB。');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('無法讀取檔案。'));
    reader.readAsDataURL(file);
  });
}

function github(token) {
  return async (path, method = 'GET', body) => {
    const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
      method,
      cache: 'no-store',
      headers: {
        Accept:'application/vnd.github+json', Authorization:`Bearer ${token}`, 'X-GitHub-Api-Version':'2022-11-28',
        'Content-Type':'application/json',
      },
      body: body && JSON.stringify(body),
    });
    const result = await res.json().catch(() => null);
    if (res.status === 401) throw new Error('GitHub 401 · 權杖無效或已過期，請更換。');
    if (res.status === 404 || (res.status === 403 && result?.message?.includes('Resource not accessible'))) {
      throw new Error(`GitHub ${res.status} · 請確認權杖選取 looher/portfolio，且 Contents 為讀寫。`);
    }
    if (!res.ok || !result) {
      const error = new Error(`GitHub ${res.status} · ${result?.message ?? '請求失敗'}`);
      error.status = res.status;
      throw error;
    }
    return result;
  };
}

const utf8 = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g,'')), (c) => c.charCodeAt(0)));
const allGroups = ['projects','timeline','credits'];

async function contentAt(request, ref) {
  const json = await request(`contents/docs/content/site.json?ref=${encodeURIComponent(ref)}`);
  if (json.encoding !== 'base64') throw new Error('GitHub 上的內容檔案無法解讀。');
  return checkContent(JSON.parse(utf8(json.content)));
}

export async function remoteContent(token) {
  return contentAt(github(token), branch);
}

export async function verifyAuthorization(token) {
  const request = github(token);
  const entry = await request(`contents/docs/index.html?ref=${branch}`);
  if (entry.encoding !== 'base64' || !entry.content || !entry.sha) {
    throw new Error('無法核對 GitHub 上的網站入口。');
  }
  // Writing the same bytes checks Contents write access without changing the branch.
  const blob = await request('git/blobs','POST',{ content:entry.content.replace(/\s/g,''), encoding:'base64' });
  if (blob.sha !== entry.sha) throw new Error('GitHub 未能確認儲存庫寫入權限。');
}

function withArchiveCompatibility(data) {
  const valid = checkContent(data);
  const content = { ...valid, archive:[], text:{ ...valid.text }, elements:{ ...valid.elements } };
  delete content.text.archive;
  delete content.text.archiveIntro;
  for (const key of Object.keys(content.elements)) {
    if (/^archive(?:\.|Section$|Heading$|Intro$|List$)/.test(key)) delete content.elements[key];
  }
  return content;
}

function sameReleaseData(a, b) {
  const first = withArchiveCompatibility(a);
  const second = withArchiveCompatibility(b);
  delete first.archive;
  delete second.archive;
  return equalContent(first,second);
}

export async function preparePublishing(draft) {
  const content = structuredClone(withArchiveCompatibility(draft));
  allGroups.forEach((group) => { content[group] = publicItems(content[group]); });
  const validTags = new Set((content.tags ?? []).map(({ id }) => id));
  allGroups.forEach((group) => {
    content[group].forEach((item) => {
      if (item.tagIds) item.tagIds = item.tagIds.filter((id) => validTags.has(id));
    });
  });
  const used = new Set(allGroups.flatMap((group) => content[group].flatMap((item) => item.tagIds ?? [])));
  if (content.tags) content.tags = content.tags.filter(({ id }) => used.has(id));
  const publishedIds = new Map(allGroups.map((group) => [group, new Set(content[group].map(({ id }) => id))]));
  for (const key of Object.keys(content.elements)) {
    const [group, id] = key.split('.');
    if (publishedIds.has(group) && !publishedIds.get(group).has(id)) delete content.elements[key];
  }
  const files = new Map();
  const convert = async (value) => {
    const matched = typeof value === 'string' && value.match(mediaPattern);
    if (!matched) return value;
    const name = await assetPath(matched);
    files.set(name, matched[2]);
    return name;
  };
  for (const project of content.projects) {
    if (project.imageSets) {
      const sets = {};
      for (const path of projectImages(project)) {
        const set=project.imageSets[path];
        if (!set) continue;
        set.thumbnail=await convert(set.thumbnail);
        for (const file of set.sources) file.src=await convert(file.src);
        if (set.sources.at(-1)?.src!==path) throw new Error('圖片版本與封面不一致，請重新上傳該圖');
        sets[path]=set;
      }
      if (Object.keys(sets).length) project.imageSets=sets;
      else delete project.imageSets;
    }
    project.image = await convert(project.image);
    project.gallery = await Promise.all((project.gallery ?? []).map(convert));
  }
  for (const key of ['cvPdf','portfolioPdf']) content.links[key] = await convert(content.links[key]);
  return { content, files };
}

export class ReleaseConflict extends Error {
  constructor(head, fields) {
    super('草稿與線上版本同時修改了相同內容。');
    this.head = head;
    this.fields = fields;
  }
}

export async function publish(token, draft, baseline, resolveHead) {
  const request = github(token);
  const original = withArchiveCompatibility(baseline);
  const local = withArchiveCompatibility(draft);
  for (const group of allGroups) local[group] = publicItems(local[group]);
  const blob = (content, encoding = 'utf-8') => request('git/blobs', 'POST', { content, encoding });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const head = (await request(`git/ref/heads/${branch}`)).object.sha;
    const latest = await contentAt(request,head);
    const merged = !sameReleaseData(latest,baseline);
    const combined = mergeContent(original,local,withArchiveCompatibility(latest));
    if (combined.conflicts.length && resolveHead !== head) throw new ReleaseConflict(head,combined.conflicts);

    const { content,files } = await preparePublishing(combined.content);
    assertGlyphs(content,coverage);
    if (!files.size && Array.isArray(latest.archive) && !latest.archive.length && sameReleaseData(content,latest)) {
      return { content, unchanged:true, merged };
    }
    const parent = await request(`git/commits/${head}`);
    const json = await blob(JSON.stringify(content,null,2)+'\n');
    const tree = paths.map((path) => ({ path:`${path}/content/site.json`,sha:json.sha,mode:'100644',type:'blob' }));
    for (const [name,base64] of files) {
      const media = await blob(base64,'base64');
      paths.forEach((path) => tree.push({ path:`${path}/${name}`,sha:media.sha,mode:'100644',type:'blob' }));
    }
    const nextTree = await request('git/trees','POST',{ base_tree:parent.tree.sha,tree });
    const commit = await request('git/commits','POST',{ message:'Update portfolio content',tree:nextTree.sha,parents:[head] });
    try {
      await request(`git/refs/heads/${branch}`,'PATCH',{ sha:commit.sha,force:false });
      return { content,merged,sha:commit.sha,url:`https://github.com/${repo}/commit/${commit.sha}` };
    } catch (error) {
      const moved = error.status === 409 || (error.status === 422 && /fast forward|reference.*changed/i.test(error.message));
      if (attempt !== 0 || !moved) throw error;
    }
  }
}
