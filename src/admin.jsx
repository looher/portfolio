import { documentLanguages, documentSlots, documentDownload } from './downloads.js';
import {ProjectGrip} from './project-grip.jsx';
import {localEditor,editorState,followLocalChanges} from './local-review.js';
import { pair, retainPrivateRelations, validRelations } from './relations.js';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpRight, ChevronDown, ChevronUp, Download, Monitor, Plus, RotateCw, Save, Smartphone, Tablet, Upload } from 'lucide-react';
import { Button, Input, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui.jsx';
import { baseURL, bilingual, checkContent, contentURL, elementNames, localized, nameForElement, newProjectLayout, projectImages, safeURL } from './shared.js';
import coverage from './font-coverage.json' with { type:'json' };
import { missingGlyphs, assertGlyphs } from './font-check.js';
import { exportBackup, planImport } from './backup.js';
import { backupStorage, previousSiteDraft, clearAuthorization, draftStorage, hasSavedAuthorization, preparePublishing, publish, readAuthorization, ReleaseConflict, remoteContent, saveAuthorization, uploadToDraft, verifyAuthorization } from './publish.js';
import { loadContent } from './shared.js';
import { projectFrame } from './work-images.js';
import './fonts.js';
import './admin.css';

const textLabels = {
  name:'姓名', descriptor:'身份', intro:'首屏簡介', work:'作品區標題', cv:'履歷區標題', credits:'成果區標題',
  navWork:'作品導覽', navCv:'履歷導覽', navCredits:'成果導覽',
  footer:'頁尾姓名',
};
const categoryNames = { publication:'論文', exhibition:'展覽', talk:'講座', workshop:'工作坊', award:'獎項', other:'其他' };
const groups = { projects:'作品', timeline:'履歷', credits:'成果' };
const previewText = {
  heroName:'name', heroLabel:'descriptor', heroIntro:'intro',
  workHeading:'work', cvHeading:'cv', creditsHeading:'credits',
  workDownload:'workDownloadLabel', cvDownload:'cvDownloadLabel',
};
const colors = { paper:'頁面底色', ink:'主要文字', muted:'次要文字', line:'分隔線', accent:'主題紅', panel:'區塊底色' };
const fonts = { serif:'襯線', sans:'無襯線', mono:'等寬' };
const pendingImage = 'media/image-pending.svg';
const publicHome = baseURL.href;
const UploadLock = React.createContext(null);
const eligibleImages = 'image/jpeg,image/png,image/webp,image/avif,image/gif';

function Field({ label, value, change, type = 'text', options, multiline = false, placeholder, min, max }) {
  return <label className="field">
    <span>{label}</span>
    {options ? <select value={value ?? ''} onChange={(event) => change(event.target.value)}>{options.map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select>
      : multiline ? <textarea rows={3} value={value ?? ''} placeholder={placeholder} onChange={(event) => change(event.target.value)} />
      : <Input type={type} value={value ?? ''} placeholder={placeholder} min={min} max={max} onChange={(event) => change(event.target.value)} />}
  </label>;
}

function LocalizedField({ label, value, change, multiline = false }) {
  return <fieldset className="localized-fields"><legend>{label}</legend>
    <Field label="English" value={value?.en} change={(en) => change({ ...value,en })} multiline={multiline} />
    <Field label="繁體中文" value={value?.zh} change={(zh) => change({ ...value,zh })} multiline={multiline} />
    <div className="simplified-field"><Field label="简体中文" value={value?.zhHans} change={(zhHans) => change({ ...value,zhHans })} placeholder={value?.zh ? localized(value,'zhHans') : '留空時自動轉換繁體中文'} multiline={multiline} /></div>
  </fieldset>;
}

function Check({ label, checked, change }) {
  return <label className="check"><Switch checked={Boolean(checked)} onCheckedChange={change} aria-label={label} />{label}</label>;
}

function FileField({ value, change, append, label, document = false, status }) {
  const [busy, setBusy] = useState(false);
  const lock = React.useContext(UploadLock);
  const upload = async (event) => {
    const input = event.currentTarget;
    const files = [...input.files];
    if (!files.length) return;
    setBusy(true);
    lock(true);
    try {
      const data = [];
      for(const file of files) {
        status(document ? '正在讀取 PDF' : '正在處理圖片 '+(data.length+1)+' / '+files.length+' · '+file.name);
        data.push(await uploadToDraft(file,document));
      }
      if (append) append(data);
      else change(data[0]);
      if (document) status('PDF 已加入草稿，請儲存');
      else {
        const count=data.reduce((n,d)=>n+(d.set?.sources.length||0),0);
        const animated=data.filter(d=>!d.set).length;
        const kb=Math.ceil(Math.max(...data.map(d=>d.bytes))/1000);
        status('已加入 '+files.length+' 張 · '+count+' 個網頁版本'+(animated?' · '+animated+' 張動圖保留原檔':'')+' · 最大單張 '+kb+' KB · 請儲存草稿');
      }
    } catch (error) { status('未加入檔案 · '+error.message); }
    finally { setBusy(false);lock(false);input.value = ''; }
  };
  const inline = value?.startsWith('data:');
  return <div className="file-field">
    <label className="file-pick">
      <Upload size={15} />{busy ? '讀取中' : label}
      <input type="file" multiple={Boolean(append)} accept={document ? 'application/pdf' : eligibleImages} disabled={busy} onChange={upload} />
    </label>
    {document && <details><summary>路徑與移除</summary>
      <Field label="PDF 網址或站內路徑" value={inline ? '' : value} placeholder={inline ? '已上傳本地檔案' : 'https://…'} change={change} />
      {value && <button type="button" className="text-button" onClick={() => change('')}>移除此語言的檔案</button>}
    </details>}
    {!document && !append && <Field label="圖片網址或站內路徑" value={inline ? '' : value} placeholder={inline ? '已上傳本地檔案' : 'https://…'} change={change} />}
    {!document && value && <button type="button" className="text-button" onClick={() => change('')}>移除檔案</button>}
  </div>;
}

function Colors({ label, value, change }) {
  return <label className="field color-field"><span>{label}</span><div>
    <input type="color" aria-label={label + '選色'} value={/^#[\da-f]{6}$/i.test(value ?? '') ? value : '#a51e38'} onChange={(event) => change(event.target.value)} />
    <Input type="text" value={value ?? ''} placeholder="繼承" onChange={(event) => change(event.target.value)} />
  </div></label>;
}

function Identity({ data, set, status }) {
  return <>
    {Object.entries(textLabels).map(([key,label]) => <LocalizedField key={key} label={label} value={data.text[key]} change={(value) => set(['text',key],value)} multiline={key.includes('ntro')} />)}
    <Field label="ORCID 公開網址" value={data.links.orcid} change={(value) => set(['links','orcid'],value)} />
    <Field label="聯絡電郵" value={data.links.contact} change={(value) => set(['links','contact'],value)} />
    <Field label="香港電話" value={data.links.phoneHK} change={(value) => set(['links','phoneHK'],value)} type="tel" />
    <Field label="內地電話" value={data.links.phoneCN} change={(value) => set(['links','phoneCN'],value)} type="tel" />
    <p className="help">履歷與作品集 PDF 請在「下載文件」分語言更新。</p>
  </>;
}

const documentLabels = {zhHans:'简体中文',zh:'繁體中文',en:'English'};
function DownloadFiles({data,set,status}) {
  return <>
    <p className="help">每次只替換所選語言。選好 PDF 後，按上方「儲存草稿」。每份最多 25 MB。</p>
    {[['cv','履歷','cvDownloadLabel'],['portfolio','作品集','workDownloadLabel']].map(([kind,name,textKey]) => {
      const key = kind+'Pdf';
      const slots = documentSlots(data.links[key]);
      return <section className="pdf-section" key={key}>
        <h3>{name} PDF</h3>
        {documentLanguages.map(lang => {
          const value = slots[lang] || '';
          const change = next => set(['links',key],prev=>({...documentSlots(prev),[lang]:next}));
          const {href,title} = documentDownload(slots,lang,kind);
          const url = safeURL(href,'document');
          const shared = value && documentLanguages.some(other=>other!==lang && slots[other]===value);
          return <div key={lang} className="pdf-row" data-pdf={key+'-'+lang}>
            <div className="pdf-caption">
              <strong>{documentLabels[lang]}</strong>
              <small>{!value ? (url ? '使用英文版' : '未設定') : value.startsWith('data:') ? '已選新檔' : shared ? '共用檔案' : '獨立檔案'}</small>
              {url && <a href={url} download={title} target="_blank" rel="noopener noreferrer">下載核對</a>}
            </div>
            <FileField document value={value} change={change} label={value?'替換 PDF':'上傳 PDF'} status={status} />
          </div>;
        })}
        <details><summary>下載{name}按鈕文字</summary>
          <LocalizedField label={'下載'+name+'按鈕文字'} value={data.text[textKey]} change={v=>set(['text',textKey],v)} />
        </details>
      </section>;
    })}
    <p className="help">共用檔案可逐一替換。中文欄位留空時使用英文版，其他語言也使用英文版。英文欄位留空時，沒有對應檔案的下載按鈕會隱藏。</p>
  </>;
}

function editKeys(data) {
  return [
    ...Object.keys(elementNames),
    ...Object.keys(groups).flatMap((group) => data[group].flatMap((item) =>
      (group === 'projects' ? ['row','image','title','meta'] : ['row','title']).map((field) => `${group}.${item.id}.${field}`))),
  ];
}

function Appearance({ data, set, selection, choose, move, status }) {
  const keys = editKeys(data);
  const key = keys.includes(selection) ? selection : 'heroName';
  const element = data.elements[key] ?? {};
  const e = (field,value) => set(['elements',key,field],value);
  const textKey = previewText[key];
  return <>
    <h3>全站外觀</h3>
    <div className="field-grid">{Object.entries(colors).map(([name,label]) => <Colors key={name} label={label} value={data.theme[name]} change={(value) => set(['theme',name],value)} />)}</div>
    <div className="field-grid">
      <Field label="標題字體" value={data.theme.heading} change={(value) => set(['theme','heading'],value)} options={Object.entries(fonts)} />
      <Field label="內文字體" value={data.theme.body} change={(value) => set(['theme','body'],value)} options={Object.entries(fonts)} />
      <Field label="預設圖片圓角（px）" type="number" min={0} max={40} value={data.theme.imageRadius ?? 8} change={(value) => set(['theme','imageRadius'],value)} />
      <Field label="全站最大寬度（px）" type="number" min={860} max={1960} value={data.theme.maxWidth} change={(value) => set(['theme','maxWidth'],value)} />
      <Field label="作品初始顯示數（0 為全部）" type="number" min={0} max={250} value={data.theme.workLimit} change={(value) => set(['theme','workLimit'],value)} />
      <Field label="成果初始顯示數（0 為全部）" type="number" min={0} max={250} value={data.theme.creditLimit} change={(value) => set(['theme','creditLimit'],value)} />
      <Field label="桌面作品排列" value={data.theme.columns || 'adaptive'} change={(value) => set(['theme','columns'],value)} options={[[ 'adaptive','依圖片高度錯落排列'],['equal','等寬對齊'],['asymmetric','左寬右窄']]} />
    </div>
    <Field label="首屏作品圖" value={data.theme.heroProject ?? ''} change={(value) => set(['theme','heroProject'],value)} options={[[ '', '個人標誌'], ...data.projects.filter((item) => !item.draft && item.image).map((item) => [item.id,localized(item.title,'zh')])]} />
    <Check label="啟用細節動效" checked={data.theme.motion !== false} change={(value) => set(['theme','motion'],value)} />
    <h3>區塊順序</h3>
    <div className="reorder-list">{data.sections.map((section,index) => <div key={section}><span>{localized(data.text[section], 'zh') || section}</span><OrderButtons index={index} length={data.sections.length} move={(offset) => move('sections',index,offset)} /></div>)}</div>
    <h3>單一元素</h3>
    <Field label="從清單選擇，或點右側預覽" value={key} change={choose} options={keys.map((id) => [id,nameForElement(id,data)])} />
    {textKey && <LocalizedField label="文字內容" value={data.text[textKey]} change={(value) => set(['text',textKey],value)} multiline={textKey === 'intro'} />}
    <div className="field-grid">
      <Field label="字體" value={element.font} change={(value) => e('font',value)} options={[[ '', '繼承'],...Object.entries(fonts)]} />
      <Field label="文字對齊" value={element.align} change={(value) => e('align',value)} options={[[ '', '繼承'],['left','靠左'],['center','置中'],['right','靠右']]} />
      <Colors label="文字色" value={element.color} change={(value) => e('color',value)} />
      <Colors label="底色" value={element.background} change={(value) => e('background',value)} />
      {[
        ['width','最大寬度（%）',15,100],['gap','內部間距（px）',0,140],
      ].map(([name,label,min,max]) => <Field key={name} label={label} value={element[name]} change={(value) => e(name,value)} type="number" min={min} max={max} />)}
    </div>
    <h4>依畫面寬度調整</h4>
    <p className="help">留空沿用該尺寸的預設排版。三組數值各自生效，單位為 px。</p>
    {[
      ['桌面','1024 以上','size','x','y',170,220,140],
      ['平板','611–1023','tabletSize','tabletX','tabletY',130,120,120],
      ['手機','610 以下','mobileSize','mobileX','mobileY',110,80,80],
    ].map(([device,range,size,x,y,max,dx,dy]) => <fieldset className="device-fields" key={device}>
      <legend>{device} · {range}</legend>
      {[[size,'字級',8,max],[x,'水平位移',-dx,dx],[y,'垂直位移',-dy,dy]].map(([name,label,min,limit]) =>
        <Field key={name} label={label} value={element[name]} change={v=>e(name,v)} type="number" min={min} max={limit} placeholder="預設" />)}
    </fieldset>)}
    <Check label="隱藏此元素" checked={element.hidden} change={(value) => e('hidden',value)} />
    <button type="button" className="text-button" onClick={() => { set(['elements',key],{});status('已還原此元素'); }}>還原元素樣式</button>
  </>;
}

function OrderButtons({ index, length, move, label = '' }) {
  return <span className="order-buttons">
    <button type="button" aria-label={`上移${label}`} title="上移" disabled={index === 0} onClick={() => move(-1)}><ChevronUp size={15} /></button>
    <button type="button" aria-label={`下移${label}`} title="下移" disabled={index === length-1} onClick={() => move(1)}><ChevronDown size={15} /></button>
  </span>;
}

function ProjectFields({ item, change, changeFields, status }) {
  const layout = { ...newProjectLayout(), ...item.layout };
  const setLayout = (field,value) => change('layout',{ ...layout,[field]:value });
  const text = (key,label,multiline) => <LocalizedField label={label} value={item[key]} change={(value) => change(key,value)} multiline={multiline} />;
  const gallery = projectImages(item);
  const updateGallery = (update, uploads=[]) => changeFields((current) => {
    const [gallery,image] = update(projectImages(current),current.image);
    const imageSets = {...current.imageSets};
    for (const upload of uploads) if (upload.set) imageSets[upload.path]=upload.set;
    for (const path of Object.keys(imageSets)) if (!gallery.includes(path)) delete imageSets[path];
    return { gallery,image,...(uploads.some(f=>f.set) || current.imageSets ? {imageSets} : {}),
      ...(image !== current.image ? { alt:bilingual() } : {}) };
  });
  const moveImage = (index,offset) => {
    const next = [...gallery];
    [next[index],next[index+offset]] = [next[index+offset],next[index]];
    updateGallery((_,cover) => [next,cover]);
  };
  const replaceCover = upload => {
    const value=typeof upload==='string' ? upload : upload.path;
    updateGallery((images,cover)=>{
      const next = cover ? images.map(image => image === cover ? value : image) : [value,...images];
      return [[...new Set(next.filter(Boolean))],value];
    },typeof upload==='string' ? [] : [upload]);
  };
  const appendImages = uploads => updateGallery((images,cover)=>{
    const paths = uploads.map(file=>file.path);
    if (paths.length && cover===pendingImage) return [[...new Set([...paths,...images.filter(src=>src!==pendingImage)])],paths[0]];
    return [[...new Set([...images,...paths])],cover || images[0] || paths[0]];
  },uploads);
  const removeImage = (value) => updateGallery((images,cover) => {
    const next = images.filter((image) => image !== value);
    return [next,value === cover ? next[0] ?? '' : cover];
  });
  return <>
    {text('category','類別')}{text('summary','作品介紹',true)}{text('role','參與角色')}
    <Field label="年份" value={item.year} change={(value) => change('year',value)} />
    <Field label="作品或影片網址" value={item.url} change={(value) => change('url',value)} />
    {!safeURL(item.url) && <Check label="顯示影片待補充" checked={!!item.pendingVideo} change={value=>change('pendingVideo',value)} />}
    <Sources list={item.sources} change={(value)=>change('sources',value)} />
    <p className="help">上傳原圖即可。靜態圖自動產生縮圖及最多三個尺寸，寬度上限 768、1152、1600 px。原檔請另行保存。靜態圖限 50 MB，動圖限 12 MB。</p>
    {item.image===pendingImage && <p className="help">上傳封面或一組作品圖片後，白色佔位圖會自動移除。</p>}
    <FileField value={item.imageSets?.[item.image]?.sources?.at(-1)?.src || item.image} label="上傳或替換封面" change={replaceCover} status={status} />
    {text('alt','封面替代文字')}
    {gallery.length > 0 && <h4>作品圖片順序（{gallery.length} 張）</h4>}
    <div className="gallery-list">{gallery.map((value,index) => <div className="gallery-entry" key={value}>
      {safeURL(value,'image') && <img src={projectFrame(item,value).thumbnail || safeURL(value,'image')} alt={`圖集圖片 ${index+1}`} />}
      <div className="gallery-entry-order">
        <span>圖 {index+1}{item.imageSets?.[value] && <small className="upload-sizes">{item.imageSets[value].sources.map(f=>f.width).join(' / ')} px</small>}</span>
        <OrderButtons index={index} length={gallery.length} move={(offset) => moveImage(index,offset)} label={`圖 ${index+1}`} />
      </div>
      <div className="gallery-entry-actions">
        {value === item.image ? <span className="gallery-cover">封面</span>
          : <button type="button" className="text-button" aria-label={`設圖 ${index+1} 為封面`} onClick={() => updateGallery((images,cover) => [images,images.includes(value) ? value : cover])}>設為封面</button>}
        <button type="button" className="text-button" aria-label={`移除圖 ${index+1}`} onClick={() => removeImage(value)}>移除</button>
      </div>
    </div>)}</div>
    <FileField label="上傳作品圖片" append={appendImages} status={status} />
    <Check label="標示為示例作品" checked={item.placeholder} change={(value) => change('placeholder',value)} />
    <h4>作品排版</h4>
    <div className="field-grid">
      {[
        ['width','圖片寬度（%）',30,100],['x','圖片焦點 X（%）',0,100],['y','圖片焦點 Y（%）',0,100],
        ['zoom','圖片倍率（%）',100,180],['radius','圖片圓角（px）',0,40],['titleSize','各端共用標題字級（px）',14,90],
      ].map(([key,label,min,max]) => <Field key={key} label={label} value={layout[key]} change={(value) => setLayout(key,value)} type="number" min={min} max={max} />)}
      <Colors label="標題顏色" value={layout.titleColor} change={(value) => setLayout('titleColor',value)} />
      {[
        ['align','圖片位置',[['start','靠左'],['center','置中'],['end','靠右']]],
        ['titleAlign','標題文字對齊',[['left','靠左'],['center','置中'],['right','靠右']]],
        ['ratio','圖片比例',[[ 'auto','跟隨目前圖片'],...['3:2','4:3','1:1','16:9','3:4'].map((r) => [r,r])]],
        ['fit','圖片填充',[['cover','裁切填滿'],['contain','完整顯示']]],
        ['span','作品欄寬',[['','一般'],['full','橫跨雙欄']]],
        ...(layout.ratio !== 'auto' ? [['order','標題位置',[['image-first','圖片下方'],['title-first','圖片上方']]]] : []),
      ].map(([key,label,options]) => <Field key={key} label={label} value={layout[key]} options={options} change={(value) => setLayout(key,value)} />)}
    </div>
  </>;
}

function Sources({ list = [], change }) {
  return <div className="sources-editor">
    <h4>佐證連結</h4>
    {list.map((source,index) => <div className="source-fields" key={index}>
      <Field label="來源名稱" value={source.label} change={(label) => change(list.map((item,i) => i === index ? { ...item,label } : item))} />
      <Field label="中文名稱（選填）" value={source.labelZh ?? ''} change={(labelZh) => change(list.map((item,i) => i === index ? { ...item,labelZh } : item))} />
      <Field label="來源網址" value={source.url} change={(url) => change(list.map((item,i) => i === index ? { ...item,url } : item))} />
      <button type="button" className="text-button" onClick={() => change(list.filter((_,i) => i !== index))}>移除來源</button>
    </div>)}
    <button type="button" className="text-button" onClick={() => change([...list,{ label:'',url:'' }])}>＋ 加入來源</button>
  </div>;
}

function ItemFields({ kind, item, change, changeFields, status }) {
  const text = (key,label,multiline) => <LocalizedField label={label} value={item[key]} change={(value) => change(key,value)} multiline={multiline} />;
  if (kind === 'projects') return <ProjectFields item={item} change={change} changeFields={changeFields} status={status} />;
  return <>
    {kind === 'timeline' && <>
      <Field label="履歷類型" value={item.kind} options={[[ 'experience','工作經歷'],['education','教育經歷'],['project','項目經歷'],['skills','技能與語言']]} change={(value) => change('kind',value)} />
      <Field label="日期或期間" value={item.date} change={(value) => change('date',value)} />
      {text('place','機構')}{text('description','說明',true)}
      <Sources list={item.sources} change={(value) => change('sources',value)} />
    </>}
    {kind === 'credits' && <>
      <Field label="成果類型" value={item.kind} options={Object.entries(categoryNames)} change={(value) => changeFields(()=>({kind:value,period:''}))} />
      <Field label="年份" value={item.year} change={(value) => change('year',value)} />
      {item.kind==='exhibition' && <Field label="展期（選填）" value={item.period ?? ''} change={(value)=>change('period',value)} />}
      {text('venue','會議或場地')}{text('role','參與角色')}
      <Sources list={item.sources} change={(value) => change('sources',value)} />
    </>}
    <Field label="公開網址" value={item.url} change={(value) => change('url',value)} />
  </>;
}

function newItem(kind) {
  const common = { id:crypto.randomUUID(), title:bilingual('',`新${groups[kind]}`), tagIds:[], draft:true, url:'' };
  if (kind === 'projects') return { ...common, category:bilingual(), summary:bilingual(), role:bilingual(), alt:bilingual(), image:'', gallery:[], layout:newProjectLayout() };
  if (kind === 'timeline') return { ...common, kind:'experience', date:'', place:bilingual(), description:bilingual() };
  return { ...common, kind:'exhibition', year:'', venue:bilingual(), role:bilingual(), sources:[] };
}

function TagsPanel({ data, set }) {
  const tags = data.tags ?? [];
  return <>
    <div className="panel-heading"><h3>自訂標籤</h3><Button className="outline" onClick={() => set(['tags'],[...tags,{ id:crypto.randomUUID(),title:bilingual('','新標籤') }])}><Plus size={16} />新增標籤</Button></div>
    <p className="help">在各條目選擇已建立的標籤。作品使用過的標籤會出現在公開作品篩選列。</p>
    {tags.map((item,index) => <div className="source-fields" key={item.id}>
      <LocalizedField label="標籤名稱" value={item.title} change={(value) => set(['tags',index,'title'],value)} />
      <button type="button" className="text-button" onClick={() => {
        if (window.confirm(`移除「${localized(item.title,'zh')}」標籤？`)) set(['tags'],tags.filter(({ id }) => id !== item.id));
      }}>移除標籤</button>
    </div>)}
  </>;
}

function RelationsEditor({ data, kind, item, set }) {
  const [query,search] = useState('');
  const origin=kind+'.'+item.id;
  const options=(kind==='projects' ? ['credits','projects','timeline'] : ['projects']).flatMap(group =>
    data[group].map(row => {
      const key=pair(origin,group+'.'+row.id);
      const checked=data.relations?.[key]===true;
      const name=localized(row.title,'zh') || '未命名';
      const section=group==='credits' ? categoryNames[row.kind] : groups[group];
      const label=[section,row.date || row.year,name,row.draft && '草稿'].filter(Boolean).join(' · ');
      const match=[label,row.title?.en,row.title?.zhHans,row.id].join(' ').toLowerCase().includes(query.trim().toLowerCase());
      return { key,checked,label,match,self:origin===group+'.'+row.id };
    })).filter(o=>!o.self);
  return <details className="relations-editor">
    <summary>關聯項（{options.filter(o=>o.checked).length}）</summary>
    <p className="help">勾選即可雙向連結。草稿關聯不會公開。</p>
    <Field label="搜尋標題、年份或類別" value={query} change={search} />
    <div className="relations-options">
      {options.filter(o=>o.match).sort((a,b)=>Number(b.checked)-Number(a.checked)).map(o=>
        <label key={o.key}><input type="checkbox" checked={o.checked} onChange={()=>set(['relations'],prev=>{
          const next={...prev};
          if(o.checked) delete next[o.key]; else next[o.key]=true;
          return next;
        })}/>{o.label}</label>)}
      {!options.some(o=>o.match) && <p>找不到相符的記錄</p>}
    </div>
  </details>;
}

function Records({ data, kind, items, tags = [], set, move, status }) {
  const [expanded,setExpanded] = useState('');
  const add = () => {
    const entry = newItem(kind);
    set([kind],[...items,entry]);
    setExpanded(entry.id);
  };
  return <>
    <div className="panel-heading"><h3>{groups[kind]}</h3><Button type="button" className="outline" onClick={add}><Plus size={16} />新增</Button></div>
    {kind==='projects' && <p className="sort-hint">拖動左側序號排序，移到列表邊緣可自動捲動。</p>}
    {items.map((item,index) => <article className="edit-record" key={item.id}>
      <div className="edit-record-title">
        {kind==='projects' && <ProjectGrip items={items} index={index} title={localized(item.title,'zh') || '未命名'} move={offset=>move(kind,index,offset)} />}
        <button type="button" aria-expanded={item.id === expanded} onClick={() => setExpanded(item.id === expanded ? '' : item.id)}>
          <ChevronDown size={15} /><span>{localized(item.title,item.kind==='publication'?'en':'zh') || '未命名'}</span>{item.image===pendingImage && <small>待補圖</small>}{item.pendingVideo && !safeURL(item.url) && <small>待補片</small>}{item.draft && <small>草稿</small>}
        </button>
        <OrderButtons index={index} length={items.length} move={(offset) => move(kind,index,offset)} />
      </div>
      {item.id === expanded && <div className="edit-record-body">
        {item.kind==='publication'
          ? <Field label="論文英文原題（三語共用）" value={item.title.en} change={(value)=>set([kind,index,'title','en'],value)} />
          : <LocalizedField label="標題（可按下 Enter 手動換行）" value={item.title} change={(value) => set([kind,index,'title'],value)} multiline />}
        <Check label="只保留於草稿" checked={item.draft} change={(value) => set([kind,index,'draft'],value)} />
        {tags.length > 0 && <fieldset className="tag-fields"><legend>標籤</legend>{tags.map((tag) => <label key={tag.id}>
          <input type="checkbox" checked={item.tagIds?.includes(tag.id) ?? false} onChange={(event) => {
            const previous = item.tagIds ?? [];
            set([kind,index,'tagIds'],event.target.checked ? [...previous,tag.id] : previous.filter((id) => id !== tag.id));
          }} />{localized(tag.title,'zh')}
        </label>)}</fieldset>}
        <RelationsEditor data={data} kind={kind} item={item} set={set} />
        <ItemFields kind={kind} item={item} change={(key,value) => set([kind,index,key],value)} changeFields={(update) => {
          set([kind],(records) => records.map((entry) => entry.id === item.id ? { ...entry,...update(entry) } : entry));
        }} status={status} />
        <button type="button" className="text-button delete" onClick={() => {
          if (window.confirm(`移除「${localized(item.title,item.kind==='publication'?'en':'zh') || '未命名'}」？`)) set([kind],items.filter(({ id }) => id !== item.id));
        }}>移除條目</button>
      </div>}
    </article>)}
  </>;
}

function Preview({ frame, send, device, setDevice, interactive, setInteractive, session, previewStatus, reload }) {
  const host = useRef(null);
  const [space,setSpace] = useState(850);
  const [height,setHeight] = useState(600);
  const viewport = useRef(null);
  useEffect(() => {
    const observer = new ResizeObserver(([rect]) => {
      if (rect.contentRect.width > 0) setSpace(rect.contentRect.width);
    });
    observer.observe(host.current);
    const resize = new ResizeObserver(([rect]) => {
      if (rect.contentRect.height > 0) setHeight(rect.contentRect.height);
    });
    resize.observe(viewport.current);
    return () => { observer.disconnect();resize.disconnect(); };
  }, []);
  const sizes = { desktop:1440, tablet:768, mobile:390 };
  const width = sizes[device];
  const scale = Math.min(1, Math.max(1, space) / width);
  const address = new URL('?preview=1',baseURL);
  address.searchParams.set('session',session);
  return <section className="editor-preview" aria-label="網站即時預覽">
    <div className="preview-bar">
      <div className="device-set">
        {[[ 'desktop','電腦',Monitor ],['tablet','平板',Tablet],['mobile','手機',Smartphone]].map(([key,label,Icon]) => <button type="button" key={key} aria-label={label} aria-pressed={device === key} onClick={() => setDevice(key)}><Icon size={18} /></button>)}
        <span>{width} px{device !== 'desktop' ? ' · 觸控' : ''}</span>
      </div>
      <div className="preview-tools">
        <Check label="測試操作" checked={interactive} change={setInteractive} />
        <button className="preview-reload" type="button" aria-label="重新載入預覽" title="重新載入預覽" onClick={reload}><RotateCw size={16} /></button>
      </div>
    </div>
    <div className="preview-host" ref={host}>
      <div className="preview-viewport" ref={viewport} style={{ width:width*scale,height:({mobile:844,tablet:1024,desktop:900})[device]*scale }}>
        <iframe name={`lbw-preview-${session}`} ref={frame} title="作品集即時預覽" src={address.href} style={{ width,height:Math.floor(height/scale),transform:`scale(${scale})` }} onLoad={send} />
        {/* Keep the live region mounted. Some browsers hide iframe:last-child. */}
        <div className="preview-notice" role="status" hidden={previewStatus === 'ready'}>
          {previewStatus === 'loading' && '正在載入預覽…'}
          {previewStatus === 'error' && <><p>預覽未能載入</p><Button className="outline" onClick={reload}>重新載入預覽</Button></>}
        </div>
      </div>
    </div>
  </section>;
}

function mergePrivateDrafts(publicContent, draft) {
  const result = { ...publicContent, elements:{ ...publicContent.elements } };
  for (const group of Object.keys(groups)) {
    const occupied = new Set(publicContent[group].map(({ id }) => id));
    const drafts = draft[group].filter((item) => item.draft && !occupied.has(item.id));
    result[group] = [...publicContent[group],...drafts];
    const privateIds = new Set(drafts.map(({ id }) => id));
    for (const [key,style] of Object.entries(draft.elements)) {
      const [target,id] = key.split('.');
      if (target === group && privateIds.has(id)) result.elements[key] = style;
    }
  }
  retainPrivateRelations(result,draft);
  const tags = new Map((draft.tags ?? []).map((tag) => [tag.id,tag]));
  for (const tag of publicContent.tags ?? []) tags.set(tag.id,tag);
  if (tags.size) result.tags = [...tags.values()];
  return result;
}

async function restoreDraft(content, stored) {
  if (!stored?.data) return { data:content,baseline:content };
  const data = checkContent(stored.data);
  const baseline = stored.baseline ?? content;
  if (JSON.stringify(baseline) === JSON.stringify(content)) return { data,baseline };
  const [previous,draft] = await Promise.all([preparePublishing(baseline),preparePublishing(data)]);
  if (draft.files.size || JSON.stringify(previous.content) !== JSON.stringify(draft.content)) return { data,baseline };
  const next = { data:mergePrivateDrafts(content,data),baseline:content };
  await draftStorage('write',next).catch(() => {});
  return next;
}

function conflictLabel(path,data) {
  const [group,id,field] = path;
  const name = { title:'標題', gallery:'圖集與圖片順序', image:'封面', order:'順序', layout:'排版', description:'說明', date:'日期' };
  if (group === 'text') return textLabels[id] || (id === 'cvDownloadLabel' ? '下載履歷按鈕文字' : id === 'workDownloadLabel' ? '下載作品集按鈕文字' : path.join(' / '));
  if (group === 'theme' && colors[id]) return colors[id];
  const item = groups[group] && data[group]?.find((entry) => entry.id === id);
  if (item) return [localized(item.title,'zh'),name[field] || field].filter(Boolean).join(' · ');
  if (id === 'order') return `${groups[group] || '標籤'}順序`;
  return path.join(' / ');
}

function glyphLabel(issue,data) {
  const path = issue.field.split('.');
  const name = conflictLabel(path,data);
  return name + ' · ' + ({zh:'繁體',zhHans:'簡體',en:'英文'})[issue.lang] + '「' + issue.missing + '」';
}

function changeText(value) {
  if (value === undefined) return '無';
  if (value?.title) return localized(value.title,'zh') || value.id;
  if (typeof value === 'string' && value.startsWith('data:')) return '上傳檔案';
  return String(typeof value === 'object' ? JSON.stringify(value) : value).slice(0,120);
}

function Editor() {
  const [data,setData] = useState(null);
  const [baseline,setBaseline] = useState(null);
  const [tab,setTab] = useState('identity');
  const [selection,setSelection] = useState('');
  const [device,setDevice] = useState('desktop');
  const [interactive,setInteractive] = useState(localEditor);
  const revision=useRef('');
  const changing=useRef(false);
  const edited=useRef(false);
  const applyLocal=(next)=>{
    revision.current=next.revision;
    setBaseline(checkContent(next.baseline));
    setData(checkContent(next.data));
  };
  const [message,status] = useState('');
  const [busy,setBusy] = useState(false);
  const [commit,setCommit] = useState('');
  const [dirty,setDirty] = useState(false);
  const [pending,setPending] = useState(null);
  const [hasBackup,setHasBackup] = useState(false);
  const [oldSite,setOldSite] = useState(null);
  const importDialog = useRef(null);
  useEffect(() => { if (pending) importDialog.current?.showModal(); }, [pending]);
  useEffect(() => {
    backupStorage('read').then(v=>setHasBackup(Boolean(v?.data))).catch(()=>{});
    previousSiteDraft().then(setOldSite).catch(()=>{});
  },[]);
  const [token,setToken] = useState('');
  const [authorized,setAuthorized] = useState(false);
  const [deployment,setDeployment] = useState(null);
  const [deploymentStatus,setDeploymentStatus] = useState('');
  const [conflict,setConflict] = useState(null);
  const [previewSession,setPreviewSession] = useState(() => crypto.randomUUID());
  const [previewStatus,setPreviewStatus] = useState('loading');
  const releasing = useRef(false);
  const frame = useRef(null);
  const importFile = useRef(null);

  useEffect(() => {
    if(localEditor){
      editorState().then(next=>{
        applyLocal(next);
        status('本機編輯 · 儲存草稿後，電腦與手機預覽自動更新。');
      }).catch(error=>status('無法載入本機草稿 · '+error.message));
      return;
    }
    hasSavedAuthorization().then(setAuthorized).catch(() => {});
    Promise.all([loadContent(),draftStorage('read').catch(() => null)]).then(async ([content,local]) => {
      const restored = await restoreDraft(content,local);
      setBaseline(restored.baseline);
      setData(restored.data);
      if (local?.data) status('已載入此瀏覽器的草稿');
    }).catch((error) => status(`無法載入網站內容 · ${error.message}`));
  }, []);
  useEffect(()=>{
    if(!localEditor || !data || busy || pending)return;
    let cancelled=false;
    const stop=followLocalChanges(revision.current,async next=>{
      if(cancelled||changing.current||revision.current===next)return;
      const other=await editorState();
      if(cancelled||changing.current||revision.current===other.revision)return;
      if(edited.current){
        status('其他分頁已儲存新版。請先匯出本頁修改，再重新載入並匯入合併。');
        return;
      }
      applyLocal(other);
      status('已載入另一個分頁儲存的本機版本');
    });
    return ()=>{cancelled=true;stop?.()};
  },[!!data,busy,pending,dirty]);
  const reloadPreview = () => {
    setPreviewStatus('loading');
    setPreviewSession(crypto.randomUUID());
  };
  const dataReady = Boolean(data);
  useEffect(() => {
    if (!dataReady || previewStatus !== 'loading') return;
    const timer = setTimeout(() => setPreviewStatus('error'),15000);
    return () => clearTimeout(timer);
  }, [dataReady,previewSession,previewStatus]);
  const send = () => {
    if (data) frame.current?.contentWindow?.postMessage({ type:'lbw-preview',data,interactive,touchPreview:device !== 'desktop',session:previewSession }, location.origin);
  };
  useEffect(() => { send(); }, [data,interactive,device,previewSession]);
  useEffect(() => {
    const handle = (event) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'lbw-ready') send();
      if (event.data?.type === 'lbw-rendered' && event.data.session === previewSession) setPreviewStatus('ready');
      if (event.data?.type === 'lbw-preview-error' && event.data.session === previewSession) setPreviewStatus('error');
      if (event.data?.type === 'lbw-select') {
        setSelection(event.data.key);
        setTab('appearance');
      }
    };
    window.addEventListener('message',handle);
    return () => window.removeEventListener('message',handle);
  }, [data,interactive,device,previewSession]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload',warn);
    return () => window.removeEventListener('beforeunload',warn);
  }, [dirty]);

  useEffect(() => {
    if (!deployment) return;
    const aborter = new AbortController();
    let timer;
    const deadline = Date.now() + 90_000;
    const verify = async () => {
      const url = new URL(contentURL);
      url.searchParams.set('release',deployment.sha);
      try {
        const response = await fetch(url,{ cache:'no-store',signal:aborter.signal });
        if (response.ok && JSON.stringify(await response.json()) === JSON.stringify(deployment.content)) {
          setDeploymentStatus('網站已更新');
          return;
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
      if (aborter.signal.aborted) return;
      if (Date.now() < deadline) timer = setTimeout(verify,4500);
      else setDeploymentStatus('GitHub 已收到提交，Pages 仍在部署。');
    };
    void verify();
    return () => {
      aborter.abort();
      clearTimeout(timer);
    };
  }, [deployment]);

  const set = (path,value) => {
    setConflict(null);
    setData((previous) => {
      const next = structuredClone(previous);
      const parent = path.slice(0,-1).reduce((obj,key) => (obj[key] ??= {}),next);
      const key = path.at(-1);
      parent[key] = typeof value === 'function' ? value(parent[key]) : value;
      if (path.length===1 && Object.hasOwn(groups,key) && next.relations) next.relations=validRelations(next);
      return next;
    });
    edited.current=true;setDirty(true);
  };
  const move = (kind,index,offset) => {
    const copy = [...data[kind]];
    const [item]=copy.splice(index,1);
    copy.splice(index+offset,0,item);
    set([kind],copy);
  };
  const choose = (key) => {
    setSelection(key);
    frame.current?.contentWindow?.postMessage({ type:'lbw-focus',key },location.origin);
  };
  const save = async () => {
    if(localEditor){
      if(changing.current||busy)return;
      changing.current=true;
      setBusy(true);
      try{
        const next=await editorState({revision:revision.current,data});
        applyLocal(next);
        edited.current=false;setDirty(false);
        status('已儲存至本機 · 電腦與手機預覽已更新 · '+new Date().toLocaleTimeString());
      }catch(error){
        status('未能同步 · '+error.message+' · 本頁修改仍保留，可先匯出備份。');
      }finally{changing.current=false;setBusy(false)}
      return;
    }
    try { await draftStorage('write',{ data,baseline });setDirty(false);status('已儲存在此瀏覽器'); }
    catch (error) { status(`無法儲存草稿 · ${error?.message ?? '儲存空間不足'}`); }
  };
  const exportDraft = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportBackup(data,baseline),null,2)+'\n'],{ type:'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bowen-liu-portfolio-draft.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
    status('已匯出草稿');
  };
  const snapshot = async () => {
    await backupStorage('write',exportBackup(data,baseline));
    setHasBackup(true);
  };
  const reviewImport = (file,restore=false) => {
    const plan = planImport(file,data);
    if (restore) {
      plan.content = checkContent(file.data);
      plan.changes = planImport(plan.content,data).changes;
      plan.baseline = checkContent(file.baseline);
      plan.conflicts = [];
    }
    if (!plan.changes.length) { status('內容與目前草稿相同');return; }
    setPending(plan);
  };
  const applyImport = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await snapshot();
      setData(pending.content);
      if (pending.baseline) setBaseline(pending.baseline);
      setConflict(null);edited.current=true;setDirty(true);setPending(null);
      status('已套用至預覽，尚未發佈。可在「發佈」還原上一步。');
    } catch (error) { setPending(null);status('無法備份，已取消套用 · '+error.message); }
    finally { setBusy(false); }
  };
  const loadDraft = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try { reviewImport(JSON.parse(await file.text())); }
    catch (error) { status(`無法匯入 · ${error.message}`); }
  };
  const removeAuthorization = async () => {
    try {
      await clearAuthorization();
      setAuthorized(false);
      setToken('');
      status('已清除此瀏覽器的權杖');
    } catch { status('無法清除此瀏覽器的權杖'); }
  };
  const perform = async (action, resolveHead) => {
    if (localEditor || releasing.current || pending) return;
    if (action === 'publish') {
      try { assertGlyphs(data,coverage); }
      catch (error) { setTab('publish');status(error.message);return; }
    }
    const manual = token.trim();
    if (!manual && (action === 'remember' || !authorized)) {
      setTab('publish');
      status('請輸入 GitHub 權杖，再按「驗證並記住權杖」。');
      return;
    }
    if (action === 'sync' && !window.confirm('從 GitHub 讀取公開版本？將先自動備份目前草稿，公開欄位會改用線上內容。')) return;
    releasing.current = true;
    setBusy(true);
    status({ sync:'正在讀取 GitHub…', remember:'正在驗證 GitHub 權杖…', publish:'正在發佈網站…' }[action]);
    try {
      if (action === 'remember') {
        await verifyAuthorization(manual);
        await saveAuthorization(manual);
        setAuthorized(true);
        setToken('');
        status('已加密儲存權杖。之後可直接按「發佈網站」。');
        return;
      }
      const credential = manual || await readAuthorization();
      if (!credential) throw new Error('此瀏覽器找不到已儲存的權杖，請重新輸入。');
      if (action === 'sync') {
        await snapshot();
        const next = await remoteContent(credential);
        setConflict(null);
        setData(mergePrivateDrafts(next,data));
        setBaseline(next);
        edited.current=true;setDirty(true);
        status('已同步 GitHub。請儲存草稿，或在「發佈」還原上一步。');
      } else {
        const result = await publish(credential,data,baseline,resolveHead);
        const next = mergePrivateDrafts(result.content,data);
        setConflict(null);
        setData(next);
        setBaseline(result.content);
        edited.current=true;setDirty(true);
        if (result.unchanged) status('公開內容未變更，已保留草稿。');
        else {
          setCommit(result.url);
          setDeploymentStatus('Pages 正在部署');
          setDeployment({ sha:result.sha,content:result.content });
          status(result.merged ? '已合併線上更新並提交 GitHub' : '已提交 GitHub');
        }
        try { await draftStorage('write',{ data:next,baseline:result.content });setDirty(false); }
        catch { status('此瀏覽器無法儲存草稿，請匯出備份。'); }
      }

    } catch (error) {
      if (error instanceof ReleaseConflict) {
        setConflict(error);
        setTab('publish');
        try {
          await draftStorage('write',{ data,baseline });
          setDirty(false);
        } catch { setDirty(true); }
      } else if (/^GitHub (401|403|404)/.test(error.message) || !manual) setTab('publish');
      status(error.message);
    } finally {
      releasing.current = false;
      setBusy(false);
    }
  };
  if (!data) return <p className="initial-status" role="status">{message || '正在讀取網站內容…'}</p>;
  const issues = tab === 'publish' ? missingGlyphs(data,coverage) : [];
  return <div className="editor">
    {pending && <dialog ref={importDialog} className="import-review" aria-labelledby="backup-heading" onCancel={()=>setPending(null)}>
      <h2 id="backup-heading">確認草稿變更 · {pending.changes.length} 項</h2>
      {pending.legacy && <p>舊檔沒有版本基準，可能覆蓋較新的內容。請先核對刪除與修改項目。</p>}
      {pending.conflicts.length > 0 && <p>下列衝突將採用匯入檔案：{pending.conflicts.map(path=>conflictLabel(path,data)).join('、')}</p>}
      <ul>{pending.changes.map(({path,before,after},i)=><li key={i}>
        <strong>{after === undefined ? '刪除' : before === undefined ? '新增' : '修改'} · {conflictLabel(path,data)} · {path.at(-1)}</strong>
        <div>{changeText(before)} → {changeText(after)}</div>
      </li>)}</ul>
      <div className="publish-buttons">
        <Button className="outline" disabled={busy} onClick={()=>setPending(null)}>取消</Button>
        <Button className="primary" disabled={busy} onClick={applyImport}>備份並套用至預覽</Button>
      </div>
    </dialog>}
    <header className="editor-top">
      <div className="editor-brand"><a href={publicHome} aria-label="返回網站"><ArrowLeft size={18} /></a><div><h1>作品集編輯器</h1><small>劉博文</small></div></div>
      <div className="editor-actions">
        <Button className="outline" disabled={busy} onClick={exportDraft}><Download size={16} />匯出</Button>
        <Button className="outline" disabled={busy} onClick={() => importFile.current.click()}><Upload size={16} />匯入</Button>
        <input hidden ref={importFile} type="file" accept=".json,application/json" onChange={loadDraft} />
        <Button className={localEditor?"primary":"outline"} disabled={busy} onClick={save}><Save size={16} />儲存草稿{dirty ? ' •' : ''}</Button>
        {localEditor ? <a href={publicHome} target="_blank" rel="noopener" className="button outline">查看本機前台<ArrowUpRight size={16}/></a> :
          <Button className="primary" disabled={busy} onClick={() => perform('publish')}><ArrowUp size={16} />發佈網站</Button>}
      </div>
    </header>
    <div className="editor-status" role="status">{message}{deploymentStatus && <span className="deployment-state">{deploymentStatus}</span>}{commit && <a href={commit} target="_blank" rel="noreferrer">查看提交 <ArrowUpRight size={14} /></a>}</div>
    <UploadLock.Provider value={setBusy}>
    <main className="workspace">
      <aside className="workspace-side" inert={busy || undefined}>
        <Tabs value={tab} onValueChange={setTab} className="editor-tabs">
          <TabsList aria-label="編輯內容">
            {[['identity','網站資料'],['downloads','下載文件'],['appearance','外觀'],...Object.entries(groups),['tags','標籤'],['publish',localEditor?'備份':'發佈']].map(([id,label]) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
          </TabsList>
          <TabsContent value="identity"><Identity data={data} set={set} status={status} /></TabsContent>
          <TabsContent value="downloads"><DownloadFiles data={data} set={set} status={status} /></TabsContent>
          <TabsContent value="appearance"><Appearance data={data} set={set} selection={selection} choose={choose} move={move} status={status} /></TabsContent>
          {Object.entries(groups).map(([id]) => <TabsContent value={id} key={id}><Records data={data} kind={id} items={data[id]} tags={data.tags} set={set} move={move} status={status} /></TabsContent>)}
          <TabsContent value="tags"><TagsPanel data={data} set={set} /></TabsContent>
          <TabsContent value="publish">
            <h3>三語字庫檢查</h3>
            {issues.length ? <div className="publish-conflict">
              <p>以下字元缺少站內字形，請修正後發佈。草稿仍可儲存。</p>
              <ul>{issues.map((issue,i)=><li key={i}>{glyphLabel(issue,data)}</li>)}</ul>
            </div> : <p className="help">目前公開文案的簡體、繁體與英文字元均有對應字形。</p>}
            <h3>草稿備份</h3>
            <p className="help">匯入或同步前會在本機保留上一步。匯出檔包含版本基準，可跨裝置合併。</p>
            {hasBackup && <Button className="outline" disabled={busy} onClick={async()=>{
              try { reviewImport(await backupStorage('read'),true); } catch (error) { status(error.message); }
            }}>還原上一步</Button>}
            {oldSite?.data && <Button className="outline" disabled={busy} onClick={()=>{
              try { reviewImport(oldSite.baseline ? exportBackup(oldSite.data,oldSite.baseline) : oldSite.data); } catch (error) { status(error.message); }
            }}>檢視舊網址草稿</Button>}
            {localEditor ? <p className="help">此處只更新本機。完整草稿與歷史版本在「本地编辑记录」資料夾。勾選「只保留於草稿」的內容不會顯示在前台。</p> : <>
            <h3>發佈到 GitHub Pages</h3>
            {conflict && <div className="publish-conflict">
              <p>以下欄位需要選擇要保留的版本。</p>
              <ul>{conflict.fields.map((path) => <li key={path.join('.')}>{conflictLabel(path,data)}</li>)}</ul>
              <Button className="outline" disabled={busy} onClick={() => perform('publish',conflict.head)}>以草稿處理這些衝突並發佈</Button>
            </div>}
            <p className="help">此編輯器使用瀏覽器草稿。發佈時會在 looher/portfolio 建立一次提交，僅包含公開條目與使用中的上傳檔案。</p>
            <p className="help">使用僅授權此儲存庫且具 Contents 讀寫權限的 fine-grained token。</p>
            <a className="text-button settings-link" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">前往 GitHub 建立權杖 <ArrowUpRight size={15} /></a>
            <Field label="GitHub 權杖" value={token} type="password" change={setToken} placeholder={authorized ? '已儲存本機權杖，可在此更換' : undefined} />
            <div className="publish-buttons">
              <Button className="outline" disabled={busy || !token.trim()} onClick={() => perform('remember')}><Save size={16} />驗證並記住權杖</Button>
              {authorized && <button className="text-button" type="button" onClick={removeAuthorization}>清除本機權杖</button>}
            </div>
            {authorized && <p className="help">此瀏覽器已記住權杖，可直接使用「發佈網站」。</p>}
            <div className="publish-buttons">
              <Button className="outline" disabled={busy} onClick={() => perform('sync')}><ArrowDown size={16} />同步 GitHub</Button>
              <Button className="primary" disabled={busy} onClick={() => perform('publish')}><ArrowUp size={16} />發佈更新</Button>
            </div></>}
          </TabsContent>
        </Tabs>
      </aside>
      <Preview frame={frame} send={send} device={device} setDevice={setDevice} interactive={interactive} setInteractive={setInteractive} session={previewSession} previewStatus={previewStatus} reload={reloadPreview} />
    </main>
    </UploadLock.Provider>
  </div>;
}

createRoot(document.querySelector('#root')).render(<Editor />);
